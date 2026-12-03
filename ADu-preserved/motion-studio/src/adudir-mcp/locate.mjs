// @ts-check
// ADuDir C16 (AD-15; c5, a2 11-10): where a piece of the film is written. The deep small-edit eval (12 cases): 8 ran out
// of rounds before changing anything, their rounds spent on grep / glob / read for "which file holds these words, this
// colour". locate answers at once: each place as file:line with the line, the clip it belongs to and when that plays in
// the film (a template's READY.json: its scene's or chapter's own seconds), and whether it may be changed there (the
// same rules as write_file / edit_file; a protected template's code is read-only).
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, dirname, join, relative, sep } from 'node:path';
import { readFilmFile } from '../film-doc.mjs';
import { checkSidecarOp } from '../../studio/server/adudir-sidecar-ops.mjs';

const TEXT_FILES = /\.(html?|css|m?js|json|svg|vtt|md|txt)$/i;
const SKIP = /^(\.[^/]*|node_modules|dist|build)$/;
const MAX_FILE = 2 * 1024 * 1024, MAX_FILES = 6000;
const r1 = (/** @type {number} */ n) => Math.round(n * 10) / 10;
/* C19 phase 2: a closed template's files, opened for this call (adudir-sealed.mjs; the tool asks the desktop for them):
   read as if they were on disk, so locate says the same for them as for an open template's */
/** @type {Map<string, string> | null} */
let overlay = null;
/** Run `fn` with these project files' texts (project path → text) seen as files of the project. @template T @param {Map<string, string> | null} files @param {() => T} fn @returns {T} */
export function withFiles(files, fn) { const before = overlay; overlay = files; try { return fn(); } finally { overlay = before; } }
const there = (/** @type {string} */ root, /** @type {string} */ rel) => Boolean(overlay?.has(rel)) || existsSync(join(root, rel));
const textOf = (/** @type {string} */ root, /** @type {string} */ rel) => overlay?.get(rel) ?? readFileSync(join(root, rel), 'utf8');
/** @param {string} s */ const bare = (s) => s.replace(/[\s\p{P}\p{S}]/gu, '');

/** A colour as [r, g, b] (#rgb, #rrggbb, #rrggbbaa, rgb()/rgba()), or null. @param {string} s */
import { upgradeHint } from './upgrade-hint.mjs';
export function rgbOf(s) {
  const t = s.trim().toLowerCase();
  let m = /^#([0-9a-f]{3,8})$/.exec(t);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = [...h.slice(0, 3)].map((c) => c + c).join('');
    else if (h.length === 6 || h.length === 8) h = h.slice(0, 6);
    else return null;
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  }
  m = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/.exec(t);
  return m ? [m[1], m[2], m[3]].map(Number) : null;
}

/** What a line is matched by: the words, a colour (any way it is written), or a selector (as CSS, markup or script name it). */
function matcher(/** @type {{ text?: string, color?: string, selector?: string }} */ q) {
  if (q.color) {
    const want = rgbOf(q.color);
    if (!want) throw new Error('color：#rgb、#rrggbb 或 rgb(r, g, b)');
    return (/** @type {string} */ line) => [...line.matchAll(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)/g)].find((m) => { const got = rgbOf(m[0]); return got !== null && got.every((v, i) => v === want[i]); })?.index ?? -1;
  }
  if (q.selector) {
    const sel = q.selector.trim(), name = sel.slice(1).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (/^\.[\w-]+$/.test(sel)) { const re = new RegExp(`\\.${name}(?![\\w-])|class(?:Name)?\\s*=\\s*["'\`][^"'\`]*(?<![\\w-])${name}(?![\\w-])|classList\\.\\w+\\(\\s*["'\`]${name}["'\`]`); return (/** @type {string} */ line) => re.exec(line)?.index ?? -1; }
    if (/^#[\w-]+$/.test(sel)) { const re = new RegExp(`#${name}(?![\\w-])|\\bid\\s*=\\s*["'\`]${name}["'\`]|getElementById\\(\\s*["'\`]${name}["'\`]`); return (/** @type {string} */ line) => re.exec(line)?.index ?? -1; }
    return (/** @type {string} */ line) => line.indexOf(sel);
  }
  if (!q.text?.trim()) throw new Error('text、color、selector 至少给一个');
  const words = /** @type {string} */ (q.text);
  /* a number on its own (128: not 1280, 128.0 or 0.128) */
  if (/^\d+(\.\d+)?$/.test(words.trim())) { const re = new RegExp(`(?<![\\w.+/])${words.trim().replace('.', '\\.')}(?![\\w+/]|\\.\\d)`); return (/** @type {string} */ line) => re.exec(line)?.index ?? -1; }
  return (/** @type {string} */ line) => line.indexOf(words);
}

