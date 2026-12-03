"""subtitle_produce.py — 翻译助手(Subtitle Studio)端到端 CLI 宏 + 进度数据分析 + 批量。

对标短剧 storyboard:翻译助手是
三大助手里唯一缺 CLI 宏动词的,本模块补齐,让控制台派的翻译任务能**一条命令**跑完
``(上传?)→转录→选主语言→翻译→导出``,并给控制台**对接口径**的进度数据分析。

设计原则(遵 docs/LLM_FEATURE_CLI_VERIFICATION.md + 控制台 STANDARD §5/§8/§19):
  · 复用**真实端点**(embedded fake 或 --server 真后端),不另造逻辑;
  · 异步任务**内部轮询**到完成 —— 字幕转录/翻译是后台任务(POST /transcribe 立即返回,
    状态在 POST /api/subtitle/get 上,完成态 ``transcribed``/``ready``;通用 GET 式
    ``--wait`` 探不到,故宏自带 POST 轮询器);
  · 逐阶段打印「产物 → 校验 → 应用后状态」,结构化攒进 Report(``--json`` 喂控制台);
  · 退出码 0=全通 / 2=契约失败 / 1=没跑起来(与 cli 对齐)。

用法(经 ``python -m cli subtitle <action>`` 转发,亦可直接 ``python -m scripts.subtitle_produce``):
  adudir subtitle run    --server $URL --token $TOK --project p1 --source a.mp3 --target en
  adudir subtitle status --server $URL --token $TOK --project p1 --json
  adudir subtitle batch  --server $URL --token $TOK --projects p1,p2,p3 --target en --json
  adudir subtitle descriptor                  # 输出控制台 ModuleDescriptor(§5),给对接窗口
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path
from typing import Any, cast

# 允许 `python -m scripts.subtitle_produce` 与 `python -m cli subtitle …` 两种入口。
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

# ── 控制台 ModuleDescriptor(对齐 STANDARD §5;落地 seed 的模块 key = "translation")──
# 代码核实自 backend/handlers/subtitle_handler.py 的真实流水线:
#   上传 → 转录(异步,可断点续传) → 选主语言 → 翻译(异步,可只补缺译) → 导出(多语)。
# 卡点:转录覆盖率/失败分块人工确认 · 翻译低置信/缺译人工补译。
# 翻译模块无数值评分(控制台 seed translation 板块 score_pass=0),故不带 scoring;
# 覆盖率/低置信由 status 数据分析暴露,作机器门信号。
SUBTITLE_DESCRIPTOR: dict[str, Any] = {
    "module": "translation",
    "displayName": "翻译助手(字幕本地化)",
    "version": "1.0",
    "unitLabel": "工程",
    "stages": [
        {"key": "upload", "label": "上传源", "worker": "app", "gate": "auto"},
        {"key": "transcribe", "label": "多语转录", "worker": "app", "gate": "auto"},
        {"key": "confirm", "label": "转录校对", "worker": "claude", "gate": "review"},
        {"key": "translate", "label": "翻译", "worker": "claude", "gate": "auto"},
        {"key": "export", "label": "导出字幕", "worker": "app", "gate": "auto"},
    ],
    "artifactTypes": ["subtitle"],
    "reviewGates": [
        {"stage": "confirm", "criteria": "转录覆盖率 <95% 或有失败分块 → 人工确认/续传"},
        {"stage": "translate", "criteria": "低置信/缺译段 >0 → 人工补译"},
    ],
    "unitDoneStatus": "ready",   # §19:翻译=一个工程 ready 即一个内容单位
    "agentTools": [
        "adudir subtitle run", "adudir subtitle status", "adudir subtitle batch",
        "adudir subtitle descriptor", "adudir verify subtitle",
    ],
    "autoResolvePolicy": "pass-auto-else-review",
}

# 后台任务进行中的 status(轮询时表示"还没完")。其余即终态。
_INFLIGHT = frozenset({"uploading", "transcribing", "translating", "exporting"})
# 字幕导出格式 → 默认 srt。
_DEFAULT_FORMAT = "srt"


# ── 动态 JSON 收敛(pyright strict 友好)────────────────────────────────────
def _as_dict(x: Any) -> dict[str, Any]:
    return cast("dict[str, Any]", x) if isinstance(x, dict) else {}


def _as_list(x: Any) -> list[Any]:
    return cast("list[Any]", x) if isinstance(x, list) else []


def _post(client: Any, path: str, body: dict[str, Any]) -> tuple[int, dict[str, Any]]:
    r = client.post(path, json=body)
    try:
        j: Any = r.json()
    except Exception:
        j = None
    return int(r.status_code), _as_dict(j)


# ── 逐阶段报告(结构化供 --json 喂控制台)────────
class Report:
    def __init__(self, quiet: bool = False) -> None:
        self.issues: list[str] = []
        self.quiet = quiet
        self.stages: list[dict[str, Any]] = []

    def _p(self, s: str) -> None:
        if not self.quiet:
            print(s)

    def stage(self, name: str) -> None:
        self.stages.append({"stage": name, "ok": True, "notes": []})
        self._p(f"\n\033[1m▸ {name}\033[0m")

    def _note(self, msg: str) -> None:
        if self.stages:
            cast("list[str]", self.stages[-1]["notes"]).append(msg)

    def ok(self, msg: str) -> None:
        self._note(msg)
        self._p(f"  ✓ {msg}")

    def info(self, msg: str) -> None:
        self._note(msg)
        self._p(f"    {msg}")

    def fail(self, msg: str) -> None:
        self.issues.append(msg)
        if self.stages:
            self.stages[-1]["ok"] = False
        self._note(msg)
        self._p(f"  ✗ {msg}")


# ── 字幕异步轮询器(POST /get;通用 GET 式 --wait 探不到 POST 状态端点)──────
def wait_subtitle(
    client: Any, project_id: str, *,
    timeout_s: float = 1800.0, interval_s: float = 2.0,
) -> dict[str, Any]:
    """轮询 POST /api/subtitle/get 直到 status 离开 in-flight 集(转录/翻译完成或失败)。

    返回最后一次拿到的工程 dict(含终态 status)。超时则带 ``_timeout: True``。
    后台任务在 app 进程内跑(embedded TestClient 与真后端皆然),故轮询通用。
    """
    deadline = time.monotonic() + timeout_s
    last: dict[str, Any] = {}
    while time.monotonic() < deadline:
        sc, body = _post(client, "/api/subtitle/get", {"project_id": project_id})
        if sc >= 400:
            return {"status": "error", "error_message": f"get HTTP {sc}", "_http": sc}
        last = body
        if str(body.get("status", "")) not in _INFLIGHT:
            return body
        time.sleep(interval_s)
    last["_timeout"] = True
    return last


# ── 进度数据分析(控制台对接口径)────────────────────────────────────────────
_PIPELINE_STAGE = {  # 工程 status → descriptor stage key
    "empty": "upload", "uploading": "upload",
    "transcribing": "transcribe", "transcribed": "confirm",
    "translating": "translate", "ready": "export", "exporting": "export",
    "error": "error",
}
_CONSOLE_STATUS = {  # 工程 status → 控制台 Task.status(STANDARD §6)
    "empty": "pending", "uploading": "running",
    "transcribing": "running", "transcribed": "awaiting_review",
    "translating": "running", "ready": "done", "exporting": "running",
    "error": "failed",
}


def analyze_project(client: Any, project_id: str) -> dict[str, Any]:
    """读一个翻译工程,产出**机读的进度/数据分析**(控制台板块 KPI + 驱动决策依据)。

    覆盖:pipeline 阶段、状态、覆盖率、段数、检测/主语言、各语言译完度、低置信数、
    失败分块、导出数、内容单位是否完成 —— 控制台据此显示翻译板块进度、决定卡点。
    """
    sc, p = _post(client, "/api/subtitle/get", {"project_id": project_id})
    if sc >= 400:
        return {"projectId": project_id, "found": False, "httpStatus": sc}

    status = str(p.get("status", "empty"))
    segments = _as_list(p.get("segments"))
    n_seg = len(segments)
    duration_ms = int(p.get("source_duration_ms") or 0)
    primary = p.get("primary_language")
    detected = [str(x) for x in _as_list(p.get("detected_languages"))]
    failures = _as_list(p.get("transcribe_failures"))
    verified = bool(p.get("transcribe_complete_verified"))

    # 覆盖率:最后一段终点 / 源时长。
    coverage_pct: float | None = None
    if duration_ms > 0 and segments:
        last_end = max(int(_as_dict(s).get("end_ms") or 0) for s in segments)
        coverage_pct = round(min(100.0, last_end / duration_ms * 100.0), 1)

    # 主语言译完度 + 低置信/缺译。
    primary_done = primary_total = low_conf = 0
    if primary:
        for s in segments:
            sd = _as_dict(s)
            if str(sd.get("source_lang")) == primary:
                continue  # 同语言无需翻译
            primary_total += 1
            translated = str(_as_dict(sd.get("translations")).get(str(primary), "") or "").strip()
            if translated:
                primary_done += 1
            if bool(sd.get("low_confidence")) or not translated:
                low_conf += 1
    translate_pct = round(primary_done / primary_total * 100.0, 1) if primary_total else None

    return {
        "projectId": project_id,
        "found": True,
        "module": "translation",
        "status": status,
        "stage": _PIPELINE_STAGE.get(status, status),
        "consoleStatus": _CONSOLE_STATUS.get(status, status),
        "unitReady": status == "ready",       # §19 内容单位:工程 ready
        "isUnit": True,
        "sourceFilename": p.get("source_filename"),
        "sourceDurationMs": duration_ms,
        "segmentCount": n_seg,
        "detectedLanguages": detected,
        "primaryLanguage": primary,
        "coveragePct": coverage_pct,
        "transcribeVerified": verified,
        "failedChunks": len(failures),
        "translatePct": translate_pct,        # 主语言译完百分比(None=未选主语言)
        "lowConfidenceOrMissing": low_conf,
        "exportCount": len(_as_list(p.get("exports"))),
        "error": p.get("error_message"),
        # 卡点信号(控制台 reviewGate 用):覆盖不全/有失败分块 → 转录校对;有缺译 → 补译。
        "needsTranscribeReview": (not verified) or len(failures) > 0
                                 or (coverage_pct is not None and coverage_pct < 95.0),
        "needsTranslateReview": low_conf > 0,
    }


# ── 端到端宏:run ───────────────────────────────────────────────────────────
def _infer_source_kind(path: str) -> str:
    ext = Path(path).suffix.lower()
    return "video" if ext in {".mp4", ".mov", ".webm", ".mkv", ".avi"} else "audio"


def run_pipeline(
    client: Any, *, project_id: str, source: str | None = None,
    target_lang: str = "", export_format: str = _DEFAULT_FORMAT,
    additional_langs: list[str] | None = None,
    timeout_s: float = 1800.0, rep: Report | None = None,
) -> dict[str, Any]:
    """驱动 (上传?)→转录→选主语言→翻译→导出 到完成。返回结果 dict。

    ``source`` 给定则先上传(multipart);否则要求工程已有源(GUI/前序已传)。
    ``target_lang`` 空 → 用检测到的主语言(纯转录+原样导出场景)。
    """
    rep = rep or Report()
    result: dict[str, Any] = {"projectId": project_id, "ok": False, "exportPath": None}

    # 1. 确保工程存在
    rep.stage("1. 工程")
    sc, _ = _post(client, "/api/subtitle/get-or-create", {"project_id": project_id})
    if sc >= 400:
        rep.fail(f"get-or-create HTTP {sc}")
        return result
    rep.ok(f"工程 {project_id} 就绪")

    # 2. 上传源(可选)
    if source:
        rep.stage("2. 上传源")
        src = Path(source)
        if not src.is_file():
            rep.fail(f"源文件不存在: {source}")
            return result
        kind = _infer_source_kind(source)
        try:
            with src.open("rb") as fh:
                r = client.post(
                    "/api/subtitle/upload-source",
                    data={"project_id": project_id, "source_kind": kind},
                    files={"file": (src.name, fh, "application/octet-stream")},
                )
        except Exception as exc:  # noqa: BLE001
            rep.fail(f"上传请求失败: {type(exc).__name__}: {exc}")
            return result
        if int(r.status_code) >= 400:
            rep.fail(f"upload-source HTTP {r.status_code}: {r.text[:120]}")
            return result
        rep.ok(f"已上传 {src.name}（{kind}）")

    # 源存在性校验
    sc, p = _post(client, "/api/subtitle/get", {"project_id": project_id})
    if not p.get("source_path"):
        rep.fail("工程无源文件 —— 用 --source 指定，或先在 GUI 上传")
        return result

    # 3. 转录(异步 → 轮询到完成)
    rep.stage("3. 转录")
    sc, body = _post(client, "/api/subtitle/transcribe", {"project_id": project_id})
    if sc >= 400:
        rep.fail(f"transcribe HTTP {sc}: {str(body)[:120]}")
        return result
    p = wait_subtitle(client, project_id, timeout_s=timeout_s)
    if p.get("_timeout"):
        rep.fail("转录轮询超时")
        return result
    if str(p.get("status")) == "error":
        rep.fail(f"转录失败: {p.get('error_message')}")
        return result
    segs = _as_list(p.get("segments"))
    if not segs:
        rep.fail("转录后零段 —— 无可翻译内容")
        return result
    rep.ok(f"转录完成 {len(segs)} 段 · 检测语言 {p.get('detected_languages')}")
    fails = _as_list(p.get("transcribe_failures"))
    if fails:
        rep.info(f"⚠ {len(fails)} 个失败分块(可 resume 续传补洞)")

    # 4. 选主语言(目标语言)
    effective_target = target_lang or str(p.get("primary_language") or "")
    if target_lang:
        rep.stage("4. 选主语言")
        sc, body = _post(client, "/api/subtitle/set-primary-language",
                         {"project_id": project_id, "primary_language": target_lang})
        if sc >= 400:
            rep.fail(f"set-primary-language HTTP {sc}")
            return result
        rep.ok(f"主语言 → {target_lang}")

    # 5. 翻译(异步 → 轮询)。目标==源语言时翻译是恒等映射,仍走端点保持一致。
    rep.stage("5. 翻译")
    sc, body = _post(client, "/api/subtitle/translate",
                     {"project_id": project_id, **({"target_lang": effective_target} if effective_target else {})})
    if sc >= 400:
        rep.fail(f"translate HTTP {sc}: {str(body)[:120]}")
        return result
    p = wait_subtitle(client, project_id, timeout_s=timeout_s)
    if p.get("_timeout"):
        rep.fail("翻译轮询超时")
        return result
    if str(p.get("status")) == "error":
        rep.fail(f"翻译失败: {p.get('error_message')}")
        return result
    info = analyze_project(client, project_id)
    rep.ok(f"翻译完成 · 译完 {info.get('translatePct')}% · 低置信/缺译 {info.get('lowConfidenceOrMissing')}")
    if info.get("lowConfidenceOrMissing"):
        rep.info("⚠ 有低置信/缺译段(控制台可走补译卡点)")

    # 6. 导出
    rep.stage("6. 导出")
    export_body: dict[str, Any] = {"project_id": project_id, "format": export_format}
    if effective_target and export_format != "json":
        export_body["target_lang"] = effective_target
    if additional_langs:
        export_body["additional_langs"] = additional_langs
    sc, body = _post(client, "/api/subtitle/export", export_body)
    if sc >= 400:
        rep.fail(f"export HTTP {sc}: {str(body)[:120]}")
        return result
    export_path = str(body.get("file_path") or "")
    if not export_path:
        rep.fail("导出未返回 file_path")
        return result
    rep.ok(f"导出 {export_format} → {export_path}")

    result.update({"ok": not rep.issues, "exportPath": export_path,
                   "status": info.get("status"), "unitReady": info.get("unitReady"),
                   "analysis": info})
    return result


# ── 批量:一组工程容错跑 + 聚合(§15 通用批量 runner 的翻译实现)──────────────
def run_batch(
    client: Any, *, project_ids: list[str], target_lang: str = "",
    export_format: str = _DEFAULT_FORMAT, timeout_s: float = 1800.0,
    quiet: bool = False,
) -> dict[str, Any]:
    """对一组工程逐个跑 run;**单条容错**(一个失败不卡整批),聚合进度/结果。"""
    items: list[dict[str, Any]] = []
    ok_n = 0
    for pid in project_ids:
        if not quiet:
            print(f"\n\033[1m═══ 工程 {pid} ═══\033[0m")
        rep = Report(quiet=quiet)
        try:
            res = run_pipeline(client, project_id=pid, target_lang=target_lang,
                               export_format=export_format, timeout_s=timeout_s, rep=rep)
            res["issues"] = list(rep.issues)
        except Exception as exc:  # noqa: BLE001 — 单条隔离,绝不卡整批(STANDARD §9.5)
            res = {"projectId": pid, "ok": False, "exportPath": None,
                   "issues": [f"未捕获异常: {type(exc).__name__}: {exc}"]}
        if res.get("ok"):
            ok_n += 1
        items.append(res)
    return {"total": len(project_ids), "ok": ok_n, "failed": len(project_ids) - ok_n, "items": items}


# ── CLI 入口(经 `python -m cli subtitle` 转发,也可直接 -m scripts.subtitle_produce)──
def main(argv: list[str] | None = None, *, client: Any | None = None) -> int:
    ap = argparse.ArgumentParser(prog="adudir subtitle", description="翻译助手端到端 CLI")
    ap.add_argument("action", choices=["run", "status", "batch", "descriptor"])
    ap.add_argument("--project", help="工程 id(run/status)")
    ap.add_argument("--projects", help="批量:逗号分隔工程 id")
    ap.add_argument("--source", help="run:源文件路径(省略则用工程已有源)")
    ap.add_argument("--target", default="", help="目标语言(en/ja/…;省略=用检测主语言)")
    ap.add_argument("--format", default=_DEFAULT_FORMAT, help="导出格式 srt/vtt/txt/json")
    ap.add_argument("--timeout", type=float, default=1800.0, help="异步轮询超时秒(默认 1800)")
    ap.add_argument("--json", action="store_true", help="机读 JSON 输出(给控制台/脚本)")
    # transport(独立入口用;经 cli 转发时由调用方传 client)
    ap.add_argument("--server")
    ap.add_argument("--embedded", action="store_true")
    ap.add_argument("--real-llm", action="store_true")
    ap.add_argument("--token")
    args = ap.parse_args(argv)

    if args.action == "descriptor":
        print(json.dumps(SUBTITLE_DESCRIPTOR, ensure_ascii=False, indent=None if args.json else 2))
        return 0

    def _run(c: Any) -> int:
        if args.action == "run":
            if not args.project:
                print("run 需要 --project", file=sys.stderr)
                return 1
            rep = Report(quiet=args.json)
            res = run_pipeline(c, project_id=args.project, source=args.source,
                               target_lang=args.target, export_format=args.format,
                               timeout_s=args.timeout, rep=rep)
            if args.json:
                print(json.dumps({"result": res, "stages": rep.stages}, ensure_ascii=False))
            else:
                print("\n" + "=" * 56)
                print("✅ 翻译工程完成" if res.get("ok") else f"❌ {len(rep.issues)} 项失败")
            return 0 if res.get("ok") else 2
        if args.action == "status":
            if not args.project:
                print("status 需要 --project", file=sys.stderr)
                return 1
            info = analyze_project(c, args.project)
            if args.json:
                print(json.dumps(info, ensure_ascii=False))
            else:
                _print_status_human(info)
            return 0 if info.get("found") else 1
        if args.action == "batch":
            if not args.projects:
                print("batch 需要 --projects", file=sys.stderr)
                return 1
            pids = [s.strip() for s in args.projects.split(",") if s.strip()]
            agg = run_batch(c, project_ids=pids, target_lang=args.target,
                            export_format=args.format, timeout_s=args.timeout, quiet=args.json)
            if args.json:
                print(json.dumps(agg, ensure_ascii=False))
            else:
                print(f"\n{'=' * 56}\n批量完成 {agg['ok']}/{agg['total']} 通过 · {agg['failed']} 失败")
            return 0 if agg["failed"] == 0 else 2
        return 1

    if client is not None:
        return _run(client)
    from cli.transport import transport
    with transport(server=args.server, embedded=args.embedded,
                   real_llm=args.real_llm, token=args.token,
                   timeout=max(args.timeout, 300.0)) as c:
        return _run(c)


def _print_status_human(info: dict[str, Any]) -> None:
    if not info.get("found"):
        print(f"  工程 {info.get('projectId')} 不存在(HTTP {info.get('httpStatus')})")
        return
    print(f"  工程 {info['projectId']} · {info['status']} · stage={info['stage']} → 控制台 {info['consoleStatus']}")
    print(f"  段数 {info['segmentCount']} · 覆盖率 {info.get('coveragePct')}% · 失败分块 {info['failedChunks']}")
    print(f"  检测语言 {info['detectedLanguages']} · 主语言 {info.get('primaryLanguage')}")
    print(f"  译完 {info.get('translatePct')}% · 低置信/缺译 {info['lowConfidenceOrMissing']} · 导出 {info['exportCount']}")
    print(f"  内容单位完成: {'是' if info['unitReady'] else '否'}"
          f"{' · 需转录校对' if info['needsTranscribeReview'] else ''}"
          f"{' · 需补译' if info['needsTranslateReview'] else ''}")


if __name__ == "__main__":
    sys.exit(main())
