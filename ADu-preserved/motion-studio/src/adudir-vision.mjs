// ADuDir EP41 (a4 report P0, 11-08): the words, faces and kind (a screenshot, a photo…) of a picture, read with the Vision framework every Mac has
// (no model to install, nothing sent anywhere), driven from JavaScript for Automation (`osascript -l JavaScript`).
// Elsewhere it says it cannot, and the caller says so: a check that did not run is never a check that passed.
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, stat, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

/* Vision's own coordinates: 0–1, origin at the bottom left; turned to top-left here */
const SCRIPT = String.raw`
ObjC.import('Vision'); ObjC.import('Foundation');
function one(path) {
  const handler = $.VNImageRequestHandler.alloc.initWithURLOptions($.NSURL.fileURLWithPath(path), $({}));
  const text = $.VNRecognizeTextRequest.alloc.init;
  text.recognitionLevel = 0;
  text.recognitionLanguages = $(['zh-Hans', 'en-US']);
  text.usesLanguageCorrection = false;
  const faces = $.VNDetectFaceRectanglesRequest.alloc.init;
  const kinds = $.VNClassifyImageRequest.alloc.init;
  const ok = handler.performRequestsError($([text, faces, kinds]), $());
  const out = { text: [], faces: [], labels: {} };
  if (!ok) { out.error = 'not read'; return out; }
  const box = (b) => [b.origin.x, 1 - b.origin.y - b.size.height, b.size.width, b.size.height].map((v) => Math.round(v * 1000) / 1000);
  const tr = text.results;
  for (let i = 0; i < tr.count; i++) { const o = tr.objectAtIndex(i), c = o.topCandidates(1).objectAtIndex(0); out.text.push({ s: c.string.js, box: box(o.boundingBox) }); }
  const fr = faces.results;
  for (let i = 0; i < fr.count; i++) out.faces.push(box(fr.objectAtIndex(i).boundingBox));
  const kr = kinds.results;
  for (let i = 0; i < kr.count; i++) { const o = kr.objectAtIndex(i); if (o.confidence >= 0.3) out.labels[o.identifier.js] = Math.round(o.confidence * 100) / 100; }
  return out;
}
function run(argv) {
  const list = JSON.parse($.NSString.stringWithContentsOfFileEncodingError(argv[0], 4, $()).js);
  return JSON.stringify(list.map((p) => { try { return one(p); } catch (e) { return { text: [], faces: [], error: String(e) }; } }));
}`;

/* Faces looked for closer (11-13, issue #16): the whole picture and then each tile of it (a small avatar in a screenshot
   is too small for one look at the whole), with each face's feature print (a tight crop of it) to compare faces by.
   Vision gives face boxes in the whole picture's coordinates even when it looks at a tile. */
const FACES_SCRIPT = String.raw`
ObjC.import('Vision'); ObjC.import('Foundation');
const rect = (b) => ({ origin: { x: b[0], y: 1 - b[1] - b[3] }, size: { width: b[2], height: b[3] } });
function faces(path, tiles, prints) {
  const out = [];
  for (const tile of [null, ...tiles]) {
    const handler = $.VNImageRequestHandler.alloc.initWithURLOptions($.NSURL.fileURLWithPath(path), $({}));
    const req = $.VNDetectFaceRectanglesRequest.alloc.init;
    if (tile) req.regionOfInterest = rect(tile);
    if (!handler.performRequestsError($([req]), $())) continue;
    const r = req.results;
    for (let i = 0; i < r.count; i++) {
      const o = r.objectAtIndex(i), b = o.boundingBox;
      out.push({ box: [b.origin.x, 1 - b.origin.y - b.size.height, b.size.width, b.size.height].map((v) => Math.round(v * 10000) / 10000), confidence: Math.round(o.confidence * 100) / 100 });
    }
  }
  if (prints) for (const f of out) {
    const [x, y, w, h] = f.box, crop = [x + w * 0.1, y + h * 0.1, w * 0.8, h * 0.8];
    const handler = $.VNImageRequestHandler.alloc.initWithURLOptions($.NSURL.fileURLWithPath(path), $({}));
    const req = $.VNGenerateImageFeaturePrintRequest.alloc.init;
    req.regionOfInterest = rect(crop);
    if (handler.performRequestsError($([req]), $()) && req.results.count) {
      const o = req.results.objectAtIndex(0);
      /* float elements (VNElementTypeFloat, Vision's own): 4 bytes each, checked by the caller */
      f.print = o.data.base64EncodedStringWithOptions(0).js;
      f.count = o.elementCount;
    }
  }
  return out;
}
function run(argv) {
  const list = JSON.parse($.NSString.stringWithContentsOfFileEncodingError(argv[0], 4, $()).js);
  return JSON.stringify(list.map((p) => { try { return { faces: faces(p.file, p.tiles, p.prints) }; } catch (e) { return { faces: [], error: String(e) }; } }));
}`;

