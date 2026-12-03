// @ts-check
/**
 * The CLI's side of Studio: find the Studio running on this machine (~/.adudir-motion/run.json), or start one in the
 * background, and ask it to open a folder or get media for one. One Studio per machine, like one editor window per
 * project.
 */
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { studioHome, studioKey } from './server/projects.mjs';

const MAIN = fileURLToPath(new URL('./server/main.mjs', import.meta.url));
const VERSION = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;

/** @typedef {{ pid?: number, supervisor?: number, origin: string, filmOrigin: string, key: string, version?: string, host?: string }} Running */

/** What a Studio says about itself, or null when nothing (or something else) answers at `origin`. */
/**
 * ADuDir (EP41 F13): whether the Studio that runs is the desktop app the person is working in (it says so in its health,
 * R7). There, a command an assistant runs on a project the person has not opened (look, render) never takes their
 * window to it: it runs in the background; only an explicit `adu-motion open` shows it.
 * @param {{ host?: string | { name?: string } | null } | null | undefined} studio (health says the name, `host: 'adudir-desktop'`)
 */
export const studioIsPersonsDesktop = (studio) => {
  const host = /** @type {{ host?: unknown } | null | undefined} */ (studio)?.host;
  return (typeof host === 'string' ? host : /** @type {{ name?: string } | undefined} */ (host)?.name) === 'adudir-desktop';
};

async function health(/** @type {string} */ origin, ms = 1500) {
  try {
    const said = await (await fetch(`${origin}/api/health`, { signal: AbortSignal.timeout(ms) })).json();
    return said?.product === 'adudir-motion-studio' ? said : null;
  } catch { return null; }
}

/**
 * The Studio that is running, if it answers: the one run.json names, else one of this home on the usual port (its
 * run.json was lost; it opens with the machine's key, so it can still be used).
 * @returns {Promise<Running | null>}
 */
export async function running() {
  // ADuDir: the native host injects its ephemeral endpoint into agent children, never a key/run file.
  if (process.env.ADUDIR_STUDIO_ORIGIN || process.env.ADUDIR_STUDIO_KEY) {
    const origin = process.env.ADUDIR_STUDIO_ORIGIN, key = process.env.ADUDIR_STUDIO_KEY;
    if (!origin || !/^http:\/\/127\.0\.0\.1:\d+$/.test(origin) || !key) throw new Error('Native Studio endpoint is unavailable');
    const said = await health(origin);
    if (!said?.filmOrigin) throw new Error('Native Studio is not running');
    return { origin, filmOrigin: said.filmOrigin, key, version: said.version, ...(said.host ? { host: said.host } : {}) };
  }
  /** @type {Running | null} */
  let run = null;
  try { run = JSON.parse(readFileSync(join(studioHome(), 'run.json'), 'utf8')); } catch { /* none advertised */ }
  if (run) {
    const said = await health(run.origin);
    if (said) return { ...run, version: said.version, ...(said.host ? { host: said.host } : {}) };
  }
  const given = Number(process.env.ADUDIR_MOTION_STUDIO_PORT);
  const origin = `http://127.0.0.1:${Number.isInteger(given) && given > 0 ? given : 4747}`;
  const said = await health(origin);
  /* it says which home it serves as a hash of the path (the path itself is not told to anyone who asks) */
  if (said?.home !== createHash('sha256').update(studioHome()).digest('hex') || !said.filmOrigin) return null;
  return { origin, filmOrigin: said.filmOrigin, key: studioKey(), version: said.version };
}

/**
 * The Studio its supervisor is starting again after it ended (main.mjs): run.json names a supervisor still alive. It is
 * waited for (a few seconds), so a second Studio is not started beside it; null when there is none, or it is not back.
 * @returns {Promise<Running | null>}
 */
async function restarting() {
  /** @type {Running | null} */
  let run = null;
  try { run = JSON.parse(readFileSync(join(studioHome(), 'run.json'), 'utf8')); } catch { return null; }
  const supervisor = run?.supervisor;
  if (!supervisor) return null;
  try { process.kill(supervisor, 0); } catch { return null; }
  const deadline = Date.now() + 8000;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 300));
    const up = await running();
    if (up) return up;
  }
  return null;
}

/** Whether `version` (x.y.z) is older than this package's: an older Studio is replaced. */
export function olderThanThis(/** @type {string | undefined} */ version, mine = VERSION) {
  if (!version) return true;
  const a = version.split(/[.-]/).map(Number);
  const b = mine.split(/[.-]/).map(Number);
  for (let i = 0; i < 3; i++) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) < (b[i] || 0);
  return false;
}

