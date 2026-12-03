# -*- coding: utf-8 -*-
"""自动打磨闭环：score → 改最弱维 → 应用 → 重评 → 只在分数上升时接受。

这是从 ADu 的 autopolish 学来的形状，换个实现：
  确定性变异算子（规则）+ 确定性适应度（score.py）+ lint 闸门 + 有界取最优

为什么这么设计：
  · 让大模型一次产出成片 = 抽彩票，没有判决信号
  · 每一轮只改一个维度、只动最少的镜，改坏了分数不涨，直接丢弃
  · lint 有一票否决权，防止"分数涨了但片子坏了"

变异算子可以外挂：传 planner=fn(dim, shots, card) -> [change]，就能把 LLM 接进来。
默认全是规则，离线可跑。
"""
import copy

from . import lint as lintmod
from . import score as scoremod

# 模型时长上限（和 lint 同源）
from .lint import DURATION_BY_MODEL, SHOT_TYPES, MOVES

SIZES = ["大远景", "远景", "全景", "中景", "中近景", "近景", "特写", "大特写"]
RANK = {s: i for i, s in enumerate(SIZES)}
LADDER = ["全景", "中景", "近景", "中景", "中近景", "特写"]


def _clamp(v, lo, hi):
    return max(lo, min(hi, v))


def _half(x):
    return round(x * 2) / 2


def _dur_range(model):
    for k, rng in DURATION_BY_MODEL.items():
        if k and k in (model or "").lower():
            return rng
    return DURATION_BY_MODEL["通用"]


