"""VLOG 方案 → 片子文档(composition.html 的数据)。

一份 VLOG 的剪辑方案(VlogEDL:场景 → 素材区间)加一套风格模板(``vlog/styles/<id>/style.json`` 与组件页面),
编译成 Motion 引擎的片子值(film-doc 的 FilmDoc:``{stage, tracks:[{clips:[...]}]}``),外加写工程要做的事:
哪些素材链接进 ``assets/footage/``、哪些组件页面/配乐/音效复制进工程、每段素材旁边的字幕 ``.vtt``、字幕样式、
场景分段。写盘由引擎侧完成(``packages/motion-studio/scripts/adudir-write-film.mjs``,用引擎自己的 filmHtml),
所以这里是纯函数:读的文件(配乐/音效目录、素材时长)都经 ``FilmResolvers`` 注入,测试可替换。

轨道(从上到下):包装(组件页面)· 画面(素材,最底层画面轨,叠化才能走 FFmpeg)· 配乐 · 音效。
对白是素材自身的声音(跟画面走);B-roll 静音。旁白(narration_script)接入在下一步。

时间:场景按顺序首尾相接,每个区间按 ``pad_in/out`` 外扩后成为一个片段;风格模板决定哪里叠化(情绪/调色变化、
进入空镜),叠化需要两侧素材余量,不够就硬切。配乐按场景的 music_cue 分段(静音的场景没有音乐),对白处闪避、
金句处几乎静音;音效放在叠化和地点标签处。
"""

from __future__ import annotations

import json
import math
import re
from collections.abc import Callable, Sequence
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Protocol, cast

from vlog import rhythm as rh

STYLES_DIR = Path(__file__).resolve().parent / "styles"

STAGES: dict[str, tuple[int, int]] = {
    "9:16": (1080, 1920),
    "16:9": (1920, 1080),
    "1:1": (1080, 1080),
    "4:5": (1080, 1350),
    "3:4": (1080, 1440),
}
FPS = 30
STILL_EXTS = {"png", "jpg", "jpeg", "webp", "avif", "gif", "bmp"}
VIDEO_EXTS = {"mp4", "m4v", "mov", "webm", "mkv", "avi"}
# 引擎认得的转场样式(packages/motion-studio/src/adudir-clip-motion.mjs TRANSITION_KINDS)
TRANSITION_KINDS = {"dissolve", "push-left", "push-right", "push-up", "push-down", "slide-left", "slide-right", "slide-up",
                    "slide-down", "wipe-left", "wipe-right", "wipe-up", "wipe-down", "zoom-in", "zoom-out", "blur", "spin",
                    "flash-black", "flash-white"}
# 方案里给剪辑师看的结构词,不是要上屏的字
_EDITORIAL_OVERLAYS = {"冷开场", "开场", "结尾", "转场", "片头", "片尾", "钩子"}


# ── 风格模板 ─────────────────────────────────────────────────────────────


@dataclass(frozen=True)
class StylePack:
    """一套风格模板:参数(style.json)与它的文件夹(组件页面在里面)。"""

    id: str
    root: Path
    spec: dict[str, Any]

    def component(self, name: str) -> dict[str, Any] | None:
        comp = self.spec.get("components", {}).get(name)
        return comp if isinstance(comp, dict) else None


def load_style(style_id: str, styles_dir: Path = STYLES_DIR) -> StylePack:
    root = styles_dir / style_id
    spec = json.loads((root / "style.json").read_text(encoding="utf-8"))
    if spec.get("id") != style_id:
        raise ValueError(f"风格模板 {style_id} 的 style.json id 不一致: {spec.get('id')}")
    for name, comp in spec.get("components", {}).items():
        if not (root / comp["page"]).is_file():
            raise ValueError(f"风格模板 {style_id} 缺组件页面 {name}: {comp['page']}")
    return StylePack(id=style_id, root=root, spec=spec)


def list_styles(styles_dir: Path = STYLES_DIR) -> list[str]:
    return sorted(p.name for p in styles_dir.iterdir() if (p / "style.json").is_file())


# ── 注入的外部事实 ────────────────────────────────────────────────────────


@dataclass(frozen=True)
class LibraryTrack:
    id: str
    path: str
    title: str
    duration: float
    tags: tuple[str, ...]
    license: str = ""


@dataclass(frozen=True)
class LibrarySound:
    id: str
    path: str
    title: str
    duration: float
    category: str


class FilmResolvers(Protocol):
    def source_duration(self, path: str) -> float | None: ...
    def loudness(self, path: str, start: float, end: float) -> tuple[float, float] | None:
        """[start, end) 秒的综合响度(LUFS)和真峰值(dBTP);读不出、没有声音时 None。"""
        ...
    def music(self) -> Sequence[LibraryTrack]: ...
    def sounds(self) -> Sequence[LibrarySound]: ...


# ── 输出 ─────────────────────────────────────────────────────────────────


@dataclass
class FilmBuild:
    """写一个 Motion 工程所需的一切(JSON 可序列化,交给引擎侧写盘)。"""

    stage: dict[str, int]
    fps: int
    head_css: str
    value: dict[str, Any]
    links: list[dict[str, str]] = field(default_factory=list)  # {project, target}: assets/footage/x.MOV → 原素材
    copies: list[dict[str, str]] = field(default_factory=list)  # {project, source}: 组件页面、配乐、音效
    files: list[dict[str, str]] = field(default_factory=list)  # {project, text}: 字幕 .vtt
    subtitle_style: dict[str, Any] | None = None
    scenes: list[dict[str, Any]] = field(default_factory=list)  # ShotLane 分段 {id,label,startSec,durationSec,role}
    notes: list[str] = field(default_factory=list)  # 说给人看的:哪里没照方案做、为什么
    rhythm: dict[str, Any] | None = None  # 节奏体检(风格模板有节奏谱时):各项指标与是否达标

    def to_json(self) -> dict[str, Any]:
        return {
            "profile": "adudir.vlog-film/1",
            "stage": self.stage,
            "fps": self.fps,
            "headCss": self.head_css,
            "value": self.value,
            "links": self.links,
            "copies": self.copies,
            "files": self.files,
            "subtitleStyle": self.subtitle_style,
            "scenes": self.scenes,
            "notes": self.notes,
            "rhythm": self.rhythm,
        }


@dataclass(frozen=True)
class FilmTitles:
    """片头 / 结尾的字(方案里没有,由人或阿杜给)。空的不放组件。"""

    kicker: str = ""
    title: str = ""
    sub: str = ""
    ending_kicker: str = ""
    ending_title: str = ""


# ── 编译 ─────────────────────────────────────────────────────────────────


def _r(x: float) -> float:
    """片子里的秒数:到毫秒(引擎读写到九位,方案的词边界到毫秒就够)。"""
    return round(x + 0.0, 3)


def _fit(t_out: float, duration: float | None) -> float:
    """出点到毫秒,但不越过素材末尾(四舍五入会把 11.1717 进成 11.172,引擎拒收超出文件长度的 #t=)。"""
    t = _r(t_out)
    if duration is not None and t > duration:
        t = math.floor(duration * 1000) / 1000
    return t


def _ext(path: str) -> str:
    return path.rsplit(".", 1)[-1].lower() if "." in path else ""


def _safe_name(name: str) -> str:
    name = re.sub(r'[\\/:*?"<>|#\x00-\x1f]+', "_", name).strip() or "clip"
    return name


@dataclass
class _Shot:
    id: str
    scene: str
    src: str
    path: str
    at: float
    length: float
    t_in: float
    t_out: float
    audible: bool
    killer: bool
    grade: str
    role: str
    still: bool


def _fit_fade(clip: dict[str, Any]) -> None:
    """片段的淡入 + 淡出超过它在时间线上的长度时按比例缩短(往下取到毫秒),让 in + out ≤ 长度。"""
    t = clip.get("time")
    if not (isinstance(t, list) and len(t) == 2):
        return
    length = float(t[1]) - float(t[0])
    for o in clip.get("overrides") or []:
        f = o.get("fade") if isinstance(o, dict) else None
        if isinstance(f, list) and len(f) == 2 and length > 0 and float(f[0]) + float(f[1]) > length:
            k = length / (float(f[0]) + float(f[1]))
            o["fade"] = [math.floor(float(f[0]) * k * 1000 + 1e-6) / 1000, math.floor(float(f[1]) * k * 1000 + 1e-6) / 1000]


