// @ts-check
/**
 * Which file the preview plays a project's video from (pages.mjs serves it so), and so which one a preview render draws
 * it from (preview-cache.mjs, render-worker.mjs): a rendered stretch then shows what the film drawn live shows.
 *
 * Heavy footage is played from its proxy once it is made, while proxies are on (proxies.mjs). ADuDir (EP41, c5): a large
 * video a render copied the size it is shown at, with a key frame every frame (adudir-video-display.mjs), is played from
 * that copy first. c5 11-12 P2: without proxies, an open-GOP video's closed-GOP copy once it is made (closed-copies.mjs),
 * so a scrub or a step shows the frame asked for, not the key frame after it.
 */
import { relative, sep } from 'node:path';
import { clipKind } from '../../src/film-doc.mjs';
import { closedCopyOf, shownCopyOf } from '../../src/adudir-video-display.mjs';
import { readyProxy } from './proxies.mjs';

/**
 * The file `file` (a video of the project at `root`) is played from instead, or null (itself).
 * @param {string} root @param {string} file @param {{ on: boolean, height: number }} proxies
 */
export function previewSource(root, file, proxies) {
  if (clipKind(file) !== 'video') return null;
  const rel = relative(root, file).split(sep).join('/');
  // Chromium on Windows can play an HEVC file's audio without having a picture decoder. Keep just the
  // required compatibility picture available even when the person turns off optional previews.
  if (!proxies.on && process.platform === 'win32') {
    const compatible = readyProxy(root, rel, proxies.height, true);
    if (compatible) return compatible;
  }
  /* 对比窗口 #42: without proxies too, a video a render copied the size it is shown at (lanczos: a talking head shown a
     third of its width, smooth, not frayed by the browser's one-step scaling) */
  if (!proxies.on) return shownCopyOf(root, file) ?? closedCopyOf(root, file);
  return shownCopyOf(root, file) ?? readyProxy(root, rel, proxies.height);
}
