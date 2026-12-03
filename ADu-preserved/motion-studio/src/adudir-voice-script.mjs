// @ts-check
/**
 * ADuDir (EP41 report): `adu-motion get tts --script lines.json`: a voice-over script, line by line, spoken again only
 * where it changed. Each line `{ id, text, voice?, instruction? }` is spoken as a take of its own,
 * `assets/audio/vo/<id>.<hash8>.wav` and its word-timed `.vtt` (hash8: of its text, voice and instruction), so an
 * earlier take stays as it was: the film's clip is pointed at the new one (`edit revoice`, or the editor's one edit),
 * and an undo points it back at a file that still says what it said (adudir-38 11-09: a take written over in place
 * was heard cut short after an undo, for credits spent). A line whose take as it reads now is there is not asked
 * again, nothing paid (a line changed back, or redone after an undo); a changed one, a new one, or one whose file is
 * missing or whose last run did not finish is spoken (`get tts`, 2–4 at once; MotionGit does not charge twice for the
 * very same line). A project voiced before takes (`<id>.wav`) keeps that file as the take it is.
 *
 * What it made is `.adudir-motion/voice-script.json` (profile adudir.voice-script/1), written last, once every file is in
 * place, so whoever reads it (adudir-83's `edit revoice`, which moves what follows a line that got longer or shorter)
 * reads new files:
 *   { id, src, vtt, dur, out, speechEnd, clip, changed, prevOut, hash }
 *   `out`: where its clip should end (its last syllable whole, get tts); `clip`: the clip of composition.html playing
 *   `src`, or null; `prevOut`: the line's `out` before this run (changed lines; null when there was none).
 * A line that had a translation (`<id>.<language>.vtt`) and changed is translated again, as `captions translate` does.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { FILM_FILE, readFilmFile } from './film-doc.mjs';

export const SCRIPT_FILE = '.adudir-motion/voice-script.json';
export const SCRIPT_PROFILE = 'adudir.voice-script/1';
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const VO = 'assets/audio/vo';

/** A take's name (get tts --out): the line's id and its hash, so another wording is another file. @param {string} id @param {string} hash */
export const takeName = (id, hash) => `${id}.${hash.slice(0, 8)}`;

/** @typedef {{ src: string, vtt: string, dur: number | null, out: number | null, speechEnd: number | null }} Take */
/** Every finished take a row knows, by the line's hash (a row from before takes: its one file). @param {ScriptRow | undefined} row @returns {Record<string, Take>} */
function takesOf(row) {
  const takes = { ...(row?.takes ?? {}) };
  if (row?.hash && row.src && row.done !== false && !takes[row.hash]) takes[row.hash] = { src: row.src, vtt: row.vtt, dur: row.dur, out: row.out, speechEnd: row.speechEnd };
  return takes;
}
/** @param {string} root @param {Take | undefined} take */
const takeThere = (root, take) => Boolean(take && existsSync(join(root, take.src)) && existsSync(join(root, take.vtt)));
/** The clip playing one of the line's takes, and which (hash null: its file from before takes, `<id>.wav`, no row for it). @param {Map<string, string>} clips @param {string} id @param {Record<string, Take>} takes */
function clipOfLine(clips, id, takes) {
  for (const [hash, take] of Object.entries(takes)) { const clip = clips.get(take.src); if (clip) return { clip, hash, src: take.src }; }
  const plain = `${VO}/${id}.wav`, clip = clips.get(plain);
  return clip ? { clip, hash: /** @type {string | null} */ (null), src: plain } : null;
}

/** @typedef {{ id: string, text: string, voice?: string, instruction?: string }} ScriptLine */
/** @typedef {{ id: string, src: string, vtt: string, dur: number | null, out: number | null, speechEnd: number | null, clip: string | null, changed: boolean, prevOut: number | null, hash: string, done?: boolean, text?: string, voice?: string, instruction?: string, takes?: Record<string, { src: string, vtt: string, dur: number | null, out: number | null, speechEnd: number | null }>, name?: string }} ScriptRow */

/** Where a project keeps its voice-over script when it keeps one (the editor writes here). */
export const SOURCE_FILE = 'voice/script.json';

/** A line's identity: what it says, in which voice, how. @param {ScriptLine} l @param {string} voice */
export const lineHash = (l, voice) => createHash('sha256').update(JSON.stringify({ text: l.text, voice: l.voice ?? voice, instruction: l.instruction ?? '' })).digest('hex').slice(0, 24);

