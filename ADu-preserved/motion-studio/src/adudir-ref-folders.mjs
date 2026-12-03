// @ts-check
/**
 * ADuDir (用户 11-13：「增加工程读取其它文件夹的功能，指定工作区文件夹，工程可以全部读取，作为引用素材等场景使用」; 总负责's
 * design): a project's 引用文件夹 — folders the person chose (earlier films, screen recordings, music, screenshots,
 * scripts), read in place, never copied, never written.
 *
 * - kept in motion.json as `references: [{ id, name, path, note? }]` (path: where the folder really is, on the computer
 *   it was chosen on);
 * - each is `assets/ref/<id>` in the project: a link to that folder, followed only because the folder is a place the
 *   person linked on this computer (media-links.mjs links.json) — so the film names a file in it by a project path
 *   (`assets/ref/r1/EP31/final.mp4`) and the preview, render, export, proxies and probes read it as any linked media;
 *   a project from elsewhere cannot point its link at the person's files (the place is not theirs here: missing);
 * - read only: nothing here writes into the folder; the agent's tools read it (adudir-mcp/paths.mjs), never write;
 * - history versions leave these files out (the film's text still names them; history-store keepFiles, native restore):
 *   a 2 GB earlier film used as B-roll is not copied into every version.
 */
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { addLinkedPlaces, linkAllowed, linkAllowedIn } from './media-links.mjs';
import { MANIFEST_FILE } from './project-format.mjs';
import { removeTree } from './remove-tree.mjs';
import { guidanceText } from './guidance/route.mjs';

export const REF_DIR = 'assets/ref';
/** Whether a project path is in a reference folder. @param {string} rel */
export const isRefPath = (rel) => rel === REF_DIR || String(rel).replace(/\\/g, '/').startsWith(`${REF_DIR}/`);
const ID = /^r\d{1,4}$/;
const NAME_MAX = 60, NOTE_MAX = 200;
/** what a folder lists at most at once */
export const BROWSE_MAX = 2000;

/** @typedef {{ id: string, name: string, path: string, note?: string }} Reference */

const KINDS = /** @type {const} */ ({
  video: ['.mp4', '.mov', '.m4v', '.webm', '.mkv', '.avi', '.ogv'],
  image: ['.png', '.jpg', '.jpeg', '.webp', '.avif', '.gif', '.bmp', '.svg', '.heic'],
  audio: ['.mp3', '.m4a', '.wav', '.aac', '.ogg', '.oga', '.opus', '.flac', '.aif', '.aiff', '.weba'],
  text: ['.txt', '.md', '.srt', '.vtt', '.json', '.csv', '.html', '.pdf'],
});
/** A file's kind by its extension. @param {string} name @returns {'video' | 'image' | 'audio' | 'text' | 'other'} */
export function refKind(name) {
  const ext = extname(name).toLowerCase();
  for (const [kind, list] of Object.entries(KINDS)) if (/** @type {readonly string[]} */ (list).includes(ext)) return /** @type {any} */ (kind);
  return 'other';
}

const within = (/** @type {string} */ base, /** @type {string} */ real) => { const back = relative(base, real); return !back || (back.split(sep)[0] !== '..' && !isAbsolute(back)); };

/** motion.json as it is (an object), or {} when it is not there or does not read. @param {string} root */
function manifest(root) {
  try { const v = JSON.parse(readFileSync(join(root, MANIFEST_FILE), 'utf8')); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; }
}

/** The project's reference folders, as motion.json keeps them (the ones that do not read left out). @param {string} root @returns {Reference[]} */
export function readReferences(root) {
  const list = manifest(root).references;
  if (!Array.isArray(list)) return [];
  return list.filter((r) => r && typeof r === 'object' && ID.test(r.id) && typeof r.name === 'string' && typeof r.path === 'string' && isAbsolute(r.path))
    .map((r) => ({ id: r.id, name: r.name.slice(0, NAME_MAX), path: r.path, ...(typeof r.note === 'string' && r.note ? { note: r.note.slice(0, NOTE_MAX) } : {}) }));
}

/** motion.json with `references` as given (taken out when none), every other field as it was. @param {string} root @param {Reference[]} list */
function writeReferences(root, list) {
  const file = join(root, MANIFEST_FILE);
  if (!existsSync(file)) throw refused('这个工程还没有 motion.json：先保存一次工程');
  const m = manifest(root);
  if (list.length) m.references = list; else delete m.references;
  const tmp = `${file}.${process.pid}.ref.tmp`;
  writeFileSync(tmp, `${JSON.stringify(m, null, 2)}\n`);
  renameSync(tmp, file);
}

