// ADuDir (adudir-83, video → template): `adu-motion reverse analyze | build | describe`. A thin front for the app's
// backend module video_reverse (backend/video_reverse, Python): a reference film measured into a blueprint
// (reverse-blueprint/1, backend/video_reverse/SCHEMA.md), a blueprint and the person's own footage written as a
// project (composition.html + pages/overlay.html), a blueprint said in plain words. Every verb prints one JSON object
// on stdout (what Python printed, passed on as it is); progress and Python's own messages go to stderr.
//
// Which Python and which backend, the way the desktop app finds them (electron/python-backend.ts getPythonPath,
// electron/python-runtime.ts getPythonDir, electron/hot-update.ts getEffectiveBackendPath):
//   packaged   this package is <resources>/motion-studio: the backend is <resources>/backend, the Python the bundled
//              <resources>/python/bin/python3 (Windows: <resources>/python/python.exe; older Windows/Linux installs
//              kept it in <app data>/python), run with PYTHONHOME = that folder as the app runs it (not on Windows)
//   checkout   this package is <repo>/packages/motion-studio: <repo>/backend, its .venv (bin/python, Windows
//              Scripts\python.exe), else <repo>/python-embed, else python3 / python on the PATH
//   override   ADUDIR_REVERSE_PYTHON (an interpreter) and ADUDIR_REVERSE_BACKEND (a folder holding video_reverse/)
// A backend hot update (<app data>/hot-update/backend) is not followed: the app checks its version before it uses one,
// which this command cannot; ADUDIR_REVERSE_BACKEND names it when it is wanted.
//
// The module is started through runpy with the backend put first on sys.path, never `-m` from the backend folder:
// Windows' embedded Python (its ._pth file) leaves the current folder off sys.path. Bytecode, numba's cache (librosa)
// and user site packages are kept out of a signed bundle, as the app keeps them (electron/python-runtime-env.ts).
// ffmpeg / ffprobe are the ones on PATH: the app's `adu-motion` puts its own first.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, posix, resolve, win32 } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PACKAGE_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export const REVERSE_HELP = `adu-motion reverse analyze <reference> [--out <dir>]
adu-motion reverse build <blueprint.json> --assets <footage dir> [--text "…"]… [--caption "…"]… [--music <file>] --out <project dir>
adu-motion reverse describe <blueprint.json>
adu-motion reverse template <blueprint.json> --id <slug> --name <name> --out <template dir> [--title "…"]… [--caption "…"]… [--preview <film.mp4>]

  A reference film made into a template of its own rhythm: where it cuts and how fast, its sections (a flash
  montage, a long hold), when its titles and captions come and in what colour, how often a title's font changes,
  letterbox bars and when they move, dissolves, camera moves, the music's beats. Watermarks and logos are measured
  and never drawn. The blueprint keeps measurements only (times, boxes, colours, numbers): no picture of the
  reference is kept or copied.

  analyze    the reference measured into <dir>/blueprint.json (reverse-blueprint/1); <dir> defaults to
             ./<reference name>.reverse
  build      a project in --out: composition.html (the shots of your footage on the blueprint's timing, picked by what
             each shot of the reference shows), pages/overlay.html (titles, captions, bars), picks.json (which footage
             went where and why). --text: each title's words, top title first; --caption: each caption line in order;
             --music: the film's music (none by default: the reference's is never used)
  describe   what the template asks for, slot by slot: footage (how long, what kind of picture), words, music
  template   the blueprint saved as a generator template (adudir.generator/1) in --out: its slots as parameters, the
             footage picked by the person's footage analysis (with layout: titles keep off faces and stay readable)

  Each prints one JSON object on stdout. Exit status: 0 done, 1 the command failed (its JSON says why), 2 wrong use.
  Dependencies: the app's own Python runtime and FFmpeg (no download, no paid service).`;