/** The script's lines, checked. @param {unknown} raw @returns {ScriptLine[]} */
export function readScriptLines(raw) {
  if (!Array.isArray(raw)) throw Object.assign(new Error('the script is a list: [{ "id": "c5", "text": "…", "voice"?: "…", "instruction"?: "…" }, …]'), { code: 2 });
  const seen = new Set();
  return raw.map((l, i) => {
    const id = typeof l?.id === 'string' ? l.id.trim() : '';
    const text = typeof l?.text === 'string' ? l.text.trim() : '';
    if (!ID_RE.test(id)) throw Object.assign(new Error(`line ${i + 1}: an id is a plain name (letters, digits, - and _), e.g. "c5"`), { code: 2 });
    if (seen.has(id)) throw Object.assign(new Error(`line ${i + 1}: the id "${id}" is used twice`), { code: 2 });
    seen.add(id);
    if (!text) throw Object.assign(new Error(`line ${i + 1} (${id}): no text`), { code: 2 });
    return { id, text, ...(typeof l.voice === 'string' && l.voice.trim() ? { voice: l.voice.trim() } : {}), ...(typeof l.instruction === 'string' && l.instruction.trim() ? { instruction: l.instruction.trim() } : {}) };
  });
}

/** The last run's rows by id. @param {string} root @returns {Map<string, ScriptRow>} */
function lastRun(root) {
  try {
    const kept = JSON.parse(readFileSync(join(root, SCRIPT_FILE), 'utf8'));
    return new Map((Array.isArray(kept?.lines) ? kept.lines : []).filter((/** @type {any} */ r) => r && typeof r.id === 'string').map((/** @type {ScriptRow} */ r) => [r.id, r]));
  } catch { return new Map(); }
}

