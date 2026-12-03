# -*- coding: utf-8 -*-
"""分镜评分：适应度函数。

纯几何 + 文本统计，零网络。每个维度 0–100，带具体问题条目——
因为下游 autopolish 要靠"最弱维度 + 该维问题"来决定改哪里。

六个维度：
  rhythm      节奏    时长分布、机关枪剪、马拉松镜
  variety     变化    景别/机位/运镜的多样性
  grammar     语法    建立镜头、正反打覆盖、镜头动机
  continuity  连续    转场与场景切换的连贯
  density     密度    台词与时长是否匹配、有没有废镜
  coverage    完备    素材/配音绑定率
"""
import statistics as st

# 只评「片子好不好」，不评「素材齐不齐」——后者是 readiness，单独算。
# 混在一起会让「一个镜头都没有素材」反而拿 83 分。
WEIGHTS = {
    "rhythm": 0.26,
    "variety": 0.21,
    "grammar": 0.24,
    "continuity": 0.13,
    "density": 0.16,
}

LABEL = {
    "rhythm": "节奏", "variety": "景别变化", "grammar": "镜头语法",
    "continuity": "连续性", "density": "信息密度",
}

CJK_RATE = 4.6


def _durs(shots):
    return [max(0.1, float(s.get("duration") or 3)) for s in shots]


def _median(xs):
    return st.median(xs) if xs else 0.0


def _dim_rhythm(shots):
    d = _durs(shots)
    issues = []
    score = 100.0
    if len(d) < 2:
        return 55.0, ["镜头太少，节奏无从判断"]

    med = _median(d)
    cv = st.pstdev(d) / (st.mean(d) or 1)

    # 机关枪剪：连续 >=4 个 <0.8s
    run = 0
    for i, x in enumerate(d):
        run = run + 1 if x < 0.8 else 0
        if run == 4:
            issues.append(f"镜 {i-2}–{i+1} 连续 4 个微切（机关枪剪，易疲劳）")
            score -= 12
            run = 0

    # 马拉松：> max(中位×4, 20s)
    th = max(med * 4, 20)
    for i, x in enumerate(d):
        if x > th:
            issues.append(f"镜 {i+1} 长 {x}s，是中位 {med:.1f}s 的 {x/med:.1f} 倍（节奏拖沓）")
            score -= 14

    # 时长离散度过大或过小
    if cv > 0.9:
        issues.append(f"时长离散度 {cv:.2f} 偏高，快慢切换生硬")
        score -= 10
    elif cv < 0.12 and len(d) >= 6:
        issues.append(f"时长几乎一样（离散度 {cv:.2f}），像机器切")
        score -= 12

    # 总时长与镜头数的配比
    avg = st.mean(d)
    if avg > 8:
        issues.append(f"平均镜头 {avg:.1f}s 偏长，叙事会拖")
        score -= 8
    if len(d) >= 10 and avg < 1.5:
        issues.append(f"平均镜头 {avg:.1f}s 过短，观众跟不上")
        score -= 8

    return max(0, min(100, score)), issues


def _dim_variety(shots):
    issues = []
    score = 100.0
    n = len(shots)
    if n < 3:
        return 60.0, ["镜头太少，多样性无从判断"]

    sizes = [s.get("size") or "中景" for s in shots]
    cams = [s.get("camera") or "平视" for s in shots]
    moves = [s.get("move") or "固定" for s in shots]

    ratio_size = len(set(sizes)) / min(8, n)
    if ratio_size < 0.5:
        issues.append(f"只用了 {len(set(sizes))} 种景别（{'/'.join(sorted(set(sizes)))}）")
        score -= 18
    if len(set(cams)) <= 1 and n >= 5:
        issues.append(f"机位全程只有「{cams[0]}」")
        score -= 14
    if len(set(moves)) <= 1 and n >= 6:
        issues.append(f"运镜全程只有「{moves[0]}」，画面静止")
        score -= 12

    # 连续 3 同景别
    for i in range(n - 2):
        if sizes[i] == sizes[i + 1] == sizes[i + 2]:
            issues.append(f"镜 {i+1}–{i+3} 连续 3 个{sizes[i]}")
            score -= 8
            break

    # 固定镜占比
    fixed = sum(1 for m in moves if m == "固定")
    if n >= 6 and fixed / n > 0.9:
        issues.append("九成以上是固定机位")
        score -= 10

    return max(0, min(100, score)), issues


