// ADuDir: read-only element inventory and visibility timing for code pages. Author code
// runs only in a separate, offline Chromium context, never in Node or the live preview.
// The result is a person's view of the page: its words, pictures and videos, each with
// the intervals it is seen, addressed by the same selectors the stage and overrides use
// (a same-origin child frame's element is `<frame selector> >>> <selector inside it>`).
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rename, stat, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { extname, join } from 'node:path';
import { FilmPage, launch } from '../../src/host.mjs';
import { isPage } from '../../src/film-doc.mjs';
import { inProject } from './files.mjs';
import { readProjectSettings } from './project-settings.mjs';

export const DOM_TIMING_VERSION = 'adudir-dom-elements/9';
const pending = new Map(), cache = new Map();
let queue = Promise.resolve();
const CODE = new Set(['.html', '.htm', '.js', '.mjs', '.css', '.json', '.svg']);
// Hash the source bundle, including imported styles/JSON, rather than just the
// entry HTML. No cache is accepted after a source change during analysis.
async function sourceVersion(root) {
  const hash = createHash('sha256').update(DOM_TIMING_VERSION); let bytes = 0, files = 0, entries = 0;
  async function walk(dir, depth = 0) {
    if (depth > 20) throw Error('页面目录过深');
    for (const item of (await readdir(join(root, dir), { withFileTypes: true })).sort((a,b) => a.name.localeCompare(b.name))) {
      if (++entries > 100000) throw Error('页面资源过多');
      if (item.name.startsWith('.') || item.name === 'node_modules') continue;
      const rel = dir ? dir + '/' + item.name : item.name;
      if (item.isDirectory()) await walk(rel, depth + 1);
      else if (item.isFile() && CODE.has(extname(rel).toLowerCase()) && rel !== 'composition.html') {
        const file = inProject(root, rel); if (!file) throw Error('页面源路径无效');
        const info = await stat(file); bytes += info.size;
        if (++files > 4096 || bytes > 64 * 1024 * 1024) throw Error('页面源超出自动分析范围');
        hash.update(rel).update('\0').update(await readFile(file)).update('\0');
      } else if (item.isSymbolicLink() && CODE.has(extname(rel).toLowerCase())) throw Error('页面源链接不支持自动分析');
    }
  }
  await walk(''); return hash.digest('hex');
}

/** The frame grid step: every frame for short pages, about ten looks a second (at most `maxSamples`) for long ones. */
export function timingStep(frames, fps, maxSamples = 3600, exactFrames = 1800) {
  if (!(frames > 0)) return 1;
  if (frames <= exactFrames) return 1;
  return Math.max(1, Math.ceil(fps / 10), Math.ceil(frames / maxSamples));
}

/** Ranges of one element: neighbours joined across one missed look, flicker under `min` seconds dropped. */
export function tidyRanges(ranges, gap, min) {
  const out = [];
  for (const [a, b] of [...ranges].sort((x, y) => x[0] - y[0])) {
    const last = out.at(-1);
    if (last && a - last[1] <= gap + 1e-9) last[1] = Math.max(last[1], b); else out.push([a, b]);
  }
  return out.filter(([a, b]) => b - a >= min - 1e-9);
}

/**
 * Browser-only. Looks at the page on a frame grid (`timingStep`) and returns its meaningful elements: text owners
 * (an element whose own words are drawn), pictures, videos, canvases and background pictures, inside same-origin
 * child frames too. Containers are never items. Each item: `{ at, n?, tag, kind, label, ranges }` where `kind` is
 * text | caption | image | video and ranges are page seconds.
 * ADuDir 11-08: `samples` — what the page itself marks as still showing the template's own sample or placeholder
 * (`data-film-sample`, its value a hint such as 「人物照片」): `{ at, n?, label, ranges }`, seen at more than 5% opacity.
 * A template sets and removes the mark as the person's own material is bound; nothing is guessed from file names.
 * ADuDir 11-09: `cuts` — words a viewer cannot read whole because they do not fit (the person's longer line in a
 * template's text box): cut by a box that hides its overflow (`why: 'box'`) or by the stage's edge (`'edge'`), still,
 * for at least half a second and two fifths of the time they show: `{ at, n?, label, why, ranges }`. Words on their
 * way in or out through a mask (they move), a ticker, a faint watermark, a giant ornament at the edge are not cuts.
 */
