"""Audio-source subtitle project cover generator.

Renders a 480×270 designer-minimal tile so audio-only translation
projects show something visually distinguishable on the Home page
instead of the generic folder fallback.

Visual language — Linear / Vercel / Stripe style modern minimal:
  • Deep neutral base (#0F1117) — never garish, always premium.
  • One accent color per project (deterministic from project_id hash,
    picked from a hand-tuned palette so every project gets a
    designer-acceptable color — no random ugly hues).
  • Soft radial blob in the upper-right (accent @ low opacity) gives
    visual focus without competing with the text.
  • A 4-px vertical accent bar pins the design — also the strongest
    inter-project differentiator at thumbnail size.
  • Subtle film grain (~1%) kills the "plastic gradient" feeling.

Type:
  • Brand row top-left: ``TRANSLATION · filename`` — tracking-wide
    uppercase mono, dimmed.
  • Body: the first translated sentence, generous left padding,
    auto-wrapped to ≤3 lines with ellipsis on overflow.
  • Meta bottom-left: ``XX MIN`` mono, dimmed.

Layout coordinates and font sizes are tuned for a 480×270 tile.
"""

from __future__ import annotations

import hashlib
import os
import logging
from pathlib import Path
from typing import cast

import numpy as np
from PIL import Image, ImageDraw, ImageFont

_logger = logging.getLogger(__name__)

_W, _H = 540, 540

# Deep neutral base — matches the dark canvases used by Linear / Vercel
# / Notion. Stays subordinate to the accent blob and the text.
_BASE_RGB = (15, 17, 23)

# Curated accent palette. Every entry is a designer-vetted color that
# reads well against the dark base, plays nicely with white text, and
# stays distinctive at thumbnail scale. Pick by hash → guarantees no
# user ever lands on a garish hue.
_ACCENT_PALETTE = [
    (74, 144, 226),    # cobalt
    (46, 204, 113),    # emerald
    (155, 89, 182),    # violet
    (233, 30, 99),     # rose
    (255, 152, 0),     # amber
    (0, 188, 212),     # cyan
    (255, 112, 67),    # coral
    (26, 188, 156),    # mint
    (149, 117, 205),   # lavender
    (255, 193, 7),     # gold
]

# macOS / Linux font search order. PingFang covers CJK + Latin nicely
# for body text; Helvetica Neue handles the uppercase brand/meta rows
# (gives that crisp small-caps feel). Falls through to defaults when
# nothing matches.
_FONT_CANDIDATES_BODY = [
    "/System/Library/Fonts/PingFang.ttc",
    "/System/Library/Fonts/Hiragino Sans GB.ttc",
    "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
    "/usr/share/fonts/truetype/wqy/wqy-microhei.ttc",
    # Windows-adapt 11-15: Microsoft YaHei / SimHei (load_default() has no Chinese glyphs: empty boxes)
    *(str(Path(os.environ.get("WINDIR", "C:\\Windows")) / "Fonts" / name) for name in ("msyh.ttc", "simhei.ttf")),
]
_FONT_CANDIDATES_META = [
    "/System/Library/Fonts/HelveticaNeue.ttc",
    "/System/Library/Fonts/Helvetica.ttc",
    "/System/Library/Fonts/SFCompact.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    *(str(Path(os.environ.get("WINDIR", "C:\\Windows")) / "Fonts" / name) for name in ("segoeui.ttf", "arial.ttf")),
]


def _load_font(
    candidates: list[str], size: int,
) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    for path in candidates:
        if Path(path).is_file():
            try:
                return ImageFont.truetype(path, size=size)
            except OSError:
                continue
    return ImageFont.load_default()


def _accent_for(project_id: str) -> tuple[int, int, int]:
    h = hashlib.md5(project_id.encode("utf-8")).digest()
    idx = h[0] % len(_ACCENT_PALETTE)
    return _ACCENT_PALETTE[idx]


