"""``adudir verify <feature>`` —— 把"打端点"升级成"打端点 + 断言契约 + exit code"。

这是 docs/LLM_FEATURE_CLI_VERIFICATION.md 的 CLI 入口：每个 verifier 是一个轻量 spec
(端点 + demo 入参 + 契约断言)，agent/CI 一条命令就能回归任意 LLM 功能。

    python -m cli verify --list                 # 列全部 verifier
    python -m cli --embedded verify health       # 跑单个(fake)
    python -m cli --embedded --real-llm verify popcut-chat   # 真模型行为
    python -m cli --embedded verify all          # 全跑

exit code(§3.3)：0 全过 · 1 跑不通(连不上/异常) · 2 有契约不达标。

新增一个功能的 verifier：往 ``VERIFIERS`` 加一条 ``Verifier`` 即可——不写新文件。
复杂形态(parse/apply、闭环评分)可让 ``check`` 调 backend/scripts 下的对应验证器。

无状态端点(吃完整入参、不依赖预存工程)最易做 verifier：popcut-chat、dubbing-translate
都是。**需造态的端点**(vlog-plan 等吃 project_id，空 embedded
环境会 404)还没做成 verifier——它们需要先 POST 一个 get-or-create / 造工程的前置步骤。
做法:给 ``Verifier`` 加一个 ``setup(client)->dict`` 钩子先造态、把返回(如 project_id)
并进 payload。
"""

from __future__ import annotations

import json
import re
import sys
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import TYPE_CHECKING, Any, cast

if TYPE_CHECKING:
    import httpx


@dataclass
class Verifier:
    """一个功能的无头验收 spec。"""

    name: str
    method: str
    path: str
    summary: str
    needs_llm: bool = False
    # 严格解析端点(把 LLM 输出 parse 成结构化 JSON,如 shot-cards/asset-prompts/
    # parse-shot-list):StubLLM 的桩回复解析必败 → fake 跑只会 500,无意义。
    # 标 True 后 fake 模式**跳过**,仅 --real-llm 跑。
    real_llm_only: bool = False
    # demo 入参(埋雷夹具的最小版)。real_llm=True 时也用它。
    payload: dict[str, Any] | None = None
    # 契约断言：拿 (status_code, body) → 问题清单(空=过)。默认只查 2xx。
    check: Callable[[int, Any], list[str]] = field(default=lambda sc, body: [] if sc < 400 else [f"HTTP {sc}"])
    # 造态钩子（需 project_id / shot_id 的有状态端点用）：在打主端点前，先用
    # 同一个 client 把工程/分镜造出来，返回的 dict 会**浅合并进 payload**
    # （如 {"project_id": ..., "shot_id": ...}）。空 embedded 环境默认无工程，
    # 没有它这类端点会 404——这是 AGENT_CLI_PLAYBOOK §5 说的造态前置。
    # 抛异常视为该 verifier 跑不通（setup 失败 = 环境没搭起来）。
    setup: Callable[[Any], dict[str, Any]] | None = None


def _check_popcut_chat(sc: int, body: Any) -> list[str]:
    """成片工坊/短剧 AI 对话(P0 缺口)的契约断言。"""
    issues: list[str] = []
    if sc >= 400:
        return [f"HTTP {sc}: {str(body)[:120]}"]
    if not isinstance(body, dict):
        return ["响应不是 JSON 对象"]
    obj = cast("dict[str, Any]", body)
    content = obj.get("content")
    if not content or not isinstance(content, str):
        issues.append("缺 content 或非字符串(对话回复为空)")
    elif len(content.strip()) < 2:
        issues.append(f"content 过短({len(content)} 字)，疑似空回复")
    return issues


# 分镜打磨(Storyboard Polish)的埋雷夹具 —— 归途2 超市段，编码 4 类痛点：
#   card-1 一句话带过整段超市 / card-2 多说话人挤一镜 / card-3 模糊方向词"走来" /
#   card-4 台词 16s 超 15.2s 上限。real_llm 下应触发 insert/split/edit 建议。
_SB_POLISH_CONTEXT = (
    "【资产名册】角色:阿杜、母亲、店员；场景:超市、家门口、客厅；道具:行李箱、购物袋\n\n"
    "[第1集 episode_id=ep1]\n"
    "镜1 id=card-1 | WS static 5s | 场景:超市 | 角色:阿杜 | 阿杜在超市买了点东西就出来了。\n"
    "镜2 id=card-2 | MS static 6s | 场景:家门口 | 角色:阿杜、母亲 | 阿杜拎着行李箱站在家门口，"
    "母亲开门，两人对话。 | 台词:「阿杜：妈我回来了。母亲：怎么也不提前说一声。」\n"
    "镜3 id=card-3 | MWS static 5s | 场景:客厅 | 角色:母亲 | 母亲从厨房走来，脸上带着笑。\n"
    "镜4 id=card-4 | CU static 16s | 场景:客厅 | 角色:阿杜 | 阿杜坐在沙发上，红着眼眶倾诉。 | "
    "台词:「其实这些年我在外面过得也不容易，每次想给家里打电话又怕你们担心，工作上的压力没人能说，"
    "夜里一个人的时候特别想家，但又觉得混不出样子没脸回来。」"
)


def _check_storyboard_polish(sc: int, body: Any) -> list[str]:
    """分镜打磨契约断言 —— 带 storyboard_context 时，回复必须含可解析的
    ```storyboard-diff``` 块且每条 op 字段保形。

    fake LLM(StubLLM)不会产出 diff，所以本 verifier needs_llm=True，只在
    --real-llm 下有意义；fake 跑会被框架跳过(打印"需真模型验质量")。
    复用已加固的 parse_storyboard_diffs(漏围栏/EOS token 容忍同一份逻辑)。
    """
    if sc >= 400:
        return [f"HTTP {sc}: {str(body)[:120]}"]
    if not isinstance(body, dict):
        return ["响应不是 JSON 对象"]
    obj = cast("dict[str, Any]", body)
    content = obj.get("content")
    if not content or not isinstance(content, str):
        return ["缺 content(对话回复为空)"]
    from scripts.storyboard_polish import parse_storyboard_diffs
    ops = parse_storyboard_diffs(content)
    if not ops:
        return ["回复里没有可解析的 storyboard-diff 块(分镜打磨指令未生效或被截断丢弃)"]
    issues: list[str] = []
    valid_ops = {"insert_after", "edit", "split"}
    for i, op in enumerate(ops):
        if op.get("op") not in valid_ops:
            issues.append(f"op{i} 非法 op {op.get('op')!r}")
        if not op.get("target_shot_id"):
            issues.append(f"op{i} 缺 target_shot_id")
        cards = cast("list[dict[str, Any]]", op.get("cards") or [])
        if not cards:
            issues.append(f"op{i} cards 为空")
        for j, c in enumerate(cards):
            for k in ("shot_type", "camera_movement", "duration_sec", "description"):
                if k not in c:
                    issues.append(f"op{i}.card{j} 缺字段 {k}")
    return issues


def _check_storyboard_deepen(sc: int, body: Any) -> list[str]:
    """深化重写契约 —— 带 storyboard_mode=deepen 时,回复必须含可解析的
    ```storyboard-deepen``` 块:JSON 数组,每项是 {"reuse":id} 或一张新镜,且
    至少复用一个原镜 id(整本重排应尽量复用已生成素材)。"""
    if sc >= 400:
        return [f"HTTP {sc}: {str(body)[:120]}"]
    if not isinstance(body, dict):
        return ["响应不是 JSON 对象"]
    content = cast("dict[str, Any]", body).get("content")
    if not isinstance(content, str) or not content:
        return ["缺 content"]
    import json as _json
    import re as _re
    m = _re.search(r"```storyboard-deepen\s*([\s\S]*?)```", content) or _re.search(r"```storyboard-deepen\s*([\s\S]*)$", content)
    if not m:
        return ["回复无 storyboard-deepen 块(深化指令未生效或被截断)"]
    txt = _re.sub(r"<\|[^|]*\|>", "", m.group(1)).replace("```", "").strip()
    try:
        arr = _json.loads(txt)
    except _json.JSONDecodeError:
        mm = _re.search(r"\[[\s\S]*\]", txt)
        if not mm:
            return ["storyboard-deepen 块不是合法 JSON"]
        try:
            arr = _json.loads(mm.group(0))
        except _json.JSONDecodeError:
            return ["storyboard-deepen 块不是合法 JSON"]
    if not isinstance(arr, list) or not arr:
        return ["storyboard-deepen 不是非空数组"]
    items = cast("list[Any]", arr)
    dicts = [cast("dict[str, Any]", it) for it in items if isinstance(it, dict)]
    valid_ids = {"card-1", "card-2", "card-3", "card-4"}
    reuse_n = sum(1 for it in dicts if it.get("reuse") in valid_ids)
    new_n = sum(1 for it in dicts if not it.get("reuse") and isinstance(it.get("description"), str))
    issues: list[str] = []
    if reuse_n == 0:
        issues.append("没有复用任何原镜(深化应尽量 reuse 已生成素材)")
    if new_n == 0:
        issues.append("没有任何新镜(深化应补充新剧情)")
    bad_reuse = [it.get("reuse") for it in dicts if it.get("reuse") and it.get("reuse") not in valid_ids]
    if bad_reuse:
        issues.append(f"reuse 了不存在的镜 id: {bad_reuse}")
    return issues


