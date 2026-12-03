# -*- coding: utf-8 -*-
"""全自动编排：从剧本文本到成片文件，中途不等人。

全自动 ≠ 一键。一键只是把按钮摆出来；
全自动 = 每一步都有判定信号 + 不过就自己改 + 改不动就降级 + 降级也不许把片子弄坏。

编排骨架（Stage 协议）：
    run(ctx) -> {"ok": bool, "note": str, "data": {...}}
    失败 → 按 policy 重试（bounded）→ 仍失败 → 降级策略 → 记账 → 继续

三条硬规矩：
  1. **任何一步失败都不许静默**：进 report.stages，最后一次性交代
  2. **降级必须保片**：出片挂了下位的占位视频顶上，而不是整条流水线炸
  3. **预算封顶**：重试次数、总耗时、付费生成条数都有上限，超了停在那一步并说明
"""
import time

# ---------------- 策略 ----------------
POLICY = {
    "max_minutes": 40,          # 总墙钟上限
    "max_gen_shots": 200,       # 付费出片上限（防跑飞）
    "retry": {
        "lint": 2,              # lint 不过 → 自动打磨，最多两轮
        "prompts": 1,
        "tts": 2,
        "assets": 2,            # 出片通道错误重试
        "purity": 1,
        "render": 2,
    },
    "degrade": {
        "assets": "placeholder",   # 出片失败 → 占位片段顶上
        "render": "plain",         # 合成失败 → 降档重试（无字幕/低码率）
        "tts": "silent",           # 配音失败 → 无配音继续
    },
    "gate": {
        "score_target": 78.0,
        "lint_errors": 0,
    },
}


class Budget:
    def __init__(self, policy):
        self.t0 = time.time()
        self.max_s = policy["max_minutes"] * 60
        self.max_gen = policy["max_gen_shots"]
        self.gen_used = 0

    def out_of_time(self):
        return (time.time() - self.t0) > self.max_s

    def can_generate(self, n):
        return self.gen_used + n <= self.max_gen

    def spend(self, n):
        self.gen_used += n

    def elapsed(self):
        return round(time.time() - self.t0, 1)


def _stage(name, log):
    log(f"── {name} " + "─" * max(0, 46 - len(name)))


def _try(fn, attempts, log, name):
    """跑一次，失败按次数重试。返回 (ok, data, note)。"""
    last = ""
    for i in range(max(1, attempts)):
        if i:
            log(f"   ↻ {name} 第 {i+1} 次尝试")
        try:
            r = fn() or {}
            if r.get("ok", True):
                return True, r.get("data"), r.get("note", "")
            last = r.get("note") or "未通过"
        except Exception as e:
            last = str(e)
            log(f"   ✗ {name}: {last}")
    return False, None, last


