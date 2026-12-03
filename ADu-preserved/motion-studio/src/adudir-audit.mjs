// ADuDir EP41 (a4 report P0, 11-08): `adu-motion audit`, a project checked against the rules of what may show in a
// film (adudir-rules.mjs) before it is rendered or handed over. What the person found by hand in EP41 (another company's
// tool in a screenshot, a recording of another assistant, brands in a workspace list, on posters, in a README) is what
// it looks for:
//
//   words   the text a film can show: pages' words and the strings their scripts write, data files' values, subtitles;
//           brands, phrases and words the rules forbid (!) or flag (~), addresses off the allowed hosts, secrets
//   pictures the images and videos the pages use (and a rendered film with --video): their words and faces, read with
//           the Mac's own Vision; the same rules on the words, faces and @names to confirm
//   music   every music clip is a file from the allowed folders (compared by content: a copy of the same file counts)
//   data    an entry flagged as another company's work (MotionGit third_party_brand), a picture on the deny list
//   made-up data shown as such: an element marked data-film-illustrative has its label (示意) in the page
//   glyphs  the characters a scramble() flashes (its glyph set, or motion-primitives 0.1.0's default) spell no sensitive word
//   subtitles the project's subtitle style keeps the style the rules ask for (default: white, an outline, karaoke `color`:
//           the word being said in the accent, said words back to white; a project's rules may ask for `fill` instead)
//
// Nothing is changed. `!` breaks a rule the person set: the command fails; `~` is for a look.
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { basename, dirname, extname, join, posix, relative, resolve, sep } from 'node:path';
import { compileRules, describeRules, readRules, textHits, PROJECT_RULES } from './adudir-rules.mjs';
import { FILM_FILE, kindOf } from './film-doc.mjs';
import { RAMP_ATTR, rampPoints, rampUnshare } from './adudir-speed-ramp.mjs';
import { clipDissolve } from './adudir-dissolve.mjs';
import { locate } from './shared.mjs';
import { captionBase } from './adudir-media-captions.mjs';

/** Seconds of a video's own time read either side of a part the film plays (a cut a frame off, a trim moved a little). */
export const RANGE_MARGIN = 0.5;

export const AUDIT_HELP = `adu-motion audit [--rules] [--video <file>] [--no-pictures] [--step <s>] [--whole-files] [--look] [--mosaic <picture>]

  The project checked against the rules of what may show in a film, before it is rendered or handed over. As the app
  ships them: what looks like a secret (a key, a password) and faces to confirm; an address on screen is only said. An
  account's rules (<app data>/rules.json) add their own for the films made there (another company's tools and brands,
  words, our subtitle style, made-up data labelled as such, music only from its folders: rules/own-films.rules.json is
  ADuDir's own, for its promos). Pictures are read with the Mac's own Vision (words and faces), nothing sent anywhere.

  Rules: ADu Director's own, the account's (<app data>/rules.json; ADUDIR_RULES_FILE names another) and the
  project's (${PROJECT_RULES} beside composition.html), each adding to the one before; an "allow" list takes a
  word back for one project (a paid brief that asks for its brand).

  --rules          print the rules in force and where they come from, and check nothing
  --video <file>   also read a rendered film's frames (every --step seconds, 2 by default); its times are the film's
  --no-pictures    words, music, data and style only (no Vision)
  --whole-files    read every second of each video the film uses, not only the parts it plays (the rules ask for it
                   with "pictures": { "wholeFiles": true })
  --look         pictures that look like a screenshot of software with no words saying whose: MotionGit looks at
                   them (is it another company's tool?), paid from the linked MotionGit account (about a credit a
                   picture); the person agrees in ADu Director first, every time
  --mosaic <picture> a copy of it beside it (<name>.blurred.<ext>) with other people covered in mosaic: their faces,
                     avatars, @names and nicknames (「何瑞成：」), and on someone else's post its counts and view
                     statistics; the person's own face (like the project's 口播 footage, beside our name, on their own
                     post) and our names are left. Each is said, with why; the picture itself is not changed

  A video placed on the timeline is read only where the film plays it: each clip's part of the file (#t=in,out), a
  little either side (${RANGE_MARGIN} s) and a dissolve's handles, the clips of one file together. What the rest of the
  file shows is not in the film: an earlier episode used for 2 seconds is not checked for its other 3 minutes. Its
  findings say the file's seconds and the film's ("@145.7s (film @128.9s)"); one seen only just outside a clip is a
  ~ (check the cut). A video a page or a script plays itself is read whole (which part it plays is the page's own).

  ! breaks a rule: exit 1. ~ to look at: a likely brand, a face, an @name, a word to confirm.`;

/* a library's own code (three.js, its shaders) is not the film's words */
const SKIP_DIRS = new Set(['.adudir-motion', '.git', 'node_modules', '.DS_Store', 'vendor', 'vendors', 'third_party']);
const TEXT = new Set(['.html', '.htm', '.js', '.mjs', '.json', '.vtt', '.srt', '.svg', '.txt']);
const IMAGES = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.heic', '.bmp', '.tif', '.tiff']);
const VIDEOS = new Set(['.mp4', '.mov', '.m4v', '.webm', '.mkv']);
const AUDIO = new Set(['.mp3', '.m4a', '.wav', '.aac', '.flac', '.ogg', '.opus', '.aif', '.aiff']);

/** Every file of the project a film can draw from (not Studio's own folder, git or packages). */
function projectFiles(root, ignore) {
  const out = [];
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (SKIP_DIRS.has(e.name)) continue;
      const abs = join(dir, e.name), rel = relative(root, abs).split(sep).join('/');
      if (ignore.some((p) => rel === p || rel.startsWith(p.replace(/\/?$/, '/')))) continue;
      /* a render's own report and check (its local paths, this machine's folders): not what the film shows (总负责 11-13) */
      if (/\.report\.html$|\.verify\.json$/i.test(e.name)) continue;
      if (e.isDirectory()) walk(abs); else if (e.isFile()) out.push({ abs, rel });
    }
  };
  walk(root);
  return out;
}

const lineOf = (text, at) => text.slice(0, at).split('\n').length;
/* a CSS declaration a script sets (cursor: pointer), a path or a lone lower-case key: not words on the screen */
const notShown = (s) => /^\s*-?[a-z-]+\s*:\s*[^;]*(;\s*-?[a-z-]+\s*:\s*[^;]*)*;?\s*$/i.test(s) || /^[./]*[\w.-]+(\/[\w.@-]+)+\.[a-z0-9]{1,5}$/i.test(s) || /^[a-z][a-z0-9_-]{0,24}$/.test(s);

/**
 * The text of a file a film can show, as pieces with where they are: an HTML page's words and the attributes people see
 * (alt, title, placeholder, aria-label), its scripts' strings; a script's strings; a JSON file's values; a subtitle
 * file's lines; an SVG's words. Comments and code are not words on the screen.
 * @returns {{ text: string, at: number }[]}
 */
