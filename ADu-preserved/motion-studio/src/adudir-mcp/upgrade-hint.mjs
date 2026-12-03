// @ts-check
// ADuDir (总负责 11-10, 第四轮: 0 upgrade requests while the animation-code cases ran their budget out): the tools say
// so where a change is a stretch's, not a small one's, in one wording: locate (only animation code, or nothing), a page
// shot made longer past its own end (edit shift+extend), the sound times of a template whose sound is baked (edit_file).
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { sealedFile } from '../adudir-sealed.mjs';

/** One line the model reads: why this is a stretch's change, and what to do. @param {string} why */
export const upgradeHint = (why) => `↑ ${why}这类改动属于「改一段」档：现在是小改档的话，先调 request_upgrade 说明要改什么、为什么（会直接升档），不要在小改档里硬改。`;
/** 阿杜-模板制作 11-13 (a whole film's page written, and the tool said 「小改档的话先调 request_upgrade」): the hint, and the
 *  「可以 undo 撤回」 that follows it, left out of a reply in a stretch or a whole film. @param {string} text */
export const withoutUpgradeHint = (text) => text.replace(/↑ [^\n]*?这类改动属于「改一段」档：现在是小改档的话，先调 request_upgrade 说明要改什么、为什么（会直接升档），不要在小改档里硬改。(?:已经写入的可以 undo 撤回。)?\n?/g, '');

/**
 * 第 26 例: a template's sound effects are mixed into its mix.wav; changing their times in the page changes nothing the
 * film plays, and the sound slips from the picture. The mix.wav that plays this file's sounds: in its folder or one
 * above it (inside the project). null when there is none.
 * @param {string} root @param {string} file (absolute)
 */
export function bakedMixFor(root, file) {
  const top = resolve(root);
  for (let dir = dirname(resolve(file)); dir === top || dir.startsWith(top + sep); dir = dirname(dir)) {
    /* C19 phase 2 (c5 11-12, 第 26 例 closed): a closed template's mix.wav is in the project too, sealed, not on disk */
    for (const candidate of [join(dir, 'mix.wav'), join(dir, 'project', 'mix.wav')]) if (existsSync(candidate) || sealedFile(top, candidate)) return relative(top, candidate);
    if (dir === top) break;
  }
  return null;
}

/** A line that places a sound: SFX / sfx lists, or a call whose first argument is a time and second a sound's name
 *  (607's `S(2.3,'thud',.7)`, `hwS(2.55,.45)`: 第 26 例), or a sound file. */
