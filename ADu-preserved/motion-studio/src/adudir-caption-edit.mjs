// @ts-check
/**
 * ADuDir (总负责 11-13, 对比窗口 #1 / #6): the subtitles on the film's clock, and a line's words, cuts and times changed
 * without anyone editing a .vtt by hand.
 *
 * - `filmLines`: each line the film plays — its id (<clip>#<n>, as captions summary and caption_text name it), its film
 *   seconds, its words, each word's film second; a word its clip's in or out point cuts away is marked so (where a cut
 *   eats the first or last word of a line, an outside assistant sees it at once instead of mapping the .vtt itself);
 * - `lineEdit`: one change to the line's cue in its .vtt — text (as caption_text: every place saying it too), split (at
 *   a character, after some words, or at a film second), merge (with the next line of the same recording), retime (the
 *   line to film seconds, its words kept in proportion; or one word to a film second) — returned as files to write
 *   (adudir-edit.mjs writeFiles: one step in the person's 剪辑动态, taken back by `adu-motion edit --undo`).
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseVtt, vttOf } from '../studio/server/transcripts.mjs';
import { alignTranslation } from '../studio/server/subtitle-segments.mjs';
import { readFilmFile } from './film-doc.mjs';
import { captionLines, captionTextChanges } from './adudir-mcp/captions-lines.mjs';

const r3 = (/** @type {number} */ n) => Math.round(n * 1000) / 1000;
const HAN = /\p{Script=Han}|[　-〿＀-￯]/u;

/** @typedef {{ text: string, startMs: number, endMs: number, marks?: { index: number, startMs: number }[], id?: string, speaker?: string }} Cue */

/** The film's clips by id (their place: at, from, speed, to). @param {string} root */
function clips(root) {
  const read = readFilmFile(readFileSync(join(root, 'composition.html'), 'utf8'));
  if (!read.value) throw new Error(`composition.html does not read: ${read.problems.join('; ')}`);
  /** @type {Map<string, { at: number, from: number, to: number, speed: number }>} */
  const out = new Map();
  for (const t of read.value.tracks) for (const c of t.clips) if (c.id) out.set(c.id, { at: c.at ?? 0, from: c.time?.[0] ?? 0, to: c.time?.[1] ?? Infinity, speed: c.speed ?? 1 });
  return out;
}

/** A cue's words: each from its mark to the next (the line whole when it has no marks). @param {Cue} cue */
function words(cue) {
  const marks = cue.marks?.length ? cue.marks : [{ index: 0, startMs: cue.startMs }];
  return marks.map((m, i) => ({ text: cue.text.slice(m.index, marks[i + 1]?.index ?? cue.text.length), ms: m.startMs }));
}

/**
 * The lines the film plays, between film seconds `from` and `to` when given: each with its words on the film's clock;
 * a word its clip cuts away (`cut`: 'in' before the clip's in point, 'out' at or after its out point) has no second.
 * @param {string} root @param {{ from?: number, to?: number }} [o]
 */
export function filmLines(root, o = {}) {
  const places = clips(root);
  /** @type {Map<string, Cue[]>} */
  const vtts = new Map();
  return captionLines(root).filter((l) => (o.from === undefined || l.end > o.from) && (o.to === undefined || l.at < o.to)).map((l) => {
    if (!vtts.has(l.source)) vtts.set(l.source, parseVtt(readFileSync(join(root, l.source), 'utf8')).lines);
    const cue = /** @type {Cue[]} */ (vtts.get(l.source))[l.cue - 1];
    const p = places.get(l.clip);
    const ws = cue && p ? words(cue).map((w) => {
      const s = w.ms / 1000;
      if (s < p.from - 1e-6) return { text: w.text, cut: /** @type {const} */ ('in') };
      if (s >= p.to - 1e-6) return { text: w.text, cut: /** @type {const} */ ('out') };
      return { text: w.text, at: r3(p.at + (s - p.from) / p.speed) };
    }) : [];
    return { id: l.id, clip: l.clip, at: l.at, end: l.end, text: l.text, source: l.source, cue: l.cue, words: ws };
  });
}

