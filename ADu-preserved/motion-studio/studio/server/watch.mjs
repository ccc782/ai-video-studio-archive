// @ts-check
/**
 * What changes in a project folder while someone watches it: composition.html (`film`, with its new revision) or any other
 * file (`files`: a page, a picture, a sound). One watcher per open project, shared by every page showing it, closed when
 * the last one leaves. Studio's own folders and the usual build and dependency folders are not watched.
 */
import { existsSync, readdirSync, statSync, watch } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { readProjectFilm, waitForFilmEdits } from './film.mjs';
import { FILM_FILE } from '../../src/film-doc.mjs';
import { changedFileVersions } from './adudir-file-versions.mjs';

/* a dot folder is a tool's (Studio's own .film, .git…), and what builds and packages make is not the film */
const IGNORED = /^(\.[^/\\]+|node_modules|dist|build)([/\\]|$)/;
/** How long changes are gathered before one event: an agent writes a file in several chunks, and often several files. */
/** Upstream 0.3.1: a native watcher can miss an edit or a replacement of the film: its file's metadata is looked at this often. */
const PRESENCE_MS = 1000;
const SETTLE_MS = 120;
/** How recent a folder's own time, or a file's in it, must be for a note naming only the folder to be a change. */
const FOLDER_FRESH_MS = 5000;

/**
 * A note that names a folder whose entries and files are as they were: only the metadata of something in it changed
 * (adudir-83 11-09, 38's P0 run: a file in it hard-linked elsewhere, as `compare --mark` and the code mode's baseline
 * do for media; a backup tool's flags). macOS names the files themselves when they are written, made, moved or deleted,
 * and a folder's own time moves when its entries change: a folder, and the folder holding it, older than a few seconds
 * with no file in it newer is no change (a folder moved in whole keeps its own old times, but the one it lands in does
 * not). @param {string} root @param {string} rel @param {number} now
 */
export function metadataOnly(root, rel, now = Date.now()) {
  try {
    const dir = join(root, rel), st = statSync(dir);
    if (!st.isDirectory() || now - st.mtimeMs < FOLDER_FRESH_MS || now - statSync(join(dir, '..')).mtimeMs < FOLDER_FRESH_MS) return false;
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (!e.isFile()) continue;
      if (now - statSync(join(dir, e.name)).mtimeMs < FOLDER_FRESH_MS) return false;
    }
    return true;
  } catch { return false; }
}

/* Studio's own half-written files (a file written whole through a random-named sibling, atomic.mjs; an import
   streaming in, files.mjs): only the result is a change.
   测试窗口 11-20 (a 1601-file folder brought in showed as 「改了 448 个工程文件」, each one a path under
   assets/pages/.many.73514.importing/): a folder is copied in under a name of its own (files.mjs bringIn:
   `.<name>.<pid>.importing`) and renamed when whole — it, and everything in it meanwhile, is as little a change. */
export const WRITING = /(^|[/\\])([^/\\]+\.[0-9a-f-]{8,}\.tmp|\.adudir-undo-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.tmp|\.\d+\.\d+\.importing)$|(^|[/\\])\.[^/\\]+\.\d+\.importing([/\\]|$)/;

/**
 * `files`: `paths` are the files that changed (folder relative), or none when the system could not say.
 * `ask` / `asked`: a question about spending for the person, and that it was answered; `notice`: something the person
 * is told, such as a provider with no balance left (get.mjs).
 * `history-progress`: how far a version history action is (history.mjs), `op` the action ('commit', 'checkout'…).
 * @typedef {{ type: 'film', rev: string } | { type: 'files', paths?: string[], versions?: Record<string,string|null> } | { type: 'history' } | { type: 'export', job: object }
 *   | { type: 'history-progress', op: string, phase: string, done: number, total: number }
 *   | { type: 'intake-audit', paths: string[], findings: unknown[] }
 *   | { type: 'ask', ask: object } | { type: 'asked', id: string } | { type: 'notice', notice: object }} FolderEvent
 */

/**
 * Watch `root`; `send` gets each change once it settles. Returns `close`.
 * @param {string} root @param {(event: FolderEvent) => void} send
 * @param {{native?:boolean, watch?: typeof watchTree}} [options] `watch`: a stand-in for the native watcher (tests)
 */