export function shownText(ext, src) {
  const pieces = [];
  const strings = (code, base) => {
    /* a script's string literals, comments and imports left out */
    const re = /\/\*[\s\S]*?\*\/|\/\/[^\n]*|(?:\bfrom\s*|\bimport\s*\(\s*)(['"`])(?:\\.|(?!\1)[^\\])*\1|(['"`])((?:\\.|(?!\2)[^\\])*)\2/g;
    for (let m; (m = re.exec(code));) {
      if (m[2] === undefined) continue;
      const value = m[3].replace(/\$\{[^}]*\}/g, ' ');
      if (value.trim() && !notShown(value)) pieces.push({ text: value, at: base + m.index + 1 });
    }
  };
  if (ext === '.js' || ext === '.mjs') strings(src, 0);
  else if (ext === '.json') {
    const re = /:\s*"((?:\\.|[^"\\])*)"|[[,]\s*"((?:\\.|[^"\\])*)"/g;
    for (let m; (m = re.exec(src));) { const v = (m[1] ?? m[2]); if (v && !notShown(v)) pieces.push({ text: v.replace(/\\n/g, ' '), at: m.index }); }
  } else if (ext === '.vtt' || ext === '.srt') {
    let at = 0;
    for (const line of src.split('\n')) { if (line.trim() && !/-->|^WEBVTT|^\d+\s*$|^NOTE\b/.test(line)) pieces.push({ text: line, at }); at += line.length + 1; }
  } else if (ext === '.txt') pieces.push({ text: src, at: 0 });
  else {
    /* HTML and SVG: scripts' strings, then the words between tags and the attributes people see */
    const re = /<!--[\s\S]*?-->|<style\b[\s\S]*?<\/style>|<script\b[^>]*>([\s\S]*?)<\/script>|<[^>]+>|([^<]+)/gi;
    for (let m; (m = re.exec(src));) {
      if (m[1] !== undefined) { strings(m[1], m.index + m[0].indexOf('>') + 1); continue; }
      if (m[2] !== undefined) { if (m[2].trim()) pieces.push({ text: m[2], at: m.index }); continue; }
      if (m[0].startsWith('<') && !m[0].startsWith('<!--')) {
        for (const a of m[0].matchAll(/\b(alt|title|placeholder|aria-label|data-label|content)\s*=\s*(["'])(.*?)\2/gi)) if (a[3].trim()) pieces.push({ text: a[3], at: m.index + (a.index ?? 0) });
      }
    }
  }
  return pieces;
}

/* Words a scramble's glyph set must not spell (a platform review rejected a film for such words flashing on screen; 11-13).
   The rules' own word lists apply as well. */
export const GLYPH_WORDS = ['机密', '绝密', '档案', '泄露', '泄密', '解密', '窃取'];
/** motion-primitives 0.1.0's default glyph set held these (0.1.1's holds none) */
const LIB_DEFAULT_GLYPHS = '机密档案泄露数据权限解码';
const GLYPH_LIB_OLD = /motion-primitives(?:@|\/)0\.1\.0\b/;

/** The arguments of the call whose `(` is at `open` (strings and brackets respected): `[{ text, at }]`, null when unclosed. */
function callArgs(src, open) {
  const args = [];
  let depth = 0, start = open + 1, quote = null;
  for (let i = open; i < src.length; i++) {
    const c = src[i];
    if (quote) { if (c === '\\') i++; else if (c === quote) quote = null; continue; }
    if (c === '"' || c === "'" || c === '`') quote = c;
    else if (c === '(' || c === '[' || c === '{') depth++;
    else if (c === ')' || c === ']' || c === '}') {
      depth--;
      if (depth === 0) { args.push({ text: src.slice(start, i), at: start }); return args; }
    } else if (c === ',' && depth === 1) { args.push({ text: src.slice(start, i), at: start }); start = i + 1; }
  }
  return null;
}

/**
 * The glyph strings a file hands to `scramble()` (its glyph argument) or names as a glyph set (`glyphs: '…'`,
 * `const GLYPHS = '…'`), and the library default when a page pins motion-primitives 0.1.0 and scrambles with it: the
 * sensitive words in them. `[{ at, word, set }]`.
 * @param {string} src @param {ReturnType<typeof compileRules>} [compiled] the rules' own word lists
 */
export function glyphHits(src, compiled) {
  const out = [], sets = [];
  const take = (set, at) => sets.push({ set, at });
  for (const m of src.matchAll(/(?<![\w$.])(?<!function\s)scramble\s*\(/g)) {
    const args = callArgs(src, m.index + m[0].length - 1);
    if (!args) continue;
    const glyph = args[4];
    if (!glyph || !glyph.text.trim()) { if (GLYPH_LIB_OLD.test(src)) take(LIB_DEFAULT_GLYPHS, m.index); continue; }
    for (const lit of glyph.text.matchAll(/(["'`])((?:\\.|(?!\1)[^\\])*)\1/g)) take(lit[2], glyph.at + lit.index);
    if (GLYPH_LIB_OLD.test(src) && /\bGLYPHS\b/.test(glyph.text)) take(LIB_DEFAULT_GLYPHS, glyph.at);
  }
  for (const m of src.matchAll(/\b\w*[Gg][Ll][Yy][Pp][Hh]s?\w*\s*[:=]\s*(["'`])((?:\\.|(?!\1)[^\\])*)\1/g)) take(m[2], m.index);
  for (const { set, at } of sets) {
    for (const word of GLYPH_WORDS) if (set.includes(word)) out.push({ at, word, set });
    if (compiled) for (const h of textHits(set, compiled)) if (h.kind !== 'urls' && !out.some((o) => o.at === at && o.word === h.word)) out.push({ at, word: h.word, set });
  }
  return out;
}

/** The whole file's content hash, for music compared by content. */
const hashOf = (file) => new Promise((ok, fail) => {
  const h = createHash('sha256');
  createReadStream(file).on('data', (d) => h.update(d)).on('end', () => ok(h.digest('hex'))).on('error', fail);
});

/** A subtitle style keeps the style the rules ask for ("*": set, whatever it is): what differs, as `key: is → wanted`. */
export function styleDiffs(style, wanted, path = '') {
  const out = [];
  for (const [k, want] of Object.entries(wanted ?? {})) {
    const have = style?.[k], at = path ? `${path}.${k}` : k;
    if (want === '*') { if (have == null || have === false) out.push(`${at}: none → set`); continue; }
    if (want && typeof want === 'object' && !Array.isArray(want)) { out.push(...styleDiffs(have && typeof have === 'object' ? have : {}, want, at)); continue; }
    const same = typeof want === 'string' && typeof have === 'string' ? want.toLowerCase() === have.toLowerCase() : JSON.stringify(want) === JSON.stringify(have);
    if (!same) out.push(`${at}: ${JSON.stringify(have ?? null)} → ${JSON.stringify(want)}`);
  }
  return out;
}

const run = (bin, argv) => new Promise((ok, fail) => execFile(bin, argv, { maxBuffer: 16 * 1024 * 1024, windowsHide: true }, (e, so, se) => (e ? fail(new Error(String(se || e.message).trim().slice(-300))) : ok(String(so)))));

/**
 * Which seconds of a video to read: `ranges` null, the whole file every `step` seconds (at most 40); else within each
 * of its [from, to] (to null: the file's end) every `step` seconds, at least once each, at most 40 over all of them
 * but for that one a range. Each time with `gap`, the seconds between it and its neighbours.
 * @param {[number, number | null][] | null} ranges @param {number} duration the file's length (0: not known) @param {number} step
 * @returns {{ t: number, gap: number }[]}
 */
export function sampleTimes(ranges, duration, step) {
  const out = [];
  if (!ranges) {
    const every = Math.max(step, duration / 40);
    for (let t = Math.min(0.5, duration / 2); t < duration; t += every) out.push({ t: Number(t.toFixed(2)), gap: every });
    return out;
  }
  const end = duration > 0 ? duration : Infinity;
  const spans = ranges.map(([a, b]) => [Math.max(0, a), Math.min(end, b ?? end)]).filter(([a, b]) => Number.isFinite(b) && b > a);
  const every = Math.max(step, spans.reduce((n, [a, b]) => n + b - a, 0) / 40);
  for (const [a, b] of spans) {
    /* evenly inside the range, its middle when once: a short clip's frame is one it plays, not its first */
    const n = Math.max(1, Math.ceil((b - a) / every - 1e-9)), gap = (b - a) / n;
    for (let i = 0; i < n; i++) {
      const t = Number((a + (i + 0.5) * gap).toFixed(2));
      if (!out.some((x) => x.t === t)) out.push({ t, gap });
    }
  }
  return out;
}

/**
 * Frames of a video (sampleTimes: the whole file, or the ranges the film plays), kept in the cache by the second each
 * shows, so another range reads the frames it shares again from the cache: [{ t, file, gap }].
 * @param {string} video @param {string} cacheDir @param {number} step @param {[number, number | null][] | null} [ranges]
 */
async function videoFrames(video, cacheDir, step, ranges = null) {
  const info = statSync(video);
  const dir = join(cacheDir, 'frames', createHash('sha1').update(`${video}\0${info.size}\0${Math.round(info.mtimeMs)}`).digest('hex').slice(0, 16));
  const duration = Number((await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', video]).catch(() => '0')).trim()) || 0;
  await mkdir(dir, { recursive: true });
  const out = [];
  for (const { t, gap } of sampleTimes(ranges, duration, step)) {
    const file = join(dir, `${String(Math.round(t * 100)).padStart(6, '0')}.jpg`);
    if (!existsSync(file)) await run('ffmpeg', ['-v', 'error', '-y', '-ss', String(t), '-i', video, '-frames:v', '1', '-vf', 'scale=1600:-2', '-q:v', '3', file]).catch(() => null);
    if (existsSync(file)) out.push({ t, file, gap });
  }
  return out;
}

/** A clip's src as a project-relative path (composition.html is at the project's root), or null for an address. */
const filmPath = (src) => (typeof src !== 'string' || !src || /^[a-z][a-z0-9+.-]*:/i.test(src) || src.startsWith('/') ? null : posix.normalize(src).replace(/^\.\//, ''));

/**
 * The parts of each video file the film shows (issue #24: an earlier episode used for 2 seconds as B-roll is in the
 * film for those 2 seconds, not for its other 3 minutes). Every clip that draws a video's picture (not a clip of its
 * sound alone): its part of the file (#t=in,out; all of it without one), widened by `margin` seconds either side and
 * by a dissolve's handles (the file goes on past the cut while the two pictures cross); the clips of one file joined.
 * @param {{ tracks?: { clips?: any[] }[] } | null | undefined} film composition.html read (readFilm's value)
 * @param {{ margin?: number }} [opts]
 * @returns {Map<string, { ranges: [number, number | null][], clips: { id: string, at: number, from: number, to: number | null, speed: number, ramp: string | null }[] }>}
 *   by the file's project-relative path; `to` null: to the file's end
 */
export function playedRanges(film, { margin = RANGE_MARGIN } = {}) {
  const clips = (film?.tracks ?? []).flatMap((t) => t?.clips ?? []);
  /* a dissolve's handles: the incoming clip shows its file before its #t= start, the outgoing one past its end */
  const before = new Map(), after = new Map();
  for (const c of clips) {
    let d = null;
    try { d = clipDissolve(c); } catch { /* a broken dissolve is the film's own problem: no handles */ }
    if (!d) continue;
    before.set(c.id, Math.max(before.get(c.id) ?? 0, d.duration / 2));
    after.set(d.from, Math.max(after.get(d.from) ?? 0, d.duration / 2));
  }
  /** @type {Map<string, { ranges: [number, number | null][], clips: any[] }>} */
  const out = new Map();
  for (const c of clips) {
    if (kindOf(c) !== 'video') continue;
    const rel = filmPath(c.src);
    if (!rel) continue;
    const speed = Number.isFinite(c.speed) && c.speed > 0 ? c.speed : 1;
    const from = Number.isFinite(c.time?.[0]) ? c.time[0] : 0, to = Number.isFinite(c.time?.[1]) ? c.time[1] : null;
    const ramp = typeof c.attrs?.[RAMP_ATTR] === 'string' && rampPoints(c.attrs[RAMP_ATTR]) ? c.attrs[RAMP_ATTR] : null;
    const use = out.get(rel) ?? { ranges: [], clips: [] };
    use.clips.push({ id: c.id, at: Number.isFinite(c.at) ? c.at : 0, from, to, speed, ramp });
    use.ranges.push([Math.max(0, from - margin - (before.get(c.id) ?? 0) * speed), to == null ? null : to + margin + (after.get(c.id) ?? 0) * speed]);
    out.set(rel, use);
  }
  /* one file's ranges in order, those that meet joined */
  for (const use of out.values()) {
    const sorted = use.ranges.sort((x, y) => x[0] - y[0]), joined = [];
    for (const [a, b] of sorted) {
      const last = joined.at(-1);
      if (last && (last[1] == null || a <= last[1])) last[1] = last[1] == null || b == null ? null : Math.max(last[1], b);
      else joined.push([a, b]);
    }
    use.ranges = joined.map(([a, b]) => [Number(a.toFixed(3)), b == null ? null : Number(b.toFixed(3))]);
  }
  return out;
}

/**
 * Where a second of a video's file falls on the film: `{ film, edge }`, `film` the film's seconds of the clips that show
 * it (a speed, a speed curve), `edge` true when no clip plays it (read in a range's margin; `film` then the nearest cut).
 * @param {{ at: number, from: number, to: number | null, speed: number, ramp: string | null }[]} clips @param {number} t
 */
export function filmTimesOf(clips, t) {
  const at = (c, s) => {
    const length = c.to == null ? null : (c.to - c.from) / c.speed;
    if (c.ramp && length && c.to > c.from) return c.at + rampUnshare(c.ramp, (s - c.from) / (c.to - c.from)) * length;
    return c.at + (s - c.from) / c.speed;
  };
  const r2 = (x) => Number(x.toFixed(2));
  const inside = clips.filter((c) => t >= c.from - 1e-6 && (c.to == null || t <= c.to + 1e-6));
  if (inside.length) return { film: [...new Set(inside.map((c) => r2(at(c, t))))], edge: false };
  /* the nearest clip's end or start */
  let best = null, gap = Infinity;
  for (const c of clips) {
    const d = t < c.from ? c.from - t : t - (c.to ?? t);
    if (d < gap) { gap = d; best = c; }
  }
  return { film: best ? [r2(at(best, t < best.from ? best.from : best.to ?? t))] : [], edge: true };
}

/* a data file's words are on screen only if a page puts them there (a work's title may stay off the wall): a ~ here,
   and what the film really shows is read off it with --video */
const DATA_NOTE = ' (in data: on screen only if a page shows it; audit --video reads the film itself)';
const levelIn = (rel, level) => (rel.endsWith('.json') ? '~' : level);
/* an entry flagged as another company's work: a ! when the project holds its picture (named by its id), else a ~ */
const flaggedLevel = (v, mediaNames) => { const id = typeof v.id === 'string' && v.id.length >= 4 ? v.id : null; return id && mediaNames.some((n) => n.includes(id)) ? '!' : '~'; };
const clip = (s, at, len) => s.slice(Math.max(0, at - 16), at + len + 16).replace(/\s+/g, ' ').trim();
const kindName = { brands: 'another company\'s brand', phrases: 'a phrase not to say', words: 'a word not to show', secrets: 'what looks like a secret', urls: 'an address on screen' };
/** The same in Chinese, for the editor's notice (阿杜导演 is used in Chinese). */
const zhKind = { brands: '别家品牌', phrases: '不该说的话', words: '不该出现的词', secrets: '像是密钥', urls: '网址' };
const saidZh = (h) => `${zhKind[h.kind]}「${h.word}」`;
const said = (h, context) => `${kindName[h.kind]}: "${h.word}"${context ? ` in "${context}"` : ''}`;

/**
 * The words and faces in pictures (an image, or a video's frames: `t`, `gap`), against the rules: one finding per picture
 * and thing found, a video's times together; faces in many pictures of one folder (the person's own posters) as one.
 * A frame's `film`: the film's seconds it shows at (said beside the file's); `edge`: read just outside what the film
 * plays of it (a range's margin), so what it breaks is a ~ (check the cut), not a !.
 * @param {{ file: string, source: string, t?: number, gap?: number, film?: number[], edge?: boolean }[]} shots
 * @param {{ compiled: any, rules: any, step: number, cacheDir: string, say?: (line: string) => void, add: (level: '!' | '~', where: string, what: string) => void }} o
 */
async function readShots(shots, { compiled, rules, step, cacheDir, say, add, kinds = null }) {
  /* `kinds`: only these kinds of words are said (media a person brought in: INTAKE_KINDS); null: all */
  /* add(level, where, what, zh) */
  const { readPictures } = await import('./adudir-vision.mjs');
  const { commentName, ownName } = await import('./adudir-mosaic.mjs');
  const ownNicks = (Array.isArray(rules.nicknames?.allow) ? rules.nicknames.allow : []).filter((x) => typeof x === 'string' && x);
  const seen = await readPictures(shots.map((s) => s.file), { cacheFile: join(cacheDir, 'vision.json'), say });
  /** @type {Map<string, string>} a picture (or a video) that looks like an unnamed screenshot → a file of it */
  const uiUnsure = new Map();
  /* one finding per picture (a video's frames together: the times it shows) */
  /** @type {Map<string, { level: '!' | '~', source: string, what: string, times: number[], films: number[] }>} */
  const grouped = new Map();
  const note = (level, s, key, what, zh) => {
    if (s.edge) {
      level = '~';
      what += ' (only just outside the part of the file the film plays: check the cut)';
      zh = zh && `${zh}（只在成片所用片段的边缘外，检查剪辑点）`;
      key = `${key}\0edge`;
    }
    const g = grouped.get(`${level}\0${s.source}\0${key}`) ?? { level, source: s.source, what, zh, kind: key.split(':')[0], times: [], films: [], gap: s.gap ?? step };
    if (s.t != null && !g.times.includes(s.t)) g.times.push(s.t);
    for (const f of s.film ?? []) if (!g.films.includes(f)) g.films.push(f);
    grouped.set(`${level}\0${s.source}\0${key}`, g);
  };
  for (const s of shots) {
    const r = seen.get(s.file);
    if (!r) continue;
    if (r.error) { note('~', s, 'error', `Vision could not read it, though read three times (${r.error}): its words and faces were not checked — not "none there"`, '读了三次都没读出来：这张的字和人脸没有查（不是没有）'); continue; }
    for (const line of r.text) {
      for (const h of textHits(line.s, compiled, { read: true })) if (!kinds || kinds.has(h.kind)) note(h.level, s, `${h.kind}:${h.word.toLowerCase()}`, `${said(h, line.s.slice(0, 60))} (in the picture)`, `画面里有${saidZh(h)}`);
      /* an @name (not @38.3万, a count), not one of ours */
      const nick = /[@＠](?![\d.,]+[万千kKmMwW]?(?:\s|$))[^\s@＠]{2,24}/.exec(line.s);
      if (nick && !ownNicks.some((n) => nick[0].includes(n))) note('~', s, `nick:${nick[0]}`, `an @name in the picture: "${nick[0]}": someone's account? blur it unless it is ours${s.t == null ? ` (adu-motion audit --mosaic ${s.source})` : ''}`, `画面里有昵称「${nick[0]}」，不是自家账号要打码`);
      /* a nickname written the Chinese way (「何瑞成：…」, issue #16), not one of ours (a letter misread is still ours) */
      const cn = nick ? null : commentName(line.s);
      if (cn && !ownName(cn.name, [...ownNicks, ...compiled.own])) note('~', s, `nick:${cn.name}`, `a nickname in the picture: "${cn.name}" (before a colon): someone's comment? blur it unless it is ours${s.t == null ? ` (adu-motion audit --mosaic ${s.source})` : ''}`, `画面里有昵称「${cn.name}」，不是自家账号要打码`);
    }
    /* a screenshot of software that says nothing of whose it is (no brand, none of our names): whose it is takes a look
       (phase 2 ②); counted here, said once */
    const words = r.text.map((x) => x.s).join(' ');
    const ours = compiled.own.some((n) => words.toLowerCase().includes(n.toLowerCase())) || /github/i.test(words);
    if ((r.labels?.screenshot ?? 0) >= 0.6 && !ours && !r.text.some((x) => textHits(x.s, compiled, { read: true }).some((h) => h.kind === 'brands')) && !uiUnsure.has(s.source)) uiUnsure.set(s.source, s.file);
    if (r.faces.length && rules.faces !== 'allow') note('~', s, 'faces', `face${r.faces.length > 1 ? 's' : ''} in the picture: blur unless they agreed (or it is us)${s.t == null ? ` (adu-motion audit --mosaic ${s.source})` : ''}`, '画面里有人脸，未经同意要打码');
  }
  const span = (times, gap) => {
    const t = [...times].sort((a, b) => a - b), out = [];
    for (const x of t) { const last = out.at(-1); if (last && x - last[1] <= gap * 1.6 + 0.01) last[1] = x; else out.push([x, x]); }
    return out.map(([a, b]) => (a === b ? `${a}s` : `${a}–${b}s`)).join(', ');
  };
  /* faces in many pictures of one folder (the person's own posters): one line for the folder */
  const faceDirs = new Map();
  for (const [key, g] of grouped) if (key.endsWith('\0faces') && !g.times.length) { const d = g.source.split('/').slice(0, -1).join('/'); faceDirs.set(d, [...(faceDirs.get(d) ?? []), key]); }
  for (const [d, keys] of faceDirs) if (keys.length > 5) { for (const k of keys) grouped.delete(k); add('~', `${d}/ (${keys.length} pictures)`, 'faces in the pictures: blur anyone who did not agree (the person\'s own face is fine)', `${keys.length} 张图里有人脸，别人的脸要打码`); }
  for (const g of grouped.values()) add(g.level, g.times.length ? `${g.source} @${span(g.times, g.gap)}${g.films.length ? ` (film @${span(g.films, g.gap)})` : ''}` : g.source, g.what, g.zh, g.kind);
  return { uiUnsure };
}

/** Pictures that look like an unnamed screenshot, said once (audit --look has MotionGit look at them). */
function sayUnsure(sources, add) {
  if (!sources.length) return;
  const shown = sources.slice(0, 6).join(', ') + (sources.length > 6 ? ` and ${sources.length - 6} more` : '');
  add('~', 'pictures', `${sources.length} picture${sources.length > 1 ? 's look' : ' looks'} like a screenshot of software with no words that say whose (${shown}): make sure each is ours (ADu Director, MotionGit, GitHub), not another company's tool; audit --look has MotionGit look (paid, the person agrees first)`,
    `${sources.length} 张图像是软件界面截图，看不出是谁家的：确认都是自家的（阿杜导演、MotionGit、GitHub）`);
}

/**
 * @param {string[]} args a project (the one around the current folder by default)
 * @param {{ rules?: boolean, video?: string, 'no-pictures'?: boolean, step?: string | number, 'whole-files'?: boolean, look?: boolean, mosaic?: string, say?: (line: string) => void }} opts
 */
export async function audit(args, opts = {}) {
  const say = opts.say ?? ((line) => process.stderr.write(`  ${line}\n`));
  const { root } = locate(args[0] ?? '.');
  const read = readRules(root);
  if (opts.rules) return { ok: read.problems.length === 0, lines: describeRules(read) };
  if (typeof opts.mosaic === 'string' && opts.mosaic) return blurCopy(root, relative(root, resolve(String(opts.mosaic))).split(sep).join('/'), { say });
  const { rules } = read;
  const compiled = compileRules(rules);
  /** @type {{ level: '!' | '~', where: string, what: string }[]} */
  const findings = read.problems.map((p) => ({ level: '!', where: 'rules', what: `could not read ${p}` }));
  const add = (level, where, what) => { if (!findings.some((f) => f.level === level && f.where === where && f.what === what)) findings.push({ level, where, what }); };

  /** lines said as they are (what --look did and cost) */
  const told = [];
  const ignore = (Array.isArray(rules.ignore) ? rules.ignore : []).filter((p) => typeof p === 'string');
  const files = projectFiles(root, [...ignore, PROJECT_RULES]);
  const texts = new Map();
  for (const f of files) {
    const ext = extname(f.rel).toLowerCase();
    if (!TEXT.has(ext) || /\.beats\.json$|\.min\.m?js$|(^|\/)package(-lock)?\.json$/.test(f.rel) || statSync(f.abs).size > 8 * 1024 * 1024) continue;
    texts.set(f.rel, readFileSync(f.abs, 'utf8'));
  }

  /* words */
  for (const [rel, src] of texts) {
    for (const piece of shownText(extname(rel).toLowerCase(), src)) {
      for (const h of textHits(piece.text, compiled)) add(levelIn(rel, h.level), `${rel}:${lineOf(src, piece.at + h.at)}`, said(h, clip(piece.text, h.at, h.word.length)) + (rel.endsWith('.json') ? DATA_NOTE : ''));
    }
  }

  /* the glyph sets a page scrambles with (a sensitive word flashing on screen got a film rejected, 11-13) */
  for (const [rel, src] of texts) {
    if (!/\.(html?|m?js)$/i.test(rel) || !/scramble|glyph/i.test(src)) continue;
    for (const h of glyphHits(src, compiled)) add('!', `${rel}:${lineOf(src, h.at)}`, `a scramble glyph set holds the sensitive word "${h.word}" (flashes on screen): use neutral glyphs (digits, Latin letters, symbols); motion-primitives@0.1.1's default is`);
  }

  const mediaNames = files.filter((f) => IMAGES.has(extname(f.rel).toLowerCase()) || VIDEOS.has(extname(f.rel).toLowerCase())).map((f) => basename(f.rel));
  /* data: an entry flagged as another company's work, and pictures on the deny list */
  const flags = (Array.isArray(rules.data?.denyFlags) ? rules.data.denyFlags : []).filter((x) => typeof x === 'string');
  for (const [rel, src] of texts) {
    if (!rel.endsWith('.json') || !flags.length) continue;
    let value; try { value = JSON.parse(src); } catch { continue; }
    const walk = (v) => {
      if (Array.isArray(v)) { v.forEach(walk); return; }
      if (!v || typeof v !== 'object') return;
      for (const flag of flags) if (v[flag] === true) add(flaggedLevel(v, mediaNames), rel, `an entry marked ${flag} (another company's tool in it): "${String(v.title ?? v.name ?? v.id ?? '').slice(0, 60)}"; leave it out`);
      Object.values(v).forEach(walk);
    };
    walk(value);
  }
  const allText = [...texts.values()].join('\n');
  /* a file the film uses: named in a page, a script or a data file (its path, its name, or its stem when that is an id
     like a work's 4a48e14cee83), or in a folder a page builds names in (`works/${w.id}.jpg`) */
  const refersTo = (text) => {
    const built = new Set([...text.matchAll(/([\w.-]+)\/\$\{/g)].map((m) => m[1]));
    return (rel) => {
      const name = basename(rel), stem = name.slice(0, name.length - extname(name).length), folder = rel.split('/').slice(-2, -1)[0];
      return text.includes(rel) || text.includes(name) || (stem.length >= 6 && /[\d-]/.test(stem) && text.includes(stem)) || (folder !== undefined && built.has(folder));
    };
  };
  const referenced = refersTo(allText);
  /* named by a page, a script or a data file (not composition.html alone): a video such a page plays, which part of it
     is the page's own */
  const usedByPages = refersTo([...texts].filter(([rel]) => rel !== FILM_FILE).map(([, src]) => src).join('\n'));
  /** composition.html read (null when it is not there or cannot be read: then what plays is not known) */
  const { readProjectFilm } = await import('../studio/server/film.mjs');
  const film = (await readProjectFilm(root).catch(() => null))?.value ?? null;
  const deniedPictures = (Array.isArray(rules.pictures?.deny) ? rules.pictures.deny : []).filter((x) => typeof x === 'string' && x);
  for (const f of files) {
    const ext = extname(f.rel).toLowerCase();
    if ((IMAGES.has(ext) || VIDEOS.has(ext)) && referenced(f.rel)) for (const d of deniedPictures) if (f.rel.includes(d)) add('!', f.rel, `a picture on the deny list (${d}); leave it out`);
  }

  /* made-up data, labelled on screen */
  const ill = rules.illustrative;
  if (ill?.attr && ill?.label) {
    for (const [rel, src] of texts) {
      if (!/\.html?$/.test(rel) || !src.includes(ill.attr)) continue;
      const shown = shownText('.html', src).map((p) => p.text).join(' ');
      if (!shown.includes(ill.label)) add('!', rel, `made-up data (${ill.attr}) with no "${ill.label}" label on the page`);
    }
  }

  /* music */
  const folders = (Array.isArray(rules.music?.folders) ? rules.music.folders : []).filter((x) => typeof x === 'string');
  if (folders.length) {
    const { musicFolders } = await import('./adudir-music-library.mjs');
    const dirs = [...new Set(folders.flatMap((f) => (f === '@library' ? musicFolders() : [resolve(f.replace(/^~(?=\/)/, process.env.HOME ?? '~'))])))];
    const missing = dirs.filter((d) => !existsSync(d));
    for (const d of missing) add('~', 'rules', `music folder ${d} is not here (a drive not connected?): music cannot be checked against it`);
    const music = (film?.tracks ?? []).flatMap((t) => t.clips).filter((c) => {
      const src = String(c.src ?? '').split(/[?#]/)[0];
      return AUDIO.has(extname(src).toLowerCase()) && (/(^|\/)music\//i.test(src) || /music|bgm/i.test(String(c.id ?? '')) || c.attrs?.['data-adudir-duck'] != null);
    });
    if (music.length) {
      const allowed = new Map();
      for (const d of dirs.filter((x) => existsSync(x))) {
        const walk = (dir) => { for (const e of readdirSync(dir, { withFileTypes: true })) { const p = join(dir, e.name); if (e.isDirectory()) walk(p); else if (AUDIO.has(extname(e.name).toLowerCase())) { const s = statSync(p).size; allowed.set(s, [...(allowed.get(s) ?? []), p]); } } };
        walk(d);
      }
      const checked = new Map();
      for (const c of music) {
        const src = String(c.src).split(/[?#]/)[0], abs = resolve(root, src);
        if (checked.has(abs)) continue;
        let from = null;
        if (existsSync(abs)) {
          const same = allowed.get(statSync(abs).size) ?? [];
          if (same.length) { const h = await hashOf(abs); for (const p of same) if ((await hashOf(p)) === h) { from = p; break; } }
        }
        checked.set(abs, from);
        if (!from && !missing.length) add('!', src, `music not from the allowed folders (${dirs.join(', ') || 'none named'}): pick one with adu-motion get music --library`);
        else if (!from) add('~', src, 'music: its folder is not here to compare with');
      }
    }
  }

  /* subtitle style */
  if (rules.subtitles?.style && typeof rules.subtitles.style === 'object') {
    const { readSubtitleStyle } = await import('../studio/server/captions.mjs');
    const hasCues = files.some((f) => /\.(vtt|srt)$/i.test(f.rel));
    if (hasCues) {
      const style = await readSubtitleStyle(root).catch(() => null);
      const diffs = styleDiffs(style ?? {}, rules.subtitles.style);
      if (!style) add('~', '.adudir-motion/subtitles.json', 'no subtitle style set: the default look is used, not the one the rules ask for');
      else if (diffs.length) add('!', '.adudir-motion/subtitles.json', `subtitle style differs from the rules: ${diffs.join('; ')} (adu-motion captions style)`);
    }
  }

  /* pictures */
  let pictures = 0;
  const step = Math.max(0.5, Number(opts.step) || 2);
  /* issue #24: a video on the timeline read where the film plays it, unless the flag or the rules ask for whole files */
  const wholeFiles = opts['whole-files'] === true || rules.pictures?.wholeFiles === true;
  const played = wholeFiles || !film ? null : playedRanges(film);
  if (!opts['no-pictures']) {
    const { visionAvailable } = await import('./adudir-vision.mjs');
    if (!visionAvailable()) add('~', 'pictures', 'words and faces in pictures not read: that needs macOS (its Vision framework)');
    else {
      const cacheDir = join(root, '.adudir-motion', 'cache', 'audit');
      /** @type {{ file: string, source: string, t?: number, gap?: number }[]} */
      const shots = [];
      for (const f of files) {
        const ext = extname(f.rel).toLowerCase();
        if (!referenced(f.rel)) continue;
        if (IMAGES.has(ext)) shots.push({ file: f.abs, source: f.rel });
        else if (VIDEOS.has(ext)) {
          const use = played?.get(f.rel), whole = !played || usedByPages(f.rel);
          /* named in composition.html but no clip draws its picture (its sound alone): none of it shows */
          if (!whole && !use) continue;
          for (const fr of await videoFrames(f.abs, cacheDir, step, whole ? null : use.ranges)) {
            const at = use ? filmTimesOf(use.clips, fr.t) : null;
            shots.push({ file: fr.file, source: f.rel, t: fr.t, gap: fr.gap, ...(at && !(whole && at.edge) ? { film: at.film, edge: at.edge } : {}) });
          }
        }
      }
      if (opts.video) {
        const v = resolve(String(opts.video));
        if (!existsSync(v)) add('!', String(opts.video), 'no such film to read');
        else for (const fr of await videoFrames(v, cacheDir, step)) shots.push({ file: fr.file, source: basename(v), t: fr.t, gap: fr.gap });
      }
      pictures = shots.length;
      const { uiUnsure } = await readShots(shots, { compiled, rules, step, cacheDir, say, add });
      if (opts.look && uiUnsure.size) {
        /* C15: MotionGit looks at them (总指挥 11-15, the person's rule for every charge: nobody is asked) */
        const { lookAt } = await import('./adudir-brandsee.mjs');
        const { accountKey, apiBase } = await import('../studio/server/providers/motiongit.mjs');
        const seen = await lookAt([...uiUnsure].map(([source, file]) => ({ source, file })), { root, key: accountKey(), base: apiBase(), ask: async () => 'allow', say });
        told.push(...seen.lines);
        /* our own brands (AduNext, 阿杜导演, MotionGit…; not nicknames: a group named after 阿杜 in another app is that app) */
        const ownNames = compiled.own.filter((x) => typeof x === 'string' && x.length >= 3).map((x) => x.toLowerCase());
        for (const [source, r] of seen.looked) {
          uiUnsure.delete(source);
          const conf = Number.isFinite(r.confidence) ? ` (confidence ${r.confidence})` : '', note = typeof r.note === 'string' && r.note ? `: ${r.note}` : '';
          const ownProduct = typeof r.product === 'string' && ownNames.some((n) => r.product.toLowerCase().includes(n));
          /* no name for it, but our mark seen on it (an episode cover with AduNext in its corner): ours */
          const ownMark = !r.product && typeof r.note === 'string' && ownNames.some((n) => r.note.toLowerCase().includes(n));
          if (ownProduct || ownMark) continue;
          /* a guess (below 0.7, or no name for it) is for a look, not a rule broken */
          if (r.third_party === true && (!(r.confidence >= 0.7) || !r.product)) { add('~', source, `MotionGit thinks it may be another company's interface: ${r.product ?? 'unnamed'}${conf}${note}`, `看图：可能是别家界面（${r.product ?? '认不出名字'}），请确认`); continue; }
          if (r.third_party === true) add('!', source, `MotionGit sees another company's interface: ${r.product ?? 'unnamed'}${conf}${note}${r.ours === true ? ' (ours, shown on another company\'s tool: cut its footer or frame away)' : ''}`, `看图：是别家工具的界面（${r.product ?? '认不出名字'}）`);
          else if (r.kind === 'ui' && r.ours !== true) add('~', source, `MotionGit sees an interface it cannot place${conf}${note}: make sure it is ours`, '看图：是软件界面，看不出是谁家的');
        }
      }
      sayUnsure([...uiUnsure.keys()], add);
    }
  }

  const bad = findings.filter((f) => f.level === '!'), look = findings.filter((f) => f.level === '~');
  const lines = [
    ...bad.map((f) => `! ${f.where}: ${f.what}`),
    ...look.map((f) => `~ ${f.where}: ${f.what}`),
    ...told.map((l) => (/^[!~]/.test(l) ? l : `· ${l}`)),
    ...(Array.isArray(rules.notes) ? rules.notes.filter((n) => typeof n === 'string').map((n) => `· ${n}`) : []),
    `${bad.length ? '✗' : '✓'} audit: ${bad.length} against the rules (!), ${look.length} to look at (~); ${texts.size} text files, ${opts['no-pictures'] ? 'pictures not read' : `${pictures} pictures read (videos: ${played ? 'the parts the film plays' : 'whole files'})`} · rules from ${read.from.map((f) => basename(f)).join(' + ')}`,
  ];
  return { ok: bad.length === 0, lines };
}

/** What intake checks found, by file, kept for the editor and `audit` (`.adudir-motion/cache/audit/intake.json`). */
export const INTAKE_FILE = '.adudir-motion/cache/audit/intake.json';

/**
 * ADuDir EP41 (a4 report P0, phase 2 ①): media coming into a project (uploaded in Studio, brought from the computer,
 * made by `get`) checked against the rules as it lands, so another company's tool in a screenshot is said the moment it
 * arrives, not when the film is done. The same checks as `audit` on these files alone: their words (a text or data
 * file's), their pictures' words and faces (Vision), their names, and the picture deny list. Nothing is refused: what
 * is found is said, and kept in INTAKE_FILE.
 * @param {string} root @param {string[]} rels project-relative paths just landed
 * @param {{ say?: (line: string) => void }} [opts]
 * @returns {Promise<{ findings: { level: '!' | '~', where: string, what: string }[], lines: string[] }>}
 */
/**
 * What media a person brings in is checked for (总指挥 11-15): an address on screen (only said, to look at) and what looks
 * like a secret (a key or a password in a screenshot: their own, said so they can cover it). Another company's names,
 * brands, phrases and words, the picture deny list and the data flags are rules our own films keep (`adu-motion audit`),
 * never a check of the person's own media: 用户「别家产品名、品牌名出现在用户素材里不关我们的事」.
 */
export const INTAKE_KINDS = new Set(['urls', 'secrets']);

export async function intakeCheck(root, rels, { say } = {}) {
  const read = readRules(root);
  const { rules } = read, compiled = compileRules(rules);
  /** @type {{ level: '!' | '~', where: string, what: string, zh?: string, kind?: string }[]} */
  const findings = [];
  /* `kind`: what was found (urls, brands, faces…), for the editor's notice */
  const add = (level, where, what, zh, kind) => { if (!findings.some((f) => f.level === level && f.where === where && f.what === what)) findings.push({ level, where, what, ...(zh ? { zh } : {}), ...(kind ? { kind } : {}) }); };
  const cacheDir = join(root, '.adudir-motion', 'cache', 'audit');
  const hitsIn = (text) => textHits(text, compiled).filter((h) => INTAKE_KINDS.has(h.kind));
  /** @type {{ file: string, source: string, t?: number, gap?: number }[]} */
  const shots = [];
  /* a folder brought in: the files in it (up to 300) */
  const wanted = [];
  for (const rel of [...new Set(rels)].filter((r) => typeof r === 'string' && r && !r.startsWith('..'))) {
    const abs = resolve(root, rel);
    if (existsSync(abs) && statSync(abs).isDirectory()) wanted.push(...projectFiles(abs, []).map((f) => relative(root, f.abs).split(sep).join('/')).slice(0, 300));
    else wanted.push(rel);
  }
  for (const rel of wanted) {
    const abs = resolve(root, rel), ext = extname(rel).toLowerCase();
    if (!existsSync(abs)) continue;
    /* a text file brought in: the words it would show (an address, a secret); its name, the deny list and data flags
       are our own films' rules (audit), not the person's media's */
    if (TEXT.has(ext) && statSync(abs).size <= 8 * 1024 * 1024) {
      const src = readFileSync(abs, 'utf8');
      for (const piece of shownText(ext, src)) for (const h of hitsIn(piece.text)) add(levelIn(rel, h.level), `${rel}:${lineOf(src, piece.at + h.at)}`, said(h, clip(piece.text, h.at, h.word.length)) + (rel.endsWith('.json') ? DATA_NOTE : ''), `文字里有${saidZh(h)}`, h.kind);
    }
    if (IMAGES.has(ext)) shots.push({ file: abs, source: rel });
    else if (VIDEOS.has(ext)) for (const fr of await videoFrames(abs, cacheDir, 2).catch(() => [])) shots.push({ file: fr.file, source: rel, t: fr.t, gap: fr.gap });
  }
  if (shots.length) {
    const { visionAvailable } = await import('./adudir-vision.mjs');
    /* the words in its pictures (an address, a secret) and faces; whose software a screenshot shows is not asked */
    if (visionAvailable()) await readShots(shots, { compiled, rules, step: 2, cacheDir, say, add, kinds: INTAKE_KINDS });
  }
  /* kept by file: the latest check of each */
  const { mkdir: mk, readFile: rf, writeFile: wf } = await import('node:fs/promises');
  const keepAt = join(root, INTAKE_FILE);
  const kept = await rf(keepAt, 'utf8').then((t) => JSON.parse(t)).catch(() => ({}));
  const at = new Date().toISOString();
  for (const rel of wanted) kept[rel] = { at, findings: findings.filter((f) => f.where === rel || f.where.startsWith(`${rel}:`) || f.where.startsWith(`${rel} @`)) };
  await mk(dirname(keepAt), { recursive: true }).then(() => wf(keepAt, JSON.stringify(kept, null, 1))).catch(() => {});
  const lines = [...findings.filter((f) => f.level === '!'), ...findings.filter((f) => f.level === '~')].map((f) => `${f.level} ${f.where}: ${f.what}`);
  return { findings, lines };
}

/** Whether media coming in is checked by itself (not inside a test run, unless ADUDIR_INTAKE_AUDIT=1 asks). */
export const intakeOn = (env = process.env) => env.ADUDIR_INTAKE_AUDIT === '1' || (env.ADUDIR_INTAKE_AUDIT !== '0' && !env.NODE_TEST_CONTEXT);

/* the footage of the person talking (口播): clips named so, else the videos with their own transcript beside them;
   not B-roll */
const OWN_CLIP = /口播|talking|narrat|presenter|speaker|a-?roll|主讲/i;

/**
 * The person's own face, from the project's 口播 footage: a few frames of each such video (kept in the cache), the
 * largest face Vision finds in each and its feature print.
 * @param {string} root @param {string} cacheDir @returns {Promise<{ from: string[], prints: Float32Array[] }>}
 */
export async function ownerFaces(root, cacheDir) {
  const { readProjectFilm } = await import('../studio/server/film.mjs');
  const film = (await readProjectFilm(root).catch(() => null))?.value;
  if (!film) return { from: [], prints: [] };
  /** @type {Map<string, { named: boolean, ranges: number[][] }>} */
  const sources = new Map();
  for (const c of film.tracks.flatMap((t) => t.clips)) {
    const path = String(c.src ?? '').split(/[?#]/)[0];
    if (!VIDEOS.has(extname(path).toLowerCase()) || /(^|\/)(b-?roll|空镜)/i.test(path)) continue;
    const s = sources.get(path) ?? { named: false, ranges: [] };
    s.named ||= OWN_CLIP.test(String(c.id ?? ''));
    /* the piece of the source the clip plays (its media fragment, #t=a,b) */
    const [a, b] = Array.isArray(c.time) ? c.time.map(Number) : [];
    if (Number.isFinite(a)) s.ranges.push([a, Number.isFinite(b) ? b : a + 2]);
    sources.set(path, s);
  }
  /* a reference folder's file: its transcript is in assets/ref-captions/ (23 11-14 #9) */
  const transcribed = (path) => ['.vtt', '.srt'].some((x) => { const at = captionBase(path); return existsSync(resolve(root, at.slice(0, at.length - extname(at).length) + x)); });
  let chosen = [...sources].filter(([, s]) => s.named);
  if (!chosen.length) chosen = [...sources].filter(([path]) => transcribed(path));
  chosen = chosen.filter(([path]) => existsSync(resolve(root, path))).slice(0, 3);
  if (!chosen.length) return { from: [], prints: [] };
  const frames = [];
  await mkdir(join(cacheDir, 'owner'), { recursive: true });
  for (const [path, s] of chosen) {
    const abs = resolve(root, path), info = statSync(abs);
    /* the middle of its longest pieces in the film */
    const ranges = (s.ranges.length ? s.ranges : [[1, 3]]).sort((a, b) => (b[1] - b[0]) - (a[1] - a[0])).slice(0, 4);
    for (const [a, b] of ranges) {
      const t = Number(((a + b) / 2).toFixed(2));
      const file = join(cacheDir, 'owner', `${createHash('sha1').update(`${abs}\0${info.size}\0${Math.round(info.mtimeMs)}\0${t}`).digest('hex').slice(0, 16)}.jpg`);
      if (!existsSync(file)) await run('ffmpeg', ['-v', 'error', '-y', '-ss', String(t), '-i', abs, '-frames:v', '1', '-vf', 'scale=960:-2', '-q:v', '3', file]).catch(() => null);
      if (existsSync(file)) frames.push(file);
    }
  }
  const { readFacesClosely } = await import('./adudir-vision.mjs');
  const seen = await readFacesClosely(frames.map((file) => ({ file, aspect: 1 })), { prints: true }).catch(() => new Map());
  const prints = [...seen.values()].map((r) => r.faces.filter((f) => f.print).sort((a, b) => b.box[2] * b.box[3] - a.box[2] * a.box[3])[0]?.print).filter(Boolean);
  return { from: chosen.map(([path]) => path), prints };
}

/**
 * ADuDir EP41 (a4 report P0, phase 2 ③): a copy of a picture with other people covered in mosaic, beside it as
 * <name>.blurred.<ext>, for the page to use instead; the picture itself is never changed. Since issue #16 (11-13) the
 * person is told apart from others (adudir-mosaic.mjs planCover): their own face (like the 口播 footage's, beside our
 * name, on their own post) and names (rules nicknames.allow, brands.allow) are left; others' faces, avatars, nicknames
 * (@name, 「名字：」) and, on someone else's post, its counts and statistics are covered. Each is said, with why.
 * @param {string} root @param {string} rel the picture, project-relative
 * @param {{ faces?: boolean, names?: boolean, say?: (line: string) => void }} [opts]
 */
export async function blurCopy(root, rel, { faces = true, names = true, say } = {}) {
  const abs = resolve(root, rel), ext = extname(rel).toLowerCase();
  if (!existsSync(abs)) return { ok: false, lines: [`${rel}: no such picture`] };
  if (!IMAGES.has(ext)) return { ok: false, lines: [`${rel}: only a still picture can be covered (a video's faces move: cut or replace the shot)`] };
  const { readPictures, readFacesClosely, printDistance, visionAvailable } = await import('./adudir-vision.mjs');
  if (!visionAvailable()) return { ok: false, lines: ['finding faces and names needs macOS (its Vision framework)'] };
  const { planCover, roundShapes, busyAt } = await import('./adudir-mosaic.mjs');
  const { rules } = readRules(root);
  const own = [...new Set([...(Array.isArray(rules.nicknames?.allow) ? rules.nicknames.allow : []), ...(Array.isArray(rules.brands?.allow) ? rules.brands.allow : [])].filter((x) => typeof x === 'string' && x))];
  const cacheDir = join(root, '.adudir-motion', 'cache', 'audit');
  const seen = (await readPictures([abs], { cacheFile: join(cacheDir, 'vision.json'), say })).get(abs);
  if (!seen || seen.error) return { ok: false, lines: [`${rel}: could not be read${seen?.error ? ` (${seen.error})` : ''}`] };
  const [w, h] = (await run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', abs])).trim().split(',').map(Number);
  if (!(w > 0 && h > 0)) return { ok: false, lines: [`${rel}: its size could not be read`] };
  say?.('looking closely for faces and avatars…');
  const close = (await readFacesClosely([{ file: abs, aspect: h / w }], { prints: true })).get(abs);
  const owner = await ownerFaces(root, cacheDir);
  /* round avatars, found in a small copy's pixels */
  const sw = 360, sh = Math.max(2, Math.round((h * sw) / w));
  const rgb = await new Promise((ok, fail) => execFile('ffmpeg', ['-v', 'error', '-i', abs, '-vf', `scale=${sw}:${sh}:flags=area,format=rgb24`, '-frames:v', '1', '-f', 'rawvideo', '-'],
    { encoding: 'buffer', maxBuffer: 64 * 1024 * 1024 }, (e, so) => (e ? fail(e) : ok(so))));
  const plan = planCover({
    text: seen.text, faces: close && !close.error ? close.faces : seen.faces.map((box) => ({ box })), shapes: roundShapes(rgb, sw, sh), aspect: h / w, own,
    ownerPrints: owner.prints, ownerFrom: owner.from.join(', '), distance: printDistance, busy: (cx, cy, r) => busyAt(rgb, sw, sh, cx, cy, r),
  });
  const isName = (what) => /^the name /.test(what);
  const regions = plan.cover.filter((c) => (isName(c.what) ? names : faces || !/avatar|face/.test(c.what)));
  const kept = [...plan.keep.map((k) => `  kept     ${k.what}: ${k.why}`),
    owner.from.length ? `  (the person's face: ${owner.prints.length} found in the 口播 footage ${owner.from.join(', ')}; our names: ${own.join(', ') || 'none'})`
      : `  (no 口播 footage in the project to know the person's face by; our names: ${own.join(', ') || 'none'})`];
  if (!regions.length) return { ok: true, lines: [`${rel}: nothing of anyone else's found to cover (no other face, avatar, @name or nickname)`, ...kept] };
  /* each region a little larger than found (a face's hair and ears, a name's first letter), as whole even pixels; a
     view count's avatars are measured to stop before its number */
  const px = regions.map(({ box: [x, y, bw, bh], what }) => {
    const pad = /^the viewers'/.test(what) ? 0.03 : 0.18, x0 = Math.max(0, (x - bw * pad) * w), y0 = Math.max(0, (y - bh * pad) * h);
    const x1 = Math.min(w, (x + bw * (1 + pad)) * w), y1 = Math.min(h, (y + bh * (1 + pad)) * h);
    const even = (v) => Math.max(2, Math.floor(v / 2) * 2);
    return { x: even(x0), y: even(y0), w: even(x1 - x0), h: even(y1 - y0) };
  }).filter((r) => r.x + r.w <= w && r.y + r.h <= h);
  /* mosaic: each region shrunk to blocks and grown back without smoothing */
  const parts = [`[0]split=${px.length + 1}${px.map((_, i) => `[s${i}]`).join('')}[base]`];
  px.forEach((r, i) => { const block = Math.max(6, Math.round(Math.min(r.w, r.h) / 8)); parts.push(`[s${i}]crop=${r.w}:${r.h}:${r.x}:${r.y},scale=${Math.max(1, Math.round(r.w / block))}:${Math.max(1, Math.round(r.h / block))},scale=${r.w}:${r.h}:flags=neighbor[m${i}]`); });
  let last = 'base';
  px.forEach((r, i) => { const next = i === px.length - 1 ? 'out' : `o${i}`; parts.push(`[${last}][m${i}]overlay=${r.x}:${r.y}[${next}]`); last = next; });
  const stem = basename(rel, extname(rel)), outRel = `${dirname(rel) === '.' ? '' : `${dirname(rel)}/`}${stem}.blurred${ext}`;
  await run('ffmpeg', ['-v', 'error', '-y', '-i', abs, '-filter_complex', parts.join(';'), '-map', '[out]', '-frames:v', '1', ...(ext === '.jpg' || ext === '.jpeg' ? ['-q:v', '2'] : []), resolve(root, outRel)]);
  return { ok: true, lines: [`+ ${outRel}: ${regions.length} covered (${rel} unchanged); use it in the page instead, after a look: \`adu-motion look ${outRel}\``,
    ...regions.map((r) => `  covered  ${r.what} (at ${Math.round((r.box[0] + r.box[2] / 2) * 100)}%, ${Math.round((r.box[1] + r.box[3] / 2) * 100)}% across, down): ${r.why}`), ...kept] };
}