const VERB_HELP = {
  analyze: `adu-motion reverse analyze <reference video> [--out <dir>]

  Measures the reference (FFmpeg decode, OpenCV, PySceneDetect, librosa) and writes <dir>/blueprint.json.
  <dir> defaults to ./<reference name>.reverse (made if missing). Prints a summary as JSON: shots, sections,
  overlays, masks, dissolves, tempo.`,
  build: `adu-motion reverse build <blueprint.json> --assets <footage dir> [--text "…"]… [--caption "…"]… [--music <file>] --out <project dir>

  --assets   a folder of your clips and photos (read only; the ones used are copied into the project)
  --text     a title's words, in the blueprint's order (top first); repeat for each title
  --caption  a caption line, in order; repeat for each line the blueprint has (none: captions are left out)
  --music    an audio file for the film's sound (none by default)
  --out      the project folder to write (composition.html, pages/overlay.html, assets/, blueprint.json, picks.json)`,
  template: `adu-motion reverse template <blueprint.json> --id <slug> --name <name> --out <template dir> [--title "…"]… [--caption "…"]… [--version <x.y.z>] [--preview <film.mp4>]

  Writes a generator template (as September is one) in --out (refused when it holds one): motion.json, guide.json,
  params.schema.json (each title's words within the room the reference gave it, captions), presets, the footage
  analysis it takes (schemas/analysis.schema.json, with layout), generator/ (the picking, frozen) and the blueprint.
  --title / --caption: the words the film was made with (its default and demo values); --preview: that film, as the
  template's demo video. template_author_check / adu-motion template check then check and pack it.`,
  describe: `adu-motion reverse describe <blueprint.json>

  The template's slots in one record: each footage slot (or run of flash slots) with what it asks for, each text and
  caption slot with its colour, timing and how many letters fit, the music, and what stays fixed. Exit 1 when the
  blueprint's slots do not validate.`,
};

/** @typedef {{ code: number, lines: string[] }} Result */
/** @typedef {{ verb: string, args: string[] }} Plan */

const usage = (/** @type {string} */ why, /** @type {string} */ verb = '') => ({
  code: 2, lines: [JSON.stringify({ ok: false, error: `adu-motion reverse${verb ? ` ${verb}` : ''}: ${why}`, usage: verb ? VERB_HELP[verb] : REVERSE_HELP })],
});

/**
 * The command line read: the verb and the arguments video_reverse takes for it, or a usage problem (exit 2), or help.
 * @param {string[]} argv the words after `reverse`
 * @param {{ cwd?: string }} [o]
 * @returns {{ plan: Plan } | { result: Result }}
 */