/** Where a reference's link is in the project. @param {string} root @param {string} id */
export const refLink = (root, id) => join(root, ...REF_DIR.split('/'), id);

/**
 * A reference folder's state here: `ok` (its link leads to a folder the person linked on this computer), `missing`
 * (moved, renamed, a disk not there, another computer), or `copies` (no folder here, but the files the film used came
 * with the .motion: the film plays; pointing it at the folder again links the whole folder).
 * @param {string} root @param {Reference} ref @param {string} home Studio's home (links.json) @returns {'ok' | 'missing' | 'copies'}
 */
export function refState(root, ref, home) {
  const link = refLink(root, ref.id);
  const own = lstatSync(link, { throwIfNoEntry: false });
  if (!own) return 'missing';
  if (!own.isSymbolicLink()) return own.isDirectory() ? 'copies' : 'missing';
  try {
    const real = realpathSync.native(link);
    return statSync(real).isDirectory() && linkAllowedIn(real, home) ? 'ok' : 'missing';
  } catch { return 'missing'; }
}

/** The reference by its id; throws when there is none. @param {string} root @param {unknown} id */
function find(root, id) {
  if (typeof id !== 'string' || !ID.test(id)) throw new Error('没有这个引用文件夹');
  const ref = readReferences(root).find((r) => r.id === id);
  if (!ref) throw new Error('没有这个引用文件夹');
  return ref;
}

/** A refusal for what the person chose (not a fault): the window says it as a reminder, never as an error to report. @param {string} message */
const refused = (message) => Object.assign(new Error(message), { refused: true });

/** The folder the person chose, as its real path; throws when it is not a folder, or is (or holds) the project. @param {string} root @param {string} folder */
function chosenFolder(root, folder) {
  let real;
  try { real = realpathSync.native(folder); } catch { throw refused('找不到这个文件夹'); }
  if (!statSync(real).isDirectory()) throw refused('请选择一个文件夹');
  const project = realpathSync.native(root);
  /* 阿杜-模板制作 11-14（宣传片实测）: the project often sits inside the folder of its materials — say what to do instead */
  if (within(real, project)) throw refused('工程就放在这个文件夹里面，不能整个引用。可以引用它里面的子文件夹（比如「素材」），或者把工程放到这个文件夹外面再引用');
  if (within(project, real)) throw refused('这个文件夹已经在工程里面了');
  return real;
}

/** The link `assets/ref/<id>` made to lead to `real`; what was there (an old link, the copies a .motion brought) gone first. */
function linkTo(/** @type {string} */ root, /** @type {string} */ id, /** @type {string} */ real) {
  const link = refLink(root, id);
  mkdirSync(join(root, ...REF_DIR.split('/')), { recursive: true });
  const own = lstatSync(link, { throwIfNoEntry: false });
  if (own?.isSymbolicLink()) unlinkSync(link);
  else if (own) {
    /* the copies a .motion brought: the project's own files, in the project (never followed out of it) */
    if (!within(realpathSync.native(root), realpathSync.native(link))) throw new Error('引用文件夹的位置不对');
    removeTree(link);
  }
  symlinkSync(real, link, process.platform === 'win32' ? 'junction' : 'dir');
}

/**
 * A folder the person chose, referenced: linked as assets/ref/<id>, allowed on this computer, kept in motion.json. The
 * same folder twice is the one reference. @param {string} root @param {string} folder
 * @param {{ home: string, name?: string, note?: string }} o @returns {Reference}
 */
export function addReference(root, folder, o) {
  const real = chosenFolder(root, folder);
  const list = readReferences(root);
  const same = list.find((r) => r.path === real);
  if (same) { linkTo(root, same.id, real); addLinkedPlaces([real], { home: o.home }); return same; }
  let n = 1;
  while (list.some((r) => r.id === `r${n}`) || lstatSync(refLink(root, `r${n}`), { throwIfNoEntry: false })) n++;
  /** @type {Reference} */
  const ref = { id: `r${n}`, name: clean(o.name, NAME_MAX) || basename(real).slice(0, NAME_MAX), path: real, ...(clean(o.note, NOTE_MAX) ? { note: clean(o.note, NOTE_MAX) } : {}) };
  addLinkedPlaces([real], { home: o.home });
  linkTo(root, ref.id, real);
  writeReferences(root, [...list, ref]);
  return ref;
}