export const SOUND_LINE = /\bSFX\b|\bsfx\b|音效|whoosh|playAt|\b\w*S\(\s*[\d.]+\s*,|\.(?:wav|flac|mp3|ogg|m4a)\b/;
/**
 * The pieces of text that changed (in either direction): each side cut at `{ } ;` and line ends, the pieces one side has
 * and the other does not. 总负责 11-10 (第五轮 40, 42): 910's page parameters are one 6 KB line; a whole changed line
 * named its untouched `"nativeAudio": {"type": "none-original-sfx/1"}` as a sound change.
 * @param {string} before @param {string} after
 */
export function changedPieces(before, after) {
  const cut = (/** @type {string} */ text) => text.split(/[{};\n]/).map((p) => p.trim()).filter(Boolean);
  const count = (/** @type {string[]} */ pieces) => { const m = new Map(); for (const p of pieces) m.set(p, (m.get(p) ?? 0) + 1); return m; };
  const a = count(cut(before)), b = count(cut(after));
  const only = (/** @type {Map<string, number>} */ x, /** @type {Map<string, number>} */ y) => [...x].filter(([p, n]) => n > (y.get(p) ?? 0)).map(([p]) => p);
  return [...only(a, b), ...only(b, a)];
}
/** The changed pieces that place a sound. @param {string} before @param {string} after */
export const soundChanges = (before, after) => changedPieces(before, after).filter((piece) => SOUND_LINE.test(piece));

/** What the agent tells the person when sound and picture are baked together. */
export const BAKED_TELL = '请如实告诉用户：这一处的音效时机现在改不了，原因是音效已经混进成品；只改画面会和声音错开，目前不支持；可以改的是不带音效的部分（如果有的话）。';

/** What a write of `file` (before → after) says when it moves sound times under a baked mix. @param {string} root @param {string} file @param {string} before @param {string} after */
export function bakedMixWarning(root, file, before, after) {
  const mix = bakedMixFor(root, file);
  if (!mix) return null;
  const touched = soundChanges(before, after).length > 0;
  if (!touched) return null;
  // 总负责 11-10 (第七轮后): nothing in the deep tools rebuilds the mix (template_run renders an instance outside the
  // project); the words say so, and point nowhere that does not go
  return `⚠ 这个模板的音效已经混进 ${mix}（成品混音）：现在没有办法让声音跟着改，升档也不行。${BAKED_TELL}`;
}

/**
 * 总负责 11-10 (第五轮 50: the agent told the person it sounded softer; the new file had the old one's bytes): a write of
 * `file` that points an element (by id) at another file with the very same bytes changes nothing heard or seen. The
 * warning, or null. Paths are the page's own (relative to its folder).
 * @param {string} file (absolute) @param {string} before @param {string} after
 */
/** How the hints read files beside the one written: the disk, or (a closed template's page) what was read for them. */
export const DISK_IO = { read: (/** @type {string} */ abs) => readFileSync(abs), list: (/** @type {string} */ dir) => readdirSync(dir) };
/** @param {string} file @param {string} before @param {string} after @param {{ read(abs: string): Buffer, list(dir: string): string[] }} [io] */
export function sameFileSwapWarning(file, before, after, io = DISK_IO) {
  const srcs = (/** @type {string} */ text) => {
    const out = new Map();
    for (const tag of text.match(/<(?:audio|video|img|source)\b[^>]*>/g) ?? []) {
      const id = /\sid="([^"]+)"/.exec(tag)?.[1], src = /\ssrc="([^"#?]+)/.exec(tag)?.[1];
      if (id && src) out.set(id, src);
    }
    return out;
  };
  const was = srcs(before), now = srcs(after), base = dirname(resolve(file));
  const same = (/** @type {string} */ a, /** @type {string} */ b) => {
    try { const x = io.read(join(base, a)), y = io.read(join(base, b)); return x.length === y.length && x.equals(y); } catch { return false; }
  };
  const swaps = [...now].filter(([id, src]) => was.has(id) && was.get(id) !== src && same(was.get(id), src)).map(([id, src]) => `${id}：${was.get(id)} → ${src}`);
  return swaps.length ? `⚠ 换上的文件和原来的是同一个文件（内容完全一样），听起来、看起来都不会有任何变化：${swaps.join('；')}。不要告诉用户效果变了；换一个真的不同的文件，或者如实说明。` : null;
}

/* ── 总负责 11-10 (第六轮): the change's nature, read from the edit itself ─────────────────────────────────────────── */

const NUM = /#[0-9a-f]{3,8}\b|-?\d*\.?\d+(?:e-?\d+)?/gi;
/** Numbers in a piece with what comes just before and after (hex colours are not numbers). @param {string} piece */
const numbersIn = (piece) => [...piece.matchAll(NUM)].filter((m) => !m[0].startsWith('#'))
  .map((m) => ({ n: m[0], left: piece.slice(Math.max(0, (m.index ?? 0) - 24), m.index), right: piece.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 4) }));
/** A changed number that is a size, place, spacing or the like (stays a small change). */
const STATIC = /(?:size|font|spacing|letter|width|height|left|top|right|bottom|radius|opacity|alpha|scale|rgba?|hsla?|\bx\b|\by\b|\bw\b|\bh\b|xy|pad|margin|gap|blur|weight|px|line)[^a-z]*$/i;
/** A changed number that is a moment or a length of time: seconds, frames, delays, eases, a sound's time. */
const TIMING = /(?:\bt\d?\b|\bat\b|delay|dur(?:ation)?|start|end|\bout\b|\bod\b|\bd\b|\bin\b|time|sec|\bms\b|frame|\bpr\b|show|\bS\b|hwS|ease|\bEZ\b|\bp\b|life|fly\d*|finale|title|stop|hold|stagger)[^a-z]*$/i;

/**
 * The timing numbers an edit changed (before → after, piece by piece): a changed number whose words just before it say
 * a time (t, at, delay, duration, show(…, pr(…, S(…), and not a size or place. 第六轮 B: 32's colour and font size stay a
 * small change; 26's odometer moments and 35's push-in times are a stretch's.
 * @param {string} before @param {string} after @returns {string[]} a few `old → new` with their words
 */