def compile_film(
    project: dict[str, Any],
    style: StylePack,
    resolve: FilmResolvers,
    *,
    titles: FilmTitles | None = None,
    aspect: str | None = None,
    primary_language: str | None = None,
    music: dict[str, rh.MusicTrack] | None = None,
) -> FilmBuild:
    """把工程(project.json 的内容,含 edl 与 clips)编译成片子。"""
    edl = project.get("edl") or {}
    scenes: list[dict[str, Any]] = list(edl.get("scenes") or [])
    if not scenes:
        raise ValueError("方案里没有场景,先生成剪辑方案")
    goal = project.get("goal") or {}
    aspect = aspect or goal.get("aspect") or "9:16"
    if aspect not in STAGES:
        raise ValueError(f"不支持的画幅 {aspect}")
    w, h = STAGES[aspect]
    lang: str = str(primary_language or goal.get("primary_language") or "zh").split("-")[0]
    spec = style.spec
    rhythm = spec.get("rhythm", {})
    pad_in = float(rhythm.get("pad", {}).get("inMs", 50)) / 1000
    pad_out = float(rhythm.get("pad", {}).get("outMs", 80)) / 1000
    audible_roles = set(rhythm.get("audibleRoles", ["A_camera", "reaction", "insert"]))
    # 删停顿(跳切):说话的镜头按词的时间把停顿剪掉;空镜最长几秒;冷开场几连闪(风格模板说了才做)
    tighten = _section(rhythm.get("tighten"))
    tighten_roles = set((tighten or {}).get("roles", ["A_camera"]))
    max_broll = float(rhythm.get("maxBrollSeconds") or 0)
    cold = _section(spec.get("coldOpen"))
    sources = edl.get("sources") or {}
    clips_by_id = {c["id"]: c for c in project.get("clips", []) if "id" in c}
    phrases_by_path: dict[str, list[dict[str, Any]]] = {}
    for c in project.get("clips", []):
        if c.get("path") and c.get("phrases"):
            phrases_by_path[str(c["path"])] = c["phrases"]
    flash_secs = float((cold or {}).get("seconds", 0.8))
    early_notes: list[str] = []
    if cold and not any(sc.get("type") == "cold_open" for sc in scenes):
        flashes = _pick_flashes(scenes, int(cold.get("flashes", 3)))
        if flashes:
            scenes = [{"id": "cold_open", "type": "cold_open", "label_zh": "冷开场", "ranges": flashes,
                       "music_cue": {"action": "start", "mood": str(cold.get("mood") or "")}}, *scenes]
        else:
            early_notes.append("冷开场:方案里没有标出金句镜头,没做冷开场")
    build = FilmBuild(stage={"w": w, "h": h}, fps=FPS, head_css=".shot { object-fit: cover; }\n", value={})
    build.notes.extend(early_notes)

    # 素材:按文件链接,同名不同路径的加后缀
    link_of: dict[str, str] = {}
    used_names: set[str] = set()

    def link(path: str) -> str:
        if path in link_of:
            return link_of[path]
        base = _safe_name(Path(path).name)
        name, n = base, 2
        while name.lower() in used_names:
            stem, dot, ext = base.rpartition(".")
            name = f"{stem} ({n}).{ext}" if dot else f"{base} ({n})"
            n += 1
        used_names.add(name.lower())
        project_path = f"assets/footage/{name}"
        link_of[path] = project_path
        build.links.append({"project": project_path, "target": path})
        return project_path

    grades = spec.get("grade", {})
    audio = spec.get("audio", {})
    # ── 画面:场景首尾相接 ──
    shots: list[_Shot] = []
    flash_ids: list[str] = []
    scene_spans: list[dict[str, Any]] = []
    cursor = 0.0
    for scene in scenes:
        start = cursor
        grade = grades.get("byScene", {}).get(scene.get("color_grade") or "", grades.get("default", ""))
        for i, rg in enumerate(scene.get("ranges") or []):
            src_id = rg.get("source")
            src = sources.get(src_id) or clips_by_id.get(src_id)
            if not src or not src.get("path"):
                build.notes.append(f"{scene.get('id')}: 区间 {i + 1} 的素材 {src_id} 找不到,跳过")
                continue
            path = str(src["path"])
            ext = _ext(path)
            still = ext in STILL_EXTS
            if not still and ext not in VIDEO_EXTS:
                build.notes.append(f"{scene.get('id')}: {Path(path).name} 这种格式({ext})画面里放不了,跳过")
                continue
            dur = resolve.source_duration(path)
            if dur is None:
                dur = float(src.get("duration_s") or clips_by_id.get(src_id, {}).get("duration_s") or 0) or None
            p_in = (rg.get("pad_in_ms") if rg.get("pad_in_ms") is not None else pad_in * 1000) / 1000
            p_out = (rg.get("pad_out_ms") if rg.get("pad_out_ms") is not None else pad_out * 1000) / 1000
            t_in = max(0.0, float(rg["start"]) - p_in)
            t_out = float(rg["end"]) + p_out
            if dur and not still:
                # 照片没有时长(ffprobe 说一帧 0.04 秒):只截视频
                t_out = min(t_out, dur)
            if t_out - t_in < 0.2:
                build.notes.append(f"{scene.get('id')}: 区间 {i + 1} 太短({t_out - t_in:.2f} 秒),跳过")
                continue
            role = str(rg.get("role") or "")
            opening_flash = bool(cold) and scene.get("type") == "cold_open"
            audible = role in audible_roles or opening_flash
            pieces = [(t_in, t_out)]
            if opening_flash and not still:
                pieces = [_flash_window(t_in, t_out, flash_secs)]
            elif tighten and audible and role in tighten_roles and not still:
                pieces = _tighten(phrases_by_path.get(path, []), t_in, t_out, tighten)
            elif max_broll and not audible and not still and t_out - t_in > max_broll:
                pieces = [(t_in, t_in + max_broll)]
            for k, (a, b) in enumerate(pieces):
                shots.append(_Shot(
                    id=f"{scene.get('id')}-{i + 1}" + (f"-{k + 1}" if len(pieces) > 1 else ""), scene=str(scene.get("id")),
                    src=link(path), path=path, at=cursor, length=b - a, t_in=a, t_out=b,
                    audible=audible, killer=bool(rg.get("is_killer_line")) and not opening_flash, grade=grade,
                    role=role, still=still,
                ))
                if opening_flash:
                    flash_ids.append(shots[-1].id)
                cursor += b - a
        if cursor > start:
            label = str(scene.get("label_zh") or scene.get("id"))
            scene_spans.append({"id": scene.get("id"), "label": label, "startSec": _r(start), "durationSec": _r(cursor - start),
                                "role": scene.get("type") or "", "scene": scene})
    if not shots:
        raise ValueError("方案里的素材都放不进片子")
    total = cursor

    # ── 节奏谱(风格模板带固定配乐和拍点网格时):换镜头的剪辑点吸到拍上、卡点段按拍取整、按段铺配乐 ──
    score = _section(spec.get("score"))
    arrangement: rh.Arrangement | None = None
    if score and music:
        # 用户自己的一首歌:节奏谱的每一段都用它(段落照旧决定台前 / 垫底、怎么切,只是不换歌)
        only = next(iter(music))
        score = {**score, "sections": {k: {**v, "music": only} if isinstance(v, dict) and v.get("music") else v
                                       for k, v in _obj_of(score.get("sections")).items()},
                 "story": {**_obj_of(score.get("story")), "music": [only]}}
        spec = {**spec, "score": score}
    if score:
        music_set = music if music else rh.load_music_set(style.root)
        library = {t.id: t for t in resolve.music()}
        words_by_path = {p: _word_list(ph) for p, ph in phrases_by_path.items()}
        dur_cache: dict[str, float | None] = {}

        def duration_of(path: str) -> float | None:
            if path not in dur_cache:
                dur_cache[path] = resolve.source_duration(path)
            return dur_cache[path]

        def track_path(t: rh.MusicTrack) -> str | None:
            # 模板自带的音乐文件优先,其次是曲库里已下载的那首
            if t.file and (style.root / t.file).is_file():
                return str(style.root / t.file)
            return library[t.id].path if t.id in library else None

        arrangement = rh.arrange(shots, scenes, score, music_set, track_path, words_by_path, duration_of)
        if arrangement is None:
            build.notes.append("模板配乐都不在本机(曲库还没下载),这次按情绪选曲、不卡拍")
        else:
            build.notes.extend(arrangement.notes)
            for sp in scene_spans:
                mine = [s for s in shots if s.scene == sp["id"]]
                if mine:
                    sp["startSec"] = _r(min(s.at for s in mine))
                    sp["durationSec"] = _r(sum(s.length for s in mine))
            total = shots[-1].at + shots[-1].length

    # ── 章节:配乐段落的起止(音乐起、停、换曲的地方就是情绪换章的地方) ──
    segments = music_segments(scene_spans, spec.get("music", {})) if arrangement is None else []
    chapter_edges = sorted({round(x, 3) for seg in segments for x in (seg["start"], seg["end"])} - {0.0, round(total, 3)})
    chapter_cut = _section(spec.get("chapterCut"))
    if arrangement is not None and chapter_cut:
        # 节奏谱的段落边界(换章换曲、进出卡点段、进结尾)= 换章;开场闪切之后进正片那一刀留给片头标题,不加转场
        secs_ = arrangement.sections
        chapter_edges = [round(b.start, 3) for a_, b in zip(secs_, secs_[1:]) if a_.kind != "hook" and b.kind != "hook"]

    # ── 叠化:换章处、进入空镜处;要两侧都有余量 ──
    trans = spec.get("transitions", {})
    dissolve_in: dict[str, tuple[str, float, str]] = {}  # 后一个镜头 → (前一个镜头, 秒, 转场样式)
    chapter_cuts: set[str] = set()
    for a, b in zip(shots, shots[1:]):
        if a.scene == b.scene:
            continue
        sb = next(s["scene"] for s in scene_spans if s["id"] == b.scene)
        sa = next(s["scene"] for s in scene_spans if s["id"] == a.scene)
        kind = None
        at_chapter = any(abs(e - b.at) < 0.05 for e in chapter_edges)
        if at_chapter and chapter_cut:
            kind = chapter_cut
            chapter_cuts.add(b.id)
        elif at_chapter and trans.get("moodShift"):
            kind = trans["moodShift"]
            chapter_cuts.add(b.id)
        elif sb.get("type") == "b_roll" and sa.get("type") != "b_roll" and trans.get("intoBroll"):
            kind = trans["intoBroll"]
        style_name = str((kind or {}).get("kind") or "")
        if style_name not in TRANSITION_KINDS:
            continue
        d = float(kind.get("seconds", 0.5))
        half = d / 2
        a_dur = resolve.source_duration(a.path)
        ok = (not a.still and a_dur is not None and a.t_out + half <= a_dur and b.t_in - half >= 0 and not b.still
              and a.length > d and b.length > d)
        if ok:
            dissolve_in[b.id] = (a.id, d, style_name)
        else:
            build.notes.append(f"{a.scene}→{b.scene}: 素材余量不够做转场,改为硬切")

    stills_spec = _section(spec.get("stills")) or {}
    section_of = {str(sp["id"]): rh.section_kind(sp["scene"]) for sp in scene_spans}
    footage: list[dict[str, Any]] = []
    for s in shots:
        clip: dict[str, Any] = {
            "src": s.src, "id": s.id, "at": _r(s.at), "time": [0, _r(s.length)] if s.still else [_r(s.t_in), _fit(s.t_out, resolve.source_duration(s.path))],
            "box": {"x": 0, "y": 0, "w": w, "h": h}, "class": "shot",
            "attrs": {"data-adudir-scene": s.scene, "data-vlog-role": s.role or "shot"},
        }
        if not s.still:
            gain = _clip_gain(resolve, s.path, s.t_in, s.t_out, audio, "dialogue" if s.audible else "ambient")
            if gain is not None and abs(gain - 1) > 0.01:
                clip["volume"] = gain
        if s.grade:
            clip["attrs"]["data-adudir-grade"] = s.grade
        if s.id in dissolve_in:
            src_id, d, style_name = dissolve_in[s.id]
            clip["attrs"]["data-adudir-dissolve-from"] = src_id
            clip["attrs"]["data-adudir-dissolve-duration"] = str(d)
            if style_name != "dissolve":
                clip["attrs"]["data-adudir-transition"] = style_name
        if s.still and stills_spec:
            # 照片:慢慢推近(整段一次);卡点段里每张照片在它那一拍闪一下(像按快门)
            if stills_spec.get("loop"):
                clip["attrs"]["data-adudir-loop"] = f"{stills_spec['loop']} 1"
            if stills_spec.get("beatfx") and section_of.get(s.scene) == "rally":
                clip["attrs"]["data-adudir-beatfx"] = str(stills_spec["beatfx"])
        footage.append(clip)
    # 首尾:风格的 edges.in / edges.out(秒)。竖屏短视频直接进画面(首帧即平台封面、钩子不等黑场),结尾淡出到黑
    edges = spec.get("edges") or {}
    fade_in, fade_out = float(edges.get("in", 0)), float(edges.get("out", 1.2))
    if fade_in > 0:
        footage[0]["overrides"] = [{"fade": [fade_in, 0]}]
    footage[-1]["overrides"] = [{"fade": [fade_in if len(footage) == 1 else 0, fade_out]}]

    # ── 包装:片头(冷开场之后)、方案里的上屏字、结尾卡;旅行类风格还有 DAY 卡、地点卡、文艺短句(wrap) ──
    titles = titles or FilmTitles()
    overlays_map = spec.get("overlays", {})
    wrap = _section(spec.get("wrap")) or {}
    pages: list[dict[str, Any]] = []
    copied_pages: dict[str, str] = {}
    sounded: list[tuple[str, float]] = []  # 带音效的包装:(音效名, 出现的时刻)

    def page(component: str, at: float, texts: dict[str, str], tag: str, sound: str | None = None) -> float | None:
        comp = style.component(component)
        if not comp:
            return None
        source = style.root / comp["page"]
        project_path = f"assets/style/{style.id}/{Path(comp['page']).name}"
        if project_path not in copied_pages:
            copied_pages[project_path] = str(source)
            build.copies.append({"project": project_path, "source": str(source)})
            # 页面自带的字体文件(@font-face 指向的 fonts/…)跟着复制进工程
            for font in comp.get("fonts") or []:
                fp = f"assets/style/{style.id}/{font}"
                if fp not in copied_pages:
                    copied_pages[fp] = str(style.root / "pages" / font)
                    build.copies.append({"project": fp, "source": str(style.root / "pages" / font)})
        length = float(comp["length"])
        at = max(0.0, min(at, total - length))
        # every slot the component has is said, empty when there is nothing for it (the page hides an empty one): a
        # page's own sample words never reach a film
        overrides = [{"at": sel, "text": texts.get(k, "") or ""} for k, sel in comp.get("slots", {}).items()]
        clip: dict[str, Any] = {"src": project_path, "id": tag, "at": _r(at), "_lane": str(comp.get("lane") or "main"),
                                "_sound": sound if sound is not None else component}
        if overrides:
            clip["overrides"] = overrides
        pages.append(clip)
        return length

    def on_beat(t: float, within: float = 0.35) -> float:
        if arrangement is None:
            return t
        snapped = arrangement.grid.nearest(t, within)
        return snapped if snapped is not None else t

    # 素材自带的拍摄事实(几号、几点、海拔):旅行类包装用
    facts: dict[str, dict[str, Any]] = {str(c.get("path")): c for c in project.get("clips", []) if c.get("path")}

    def scene_fact(sp: dict[str, Any]) -> dict[str, Any]:
        mine = [s for s in shots if s.scene == sp["id"]]
        for s in mine:
            f = facts.get(s.path) or {}
            if len(str(f.get("shot_at") or "")) >= 16 and str(f.get("shot_at"))[4] == "-":
                return f
        return facts.get(mine[0].path, {}) if mine else {}

    used_days = sorted({str(facts.get(s.path, {}).get("shot_at") or "")[:10] for s in shots
                        if len(str(facts.get(s.path, {}).get("shot_at") or "")) >= 16})
    first_story = next((s for s in scene_spans if s["role"] != "cold_open"), scene_spans[0])
    series = str((cold or {}).get("title") or "")
    opener = _section(wrap.get("opener"))
    first_place = next((str(sp["scene"].get("place")) for sp in scene_spans if sp["scene"].get("place")), "")
    if titles.title and series and style.component(series):
        # 冷开场的系列标题:从第一帧开始逐字打出
        page(series, 0.0, {"title": titles.title}, "series")
    elif titles.title and opener and style.component(str(opener.get("component") or "opener")):
        # 旅行片头:闪切之后、正片第一拍上出标题,副标题是拍摄日期(素材自带),小字是第一个地点
        dates = _date_span(used_days)
        page(str(opener.get("component") or "opener"), on_beat(first_story["startSec"]),
             {"title": titles.title, "sub": dates, "place": first_place, "kicker": titles.kicker}, "opener")
    elif titles.title:
        page("opening", first_story["startSec"] + 0.3, {"kicker": titles.kicker, "title": titles.title, "sub": titles.sub}, "opening")
    # 旅行:换天出 DAY 卡,换地点出地点卡,方案写的文艺短句上屏
    day_spec, place_spec, say_spec = _section(wrap.get("day")), _section(wrap.get("place")), _section(wrap.get("say"))
    last_day: int | None = None
    last_place = first_place if opener and titles.title else ""
    for sp in scene_spans:
        sc = sp["scene"]
        if sp["role"] == "cold_open":
            continue
        fact = scene_fact(sp)
        shot_day = str(fact.get("shot_at") or "")[:10]
        day = sc.get("day") if isinstance(sc.get("day"), int) else (used_days.index(shot_day) + 1 if shot_day in used_days else None)
        place = str(sc.get("place") or "")
        start = float(sp["startSec"])
        alt = _altitude(fact)
        shown_place = False
        if day_spec and day is not None and len(used_days) > 1 and day != last_day and last_day is not None:
            date = shot_day if shot_day else (used_days[day - 1] if 0 < day <= len(used_days) else "")
            page(str(day_spec.get("component") or "day"), on_beat(start), {"day": f"DAY {day:02d}", "date": _date_label(date),
                                                                            "place": place}, f"{sp['id']}-day")
            shown_place = bool(place)
        if day is not None:
            last_day = day
        if place_spec and place and place != last_place and not shown_place:
            meta = " · ".join(x for x in (f"海拔 {alt}米" if alt else "", str(fact.get("shot_at") or "")[11:16]) if x)
            page(str(place_spec.get("component") or "place"), on_beat(start + float(place_spec.get("delay", 0.2))),
                 {"name": place, "meta": meta}, f"{sp['id']}-place")
        if place:
            last_place = place
        if say_spec and sc.get("say") and not (sp["role"] == "outro" and style.component("ending")):
            # 结尾段的那句感受不单独上屏:它就是结尾卡的大字(见下)
            if style.component(str(say_spec.get("component") or "say")):
                page(str(say_spec.get("component") or "say"), on_beat(start + float(say_spec.get("delay", 0.8))), {"text": str(sc["say"])}, f"{sp['id']}-say")
    for sp in scene_spans:
        for k, ov in enumerate(sp["scene"].get("overlays") or []):
            text = str(ov.get("text") or "").strip()
            if not text or text in _EDITORIAL_OVERLAYS:
                continue
            component = overlays_map.get(ov.get("style") or "")
            if not component:
                build.notes.append(f"{sp['id']}: 上屏字样式 {ov.get('style')} 风格模板里没有,跳过「{text}」")
                continue
            slot = "text"
            at = _overlay_at(ov, sp, shots, cast("dict[str, Any]", sources), clips_by_id)
            if arrangement is not None:
                # 重点字落在离那个词最近的拍上(前后最多 0.35 秒)
                at = on_beat(at)
            if component == "statement":
                text = _break_line(text)
            page(component, at, {slot: text}, f"{sp['id']}-{component}-{k + 1}")
    # 照片切进来时整个画面闪一下白(快门),叠在照片上的包装页,不动照片本身(照片留在原生渲染)
    flash_comp = str(stills_spec.get("flash") or "")
    if flash_comp and style.component(flash_comp):
        for s in shots:
            if s.still:
                page(flash_comp, s.at, {}, f"{s.id}-flash", sound="")
    ending_spec = _section(wrap.get("ending"))
    ending_title = titles.ending_title or str((ending_spec or {}).get("title") or "")
    # 方案给结尾段写了一句感受:它当结尾卡的大字,「下一站，见」退到下面那行小字
    outro_say = next((str(sp["scene"].get("say")) for sp in scene_spans if sp["role"] == "outro" and sp["scene"].get("say")), "")
    if ending_title or outro_say:
        ending = style.component("ending")
        if ending:
            dates = titles.ending_kicker or _date_span(used_days)
            if outro_say and not titles.ending_title:
                texts = {"title": outro_say, "kicker": " · ".join(x for x in (ending_title, dates) if x)}
            else:
                texts = {"title": ending_title, "kicker": dates}
            page("ending", total - float(ending["length"]), texts, "ending")
    # 同一条轨上的页面不能重叠(角上的地点卡和画面中间的重点字各走各的轨)。卡在词上 / 拍上的(重点字、片头、结尾)先占位,
    # 前后挪一点无妨的(DAY 卡、地点卡、短句)再找空档:往后最多挪 6 秒,放不下就去掉
    flexible = {"day", "place", "say"}
    length_of = {Path(v["page"]).stem: float(v["length"]) for v in spec["components"].values()}
    taken: dict[str, list[tuple[float, float]]] = {}
    lanes: dict[str, list[dict[str, Any]]] = {}
    ordered = sorted(pages, key=lambda c: (str(c["_sound"]) in flexible, c["at"]))
    for c in ordered:
        length = length_of[Path(c["src"]).stem]
        lane = c.pop("_lane")
        busy = sorted(taken.get(lane, []))
        at = float(c["at"])
        if str(c["_sound"]) in flexible:
            for a, b_ in busy:  # 最早的、不和已占位的重叠的起点
                if at < b_ and at + length > a:
                    at = b_
            if at - float(c["at"]) > 6.0:
                build.notes.append(f"{c['id']}: 附近的包装太多,放不下,去掉")
                c.pop("_sound")
                continue
        else:
            at = max([at] + [b_ for a, b_ in busy if a <= at < b_])
        if at + length > total + 0.002:  # 起点取整到毫秒,贴着片尾放的(结尾卡)会多出半毫秒
            build.notes.append(f"{c['id']}: 和前一个包装重叠,往后放就超出片尾,去掉")
            c.pop("_sound")
            continue
        if at > float(c["at"]) + 1e-6:
            build.notes.append(f"{c['id']}: 和前一个包装重叠,推迟 {at - float(c['at']):.1f} 秒")
        c["at"] = _r(at)
        taken.setdefault(lane, []).append((at, at + length))
        lanes.setdefault(lane, []).append(c)
        sound = c.pop("_sound")
        if sound in spec.get("sfx", {}):
            sounded.append((sound, at))
    for lane_clips in lanes.values():
        lane_clips.sort(key=lambda c: c["at"])
    sounded.sort(key=lambda x: x[1])
    placed = [c for lane in lanes.values() for c in lane]

    # ── 配乐 ──
    if arrangement is not None:
        music_clips = _score_music(arrangement, shots, spec.get("score") or {}, spec.get("music", {}), audio, resolve,
                                   _film_talk(shots, phrases_by_path), float((_section(spec.get("edges")) or {}).get("out", 1.2)))
    else:
        music_clips, music_notes = _music(segments, shots, spec.get("music", {}), resolve.music(), audio, resolve)
        build.notes.extend(music_notes)
    # ── 音效:换章转场处一声、包装出现时一声、照片按快门、冷开场每一闪一声 ──
    #    风格模板可以自带音效文件(sfx.<名>.files,模板文件夹里;sync = 文件里那一下「响」在第几秒,对到画面的那一刻);
    #    没带就按类别从音效库挑
    sfx_clips: list[dict[str, Any]] = []
    sounds = list(resolve.sounds())
    sfx_spec = spec.get("sfx", {})
    own: dict[str, list[LibrarySound]] = {}
    for kind, sp_ in sfx_spec.items():
        for i, rel in enumerate(_arr_of(_section(sp_) or {}, "files")):
            f = style.root / str(rel)
            if f.is_file():
                own.setdefault(kind, []).append(LibrarySound(id=f"{style.id}-{kind}-{i + 1}", path=str(f), title=f.stem,
                                                             duration=resolve.source_duration(str(f)) or 1.0, category=kind))

    def pick_sound(kind: str, n: int, longest: float = 3.5) -> LibrarySound | None:
        if own.get(kind):
            return own[kind][(n - 1) % len(own[kind])]
        cats = set(sfx_spec.get(kind, {}).get("categories", []))
        pool = sorted((s for s in sounds if s.category in cats and 0.2 <= s.duration <= longest), key=lambda s: (s.duration, s.id))
        return pool[n % len(pool)] if pool else None

    def add_sound(kind: str, n: int, at: float, tag: str, longest: float = 3.5) -> bool:
        snd = pick_sound(kind, n, longest)
        if not snd:
            return False
        k = sfx_spec.get(kind, {})
        sfx_clips.append({"src": f"assets/audio/sfx/{_safe_name(Path(snd.path).name)}", "id": tag,
                          "at": _r(max(0.0, at - float(k.get("sync", 0)))),
                          "volume": _sound_gain(resolve, snd, audio, float(k.get("gain", 1))), "_source": snd.path})
        return True

    cut_kind = "chapter" if "chapter" in sfx_spec else "transition"
    gap = float(sfx_spec.get(cut_kind, {}).get("minGap", 20))
    last_at = -1e9
    shot_at = {s.id: s.at for s in shots}
    for n, right in enumerate(sorted((r for r in dissolve_in if r in chapter_cuts), key=lambda r: shot_at[r]), start=1):
        d = dissolve_in[right][1]
        # 转场的正中(两个画面换过去的那一刻)对上呼啸声最响的地方;没写 sync 的老模板照旧提前半个转场再 0.1 秒
        at = shot_at[right] if "sync" in sfx_spec.get(cut_kind, {}) else shot_at[right] - d / 2 - 0.1
        if at - last_at < gap:
            continue
        if add_sound(cut_kind, n, at, f"sfx-{n}"):
            last_at = at
    counts: dict[str, int] = {}
    for kind, at in sounded:
        n = counts[kind] = counts.get(kind, 0) + 1
        add_sound(kind, n, at if arrangement is not None else at + 0.05, f"sfx-{kind}-{n}")
    # 照片:每张照片切进来时一声快门(太密的只响一声)
    photo_kind = str(stills_spec.get("sfx") or "")
    if photo_kind in sfx_spec:
        last_photo = -1e9
        for n, s in enumerate((x for x in shots if x.still), start=1):
            if s.at - last_photo >= float(sfx_spec[photo_kind].get("minGap", 0.3)):
                if add_sound(photo_kind, n, s.at, f"sfx-{photo_kind}-{n}"):
                    last_photo = s.at
    # 冷开场:每一闪切进来时一声 whoosh(声音比一闪短,才不会被下一声挤掉)
    if "flash" in sfx_spec:
        for n, shot_id in enumerate(flash_ids, start=1):
            at = next(s.at for s in shots if s.id == shot_id)
            add_sound("flash", n, at if "sync" in sfx_spec["flash"] else at - 0.12, f"sfx-flash-{n}", longest=flash_secs)
    sounds = sounds + [x for v in own.values() for x in v]
    sfx_clips = _no_overlap(sorted(sfx_clips, key=lambda c: c["at"]), {s.path: s.duration for s in sounds})

    tracks: list[dict[str, Any]] = []
    notice = _section(spec.get("notice"))
    notice_comp = style.component("notice")
    if notice and notice.get("on") and notice_comp:
        # 合规小字:页面没有自身时长,#t=0,总长 让它从头到尾都在;单独一条轨,不挤别的包装
        source = style.root / notice_comp["page"]
        project_path = f"assets/style/{style.id}/{Path(notice_comp['page']).name}"
        build.copies.append({"project": project_path, "source": str(source)})
        tracks.append({"clips": [{"src": project_path, "id": "notice", "at": 0, "time": [0, _r(total)],
                                  "overrides": [{"at": sel, "text": str(notice.get(k) or "")} for k, sel in notice_comp.get("slots", {}).items()]}],
                       "attrs": {"title": "提示", "data-vlog-track": "notice"}})
    for lane_name, lane_clips in lanes.items():
        tracks.append({"clips": lane_clips, "attrs": {"title": "包装" if lane_name == "main" else f"包装 · {_LANE_TITLES.get(lane_name, lane_name)}",
                                                      "data-vlog-track": "graphics"}})
    tracks.append({"clips": footage, "attrs": {"title": "画面", "data-vlog-track": "footage"}})
    for i, lane in enumerate(_lanes(music_clips)):
        tracks.append({"clips": lane, "attrs": {"title": "配乐" if i == 0 else f"配乐 {i + 1}", "data-vlog-track": "music"}})
    for i, lane in enumerate(_lanes(sfx_clips)):
        tracks.append({"clips": lane, "attrs": {"title": "音效" if i == 0 else f"音效 {i + 1}", "data-vlog-track": "sfx"}})
    for c in music_clips + sfx_clips:
        src = c.pop("_source")
        c.pop("_length", None)
        if not any(x["project"] == c["src"] for x in build.copies):
            build.copies.append({"project": c["src"], "source": src})
    # 淡入加淡出不能长过片段本身(引擎读片时拒收):结尾淡出 1.6 秒落在一个 1.1 秒的镜头上就按比例缩
    for track in tracks:
        for clip in track["clips"]:
            _fit_fade(clip)
    build.value = {"stage": {"w": w, "h": h}, "tracks": tracks}

    # ── 字幕:每段用到的素材旁边写原话 .vtt 和主语言 .vtt。风格要短句,主语言的话按词切成一屏一屏(cut.maxCells);
    #    要分色(captions.voices),每句标上是「本人」(拿相机的人)还是「对方」 ──
    caption_spec = _section(spec.get("captions")) or {}
    cut = _section(spec.get("cut"))
    self_by = str(caption_spec.get("selfBy") or "speaker")
    global_ref: float | None = None
    if caption_spec.get("voices") and self_by == "auto":
        # 转写分了说话人就按说话人;本机听写(只有一个说话人 S0)就按每句响度
        speakers = {str(p.get("speaker") or "") for path in link_of for p in phrases_by_path.get(path, []) if str(p.get("text") or "").strip()}
        self_by = "speaker" if len(speakers) > 1 else "level"
    if caption_spec.get("voices") and self_by == "level":
        levels = sorted(v[0] for path in link_of for p in phrases_by_path.get(path, [])
                        if str(p.get("text") or "").strip() and float(p["end"]) - float(p["start"]) >= 0.4
                        for v in [resolve.loudness(path, float(p["start"]), float(p["end"]))] if v is not None and v[0] > -60)
        global_ref = levels[int(len(levels) * 0.8)] if len(levels) >= 5 else None
    for path, project_path in link_of.items():
        # 听写错字改过的句子(专家方案 fixes → corrected):字幕用改正后的原话,逐字时间沿用听写的
        phrases = sorted((_corrected(p) for p in phrases_by_path.get(path, []) if str(p.get("text") or "").strip()), key=lambda p: float(p["start"]))
        if not phrases:
            continue
        who = _voice_namer(path, phrases, resolve, self_by, global_ref) if caption_spec.get("voices") else None
        said_cues: list[tuple[float, float, str, str | None]] = []  # 原话:起、止、字、谁说的
        shown_cues: list[tuple[float, float, str, str | None]] = []  # 主语言(外语句子用翻译)
        for p in phrases:
            voice = who(p) if who else None
            if cut and _lang(p) in (lang, ""):
                for a, b, text in _chunk_phrase(p, float(cut.get("maxCells", 8)), float(cut.get("pauseMs", 300)) / 1000):
                    said_cues.append((a, b, text, voice))
                    shown_cues.append((a, b, text, voice))
            else:
                a, b, said = float(p["start"]), float(p["end"]), str(p["text"]).strip()
                said_cues.append((a, b, said, voice))
                shown = _in_language(p, lang)
                # 翻译没有逐词时间:按句读和一屏的宽切开,时间按字数分
                pieces = _chunk_text(a, b, shown, float(cut.get("maxCells", 8))) if cut and shown != said else [(a, b, shown)]
                shown_cues += [(x, y, t, voice) for x, y, t in pieces]
        stem = project_path.rsplit(".", 1)[0]
        build.files.append({"project": f"{stem}.vtt", "text": _vtt_cues(said_cues)})
        if any(_lang(p) != lang for p in phrases):
            build.files.append({"project": f"{stem}.{lang}.vtt", "text": _vtt_cues(shown_cues)})
    build.subtitle_style = {k: v for k, v in caption_spec.items() if k != "selfBy"} if spec.get("captions") else None
    if build.subtitle_style is not None:
        build.subtitle_style["language"] = lang
        build.subtitle_style["bilingual"] = False
    build.scenes = [{k: v for k, v in s.items() if k != "scene"} for s in scene_spans]
    if arrangement is not None:
        punches = [float(c["at"]) for c in placed if Path(c["src"]).stem in {Path(v["page"]).stem for k, v in spec.get("components", {}).items()
                                                                       if k in set(overlays_map.values())}]
        build.rhythm = rh.rhythm_report(arrangement, shots, _film_talk(shots, phrases_by_path), punches, total,
                                            (_section((_section(spec.get("score")) or {}).get("targets")) or {}))
    return build


