"""节奏编译:风格模板自带的固定配乐(拍点网格) + 节奏谱(每一段怎么剪) → 剪辑点落在拍上。

参考片实测(驴驴《先说承诺的人总是先离开》,2026-11-07):配乐铺满 93% 的时长、比人声低约 13 dB,约 4 首各撑一大段;
开场段 94% 的剪辑点落在拍上(随机 18%),对白段「换镜头」的剪辑点 52–66% 落拍(按半拍 66–82%,随机 14–16%),
删停顿的小跳切跟着话走、不卡拍。所以节奏分两级:

- 卡点段(``cut: "beat"``,开场 / 高能 / 结尾):每个镜头的时长取整到 n 拍,第一刀在拍上。
- 对白段(``cut: "speech"``):停顿照删(跳切跟话);**换镜头**的剪辑点在「上一句最后一个字之后 ~ 下一句第一个字
  之前」的空隙里挪到最近的拍点上(强拍优先),最多挪半拍,挪不到就不动——绝不切进字里。

大模型(专家)只写意图层方案(哪段素材进哪一段、哪句是金句、哪个词砸大字),时间由这里确定地算出来。
纯函数:读文件只在 ``load_music_set``;其余输入都由编译器传进来,测试可构造。
"""

from __future__ import annotations

import bisect
import json
import math
from collections.abc import Callable, Sequence
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Protocol, cast

DOWN, BEAT, HALF = 2, 1, 0


def _obj(v: Any) -> dict[str, Any]:
    return cast("dict[str, Any]", v) if isinstance(v, dict) else {}


def _arr(v: Any) -> list[Any]:
    return cast("list[Any]", v) if isinstance(v, list) else []
SECTION_KINDS = ("hook", "story", "rally", "ending")


# ── 模板配乐 ─────────────────────────────────────────────────────────────


@dataclass(frozen=True)
class MusicTrack:
    """模板自带的一首配乐:曲库 id + 做模板时算好、人工校过的拍点网格(文件秒)。"""

    role: str
    id: str
    title: str
    license: str
    duration: float
    bpm: float
    confidence: float
    beats: tuple[float, ...]
    downbeats: tuple[float, ...]
    entry: float
    loop: tuple[float, float] | None
    file: str = ""  # 模板文件夹里自带的音乐文件(相对路径);空 = 曲库里的曲子(按 id 下载)