export function timingChanges(before, after) {
  const pieces = changedPieces(before, after), had = new Set(before.split(/[{};\n]/).map((p) => p.trim()));
  const added = pieces.filter((p) => !had.has(p)), removed = pieces.filter((p) => had.has(p));
  const out = [];
  for (let i = 0; i < added.length; i++) {
    const now = numbersIn(added[i]), was = removed[i] ? numbersIn(removed[i]) : [];
    const paired = was.length === now.length;
    for (let k = 0; k < now.length; k++) {
      if (paired && was[k].n === now[k].n) continue;
      if (!paired && was.some((w) => w.n === now[k].n)) continue;
      const { left, right, n } = now[k];
      if (/[A-Za-z_$]$/.test(left)) continue; // part of a name (EZ.out5)
      if (/["'`][^"'`]*$/.test(left.replace(/["'`][^"'`]*["'`]/g, ''))) continue; // inside a string: words, not a time (「我们的 2026」)
      if (STATIC.test(left) || /^(?:px|%|em|rem|deg|vw|vh)/.test(right)) continue;
      if (TIMING.test(left) || /^(?:s\b|ms\b)/.test(right)) out.push(`${paired ? `${was[k].n} → ` : ''}${n}（${left.trim().slice(-14)}…）`);
    }
  }
  return out.slice(0, 4);
}
/** The note for a timing edit, or null. @param {string} before @param {string} after */
export function timingWarning(before, after, mix = null) {
  const said = timingChanges(before, after);
  if (!said.length) return null;
  // 第五轮 26: the picture moved, its baked sounds stayed — sound 1.1 s off the picture
  if (mix) return `⚠ 这一改是调时机（改了时间类的数值：${said.join('、')}），而这个模板的音效混在 ${mix} 里，不会跟着动：动作带音效的话，画面和声音会错开。这种改动目前不支持：先 undo 撤回，再看要改的是不是不带音效的部分。${BAKED_TELL}`;
  return `${upgradeHint(`这一改是调时机（改了时间类的数值：${said.join('、')}），`)}已经写入的可以 undo 撤回。`;
}

/**
 * 第六轮 22: the keyword turned cream while its six layers of shadow stayed green — a colour has values made from it
 * elsewhere. When an edit sets a colour, the CSS rules of the classes named within three lines of it (in the stylesheets
 * of its folder) that carry a shadow, a stroke or a gradient. A note, or null.
 * @param {string} file (absolute) @param {string} before @param {string} after
 */
/** @param {string} file @param {string} before @param {string} after @param {{ read(abs: string): Buffer, list(dir: string): string[] }} [io] */
export function derivedColorHint(file, before, after, io = DISK_IO) {
  const pieces = changedPieces(before, after);
  if (!pieces.some((p) => /(?:color|fill|stroke|background)\s*[:=]|#[0-9a-f]{3,8}\b|rgba?\(/i.test(p))) return null;
  const lines = after.split('\n'), had = new Set(before.split('\n')), near = new Set();
  lines.forEach((line, i) => { if (!had.has(line)) for (let k = Math.max(0, i - 3); k <= Math.min(lines.length - 1, i + 3); k++) near.add(k); });
  const classes = new Set([...near].flatMap((k) => [...lines[k].matchAll(/['"`]([\w -]{1,60})['"`]/g)].flatMap((m) => m[1].split(/\s+/))).filter((c) => /^[a-z][\w-]{0,30}$/i.test(c)));
  if (!classes.size) return null;
  const dir = dirname(resolve(file)), found = [];
  let names = [];
  try { names = io.list(dir).filter((n) => n.endsWith('.css')); } catch { return null; }
  for (const name of names) {
    let css; try { css = io.read(join(dir, name)).toString('utf8'); } catch { continue; }
    for (const m of css.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
      const selector = m[1].trim(), body = m[2];
      if (![...classes].some((c) => new RegExp(`\\.${c.replace(/[-]/g, '\\-')}(?![\\w-])`).test(selector))) continue;
      const derived = /(text-shadow|-webkit-text-stroke|box-shadow|drop-shadow|gradient)[^;]*?(#[0-9a-f]{3,8}|rgba?\([^)]*\))/i.exec(body);
      if (!derived) continue;
      const line = css.slice(0, (m.index ?? 0) + m[1].length - m[1].trimStart().length).split('\n').length;
      found.push(`${name}:${line} ${selector.split('\n').pop()?.trim()} 的 ${derived[1]}（${derived[2]} 等）`);
      if (found.length >= 3) break;
    }
  }
  return found.length ? `ⓘ 改了颜色：同一处还有跟着主色走的派生颜色，${found.join('；')}。要一起改，不然会只改了一半（比如字变了色、投影还是原色）。` : null;
}
