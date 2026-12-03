// ADuDir: the preview's ducking (adudir-duck.mjs), worked out as render works it out, for the editor to play:
//
//   POST /api/projects/:id/ducks   { duration, sounds: [{ clip, src, at, from, to, speed, volume, duck, track?, trackId? }] }
//   → { rate: 100, ducks: { <clip>: { at, gains: [linear gain per 10 ms from `at`], report } } }
//
// `sounds` is what the editor hears (the clips it plays, their duck as the clip's data-adudir-duck says it); each
// ducking one comes back with its gain curve, to multiply in (Web Audio: gain.setValueCurveAtTime(gains, at, n / rate)).
// Sounds it follows are read from the project's files (16 kHz, once each); nothing is written but the kept levels of
// those files (the gain files are render's and export's own: they write theirs when they mix).
import { resolveDucks, outDir } from '../../src/shared.mjs';
import { DUCK_RATE } from '../../src/adudir-duck.mjs';

/** @param {import('node:http').IncomingMessage} req @param {import('node:http').ServerResponse} res @param {string} root @param {string} rest */
export async function duckRoute(req, res, root, rest) {
  if (rest !== 'ducks' || req.method !== 'POST') return false;
  const chunks = [];
  for await (const c of req) chunks.push(c);
  let body;
  try { body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch { return answer(res, 400, { error: 'not JSON' }); }
  const sounds = Array.isArray(body?.sounds) ? body.sounds : null;
  const duration = Number(body?.duration);
  if (!sounds || !(duration > 0) || duration > 86400 || sounds.length > 2000) return answer(res, 400, { error: 'sounds (a list) and duration (seconds) please' });
  let ducked;
  try { ducked = await resolveDucks(sounds, { root, duration, work: outDir(root, 'duck'), gainFiles: false }); }
  catch (e) { return answer(res, 422, { error: /** @type {Error} */ (e).message }); }
  /** @type {Record<string, { at: number, gains: number[], report: unknown }>} */
  const ducks = {};
  for (const c of ducked) {
    if (!c.duckGains) continue;
    ducks[c.clip] = { at: c.duckFrom ?? c.at ?? 0, gains: Array.from(c.duckGains, (db) => Math.round(10 ** (db / 20) * 1e4) / 1e4), report: c.ducked };
  }
  return answer(res, 200, { rate: DUCK_RATE, ducks });
}

function answer(res, status, value) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(value));
  return true;
}
