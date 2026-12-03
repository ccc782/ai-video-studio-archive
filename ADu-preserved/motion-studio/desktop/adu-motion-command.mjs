/**
 * The `adu-motion` command the chat's agents run: this app's copy of the package, so the Studio it finds is the one in
 * the window, at the version the window runs. A small script in the app's data folder, put first on the agents' PATH;
 * it runs the package's CLI with the app's own Node (Electron as Node). Reads no Electron module.
 *
 * ADUDIR_MOTION_NO_UPDATE_CHECK: the CLI's upstream "a newer version is on npm" notice is not for this copy. The
 * app updates itself, and with it this command and the window's Studio: there is nothing for an agent to run.
 *
 * What the command alone needs from the app is set in it, not given to the agent: the app's ffmpeg first on its PATH
 * (`ffmpeg`) and the headless browser it draws pages in (`env`, PLAYWRIGHT_BROWSERS_PATH). The agent's own commands run
 * with the person's ffmpeg and their own browsers, as in their terminal.
 */
import { chmodSync, mkdirSync, writeFileSync, renameSync, rmSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, isAbsolute, join } from 'node:path';
import { nodeBinary } from './node-runtime.mjs';


/** The package's CLI. */
export function motionCli() {
  // ADuDir: use this fork's CLI, never a separately installed upstream package.
  return fileURLToPath(new URL('../bin/adu-motion.mjs', import.meta.url));
}

const sq = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;

/**
 * What belongs to the profile the command was written for: its data folder, its engine, its 内测资格 file, where it
 * exports, where it keeps its key. 总指挥 11-15 (教程录屏: an isolated instance's `adu-motion open` landed in the person's
 * desktop app): a caller that names a profile of its own (ADUDIR_APP_DATA_DIR or ADUDIR_MOTION_HOME set) runs in it, and
 * none of these are the app's then; what it did not set is found from its data folder the way the app lays it out (the
 * key file too, never the person's). The rest (the browser, ffmpeg, no update notice) are the app's either way.
 */
export const PROFILE_VARS = Object.freeze(['ADUDIR_APP_DATA_DIR', 'ADUDIR_MOTION_HOME', 'ADUDIR_BETA_DIR', 'ADUDIR_BETA_GATE', 'ADUDIR_MOTION_EXPORTS', 'ADUDIR_MOTIONGIT_KEY_FILE']);
const DATA = 'ADUDIR_APP_DATA_DIR';
const HOME = 'ADUDIR_MOTION_HOME';
/* 总指挥 11-16: the person's own profile only: a command that makes or writes a project puts it in the desktop app's
   project list (src/adudir-desktop-recent.mjs); a caller with a profile of its own (an isolated instance) never does */
const RECENT = 'ADUDIR_REGISTER_RECENT';
/* 总指挥 11-16 (用户：「必须有内测验证码才能使用所有功能」): the 内测 gate a packaged app writes into its command stays on
   for a caller with a profile of its own too, whatever that caller set: naming a data folder must not switch it off. A
   development app writes no gate, so its isolated instances (and the repository's CLI) are not stopped. */
const GATE = 'ADUDIR_BETA_GATE';

/** env as the profile's (only when it names the data folder) and the rest; for each profile variable inside the data
 * folder, where it sits there ('' the folder itself, '/a/b' or '\a\b' inside it). */
function profileOf(env, sep) {
  const data = env[DATA];
  if (!data) return { profile: [], fixed: Object.entries(env), within: [] };
  const profile = Object.entries(env).filter(([k]) => PROFILE_VARS.includes(k));
  const within = profile.filter(([k]) => k !== DATA)
    .map(([k, v]) => [k, v === data ? '' : v.startsWith(data + sep) ? v.slice(data.length) : null]).filter(([, rel]) => rel !== null);
  return { profile, fixed: Object.entries(env).filter(([k]) => !PROFILE_VARS.includes(k)), within };
}