_LANE_TITLES = {"corner": "地点", "center": "重点字", "title": "标题", "fx": "闪光"}
_WEEKDAYS = "一二三四五六日"


def _obj_of(v: Any) -> dict[str, Any]:
    return cast("dict[str, Any]", v) if isinstance(v, dict) else {}


def _arr_of(d: dict[str, Any], key: str) -> list[Any]:
    v = d.get(key)
    return list(cast("list[Any]", v)) if isinstance(v, list) else []


def _date_span(days: Sequence[str]) -> str:
    """拍摄日期:``2026.06.10`` 或 ``2026.06.10 – 06.11``(跨年写全)。"""
    ds = [d for d in days if re.match(r"^\d{4}-\d{2}-\d{2}$", d)]
    if not ds:
        return ""
    a, b = ds[0], ds[-1]
    if a == b:
        return a.replace("-", ".")
    return f"{a.replace('-', '.')} – {b[5:].replace('-', '.') if a[:4] == b[:4] else b.replace('-', '.')}"


def _date_label(day: str) -> str:
    """``2026-06-11`` → ``06.11 周四``。"""
    from datetime import date  # noqa: PLC0415

    try:
        d = date.fromisoformat(day[:10])
    except ValueError:
        return ""
    return f"{d.month:02d}.{d.day:02d} 周{_WEEKDAYS[d.weekday()]}"


