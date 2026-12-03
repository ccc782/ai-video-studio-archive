// @ts-check
/**
 * 总指挥 11-16 (「最新的工程为什么在阿杜导演的列表没有显示」): a project an assistant made or wrote with `adu-motion` on
 * the command line was never in the desktop app's project list (the home page's recent list,
 * electron/motion-editor/motion-recent.ts). Now a command that makes or writes a project asks for it to be there.
 *
 * Only the app writes its list (recent.json): this drops a small request in <its data folder>/motion-editor/recent-inbox/,
 * which the app takes in the next time it reads the list, so a command and the app never write the same file at once.
 *
 * Who asks, and for what (总指挥 11-16, after 阿杜-主线集成: test projects must never reach the person's list):
 * - only the person's own profile: the `adu-motion` the app writes says so with ADUDIR_REGISTER_RECENT=1 in its own branch
 *   (desktop/adu-motion-command.mjs) and clears it for a caller with a profile of its own (an isolated instance). Run any
 *   other way (node bin/adu-motion.mjs, a test), nothing is asked;
 * - never for a command run as a test (`adu-motion queue run` without another priority, an evaluation instance);
 * - never for a project in a temporary or test place: the system's temporary folders, or a folder named tmp, temp,
 *   scratchpad, worktrees or replay-qa on its way (where windows keep their test films) — but Codex's own place for the
 *   person's work, ~/.codex/worktrees, is not one for its word worktrees (问题处理 11-17, B261117-08 #3), unless what is
 *   in it is the app's own source (a repository named adudir: development checkouts stay out).
 * Never fails the command: a request that cannot be written is said on stderr.
 */
import { existsSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';

export const REGISTER_FLAG = 'ADUDIR_REGISTER_RECENT';
/** where the app takes requests in from (motion-recent.ts reads the same folder) */
export const INBOX = join('motion-editor', 'recent-inbox');

const canonical = (/** @type {string} */ p) => { try { return realpathSync(p); } catch { return resolve(p); } };
const inside = (/** @type {string} */ parent, /** @type {string} */ child) => { const r = relative(parent, child); return r === '' || (!!r && !r.startsWith('..') && !isAbsolute(r)); };

/** A folder on the way that marks a temporary or test place (compared without case). */
const TEST_FOLDERS = new Set(['tmp', 'temp', 'scratchpad', 'worktrees', 'replay-qa']);

const testWord = (/** @type {string} */ part) => TEST_FOLDERS.has(part.toLowerCase());
/** The app's own source repository (package.json named so): a development checkout, wherever it is. */
const APP_SOURCE = 'adudir';
/** repository root → whether it is the app's own source (read once per root while this process runs) */
const appSourceRoots = new Map();
/**
 * Whether `folder` is inside a git repository of the app's own source: every repository root on its way up (a folder
 * holding .git), up to `stop`, is looked at — a project in a repository nested in a checkout counts as in it.
 * @param {string} folder @param {string} [stop]
 */
export function inAppSource(folder, stop) {
  for (let dir = folder, depth = 0; depth < 64; depth++) {
    if (existsSync(join(dir, '.git'))) {
      if (!appSourceRoots.has(dir)) {
        let name = null;
        try { name = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))?.name; } catch { /* no package: not the app's */ }
        appSourceRoots.set(dir, name === APP_SOURCE);
      }
      if (appSourceRoots.get(dir)) return true;
    }
    if (stop && dir === stop) return false;
    const up = dirname(dir);
    if (up === dir) return false;
    dir = up;
  }
  return false;
}

/** Codex's place for the person's work (its desktop app works in a git worktree there), canonical; null without a home. */
const codexWorktrees = (/** @type {NodeJS.ProcessEnv} */ env) => {
  const home = env.HOME || env.USERPROFILE || homedir();
  return home && isAbsolute(home) ? canonical(join(home, '.codex', 'worktrees')) : null;
};

/**
 * Whether `folder` is in a temporary or test place, where no project of the person's is kept.
 * `isAppSource`: the app-source check (inAppSource), given for a test.
 * @param {string} folder @param {NodeJS.ProcessEnv} [env] @param {(folder: string, stop?: string) => boolean} [isAppSource]
 */
