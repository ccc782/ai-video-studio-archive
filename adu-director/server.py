# -*- coding: utf-8 -*-
"""导演台本地服务：stdlib HTTP，无外部依赖。

启动：python server.py [端口]
"""
import os, sys, json, re, time, threading, mimetypes, shutil, subprocess, traceback
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs, unquote

ROOT = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ROOT)

from core import (db, storyboard, prompts, subtitles, render, config as cfgmod,  # noqa: E402
                  tts, generate, lint as lintmod, score as scoremod, autopolish as apmod,
                  cues as cuemod, edit as editmod, purity, autorun,
                  license as licmod)

WEB = os.path.join(ROOT, "web")
DATA = os.path.join(ROOT, "data")
MEDIA = os.path.join(DATA, "media")
EXPORT = os.path.join(DATA, "export")
for d in (DATA, MEDIA, EXPORT):
    os.makedirs(d, exist_ok=True)

RENDER_JOBS = {}
JOBS = {}
CANCEL = set()
LOCK = threading.Lock()

MIME = {".mp4": "video/mp4", ".webm": "video/webm", ".mov": "video/quicktime",
        ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
        ".webp": "image/webp", ".gif": "image/gif", ".mp3": "audio/mpeg",
        ".wav": "audio/wav", ".m4a": "audio/mp4", ".ass": "text/plain",
        ".srt": "text/plain", ".json": "application/json"}


# ---------------- 工具 ----------------
def jdump(obj):
    return json.dumps(obj, ensure_ascii=False).encode("utf-8")


def safe_name(n):
    n = re.sub(r"[^\w\u4e00-\u9fff.\- ]", "_", n or "file")
    return n[:120] or "file"


def parse_multipart(body, ctype):
    """最小 multipart/form-data 解析，够用且不依赖 cgi（3.13 已移除）。"""
    m = re.search(r"boundary=(?:\"([^\"]+)\"|([^;]+))", ctype or "")
    if not m:
        return {}, {}
    boundary = (m.group(1) or m.group(2)).strip().encode()
    delim = b"--" + boundary
    fields, files = {}, {}
    for part in body.split(delim):
        if not part or part in (b"--\r\n", b"--", b"\r\n"):
            continue
        part = part.lstrip(b"\r\n")
        if b"\r\n\r\n" not in part:
            continue
        head, payload = part.split(b"\r\n\r\n", 1)
        payload = payload.rstrip(b"\r\n")
        hs = head.decode("utf-8", "replace")
        if 'filename="' in hs:
            fn = re.search(r'filename="([^"]*)"', hs).group(1)
            nm = re.search(r'name="([^"]*)"', hs)
            files[nm.group(1) if nm else "file"] = (fn, payload)
        else:
            nm = re.search(r'name="([^"]*)"', hs)
            if nm:
                fields[nm.group(1)] = payload.decode("utf-8", "replace")
    return fields, files


def save_upload(pid, filename, payload):
    ext = os.path.splitext(filename)[1].lower()
    kind = ("video" if ext in (".mp4", ".webm", ".mov", ".mkv")
            else "image" if ext in (".png", ".jpg", ".jpeg", ".webp", ".gif")
            else "audio" if ext in (".mp3", ".wav", ".m4a", ".aac", ".flac")
            else "file")
    base = f"{int(time.time())}_{safe_name(filename)}"
    path = os.path.join(MEDIA, pid, base)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as f:
        f.write(payload)
    aid = db.add_asset(pid, kind, filename, path)
    return {"id": aid, "kind": kind, "name": filename, "path": path}


def need(feature):
    """能力闸门。没授权就抛 PermissionError，HTTP 层转 402。"""
    licmod.require(feature)


def project_or_404(pid):
    p = db.get_project(pid)
    if not p:
        raise KeyError(pid)
    return p


def persist(shots):
    """把内存里改过的镜头写回库。"""
    for s in shots:
        if not s.get("id"):
            continue
        db.update_shot(s["id"], duration=s.get("duration") or 3,
                       audio_path=s.get("audio_path") or "",
                       video_path=s.get("video_path") or "",
                       image_path=s.get("image_path") or "",
                       prompt=s.get("prompt") or "",
                       negative=s.get("negative") or "",
                       status=s.get("status") or "empty")