/**
 * What npm has: the latest engine release (upstream's check; null when it was never learnt) and when it was asked. Asked of the registry at
 * most once a day (the answer kept in Studio's folder) unless `force`, never for more than `waitMs`, and never with
 * `network` false (only what was learnt before). A check that fails is no answer, and nothing else waits on it.
 * ADUDIR_MOTION_NO_UPDATE_CHECK=1: never asked.
 * @param {{ network?: boolean, waitMs?: number, force?: boolean }} [_options]
 * @returns {Promise<{ latest: string | null, checkedAt: number | null }>}
 */
// ADuDir: the Electron host owns product updates. Ignore old upstream update caches and never query npm.
export async function hostUpdateInfo(_options = {}) {
  return { latest: null, checkedAt: null };
}

/** A newer engine on npm than this one, or null (see hostUpdateInfo). @param {{ network?: boolean, waitMs?: number }} [options] */
export async function newerHostVersion(options) {
  const { latest } = await hostUpdateInfo(options);
  return latest && olderThanThis(VERSION, latest) ? latest : null;
}

/** Whether the Studio at `origin` stops answering within `ms`. */
async function gone(/** @type {string} */ origin, /** @type {number} */ ms) {
  for (const end = Date.now() + ms; Date.now() < end;) {
    if (!(await health(origin, 500))) return true;
    await new Promise((r) => setTimeout(r, 200));
  }
  return false;
}

/**
 * Ask a Studio to stop so a new one starts: once nothing is being exported or made. One that agreed and is still there
 * after a while (stuck) is ended. Pages open on it reconnect to the new one (same port, same key). `{ pages }`: how many
 * were open on it; `{ stays }`: why it stays (an export is running, media is being made, an app keeps it).
 * @returns {Promise<{ pages: number } | { stays: string }>}
 */
async function replace(/** @type {Running} */ old) {
  const res = await fetch(`${old.origin}/api/quit`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-studio-key': old.key },
    body: JSON.stringify({ whenIdle: true }),
    signal: AbortSignal.timeout(3000),
  }).catch(() => null);
  const said = await res?.json().catch(() => null);
  if (res && !res.ok) return { stays: said?.error ?? `it answered ${res.status}` };
  const pages = Number(said?.pages) || 0;
  if (await gone(old.origin, 10_000)) return { pages };
  /* the supervisor first, or it would start the stuck one again */
  for (const pid of [old.supervisor, old.pid]) if (pid) { try { process.kill(pid, 'SIGKILL'); } catch { /* gone meanwhile */ } }
  return (await gone(old.origin, 3000)) ? { pages } : { stays: 'it did not stop' };
}

/**
 * The Studio on this machine, started in the background when there is none. `fresh`: one running is stopped and
 * started again (unless it is busy, or an app's), so whatever it was stuck on is gone. `say` tells the person it is
 * starting. `pages`: how many pages were open on the Studio it replaced.
 * @param {(line: string) => void} [say] @param {{ fresh?: boolean }} [options] @returns {Promise<Running & { pages?: number }>}
 */
export async function ensureStudio(say = () => {}, { fresh = false } = {}) {
  const found = (await running()) ?? (await restarting());
  if (found && !fresh && !olderThanThis(found.version)) return found;
  let pages = 0;
  if (found) {
    const older = olderThanThis(found.version);
    say(older ? `Updating the ADu Director engine to ${VERSION}…` : 'Restarting the ADu Director engine…');
    const replaced = await replace(found);
    if ('stays' in replaced) {
      say(`The ADu Director engine keeps running: ${replaced.stays}`);
      return found;
    }
    pages = replaced.pages;
  }
  const logs = join(studioHome(), 'logs');
  mkdirSync(logs, { recursive: true });
  const log = openSync(join(logs, 'studio.log'), 'a');
  const child = spawn(process.execPath, [MAIN], { detached: true, stdio: ['ignore', log, log], windowsHide: true });
  let exited = /** @type {number | null} */ (null);
  child.once('exit', (code) => { exited = code ?? 1; });
  child.unref();
  if (!found) say('Starting the ADu Director engine…');
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    const up = await running();
    /* the one just started, by the run.json it writes once it listens: the run.json of the one before (stopped for
       good, never cleaning up) names the same address with an older key */
    if (up && (up.pid === child.pid || up.supervisor === child.pid)) return { ...up, pages };
    if (exited != null) {
      const last = readFileSync(join(logs, 'studio.log'), 'utf8').trim().split('\n').pop();
      throw new Error(`the engine did not start: ${last}`);
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`the engine did not start; see ${join(logs, 'studio.log')}`);
}

/**
 * 11-09 (用户：不用网页版): the ADu Director desktop app started again the way it noted it starts (app-launch.json in the
 * engine's home, written by the app: its bundle, or a development run's folder and options), and waited for until its
 * engine answers. Null when it never noted one (never run on this profile) or what it noted is gone.
 * @param {(line: string) => void} [say] @param {{ waitMs?: number }} [options] @returns {Promise<Running | null>}
 */
