// @ts-check
// ADuDir C16 (AD-15; 38's P0 rerun, c5 11-09): the film's subtitle lines with where each is kept, and changing one in
// every place it is: 8 of 15 rounds went on finding which file held a line. Each line: an id (<clip>#<n>, the nth cue of
// its .vtt), its film seconds, its words, its source file and cue, and the project's files that say it too (a page's
// timeline, tl.json / tl.js, its HTML): changing it rewrites that one cue (its words timed again) and those places.
import { existsSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { readFilmFile, kindOf } from '../film-doc.mjs';
import { captionPath } from '../adudir-media-captions.mjs';
import { parseVtt, vttOf } from '../../studio/server/transcripts.mjs';
import { MIN_GAP_S, soundStretches, uncovered, wordCover } from '../adudir-uncovered-speech.mjs';

const TEXT_FILES = /\.(html?|m?js|json|svg)$/i;
const SKIP = new Set(['.adudir-motion', 'node_modules', '.git']);
const MAX_FILE = 2 * 1024 * 1024;
const r2 = (/** @type {number} */ n) => Math.round(n * 100) / 100;
/** @param {string} src */ const fileOf = (src) => String(src).split(/[?#]/)[0];

/** The project's text files a line may be said in (pages, their timelines, data), read once. @param {string} root */
function textFiles(root) {
  /** @type {{ rel: string, text: string }[]} */
  const out = [];
  const walk = (/** @type {string} */ dir) => {
    for (const name of readdirSync(dir)) {
      if (SKIP.has(name) || name.startsWith('.')) continue;
      const abs = join(dir, name), st = statSync(abs);
      if (st.isDirectory()) walk(abs);
      else if (TEXT_FILES.test(name) && st.size <= MAX_FILE) out.push({ rel: relative(root, abs).split(sep).join('/'), text: readFileSync(abs, 'utf8') });
    }
  };
  walk(root);
  return out;
}

/** Where `text` is said in the files: file:line, each place. @param {{ rel: string, text: string }[]} files @param {string} text */
function placesOf(files, text) {
  /** @type {{ file: string, line: number }[]} */
  const at = [];
  if (!text.trim()) return at;
  for (const f of files) {
    for (let i = f.text.indexOf(text); i >= 0; i = f.text.indexOf(text, i + text.length)) at.push({ file: f.rel, line: f.text.slice(0, i).split('\n').length });
  }
  return at;
}
/** Words without punctuation or spaces: a place that says the line a little differently. @param {string} s */
const bare = (s) => s.replace(/[\s\p{P}\p{S}]/gu, '');

/**
 * The film's subtitle lines, each with its source and the places it is said.
 * @param {string} root @param {{ query?: string }} [o]
 */
export function captionLines(root, o = {}) {
  const read = readFilmFile(readFileSync(join(root, 'composition.html'), 'utf8'));
  if (!read.value) throw new Error(`composition.html does not read: ${read.problems.join('; ')}`);
  const files = textFiles(root), lines = [];
  for (const track of read.value.tracks) {
    for (const clip of track.clips) {
      const kind = kindOf(clip);
      if (kind !== 'sound' && kind !== 'video') continue;
      const vtt = captionPath(fileOf(clip.src)), abs = join(root, vtt);
      if (!existsSync(abs)) continue;
      const parsed = parseVtt(readFileSync(abs, 'utf8')), from = clip.time?.[0] ?? 0, to = clip.time?.[1] ?? Infinity, speed = clip.speed ?? 1;
      parsed.lines.forEach((line, i) => {
        const s = line.startMs / 1000, e = line.endMs / 1000;
        if (e <= from || s >= to) return;                       // not played
        const text = line.text;
        if (o.query && !text.includes(o.query) && !bare(text).includes(bare(o.query))) return;
        const places = placesOf(files.filter((f) => f.rel !== vtt), text);
        /* files that say it a little differently (punctuation, spaces) and nowhere exactly: listed, not changed */
        const exact = new Set(places.map((p) => p.file));
        const near = bare(text).length >= 4 ? files.filter((f) => f.rel !== vtt && !exact.has(f.rel) && bare(f.text).includes(bare(text))).map((f) => f.rel) : [];
        const translations = readdirSync(join(abs, '..')).filter((n) => n.startsWith(`${vtt.split('/').pop()?.replace(/\.vtt$/, '')}.`) && n.endsWith('.vtt') && n !== vtt.split('/').pop())
          .map((n) => n.replace(/^.*?\.([a-zA-Z-]+)\.vtt$/, '$1'));
        lines.push({ id: `${clip.id}#${i + 1}`, clip: clip.id, cue: i + 1, source: vtt, at: r2((clip.at ?? 0) + (Math.max(s, from) - from) / speed), end: r2((clip.at ?? 0) + (Math.min(e, to) - from) / speed),
          text, timed: Boolean(line.marks?.length), places, near, translations });
      });
    }
  }
  return lines.sort((a, b) => a.at - b.at);
}

/** file:line, each place once (×n when said there more than once). @param {{ file: string, line: number }[]} places */
function placesSaid(places) {
  const count = new Map();
  for (const p of places) count.set(`${p.file}:${p.line}`, (count.get(`${p.file}:${p.line}`) ?? 0) + 1);
  const all = [...count].map(([at, n]) => (n > 1 ? `${at} ×${n}` : at));
  return all.slice(0, 6).join(', ') + (all.length > 6 ? ` +${all.length - 6}` : '');
}

/** One line a line, for the model: id, seconds, words, where kept, where said. @param {ReturnType<typeof captionLines>} lines */
export function captionLinesText(lines) {
  return lines.map((l) => `${l.id}  ${l.at.toFixed(2)}–${l.end.toFixed(2)}  「${l.text}」  ← ${l.source} #${l.cue}`
    + (l.places.length ? `  · also ${placesSaid(l.places)}` : '')
    + (l.near.length ? `  · similar in ${l.near.slice(0, 3).join(', ')}` : '')
    + (l.translations.length ? `  · translated: ${l.translations.join(', ')}` : '')).join('\n');
}

const HAN = /\p{Script=Han}/u, WORDY = /[\p{L}\p{N}]/u;

/**
 * The new words timed from the old (38's P0 rerun, 11-09: a page looked a new word up in the old timings and stopped):
 * the characters that stay keep their own times; the ones added share the time between the timed character before them
 * and the next one after (evenly), the line's start and end at its edges; punctuation and spaces have none.
 * `wordStarts`: only Han characters and the first of a run of letters or digits are timed (a .vtt's marks); else every
 * letter and digit is (a timeline's chars). Characters are code points; `from`: the old character kept (-1: added).
 * F23 (阿杜-模板制作 11-13: 「不少千万粉丝的不少千万粉丝的」 made 「不少千万粉丝的」 kept the first saying's times — the one the
 * rough cut had cut — and the line came 2 s late): `prefer(i)`, the old characters to keep when the words can be kept
 * either way (those the film plays); the most characters kept first, then the most of those.
 * @param {{ c: string, at: number | null }[]} old @param {string} text @param {number} start @param {number} end
 * @param {{ wordStarts?: boolean, prefer?: (i: number) => boolean }} [o]
 * @returns {{ c: string, at: number | null, from: number }[]}
 */
export function alignTimes(old, text, start, end, o = {}) {
  const a = old.map((x) => x.c), b = [...text], n = a.length, m = b.length;
  const w = a.map((_, i) => (o.prefer?.(i) ? 1 : 0));
  /* the longest run of characters both say, in order, then the most preferred (lines are short: a table is fine) */
  const dp = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1)), pf = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  const better = (/** @type {number} */ c1, /** @type {number} */ p1, /** @type {number} */ c2, /** @type {number} */ p2) => c1 > c2 || (c1 === c2 && p1 >= p2);
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) {
    let c = dp[i + 1][j], p = pf[i + 1][j];
    if (!better(c, p, dp[i][j + 1], pf[i][j + 1])) { c = dp[i][j + 1]; p = pf[i][j + 1]; }
    if (a[i] === b[j] && !better(c, p, dp[i + 1][j + 1] + 1, pf[i + 1][j + 1] + w[i])) { c = dp[i + 1][j + 1] + 1; p = pf[i + 1][j + 1] + w[i]; }
    dp[i][j] = c; pf[i][j] = p;
  }
  const from = new Array(m).fill(-1);
  for (let i = 0, j = 0; i < n && j < m;) {
    const take = a[i] === b[j] && dp[i][j] === dp[i + 1][j + 1] + 1 && pf[i][j] === pf[i + 1][j + 1] + w[i];
    if (take) { from[j] = i; i++; j++; } else if (dp[i + 1][j] === dp[i][j] && pf[i + 1][j] === pf[i][j]) i++; else j++;
  }
  const timed = (/** @type {number} */ j) => HAN.test(b[j]) || (WORDY.test(b[j]) && (!o.wordStarts || j === 0 || !WORDY.test(b[j - 1]) || HAN.test(b[j - 1])));
  const out = b.map((c, j) => ({ c, at: from[j] >= 0 ? old[from[j]].at : null, from: from[j] }));
  for (let j = 0; j < m;) {
    if (from[j] >= 0) { j++; continue; }
    let k = j;
    /** @type {number[]} */
    const run = [];
    for (; k < m && from[k] < 0; k++) if (timed(k)) run.push(k);
    if (run.length) {
      let left = null, right = end;
      for (let p = j - 1; p >= 0; p--) if (out[p].at != null) { left = out[p].at; break; }
      for (let p = k; p < m; p++) if (out[p].at != null) { right = out[p].at; break; }
      const base = left ?? start, span = Math.max(0, right - base);
      run.forEach((idx, r) => { out[idx].at = left == null ? base + (span * r) / run.length : base + (span * (r + 1)) / (run.length + 1); });
    }
    j = k;
  }
  return out;
}