// ADuDir: the one editor-only appearance sidecar participates in updates; caches, keys and other dot files do not.
export function watchFolder(root, send, { native = undefined, watch: watchFiles = watchTree } = {}) {
  const nativeTree=native??(process.platform==='darwin'||process.platform==='win32');
  /** @type {Set<'film' | 'files'>} */
  const pending = new Set();
  /** @type {Set<string> | null} null: some change could not say which file */
  let paths = new Set();
  let timer = /** @type {NodeJS.Timeout | null} */ (null);
  let lastRev = '';
  let closed = false, checking = false;
  /* upstream 0.3.1: the film file's identity (device, inode, size, times), polled beside the native watcher (which
     still does the immediate updates and the media): a write it did not report is read on the next tick */
  const filmFile = join(root, FILM_FILE);
  const stamp = () => {
    try {
      const stat = statSync(filmFile, { bigint: true, throwIfNoEntry: false });
      return stat?.isFile() ? `${stat.dev}:${stat.ino}:${stat.size}:${stat.mtimeNs}:${stat.ctimeNs}` : null;
    } catch { return null; }
  };
  const initialStamp = stamp();
  let checkedStamp = initialStamp;
  /* the film as it was when the watch began: not if it changed while being read (that change is then sent) */
  readProjectFilm(root).then((f) => { if (!closed && !checking && !lastRev && initialStamp && stamp() === initialStamp) lastRev = f.rev; }, () => { checkedStamp = null; });

  const flush = async () => {
    timer = null;
    checking = true;
    try {
    const kinds = [...pending];
    const changed = paths;
    pending.clear();
    paths = new Set();
    if (kinds.includes('film')) {
      const before = stamp();
      const { rev } = await readProjectFilm(root).catch(() => ({ rev: '' }));
      /* a failed read, or a write during it, is looked at again on the next tick */
      checkedStamp = rev ? before : null;
      /* the same text written again (an editor's save, Studio's own write echoed back) is no change */
      if (!closed && rev && rev !== lastRev) { lastRev = rev; send({ type: 'film', rev }); }
    }
    // ADuDir: do not fingerprint the middle of our local multi-file transaction.
    if (kinds.includes('files')) {
      await waitForFilmEdits(root);
      const versions = changed ? await changedFileVersions(root, [...changed]) : undefined;
      if (!closed) send(changed ? { type: 'files', paths: [...changed], versions } : { type: 'files' });
    }
    } catch { checkedStamp = null; }
    finally {
      checking = false;
      if (!closed && pending.size && !timer) timer = setTimeout(flush, SETTLE_MS);
    }
  };

  const close = watchFiles(root, (name) => {
    if (!name) { pending.add('files'); pending.add('film'); paths = null; }
    else {
      const rel = name === '.adudir-motion'&&!nativeTree ? '.adudir-motion/subtitles.json' : name;
      if ((IGNORED.test(rel) && rel !== '.adudir-motion/subtitles.json') || WRITING.test(rel)) return;
      if (rel !== FILM_FILE && metadataOnly(root, rel)) return;
      if (rel === FILM_FILE) pending.add('film');
      else { pending.add('files'); paths?.add(rel); }
    }
    if (!timer && !checking) timer = setTimeout(flush, SETTLE_MS);
  }, nativeTree);
  const presence = setInterval(() => {
    if (closed || checking) return;
    if (stamp() !== checkedStamp) { pending.add('film'); if (!timer) timer = setTimeout(flush, SETTLE_MS); }
  }, PRESENCE_MS);
  presence.unref();
  return () => { closed = true; clearInterval(presence); if (timer) clearTimeout(timer); close(); };
}

/**
 * Every change under `root`, as a folder-relative name (null: something changed, the system could not say what).
 * macOS and Windows watch a tree natively. Elsewhere Node's recursive watch follows each file's inode, so a file
 * replaced by a rename (composition.html written by a rename, most editors' saves) goes unseen after the first time: there each
 * folder is watched on its own, which names whatever lands in it, and a new folder is taken in as it appears.
 * @param {string} root @param {(name: string | null) => void} onChange @param {boolean} [native] @returns {() => void} close
 */
