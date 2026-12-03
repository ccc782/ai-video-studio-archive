"""短剧分镜评分引擎(Phase 1 · 批量生产升级的"打分机制"本体)。

对一个 .adudir 工程的分镜跑 LLM 评委,按 craft 的 5 维 50 分 rubric(节奏/钩子/
爽感/台词人物/视听)打分,输出逐维分数 + 理由 + 最弱维 + 是否达标。是批量生产里
"AI 初筛"的那一层,也是自动打磨闭环(popcut_autopolish)的判据来源。

防偏差(依据 2026 LLM-as-judge 研究,见桌面方案 ④):
  - **逐维推理后给分**(form-filling),不要一上来给总分;
  - rubric 直接喂 craft/scoring.md 真源,跨批次同一把尺;
  - 评委模型建议与"写剧本的模型"用**不同家族**(防自夸)——CLI 默认 Gemini 评委,
    生成走 GPT-5.5/Grok 时天然跨家族;同家族时打印告警;
  - 机器硬规则(时长/枚举/台词长度/@图N)由 seedance_lint 先过,**不计入创作分**,
    lint 不过直接判不合格(对齐 scoring.md 的"lint 不过=不合格")。

用法(backend/ 下,凭据见 docs/LLM_FEATURE_CLI_VERIFICATION.md §3.2):
    uv run python -m scripts.popcut_score 工程.adudir [--json] [--model gemini-flash-latest]
也经 CLI:adudir storyboard score 工程.adudir
"""

from __future__ import annotations

import argparse
import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, cast

from popcut._json_typing import JsonDict, as_str
from popcut.craft import load_craft
from popcut.seedance_lint import lint_popcut
from scripts.polish_adudir import load_adudir, build_context  # noqa: E402
from scripts.vlog_director_score import build_llm  # noqa: E402 — 复用双 provider 装配

# 5 维与 craft/scoring.md 同源(各 10 分,合 50)。key 用于程序定位最弱维。
DIMENSIONS: tuple[tuple[str, str], ...] = (
    ("rhythm", "节奏"),
    ("hooks", "钩子"),
    ("satisfaction", "爽感"),
    ("dialogue", "台词人物"),
    ("visual", "视听"),
)
PASS_TOTAL = 38.0          # scoring.md:38-44 良好,≥38 视为"可进生产"门槛
MIN_PER_DIM = 5.0          # 任一维 <5/10 即便总分够也要打磨


@dataclass
class DimScore:
    key: str
    label: str
    score: float           # 0-10
    rationale: str = ""
    issues: list[str] = field(default_factory=list[str])


@dataclass
class ScoreVerdict:
    total: float                       # 0-50
    dimensions: list[DimScore]
    summary: str
    weakest_key: str
    lint_ok: bool
    lint_blocking: list[str] = field(default_factory=list[str])

    @property
    def passed(self) -> bool:
        return (self.lint_ok and self.total >= PASS_TOTAL
                and all(d.score >= MIN_PER_DIM for d in self.dimensions))


_SYSTEM = """你是短剧领域的资深编导评委。依据给定的【评分方法论】对一份分镜逐维打分。
铁律:
1. 先**逐维写一句理由**说明扣分点,再给该维分数(0-10 整数或一位小数),不要先给总分。
2. 严格按方法论的判据,别凭"电影感/氛围感"这种空话给分。
3. 只输出 JSON,无任何多余文字,形如:
{"dimensions":[{"key":"rhythm","score":7,"rationale":"...","issues":["..."]},
 {"key":"hooks","score":6,"rationale":"...","issues":[]},
 {"key":"satisfaction","score":...},{"key":"dialogue","score":...},{"key":"visual","score":...}],
 "summary":"一句话总评"}
key 必须用这 5 个:rhythm/hooks/satisfaction/dialogue/visual。"""


def _build_prompt(pc: JsonDict) -> str:
    rubric = load_craft("scoring", "rhythm", "hooks", "satisfaction", "opening")
    ctx = build_context(pc)
    return (
        "【评分方法论(逐条作为判据)】\n" + rubric
        + "\n\n────────────────────────────────────────\n"
        + "【待评分镜(逐镜)】\n" + ctx
        + "\n\n按 5 维 rubric 输出 JSON 评分。"
    )