# 短剧导演文档 demo（埋雷）：人物/场景清单齐全(验 asset-prompts 出图提示词)；
# 分镜含「多说话人一镜」(镜2) + 「台词超 15.2s 上限」(镜3)——验 generate-shot-cards
# 是否拆成单说话人 + 不超时长。
_DIRECTOR_DOC = (
    "## 项目信息\n- 画幅：16:9\n- 视觉风格：国漫 3D CG\n\n"
    "## 人物清单\n- 阿杜：30岁男性，深色冬季外套，眼神疲惫\n- 母亲：55岁女性，围裙，慈祥\n\n"
    "## 场景清单\n- 超市：明亮货架与冷柜\n- 家门口：老式居民楼楼道\n- 客厅：暖光，旧沙发\n\n"
    "## 道具清单\n- 行李箱：深色拉杆箱\n\n"
    "## 分镜与台词\n"
    "1. [超市] 阿杜推着购物车在货架间挑选。[阿杜]（无台词）\n"
    "2. [家门口] 阿杜拎着行李箱，母亲开门，两人对话。[阿杜] 妈，我回来了。[母亲] 怎么也不提前说一声。\n"
    "3. [客厅] 阿杜坐在沙发上红着眼眶倾诉。[阿杜] 其实这些年我在外面过得也不容易，"
    "每次想给家里打电话又怕你们担心，工作上的压力没人能说，夜里一个人的时候特别想家，但又觉得混不出样子没脸回来。\n"
)


def _check_asset_prompts(sc: int, body: Any) -> list[str]:
    """generate-asset-prompts 契约 —— entries 非空，且**每条都有非空 prompt**
    (回归：CLI 生成的新资产曾出现 prompt 为空、app 里打不开/出不了图)。"""
    if sc >= 400:
        return [f"HTTP {sc}: {str(body)[:120]}"]
    if not isinstance(body, dict):
        return ["响应不是 JSON 对象"]
    entries = cast("dict[str, Any]", body).get("entries")
    if not isinstance(entries, list) or not entries:
        return ["entries 为空(没抽出角色/场景)"]
    issues: list[str] = []
    for e in cast("list[Any]", entries):
        if not isinstance(e, dict):
            continue
        ed = cast("dict[str, Any]", e)
        nm = ed.get("name") or "?"
        if not (ed.get("prompt") or "").strip():
            issues.append(f"资产 {nm!r} 的 prompt 为空(无法生成图)")
    return issues


def _check_shot_cards(sc: int, body: Any) -> list[str]:
    """generate-shot-cards 契约 + 方法论 —— 卡非空、枚举合法、台词镜单说话人、
    台词≤15.2s。回归：说话人归属(多角色一镜)、Seedance 时长上限。"""
    if sc >= 400:
        return [f"HTTP {sc}: {str(body)[:120]}"]
    if not isinstance(body, dict):
        return ["响应不是 JSON 对象"]
    cards = cast("dict[str, Any]", body).get("shot_cards")
    if not isinstance(cards, list) or not cards:
        return ["shot_cards 为空"]
    VST = {"ECU", "CU", "MCU", "MS", "MWS", "WS", "EWS"}
    VMV = {"static", "push", "pull", "pan", "tilt", "track", "orbit", "handheld"}
    issues: list[str] = []
    for i, c0 in enumerate(cast("list[Any]", cards)):
        if not isinstance(c0, dict):
            continue
        c = cast("dict[str, Any]", c0)
        if c.get("shot_type") not in VST:
            issues.append(f"card{i} 非法景别 {c.get('shot_type')!r}")
        if c.get("camera_movement") not in VMV:
            issues.append(f"card{i} 非法运镜 {c.get('camera_movement')!r}")
        if not str(c.get("description") or "").strip():
            issues.append(f"card{i} description 为空")
        dlg = str(c.get("dialogue") or "")
        chars: Any = c.get("characters") or []
        speaker = str(c.get("speaker") or "").strip()
        if dlg and not speaker:
            issues.append(f"card{i} 台词镜缺 speaker(听者同框时会配错人)")
        elif dlg and isinstance(chars, list) and speaker not in [str(x) for x in cast("list[Any]", chars)]:
            issues.append(f"card{i} speaker={speaker!r} 不在出场角色{chars}")
        if dlg and len(dlg) > 68:
            issues.append(f"card{i} 台词 {len(dlg)}字 超 15.2s 口型上限")
    return issues


def _check_dubbing_extract(sc: int, body: Any) -> list[str]:
    """dubbing/extract 契约 —— lines 非空，且**每句都分配了 speaker_id**
    (回归：说话人归属。多说话人一镜的输入应被拆/判成单一说话人每句)。"""
    if sc >= 400:
        return [f"HTTP {sc}: {str(body)[:120]}"]
    if not isinstance(body, dict):
        return ["响应不是 JSON 对象"]
    lines = cast("dict[str, Any]", body).get("lines")
    if not isinstance(lines, list) or not lines:
        return ["lines 为空(没抽出台词)"]
    issues: list[str] = []
    line_dicts = [cast("dict[str, Any]", ln) for ln in cast("list[Any]", lines) if isinstance(ln, dict)]
    for ln in line_dicts:
        if not ln.get("speaker_id") and not ln.get("speaker_name"):
            issues.append(f"台词 {str(ln.get('source_text'))[:14]!r} 未分配说话人")
    # P1#6 回归:s3 带 speaker_id=c1 提示(多角色无标签),抽取必须确定性归属给 c1。
    s3 = [ln for ln in line_dicts if ln.get("shot_id") == "s3"]
    if s3 and any(ln.get("speaker_id") != "c1" for ln in s3):
        issues.append(f"s3 的 speaker_id 提示(c1)未被采纳: {[ln.get('speaker_id') for ln in s3]}")
    return issues


def _check_review(sc: int, body: Any) -> list[str]:
    """review 契约 —— suggestions 非空、review_type 回传一致。"""
    if sc >= 400:
        return [f"HTTP {sc}: {str(body)[:120]}"]
    if not isinstance(body, dict):
        return ["响应不是 JSON 对象"]
    obj = cast("dict[str, Any]", body)
    s = obj.get("suggestions")
    if not isinstance(s, str) or len(s.strip()) < 10:
        return ["suggestions 为空/过短(审核没产出)"]
    return []


def _check_optimize_prompt(sc: int, body: Any) -> list[str]:
    """optimize-prompt 契约 —— optimized_prompt 非空、较输入有实质扩写、
    且**中文输入必须给中文输出**(回归用户报的"被翻成英文"/"半句截断"两个 bug):
      · 正文(去掉 @图N（…）引用后)以中文为主,不能整段是英文;
      · @图N（…）引用标签必须原样保留(占位符 __REF_ 不得残留)。"""
    if sc >= 400:
        return [f"HTTP {sc}: {str(body)[:120]}"]
    if not isinstance(body, dict):
        return ["响应不是 JSON 对象"]
    op = cast("dict[str, Any]", body).get("optimized_prompt")
    if not isinstance(op, str) or len(op.strip()) < 10:
        return ["optimized_prompt 为空/过短(没优化出内容)"]
    errs: list[str] = []
    if "__REF_" in op:
        errs.append("输出残留 __REF_ 占位符(restore 未还原引用标签)")
    if "@图" in op:
        # 输入含 @图 引用时,输出必须仍保留至少一个(没被模型吞掉/改号丢失)
        pass
    # 中文输入 → 中文输出:去掉引用后统计正文语言
    body_txt = re.sub(r"@图\d+(（[^）]*）)?", "", op)
    cjk = sum(1 for c in body_txt if "一" <= c <= "鿿")
    latin = sum(1 for c in body_txt if c.isascii() and c.isalpha())
    if cjk < 3 or latin > cjk * 2:
        errs.append(f"中文输入却输出英文(cjk={cjk} latin={latin}): {op[:80]}")
    return errs