export async function launchDesktop(say = () => {}, { waitMs = 150_000 } = {}) {
  /** @type {any} */
  let record = null;
  try { record = JSON.parse(readFileSync(join(studioHome(), 'app-launch.json'), 'utf8')); } catch { return null; }
  const launch = desktopLaunchCommand(record);
  if (!launch) return null;
  /* the engine of this app on its own, never the one an agent's environment points at */
  const env = { ...process.env };
  for (const name of ['ADUDIR_STUDIO_ORIGIN', 'ADUDIR_STUDIO_KEY', 'VITE_DEV_SERVER_URL', 'ELECTRON_RUN_AS_NODE']) delete env[name];
  let stdio = /** @type {any} */ ('ignore');
  if (launch.log) {
    const logs = join(studioHome(), 'logs');
    mkdirSync(logs, { recursive: true });
    const log = openSync(join(logs, 'desktop-launch.log'), 'a');
    stdio = ['ignore', log, log];
  }
  // the app's own window: shown (adudir-windows-hide.mjs hides what says nothing)
  spawn(launch.command, launch.args, { ...(launch.cwd ? { cwd: launch.cwd } : {}), detached: true, stdio, env, windowsHide: false }).unref();
  say('Starting the ADu Director desktop app…');
  for (const end = Date.now() + waitMs; Date.now() < end;) {
    const up = await running().catch(() => null);
    if (up && studioIsPersonsDesktop(up)) return up;
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error('the ADu Director desktop app did not start in time; open it, then run this again');
}

/**
 * What starts the desktop app again from its record (app-launch.json): the packaged bundle (macOS: `open -a`), or a
 * development run's `pnpm dev` with its options in its folder (by the node and pnpm that ran it, when still there).
 * Null for a record that is not one, or names what is gone.
 * @param {any} record @param {{ platform?: string, exists?: (path: string) => boolean }} [options]
 * @returns {{ command: string, args: string[], cwd?: string, log: boolean } | null}
 */
export function desktopLaunchCommand(record, { platform = process.platform, exists = existsSync } = {}) {
  if (record?.schema !== 'adudir.app-launch/1') return null;
  if (record.packaged) {
    if (typeof record.app !== 'string' || !isAbsolute(record.app) || !exists(record.app)) return null;
    /* the arguments it was started with that choose its data (a test profile), never anything else */
    const extra = Array.isArray(record.appArgs) ? record.appArgs.filter((/** @type {unknown} */ arg) => typeof arg === 'string' && /^--adudir-profile-directory=\//.test(arg)) : [];
    return platform === 'darwin' ? { command: 'open', args: ['-a', record.app, ...(extra.length ? ['--args', ...extra] : [])], log: false }
      : { command: record.app, args: extra, log: false };
  }
  if (typeof record.cwd !== 'string' || !isAbsolute(record.cwd) || !exists(join(record.cwd, 'package.json'))) return null;
  const options = Array.isArray(record.args) ? record.args.filter((/** @type {unknown} */ arg) => typeof arg === 'string') : [];
  const own = typeof record.node === 'string' && isAbsolute(record.node) && exists(record.node) && typeof record.pnpm === 'string' && isAbsolute(record.pnpm) && exists(record.pnpm);
  return own ? { command: record.node, args: [record.pnpm, 'dev', ...options], cwd: record.cwd, log: true }
    : { command: 'pnpm', args: ['dev', ...options], cwd: record.cwd, log: true };
}

/**
 * Open `folder` in the ADu Director desktop app (none: the project opened last; none at all: the person opens or starts
 * one there). 11-09 (用户：不用网页版): never a Studio page in a browser: the app is started when it is closed.
 * @param {string | null} folder @param {{ say?: (line: string) => void, keep?: boolean }} [options]
 */
export async function openInStudio(folder, { say, keep = false } = {}) {
  let run = await running().catch(() => null);
  if (!run || !studioIsPersonsDesktop(run)) run = await launchDesktop(say);
  if (!run) throw new Error('the ADu Director desktop app is not running, and this computer has no record of how to start it: open it, then run this again');
  const res = await fetch(`${run.origin}/api/open`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-studio-key': run.key },
    /* the folder as the person means it, from where the command runs (the engine runs elsewhere) */
    body: JSON.stringify({ ...(folder != null ? { path: resolve(folder) } : {}), ...(keep ? { keep: true } : {}) }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error ?? `the desktop app answered ${res.status}`);
  return /** @type {{ project: { id: string, name: string, path: string } | null, url: null, pages: number, host?: string }} */ (body);
}

/**
 * 总负责 11-13: a saved .motion opened in an evaluation instance of the desktop app (`adu-motion open --eval`), as a
 * person's double-click opens it. The app refuses it unless it is a development build run with ADUDIR_PURPOSE=eval.
 * @param {string} file
 */
export async function openMotionForEval(file) {
  const run = await running().catch(() => null);
  if (!run || !studioIsPersonsDesktop(run)) throw new Error('no ADu Director desktop app is running here');
  const res = await fetch(`${run.origin}/api/open-eval`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-studio-key': run.key }, body: JSON.stringify({ file }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `the desktop app answered ${res.status}`);
  return /** @type {{ queued: true, file: string }} */ (body);
}

/**
 * EP41 F19: tell the desktop app an assistant is working in `folder` (it opens it when the person has nothing open,
 * else tells them). Only the desktop app's engine is told; null when no Studio answers or it is not the app's.
 * @param {string} folder
 */
export async function tellWorking(folder) {
  const run = await running().catch(() => null);
  if (!run || !studioIsPersonsDesktop(run)) return null;
  const res = await fetch(`${run.origin}/api/working`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-studio-key': run.key }, body: JSON.stringify({ path: resolve(folder) }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `the engine answered ${res.status}`);
  return /** @type {{ project: { id: string, name: string, path: string } | null, host: string | null }} */ (body);
}

/**
 * POST to Studio and wait as long as it takes: a video clip is made inside one request (fetch would give up on the
 * answer after five minutes).
 * @param {Running} run @param {string} path @param {unknown} payload @returns {Promise<any>}
 */
function post(run, path, payload) {
  const body = Buffer.from(JSON.stringify(payload));
  return new Promise((done, fail) => {
    const req = request(`${run.origin}${path}`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'content-length': body.length, 'x-studio-key': run.key },
    }, (res) => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { text += chunk; });
      res.on('end', () => { try { done(JSON.parse(text)); } catch { fail(new Error(`the engine answered ${res.statusCode}`)); } });
    });
    req.on('error', fail);
    req.end(body);
  });
}

/**
 * ADuDir (C15): ask the person, in ADu Director showing `folder` (the desktop app or a Studio page), whether to spend:
 * 'allow', 'deny' or 'timeout'; null when no Studio runs or nothing shows the project (nobody to ask: do not spend).
 * @param {string} folder @param {Record<string, unknown>} spend
 * @returns {Promise<'allow' | 'deny' | 'timeout' | null>}
 */
export async function askPerson(folder, spend) {
  const run = await running().catch(() => null);
  if (!run) return null;
  const answer = await post(run, '/api/get/ask', { folder, spend }).catch(() => null);
  return answer && ['allow', 'deny', 'timeout'].includes(answer.answer) ? answer.answer : null;
}

/** @param {string} folder @param {import('./server/providers/contract.mjs').Spend} offer */
export async function askForSubtitleCredits(folder, offer) {
  if (offer.kind !== 'translate' || !('externalCredits' in offer)) return 'deny';
  const { paidSpend } = await import('./server/adudir-paid-gets.mjs');
  return askPerson(folder, {
    ...paidSpend({ kind: 'translate', credits: offer.maxCredits, estimated: true }),
    externalCredits: true, estimated: true,
  });
}

/** The project around `from`: the nearest folder up with a composition.html. @param {string} from */
function projectAround(from) {
  for (let dir = resolve(from); ; dir = dirname(dir)) {
    if (existsSync(join(dir, 'composition.html'))) return dir;
    if (dir === dirname(dir)) return null;
  }
}

/** ADuDir: said under every listing: the built-in libraries need nothing connected. */
export const LIBRARY_NOTE = 'Free and offline, nothing to connect: adu-motion get sfx --library --query <words> searches the sound effects that ship with ADu Director (dur, attack, peakDb, what each suits); --pick <id> copies one into assets/audio/sfx/. Sounds you make yourself and save under assets/ are the project\'s own: look and render use them like any other file.';
/** ADuDir: the verbs with a library of their own, and the module that searches and copies it. */
const LIBRARIES = /** @type {Record<string, string>} */ ({ sfx: '../src/adudir-sfx-library.mjs', music: '../src/adudir-music-library.mjs' });

/**
 * `get <sfx|music> --library`: search the built-in library (`--query`, `--mood`, `--intensity`, `--limit`), or copy one
 * entry into assets/ (`--pick <id>`, `--out <name>`). Runs here in the CLI: no Studio, no provider, nothing spent.
 * @param {string | null} verb @param {Record<string, string | true | (string | true)[]>} flags @param {(line: string) => void} [say]
 */
export async function libraryGet(verb, flags, say) {
  if (!verb && typeof flags.library === 'string') verb = flags.library;
  const one = (/** @type {string} */ name) => { const v = flags[name]; return Array.isArray(v) ? v.at(-1) : v; };
  if (!verb || !LIBRARIES[verb]) return { code: 2, lines: [`adu-motion get --library: there is a library of ${Object.keys(LIBRARIES).join(' and ')}, e.g. adu-motion get sfx --library --query whoosh`] };
  if (flags.help !== undefined) return { code: 0, lines: [
    `adu-motion get ${verb} --library [--query <words>] [--mood <word>] [--intensity <soft|medium|hard>] [--limit <n>]`,
    `adu-motion get ${verb} --library --pick <id> [--out <name>]`,
    ...(verb === 'sfx' ? ['adu-motion get sfx --library --for <what happens> [--at <film seconds>] … | --plan <moments.json>   which sound for a moment, and where to start it'] : []),
    ...(verb === 'music' ? ['adu-motion get music --library --fetch <id>   download a built-in track into the library only (nothing copied into the project)', 'adu-motion get music --library --add-folder <folder>   remember a folder of your own music (--folder <folder>: search one once); --bpm 93 or 88-100',
      'adu-motion get music --library --category vlog-pop   popular vlog background music only (melodic, bright, light; no cheap electronic loops)'] : []),
    '',
    `  Searches the ${verb === 'sfx' ? 'sound effects' : 'music'} that ship with ADu Director: free, offline, no service to connect.`,
    '  Each candidate says its dur, attack (seconds into the file where the hit is), peakDb and what it suits.',
    `  --pick copies one into assets/audio/${verb}/ and prints its receipt.`,
  ] };
  /** @type {{ search: Function, pick: Function, suggest?: Function, fetchBuiltIn?: Function }} */
  let lib;
  try { lib = await import(LIBRARIES[verb]); }
  catch { return { code: 1, lines: [`adu-motion get ${verb} --library: the ${verb} library is not installed in this version yet`] }; }
  const known = new Set(['library', 'query', 'mood', 'intensity', 'limit', 'n', 'pick', 'out', 'help', 'bpm', 'folder', 'add-folder', 'for', 'at', 'plan', 'count', 'category', 'fetch']);
  const unknown = Object.keys(flags).filter((k) => !known.has(k));
  if (unknown.length) return { code: 2, lines: [`adu-motion get ${verb} --library: no option --${unknown[0]} (it takes --query, --mood, --intensity, --limit, --pick, --out)`] };
  const root = projectAround('.') ?? undefined;
  try {
    const query = [flags.query].flat().filter((q) => typeof q === 'string').join(' ') || undefined;
    /* ADuDir (EP41): sounds for moments: --for <what happens> [--at <film seconds>] (repeated in pairs), or --plan <file.json> */
    if (flags.for !== undefined || flags.plan !== undefined) {
      if (typeof lib.suggest !== 'function') return { code: 2, lines: [`adu-motion get ${verb} --library: suggestions are for sound effects (sfx)`] };
      let cues;
      if (flags.plan !== undefined) {
        const file = one('plan');
        if (typeof file !== 'string') return { code: 2, lines: ['--plan names a JSON file: [{ "action": "数字砸下", "at": 12.4 }, …]'] };
        try { cues = JSON.parse(readFileSync(resolve(file), 'utf8')); } catch (e) { return { code: 2, lines: [`--plan ${file}: ${/** @type {Error} */ (e).message}`] }; }
        if (!Array.isArray(cues)) return { code: 2, lines: ['--plan is a list: [{ "action": "数字砸下", "at": 12.4 }, …]'] };
      } else {
        const fors = [flags.for].flat().filter((f) => typeof f === 'string');
        const ats = flags.at === undefined ? [] : [flags.at].flat();
        const strength = one('intensity');
        cues = fors.map((action, i) => ({ action, ...(ats[i] !== undefined && ats[i] !== true ? { at: Number(ats[i]) } : {}), ...(typeof strength === 'string' ? { intensity: strength } : {}) }));
      }
      const many = one('count');
      const count = many === undefined || many === true ? 3 : Number(many);
      if (!Number.isInteger(count) || count < 1 || count > 8) return { code: 2, lines: ['--count is 1 to 8'] };
      const out = lib.suggest({ cues, count });
      return { code: 0, lines: [...out.map((/** @type {unknown} */ c) => JSON.stringify(c)),
        'Each moment: its best sounds, `start` where to place each so its hit lands on the moment (at − attack). Copy one with --pick <id>; moments in a row rotate a family\'s variants.'] };
    }
    /* 总指挥 11-16: --fetch <id>: a built-in track downloaded into the library only (the app does it for 阿杜's deep
       production, whose tools have no network) */
    if (flags.fetch !== undefined) {
      if (typeof lib.fetchBuiltIn !== 'function') return { code: 2, lines: [`adu-motion get ${verb} --library: --fetch is for music`] };
      const done = await lib.fetchBuiltIn({ id: one('fetch') === true ? undefined : one('fetch'), say });
      return { code: 0, lines: done.lines };
    }
    const result = flags.pick !== undefined
      ? await lib.pick({ id: one('pick') === true ? undefined : one('pick'), root, out: one('out') === true ? undefined : one('out'), say, folder: one('folder') })
      : await lib.search({ query, mood: one('mood'), intensity: one('intensity'), limit: one('limit') ?? one('n'), bpm: one('bpm'), root, folder: one('folder'), addFolder: one('add-folder'), category: one('category'), say });
    return { code: 0, lines: result.lines };
  } catch (e) {
    const err = /** @type {Error & { code?: unknown }} */ (e);
    return { code: err.code === 2 ? 2 : 1, lines: [`adu-motion get ${verb} --library: ${err.message}`] };
  }
}

/**
 * ADuDir (EP41 report): `get tts --script lines.json [--voice <voiceId>] [--parallel <2–4>]`: each line by Studio's
 * `get tts`, only the changed ones; what it made in .adudir-motion/voice-script.json.
 * @param {string} folder @param {Record<string, string | true | (string | true)[]>} args @param {(line: string) => void} [say]
 */
async function voiceScriptGet(folder, args, say = () => {}) {
  const pick = (/** @type {string} */ name) => { const v = args[name]; return Array.isArray(v) ? v.at(-1) : v; };
  const { readScriptLines, speakScript, planScript, SCRIPT_FILE } = await import('../src/adudir-voice-script.mjs');
  const file = pick('script');
  if (typeof file !== 'string') return { code: 2, lines: ['adu-motion get tts --script <lines.json>: [{ "id": "c5", "text": "…", "voice"?: "…", "instruction"?: "…" }, …]'] };
  let lines;
  try { lines = readScriptLines(JSON.parse(readFileSync(resolve(file), 'utf8'))); }
  catch (e) { return { code: 2, lines: [`adu-motion get tts --script ${file}: ${/** @type {Error} */ (e).message}`] }; }
  const voice = typeof pick('voice') === 'string' ? /** @type {string} */ (pick('voice')) : '';
  const parallel = pick('parallel') === undefined ? 3 : Number(pick('parallel'));
  if (!Number.isInteger(parallel) || parallel < 1 || parallel > 4) return { code: 2, lines: ['--parallel is 1 to 4'] };
  /* Keep the complete script under its caller's cap. New paid lines ask in the engine before each submission. */
  const onlyRaw = pick('only');
  const only = typeof onlyRaw === 'string' ? onlyRaw.split(',').map((x) => x.trim()).filter(Boolean) : undefined;
  if (onlyRaw !== undefined && !only?.length) return { code: 2, lines: ['--only <id,id…>: the ids of the script\'s lines to speak'] };
  const { maxTotal, overMax } = await import('./server/adudir-paid-gets.mjs');
  /** @type {{ credits: number, estimated: boolean } | null} the person's go-ahead for the whole script (the caller's events) */
  let billing = null;
  let max;
  try { max = maxTotal(pick('max-total')); } catch (e) { return { code: 2, lines: [/** @type {Error} */ (e).message] }; }
  const run = await ensureStudio(say);
  if (!run) return { code: 1, lines: ['adu-motion get tts --script: the engine did not start'] };
  const { todo } = planScript({ root: folder, lines, voice, only });
  if (todo.length) {
    const { accountKey, quoteLines, lineSubmitted } = await import('./server/providers/motiongit.mjs');
    const key = accountKey();
    /* a line submitted before (its task made once) is voiced again for nothing: neither priced nor asked */
    const asks = [];
    for (const r of todo) { const l = { text: String(r.text), voice: String(r.voice || voice), ...(r.instruction ? { instruction: r.instruction } : {}) }; if (!(await lineSubmitted(folder, l))) asks.push({ id: r.id, line: l }); }
    if (key && asks.length) {
      let credits;
      try { credits = await quoteLines(asks.map((a) => a.line), key); }
      catch (e) { return { code: 1, lines: [`adu-motion get tts --script: the voice-over could not be priced (${/** @type {Error} */ (e).message}); nothing was spoken`] }; }
      const refused = overMax(credits, max, false);
      if (refused) return { code: 1, lines: [`adu-motion get tts --script: ${refused}`] };
      say(`${asks.length} line${asks.length === 1 ? '' : 's'} to speak (${asks.map((a) => a.id).join(', ')}): ${credits} credits`);
      billing = { credits, estimated: false };

    }
  }
  const speak = async (/** @type {{ id: string, text: string, instruction?: string, out: string }} */ line, /** @type {string} */ lineVoice) => {
    const answer = await post(run, '/api/get', { folder, verb: 'tts', args: { out: line.out, text: line.text, voice: lineVoice, ...(line.instruction ? { instruction: line.instruction } : {}) } });
    if (!answer?.ok || typeof answer.text !== 'string') throw new Error(String(answer?.text ?? answer?.error ?? 'the engine did not say how it went').split('\n')[0]);
    const at = answer.text.indexOf('\n{'), json = answer.text.startsWith('{') ? answer.text : at >= 0 ? answer.text.slice(at + 1) : '{}';
    try { return JSON.parse(json); } catch { return {}; }
  };
  const retranslate = async (/** @type {string} */ src, /** @type {string} */ language) => {
    const [{ subtitleTranslator }, { translateTranscript }] = await Promise.all([import('./server/get.mjs'), import('./server/adudir-subtitle-translation.mjs')]);
    const translate = await subtitleTranslator(folder, offer => askForSubtitleCredits(folder, offer));
    if (!translate) throw new Error('no service translates here');
    await translateTranscript(folder, src, language, translate);
  };
  try {
    /* the script kept with what it made when it is the project's own file (the editor then reads and changes it) */
    const inside = relative(folder, resolve(file)).split('\\').join('/');
    const { rows, failed } = await speakScript({ root: folder, lines, voice, parallel, speak, retranslate, say, only, script: inside.startsWith('..') || isAbsolute(inside) ? null : inside });
    return { code: failed.length ? 1 : 0, billing: billing ?? { credits: 0, estimated: false }, lines: [
      `${rows.filter((r) => r.changed && r.out != null).length} spoken, ${rows.filter((r) => !r.changed).length} kept${failed.length ? `, ${failed.length} failed (run it again: only those are asked for)` : ''} → ${SCRIPT_FILE}`,
      ...rows.map((r) => `${r.changed ? (r.out == null ? '✗' : '*') : ' '} ${r.id.padEnd(8)} ${r.src}  out ${r.out ?? '?'}${r.prevOut != null ? ` (was ${r.prevOut})` : ''}${r.clip ? `  clip ${r.clip}` : '  (no clip yet)'}`),
      ...(rows.some((r) => r.changed && r.clip && r.out != null) ? ['',
        `Next: adu-motion edit '{"op":"revoice"}' moves what follows each changed line by how much longer or shorter it got; music running across one is cut again from the moved cues when its music op is in the same edit: adu-motion edit '[{"op":"revoice"},{"op":"music",…}]' (one undo).`] : []),
    ] };
  } catch (e) {
    const err = /** @type {Error & { code?: unknown }} */ (e);
    return { code: err.code === 2 ? 2 : 1, lines: [`adu-motion get tts --script: ${err.message}`] };
  }
}

/**
 * `adu-motion get [verb] [--option value …] [--yes]`: media for the project around the current folder, made by Studio
 * (started when needed). Without a verb (or with --help): what can be got here now. `--via <provider>` and
 * `--model <id>` override the saved choice (providers.json) for one run; the listing leaves them
 * out, as it leaves out who makes what. `code` is the exit status: 0 done, 1 it did not run, 2 not a project or a wrong
 * command.
 * @param {string[]} argv @param {(line: string) => void} [say] @returns {Promise<{ code: number, lines: string[] }>}
 */
export async function getMedia(argv, say) {
  /** @type {Record<string, string | true | (string | true)[]>} */
  const flags = {};
  /** @type {string | null} */
  let verb = null;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h') { flags.help = true; continue; }
    if (!a.startsWith('--')) {
      if (verb !== null) return { code: 2, lines: [`adu-motion get: unexpected ${a}: options are written --name value`] };
      verb = a;
      continue;
    }
    const eq = a.indexOf('=');
    const name = eq > 0 ? a.slice(2, eq) : a.slice(2);
    const value = eq > 0 ? a.slice(eq + 1) : argv[i + 1] !== undefined && !argv[i + 1].startsWith('--') ? argv[++i] : true;
    const had = flags[name];
    flags[name] = had === undefined ? value : [...[had].flat(), value];
  }
  /* ADuDir: --library: the libraries that ship with ADu Director, searched and copied here (free, offline, no Studio) */
  if (flags.library !== undefined) return libraryGet(verb, flags, say);
  const { help, via, model, yes, events: eventsArg, job: jobArg, ...args } = flags;
  /* C16 (adudir-83): --events <file> [--job <id>]: the run as adudir.progress/1 events for the caller (the app's main
     process), the credits the person agreed to on its done event (billing): the caller's, never the model's receipt */
  const pickOne = (/** @type {unknown} */ v) => (Array.isArray(v) ? v.at(-1) : v);
  const eventsFile = typeof pickOne(eventsArg) === 'string' ? resolve(/** @type {string} */ (pickOne(eventsArg))) : null;
  const jobId = typeof pickOne(jobArg) === 'string' ? /** @type {string} */ (pickOne(jobArg)) : undefined;
  if (via !== undefined && typeof via !== 'string') return { code: 2, lines: ['adu-motion get: --via names a provider, e.g. --via elevenlabs'] };
  if (model !== undefined && typeof model !== 'string') return { code: 2, lines: ['adu-motion get: --model names a model, e.g. --model eleven_v4'] };
  const listing = !verb || verb === 'help' || help !== undefined;
  const folder = projectAround('.');
  if (!folder && !listing) return { code: 2, lines: [`adu-motion get: ${resolve('.')} is not in a project; \`adu-motion open\` makes one`] };
  /* the listing is read from a Studio already running, else here: asking what there is starts nothing */
  /* ADuDir (EP41 report): a whole voice-over script, spoken again only where it changed (adudir-voice-script.mjs) */
  /** @type {any} */
  let events = null;
  if (eventsFile && folder && !listing) {
    const { progressEvents } = await import('../src/adudir-progress-events.mjs');
    try { events = progressEvents({ tool: 'get', job: jobId, root: folder, file: eventsFile }); }
    catch (e) { return { code: 2, lines: [`adu-motion get: ${/** @type {Error} */ (e).message}`] }; }
    events.emit('started', { verb: verb === 'tts' && args.script !== undefined ? 'tts --script' : verb, out: null }, `get ${verb}`);
  }
  /** @param {{ code: number, lines: string[] }} result @param {{ credits: number, estimated: boolean, charged?: number } | null | undefined} billing */
  const ended = (result, billing) => {
    if (events && !events.ended) {
      if (result.code === 0) events.emit('done', billing ? { billing } : {}, 'done');
      else events.emit('failed', { error: result.lines.join('\n').slice(0, 2000), billing: { credits: 0, estimated: false } }, 'failed');
    }
    return result;
  };
  if (verb === 'tts' && args.script !== undefined) { const r = await voiceScriptGet(/** @type {string} */ (folder), args, say); return ended(r, r.billing); }
  const run = listing ? await running() : await ensureStudio(say);
  if (!listing && run) {
    const answer = await post(run, '/api/get', { folder, verb, args, ...(via ? { via } : {}), ...(model ? { model } : {}), yes: yes === true });
    if (typeof answer?.text !== 'string') return ended({ code: 1, lines: [`adu-motion get: ${answer?.error ?? 'the engine did not say how it went'}`] }, null);
    return ended({ code: answer.ok ? 0 : answer.code === 2 ? 2 : 1, lines: [answer.text] }, answer.billing);
  }
  const one = verb && verb !== 'help' ? verb : null;
  /* web search and web pages, for an agent without web tools of its own (the app's own agents say so) */
  const web = process.env.ADUDIR_MOTION_GET_WEB === '1';
  /** @type {{ verbs: { verb: string, help: string, dir?: string, options: Record<string, { value?: string, required?: boolean, choices?: string[] }> }[], note: string | null, services?: string, error?: string }} */
  let listed;
  if (run) {
    const query = new URLSearchParams({ ...(one ? { verb: one } : {}), ...(web ? { web: '1' } : {}) }).toString();
    const res = await fetch(`${run.origin}/api/get${query ? `?${query}` : ''}`, { headers: { 'x-studio-key': run.key } });
    listed = await res.json();
    if (!res.ok) return { code: 2, lines: [`adu-motion get: ${listed.error ?? `the engine answered ${res.status}`}`] };
  } else {
    const { catalog } = await import('./server/get.mjs');
    try { listed = await catalog(one ?? undefined, { web }); } catch (e) { return { code: 2, lines: [`adu-motion get: ${/** @type {Error} */ (e).message}`] }; }
  }
  const { verbs, note, services } = listed;
  const where = one || !services ? [] : ['', services];
  /* nothing connected: what to do instead, and which services there are */
  /* ADuDir: the built-in libraries, under the whole listing and under the kinds that have one */
  const library = !one || one === 'sfx' || one === 'music' ? ['', LIBRARY_NOTE] : [];
  if (!verbs.length) return { code: 0, lines: [...(note ? [note] : []), ...library, ...where] };
  const width = Math.max(...verbs.map((v) => v.verb.length));
  const pad = ' '.repeat(width + 4);
  return { code: 0, lines: [
    'adu-motion get <what> [--option value …]   media for this project, saved under assets/',
    '  --yes              the person already agreed to what it spends',
    '',
    ...verbs.flatMap((v) => {
      const options = Object.entries(v.options).map(([name, o]) => {
        const flag = o.value ? `--${name} <${o.choices ? o.choices.join('|') : o.value}>` : `--${name}`;
        return o.required ? flag : `[${flag}]`;
      }).join(' ');
      return [`  ${v.verb.padEnd(width)}  ${v.help}${v.dir ? ` Saved under ${v.dir}/.` : ''}`, `${pad}${options}`];
    }),
    ...(note ? ['', note] : []),
    ...library,
    ...where,
  ] };
}
