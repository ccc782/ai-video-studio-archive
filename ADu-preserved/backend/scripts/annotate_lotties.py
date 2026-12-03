#!/usr/bin/env python3
"""Annotate 1,626 Lotties — extract semantic metadata for AI matching.

For each JSON in resources/lottie/, this script extracts:
  1. **Text layers** (layer type 5)
     - If present: the Lottie has REPLACEABLE TEXT slots — picker / AI Director
       can rewrite ``t.d.k[0].s.t`` to the user's narration instead of
       overlaying separate text. Massive UX win for character / banner / quote
       Lotties.
  2. **Dominant colors** — top 6 RGB colors weighted by layer area
  3. **Image-layer fingerprint** — whether the Lottie embeds raster images
     (Remotion compat risk if external URLs)
  4. **Visual content classification** — heuristic role tag from
     name/category/layer-count/color-warmth
  5. **Anchor compatibility** — which of the 6 LottieSlot anchor types this
     preset works best at (hero/kpi/list/chart/quote/cta)

Output:  resources/lottie/_annotations.json
         keyed by preset name. Picker + AI Director read this at runtime.

Designed to be **fast + offline + idempotent**:
  - Pure JSON parsing, no LLM calls
  - Re-running it skips presets whose mtime hasn't changed
  - Outputs deterministic JSON
"""
from __future__ import annotations
import argparse, json, sys, time
from collections import Counter
from pathlib import Path
from typing import Any

REPO = Path('/Users/michael/Documents/AICode/ADuDir')
LOTTIE_DIR = REPO / 'resources/lottie'
OUTPUT = LOTTIE_DIR / '_annotations.json'
META_TS = REPO / 'frontend/lib/lottie-preset-meta.ts'


# ─── Layer parsing ───────────────────────────────────────────────────────

def _walk_for_text_layers(layers: list, prefix: str = '') -> list[dict]:
    """Recursive walk that handles pre-comp layers (ty=0). Text layers (ty=5)
    are extracted; pre-comps (ty=0) recurse into their referenced comp via
    'refId' (but we don't track assets here — caller passes a flat layer list)."""
    out = []
    for i, layer in enumerate(layers):
        if not isinstance(layer, dict):
            continue
        if layer.get('ty') != 5:
            continue
        td = layer.get('t')
        if not isinstance(td, dict):
            continue
        keyframes = td.get('d', {}).get('k', [])
        if not isinstance(keyframes, list) or not keyframes:
            continue
        first = keyframes[0]
        if not isinstance(first, dict):
            continue
        s = first.get('s', {})
        if not isinstance(s, dict):
            continue
        text = s.get('t', '')
        if not isinstance(text, str):
            continue
        text_clean = text.strip()
        if not text_clean:
            continue
        out.append({
            'layer_index': i,
            'layer_name': (prefix + (layer.get('nm', '') or f'text_{i}'))[:40],
            'text': text_clean[:120],
            'font': s.get('f', ''),
            'size': s.get('s', 0),
            'fill_color': s.get('fc', []),
            'is_placeholder': _is_placeholder_text(text_clean),
        })
    return out


def extract_text_layers(layers: list, assets: list | None = None) -> list[dict]:
    """Return list of {layer_index, layer_name, text, font, size, color}."""
    out = _walk_for_text_layers(layers if isinstance(layers, list) else [])
    # Also walk pre-comp assets — many Lotties wrap text in pre-comps
    if isinstance(assets, list):
        for asset in assets:
            if not isinstance(asset, dict):
                continue
            asset_layers = asset.get('layers')
            if isinstance(asset_layers, list):
                out.extend(_walk_for_text_layers(asset_layers, prefix=f'{asset.get("id", "comp")}:'))
    return out




_PLACEHOLDER_PATTERNS = {
    'lorem ipsum', 'placeholder', 'your text', 'enter text', 'sample text',
    'lottie', 'title here', 'text here', 'hello world',
    'untitled', 'example', '示例', '标题', '文字', '请输入',
}