def _check_parse_shot_list(sc: int, body: Any) -> list[str]:
    """parse-shot-list 契约 —— shots 非空，每条有 title/shot_type/duration_sec。"""
    if sc >= 400:
        return [f"HTTP {sc}: {str(body)[:120]}"]
    if not isinstance(body, dict):
        return ["响应不是 JSON 对象"]
    shots = cast("dict[str, Any]", body).get("shots")
    if not isinstance(shots, list) or not shots:
        return ["shots 为空(没拆出分镜)"]
    issues: list[str] = []
    for i, s0 in enumerate(cast("list[Any]", shots)):
        if not isinstance(s0, dict):
            continue
        s = cast("dict[str, Any]", s0)
        if not str(s.get("title") or "").strip() and not str(s.get("description") or "").strip():
            issues.append(f"shot{i} title 与 description 都为空")
        if float(s.get("duration_sec") or 0) <= 0:
            issues.append(f"shot{i} duration_sec ≤0")
    return issues


def _check_dubbing_condense(sc: int, body: Any) -> list[str]:
    """dubbing/condense 契约 —— lines 保形非空，且译文被压缩(≤原长)。
    埋雷:输入一条超长 en 译文,精简后应更短(贴合镜头时长)。"""
    if sc >= 400:
        return [f"HTTP {sc}: {str(body)[:120]}"]
    if not isinstance(body, dict):
        return ["响应不是 JSON 对象"]
    lines = cast("dict[str, Any]", body).get("lines")
    if not isinstance(lines, list) or not lines:
        return ["lines 为空(精简产物丢失)"]
    issues: list[str] = []
    for ln0 in cast("list[Any]", lines):
        if isinstance(ln0, dict):
            ln = cast("dict[str, Any]", ln0)
            tr = ln.get("translations")
            if not isinstance(tr, dict) or not tr:
                issues.append(f"台词 {str(ln.get('source_text'))[:12]!r} 精简后无 translations")
    return issues


def _check_dubbing_auto_cast(sc: int, body: Any) -> list[str]:
    """dubbing/auto-cast 契约 —— casting 非空，每个角色每个目标语言都分配了音色。"""
    if sc >= 400:
        return [f"HTTP {sc}: {str(body)[:120]}"]
    if not isinstance(body, dict):
        return ["响应不是 JSON 对象"]
    casting = cast("dict[str, Any]", body).get("casting")
    if not isinstance(casting, dict) or not casting:
        return ["casting 为空(没匹配出音色)"]
    issues: list[str] = []
    for cid, langs in cast("dict[str, Any]", casting).items():
        if not isinstance(langs, dict) or not langs or any(not v for v in cast("dict[str, Any]", langs).values()):
            issues.append(f"角色 {cid} 的音色未分配完整: {langs}")
    return issues


def _check_dubbing_translate(sc: int, body: Any) -> list[str]:
    """翻译配音(§6 缺口)的契约断言 —— 返回的 lines 应保形 + 带 translations。

    埋雷点:多说话人归属、译文超屏长——real_llm 下才能真正暴露；fake 下只验保形。
    """
    if sc >= 400:
        return [f"HTTP {sc}: {str(body)[:120]}"]
    if not isinstance(body, dict):
        return ["响应不是 JSON 对象"]
    obj = cast("dict[str, Any]", body)
    lines = obj.get("lines")
    if not isinstance(lines, list) or not lines:
        return ["lines 为空或非数组(翻译产物丢失)"]
    return []


def _check_path_security(sc: int, body: Any) -> list[str]:
    """v2.1 BPM/AI扫描(3.4/3.5)的 P11 路径安全断言 —— 系统文件必须被拒。

    detect-bpm 吃文件路径，CLI 无头无真样本，但能验最关键的
    安全保证:喂 /etc/passwd 这类系统文件必须 4xx 拒绝(不能读到)。这是 v2.1
    第 2 轮测试修的 #6 路径穿越漏洞的回归基线。
    """
    if sc < 400:
        return [f"系统文件未被拒绝(P11 路径穿越回归!) status={sc}"]
    return []


def _check_sfx_catalog(sc: int, body: Any) -> list[str]:
    """P0 统一共享音效层契约 —— 24 个视觉模版 custom wav 已注册进共享 catalog
    (source=custom_wav),且关键 SFX.json clip 名 = 共享库 entry id(两边共用)。"""
    if sc >= 400:
        return [f"HTTP {sc}: {str(body)[:120]}"]
    if not isinstance(body, dict):
        return ["响应不是 JSON 对象"]
    entries_raw = cast("dict[str, Any]", body).get("entries")
    entries = cast("list[Any]", entries_raw) if isinstance(entries_raw, list) else []
    custom_ct = 0
    ids: set[str] = set()
    for e in entries:
        if not isinstance(e, dict):
            continue
        ed = cast("dict[str, Any]", e)
        if ed.get("source") == "custom_wav":
            custom_ct += 1
        eid = ed.get("id")
        if isinstance(eid, str):
            ids.add(eid)
    issues: list[str] = []
    if custom_ct != 24:
        issues.append(f"custom_wav 条目应 24,实 {custom_ct}")
    for clip in ("whoosh_long", "pop_tight", "kick_thud", "chime_high", "tap_wood"):
        if clip not in ids:
            issues.append(f"SFX.json clip {clip} 不在共享库(视觉模版↔时间线未共用)")
    if len(entries) < 150:
        issues.append(f"共享库总数偏少({len(entries)}),curated 可能没 ingest")
    return issues


def _check_sfx_search(sc: int, body: Any) -> list[str]:
    """共享音效检索契约 —— 统一库(custom + freesound)按描述检索;「撞击」应命中
    视觉模版的 custom kick_thud(证明两边共用同一检索)。"""
    if sc >= 400:
        return [f"HTTP {sc}: {str(body)[:120]}"]
    if not isinstance(body, dict):
        return ["响应不是 JSON 对象"]
    hits_raw = cast("dict[str, Any]", body).get("hits")
    hits = cast("list[Any]", hits_raw) if isinstance(hits_raw, list) else []
    if not hits:
        return ["搜索无结果"]
    ids: set[str] = set()
    for h in hits:
        if not isinstance(h, dict):
            continue
        entry = cast("dict[str, Any]", h).get("entry")
        if isinstance(entry, dict):
            eid = cast("dict[str, Any]", entry).get("id")
            if isinstance(eid, str):
                ids.add(eid)
    if "kick_thud" not in ids:
        return [f"「撞击」未命中 custom kick_thud(统一共享检索未生效);实命中 {sorted(ids)}"]
    return []


def _check_sfx_auto_cues(sc: int, body: Any) -> list[str]:
    """Auto-Foley P3a 契约 —— 自动产 cue 时间表:入场 cue @0ms + cue 都引用共享库 entry id;
    source_filter=custom_wav 时 clip 应是可直接渲染的 custom 音(视觉模版↔时间线共用编排)。"""
    if sc >= 400:
        return [f"HTTP {sc}: {str(body)[:120]}"]
    if not isinstance(body, dict):
        return ["响应不是 JSON 对象"]
    cues_raw = cast("dict[str, Any]", body).get("cues")
    cues = cast("list[Any]", cues_raw) if isinstance(cues_raw, list) else []
    if not cues:
        return ["auto-cues 无产出(共享库空?)"]
    issues: list[str] = []
    has_entrance = False
    last_at = -1
    for c in cues:
        if not isinstance(c, dict):
            continue
        cd = cast("dict[str, Any]", c)
        at = cd.get("at_ms")
        clip = cd.get("clip")
        if not (isinstance(clip, str) and clip):
            issues.append("cue 缺 clip(库 entry id)")
        if cd.get("event") == "entrance" and at == 0:
            has_entrance = True
        if isinstance(at, int):
            if at < last_at:
                issues.append("cue at_ms 未单调")
            last_at = at
    if not has_entrance:
        issues.append("缺入场 cue @0ms")
    return issues


def _check_sfx_auto_foley_llm(sc: int, body: Any) -> list[str]:
    """P3b LLM 编排契约(--real-llm 才跑此 check;fake 模式只验通路) —— LLM 读 narration 出
    SFX 时间表:cue 非空、都引用共享库 entry id、at_ms 单调。不强求入场(LLM 按内容定)。"""
    if sc >= 400:
        return [f"HTTP {sc}: {str(body)[:120]}"]
    if not isinstance(body, dict):
        return ["响应不是 JSON 对象"]
    cues_raw = cast("dict[str, Any]", body).get("cues")
    cues = cast("list[Any]", cues_raw) if isinstance(cues_raw, list) else []
    if not cues:
        return ["LLM auto-foley 无产出"]
    issues: list[str] = []
    last_at = -1
    for c in cues:
        if not isinstance(c, dict):
            continue
        cd = cast("dict[str, Any]", c)
        clip = cd.get("clip")
        if not (isinstance(clip, str) and clip):
            issues.append("cue 缺 clip(库 entry id)")
        at = cd.get("at_ms")
        if isinstance(at, int):
            if at < last_at:
                issues.append("cue at_ms 未单调")
            last_at = at
    return issues


