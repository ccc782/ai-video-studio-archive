// @ts-check
/**
 * Windows-adapt 11-17 (RC1, W0061): no console window for any program this process starts. The app and the engine run
 * without a console of their own (a GUI app; a child started `detached`, which on Windows is DETACHED_PROCESS), so each
 * console program they start (node.exe for a render worker, chrome-headless-shell, ffmpeg, ffprobe, git, cmd …) was given
 * a new console, and on Windows 11 that console opens as a Windows Terminal window: an empty window titled
 * `…\motion-toolchain\win32-x64\node\bin\node.exe` that stayed open while the 607 demo was open, another that flashed for
 * the headless browser. A development run hid it: started from a console, everything shared that console.
 *
 * Every child_process call that says nothing about `windowsHide` is given `windowsHide: true` here (CREATE_NO_WINDOW, or
 * a console started hidden when a stdio stream is inherited; measured on Windows 11 with Windows Terminal as the default
 * terminal: no window either way, and the child's own children share its hidden console). Said explicitly, it is left as
 * said (a window meant to be seen asks for `windowsHide: false`). Explorer is left alone: hidden, the folder it opens
 * would be hidden too. Third-party code that starts programs (Playwright's browser) is covered as well. Not on other
 * systems: there it changes nothing.
 */
import childProcess from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
import { promisify } from 'node:util';

const PATCHED = Symbol.for('adudir.windowsHide');

/** A program whose window is the point (Explorer opening a folder): not hidden. */
const shown = (/** @type {unknown} */ command) => typeof command === 'string' && /(?:^|[\\/])explorer(?:\.exe)?$/i.test(command.trim().replace(/^"|"$/g, ''));

/**
 * `options` with `windowsHide: true` when it says nothing about it; `command`: the program, for the Explorer exception.
 * @param {any} options @param {unknown} [command] @returns {any}
 */
export function withWindowsHide(options, command) {
  if (shown(command)) return options;
  if (options == null) return { windowsHide: true };
  if (typeof options !== 'object' || 'windowsHide' in options) return options;
  return { ...options, windowsHide: true };
}

/**
 * The calls' shapes (Node's own): spawn / spawnSync / execFile / execFileSync / fork take (what, [args], [options], …),
 * exec / execSync take (command, [options], …). The options are the first plain object after `what` (and its args); none
 * given: one is put in its place (before a callback).
 */
/** @param {any} original @param {{ args: boolean }} shape */
function wrap(original, { args: hasArgs }) {
  /** @type {any} */
  const hidden = /** @this {any} @param {any} what @param {...any} rest */ function (what, ...rest) {
    let i = 0;
    if (hasArgs && Array.isArray(rest[0])) i = 1;
    const at = rest[i];
    if (typeof at === 'function' || at === undefined) {
      const options = withWindowsHide(undefined, what);
      if (options !== undefined) {
        if (at === undefined && rest.length <= i) rest[i] = options;
        else if (typeof at === 'function') rest.splice(i, 0, options);
        else rest[i] = options;
      }
    } else if (at === null) {
      rest[i] = withWindowsHide(undefined, what) ?? null;
    } else if (typeof at === 'object' && !Array.isArray(at)) {
      rest[i] = withWindowsHide(at, what);
    }
    return original.call(this, what, ...rest);
  };
  Object.defineProperty(hidden, 'name', { value: original.name });
  for (const key of Object.getOwnPropertySymbols(original)) hidden[key] = original[key];
  // util.promisify(execFile) / promisify(exec): Node's own custom form calls the original, past this; the same answer
  // ({ stdout, stderr }, the error carrying them; `.child` on the promise), through the hidden call
  if (original[promisify.custom]) {
    hidden[promisify.custom] = (/** @type {any[]} */ ...args) => {
      let child;
      const promise = new Promise((resolve, reject) => {
        child = hidden(...args, (/** @type {any} */ error, /** @type {any} */ stdout, /** @type {any} */ stderr) => {
          if (error) { error.stdout = stdout; error.stderr = stderr; reject(error); } else resolve({ stdout, stderr });
        });
      });
      // @ts-ignore Node's own form carries the child
      promise.child = child;
      return promise;
    };
  }
  hidden[PATCHED] = true;
  return hidden;
}

const CALLS = Object.freeze({ spawn: { args: true }, spawnSync: { args: true }, execFile: { args: true }, execFileSync: { args: true }, fork: { args: true }, exec: { args: false }, execSync: { args: false } });

/**
 * Put the default into `target`'s calls (the child_process module unless given: a test's stand-in); once.
 * @param {any} [target] @param {{ platform?: NodeJS.Platform | string }} [options]
 */
export function hideChildWindows(target = /** @type {any} */ (childProcess), { platform = process.platform } = {}) {
  if (platform !== 'win32') return false;
  let changed = false;
  for (const [name, shape] of Object.entries(CALLS)) {
    const original = target[name];
    if (typeof original !== 'function' || original[PATCHED]) continue;
    target[name] = wrap(original, shape);
    changed = true;
  }
  // `import { spawn } from 'node:child_process'` in modules already loaded sees the same calls
  if (changed && target === childProcess) syncBuiltinESMExports();
  return changed;
}

hideChildWindows();