def load_music_set(style_root: Path) -> dict[str, MusicTrack]:
    """``<风格>/music.json``:角色 → 配乐。没有这份文件就是空的(风格不卡拍)。"""
    f = style_root / "music.json"
    try:
        raw = json.loads(f.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    out: dict[str, MusicTrack] = {}
    for item in _arr(_obj(raw).get("tracks")):
        t = _obj(item)
        try:
            loop = _arr(t.get("loop"))
            out[str(t["role"])] = MusicTrack(
                role=str(t["role"]), id=str(t["id"]), title=str(t.get("title") or t["id"]), license=str(t.get("license") or ""),
                duration=float(t["duration"]), bpm=float(t["bpm"]), confidence=float(t.get("confidence") or 0),
                beats=tuple(float(x) for x in _arr(t.get("beats"))), downbeats=tuple(float(x) for x in _arr(t.get("downbeats"))),
                entry=float(t.get("entry") or 0), loop=(float(loop[0]), float(loop[1])) if len(loop) == 2 else None,
                file=str(t.get("file") or ""),
            )
        except (KeyError, TypeError, ValueError):
            continue
    return out


def song_music_set(path: str, title: str, grid: dict[str, Any]) -> dict[str, MusicTrack]:
    """用户自己的一首歌当整片配乐:只有一个角色 ``song``(节奏谱的每一段都用它,换段落不换歌、不从头放)。"""
    loop = _arr(grid.get("loop"))
    return {"song": MusicTrack(
        role="song", id="user-song", title=title, license="自带", duration=float(grid.get("duration") or 0), bpm=float(grid.get("bpm") or 0),
        confidence=float(grid.get("confidence") or 0), beats=tuple(float(x) for x in _arr(grid.get("beats"))),
        downbeats=tuple(float(x) for x in _arr(grid.get("downbeats"))), entry=float(grid.get("entry") or 0),
        loop=(float(loop[0]), float(loop[1])) if len(loop) == 2 else None, file=path)}


@dataclass
class MusicPiece:
    """片子上的一段配乐:曲子文件的 [file_in, file_out) 放在片子 ``at`` 秒。"""

    role: str
    track: MusicTrack
    path: str
    at: float
    file_in: float
    file_out: float
    fade_in: float = 0.02
    fade_out: float = 0.15

    @property
    def length(self) -> float:
        return self.file_out - self.file_in


class Grid:
    """片子时间上的拍点:(秒, 类别) 按时间排序;类别 DOWN 强拍 / BEAT 拍 / HALF 半拍。"""

    def __init__(self) -> None:
        self._t: list[float] = []
        self._k: list[int] = []

    def __len__(self) -> int:
        return len(self._t)

    def drop_from(self, t: float) -> None:
        i = bisect.bisect_left(self._t, t - 1e-6)
        del self._t[i:], self._k[i:]

    def add_piece(self, p: MusicPiece) -> None:
        down = set(round(d, 3) for d in p.track.downbeats)
        beats = [b for b in p.track.beats if p.file_in - 1e-6 <= b < p.file_out]
        pts: list[tuple[float, int]] = []
        for i, b in enumerate(beats):
            pts.append((p.at + b - p.file_in, DOWN if round(b, 3) in down else BEAT))
            if i + 1 < len(beats):
                pts.append((p.at + (b + beats[i + 1]) / 2 - p.file_in, HALF))
        for t, k in sorted(pts):
            if self._t and t <= self._t[-1] + 1e-4:
                continue
            self._t.append(t)
            self._k.append(k)

    def points(self, lo: float, hi: float, least: int = HALF) -> list[tuple[float, int]]:
        i, j = bisect.bisect_left(self._t, lo - 1e-9), bisect.bisect_right(self._t, hi + 1e-9)
        return [(self._t[x], self._k[x]) for x in range(i, j) if self._k[x] >= least]

    def beat_len(self, t: float) -> float:
        """t 附近一拍多长(没有拍点时按 100 BPM)。"""
        near = self.points(t - 4, t + 4, BEAT)
        if len(near) >= 2:
            gaps = sorted(b[0] - a[0] for a, b in zip(near, near[1:]))
            return gaps[len(gaps) // 2]
        return 0.6

    def beats_after(self, t: float, n: int) -> list[float]:
        """t 之后(不含 t 本身附近 30 ms)的 n 个拍点(不含半拍)。"""
        out: list[float] = []
        i = bisect.bisect_right(self._t, t + 0.03)
        while i < len(self._t) and len(out) < n:
            if self._k[i] >= BEAT:
                out.append(self._t[i])
            i += 1
        return out

    def nearest(self, t: float, within: float, least: int = BEAT) -> float | None:
        pts = self.points(t - within, t + within, least)
        return min(pts, key=lambda p: abs(p[0] - t))[0] if pts else None

    def distance(self, t: float, least: int = BEAT) -> float:
        pts = self.points(t - 2, t + 2, least)
        return min((abs(p[0] - t) for p in pts), default=math.inf)


# ── 排片:按节奏谱改镜头时长、铺配乐 ───────────────────────────────────────


class ShotLike(Protocol):
    id: str
    scene: str
    path: str
    at: float
    length: float
    t_in: float
    t_out: float
    audible: bool
    still: bool
    role: str


@dataclass
class Section:
    kind: str
    start: float
    end: float
    music: str | None
    level: str
    scenes: list[str] = field(default_factory=list[str])


@dataclass
class Arrangement:
    pieces: list[MusicPiece]
    grid: Grid
    sections: list[Section]
    scene_cuts: list[float]  # 换镜头的剪辑点(片子秒)
    beat_cuts: list[float]  # 卡点段里的剪辑点
    notes: list[str]


def section_kind(scene: dict[str, Any]) -> str:
    """方案里一场属于节奏谱的哪一段:专家写的 ``section`` 优先,否则按场景类型。"""
    s = str(scene.get("section") or "").strip().lower()
    if s in SECTION_KINDS:
        return s
    t = str(scene.get("type") or "").lower()
    if t == "cold_open":
        return "hook"
    if t in ("outro", "ending"):
        return "ending"
    if t in ("montage", "rally"):
        return "rally"
    return "story"


def _lay(track: MusicTrack, path: str, at: float, horizon: float, start_file: float | None = None) -> list[MusicPiece]:
    """从入点(强拍)起把一首曲子铺到 ``horizon``:曲子不够长就在循环区间的两个强拍处接回去。"""
    pieces: list[MusicPiece] = []
    file_in = track.entry if start_file is None else start_file
    t = at
    loop = track.loop
    tail = loop[1] if loop else track.duration
    while t < horizon - 1e-6:
        file_out = min(track.duration, file_in + (horizon - t))
        if loop and t + (tail - file_in) < horizon and tail > file_in + 1:
            file_out = tail
        pieces.append(MusicPiece(role=track.role, track=track, path=path, at=t, file_in=file_in, file_out=file_out))
        t += file_out - file_in
        if not loop or file_out < tail - 1e-6 or tail - loop[0] < 1:
            break
        file_in = loop[0]
    return pieces


def _word_spans(words: Sequence[tuple[float, float]], a: float, b: float) -> list[tuple[float, float]]:
    i = bisect.bisect_left([w[1] for w in words], a)
    out: list[tuple[float, float]] = []
    for w in words[i:]:
        if w[0] >= b:
            break
        out.append(w)
    return out


def _out_window(shot: ShotLike, words: Sequence[tuple[float, float]], dur: float | None, beat: float) -> tuple[float, float] | None:
    """这个镜头的出点能往前收多少(≥0)、往后放多少(≥0):不切进字里,字后至少留 80 ms,下一句的字前留 60 ms。
    出点正好压在一个字中间(方案切的)就不动。"""
    least = 0.5
    if shot.still:
        return (max(0.0, shot.length - least), beat)
    room = (dur - shot.t_out) if dur else 0.0
    if not shot.audible or not words:
        return (max(0.0, shot.length - least), max(0.0, min(room, beat)))
    inside = _word_spans(words, shot.t_in, shot.t_out)
    cut = next((w for w in inside if w[0] < shot.t_out < w[1]), None)
    if cut is not None:
        if (cut[0] + cut[1]) / 2 >= shot.t_out:
            # 切进的是下一句的第一个字(大半在出点之后):往前收到它开口之前(第二个值为负 = 至少收这么多)
            # 两句话首尾紧挨着时,留白不超过两字间隙的一半(剪辑点落在缝的正中)
            prev_end = max((w[1] for w in inside if w[1] <= cut[0] + 1e-6), default=shot.t_in)
            gap = max(0.0, cut[0] - prev_end)
            need = shot.t_out - (cut[0] - min(0.02, gap / 2))
            trim = min(shot.t_out - (prev_end + min(0.08, gap / 2)), shot.length - least)
            return (trim, -need) if trim >= need - 1e-6 else None
        # 这个字大半已经说了:至少推到它说完(第一个值为负 = 至少推这么多),推不出去就不动
        nxt = next((w[0] for w in words if w[0] >= cut[1] - 1e-6), None)
        gap = (nxt - cut[1]) if nxt is not None else 0.12
        need = cut[1] + min(0.06, gap / 2) - shot.t_out
        ext = room if nxt is None else min(room, nxt - min(0.06, gap / 2) - shot.t_out)
        return (-need, ext) if ext >= need - 1e-6 else None
    last_end = max((w[1] for w in inside if w[1] <= shot.t_out + 1e-6), default=shot.t_in)
    trim = max(0.0, min(shot.t_out - (last_end + 0.08), shot.length - least))
    nxt = next((w[0] for w in words if w[0] >= shot.t_out - 1e-6), None)
    ext = room if nxt is None else min(room, nxt - 0.06 - shot.t_out)
    return (trim, max(0.0, ext))


def _head_window(shot: ShotLike, words: Sequence[tuple[float, float]]) -> tuple[float, float]:
    """这个镜头的入点能往后收多少、往前放多少(都 ≥0),用来把它的出点在片子上挪到拍上:片子上它从哪开始不变,
    头上多一点或少一点静音,结尾就跟着前后挪。不切进字里:收不过第一个字前 80 ms,放不过前一个字后 60 ms。"""
    if shot.still or not shot.audible or not words:
        return (0.0, 0.0)
    inside = _word_spans(words, shot.t_in, shot.t_out)
    if any(w[0] < shot.t_in < w[1] for w in inside):
        return (0.0, 0.0)
    first = min((w[0] for w in inside if w[0] >= shot.t_in - 1e-6), default=None)
    trim = max(0.0, first - 0.08 - shot.t_in) if first is not None else 0.0
    prev = max((w[1] for w in words if w[1] <= shot.t_in + 1e-6), default=0.0)
    ext = max(0.0, shot.t_in - (prev + 0.06 if prev > 0 else 0.0))
    return (min(trim, max(0.0, shot.length - 0.5)), ext)


def arrange(
    shots: list[Any],
    scenes: Sequence[dict[str, Any]],
    score: dict[str, Any],
    music: dict[str, MusicTrack],
    track_path: Callable[[MusicTrack], str | None],
    words_by_path: dict[str, list[tuple[float, float]]],
    duration_of: Callable[[str], float | None],
) -> Arrangement | None:
    """按节奏谱重排镜头(就地改 ``at / t_in / t_out / length``)并铺配乐。模板配乐一首都不在本机时返回 None(照旧按情绪选曲)。"""
    available = {role: t for role, t in music.items() if track_path(t)}
    notes: list[str] = []
    if not available:
        return None
    missing = sorted(set(music) - set(available))
    if missing:
        notes.append(f"模板配乐 {'、'.join(missing)} 不在本机,这几段改用其它模板配乐")
    secs: dict[str, dict[str, Any]] = {str(k): _obj(v) for k, v in _obj(score.get("sections")).items() if isinstance(v, dict)}
    story = _obj(score.get("story"))
    story_music = [str(m) for m in _arr(story.get("music")) if isinstance(m, str)] or list(available)[:1]
    chapter_s = float(story.get("chapterSeconds") or 60)
    snap = _obj(score.get("snap"))
    max_move = float(snap.get("maxMoveBeats", 0.5))
    # 落点偏好:强拍 > 拍 > 半拍(代价 = 挪动的拍数 − 偏好;半拍只在够不着整拍时用)
    bonus = {DOWN: float(snap.get("downbeatBonus", 0.4)), BEAT: float(snap.get("beatBonus", 0.3)), HALF: 0.0}
    least = HALF if snap.get("half", True) else BEAT

    def pick(role: str | None) -> str | None:
        if role and role in available:
            return role
        if role is None:
            return None
        return next(iter(available))

    kind_of = {str(sc.get("id")): section_kind(sc) for sc in scenes}
    chapter_of = {str(sc.get("id")): sc.get("chapter") for sc in scenes}
    grid = Grid()
    pieces: list[MusicPiece] = []
    sections: list[Section] = []
    scene_cuts: list[float] = []
    beat_cuts: list[float] = []
    cur_role: str | None = None
    story_n = -1
    chapter_start = 0.0
    last_chapter_key: Any = None
    cursor = 0.0
    horizon_pad = 1800.0

    def start_music(role: str | None, at: float) -> None:
        nonlocal cur_role
        # 上一首在换曲的剪辑点收掉(带一点淡出)
        for p in pieces:
            if p.at < at < p.at + p.length:
                p.file_out = p.file_in + (at - p.at) + p.fade_out
        pieces[:] = [p for p in pieces if p.at < at - 1e-6]
        grid.drop_from(at)
        cur_role = role
        if role is None:
            return
        track = available[role]
        path = track_path(track) or ""
        laid = _lay(track, path, at, at + horizon_pad)
        for p in laid:
            pieces.append(p)
            grid.add_piece(p)

    prev_scene: str | None = None
    keys: list[tuple[str, str | None, int]] = []
    run_start = 0  # 上一个换镜头剪辑点之后的第一个镜头
    jump_slack = float(snap.get("jumpSlackSec", 0.12))
    for i, s in enumerate(shots):
        kind = kind_of.get(s.scene, "story")
        spec = secs.get(kind) or secs.get("story") or {}
        new_scene = s.scene != prev_scene
        if kind == "story":
            ch = chapter_of.get(s.scene)
            if not sections or sections[-1].kind != "story":
                story_n += 1
                chapter_start = cursor
            elif new_scene and ((ch is not None and ch != last_chapter_key) or (ch is None and cursor - chapter_start >= chapter_s)):
                story_n += 1
                chapter_start = cursor
            last_chapter_key = ch
            role = pick(story_music[min(story_n, len(story_music) - 1)]) if story_music else None
        else:
            role = pick(spec.get("music")) if spec.get("music") else cur_role
        level = str(spec.get("level") or ("bed" if kind == "story" else "front"))
        key = (kind, role, story_n if kind == "story" else -1)
        if not sections or keys[-1] != key:
            if role != cur_role or (role is not None and not pieces):
                start_music(role, cursor)
            sections.append(Section(kind=kind, start=cursor, end=cursor, music=role, level=level, scenes=[s.scene]))
            keys.append(key)
        elif new_scene:
            sections[-1].scenes.append(s.scene)
        prev_scene = s.scene
        s.at = cursor
        beat = grid.beat_len(cursor)
        if str(spec.get("cut") or "speech") == "beat" and len(grid):
            lo_k, hi_k = (spec.get("beats") or [1, 2])[:2]
            k = int(max(int(lo_k), min(int(hi_k), round(s.length / beat))))
            dur = None if s.still else duration_of(s.path)
            while k >= 1:
                ends = grid.beats_after(cursor, k)
                if len(ends) < k:
                    break
                new_len = ends[-1] - cursor
                if s.still or dur is None or new_len <= dur:
                    break
                k -= 1
            ends = grid.beats_after(cursor, max(k, 1))
            if ends and k >= 1:
                new_len = ends[-1] - cursor
                if not s.still:
                    mid = (s.t_in + s.t_out) / 2
                    t_in = max(0.0, mid - new_len / 2)
                    if dur is not None and t_in + new_len > dur:
                        t_in = max(0.0, dur - new_len)
                    s.t_in = round(t_in, 3)
                    s.t_out = round(t_in + new_len, 3)
                else:
                    s.t_out = round(s.t_in + new_len, 3)
                s.length = new_len
                beat_cuts.append(cursor + new_len)
                run_start = i + 1
        else:
            nxt = shots[i + 1] if i + 1 < len(shots) else None
            if nxt is not None and (nxt.path != s.path or nxt.scene != s.scene) and len(grid):
                end = cursor + s.length
                words = words_by_path.get(s.path, [])
                win = _out_window(s, words, duration_of(s.path), beat)
                if win is not None:
                    trim_t, ext_t = win
                    trim_h, ext_h = _head_window(s, words)
                    # 同一段对话里前面那几处删停顿的跳切:每处多留 / 少留一点静音(≤ slack 秒,不碰字),攒起来帮这个
                    # 换镜头的剪辑点够到拍上(画面声音不拆开,只动跳切处的静音)
                    run = [j for j in range(run_start, i) if shots[j].path == s.path and shots[j].scene == s.scene
                           and shots[j].audible and not shots[j].still]
                    slack: list[tuple[int, float, float]] = []
                    for j in run:
                        w = _out_window(shots[j], words, duration_of(shots[j].path), beat)
                        if w is not None and w[0] >= 0:
                            slack.append((j, min(jump_slack, w[0]), min(jump_slack, w[1])))
                    reach = max_move * beat
                    lo = end - min(trim_t + trim_h + sum(x[1] for x in slack), reach)
                    hi = end + min(ext_t + ext_h + sum(x[2] for x in slack), reach)
                    cands = grid.points(lo, hi, least)
                    forced = trim_t < 0 or ext_t < 0  # 出点切在字中间:不管够不够得着拍,先把字让出来
                    if cands or forced:
                        delta = (min(cands, key=lambda p: abs(p[0] - end) / beat - bonus[p[1]])[0] - end) if cands \
                            else (-trim_t if trim_t < 0 else ext_t)
                        # 先动结尾,再动开头(头上多留 / 少留一点静音),还不够才动前面的跳切
                        # 结尾在 [-trim_t, ext_t] 里:平常 -trim_t ≤ 0 ≤ ext_t;切在字中间时其中一头越过 0(必须推 / 收这么多)
                        tail = max(-trim_t, min(ext_t, delta))
                        rest = delta - tail
                        head = max(-trim_h, min(ext_h, rest))
                        rest -= head
                        s.t_out = round(s.t_out + tail, 3)
                        s.t_in = round(s.t_in - head, 3)
                        s.length = s.t_out - s.t_in if not s.still else s.length + tail + head
                        if abs(rest) > 1e-4 and slack:
                            for j, trim_j, ext_j in reversed(slack):
                                step = max(-trim_j, min(ext_j, rest))
                                if step:
                                    shots[j].t_out = round(shots[j].t_out + step, 3)
                                    shots[j].length = shots[j].t_out - shots[j].t_in
                                    rest -= step
                                if abs(rest) <= 1e-4:
                                    break
                            for j in range(run[0] + 1, i + 1):
                                shots[j].at = shots[j - 1].at + shots[j - 1].length
                            cursor = s.at
                scene_cuts.append(cursor + s.length)
                run_start = i + 1
        cursor += s.length
        sections[-1].end = cursor
    total = cursor
    # 片尾:配乐收在片子末尾
    for p in pieces:
        if p.at + p.length > total:
            p.file_out = p.file_in + max(0.0, total - p.at)
    pieces[:] = [p for p in pieces if p.length > 0.05]
    return Arrangement(pieces=pieces, grid=grid, sections=sections, scene_cuts=scene_cuts, beat_cuts=beat_cuts, notes=notes)


# ── 音量包络:段落决定配乐在台前还是垫底,说话时再压 ────────────────────────


def music_envelope(piece: MusicPiece, sections: Sequence[Section], levels: dict[str, float], front_lufs: float,
                   talk: Sequence[tuple[float, float]], killers: Sequence[tuple[float, float]],
                   duck_db: dict[str, float], strike_db: float, attack: float, release: float) -> list[list[float]]:
    """配乐片段的音量包络(素材文件秒 → 0–1,相对片段音量;片段音量 = 台前响度):段落电平 × 说话时闪避 × 金句处几乎静音。"""

    def db(x: float) -> float:
        return 10 ** (x / 20)

    def level_at(t: float) -> tuple[float, str]:
        for sec in sections:
            if sec.start - 1e-6 <= t < sec.end + 1e-6:
                return db(levels.get(sec.level, front_lufs) - front_lufs), sec.level
        return db(levels.get("bed", front_lufs) - front_lufs), "bed"

    def gain_at(t: float) -> float:
        base, lvl = level_at(t)
        duck = db(duck_db.get(lvl, -9.0))
        g = base
        for a, b in talk:
            if a - attack <= t <= b + release:
                if t < a:
                    f = 1 + (duck - 1) * (t - (a - attack)) / attack
                elif t > b:
                    f = duck + (1 - duck) * (t - b) / release
                else:
                    f = duck
                g = min(g, base * f)
        for a, b in killers:
            if a <= t <= b:
                g = min(g, base * db(strike_db))
        return max(0.0, min(1.0, g))

    marks = {0.0, piece.length}
    edges = [x for sec in sections for x in (sec.start, sec.end)]
    for x in edges:
        for y in (x - 0.05, x):
            if 0 < y - piece.at < piece.length:
                marks.add(y - piece.at)
    for a, b in list(talk) + list(killers):
        for x in (a - attack, a, b, b + release):
            if 0 < x - piece.at < piece.length:
                marks.add(x - piece.at)
    # 引擎按「素材文件里的秒数」读包络(adudir-volume-envelope.mjs:t*speed+from):片段内的 m 秒是文件的 file_in+m 秒
    # 节点时间要严格递增(引擎 checkVolumeEnvelope 拒收整条):台词边与段落边只差浮点误差时,取整到毫秒会撞到同一刻 → 并成一个、取较低增益
    pts: list[list[float]] = []
    for m in sorted(marks):
        p = [round(piece.file_in + m, 3), round(gain_at(piece.at + m), 4)]
        if pts and p[0] <= pts[-1][0]:
            pts[-1][1] = min(pts[-1][1], p[1])
        else:
            pts.append(p)
    slim: list[list[float]] = []
    for p in pts:
        if len(slim) >= 2 and slim[-1][1] == p[1] and slim[-2][1] == p[1]:
            slim[-1] = p
        else:
            slim.append(p)
    return slim[:512]


# ── 节奏体检 ─────────────────────────────────────────────────────────────


def _union(spans: Sequence[tuple[float, float]]) -> float:
    total, end = 0.0, -math.inf
    for a, b in sorted(spans):
        if b <= end:
            continue
        total += b - max(a, end)
        end = b
    return total


def rhythm_report(arr: Arrangement, shots: Sequence[Any], talk: Sequence[tuple[float, float]], punches: Sequence[float],
                  total: float, targets: dict[str, Any], on_beat_ms: float = 60.0) -> dict[str, Any]:
    """按节奏谱的 targets 逐项打分:说话占比、最长停顿、换镜头卡拍率、卡点段落拍、开场长度、每分钟重点字、配乐覆盖、镜头时长。"""
    tol = on_beat_ms / 1000
    total = max(total, 1e-6)
    # 说话占比只算对白段和结尾:开场闪切、高能混剪本来就不靠说话
    spoken = [(s.start, s.end) for s in arr.sections if s.kind in ("story", "ending")]
    spoken_len = sum(b - a for a, b in spoken)
    in_spoken = [(max(a, x), min(b, y)) for a, b in talk for x, y in spoken if min(b, y) > max(a, x)]
    speech = _union(in_spoken) / spoken_len if spoken_len > 0 else _union(talk) / total
    story = [(s.start, s.end) for s in arr.sections if s.kind == "story"]
    gaps: list[float] = []
    merged = sorted(talk)
    # 有意插进去的空镜(静音画面)不算停顿:只量对白镜头里、以及两段对白之间直接相接时的空白
    inserts = [(float(s.at), float(s.at) + float(s.length)) for s in shots if not s.audible or s.still]
    for (a0, b0), (a1, _b1) in zip(merged, merged[1:]):
        if a1 > b0 and any(x <= b0 and a1 <= y for x, y in story) and not any(x < a1 and b0 < y for x, y in inserts):
            gaps.append(a1 - b0)
    scene_on = [c for c in arr.scene_cuts if arr.grid.distance(c, BEAT) <= tol]
    scene_half = [c for c in arr.scene_cuts if arr.grid.distance(c, HALF) <= tol]
    beat_on = [c for c in arr.beat_cuts if arr.grid.distance(c, BEAT) <= tol]
    hook = sum(s.end - s.start for s in arr.sections if s.kind == "hook")
    music = _union([(p.at, p.at + p.length) for p in arr.pieces]) / total
    lengths = sorted(float(s.length) for s in shots)
    med = lengths[len(lengths) // 2] if lengths else 0.0
    metrics = {
        "durationSec": round(total, 2),
        "shots": len(lengths),
        "shotMedianSec": round(med, 2),
        "speechRatio": round(speech, 3),
        "maxPauseSec": round(max(gaps, default=0.0), 2),
        "sceneCuts": len(arr.scene_cuts),
        "sceneCutOnBeat": round(len(scene_on) / len(arr.scene_cuts), 3) if arr.scene_cuts else None,
        "sceneCutOnHalfBeat": round(len(scene_half) / len(arr.scene_cuts), 3) if arr.scene_cuts else None,
        "beatCutOnBeat": round(len(beat_on) / len(arr.beat_cuts), 3) if arr.beat_cuts else None,
        "hookSec": round(hook, 2),
        "punchPerMin": round(len(punches) / (total / 60), 2),
        "musicCoverage": round(music, 3),
        "music": [{"role": s.music, "kind": s.kind, "start": round(s.start, 2), "end": round(s.end, 2)} for s in arr.sections],
    }
    labels = {
        "speechRatio": "说话占比", "maxPauseSec": "对白段最长停顿(秒)", "sceneCutOnBeat": "换镜头落在拍上",
        "sceneCutOnHalfBeat": "换镜头落在半拍上",
        "beatCutOnBeat": "卡点段落在拍上", "hookSec": "开场长度(秒)", "punchPerMin": "每分钟重点字",
        "musicCoverage": "配乐覆盖", "shotMedianSec": "镜头时长中位(秒)",
    }
    checks: list[dict[str, Any]] = []
    for key, label in labels.items():
        want: Any = targets.get(key)
        value = metrics.get(key)
        if want is None or not isinstance(value, (int, float)):
            continue
        rng = _arr(want)
        if len(rng) == 2:
            ok = float(rng[0]) <= float(value) <= float(rng[1])
        elif key == "maxPauseSec":
            ok = float(value) <= float(want)
        else:
            ok = float(value) >= float(want)
        checks.append({"key": key, "label": label, "value": value, "target": want, "ok": ok})
    passed = sum(1 for c in checks if c["ok"])
    return {"metrics": metrics, "checks": checks, "passed": passed, "total": len(checks)}
