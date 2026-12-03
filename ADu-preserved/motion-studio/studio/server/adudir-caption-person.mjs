// @ts-check
/**
 * aicode-22 11-15 (用户：「我已经两次把『我做了这么久的这种剪辑』手动改为『我做了这么久的自动剪辑』，但都被覆盖了」): the
 * subtitles the person changed in the desktop app are remembered, line by line, so what writes the .vtt afterwards (an
 * assistant's own script rewriting it whole, a `captions` command) cannot undo them without it being said.
 *
 * Kept in `.adudir-motion/caption-person.json`: for each subtitle file, each line the person typed (its source
 * milliseconds and the words they left). Written when the desktop app commits a `transcript` edit marked `by: 'person'`
 * (FinishingStudio's caption line edit, and its undo / redo); never by an assistant. Read by lint / look / render (a line
 * the person typed that now says something else is a warning naming both) and by `captions text` (it leaves such a line
 * alone unless told --override-person).
 */
import { readFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { writeAtomic } from './atomic.mjs';
import { parseVtt } from './transcripts.mjs';
import { inside } from './files.mjs';

export const PERSON_CAPTIONS = '.adudir-motion/caption-person.json';
const MOST_PER_FILE = 2000;

/** @typedef {{ startMs: number, endMs: number, text: string, at: number }} PersonLine */
/** @typedef {{ version: 1, files: Record<string, PersonLine[]> }} PersonCaptions */

/** What a line says, compared: spaces and a closing pause mark do not count. @param {string} text */
export const sameWords = (text) => String(text ?? '').replace(/\s+/g, '').replace(/[，。,.、！!？?；;：:…]+$/u, '');

/** @param {string} root @returns {Promise<PersonCaptions>} */
export async function readPersonCaptions(root) {
  try {
    const value = JSON.parse(await readFile(join(root, PERSON_CAPTIONS), 'utf8'));
    if (value && value.version === 1 && value.files && typeof value.files === 'object') return value;
  } catch { /* none yet, or unreadable: nothing remembered */ }
  return { version: 1, files: {} };
}

/** The line of `lines` a remembered line is: the same times, else the one overlapping it most (at least half of it). */
function lineFor(/** @type {{ startMs: number, endMs: number, text: string }[]} */ lines, /** @type {PersonLine} */ mark) {
  const exact = lines.find((l) => l.startMs === mark.startMs && l.endMs === mark.endMs);
  if (exact) return exact;
  let best = null, most = 0;
  for (const l of lines) {
    const overlap = Math.min(l.endMs, mark.endMs) - Math.max(l.startMs, mark.startMs);
    if (overlap > most) { most = overlap; best = l; }
  }
  return best && most >= (mark.endMs - mark.startMs) / 2 ? best : null;
}

/**
 * After a committed edit: each `transcript` change the person made (op.by === 'person'), its changed lines remembered
 * with the words they now say; a line the person removed is forgotten. Never throws (it is a note, not the edit).
 * @param {string} root @param {{ op: any, path: string, before: string | null, after: string | null }[]} changes
 */
export async function notePersonCaptions(root, changes) {
  const mine = changes.filter((c) => c.op?.op === 'transcript' && c.op?.by === 'person' && typeof c.after === 'string' && c.before !== c.after);
  if (!mine.length) return;
  try {
    const kept = await readPersonCaptions(root);
    const now = Date.now();
    for (const change of mine) {
      const before = change.before ? parseVtt(change.before).lines : [];
      const after = parseVtt(/** @type {string} */ (change.after)).lines;
      /** @type {PersonLine[]} */
      let marks = (kept.files[change.path] ?? []).filter((m) => lineFor(after, m));
      for (const line of after) {
        const was = lineFor(before, { ...line, at: 0 });
        if (was && was.text === line.text && was.startMs === line.startMs && was.endMs === line.endMs) continue;
        if (was && was.text === line.text) {
          /* moved, not retyped: a remembered line moves with it */
          marks = marks.map((m) => (m.startMs === was.startMs && m.endMs === was.endMs ? { ...m, startMs: line.startMs, endMs: line.endMs } : m));
          continue;
        }
        marks = marks.filter((m) => lineFor([line], m) === null);
        marks.push({ startMs: line.startMs, endMs: line.endMs, text: line.text, at: now });
      }
      kept.files[change.path] = marks.sort((a, b) => a.startMs - b.startMs).slice(-MOST_PER_FILE);
      if (!kept.files[change.path].length) delete kept.files[change.path];
    }
    const file = join(root, PERSON_CAPTIONS);
    await mkdir(dirname(file), { recursive: true });
    await writeAtomic(file, `${JSON.stringify(kept, null, 1)}\n`);
  } catch { /* the edit stands; only the note is missing */ }
}

/**
 * The lines the person typed that say something else now (or are gone): for lint / look / render.
 * @param {string} root @returns {Promise<{ path: string, startMs: number, typed: string, now: string | null }[]>}
 */
export async function personCaptionDrift(root) {
  const kept = await readPersonCaptions(root);
  const found = [];
  for (const [path, marks] of Object.entries(kept.files)) {
    let body;
    try { body = existsSync(inside(root, path)) ? await readFile(inside(root, path), 'utf8') : null; } catch { body = null; }
    if (body === null) continue;
    const lines = parseVtt(body).lines;
    for (const mark of marks) {
      const line = lineFor(lines, mark);
      if (!line) { found.push({ path, startMs: mark.startMs, typed: mark.text, now: null }); continue; }
      if (sameWords(line.text) !== sameWords(mark.text)) found.push({ path, startMs: mark.startMs, typed: mark.text, now: line.text });
    }
  }
  return found;
}

const clock = (/** @type {number} */ ms) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

/** What lint / look / render say about them: one warning each (`!`), the person's words and what is there now. */
export async function personCaptionLines(/** @type {string} */ root) {
  const drift = await personCaptionDrift(root).catch(() => []);
  return drift.map((d) => d.now === null
    ? `! ${d.path} ${clock(d.startMs)}: a subtitle the person typed in ADu Director is gone — they wrote "${d.typed}". Put it back (adu-motion captions text), or ask them.`
    : `! ${d.path} ${clock(d.startMs)}: a subtitle the person typed in ADu Director was changed back — they wrote "${d.typed}", it now says "${d.now}". Restore their words with adu-motion captions text, unless they asked for this.`);
}

/** Whether the line [startMs, endMs] of `path` is one the person typed (captions text leaves it alone). */
export async function personTyped(/** @type {string} */ root, /** @type {string} */ path, /** @type {number} */ startMs, /** @type {number} */ endMs) {
  const marks = (await readPersonCaptions(root)).files[path] ?? [];
  return marks.find((m) => lineFor([{ startMs, endMs, text: '' }], m)) ?? null;
}

/**
 * 总指挥 P2 #10 (`get asr --keep-words`): the lines timed again, their words kept: a line the person typed is remembered at
 * its new time (one cut out with the recording is forgotten). Never throws.
 * @param {string} root @param {string} path @param {{ from: { startMs: number, endMs: number }, to: { startMs: number, endMs: number } }[]} moves
 */
export async function movePersonCaptions(root, path, moves) {
  try {
    const kept = await readPersonCaptions(root);
    const marks = kept.files[path];
    if (!marks?.length) return;
    const olds = moves.map((m) => ({ ...m.from, text: '' }));
    /** @type {PersonLine[]} */
    const next = [];
    for (const mark of marks) {
      const was = lineFor(olds, mark);
      const move = was ? moves[olds.indexOf(was)] : null;
      if (move) next.push({ ...mark, startMs: move.to.startMs, endMs: move.to.endMs });
    }
    if (next.length) kept.files[path] = next.sort((a, b) => a.startMs - b.startMs); else delete kept.files[path];
    const file = join(root, PERSON_CAPTIONS);
    await mkdir(dirname(file), { recursive: true });
    await writeAtomic(file, `${JSON.stringify(kept, null, 1)}\n`);
  } catch { /* the subtitles stand; only the note is behind */ }
}
