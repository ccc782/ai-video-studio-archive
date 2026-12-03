// ADuDir EP41 O1 · 字幕撞版检查：画面里的文字（或 canvas 画的内容）压在字幕上的地方。
//
// 字幕框是 look --subtitles 叠在画面最上层的那一行（与导出烧录同一个 filmSubtitleFrameHtml）的文字矩形；画面里的文字是
// 每个页面里可见文字节点的矩形（Range.getClientRects），沿着一层层 iframe 换算到成片坐标、按每层的可见范围裁剪。
// 两者相交（够大）就是撞版。canvas 页面没有 DOM 文字：字幕下面压着 canvas 时，对不叠字幕的同一帧量字幕区域的
// 边缘密度，细节多的报「可能是文字」。报告时间、哪个元素、重叠多大，并建议上移多少（页面自己的像素）。
import { fmt } from './shared.mjs';

/** 字幕叠层的 id（look.mjs 的 subtitleAt 放在合成页面最上层）。 */
export const SUBTITLE_LAYER = '__adudir_look_subtitles';
/** 小于这些的相交不算撞版（抗锯齿、描边外扩）。 */
const MIN_AREA = 40, MIN_SIDE = 3;
/** 字幕外留的安全边：贴着字幕也算撞。 */
const PAD = 4;
/** 字幕带（全宽）从所有字幕行的最高处再往上留这么多，一直到画面底（adunext-a4 11-08：同一高度并排的字读起来像第二条字幕）。 */
export const BAND_ABOVE = 40;
/** canvas 区域里「强边缘」像素占比超过它，才报可能是文字。 */
const CANVAS_EDGES = 0.035;
/** …and this many times denser than the same window elsewhere on that canvas (words are local, grain is everywhere). */
const CANVAS_CONTRAST = 2.5;

/** 在一个页面里跑：可见文字节点的矩形和 canvas 的矩形（页面视口坐标）。 */
export function pageTextBoxes() {
  const out = [];
  const name = (el) => {
    if (el.id) return `#${el.id}`;
    const tag = el.tagName.toLowerCase(), cls = [...el.classList].slice(0, 2).map((c) => `.${c}`).join('');
    const up = el.parentElement && el.parentElement !== document.body ? name(el.parentElement) + ' > ' : '';
    return up + tag + cls;
  };
  const shows = (el) => {
    if (typeof el.checkVisibility === 'function' && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
    for (let e = el; e; e = e.parentElement) if (Number(getComputedStyle(e).opacity) < 0.05) return false;
    const color = getComputedStyle(el).color;
    return !/rgba\([^)]*,\s*0(?:\.0+)?\)$/.test(color) && color !== 'transparent';
  };
  const box = (r) => ({ x: r.left, y: r.top, w: r.width, h: r.height });
  /* what the element's ancestors let show: each one that clips (overflow other than visible) cuts its box down
     (11-08 EP41: lines scrolled out of a panel, code under a window's edge, were said to run into the subtitles) */
  const clipOf = (el) => {
    let c = { left: -Infinity, top: -Infinity, right: Infinity, bottom: Infinity };
    for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
      const cs = getComputedStyle(a);
      if (cs.overflowX === 'visible' && cs.overflowY === 'visible' && cs.contain.indexOf('paint') < 0) continue;
      const r = a.getBoundingClientRect();
      if (cs.overflowX !== 'visible') c = { ...c, left: Math.max(c.left, r.left), right: Math.min(c.right, r.right) };
      if (cs.overflowY !== 'visible') c = { ...c, top: Math.max(c.top, r.top), bottom: Math.min(c.bottom, r.bottom) };
    }
    return c;
  };
  const cut = (r, c) => {
    const left = Math.max(r.left, c.left), top = Math.max(r.top, c.top), right = Math.min(r.right, c.right), bottom = Math.min(r.bottom, c.bottom);
    return right - left > 1 && bottom - top > 1 ? { x: left, y: top, w: right - left, h: bottom - top } : null;
  };
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n && out.length < 400; n = walker.nextNode()) {
    const el = n.parentElement;
    if (!el || !n.textContent.trim() || /^(SCRIPT|STYLE|NOSCRIPT|TITLE|TEXTAREA)$/.test(el.tagName) || !shows(el)) continue;
    /* adudir-66 11-13 (#14): marked as decoration by the page: takes no part */
    if (el.closest('[data-film-decor]')) continue;
    const range = document.createRange(); range.selectNodeContents(n);
    const clip = clipOf(el);
    const rects = [...range.getClientRects()].map((r) => cut(r, clip)).filter(Boolean);
    if (rects.length) { const said = n.textContent.replace(/\s+/g, ' ').trim(); out.push({ kind: 'text', sel: name(el), text: said.slice(0, 40), ...(said.length > 40 ? { full: said } : {}), rects }); }
  }
  for (const [index, c] of [...document.querySelectorAll('canvas')].entries()) {
    const r = c.getBoundingClientRect();
    let alpha = 1;
    for (let e = c; e; e = e.parentElement) alpha *= Number(getComputedStyle(e).opacity);
    /* a faint overlay (film grain, a vignette) is not words, however much detail it has */
    const seen = cut(r, clipOf(c));
    if (seen && seen.w >= 40 && seen.h >= 20 && alpha >= 0.3 && shows(c) && !c.closest('[data-film-decor]')) out.push({ kind: 'canvas', sel: name(c), text: '', index, rects: [seen] });
  }
  return out;
}

