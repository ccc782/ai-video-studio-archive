// @ts-check
/**
 * 教程窗口 11-17 (611 的工程版演示：剪辑台认不出样例素材和字幕行): a template's prepared page names its own shots in
 * READY.json beside its entry (motiongit.prepared-page/1 `scenes`, the template's contract with the app: shots, palette,
 * content fields). Such a page is shown by those shots and by what it shows — the element inventory
 * (adudir-dom-timing.mjs: words, captions, pictures, sample marks) — as every other template film is; the scenes its
 * author declared in its own source (scenes.js) are how it was written, not what the timeline lists.
 */
import { readFile, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { inside } from './files.mjs';

/**
 * Whether clip `id`'s page is a prepared page that names its shots.
 * @param {string} root @param {{ tracks?: { clips: { id: string, src?: string }[] }[] } | null | undefined} film @param {string | null} id
 */
export async function namesItsShots(root, film, id) {
  const src = film?.tracks?.flatMap((t) => t.clips).find((c) => c.id === id)?.src;
  const page = typeof src === 'string' ? src.split(/[?#]/)[0] : '';
  if (!/\.html?$/i.test(page)) return false;
  try {
    const file = join(dirname(inside(root, page)), 'READY.json');
    const info = await stat(file);
    if (!info.isFile() || info.size > 256 * 1024) return false;
    const ready = JSON.parse(await readFile(file, 'utf8'));
    return ready?.schema === 'motiongit.prepared-page/1' && Array.isArray(ready.scenes) && ready.scenes.some((/** @type {any} */ s) =>
      s && typeof s.title === 'string' && s.title.trim() && Number.isFinite(s.start) && Number.isFinite(s.end) && s.end > s.start);
  } catch { return false; }
}