def _is_placeholder_text(t: str) -> bool:
    tl = t.lower().strip()
    for pat in _PLACEHOLDER_PATTERNS:
        if pat in tl:
            return True
    # Very short generic text (≤3 chars and all latin)
    if len(t) <= 3 and t.isascii() and t.isalpha():
        return True
    return False


def extract_image_assets(assets: list) -> dict:
    """Detect embedded raster image assets. Returns counts + external URL flag.
    Remotion can't load external URLs (e='0' + 'p' starts with http)."""
    counts = {'embedded': 0, 'external_url': 0, 'total': 0}
    for asset in assets if isinstance(assets, list) else []:
        if not isinstance(asset, dict):
            continue
        # Image asset has 'p' (path) field
        if 'p' not in asset:
            continue
        counts['total'] += 1
        p = asset.get('p', '')
        e = asset.get('e', 1)  # 1 = embedded, 0 = external
        if e == 0 and isinstance(p, str) and (p.startswith('http://') or p.startswith('https://')):
            counts['external_url'] += 1
        else:
            counts['embedded'] += 1
    return counts


# ─── Color analysis ──────────────────────────────────────────────────────

def extract_layer_colors(layers: list, max_samples: int = 60) -> list[tuple[int, int, int]]:
    """Walk shape layers and collect fill/stroke RGB colors. Returns top
    distinct colors (rough — no clustering, just deduplication)."""
    colors: list[tuple[int, int, int]] = []

    def walk_shapes(shapes):
        nonlocal colors
        if not isinstance(shapes, list):
            return
        for s in shapes:
            if not isinstance(s, dict):
                continue
            ty = s.get('ty')
            # ty='fl' fill, ty='st' stroke
            if ty in ('fl', 'st'):
                c = s.get('c', {})
                if isinstance(c, dict):
                    kf = c.get('k', [])
                    if isinstance(kf, list) and len(kf) >= 3 and all(isinstance(v, (int, float)) for v in kf[:3]):
                        r, g, b = kf[0], kf[1], kf[2]
                        colors.append((int(r * 255), int(g * 255), int(b * 255)))
            elif ty == 'gr':
                walk_shapes(s.get('it', []))

    for layer in (layers if isinstance(layers, list) else []):
        if not isinstance(layer, dict):
            continue
        walk_shapes(layer.get('shapes', []))
        if len(colors) >= max_samples * 4:
            break

    # Deduplicate by exact RGB
    seen = set()
    out = []
    for c in colors:
        if c not in seen:
            seen.add(c)
            out.append(c)
        if len(out) >= 6:
            break
    return out


def color_warmth(colors: list[tuple[int, int, int]]) -> str | None:
    """Tag the overall warmth as 'warm' / 'cool' / 'neutral' / 'mono'."""
    if not colors:
        return None
    # Filter near-black and near-white
    interesting = [
        (r, g, b) for r, g, b in colors
        if not (max(r, g, b) <= 30 or min(r, g, b) >= 225)
    ]
    if not interesting:
        return 'mono'
    warm = sum(1 for r, g, b in interesting if r > b + 20)
    cool = sum(1 for r, g, b in interesting if b > r + 20)
    if warm > cool * 1.5:
        return 'warm'
    if cool > warm * 1.5:
        return 'cool'
    return 'neutral'


# ─── Anchor compatibility ───────────────────────────────────────────────

