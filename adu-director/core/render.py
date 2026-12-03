# -*- coding: utf-8 -*-
"""时间线合成器：分镜表 + 素材 → ffmpeg filter_complex → mp4。

设计取舍：
- 每个镜头先归一到统一尺寸/帧率/像素格式，再做 xfade 链，避免各种素材规格打架。
- 运镜在合成阶段用 zoompan 给静帧补运动，所以图生视频之前就能出片。
- 字幕用 ASS + libass 烧录，跑 ffmpeg 时 cwd 切到输出目录，绕开 Windows 路径转义地狱。
"""
import os, shutil, subprocess, math

try:
    from PIL import Image, ImageDraw, ImageFont
    HAS_PIL = True
except Exception:
    HAS_PIL = False

ASPECTS = {"16:9": (16, 9), "9:16": (9, 16), "1:1": (1, 1), "4:5": (4, 5),
           "21:9": (21, 9), "4:3": (4, 3)}

XFADE = {
    "硬切": ("fade", 0.05), "动作接": ("fade", 0.04), "叠化": ("dissolve", 0.6),
    "黑场": ("fadeblack", 0.7), "白闪": ("fadewhite", 0.15),
    "左划": ("slideleft", 0.4), "圆开": ("circleopen", 0.5), "擦除": ("wipeleft", 0.4),
}

FONT_CANDIDATES = [
    r"C:\Windows\Fonts\msyh.ttc", r"C:\Windows\Fonts\msyhbd.ttc",
    r"C:\Windows\Fonts\simhei.ttf", r"C:\Windows\Fonts\Deng.ttf",
    r"C:\Windows\Fonts\arial.ttf",
]


def find_ffmpeg():
    for name in ("ffmpeg", "ffmpeg.exe"):
        p = shutil.which(name)
        if p:
            return p
    for c in (r"C:\ffmpeg\bin\ffmpeg.exe", r"C:\Program Files\ffmpeg\bin\ffmpeg.exe",
              os.path.expanduser(r"~\scoop\shims\ffmpeg.exe"),
              os.path.expanduser(r"~\AppData\Local\Microsoft\WinGet\Links\ffmpeg.exe")):
        if os.path.isfile(c):
            return c
    return None


def probe_ffmpeg(ff=None):
    ff = ff or find_ffmpeg()
    if not ff:
        return {"ok": False, "path": None, "version": None, "libass": False,
                "hint": "没找到 ffmpeg。装一个：winget install Gyan.FFmpeg，或把 ffmpeg.exe 丢进 PATH。"}
    try:
        out = subprocess.run([ff, "-version"], capture_output=True, text=True, timeout=20).stdout
    except Exception as e:
        return {"ok": False, "path": ff, "version": None, "libass": False, "hint": str(e)}
    ver = out.splitlines()[0] if out else ""
    cfg = ""
    try:
        cfg = subprocess.run([ff, "-hide_banner", "-buildconf"], capture_output=True,
                             text=True, timeout=20).stdout
    except Exception:
        pass
    return {"ok": True, "path": ff, "version": ver,
            "libass": ("libass" in out) or ("libass" in cfg) or ("--enable-libass" in cfg),
            "hint": ""}


def canvas(aspect="16:9", height=1080):
    a, b = ASPECTS.get(aspect, (16, 9))
    if a >= b:
        h = height
        w = int(round(h * a / b / 2)) * 2
    else:
        w = height
        h = int(round(w * b / a / 2)) * 2
    return w, h


def _font(size):
    for f in FONT_CANDIDATES:
        if os.path.isfile(f):
            try:
                return ImageFont.truetype(f, size)
            except Exception:
                continue
    return ImageFont.load_default()


def placeholder_png(shot, path, w, h):
    """没有素材时生成一张分镜占位帧，至少有镜号、景别、台词，剪辑时能看。"""
    if not HAS_PIL:
        return None
    img = Image.new("RGB", (w, h), (18, 19, 24))
    d = ImageDraw.Draw(img)
    for y in range(h):
        k = y / max(1, h - 1)
        d.line([(0, y), (w, y)], fill=(int(18 + 22 * k), int(19 + 20 * k), int(24 + 30 * k)))
    pad = int(w * 0.06)
    f_tag = _font(max(22, int(h * 0.030)))
    f_big = _font(max(34, int(h * 0.055)))
    f_sub = _font(max(20, int(h * 0.026)))
    tag = f"SHOT {shot.get('idx', 0):02d}   {shot.get('size','')} / {shot.get('camera','')} / {shot.get('move','')}"
    d.text((pad, pad), tag, font=f_tag, fill=(150, 156, 175))
    body = shot.get("dialogue") or shot.get("action") or "（空白镜头）"
    who = shot.get("speaker") or ""
    if who and who != "旁白" and shot.get("dialogue"):
        body = f"{who}：{body}"
    _wrap(d, body, f_big, pad, h * 0.40, w - pad * 2, (240, 242, 248), line_gap=1.35)
    meta = f"{shot.get('duration', 3)}s   {shot.get('lens','')}   {shot.get('transition','')}"
    d.text((pad, h - pad - int(h * 0.03)), meta, font=f_sub, fill=(110, 116, 135))
    img.save(path, "PNG")
    return path