def start_job(kind, fn):
    """后台长任务：日志逐行累积，前端轮询。"""
    jid = db.new_id("job")
    job = {"id": jid, "kind": kind, "status": "running", "log": "", "result": None,
           "started": time.time(), "ended": None}
    with LOCK:
        JOBS[jid] = job

    def log(msg):
        line = str(msg)
        job["log"] = (job["log"] + line + "\n")[-60000:]

    def worker():
        try:
            job["result"] = fn(log)
            job["status"] = "done"
        except Exception as e:
            traceback.print_exc()
            log(f"[错误] {e}")
            job["status"] = "failed"
        finally:
            job["ended"] = time.time()
            CANCEL.discard(jid)

    threading.Thread(target=worker, daemon=True).start()
    return jid


def do_tts(pid, body, log):
    """配音：给有台词的镜头合成语音，按语音长度回填镜头时长。"""
    p = project_or_404(pid)
    shots = db.get_shots(pid)
    cfg = cfgmod.load()
    outdir = os.path.join(MEDIA, pid, "vo")
    log(f"[配音] 音色 {tts.pick_voice(cfg, body.get('voice')) or '系统默认'}")
    tts.synth_shots(shots, outdir,
                    voice=body.get("voice"),
                    rate=int(body.get("rate", cfg["tts"]["rate"])),
                    volume=int(body.get("volume", cfg["tts"]["volume"])),
                    cfg=cfg,
                    fit_duration=body.get("fit_duration", True),
                    on_log=log)
    persist(shots)
    return {"shots": db.get_shots(pid)}


def do_generate(pid, body, log):
    p = project_or_404(pid)
    shots = db.get_shots(pid)
    rep = lintmod.lint(shots, body.get("model") or "通用",
                       p.get("aspect") or "16:9", strict=True)
    if rep.errors:
        for it in rep.errors[:12]:
            log(f"[lint error] {it.ref} {it.code}: {it.message}")
        if not body.get("force"):
            raise RuntimeError(f"lint 拦下 {len(rep.errors)} 个 error；修完再出片，或勾选「覆盖」")
    elif rep.warnings:
        for it in rep.warnings[:6]:
            log(f"[lint warn] {it.ref} {it.code}: {it.message}")
    cfg = cfgmod.load()
    provider = body.get("provider") or cfg.get("provider") or "mock"
    outdir = os.path.join(MEDIA, pid, "clips")
    os.makedirs(outdir, exist_ok=True)
    generate.run(shots, cfg, {
        "provider": provider,
        "aspect": p.get("aspect") or "16:9",
        "height": int(body.get("height") or cfg["render"]["height"]),
        "fps": int(body.get("fps") or cfg["render"]["fps"]),
        "shot_ids": body.get("shot_ids") or [],
        "force": body.get("force", False),
        "concurrency": int(body.get("concurrency") or 3),
        "interval": int(body.get("interval") or 5),
    }, on_log=log, outdir=outdir)
    persist(shots)
    return {"shots": db.get_shots(pid)}


def do_render(pid, body, log):
    p = project_or_404(pid)
    shots = db.get_shots(pid)
    if not shots:
        raise ValueError("没有分镜，先拆镜")
    opts = dict(body)
    opts.setdefault("burn_subtitles", True)
    w, h = render.canvas(opts.get("aspect") or p.get("aspect") or "16:9",
                         int(opts.get("height") or 1080))
    opts["ass_text"] = (subtitles.build_ass(shots, w=w, h=h,
                                            font=opts.get("font") or "Microsoft YaHei",
                                            size=opts.get("font_size") or None)
                        if opts.get("burn_subtitles") else "")
    name = f"{safe_name(p.get('name') or 'film')}_{int(time.time())}.mp4"
    out = os.path.join(EXPORT, pid, name)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    cmd, cwd, warns, info = render.build(shots, p, out, opts, work_dir=os.path.dirname(out))
    for wmsg in warns:
        log("[提示] " + wmsg)
    log("[ffmpeg] " + " ".join(cmd)[:1200])
    ok, full = render.run(cmd, cwd, on_line=lambda l: log("  " + l))
    if not ok:
        raise RuntimeError("ffmpeg 合成失败，看日志")
    for st, en, s in subtitles.timeline(shots):
        db.update_shot(s["id"], status="ready")
    return {"out": out, "info": info, "cmd": " ".join(cmd)}