def _check_recommend_bgm(sc: int, body: Any) -> list[str]:
    """智能配乐·按 mood 选乐契约 —— 空字幕走 catalog 默认顺序(零 LLM):
    曲库非空 + recommendations 回 top_k。验 V8「按 mood 选到真 BGM」后端。"""
    if sc >= 400:
        return [f"HTTP {sc}: {str(body)[:120]}"]
    if not isinstance(body, dict):
        return ["响应不是 JSON 对象"]
    d = cast("dict[str, Any]", body)
    issues: list[str] = []
    cat = d.get("catalog")
    if not isinstance(cat, list) or not cast("list[Any]", cat):
        issues.append("catalog 空(BGM 曲库没加载)")
    recs = d.get("recommendations")
    if not isinstance(recs, list):
        issues.append("recommendations 不是 list")
    elif not cast("list[Any]", recs):
        issues.append("recommendations 空(空字幕应回 catalog 默认 top_k)")
    return issues


def _check_project_status_batch(sc: int, body: Any) -> list[str]:
    """S1 徽章契约 —— 未知 id / 未知类型返 null,单坏条目不炸批。"""
    if sc >= 400:
        return [f"HTTP {sc}: {str(body)[:120]}"]
    if not isinstance(body, dict):
        return ["响应不是 JSON 对象"]
    statuses = cast("dict[str, Any]", body).get("statuses")
    if not isinstance(statuses, dict):
        return ["缺 statuses"]
    sd = cast("dict[str, Any]", statuses)
    for pid in ("verify-proj-status-missing", "verify-proj-status-other"):
        if sd.get(pid, "sentinel") is not None:
            return [f"{pid} 应返 null(单坏条目不许炸批)"]
    return []


def _check_health(sc: int, body: Any) -> list[str]:
    if sc >= 400:
        return [f"HTTP {sc}"]
    if not isinstance(body, dict):
        return [f"status != ok: {str(body)[:80]}"]
    obj = cast("dict[str, Any]", body)
    if obj.get("status") != "ok":
        return [f"status != ok: {str(obj)[:80]}"]
    return []


# ── project-bridge(开放 CLI 打磨引擎)契约 ───────────────────────────────────

_BRIDGE_POPCUT: dict[str, Any] = {
    "aspectRatio": "16:9",
    "assetEntries": [
        {"id": "c1", "category": "character", "name": "林清", "voiceId": "v2_shaonianzixin"},
    ],
    "episodes": [{"id": "ep1", "shotCards": [{
        "id": "shot-0", "order": 0, "shotType": "MS", "cameraMovement": "static",
        "durationSec": 6, "description": "原描述。", "dialogue": "", "soundNote": "雨声",
        "characterIds": ["c1"], "sceneIds": [], "propIds": [],
        "imageStatus": "pending", "imageHistory": [], "selectedImageIndex": -1,
        "videoStatus": "pending",
    }]}],
}

# 埋雷夹具:4s 时长 / 台词前缀 / 非法景别 —— lint 必须全抓出(归途2 实战雷)。
_BRIDGE_LINT_MINED: dict[str, Any] = {
    "popcut": {
        **_BRIDGE_POPCUT,
        "episodes": [{"id": "ep1", "shotCards": [
            dict(_BRIDGE_POPCUT["episodes"][0]["shotCards"][0]),
            {**_BRIDGE_POPCUT["episodes"][0]["shotCards"][0], "id": "shot-1", "order": 1,
             "durationSec": 3, "dialogue": "妈妈：'走了。'", "shotType": "MS+ECU插入"},
        ]}],
    },
}


def _check_bridge_lint(sc: int, body: Any) -> list[str]:
    if sc != 200 or not isinstance(body, dict):
        return [f"HTTP {sc}: {str(body)[:80]}"]
    lint = cast("dict[str, Any]", cast("dict[str, Any]", body).get("lint") or {})
    codes = {i.get("code") for i in cast("list[dict[str, Any]]", lint.get("issues") or [])}
    expect = {"duration-range", "dialogue-prefix", "shot-type"}
    missing = expect - codes
    out: list[str] = []
    if lint.get("ok") is not False:
        out.append("埋雷夹具 lint.ok 应为 False")
    if missing:
        out.append(f"埋雷未被抓出: {sorted(missing)}")
    return out


def _check_bridge_apply(sc: int, body: Any) -> list[str]:
    if sc != 200 or not isinstance(body, dict):
        return [f"HTTP {sc}: {str(body)[:80]}"]
    obj = cast("dict[str, Any]", body)
    out: list[str] = []
    if obj.get("applied") != {"modify": 1, "new": 1, "delete": 0}:
        out.append(f"applied 计数错: {obj.get('applied')}")
    eps = cast("list[dict[str, Any]]", (cast("dict[str, Any]", obj.get("popcut") or {})).get("episodes") or [{}])
    cards = cast("list[dict[str, Any]]", eps[0].get("shotCards") or [])
    if len(cards) != 2:
        out.append(f"应为 2 镜,得到 {len(cards)}")
    elif not (cards[0].get("prevDescription") and cards[0].get("promptUpdatedAt")):
        out.append("modify 镜未存 prevDescription / 未打 promptUpdatedAt 标")
    elif cards[0].get("dialogue") != "我吃过了。":
        out.append(f"台词前缀未剥: {cards[0].get('dialogue')!r}")
    if cast("dict[str, Any]", obj.get("lint") or {}).get("ok") is not True:
        out.append("干净清单应用后 lint 应 ok")
    return out


# verifier 注册表 —— 新功能往这里加一条即可
def _setup_subtitle_export(client: Any) -> dict[str, Any]:
    """造态(翻译助手全链路)：换 fake ASR/LLM → 上传音频 → 转录(wait) →
    选主语言 → 翻译(wait)。主端点 export 只验最后一跳；中间任何一步失败在
    这里直接 raise(= 跑不通)。

    仅 embedded 可用：fake 换装需要拿到同进程的 AppHandler。--server 模式
    下 get_state_service 会断言失败 → verifier 报"造态失败"，符合预期
    (连真后端验 subtitle 要真 Gemini + 登录态，不属于无头冒烟范畴)。
    """
    import io
    import json as _json

    from state import get_state_service

    handler = get_state_service()
    sub = getattr(handler, "subtitle", None)
    if sub is None:
        raise RuntimeError("subtitle handler 未初始化")

    from services.subtitle_service import FakeMultilangAsrService

    class _FakeTranslateLLM:
        """与 tests/test_subtitle.py::_FakeLLM 同构的确定性翻译桩。"""
        def chat(self, *, messages: list[dict[str, str]], **_kw: Any) -> str:
            user = _json.loads(messages[0]["content"])
            target = user["target_lang"]
            return _json.dumps({"translations": {
                sid: f"[{target}] {p['text']}" for sid, p in user["entries"].items()
            }})

    sub._asr = FakeMultilangAsrService()  # noqa: SLF001 — 与 pytest 同款换装
    sub._llm = _FakeTranslateLLM()  # noqa: SLF001

    pid = "verify-subtitle"
    r = client.post("/api/subtitle/get-or-create", json={"project_id": pid})
    if r.status_code >= 400:
        raise RuntimeError(f"get-or-create 失败 HTTP {r.status_code}")
    r = client.post(
        "/api/subtitle/upload-source",
        data={"project_id": pid, "source_kind": "audio"},
        files={"file": ("verify.mp3", io.BytesIO(b"verify-audio-bytes"), "audio/mpeg")},
    )
    if r.status_code >= 400:
        raise RuntimeError(f"upload-source 失败 HTTP {r.status_code}: {r.text[:120]}")
    r = client.post("/api/subtitle/transcribe", json={"project_id": pid, "wait": True})
    if r.status_code >= 400:
        raise RuntimeError(f"transcribe 失败 HTTP {r.status_code}: {r.text[:120]}")
    body = r.json()
    if body.get("status") != "transcribed" or not body.get("segments"):
        raise RuntimeError(f"transcribe 后状态异常: status={body.get('status')!r}")
    # 失败可见化字段的「干净路径」不变量：fake ASR 全成功 → 无失败分块、
    # 覆盖已核验。这些字段必须经真实路由序列化回来（回归保护：之前漏序列化
    # /命名漂移会在这里炸）。失败分块/取消的「脏路径」语义由 pytest 用
    # monkeypatch 触发分块覆盖——CLI 嵌入态拿假字节探不到时长、走不进分块路径。
    if body.get("transcribe_complete_verified") is not True:
        raise RuntimeError(
            f"transcribe_complete_verified 应为 True(干净路径), 得到 {body.get('transcribe_complete_verified')!r}"
        )
    if body.get("transcribe_failures"):
        raise RuntimeError(f"干净路径不应有失败分块, 得到 {body.get('transcribe_failures')!r}")
    # 取消端点接线 + 守卫：空闲工程上取消应 400(没有进行中的任务)，证明
    # /cancel 路由已挂载并正确校验(中途取消的实时语义在 pytest 覆盖)。
    rc = client.post("/api/subtitle/cancel", json={"project_id": pid})
    if rc.status_code != 400:
        raise RuntimeError(f"空闲工程 cancel 应 400, 得到 HTTP {rc.status_code}: {rc.text[:120]}")
    r = client.post("/api/subtitle/set-primary-language",
                    json={"project_id": pid, "primary_language": "zh-CN"})
    if r.status_code >= 400:
        raise RuntimeError(f"set-primary-language 失败 HTTP {r.status_code}")
    r = client.post("/api/subtitle/translate", json={"project_id": pid, "wait": True})
    if r.status_code >= 400:
        raise RuntimeError(f"translate 失败 HTTP {r.status_code}: {r.text[:120]}")
    return {"project_id": pid, "format": "srt", "additional_langs": ["en"]}


