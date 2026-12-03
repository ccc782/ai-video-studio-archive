"""专家 VLOG 剪辑:给模型看的「素材逐句稿」与模型交回的「意图层方案」(``vlogplan/1``)。

做法沿用 C12 口播粗剪:模型不看时间、不写时间,只看逐句稿、按编号指话:
哪几段素材留、每一段节奏谱(开场 / 对白 / 高能 / 结尾)用哪几句、哪句是金句、哪个词砸大字。阿杜这里:

1. ``footage_digest``:VLOG 工程 → 逐句稿。每段素材一个短编号(``c07``),每句一个行号(``c07.3``),带素材里的秒数、
   谁在说、筛选结论、画面摘要;没人声的素材写「无人声」。
2. ``check_plan``:校验模型交回的方案(编造的编号、跨素材的区间、倒序、空段一律拒;小问题记警告),
   转成剪辑方案(VlogEDL 的 scenes):金句单独成一段(配乐在那一句几乎静音)、重点字按那个词开口的时刻定位、
   空镜给默认入点和长度。时间全由节奏编译(``rhythm.py``)按拍算。

纯函数,输入是工程的字典(``asdict(VlogProject)``),测试可构造。
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, cast

from vlog.media_meta import HEIC_OK

PROFILE = "vlogplan/1"
SECTION_KINDS = ("hook", "story", "rally", "ending")
_SCENE_TYPE = {"hook": "cold_open", "story": "talking_head", "rally": "montage", "ending": "outro"}
_LINE = re.compile(r"^c(\d{2,4})\.(\d{1,4})$")
_CLIP = re.compile(r"^c(\d{2,4})$")
MAX_DIGEST_BYTES = 96 * 1024
# 编译器能放进画面的格式(film_compiler.VIDEO_EXTS / STILL_EXTS)
VIDEO_EXTS = {"mp4", "m4v", "mov", "webm", "mkv", "avi"}
# HEIC 照片在 Mac 上出片时转成 JPEG(vlog/media_meta.still_proxy),别的系统放不了
STILL_EXTS: set[str] = {"png", "jpg", "jpeg", "webp", "avif", "gif", "bmp"} | ({"heic", "heif"} if HEIC_OK else set[str]())
USABLE_EXTS = VIDEO_EXTS | STILL_EXTS


def _obj(v: Any) -> dict[str, Any]:
    return cast("dict[str, Any]", v) if isinstance(v, dict) else {}


def _arr(v: Any) -> list[Any]:
    return cast("list[Any]", v) if isinstance(v, list) else []


@dataclass(frozen=True)
class Line:
    id: str
    clip_id: str  # VlogClip.id
    short: str  # c07
    start: float
    end: float
    text: str
    speaker: str
    words: tuple[tuple[float, float, str], ...]
    index: int = 0  # 在素材 phrases 里的位置(写翻译用)
    language: str = ""


@dataclass
class Digest:
    text: str
    clips: dict[str, dict[str, Any]]  # c07 → clip dict
    lines: dict[str, Line]
    truncated: bool = False


def _fmt(t: float) -> str:
    return f"{t:.1f}"


def _shot_key(c: dict[str, Any]) -> str:
    """排序用的拍摄时刻:素材自带的当地时间;没有就按文件修改时间(本机时区)。"""
    shot = str(c.get("shot_at") or "")
    if len(shot) >= 16 and shot[4] == "-":
        return shot[:19]
    try:
        from datetime import datetime  # noqa: PLC0415

        return datetime.fromtimestamp(float(c.get("source_mtime") or 0)).strftime("%Y-%m-%dT%H:%M:%S")
    except (OverflowError, OSError, ValueError):
        return ""


def _clip_order(project: dict[str, Any]) -> list[dict[str, Any]]:
    clips = [c for c in _arr(project.get("clips")) if c.get("id") and c.get("path")]
    return sorted(clips, key=lambda c: (_shot_key(c), str(c.get("label") or Path(str(c["path"])).name)))


def _stars(n: Any) -> str:
    return f"★{int(n)}" if isinstance(n, int) and 1 <= n <= 5 else ""


def _clock(c: dict[str, Any]) -> str:
    shot = str(c.get("shot_at") or "")
    return shot[11:16] if len(shot) >= 16 and shot[4] == "-" else ""


def _alt(c: dict[str, Any]) -> float | None:
    geo = _arr(c.get("geo"))
    return float(geo[2]) if len(geo) >= 3 and isinstance(geo[2], (int, float)) and geo[2] > 300 else None


def footage_digest(project: dict[str, Any], *, max_bytes: int = MAX_DIGEST_BYTES, include_excluded: bool = False) -> Digest:
    """逐句稿。被筛掉(exclude)的素材默认不列;超出 ``max_bytes`` 时后面的素材只列一行概要并标 truncated。
    不是主语言的句子在说话人后标语种(如 ``S0 ru``),已有翻译的在括号里附上。

    素材多(整趟旅行几百段)时要省字:没人说话的素材 / 照片只写一行(时长、几点、海拔、镜头类型、好看程度 ★1–5、画面),
    几分钟内连拍的同类无声镜头并成一行(编号都列出);素材带拍摄日期就按天分组(``# 第 1 天 · 06-10``),
    海拔变了才写;看过画面、判为不能用(★1)的无声素材不列。"""
    primary = str(_obj(project.get("goal")).get("primary_language") or "zh").split("-")[0].lower()
    clips: dict[str, dict[str, Any]] = {}
    lines: dict[str, Line] = {}
    out: list[str] = []
    order = _clip_order(project)
    total_s = sum(float(c.get("duration_s") or 0) for c in order if Path(str(c["path"])).suffix.lower().lstrip(".") in VIDEO_EXTS)
    transcribed = sum(1 for c in order if c.get("status") == "ready" or c.get("phrases"))
    out.append(f"# 素材 {len(order)} 段 · 共 {int(total_s // 60)}:{int(total_s % 60):02d} · 已听写 {transcribed}")
    out.append("# 行格式:行号 [素材内起–止秒] 说话人 [外语语种] 原话;…停顿 = 两句之间的空白")
    if any(_obj(c.get("visual")).get("appeal") for c in order):
        out.append("# 下面没有台词的 ## 行 = 没人说话的素材或照片:编号 时长 · 几点 · 海拔 · 镜头类型 ★好看程度(5 惊艳 … 2 平淡) 画面;"
                   "「同上」= 和上一行连拍的同类镜头")
    size = sum(len(x.encode()) + 1 for x in out)
    truncated = False
    unusable: list[str] = []
    days: list[str] = sorted({str(c.get("shot_at"))[:10] for c in order if len(str(c.get("shot_at") or "")) >= 16})
    state: dict[str, Any] = {"day": "", "alt": None}
    group: list[tuple[str, dict[str, Any]]] = []

    def emit(chunk: str, fallback: str | None = None) -> None:
        nonlocal size, truncated
        if size + len(chunk.encode()) + 1 > max_bytes:
            truncated = True
            if fallback:
                out.append(fallback)
                size += len(fallback.encode()) + 1
            return
        out.append(chunk)
        size += len(chunk.encode()) + 1

    def day_line(c: dict[str, Any]) -> str | None:
        day = str(c.get("shot_at") or "")[:10]
        if len(days) > 1 and day in days and day != state["day"]:
            state["day"] = day
            return f"# 第 {days.index(day) + 1} 天 · {day[5:]}"
        return None

    def facts(c: dict[str, Any]) -> list[str]:
        f = [x for x in [_clock(c)] if x]
        alt = _alt(c)
        if alt is not None and (state["alt"] is None or abs(alt - state["alt"]) >= 60):
            f.append(f"{round(alt / 10) * 10:.0f}m")
            state["alt"] = alt
        return f

    def triage_mark(c: dict[str, Any]) -> list[str]:
        t = _obj(c.get("triage")).get("decision") or ""
        return ["筛选:排除"] if t == "exclude" else []

    def look(c: dict[str, Any]) -> str:
        v = _obj(c.get("visual"))
        return " ".join(x for x in (str(v.get("shot_type") or "").strip(), _stars(v.get("appeal")), str(v.get("visual_summary") or "").strip()[:60]) if x)

    def flush() -> None:
        if not group:
            return
        # 每段素材都单独一行、以「## 编号」开头(MotionGit 服务端从逐句稿里认编号);连拍的同类镜头第一段写全,其余写「同上」
        first = group[0][1]
        head = day_line(first)

        def kind(c: dict[str, Any]) -> str:
            return "照片" if Path(str(c["path"])).suffix.lower().lstrip(".") in STILL_EXTS else f"{float(c.get('duration_s') or 0):.1f}s"

        when = facts(first)
        name = [] if _clock(first) else [str(first.get("label") or Path(str(first["path"])).name)]
        rows = [" · ".join([f"## {group[0][0]} {kind(first)}", *(when or name), *triage_mark(first)]) + (f" · {look(first)}" if look(first) else "")]
        rows += [f"## {short} {kind(c)} · 同上" for short, c in group[1:]]
        emit("\n".join(([head] if head else []) + rows))
        group.clear()

    def similar(c: dict[str, Any]) -> bool:
        if not group:
            return False
        prev = group[-1][1]
        vp, vc = _obj(prev.get("visual")), _obj(c.get("visual"))
        if not vc.get("shot_type") or vp.get("shot_type") != vc.get("shot_type") or vp.get("appeal") != vc.get("appeal"):
            return False
        if int(vc.get("appeal") or 0) >= 4 or len(group) >= 6:
            return False  # 好看的镜头一个一个列,让专家挑
        a, b = str(prev.get("shot_at") or ""), str(c.get("shot_at") or "")
        if len(a) < 16 or len(b) < 16 or a[:10] != b[:10]:
            return False
        ma, mb = int(a[11:13]) * 60 + int(a[14:16]), int(b[11:13]) * 60 + int(b[14:16])
        return 0 <= mb - ma <= 3

    for n, c in enumerate(order, start=1):
        short = f"c{n:02d}"
        clips[short] = c
        triage = _obj(c.get("triage")).get("decision") or ""
        if triage == "exclude" and not include_excluded:
            continue
        ext = Path(str(c["path"])).suffix.lower().lstrip(".")
        if ext not in USABLE_EXTS:
            # 片子里放不了的格式:不给专家看,免得白选
            unusable.append(f"{short} {Path(str(c['path'])).name}")
            continue
        name = str(c.get("label") or Path(str(c["path"])).name)
        dur = float(c.get("duration_s") or 0)
        indexed = [(i, _obj(p)) for i, p in enumerate(_arr(c.get("phrases"))) if str(_obj(p).get("text") or "").strip()]
        visual = _obj(c.get("visual"))
        if not indexed:
            if visual.get("appeal") == 1 and not include_excluded:
                continue  # 看过画面:糊了 / 误拍 / 黑,不列
            if not similar(c):
                flush()
            if not _clock(c) and not visual:
                # 什么都不知道的老工程:照旧写文件名
                flush()
                kind = "照片" if ext in STILL_EXTS else f"{dur:.1f}s"
                emit(" · ".join([f"## {short}", kind, name, *triage_mark(c)] + ([] if ext in STILL_EXTS else ["无人声"])))
                continue
            group.append((short, c))
            continue
        flush()
        block: list[str] = []
        head_day = day_line(c)
        if head_day:
            block.append(head_day)
        when = facts(c)
        head = f"## {' · '.join([short, f'{dur:.1f}s', *(when if when else [name]), *triage_mark(c)])}"
        block.append(head)
        if look(c):
            block.append(f"画面:{look(c)}")
        prev_end: float | None = None
        for k, (orig, p) in enumerate(indexed, start=1):
            a, b = float(p["start"]), float(p["end"])
            if prev_end is not None and a - prev_end >= 0.8:
                block.append(f"   …停顿 {a - prev_end:.1f}s")
            lid = f"{short}.{k}"
            spk = str(p.get("speaker") or "S0")
            text = re.sub(r"\s+", " ", str(p["text"]).strip())
            words = tuple((float(w["start"]), float(w["end"]), str(w.get("text") or "")) for w in _arr(p.get("words"))
                          if str(w.get("text") or "").strip())
            lang = str(p.get("language") or "").split("-")[0].lower()
            lines[lid] = Line(id=lid, clip_id=str(c["id"]), short=short, start=a, end=b, text=text, speaker=spk, words=words,
                              index=orig, language=lang)
            tr = str(p.get("translation") or "").strip()
            shown = f"{text}（{tr}）" if tr and tr != text else text
            block.append(f"{lid} [{_fmt(a)}–{_fmt(b)}] {spk}{f' {lang}' if lang and lang != primary else ''} {shown}")
            prev_end = b
        emit("\n".join(block), f"## {short} {name} · {dur:.1f}s · (逐句稿过长,本段省略)")
    flush()
    if unusable:
        out.append(f"# 以下 {len(unusable)} 段是片子里放不了的格式,没有列出:{'、'.join(unusable[:12])}")
    return Digest(text="\n".join(out), clips=clips, lines=lines, truncated=truncated)


def template_brief(style_spec: dict[str, Any]) -> str:
    """给模型看的风格模板说明:这套节奏谱有哪几段、每段怎么剪、目标。"""
    score = _obj(style_spec.get("score"))
    secs = _obj(score.get("sections"))
    say = {
        "hook": "开场:{flashes} 个最炸的金句镜头各闪一下(按拍硬切),{title}。lines 填 {flashes} 个左右的行号。",
        "story": "对白段:按原话推进,停顿自动删成跳切,换镜头处自动卡在配乐拍上。items 用 from/to 指一段连续的话。每个对白段写 chapter(1、2、3…),换章就换一首配乐。",
        "rally": "高能段:纯画面卡点混剪(不保留对白),每个镜头 {beats} 拍。items 用 broll。",
        "ending": "结尾:一两句收尾的话(回扣开头 / 下集预告),配乐抬起。",
    }
    out = [f"风格模板:{style_spec.get('name') or style_spec.get('id')} — {style_spec.get('for') or ''}".strip()]
    for k in SECTION_KINDS:
        if k in secs or k == "story":
            beats = _arr(_obj(secs.get(k)).get("beats")) or [2, 4]
            cold = _obj(style_spec.get("coldOpen"))
            title = "系列标题逐字打出" if cold.get("title") else "闪完出片头大标题(title、拍摄日期、第一个地点)"
            out.append(f"- {k}:{say[k]}".replace("{beats}", "–".join(str(b) for b in beats[:2]) if beats[0] != beats[-1] else str(beats[0]))
                       .replace("{flashes}", str(int(cold.get("flashes") or 3))).replace("{title}", title))
    story = _obj(score.get("story"))
    if story.get("chapterSeconds"):
        out.append(f"- 对白段每约 {story['chapterSeconds']} 秒换一首配乐(也可以用 chapter 指定在哪里换章)。")
    t = _obj(score.get("targets"))
    if t:
        out.append("目标:" + ";".join(f"{k}={v}" for k, v in t.items()))
    cap = _obj(style_spec.get("captions"))
    if cap.get("voices"):
        out.append(f"字幕按说话人分色(拿相机的人 / 对方),每屏 ≤{int(_obj(style_spec.get('cut')).get('maxCells') or 8)} 字,自动生成,不用写。")
    out.append("重点大字(punch):每分钟 1–3 个,只给能砸的短词(≤6 字,如「4分钟！」「真碎了」)。")
    out.append("听写错字:要用的句子里有同音错字(「如何下月」其实是「如果下雪」),在顶层 fixes 写改正后的原话({\"c09.4\":\"如果下雪\"}),"
               "只纠错不改说法、和原话差不多长;字幕用它,声音不变。读不通的句子还是不用。")
    wrap = _obj(style_spec.get("wrap"))
    if wrap:
        out.append("包装(按段写,阿杜自动排版、落拍):")
        if "place" in wrap or "day" in wrap:
            out.append("- 每个 story / rally 段可写 place(地名,≤8 字,如「大二普」,出地点卡,海拔和时刻阿杜从素材里读)和 day(第几天,"
                       "换天时出 DAY 卡;素材带拍摄日期时可不写)。同一地点连着几段只在第一段写。")
        if "say" in wrap:
            out.append("- say:≤14 字的一句感受(「夏天也会下雪」),在那一段开头写出来;全片最多 2–3 句,结尾段可以有一句。")
        if _obj(style_spec.get("stills")):
            out.append("- 照片(逐句稿里写「照片」的)也用 broll 指,卡点段里按拍快闪、每张一声快门。")
    return "\n".join(out)


@dataclass
class PlanCheck:
    ok: bool
    errors: list[str] = field(default_factory=list[str])
    warnings: list[str] = field(default_factory=list[str])
    scenes: list[dict[str, Any]] = field(default_factory=list[dict[str, Any]])
    sources: dict[str, dict[str, Any]] = field(default_factory=dict[str, dict[str, Any]])
    screen: list[tuple[str, str, str]] = field(default_factory=list[tuple[str, str, str]])  # (clip id, keep|exclude, reason)
    translations: list[tuple[str, int, str]] = field(default_factory=list[tuple[str, int, str]])  # (clip id, phrase 位置, 中文)
    fixes: list[tuple[str, int, str]] = field(default_factory=list[tuple[str, int, str]])  # (clip id, phrase 位置, 改正后的原话)
    title: str = ""
    estimate_s: float = 0.0


def _range(line_from: Line, line_to: Line, role: str, killer: bool, text: str) -> dict[str, Any]:
    # 整句时间有时比首尾那个字窄(whisper 的句末时间早于最后一个字的结束):按逐字时间把首尾的字包全,不吞字
    start = min([line_from.start] + [w[0] for w in line_from.words[:1]])
    end = max([line_to.end] + [w[1] for w in line_to.words[-1:]])
    return {"source": line_from.clip_id, "start": round(start, 3), "end": round(end, 3), "role": role,
            "quote_verbatim": text, "speaker": line_from.speaker, "is_killer_line": killer, "reason": ""}


def _word_time(line: Line, quote: str) -> float:
    """引用的那个词在素材里开口的时刻:在这一句的词里找引用的第一个字;找不到就用整句开头。"""
    q = re.sub(r"[\s,，。！!？?、:：;；\"'“”]", "", quote or "")
    if not q or not line.words:
        return line.start
    joined = ""
    starts: list[float] = []
    for a, _b, w in line.words:
        clean = re.sub(r"[\s,，。！!？?、:：;；\"'“”]", "", w)
        for _ch in clean:
            starts.append(a)
        joined += clean
    i = joined.find(q)
    return starts[i] if i >= 0 else line.start


def check_plan(plan: Any, digest: Digest, *, target_s: tuple[float, float] | None = None) -> PlanCheck:
    """校验并转换模型交回的方案。有 errors 就不能用(ok=False);warnings 照用但要告诉人。"""
    res = PlanCheck(ok=False)
    if not isinstance(plan, dict):
        res.errors.append("方案不是一个对象")
        return res
    plan = _obj(plan)
    allowed = {"profile", "title", "screen", "sections", "translations", "fixes", "note"}
    extra = set(plan) - allowed
    if extra:
        res.errors.append(f"不认识的字段:{'、'.join(sorted(extra))}")
    res.title = str(plan.get("title") or "").strip()[:20]

    def clip_of(ref: Any, where: str) -> dict[str, Any] | None:
        m = _CLIP.match(str(ref or ""))
        c = digest.clips.get(str(ref)) if m else None
        if c is None:
            res.errors.append(f"{where}:没有素材 {ref}")
        return c

    def line_of(ref: Any, where: str) -> Line | None:
        if not _LINE.match(str(ref or "")) or str(ref) not in digest.lines:
            res.errors.append(f"{where}:没有这一行 {ref}")
            return None
        return digest.lines[str(ref)]

    for i, raw_d in enumerate(_arr(plan.get("screen"))):
        if not isinstance(raw_d, dict):
            res.errors.append(f"screen[{i}] 不是对象")
            continue
        d = _obj(raw_d)
        c = clip_of(d.get("clip"), f"screen[{i}]")
        if c is not None:
            res.screen.append((str(c["id"]), "keep" if d.get("keep", True) else "exclude", str(d.get("reason") or "")[:200]))
    excluded = {cid for cid, v, _ in res.screen if v == "exclude"}
    for ref, text in _obj(plan.get("translations")).items():
        ln = line_of(ref, "translations")
        said = str(text or "").strip()
        if ln and said:
            if len(said) > 80:
                res.warnings.append(f"translations.{ref}:翻译太长,截到 80 字")
            res.translations.append((ln.clip_id, ln.index, said[:80]))
    # 听写错字:只纠错,不改写。改正后的原话和听写差不多长(一半到一倍半),否则只提醒不用
    if "fixes" in plan and not isinstance(plan.get("fixes"), dict):
        res.errors.append("fixes 需要是对象({行号: 改正后的原话})")
    fixes = _obj(plan.get("fixes"))
    if len(fixes) > 200:
        res.warnings.append("fixes 超过 200 条,只用前 200 条")
    for ref, text in list(fixes.items())[:200]:
        ln = line_of(ref, "fixes")
        said = re.sub(r"\s+", "", str(text or ""))
        if ln is None or not said:
            continue
        heard = re.sub(r"\s+", "", ln.text)
        if not 0.5 * len(heard) <= len(said) <= 1.5 * len(heard) + 2 or len(said) > 80:
            res.warnings.append(f"fixes.{ref}:「{said[:20]}」和听写「{heard[:20]}」长短差太多,像改写不像纠错,没用")
            continue
        if said != heard:
            res.fixes.append((ln.clip_id, ln.index, said))
    sections = _arr(plan.get("sections"))
    if not sections:
        res.errors.append("sections 为空")
        return res
    used: dict[str, str] = {}
    n_scene = 0
    for si, raw_sec in enumerate(sections):
        where = f"sections[{si}]"
        if not isinstance(raw_sec, dict):
            res.errors.append(f"{where} 不是对象")
            continue
        sec = _obj(raw_sec)
        kind = str(sec.get("kind") or "")
        if kind not in SECTION_KINDS:
            res.errors.append(f"{where}:kind 只能是 {'/'.join(SECTION_KINDS)}")
            continue
        n_scene += 1
        scene: dict[str, Any] = {"id": f"s{n_scene:02d}", "type": _SCENE_TYPE[kind], "section": kind,
                                 "label_zh": str(sec.get("label") or {"hook": "冷开场", "rally": "高能", "ending": "结尾"}.get(kind, f"第{n_scene}段"))[:24],
                                 "output_range_s": [0.0, 0.0], "ranges": [], "overlays": []}
        if isinstance(sec.get("chapter"), int):
            scene["chapter"] = int(sec["chapter"])
        # 旅行类风格的包装:地点卡、DAY 卡、一句文艺短句(风格模板没有对应组件时编译器不放,这里只记下)
        place = str(sec.get("place") or "").strip()
        if place:
            if len(place) > 10:
                res.warnings.append(f"{where}:地点「{place}」太长,截到 10 个字")
            scene["place"] = place[:10]
        if isinstance(sec.get("day"), int) and 1 <= int(sec["day"]) <= 60:
            scene["day"] = int(sec["day"])
        say = str(sec.get("say") or "").strip()
        if say:
            if len(say) > 18:
                res.warnings.append(f"{where}:短句「{say}」太长,截到 18 个字")
            scene["say"] = say[:18]
        if kind == "hook":
            refs = _arr(sec.get("lines"))
            if not 1 <= len(refs) <= 5:
                res.errors.append(f"{where}:开场 lines 要 1–5 个行号")
                continue
            for r in refs:
                ln = line_of(r, where)
                if ln:
                    scene["ranges"].append(_range(ln, ln, "A_camera", True, ln.text))
            res.scenes.append(scene)
            continue
        items = _arr(sec.get("items"))
        if not items:
            res.errors.append(f"{where}:items 为空")
            continue
        for ii, raw_it in enumerate(items):
            w = f"{where}.items[{ii}]"
            if not isinstance(raw_it, dict):
                res.errors.append(f"{w} 不是对象")
                continue
            it = _obj(raw_it)
            if "broll" in it:
                c = clip_of(it.get("broll"), w)
                if c is None:
                    continue
                dur = float(c.get("duration_s") or 0) or 1e9
                given_start, given_len = it.get("start"), it.get("len")
                still = Path(str(c.get("path") or "")).suffix.lower().lstrip(".") in STILL_EXTS
                start = float(given_start) if isinstance(given_start, (int, float)) and not still else (0.0 if still else min(0.5, dur / 3))
                # 照片默认短:卡点段里一拍一张(快门快闪);视频空镜默认 1.6 秒
                length = float(given_len) if isinstance(given_len, (int, float)) else (0.6 if still else 1.6)
                start = max(0.0, min(start, max(0.0, dur - 0.5)))
                end = min(dur, start + max(0.5, min(length, 6.0)))
                scene["ranges"].append({"source": str(c["id"]), "start": round(start, 3), "end": round(end, 3), "role": "broll",
                                        "quote_verbatim": "", "reason": str(it.get("reason") or "")[:120]})
                if str(c["id"]) in excluded:
                    res.warnings.append(f"{w}:{it.get('broll')} 在 screen 里排除了,却又用了")
                continue
            lf, lt = line_of(it.get("from"), w), line_of(it.get("to") or it.get("from"), w)
            if not lf or not lt:
                continue
            if lf.clip_id != lt.clip_id:
                res.errors.append(f"{w}:from 和 to 不在同一段素材({lf.id} / {lt.id})")
                continue
            ids = [x for x in digest.lines.values() if x.clip_id == lf.clip_id]
            ids.sort(key=lambda x: x.start)
            k0, k1 = ids.index(lf), ids.index(lt)
            if k1 < k0:
                res.errors.append(f"{w}:to 在 from 前面")
                continue
            drop = {str(x) for x in _arr(it.get("drop"))}
            killer = str(it.get("killer") or "")
            if killer and killer not in {x.id for x in ids[k0:k1 + 1]}:
                res.warnings.append(f"{w}:killer {killer} 不在这段话里,忽略")
                killer = ""
            group: list[Line] = []

            def flush(is_killer: bool = False) -> None:
                if group:
                    scene["ranges"].append(_range(group[0], group[-1], "A_camera", is_killer, " ".join(g.text for g in group)))
                    group.clear()

            for ln in ids[k0:k1 + 1]:
                if ln.id in drop:
                    flush()
                    continue
                if ln.id in used:
                    res.warnings.append(f"{w}:{ln.id} 已经在 {used[ln.id]} 用过")
                used[ln.id] = w
                if ln.id == killer:
                    flush()
                    group.append(ln)
                    flush(True)
                    continue
                group.append(ln)
            flush()
            if lf.clip_id in excluded:
                res.warnings.append(f"{w}:{lf.short} 在 screen 里排除了,却又用了")
            for pi, raw_pu in enumerate(_arr(it.get("punch"))):
                if not isinstance(raw_pu, dict):
                    continue
                pu = _obj(raw_pu)
                pl = line_of(pu.get("line"), f"{w}.punch[{pi}]")
                text = str(pu.get("text") or "").strip()
                if not pl or not text:
                    continue
                if len(text) > 8:
                    res.warnings.append(f"{w}.punch[{pi}]:重点字「{text}」太长,截到 8 个字")
                    text = text[:8]
                scene["overlays"].append({"text": text, "style": "title_main", "start_in_scene_s": 0.0, "duration_s": 1.4,
                                          "source": pl.clip_id, "source_time": round(_word_time(pl, str(pu.get("quote") or text)), 3)})
        if scene["ranges"]:
            res.scenes.append(scene)
        else:
            res.warnings.append(f"{where}:这一段没有可用的素材,去掉")
    for sc in res.scenes:
        for rg in sc["ranges"]:
            c = next((x for x in digest.clips.values() if str(x["id"]) == rg["source"]), None)
            if c is not None:
                res.sources[str(c["id"])] = {"id": str(c["id"]), "path": str(c["path"]), "label": str(c.get("label") or ""),
                                             "kind": str(c.get("kind") or "main"), "duration_s": float(c.get("duration_s") or 0)}
    # 每场在成片里的大概位置(删停顿、卡拍前的估计;剪辑方案页的场次导航和「本剪成片」显示它):开场按 3 闪 × 1.1 秒
    cursor = 0.0
    for sc in res.scenes:
        length = 1.1 * len(sc["ranges"]) if sc["section"] == "hook" else sum(r["end"] - r["start"] for r in sc["ranges"])
        sc["output_range_s"] = [round(cursor, 2), round(cursor + length, 2)]
        cursor += length
    res.estimate_s = round(cursor, 1)
    if not any(sc["section"] != "hook" for sc in res.scenes):
        res.errors.append("方案里只有开场,没有正片")
    if target_s and res.estimate_s > target_s[1] * 1.6:
        res.warnings.append(f"估计成片约 {res.estimate_s:.0f} 秒(删停顿前),比目标 {target_s[1]:.0f} 秒长不少")
    res.ok = not res.errors
    return res


PLAN_SCHEMA_EXAMPLE = {
    "profile": PROFILE,
    "title": "雪山吃泡面遇上下雪",
    "screen": [{"clip": "c03", "keep": False, "reason": "和 c04 重复,c04 更清楚"}],
    "translations": {"c21.4": "我第一次摸到雪"},
    "sections": [
        {"kind": "hook", "lines": ["c07.5", "c12.2", "c21.4"]},
        {"kind": "story", "label": "雪山下吃泡面", "chapter": 1, "items": [
            {"from": "c07.1", "to": "c07.6", "drop": ["c07.3"], "killer": "c07.5",
             "punch": [{"line": "c07.2", "text": "4分钟！", "quote": "4分钟"}]},
            {"broll": "c09", "start": 2.0, "len": 1.5},
        ]},
        {"kind": "story", "label": "突然下雪", "chapter": 2, "items": [{"from": "c15.1", "to": "c15.3", "killer": "c15.1"}]},
        {"kind": "ending", "items": [{"from": "c30.2", "to": "c30.3"}]},
    ],
    "note": "一句话说明这版怎么剪",
}

# 旅行类风格(有 wrap 包装)的样例:多了地点、第几天、一句感受,卡点段里有照片
TRAVEL_PLAN_EXAMPLE = {
    "profile": PROFILE,
    "title": "雪山下吃泡面，突然下雪了",
    "screen": [{"clip": "c31", "keep": False, "reason": "和 c30 同一个镜头,c30 更稳"}],
    "translations": {"c88.2": "我腿在抖，太高了"},
    "sections": [
        {"kind": "hook", "lines": ["c62.1", "c140.3", "c88.2", "c201.1"]},
        {"kind": "story", "label": "出发", "chapter": 1, "day": 1, "place": "古尔沟", "items": [
            {"broll": "c05", "start": 1.0, "len": 1.6},
            {"from": "c07.1", "to": "c07.4", "drop": ["c07.2"]},
            {"broll": "c12", "len": 1.4},
        ]},
        {"kind": "story", "label": "雪山下吃泡面", "chapter": 2, "place": "凉台沟", "say": "夏天也会下雪", "items": [
            {"broll": "c58", "len": 1.8},
            {"from": "c62.1", "to": "c62.5", "killer": "c62.1", "punch": [{"line": "c62.1", "text": "突然下雪！", "quote": "下雪"}]},
        ]},
        {"kind": "rally", "label": "风景卡点", "place": "大二普", "day": 2, "items": [
            {"broll": "c150"}, {"broll": "c151"}, {"broll": "c153"}, {"broll": "c160"}, {"broll": "c161"},
        ]},
        {"kind": "ending", "say": "大自然不是垃圾桶", "items": [{"from": "c220.2", "to": "c220.3"}]},
    ],
    "note": "一句话说明这版怎么剪",
}


def plan_example(style_spec: dict[str, Any]) -> dict[str, Any]:
    """给模型看的方案样例:旅行类风格(带 DAY 卡 / 地点卡 / 短句包装)用旅行样例,其余用通用样例。"""
    return TRAVEL_PLAN_EXAMPLE if _obj(style_spec.get("wrap")) else PLAN_SCHEMA_EXAMPLE