def _altitude(fact: dict[str, Any]) -> int | None:
    """素材自带的海拔(米,取整到 10);平地(< 500 m)不写。"""
    geo = fact.get("geo")
    if isinstance(geo, list) and len(cast("list[Any]", geo)) >= 3:
        alt = cast("list[Any]", geo)[2]
        if isinstance(alt, (int, float)) and alt >= 500:
            return int(round(float(alt) / 10) * 10)
    return None


def _section(v: Any) -> dict[str, Any] | None:
    """风格模板里的一节(一个对象);不是对象就当没有。"""
    return cast("dict[str, Any]", v) if isinstance(v, dict) else None


def _break_line(text: str, longest: int = 8) -> str:
    """一句上屏的话超过 longest 个字时,在最靠中间的标点后换行(换行由页面的 overrides 变成 <br>)。"""
    if len(text) <= longest or "\n" in text:
        return text
    marks = [i for i, ch in enumerate(text) if ch in "，、；：,;:" and 0.25 * len(text) <= i <= 0.75 * len(text)]
    if not marks:
        return text
    at = min(marks, key=lambda i: abs(i - len(text) / 2))
    return text[: at + 1] + "\n" + text[at + 1:]


def _lang(p: dict[str, Any]) -> str:
    return str(p.get("language") or "").split("-")[0].lower()