def _dim_grammar(shots):
    issues = []
    score = 100.0
    n = len(shots)

    # 场景首镜建立
    first = {}
    for i, s in enumerate(shots):
        first.setdefault(s.get("scene") or "", i)
    for scene, i in first.items():
        if scene and shots[i].get("size") not in ("大远景", "远景", "全景"):
            issues.append(f"场景「{scene}」首镜是{shots[i].get('size')}，缺建立镜头")
            score -= 12

    # 对话覆盖：台词镜要有景别或机位的区分，全一样就是「一个机位念到底」
    dlg = [s for s in shots if s.get("dialogue")]
    if len(dlg) >= 2:
        combos = {(s.get("size"), s.get("camera")) for s in dlg}
        if len(combos) == 1:
            issues.append(f"{len(dlg)} 个台词镜全是同一个景别+机位，没有正反打")
            score -= 14
        elif len(combos) < max(2, len(dlg) // 3):
            issues.append(f"{len(dlg)} 个台词镜只有 {len(combos)} 种覆盖")
            score -= 6

    # 特写滥用
    cu = sum(1 for s in shots if s.get("size") in ("特写", "大特写"))
    if n >= 6 and cu / n > 0.5:
        issues.append(f"{cu}/{n} 是特写，情绪被拉平")
        score -= 14

    # 每镜必须有动机（画面或台词）
    empty = [i for i, s in enumerate(shots)
             if not (s.get("action") or "").strip() and not (s.get("dialogue") or "").strip()]
    if empty:
        issues.append(f"{len(empty)} 个镜头既无画面也无台词")
        score -= 6 * min(3, len(empty))

    # 说话人连续性：同一场景里说话人跳变过多
    speakers = [s.get("speaker") for s in shots if s.get("dialogue")]
    if len(speakers) >= 6:
        switches = sum(1 for a, b in zip(speakers, speakers[1:]) if a != b)
        if switches / len(speakers) > 0.9:
            issues.append("说话人每镜都换，没有成组")
            score -= 8

    return max(0, min(100, score)), issues


def _dim_continuity(shots):
    issues = []
    score = 100.0
    n = len(shots)
    if n < 2:
        return 65.0, []

    # 场景切换要有过渡转场
    for i in range(1, n):
        if shots[i].get("scene") != shots[i - 1].get("scene"):
            if shots[i].get("transition") in (None, "", "硬切"):
                issues.append(f"镜 {i+1} 换场景只用硬切，观众会断")
                score -= 10

    # 转场多样性
    trs = [s.get("transition") or "硬切" for s in shots]
    if n >= 8 and len(set(trs)) == 1:
        issues.append(f"全片只有「{trs[0]}」一种转场")
        score -= 8

    # 景别跳变：特写直接跳大远景
    rank = {"大远景": 0, "远景": 1, "全景": 2, "中景": 3,
            "中近景": 4, "近景": 5, "特写": 6, "大特写": 7}
    for i in range(1, n):
        a, b = rank.get(shots[i - 1].get("size"), 3), rank.get(shots[i].get("size"), 3)
        if abs(a - b) >= 5:
            issues.append(f"镜 {i}→{i+1} 景别跨越 {abs(a-b)} 档，跳切感强")
            score -= 6

    return max(0, min(100, score)), issues


def _dim_density(shots):
    issues = []
    score = 100.0
    for i, s in enumerate(shots):
        d = float(s.get("duration") or 3)
        dlg = (s.get("dialogue") or "").strip()
        if dlg:
            need = len(dlg) / CJK_RATE
            if need > d * 1.15:
                issues.append(f"镜 {i+1} 台词需 {need:.1f}s，只有 {d}s，会赶")
                score -= 9
            elif need < d * 0.35:
                issues.append(f"镜 {i+1} 台词 {need:.1f}s 占 {d}s，留白过多")
                score -= 5
        else:
            act = (s.get("action") or "").strip()
            if act and len(act) < 6 and d > 5:
                issues.append(f"镜 {i+1} 一句话撑 {d}s 的空镜")
                score -= 7
    return max(0, min(100, score)), issues


def readiness(shots):
    """原料完备度：和片子质量无关，单独一栏。

    对应 ADu 的 readiness-shots：素材没配齐不等于分镜写得差。
    """
    n = len(shots) or 1
    vis = sum(1 for s in shots if s.get("video_path") or s.get("image_path"))
    vo = sum(1 for s in shots if s.get("audio_path"))
    talked = sum(1 for s in shots if (s.get("dialogue") or "").strip())
    issues = []
    if vis < n:
        issues.append(f"{n - vis}/{n} 个镜头还没素材")
    if talked and vo < talked:
        issues.append(f"{talked - vo}/{talked} 句台词还没配音")
    pct = round(100.0 * vis / n, 1)
    return {"material": pct, "voice": f"{vo}/{talked}" if talked else "无需配音",
            "ready": vis == n and (not talked or vo >= talked), "issues": issues}


def _dim_coverage(shots):
    issues = []
    n = len(shots) or 1
    vis = sum(1 for s in shots if s.get("video_path") or s.get("image_path"))
    vo = sum(1 for s in shots if s.get("audio_path"))
    talked = sum(1 for s in shots if (s.get("dialogue") or "").strip())

    score = 100.0 * (vis / n)
    if vis < n:
        issues.append(f"{n - vis}/{n} 个镜头还没素材")
    if talked and vo < talked:
        issues.append(f"{talked - vo} 句台词还没配音")
        score -= 15 * (talked - vo) / talked
    return max(0, min(100, score)), issues


DIMS = {
    "rhythm": _dim_rhythm,
    "variety": _dim_variety,
    "grammar": _dim_grammar,
    "continuity": _dim_continuity,
    "density": _dim_density,
}


def score(shots, target=78.0):
    """返回完整评分卡。"""
    dims = {}
    total = 0.0
    for key, fn in DIMS.items():
        s, issues = fn(shots)
        s = round(s, 1)
        dims[key] = {"label": LABEL[key], "score": s, "weight": WEIGHTS[key], "issues": issues}
        total += s * WEIGHTS[key]

    total = round(total, 1)
    ranked = sorted(dims.items(), key=lambda kv: kv[1]["score"])
    return {
        "total": total,
        "passed": total >= target,
        "target": target,
        "dims": dims,
        "weakest": ranked[0][0],
        "weakest_label": ranked[0][1]["label"],
        "ranking": [k for k, _ in ranked],
        "readiness": readiness(shots),
    }


def weakest_of(shots, exclude=()):
    card = score(shots)
    for key in card["ranking"]:
        if key not in exclude:
            return key, card
    return card["ranking"][0], card