def _wrap(draw, text, font, x, y, maxw, fill, line_gap=1.3):
    line, lines = "", []
    for ch in text:
        if ch == "\n":
            lines.append(line); line = ""; continue
        test = line + ch
        if draw.textlength(test, font=font) > maxw and line:
            lines.append(line); line = ch
        else:
            line = test
    if line:
        lines.append(line)
    lh = font.size * line_gap
    for i, l in enumerate(lines):
        draw.text((x, y + i * lh), l, font=font, fill=fill)
    return y + len(lines) * lh


def _cover(w, h):
    return f"scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h}"


def _kb_filter(move, frames, w, h):
    """静帧运镜：用 zoompan 给图片补运动。"""
    if move == "拉镜":
        z = "if(eq(on,1),1.16,max(zoom-0.0013,1.0))"
    elif move in ("推镜", "环绕"):
        z = "min(zoom+0.0011,1.16)"
    elif move in ("移镜", "摇镜"):
        z = "1.10"
    elif move == "升降":
        z = "min(zoom+0.0008,1.12)"
    else:
        z = "min(zoom+0.0006,1.08)"
    if move in ("移镜", "摇镜"):
        x = f"min(iw*0.06+(iw*0.10)*(on/{max(1,frames)}),iw-iw/zoom)"
    elif move == "升降":
        x = "iw/2-(iw/zoom/2)"
    else:
        x = "iw/2-(iw/zoom/2)"
    if move == "升降":
        y = f"max(ih*0.08-(ih*0.10)*(on/{max(1,frames)}),0)"
    else:
        y = "ih/2-(ih/zoom/2)"
    return (f"scale={w*2}:{h*2},zoompan=z='{z}':x='{x}':y='{y}':"
            f"d={frames}:s={w}x{h}:fps={{fps}}")


def plan(shots, project, opts=None):
    """算时间线：每镜时长、总时长、xfade 偏移。"""
    opts = opts or {}
    fps = int(opts.get("fps") or project.get("fps") or 24)
    total, acc, junc = 0.0, 0.0, []
    for i, s in enumerate(shots):
        d = max(0.3, float(s.get("duration") or 3))
        if i > 0:
            name, td = XFADE.get(s.get("transition") or "硬切", XFADE["硬切"])
            td = min(td, d * 0.5, (float(shots[i-1].get("duration") or 3)) * 0.5)
            junc.append({"i": i, "name": name, "d": td, "offset": max(0.0, acc - td)})
            acc = acc + d - td
        else:
            acc = d
    total = acc
    return {"fps": fps, "total": round(total, 3), "junction": junc,
            "frames": int(round(total * fps))}