/** The line around where it matched (a minified page is one long line). @param {string} line @param {number} at */
function around(line, at) {
  const t = line.trim(), lead = line.length - line.trimStart().length, i = Math.max(0, at - lead);
  if (t.length <= 140) return t;
  const from = Math.max(0, i - 50), to = Math.min(t.length, from + 140);
  return `${from > 0 ? '…' : ''}${t.slice(from, to)}${to < t.length ? '…' : ''}`;
}

/** The project's text files, under `prefix` when given. @param {string} root @param {string} [prefix] */
function textFiles(root, prefix = '') {
  /** @type {string[]} */
  const out = [];
  const walk = (/** @type {string} */ dir) => {
    let names;
    try { names = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of names) {
      if (out.length >= MAX_FILES || SKIP.test(e.name)) continue;
      const abs = join(dir, e.name);
      if (e.isDirectory()) walk(abs);
      else if (e.isFile() && TEXT_FILES.test(e.name)) {
        const rel = relative(root, abs).split(sep).join('/');
        if ((!prefix || rel === prefix || rel.startsWith(`${prefix.replace(/\/$/, '')}/`)) && statSync(abs).size <= MAX_FILE) out.push(rel);
      }
    }
  };
  walk(root);
  if (!overlay) return out;
  for (const rel of overlay.keys()) if (TEXT_FILES.test(rel) && (!prefix || rel === prefix || rel.startsWith(`${prefix.replace(/\/$/, '')}/`)) && !out.includes(rel)) out.push(rel);
  /* in the order the walk meets them on disk (folder by folder, by name), as when they are files */
  const order = (/** @type {string} */ a, /** @type {string} */ b) => {
    const x = a.split('/'), y = b.split('/');
    for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
    return x.length - y.length;
  };
  return out.sort(order);
}

/** The nearest folder above `rel` (to the root) with a template's motion.json in it, or null. @param {string} root @param {string} rel */
function templateRoot(root, rel) {
  for (let dir = dirname(rel); dir && dir !== '.'; dir = dirname(dir)) if (existsSync(join(root, dir, 'motion.json'))) return dir;
  return null;
}

/**
 * Each clip's files: its own, a page folder's (index.html), or a whole template's (the folder holding its motion.json).
 * @param {string} root @param {any} film
 */
