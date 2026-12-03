// ADuDir (EP41 P1): the film's cues (cues.json, src/adudir-cues.mjs) for an editor that shows and drags them:
//
//   GET  /api/projects/:id/cues   → { cues: [{ name, clip?, source?, edge?, at?, offset, status, why?, said?, film }], rev }
//          `film`: where it falls on the film now (the file on disk); `rev`: composition.html's version (revOf)
//   POST /api/projects/:id/cues   { ops: [{ op: "cue", name, … } | { op: "cue", name, remove: true }], why?, by? }
//          → { changed, rev }: written as `adu-motion edit` writes (checked whole, kept in .adudir-motion/edits/)
//
// A drag of a cue anchored to a word, a bar or a clip's edge changes its `offset` (it still follows its anchor); one
// set by hand, its `at`. To take a drag back, post the cue as it was.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readCueFacts } from '../../src/adudir-cues.mjs';
import { cueFilmTime, cueRound, rowPlace } from '../../src/adudir-cues-time.mjs';
import { EditProblem, editFilm } from '../../src/adudir-edit.mjs';
import { FILM_FILE, readFilmFile } from '../../src/film-doc.mjs';
import { revOf } from './adudir-film-document.mjs';

/** @param {import('node:http').IncomingMessage} req @param {import('node:http').ServerResponse} res @param {string} root @param {string} rest */
export async function cuesRoute(req, res, root, rest) {
  if (rest !== 'cues' || (req.method !== 'GET' && req.method !== 'POST')) return false;
  const file = join(root, FILM_FILE);
  if (!existsSync(file)) return answer(res, 404, { error: `no ${FILM_FILE}: cues are a film's` });
  if (req.method === 'GET') {
    const text = readFileSync(file, 'utf8'), read = readFilmFile(text);
    if (!read.doc) return answer(res, 422, { error: read.problems.join('; ') });
    let facts;
    try { facts = readCueFacts(root, read.doc).cues; } catch (e) { return answer(res, 422, { error: /** @type {Error} */ (e).message }); }
    const rows = new Map(read.doc.tracks.flatMap((t) => t.clips).filter((c) => c.id).map((c) => [c.id, c]));
    const cues = facts.map((f) => ({ ...f, film: cueRound(cueFilmTime(f, f.clip && rows.get(f.clip) ? rowPlace(rows.get(f.clip)) : null)) }));
    return answer(res, 200, { cues, rev: revOf(text) });
  }
  const chunks = [];
  for await (const c of req) chunks.push(c);
  let body;
  try { body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch { return answer(res, 400, { error: 'not JSON' }); }
  const ops = Array.isArray(body?.ops) ? body.ops : null;
  if (!ops || !ops.length || ops.length > 200 || ops.some((o) => o?.op !== 'cue')) return answer(res, 400, { error: 'ops: 1–200 cue ops ({"op":"cue", "name", …})' });
  try {
    const { changed } = editFilm(root, ops, { why: typeof body.why === 'string' ? body.why : undefined, by: typeof body.by === 'string' && body.by ? body.by : 'desktop' });
    return answer(res, 200, { changed, rev: revOf(readFileSync(file, 'utf8')) });
  } catch (e) {
    if (e instanceof EditProblem || /线索|cue/.test(/** @type {Error} */ (e).message)) return answer(res, 422, { error: /** @type {Error} */ (e).message });
    throw e;
  }
}

function answer(res, status, value) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(value));
  return true;
}