/** A string's code points with their UTF-16 offsets. @param {string} text */
const points = (text) => { const out = []; let u = 0; for (const c of text) { out.push({ c, u }); u += c.length; } return out; };

/**
 * The cue's words timed again (alignTimes): its marks for the new words. Its first character starts with the cue.
 * @param {{ text: string, startMs: number, endMs: number, marks?: { index: number, startMs: number }[] }} line @param {string} text
 * @param {{ played?: (ms: number) => boolean }} [o] the source's times the film plays (F23)
 */
export function retimed(line, text, o = {}) {
  if (!line.marks?.length) return { ...line, text, marks: undefined };
  const at = new Map(line.marks.map((m) => [m.index, m.startMs]));
  const old = points(line.text).map(({ c, u }) => ({ c, at: at.get(u) ?? (u === 0 ? line.startMs : null) }));
  // F23: of a word said twice, keep the saying the film plays: a character whose own time the film cut is kept last
  // (one with no time of its own may be played: the second saying often has none)
  const played = o.played;
  const prefer = played ? (/** @type {number} */ i) => old[i].at == null || played(/** @type {number} */ (old[i].at)) : undefined;
  const now = points(text), aligned = alignTimes(old, text, line.startMs, line.endMs, { wordStarts: true, ...(prefer ? { prefer } : {}) });
  const marks = [];
  let last = -Infinity;
  aligned.forEach((x, j) => {
    if (x.at == null) return;
    const t = Math.round(Math.min(line.endMs - 1, Math.max(line.startMs, x.at)));
    if (t > last) { marks.push({ index: now[j].u, startMs: t }); last = t; }
  });
  return { ...line, text, marks };
}