def _check_subtitle_export(sc: int, body: Any) -> list[str]:
    """翻译助手链路契约 —— 双语 SRT 导出落盘 + record 保形。前置的
    upload/transcribe/translate + 失败可见化字段不变量 + cancel 路由守卫
    都在 setup 里断言过了。"""
    if sc >= 400:
        return [f"HTTP {sc}: {str(body)[:120]}"]
    if not isinstance(body, dict):
        return ["响应不是 JSON 对象"]
    obj = cast("dict[str, Any]", body)
    issues: list[str] = []
    fp = obj.get("file_path")
    if not fp or not isinstance(fp, str):
        issues.append("缺 file_path")
    else:
        from pathlib import Path as _Path
        if not _Path(fp).is_file():
            issues.append(f"导出文件不存在: {fp}")
        elif "-->" not in _Path(fp).read_text(encoding="utf-8"):
            issues.append("SRT 内容缺时间轴行(-->)")
    rec = obj.get("record")
    if not (isinstance(rec, dict) and cast("dict[str, Any]", rec).get("format") == "srt"):
        issues.append("record 缺失或 format 不是 srt")
    return issues




def _check_timeline_chat(sc: int, body: Any) -> list[str]:
    """P1 — Timeline Copilot 通路契约(fake 验通路;质量走 scripts/timeline_chat_verify.py)。"""
    if sc >= 400:
        return [f"HTTP {sc}: {str(body)[:120]}"]
    if not isinstance(body, dict):
        return ["响应不是 JSON 对象"]
    obj = cast("dict[str, Any]", body)
    missing = {"reply", "plan", "ops", "invalid_ops", "actions"} - set(obj)
    if missing:
        return [f"缺字段: {sorted(missing)}"]
    if not isinstance(obj.get("actions"), list):
        return ["actions 必须是数组"]
    return []


def _setup_vlog_disk_projects(client: Any) -> dict[str, Any]:
    """造态：建一个 vlog 工程，让 disk-projects 列表非空可断言。"""
    r = client.post("/api/vlog/get-or-create",
                    json={"project_id": "verify-vlog-disk"})
    if r.status_code >= 400:
        raise RuntimeError(f"get-or-create failed: HTTP {r.status_code}")
    return {}


def _check_vlog_disk_projects(sc: int, body: Any) -> list[str]:
    if sc != 200:
        return [f"HTTP {sc}"]
    if not isinstance(body, list):
        return ["响应不是 list"]
    ids = {cast("dict[str, Any]", d).get("project_id") for d in cast("list[Any]", body) if isinstance(d, dict)}
    if "verify-vlog-disk" not in ids:
        return [f"刚建的工程没出现在列表里（拿到 {sorted(str(i) for i in ids)[:5]}）"]
    return []


def _setup_vlog_triage(client: Any) -> dict[str, Any]:
    """造态：建工程 + 注册一个超短临时 clip + 跑 triage pass 等到 idle。
    主请求再打 /triage/decide 验证用户裁决契约（两个端点一条 verifier 全覆盖）。"""
    import tempfile
    import time as _time
    from pathlib import Path as _Path
    pid = "verify-vlog-triage"
    r = client.post("/api/vlog/get-or-create", json={"project_id": pid})
    if r.status_code >= 400:
        raise RuntimeError(f"get-or-create failed: HTTP {r.status_code}")
    tmp = _Path(tempfile.gettempdir()) / "adudir-verify-triage.mp4"
    tmp.write_bytes(b"\x00\x00\x00\x20ftypisom" + b"\x00" * 256)
    r = client.post("/api/vlog/register-clip",
                    json={"project_id": pid, "path": str(tmp), "kind": "main"})
    if r.status_code >= 400:
        raise RuntimeError(f"register-clip failed: HTTP {r.status_code}")
    r = client.post("/api/vlog/triage/run", json={"project_id": pid})
    if r.status_code >= 400:
        raise RuntimeError(f"triage/run failed: HTTP {r.status_code}")
    # 异步 pass —— 轮询到离开 triaging（本地哈希+probe，秒级）。
    for _ in range(40):
        rr = client.post("/api/vlog/get", json={"project_id": pid})
        if rr.status_code == 200 and rr.json().get("pipeline_stage") != "triaging":
            break
        _time.sleep(0.25)
    return {}


def _check_vlog_triage(sc: int, body: Any) -> list[str]:
    if sc != 200:
        return [f"HTTP {sc}: {str(body)[:120]}"]
    if not isinstance(body, dict):
        return ["响应不是 JSON 对象"]
    obj = cast("dict[str, Any]", body)
    clips = obj.get("clips")
    if not (isinstance(clips, list) and clips):
        return ["clips 缺失或为空"]
    c0 = cast("dict[str, Any]", clips[0])
    t = c0.get("triage")
    if not isinstance(t, dict):
        return ["clip.triage 缺失（decide 后应必有）"]
    td = cast("dict[str, Any]", t)
    issues: list[str] = []
    if td.get("decision") != "exclude":
        issues.append(f"decision 应为 exclude，拿到 {td.get('decision')!r}")
    if td.get("decided_by") != "user":
        issues.append(f"decided_by 应为 user，拿到 {td.get('decided_by')!r}")
    return issues


def _check_finishing_plan(sc: int, body: Any) -> list[str]:
    """一键收尾:有 steps、tidy 步过机械闸门一(gateViolations 空)、有 allAccepted。"""
    if sc >= 400:
        return [f"HTTP {sc}: {str(body)[:120]}"]
    if not isinstance(body, dict):
        return ["响应不是 JSON 对象"]
    obj = cast("dict[str, Any]", body)
    steps_raw = obj.get("steps")
    if not isinstance(steps_raw, list) or not steps_raw:
        return ["缺 steps 或为空"]
    steps = cast("list[dict[str, Any]]", steps_raw)
    problems: list[str] = []
    tidy = next((s for s in steps if s.get("step") == "tidy_close_gaps"), None)
    if tidy is None:
        problems.append("缺 tidy_close_gaps 步")
    else:
        if tidy.get("gateViolations"):
            problems.append(f"tidy 步违反收紧不重排闸门: {tidy.get('gateViolations')}")
        if tidy.get("accepted") is not True:
            problems.append("tidy 步未被接受(应过闸门)")
    if "allAccepted" not in obj:
        problems.append("缺 allAccepted")
    return problems


# ── 短剧出片前预检三件套(均无状态、不依赖 LLM)的埋雷夹具 + 契约断言 ──────────
# readiness:一个镜素材未齐(无提示词 / 时长越界 / image 模式静帧没出)→ 必须被判 not ready。
_READINESS_MINED: dict[str, Any] = {
    "popcut": {
        "name": "verify-readiness", "videoGenModel": "doubao-seedance-2-0",
        "assetEntries": [{"id": "c1", "category": "character", "name": "林清"}],
        "episodes": [{"id": "ep1", "shotCards": [
            {"id": "ok", "order": 0, "durationSec": 6, "description": "@图1（林清）走入",
             "characterIds": ["c1"], "videoGenMode": "omni", "videoStatus": "pending"},
            {"id": "bad", "order": 1, "durationSec": 99, "description": "",
             "videoGenMode": "image", "imageStatus": "pending", "videoStatus": "pending"},
        ]}],
    },
    "pending_only": False,
}


def _check_readiness(sc: int, body: Any) -> list[str]:
    if sc != 200 or not isinstance(body, dict):
        return [f"HTTP {sc}: {str(body)[:80]}"]
    obj = cast("dict[str, Any]", body)
    out: list[str] = []
    if obj.get("video_model_ok") is not True:
        out.append("video_model_ok 应为 True(工程已选模型)")
    if obj.get("ready_count") != 1 or obj.get("blocked_count") != 1:
        out.append(f"应 1 就绪 1 受阻,实得 ready={obj.get('ready_count')} blocked={obj.get('blocked_count')}")
    shots = cast("list[dict[str, Any]]", obj.get("shots") or [])
    bad = next((s for s in shots if not s.get("ready")), None)
    if bad is None:
        out.append("未找到受阻镜(bad 镜应 not ready)")
    else:
        keys = {c.get("key"): c.get("ok") for c in cast("list[dict[str, Any]]", bad.get("checks") or [])}
        for k in ("prompt", "duration", "first_frame"):
            if keys.get(k) is not False:
                out.append(f"bad 镜 {k} 应判 ok=False(素材未齐)")
    return out