/** A piece of a double-quoted sh word, taken literally. */
const dq = (s) => String(s).replace(/["$`\\]/g, (c) => `\\${c}`);

/** The script's text: Electron as Node, running the CLI with whatever it was given, with the app's ffmpeg and `env`. */
export function commandScript(node, cli, { ffmpeg = null, env = {} } = {}) {
  const { profile, fixed, within } = profileOf(env, '/');
  const set = [...fixed.map(([k, v]) => `${k}=${sq(v)}`), ...(ffmpeg ? [`PATH=${sq(ffmpeg)}:"$PATH"`] : [])];
  const lines = [];
  if (profile.length) {
    const home = within.find(([k]) => k === HOME)?.[1], gate = profile.find(([k]) => k === GATE)?.[1];
    lines.push(`if [ -z "\${${DATA}:-}" ] && [ -z "\${${HOME}:-}" ]; then`, `  ${profile.map(([k, v]) => `${k}=${sq(v)}`).join('; ')}; ${RECENT}=1`,
      'else', "  # the caller's own profile (an isolated instance): nothing of this app's", `  ${RECENT}=`,
      ...(gate === undefined ? [] : [`  ${GATE}=${sq(gate)}`]),
      `  [ -n "\${${DATA}:-}" ] || ${DATA}="\${${HOME}%"${dq(home ?? '')}"}"`,
      ...within.map(([k, rel]) => `  [ -n "\${${k}:-}" ] || ${k}="\$${DATA}${dq(rel)}"`), 'fi', `export ${[...profile.map(([k]) => k), RECENT].join(' ')}`);
  }
  return `#!/bin/sh\n# ADu Director's own motion command (written by the app; changes are lost)\n${lines.map((l) => `${l}\n`).join('')}${set.map((s) => `${s} `).join('')}ELECTRON_RUN_AS_NODE=1 ADUDIR_MOTION_NO_UPDATE_CHECK=1 exec ${sq(node)} ${sq(cli)} "$@"\n`;
}

/**
 * A literal piece of a .cmd: a value inside `set "K=V"` or a quoted path on its command line. There cmd.exe takes
 * & | < > ^ ( ) literally; only % is expanded, so it is doubled (OpenFilm #430: an install path or a user folder with a %
 * was written wrong, silently). What the script expands on purpose (%PATH%, %ADUDIR_APP_DATA_DIR%, the
 * %ADUDIR_MOTION_HOME:…=% substitution) is written around these pieces, never through them.
 */
const pc = (s) => String(s).replace(/%/g, '%%');

/** A .cmd's lines after this in UTF-8; UTF8_END restores the caller's code page and exits with the command's status. */
export const UTF8_BEGIN = 'for /f "tokens=*" %%a in (\'chcp\') do for %%b in (%%a) do set "ADU_CMD_CP=%%~nb"\r\nchcp 65001 >nul\r\n';
export const UTF8_END = 'set "ADU_CMD_RC=%ERRORLEVEL%"\r\nif defined ADU_CMD_CP chcp %ADU_CMD_CP% >nul\r\nexit /b %ADU_CMD_RC%\r\n';

/** The same for Windows: a `.cmd` (what a command line there finds as `adu-motion`). */
export function commandScriptWindows(node, cli, { ffmpeg = null, env = {} } = {}) {
  const { profile, fixed, within } = profileOf(env, '\\');
  const set = [...fixed.map(([k, v]) => `set "${k}=${pc(v)}"\r\n`), ...(ffmpeg ? [`set "PATH=${pc(ffmpeg)};%PATH%"\r\n`] : [])];
  const lines = [];
  if (profile.length) {
    // the caller's own profile, as the sh script does; labels, not a ( … ) block: a path may hold a parenthesis
    const home = within.find(([k]) => k === HOME)?.[1], gate = profile.find(([k]) => k === GATE)?.[1];
    lines.push(`if defined ${DATA} goto adu_profile_own`, `if defined ${HOME} goto adu_profile_own`, ...profile.map(([k, v]) => `set "${k}=${pc(v)}"`), `set "${RECENT}=1"`,
      'goto adu_profile_done', ':adu_profile_own', `set "${RECENT}="`, ...(gate === undefined ? [] : [`set "${GATE}=${pc(gate)}"`]),
      home ? `if not defined ${DATA} set "${DATA}=%${HOME}:${home}=%"` : `if not defined ${DATA} set "${DATA}=%${HOME}%"`,
      ...within.map(([k, rel]) => `if not defined ${k} set "${k}=%${DATA}%${pc(rel)}"`), ':adu_profile_done');
  }
  // Windows-adapt 11-15: cmd.exe reads a batch file in the console's code page (GBK on Chinese Windows): the UTF-8 paths
  // (C:\\Users\\张三\\…) after chcp 65001, the caller's code page back at the end
  return `@echo off\r\nrem ADu Director's own motion command (written by the app; changes are lost)\r\nsetlocal\r\n${UTF8_BEGIN}${lines.map((l) => `${l}\r\n`).join('')}${set.join('')}set ELECTRON_RUN_AS_NODE=1\r\nset ADUDIR_MOTION_NO_UPDATE_CHECK=1\r\n"${pc(node)}" "${pc(cli)}" %*\r\n${UTF8_END}`;
}

/** What a command may carry for the account it spends with: the path of its profile's own MotionGit key file, never a key. */
export const CREDENTIAL_PATHS = Object.freeze(['ADUDIR_MOTIONGIT_KEY_FILE']);

/**
 * Write the commands into `<dir>/bin` and answer that folder, for PATH. `ffmpeg`: the app's ffmpeg folder, first on the
 * commands' PATH; `env`: what else they run with.
 *   adu-motion        an assistant's (in the app, or 阿杜接活 outside it), with `credentialEnv`: where this profile keeps
 *                     its MotionGit key, so a test profile's paid get spends with its own key, never the person's
 *                     (c5 / adudir-83 11-09)
 *   adu-motion-deep  the same without any of it: the deep production tool service's (C16 AD-18: not even the path to a
 *                     key there; its paid gets run in the main process)
 */
export function installMotionCommand(dir, { node = nodeBinary(), platform = process.platform, ffmpeg = null, env = {}, credentialEnv = {} } = {}) {
  if (env.ADUDIR_STUDIO_KEY) throw new Error('Native Studio credentials belong in child env, not a shim');
  for (const [name, value] of Object.entries({ ...env, ...credentialEnv })) {
    if (CREDENTIAL_PATHS.includes(name) && !(name in credentialEnv)) throw new Error(`${name} goes in credentialEnv (the assistant's command only), not env`);
  }
  for (const [name, value] of Object.entries(credentialEnv)) {
    if (!CREDENTIAL_PATHS.includes(name)) throw new Error(`credentialEnv takes ${CREDENTIAL_PATHS.join(', ')} only, not ${name}`);
    if (typeof value !== 'string' || !isAbsolute(value) || /(?:^|[\\/])mgk?_[A-Za-z0-9_-]{8,}/.test(value)) throw new Error(`${name} is the full path of a key file, never a key`);
  }
  const bin = join(dir, 'bin');
  mkdirSync(bin, { recursive: true, mode: 0o700 });
  const suffix = platform === 'win32' ? '.cmd' : '';
  const write = (/** @type {Record<string, string>} */ vars) => (platform === 'win32' ? commandScriptWindows(node, motionCli(), { ffmpeg, env: vars }) : commandScript(node, motionCli(), { ffmpeg, env: vars }));
  const scripts = { 'adu-motion': write({ ...env, ...credentialEnv }), 'adu-motion-deep': write(env) };
  // Retire only the obsolete shim inside this app-owned command directory; never follow its target.
  for (const name of ['openfilm', 'openfilm.cmd']) rmSync(join(bin, name), { force: true });
  for (const [name, script] of Object.entries(scripts)) {
    const temporary = join(bin, '.adudir-motion-' + randomUUID());
    try {
      writeFileSync(temporary, script, { mode: 0o700, flag: 'wx' });
      chmodSync(temporary, 0o700);
      // Replace the product command atomically; a tampered symlink cannot redirect this write.
      renameSync(temporary, join(bin, name + suffix));
    } finally { rmSync(temporary, { force: true }); }
  }
  return bin;
}