export function watchTree(root, onChange, native = process.platform === 'darwin' || process.platform === 'win32') {
  const rootName = basename(resolve(root));
  const identity = () => { try { return statSync(root, { bigint: true }); } catch { return null; } };
  const originalRoot = identity();
  let sameNamedChildKnown = existsSync(join(root, rootName));
  const emit = (/** @type {string | null} */ name) => {
    if (name === rootName) {
      const currentRoot = identity();
      if (!originalRoot || !currentRoot?.isDirectory() || currentRoot.dev !== originalRoot.dev || currentRoot.ino !== originalRoot.ino) {
        onChange(null); // The watched directory moved or was replaced: reread without inventing a child path.
        return;
      }
      const present = existsSync(join(root, rootName)), known = sameNamedChildKnown;
      sameNamedChildKnown = present;
      // Some platforms name the directory itself for chmod. A real same-named child, including its deletion, still counts.
      if (!present && !known) return;
    }
    onChange(name);
  };
  if (native) {
    /* a folder that is not there (any more) is not watched: nothing comes of it */
    let watcher;
    try { watcher = watch(root, { recursive: true }, (_event, name) => emit(name ? String(name).split('\\').join('/') : null)); }
    catch { return () => {}; }
    watcher.on('error', () => {});
    return () => watcher.close();
  }
  /** @type {Map<string, import('node:fs').FSWatcher>} folder-relative folder ('' for the root) → its watcher */
  const folders = new Map();
  const add = (/** @type {string} */ rel) => {
    if (folders.has(rel) || (rel && IGNORED.test(rel) && rel !== '.adudir-motion')) return; // ADuDir: only .film's immediate entries.
    let watcher;
    try {
      watcher = watch(rel ? join(root, rel) : root, (_event, name) => {
        if (!name) { emit(null); return; }
        const path = rel ? `${rel}/${name}` : String(name);
        emit(path);
        /* a folder that just appeared (or moved in) is watched too, with what is already in it */
        try { if (readdirSync(join(root, path))) { add(path); addBelow(path); } } catch { /* a file, or gone */ }
      });
    } catch { return; }
    watcher.on('error', () => { watcher.close(); folders.delete(rel); });
    folders.set(rel, watcher);
  };
  const addBelow = (/** @type {string} */ rel) => {
    if(rel&&IGNORED.test(rel))return; // ADuDir: never traverse private caches or ignored dependency/build trees.
    let entries;
    try { entries = readdirSync(rel ? join(root, rel) : root, { withFileTypes: true }); } catch { return; }
    for (const e of entries) if (e.isDirectory()) { const sub = rel ? `${rel}/${e.name}` : e.name; add(sub); addBelow(sub); }
  };
  add('');
  addBelow('');
  return () => { for (const w of folders.values()) w.close(); folders.clear(); };
}

/**
 * Every project someone is watching, and who: `subscribe` starts the folder's watcher with its first listener and stops
 * it with its last.
 */
export function createWatchers() {
  /** @type {Map<string, { close: () => void, listeners: Set<(e: FolderEvent) => void> }>} */
  const byRoot = new Map();
  return {
    /** @param {string} root @param {(e: FolderEvent) => void} listener */
    subscribe(root, listener) {
      let entry = byRoot.get(root);
      if (!entry) {
        const listeners = new Set();
        entry = { listeners, close: watchFolder(root, (e) => { for (const fn of listeners) fn(e); }) };
        byRoot.set(root, entry);
      }
      entry.listeners.add(listener);
      return () => {
        const current = byRoot.get(root);
        if (!current) return;
        current.listeners.delete(listener);
        if (!current.listeners.size) { current.close(); byRoot.delete(root); }
      };
    },
    /** The projects someone is watching now. */
    roots: () => [...byRoot.keys()],
    /** Tell everyone watching `root` something the folder itself does not say (a new version in its history). */
    emit(/** @type {string} */ root, /** @type {FolderEvent} */ event) { for (const fn of byRoot.get(root)?.listeners ?? []) fn(event); },
    closeAll() { for (const entry of byRoot.values()) entry.close(); byRoot.clear(); },
  };
}
