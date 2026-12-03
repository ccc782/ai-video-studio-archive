// @ts-check
/**
 * The git this engine runs (Windows W0062, 11-16: 「记录当前版本」 said 「version history needs git, which is not
 * installed on this computer」 in the installed app — neither it nor its toolchain carries git; the development machines
 * had Git installed).
 *
 * In order: the app's own (ADUDIR_GIT: its full path, set as the engine starts, the Windows toolchain's MinGit), else
 * the first `git` on the PATH. On a Mac, /usr/bin/git is a stand-in until the command line developer tools are
 * installed: run then, it fails and macOS opens its 「install the command line developer tools」 window, each time — at
 * every engine start (the code's identity) and every version 阿杜 records. Without those tools (`xcode-select -p` says no
 * folder, or one without usr/bin/git) it is never run: there is no git. null: none; whoever needs it says so, in Chinese.
 */
import { spawnSync } from 'node:child_process';
import { realpathSync, statSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';

/** What the person is told when a version needs git and there is none: what brings it back, on their computer
 * (Windows W0062: the app carries its own git there, so it is the app that is missing a part). */
export const noGitMessage = (/** @type {NodeJS.Platform} */ platform = process.platform) => `版本记录暂时用不了：这台电脑上没有可用的 git 组件（${
  platform === 'darwin' ? 'Mac 上安装「命令行开发者工具」后即可使用' : platform === 'win32' ? '请重新安装阿杜导演' : '装上 git 后即可使用'}），其它功能照常。`;
export const NO_GIT = noGitMessage();

const isFile = (/** @type {string} */ file) => { try { return statSync(file).isFile(); } catch { return false; } };

/** The first `git` on `path` (Windows: git.exe, git.cmd), or null. */
function onPath(/** @type {string} */ path, /** @type {NodeJS.Platform} */ platform) {
  const names = platform === 'win32' ? ['git.exe', 'git.cmd', 'git.bat'] : ['git'];
  /* Windows W0062: the platform's own separator, not this computer's (a Mac's PATH read on Windows, or the other way) */
  for (const dir of path.split(platform === 'win32' ? ';' : ':')) {
    if (!dir || !isAbsolute(dir)) continue;
    for (const name of names) if (isFile(join(dir, name))) return join(dir, name);
  }
  return null;
}

/** On a Mac, whether /usr/bin/git (the stand-in) would run a real git: the developer folder it uses has one. */
export function macDeveloperGit(/** @type {NodeJS.ProcessEnv} */ env = process.env, select = () => spawnSync('/usr/bin/xcode-select', ['-p'], { encoding: 'utf8', timeout: 5000 })) {
  let dir = env.DEVELOPER_DIR;
  if (!dir) { const r = select(); if (r.status !== 0) return false; dir = String(r.stdout ?? '').trim(); }
  return Boolean(dir) && isFile(join(dir, 'usr', 'bin', 'git'));
}

/** @type {Map<string, string | null>} */
const known = new Map();

/**
 * The git to run (a full path), or null when this computer has none usable.
 * @param {NodeJS.ProcessEnv} [env] @param {NodeJS.Platform} [platform]
 * @param {{ developerGit?: () => boolean }} [check] (tests)
 */
export function gitProgram(env = process.env, platform = process.platform, check = {}) {
  const key = `${platform}\0${env.ADUDIR_GIT ?? ''}\0${env.PATH ?? env.Path ?? ''}\0${env.DEVELOPER_DIR ?? ''}`;
  if (known.has(key)) return /** @type {string | null} */ (known.get(key));
  let program = null;
  const own = env.ADUDIR_GIT;
  if (own && isAbsolute(own) && isFile(own)) program = own;
  else {
    const found = onPath(env.PATH ?? env.Path ?? '', platform);
    let real = found;
    try { real = found && realpathSync(found); } catch { /* as found */ }
    const standIn = platform === 'darwin' && (found === '/usr/bin/git' || real === '/usr/bin/git');
    program = found && (!standIn || (check.developerGit ?? (() => macDeveloperGit(env)))()) ? found : null;
  }
  known.set(key, program);
  return program;
}

/** Whether a git can be run here (never runs the Mac stand-in to find out). */
export const hasGit = (/** @type {NodeJS.ProcessEnv} */ env = process.env) => gitProgram(env) !== null;

