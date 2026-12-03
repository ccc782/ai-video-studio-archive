// @ts-check
// ADuDir (EP41 report P1): which engine drew a project, an engine kept for it, and two engines' films of it compared.
//
//   adu-motion engine                     this engine, the project's pin, the engines its last renders were drawn by
//   adu-motion engine pin <commit|current>   render and look run that engine for this project (`unpin` ends it)
//   adu-motion engine compare <A> [B|current] [a-b]   the project drawn by both, frame by frame: the shots that differ
//
// An engine of another commit is taken from the repository (git archive of packages/motion-studio) into the machine's
// folder (~/.adudir-machine/engines/<commit>), its modules from this checkout's node_modules. An installed app has no
// repository: it runs only its own engine, and says so.
import { gitProgram } from './adudir-git.mjs';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { codeDigest, gitCommit, PACKAGE_DIR } from './adudir-code-identity.mjs';
import { machineDir } from './adudir-machine-queue.mjs';
import { readFilmFile, kindOf, FILM_FILE } from './film-doc.mjs';
import { removeTree } from './remove-tree.mjs';

const PIN = (/** @type {string} */ root) => join(root, '.adudir-motion', 'engine.json');
const BOOK = (/** @type {string} */ root) => join(root, '.adudir-motion', 'renders.jsonl');

/** This engine: its commit (null installed), its code's digest. */
export const engineNow = () => ({ commit: gitCommit(PACKAGE_DIR)?.commit ?? null, subject: gitCommit(PACKAGE_DIR)?.subject ?? null, digest: codeDigest() });