/** Two boxes' overlap over their union. */
export const overlap = (a, b) => {
  const x0 = Math.max(a[0], b[0]), y0 = Math.max(a[1], b[1]), x1 = Math.min(a[0] + a[2], b[0] + b[2]), y1 = Math.min(a[1] + a[3], b[1] + b[3]);
  const i = Math.max(0, x1 - x0) * Math.max(0, y1 - y0);
  return i / (a[2] * a[3] + b[2] * b[3] - i || 1);
};

/** Tiles over a picture `aspect` (height / width) times as tall as wide: a third of its width square, half overlapping. */
export function faceTiles(aspect) {
  const tw = 1 / 3, th = Math.min(1, tw / aspect), out = [];
  for (let y = 0; y < 1 - 1e-6; y += th / 2) for (let x = 0; x < 1 - 1e-6; x += tw / 2) out.push([x, y, tw, th].map((v) => Math.round(Math.min(v, 1) * 10000) / 10000));
  return out.filter(([x, y, w, h]) => x + w <= 1.0001 && y + h <= 1.0001 && w > 0 && h > 0);
}

/**
 * Faces looked for closely: the whole picture and its tiles (`aspect` given per file), the same face seen in several
 * tiles said once (its tightest box). `prints`: each face's feature print (Float32Array), to compare faces by.
 * @param {{ file: string, aspect: number }[]} pictures
 * @param {{ prints?: boolean, timeoutMs?: number }} [options]
 * @returns {Promise<Map<string, { faces: { box: number[], confidence: number, print?: Float32Array }[], error?: string }>>}
 */
export async function readFacesClosely(pictures, { prints = false, timeoutMs = 600_000 } = {}) {
  if (!visionAvailable()) throw new Error('finding faces needs macOS (its Vision framework)');
  const dir = await mkdtemp(join(tmpdir(), 'adudir-faces-'));
  const out = new Map();
  try {
    const script = join(dir, 'faces.js'), list = join(dir, 'list.json');
    await writeFile(script, FACES_SCRIPT);
    await writeFile(list, JSON.stringify(pictures.map((p) => ({ file: p.file, tiles: faceTiles(p.aspect || 1), prints }))));
    const stdout = await new Promise((resolve, reject) => execFile('osascript', ['-l', 'JavaScript', script, list],
      { maxBuffer: 64 * 1024 * 1024, timeout: timeoutMs }, (e, so, se) => (e ? reject(new Error(`Vision: ${String(se || e.message).trim().slice(0, 300)}`)) : resolve(so))));
    JSON.parse(String(stdout)).forEach((r, k) => {
      const faces = [];
      /* the same face from several tiles: once, its tightest box */
      for (const f of r.faces) {
        const same = faces.find((g) => overlap(g.box, f.box) > 0.3);
        const print = f.print ? printOf(f.print) : null;
        const face = { box: f.box, confidence: f.confidence, ...(print && print.length === Number(f.count) ? { print } : {}) };
        if (!same) faces.push(face);
        else if (f.box[2] * f.box[3] < same.box[2] * same.box[3]) Object.assign(same, face);
      }
      out.set(pictures[k].file, { faces, ...(r.error ? { error: r.error } : {}) });
    });
  } finally { await rm(dir, { recursive: true, force: true }); }
  return out;
}

const printOf = (b64) => { const b = Buffer.from(b64, 'base64'); return b.byteLength % 4 ? null : new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };

/** How far apart two feature prints are (0: the same picture; faces of one person in one recording ≈ 0.2–0.4). */
export function printDistance(a, b) {
  if (!a || !b || a.length !== b.length) return Infinity;
  let s = 0;
  for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) ** 2;
  return Math.sqrt(s);
}

/** Whether pictures can be read here. */
export const visionAvailable = () => process.platform === 'darwin';

const BATCH = 24;
/** Times a picture Vision did not read is read again. */
export const READ_AGAIN = 2;

/**
 * Each picture's words (`text: [{ s, box }]`, box [x, y, w, h] in 0–1 from the top left) and faces (`faces: [box]`).
 * `cacheFile`: what was read before, by path, size and time changed; a picture not changed is not read again. A picture
 * Vision could not read is tried READ_AGAIN times more; one still not read has `error` (its words and faces unknown).
 * @param {string[]} files absolute paths of images (PNG, JPEG, HEIC, WebP, GIF's first frame)
 * @param {{ cacheFile?: string, say?: (line: string) => void, timeoutMs?: number, vision?: ((files: string[]) => Promise<string>) | null }} [options] `vision`: for tests, Vision's JSON for a batch
 * @returns {Promise<Map<string, { text: { s: string, box: number[] }[], faces: number[][], labels?: Record<string, number>, error?: string }>>}
 */
export async function readPictures(files, { cacheFile, say, timeoutMs = 600_000, vision = null } = {}) {
  if (!vision && !visionAvailable()) throw new Error('reading words in pictures needs macOS (its Vision framework)');
  const cache = cacheFile ? await readFile(cacheFile, 'utf8').then((t) => JSON.parse(t)).catch(() => ({})) : {};
  /* v2: results carry the picture's kinds (labels) too */
  const stamp = async (f) => { const s = await stat(f); return `v2:${s.size}:${Math.round(s.mtimeMs)}`; };
  const out = new Map(), todo = [];
  for (const f of files) {
    const key = await stamp(f).catch(() => null);
    if (key && cache[f]?.stamp === key) out.set(f, cache[f].seen); else todo.push([f, key]);
  }
  if (todo.length) {
    const dir = await mkdtemp(join(tmpdir(), 'adudir-vision-'));
    const script = join(dir, 'vision.js');
    await writeFile(script, SCRIPT);
    try {
      /* 总负责 11-14: Vision now and then reads nothing of a picture (「not read」, or the whole batch fails) that it reads
         whole the next time: what it did not read is read again, twice; what still is not read comes back with its error,
         for the caller to say (never as a picture without words) */
      let left = todo;
      for (let attempt = 0; attempt < 1 + READ_AGAIN && left.length; attempt++) {
        const missed = [];
        for (let i = 0; i < left.length; i += BATCH) {
          const part = left.slice(i, i + BATCH);
          say?.(`${attempt ? 'reading again' : 'reading'} words and faces in pictures ${i + 1}–${i + part.length} of ${left.length}…`);
          const list = join(dir, `list-${attempt}-${i}.json`);
          await writeFile(list, JSON.stringify(part.map(([f]) => f)));
          /** @type {any[]} */
          let seen;
          try {
            const stdout = vision ? await vision(part.map(([f]) => f)) : await new Promise((resolve, reject) => execFile('osascript', ['-l', 'JavaScript', script, list],
              { maxBuffer: 64 * 1024 * 1024, timeout: timeoutMs }, (e, so, se) => (e ? reject(new Error(`Vision: ${String(se || e.message).trim().slice(0, 300)}`)) : resolve(so))));
            seen = JSON.parse(String(stdout));
          } catch (e) { seen = part.map(() => ({ text: [], faces: [], error: /** @type {Error} */ (e).message })); }
          part.forEach(([f, key], k) => {
            const one = seen[k] ?? { text: [], faces: [], error: 'not read' };
            out.set(f, one);
            if (one.error) missed.push([f, key]); else if (key) cache[f] = { stamp: key, seen: one };
          });
        }
        left = missed;
      }
    } finally { await rm(dir, { recursive: true, force: true }); }
    if (cacheFile) { await mkdir(dirname(cacheFile), { recursive: true }); await writeFile(cacheFile, JSON.stringify(cache)); }
  }
  return out;
}