def _in_language(p: dict[str, Any], lang: str) -> str:
    """这句话在主语言里怎么说:本来就是主语言就是原话,否则用翻译(没有翻译就原话)。"""
    if _lang(p) == lang:
        return str(p["text"]).strip()
    for key in ("translation", f"translation_{lang}", "translation_zh"):
        v = p.get(key)
        if isinstance(v, str) and v.strip():
            return v.strip()
    return str(p["text"]).strip()


def _stamp(sec: float) -> str:
    ms = max(0, int(round(sec * 1000)))
    return f"{ms // 3_600_000:02d}:{ms // 60_000 % 60:02d}:{ms // 1000 % 60:02d}.{ms % 1000:03d}"


def _vtt_cues(cues: Sequence[tuple[float, float, str, str | None]]) -> str:
    """WebVTT:每条 (起, 止, 字, 谁说的);谁说的写成 VTT 自己的 ``<v 名字>``(引擎按它上色,见 film-subtitle.mjs voices)。"""
    lines = ["WEBVTT", ""]
    for a, b, said, voice in sorted(cues, key=lambda c: c[0]):
        if b <= a:
            continue
        body = said.replace("\n", " ").replace("-->", "→").strip()
        if not body:
            continue
        body = body.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
        if voice:
            body = f"<v {voice}>{body}"
        lines += [f"{_stamp(a)} --> {_stamp(b)}", body, ""]
    return "\n".join(lines)


# ── 强节奏剪法:删停顿、冷开场、短句字幕、谁在说 ──────────────────────────────

SELF_VOICE = "本人"   # 拿相机的人(离麦克风最近、最响)
OTHER_VOICE = "对方"  # 其他人
_CJK = re.compile(r"[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\uac00-\ud7af]")
_PIECE_END = "，、；：,;:"            # 一屏字幕末尾不留的标点(中文字幕的习惯)
_BREAK_AFTER = "，。！？!?；;…"      # 词带着这些标点时,下一个词另起一屏


def _words(p: dict[str, Any]) -> list[dict[str, Any]]:
    """一句话里有字的词(带各自的起止时间);转写没给词时间就是空的。"""
    return [w for w in cast("list[dict[str, Any]]", p.get("words") or []) if str(w.get("text") or "").strip()]


def _word_list(phrases: Sequence[dict[str, Any]]) -> list[tuple[float, float]]:
    """一段素材里说话的时间段(有词时间用词,没有就用整句),按时间排好:节奏编译判断剪辑点能不能挪。"""
    # whisper 句尾常有零长度的标点 token:不算字,否则剪辑点会以为切在字中间
    return [(x, y) for x, y in _units(phrases, -math.inf, math.inf) if y - x >= 0.02]