def do_autorun(pid, body, log):
    """全自动：剧本进，成片出，中途不等人。"""
    project_or_404(pid)
    deps = {
        "db": db, "lint": lintmod, "score": scoremod, "autopolish": apmod,
        "prompts": prompts, "storyboard": storyboard, "tts": tts,
        "generate": generate, "purity": purity, "subtitles": subtitles,
        "render": render, "config": cfgmod,
        "log": log, "safe_name": safe_name, "persist": persist,
        "media_dir": lambda p, sub: __import__("os").path.join(MEDIA, p, sub),
        "export_dir": lambda p: os.path.join(EXPORT, p),
        "export_path": lambda p, n: os.path.join(EXPORT, p, n),
    }
    rep = autorun.autorun({"pid": pid, "body": body,
                           "provider": body.get("provider"),
                           "policy": body.get("policy") or {}}, deps)
    return rep


def do_edit(pid, body):
    """受检写入：整批校验 → 应用 → lint 闸门 → 记修订。一条不合就一条不写。"""
    p = project_or_404(pid)
    ops = body.get("ops") or []
    if isinstance(ops, dict):
        ops = [ops]
    if not ops:
        raise editmod.EditError("没有操作")
    why = (body.get("why") or "").strip()
    if not why:
        raise editmod.EditError("每次写入必须带 why（会显示在历史里）")

    shots = db.get_shots(pid)
    cues = db.get_cues(pid)
    aspect = p.get("aspect") or "16:9"

    before_rep = lintmod.lint(shots, "通用", aspect, strict=True)
    new_shots, new_cues, diff = editmod.apply_ops(shots, ops, cues)
    after_rep = lintmod.lint(new_shots, "通用", aspect, strict=True)

    delta, after_n, before_n = editmod.lint_delta(before_rep, after_rep)
    if delta > 0:
        first = after_rep.errors[0]
        raise editmod.EditError(
            f"闸门拦下：lint error 从 {before_n} 增到 {after_n}（{first.ref} {first.message}）")

    meta = json.loads(p.get("meta") or "{}")
    # 解析一遍再存：ok 的 cue 把当前秒数记为 last，
    # 以后词没了（lost）还能退回上次的位置。
    resolved = cuemod.resolve_all(new_cues, new_shots, meta.get("beats"), meta.get("bpm"))
    rev = db.commit_revision(pid, body.get("base_revision"), why, ops, shots, new_shots)
    db.replace_shots(pid, new_shots)
    db.set_cues(pid, resolved)
    return {"rev": rev, "diff": diff,
            "warnings": len(after_rep.warnings),
            "errors": len(after_rep.errors),
            "shots": db.get_shots(pid), "cues": resolved_cues(pid)}


def do_undo(pid):
    rev, before, why = db.revert_last(pid)
    if before:
        db.replace_shots(pid, before)
    return {"rev": rev, "undone": why, "shots": db.get_shots(pid)}


def resolved_cues(pid):
    p = project_or_404(pid)
    shots = db.get_shots(pid)
    cues = db.get_cues(pid)
    meta = json.loads(p.get("meta") or "{}")
    rows = cuemod.resolve_all(cues, shots, meta.get("beats"), meta.get("bpm"))
    times = [{"idx": s["idx"], "id": s.get("id"), "start": round(a, 3), "end": round(b, 3),
              "size": s.get("size"), "text": (s.get("dialogue") or s.get("action") or "")[:24]}
             for a, b, s in cuemod.film_times(shots)]
    return {"cues": rows, "timeline": times,
            "lost": [c["id"] for c in rows if c.get("status") == "lost"],
            "doubt": [c["id"] for c in rows if c.get("status") == "doubt"]}


def do_purity(pid, log):
    shots = db.get_shots(pid)
    work = os.path.join(MEDIA, pid, "_purity")
    res = purity.verify_project(shots, work, limit=20, on_log=log)
    return res


def do_lint(pid, body):
    p = project_or_404(pid)
    shots = db.get_shots(pid)
    rep = lintmod.lint(shots, body.get("model") or "通用",
                       p.get("aspect") or "16:9",
                       strict=bool(body.get("strict")))
    return rep.dict()


def do_score(pid, body):
    shots = db.get_shots(pid)
    return scoremod.score(shots, float(body.get("target") or 78.0))


