// @ts-check
/**
 * ADuDir (总指挥 11-16, Windows 真机 #7: 阿杜's 看画面 drew no frame of a phone's HEVC video until its preview proxy was
 * made — the headless browser there cannot decode HEVC): one frame of a video file, decoded by ffmpeg, not by the
 * browser. Asked only by a picture drawn to be looked at (a page's `?film-still=ffmpeg`, Studio's frames), where a
 * video's own frame did not come: that moment of the file, as a JPEG. Never an export's frame.
 */
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ffmpeg } from './shared.mjs';

/** @type {Map<string, Promise<Buffer>>} */
const made = new Map();
const KEPT = 64;

/** The frame of `file` at `seconds` of its own (its timestamps), as a JPEG at most `long` px on its long side. */
export async function stillFrame(/** @type {string} */ file, /** @type {number} */ seconds, long = 1920) {
  if (!Number.isFinite(seconds) || seconds < 0) throw new Error('a still needs seconds, 0 or more');
  const info = await stat(file);
  const key = `${file}\0${info.size}\0${info.mtimeMs}\0${seconds.toFixed(3)}\0${long}`;
  const known = made.get(key);
  if (known) return known;
  const work = (async () => {
    const dir = await mkdtemp(join(tmpdir(), 'adudir-still-'));
    try {
      const out = join(dir, 'frame.jpg');
      /* -ss before -i seeks to the keyframe and decodes on to the exact moment (ffmpeg's accurate seek) */
      await ffmpeg(['-ss', seconds.toFixed(3), '-i', file, '-frames:v', '1', '-an',
        '-vf', `scale='if(gt(iw,ih),min(${long},iw),-2)':'if(gt(iw,ih),-2,min(${long},ih))'`, '-q:v', '3', out],
      { timeoutMs: 20_000, what: 'a still of the video' }).done;
      return await readFile(out);
    } finally { await rm(dir, { recursive: true, force: true }); }
  })();
  made.set(key, work);
  work.catch(() => made.delete(key));
  if (made.size > KEPT) made.delete(made.keys().next().value ?? '');
  return work;
}