def _units(phrases: Sequence[dict[str, Any]], a: float, b: float) -> list[tuple[float, float]]:
    """[a, b) 里说话的时间段:有词时间用词,没有就用整句。"""
    out: list[tuple[float, float]] = []
    for p in phrases:
        if not str(p.get("text") or "").strip():
            continue
        words = _words(p)
        spans = [(float(w["start"]), float(w["end"])) for w in words] if words else [(float(p["start"]), float(p["end"]))]
        out += [(x, y) for x, y in spans if y > a and x < b]
    return sorted(out)


def _tighten(phrases: Sequence[dict[str, Any]], a: float, b: float, spec: dict[str, Any]) -> list[tuple[float, float]]:
    """一段说话的素材 [a, b) 删掉停顿:词与词之间超过 maxPauseMs 的地方剪开(跳切),切口两侧各留 keepMs;第一句前、
    最后一句后最多留 edgeMs;短于 minPieceMs 的碎片不要。没有人说话就原样。"""
    units = _units(phrases, a, b)
    if not units:
        return [(a, b)]
    pause = float(spec.get("maxPauseMs", 350)) / 1000
    keep = float(spec.get("keepMs", 120)) / 1000
    edge = max(keep, float(spec.get("edgeMs", 300)) / 1000)
    least = float(spec.get("minPieceMs", 400)) / 1000
    runs: list[list[float]] = []
    for x, y in units:
        if runs and x - runs[-1][1] <= pause:
            runs[-1][1] = max(runs[-1][1], y)
        else:
            runs.append([x, y])
    pieces: list[list[float]] = []
    for k, (x, y) in enumerate(runs):
        lo = max(a, x - (edge if k == 0 else keep))
        hi = min(b, y + (edge if k == len(runs) - 1 else keep))
        if pieces and lo <= pieces[-1][1] + 1e-3:
            pieces[-1][1] = max(pieces[-1][1], hi)
        else:
            pieces.append([lo, hi])
    kept = [(round(x, 3), round(y, 3)) for x, y in pieces if y - x >= least]
    return kept or [(round(max(a, runs[0][0] - keep), 3), round(min(b, runs[-1][1] + keep), 3))]


