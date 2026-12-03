import { execFile } from 'node:child_process';
import { statSync } from 'node:fs';

export const isIsoMovieFile = (/** @type {string} */ file) => /\.(mp4|mov|m4v|3gp|3g2|mj2)$/i.test(file);
const isIsoMovie = (/** @type {{ format_name?: string }} */ format) => Boolean(format?.format_name?.split(',').includes('mov'));

/** The positive movie clock Chromium keeps for ISO video, unlike FFmpeg's default input rebasing. */
export function isoMovieStart(/** @type {{ format_name?: string, start_time?: string }} */ format) {
  const start = Number(format?.start_time);
  return isIsoMovie(format) && Number.isFinite(start) && start > 0 ? start : 0;
}

/** @typedef {{ codec_type?: string, start_time?: string, duration?: string, disposition?: { attached_pic?: number } }} MovieStream */
/** @param {{ format?: { format_name?: string, start_time?: string, duration?: string }, streams?: MovieStream[] }} info */
export function positiveMovieClock(info) {
  if (!info.format || !isIsoMovie(info.format)) return null;
  const video = info.streams?.find(stream => stream.codec_type === 'video' && !stream.disposition?.attached_pic);
  if (!video) return null;
  const first = Number(video.start_time);
  const movieStart = isoMovieStart(info.format);
  const start = Number.isFinite(first) ? Math.max(0, first) : movieStart;
  if (start === 0 && movieStart === 0) return null;
  const audio = info.streams?.find(stream => stream.codec_type === 'audio');
  const duration = Number(info.format.duration);
  let end = Number.isFinite(duration) ? duration : 0;
  for (const stream of [video, audio]) {
    const from = Number(stream?.start_time), length = Number(stream?.duration);
    if (Number.isFinite(from) && Number.isFinite(length) && length > 0) end = Math.max(end, from + length);
  }
  return end > start ? { start, end } : null;
}

/** @type {Map<string, Promise<ReturnType<typeof positiveMovieClock>>>} */
const clocks = new Map();
/** The original file's picture start and playable end, computed once for a given file version. */
export function movieClockOf(/** @type {string} */ file) {
  if (!isIsoMovieFile(file)) return Promise.resolve(null);
  let key;
  try { const s = statSync(file, { bigint: true }); key = `${file}\0${s.ino}:${s.size}:${s.mtimeNs}:${s.ctimeNs}`; }
  catch { return Promise.resolve(null); }
  const known = clocks.get(key);
  if (known) return known;
  /** @type {Promise<ReturnType<typeof positiveMovieClock>>} */
  const result = new Promise(resolve => {
    execFile('ffprobe', ['-v', 'error', '-show_entries',
      'stream=codec_type,start_time,duration:stream_disposition=attached_pic:format=format_name,start_time,duration',
      '-of', 'json', file], { timeout: 10_000, windowsHide: true }, (error, stdout) => {
      if (error) { clocks.delete(key); resolve(null); return; }
      try { resolve(positiveMovieClock(JSON.parse(stdout))); } catch { resolve(null); }
    });
  });
  clocks.set(key, result);
  if (clocks.size > 256) {
    const oldest = clocks.keys().next().value;
    if (oldest !== undefined) clocks.delete(oldest);
  }
  return result;
}