export function parseReverseArgs(argv, { cwd = process.cwd() } = {}) {
  const [verb, ...rest] = argv;
  if (!verb || verb === '--help' || verb === '-h' || verb === 'help') return { result: { code: verb ? 0 : 2, lines: [REVERSE_HELP] } };
  if (!(verb in VERB_HELP)) return { result: usage(`no verb ${verb}: analyze, build, describe or template`) };
  if (rest.includes('--help') || rest.includes('-h')) return { result: { code: 0, lines: [VERB_HELP[/** @type {keyof VERB_HELP} */ (verb)]] } };
  /** @type {Record<string, string[]>} */
  const flags = {};
  const positional = [];
  const takes = { analyze: ['--out'], build: ['--assets', '--text', '--caption', '--music', '--out'], describe: [],
    template: ['--id', '--name', '--out', '--title', '--caption', '--version', '--preview', '--summary'] }[verb] ?? [];
  const repeat = new Set(['--text', '--caption', '--title']);
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    const eq = a.startsWith('--') ? a.indexOf('=') : -1;
    const name = eq > 0 ? a.slice(0, eq) : a;
    if (name.startsWith('--')) {
      if (!takes.includes(name)) return { result: usage(`unknown option ${name}`, verb) };
      const value = eq > 0 ? a.slice(eq + 1) : rest[++i];
      if (value === undefined || (eq < 0 && value.startsWith('--'))) return { result: usage(`${name} needs a value`, verb) };
      if (flags[name] && !repeat.has(name)) return { result: usage(`${name} given twice`, verb) };
      (flags[name] ??= []).push(value);
    } else positional.push(a);
  }
  if (positional.length !== 1) return { result: usage(positional.length ? `one ${verb === 'analyze' ? 'reference' : 'blueprint'} at a time (got ${positional.length})` : `the ${verb === 'analyze' ? 'reference video' : 'blueprint.json'} is missing`, verb) };
  const file = resolve(cwd, positional[0]);
  const at = (/** @type {string} */ k) => (flags[k] ? resolve(cwd, flags[k][0]) : null);
  if (verb === 'analyze') {
    const out = at('--out') ?? resolve(cwd, `${positional[0].split(/[\\/]/).pop()?.replace(/\.[^.]+$/, '') || 'reference'}.reverse`);
    return { plan: { verb, args: ['analyze', file, '--out', out] } };
  }
  if (verb === 'describe') return { plan: { verb, args: ['describe', file] } };
  if (verb === 'template') {
    for (const k of ['--id', '--name', '--out']) if (!flags[k]) return { result: usage(`${k} is missing`, verb) };
    const args = ['template', file, '--id', flags['--id'][0], '--name', flags['--name'][0], '--out', /** @type {string} */ (at('--out'))];
    for (const t of flags['--title'] ?? []) args.push('--title', t);
    for (const c of flags['--caption'] ?? []) args.push('--caption', c);
    if (flags['--version']) args.push('--version', flags['--version'][0]);
    if (flags['--summary']) args.push('--summary', flags['--summary'][0]);
    if (flags['--preview']) args.push('--preview', /** @type {string} */ (at('--preview')));
    return { plan: { verb, args } };
  }
  if (!flags['--assets']) return { result: usage('--assets <footage dir> is missing', verb) };
  if (!flags['--out']) return { result: usage('--out <project dir> is missing', verb) };
  const args = ['build', file, '--assets', /** @type {string} */ (at('--assets')), '--out', /** @type {string} */ (at('--out'))];
  for (const t of flags['--text'] ?? []) args.push('--text', t);
  for (const c of flags['--caption'] ?? []) args.push('--caption', c);
  if (flags['--music']) args.push('--music', /** @type {string} */ (at('--music')));
  return { plan: { verb, args } };
}

/**
 * The Python and backend to run video_reverse with (see the header), and the environment to run it in.
 * @param {{ packageDir?: string, env?: NodeJS.ProcessEnv, platform?: NodeJS.Platform, exists?: (p: string) => boolean }} [o]
 * @returns {{ python: string, backend: string, env: NodeJS.ProcessEnv, how: string } | { error: string }}
 */
export function resolveReverseRuntime({ packageDir = PACKAGE_DIR, env = process.env, platform = process.platform, exists = existsSync } = {}) {
  const win = platform === 'win32';
  const P = win ? win32 : posix;  // the layout's own separators, whatever runs the test
  const j = (/** @type {string[]} */ ...p) => P.join(...p);
  const up = P.dirname(packageDir);
  const hasModule = (/** @type {string} */ dir) => exists(j(dir, 'video_reverse', '__main__.py'));
  const packaged = hasModule(j(up, 'backend'));
  const backend = env.ADUDIR_REVERSE_BACKEND || (packaged ? j(up, 'backend') : j(P.dirname(up), 'backend'));
  if (!hasModule(backend)) return { error: `video_reverse is not in ${backend} (set ADUDIR_REVERSE_BACKEND to the backend folder)` };
  /** @type {string | null} */
  let python = env.ADUDIR_REVERSE_PYTHON || null;
  let how = python ? 'ADUDIR_REVERSE_PYTHON' : '';
  /** @type {string | null} */
  let home = null;
  const embedded = (/** @type {string} */ dir) => (win ? j(dir, 'python.exe') : j(dir, 'bin', 'python3'));
  if (!python && packaged) {
    const appData = env.ADUDIR_APP_DATA_DIR;
    for (const dir of [j(up, 'python'), ...(appData && platform !== 'darwin' ? [j(appData, 'python')] : [])]) {
      if (exists(embedded(dir))) { python = embedded(dir); home = win ? null : dir; how = 'the app\'s bundled Python'; break; }
    }
    if (!python) return { error: `the app's Python runtime is missing (${embedded(j(up, 'python'))}): repair the installation` };
  }
  if (!python) {
    const venv = win ? j(backend, '.venv', 'Scripts', 'python.exe') : j(backend, '.venv', 'bin', 'python');
    const embed = embedded(j(P.dirname(up), 'python-embed'));
    if (exists(venv)) { python = venv; how = 'the backend\'s .venv'; }
    else if (exists(embed)) { python = embed; how = 'python-embed'; }
    else { python = win ? 'python' : 'python3'; how = 'the PATH'; }
  }
  /** @type {NodeJS.ProcessEnv} */
  const out = {};
  for (const [k, v] of Object.entries(env)) if (!/^PYTHON(HOME|PATH|SAFEPATH)$/i.test(k)) out[k] = v;
  const cache = env.ADUDIR_APP_DATA_DIR ? j(env.ADUDIR_APP_DATA_DIR, 'video-reverse-cache') : j(tmpdir(), 'adudir-video-reverse-cache');
  Object.assign(out, { PYTHONDONTWRITEBYTECODE: '1', PYTHONNOUSERSITE: '1', PYTHONUNBUFFERED: '1', PYTHONIOENCODING: 'utf-8',
    PYTHONPYCACHEPREFIX: j(cache, 'pycache'), NUMBA_CACHE_DIR: j(cache, 'numba') });
  if (home) out.PYTHONHOME = home;
  return { python, backend, env: out, how };
}