const intersect = (a, b) => {
  const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y), r = Math.min(a.x + a.w, b.x + b.w), btm = Math.min(a.y + a.h, b.y + b.h);
  return r > x && btm > y ? { x, y, w: r - x, h: btm - y } : null;
};

/**
 * 一层层 iframe 换到合成页面（主框架）的坐标：p_main = A·p + B（每轴），以及在主框架里能看到的范围；有一层看不见就 null。
 * @param {import('playwright-core').Frame} frame
 */
async function toMain(frame) {
  let ax = 1, ay = 1, bx = 0, by = 0, decor = false;
  /** @type {{x:number,y:number,w:number,h:number}|null} */ let clip = null;
  for (let f = frame; f.parentFrame(); f = f.parentFrame()) {
    const owner = await f.frameElement().catch(() => null);
    if (!owner) return null;
    const o = await owner.evaluate((el) => {
      const cs = getComputedStyle(el), r = el.getBoundingClientRect();
      const visible = cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.05
        && (typeof el.checkVisibility !== 'function' || el.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
      return { visible, decor: Boolean(el.closest('[data-film-decor]')), x: r.left + el.clientLeft, y: r.top + el.clientTop, w: r.width, h: r.height, cw: el.clientWidth, ch: el.clientHeight };
    }).catch(() => null);
    if (!o?.visible || !(o.cw > 0 && o.ch > 0)) return null;
    const kx = o.w / o.cw, ky = o.h / o.ch;
    /* this frame's own view in its parent, and what was visible inside it, both in the parent's coordinates */
    const own = { x: o.x, y: o.y, w: o.cw * kx, h: o.ch * ky };
    clip = clip ? intersect(own, { x: o.x + clip.x * kx, y: o.y + clip.y * ky, w: clip.w * kx, h: clip.h * ky }) : own;
    if (!clip) return null;
    ax *= kx; ay *= ky; bx = o.x + kx * bx; by = o.y + ky * by;
    decor ||= o.decor;
  }
  return { ax, ay, bx, by, clip, decor };
}

/** 字幕叠层里那一行（或几行）文字的矩形，主框架坐标；没有字幕就是空的。 @param {import('playwright-core').Page} page */
export const subtitleRects = (page) => page.evaluate((id) => {
  const layer = document.getElementById(id);
  /* 每一行（双语时原文、译文各一行）：叠层里最外层的 span，不管它们套在几层 div 里 */
  const lines = layer ? [...layer.querySelectorAll('span')].filter((s) => !s.parentElement?.closest('span')) : [];
  return lines.flatMap((s) => [...s.getClientRects()]).filter((r) => r.width > 1 && r.height > 1).map((r) => ({ x: r.left, y: r.top, w: r.width, h: r.height }));
}, SUBTITLE_LAYER);

/**
 * 字幕区域：所有字幕行（每句画一遍）合起来的范围，主框架坐标。`html(t)` 画出 t 时那一句。
 * @param {import('playwright-core').Page} page @param {{ startMs: number, durMs: number, text: string }[]} cues @param {(t: number) => string} html
 */
export async function subtitleZone(page, cues, html) {
  const seen = new Set();
  let zone = null;
  for (const cue of cues) {
    if (seen.has(cue.text)) continue;
    seen.add(cue.text);
    await page.evaluate(([id, markup]) => { const el = document.getElementById(id); if (el) el.innerHTML = markup; }, [SUBTITLE_LAYER, html((cue.startMs + cue.durMs / 2) / 1000)]);
    for (const r of await subtitleRects(page)) zone = zone ? { x: Math.min(zone.x, r.x), y: Math.min(zone.y, r.y), w: Math.max(zone.x + zone.w, r.x + r.w) - Math.min(zone.x, r.x), h: Math.max(zone.y + zone.h, r.y + r.h) - Math.min(zone.y, r.y) } : r;
  }
  await page.evaluate((id) => { const el = document.getElementById(id); if (el) el.innerHTML = ''; }, SUBTITLE_LAYER);
  return zone;
}

/**
 * 在页面里跑：一个 canvas 自己的像素（不含它下面的页面）在 `region`（页面视口坐标）里的强边缘占比，和同样大小的窗口
 * 在这块 canvas 别处的平均占比。文字只在它那一块细节密；颗粒、噪点、纹理处处一样密（11-08 EP41：全片胶片颗粒误报）。
 */
export async function canvasDetail({ index, region, image = null, area = null }) {
  /* `image` (base64 PNG of `area`, the picture as shown): the same measure over what is actually seen there, a layer
     drawn over the canvas included (adunext-a4 11-08: a dark gradient over a busy 3D card sea calms it) */
  let c, r;
  if (image) {
    const img = new Image();
    img.src = `data:image/png;base64,${image}`;
    await img.decode();
    c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
    c.getContext('2d').drawImage(img, 0, 0);
    r = { left: area.x, top: area.y, width: area.w, height: area.h };
  } else {
    c = document.querySelectorAll('canvas')[index];
    if (!c || !c.width || !c.height) return null;
    r = c.getBoundingClientRect();
  }
  const sx = c.width / r.width, sy = c.height / r.height;
  const w = Math.max(4, region.w * sx), h = Math.max(4, region.h * sy);
  const scale = Math.min(1, 400 / w, 120 / h), W = Math.max(4, Math.round(w * scale)), H = Math.max(4, Math.round(h * scale));
  const t = document.createElement('canvas'); t.width = W; t.height = H;
  const g = t.getContext('2d', { willReadFrequently: true });
  const density = (x, y) => {
    g.clearRect(0, 0, W, H);
    try { g.drawImage(c, x, y, w, h, 0, 0, W, H); } catch { return 0; }
    const { data } = g.getImageData(0, 0, W, H);
    /* brightness over nothing: a transparent pixel is dark, so an overlay's empty parts have no edges */
    const lum = (i) => (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) * data[i + 3] / 255;
    let strong = 0;
    for (let yy = 0; yy < H - 1; yy++) for (let xx = 0; xx < W - 1; xx++) {
      const i = (yy * W + xx) * 4;
      if (Math.abs(lum(i) - lum(i + 4)) + Math.abs(lum(i) - lum(i + W * 4)) > 60) strong++;
    }
    return strong / ((W - 1) * (H - 1));
  };
  const x0 = (region.x - r.left) * sx, y0 = (region.y - r.top) * sy;
  const own = density(x0, y0);
  /* the same window elsewhere on this canvas: a 3 × 3 grid, the window itself left out */
  const others = [];
  for (const fx of [0, 0.5, 1]) for (const fy of [0, 0.5, 1]) {
    const x = Math.max(0, (c.width - w) * fx), y = Math.max(0, (c.height - h) * fy);
    if (Math.abs(x - x0) < w / 2 && Math.abs(y - y0) < h / 2) continue;
    others.push(density(x, y));
  }
  return { own, elsewhere: others.length ? others.reduce((a, b) => a + b, 0) / others.length : 0 };
}

const busy = (detail) => Boolean(detail) && detail.own >= CANVAS_EDGES && detail.own >= CANVAS_CONTRAST * detail.elsewhere;

/**
 * The detail in `region` of the picture as shown (main-page coordinates), against the rest of `box` (the canvas's part of
 * the frame): a screenshot of `box` with the subtitle layer hidden. Null when it cannot be taken (then the canvas's own
 * pixels decide).
 * @param {import('playwright-core').Page} page
 */
async function shownDetail(page, box, region) {
  if (!box) return null;
  const clip = { x: Math.max(0, Math.floor(box.x)), y: Math.max(0, Math.floor(box.y)), w: 0, h: 0 };
  clip.w = Math.ceil(box.x + box.w) - clip.x; clip.h = Math.ceil(box.y + box.h) - clip.y;
  if (clip.w < 4 || clip.h < 4) return null;
  const hide = (hidden) => page.evaluate(([id, on]) => { const el = document.getElementById(id); if (el) el.style.visibility = on ? 'hidden' : ''; }, [SUBTITLE_LAYER, hidden]);
  try {
    await hide(true);
    const png = await page.screenshot({ clip: { x: clip.x, y: clip.y, width: clip.w, height: clip.h }, scale: 'css', type: 'png' });
    return await page.evaluate(canvasDetail, { index: -1, region, image: png.toString('base64'), area: clip });
  } catch { return null; } finally { await hide(false).catch(() => {}); }
}

/**
 * 这一帧（字幕已叠上）里压在字幕上的文字和 canvas（canvas 只在它自己在字幕那一块的细节明显比别处密时才算）。
 * @param {import('playwright-core').Page} page
 * @param {{ x: number, y: number, w: number, h: number }[]} subtitle
 */
export async function overlapsNow(page, subtitle, zone = null) {
  if (!subtitle.length) return [];
  const padded = subtitle.map((r) => ({ x: r.x - PAD, y: r.y - PAD, w: r.w + 2 * PAD, h: r.h + 2 * PAD }));
  /* the subtitle band (full width, from above the highest line to the bottom): words in it beside a line read as a
     second subtitle (EP41), and a longer line covers them */
  const area = zone;
  const lineTop = Math.min(...subtitle.map((r) => r.y)), zoneTop = area ? area.y : lineTop;
  const hits = [];
  for (const frame of page.frames()) {
    if (frame === page.mainFrame()) continue;
    const map = await toMain(frame);
    if (!map || map.decor) continue;
    const found = await frame.evaluate(pageTextBoxes).catch(() => []);
    const from = decodeURIComponent(new URL(frame.url()).pathname).split('/').pop() || frame.url();
    const join = (u, m) => (u ? { x: Math.min(u.x, m.x), y: Math.min(u.y, m.y), w: Math.max(u.x + u.w, m.x + m.w) - Math.min(u.x, m.x), h: Math.max(u.y + u.h, m.y + m.h) - Math.min(u.y, m.y) } : m);
    for (const item of found) {
      let lineArea = 0, zoneArea = 0, lineBox = null, zoneBox = null, canvasBox = null;
      for (const r of item.rects) {
        const mapped = intersect({ x: map.ax * r.x + map.bx, y: map.ay * r.y + map.by, w: map.ax * r.w, h: map.ay * r.h }, map.clip);
        if (!mapped) continue;
        canvasBox = join(canvasBox, mapped);
        for (const s of padded) {
          const hit = intersect(mapped, s);
          if (!hit || hit.w < MIN_SIDE || hit.h < MIN_SIDE) continue;
          lineArea += hit.w * hit.h; lineBox = join(lineBox, mapped);
        }
        const inZone = area && intersect(mapped, area);
        if (inZone && inZone.w >= MIN_SIDE && inZone.h >= MIN_SIDE) { zoneArea += inZone.w * inZone.h; zoneBox = join(zoneBox, mapped); }
      }
      /* on the line shown now; else where the lines go */
      const where = lineBox && lineArea >= MIN_AREA ? 'line' : zoneBox && zoneArea >= MIN_AREA ? 'zone' : null;
      if (!where) continue;
      const union = where === 'line' ? lineBox : zoneBox, area2 = where === 'line' ? lineArea : zoneArea, top = where === 'line' ? lineTop : zoneTop + 12;
      if (item.kind === 'canvas') {
        const region = where === 'zone' ? intersect(union, area) : subtitle.reduce((acc, s) => { const hit = intersect(union, { x: s.x - PAD, y: s.y - PAD, w: s.w + 2 * PAD, h: s.h + 2 * PAD }); return hit && (!acc || hit.w * hit.h > acc.w * acc.h) ? hit : acc; }, null);
        if (!region) continue;
        /* the region back in the page's own coordinates */
        const local = { x: (region.x - map.bx) / map.ax, y: (region.y - map.by) / map.ay, w: region.w / map.ax, h: region.h / map.ay };
        const detail = await frame.evaluate(canvasDetail, { index: item.index, region: local }).catch(() => null);
        if (!busy(detail)) continue;
        /* then what is actually seen there: the canvas with every layer over it (a gradient, a mask), the subtitle not shown */
        const seen = await shownDetail(page, canvasBox, region);
        if (seen && !busy(seen)) continue;
        hits.push({ kind: 'canvas', where, page: from, sel: item.sel, text: '', box: region, area: Math.round(area2), density: Number((seen ?? detail).own.toFixed(3)), up: Math.ceil((region.y + region.h - top + 12) / map.ay) });
        continue;
      }
      /* 文字底边压到字幕上沿以下多少：上移这么多（再留 12 px）就让开；换回页面自己的像素 */
      hits.push({ kind: 'text', where, page: from, sel: item.sel, text: item.text, box: union, area: Math.round(area2), up: Math.ceil((union.y + union.h - top + 12) / map.ay) });
    }
  }
  return hits;
}

/** 在图上画出来：字幕框（虚线）和撞上的元素（红框），放进字幕叠层里一起截图。 */
export function overlapBoxesHtml(subtitle, hits, zone = null) {
  if (!hits.length) return '';
  const rect = (r, style) => `<div style="position:fixed;left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px;box-sizing:border-box;${style}"></div>`;
  return [...(zone ? [rect(zone, 'border-top:1px dashed rgba(255,212,0,.6)')] : []),
    ...subtitle.map((r) => rect({ x: r.x - PAD, y: r.y - PAD, w: r.w + 2 * PAD, h: r.h + 2 * PAD }, 'border:2px dashed #ffd400')),
    ...hits.map((h) => rect(h.box, overlapLevel(h) === 'overlap' ? 'border:3px solid #ff2d55;background:rgba(255,45,85,.12)' : 'border:2px dashed #ff9f0a'))].join('');
}

/**
 * How serious a hit is: `overlap` (words under the line shown: `!`), else `band` (words in the subtitle band beside or
 * just above a line, or busy canvas detail behind it: `~`, lighter).
 */
export const overlapLevel = (hit) => hit.level ?? (hit.where === 'line' && hit.kind === 'text' ? 'overlap' : 'band');

/** One overlap, as `look` and `lint` say it (`count`: lines of one container put together). */
export function overlapLine(t, hit, count = 1) {
  const when = typeof t === 'string' ? t : fmt(t);
  const what = hit.kind === 'canvas' ? `${hit.page} ${hit.sel} (canvas detail ${hit.density})` : `${hit.page} ${hit.sel}${count > 1 ? ` ×${count}` : ''} "${hit.text}"${count > 1 ? ' …' : ''}`;
  if (hit.kind === 'canvas') return `subtitle band ${when}: ${what}: busy detail (likely words) behind the subtitle line makes it hard to read; calm or move that part of the picture`;
  if (hit.where === 'line') return `subtitle overlap ${when}: ${what} runs into the subtitle line (≈${hit.area} px²): move it up ≈${hit.up} px (page px), or place or size it elsewhere`;
  return `subtitle band ${when}: ${what} is in the subtitle band beside or just above the line, where it reads as a second subtitle and a longer line covers it: move it up ≈${hit.up} px (page px), or out of the band`;
}

/** Text for comparing words: no spaces, no punctuation, lower case. @param {string} s */
export const sayable = (s) => String(s ?? '').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '');
/** The longest run two texts share. @param {string} a @param {string} b */
function sharedRun(a, b) {
  let best = 0;
  const prev = new Array(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    let diag = 0;
    for (let j = 1; j <= b.length; j++) {
      const keep = prev[j];
      prev[j] = a[i - 1] === b[j - 1] ? diag + 1 : 0;
      if (prev[j] > best) best = prev[j];
      diag = keep;
    }
  }
  return best;
}
/**
 * ADuDir EP41 (report §4.6): a subtitle saying what the picture already says in words (the same sentence twice on
 * screen): at least 5 of the same characters in a row, and most of the shorter of the two. @param {string} cue @param {string} words
 */