def _render_background(accent: tuple[int, int, int]) -> Image.Image:
    """Compose: deep base + accent radial blob (upper-right) + fainter
    secondary blob (lower-left) + tiny grain. Result is a calm,
    layered canvas where text reads with high contrast.
    """
    base = np.full((_H, _W, 3), _BASE_RGB, dtype=np.float32)
    yy, xx = np.mgrid[0:_H, 0:_W].astype(np.float32)
    accent_arr = np.array(accent, dtype=np.float32)

    # Primary blob — upper-right, prominent, soft falloff. Sized for
    # a square canvas so the radial reach feels balanced, not pinched.
    cx, cy, radius, peak = _W * 0.85, _H * 0.20, _W * 0.7, 0.42
    dist = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2)
    weight = np.exp(-((dist / radius) ** 2) * 2.0) * peak
    base = base * (1 - weight[..., None]) + accent_arr * weight[..., None]

    # Secondary blob — lower-left, dim. Gives the composition balance
    # so the accent doesn't feel pasted on.
    cx2, cy2, radius2, peak2 = _W * 0.0, _H * 0.95, _W * 0.55, 0.16
    dist2 = np.sqrt((xx - cx2) ** 2 + (yy - cy2) ** 2)
    weight2 = np.exp(-((dist2 / radius2) ** 2) * 2.0) * peak2
    base = base * (1 - weight2[..., None]) + accent_arr * weight2[..., None]

    # Film grain — seeded by accent so the same project gets the same
    # grain pattern each render. ±5 across 0-255 is barely perceptible
    # but kills the "blurry CSS gradient" look.
    rng = np.random.default_rng(seed=int(accent[0]) * 31 + int(accent[1]))
    noise = (rng.random((_H, _W, 1)) - 0.5) * 10
    base = np.clip(base + noise, 0, 255).astype(np.uint8)
    return Image.fromarray(base, "RGB")


def _is_cjk(ch: str) -> bool:
    """True for any CJK-ish glyph (Han, Hiragana, Katakana, Hangul,
    fullwidth ASCII). Used to swap fonts mid-string so latin-only meta
    fonts don't render CJK as tofu boxes."""
    cp = ord(ch)
    return (
        0x3000 <= cp <= 0x303F or       # CJK symbols + punctuation
        0x3040 <= cp <= 0x30FF or       # Hiragana + Katakana
        0x3400 <= cp <= 0x4DBF or       # CJK Extension A
        0x4E00 <= cp <= 0x9FFF or       # CJK Unified Ideographs
        0xAC00 <= cp <= 0xD7AF or       # Hangul Syllables
        0xFF00 <= cp <= 0xFFEF          # Halfwidth + Fullwidth Forms
    )


def _draw_tracked(
    draw: ImageDraw.ImageDraw,
    pos: tuple[int, int],
    text: str,
    font: ImageFont.FreeTypeFont | ImageFont.ImageFont,
    fill: tuple[int, int, int, int],
    tracking: int,
    cjk_font: ImageFont.FreeTypeFont | ImageFont.ImageFont | None = None,
) -> int:
    """Draw text with manual letter-spacing — PIL has no native tracking.
    Per-character font fallback: when ``cjk_font`` is supplied, CJK glyphs
    render with it (latin-only fonts like Helvetica draw tofu boxes for
    Han characters). Returns the final x coordinate."""
    x, y = pos
    for ch in text:
        glyph_font = cjk_font if (cjk_font is not None and _is_cjk(ch)) else font
        draw.text((x, y), ch, fill=fill, font=glyph_font)
        bbox = draw.textbbox((0, 0), ch, font=glyph_font)
        x += (bbox[2] - bbox[0]) + tracking
    return cast(int, x)


def _wrap_text(
    draw: ImageDraw.ImageDraw,
    text: str,
    font: ImageFont.FreeTypeFont | ImageFont.ImageFont,
    max_width: int,
    max_lines: int,
) -> list[str]:
    """Word-aware greedy wrap. Tries space-break first (Latin); falls
    through to char-break when no space fits (CJK).
    """
    if not text:
        return []
    lines: list[str] = []
    remaining = text
    while remaining and len(lines) < max_lines:
        # Greedy: take as many chars as fit, then back off to the last
        # space for a word-clean break if the next char isn't a space
        # and we have one to retreat to.
        accepted = ""
        for ch in remaining:
            candidate = accepted + ch
            bbox = draw.textbbox((0, 0), candidate, font=font)
            if bbox[2] - bbox[0] > max_width:
                break
            accepted = candidate
        else:
            lines.append(accepted)
            remaining = ""
            break
        # Try to back off to a space for a clean word break — but only
        # if the space sits in the latter half of the accepted slice.
        # This keeps Latin text word-aligned while letting dense CJK
        # break per-character.
        if len(accepted) < len(remaining) and len(accepted) > 4:
            last_space = accepted.rfind(" ")
            if last_space > len(accepted) // 2:
                accepted = accepted[:last_space]
        lines.append(accepted)
        remaining = remaining[len(accepted):].lstrip()
    # Ellipsis on overflow.
    if remaining and lines:
        last = lines[-1]
        while last:
            candidate = last + "…"
            bbox = draw.textbbox((0, 0), candidate, font=font)
            if bbox[2] - bbox[0] <= max_width:
                lines[-1] = candidate
                break
            last = last[:-1]
    return lines


