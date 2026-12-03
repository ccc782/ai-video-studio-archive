// @ts-check
/**
 * c5 11-12 P2: the preview's frames, where it scrubs and steps, the ones asked for. An iPhone's HEVC is in open GOPs:
 * three leading frames (RASL) before each key frame, which Chromium, sought to one of them, shows as the key frame
 * after them, so a cut set in the preview landed a frame or three off. Such a video gets, in the background, the copy a
 * render makes of it (seekable.mjs: closed GOPs, the same frames at the same times, an HDR one keeping its colours) in
 * the project's seek cache — the same one, never a second — and the preview plays that once it is made (pages.mjs,
 * closedCopyOf). Until then the original, as before: nothing waits for it.
 *
 * Asked for with the proxies (server.mjs /proxies, when the project's media is listed: opened, footage brought in)
 * while they are off; the proxies, when on, are closed-GOP copies of their own. One copy is made at a time. The cache
 * sweep (electron cache-sweep.ts) keeps the project's cache under its size, the copies used longest ago going first.
 */
import { realpathSync, statSync } from 'node:fs';
import { clipKind } from '../../src/film-doc.mjs';
import { closedCopyOf } from '../../src/adudir-video-display.mjs';
import { copyNeed, seekableCopies } from '../../src/seekable.mjs';
import { readable } from './files.mjs';
import { runMediaWork, mediaWorkSignal, isMediaAbort } from './adudir-media-tools.mjs';

/** @typedef {{ state: 'waiting' | 'making' | 'ready' | 'failed' }} CopyState */

/** Whether a file (by its version) needs one: asked once. @type {Map<string, { stamp: string, need: boolean }>} */
const needs = new Map();
/** Copies asked for and not made yet, by the file. @type {Map<string, CopyState>} */
const jobs = new Map();
/** One at a time, in the order asked. */
let queue = Promise.resolve();

/** @param {string} abs */
const stampOf = (abs) => { const st = statSync(abs, { bigint: true }); return `${st.dev}:${st.ino}:${st.size}:${st.mtimeNs}`; };

/**
 * The project's videos `rels` that need a closed-GOP copy for the preview, each one's state; asked for when not made.
 * @param {string} root @param {string[]} rels
 * @param {{ needs?: (abs: string) => Promise<boolean>, make?: (abs: string, root: string) => Promise<boolean> }} [deps] for tests
 * @returns {Promise<Record<string, CopyState>>}
 */
export async function ensureClosedCopies(root, rels, deps = {}) {
  const needed = deps.needs ?? (async (abs) => (await copyNeed(abs, { slow: false }))?.why === 'open-gop');
  const make = deps.make ?? (async (abs, at) => (await seekableCopies([abs], at, { slow: false, signal: mediaWorkSignal() })).has(abs));
  /** @type {Record<string, CopyState>} */
  const states = {};
  for (const rel of rels) {
    if (clipKind(rel) !== 'video') continue;
    let abs, stamp;
    try { abs = realpathSync.native(readable(root, rel)); stamp = stampOf(abs); } catch { continue; }
    if (closedCopyOf(root, abs)) { states[rel] = { state: 'ready' }; continue; }
    let known = needs.get(abs);
    if (!known || known.stamp !== stamp) {
      known = { stamp, need: await needed(abs).catch(() => false) };
      needs.set(abs, known);
    }
    if (!known.need) continue;
    const key = `${abs}\0${stamp}`;
    let job = jobs.get(key);
    if (!job) {
      /** @type {CopyState} */
      const fresh = { state: 'waiting' };
      jobs.set(key, job = fresh);
      const file = abs;
      queue = queue.then(() => runMediaWork(async () => {
        fresh.state = 'making';
        return make(file, root);
      }, { timeout: 30 * 60_000 }).then((made) => {
        fresh.state = made ? 'ready' : 'failed';
        if (made) jobs.delete(key);
      }, (error) => { fresh.state = 'failed'; if (isMediaAbort(error)) jobs.delete(key); }));
    }
    states[rel] = { state: job.state };
  }
  return states;
}