def do_autopolish(pid, body, log):
    """闭环打磨：score → 改最弱维 → 重评 → 只在分数上升时接受。"""
    p = project_or_404(pid)
    shots = db.get_shots(pid)
    if not shots:
        raise ValueError("没有分镜，先拆镜")
    res = apmod.autopolish(
        shots,
        model=body.get("model") or "seedance",
        rounds=int(body.get("rounds") or 3),
        target=float(body.get("target") or 78.0),
        aspect=p.get("aspect") or "16:9",
        on_log=log,
    )
    if body.get("apply", True):
        db.replace_shots(pid, res["shots"])
    return {"start_total": res["start_total"], "final_total": res["final_total"],
            "passed": res["passed"], "rounds": res["rounds"],
            "card": res["card"], "lint": res["lint"],
            "shots": db.get_shots(pid) if body.get("apply", True) else res["shots"]}


def do_pipeline(pid, body, log):
    """一键成片：拆镜 → 提示词 → 配音 → 出片 → 合成。"""
    p = project_or_404(pid)
    steps = body.get("steps") or ["breakdown", "compile", "tts", "generate", "render"]

    if "breakdown" in steps and (body.get("script") or "").strip():
        log("[1/5] 拆镜…")
        d = api_breakdown(pid, body)
        log(f"      拆出 {len(d['shots'])} 镜")

    if "compile" in steps:
        log("[2/5] 编译提示词…")
        api_compile(pid, {"model": body.get("model") or "seedance",
                          "cast": body.get("cast") or "", "force": True})

    if "tts" in steps:
        log("[3/5] 配音…")
        do_tts(pid, body, log)

    if "generate" in steps:
        log("[4/5] 出片…")
        do_generate(pid, body, log)

    if "render" in steps:
        log("[5/5] 合成…")
        r = do_render(pid, body, log)
        log(f"      成片：{r['out']}")
        return {"out": r["out"], "info": r["info"]}
    return {"ok": True}


def shot_markdown(pid):
    """导出给剧组看的纸质分镜脚本。"""
    p = project_or_404(pid)
    shots = db.get_shots(pid)
    total = sum(float(s.get("duration") or 0) for s in shots)
    L = [f"# 分镜脚本 · {p.get('name','未命名')}", "",
         f"- 风格：{p.get('style')}　画幅：{p.get('aspect')}　帧率：{p.get('fps')}",
         f"- 镜头数：{len(shots)}　总时长：约 {total:.1f} 秒", ""]
    scene = None
    for s in shots:
        if s.get("scene") != scene:
            scene = s.get("scene")
            L += [f"## {scene}", ""]
        L.append(f"**镜 {s['idx']:02d}　{s.get('size')} / {s.get('camera')} / {s.get('move')}　{s.get('duration')}s**")
        if s.get("action"):
            L.append(f"- 画面：{s['action']}")
        if s.get("dialogue"):
            who = s.get("speaker") or ""
            L.append(f"- 台词：{who + '：' if who and who != '旁白' else ''}{s['dialogue']}")
        if s.get("sfx"):
            L.append(f"- 音效：{s['sfx']}")
        L.append(f"- 转场：{s.get('transition')}　镜头：{s.get('lens')}")
        L.append("")
    return "\n".join(L)


# ---------------- 业务 ----------------
def api_breakdown(pid, body):
    p = project_or_404(pid)
    script = body.get("script") or ""
    profile = body.get("profile") or "叙事标准"
    shots = storyboard.build(script, profile, p.get("style"), p.get("aspect"))
    model = body.get("model") or "seedance"
    cast = prompts.parse_cast(body.get("cast") or "")
    compiled = prompts.compile_all(shots, p, model, cast)
    if body.get("keep_ids"):
        old = db.get_shots(pid)
        for i, s in enumerate(compiled):
            if i < len(old):
                s["id"] = old[i]["id"]
                s["video_path"] = old[i].get("video_path")
                s["image_path"] = old[i].get("image_path")
                s["status"] = "ready" if old[i].get("video_path") or old[i].get("image_path") else "empty"
    db.replace_shots(pid, compiled)
    meta = dict(json.loads(p.get("meta") or "{}"))
    meta.update({"script": script, "profile": profile, "cast": body.get("cast") or ""})
    db.update_project(pid, meta=json.dumps(meta, ensure_ascii=False))
    return {"shots": db.get_shots(pid)}