def _format_duration(duration_ms: int) -> str:
    """Returns a tight ``MM MIN`` / ``H:MM`` form sized for a meta row."""
    if duration_ms <= 0:
        return ""
    s = duration_ms // 1000
    minutes = s // 60
    if minutes < 60:
        return f"{minutes} MIN" if minutes else "<1 MIN"
    h, m = divmod(minutes, 60)
    return f"{h}:{m:02d}"


def _truncate(
    draw: ImageDraw.ImageDraw,
    text: str,
    font: ImageFont.FreeTypeFont | ImageFont.ImageFont,
    max_width: int,
) -> str:
    bbox = draw.textbbox((0, 0), text, font=font)
    if bbox[2] - bbox[0] <= max_width:
        return text
    while text:
        candidate = text + "…"
        bbox = draw.textbbox((0, 0), candidate, font=font)
        if bbox[2] - bbox[0] <= max_width:
            return candidate
        text = text[:-1]
    return ""


def render_audio_cover(
    *,
    project_id: str,
    out_path: Path,
    primary_text: str,
    source_filename: str | None,
    duration_ms: int,
) -> Path:
    """Render the cover JPEG and write it to ``out_path``.

    ``primary_text`` is the first translated sentence — empty string is
    fine (we render a "Untranslated" placeholder so users still get a
    distinct tile).
    """
    out_path.parent.mkdir(parents=True, exist_ok=True)
    accent = _accent_for(project_id)
    img = _render_background(accent)
    draw = ImageDraw.Draw(img, "RGBA")

    # ── Left accent bar — 5px wide, full height. The single saturated
    #    element in the composition; carries the project's color
    #    identity and reads instantly at thumbnail scale.
    draw.rectangle([(0, 0), (5, _H)], fill=(*accent, 255))

    f_brand = _load_font(_FONT_CANDIDATES_META, 13)
    f_brand_cjk = _load_font(_FONT_CANDIDATES_BODY, 14)
    f_body = _load_font(_FONT_CANDIDATES_BODY, 30)
    f_meta = _load_font(_FONT_CANDIDATES_META, 13)

    # Side padding sized so 5 lines of CJK fit comfortably in the
    # square canvas. ``pad_x = 40`` leaves ~13 CJK glyphs/line at 30px,
    # which feels generous (not crammed). Square aspect → text block
    # lives in the upper-center, brand on top, meta at the bottom.
    pad_x = 40

    # ── Brand row — uppercase tracked, top padding 44px.
    brand_parts = ["TRANSLATION"]
    if source_filename:
        name = source_filename.rsplit(".", 1)[0]
        truncated = _truncate(draw, name, f_brand, max_width=_W - 220)
        brand_parts.append(truncated)
    brand = "   ·   ".join(brand_parts).upper()
    _draw_tracked(
        draw, (pad_x, 44), brand, f_brand,
        fill=(255, 255, 255, 145), tracking=1,
        cjk_font=f_brand_cjk,
    )

    # ── Body — concatenated translated segments. Left-aligned, 30px,
    #    up to 5 lines + ellipsis. Square canvas gives generous room
    #    for the content preview that makes each project recognizable.
    body_text = primary_text.strip() or "Untranslated"
    body_max_w = _W - pad_x * 2
    lines = _wrap_text(draw, body_text, f_body, max_width=body_max_w, max_lines=5)
    line_h = 44
    # Body block sits in the upper-center — biased high so it reads
    # like a magazine pull-quote rather than awkwardly centered.
    body_top_min = 100           # below brand
    body_bottom_max = _H - 70    # above meta
    available_h = body_bottom_max - body_top_min
    body_h = line_h * len(lines)
    y = body_top_min + max(0, (available_h - body_h) // 2 - 20)
    for line in lines:
        _draw_tracked(
            draw, (pad_x, y), line, f_body,
            fill=(245, 246, 250, 255), tracking=0,
        )
        y += line_h

    # ── Meta row — duration, bottom-left.
    duration_str = _format_duration(duration_ms)
    if duration_str:
        _draw_tracked(
            draw, (pad_x, _H - 44), duration_str, f_meta,
            fill=(255, 255, 255, 135), tracking=1,
        )

    img.convert("RGB").save(out_path, format="JPEG", quality=88, optimize=True)
    return out_path