/** Lines as text, one a line (`words`: each word's film second; cut words in brackets). @param {ReturnType<typeof filmLines>} lines @param {{ words?: boolean }} [o] */
export function filmLinesText(lines, o = {}) {
  return lines.map((l) => {
    const cut = l.words.filter((w) => w.cut).map((w) => w.text.trim()).filter(Boolean);
    const timed = o.words ? `  ${l.words.map((w) => (w.cut ? `[${w.text.trim()}✂]` : `${w.text.trim()}@${w.at?.toFixed(2)}`)).filter((x) => x !== '[✂]').join(' ')}` : '';
    return `${l.id}  ${l.at.toFixed(2)}–${l.end.toFixed(2)}  「${l.text}」${cut.length ? `  ✂ 剪口切掉：${cut.join('')}` : ''}${timed}`;
  }).join('\n');
}

/** The line `id` with its .vtt, the cue's place in it, and its clip's place. @param {string} root @param {string} id */
function locate(root, id) {
  const line = captionLines(root).find((l) => l.id === id);
  if (!line) throw new Error(`no subtitle line ${id} the film plays (adu-motion captions lines)`);
  const text = readFileSync(join(root, line.source), 'utf8');
  const parsed = parseVtt(text);
  const place = clips(root).get(line.clip);
  if (!place) throw new Error(`${line.clip} is not on the timeline`);
  return { line, parsed, i: line.cue - 1, place };
}

/** A film second as the clip's file has it, ms. @param {{ at: number, from: number, speed: number }} p @param {number} t */
const sourceMs = (p, t) => Math.round((p.from + (t - p.at) * p.speed) * 1000);

/** @param {ReturnType<typeof parseVtt>} parsed @param {string} path */
const fileOf = (parsed, path) => ({ path, text: vttOf(/** @type {any} */ (parsed.lines), { speaker: parsed.speaker, cut: parsed.cut }) });

/**
 * 模板制作 11-15: the line's translations (<name>.<language>.vtt beside it) follow a split or a merge: the cue at the
 * original's times cut the same way (alignTranslation, by its own marks near the same moment), or joined. A translation
 * that cannot be cut there well stays one cue over both, and is said. Returns the files and what was said.
 * @param {string} root @param {string} source @param {readonly string[]} languages
 * @param {{ startMs: number, endMs: number }} was the original cue(s) before
 * @param {(cues: any[], k: number, cue: any) => { cues: any[], note?: string }} change
 */
function followTranslations(root, source, languages, was, change) {
  /** @type {{ path: string, text: string }[]} */
  const files = [];
  /** @type {string[]} */
  const said = [];
  for (const language of languages) {
    const path = source.replace(/\.vtt$/, `.${language}.vtt`);
    if (!existsSync(join(root, path))) continue;
    const parsed = parseVtt(readFileSync(join(root, path), 'utf8'));
    const cues = /** @type {any[]} */ (parsed.lines);
    /* the translated cue at the original's times, else the one overlapping them most */
    let k = cues.findIndex((c) => c.startMs === was.startMs && c.endMs === was.endMs);
    if (k < 0) {
      let most = 0;
      cues.forEach((c, n) => { const o = Math.min(c.endMs, was.endMs) - Math.max(c.startMs, was.startMs); if (o > most) { most = o; k = n; } });
    }
    if (k < 0) { said.push(`${path}: no cue at these times; not changed`); continue; }
    const done = change(cues, k, cues[k]);
    parsed.lines = done.cues;
    files.push(fileOf(parsed, path));
    said.push(done.note ? `${path}: ${done.note}` : `${path}: followed`);
  }
  return { files, said };
}

/**
 * One change to a subtitle line: the files to write and what it did.
 * @param {string} root
 * @param {{ op: 'text', id: string, text: string } | { op: 'split', id: string, at?: number, after?: string, time?: number }
 *   | { op: 'merge', id: string } | { op: 'retime', id: string, from?: number, to?: number, word?: number, at?: number }} change
 * @returns {{ files: { path: string, text: string }[], said: string[] }}
 */
