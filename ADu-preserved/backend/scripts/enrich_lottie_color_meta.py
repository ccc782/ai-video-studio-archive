"""P0a · 给 _annotations.json 补色彩元数据.

读 resources/lottie/_annotations.json，扫每个 entry 的 ``colors_rgb``，
按 RGB→HSL 公式算下面字段并写回：

    colors_hsl          [[h(0..360), s(0..1), l(0..1)], ...]
    dominant_hue        加权平均 hue（° 0..360；圆周平均，避免 350° + 10° 平均成 180°）
    dominant_saturation 加权平均饱和度 (0..1)
    dominant_luminance  加权平均亮度 (0..1)
    luminance_range     L_max − L_min (0..1)
    palette_complexity  distinct hue bin（30° 一个 bin）个数
    color_bucket        e.g. "warm-high-bright"  hue × sat × lum 三档笛卡尔积

加权策略：当前 colors_rgb 是 top-N dominant 但不带覆盖面积。退化处理是按
"颜色出现顺序"递减权重 (N, N-1, ..., 1)，假设头部颜色比尾部更具代表性。

幂等：脚本可以反复跑，输出字段完全由 colors_rgb 决定，不依赖既有计算结果。

Usage:
    python backend/scripts/enrich_lottie_color_meta.py
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent.parent
ANNOT = REPO / "resources" / "lottie" / "_annotations.json"


def rgb_to_hsl(r: int, g: int, b: int) -> tuple[float, float, float]:
    """Standard RGB[0..255] → HSL[h:0..360, s:0..1, l:0..1]."""
    rf, gf, bf = r / 255.0, g / 255.0, b / 255.0
    cmax = max(rf, gf, bf)
    cmin = min(rf, gf, bf)
    d = cmax - cmin
    l = (cmax + cmin) / 2.0
    if d == 0:
        h = 0.0
        s = 0.0
    else:
        s = d / (1.0 - abs(2.0 * l - 1.0)) if (1.0 - abs(2.0 * l - 1.0)) > 0 else 0.0
        if cmax == rf:
            h = 60.0 * (((gf - bf) / d) % 6.0)
        elif cmax == gf:
            h = 60.0 * (((bf - rf) / d) + 2.0)
        else:
            h = 60.0 * (((rf - gf) / d) + 4.0)
        if h < 0:
            h += 360.0
    return (h, s, l)


def circular_mean_hue(hues: list[float], weights: list[float]) -> float:
    """Average a list of hues (0..360) using unit-vector mean.
    Avoids the 350+10 → 180 wraparound bug of arithmetic mean.
    Returns 0..360. If all weights are zero / no input, returns 0."""
    if not hues:
        return 0.0
    x = 0.0
    y = 0.0
    for h, w in zip(hues, weights):
        rad = math.radians(h)
        x += math.cos(rad) * w
        y += math.sin(rad) * w
    if x == 0 and y == 0:
        return 0.0
    a = math.degrees(math.atan2(y, x))
    if a < 0:
        a += 360.0
    return a


def hue_band(h: float, s: float) -> str:
    """warm / cool / neutral / mono — based on hue + saturation.
    s < 0.15 → mono (achromatic regardless of h)."""
    if s < 0.15:
        return "mono"
    # warm: 0-60 (red-orange-yellow) + 300-360 (magenta-red)
    # cool: 180-270 (cyan-blue-violet)
    # neutral: greens & yellow-greens, magentas
    if (0 <= h < 60) or (h >= 300):
        return "warm"
    if 180 <= h < 270:
        return "cool"
    return "neutral"


def sat_band(s: float) -> str:
    return "high" if s >= 0.55 else ("low" if s < 0.25 else "mid")


def lum_band(l: float) -> str:
    return "bright" if l >= 0.55 else "dark"


def palette_complexity(hues: list[float]) -> int:
    """Count distinct 30° hue bins. Mono colors (s<0.15) are excluded by
    the caller filtering them out."""
    if not hues:
        return 0
    bins: set[int] = set()
    for h in hues:
        bins.add(int(h // 30) % 12)
    return len(bins)


def enrich_entry(entry: dict) -> bool:
    """Mutates entry in-place. Returns True if anything was added/changed."""
    colors = entry.get("colors_rgb") or []
    if not isinstance(colors, list) or not colors:
        return False
    valid: list[tuple[int, int, int]] = []
    for c in colors:
        if isinstance(c, list) and len(c) >= 3:
            r, g, b = int(c[0]), int(c[1]), int(c[2])
            if 0 <= r <= 255 and 0 <= g <= 255 and 0 <= b <= 255:
                valid.append((r, g, b))
    if not valid:
        return False
    n = len(valid)
    # Weights: top dominant gets weight n, last gets 1
    weights = [float(n - i) for i in range(n)]
    hsl_list = [rgb_to_hsl(*c) for c in valid]

    # Hue average uses only chromatic colors (s >= 0.15) — mono pixels
    # shouldn't drag the hue toward 0.
    chromatic_hues: list[float] = []
    chromatic_w: list[float] = []
    for (h, s, _l), w in zip(hsl_list, weights):
        if s >= 0.15:
            chromatic_hues.append(h)
            chromatic_w.append(w)
    dominant_hue = (
        circular_mean_hue(chromatic_hues, chromatic_w) if chromatic_hues else 0.0
    )

    wsum = sum(weights)
    dominant_sat = sum(s * w for (_h, s, _l), w in zip(hsl_list, weights)) / wsum
    dominant_lum = sum(l * w for (_h, _s, l), w in zip(hsl_list, weights)) / wsum

    L_max = max(l for _h, _s, l in hsl_list)
    L_min = min(l for _h, _s, l in hsl_list)
    luminance_range = L_max - L_min

    complexity = palette_complexity([h for h, s, _l in hsl_list if s >= 0.15])

    bucket = (
        f"{hue_band(dominant_hue, dominant_sat)}-"
        f"{sat_band(dominant_sat)}-"
        f"{lum_band(dominant_lum)}"
    )

    entry["colors_hsl"] = [
        [round(h, 1), round(s, 3), round(l, 3)] for (h, s, l) in hsl_list
    ]
    entry["dominant_hue"] = round(dominant_hue, 1)
    entry["dominant_saturation"] = round(dominant_sat, 3)
    entry["dominant_luminance"] = round(dominant_lum, 3)
    entry["luminance_range"] = round(luminance_range, 3)
    entry["palette_complexity"] = complexity
    entry["color_bucket"] = bucket
    return True


def main() -> int:
    if not ANNOT.exists():
        print(f"ERROR: {ANNOT} not found", file=sys.stderr)
        return 1
    print(f"reading  {ANNOT}")
    data = json.loads(ANNOT.read_text())
    total = len(data)
    enriched = 0
    skipped = 0
    bucket_hist: dict[str, int] = {}
    for name, entry in data.items():
        if not isinstance(entry, dict):
            skipped += 1
            continue
        if enrich_entry(entry):
            enriched += 1
            bucket_hist[entry["color_bucket"]] = bucket_hist.get(entry["color_bucket"], 0) + 1
        else:
            skipped += 1

    # Sort buckets by frequency for the report
    top_buckets = sorted(bucket_hist.items(), key=lambda kv: -kv[1])

    print(f"writing  {ANNOT}")
    ANNOT.write_text(json.dumps(data, ensure_ascii=False))

    print(f"\n--- summary ---")
    print(f"total entries:    {total}")
    print(f"enriched:         {enriched}")
    print(f"skipped (no rgb): {skipped}")
    print(f"distinct buckets: {len(bucket_hist)}")
    print(f"\ntop 12 buckets:")
    for b, c in top_buckets[:12]:
        print(f"  {c:5d}  {b}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