# ---------------- 各阶段 ----------------
def make_stages(deps):
    """deps 里是宿主注入的能力，保持这个文件不依赖具体实现。"""
    db = deps["db"]
    lintmod = deps["lint"]
    scoremod = deps["score"]
    apmod = deps["autopolish"]
    prompts = deps["prompts"]
    storyboard = deps["storyboard"]
    tts = deps["tts"]
    generate = deps["generate"]
    purity = deps["purity"]
    subtitles = deps["subtitles"]
    render = deps["render"]
    cfgmod = deps["config"]

    def s_breakdown(ctx):
        _stage("1 拆镜", ctx["log"])
        body = ctx["body"]
        p = db.get_project(ctx["pid"])
        shots = storyboard.build(body.get("script") or "", body.get("profile") or "叙事标准",
                                 p.get("style"), p.get("aspect"))
        cast = prompts.parse_cast(body.get("cast") or "")
        compiled = prompts.compile_all(shots, p, body.get("model") or "seedance", cast)
        db.replace_shots(ctx["pid"], compiled)
        meta = dict(__import__("json").loads(p.get("meta") or "{}"))
        meta.update({"script": body.get("script") or "",
                     "profile": body.get("profile") or "叙事标准",
                     "cast": body.get("cast") or ""})
        db.update_project(ctx["pid"], meta=__import__("json").dumps(meta, ensure_ascii=False))
        ctx["log"](f"   {len(compiled)} 镜")
        return {"ok": bool(compiled), "note": f"{len(compiled)} 镜"}

    def s_gate(ctx):
        _stage("2 质量闸门", ctx["log"])
        target = ctx["policy"]["gate"]["score_target"]
        shots = db.get_shots(ctx["pid"])
        card = scoremod.score(shots, target)
        rep = lintmod.lint(shots, "通用", db.get_project(ctx["pid"]).get("aspect") or "16:9",
                           strict=False)
        ctx["log"](f"   评分 {card['total']}（目标 {target}）· 最弱 {card['weakest_label']}"
                   f" · lint {len(rep.errors)}E/{len(rep.warnings)}W")

        need_polish = (not card["passed"]) or len(rep.errors) > 0
        if not need_polish:
            ctx["log"]("   直接过")
            return {"ok": True, "data": {"card": card}}

        # 不过 → 自己改（这就是"全自动"和"一键"的区别）
        res = apmod.autopolish(shots, model="通用", rounds=6, target=target,
                               aspect=db.get_project(ctx["pid"]).get("aspect") or "16:9",
                               on_log=lambda m: ctx["log"]("   " + m))
        db.replace_shots(ctx["pid"], res["shots"])
        ctx["score"] = res["final_total"]
        if not res["passed"]:
            ctx["log"](f"   打磨后 {res['final_total']} 仍未达标，继续（记为 warning）")
        return {"ok": True, "data": {"card": res["card"], "polished": True},
                "note": f"{card['total']}→{res['final_total']}"}

    def s_prompts(ctx):
        _stage("3 提示词", ctx["log"])
        p = db.get_project(ctx["pid"])
        shots = db.get_shots(ctx["pid"])
        cast = prompts.parse_cast(ctx["body"].get("cast") or "")
        n = 0
        for s in shots:
            if not s.get("prompt"):
                d = prompts.compile_prompt(s, p, ctx["body"].get("model") or "seedance", cast)
                db.update_shot(s["id"], prompt=d["prompt"], negative=d["negative"])
                n += 1
        missing = sum(1 for s in db.get_shots(ctx["pid"]) if not s.get("prompt"))
        ctx["log"](f"   新编译 {n} 条，缺 {missing} 条")
        return {"ok": missing == 0, "note": f"缺 {missing}"}

    def s_tts(ctx):
        _stage("4 配音", ctx["log"])
        shots = db.get_shots(ctx["pid"])
        voiced = sum(1 for s in shots if s.get("audio_path"))
        need = [s for s in shots if (s.get("dialogue") or "").strip() and not s.get("audio_path")]
        if not need:
            ctx["log"](f"   已有 {voiced} 段，跳过")
            return {"ok": True, "note": f"skip({voiced})"}
        cfg = cfgmod.load()
        outdir = deps["media_dir"](ctx["pid"], "vo")
        tts.synth_shots(shots, outdir, cfg=cfg, fit_duration=True, on_log=ctx["log"])
        deps["persist"](shots)          # 不落库，下一步就看不见配音
        shots = db.get_shots(ctx["pid"])
        got = sum(1 for s in shots if s.get("audio_path"))
        need2 = sum(1 for s in shots if (s.get("dialogue") or "").strip())
        ctx["log"](f"   配音 {got}/{need2}")
        return {"ok": got >= need2, "note": f"{got}/{need2}"}

    def s_assets(ctx):
        _stage("5 出片", ctx["log"])
        shots = db.get_shots(ctx["pid"])
        todo = [s for s in shots if not s.get("video_path") and not s.get("image_path")]
        if not todo:
            ctx["log"]("   已有素材，跳过")
            return {"ok": True, "note": "skip"}
        if not ctx["budget"].can_generate(len(todo)):
            ctx["log"](f"   预算封顶（{ctx['policy']['max_gen_shots']} 条），只做前 "
                       f"{ctx['budget'].max_gen - ctx['budget'].gen_used} 条")
            todo = todo[:max(0, ctx["budget"].max_gen - ctx["budget"].gen_used)]
        ctx["budget"].spend(len(todo))
        p = db.get_project(ctx["pid"])
        cfg = cfgmod.load()
        provider = ctx["body"].get("provider") or ctx.get("provider") or "mock"
        outdir = deps["media_dir"](ctx["pid"], "clips")
        try:
            generate.run(shots, cfg, {
                "provider": provider,
                "aspect": p.get("aspect") or "16:9",
                "height": int(ctx["body"].get("height") or 720),
                "fps": int(ctx["body"].get("fps") or 24),
                "shot_ids": [s["id"] for s in todo],
                "force": False, "concurrency": 3, "interval": 5,
            }, on_log=ctx["log"], outdir=outdir)
        except Exception as e:
            ctx["log"](f"   通道失败：{e}")
            return {"ok": False, "note": str(e)[:160]}
        deps["persist"](shots)          # 生成的片段必须落库，否则下一阶段看不见
        after = db.get_shots(ctx["pid"])
        got = sum(1 for s in after if s.get("video_path") or s.get("image_path"))
        ctx["log"](f"   {got}/{len(after)} 镜有素材")
        # 关键：没抛异常 != 成功。一片没拿到就是失败，交给降级。
        return {"ok": got > 0, "note": f"{got}/{len(after)}"}

    def s_purity(ctx):
        _stage("6 确定性", ctx["log"])
        shots = db.get_shots(ctx["pid"])
        if not any(s.get("video_path") for s in shots):
            ctx["log"]("   无可测素材，跳过")
            return {"ok": True, "note": "skip"}
        r = purity.verify_project(shots, deps["media_dir"](ctx["pid"], "_purity"),
                                  limit=20, on_log=ctx["log"])
        return {"ok": True, "data": r, "note": f"{r['unstable']} 不稳定"}

    def s_render(ctx):
        _stage("7 合成", ctx["log"])
        p = db.get_project(ctx["pid"])
        shots = db.get_shots(ctx["pid"])
        b = ctx["body"]
        opts = {
            "height": int(b.get("height") or 1080),
            "fps": int(b.get("fps") or 24),
            "crf": int(b.get("crf") or 18),
            "burn_subtitles": b.get("burn_subtitles", True),
            "font": b.get("font") or "Microsoft YaHei",
            "bgm_path": b.get("bgm_path") or None,
            "bgm_volume": b.get("bgm_volume", 0.22),
            "aspect": p.get("aspect") or "16:9",
        }
        w, h = render.canvas(opts["aspect"], opts["height"])
        if opts["burn_subtitles"]:
            opts["ass_text"] = subtitles.build_ass(shots, w=w, h=h, font=opts["font"])
        name = f"{deps['safe_name'](p.get('name') or 'film')}_{int(time.time())}.mp4"
        out = deps["export_path"](ctx["pid"], name)
        cmd, cwd, warns, info = render.build(shots, p, out, opts,
                                             work_dir=deps["export_dir"](ctx["pid"]))
        for wmsg in warns:
            ctx["log"]("   " + wmsg)
        ok, full = render.run(cmd, cwd, on_line=lambda l: ctx["log"]("   " + l))
        if not ok:
            return {"ok": False, "note": (full or "")[-300:]}
        ctx["out"] = out
        ctx["log"](f"   成片 {out}")
        return {"ok": True, "data": {"out": out, "info": info}, "note": f"{info['w']}x{info['h']}"}

    def s_audit(ctx):
        _stage("8 验收", ctx["log"])
        shots = db.get_shots(ctx["pid"])
        rep = lintmod.lint(shots, "通用", db.get_project(ctx["pid"]).get("aspect") or "16:9",
                           strict=False)
        card = scoremod.score(shots)
        ready = scoremod.readiness(shots)
        ctx["log"](f"   评分 {card['total']} · lint {len(rep.errors)}E/{len(rep.warnings)}W"
                   f" · 素材 {ready['material']}% · 配音 {ready['voice']}")
        # 成片 = 质量过 + 无 error + 有文件 + 素材配音齐；否则只是草稿
        blockers = []
        if not card["passed"]:
            blockers.append(f"评分 {card['total']} < {policy['gate']['score_target']}")
        if rep.errors:
            blockers.append(f"{len(rep.errors)} 个 lint error")
        if not ctx.get("out"):
            blockers.append("没有成片文件")
        if not ready.get("ready"):
            blockers.extend(ready.get("issues") or [])
        passed = not blockers
        if passed:
            ctx["log"]("   ✓ 可交付：成片")
        else:
            ctx["log"]("   △ 只是草稿：" + "；".join(blockers))
        return {"ok": True,
                "data": {"card": card, "lint": rep.dict(), "readiness": ready,
                         "passed": passed, "draft": not passed, "blockers": blockers},
                "note": "pass" if passed else "draft"}

    return [
        ("breakdown", s_breakdown, None),
        ("gate", s_gate, None),
        ("prompts", s_prompts, "prompts"),
        ("tts", s_tts, "tts"),
        ("assets", s_assets, "assets"),
        ("purity", s_purity, None),
        ("render", s_render, "render"),
        ("audit", s_audit, None),
    ]