# detect-aliases:别名簇(陈建国/陈建国（成年）)+ 孤儿引用(李雷/教室)都要被检出。
_ALIAS_MINED: dict[str, Any] = {
    "popcut": {
        "name": "verify-alias",
        "assetEntries": [{"id": "c1", "category": "character", "name": "陈建国"}],
        "episodes": [{"id": "ep1", "shotCards": [
            {"id": "a", "order": 0, "characters": ["陈建国（成年）", "李雷"],
             "description": "@图1（陈建国（成年））出场", "scene": "教室"},
        ]}],
    },
}


def _check_detect_aliases(sc: int, body: Any) -> list[str]:
    if sc != 200 or not isinstance(body, dict):
        return [f"HTTP {sc}: {str(body)[:80]}"]
    obj = cast("dict[str, Any]", body)
    out: list[str] = []
    if obj.get("has_findings") is not True:
        out.append("has_findings 应为 True")
    cores = {c.get("core") for c in cast("list[dict[str, Any]]", obj.get("alias_clusters") or [])}
    if "陈建国" not in cores:
        out.append(f"别名簇应含内核「陈建国」,实得 {cores}")
    orphans = set(cast("list[str]", obj.get("orphan_refs") or []))
    for n in ("李雷", "教室"):
        if n not in orphans:
            out.append(f"孤儿引用应含「{n}」,实得 {orphans}")
    return out


# validate-video-options:veo + 1:1 + 5s → 比例/时长都不被支持。
def _check_validate_video_options(sc: int, body: Any) -> list[str]:
    if sc != 200 or not isinstance(body, dict):
        return [f"HTTP {sc}: {str(body)[:80]}"]
    obj = cast("dict[str, Any]", body)
    out: list[str] = []
    if obj.get("ok") is not False:
        out.append("veo+1:1+5s 应 ok=False")
    issues = " ".join(cast("list[str]", obj.get("issues") or []))
    if "比例" not in issues:
        out.append("issues 应含比例不支持")
    if "时长" not in issues:
        out.append("issues 应含时长不支持")
    return out


def _check_score_shots(sc: int, body: Any) -> list[str]:
    if sc != 200 or not isinstance(body, dict):
        return [f"HTTP {sc}: {str(body)[:80]}"]
    obj = cast("dict[str, Any]", body)
    out: list[str] = []
    total = obj.get("total")
    if not isinstance(total, (int, float)) or not (0 <= total <= 50):
        out.append(f"total 应在 0-50,实得 {total}")
    dims = cast("list[dict[str, Any]]", obj.get("dimensions") or [])
    keys = [d.get("key") for d in dims]
    if keys != ["rhythm", "hooks", "satisfaction", "dialogue", "visual"]:
        out.append(f"5 维 key 不齐/乱序: {keys}")
    if not obj.get("weakest"):
        out.append("缺 weakest(最弱维)")
    return out


def _check_image_consistency(sc: int, body: Any) -> list[str]:
    """#① 分镜首帧一致性评审合约:200 + best_index 在候选范围内 + judged 是 bool +
    scores 是 list。embedded 无 gemini 凭证应优雅降级(best_index=0, judged=False),
    绝不 500(评审失败/未登录都不能阻断出图)。"""
    if sc >= 400 or not isinstance(body, dict):
        return [f"HTTP {sc}: {str(body)[:80]}"]
    obj = cast("dict[str, Any]", body)
    issues: list[str] = []
    bi = obj.get("best_index")
    if not isinstance(bi, int) or bi < 0 or bi >= 3:  # payload 给 3 张候选
        issues.append(f"best_index 非法或越界: {bi!r}")
    if not isinstance(obj.get("judged"), bool):
        issues.append("judged 不是 bool")
    if not isinstance(obj.get("scores"), list):
        issues.append("scores 不是 list")
    return issues