def build(shots, project, out_mp4, opts=None, work_dir=None):
    """返回 (cmd, cwd, warnings)。不执行，只出命令。"""
    opts = opts or {}
    warnings = []
    ff = find_ffmpeg()
    if not ff:
        raise RuntimeError("找不到 ffmpeg，无法合成。")

    W, H = canvas(opts.get("aspect") or project.get("aspect") or "16:9",
                  int(opts.get("height") or 1080))
    p = plan(shots, project, opts)
    fps, total = p["fps"], p["total"]

    work_dir = work_dir or os.path.dirname(out_mp4)
    os.makedirs(work_dir, exist_ok=True)
    out_name = os.path.basename(out_mp4)

    inputs, filters = [], []
    n_in = 0  # 显式记录输入序号，避免 -t/-stream_loop 造成索引错位
    PAD = 1.0  # 每段多留 1s 素材尾巴，给 xfade 当手柄，否则帧不够会配置失败

    def add_input(args):
        nonlocal n_in
        inputs.extend(args)
        n_in += 1
        return n_in - 1

    for i, s in enumerate(shots):
        d = max(0.3, float(s.get("duration") or 3))
        seg = d + PAD
        frames = max(1, int(round(seg * fps)))
        vp = s.get("video_path")
        ip = s.get("image_path")

        if vp and os.path.isfile(vp):
            k = add_input(["-t", f"{seg:.3f}", "-i", vp])
            filters.append(
                f"[{k}:v]{_cover(W,H)},setsar=1,format=yuv420p,"
                f"trim=duration={seg:.3f},setpts=PTS-STARTPTS,fps={fps},tpad=stop_mode=clone:stop_duration={PAD:.2f}[v{i}]")
            continue

        png = ip if (ip and os.path.isfile(ip)) else None
        if png is None:
            cand = os.path.join(work_dir, f"_ph{i:03d}.png")
            png = placeholder_png(s, cand, W, H)
            if png:
                warnings.append(f"镜 {s.get('idx')} 无素材，用占位帧")
        if png:
            k = add_input(["-i", png])
            kb = _kb_filter(s.get("move") or "固定", frames, W, H).format(fps=fps)
            filters.append(f"[{k}:v]{kb},setsar=1,format=yuv420p,"
                           f"trim=duration={seg:.3f},setpts=PTS-STARTPTS,fps={fps},tpad=stop_mode=clone:stop_duration={PAD:.2f}[v{i}]")
        else:
            k = add_input(["-f", "lavfi", "-t", f"{seg:.3f}", "-i",
                           f"color=c=0x12131a:s={W}x{H}:r={fps}"])
            filters.append(f"[{k}:v]setsar=1,format=yuv420p,"
                           f"trim=duration={seg:.3f},setpts=PTS-STARTPTS,fps={fps},tpad=stop_mode=clone:stop_duration={PAD:.2f}[v{i}]")

    # --- xfade 链 ---
    prev = "v0"
    for j in p["junction"]:
        i = j["i"]
        lab = f"x{i}"
        filters.append(f"[{prev}][v{i}]xfade=transition={j['name']}:duration={j['d']:.3f}:"
                       f"offset={j['offset']:.3f}[{lab}]")
        prev = lab

    # --- 字幕烧录 ---
    sub_name = None
    if opts.get("burn_subtitles", True) and (opts.get("ass_text") or "").strip():
        sub_name = "_sub.ass"
        with open(os.path.join(work_dir, sub_name), "w", encoding="utf-8") as f:
            f.write(opts["ass_text"])
        filters.append(f"[{prev}]ass={sub_name}[vsub]")
        prev = "vsub"
    elif opts.get("ass_text"):
        warnings.append("未检测到 libass，跳过字幕烧录")

    filters.append(f"[{prev}]fade=t=out:st={max(0,total-0.6):.3f}:d=0.6[vout]")

    # --- 音频 ---
    a_parts, a_labels = [], []
    for i, s in enumerate(shots):
        ap = s.get("audio_path")
        if ap and os.path.isfile(ap):
            k = add_input(["-i", ap])
            st_ms = int(round(_start_of(shots, i, p) * 1000))
            filters.append(f"[{k}:a]aresample=48000,adelay={st_ms}:all=1,"
                           f"apad=whole_dur={total:.3f}[a{i}]")
            a_labels.append(f"a{i}")

    bgm = opts.get("bgm_path")
    if bgm and os.path.isfile(bgm):
        k = add_input(["-stream_loop", "-1", "-i", bgm])
        vol = opts.get("bgm_volume", 0.22)
        filters.append(
            f"[{k}:a]aresample=48000,volume={vol},atrim=0:{total:.3f},"
            f"afade=t=in:st=0:d=1,afade=t=out:st={max(0,total-2):.3f}:d=2[abgm]")
        a_labels.append("abgm")

    aout = None
    if a_labels:
        if len(a_labels) == 1:
            filters.append(f"[{a_labels[0]}]anull[aout]")
        else:
            mix = "".join(f"[{l}]" for l in a_labels)
            filters.append(f"{mix}amix=inputs={len(a_labels)}:normalize=0:duration=longest[aout]")
        aout = "aout"

    cmd = [ff, "-y", "-hide_banner", "-loglevel", "error", "-stats"]
    cmd += inputs
    cmd += ["-filter_complex", ";".join(filters), "-map", "[vout]"]
    if aout:
        cmd += ["-map", f"[{aout}]", "-c:a", "aac", "-b:a", "192k", "-ar", "48000"]
    cmd += ["-c:v", "libx264", "-preset", opts.get("preset", "medium"),
            "-crf", str(opts.get("crf", 18)), "-pix_fmt", "yuv420p",
            "-r", str(fps), "-t", f"{total:.3f}", "-movflags", "+faststart", out_name]
    return cmd, work_dir, warnings, {"w": W, "h": H, "fps": fps, "total": total}


def _start_of(shots, i, p):
    """第 i 镜在时间线上的起始时刻（已扣除转场重叠）。"""
    t = 0.0
    for k in range(i):
        t += max(0.3, float(shots[k].get("duration") or 3))
        for j in p["junction"]:
            if j["i"] == k + 1:
                t -= j["d"]
    return max(0.0, t)


def run(cmd, cwd, on_line=None):
    """执行 ffmpeg，逐行回吐 stderr 的 stats。返回 (ok, log)。"""
    buf = []
    try:
        proc = subprocess.Popen(cmd, cwd=cwd, stdout=subprocess.PIPE,
                                stderr=subprocess.STDOUT, text=True,
                                encoding="utf-8", errors="replace", bufsize=1)
        for line in proc.stdout:
            line = line.rstrip()
            if not line:
                continue
            buf.append(line)
            if on_line:
                on_line(line)
        proc.wait()
        return proc.returncode == 0, "\n".join(buf)
    except Exception as e:
        return False, "\n".join(buf) + f"\n[启动失败] {e}"