def _pick_flashes(scenes: Sequence[dict[str, Any]], n: int) -> list[dict[str, Any]]:
    """冷开场的几闪:方案标了金句(is_killer_line)的镜头,一场最多一个,在全片里均匀挑 n 个,按原来的先后。"""
    picks: list[dict[str, Any]] = []
    for sc in scenes:
        if sc.get("type") == "cold_open":
            continue
        ranges = cast("list[dict[str, Any]]", sc.get("ranges") or [])
        rg = next((r for r in ranges if r.get("is_killer_line") and r.get("source")), None)
        if rg:
            picks.append(rg)
    if n <= 0 or not picks:
        return []
    if len(picks) > n:
        picks = [picks[round(i * (len(picks) - 1) / max(1, n - 1))] for i in range(n)] if n > 1 else [picks[len(picks) // 2]]
    return [{"source": rg["source"], "start": float(rg["start"]), "end": float(rg["end"]), "role": "cold_open",
             "pad_in_ms": 0, "pad_out_ms": 0} for rg in picks]


def _flash_window(a: float, b: float, seconds: float) -> tuple[float, float]:
    """一闪:金句镜头正中间的 seconds 秒(镜头本身更短就整段)。"""
    if b - a <= seconds:
        return (a, b)
    mid = (a + b) / 2
    return (round(mid - seconds / 2, 3), round(mid + seconds / 2, 3))


def _cells(text: str) -> float:
    """一屏能放多少:汉字(和假名、韩文)占 1 格,其余占半格,空白不占。"""
    return sum(1.0 if _CJK.match(ch) else 0.5 for ch in text if not ch.isspace())


def _join_words(parts: Sequence[str]) -> str:
    out = ""
    for part in parts:
        if out and not _CJK.match(out[-1]) and not _CJK.match(part[:1]) and out[-1].isalnum() and part[:1].isalnum():
            out += " "
        out += part
    return out


def _corrected(p: dict[str, Any]) -> dict[str, Any]:
    """一句话的字幕版:有 corrected(听写错字改过)就用它。改正后的字按听写每个词的字数比例分回各个词,时间沿用;
    字数一样(最常见:「如何下月」→「如果下雪」)就是逐字对应。没有改过的原样返回。"""
    fixed = str(p.get("corrected") or "").strip()
    if not fixed or fixed == str(p.get("text") or "").strip():
        return p
    q = {**p, "text": fixed}
    words = [w for w in (p.get("words") or []) if str(w.get("text") or "").strip()]
    if not words:
        return q
    chars = [ch for ch in fixed if not ch.isspace()]
    sizes = [max(1, len(re.sub(r"\s+", "", str(w["text"])))) for w in words]
    total, used, out = sum(sizes), 0, []
    for i, w in enumerate(words):
        upto = len(chars) if i == len(words) - 1 else round(len(chars) * sum(sizes[: i + 1]) / total)
        piece = "".join(chars[used:upto])
        used = max(used, upto)
        if piece:
            out.append({**w, "text": piece})
    q["words"] = out
    return q


def _chunk_phrase(p: dict[str, Any], max_cells: float, pause: float) -> list[tuple[float, float, str]]:
    """一句话按词切成一屏一屏:每屏不超过 max_cells 格;词之间停顿超过 pause、或词带句读,就另起一屏;
    每屏从它第一个词开始、到最后一个词结束。没有词时间的句子整句一屏。"""
    text = str(p.get("text") or "").strip()
    start, end = float(p["start"]), float(p["end"])
    words = _words(p)
    if not words or _cells(text) <= max_cells:
        return [(start, end, text.rstrip(_PIECE_END) or text)]
    out: list[tuple[float, float, str]] = []
    by_width: list[bool] = []  # 这一屏是不是只因为前一屏放满了才另起的(不是停顿、不是句读)
    cur: list[dict[str, Any]] = []
    width_break = False

    def flush() -> None:
        if cur:
            said = _join_words([str(w["text"]).strip() for w in cur]).rstrip(_PIECE_END)
            if said:
                out.append((float(cur[0]["start"]), float(cur[-1]["end"]), said))
                by_width.append(width_break)
            cur.clear()

    for w in words:
        word = str(w["text"]).strip()
        if cur:
            joined = _join_words([str(x["text"]).strip() for x in cur] + [word])
            natural = float(w["start"]) - float(cur[-1]["end"]) > pause or str(cur[-1]["text"]).strip()[-1:] in _BREAK_AFTER
            if natural or _cells(joined) > max_cells:
                flush()
                width_break = not natural
        cur.append(w)
    flush()
    # 放满了切出来的单字一屏(「了」「啊」单独闪一下读不出意思):并回前一屏,可以略超一屏的宽。停顿、句读切开的短句照留
    merged: list[tuple[float, float, str]] = []
    for (a, b, said), wide in zip(out, by_width):
        if merged and wide and (_cells(said) < 2 or _cells(merged[-1][2]) < 2) and _cells(merged[-1][2]) + _cells(said) <= max_cells + 2:
            pa, _pb, ps = merged[-1]
            merged[-1] = (pa, b, _join_words([ps, said]))
        else:
            merged.append((a, b, said))
    out = merged
    # 一屏的时间:前一屏到下一屏开始为止(不闪烁),最后一屏到整句结束
    return [(a, (out[i + 1][0] if i + 1 < len(out) else max(b, end)), said) for i, (a, b, said) in enumerate(out)]


def _chunk_text(a: float, b: float, text: str, max_cells: float) -> list[tuple[float, float, str]]:
    """没有逐词时间的一句(外语句子的中文翻译)切成一屏一屏:先按句读断开,再按一屏的宽装;时间按每屏的字数分到 [a, b)。"""
    clauses = [c for c in re.split(r"(?<=[,，。！？!?、；;：:])", text.strip()) if c.strip()]
    pieces: list[str] = []
    for c in clauses:
        c = c.strip().rstrip(_PIECE_END) or c.strip()
        while _cells(c) > max_cells:
            cut, used = 0, 0.0
            for i, ch in enumerate(c):
                used += 1.0 if _CJK.match(ch) else 0.5
                if used > max_cells:
                    break
                cut = i + 1
            pieces.append(c[:cut])
            c = c[cut:].strip()
        if c:
            if pieces and _cells(pieces[-1]) + _cells(c) <= max_cells:
                pieces[-1] = _join_words([pieces[-1], c])
            else:
                pieces.append(c)
    if len(pieces) <= 1:
        return [(a, b, (pieces[0] if pieces else text).strip())]
    total = sum(max(_cells(x), 0.5) for x in pieces)
    out: list[tuple[float, float, str]] = []
    t = a
    for i, x in enumerate(pieces):
        u = b if i == len(pieces) - 1 else t + (b - a) * max(_cells(x), 0.5) / total
        out.append((round(t, 3), round(u, 3), x))
        t = u
    return out


def _voice_namer(path: str, phrases: Sequence[dict[str, Any]], resolve: FilmResolvers, self_by: str,
                 global_ref: float | None = None) -> Callable[[dict[str, Any]], str]:
    """每句是谁说的:拿相机的人离麦克风最近,声音最响。按说话人分开的转写(speaker):一段素材里最响的那个说话人是
    「本人」,其余「对方」;只有一个说话人就都是本人。``self_by == "level"``(转写没分说话人时):每句的响度离这段
    素材最响的一句 6 dB 以内算本人。响度量不出的句子算本人。"""
    said = [p for p in phrases if str(p.get("text") or "").strip()]

    def level(p: dict[str, Any]) -> float | None:
        a, b = float(p["start"]), float(p["end"])
        got = resolve.loudness(path, a, b) if b - a >= 0.4 else None
        return got[0] if got else None

    if self_by == "level":
        levels = {id(p): level(p) for p in said}
        top = max((v for v in levels.values() if v is not None), default=None)
        if top is not None and global_ref is not None:
            # 整片里拿相机的人的音量(各句响度的高分位):这段素材里全是对方在说时,最响的一句也比它小很多
            top = max(top, global_ref)

        def by_level(p: dict[str, Any]) -> str:
            mine = levels.get(id(p))
            return OTHER_VOICE if top is not None and mine is not None and mine < top - 6 else SELF_VOICE

        return by_level
    ids = {str(p.get("speaker") or "") for p in said}
    if len(ids) <= 1:
        return lambda p: SELF_VOICE
    loud: dict[str, float] = {}
    for sid in ids:
        longest = sorted((p for p in said if str(p.get("speaker") or "") == sid), key=lambda p: float(p["start"]) - float(p["end"]))[:3]
        vals = [v for v in (level(p) for p in longest) if v is not None]
        if vals:
            loud[sid] = sum(vals) / len(vals)
    me = max(loud, key=lambda k: loud[k]) if loud else None
    return lambda p: SELF_VOICE if me is None or str(p.get("speaker") or "") == me else OTHER_VOICE


def _lanes(clips: list[dict[str, Any]]) -> list[list[dict[str, Any]]]:
    """重叠的片段分到几条轨上(一条轨上的片段不能重叠)。"""
    lanes: list[list[dict[str, Any]]] = []
    ends: list[float] = []
    for c in sorted(clips, key=lambda c: c["at"]):
        length = c.get("_length") or (c["time"][1] - c["time"][0] if c.get("time") and len(c["time"]) == 2 else 0)
        for i, e in enumerate(ends):
            if e <= c["at"] + 1e-6:
                lanes[i].append(c)
                ends[i] = c["at"] + length
                break
        else:
            lanes.append([c])
            ends.append(c["at"] + length)
    return lanes


def _no_overlap(clips: list[dict[str, Any]], durations: dict[str, float]) -> list[dict[str, Any]]:
    """音效:同一时刻只留一声。"""
    out: list[dict[str, Any]] = []
    end = -1.0
    for c in clips:
        d = durations.get(c["_source"], 1.0)
        if c["at"] < end:
            continue
        c["_length"] = d
        out.append(c)
        end = c["at"] + d
    return out


def _tags_for(mood: str, spec: dict[str, Any]) -> list[str]:
    keywords: dict[str, list[str]] = spec.get("keywords", {})
    found: list[str] = []
    low = mood.lower()
    for key, tags in keywords.items():
        if key.lower() in low:
            found += [t for t in tags if t not in found]
    return found or list(spec.get("moods", []))


def music_segments(scene_spans: list[dict[str, Any]], spec: dict[str, Any]) -> list[dict[str, Any]]:
    """按场景的 music_cue 分出要配乐的段落,再合成章节:silence/stop 停;start/swell/fade_out 起或换情绪;没说就延续。
    相邻的段落情绪相近、或任一段短于 ``minSegment`` 秒,合成一段(一首曲子不会只放几秒就换)。"""
    raw: list[dict[str, Any]] = []
    current: dict[str, Any] | None = None
    for sp in scene_spans:
        cue = sp["scene"].get("music_cue") or {}
        action = str(cue.get("action") or "").lower()
        mood = str(cue.get("mood") or "")
        a, b = sp["startSec"], sp["startSec"] + sp["durationSec"]
        if action in ("silence", "stop"):
            current = None
            continue
        if action in ("start", "swell", "fade_out"):
            tags = _tags_for(mood, spec) if mood else (current["tags"] if current else list(spec.get("moods", [])))
            if current is None or tags != current["tags"]:
                current = {"start": a, "end": b, "tags": tags, "mood": mood}
                raw.append(current)
            else:
                current["end"] = b
            if action == "fade_out":
                current = None
            continue
        if current is not None:
            current["end"] = b
    least = float(spec.get("minSegment", 20))
    merged: list[dict[str, Any]] = []
    for seg in raw:
        prev = merged[-1] if merged else None
        touching = prev is not None and seg["start"] - prev["end"] < 0.5
        short = prev is not None and (seg["end"] - seg["start"] < least or prev["end"] - prev["start"] < least)
        if touching and (short or set(seg["tags"]) & set(prev["tags"])):
            prev["end"] = seg["end"]
            prev["moods"].append(seg["mood"])
        else:
            merged.append({**seg, "moods": [seg["mood"]]})
    return merged


def _music(segments: list[dict[str, Any]], shots: list[_Shot], spec: dict[str, Any],
           library: Sequence[LibraryTrack], audio: dict[str, Any], resolve: FilmResolvers) -> tuple[list[dict[str, Any]], list[str]]:
    """每个配乐段落选曲(情绪标签对得上、可商用授权优先、够长优先),不够长就交叉淡化接下一首;对白处闪避,金句处几乎静音。"""
    notes: list[str] = []
    avoid = set(spec.get("avoid", []))
    if not segments:
        return [], ["方案里没有要音乐的场景"]
    used: set[str] = set()
    clips: list[dict[str, Any]] = []
    bed = 1.0  # the track's own gain is its clip's volume (to the style's music loudness); the envelope is relative
    duck = _db(float(audio.get("duckDb", -10)))
    strike = _db(float(audio.get("strikeDb", -24)))
    attack = float(spec.get("attack", 0.12))
    release = float(spec.get("release", 0.7))
    fade_in, fade_out = (spec.get("fade") or [1.2, 2.0])[:2]
    cross = float(spec.get("crossfade", 1.5))
    talk = _merge([(s.at, s.at + s.length) for s in shots if s.audible])
    killers = _merge([(s.at, s.at + s.length) for s in shots if s.killer])
    non_commercial: list[str] = []
    n = 0
    for k, seg in enumerate(segments, start=1):
        length = seg["end"] - seg["start"]
        if length < 3:
            continue
        a = seg["start"]
        while a < seg["end"] - 1:
            need = seg["end"] - a
            pool = [t for t in library if t.duration >= 20 and not (set(t.tags) & avoid) and t.id not in used]
            scored = sorted(pool, key=lambda t: (-len(set(t.tags) & set(seg["tags"])), "NC" in t.license, -(t.duration >= need), t.id))
            if not scored:
                notes.append(f"配乐第 {k} 段:曲库里没有可用的曲子了")
                break
            track = scored[0]
            if not set(track.tags) & set(seg["tags"]):
                notes.append(f"配乐第 {k} 段({'、'.join(m for m in seg['moods'] if m) or '无情绪'}):曲库里没有对得上情绪的曲子,用了《{track.title}》")
            used.add(track.id)
            play = min(need, track.duration)
            n += 1
            last = play >= need - 1e-6
            points = _duck_points(a, play, bed, duck, strike, attack, release, talk, killers)
            level = resolve.loudness(track.path, 0, min(track.duration, 120))
            base = _gain_to(level, float(audio.get("musicLufs", -24)), audio) if level else 0.3
            clips.append({
                "src": f"assets/audio/music/{_safe_name(Path(track.path).name)}", "id": f"music-{n}", "at": _r(a), "time": [0, _r(play)],
                "volume": base,
                "overrides": [{"fade": [float(fade_in) if a == seg["start"] else cross, float(fade_out) if last else cross]}],
                "attrs": {"data-adudir-volume-envelope": json.dumps({"v": 1, "points": points}, separators=(",", ":")),
                          "data-adudir-scene": f"music-{k}", "title": f"{track.title}({track.license})" if track.license else track.title},
                "_source": track.path, "_length": play,
            })
            if "NC" in track.license:
                non_commercial.append(track.title)
            if last:
                break
            a = a + play - cross
    if non_commercial:
        notes.append(f"配乐用了非商用授权(CC BY-NC)的曲子:{'、'.join(non_commercial)};要商用发布请换曲")
    return clips, notes


def _overlay_at(ov: dict[str, Any], sp: dict[str, Any], shots: Sequence[_Shot], sources: dict[str, Any],
                clips_by_id: dict[str, Any]) -> float:
    """上屏字出现在片子的哪一秒:专家给了素材里的时刻(``source`` + ``source_time``,比如那个词开口的时间)就按那一刻落在
    片子上的位置(删停顿、卡拍以后也跟得上),否则按场景开头加 ``start_in_scene_s``。"""
    src_id, st = ov.get("source"), ov.get("source_time")
    if src_id and st is not None:
        src: dict[str, Any] = _section(sources.get(src_id)) or _section(clips_by_id.get(src_id)) or {}
        path = src.get("path")
        t = float(st)
        if path:
            ordered = sorted(shots, key=lambda x: (x.scene != sp["id"], x.at))
            for x in ordered:
                if x.path == path and x.t_in - 1e-3 <= t < x.t_out:
                    return x.at + (t - x.t_in)
    return float(sp["startSec"]) + float(ov.get("start_in_scene_s") or 0)


def _film_talk(shots: Sequence[_Shot], phrases_by_path: dict[str, list[dict[str, Any]]]) -> list[tuple[float, float]]:
    """片子上有人说话的时间段(听得见的镜头里,词落在片子上的位置)。"""
    out: list[tuple[float, float]] = []
    for x in shots:
        if not x.audible or x.still:
            continue
        for a, b in _units(phrases_by_path.get(x.path, []), x.t_in, x.t_out):
            lo, hi = max(a, x.t_in), min(b, x.t_out)
            if hi > lo:
                out.append((x.at + lo - x.t_in, x.at + hi - x.t_in))
    return _merge(out, gap=0.05)


def _score_music(arr: rh.Arrangement, shots: Sequence[_Shot], score: dict[str, Any], spec: dict[str, Any],
                 audio: dict[str, Any], resolve: FilmResolvers, talk: list[tuple[float, float]], end_fade: float) -> list[dict[str, Any]]:
    """按节奏谱铺好的配乐片段:片段音量拉到台前响度,包络里按段落降到垫底电平、说话时再压、金句处几乎静音;
    片段上带整首曲子的拍点(``data-adudir-beats``,文件秒),剪辑页里还能接着卡点。"""
    levels = {k: float(v) for k, v in (score.get("levels") or {"front": -17, "bed": -27}).items()}
    front = levels.get("front", -17.0)
    duck = {k: float(v) for k, v in (score.get("duckDb") or {"front": -5, "bed": -9}).items()}
    strike = float(audio.get("strikeDb", -14))
    attack, release = float(spec.get("attack", 0.08)), float(spec.get("release", 0.4))
    killers = _merge([(x.at, x.at + x.length) for x in shots if x.killer])
    clips: list[dict[str, Any]] = []
    gains: dict[str, float] = {}
    for n, p in enumerate(arr.pieces, start=1):
        # 响度按这段实际放的部分测(从入点放的高潮比整首开头的前奏响,按开头测会把音量开太大)
        key = f"{p.path}@{round(p.file_in, 1)}"
        if key not in gains:
            level = resolve.loudness(p.path, p.file_in, min(p.file_out, p.file_in + 120))
            gains[key] = _gain_to(level, front, audio) if level else 0.3
        gains[p.path] = gains[key]
        last = n == len(arr.pieces)
        env = rh.music_envelope(p, arr.sections, levels, front, talk, killers, duck, strike, attack, release)
        clips.append({
            "src": f"assets/audio/music/{_safe_name(Path(p.path).name)}", "id": f"music-{n}", "at": _r(p.at),
            "time": [_r(p.file_in), _r(p.file_out)], "volume": gains[p.path],
            "overrides": [{"fade": [p.fade_in, max(end_fade, 0.3) if last else p.fade_out]}],
            "attrs": {
                "data-adudir-volume-envelope": json.dumps({"v": 1, "points": env}, separators=(",", ":")),
                "data-adudir-scene": f"music-{p.role}", "data-adudir-role": "bgm",
                "data-adudir-beats": " ".join(str(round(b, 3)) for b in p.track.beats[:4000]),
                "data-adudir-bpm": f"{round(p.track.bpm, 1)} {round(min(1.0, max(0.0, 0.5 + p.track.confidence / 4)), 2)}",
                "title": f"{p.track.title}({p.track.license})" if p.track.license else p.track.title,
            },
            "_source": p.path, "_length": p.length,
        })
    return clips


def _db(db: float) -> float:
    return round(10 ** (db / 20), 4)


def _gain_to(level: tuple[float, float], target: float, audio: dict[str, Any]) -> float:
    """把一段声音拉到 target LUFS 的线性增益:提升不超过 maxBoostDb,真峰值不超过 peakDbtp。"""
    lufs, peak = level
    want = target - lufs
    want = min(want, float(audio.get("maxBoostDb", 18)), float(audio.get("peakDbtp", -1.5)) - peak)
    return round(10 ** (max(want, -30) / 20), 4)


def _clip_gain(resolve: FilmResolvers, path: str, start: float, end: float, audio: dict[str, Any], kind: str) -> float | None:
    """一段素材原声的增益:对白拉到 dialogueLufs,空镜的环境声压到 ambientLufs(太安静的就静音)。"""
    level = resolve.loudness(path, start, end)
    if level is None or level[0] <= -60:
        return 0.0 if kind == "ambient" else None
    if kind == "ambient":
        if not audio.get("ambient", True):
            return 0.0
        return min(_gain_to(level, float(audio.get("ambientLufs", -32)), audio), _db(6))
    return _gain_to(level, float(audio.get("dialogueLufs", -16)), audio)


def _sound_gain(resolve: FilmResolvers, snd: LibrarySound, audio: dict[str, Any], relative: float) -> float:
    level = resolve.loudness(snd.path, 0, snd.duration)
    base = _gain_to(level, float(audio.get("sfxLufs", -22)), audio) if level and level[0] > -60 else 0.4
    return round(base * relative, 4)


def _merge(spans: list[tuple[float, float]], gap: float = 0.35) -> list[tuple[float, float]]:
    out: list[tuple[float, float]] = []
    for a, b in sorted(spans):
        if out and a <= out[-1][1] + gap:
            out[-1] = (out[-1][0], max(out[-1][1], b))
        else:
            out.append((a, b))
    return out


def _duck_points(at: float, length: float, bed: float, duck: float, strike: float, attack: float, release: float,
                 talk: list[tuple[float, float]], killers: list[tuple[float, float]]) -> list[list[float]]:
    """音乐片段的音量包络(片段源时间秒 → 0–1):平时 bed,有人说话时压到 duck,金句压到 strike;进出各有斜坡。"""
    def gain_at(t: float) -> float:
        g = bed
        for a, b in talk:
            if a - attack <= t <= b + release:
                if t < a:
                    g = min(g, bed + (duck - bed) * (t - (a - attack)) / attack)
                elif t > b:
                    g = min(g, duck + (bed - duck) * (t - b) / release)
                else:
                    g = min(g, duck)
        for a, b in killers:
            if a - attack <= t <= b + release:
                g = min(g, strike if a <= t <= b else max(strike, g * 0.5))
        return max(0.0, min(1.0, g))

    marks = {0.0, length}
    for a, b in talk + killers:
        for x in (a - attack, a, b, b + release):
            local = x - at
            if 0 < local < length:
                marks.add(local)
    pts = [[_r(m), round(gain_at(at + m), 4)] for m in sorted(marks)]
    # 相同增益的连续点去掉中间的
    slim: list[list[float]] = []
    for p in pts:
        if len(slim) >= 2 and slim[-1][1] == p[1] and slim[-2][1] == p[1]:
            slim[-1] = p
        else:
            slim.append(p)
    if len(slim) < 2:
        slim = [[0.0, bed], [_r(max(length, 0.01)), bed]]
    return slim[:512]


# ── 本机曲库与音效库(只读) ────────────────────────────────────────────────


class LocalLibraries:
    """读 App 数据目录里已缓存的配乐 / 音效(catalog.json + 文件);只读,不联网、不入库。"""

    def __init__(self, app_data: Path, probe: Callable[[str], float | None] | None = None) -> None:
        self._app = app_data
        self._probe = probe

    def source_duration(self, path: str) -> float | None:
        return self._probe(path) if self._probe else None

    def loudness(self, path: str, start: float, end: float) -> tuple[float, float] | None:
        return ffmpeg_loudness(path, start, end)

    def music(self) -> list[LibraryTrack]:
        root = self._app / "bgm-library"
        out: list[LibraryTrack] = []
        try:
            entries = json.loads((root / "catalog.json").read_text(encoding="utf-8")).get("entries", [])
        except (OSError, ValueError):
            return out
        for e in entries:
            f = root / str(e.get("filename") or "")
            if f.is_file() and float(e.get("duration_sec") or 0) > 0:
                out.append(LibraryTrack(id=str(e["id"]), path=str(f), title=str(e.get("title") or e["id"]),
                                        duration=float(e["duration_sec"]), tags=tuple(e.get("mood_tags") or []), license=str(e.get("license") or "")))
        return out

    def sounds(self) -> list[LibrarySound]:
        root = self._app / "sfx-library"
        out: list[LibrarySound] = []
        try:
            entries = json.loads((root / "catalog.json").read_text(encoding="utf-8")).get("entries", [])
        except (OSError, ValueError):
            return out
        for e in entries:
            f = root / str(e.get("filename") or "")
            if f.is_file() and float(e.get("duration_sec") or 0) > 0:
                out.append(LibrarySound(id=str(e["id"]), path=str(f), title=str(e.get("title") or e["id"]),
                                        duration=float(e["duration_sec"]), category=str(e.get("category") or "")))
        return out


def ffprobe_duration(path: str) -> float | None:
    import subprocess

    try:
        r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path],
                           capture_output=True, text=True, timeout=20, check=False)
        v = float(r.stdout.strip())
        return v if math.isfinite(v) and v > 0 else None
    except (OSError, ValueError, subprocess.SubprocessError):
        return None


def ffmpeg_loudness(path: str, start: float, end: float) -> tuple[float, float] | None:
    """EBU R128 综合响度与真峰值(ffmpeg ebur128);太短(<0.4 秒)或没有声音时 None。"""
    import subprocess

    if end - start < 0.4:
        return None
    try:
        r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-ss", f"{start:.3f}", "-t", f"{end - start:.3f}", "-i", path, "-vn",
                            "-af", "ebur128=peak=true:framelog=quiet", "-f", "null", "-"], capture_output=True, text=True, timeout=120, check=False)
    except (OSError, subprocess.SubprocessError):
        return None
    tail = r.stderr[r.stderr.rfind("Summary:"):] if "Summary:" in r.stderr else ""
    m_i = re.search(r"I:\s+(-?[\d.]+|-inf) LUFS", tail)
    m_p = re.search(r"True peak:\s+Peak:\s+(-?[\d.]+|-inf) dBFS", tail)
    if not m_i or m_i.group(1) == "-inf":
        return None
    peak = float(m_p.group(1)) if m_p and m_p.group(1) != "-inf" else -1.0
    return float(m_i.group(1)), peak