export function lineEdit(root, change) {
  if (change.op === 'text') {
    const { line, files, skipped, notes } = captionTextChanges(root, change.id, change.text, { overridePerson: change.overridePerson === true });
    return { files, said: [change.text.trim() ? `${line.id} 「${line.text}」 → 「${change.text}」` : `${line.id} 「${line.text}」 → (taken out)`, ...skipped.map((x) => `not changed: ${x}`), ...notes] };
  }
  const { line, parsed, i, place } = locate(root, change.id);
  const cues = /** @type {Cue[]} */ (parsed.lines), cue = cues[i];
  if (change.op === 'split') {
    const marks = cue.marks ?? [];
    let idx;
    if (Number.isInteger(change.at)) idx = /** @type {number} */ (change.at);
    else if (typeof change.after === 'string' && change.after) { const k = cue.text.indexOf(change.after); if (k < 0) throw new Error(`「${change.after}」 is not in 「${cue.text}」`); idx = k + change.after.length; }
    else if (typeof change.time === 'number') { const ms = sourceMs(place, change.time); idx = marks.filter((m) => m.startMs <= ms).at(-1)?.index ?? 0; if (!idx) idx = marks.find((m) => m.startMs > ms)?.index ?? 0; }
    else throw new Error('split: at (a character, from 1), after (the words the first part ends with), or time (a film second)');
    while (idx > 0 && idx < cue.text.length && /\s/.test(cue.text[idx])) idx++;
    if (!(idx > 0 && idx < cue.text.length)) throw new Error(`split: inside 「${cue.text}」 (a character 1–${cue.text.length - 1})`);
    const next = marks.find((m) => m.index >= idx);
    const t = next?.startMs ?? Math.round(cue.startMs + (cue.endMs - cue.startMs) * idx / cue.text.length);
    const head = cue.text.slice(0, idx).trimEnd(), tail = cue.text.slice(idx).trimStart(), shift = cue.text.length - tail.length;
    if (!head || !tail) throw new Error('split: both parts need words');
    /** @type {Cue} */
    const first = { ...cue, text: head, endMs: Math.max(cue.startMs + 1, t), marks: marks.filter((m) => m.index < head.length) };
    /** @type {Cue} */
    const second = { text: tail, startMs: Math.max(cue.startMs + 1, t), endMs: cue.endMs, marks: marks.filter((m) => m.index >= shift).map((m) => ({ index: m.index - shift, startMs: m.startMs })), ...(cue.speaker ? { speaker: cue.speaker } : {}) };
    if (!first.marks?.length) delete first.marks;
    if (!second.marks?.length) delete second.marks;
    cues.splice(i, 1, first, second);
    /* 模板制作 11-15: a line cut by hand is shown as cut (CUT_NOTE written), and its translations cut with it */
    parsed.cut = true;
    const tr = followTranslations(root, line.source, line.translations ?? [], cue, (all, k, t) => {
      const [p1, p2] = alignTranslation(t.text, [{ startMs: first.startMs, endMs: first.endMs }, { startMs: second.startMs, endMs: second.endMs }]);
      if (!p1 || !p2 || p1.from === p2.from) return { cues: all, note: 'its translation cannot be cut there well: kept as one subtitle over both' };
      const a = { ...t, text: p1.text.trim(), endMs: first.endMs }, b = { ...t, text: p2.text.trim(), startMs: second.startMs };
      delete a.marks; delete b.marks;
      return { cues: [...all.slice(0, k), a, b, ...all.slice(k + 1)], note: `「${a.text}」 + 「${b.text}」` };
    });
    return { files: [fileOf(parsed, line.source), ...tr.files], said: [`${line.id} 「${cue.text}」 → 「${head}」 + 「${tail}」 (${line.source} #${i + 1}, #${i + 2})`, ...tr.said] };
  }
  if (change.op === 'merge') {
    const after = cues[i + 1];
    if (!after) throw new Error(`${line.id} is the last line of ${line.source}: nothing after it to merge`);
    const sep = HAN.test(cue.text.at(-1) ?? '') || HAN.test(after.text[0] ?? '') ? '' : ' ';
    const text = cue.text + sep + after.text, offset = cue.text.length + sep.length;
    const afterMarks = after.marks?.length ? after.marks : [{ index: 0, startMs: after.startMs }];
    /* 模板制作 11-15 (「…一<06.175>点。<00:00:05.416>”」): a word never starts before the one before it: a mark earlier than
       the last kept is dropped (its characters belong to the word before) */
    /** @type {{ index: number, startMs: number }[]} */
    const timed = [];
    for (const m of [...(cue.marks?.length ? cue.marks : [{ index: 0, startMs: cue.startMs }]), ...afterMarks.map((m) => ({ index: m.index + offset, startMs: m.startMs }))]) {
      if (!timed.length || m.startMs >= timed[timed.length - 1].startMs) timed.push(m);
    }
    /** @type {Cue} */
    const merged = { ...cue, text, endMs: Math.max(cue.endMs, after.endMs), marks: timed };
    cues.splice(i, 2, merged);
    parsed.cut = true;
    const tr = followTranslations(root, line.source, line.translations ?? [], cue, (all, k, t) => {
      const n = all.findIndex((c, j) => j > k && c.startMs >= after.startMs - 1);
      const next = n === k + 1 ? all[n] : null;
      if (!next) return { cues: all, note: 'no separate translation of the next line: kept as it was' };
      const joined = { ...t, text: `${t.text}${HAN.test(t.text.at(-1) ?? '') ? '' : ' '}${next.text}`.trim(), endMs: Math.max(t.endMs, next.endMs) };
      delete joined.marks;
      return { cues: [...all.slice(0, k), joined, ...all.slice(k + 2)], note: `「${joined.text}」` };
    });
    return { files: [fileOf(parsed, line.source), ...tr.files], said: [`${line.id} 「${cue.text}」 + 「${after.text}」 → 「${text}」 (${line.source} #${i + 1})`, ...tr.said] };
  }
  if (change.op === 'retime') {
    if (change.word !== undefined) {
      const marks = cue.marks ?? [];
      const k = /** @type {number} */ (change.word);
      if (!Number.isInteger(k) || k < 1 || k > marks.length) throw new Error(`word is 1–${marks.length} (this line's timed words)`);
      if (typeof change.at !== 'number') throw new Error('retime word: at (the film second it starts)');
      const ms = sourceMs(place, change.at), lo = k > 1 ? marks[k - 2].startMs : cue.startMs - 1, hi = marks[k]?.startMs ?? cue.endMs;
      if (!(ms > lo && ms < hi)) throw new Error(`word ${k} starts between its neighbours (film ${(place.at + (lo / 1000 - place.from) / place.speed).toFixed(2)}–${(place.at + (hi / 1000 - place.from) / place.speed).toFixed(2)} s)`);
      const before = marks[k - 1].startMs;
      marks[k - 1] = { ...marks[k - 1], startMs: ms };
      if (k === 1 && marks[0].index === 0) cue.startMs = Math.min(cue.startMs, ms);
      return { files: [fileOf(parsed, line.source)], said: [`${line.id} word ${k} 「${words(cue)[k - 1]?.text.trim()}」 ${before} → ${ms} ms in ${line.source}`] };
    }
    if (typeof change.from !== 'number' || typeof change.to !== 'number' || !(change.to > change.from)) throw new Error('retime: from and to, film seconds, from before to (or word and at)');
    const s = sourceMs(place, change.from), e = sourceMs(place, change.to);
    if (i > 0 && s < cues[i - 1].endMs) throw new Error(`retime: it would start before the line before it ends (${(place.at + (cues[i - 1].endMs / 1000 - place.from) / place.speed).toFixed(2)} s)`);
    if (cues[i + 1] && e > cues[i + 1].startMs) throw new Error(`retime: it would end after the next line starts (${(place.at + (cues[i + 1].startMs / 1000 - place.from) / place.speed).toFixed(2)} s)`);
    const scale = (/** @type {number} */ ms) => Math.round(s + (ms - cue.startMs) * (e - s) / Math.max(1, cue.endMs - cue.startMs));
    const was = [cue.startMs, cue.endMs];
    cues[i] = { ...cue, startMs: s, endMs: e, ...(cue.marks?.length ? { marks: cue.marks.map((m) => ({ ...m, startMs: scale(m.startMs) })) } : {}) };
    return { files: [fileOf(parsed, line.source)], said: [`${line.id} ${was[0]}–${was[1]} → ${s}–${e} ms in ${line.source} (film ${change.from}–${change.to} s; its words kept in proportion)`] };
  }
  throw new Error(`no such change: ${/** @type {any} */ (change).op}`);
}