function clipAreas(root, film) {
  return film.tracks.flatMap((/** @type {any} */ t) => t.clips).filter((/** @type {any} */ c) => typeof c.src === 'string').map((/** @type {any} */ c) => {
    const src = c.src.split(/[?#]/)[0], tpl = templateRoot(root, src), speed = c.speed ?? 1, span = Array.isArray(c.time) && c.time.length === 2 ? (c.time[1] - c.time[0]) / speed : null;
    return { id: c.id, src, area: tpl ?? (basename(src).toLowerCase().startsWith('index.htm') ? dirname(src) : null), at: c.at ?? 0, end: span === null ? null : (c.at ?? 0) + span, tpl,
      from: Array.isArray(c.time) ? c.time[0] ?? 0 : 0, speed };
  });
}

/**
 * The files the film's pages really load (c5 11-10 round 2: a template keeps sources, docs and copies beside what runs):
 * from each clip's page (a template's runtime.entry), its scripts, styles and frames, and an auto-composition's parts
 * (window.AUTO_PLAN.parts → <part>/index.html), a few levels deep.
 * @param {string} root @param {string[]} entries
 */
export function liveFiles(root, entries) {
  /** @type {Set<string>} */
  const live = new Set();
  const norm = (/** @type {string} */ from, /** @type {string} */ ref) => {
    if (/^[a-z][a-z0-9+.-]*:|^\/\/|^data:/i.test(ref)) return null;
    const parts = [...dirname(from).split('/'), ...ref.split(/[?#]/)[0].split('/')], out = [];
    for (const p of parts) { if (!p || p === '.') continue; if (p === '..') { if (!out.length) return null; out.pop(); } else out.push(p); }
    return out.join('/');
  };
  const queue = entries.map((e) => [e, 0]);
  while (queue.length && live.size < 800) {
    const [file, depth] = /** @type {[string, number]} */ (queue.shift());
    if (live.has(file) || !there(root, file)) continue;
    live.add(file);
    if (depth >= 5 || !/\.(html?|m?js|css)$/i.test(file)) continue;
    let text;
    try { if (!overlay?.has(file) && statSync(join(root, file)).size > MAX_FILE) continue; text = textOf(root, file); } catch { continue; }
    const refs = [...text.matchAll(/<(?:script|iframe|img|audio|video|source)\b[^>]*\bsrc\s*=\s*["']([^"']+)["']|<link\b[^>]*\bhref\s*=\s*["']([^"']+)["']|@import\s+(?:url\()?["']([^"']+)["']/gi)].map((m) => m[1] ?? m[2] ?? m[3]);
    /* an auto-composition's parts: each its own page (auto_runtime.js: part.path + '/index.html') */
    const plan = /window\.AUTO_PLAN\s*=\s*(\{[\s\S]*\})\s*;?\s*$/.exec(text);
    if (plan) { try { for (const part of JSON.parse(plan[1]).parts ?? []) if (typeof part?.path === 'string') refs.push(`${part.path.replace(/\/$/, '')}/index.html`); } catch { /* not JSON */ } }
    for (const ref of refs) { const rel = norm(file, ref); if (rel) queue.push([rel, depth + 1]); }
  }
  return live;
}

const PARAMS = /window\.(ADUDIR_TEXT|ADUDIR_SETTINGS|ADUDIR_CONTENT)\s*=\s*/g;
/**
 * A page's parameter blocks (window.ADUDIR_TEXT: the words swapped on screen; window.ADUDIR_SETTINGS: the template's
 * settings; window.ADUDIR_CONTENT: the content a template reads, C9 content.variable): each block, its value and line.
 * @param {string} text
 */
function paramBlocks(text) {
  /** @type {{ name: string, value: any, line: number }[]} */
  const blocks = [];
  for (const m of text.matchAll(PARAMS)) {
    const start = (m.index ?? 0) + m[0].length;
    if (text[start] !== '{') continue;
    let depth = 0, end = -1, quote = '';
    for (let i = start; i < text.length; i++) {
      const c = text[i];
      if (quote) { if (c === '\\') i++; else if (c === quote) quote = ''; continue; }
      if (c === '"' || c === "'") quote = c;
      else if (c === '{' || c === '[') depth++;
      else if ((c === '}' || c === ']') && --depth === 0) { end = i + 1; break; }
    }
    if (end < 0) continue;
    try { blocks.push({ name: m[1], value: JSON.parse(text.slice(start, end)), line: text.slice(0, m.index).split('\n').length }); } catch { /* not JSON: not a parameter block */ }
  }
  return blocks;
}

/** Each value under `v` (a string, number or boolean) by its path. @param {any} v @param {string} at @returns {{ path: string, value: any }[]} */
function leaves(v, at) {
  if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return [{ path: at, value: v }];
  if (Array.isArray(v)) return v.flatMap((x, i) => leaves(x, `${at}[${i}]`));
  if (v && typeof v === 'object') return Object.entries(v).flatMap(([k, x]) => leaves(x, `${at}.${k}`));
  return [];
}

/**
 * A page's own parameters (paramBlocks) that hold what is asked, by path; a text swap by the `to` that changes it.
 * @param {string} text the page @param {(value: string) => boolean} holds
 */
export function pageParams(text, holds) {
  const found = paramBlocks(text).flatMap((b) => leaves(b.value, b.name)).filter((l) => typeof l.value === 'string' && holds(l.value)).map((l) => l.path);
  /* a swap is changed by its `to`: one place each, the `to` */
  return [...new Set(found.map((p) => p.replace(/^(ADUDIR_TEXT\.items\[\d+\])\.from$/, '$1.to')))];
}

/**
 * The shots of a page clip (c5 11-11): a parameter block's items timed `at: [start, end]` (seconds in the page) first,
 * else its READY.json scenes; each with the page's parameters that are that shot's: the timed item's own, and a
 * declared field (READY.json content) whose seconds are where the shot starts or ends (621's timing.finale).
 * @param {string} root @param {string} page the page file (a template's runtime entry)
 */
function pageShots(root, page) {
  let text = '', ready = null;
  try { text = textOf(root, page); } catch { return []; }
  try { ready = JSON.parse(textOf(root, `${dirname(page)}/READY.json`)); } catch { /* none */ }
  const blocks = paramBlocks(text);
  if (!blocks.length) return [];
  /** @type {{ label: string, start: number, end: number, from: string, params: { path: string, value: any, line: number, note?: string }[] }[]} */
  const shots = [];
  for (const b of blocks) {
    const walk = (/** @type {any} */ v, /** @type {string} */ at) => {
      if (Array.isArray(v)) { v.forEach((x, i) => walk(x, `${at}[${i}]`)); return; }
      if (!v || typeof v !== 'object') return;
      if (Array.isArray(v.at) && v.at.length === 2 && v.at.every(Number.isFinite) && v.at[1] > v.at[0]) {
        shots.push({ label: String(v.title ?? v.id ?? at), start: v.at[0], end: v.at[1], from: at, params: leaves(v, at).filter((l) => !/\.at\[\d\]$/.test(l.path)).map((l) => ({ ...l, line: b.line })) });
        return;
      }
      for (const [k, x] of Object.entries(v)) walk(x, `${at}.${k}`);
    };
    walk(b.value, b.name);
  }
  if (!shots.length && Array.isArray(ready?.scenes)) {
    ready.scenes.forEach((/** @type {any} */ sc, /** @type {number} */ i) => { if (Number.isFinite(sc?.start) && Number.isFinite(sc?.end) && sc.end > sc.start) shots.push({ label: String(sc.title ?? `第 ${i + 1} 镜`), start: sc.start, end: sc.end, from: `READY.json scenes[${i}]`, params: [] }); });
  }
  /* a declared number at a shot's start or end is when that shot happens */
  const block = blocks.find((b) => b.name === ready?.content?.variable), fields = Array.isArray(ready?.content?.fields) ? ready.content.fields : [];
  if (block) for (const f of fields) for (const path of Array.isArray(f?.paths) ? f.paths : []) {
    const value = String(path).split('.').reduce((/** @type {any} */ v, /** @type {string} */ k) => v?.[k], block.value);
    if (typeof value !== 'number') continue;
    const name = `${block.name}.${String(path).replace(/\.(\d+)(?=\.|$)/g, '[$1]')}`;
    for (const shot of shots) {
      const note = Math.abs(value - shot.start) < 0.05 ? '这一镜开始' : Math.abs(value - shot.end) < 0.05 ? '这一镜结束' : '';
      if (note && !shot.params.some((p) => p.path === name)) shot.params.push({ path: name, value, line: block.line, note: `${note}${f.label ? `：${f.label}` : ''}` });
    }
  }
  return shots;
}

/** May it be written there: the write rules (write_file / edit_file), a protected template's code is not. */
function editability(/** @type {string} */ root, /** @type {any} */ film, /** @type {string} */ file, /** @type {string | null} */ tpl) {
  if (file === 'composition.html') return { ok: false, how: '片子本身：用 edit 改' };
  if (file === 'cues.json') return { ok: false, how: '线索：用 cues 改' };
  if (tpl) {
    try { if (JSON.parse(readFileSync(join(root, tpl, 'motion.json'), 'utf8'))?.content?.protection === 'protected') return { ok: false, how: '专业版模板，代码不在工程里：用 template_* 改参数' }; } catch { /* unreadable: the write rules say */ }
  }
  try { checkSidecarOp(film, { op: 'fileText', path: file, base: null, text: '' }); return { ok: true, how: '' }; }
  catch (e) { return { ok: false, how: /** @type {Error} */ (e).message }; }
}

/** A template's READY.json (motiongit.prepared-page/1): the field or scene a line names, and its seconds in the template. */
function readyFacts(/** @type {string} */ text) {
  try {
    const d = JSON.parse(text);
    if (!Array.isArray(d?.scenes)) return null;
    /** @type {Map<string, { start: number, end: number }>} */
    const groups = new Map();
    for (const s of d.scenes) if (s?.group && Number.isFinite(s.start) && Number.isFinite(s.end)) { const g = groups.get(s.group); groups.set(s.group, g ? { start: Math.min(g.start, s.start), end: Math.max(g.end, s.end) } : { start: s.start, end: s.end }); }
    const fields = Array.isArray(d?.content?.fields) ? d.content.fields : [];
    return (/** @type {string} */ value) => {
      const i = fields.findIndex((/** @type {any} */ f) => f?.label === value || (Array.isArray(f?.paths) && f.paths.includes(value)));
      if (i >= 0) { const g = groups.get(fields[i].group); return { what: `READY.json content.fields[${i}]`, paths: Array.isArray(fields[i].paths) && fields[i].paths.length ? `${typeof d.content.variable === 'string' ? d.content.variable : 'ADUDIR_TEXT'}.${fields[i].paths[0].replace(/\.(\d+)(?=\.|$)/g, '[$1]')}` : null, when: g ? { ...g, label: fields[i].group } : null }; }
      const s = d.scenes.findIndex((/** @type {any} */ x) => x?.title === value);
      if (s >= 0) return { what: `READY.json scenes[${s}]`, paths: null, when: { start: d.scenes[s].start, end: d.scenes[s].end, label: d.scenes[s].title } };
      return null;
    };
  } catch { return null; }
}

/**
 * Where it is written. @param {string} root
 * @param {{ text?: string, color?: string, selector?: string, scope?: string, at?: number }} q @param {{ max?: number }} [o]
 */
export function locate(root, q, o = {}) {
  const max = o.max ?? 30;
  const read = readFilmFile(readFileSync(join(root, 'composition.html'), 'utf8'));
  if (!read.value) throw new Error(`composition.html does not read: ${read.problems.join('; ')}`);
  const film = read.value, areas = clipAreas(root, film);
  /* what the pages load: a hit elsewhere is said not to show (a template's sources, docs, copies) */
  const entries = areas.map((a) => {
    if (!a.tpl) return a.src;
    try { const e = JSON.parse(readFileSync(join(root, a.tpl, 'motion.json'), 'utf8'))?.runtime?.entry; return typeof e === 'string' ? `${a.tpl}/${e}` : a.src; } catch { return a.src; }
  });
  /* c5 11-11: a page clip's shots in film seconds, with the parameters that are each shot's */
  const shotsOf = (/** @type {number} */ i) => { const a = areas[i]; return pageShots(root, entries[i]).map((sh) => ({ ...sh, clip: a.id, page: entries[i], local: sh, start: a.at + (sh.start - a.from) / a.speed, end: a.at + (sh.end - a.from) / a.speed })); };
  if (Number.isFinite(q.at) && !q.text && !q.color && !q.selector) {
    const t = /** @type {number} */ (q.at), shots = [];
    for (let i = 0; i < areas.length; i++) {
      const a = areas[i];
      if (!/\.html?$/i.test(entries[i]) || t < a.at || (a.end !== null && t >= a.end) || (q.scope && a.id !== q.scope)) continue;
      const shot = shotsOf(i).find((sh) => t >= sh.start && t < sh.end);
      shots.push(shot ?? { clip: a.id, page: entries[i], label: '', start: a.at, end: a.end ?? a.at, from: '', params: [] });
    }
    /* Codex C-27 (11-12): a shot with no parameters of its own is changed in its code; where that code is, by the shot's
       name (607's 「圈注重点·跳字强调」 is a comment over scene(30.77, 33.1, …)), and the moment in the page's own time — the
       film's 81.4 s is not the code's 81.4 */
    for (const sh of shots) {
      const a = areas.find((x) => x.id === sh.clip);
      if (a) sh.pageAt = a.from + (t - a.at) * a.speed;
      if (sh.params?.length || !sh.label) continue;
      try { sh.code = locate(root, { text: sh.label, scope: sh.clip }, { max: 4 }).hits.filter((h) => h.shows !== false).slice(0, 3); } catch { sh.code = []; }
    }
    return { hits: [], total: 0, files: 0, loose: false, at: t, shots };
  }
  const byClip = q.scope ? areas.find((a) => a.id === q.scope) : undefined;
  const files = textFiles(root, byClip ? (byClip.area ?? byClip.src) : q.scope);
  const test = matcher(q);
  const live = liveFiles(root, [...new Set([...entries, ...areas.map((a) => a.src)])]);
  const holds = q.color ? (/** @type {string} */ v) => { const want = rgbOf(/** @type {string} */ (q.color)), got = rgbOf(v); return Boolean(want && got && got.every((x, i) => x === want[i])); }
    : q.text ? (/** @type {string} */ v) => v.includes(/** @type {string} */ (q.text)) : () => false;
  /** @type {any[]} */
  const hits = [];
  let total = 0, loose = false;
  const scan = (/** @type {(line: string) => number} */ is) => {
    for (const file of files) {
      const text = textOf(root, file);
      if (!text.split('\n').some((line) => is(line) >= 0)) continue;
      const owner = areas.find((a) => a.src === file || (a.area && file.startsWith(`${a.area}/`)));
      const tpl = owner?.tpl ?? templateRoot(root, file), edit = editability(root, film, file, tpl);
      const ready = basename(file) === 'READY.json' ? readyFacts(text) : null;
      const params = /\.html?$/i.test(file) && /window\.ADUDIR_(TEXT|SETTINGS|CONTENT)\s*=/.test(text) ? pageParams(text, holds) : [];
      const shows = live.has(file) || !owner;
      text.split('\n').forEach((line, i) => {
        const at = is(line);
        if (at < 0) return;
        total += 1;
        // kept beyond `max` while scanning: ranked first, a page's own parameter is never cut by earlier code hits
        if (hits.length >= max * 4) return;
        const value = /"[^"]*"\s*:\s*"((?:[^"\\]|\\.)*)"/.exec(line)?.[1] ?? /^\s*"((?:[^"\\]|\\.)*)"/.exec(line)?.[1];
        const fact = ready && value !== undefined ? ready(value) : null;
        const linePs = params.filter(() => /window\.ADUDIR_(TEXT|SETTINGS|CONTENT)|"(from|to)"\s*:/.test(line));
        hits.push({ file, line: i + 1, excerpt: around(line, at), owner: owner ? { clip: owner.id, at: owner.at, end: owner.end } : null,
          ...(fact ? { what: `${fact.what}：参数目录，只是说明，改它不生效${fact.paths ? `；改页面参数 ${fact.paths}` : ''}`, when: fact.when ? { start: owner ? owner.at + fact.when.start : fact.when.start, end: owner ? owner.at + fact.when.end : fact.when.end, label: fact.when.label } : null } : {}),
          ...(linePs.length ? { what: `页面参数 ${linePs.slice(0, 4).join('、')}${linePs.length > 4 ? ' 等' : ''}（改这里生效）`, param: true, paths: linePs } : {}),
          shows, edit });
      });
    }
  };
  scan(test);
  /* a number as something's value (value: 128, "count": 128) before the same digits in code */
  const valued = q.text && /^\d+(\.\d+)?$/.test(q.text.trim()) ? new RegExp(`(value|count|num|number|total|amount|target)["']?\\s*[:=]\\s*${q.text.trim().replace('.', '\\.')}(?![\\d.])`, 'i') : null;
  const rank = (/** @type {any} */ h) => (h.param ? 0 : valued && h.shows && valued.test(h.excerpt) ? 0.5 : h.shows && !/READY\.json$/.test(h.file) ? 1 : h.shows ? 2 : 3);
  hits.sort((a, b) => rank(a) - rank(b));
  hits.splice(max);
  if (!total && q.text) { const want = bare(q.text); if (want.length >= 2) { loose = true; scan((line) => (bare(line).includes(want) ? Math.max(0, line.indexOf(want[0])) : -1)); } }
  /* c5 11-11: a hit in one shot (its timed parameters, or a READY.json scene's seconds) lists that shot's parameters too */
  /** @type {any[]} */
  const shots = [];
  for (const h of hits) {
    if (shots.length >= 2 || !h.owner) continue;
    const i = areas.findIndex((a) => a.id === h.owner.clip);
    if (i < 0) continue;
    const all = shotsOf(i);
    const shot = h.paths ? all.find((sh) => sh.from && h.paths.some((/** @type {string} */ p) => p.startsWith(`${sh.from}.`)))
      : h.when ? all.find((sh) => Math.abs(sh.start - h.when.start) < 0.05 && Math.abs(sh.end - h.when.end) < 0.05) : undefined;
    if (shot && shot.params.length && !shots.some((x) => x.clip === shot.clip && x.from === shot.from)) shots.push(shot);
  }
  return { hits, total, files: files.length, loose, shots };
}

/** For the model: one line a place, then what to do. @param {ReturnType<typeof locate>} r @param {string} asked */
export function locateText(r, asked) {
  /** One parameter of a shot, for the model (★: change it and it shows). @param {any} sh @param {any} p */
  const param = (sh, p) => `★ ${sh.page}:${p.line}  ${p.path} = ${JSON.stringify(p.value)}${p.note ? `  ← ${p.note}` : ''}`;
  const shotLine = (/** @type {any} */ sh) => `片段 ${sh.clip}${sh.label ? ` 的「${sh.label}」` : ''} ${r1(sh.start)}–${r1(sh.end)} s`;
  if ('at' in r) {
    if (!r.shots?.length) return `${r1(/** @type {number} */ (r.at))} s 没有页面片段在播。`;
    return r.shots.map((/** @type {any} */ sh) => [`${r1(/** @type {number} */ (r.at))} s：${shotLine(sh)}`,
      ...(Number.isFinite(sh.pageAt) && Math.abs(sh.pageAt - /** @type {number} */ (r.at)) > 0.05 ? [`页面自己的时间是 ${r1(sh.pageAt)} s（代码里写的时间按这个算，不是成片里的秒数）`] : []),
      ...(sh.params.length ? sh.params.slice(0, 12).map((/** @type {any} */ p) => param(sh, p))
        : sh.code?.length ? ['这一镜没有自己的页面参数，画它的代码按镜头名找到在：', ...sh.code.map((/** @type {any} */ h) => `  ${h.file}:${h.line}  ${h.excerpt}`),
          '就从这里改（名字和用户说的不一样没关系：时间和镜头对上就是它），改完用 look 看这一刻核对。']
        : ['这一镜没有自己的页面参数：改它要改动画代码，先用 locate 按字或颜色找']),
    ].join('\n')).join('\n') + (r.shots.some((/** @type {any} */ sh) => sh.params.length) ? '\n改：★ 是页面参数，改它就生效；edit_file 这一行（old_string 只抄要改的那一小段）。' : '');
  }
  const shotParams = (r.shots ?? []).flatMap((/** @type {any} */ sh) => [`这一镜的参数（${shotLine(sh)}）：`, ...sh.params.slice(0, 12).map((/** @type {any} */ p) => param(sh, p))]);
  if (!r.hits.length) return `没有找到 ${asked}（查了 ${r.files} 个文本文件）。可能是图片里的字或页面算出来的：look 看那一刻，或者换个说法 / 颜色写法再找。\n${upgradeHint('要是它由动画代码算出来（时机、路线、曲线），')}`;
  const lines = r.hits.map((h) => {
    const where = h.when ? `${h.when.label ? `${h.when.label} ` : ''}${r1(h.when.start)}–${r1(h.when.end)} s` : h.owner && h.owner.end !== null ? `${r1(h.owner.at)}–${r1(h.owner.end)} s` : '';
    const state = !h.shows ? '页面没加载这个文件，改了不生效' : h.edit.ok ? '可改' : `不可直接改：${h.edit.how}`;
    return `${h.param ? '★ ' : ''}${h.file}:${h.line}  ${h.excerpt}${h.what ? `  ← ${h.what}` : ''}${h.owner ? `  · 片段 ${h.owner.clip}${where ? ` ${where}` : ''}` : where ? `  · ${where}` : ''}  · ${state}`;
  });
  // only in a script (no ★ parameter, no page's words): what is asked lives in the animation code. Files the page does
  // not load say nothing either way (第五轮 26: one unloaded macro_plan.json / captions json kept the hint away from
  // every search); subtitle files hold words, not code — a caption's text is a small change; nor does a data line in a
  // script (JSON-style quoted keys: 607's `const INPUT={"title":…,"value":128}`, 第 20 例 changes it as a small edit).
  const loaded = r.hits.filter((h) => h.shows);
  const codeOnly = !r.hits.some((h) => h.param) && !shotParams.length && loaded.length > 0
    && loaded.every((h) => /\.m?js$/i.test(h.file) && !/(^|\/)(subs|subtitles?|captions?)[^/]*\.m?js$/i.test(h.file))
    && !loaded.some((h) => /[{,]\s*"[^"\n]+"\s*:/.test(h.excerpt));
  return [`${r.loose ? '没有一字不差的，按去掉标点空格找到：' : ''}${r.total} 处${r.total > r.hits.length ? `（列出前 ${r.hits.length} 处，用 scope 缩小）` : ''}：`, ...lines, ...shotParams,
    `改：${r.hits.some((h) => h.param) || shotParams.length ? '★ 是页面参数，改它就生效；' : ''}edit_file 这一行（old_string 照抄上面的原文；一行很长时只抄要改的那一小段，要够唯一）。`,
    // 第六轮 B (32 asked to move up for a colour and a font size): in the animation code is not by itself a stretch's change;
    // what is changed decides — static values stay small, moments and paths move up (edit_file says which it was)
    ...(codeOnly ? ['ⓘ 这些都在动画代码里，页面参数里没有。改颜色、字号、间距、文字、坐标这类静态数值，直接 edit_file 改，还是小改；'
      + '要改时机、路线、镜头里的动画时间（秒、帧、delay、duration、缓动），才属于「改一段」档：小改档先调 request_upgrade。'] : [])].join('\n');
}

/**
 * The project's map for status (c5 11-10: a small change found within two rounds): each template (its folder, name, and
 * whether its code may be changed) and each page clip (its file and seconds), at most `most` lines.
 * @param {string} root @param {number} [most]
 */
export function projectMap(root, most = 10) {
  const read = readFilmFile(readFileSync(join(root, 'composition.html'), 'utf8'));
  if (!read.value) return [];
  const film = read.value, out = [], seen = new Set();
  let more = 0;
  for (const a of clipAreas(root, film)) {
    if (out.length >= most) { if (!a.tpl && /\.html?$/i.test(a.src)) more += 1; continue; }
    if (a.tpl) {
      if (seen.has(a.tpl)) continue;
      seen.add(a.tpl);
      let m = null;
      try { m = JSON.parse(readFileSync(join(root, a.tpl, 'motion.json'), 'utf8')); } catch { /* none */ }
      const locked = m?.content?.protection === 'protected';
      out.push(`模板 ${a.tpl}/：${m?.template?.name ?? ''}${m?.template?.number ? ` ${m.template.number}` : ''}（片段 ${a.id}，${r1(a.at)}–${a.end === null ? '?' : r1(a.end)} s）${locked ? '，受保护：代码只读，改参数' : '，代码可改'}；字和颜色先用 locate 找`);
    } else if (/\.html?$/i.test(a.src)) {
      out.push(`页面 ${a.id}：${a.src}（${r1(a.at)}–${a.end === null ? '?' : r1(a.end)} s）${editability(root, film, a.src, null).ok ? '' : '，锁定'}`);
    }
  }
  if (more) out.push(`…另 ${more} 个页面（locate 按字、颜色找）`);
  return out;
}
