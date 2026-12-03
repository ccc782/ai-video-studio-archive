"""看画面（C14 motion.vlogsee）的拼图：素材分单、分张，再把每段的 1–3 帧拼成联系表。

- 一行一段素材（从上到下按顺序）；一行里从左到右是这段的第 1–3 帧，视频取在时长的 15% / 50% / 85%，照片 1 帧。
- 每格左上角印「编号·帧序」（如 ``C0012·2``），模型按它回编号和最好看的一帧。
- 每张 ≤8 段；JPEG ≤120 KB、长边 ≤1600 px、≤1.15 MP（看图模型超过就会再缩一次，C14 §6）；一单 ≤40 张（客户端单次请求上限 8 MiB）。
- 每格至少 160 px 宽（11-08 校准：竖拍每格只有 110 px，风景细节不够，好看程度被压低）：竖拍一行高 290 px（每格约 163 px
  宽），横拍一行高 160 px（每格约 284 px 宽）。一张装几段按这个算（长边、总像素、≤8 段），竖拍为主的素材每张约 5 段。

这里只排版和压图，不碰 ffmpeg：帧由 handler 抽好（HDR 已转 SDR、已转正）传进来。
"""

from __future__ import annotations

import io
from collections.abc import Sequence
from dataclasses import dataclass
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, ImageOps

FRAME_AT = (0.15, 0.5, 0.85)
CLIPS_PER_SHEET = 8
SHEETS_PER_ORDER = 40
MAX_EDGE = 1600
MAX_BYTES = 120_000  # 120 KB counted either way (1000 or 1024): the service may count in thousands
MAX_PIXELS = 1_150_000
_GAP = 4
PORTRAIT_ROW = 290   # 竖拍一行的高：9:16 的格子约 163 px 宽
LANDSCAPE_ROW = 160  # 横拍一行的高：16:9 的格子约 284 px 宽
_BG = (24, 24, 24)
_MISSING = (70, 70, 70)


@dataclass(frozen=True)
class SeeClip:
    """一段要看的素材：编号 + 要拼的帧（``None`` = 这一帧没抽出来，画灰格占位，格数不变）+ 是不是竖拍（定行高）。"""

    id: str
    frames: tuple[Path | None, ...]
    portrait: bool = True


def row_size(frames: int, portrait: bool) -> tuple[int, int]:
    """一行（一段素材）在拼图里的宽和高。"""
    h = PORTRAIT_ROW if portrait else LANDSCAPE_ROW
    w = round(h * 9 / 16) if portrait else round(h * 16 / 9)
    return frames * w + _GAP * (frames - 1), h


def frame_times(duration_s: float, *, still: bool) -> list[float]:
    """这段素材取哪几帧（秒）。照片只有一帧；视频按 :data:`FRAME_AT`。"""
    if still:
        return [0.0]
    d = max(0.0, float(duration_s or 0))
    return [round(d * f, 2) for f in FRAME_AT]


def plan_orders(clips: Sequence[tuple[str, int] | tuple[str, int, bool]]) -> list[list[list[dict[str, object]]]]:
    """``[(编号, 帧数, 竖拍?)]`` → 单 → 张 → ``[{id, frames}]``。只排结构，报价就用它（不含图片）。按顺序装，一张装到
    长边 1600、总像素 1.15 MP 或 8 段为止（竖拍行高、横拍行矮，见 :func:`row_size`）。没说横竖的按竖拍算（格子只会更大）。"""
    sheets: list[list[dict[str, object]]] = []
    cur: list[dict[str, object]] = []
    height = width = 0
    for item in clips:
        cid, n = item[0], item[1]
        portrait = bool(item[2]) if len(item) > 2 else True
        w, h = row_size(n, portrait)
        nh, nw = height + (_GAP if cur else 0) + h, max(width, w)
        if cur and (len(cur) >= CLIPS_PER_SHEET or nh > MAX_EDGE or nh * nw > MAX_PIXELS):
            sheets.append(cur)
            cur, height, width = [], 0, 0
            nh, nw = h, w
        cur.append({"id": cid, "frames": n})
        height, width = nh, nw
    if cur:
        sheets.append(cur)
    return [sheets[i:i + SHEETS_PER_ORDER] for i in range(0, len(sheets), SHEETS_PER_ORDER)]


