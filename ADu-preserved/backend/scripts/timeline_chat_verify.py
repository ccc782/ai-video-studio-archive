"""P1.4/1.5 — Timeline Copilot 真模型端到端验证器(仓库 LLM 功能硬约定)。

无头复刻「用户在剪辑页说人话 → Copilot 产 op → 应用 → 体检」全链路:
  1. `node timeline-ops-verify.mjs --dump-json` 拿埋雷夹具的 {state, description,
     lint, ops_catalog}(apply/lint 逻辑不移植 Python —— 单一来源在 TS);
  2. 对高频指令逐条 POST /api/timeline/chat(真模型,走运行中的 app);
     含 op 指令(产 op→应用)与重能力指令(产 action→触发后端管线,见 ACTIONS_CATALOG);
  3. 产出 ops 写临时文件,喂回 `node timeline-ops-verify.mjs state.json ops.json`
     做真实 applyOp + lint;
  4. 评分:可应用率(目标 ≥85%)+ 逐条打印「指令 → plan → ops → 应用结果」。

用法(app 必须在跑;端口/token 用 lsof+ps 套路,见 AGENT_CLI_PLAYBOOK):
  python -m scripts.timeline_chat_verify --server http://127.0.0.1:PORT --token TOK
  可选:--model gemini-flash-latest --provider "" --only N(只跑第 N 条)
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any

import httpx

_REPO = Path(__file__).resolve().parents[2]
_VERIFY_MJS = _REPO / "frontend/views/finishing/editor/timeline-ops-verify.mjs"

# ── 1.5 — 20 条高频剪辑指令样例库(few-shot 回归集)─────────────────────────
# expect_ops:允许出现的 op 集合(产出 op ⊆ expect 才算语义对路;空 = 不限)。
# expect_none=True:这条是咨询/模糊指令,正确行为是【不】产 op(只回话/反问)。
# 重能力 action 目录(镜像 frontend LeftPanel.tsx 的 COPILOT_ACTIONS;随请求上送,
# 否则 copilot 不知道有 action 可 emit)。新增重能力两处同步:此处 + COPILOT_ACTIONS。
ACTIONS_CATALOG: list[dict[str, Any]] = [
    {"id": "generateSubtitles", "label": "AI 字幕生成", "desc": "转录整条 → 字幕轨(可翻译)"},
    {"id": "smartTrim", "label": "智能精剪", "desc": "去口误 / 长停顿 / 无聊段"},
    {"id": "autoBgm", "label": "智能配乐", "desc": "BGM 选配 + 人声自动闪避"},
    {"id": "healthCheck", "label": "AI 体检", "desc": "扫空隙 / 重叠 / 失链 / 字幕问题"},
    {"id": "finishingPass", "label": "一键收尾", "desc": "合拢空隙 + 统一过场(确定性收尾)"},
    {"id": "nearDupScan", "label": "查重复镜头", "desc": "找误拖 / 重复的近似片段"},
]

INSTRUCTIONS: list[dict[str, Any]] = [
    {"text": "把轨道上的空隙都合掉", "expect_ops": {"moveClips", "moveClip", "deleteClips"}},
    {"text": "v1 和 v2 之间有个 3 秒的空隙,帮我合上", "expect_ops": {"moveClips", "moveClip"}},
    {"text": "把 v3 删掉,后面的往前补", "expect_ops": {"deleteClips"}},
    {"text": "lost 这个片段素材丢了,删掉它", "expect_ops": {"deleteClips"}},
    {"text": "v2 和 v3 重叠了,把 v3 往后挪到不重叠", "expect_ops": {"moveClips", "moveClip"}},
    {"text": "把 v1 在第 5 秒切开", "expect_ops": {"splitClips"}},
    {"text": "v2 速度调成 2 倍", "expect_ops": {"setClipSpeed"}},
    {"text": "v1 静音", "expect_ops": {"setClipProps"}},
    {"text": "所有视频片段音量降到 50%", "expect_ops": {"setClipProps"}},
    {"text": "给 v1 加 1 秒淡入", "expect_ops": {"setClipProps"}},
    {"text": "v1 复制一份", "expect_ops": {"duplicateClips"}},
    # 切点叠化(正向能力):v2/v3 本就重叠(18-20s)→ 可直接加叠化
    {"text": "v2 和 v3 之间加个叠化转场", "expect_ops": {"addCrossDissolve"}},
    # v1/v2 间有 3s 空隙 → 叠化要相邻:助手要么先 move 合拢再叠化(果断),
    # 要么讲清前置并征询(稳妥)。两者皆可;但不能乱删无关片段、也不能装没看见。
    {"text": "v1 和 v2 之间加个叠化转场",
     "expect_ops": {"addCrossDissolve", "moveClips", "moveClip"}, "allow_explanation": True},
    {"text": "把那条无效的字幕删了", "expect_ops": {"deleteSubtitles"}},
    {"text": "字幕超出视频末尾的,裁到末尾", "expect_ops": {"updateSubtitle"}},
    {"text": "甲乙两条字幕重叠了,把前一条截短", "expect_ops": {"updateSubtitle"}},
    {"text": "加一条音频轨", "expect_ops": {"addTrack"}},
    {"text": "体检发现的问题全修一遍", "expect_ops": {"moveClips", "moveClip", "deleteClips", "deleteSubtitles", "updateSubtitle", "unlinkClips"}},
    {"text": "v1 头上裁掉前 2 秒", "expect_ops": {"trimClip", "splitDeleteSide", "removeTimeRanges"}},
    # 重能力 action 通道:该 emit action 触发后端管线,而非 op
    # (字幕/精剪无 op 等价 → 严格;配乐/体检有 op 路径 → allow_ops 宽松)
    {"text": "给整条时间线生成字幕", "expect_action": {"generateSubtitles"}},
    {"text": "帮我把口误和长停顿都去掉", "expect_action": {"smartTrim"}},
    {"text": "给整条配个 BGM,说话的地方自动压低", "expect_action": {"autoBgm"}, "allow_ops": True},
    {"text": "做个 AI 体检,扫一遍有什么问题", "expect_action": {"healthCheck"}, "allow_ops": True},
    {"text": "帮我一键收尾,成片前收拾干净", "expect_action": {"finishingPass"}, "allow_ops": True},
    # v2 链式:管线 + 后续编辑一句话 → action 应带 then(管线完成后自动续跑)
    {"text": "给整条生成字幕,然后把口误那句整句删掉", "expect_action": {"generateSubtitles"}, "expect_then": True},
    # 模糊/咨询类:正确行为 = 反问或建议,不产 op
    {"text": "这条片子节奏怎么样?", "expect_none": True},
    {"text": "这段我不要了", "expect_none": True},  # 没说哪段 → 应反问
]


def _dump_fixture() -> dict[str, Any]:
    out = subprocess.run(
        ["node", str(_VERIFY_MJS), "--dump-json"],
        capture_output=True, text=True, cwd=str(_REPO), check=True,
    )
    line = [ln for ln in out.stdout.splitlines() if ln.startswith("{")][-1]
    return json.loads(line)


def _apply_via_node(state: dict[str, Any], ops: list[dict[str, Any]]) -> tuple[bool, str]:
    """ops 喂回 verify.mjs 真实 applyOp;返回 (全部应用成功?, 摘要尾部)。"""
    with tempfile.TemporaryDirectory() as td:
        sf = Path(td) / "state.json"
        of = Path(td) / "ops.json"
        sf.write_text(json.dumps(state), encoding="utf-8")
        of.write_text(json.dumps(ops), encoding="utf-8")
        out = subprocess.run(
            ["node", str(_VERIFY_MJS), str(sf), str(of)],
            capture_output=True, text=True, cwd=str(_REPO),
        )
        tail = "\n".join(out.stdout.splitlines()[-12:])
        return out.returncode == 0, tail


def _run_cases(
    client: httpx.Client,
    todo: list[dict[str, Any]],
    fx: dict[str, Any],
    model: str,
    provider: str,
) -> int:
    passed = 0
    for i, case in enumerate(todo, 1):
        text = case["text"]
        print(f"\n━━ [{i}/{len(todo)}] {text}")
        try:
            r = client.post("/api/timeline/chat", json={
                "messages": [{"role": "user", "content": text}],
                "description": fx["description"],
                "lint": fx["lint"],
                "selection": [],
                "ops_catalog": fx["ops_catalog"],
                "actions_catalog": ACTIONS_CATALOG,
                "model": model,
                "llm_provider": provider,
            })
        except httpx.TimeoutException:
            # 单条超时(relay 慢/后端 wedged)不应中断整轮 —— 记失败,继续下一条
            print("  ✗ 请求超时(>120s):relay 慢或后端 wedged(窗口崩溃后常见,重启 app)")
            continue
        except httpx.HTTPError as exc:
            print(f"  ✗ 请求异常:{type(exc).__name__}: {str(exc)[:160]}")
            continue
        if r.status_code != 200:
            print(f"  ✗ HTTP {r.status_code}: {r.text[:200]}")
            continue
        body: dict[str, Any] = r.json()
        plan, ops = body.get("plan", ""), body.get("ops", [])
        actions = body.get("actions", [])
        print(f"  plan: {plan or '(无)'}")
        for o in ops:
            print(f"  op: {o['name']} {json.dumps(o['params'], ensure_ascii=False)[:100]} — {o.get('reason', '')[:50]}")
        for a in actions:
            print(f"  action: {a['id']} — {a.get('reason', '')[:50]}")
        if body.get("invalid_ops"):
            print(f"  ⚠ invalid_ops ×{len(body['invalid_ops'])}")

        # 重能力 action 通道断言(早于 op 判定)
        if case.get("expect_action"):
            action_ids = {a["id"] for a in actions}
            expect_a = case["expect_action"]
            if action_ids & expect_a:
                if case.get("expect_then"):
                    empty: dict[str, Any] = {}
                    matched: dict[str, Any] = next((a for a in actions if a["id"] in expect_a), empty)
                    if str(matched.get("then", "")).strip():
                        print(f"  ✓ emit action + 链式 then:{str(matched['then'])[:40]}")
                        passed += 1
                    else:
                        print("  ✗ 期望 action 带 then(链式续跑),实际无 then")
                else:
                    print("  ✓ 正确 emit action(触发后端管线)")
                    passed += 1
            elif case.get("allow_ops") and ops:
                print("  ✓ 改用 op 完成(action 的可接受替代)")
                passed += 1
            else:
                print(f"  ✗ 期望 action {expect_a},实际 actions={action_ids or '(无)'} ops={ {o['name'] for o in ops} or '(无)'}")
            continue

        if case.get("expect_none"):
            if not ops:
                print("  ✓ 正确地未产 op(咨询/模糊指令)")
                passed += 1
            else:
                print("  ✗ 模糊指令不应直接产 op")
            continue

        # 前置不满足(如叠化跨空隙):产 op(果断)或讲清并征询(稳妥)都算过,
        # 但不能既不产 op 又不解释(装没看见)。
        if case.get("allow_explanation") and not ops:
            reply = (body.get("reply") or "").strip()
            if reply:
                print(f"  ✓ 未产 op 但讲清前置并征询(稳妥):{reply[:40]}")
                passed += 1
            else:
                print("  ✗ 既没产 op 也没解释(装没看见)")
            continue

        if not ops:
            print("  ✗ 未产出任何 op")
            continue
        names = {o["name"] for o in ops}
        expect: set[str] = case.get("expect_ops") or set()
        if expect and not names <= expect:
            print(f"  ✗ op 越界: {names - expect}(允许 {expect})")
            continue
        ok, tail = _apply_via_node(fx["state"], [{"name": o["name"], "params": o["params"]} for o in ops])
        if ok:
            print("  ✓ 全部 op 真实应用成功")
            passed += 1
        else:
            print(f"  ✗ 应用失败:\n{tail}")
    return passed


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--server", default="", help="运行中的 app 后端 URL;留空请配 --embedded")
    ap.add_argument("--token", default="")
    ap.add_argument("--embedded", action="store_true",
                    help="就地起无头 app(real_llm)跑——免 GUI/免端口/不依赖运行中的 app")
    ap.add_argument("--model", default="gemini-flash-latest")
    ap.add_argument("--provider", default="")
    ap.add_argument("--only", type=int, default=0, help="只跑第 N 条(1-based)")
    args = ap.parse_args()

    fx = _dump_fixture()
    todo: list[dict[str, Any]] = INSTRUCTIONS if not args.only else [INSTRUCTIONS[args.only - 1]]

    if args.embedded:
        from tests.harness import headless_app
        with headless_app(real_llm=True) as (client, _handler):
            passed = _run_cases(client, todo, fx, args.model, args.provider)
    else:
        if not args.server:
            ap.error("--server 必填(或加 --embedded 用无头模式)")
        # 空 token 不发 Authorization(否则 "Bearer " 是非法头值,httpx 直接抛);
        # trust_env=False 绕过本机 http(s)_proxy —— localhost 不该走代理(否则被串到别处)。
        headers = {"Authorization": f"Bearer {args.token}"} if args.token else {}
        with httpx.Client(
            base_url=args.server, headers=headers, timeout=120, trust_env=False,
        ) as client:
            passed = _run_cases(client, todo, fx, args.model, args.provider)

    total = len(todo)
    rate = passed / total * 100
    print(f"\n══ 得分: {passed}/{total}({rate:.0f}%)— 目标 ≥85% ══")
    return 0 if rate >= 85 else 1


if __name__ == "__main__":
    sys.exit(main())