/** The repository this engine runs from, or null. */
function repo() {
  const git = gitProgram(); if (!git) return null;   // W0062: no usable git, no repository to run from
  const r = spawnSync(git, ['-C', PACKAGE_DIR, 'rev-parse', '--show-toplevel'], { encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : null;
}

/** A commit named in full (a short one, `current`, HEAD…). @param {string} name */
export function fullCommit(name) {
  if (name === 'current') return engineNow().commit;
  const top = repo();
  if (!top) return null;
  const r = spawnSync(/** @type {string} */ (gitProgram()), ['-C', top, 'rev-parse', '--verify', '--quiet', `${name}^{commit}`], { encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : null;
}

/** @param {string} root */
export const readPin = (root) => { try { const p = JSON.parse(readFileSync(PIN(root), 'utf8')); return typeof p.commit === 'string' ? p : null; } catch { return null; } };
/** @param {string} root @param {string | null} commit */
export function writePin(root, commit) {
  if (!commit) { rmSync(PIN(root), { force: true }); return null; }
  mkdirSync(join(root, '.adudir-motion'), { recursive: true });
  const pin = { commit, at: new Date().toISOString() };
  writeFileSync(PIN(root), `${JSON.stringify(pin, null, 1)}\n`);
  return pin;
}

/** The renders kept in the project's book, newest first. @param {string} root */
export function renders(root) {
  try { return readFileSync(BOOK(root), 'utf8').trim().split('\n').map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean).reverse(); } catch { return []; }
}

/**
 * The adu-motion command of the engine at `commit`, taken out of the repository once (the machine keeps it); null when
 * there is no repository or no such commit.
 * @param {string} commit
 */
export function engineBin(commit) {
  if (commit === engineNow().commit) return join(PACKAGE_DIR, 'bin', 'adu-motion.mjs');
  const top = repo();
  if (!top) return null;
  const dir = join(machineDir(), 'engines', commit);
  const bin = join(dir, 'packages', 'motion-studio', 'bin', 'adu-motion.mjs');
  if (existsSync(bin)) return bin;
  const part = `${dir}.${process.pid}.part`;
  removeTree(part);
  mkdirSync(part, { recursive: true });
  try {
    const tar = execFileSync(/** @type {string} */ (gitProgram()), ['-C', top, 'archive', '--format=tar', commit, 'packages/motion-studio'], { maxBuffer: 2 ** 31 });
    execFileSync('tar', ['-x', '-C', part], { input: tar });
    /* its modules: this checkout's (the package's own, and the repository's for those hoisted there) */
    for (const [from, to] of [[join(PACKAGE_DIR, 'node_modules'), join(part, 'packages', 'motion-studio', 'node_modules')], [join(top, 'node_modules'), join(part, 'node_modules')]]) {
      if (existsSync(from)) symlinkSync(realpathSync(from), to);
    }
    /* the editor it serves, built: this checkout's (a render draws no editor) */
    const dist = join(PACKAGE_DIR, 'studio', 'ui', 'dist'), there = join(part, 'packages', 'motion-studio', 'studio', 'ui', 'dist');
    if (existsSync(dist) && !existsSync(there)) symlinkSync(realpathSync(dist), there);
    mkdirSync(join(machineDir(), 'engines'), { recursive: true });
    renameSync(part, dir);
  } catch (e) { removeTree(part); if (!existsSync(bin)) throw e; }
  return bin;
}

/**
 * The film's clips that show pictures, with where they are: to say which shots frames that differ belong to.
 * @param {string} root
 */
export function shotsOf(root) {
  try {
    const doc = readFilmFile(readFileSync(join(root, FILM_FILE), 'utf8')).doc;
    /** @type {{ id: string, src: string, at: number, end: number }[]} */
    const out = [];
    for (const track of doc?.tracks ?? []) {
      if (track.hidden) continue;
      /* a clip whose place is not written follows the one before it on its track */
      let cursor = 0;
      for (const c of track.clips) {
        const t = c.time, speed = Number(c.speed) > 0 ? Number(c.speed) : 1;
        const at = typeof c.at === 'number' ? c.at : cursor;
        const end = Array.isArray(t) && t.length === 2 ? at + (t[1] - t[0]) / speed : Infinity;
        cursor = end;
        if (c.hidden || kindOf(c) === 'sound') continue;
        out.push({ id: c.id, src: c.src, at, end });
      }
    }
    return out;
  } catch { return []; }
}

/**
 * Two films of the same stretch compared frame by frame (PSNR): the stretches where they differ, and the shots there.
 * Two renders by one engine differ by a little where a page draws by chance (3D, video): under `floor` dB is a difference.
 * @param {string} a @param {string} b @param {{ fps: number, from: number, shots: { id: string, at: number, end: number }[], floor?: number }} o
 */
export function compareFilms(a, b, { fps, from, shots, floor = 40 }) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', a, '-i', b, '-lavfi', '[0:v][1:v]psnr=stats_file=-', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 2 ** 28 });
  const psnr = [...String(r.stdout).matchAll(/psnr_avg:([0-9.]+|inf)/g)].map((m) => (m[1] === 'inf' ? Infinity : Number(m[1])));
  /** @type {{ from: number, to: number, frames: number, worst: number, shots: string[] }[]} */
  const stretches = [];
  psnr.forEach((p, i) => {
    if (p >= floor) return;
    const t = from + i / fps, last = stretches.at(-1);
    if (last && t - last.to <= 2 / fps) { last.to = t + 1 / fps; last.frames++; last.worst = Math.min(last.worst, p); }
    else stretches.push({ from: t, to: t + 1 / fps, frames: 1, worst: p, shots: [] });
  });
  for (const s of stretches) s.shots = shots.filter((c) => c.at < s.to && c.end > s.from).map((c) => c.id);
  return { frames: psnr.length, differing: stretches.reduce((n, s) => n + s.frames, 0), stretches };
}

/**
 * Run an engine's command for this project, its browsers taken from the machine's queue by this engine (one older than
 * the queue, 3752b8b10, would not ask): as many as the queue gives it, told by --workers (every engine's render takes
 * it); an engine whose command does not take --workers is held for its own default. The engine runs inside that lease
 * (ADUDIR_MACHINE_LEASE): one that knows the queue takes nothing more. Returns its exit status.
 * @param {string} bin @param {string[]} args the command and its arguments @param {{ label?: string, env?: NodeJS.ProcessEnv, stdio?: any }} [o]
 */
export async function runEngine(bin, args, { label, env = process.env, stdio = 'inherit' } = {}) {
  const { acquire } = await import('./adudir-machine-queue.mjs');
  const { defaultWorkers } = await import('./render.mjs');
  const takes = (() => { try { return /workers:\s*\{\s*type/.test(readFileSync(bin, 'utf8')); } catch { return false; } })();
  const draws = args[0] === 'render' && !args.includes('--status') && !args.some((a) => a.startsWith('--check'));
  const at = args.indexOf('--workers');
  const asked = at >= 0 ? Number(args[at + 1]) : NaN;
  const wanted = !draws ? 1 : Number.isInteger(asked) && asked > 0 ? asked : defaultWorkers();
  const lease = await acquire({ label: label ?? `${args[0]} (engine ${bin.split(/[\\/]engines[\\/]/)[1]?.slice(0, 9) ?? 'pinned'})`, browsers: wanted, env, dir: machineDir(env), say: (line) => console.error(`  ${line}`) });
  try {
    /* options this engine has that that one does not (--report, --verify, --stack…): left out, and said */
    let run = [...args];
    const source = (() => { try { return readFileSync(bin, 'utf8'); } catch { return ''; } })();
    const knows = new Set([...source.matchAll(/['"]?([a-z][a-z0-9-]*)['"]?:\s*\{\s*type:/g)].map((m) => m[1]));
    if (knows.size) {
      const VALUED = new Set(['check', 'stack', 'out', 'fps', 'scale', 'samples', 'shutter', 'workers', 'count', 'frame-quality', 'wait-for-workers']);
      const dropped = [];
      run = run.filter((a, i) => {
        if (i > 0 && run[i - 1].startsWith('--') && !run[i - 1].includes('=') && VALUED.has(run[i - 1].slice(2)) && !knows.has(run[i - 1].slice(2))) return false;
        if (!a.startsWith('--')) return true;
        const name = a.slice(2).split('=')[0];
        if (knows.has(name) || name === 'help') return true;
        dropped.push(a);
        return false;
      });
      if (dropped.length) console.error(`  that engine has no ${dropped.join(', ')}: left out`);
    }
    const w = run.indexOf('--workers');
    if (draws && takes) run = w >= 0 ? run.map((a, i) => (i === w + 1 ? String(lease.browsers) : a)) : [...run, '--workers', String(lease.browsers)];
    const r = spawnSync(process.execPath, [bin, ...run], { stdio, env: { ...env, ADUDIR_MACHINE_LEASE: env.ADUDIR_MACHINE_LEASE ?? '1', ADUDIR_MACHINE_BROWSERS: String(lease.browsers) } });
    return r.status ?? 1;
  } finally { lease.release(); }
}