export function inTestPlace(folder, env = process.env, isAppSource = inAppSource) {
  const roots = ['/tmp', '/private/tmp', '/var/folders', '/private/var/folders', tmpdir(), env.TEMP, env.TMP, env.TMPDIR]
    .filter((p) => typeof p === 'string' && isAbsolute(p)).flatMap((p) => [resolve(/** @type {string} */ (p)), canonical(/** @type {string} */ (p))]);
  if (roots.some((root) => inside(root, folder))) return true;
  if (!folder.split(/[\\/]/).some(testWord)) return false;
  /* 问题处理 11-17 (B261117-08 #3, 用户：「其他agent做一半的视频，导入会没有显示」): Codex keeps the person's work in
     ~/.codex/worktrees/<task>/<repo>/…; there the word worktrees is its place, not a test's. Below it, a test word on the way
     is still one, and the app's own source (our development checkouts there) stays out. */
  const codex = codexWorktrees(env);
  if (!codex || folder === codex || !inside(codex, folder)) return true;
  const below = relative(codex, folder).split(/[\\/]/), above = codex.split(/[\\/]/).slice(0, -1); // above: the home, .codex
  return below.some(testWord) || above.some(testWord) || isAppSource(folder, codex);
}

/** A command run as a test: `adu-motion queue run` (test unless told otherwise), an evaluation or smoke instance. */
export const runAsTest = (env = process.env) => env.ADUDIR_QUEUE_PRIORITY === 'test' || env.ADUDIR_PURPOSE === 'eval' || env.ADUDIR_PURPOSE === 'smoke';

/** The app's request folder this command may ask in, or null when it is not the person's own profile. */
export function desktopRecentInbox(env = process.env) {
  if (env[REGISTER_FLAG] !== '1') return null;
  const data = env.ADUDIR_APP_DATA_DIR;
  if (!data || !isAbsolute(data)) return null;
  return join(data, INBOX);
}

/** The name the app shows for a project folder: its motion.json's project name, else the folder's name. */
function projectName(/** @type {string} */ root) {
  try {
    const name = JSON.parse(readFileSync(join(root, 'motion.json'), 'utf8'))?.project?.name;
    if (typeof name === 'string' && name.trim()) return name.trim().slice(0, 200);
  } catch { /* no manifest: the folder's name */ }
  return basename(root);
}

/**
 * Ask the desktop app to put `root` (a project folder: composition.html in it) first in its project list. Returns what it
 * did: 'requested', or why not ('not-profile', 'test-run', 'not-project', 'test-place', 'app-workspace', 'failed').
 * @param {string} root @param {{ env?: NodeJS.ProcessEnv, now?: number, warn?: (line: string) => void }} [options]
 */
export function registerDesktopRecent(root, { env = process.env, now = Date.now(), warn = (line) => console.error(line) } = {}) {
  const inbox = desktopRecentInbox(env);
  if (!inbox) return 'not-profile';
  if (runAsTest(env)) return 'test-run';
  let folder;
  try { folder = canonical(root); if (!statSync(folder).isDirectory() || !existsSync(join(folder, 'composition.html'))) return 'not-project'; }
  catch { return 'not-project'; }
  if (inTestPlace(folder, env)) return 'test-place';
  // the app's own workspaces (unsaved projects, copies of opened .motion files) are on its list already, as themselves
  if (inside(canonical(/** @type {string} */ (env.ADUDIR_APP_DATA_DIR)), folder)) return 'app-workspace';
  const request = join(inbox, `${now}-${randomUUID()}.json`), temporary = `${request}.tmp`;
  try {
    mkdirSync(inbox, { recursive: true });
    writeFileSync(temporary, JSON.stringify({ file: folder, name: projectName(folder), openedAt: now }), { flag: 'wx' });
    renameSync(temporary, request);
    return 'requested';
  } catch (error) {
    warn(`adu-motion: 没有登记到阿杜导演的工程列表：${/** @type {Error} */ (error).message}`);
    return 'failed';
  } finally { rmSync(temporary, { force: true }); }
}