/**
 * A timeline data file (the film's data/tl.json, or tl.js `export default {…};`, as its pipeline writes them: compact
 * JSON) with the chunks that say `oldText` saying `newText`, their chars timed again (alignTimes). Null when the file is
 * not one, or says no such chunk. `lines`: the ids of the lines changed, with their words now.
 * @param {string} fileText @param {string} oldText @param {string} newText
 */
export function tlTimingChange(fileText, oldText, newText) {
  const js = /^(export default )([\s\S]*?)(;?\s*)$/.exec(fileText);
  const body = js ? js[2] : fileText;
  let data;
  try { data = JSON.parse(body); } catch { return null; }
  if (!data || typeof data !== 'object' || JSON.stringify(data) !== body) return null;
  /** @type {Map<string, any>} */
  const lines = new Map();
  let chunks = 0;
  const visit = (/** @type {any} */ node, /** @type {any} */ line) => {
    if (Array.isArray(node)) { for (const item of node) visit(item, line); return; }
    if (!node || typeof node !== 'object') return;
    const here = typeof node.id === 'string' && Array.isArray(node.chunks) ? node : line;
    if (Array.isArray(node.chars) && node.chars.every((/** @type {any} */ x) => x && typeof x.c === 'string')) {
      const said = node.chars.map((/** @type {any} */ x) => x.c).join('');
      if (node.text === oldText || said === oldText) {
        const times = node.chars.map((/** @type {any} */ x) => (typeof x.at === 'number' ? x.at : null)).filter((/** @type {any} */ v) => v != null);
        const start = typeof node.at === 'number' ? node.at : times[0] ?? 0, end = typeof node.end === 'number' ? node.end : times.at(-1) ?? start;
        node.chars = alignTimes(node.chars.map((/** @type {any} */ x) => ({ c: x.c, at: typeof x.at === 'number' ? x.at : null })), newText, start, end)
          .map((x) => (x.from >= 0 ? { ...node.chars[x.from], c: x.c, at: x.at } : { c: x.c, at: x.at == null || !WORDY.test(x.c) ? null : Math.round(x.at * 1000) / 1000 }));
        if (typeof node.text === 'string') node.text = node.text === oldText ? newText : node.text.split(oldText).join(newText);
        chunks += 1;
        if (here) lines.set(here.id, here);
      }
    }
    for (const value of Object.values(node)) if (value && typeof value === 'object' && value !== node.chars) visit(value, here);
  };
  visit(data, null);
  if (!chunks) return null;
  const text = (js ? js[1] : '') + JSON.stringify(data).split(oldText).join(newText) + (js ? js[3] : '');
  const words = new Map([...lines].map(([id, l]) => [id, l.chunks.flatMap((/** @type {any} */ c) => (Array.isArray(c.chars) ? c.chars : [])).map((/** @type {any} */ x) => x.c).join('')]));
  return { text, chunks, words };
}