export function repeats(cue, words) {
  const a = sayable(cue), b = sayable(words);
  if (a.length < 4 || b.length < 4) return false;
  const run = sharedRun(a, b);
  if (run >= 5 && run >= 0.6 * Math.min(a.length, b.length)) return true;
  /* ADuDir (EP41 report): the same words a little reordered or with one changed (「涨粉六万的秘诀」 / 「秘诀：涨粉六万」):
     most of the shorter one's character pairs are the longer one's */
  return Math.min(a.length, b.length) >= 6 && pairOverlap(a, b) >= 0.6;
}
/** Of the shorter text's character pairs, the share the other has. @param {string} a @param {string} b */
function pairOverlap(a, b) {
  const pairs = (/** @type {string} */ t) => { const out = new Set(); const c = [...t]; for (let i = 0; i + 1 < c.length; i++) out.add(c[i] + c[i + 1]); return out; };
  const [x, y] = a.length <= b.length ? [pairs(a), pairs(b)] : [pairs(b), pairs(a)];
  if (!x.size) return 0;
  let n = 0;
  for (const p of x) if (y.has(p)) n++;
  return n / x.size;
}

/**
 * The words on the picture now (each page's visible text, cut by the frame it is drawn in): `[{ page, sel, text }]`.
 * @param {import('playwright-core').Page} page
 */