def _parse(reply: str) -> tuple[list[DimScore], str]:
    raw = reply.strip()
    if raw.startswith("```"):
        raw = raw.split("```", 2)[1] if raw.count("```") >= 2 else raw.strip("`")
        if raw.lstrip().startswith("json"):
            raw = raw.lstrip()[4:]
    lo, hi = raw.find("{"), raw.rfind("}")
    if lo >= 0 and hi > lo:
        raw = raw[lo:hi + 1]
    obj: Any = json.loads(raw)
    if not isinstance(obj, dict):
        raise ValueError("评委返回不是 JSON 对象")
    d = cast(JsonDict, obj)
    by_key: dict[str, JsonDict] = {}
    raw_dims = d.get("dimensions")
    if isinstance(raw_dims, list):
        for item in cast("list[Any]", raw_dims):
            if isinstance(item, dict):
                k = as_str(cast(JsonDict, item).get("key"))
                if k:
                    by_key[k] = cast(JsonDict, item)
    dims: list[DimScore] = []
    for key, label in DIMENSIONS:
        src = by_key.get(key, {})
        sc_raw = src.get("score")
        score = float(sc_raw) if isinstance(sc_raw, (int, float)) else 0.0
        score = max(0.0, min(10.0, score))
        issues_raw = src.get("issues")
        issues = [as_str(x) for x in cast("list[Any]", issues_raw)
                  if isinstance(x, str)] if isinstance(issues_raw, list) else []
        dims.append(DimScore(key=key, label=label, score=score,
                             rationale=as_str(src.get("rationale")), issues=issues))
    return dims, as_str(d.get("summary"))


def score_project(pc: JsonDict, *, model: str = "gemini-flash-latest",
                  llm: Any = None) -> ScoreVerdict:
    # 机器硬规则先过:不计入创作分,但 lint 不过直接判不合格(对齐 scoring.md)。
    report = lint_popcut(pc)
    lint_ok = report.ok
    blocking = [f"{i.ref}: {i.message}" for i in report.errors]

    # llm 可注入(HTTP 端点传 handler 的 LLM);不传则用 CLI 的 build_llm()(离线/脚本)。
    if llm is None:
        llm = build_llm()
    reply = llm.chat(messages=[{"role": "user", "content": _build_prompt(pc)}],
                     system_prompt=_SYSTEM, model=model)
    dims, summary = _parse(reply)
    total = sum(d.score for d in dims)
    weakest = min(dims, key=lambda x: x.score).key if dims else ""
    return ScoreVerdict(total=total, dimensions=dims, summary=summary,
                        weakest_key=weakest, lint_ok=lint_ok, lint_blocking=blocking)


def render(v: ScoreVerdict) -> str:
    out: list[str] = ["=" * 64, f"短剧编导评分: {v.total:.1f} / 50", "=" * 64, ""]
    for d in v.dimensions:
        bar = "█" * int(round(d.score)) + "░" * (10 - int(round(d.score)))
        mark = "✗" if d.score < MIN_PER_DIM else "✓"
        flag = "  ← 最弱" if d.key == v.weakest_key else ""
        out.append(f"  {mark} {d.label:6s} {d.score:4.1f}/10  [{bar}]{flag}")
        if d.rationale:
            out.append(f"      {d.rationale[:110]}")
        for iss in d.issues[:3]:
            out.append(f"      · {iss[:100]}")
    out.append("")
    out.append(f"📝 {v.summary}")
    if not v.lint_ok:
        out.append(f"⛔ 机器 lint 未过({len(v.lint_blocking)} 项),直接不合格:")
        for b in v.lint_blocking[:5]:
            out.append(f"      · {b}")
    out.append("=" * 64)
    if v.passed:
        out.append(f"✅ 可进生产 — {v.total:.1f} ≥ {PASS_TOTAL} 且各维 ≥ {MIN_PER_DIM:.0f} 且 lint 通过")
    elif v.lint_ok:
        out.append(f"⚠️ 需打磨 — 最弱维「{dict(DIMENSIONS).get(v.weakest_key, v.weakest_key)}」"
                   f"(建议 adudir storyboard autopolish 自动闭环打磨;或手动 polish 补 beat / deepen 深化)")
    else:
        out.append("❌ 不合格 — 先修 lint 再评分")
    return "\n".join(out)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="短剧分镜 5 维 50 分评分")
    ap.add_argument("adudir", type=Path)
    ap.add_argument("--model", default="gemini-flash-latest")
    ap.add_argument("--json", action="store_true")
    args = ap.parse_args(argv)
    _, pc = load_adudir(args.adudir)
    v = score_project(pc, model=args.model)
    if args.json:
        print(json.dumps({
            "total": v.total, "passed": v.passed, "weakest": v.weakest_key,
            "lint_ok": v.lint_ok, "summary": v.summary,
            "dimensions": [{"key": d.key, "label": d.label, "score": d.score,
                            "rationale": d.rationale, "issues": d.issues} for d in v.dimensions],
            "lint_blocking": v.lint_blocking,
        }, ensure_ascii=False, indent=2))
    else:
        print(render(v))
    return 0 if v.passed else 2


if __name__ == "__main__":
    raise SystemExit(main())