/** composition.html's clip playing each file (its src without a media fragment). @param {string} root */
function clipsBySrc(root) {
  /** @type {Map<string, string>} */
  const out = new Map();
  try {
    const doc = readFilmFile(readFileSync(join(root, FILM_FILE), 'utf8')).doc;
    for (const t of doc?.tracks ?? []) for (const c of t.clips) {
      const src = String(c.src).split('#')[0].replace(/^\.\//, '');
      if (!out.has(src) && c.id) out.set(src, c.id);
    }
  } catch { /* no film yet */ }
  return out;
}

/**
 * Which lines of the script would be spoken now, before anything is (the quote and the person's go-ahead come first:
 * C16): the rows as speakScript keeps them, and `todo`, the lines that need a call (changed, new, missing or
 * unfinished, and, with `only`, among those named). A line whose take as it reads now is there is not in it.
 * @param {{ root: string, lines: ScriptLine[], voice?: string, only?: readonly string[] }} o
 */
export function planScript({ root, lines, voice = '', only }) {
  const before = lastRun(root), clips = clipsBySrc(root);
  /** @type {ScriptRow[]} */
  const rows = lines.map((l) => {
    const hash = lineHash(l, voice), was = before.get(l.id), takes = takesOf(was), take = takes[hash];
    const on = clipOfLine(clips, l.id, takes);
    /* what it says, kept with it: the editor shows it and tells a line changed since from one voiced */
    const said = { text: l.text, voice: l.voice ?? voice, ...(l.instruction ? { instruction: l.instruction } : {}) };
    /* where the clip ends now, in its file: what the film moves from when the line's length changes */
    const prevOut = on ? (on.hash ? takes[on.hash]?.out : was?.out) ?? null : was?.out ?? null;
    /** @type {ScriptRow} */
    const row = { id: l.id, ...said, src: '', vtt: '', dur: null, out: null, speechEnd: null, clip: on?.clip ?? null, changed: true, prevOut, hash, takes };
    if (take && takeThere(root, take)) {
      /* its take as it reads now is there: nothing asked; changed only when the film plays another take (an undo) */
      const changed = Boolean(on && on.hash !== hash);
      return { ...row, ...take, changed, prevOut: changed ? prevOut : null };
    }
    const name = takeName(l.id, hash);
    return { ...row, src: `${VO}/${name}.wav`, vtt: `${VO}/${name}.vtt`, done: false, name };
  });
  /* `only`: just these lines spoken now (the editor's one line); the rest stay as they were, changed or not */
  if (only) for (const r of [...rows]) if (r.changed && !only.includes(r.id)) {
    const was = before.get(r.id);
    if (was) { Object.assign(r, { ...was, changed: false, prevOut: null }); delete r.name; }
    else rows.splice(rows.indexOf(r), 1); // never voiced: left out, still new
  }
  const todo = rows.filter((r) => r.changed && r.name && (!only || only.includes(r.id)));
  return { rows, todo, before };
}

/**
 * Speak the script. `speak(line, voice)` runs one `get tts` and resolves with its receipt (src, dur, out, speechEnd).
 * `retranslate(src, language)` translates one recording again. Resolves with the rows, written to SCRIPT_FILE, and what
 * the lines spoken now took (`credits`: their receipts' MotionGit charges summed; null when none said).
 * @param {{ root: string, lines: ScriptLine[], voice?: string, parallel?: number,
 *   speak: (line: ScriptLine & { out: string }, voice: string) => Promise<Record<string, unknown>>, script?: string | null, only?: readonly string[],
 *   retranslate?: (src: string, language: string) => Promise<void>, say?: (line: string) => void }} o
 */
export async function speakScript({ root, lines, voice = '', parallel = 3, speak, retranslate, say = () => {}, script = null, only }) {
  const { rows, todo } = planScript({ root, lines, voice, only });
  if (!voice && todo.some((r) => !lines.find((l) => l.id === r.id)?.voice)) {
    throw Object.assign(new Error('say the voice: --voice <voiceId> for every line, or "voice" on each line (adu-motion get voice lists them)'), { code: 2 });
  }
  say(`${todo.length} of ${rows.length} line${rows.length === 1 ? '' : 's'} to speak${todo.length < rows.length ? `; ${rows.length - todo.length} kept as they are` : ''}`);
  const languages = (/** @type {string} */ id) => {
    try {
      return [...new Set(readdirSync(join(root, VO)).map((f) => new RegExp(`^${id}(?:\\.[0-9a-f]{8})?\\.([a-z]{2,3}(?:-[A-Za-z0-9]+)?)\\.vtt$`).exec(f)?.[1]).filter(Boolean))];
    } catch { return []; }
  };
  /** @type {Error[]} */
  const failed = [];
  /* 用户 11-16: what the lines spoken now took, as MotionGit said (null: none said) */
  /** @type {number | null} */
  let credits = null;
  let next = 0;
  const worker = async () => {
    while (next < todo.length) {
      const row = todo[next++];
      const line = /** @type {ScriptLine} */ (lines.find((l) => l.id === row.id));
      const had = languages(row.id);
      try {
        const r = await speak({ ...line, out: /** @type {string} */ (row.name) }, line.voice ?? voice);
        if (typeof r.credits === 'number' && Number.isFinite(r.credits) && r.credits >= 0) credits = (credits ?? 0) + r.credits;
        row.dur = numberOr(r.dur); row.out = numberOr(r.out) ?? row.dur; row.speechEnd = numberOr(r.speechEnd);
        delete row.done; delete row.name;
        row.takes = { ...row.takes, [row.hash]: { src: row.src, vtt: row.vtt, dur: row.dur, out: row.out, speechEnd: row.speechEnd } };
        const base = row.src.replace(/\.wav$/, '');
        for (const language of had) if (!existsSync(join(root, `${base}.${language}.vtt`))) await retranslate?.(row.src, /** @type {string} */ (language)).catch((e) => say(`  ${row.id}: its ${language} translation was not made again (${e.message}); run adu-motion captions translate ${language}`));
        say(`  ${row.id}: ${row.dur ?? '?'} s, out ${row.out ?? '?'}${row.prevOut != null && row.out != null ? ` (was ${row.prevOut})` : ''}`);
      } catch (e) {
        failed.push(Object.assign(/** @type {Error} */ (e), { line: row.id }));
        say(`✗ ${row.id}: ${/** @type {Error} */ (e).message}`);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(4, parallel)) }, worker));
  /* last, once every file is in: whoever reads it reads new files */
  const file = join(root, SCRIPT_FILE);
  mkdirSync(join(root, '.adudir-motion'), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  for (const r of rows) delete r.name;
  writeFileSync(tmp, `${JSON.stringify({ profile: SCRIPT_PROFILE, voice: voice || null, ...(script ? { script } : {}), lines: rows }, null, 2)}\n`);
  renameSync(tmp, file);
  return { rows, failed, credits };
}

/** @param {unknown} v */
const numberOr = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/**
 * Each line of the project's script and where it stands (the editor's view): `voiced` as voiced last; `edited` its text,
 * voice or instruction changed since; `stale` its file missing or its last run unfinished; `new` never voiced. The script
 * is the one last voiced from (`script` in voice-script.json, or voice/script.json), else the lines as last voiced.
 * @param {string} root
 */
export function voiceScriptStatus(root) {
  /** @type {{ voice?: string | null, script?: string, lines?: ScriptRow[] }} */
  let kept = {};
  try { kept = JSON.parse(readFileSync(join(root, SCRIPT_FILE), 'utf8')); } catch { /* never voiced */ }
  const rows = new Map((kept.lines ?? []).map((r) => [r.id, r]));
  const voice = kept.voice ?? '';
  const named = typeof kept.script === 'string' && !kept.script.startsWith('/') && !kept.script.includes('..') ? kept.script : null;
  const scriptPath = [named, SOURCE_FILE].find((p) => p && existsSync(join(root, p))) ?? null;
  /** @type {ScriptLine[]} */
  let lines;
  try { lines = scriptPath ? readScriptLines(JSON.parse(readFileSync(join(root, scriptPath), 'utf8'))) : [...rows.values()].filter((r) => r.text).map((r) => ({ id: r.id, text: /** @type {string} */ (r.text), ...(r.voice ? { voice: r.voice } : {}), ...(r.instruction ? { instruction: r.instruction } : {}) })); }
  catch (e) { return { script: scriptPath, voice, error: /** @type {Error} */ (e).message, lines: [] }; }
  const clips = clipsBySrc(root);
  return {
    script: scriptPath, voice,
    lines: lines.map((l) => {
      const row = rows.get(l.id), hash = lineHash(l, voice), takes = takesOf(row), take = takes[hash];
      const on = clipOfLine(clips, l.id, takes), ready = takeThere(root, take);
      /* voiced: the film plays its take as it reads now (or, on no clip, that take is there); edited: it plays another
         (the words changed, or an undo went back to an earlier take); stale: its take's file is missing or unfinished */
      const state = on
        ? (on.hash === hash ? (ready ? 'voiced' : 'stale') : on.hash ? 'edited' : row ? (row.hash === hash && row.done === false ? 'stale' : 'edited') : 'stale')
        : ready ? 'voiced' : row ? (row.hash !== hash ? 'edited' : 'stale') : 'new';
      const src = take?.src ?? `${VO}/${takeName(l.id, hash)}.wav`;
      return { id: l.id, text: l.text, voice: l.voice ?? (voice || null), instruction: l.instruction ?? null, state, src, clip: on?.clip ?? null,
        dur: take?.dur ?? row?.dur ?? null, out: take?.out ?? row?.out ?? null };
    }),
  };
}

/**
 * Change one line of the project's script (its text, voice or instruction) in its script file, made from the lines last
 * voiced when the project has none yet (voice/script.json). Returns the line as kept.
 * @param {string} root @param {{ id: string, text?: string, voice?: string | null, instruction?: string | null }} change
 */
export function setScriptLine(root, change) {
  const status = voiceScriptStatus(root);
  const path = status.script ?? SOURCE_FILE;
  const lines = status.lines.map((l) => ({ id: l.id, text: l.text, ...(l.voice && l.voice !== status.voice ? { voice: l.voice } : {}), ...(l.instruction ? { instruction: l.instruction } : {}) }));
  let line = lines.find((l) => l.id === change.id);
  if (!line) { line = { id: change.id, text: '' }; lines.push(line); }
  if (typeof change.text === 'string') line.text = change.text.trim();
  if (change.voice !== undefined) { if (change.voice) line.voice = change.voice; else delete line.voice; }
  if (change.instruction !== undefined) { if (change.instruction) line.instruction = change.instruction; else delete line.instruction; }
  readScriptLines(lines);
  mkdirSync(join(root, path, '..'), { recursive: true });
  const tmp = join(root, `${path}.${process.pid}.tmp`);
  writeFileSync(tmp, `${JSON.stringify(lines, null, 2)}\n`);
  renameSync(tmp, join(root, path));
  return line;
}