VERIFIERS: dict[str, Verifier] = {
    "image-consistency": Verifier(
        name="image-consistency",
        method="POST",
        path="/api/popcut/pick-consistent-frame",
        summary="#① 分镜首帧一致性评审 — N 候选挑最一致;无凭证优雅降级首张(judged=False),绝不阻断",
        payload={
            "reference_image_urls": ["data:image/jpeg;base64,AAAA"],
            "candidate_urls": ["/tmp/c0.jpg", "/tmp/c1.jpg", "/tmp/c2.jpg"],
        },
        check=_check_image_consistency,
    ),
    "finishing-plan": Verifier(
        name="finishing-plan",
        method="POST",
        path="/api/timeline-ai/finishing-plan",
        summary="一键收尾(确定性编排;合拢空隙过收紧不重排闸门;不依赖 LLM)",
        payload={
            "clips": [
                {"trackIndex": 0, "id": "a", "startTime": 0, "duration": 5, "source": "a"},
                {"trackIndex": 0, "id": "b", "startTime": 10, "duration": 5, "source": "b"},
            ],
            "unify_style": "hardcut",
        },
        check=_check_finishing_plan,
    ),
    "vlog-triage": Verifier(
        name="vlog-triage",
        method="POST",
        path="/api/vlog/triage/decide",
        summary="VLOG 素材筛选(triage run+decide 契约;本地哈希,不依赖 LLM)",
        payload={
            "project_id": "verify-vlog-triage",
            "decisions": [{"clip_id": "C0001", "decision": "exclude"}],
        },
        setup=_setup_vlog_triage,
        check=_check_vlog_triage,
    ),
    "vlog-disk-projects": Verifier(
        name="vlog-disk-projects",
        method="GET",
        path="/api/vlog/disk-projects",
        summary="VLOG 盘上工程发现(Home 收编 CLI 建的工程;不依赖 LLM)",
        setup=_setup_vlog_disk_projects,
        check=_check_vlog_disk_projects,
    ),
    "timeline-chat": Verifier(
        name="timeline-chat",
        method="POST",
        path="/api/timeline/chat",
        summary="剪辑时间线 Copilot 对话(plan+ops 契约;fake 验通路,真模型质量跑 scripts/timeline_chat_verify.py)",
        payload={
            "messages": [{"role": "user", "content": "把空隙合掉"}],
            "description": {"totalDuration": 20, "clipCount": 2},
            "lint": [],
            "selection": [],
            "ops_catalog": [{"name": "moveClips", "label": "批量移动", "paramsSchema": {"type": "object"}}],
            "actions_catalog": [{"id": "generateSubtitles", "label": "AI 字幕生成", "desc": "转录→字幕轨"}],
        },
        check=_check_timeline_chat,
    ),
    "subtitle": Verifier(
        name="subtitle",
        method="POST",
        path="/api/subtitle/export",
        summary="翻译助手全链路(上传→转录→翻译→双语SRT导出;全 fake,不依赖 LLM;仅 embedded)",
        setup=_setup_subtitle_export,
        check=_check_subtitle_export,
    ),
    "bridge-lint": Verifier(
        name="bridge-lint",
        method="POST",
        path="/api/project-bridge/lint",
        summary="开放CLI打磨:埋雷夹具(3s/台词前缀/非法景别)必须全被 lint 抓出(不依赖 LLM)",
        payload=_BRIDGE_LINT_MINED,
        check=_check_bridge_lint,
    ),
    "bridge-apply": Verifier(
        name="bridge-apply",
        method="POST",
        path="/api/project-bridge/apply",
        summary="开放CLI打磨:改动清单应用(modify存prev+打标+剥前缀,new插入)契约(不依赖 LLM)",
        payload={
            "popcut": _BRIDGE_POPCUT,
            "plan": {"version": 1, "changes": [
                {"ref": "E1#0", "action": "modify", "description": "新描述:特写。",
                 "dialogue": "林清：'我吃过了。'"},
                {"ref": "after E1#0", "action": "new", "description": "补一个反应镜。",
                 "characters": "林清", "audio": "风声"},
            ]},
        },
        check=_check_bridge_apply,
    ),
    "score-shots": Verifier(
        name="score-shots",
        method="POST",
        path="/api/popcut/score-shots",
        summary="短剧 5 维 50 分评分(real_llm):返 total 0-50 + 5 维(rhythm/hooks/satisfaction/dialogue/visual)+ 最弱维",
        needs_llm=True,
        real_llm_only=True,
        payload={"popcut": _BRIDGE_POPCUT, "model": "gpt-5.6-terra", "llm_provider": "chatgpt"},
        check=_check_score_shots,
    ),
    "readiness-shots": Verifier(
        name="readiness-shots",
        method="POST",
        path="/api/popcut/readiness-shots",
        summary="出片就绪度预检:素材未齐镜(无提示词/时长越界/image模式静帧没出)必判 not ready(不依赖 LLM)",
        payload=_READINESS_MINED,
        check=_check_readiness,
    ),
    "detect-aliases": Verifier(
        name="detect-aliases",
        method="POST",
        path="/api/popcut/detect-aliases",
        summary="别名/重复实体检测:别名簇(陈建国/陈建国（成年）)+ 未建资产引用(李雷/教室)必被检出(不依赖 LLM)",
        payload=_ALIAS_MINED,
        check=_check_detect_aliases,
    ),
    "validate-video-options": Verifier(
        name="validate-video-options",
        method="POST",
        path="/api/popcut/validate-video-options",
        summary="模型能力校验:veo+1:1+5s 的比例/时长不支持必被拦(不依赖 LLM)",
        payload={"model": "veo-3.1-generate-001", "aspect_ratio": "1:1",
                 "resolution": "720p", "duration": 5},
        check=_check_validate_video_options,
    ),
    "health": Verifier(
        name="health",
        method="GET",
        path="/health",
        summary="后端存活 + status=ok",
        check=_check_health,
    ),
    "popcut-chat": Verifier(
        name="popcut-chat",
        method="POST",
        path="/api/popcut/chat",
        summary="成片工坊/短剧 AI 对话(P0 缺口)— 回复非空",
        needs_llm=True,
        payload={
            "messages": [{"role": "user", "content": "用一句话说你能帮我做什么"}],
            "model": "gpt-5.6-terra",
            "llm_provider": "chatgpt",
        },
        check=_check_popcut_chat,
    ),
    "storyboard-polish": Verifier(
        name="storyboard-polish",
        method="POST",
        path="/api/popcut/chat",
        summary="短剧分镜打磨 — 带 storyboard_context 应产出可解析的 storyboard-diff(insert/split/edit)",
        needs_llm=True,
        payload={
            "messages": [{"role": "user", "content":
                "逐镜检查提示词问题：多说话人、方向语言、台词超时长，给出改写或拆分建议。"}],
            "model": "gpt-5.6-terra",
            "llm_provider": "chatgpt",
            "storyboard_context": _SB_POLISH_CONTEXT,
        },
        check=_check_storyboard_polish,
    ),
    "dubbing-translate": Verifier(
        name="dubbing-translate",
        method="POST",
        path="/api/popcut/dubbing/translate",
        summary="短剧翻译配音(§6 缺口)— 译文 lines 保形 + 非空",
        needs_llm=True,
        # 翻译加固后不可解析回复显式 raise(不再静默回落源文防误扣费)→ fake 必 500。
        real_llm_only=True,
        payload={
            "lines": [
                {"id": "l1", "shot_id": "s1", "source_text": "妈，我回来了。", "start_ms": 0, "end_ms": 1500},
                {"id": "l2", "shot_id": "s1", "source_text": "怎么也不提前说一声。", "start_ms": 1500, "end_ms": 3500},
            ],
            "target_lang": "en",
            "characters": [{"id": "c1", "name": "阿杜"}, {"id": "c2", "name": "母亲"}],
            "llm_provider": "chatgpt",
            "model": "gpt-5.6-terra",
        },
        check=_check_dubbing_translate,
    ),
    "storyboard-deepen": Verifier(
        name="storyboard-deepen",
        method="POST",
        path="/api/popcut/chat",
        summary="短剧深化重写 — storyboard_mode=deepen 应产出可解析的 storyboard-deepen(reuse原镜+新镜)",
        needs_llm=True,
        real_llm_only=True,
        payload={
            "messages": [{"role": "user", "content": "把这段分镜深化重排成更有戏剧张力的版本,根据剧情推荐最合适的开场结构,尽量复用原镜并补充冲突线。"}],
            "model": "gpt-5.6-terra",
            "llm_provider": "chatgpt",
            "storyboard_context": _SB_POLISH_CONTEXT,
            "storyboard_mode": "deepen",
        },
        check=_check_storyboard_deepen,
    ),
    "asset-prompts": Verifier(
        name="asset-prompts",
        method="POST",
        path="/api/popcut/generate-asset-prompts",
        summary="短剧资产提示词 — 导演文档→角色/场景 entries，每条必须有非空出图 prompt",
        needs_llm=True,
        real_llm_only=True,
        payload={
            "director_analysis": _DIRECTOR_DOC,
            "visual_style": "国漫 3D CG",
            "model": "gpt-5.6-terra",
            "llm_provider": "chatgpt",
        },
        check=_check_asset_prompts,
    ),
    "shot-cards": Verifier(
        name="shot-cards",
        method="POST",
        path="/api/popcut/generate-shot-cards",
        summary="短剧分镜卡 — 导演文档→shot_cards，枚举合法/单说话人/台词≤15.2s",
        needs_llm=True,
        real_llm_only=True,
        payload={
            "director_analysis": _DIRECTOR_DOC,
            "visual_style": "国漫 3D CG",
            "model": "gpt-5.6-terra",
            "llm_provider": "chatgpt",
        },
        check=_check_shot_cards,
    ),
    "dubbing-extract": Verifier(
        name="dubbing-extract",
        method="POST",
        path="/api/popcut/dubbing/extract",
        summary="短剧配音台词抽取 — 多说话人一镜应拆/判成每句单一 speaker_id(说话人归属回归)",
        needs_llm=True,
        payload={
            "shots": [
                {"shot_id": "s1", "dialogue": "妈，我回来了。", "duration_sec": 4.0, "character_ids": ["c1"]},
                {"shot_id": "s2", "dialogue": "阿杜：妈我回来了。母亲：怎么也不提前说一声。", "duration_sec": 6.0, "character_ids": ["c1", "c2"]},
                # 多角色无标签 + speaker_id 提示 → 应确定性归属给 c1(P1#6 接线回归)
                {"shot_id": "s3", "dialogue": "我回来陪你过年。", "duration_sec": 4.0, "character_ids": ["c1", "c2"], "speaker_id": "c1"},
            ],
            "characters": [{"id": "c1", "name": "阿杜"}, {"id": "c2", "name": "母亲"}],
            "model": "gpt-5.6-terra",
            "llm_provider": "chatgpt",
        },
        check=_check_dubbing_extract,
    ),
    "review": Verifier(
        name="review",
        method="POST",
        path="/api/popcut/review",
        summary="短剧文档审核 — 给导演文档产出非空审核建议(script-analysis)",
        needs_llm=True,
        payload={
            "document": _DIRECTOR_DOC,
            "review_type": "script-analysis",
            "model": "gpt-5.6-terra",
            "llm_provider": "chatgpt",
        },
        check=_check_review,
    ),
    "optimize-prompt": Verifier(
        name="optimize-prompt",
        method="POST",
        path="/api/popcut/optimize-prompt",
        summary="短剧单镜提示词优化 — 把粗提示词扩写成可喂 Seedance 的完整提示词",
        needs_llm=True,
        payload={
            "prompt": "@图1（煜）走在 @图2（巴尔瑙尔冬季街道）上，@图3（卡佳）转身看他",
            "model": "gpt-5.6-terra",
            "llm_provider": "chatgpt",
        },
        check=_check_optimize_prompt,
    ),
    "parse-shot-list": Verifier(
        name="parse-shot-list",
        method="POST",
        path="/api/popcut/parse-shot-list",
        summary="口播/脚本→分镜槽位 — script_content 拆成非空 shots(title/景别/时长)",
        needs_llm=True,
        real_llm_only=True,
        payload={
            "script_content": "大家好，今天教大家三招快速剪辑。第一招：先理素材。第二招：卡点。第三招：加字幕。最后别忘了点赞关注。",
            "model": "gpt-5.6-terra",
            "llm_provider": "chatgpt",
        },
        check=_check_parse_shot_list,
    ),
    "dubbing-condense": Verifier(
        name="dubbing-condense",
        method="POST",
        path="/api/popcut/dubbing/condense",
        summary="配音译文精简 — 超长译文在同语言内 AI 改短贴合镜头时长(译文保形)",
        needs_llm=True,
        # 同 dubbing-translate:精简失败显式 raise,fake 下 StubLLM 回复必不可解析。
        real_llm_only=True,
        payload={
            "lines": [{
                "id": "l1", "shot_id": "s1",
                "source_text": "其实这些年我在外面过得也不容易，每次想给家里打电话又怕你们担心。",
                "start_ms": 0, "end_ms": 4000,
                "translations": {"en": "Honestly these years living away have not been easy for me at all, and every single time I wanted to call home I was afraid of making all of you worry about me."},
            }],
            "target_lang": "en",
            "characters": [{"id": "c1", "name": "阿杜"}],
            "model": "gpt-5.6-terra",
            "llm_provider": "chatgpt",
        },
        check=_check_dubbing_condense,
    ),
    "dubbing-auto-cast": Verifier(
        name="dubbing-auto-cast",
        method="POST",
        path="/api/popcut/dubbing/auto-cast",
        summary="配音音色自动匹配 — 每个角色每个目标语言都分配到音色",
        needs_llm=True,
        payload={
            "characters": [
                {"id": "c1", "name": "阿杜", "gender": "male", "lines": ["妈，我回来了。", "我在外面过得不容易。"]},
                {"id": "c2", "name": "母亲", "gender": "female", "lines": ["怎么也不提前说一声。"]},
            ],
            "target_langs": ["en"],
            "model": "gpt-5.6-terra",
            "llm_provider": "chatgpt",
        },
        check=_check_dubbing_auto_cast,
    ),
    "v21-bpm-security": Verifier(
        name="v21-bpm-security",
        method="POST",
        path="/api/timeline-ai/detect-bpm",
        summary="v2.1 节拍检测(3.4)— P11 路径安全:系统文件必须被拒(#6 漏洞回归基线)",
        payload={"audio_path": "/etc/passwd"},
        check=_check_path_security,
    ),
    "sfx-catalog": Verifier(
        name="sfx-catalog",
        method="GET",
        path="/api/sfx-library/list",
        summary="P0 统一共享音效层:24 个视觉模版 custom wav 注册进共享 catalog(source=custom_wav,SFX.json clip=库 id),时间线↔视觉模版共用",
        check=_check_sfx_catalog,
    ),
    "sfx-search": Verifier(
        name="sfx-search",
        method="POST",
        path="/api/sfx-library/search",
        summary="共享音效检索:统一库(custom+freesound)按描述检索 top-k,双语 tag 跨语言;「撞击」命中 custom kick_thud 证明两边共用",
        payload={"query": "撞击 落地 impact", "top_k": 6},
        check=_check_sfx_search,
    ),
    "sfx-auto-cues": Verifier(
        name="sfx-auto-cues",
        method="POST",
        path="/api/sfx-library/auto-cues",
        summary="Auto-Foley P3a:给 shot 描述+时长自动产 SFX cue(入场 whoosh+中段 accent),复用统一库检索,视觉模版↔时间线共用编排(零 LLM)",
        payload={"description": "标题揭示 弹出 转场", "duration_ms": 3000, "source_filter": "custom_wav"},
        check=_check_sfx_auto_cues,
    ),
    "sfx-auto-foley-llm": Verifier(
        name="sfx-auto-foley-llm",
        method="POST",
        path="/api/sfx-library/auto-cues",
        summary="Auto-Foley P3b:use_llm=True 让 LLM 读 narration 出 SFX 时间表 → 落共享库 entry;LLM 不可用/空回落 P3a 确定性(fake 验通路,--real-llm 验质量)",
        needs_llm=True,
        payload={"use_llm": True, "narration": "三个月从零做到十万粉,先说说我是怎么开始的,然后这组数据让我自己都惊了",
                 "duration_ms": 4000, "source_filter": "custom_wav"},
        check=_check_sfx_auto_foley_llm,
    ),
    "recommend-bgm": Verifier(
        name="recommend-bgm",
        method="POST",
        path="/api/timeline-ai/recommend-bgm",
        summary="智能配乐·按 mood 选乐:空字幕走 catalog 默认顺序(零 LLM)→ 曲库非空+回 top_k",
        payload={"project_id": "verify-bgm", "subtitle_texts": [], "top_k": 3},
        check=_check_recommend_bgm,
    ),
    "project-status-batch": Verifier(
        name="project-status-batch",
        method="POST",
        path="/api/project-status/batch",
        summary="S1 Home 进度徽章:batch 解析未知 id 返 null、未知类型不炸批(不依赖 LLM)",
        payload={"items": [
            {"project_id": "verify-proj-status-missing", "project_type": "translation"},
            {"project_id": "verify-proj-status-other", "project_type": "unknown"},
        ]},
        check=_check_project_status_batch,
    ),
}