def api_compile(pid, body):
    p = project_or_404(pid)
    shots = db.get_shots(pid)
    model = body.get("model") or "seedance"
    cast = prompts.parse_cast(body.get("cast") or "")
    out = []
    for s in shots:
        if body.get("force") or not s.get("prompt"):
            d = prompts.compile_prompt(s, p, model, cast)
            s["prompt"], s["negative"] = d["prompt"], d["negative"]
            db.update_shot(s["id"], prompt=s["prompt"], negative=s["negative"])
        if body.get("image_prompt"):
            d = prompts.compile_image_prompt(s, p, cast)
            s["image_prompt"] = d["prompt"]
        out.append(s)
    return {"shots": out}


# ---------------- HTTP ----------------
class H(BaseHTTPRequestHandler):
    server_version = "DirectorWorkbench/1.0"
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *a):
        pass

    # ---- 基础响应 ----
    def send_json(self, obj, code=200):
        b = jdump(obj)
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(b)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(b)

    def err(self, msg, code=400):
        self.send_json({"error": str(msg)}, code)

    def body(self):
        n = int(self.headers.get("Content-Length") or 0)
        if n <= 0:
            return b""
        return self.rfile.read(n)

    def body_json(self):
        raw = self.body()
        if not raw:
            return {}
        try:
            return json.loads(raw.decode("utf-8"))
        except Exception:
            return {}

    # ---- 静态 ----
    def serve_file(self, path):
        if not os.path.isfile(path):
            return self.err("not found", 404)
        ext = os.path.splitext(path)[1].lower()
        ctype = MIME.get(ext) or mimetypes.guess_type(path)[0] or "application/octet-stream"
        size = os.path.getsize(path)
        rng = self.headers.get("Range")
        if rng and ctype.startswith(("video", "audio")):
            m = re.match(r"bytes=(\d*)-(\d*)", rng)
            if m:
                s = int(m.group(1) or 0)
                e = int(m.group(2) or size - 1)
                e = min(e, size - 1)
                length = max(0, e - s + 1)
                with open(path, "rb") as f:
                    f.seek(s)
                    chunk = f.read(length)
                self.send_response(206)
                self.send_header("Content-Type", ctype)
                self.send_header("Content-Range", f"bytes {s}-{e}/{size}")
                self.send_header("Content-Length", str(length))
                self.send_header("Accept-Ranges", "bytes")
                self.end_headers()
                self.wfile.write(chunk)
                return
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(size))
        self.send_header("Accept-Ranges", "bytes")
        self.end_headers()
        with open(path, "rb") as f:
            shutil.copyfileobj(f, self.wfile)

    # ---- 路由 ----
    def do_GET(self):
        try:
            u = urlparse(self.path)
            p, q = u.path, parse_qs(u.query)

            if p == "/":
                return self.serve_file(os.path.join(WEB, "index.html"))
            if p.startswith("/web/"):
                fp = os.path.normpath(os.path.join(WEB, p[5:]))
                if not fp.startswith(WEB):
                    return self.err("bad path", 403)
                return self.serve_file(fp)
            if p == "/api/license":
                st = licmod.evaluate()
                st["capabilities"] = {k: licmod.capability(k, st)
                                      for k in licmod.DOWNSTREAM_FEATURES}
                return self.send_json(st)
            if p == "/api/ffmpeg":
                return self.send_json(render.probe_ffmpeg())
            if p == "/api/config":
                return self.send_json({"config": cfgmod.masked(cfgmod.load())})
            if p == "/api/voices":
                return self.send_json({"voices": tts.list_voices(), "shell": bool(tts.shell())})
            if p.startswith("/api/job/"):
                jid = p[len("/api/job/"):]
                job = JOBS.get(jid)
                if not job:
                    return self.err("job not found", 404)
                return self.send_json({k: job.get(k) for k in
                                       ("id", "kind", "status", "log", "result", "started", "ended")})
            if p == "/api/projects":
                return self.send_json({"projects": db.list_projects()})
            if p.startswith("/api/projects/"):
                rest = p[len("/api/projects/"):].split("/")
                pid = rest[0]
                sub = rest[1] if len(rest) > 1 else ""
                if sub == "":
                    return self.send_json({"project": project_or_404(pid),
                                           "shots": db.get_shots(pid),
                                           "assets": db.list_assets(pid),
                                           "renders": db.list_renders(pid)})
                if sub == "shots":
                    return self.send_json({"shots": db.get_shots(pid)})
                if sub == "assets":
                    return self.send_json({"assets": db.list_assets(pid, q.get("kind", [None])[0])})
                if sub == "srt":
                    return self.send_json({"text": subtitles.build_srt(db.get_shots(pid))})
                if sub == "ass":
                    return self.send_json({"text": subtitles.build_ass(db.get_shots(pid))})
                if sub == "txt":
                    return self.send_json({"text": subtitles.build_txt(db.get_shots(pid))})
                if sub == "md":
                    return self.send_json({"text": shot_markdown(pid)})
                if sub == "score":
                    return self.send_json(do_score(pid, {"target": q.get("target", [78])[0]}))
                if sub == "cues":
                    return self.send_json(resolved_cues(pid))
                if sub == "revisions":
                    return self.send_json({"revisions": db.list_revisions(pid),
                                           "rev": db.get_rev(pid)})
                if sub == "lint":
                    return self.send_json(do_lint(pid, {"model": q.get("model", ["seedance"])[0]}))
                if sub == "cmd":
                    return self.send_json({"cmd": getattr(self, "_last_cmd", "")})
                if sub == "diag":
                    shots = db.get_shots(pid)
                    pj = project_or_404(pid)
                    pl = render.plan(shots, pj, {})
                    miss = [s["idx"] for s in shots if not s.get("video_path") and not s.get("image_path")]
                    return self.send_json({"plan": pl, "missing": miss,
                                           "ffmpeg": render.probe_ffmpeg()})
            if p.startswith("/api/render/"):
                rid = p[len("/api/render/"):]
                job = RENDER_JOBS.get(rid)
                if not job:
                    return self.err("render not found", 404)
                return self.send_json(job)
            if p == "/media":
                fp = q.get("p", [""])[0]
                fp = unquote(fp)
                real = os.path.realpath(fp)
                if not real.startswith(os.path.realpath(DATA)):
                    return self.err("outside data dir", 403)
                return self.serve_file(real)
            return self.err("not found", 404)
        except KeyError as e:
            return self.err(f"not found: {e}", 404)
        except PermissionError as e:
            return self.err(e, 402)
        except (editmod.EditError, ValueError) as e:
            return self.err(e, 400)
        except Exception as e:
            traceback.print_exc()
            return self.err(e, 500)

    def do_POST(self):
        try:
            u = urlparse(self.path)
            p = u.path
            ctype = self.headers.get("Content-Type") or ""

            if p == "/api/config":
                b = self.body_json()
                cur = cfgmod.load()
                for k in ("models", "tts", "render", "keys"):
                    if isinstance(b.get(k), dict):
                        cur[k] = dict(cur.get(k) or {})
                        for kk, vv in b[k].items():
                            if isinstance(vv, str) and vv.startswith("••"):
                                continue  # 打码值原样保留
                            cur[k][kk] = vv
                if isinstance(b.get("provider"), str):
                    cur["provider"] = b["provider"]
                cfgmod.save(cur)
                return self.send_json({"config": cfgmod.masked(cur)})
            if p == "/api/config/test":
                b = self.body_json()
                return self.send_json(generate.test_key(cfgmod.load(), b.get("provider") or "mock"))

            if p == "/api/projects":
                b = self.body_json()
                pid = db.create_project(b.get("name") or "未命名项目",
                                        b.get("style") or "电影感写实",
                                        b.get("aspect") or "16:9",
                                        int(b.get("fps") or 24))
                return self.send_json({"id": pid})

            if p.startswith("/api/projects/"):
                rest = p[len("/api/projects/"):].split("/")
                pid, sub = rest[0], (rest[1] if len(rest) > 1 else "")
                if sub == "":
                    b = self.body_json()
                    db.update_project(pid, **{k: b[k] for k in ("name", "style", "aspect", "fps", "meta") if k in b})
                    return self.send_json({"ok": True, "project": db.get_project(pid)})
                if sub == "breakdown":
                    return self.send_json(api_breakdown(pid, self.body_json()))
                if sub == "compile":
                    return self.send_json(api_compile(pid, self.body_json()))
                if sub == "lint":
                    return self.send_json(do_lint(pid, self.body_json()))
                if sub == "edit":
                    return self.send_json(do_edit(pid, self.body_json()))
                if sub == "undo":
                    return self.send_json(do_undo(pid))
                if sub == "purity":
                    jid = start_job("purity", lambda log: do_purity(pid, log))
                    return self.send_json({"job_id": jid})
                if sub == "autopolish":
                    b = self.body_json()
                    jid = start_job("autopolish", lambda log: do_autopolish(pid, b, log))
                    return self.send_json({"job_id": jid})
                if sub == "render":
                    need("render")
                    b = self.body_json()
                    jid = start_job("render", lambda log: do_render(pid, b, log))
                    return self.send_json({"job_id": jid})
                if sub == "tts":
                    need("voice")
                    b = self.body_json()
                    jid = start_job("tts", lambda log: do_tts(pid, b, log))
                    return self.send_json({"job_id": jid})
                if sub == "generate":
                    need("generate")
                    b = self.body_json()
                    jid = start_job("generate", lambda log: do_generate(pid, b, log))
                    return self.send_json({"job_id": jid})
                if sub == "license-install-policy":
                    b = self.body_json()
                    return self.send_json(licmod.install_policy(b.get("token") or ""))
                if sub == "license-redeem":
                    b = self.body_json()
                    return self.send_json(licmod.redeem(b.get("token") or ""))
                if sub == "license-revoke":
                    return self.send_json(licmod.revoke())
                if sub == "autorun":
                    need("auto")
                    b = self.body_json()
                    jid = start_job("autorun", lambda log: do_autorun(pid, b, log))
                    return self.send_json({"job_id": jid})
                if sub == "pipeline":
                    need("auto")
                    b = self.body_json()
                    jid = start_job("pipeline", lambda log: do_pipeline(pid, b, log))
                    return self.send_json({"job_id": jid})
                if sub == "cancel":
                    b = self.body_json()
                    CANCEL.add(b.get("job_id") or "")
                    return self.send_json({"ok": True})
                if sub == "reorder":
                    b = self.body_json()
                    db.reorder_shots(pid, b.get("ids") or [])
                    return self.send_json({"ok": True, "shots": db.get_shots(pid)})
                if sub == "shots":
                    sid = db.add_shot(pid, self.body_json().get("after_idx"))
                    return self.send_json({"id": sid, "shots": db.get_shots(pid)})
                if sub == "assets":
                    ct = ctype.lower()
                    if "multipart/form-data" in ct:
                        f, files = parse_multipart(self.body(), ctype)
                        out = []
                        for _, (fn, payload) in files.items():
                            if fn and payload:
                                out.append(save_upload(pid, fn, payload))
                        return self.send_json({"assets": out})
                    return self.err("expect multipart", 400)
                if sub == "save_shot_media":
                    b = self.body_json()
                    db.update_shot(b["shot_id"], **{b["field"]: b["path"], "status": "ready"})
                    return self.send_json({"ok": True, "shots": db.get_shots(pid)})

            if p.startswith("/api/shots/"):
                sid = p[len("/api/shots/"):].split("/")[0]
                b = self.body_json()
                db.update_shot(sid, **b)
                return self.send_json({"ok": True})

            return self.err("not found", 404)
        except KeyError as e:
            return self.err(f"not found: {e}", 404)
        except PermissionError as e:
            return self.err(e, 402)
        except (editmod.EditError, ValueError) as e:
            return self.err(e, 400)
        except Exception as e:
            traceback.print_exc()
            return self.err(e, 500)

    def do_PATCH(self):
        return self.do_POST()

    def do_DELETE(self):
        try:
            p = urlparse(self.path).path
            if p.startswith("/api/projects/"):
                pid = p[len("/api/projects/"):].split("/")[0]
                db.delete_project(pid)
                return self.send_json({"ok": True})
            if p.startswith("/api/shots/"):
                sid = p[len("/api/shots/"):].split("/")[0]
                db.delete_shot(sid)
                return self.send_json({"ok": True})
            if p.startswith("/api/assets/"):
                aid = p[len("/api/assets/"):]
                db.delete_asset(aid)
                return self.send_json({"ok": True})
            return self.err("not found", 404)
        except Exception as e:
            return self.err(e, 500)


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8770
    srv = ThreadingHTTPServer(("127.0.0.1", port), H)
    print(f"导演台已启动  ->  http://127.0.0.1:{port}")
    ffinfo = render.probe_ffmpeg()
    print("ffmpeg:", ffinfo.get("version") or ffinfo.get("hint"))
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print("\n已停止")


if __name__ == "__main__":
    main()