/** Pointed at the folder again (it moved; another computer). @param {string} root @param {string} id @param {string} folder @param {{ home: string }} o */
export function relocateReference(root, id, folder, o) {
  const ref = find(root, id);
  const real = chosenFolder(root, folder);
  addLinkedPlaces([real], { home: o.home });
  linkTo(root, ref.id, real);
  const next = { ...ref, path: real };
  writeReferences(root, readReferences(root).map((r) => (r.id === id ? next : r)));
  return next;
}

/** Its name or what it is for. @param {string} root @param {string} id @param {{ name?: unknown, note?: unknown }} change */
export function updateReference(root, id, change) {
  const ref = find(root, id);
  const next = { ...ref };
  if (change.name !== undefined) { const name = clean(change.name, NAME_MAX); if (!name) throw refused('名字不能是空的'); next.name = name; }
  if (change.note !== undefined) { const note = clean(change.note, NOTE_MAX); if (note) next.note = note; else delete next.note; }
  writeReferences(root, readReferences(root).map((r) => (r.id === id ? next : r)));
  return next;
}

/**
 * No longer referenced: its link taken out of the project (the folder and its files are not touched; copies a .motion
 * brought, the project's own, go). Clips that used it show as missing. @param {string} root @param {string} id
 */
export function removeReference(root, id) {
  find(root, id);
  const link = refLink(root, id);
  const own = lstatSync(link, { throwIfNoEntry: false });
  if (own?.isSymbolicLink()) unlinkSync(link);
  else if (own && within(realpathSync.native(root), realpathSync.native(link))) removeTree(link);
  writeReferences(root, readReferences(root).filter((r) => r.id !== id));
}

const clean = (/** @type {unknown} */ v, /** @type {number} */ max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max) : '');

/**
 * A path inside a reference (`sub`, slash-separated, relative) as the file there, checked: not out of the folder by `..`,
 * by an absolute path or by a link inside it that leads elsewhere. @param {string} root @param {string} id @param {string} sub
 * @returns {{ abs: string, real: string, rel: string }}
 */
export function refPath(root, id, sub = '') {
  find(root, id);
  if (typeof sub !== 'string' || sub.includes('\0') || isAbsolute(sub) || /^[a-z]:/i.test(sub)) throw new Error('路径不对');
  const parts = sub.split(/[\\/]+/).filter(Boolean);
  if (parts.some((p) => p === '..' || p === '.')) throw new Error('路径不对');
  const base = refLink(root, id);
  let baseReal;
  try { baseReal = realpathSync.native(base); } catch { throw new Error('这个引用文件夹找不到了'); }
  const abs = join(base, ...parts);
  let real;
  try { real = realpathSync.native(abs); } catch { throw new Error('找不到这个文件'); }
  if (!within(baseReal, real)) throw new Error('这个文件在引用文件夹外面（链接指出去了）');
  return { abs, real, rel: parts.join('/') };
}

/**
 * What a reference folder holds at `sub` (one level): folders first, then files by name; its links that lead out of
 * it, and hidden files, left out. @param {string} root @param {string} id @param {string} [sub]
 * @returns {{ name: string, rel: string, kind: 'dir' | 'video' | 'image' | 'audio' | 'text' | 'other', size?: number }[]}
 */
