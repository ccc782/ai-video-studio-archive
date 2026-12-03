// ADuDir (EP41 R8, motion blur): the frame grid of each video a render serves, so a page's seek that lands on the frame
// the video already shows is not made again (host.mjs SEEK_INSIDE_FRAME). Motion blur draws 8 moments inside one
// output frame, 2 ms apart; each `video.currentTime = t` was a real seek, and a seek decodes again from the keyframe
// before it (a 3340×2146 screen recording: ~120 ms each, eight times a frame). The picture is the same either way:
// a video shows one frame from its time to the next frame's.
import { execFile } from 'node:child_process';
import { relative, sep, isAbsolute } from 'node:path';

/**
 * [first frame's time, frame length] of a constant-frame-rate video starting at 0 (every frame one length, to a
 * microsecond); null otherwise (variable frame rate, an offset start, not a video ffprobe reads): its seeks stay as
 * they were.
 * @param {string} file
 * @param {{ signal?: AbortSignal }} [options]
 * @returns {Promise<[number, number] | null>}
 */
export function frameGrid(file, { signal } = {}) {
  return new Promise((done) => {
    execFile('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'packet=pts_time', '-of', 'csv=p=0', file],
      { maxBuffer: 64 * 2 ** 20, windowsHide: true, signal }, (error, stdout) => {
        if (error) return done(null);
        const times = String(stdout).split('\n').map((l) => Number.parseFloat(l)).filter(Number.isFinite).sort((a, b) => a - b);
        done(gridOf(times));
      });
  });
}

/** @param {number[]} times sorted frame times @returns {[number, number] | null} */
export function gridOf(times) {
  if (times.length < 2 || Math.abs(times[0]) > 1e-6) return null;
  const length = (times[times.length - 1] - times[0]) / (times.length - 1);
  if (!(length > 0)) return null;
  for (let i = 1; i < times.length; i++) if (Math.abs(times[i] - times[i - 1] - length) > 2e-6) return null;
  return [times[0], length];
}

/**
 * Each video's grid, by the path the pages ask for it at (`/assets/video/a.mov`), of the file served there (its
 * fast-seeking copy when there is one).
 * @param {Iterable<string>} files the videos, as the pages asked for them
 * @param {string} root the folder served
 * @param {(file: string) => string} served
 * @param {{ signal?: AbortSignal }} [options]
 * @returns {Promise<Record<string, [number, number]>>}
 */
export async function frameGrids(files, root, served, { signal } = {}) {
  /** @type {Record<string, [number, number]>} */
  const grids = {};
  await Promise.all([...files].map(async (file) => {
    const path = relative(root, file);
    if (!path || path.startsWith('..') || isAbsolute(path)) return;
    const grid = await frameGrid(served(file), { signal });
    if (grid) grids[`/${path.split(sep).join('/')}`] = grid;
  }));
  return grids;
}