export async function wordsNow(page) {
  const out = [];
  for (const frame of page.frames()) {
    if (frame === page.mainFrame()) continue;
    const map = await toMain(frame);
    if (!map) continue;
    const from = decodeURIComponent(new URL(frame.url()).pathname).split('/').pop() || frame.url();
    /* ADuDir (EP41 report): an element's words whole (its text nodes and its children's, in order: a title with a
       <span> inside is one sentence), so a subtitle is compared with the sentence the picture shows */
    /** @type {{ page: string, sel: string, text: string }[]} */
    const here = [];
    for (const item of await frame.evaluate(pageTextBoxes).catch(() => [])) {
      if (item.kind !== 'text' || !item.text?.trim()) continue;
      const seen = item.rects.some((r) => intersect({ x: map.ax * r.x + map.bx, y: map.ay * r.y + map.by, w: map.ax * r.w, h: map.ay * r.h }, map.clip));
      if (!seen) continue;
      const said = item.full ?? item.text, last = here.at(-1);
      if (last && (item.sel === last.sel || item.sel.startsWith(`${last.sel} > `))) last.text += ` ${said}`;
      else here.push({ page: from, sel: item.sel, text: said });
    }
    out.push(...here);
  }
  return out;
}

/**
 * ADuDir EP41 (c5 11-09): every run of a page's own text on the picture now, in the film's px (cut by the frames it is
 * drawn in): what the picture measure (adudir-picture-overlap.mjs) does not say again, and names by.
 * @param {import('playwright-core').Page} page
 * @returns {Promise<{ page: string, sel: string, text: string, box: { x: number, y: number, w: number, h: number } }[]>}
 */
export async function textBoxesNow(page) {
  const out = [];
  for (const frame of page.frames()) {
    if (frame === page.mainFrame()) continue;
    const map = await toMain(frame);
    if (!map) continue;
    const from = decodeURIComponent(new URL(frame.url()).pathname).split('/').pop() || frame.url();
    for (const item of await frame.evaluate(pageTextBoxes).catch(() => [])) {
      if (item.kind !== 'text') continue;
      for (const r of item.rects) {
        const box = intersect({ x: map.ax * r.x + map.bx, y: map.ay * r.y + map.by, w: map.ax * r.w, h: map.ay * r.h }, map.clip);
        if (box) out.push({ page: from, sel: item.sel, text: item.text, box });
      }
    }
  }
  return out;
}
