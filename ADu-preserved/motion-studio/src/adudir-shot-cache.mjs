// ADuDir (EP41 report P0, incremental render): chunks of a film kept by what they show, so a film changed in one place is
// drawn again only there. A render's resumed chunks (render-resume.mjs) are used only when nothing at all changed; here
// each chunk has a key of its own:
//
//   the engine and the render's settings (rate, size, blur, the encoder…), not the stretch nor where the film is
//   every clip that shows in the chunk (a frame either side: a blurred frame reaches half a frame out): what it is
//     (its attributes but its place on the film), its track, its order, the stretch of its own time drawn, and every
//     file its page took (its scripts, pictures, fonts, footage, data, as the pages asked for them: by referer), each as
//     it is now
//   the subtitles drawn over it (the burn page's), in its own time
//
// and is kept under that key (cache/render/shots/<key>.mp4). The chunks start at the film's cuts: a shot moved whole
// keeps its chunks (its own time is the same), a shot changed is drawn again, the others are joined as they are. A clip
// over the whole film that draws its time (a HUD with a timecode) is drawn again wherever its time moved: rightly.
//
// What a page took is known once it was drawn: the pages' files are kept with the cache (deps.json, page → files). A
// page not drawn before has no key yet, and is drawn.
import { createHash } from 'node:crypto';
import { closeSync, existsSync, linkSync, copyFileSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { CHUNK_SECONDS, chunkProblem, KEPT_DAYS, signature } from './render-resume.mjs';
import { sealedSignature } from './adudir-sealed.mjs';

/** A project's shots kept at most, in bytes: past it, the least recently used go first (c5: the person's disk is theirs). */
export const KEEP_BYTES = 5 * 2 ** 30;
/** Files larger than this are known by their size and their first and last MB (not their time: an export's frozen copy
 * of the project is written anew each time). */
const WHOLE_UP_TO = 2 ** 20;

/** What a file is, the same in a copy of it: its content's hash, or for a large one its size and ends; '' when gone. @param {string} file */
export function contentSignature(file) {
  let st;
  try { st = statSync(file); } catch { return sealedSignature(file); }
  if (!st.isFile()) return '';
  if (st.size <= WHOLE_UP_TO) return signature(file);
  const h = createHash('sha1').update(String(st.size));
  let fd;
  try {
    fd = openSync(file, 'r');
    const head = Buffer.alloc(WHOLE_UP_TO), tail = Buffer.alloc(WHOLE_UP_TO);
    h.update(head.subarray(0, readSync(fd, head, 0, WHOLE_UP_TO, 0)));
    h.update(tail.subarray(0, readSync(fd, tail, 0, WHOLE_UP_TO, st.size - WHOLE_UP_TO)));
  } catch { return ''; } finally { if (fd != null) closeSync(fd); }
  return `${st.size}:${h.digest('hex').slice(0, 24)}`;
}
const round = (/** @type {number} */ t) => Math.round(t * 1e6) / 1e6;

/**
 * Frames [f0, f1) in chunks that start at each cut (`cuts`: frames), each at most CHUNK_SECONDS (whole seconds from the
 * shot's start, as chunksOf cuts a stretch), so a shot drawn again with the same frames is cut the same way.
 * @param {number} f0 @param {number} f1 @param {number} fps @param {number[]} cuts @param {number} [size] frames a chunk at most
 */
export function shotChunks(f0, f1, fps, cuts, size = CHUNK_SECONDS * Math.max(1, Math.round(fps))) {
  const starts = [...new Set([f0, ...cuts.filter((f) => f > f0 && f < f1)])].sort((a, b) => a - b);
  const chunks = [];
  starts.forEach((start, i) => {
    const end = starts[i + 1] ?? f1;
    for (let a = start; a < end; a += size) chunks.push({ a, b: Math.min(end, a + size) });
  });
  /* adudir-83 11-11: a part of a few frames is encoded without B-frames, so its decode times start on 0 where its
     neighbours' start two frames early; joined by stream copy the times collide (frames of 0.1 s and ~0 s, 29.82 fps,
     media_fps_mismatch). No part is shorter than half a second: a short one goes with the part before it (the one after,
     at the start), even across a cut. Parts of half a second or more are cut exactly as before. */
  const least = Math.max(1, Math.min(size, Math.round(fps / 2)));
  for (let i = 0; i < chunks.length && chunks.length > 1;) {
    if (chunks[i].b - chunks[i].a >= least) { i++; continue; }
    if (i > 0) { chunks[i - 1].b = chunks[i].b; chunks.splice(i, 1); }
    else { chunks[1].a = chunks[0].a; chunks.splice(0, 1); }
  }
  return chunks;
}

/**
 * The files a page took, and theirs in turn (as the pages asked for them), from `graph` (file → files it asked for).
 * @param {Map<string, Set<string>> | Record<string, string[]> | ((file: string) => Iterable<string>)} graph @param {string} page
 */
export function closure(graph, page) {
  const get = (/** @type {string} */ f) => (typeof graph === 'function' ? [...graph(f)] : graph instanceof Map ? [...(graph.get(f) ?? [])] : graph[f] ?? []);
  const all = new Set([page]);
  const todo = [page];
  while (todo.length) for (const next of get(/** @type {string} */ (todo.pop()))) if (!all.has(next)) { all.add(next); todo.push(next); }
  return [...all].sort();
}

/**
 * The shot cache of a project: `dir` (cache/render/shots), the pages' files as kept (`deps`), and the keys of chunks.
 * @param {string} dir @param {string} root the project's folder (files are named in it) @param {string} [ext] the chunks' container
 */
export function shotCache(dir, root, ext = '.mp4') {
  mkdirSync(dir, { recursive: true });
  const depsFile = join(dir, 'deps.json');
  /** @type {Record<string, string[]>} files by their name in the project (`@/…`) */
  let deps = {};
  try { deps = JSON.parse(readFileSync(depsFile, 'utf8')); } catch { /* none yet */ }
  const nameOf = (/** @type {string} */ file) => { const r = relative(root, file); return r.startsWith('..') ? resolve(file) : `@/${r.split(sep).join('/')}`; };
  const fileOf = (/** @type {string} */ name) => (name.startsWith('@/') ? join(root, ...name.slice(2).split('/')) : name);
  /** this render's pages and what they took (file → files) */
  const graph = new Map();
  /** each file's signature, once a render (dozens of chunks share the same pages) */
  const signed = new Map();
  const signOnce = (/** @type {string} */ file) => { if (!signed.has(file)) signed.set(file, contentSignature(file)); return signed.get(file); };
  /** what a file took, as this render and those before saw it */
  const knownOf = (/** @type {string} */ f) => new Set([...(graph.get(f) ?? []), ...(deps[f] ?? [])]);
  return {
    dir,
    /** A file asked for by `referer` (a page's address on `origin`). @param {string} file @param {string | null} referer @param {string} origin @param {(path: string) => string | null} fileAt */
    seen(file, referer, origin, fileAt) {
      /* every file asked for is known, though it asks for nothing itself (a page of its own markup only) */
      const self = nameOf(file);
      if (!graph.has(self)) graph.set(self, new Set());
      if (!referer || !referer.startsWith(origin)) return;
      const page = fileAt(decodeURIComponent(new URL(referer).pathname));
      if (!page || page === file) return;
      const from = nameOf(page);
      if (!graph.has(from)) graph.set(from, new Set());
      graph.get(from).add(nameOf(file));
    },
    /**
     * A chunk's key, or null when a page in it has not been drawn yet (what it takes is not known).
     * `file`: a page clip's page (what it took counts), or a picture's or footage's own file.
     * @param {{ global: unknown, clips: { file: string | null, page: boolean, what: unknown, from: number, to: number }[], subtitles?: unknown }} o
     */
    key({ global, clips, subtitles }) {
      const h = createHash('sha256').update(JSON.stringify(global)).update('\0');
      for (const c of clips) {
        h.update(JSON.stringify(c.what)).update(`\0${round(c.from)}:${round(c.to)}\0`);
        if (!c.file) continue;
        const name = nameOf(c.file);
        /* what it took, as this render and the ones before saw it (a page may ask for a picture only as it is drawn) */
        const took = !c.page ? [name] : graph.has(name) || deps[name] ? closure(knownOf, name) : null;
        if (!took) return null;
        for (const f of took) h.update(f).update('=').update(signOnce(fileOf(f))).update('\0');
      }
      h.update(JSON.stringify(subtitles ?? null));
      return h.digest('hex').slice(0, 32);
    },
    file: (/** @type {string} */ key) => join(dir, `${key}${ext}`),
    /** How a chunk was cut to be drawn by more browsers at once ([from, to) frames from its start), when it was. @param {string} key */
    parts(key) {
      if (existsSync(join(dir, `${key}${ext}`))) return null;
      try { const p = JSON.parse(readFileSync(join(dir, `${key}.parts.json`), 'utf8')); return Array.isArray(p) && p.length > 1 ? p : null; } catch { return null; }
    },
    /** @param {string} key @param {[number, number][]} parts */
    cut(key, parts) { try { writeFileSync(join(dir, `${key}.parts.json`), JSON.stringify(parts)); } catch { /* drawn whole next time */ } },
    /** A kept chunk for `key` of `frames` frames, whole: its file (marked used now), or null. @param {string} key @param {{ a: number, b: number }} c */
    has(key, c) {
      const file = join(dir, `${key}${ext}`);
      if (!existsSync(file)) return null;
      /* what it was when kept, decoded whole (render checks the bytes are still those) */
      let proof = null;
      try { proof = JSON.parse(readFileSync(`${file}.json`, 'utf8')); } catch { /* kept before proofs: decoded again */ }
      if (proof && (proof.frames !== c.b - c.a || typeof proof.sha256 !== 'string')) proof = null;
      const problem = chunkProblem(file, c);
      if (process.env.ADUDIR_RENDER_SHOTS_DEBUG && problem) console.error(`shots: ${key} for ${c.a}-${c.b}: ${problem}`);
      if (problem) { rmSync(file, { force: true }); return null; }
      try { const now = new Date(); utimesSync(file, now, now); } catch { /* read-only: still good */ }
      return { file, sha256: proof?.sha256 ?? null };
    },
    /** Keep a whole chunk under `key` (a link when the disk allows, else a copy), with its proof: the sha256 and frames
     * it had when it was decoded whole. @param {string} key @param {string} chunk @param {{ sha256: string, frames: number } | null} [proof] */
    keep(key, chunk, proof = null) {
      const file = join(dir, `${key}${ext}`);
      if (existsSync(file)) return;
      const part = `${file}.${process.pid}.part`;
      try { linkSync(chunk, part); } catch { try { copyFileSync(chunk, part); } catch { return; } }
      try { if (proof) writeFileSync(`${file}.json`, JSON.stringify(proof)); renameSync(part, file); } catch { rmSync(part, { force: true }); }
    },
    /** The pages' files learned now, kept for the next render; old shots go. */
    save() {
      /* added to what was known, never in place of it: a render that joined a page's chunks without drawing it saw only
         some of what it takes */
      for (const [page, files] of graph) deps[page] = [...new Set([...(deps[page] ?? []), ...files])].sort();
      try { writeFileSync(`${depsFile}.new`, JSON.stringify(deps)); renameSync(`${depsFile}.new`, depsFile); } catch { /* next time */ }
      sweepShots(dir);
    },
  };
}

/** Shots not used for KEPT_DAYS go, then the least recently used while all pass KEEP_BYTES. @param {string} dir */
export function sweepShots(dir, { now = Date.now(), maxBytes = KEEP_BYTES } = {}) {
  let names = [];
  try { names = readdirSync(dir).filter((n) => /^[0-9a-f]{32}\.[a-z0-9]+$/.test(n)); } catch { return; }
  /* how chunks were cut: kept as long as a chunk */
  for (const n of (() => { try { return readdirSync(dir).filter((x) => x.endsWith('.parts.json')); } catch { return []; } })()) { try { if (now - statSync(join(dir, n)).mtimeMs > KEPT_DAYS * 864e5) rmSync(join(dir, n), { force: true }); } catch { /* gone */ } }
  const kept = [];
  for (const name of names) {
    const file = join(dir, name);
    let st; try { st = statSync(file); } catch { continue; }
    if (now - st.mtimeMs > KEPT_DAYS * 864e5) { rmSync(file, { force: true }); rmSync(`${file}.json`, { force: true }); continue; }
    kept.push({ file, bytes: st.size, at: st.mtimeMs });
  }
  let bytes = kept.reduce((n, k) => n + k.bytes, 0);
  for (const k of kept.sort((a, b) => a.at - b.at)) { if (bytes <= maxBytes) break; rmSync(k.file, { force: true }); rmSync(`${k.file}.json`, { force: true }); bytes -= k.bytes; }
}

/** Mixes kept per project at most (each a whole film's sound: a few MB). */
const KEEP_MIXES = 12;

/**
 * EP41 (c5): a film's sound kept by what goes into it, so an export that changed only pictures or subtitles takes the
 * mix it made before (about half of what was left of an export of EP41). The key: every sound clip as the mix takes it
 * (its file and its ducking gains by content, its place, volume, envelope, fades, speed), the length, the codec and the
 * loudness asked. A loudness target makes each part of the mix depend on all of it: a changed voice mixes all again.
 * @param {string} dir the project's mix cache @param {string} ext the sound's container
 */
export function mixCache(dir, ext) {
  mkdirSync(dir, { recursive: true });
  const keyOf = (/** @type {unknown[]} */ clips, /** @type {unknown} */ rest) => createHash('sha256')
    .update(JSON.stringify({ version: 2, clips, rest }, (k, v) => (k === 'file' && typeof v === 'string' ? contentSignature(v) : v))).digest('hex').slice(0, 32);
  return {
    keyOf,
    /** The kept sound and what its loudness target did, copied to `file`; null when none. @param {string} key @param {string} file */
    take(key, file) {
      const kept = join(dir, `${key}${ext}`);
      if (!existsSync(kept) || !existsSync(`${kept}.json`)) return null;
      try {
        const loud = JSON.parse(readFileSync(`${kept}.json`, 'utf8')).loud ?? null;
        copyFileSync(kept, file);
        const now = new Date(); utimesSync(kept, now, now);
        return { loud };
      } catch { return null; }
    },
    /** Keep a mix just made; the least recently used past KEEP_MIXES go. @param {string} key @param {string} file @param {unknown} loud */
    keep(key, file, loud) {
      const kept = join(dir, `${key}${ext}`);
      try {
        copyFileSync(file, `${kept}.part`); renameSync(`${kept}.part`, kept);
        writeFileSync(`${kept}.json`, JSON.stringify({ loud }));
      } catch { return; }
      const all = readdirSync(dir).filter((n) => /^[0-9a-f]{32}\.[a-z0-9]+$/.test(n)).map((n) => ({ n, at: statSync(join(dir, n)).mtimeMs })).sort((a, b) => b.at - a.at);
      for (const old of all.slice(KEEP_MIXES)) { rmSync(join(dir, old.n), { force: true }); rmSync(join(dir, `${old.n}.json`), { force: true }); }
    },
  };
}

/** A file's sha256. @param {string} file */
export const fileSha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');