/** Python's arguments: video_reverse run as __main__ with the backend first on sys.path (see the header). */
export function pythonArgs(/** @type {string} */ backend, /** @type {string[]} */ args) {
  const code = `import sys; sys.path.insert(0, ${JSON.stringify(backend)}); import runpy; runpy.run_module("video_reverse", run_name="__main__", alter_sys=True)`;
  return ['-u', '-c', code, ...args];
}

/**
 * @param {string[]} argv the words after `reverse`
 * @param {{ cwd?: string, runtime?: ReturnType<typeof resolveReverseRuntime>, spawnImpl?: typeof spawn }} [o]
 * @returns {Promise<Result>}
 */
export async function reverseCommand(argv, { cwd = process.cwd(), runtime, spawnImpl = spawn } = {}) {
  const parsed = parseReverseArgs(argv, { cwd });
  if ('result' in parsed) return parsed.result;
  const { plan } = parsed;
  const rt = runtime ?? resolveReverseRuntime();
  if ('error' in rt) return { code: 1, lines: [JSON.stringify({ ok: false, error: `adu-motion reverse: ${rt.error}` })] };
  try { mkdirSync(/** @type {string} */ (rt.env.NUMBA_CACHE_DIR), { recursive: true }); } catch { /* numba says so itself */ }
  return new Promise((done) => {
    const child = spawnImpl(rt.python, pythonArgs(rt.backend, plan.args), { cwd, env: rt.env, stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true });
    /* stopped (a tool call cancelled: adu-motion mcp sends SIGTERM): Python stops too, not left measuring on its own */
    const stop = () => { child.kill('SIGTERM'); };
    process.once('SIGTERM', stop);
    child.on('close', () => process.off('SIGTERM', stop));
    let stdout = '';
    child.stdout?.setEncoding('utf8');
    child.stdout?.on('data', (/** @type {string} */ s) => { stdout += s; });
    child.on('error', (e) => done({ code: 1, lines: [JSON.stringify({ ok: false, error: `adu-motion reverse: could not start ${rt.python} (${rt.how}): ${e.message}` })] }));
    child.on('close', (code) => {
      const text = stdout.trim();
      let json = null;
      try { json = text ? JSON.parse(text) : null; } catch { /* not JSON: wrapped below */ }
      if (json && typeof json === 'object') return done({ code: code ?? 1, lines: [JSON.stringify(json, null, 1)] });
      done({ code: code || 1, lines: [JSON.stringify({ ok: false, error: `adu-motion reverse ${plan.verb}: video_reverse exited ${code} without a JSON answer`, output: text.slice(-2000) })] });
    });
  });
}