def _font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    return ImageFont.load_default(size=size)


def _open(path: Path | None) -> Image.Image | None:
    if path is None:
        return None
    try:
        with Image.open(path) as raw:
            return ImageOps.exif_transpose(raw).convert("RGB")
    except (OSError, ValueError):
        return None


def _cell(img: Image.Image | None, height: int, portrait: bool) -> Image.Image:
    """一格：缩放到这一行的高（宽随画面比例）；没抽出来的帧画灰格。"""
    if img is not None:
        return img.resize((max(1, round(img.width * height / img.height)), height), Image.Resampling.LANCZOS)
    return Image.new("RGB", (round(height * 9 / 16) if portrait else round(height * 16 / 9), height), _MISSING)


def _label(img: Image.Image, text: str) -> None:
    draw = ImageDraw.Draw(img)
    font = _font(16)
    left, top, right, bottom = draw.textbbox((0, 0), text, font=font)
    draw.rectangle((0, 0, right - left + 8, bottom - top + 8), fill=(0, 0, 0))
    draw.text((4 - left, 4 - top), text, font=font, fill=(255, 255, 255))


def _encode(img: Image.Image) -> bytes:
    """压到 :data:`MAX_BYTES` 以内：先降质量，还不够再缩小。"""
    while True:
        for quality in (82, 74, 66, 58, 50, 42):
            buf = io.BytesIO()
            img.save(buf, "JPEG", quality=quality, optimize=True)
            if buf.tell() <= MAX_BYTES:
                return buf.getvalue()
        img = img.resize((max(1, round(img.width * 0.85)), max(1, round(img.height * 0.85))), Image.Resampling.LANCZOS)


def build_sheet(clips: Sequence[SeeClip]) -> bytes:
    """一张联系表的 JPEG。结构（段数、每段格数）严格照 ``clips``，报价时说好的不能变。"""
    if not 1 <= len(clips) <= CLIPS_PER_SHEET:
        raise ValueError(f"一张图放 1–{CLIPS_PER_SHEET} 段")
    rows: list[Image.Image] = []
    for clip in clips:
        images = [_open(p) for p in clip.frames]
        # 行高按帧本身的横竖（照片要打开才知道朝向），抽不出帧时按排张时的判断
        seen = next((im for im in images if im is not None), None)
        portrait = seen.height >= seen.width if seen is not None else clip.portrait
        height = PORTRAIT_ROW if portrait else LANDSCAPE_ROW
        cells = [_cell(im, height, portrait) for im in images]
        for n, cell in enumerate(cells, start=1):
            _label(cell, f"{clip.id}·{n}")
        row = Image.new("RGB", (sum(c.width for c in cells) + _GAP * (len(cells) - 1), height), _BG)
        x = 0
        for cell in cells:
            row.paste(cell, (x, 0))
            x += cell.width + _GAP
        if row.width > MAX_EDGE:  # 全景照片之类太宽的一行，整行缩到长边以内
            row = row.resize((MAX_EDGE, max(1, round(row.height * MAX_EDGE / row.width))), Image.Resampling.LANCZOS)
        rows.append(row)
    sheet = Image.new("RGB", (max(r.width for r in rows), sum(r.height for r in rows) + _GAP * (len(rows) - 1)), _BG)
    y = 0
    for row in rows:
        sheet.paste(row, (0, y))
        y += row.height + _GAP
    # 排张时已按尺寸装好（plan_orders）；照片打开后横竖和预计不同时可能超出：在这里缩回长边和 1.15 MP 以内，免得上游再缩一遍
    if sheet.height > MAX_EDGE:
        sheet = sheet.resize((max(1, round(sheet.width * MAX_EDGE / sheet.height)), MAX_EDGE), Image.Resampling.LANCZOS)
    if sheet.width * sheet.height > MAX_PIXELS:
        k = (MAX_PIXELS / (sheet.width * sheet.height)) ** 0.5
        sheet = sheet.resize((max(1, int(sheet.width * k)), max(1, int(sheet.height * k))), Image.Resampling.LANCZOS)
    return _encode(sheet)