/**
 * The pages' word lookups (the film kit's W / WE: `W('o2', '我决定好了')`, a phrase looked up in a line's timed words)
 * that the line's new words no longer answer.
 * @param {{ rel: string, text: string }[]} files @param {Map<string, string>} words the changed lines' words now
 */
export function phraseLookups(files, words) {
  const problems = [];
  for (const f of files) {
    for (const m of f.text.matchAll(/\bWE?\(\s*(['"])([\w-]+)\1\s*,\s*(['"])((?:(?!\3)[^\n\\])+)\3\s*(?:,\s*(\d+)\s*)?\)/g)) {
      const said = words.get(m[2]);
      if (said === undefined) continue;
      let at = -1;
      for (let k = 0; k < Number(m[5] ?? 1); k++) at = said.indexOf(m[4], at + 1);
      if (at < 0) problems.push({ file: f.rel, line: f.text.slice(0, m.index).split('\n').length, call: m[0], line_id: m[2], phrase: m[4], words: said });
    }
  }
  return problems;
}

/**
 * The files changed when line `id` says `text` instead: its .vtt (that one cue rewritten, the rest as it was) and every
 * file that said the old words exactly. What says them a little differently, or the film itself, is said, not changed.
 * @param {string} root @param {string} id @param {string} text
 */
/**
 * F23: the source times (ms) the film plays of the media a subtitle file is of — each clip of that media's [from, to];
 * every time when none is found (nothing to prefer).
 * @param {string} root @param {string} vtt @returns {(ms: number) => boolean}
 */
export function playedIn(root, vtt) {
  try {
    const read = readFilmFile(readFileSync(join(root, 'composition.html'), 'utf8'));
    const spans = (read.value?.tracks ?? []).flatMap((t) => t.clips).filter((c) => captionPath(fileOf(c.src)) === vtt).map((c) => [(c.time?.[0] ?? 0) * 1000, (c.time?.[1] ?? Infinity) * 1000]);
    return spans.length ? (ms) => spans.some(([a, b]) => ms >= a - 1 && ms <= b + 1) : () => true;
  } catch { return () => true; }
}

/**
 * aicode-22 11-15: a line the person typed in ADu Director (studio/server/adudir-caption-person.mjs), read here as it
 * is kept: its words, or null. @param {string} root @param {string} vtt @param {{ startMs: number, endMs: number }} cue
 */
function personTypedSync(root, vtt, cue) {
  try {
    const kept = JSON.parse(readFileSync(join(root, '.adudir-motion', 'caption-person.json'), 'utf8'));
    const marks = Array.isArray(kept?.files?.[vtt]) ? kept.files[vtt] : [];
    const hit = marks.find((/** @type {any} */ m) => (m.startMs === cue.startMs && m.endMs === cue.endMs)
      || Math.min(m.endMs, cue.endMs) - Math.max(m.startMs, cue.startMs) >= (m.endMs - m.startMs) / 2);
    return hit && typeof hit.text === 'string' ? hit.text : null;
  } catch { return null; }
}

/** The person's mark on this line taken away (captions text --override-person). */
function forgetPersonLine(/** @type {string} */ root, /** @type {string} */ vtt, /** @type {{ startMs: number, endMs: number }} */ cue) {
  const file = join(root, '.adudir-motion', 'caption-person.json');
  try {
    const kept = JSON.parse(readFileSync(file, 'utf8'));
    const marks = Array.isArray(kept?.files?.[vtt]) ? kept.files[vtt] : [];
    kept.files[vtt] = marks.filter((/** @type {any} */ m) => !((m.startMs === cue.startMs && m.endMs === cue.endMs)
      || Math.min(m.endMs, cue.endMs) - Math.max(m.startMs, cue.startMs) >= (m.endMs - m.startMs) / 2));
    if (!kept.files[vtt].length) delete kept.files[vtt];
    writeFileSync(`${file}.tmp`, `${JSON.stringify(kept, null, 1)}\n`);
    renameSync(`${file}.tmp`, file);
  } catch { /* nothing kept */ }
}

/**
 * One line's words changed (everywhere it is said). `text` empty: the line taken out of its .vtt (a line a page already
 * shows, say a HUD, not said twice). A line the person typed in ADu Director is left as they wrote it unless
 * `overridePerson` (aicode-22 11-15).
 * @param {string} root @param {string} id @param {string} text @param {{ overridePerson?: boolean }} [o]
 */
export function captionTextChanges(root, id, text, o = {}) {
  const line = captionLines(root).find((l) => l.id === id);
  if (!line) throw new Error(`${id}: no such subtitle line (captions lines lists them: <clip>#<n>)`);
  if (text === line.text) return { line, files: [], skipped: [], notes: ['the line already says that'], lookups: [], checked: false };
  const vttText = readFileSync(join(root, line.source), 'utf8');
  const played = playedIn(root, line.source);
  let cutNote = '';
  /* the nth cue block of the file, rewritten alone */
  const blocks = vttText.replace(/\r/g, '').split(/(\n{2,})/);
  let n = 0, rewritten = null;
  for (let b = 0; b < blocks.length; b += 2) {
    const rows = blocks[b].split('\n'), timing = rows.findIndex((r) => r.includes('-->'));
    if (timing < 0 || /^(NOTE|STYLE|REGION)\b/.test(rows[0] ?? '')) continue;
    if (!parseVtt(`WEBVTT\n\n${blocks[b]}\n`).lines.length) continue;
    n += 1;
    if (n !== line.cue) continue;
    const [parsed] = parseVtt(`WEBVTT\n\n${blocks[b]}\n`).lines;
    const typed = personTypedSync(root, line.source, parsed);
    /* told to (the person asked): the line is the assistant's again, no longer remembered as theirs */
    if (typed !== null && o.overridePerson) forgetPersonLine(root, line.source, parsed);
    else if (typed !== null) throw new Error(`${id}: the person typed this subtitle in ADu Director ("${typed}"); it is left as they wrote it. Change it only if they asked: --override-person (caption_text: override_person: true)`);
    if (!text.trim()) {
      /* taken out: the block and the blank lines after it */
      blocks.splice(b, 2);
      rewritten = blocks.join('');
      break;
    }
    const again = retimed(parsed, text, { played });
    /* F23: a word kept at a time the film does not play (the cut saying): said, to be looked at */
    if (again.marks?.some((m) => !played(m.startMs))) cutNote = `⚠ ${id} 的逐字时间有一部分落在粗剪剪掉的地方，字幕可能比声音早或晚：用 look --subtitles 看一下这一句`;
    const cue = vttOf([again]).replace(/^WEBVTT\n\n/, '').replace(/\n$/, '').split('\n');
    const payload = cue.slice(cue.findIndex((r) => r.includes('-->')) + 1);
    blocks[b] = [...rows.slice(0, timing + 1), ...payload].join('\n');
    rewritten = blocks.join('');
    break;
  }
  if (rewritten == null) throw new Error(`${line.source}: cue ${line.cue} not found as it was read`);
  /** @type {{ path: string, text: string }[]} */
  const files = [{ path: line.source, text: rewritten }];
  if (!text.trim()) return { line, files, skipped: line.places.length ? [`${line.places.map((p) => `${p.file}:${p.line}`).join(', ')}: still say it (only the subtitle was taken out)`] : [], notes: [`${id}: taken out of ${line.source}`], lookups: [], checked: false };
  const skipped = [];
  const byFile = new Map();
  for (const p of line.places) byFile.set(p.file, [...byFile.get(p.file) ?? [], p.line]);
  /** @type {Map<string, string>} the timeline lines changed, with their timed words now */
  const words = new Map();
  let timedFiles = 0;
  for (const [file, at] of byFile) {
    if (file === 'composition.html') { skipped.push(`composition.html:${at.join(',')}: in the film itself: edit {"op":"text",…} changes a page element's words`); continue; }
    const before = readFileSync(join(root, file), 'utf8');
    /* a timeline (tl.json / tl.js): the chunk's chars timed again too, so the pages' word lookups find the new words */
    const tl = tlTimingChange(before, line.text, text);
    if (tl) { timedFiles += 1; for (const [id, said] of tl.words) words.set(id, said); }
    files.push({ path: file, text: tl ? tl.text : before.split(line.text).join(text) });
  }
  for (const file of line.near) skipped.push(`${file}: says it a little differently (punctuation or spaces): not changed`);
  /* checked: every page that looks a word of this line up still finds it (the project's files as they will be) */
  const changed = new Map(files.map((f) => [f.path, f.text]));
  const lookups = words.size ? phraseLookups(textFiles(root).map((f) => ({ rel: f.rel, text: changed.get(f.rel) ?? f.text })), words) : [];
  const notes = [
    ...(timedFiles ? [`its timed words (${[...words.keys()].join(', ')} in ${timedFiles} timeline file${timedFiles > 1 ? 's' : ''}) timed again: the words kept keep their times, the new ones share their neighbours' time`] : []),
    ...(line.translations.length ? [`translations (${line.translations.join(', ')}) still say the old line: change them too (write_file / edit_file on ${line.source.replace(/\.vtt$/, '')}.<language>.vtt)`] : []),
    ...(line.timed ? ['cues anchored to a word of it: check them (cues list)'] : []),
    ...(cutNote ? [cutNote] : []),
  ];
  return { line, files, skipped, notes, lookups, checked: words.size > 0 };
}

/**
 * F22 (阿杜-模板制作 11-13): each spoken clip's sound that no word of its subtitles covers (adudir-uncovered-speech.mjs),
 * inside the stretch its subtitles run (a breath before the first line is not one), in film seconds, with the line
 * before it. At most `most`. Clips whose subtitles have no word times are left out (nothing to tell apart).
 * @param {string} root @param {{ most?: number, sound?: (file: string, duration: number) => [number, number][] | null }} [o]
 */
export function missedSpeech(root, o = {}) {
  const read = readFilmFile(readFileSync(join(root, 'composition.html'), 'utf8'));
  if (!read.value) return [];
  const out = /** @type {{ clip: string, at: number, end: number, from: number, to: number, after: string | null }[]} */ ([]);
  for (const track of read.value.tracks) {
    for (const clip of track.clips) {
      const kind = kindOf(clip);
      if (kind !== 'sound' && kind !== 'video') continue;
      const vtt = captionPath(fileOf(clip.src)), abs = join(root, vtt), media = join(root, fileOf(clip.src));
      if (!existsSync(abs) || !existsSync(media)) continue;
      const lines = parseVtt(readFileSync(abs, 'utf8')).lines;
      if (!lines.some((l) => l.marks?.length)) continue;
      const from = clip.time?.[0] ?? 0, to = clip.time?.[1] ?? Infinity, speed = clip.speed ?? 1;
      const first = lines[0].startMs / 1000, last = lines[lines.length - 1].endMs / 1000;
      const sound = (o.sound ?? soundStretches)(media, Number.isFinite(to) ? Math.max(to, last) : last + 5);
      if (!sound) continue;
      for (const [a, b] of uncovered(sound, wordCover(lines))) {
        const s = Math.max(a, first, from), e = Math.min(b, last, to);
        if (e - s < MIN_GAP_S) continue;
        const before = [...lines].reverse().find((l) => l.startMs / 1000 <= s);
        out.push({ clip: clip.id, from: r2(s), to: r2(e), at: r2((clip.at ?? 0) + (s - from) / speed), end: r2((clip.at ?? 0) + (e - from) / speed), after: before?.text ?? null });
      }
    }
  }
  return out.sort((x, y) => x.at - y.at).slice(0, o.most ?? 20);
}

/** The model's words for them. @param {ReturnType<typeof missedSpeech>} missed */
export function missedSpeechText(missed) {
  if (!missed.length) return '';
  return [`听写可能漏掉的地方（有人声、但没有一个字的时间落在这里，共 ${missed.length} 处）：逐处 look 或复听，确认说了什么（重说、口误、被并进上一句的词）；粗剪要剪的话按这里的时间剪，并写进给用户的校对单：`,
    ...missed.map((m) => `  ${m.at}–${m.end} 秒（${m.clip} 原片 ${m.from}–${m.to} 秒）${m.after ? `，在「${m.after}」之后` : ''}`)].join('\n');
}