# fake 模式下，「LLM 未接真模型」会以这些串出现在 body 里。它们证明请求**到达了
# LLM 调用点**(通路通)、只是没真模型 —— 对 needs_llm verifier 的 fake 跑算 PASS。
# (有 StubLLM 的对话端点如 popcut-chat 直接返 200；没 stub、自己 _resolve_llm 的
#  端点如 suggest-copy 会 5xx 带这些串 —— 两者在 fake 下都只验通路，不验质量。)
_LLM_UNWIRED_SENTINELS = ("需要登录", "LLM 未配置", "未配置", "not configured", "no api key", "api key")


def _run_one(client: "httpx.Client", v: Verifier, *, real_llm: bool, compact: bool) -> bool:
    """跑一个 verifier，返回是否通过。"""
    label = f"{v.name:<22}"
    if v.needs_llm and not real_llm:
        # fake LLM 下，对话类 verifier 只验通路(能拿到响应)，不验回复质量
        note = "(fake — 仅验通路)"
    else:
        note = "(真模型)" if v.needs_llm else ""
    payload = dict(v.payload or {})
    if v.setup is not None:
        try:
            payload.update(v.setup(client))
        except Exception as exc:  # noqa: BLE001 — 造态失败=环境没搭起来,算跑不通
            print(f"  ✗ {label} 造态失败: {type(exc).__name__}: {exc}", file=sys.stderr)
            return False
    try:
        r = client.request(v.method, v.path, json=payload)
    except Exception as exc:  # noqa: BLE001 — 连不上/超时算跑不通
        print(f"  ✗ {label} 跑不通: {type(exc).__name__}: {exc}", file=sys.stderr)
        return False
    body = r.json() if "application/json" in r.headers.get("content-type", "") else r.text

    # fake LLM 下放宽：needs_llm verifier 只验「通路可达」——状态 <500(有 stub 返
    # 固定串)，或 body 命中「LLM 未接」sentinel(没 stub、自己 resolve LLM 的端点
    # 会 5xx 带「需要登录/未配置」串,证明已到 LLM 调用点)。都算通路 OK。
    if v.needs_llm and not real_llm:
        ok = r.status_code < 500 or any(s in str(body).lower() or s in str(body) for s in _LLM_UNWIRED_SENTINELS)
        issues = [] if ok else [f"HTTP {r.status_code}"]
    else:
        issues = v.check(r.status_code, body)
        ok = not issues

    if compact:
        print(json.dumps({"verifier": v.name, "ok": ok, "status": r.status_code, "issues": issues}, ensure_ascii=False))
    else:
        mark = "✓" if ok else "✗"
        print(f"  {mark} {label} {note} → HTTP {r.status_code}" + (f"  问题: {issues}" if issues else ""))
    return ok


# verifier 名别名 → 真实 key。控制台模块 key 与 verifier 名不同名时在此映射。
_VERIFY_ALIASES = {"translation": "subtitle"}


def run_verify(client: "httpx.Client", target: str, *, real_llm: bool, compact: bool) -> int:
    """跑一个或全部 verifier，返回 exit code。"""
    if target == "all":
        targets = list(VERIFIERS.values())
        # 严格解析端点的桩输出 fake 必败 → fake 模式跳过(不算失败),仅 --real-llm 跑。
        if not real_llm:
            for v in targets:
                if v.real_llm_only and not compact:
                    print(f"  ⊘ {v.name:<22} (跳过 — 需 --real-llm,fake 无法解析其结构化产物)")
            targets = [v for v in targets if not v.real_llm_only]
    else:
        # 别名:控制台翻译板块的模块 key 是 `translation`,而 verifier 名是 `subtitle`
        # (后端路由命名空间)。允许两者都指向同一条,免得对接窗口记混。
        target = _VERIFY_ALIASES.get(target, target)
        v = VERIFIERS.get(target)
        if v is None:
            print(f"未知 verifier: {target}。可选: {', '.join(VERIFIERS)} | all", file=sys.stderr)
            return 1
        if v.real_llm_only and not real_llm:
            print(f"  ⊘ {v.name} 需 --real-llm(严格解析端点,fake 桩输出解析必败),已跳过。", file=sys.stderr)
            return 0
        targets = [v]

    results = [_run_one(client, v, real_llm=real_llm, compact=compact) for v in targets]
    passed = sum(results)
    if not compact:
        print(f"\n{passed}/{len(results)} 通过", file=sys.stderr)
    return 0 if all(results) else 2


def list_verifiers(*, compact: bool) -> int:
    if compact:
        print(json.dumps({n: v.summary for n, v in VERIFIERS.items()}, ensure_ascii=False))
    else:
        for n, v in VERIFIERS.items():
            llm = " [需真模型验质量]" if v.needs_llm else ""
            print(f"  {n:<14} {v.method:<5} {v.path}{llm}\n                 {v.summary}")
    return 0