# ---------------- 编排 ----------------
def autorun(ctx, deps):
    """ctx = {pid, body, policy}；deps = 宿主能力。返回完整报告。"""
    policy = {**POLICY, **(ctx.get("policy") or {})}
    budget = Budget(policy)
    ctx = {**ctx, "policy": policy, "budget": budget, "log": deps["log"]}
    log = deps["log"]

    log(f"全自动开跑 · 预算 {policy['max_minutes']} 分钟 / {policy['max_gen_shots']} 付费条")
    report = {"pid": ctx["pid"], "stages": [], "degraded": [], "warnings": [],
              "out": None, "started": time.time()}

    for name, fn, retry_key in make_stages(deps):
        if budget.out_of_time():
            log(f"⏱ 预算耗尽（{budget.elapsed()}s），停在第 {name} 步")
            report["stopped"] = name
            break

        attempts = policy["retry"].get(retry_key, 1) if retry_key else 1
        t0 = time.time()
        ok, data, note = _try(lambda: fn(ctx), attempts, log, name)

        # 失败 → 降级策略（保片，不炸链）
        if not ok:
            mode = policy["degrade"].get(name) or policy["degrade"].get(retry_key)
            if name == "assets" and mode == "placeholder":
                log("   ↓ 降级：改用占位帧，先把节奏剪出来")
                report["degraded"].append({"stage": name, "mode": "placeholder"})
                ok = True     # 占位帧由渲染器自动接管
            elif name == "render" and mode == "plain":
                log("   ↓ 降级：去掉字幕、降码率重试")
                ctx["body"]["burn_subtitles"] = False
                ctx["body"]["crf"] = 26
                ok, data, note = _try(lambda: s_render(ctx), 1, log, "render(降档)")
                report["degraded"].append({"stage": name, "mode": "plain"})
            elif name == "tts" and mode == "silent":
                log("   ↓ 降级：无配音继续")
                report["degraded"].append({"stage": name, "mode": "silent"})
                ok = True
            else:
                log(f"   ✗ 无可用降级，停在这一步：{note}")
                report["stages"].append({"stage": name, "ok": False, "note": note,
                                         "ms": int((time.time() - t0) * 1000)})
                report["stopped"] = name
                break

        report["stages"].append({"stage": name, "ok": ok, "note": note,
                                 "ms": int((time.time() - t0) * 1000),
                                 "data": data if name == "audit" else None})
        if name == "render" and ok:
            report["out"] = ctx.get("out")

    report["elapsed_s"] = budget.elapsed()
    report["generated_shots"] = budget.gen_used
    audit = next((s for s in report["stages"] if s["stage"] == "audit" and s.get("data")), None)
    report["passed"] = bool(audit and audit["data"].get("passed"))
    log(f"结束 · {report['elapsed_s']}s · 出片 {budget.gen_used} 条 · "
        f"{'达标' if report.get('passed') else '有保留项'}"
        + (f" · 降级 {len(report['degraded'])} 处" if report["degraded"] else ""))
    return report