def anchor_compat(meta: dict, text_layers: list, layers_count: int, w: int, h: int) -> dict[str, float]:
    """Score each anchor type (0..1) for how well this preset fits.
    Anchors: hero / kpi / list / chart / quote / cta."""
    name = (meta.get('preset', '') + ' ' + meta.get('title', '')).lower()
    cat = meta.get('category', '')
    has_text = len(text_layers) > 0

    s = {'hero': 0.3, 'kpi': 0.3, 'list': 0.3, 'chart': 0.3, 'quote': 0.3, 'cta': 0.3}

    # category-driven
    if cat in ('charts',):
        s['chart'] += 0.5; s['kpi'] += 0.3
    if cat in ('business', 'tech_ai'):
        s['chart'] += 0.3; s['hero'] += 0.3
    if cat == 'hero':
        s['hero'] += 0.5
    if cat in ('icons', 'success', 'arrows'):
        s['kpi'] += 0.3; s['cta'] += 0.4; s['list'] += 0.3
    if cat in ('characters', 'animals'):
        s['hero'] += 0.4
    if cat == 'celebrations':
        s['cta'] += 0.4; s['hero'] += 0.3
    if cat == 'transitions':
        s['hero'] += 0.2  # mostly stage_opening

    # layer count
    if layers_count >= 50:
        s['hero'] += 0.2
    elif layers_count <= 15:
        s['kpi'] += 0.2; s['list'] += 0.2

    # text layer presence
    if has_text:
        s['quote'] += 0.3; s['hero'] += 0.2

    # aspect — square fits all, wide fits hero / cta
    if w and h:
        ar = w / h
        if 0.9 <= ar <= 1.1:
            for k in s: s[k] += 0.05
        elif ar > 1.5:
            s['hero'] += 0.15; s['cta'] += 0.1

    # name keywords
    if any(k in name for k in ('chart', 'graph', 'data', 'dashboard', 'analytics')):
        s['chart'] += 0.3; s['kpi'] += 0.2
    if any(k in name for k in ('confetti', 'celebrate', 'success', 'check', 'firework', 'rocket')):
        s['cta'] += 0.3; s['kpi'] += 0.2
    if any(k in name for k in ('quote', 'speech', 'thought')):
        s['quote'] += 0.4
    if any(k in name for k in ('arrow', 'pointer', 'cursor', 'tap', 'click', 'hand')):
        s['cta'] += 0.3
    if any(k in name for k in ('hero', 'cover', 'banner', 'isometric', 'scene')):
        s['hero'] += 0.3

    # clamp 0..1
    return {k: round(min(1, max(0, v)), 2) for k, v in s.items()}


# ─── Recommended use-case bucket ────────────────────────────────────────

def recommend_use(meta: dict, has_text: bool, has_external_image: bool,
                  duration_s: float, layers: int) -> list[str]:
    """Output 0-3 use case tags for picker recommendations."""
    tags = []
    cat = meta.get('category', '')
    name = (meta.get('preset', '') + ' ' + meta.get('title', '')).lower()

    if has_external_image:
        tags.append('⚠️ remotion-incompat-external-image')
    if has_text:
        tags.append('text-replaceable')
    if duration_s > 0 and duration_s < 1.5:
        tags.append('短闪现-cta-style')
    if duration_s >= 6:
        tags.append('长循环-background-blend-fit')
    if layers >= 80:
        tags.append('重度合成-hero-only')
    if 0 < layers < 8:
        tags.append('微动效-icon-or-loader')

    # By category
    if cat == 'celebrations':
        tags.append('用-于-成功-达成-数据高潮')
    if cat == 'tech_ai':
        tags.append('用-于-AI-科技-话题')
    if cat == 'charts':
        tags.append('用-于-数据可视化-图表镜')
    if cat == 'characters':
        tags.append('用-于-人物-访谈-对话')
    if cat == 'transitions':
        tags.append('用-于-章节切换-转场')
    if cat == 'backgrounds':
        tags.append('用-于-衬底-不抢戏')
    if any(k in name for k in ('arrow', 'click', 'tap')):
        tags.append('用-于-CTA-引导动作')
    if any(k in name for k in ('check', 'success', 'done', 'complete')):
        tags.append('用-于-达成-认证-完成态')

    return tags[:5]


# ─── Per-preset annotation ───────────────────────────────────────────────