export async function measureDOMTiming({ fps, base = '', maxSamples = 3600, exactFrames = 1800, maxLeaves = 4000, maxItems = 600, clipEnd = 0, overrides = [] }) {
  // Explicit author timing is authoritative; the live stage already reads it (its sample marks and cut words are still
  // looked for: an assistant's page declares its shots, and its words are what may not fit).
  const declared = Boolean(document.querySelector('[data-film-ranges]'));
  // an assistant's scene page (EP41) has no length of its own: the film plays it to its clip's end (`#t=0,7.5`); only a
  // declared page is looked at that long, so a page without fixed time still says so (its elements are not guessed)
  const own = Number(window.film?.duration), duration = !(own > 0) && declared && clipEnd > 0 ? clipEnd : own, frames = Math.ceil(duration * fps - .001);
  if (declared && !(duration > 0 && Number.isFinite(duration) && frames <= 3600 * fps)) return { fps, duration, frames: 0, step: 1, items: [], declared: true };
  // 11-08 走查: one message for two causes read as if the page were too long (EP41's endless HUD page): each said as it is
  if (!(duration > 0 && Number.isFinite(duration))) throw Error('页面没有固定时长，没有自动拆出画面元素');
  if (frames > 3600 * fps) throw Error('页面超过 1 小时，没有自动拆出画面元素');
  const step = frames <= exactFrames ? 1 : Math.max(1, Math.ceil(fps / 10), Math.ceil(frames / maxSamples));
  const SKIP = new Set(['script', 'style', 'link', 'meta', 'template', 'noscript', 'title', 'head', 'defs', 'symbol', 'clippath', 'mask', 'pattern', 'marker', 'lineargradient', 'radialgradient', 'filter', 'metadata', 'desc']);
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const SVG_TEXT = new Set(['text', 'tspan', 'textpath']);
  /* the stage's selector rules (stage.js selectorOf/stepOf), so a measured element is the stage's element */
  const stepOf = el => {
    const tag = el.localName, classes = [...el.classList].filter(c => /^[A-Za-z_][\w-]*$/.test(c)).slice(0, 3);
    const named = tag + classes.map(c => '.' + CSS.escape(c)).join('');
    const siblings = [...el.parentElement.children];
    if (siblings.filter(c => c.tagName === el.tagName && classes.every(k => c.classList.contains(k))).length === 1) return named;
    return `${named}:nth-of-type(${siblings.filter(c => c.tagName === el.tagName).indexOf(el) + 1})`;
  };
  const localSelector = el => {
    const doc = el.ownerDocument;
    if (el.id && doc.querySelectorAll('#' + CSS.escape(el.id)).length === 1) return '#' + CSS.escape(el.id);
    const parent = el.parentElement;
    if (!parent || el === doc.body) return el.localName;
    return `${parent === doc.body ? 'body' : localSelector(parent)} > ${stepOf(el)}`;
  };
  const hostOf = doc => { try { return doc.defaultView?.frameElement ?? null; } catch { return null; } };
  const located = new WeakMap();
  /** `{ at, n? }` as the stage names it: frame selectors joined by ` >>> `, `n` among the innermost matches. */
  const locate = el => {
    if (located.has(el)) return located.get(el);
    const doc = el.ownerDocument, host = doc === document ? null : hostOf(doc);
    const local = localSelector(el), outer = host ? locate(host) : null;
    if (host && (!outer || outer.n)) { located.set(el, null); return null; } // a frame named by a match number cannot be stepped into
    const all = [...doc.querySelectorAll(local)], n = all.length > 1 ? all.indexOf(el) + 1 : 0;
    const out = { at: outer ? `${outer.at} >>> ${local}` : local, ...(n ? { n } : {}) };
    located.set(el, out); return out;
  };
  const words = el => [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.data).join('').replace(/\s+/g, ' ').trim();
  /* ADuDir: a line drawn as inline word or letter spans (607's highlighted caption, ASR words of any length) is one
     element, as the stage takes a click on one of its spans (stage.js unitOfLine) */
  const UNIT_TAGS = new Set(['span', 'b', 'i', 'em', 'strong', 'u', 'mark']);
  const unitLine = el => { const kids = [...el.children].filter(ch => ch.localName !== 'br'); return kids.length >= 2 && !words(el)
    && kids.every(ch => UNIT_TAGS.has(ch.localName) && !ch.children.length && (el.ownerDocument.defaultView.getComputedStyle(ch).display || 'inline').startsWith('inline')); };
  const onlyBreaks = el => [...el.children].every(ch => ch.localName === 'br');
  const textOf = el => onlyBreaks(el) ? (el.textContent ?? '').replace(/\s+/g, ' ').trim() : words(el);
  const short = (s, n = 40) => s.length <= n ? s : s.slice(0, n) + '…';
  const fileName = src => { const name = String(src || '').startsWith('data:') ? '' : String(src || '').split(/[?#]/)[0].split('/').pop(); try { return decodeURIComponent(name || ''); } catch { return name || ''; } };
  /** ADuDir: a picture's own file, project relative (its timeline thumbnail), when the project serves it. */
  const sources = new WeakMap();
  const picture = (el, src) => { try { const abs = new URL(src, el.ownerDocument.baseURI).href.split(/[?#]/)[0]; if (base && abs.startsWith(base)) sources.set(el, decodeURIComponent(abs.slice(base.length)).replace(/^\/+/, '')); } catch { /* none */ } };
  /** What in a document is an element a person would name: its own words, a picture, a video. Per document, cached. */
  const leavesOf = new WeakMap();
  const leaves = doc => {
    const known = leavesOf.get(doc);
    if (known && known.count === doc.getElementsByTagName('*').length && known.list.every(leaf => leaf.el.isConnected)) return known.list;
    const list = [], seen = new Set(), win = doc.defaultView;
    const add = (el, kind, label) => { if (!seen.has(el)) { seen.add(el); list.push({ el, kind, label }); } };
    for (const el of doc.body ? doc.body.getElementsByTagName('*') : []) {
      const tag = el.localName.toLowerCase();
      if (SKIP.has(tag) || el.closest('script,style,template,noscript,defs,symbol,clipPath,mask,pattern,marker')) continue;
      if (el.namespaceURI === SVG_NS && SVG_TEXT.has(tag)) {
        if (tag === 'text' && el.textContent.trim()) add(el, 'text', null);
        continue;
      }
      if (tag === 'img' || tag === 'picture') { if (tag === 'img') { add(el, 'image', (el.getAttribute('alt') || '').trim() || (el.getAttribute('title') || '').trim() || fileName(el.getAttribute('src')) || '图片'); picture(el, el.currentSrc || el.src); } continue; }
      if (tag === 'video') { add(el, 'video', (el.getAttribute('aria-label') || '').trim() || fileName(el.getAttribute('src') || el.querySelector('source')?.getAttribute('src')) || '视频'); continue; }
      if (tag === 'canvas') { const named = (el.getAttribute('aria-label') || el.getAttribute('title') || '').trim(); add(el, 'image', named || '画布'); if (!named) list.at(-1).plain = true; continue; }
      if (tag === 'iframe') continue;
      if (tag === 'svg' && el.namespaceURI === SVG_NS && !el.parentElement?.closest('svg') && !el.querySelector('text')) {
        const named = (el.getAttribute('aria-label') || el.querySelector('title')?.textContent || '').trim();
        if (named) add(el, 'image', named); // an unnamed vector (an ink stroke, an ornament) is decoration
        continue;
      }
      if (el.namespaceURI === SVG_NS) continue;
      const own = words(el);
      if (own) {
        // a word split into letter spans (a typewriter, a bounce) is its parent's line, not dozens of letters
        const parent = el.parentElement;
        if (parent && parent !== doc.body && !words(parent) && ((([...own].length <= 2 && parent.children.length >= 3
          && [...parent.children].every(ch => !ch.children.length && [...(ch.textContent ?? '').trim()].length <= 2)) || unitLine(parent)))) add(parent, 'text', short((parent.textContent ?? '').replace(/\s+/g, ' ').trim()));
        else add(el, 'text', null);
        continue;
      }
      if (!el.children.length) {
        const bg = win.getComputedStyle(el).backgroundImage;
        const url = bg && bg !== 'none' && /url\(\s*['"]?([^'")]+)/.exec(bg);
        if (url && el.offsetWidth >= 24 && el.offsetHeight >= 24) { add(el, 'image', (el.getAttribute('aria-label') || '').trim() || fileName(url[1]) || '图片'); picture(el, url[1]); }
      }
    }
    // an unnamed canvas is the content only on a page that draws everything in it; elsewhere it is a backdrop
    const content = list.some(leaf => !leaf.plain);
    if (content) for (let i = list.length - 1; i >= 0; i--) if (list[i].plain) list.splice(i, 1);
    if (list.length > maxLeaves) list.length = maxLeaves;
    leavesOf.set(doc, { count: doc.getElementsByTagName('*').length, list });
    return list;
  };
  /** Same-origin documents drawn now: a child frame hidden by its host is skipped with everything in it. */
  const documents = () => {
    const out = [];
    const visit = doc => {
      if (!doc?.body) return;
      out.push(doc);
      for (const frame of doc.getElementsByTagName('iframe')) {
        let child = null; try { child = frame.contentDocument; } catch { /* another origin: one picture */ }
        if (!child?.body) continue;
        const s = doc.defaultView.getComputedStyle(frame);
        if (s.display === 'none' || s.visibility !== 'visible' || Number(s.opacity) <= .002) continue;
        visit(child);
      }
    };
    visit(document); return out;
  };
  const items = new Map(), texts = new Map(), nodes = new Map(), rebuilt = new Set();
  // a copy drawn exactly over another with the same words (a shadow or outline layer) is not a second element:
  // per key, how many looks it was such a copy, and how many it was seen at all
  const copies = new Map(), looks = new Map();
  let truncated = false;
  const keep = (key, start, end) => { const item = items.get(key); if (item.ranges.length < 256) item.ranges.push([start, end]); else truncated = true; };
  let open = new Map(); // key → start
  const marks = new Map(), openMarks = new Map(); // sample marks: key → { at, n?, label, ranges }, key → start
  /* ADuDir 11-09: the clip's overrides (a person's or an assistant's words, styles, page parameters in composition.html)
     applied as the film's timeline applies them (src/overrides.mjs): what is measured is what the film shows, so a line
     an assistant shortened there is no longer reported as cut, and the element lists say the words on screen */
  const tweaks = Array.isArray(overrides) ? overrides.filter((o) => o && typeof o === 'object' && 'at' in o) : [];
  const tweak = tweaks.length ? await import(new URL('__film/overrides.mjs', location.href).href).catch(() => null) : null;
  const tweaked = tweak ? { win: window, touched: new Map(), found: [], overrides: tweaks } : null;
  for (const o of tweaks) if ((o.at === ':root' || o.at === 'html') && !o.n && !o.when && o.style)
    for (const [k, v] of Object.entries(o.style)) if (k.startsWith('--')) document.documentElement.style.setProperty(k, String(v), 'important');
  // words that do not fit: key → { at, n?, label, why, ranges, looks, places: position → looks }, key → start
  const cuts = new Map(), openCuts = new Map();
  /** where an element's words are drawn: its own text (the letters a split line is drawn in, for one built of spans) */
  const wordsBox = (e, whole) => {
    const range = e.ownerDocument.createRange();
    if (whole) { range.selectNodeContents(e); const r = range.getBoundingClientRect(); return r.width > 1 && r.height > 1 ? r : null; }
    let box = null;
    for (const node of e.childNodes) {
      if (node.nodeType !== 3 || !node.data.trim()) continue;
      range.selectNodeContents(node); const r = range.getBoundingClientRect();
      if (!(r.width > 1 && r.height > 1)) continue;
      box = box ? { left: Math.min(box.left, r.left), top: Math.min(box.top, r.top), right: Math.max(box.right, r.right), bottom: Math.max(box.bottom, r.bottom) } : { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    }
    return box;
  };
  const beyond = (r, left, top, right, bottom) => r.left < left - 2 || r.top < top - 2 || r.right > right + 2 || r.bottom > bottom + 2;
  /* lines a box scrolls past its edges (the box is scrolled, or a list inside it is moved: a code panel) are cut there by
     design (as look's cutText, 78 11-09) */
  const scrolled = (e, style) => {
    for (let at = e.parentElement; at && at !== e.ownerDocument.documentElement; at = at.parentElement) {
      const s = style(at);
      if (/hidden|clip/.test(s.overflowX + s.overflowY)) return Boolean(at.scrollTop || at.scrollLeft);
      if (s.transform !== 'none' && at.children.length >= 2) { const m = new DOMMatrixReadOnly(s.transform); if (m.m41 || m.m42) return true; }
    }
    return false;
  };
  for (let f = 0; f < frames; f += step) {
    const t = f / fps; if (tweaked) tweak.beforeOverrideFrame(tweaked, tweaks, t);
    window.filmHost?.time?.(t); await window.film.frame(t); window.filmHost?.settle?.(t);
    if (tweaked) tweak.override(tweaked, tweaks, t);
    const seenNow = new Set(), drawn = new Map(), seenMarks = new Set(), seenCuts = new Set();
    for (const doc of documents()) {
      const win = doc.defaultView, styles = new Map(), alphas = new Map();
      const style = e => { let s = styles.get(e); if (!s) styles.set(e, s = win.getComputedStyle(e)); return s; };
      const host = doc === document ? null : hostOf(doc);
      const hostBox = host ? host.getBoundingClientRect() : null;
      const alpha = e => {
        if (!e || e === doc.documentElement) return 1;
        let a = alphas.get(e);
        if (a === undefined) { const s = style(e); a = s.display === 'none' ? 0 : Number(s.opacity) * alpha(e.parentElement); alphas.set(e, a); }
        return a;
      };
      const vw = win.innerWidth, vh = win.innerHeight;
      /** what the boxes around the element seen last let show (those that hide their overflow), for cut words */
      let clip = null;
      /** the element's box when it is seen now (shown, more opaque than `least`, not clipped away), else null */
      const seen = (e, least) => {
        if (!e.isConnected) return null;
        const s = style(e);
        if (s.visibility !== 'visible' || alpha(e) <= least) return null;
        const box = e.getBoundingClientRect();
        if (box.width < 2 || box.height < 2) return null;
        let left = -Infinity, top = -Infinity, right = Infinity, bottom = Infinity;
        const shows = () => Math.min(vw, box.right, right) - Math.max(0, box.left, left) >= 1 && Math.min(vh, box.bottom, bottom) - Math.max(0, box.top, top) >= 1;
        let ok = shows();
        for (let at = e.parentElement; ok && at && at !== doc.documentElement; at = at.parentElement) {
          const ps = style(at);
          if (/hidden|clip/.test(ps.overflowX + ps.overflowY)) {
            const r = at.getBoundingClientRect();
            if (/hidden|clip/.test(ps.overflowX)) { left = Math.max(left, r.left); right = Math.min(right, r.right); }
            if (/hidden|clip/.test(ps.overflowY)) { top = Math.max(top, r.top); bottom = Math.min(bottom, r.bottom); }
            ok = shows();
          }
        }
        clip = { left, top, right, bottom };
        return ok && !(hostBox && (hostBox.width < 2 || hostBox.height < 2)) ? box : null;
      };
      for (const e of doc.querySelectorAll('[data-film-sample]')) {
        if (!seen(e, .05)) continue;
        const where = locate(e); if (!where) continue;
        const key = `${where.at}\n${where.n ?? ''}`, hint = (e.getAttribute('data-film-sample') || '').replace(/\s+/g, ' ').trim().slice(0, 24);
        if (!marks.has(key)) { if (marks.size >= 200) { truncated = true; continue; } marks.set(key, { at: where.at, ...(where.n ? { n: where.n } : {}), label: hint, ranges: [] }); }
        else if (hint && !marks.get(key).label) marks.get(key).label = hint;
        seenMarks.add(key);
        if (!openMarks.has(key)) openMarks.set(key, t);
      }
      for (const leaf of leaves(doc)) {
        const e = leaf.el;
        const box = seen(e, .002);
        if (!box) continue;
        const s = style(e);
        if (leaf.kind === 'text' && parseFloat(s.fontSize) < 8) continue;
        const where = locate(e); if (!where) continue;
        const label = leaf.label ?? short(textOf(e) || (e.textContent ?? '').replace(/\s+/g, ' ').trim());
        if (!label) continue;
        const key = `${where.at}\n${where.n ?? ''}\n${leaf.kind === 'text' ? label : ''}`;
        if (!items.has(key)) {
          if (items.size >= maxItems * 4) { truncated = true; continue; }
          items.set(key, { at: where.at, ...(where.n ? { n: where.n } : {}), tag: e.localName.toLowerCase(), kind: leaf.kind, label, ...(sources.has(e) ? { src: sources.get(e) } : {}), ranges: [] });
          if (leaf.kind === 'text') { const id = `${where.at}\n${where.n ?? ''}`; texts.set(id, (texts.get(id) ?? 0) + 1); }
        }
        // an element the page builds anew while it plays (a subtitle line rebuilt per cue) is a caption, not a fixed title
        const id = `${where.at}\n${where.n ?? ''}`, was = nodes.get(id);
        if (was && was !== e) rebuilt.add(id); nodes.set(id, e);
        if (!seenNow.has(key)) {
          looks.set(key, (looks.get(key) ?? 0) + 1);
          const place = `${leaf.kind}\n${label}\n${Math.round(box.left + (hostBox?.left ?? 0))},${Math.round(box.top + (hostBox?.top ?? 0))},${Math.round(box.width)},${Math.round(box.height)}`;
          const first = drawn.get(place);
          if (first && first !== key) copies.set(key, (copies.get(key) ?? 0) + 1); else drawn.set(place, key);
        }
        seenNow.add(key);
        if (!open.has(key)) open.set(key, t);
        // words that do not fit where they are drawn (a faint watermark or a giant ornament is decoration, not words to read)
        if (leaf.kind === 'text' && alpha(e) >= .35 && parseFloat(s.fontSize) <= .18 * Math.min(vw, vh)) {
          const words = wordsBox(e, leaf.label != null), area = clip;
          // the part its boxes let show is what the stage's edge can cut: a line a panel hides runs past the edge unseen
          const shown = words && { left: Math.max(words.left, area.left), top: Math.max(words.top, area.top), right: Math.min(words.right, area.right), bottom: Math.min(words.bottom, area.bottom) };
          const why = !shown || shown.right - shown.left <= 1 || shown.bottom - shown.top <= 1 ? ''
            : beyond(shown, 0, 0, vw, vh) ? 'edge' : beyond(words, area.left, area.top, area.right, area.bottom) && !scrolled(e, style) ? 'box' : '';
          if (why) {
            if (!cuts.has(key) && cuts.size < 200) cuts.set(key, { at: where.at, ...(where.n ? { n: where.n } : {}), label, why, ranges: [], looks: 0, places: new Map() });
            const cut = cuts.get(key);
            if (cut) {
              if (why === 'box') cut.why = 'box';
              cut.looks++;
              const place = `${Math.round(words.left / 3)},${Math.round(words.top / 3)}`;
              if (cut.places.has(place) || cut.places.size < 64) cut.places.set(place, (cut.places.get(place) ?? 0) + 1);
              seenCuts.add(key);
              if (!openCuts.has(key)) openCuts.set(key, t);
            }
          }
        }
      }
    }
    for (const [key, start] of open) if (!seenNow.has(key)) { keep(key, start, t); open.delete(key); }
    for (const [key, start] of openMarks) if (!seenMarks.has(key)) { const mark = marks.get(key); if (mark.ranges.length < 256) mark.ranges.push([start, t]); openMarks.delete(key); }
    for (const [key, start] of openCuts) if (!seenCuts.has(key)) { const cut = cuts.get(key); if (cut.ranges.length < 256) cut.ranges.push([start, t]); openCuts.delete(key); }
  }
  for (const [key, start] of open) keep(key, start, duration);
  for (const [key, start] of openMarks) { const mark = marks.get(key); if (mark.ranges.length < 256) mark.ranges.push([start, duration]); }
  for (const [key, start] of openCuts) { const cut = cuts.get(key); if (cut.ranges.length < 256) cut.ranges.push([start, duration]); }
  const gap = step / fps, min = Math.max(step / fps, .1);
  // (tidyRanges, inline: this function runs in the page)
  const tidyRanges = (ranges, gap, min) => { const out = []; for (const [a, b] of [...ranges].sort((x, y) => x[0] - y[0])) { const last = out.at(-1); if (last && a - last[1] <= gap + 1e-9) last[1] = Math.max(last[1], b); else out.push([a, b]); } return out.filter(([a, b]) => b - a >= min - 1e-9); };
  /* 总指挥 11-17 (613 第 1 镜评论卡打字：154 句半截字幕): words typed into one element one after another — each the one
     before with more added (or some taken away as it is typed again), shown straight after it — are one line: the whole
     line, for all the time it was being typed. What is counted toward 「a caption」 is then the lines, not their steps */
  const bare = label => label.replace(/[\s|▌▍▎▏█_…]+$/u, '');
  const firstSeen = item => Math.min(...item.ranges.map(r => r[0])), lastSeen = item => Math.max(...item.ranges.map(r => r[1]));
  const byElement = new Map();
  for (const [key, item] of items) if (item.kind === 'text' && item.ranges.length) {
    const id = `${item.at}\n${item.n ?? ''}`;
    if (!byElement.has(id)) byElement.set(id, []);
    byElement.get(id).push([key, item]);
  }
  for (const [id, list] of byElement) {
    if (list.length < 2) continue;
    list.sort(([, a], [, b]) => firstSeen(a) - firstSeen(b));
    const lines = [];
    let line = null, last = null;
    for (const entry of list) {
      const text = bare(entry[1].label);
      // (the same words with and without a blinking caret are one step)
      const typed = line && last && text && last.text && (text.startsWith(last.text) || last.text.startsWith(text)) && firstSeen(entry[1]) - last.end <= 2 * gap + 1e-9;
      if (typed) line.push(entry); else lines.push(line = [entry]);
      last = { text, end: lastSeen(entry[1]) };
    }
    for (const steps of lines) {
      if (steps.length < 2) continue;
      // the longest, named without a caret
      const caret = item => /[|▌▍▎▏█_]$/u.test(item.label);
      const whole = steps.reduce((a, b) => { const d = bare(b[1].label).length - bare(a[1].label).length; return d > 0 || (d === 0 && caret(a[1]) && !caret(b[1])) ? b : a; })[1];
      for (const [key, item] of steps) if (item !== whole) { whole.ranges.push(...item.ranges); items.delete(key); }
    }
    texts.set(id, lines.length);
  }
  const out = [], kept = new Map(); // key → the element's seconds shown
  for (const [key, item] of items) {
    if ((copies.get(key) ?? 0) >= (looks.get(key) ?? 0) && looks.get(key)) continue; // always a copy of another
    item.ranges = tidyRanges(item.ranges, gap, min).map(([a, b]) => [Math.round(a * 1000) / 1000, Math.round(b * 1000) / 1000]);
    if (!item.ranges.length) continue;
    // a typing caret blinking on its own (▍ |) is no words
    if (item.kind === 'text' && !bare(item.label)) continue;
    // the same element showing many different words in turn is a caption line, not one title
    if (item.kind === 'text' && ((texts.get(`${item.at}\n${item.n ?? ''}`) ?? 0) >= 4 || rebuilt.has(`${item.at}\n${item.n ?? ''}`))) item.kind = 'caption';
    // a running clock (00:12) or a tape of digits is the template's machinery, not words a person wrote
    if (/^[\d\s:.,/%+-]+$/.test(item.label) && (item.kind === 'caption' || (texts.get(`${item.at}\n${item.n ?? ''}`) ?? 0) >= 2 || item.label.replace(/\D/g, '').length > 6)) continue;
    out.push(item); kept.set(key, item.ranges.reduce((sum, [a, b]) => sum + b - a, 0));
  }
  out.sort((a, b) => a.ranges[0][0] - b.ranges[0][0] || a.at.localeCompare(b.at));
  if (out.length > maxItems) { out.length = maxItems; truncated = true; }
  const samples = [...marks.values()].map(mark => ({ ...mark, ranges: tidyRanges(mark.ranges, gap, min).map(([a, b]) => [Math.round(a * 1000) / 1000, Math.round(b * 1000) / 1000]) }))
    .filter(mark => mark.ranges.length).sort((a, b) => a.ranges[0][0] - b.ranges[0][0] || a.at.localeCompare(b.at));
  const cutWords = [], listed = new Set(out.map(item => `${item.at}\n${item.n ?? ''}\n${item.kind === 'text' || item.kind === 'caption' ? item.label : ''}`));
  for (const [key, cut] of cuts) {
    if (!kept.has(key) || !listed.has(key)) continue;
    const ranges = tidyRanges(cut.ranges, gap, min), long = ranges.reduce((sum, [a, b]) => sum + b - a, 0);
    // still where it is cut (not passing through a mask or running as a ticker), for long enough to be read
    if (long < Math.max(.5, .4 * kept.get(key)) - 1e-9 || Math.max(...cut.places.values()) < .6 * cut.looks) continue;
    cutWords.push({ at: cut.at, ...(cut.n ? { n: cut.n } : {}), label: cut.label, why: cut.why, ranges: ranges.map(([a, b]) => [Math.round(a * 1000) / 1000, Math.round(b * 1000) / 1000]) });
  }
  cutWords.sort((a, b) => a.ranges[0][0] - b.ranges[0][0] || a.at.localeCompare(b.at));
  return { fps, duration, frames, step, items: declared ? [] : out, ...(declared ? { declared: true } : {}), ...(samples.length ? { samples } : {}), ...(cutWords.length ? { cuts: cutWords } : {}), ...(truncated && !declared ? { truncated: true } : {}) };
}

const diskDir = () => join(process.env.ADUDIR_MOTION_HOME || join(homedir(), '.adudir-motion'), 'dom-timing');
async function readDisk(key) {
  try { const value = JSON.parse(await readFile(join(diskDir(), createHash('sha256').update(key).digest('hex') + '.json'), 'utf8')); return value?.key === key ? value.result : undefined; } catch { return undefined; }
}
async function writeDisk(key, result) {
  try {
    const dir = diskDir(), file = join(dir, createHash('sha256').update(key).digest('hex') + '.json');
    await mkdir(dir, { recursive: true }); await writeFile(file + '.tmp', JSON.stringify({ key, result })); await rename(file + '.tmp', file);
  } catch { /* a cache only */ }
}

/**
 * Native host only; no writes to the project, credentials, models or network services. Answers at once: a cached
 * inventory, or `domTimingPending` while it is measured in the background (the caller asks again), or the reason it
 * could not be measured (`domTimingError`). `options.wait` waits for the measurement instead (tests, CLI).
 */
export async function readDOMTimingControls(root, base, film, id, { wait = false, timeoutMs = 240000 } = {}) {
  const clip = film?.tracks?.flatMap(t => t.clips).find(c => c.id === id);
  if (!clip || !isPage(clip.src) || !inProject(root, clip.src)) return null;
  const fps = (await readProjectSettings(root)).fps ?? 60;
  let version;
  try { version = await sourceVersion(root); } catch (error) { return { clip: id, src: clip.src, base: '', groups: [], domTiming: null, domTimingError: String(error?.message ?? error) }; }
  // the clip's end in its page (`#t=a,b`, read as `time`): the length a scene page without one of its own is played to
  const clipEnd = Array.isArray(clip.time) && Number(clip.time[1]) > 0 ? Number(clip.time[1]) : 0;
  const overrides = Array.isArray(clip.overrides) ? clip.overrides : [];
  const key = JSON.stringify([DOM_TIMING_VERSION, clip.src.split(/[?#]/)[0], film.stage?.w ?? 1920, film.stage?.h ?? 1080, fps, version, clipEnd, overrides]);
  const wrap = known => ({ clip: id, src: clip.src, base: version, groups: [], domTiming: known?.result ?? null,
    ...(known ? (known.result ? {} : { domTimingError: known.error || '页面元素无法自动识别' }) : { domTimingPending: true }) });
  let known = cache.get(key);
  if (!known) { const disk = await readDisk(key); if (disk !== undefined) cache.set(key, known = { at: Date.now(), result: disk, error: disk ? '' : '页面元素无法自动识别' }); }
  if (known && (known.result || Date.now() - known.at < 60000)) return wrap(known);
  if (!pending.has(key)) {
    const work = queue.then(async () => {
      let browser, timer, cancelled = false;
      try {
        const job = (async () => {
          browser = await launch();
          if (cancelled) { await browser.close(); throw Error('页面时序分析已取消'); }
          const page = await FilmPage.open(browser, base, clip.src.split('/').map(encodeURIComponent).join('/'), {
            offline: true, waitMs: 5000, readyMs: 20000,
            viewport: { width: film.stage?.w ?? 1920, height: film.stage?.h ?? 1080 },
          });
          const result = await page.page.evaluate(measureDOMTiming, { fps, base: String(base), clipEnd, overrides });
          // A blocked optional font already uses the same browser fallback as the live page.
          if (page.problems.some(p => p.kind === 'error' || p.kind === 'request' && !/\.(?:ttf|otf|woff2?)(?:[?#]|$)/i.test(p.message))) throw Error('页面资源或运行失败');
          if (await sourceVersion(root) !== version) throw Error('分析期间页面源已更新');
          return result;
        })();
        job.catch(() => {});
        const result = await Promise.race([job, new Promise((_, reject) => { timer = setTimeout(() => reject(Error('页面元素识别超时')), timeoutMs); })]);
        cache.set(key, { at: Date.now(), result, error: '' }); await writeDisk(key, result); return result;
      } catch (error) {
        const message = String(error?.message ?? error).replace(/^page\.evaluate: (?:Error: )?/, '').split('\n')[0];
        cache.set(key, { at: Date.now(), result: null, error: /[一-鿿]/.test(message) ? message : '页面元素无法自动识别' }); return null;
      }
      finally { cancelled = true; clearTimeout(timer); await browser?.close().catch(() => {}); if (cache.size > 64) cache.delete(cache.keys().next().value); }
    });
    pending.set(key, work); queue = work.then(() => {}, () => {});
    void work.finally(() => pending.delete(key));
  }
  if (!wait) return wrap(null);
  await pending.get(key);
  return wrap(cache.get(key));
}