export function browseReference(root, id, sub = '') {
  const { abs, real: dirReal, rel } = refPath(root, id, sub);
  if (!statSync(dirReal).isDirectory()) throw new Error('这不是一个文件夹');
  const baseReal = realpathSync.native(refLink(root, id));
  /** @type {ReturnType<typeof browseReference>} */
  const out = [];
  for (const entry of readdirSync(abs, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    if (out.length >= BROWSE_MAX) break;
    const at = join(abs, entry.name);
    let real, info;
    try { real = realpathSync.native(at); info = statSync(real); } catch { continue; }
    if (!within(baseReal, real)) continue;
    const r = rel ? `${rel}/${entry.name}` : entry.name;
    if (info.isDirectory()) out.push({ name: entry.name, rel: r, kind: 'dir' });
    else if (info.isFile()) out.push({ name: entry.name, rel: r, kind: refKind(entry.name), size: info.size });
  }
  return out.sort((a, b) => (a.kind === 'dir') === (b.kind === 'dir') ? a.name.localeCompare(b.name, undefined, { numeric: true }) : a.kind === 'dir' ? -1 : 1);
}

/**
 * A file of a reference as the film names it — `assets/ref/<id>/<rel>` — and what kind of clip it makes, checked to be in
 * the folder and a picture, video or sound. @param {string} root @param {string} id @param {string} rel
 */
export function refSource(root, id, rel) {
  const { real, rel: clean } = refPath(root, id, rel);
  if (!statSync(real).isFile()) throw new Error('这不是一个文件');
  const kind = refKind(real);
  if (kind !== 'video' && kind !== 'image' && kind !== 'audio') throw new Error('只有视频、图片和声音可以放进时间线');
  return { src: `${REF_DIR}/${id}/${clean}`, type: kind };
}

/** How many files (not folders) a reference holds at its top, for the panel (cheap: one level). @param {string} root @param {string} id */
export function refCount(root, id) {
  try { return readdirSync(refLink(root, id), { withFileTypes: true }).filter((e) => !e.name.startsWith('.') && !e.isDirectory()).length; } catch { return undefined; }
}

/**
 * The reference folders as the agent is told (its `status`): each one's id, name, what it is for, where it is in the
 * project and on this computer, and whether it is there. @param {string} root @param {string} home
 */
export function referenceLines(root, home) {
  return readReferences(root).map((r) => {
    const state = refState(root, r, home);
    return `- ${r.id} 「${r.name}」${r.note ? `：${r.note}` : ''} — ${REF_DIR}/${r.id}/（${state === 'ok' ? `只读，在 ${r.path}` : state === 'copies' ? '只有这个工程用到的文件（随 .motion 带来）' : '找不到了：请用户在素材页重新指定位置'}）`;
  });
}

/**
 * 总指挥 11-15 P2 #12: what is under assets/ref but is not one of the project's reference folders (motion.json
 * `references` does not have it) — a folder made there by hand, or a link put there — said to the agent with what to do.
 * Not registered by itself: a reference folder is one the person chose (a link to a folder of theirs is followed only
 * because they linked it here); and as it is, the film's history and a saved .motion leave out what is under assets/ref.
 * @param {string} root @returns {string[]}
 */
export function unregisteredRefLines(root) {
  const ids = new Set(readReferences(root).map((r) => r.id));
  /** @type {import('node:fs').Dirent[]} */
  let names = [];
  try { names = readdirSync(join(root, ...REF_DIR.split('/')), { withFileTypes: true }); } catch { return []; }
  return names.filter((d) => !d.name.startsWith('.') && !ids.has(d.name)).slice(0, 20).map((d) => {
    const at = `${REF_DIR}/${d.name}${d.isFile() ? '' : '/'}`;
    return d.isSymbolicLink()
      ? `! ${at} 是放进来的链接，但不是这个工程登记的引用文件夹（motion.json 的 references 里没有它）：预览、渲染和导出不会顺着它去读。要用那个文件夹的素材，请用户在阿杜导演素材页的「引用文件夹」里添加它，不要自己建链接或改 motion.json。`
      : `! ${at} 不是这个工程登记的引用文件夹（motion.json 的 references 里没有它）：assets/ref 下的东西不进历史版本、也不随 .motion 带走。工程自己的素材放到 assets/ 下别的目录（例如 assets/imported/）；要引用电脑上的文件夹，请用户在素材页「引用文件夹」里添加。`;
  });
}

/**
 * The reference folders' files the film's clips use, each where it really is —
 * what a saved .motion carries of them (总负责 第 4 条: only what is used; the project keeps naming them). A file a link
 * inside a folder leads out to, or a folder not there, is left out. Copies a .motion brought (the folder a real one in
 * the project) are the project's own files already, packed as they are. @param {string} root
 * @returns {Promise<{ rel: string, abs: string }[]>}
 */
export async function usedReferenceFiles(root) {
  const refs = readReferences(root);
  if (!refs.length) return [];
  /* the clips' files, read from composition.html (not the film's whole closure: that reaches the render engine, which
     the desktop's main process must not bundle — 阿杜-模板制作 11-13: its build failed on playwright) */
  const { readFilmFile } = await import('./film-doc.mjs');
  let read;
  try { read = readFilmFile(readFileSync(join(root, 'composition.html'), 'utf8')); } catch { return []; }
  const used = new Set((read.value?.tracks ?? []).flatMap((t) => t.clips.map((c) => String(c.src ?? '').split(/[?#]/)[0].replace(/^\.\//, ''))));
  /** @type {{ rel: string, abs: string }[]} */
  const out = [];
  for (const rel of used) {
    if (!isRefPath(rel)) continue;
    const [, , id, ...rest] = rel.split('/');
    if (!refs.some((r) => r.id === id) || !rest.length) continue;
    if (!lstatSync(refLink(root, id), { throwIfNoEntry: false })?.isSymbolicLink()) continue;
    try { const { real } = refPath(root, id, rest.join('/')); if (statSync(real).isFile()) out.push({ rel, abs: real }); } catch { /* not there, or out of its folder */ }
  }
  return out.sort((a, b) => a.rel.localeCompare(b.rel));
}

/**
 * A project opened from a .motion: each reference that came as copies (the files the film used) linked again to its
 * folder where that folder is here and is a place the person linked on this computer — the copies then go (they are the
 * folder's own files). Elsewhere the copies stay and the film plays from them; the person can point it at the folder.
 * @param {string} root @param {string} home @returns {string[]} the ids linked again
 */
export function relinkReferences(root, home) {
  /** @type {string[]} */
  const done = [];
  for (const ref of readReferences(root)) {
    /* W0169 (Windows 1.3.19 / 1.3.31, Mac alike): a reference none of whose files the film used is not packed into the
       .motion, so the project reopens with nothing at assets/ref/<id> and the folder showed as 「找不到了」 though it is
       right there; with nothing there at all (no link, no leftover folder) it is linked again like copies are. A link that
       leads nowhere or somewhere not allowed stays as it is (said missing). */
    const state = refState(root, ref, home);
    const nothing = state === 'missing' && !lstatSync(refLink(root, ref.id), { throwIfNoEntry: false });
    if (state !== 'copies' && !nothing) continue;
    try {
      const real = realpathSync.native(ref.path);
      if (!statSync(real).isDirectory() || !linkAllowedIn(real, home)) continue;
      linkTo(root, ref.id, real);
      done.push(ref.id);
    } catch { /* not here: its copies stay */ }
  }
  return done;
}

/**
 * 总负责 11-13 (模板制作 found `assets/ref/r1/../../…/别的文件夹/x.MOV` taken by edit add): what is wrong with a clip's file
 * as an edit names it — null when, followed to where it really is, it is in the project or in one of its reference
 * folders (one the person linked on this computer); a web address is not a file here. The render, export, proxies and
 * file server read files by the same rule already (media-links.mjs readableLink, host.mjs): a file outside is never read.
 * @param {string} root @param {string} src @returns {string | null}
 */
export function sourceProblem(root, src) {
  const s = String(src ?? '').split(/[?#]/)[0];
  if (!s.trim()) return 'src is a file of the project';
  // 总指挥 11-21: what is wrong and how the file gets into the project (this route's words, guidance/)
  if (/^file:/i.test(s)) return guidanceText().clipFileAddress(String(src));
  // 先认绝对路径：Windows 盘符（H:\…、H:/…）也符合下一行网址协议的写法，放在后面会被当成网址放过
  if (isAbsolute(s) || /^[a-z]:[\\/]/i.test(s)) return guidanceText().clipAbsolute(String(src));
  if (/^[a-z][a-z0-9+.-]*:/i.test(s)) return null;
  let decoded = s;
  try { decoded = decodeURIComponent(s); } catch { /* as written */ }
  const rootReal = realpathSync.native(root);
  const wanted = resolve(rootReal, decoded);
  let probe = wanted;
  while (!existsSync(probe) && dirname(probe) !== probe) probe = dirname(probe);
  let real;
  try { real = join(realpathSync.native(probe), relative(probe, wanted)); } catch { return `${src}: not readable`; }
  if (within(rootReal, real)) return null;
  for (const ref of readReferences(rootReal)) {
    let base;
    try { base = realpathSync.native(refLink(rootReal, ref.id)); } catch { continue; }
    if (within(base, real) && linkAllowed(base)) return null;
  }
  return guidanceText().clipOutside(String(src), real);
}