# ---------------- 变异算子：每个维度一组最小改动 ----------------
def _plan_rhythm(shots, card, model):
    lo, hi = _dur_range(model)
    d = [float(s.get("duration") or 3) for s in shots]
    med = sorted(d)[len(d) // 2] if d else 3
    plan = []

    # 马拉松镜：拆成两镜（有画面内容可拆时），否则压时长
    th = max(med * 4, 20)
    for i, x in enumerate(d):
        if x <= th:
            continue
        if x > lo * 2 + 1:
            cut = _half(_clamp(x / 2, lo, hi))
            plan.append({"op": "split", "i": i, "at": cut})
            break
        plan.append({"op": "set", "i": i, "duration": _clamp(_half(x * 0.6), lo, hi)})

    # 机关枪：合并前两镜
    if not plan:
        run = 0
        for i, x in enumerate(d):
            run = run + 1 if x < 0.8 else 0
            if run >= 4:
                plan.append({"op": "merge", "i": i - 1})
                break

    # 离散度太低：拉开长短
    if not plan:
        vals = sorted(set(d))
        if len(vals) <= 2 and len(d) >= 6:
            for i in range(len(d)):
                tgt = _clamp(_half(med * (1.35 if i % 2 == 0 else 0.75)), lo, hi)
                plan.append({"op": "set", "i": i, "duration": tgt})

    # 平均过长/过短
    if not plan and d:
        avg = sum(d) / len(d)
        if avg > 8:
            for i, x in enumerate(d):
                if x > 6:
                    plan.append({"op": "set", "i": i, "duration": _clamp(_half(x * 0.7), lo, hi)})
        elif len(d) >= 10 and avg < 1.5:
            for i in range(0, len(d), 3):
                plan.append({"op": "set", "i": i, "duration": _clamp(_half(med * 2.2), lo, hi)})
    return plan


def _plan_variety(shots, card, model):
    n = len(shots)
    plan = []
    sizes = [s.get("size") or "中景" for s in shots]
    cams = [s.get("camera") or "平视" for s in shots]
    moves = [s.get("move") or "固定" for s in shots]

    # 连续 3 同景别 → 中间那镜换一档
    for i in range(n - 2):
        if sizes[i] == sizes[i + 1] == sizes[i + 2]:
            cur = RANK.get(sizes[i + 1], 3)
            tgt = SIZES[min(7, cur + 1)] if cur < 5 else SIZES[max(0, cur - 1)]
            plan.append({"op": "set", "i": i + 1, "size": tgt})
            break

    # 景别太单一 → 套阶梯
    if not plan and len(set(sizes)) < 3 and n >= 4:
        for i in range(n):
            plan.append({"op": "set", "i": i, "size": LADDER[i % len(LADDER)]})

    # 机位单一 → 轮转
    if len(set(cams)) <= 1 and n >= 5:
        rot = ["平视", "侧拍", "俯拍", "仰拍"]
        for i in range(n):
            plan.append({"op": "set", "i": i, "camera": rot[i % len(rot)]})

    # 全固定 → 给远景推镜、特写给推翻
    if len(set(moves)) <= 1 and n >= 6:
        for i, s in enumerate(shots):
            sz = s.get("size")
            mv = "推镜" if sz in ("远景", "全景", "特写") else "移镜" if sz == "中景" else "固定"
            plan.append({"op": "set", "i": i, "move": mv})
    return plan


def _plan_grammar(shots, card, model):
    plan = []
    first = {}
    for i, s in enumerate(shots):
        first.setdefault(s.get("scene") or "", i)

    # 场景首镜不是建立镜头
    for scene, i in first.items():
        if scene and shots[i].get("size") not in ("大远景", "远景", "全景"):
            plan.append({"op": "set", "i": i, "size": "全景", "move": "移镜"})

    # 台词镜没有正反打
    dlg = [i for i, s in enumerate(shots) if s.get("dialogue")]
    if len(dlg) >= 2 and not plan:
        for k, i in enumerate(dlg):
            plan.append({"op": "set", "i": i,
                         "size": "中近景" if k % 2 == 0 else "近景",
                         "camera": "过肩" if k % 2 else "平视"})

    # 特写滥用 → 降档
    n = len(shots)
    cu = [i for i, s in enumerate(shots) if s.get("size") in ("特写", "大特写")]
    if n >= 6 and len(cu) / n > 0.5:
        for i in cu[::2]:
            plan.append({"op": "set", "i": i, "size": "中近景"})

    # 空镜 → 删掉（没内容留着只是占时间）
    empty = [i for i, s in enumerate(shots)
             if not (s.get("action") or "").strip() and not (s.get("dialogue") or "").strip()]
    if empty and not plan:
        for i in reversed(empty):
            plan.append({"op": "delete", "i": i})
    return plan


def _plan_continuity(shots, card, model):
    plan = []
    n = len(shots)
    # 换场景硬切 → 给个过渡
    for i in range(1, n):
        if shots[i].get("scene") != shots[i - 1].get("scene") and \
                shots[i].get("transition") in (None, "", "硬切"):
            plan.append({"op": "set", "i": i, "transition": "叠化"})
    # 转场单一 → 加变化
    if not plan and n >= 8:
        trs = [s.get("transition") or "硬切" for s in shots]
        if len(set(trs)) == 1:
            for i in range(2, n, 4):
                plan.append({"op": "set", "i": i, "transition": "动作接"})
    # 景别跳太狠 → 拉回一档
    if not plan:
        for i in range(1, n):
            a = RANK.get(shots[i - 1].get("size"), 3)
            b = RANK.get(shots[i].get("size"), 3)
            if abs(a - b) >= 5:
                mid = SIZES[(a + b) // 2]
                plan.append({"op": "set", "i": i, "size": mid})
                break
    return plan


def _plan_density(shots, card, model):
    lo, hi = _dur_range(model)
    plan = []
    for i, s in enumerate(shots):
        d = float(s.get("duration") or 3)
        dlg = (s.get("dialogue") or "").strip()
        if dlg:
            need = len(dlg) / 4.6
            if need > d * 1.15:
                plan.append({"op": "set", "i": i,
                             "duration": _clamp(_half(need + 0.4), lo, hi)})
            elif need < d * 0.35:
                plan.append({"op": "set", "i": i,
                             "duration": _clamp(_half(need + 0.8), lo, hi)})
        else:
            act = (s.get("action") or "").strip()
            if act and len(act) < 6 and d > 5:
                plan.append({"op": "set", "i": i, "duration": _clamp(_half(d * 0.6), lo, hi)})
    return plan


PLANNERS = {
    "rhythm": _plan_rhythm,
    "variety": _plan_variety,
    "grammar": _plan_grammar,
    "continuity": _plan_continuity,
    "density": _plan_density,
    "coverage": lambda shots, card, model: [],   # 素材要人补，算子不造
}


# ---------------- 应用改动 ----------------
def apply_changes(shots, changes):
    """按最小改动清单生成新分镜表。任何一条越界就抛，不半途改。

    结构操作（split/merge）最多一个，先做，再按位移映射应用 set，
    这样下标不会漂。
    """
    out = [copy.deepcopy(s) for s in shots]

    # 1. 删除，从后往前，避免下标漂移
    dels = sorted([c["i"] for c in changes if c["op"] == "delete"], reverse=True)
    for i in dels:
        if not (0 <= i < len(out)):
            raise IndexError(f"镜 {i} 不存在")
        out.pop(i)

    def map_idx(i):
        shift = 0
        for d in dels:
            if d < i:
                shift -= 1
        return i + shift

    # 2. 结构操作：最多一个
    struct = next((c for c in changes if c["op"] in ("split", "merge")), None)
    delta = 0
    if struct:
        i = map_idx(struct["i"])
        if not (0 <= i < len(out)):
            raise IndexError(f"镜 {struct['i']} 不存在")
        s = out[i]
        if struct["op"] == "split":
            cut = _half(float(struct["at"]))
            head = copy.deepcopy(s)
            tail = copy.deepcopy(s)
            head["duration"] = cut
            tail["duration"] = _half(max(0.5, float(s.get("duration") or 3) - cut))
            tail["transition"] = "硬切"
            tail["video_path"] = None
            tail["audio_path"] = None
            head["video_path"] = s.get("video_path")
            out[i] = head
            out.insert(i + 1, tail)
            delta = 1
        else:
            if i + 1 >= len(out):
                raise IndexError("合并越界")
            a, b = out[i], out[i + 1]
            merged = copy.deepcopy(a)
            merged["duration"] = _half(float(a.get("duration") or 3) + float(b.get("duration") or 3))
            merged["action"] = "；".join(x for x in
                                         [(a.get("action") or "").strip(),
                                          (b.get("action") or "").strip()] if x)
            if b.get("dialogue"):
                merged["dialogue"] = b["dialogue"]
                merged["speaker"] = b.get("speaker")
            merged["transition"] = b.get("transition") or "硬切"
            out[i] = merged
            out.pop(i + 1)
            delta = -1

    # 3. set 操作，按位移映射
    for ch in changes:
        if ch["op"] != "set":
            continue
        i = map_idx(ch["i"])
        if struct and struct["i"] < ch["i"]:
            i += delta
        if not (0 <= i < len(out)):
            raise IndexError(f"镜 {ch['i']} 不存在")
        for k in ("duration", "size", "camera", "move", "transition", "action",
                  "dialogue", "speaker", "lens"):
            if k in ch:
                out[i][k] = ch[k]

    for k, s in enumerate(out):
        s["idx"] = k + 1
    return out


# ---------------- 主循环 ----------------
def autopolish(shots, model="seedance", rounds=3, target=78.0, aspect="16:9",
               planner=None, on_log=None):
    """爬山搜索。返回 {best, start_total, final_total, passed, rounds[], lint}。"""
    log = on_log or (lambda m: None)
    best = [copy.deepcopy(s) for s in shots]
    best_card = scoremod.score(best, target)
    start_total = best_card["total"]

    rep = lintmod.lint(best, model, aspect, strict=True)
    best_lint_errors = len(rep.errors) + len(rep.warnings)
    log(f"[评分] 起始 {start_total}（目标 {target}）· lint {best_lint_errors} error / {len(rep.warnings)} warning"
        f" · 最弱：{best_card['weakest_label']}")

    history = []
    tried = set()

    for r in range(1, rounds + 1):
        # 选最弱维；已经试过没效果的跳过
        dim = None
        for key in best_card["ranking"]:
            if key not in tried and key != "coverage":
                dim = key
                break
        if dim is None:
            log("[停止] 可改的维度都试过了")
            break

        tried.add(dim)
        card = best_card
        gen = planner or (lambda d, s, c: PLANNERS[d](s, c, model))
        try:
            changes = gen(dim, best, card)
        except Exception as e:
            log(f"[跳过] {dim} 算子出错：{e}")
            continue
        if not changes:
            log(f"[跳过] {dim}：没有可用的最小改动")
            continue

        try:
            cand = apply_changes(best, changes)
        except Exception as e:
            log(f"[跳过] {dim}：改动无法应用（{e}）")
            continue

        cand_card = scoremod.score(cand, target)
        cand_lint = lintmod.lint(cand, model, aspect, strict=True)

        # lint 闸门：error 变多就否决
        gate = len(cand_lint.errors) + len(cand_lint.warnings) <= best_lint_errors
        better = cand_card["total"] > best_card["total"]

        accepted = better and gate
        history.append({
            "round": r, "dim": dim, "label": scoremod.LABEL[dim],
            "before": best_card["total"], "after": cand_card["total"],
            "changes": len(changes),
            "lint_errors": len(cand_lint.errors) + len(cand_lint.warnings),
            "accepted": accepted,
            "note": "" if accepted else ("lint 变差" if not gate else "分数没涨"),
        })

        if accepted:
            best, best_card = cand, cand_card
            best_lint_errors = len(cand_lint.errors) + len(cand_lint.warnings)
            log(f"[第{r}轮] {scoremod.LABEL[dim]}：{history[-1]['before']} → {cand_card['total']}"
                f"（{len(changes)} 处改动）✓ 接受")
            tried.clear()   # 分数变了，重新排一遍最弱
            tried.add(dim)
        else:
            log(f"[第{r}轮] {scoremod.LABEL[dim]}：{history[-1]['before']} → {cand_card['total']}"
                f"，{history[-1]['note']} ✗ 丢弃")

    final_card = scoremod.score(best, target)
    final_lint = lintmod.lint(best, model, aspect, strict=True)
    log(f"[完成] {start_total} → {final_card['total']}"
        f"（{'达标' if final_card['passed'] else '未达标'}）· lint {len(final_lint.errors)} error")
    return {
        "shots": best,
        "start_total": start_total,
        "final_total": final_card["total"],
        "passed": final_card["passed"],
        "target": target,
        "card": final_card,
        "lint": final_lint.dict(),
        "rounds": history,
    }