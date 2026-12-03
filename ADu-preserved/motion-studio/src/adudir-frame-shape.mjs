// ADuDir (vfr-mid-frame 11-16): whether a video's frames are uneven enough that its seekable copy must keep them as
// they are, and the host must tell the timeline where they are irregular. One judgement for both (seekable.mjs,
// host.mjs): a video is uneven when a frame is missing (no frame for more than one and a half of its nominal frames), or
// when its frames have drifted off the nominal grid by a quarter of a frame or more.
//
// 69's baseline (11-16, 60 real files): the average frame rate is not the nominal one in 23 of them, nearly every
// iPhone clip (a frame a few 600ths late now and then, its frames at most a tenth of a frame off the grid), and a 24 fps
// file in a 1/1000 time base (frames 41 and 42 ms apart, 0.008 of a frame off the grid) is as even as one gets. Neither
// is changed by a copy put on the grid. What is: a gap (背景开灯12秒.mov: its average exactly 30/1, one frame missing),
// and frames a quarter of a frame or more off the grid (W0009, JAWN0110.MOV: its copy, put on the grid, ended 0.0083 s
// before it; 1.MOV: no gap, but frames half a frame off it, which a copy on the grid moves by half a frame).
import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

/** A frame this far off the nominal grid, or further, is not where a copy on the grid would put it. In frames. */
export const OFF_GRID_FRAMES = 0.25;
/** No frame for longer than this many nominal frames: one is missing. */
const GAP_FRAMES = 1.5;

/**
 * @typedef {{ uneven: boolean, gaps: number, offGrid: number, frames: number, nominal: number, readMs: number }} FrameShape
 * `offGrid`: how far the frame furthest off the nominal grid is, in frames (the grid from the first frame on)
 */

/** @type {Map<string, Promise<FrameShape | null>>} */
const shapes = new Map();

/** @param {string} file @param {string[]} args @param {number} timeout */
const probe = (file, args, timeout) => new Promise((done, fail) => {
  execFile('ffprobe', ['-v', 'error', ...args, file], { maxBuffer: 1 << 28, timeout, windowsHide: true }, (error, stdout) => (error ? fail(error) : done(String(stdout))));
});

/** What a kept shape says it is (a judgement made otherwise is read again). */
const SHAPE_PROFILE = `adudir.frame-shape/1:${OFF_GRID_FRAMES}`;

/* frame-shape-disk-cache 11-16: the engine's own cache (ADUDIR_MOTION_HOME, else ~/.adudir-motion, as Studio's proxies
   and preview index), never the person's project or footage folder */
const engineShapes = () => join(process.env.ADUDIR_MOTION_HOME || join(homedir(), '.adudir-motion'), 'cache', 'frame-shapes');

/**
 * Where the shape of a file is kept when nobody names a place (the host previewing an original, not a seekable copy):
 * the engine's cache, named for this version of the file — its real path, size, modification time and inode. Not its
 * content's digest: that is a read of the whole file (gigabytes for ten minutes of 4K), longer than the packets it
 * would spare. A file changed in place (another size or time) is another name, read again.
 * @param {string} file @param {import('node:fs').Stats} stat
 */
function engineKeep(file, stat) {
  let real = file;
  try { real = realpathSync.native(file); } catch { /* as asked */ }
  return { dir: engineShapes(), name: createHash('sha256').update(`${real}\0${stat.size}\0${stat.mtimeMs}\0${stat.dev}:${stat.ino}`).digest('hex').slice(0, 32) };
}

/**
 * The shape of `file`'s frames (FrameShape): its packets' times, all of them (read, not decoded: 30–750 ms for the
 * baseline's files, 1.3 s for a minute of 60 fps, some 15 s for ten minutes), once per version of the file in a process,
 * and kept on disk, read once for good: where `keep` says (a folder and a name for this content: the render's seekable
 * copies, by its digest), else in the engine's cache by the file's version (engineKeep: frame-shape-disk-cache 11-16,
 * the first preview of a long original after the engine started waited for every packet). null when ffprobe cannot tell.
 * @param {string} file @param {{ dir: string, name: string }} [keep]
 * @returns {Promise<FrameShape | null>}
 */
export function frameShape(file, keep) {
  let key, stat;
  try { stat = statSync(file); key = `${file}\0${stat.size}\0${stat.mtimeMs}`; } catch { return Promise.resolve(null); }
  if (!shapes.has(key)) {
    const place = keep ?? engineKeep(file, stat);
    const kept = join(place.dir, `${place.name}.shape.json`);
    shapes.set(key, (async () => {
      {
        try {
          const said = JSON.parse(readFileSync(kept, 'utf8'));
          if (said?.profile === SHAPE_PROFILE && typeof said.shape?.uneven === 'boolean') return { ...said.shape, readMs: 0 };
        } catch { /* read it */ }
      }
      const started = Date.now();
      const stream = JSON.parse(await probe(file, ['-select_streams', 'v:0', '-show_entries', 'stream=r_frame_rate', '-of', 'json'], 20_000)).streams?.[0];
      const [n, d] = String(stream?.r_frame_rate ?? '').split('/').map(Number);
      const nominal = n > 0 && d > 0 ? n / d : 0;
      if (!(nominal > 0 && nominal <= 1000)) return null;
      const times = (await probe(file, ['-select_streams', 'v:0', '-show_entries', 'packet=pts_time', '-of', 'csv=p=0'], 120_000))
        .split('\n').map((l) => Number.parseFloat(l)).filter(Number.isFinite).sort((a, b) => a - b);
      const shape = shapeOf(times, nominal);
      {
        const part = `${kept}.${randomUUID()}.part`;
        try { mkdirSync(place.dir, { recursive: true }); writeFileSync(part, JSON.stringify({ profile: SHAPE_PROFILE, shape })); renameSync(part, kept); } catch { /* read again next time */ } finally { rmSync(part, { force: true }); }
      }
      return { ...shape, readMs: Date.now() - started };
    })().catch(() => { shapes.delete(key); return null; }));
  }
  return /** @type {Promise<FrameShape | null>} */ (shapes.get(key));
}

/**
 * The shape of frames at `times` (seconds, in order) of a video of `nominal` frames a second.
 * @param {number[]} times @param {number} nominal
 * @returns {Omit<FrameShape, 'readMs'>}
 */
export function shapeOf(times, nominal) {
  const interval = 1 / nominal;
  let gaps = 0, off = 0;
  for (let i = 0; i < times.length; i++) {
    if (i + 1 < times.length && times[i + 1] - times[i] > interval * GAP_FRAMES + 1e-6) gaps++; // a step of 1.5 frames, to the microsecond, is not one
    const along = times[i] - times[0];
    off = Math.max(off, Math.abs(along - Math.round(along / interval) * interval) / interval);
  }
  /* a hair under a quarter (a time kept to the microsecond): 5/600 s at 30 fps is a quarter of a frame */
  return { uneven: gaps > 0 || off >= OFF_GRID_FRAMES - 1e-4, gaps, offGrid: off, frames: times.length, nominal };
}