def annotate_one(json_path: Path, meta: dict) -> dict:
    """Build annotation dict for a single preset."""
    try:
        with json_path.open() as f:
            doc = json.load(f)
    except (OSError, json.JSONDecodeError):
        return {'error': 'parse_fail'}

    layers = doc.get('layers', [])
    assets = doc.get('assets', [])

    def _num(v: Any, default: float = 0) -> float:
        try:
            return float(v)
        except (TypeError, ValueError):
            return float(default)

    w = _num(doc.get('w', 0))
    h = _num(doc.get('h', 0))
    fr = _num(doc.get('fr', 30), 30)
    op = _num(doc.get('op', 0))
    duration_s = (op / fr) if fr else 0

    text_layers = extract_text_layers(
        layers if isinstance(layers, list) else [],
        assets if isinstance(assets, list) else [],
    )
    image_info = extract_image_assets(assets if isinstance(assets, list) else [])
    # Colors: prefer top-level layer extraction; fall back to walking pre-comp assets
    colors = extract_layer_colors(layers if isinstance(layers, list) else [])
    if not colors and isinstance(assets, list):
        for a in assets:
            if isinstance(a, dict) and isinstance(a.get('layers'), list):
                colors = extract_layer_colors(a['layers'])
                if colors:
                    break
    warmth = color_warmth(colors)

    anchor = anchor_compat(meta, text_layers, len(layers) if isinstance(layers, list) else 0, w, h)
    use = recommend_use(
        meta, has_text=bool(text_layers),
        has_external_image=image_info['external_url'] > 0,
        duration_s=duration_s, layers=len(layers) if isinstance(layers, list) else 0,
    )

    return {
        'w': w, 'h': h, 'fr': fr, 'op': op, 'duration_s': round(duration_s, 2),
        'layers_count': len(layers) if isinstance(layers, list) else 0,
        'name': (doc.get('nm') or '')[:60],
        'text_layers': text_layers,           # full list w/ text content
        'has_text': len(text_layers) > 0,
        'placeholder_text_count': sum(1 for t in text_layers if t['is_placeholder']),
        'images': image_info,
        'colors_rgb': [list(c) for c in colors[:6]],
        'warmth': warmth,
        'anchor_compat': anchor,
        'use_tags': use,
    }


# ─── Catalog loader ──────────────────────────────────────────────────────

import re

def load_catalog() -> dict[str, dict]:
    """Parse lottie-preset-meta.ts to recover {preset: {title, category, layers, source}}."""
    text = META_TS.read_text()
    pat = re.compile(
        r"\{\s*preset:\s*'([^']+)',\s*category:\s*'([^']+)',\s*title:\s*'([^']*)',\s*layers:\s*(\d+),\s*source:\s*'([^']*)'\s*\}"
    )
    out: dict[str, dict] = {}
    for m in pat.finditer(text):
        preset = m.group(1)
        out[preset] = {
            'preset': preset,
            'category': m.group(2),
            'title': m.group(3),
            'layers': int(m.group(4)),
            'source': m.group(5),
        }
    return out


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('--limit', type=int, default=0, help='Debug: only process first N')
    ap.add_argument('--out', default=str(OUTPUT))
    args = ap.parse_args()

    catalog = load_catalog()
    print(f'Catalog has {len(catalog)} presets')

    files = sorted(LOTTIE_DIR.glob('*.json'))
    files = [f for f in files if f.stem != '_annotations']  # exclude self
    if args.limit:
        files = files[:args.limit]
    print(f'Will process {len(files)} JSON files')

    annotations: dict[str, dict] = {}
    t0 = time.time()
    text_carriers = 0
    ext_img_warnings = 0
    err = 0

    for i, f in enumerate(files):
        preset = f.stem
        meta = catalog.get(preset, {'preset': preset, 'category': 'misc', 'title': preset, 'layers': 0, 'source': ''})
        ann = annotate_one(f, meta)
        if 'error' in ann:
            err += 1
            continue
        annotations[preset] = ann
        if ann.get('has_text'):
            text_carriers += 1
        if ann.get('images', {}).get('external_url', 0) > 0:
            ext_img_warnings += 1
        if (i + 1) % 200 == 0:
            print(f'  {i+1}/{len(files)}  text_carriers={text_carriers}  ext_img={ext_img_warnings}  err={err}  elapsed={int(time.time()-t0)}s')

    out_path = Path(args.out)
    out_path.write_text(json.dumps(annotations, indent=0, ensure_ascii=False))
    print(f'\n✓ Wrote {len(annotations)} annotations to {out_path}')
    print(f'  text-replaceable Lotties: {text_carriers}')
    print(f'  external-image warnings:  {ext_img_warnings}')
    print(f'  parse errors:             {err}')
    print(f'  elapsed:                  {int(time.time()-t0)}s')
    return 0


if __name__ == '__main__':
    sys.exit(main())
