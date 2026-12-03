// @ts-check
/**
 * EP41: the Studios the command line started on this machine (`studio/server/main.mjs`: a supervisor and its worker),
 * whichever checkout or home they run from, for `adu-motion status` and `adu-motion studio stop [--all]`. The desktop
 * app's engine (adudir-engine.mjs, inside the app) is not one of them: it lives and ends with the app.
 *
 * A Studio started by a command stops by itself after 10 unused minutes (server.mjs `idleQuitMs`); these are for the
 * ones started before that, or kept busy, or to stop now.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

/* the script, as the last of the command (a shell line that names it somewhere is not a Studio) */
const MAIN = /[\\/]studio[\\/]server[\\/]main\.mjs\s*$/;

/**
 * @typedef {{ pid: number, worker: number | null, elapsed: string, seconds: number, code: string, home: string,
 *   cwd: string | null, origin: string | null, key: string | null }} Standalone
 */

/** `[[dd-]hh:]mm:ss` as seconds. @param {string} etime */
export function etimeSeconds(etime) {
  const [days, rest] = etime.includes('-') ? etime.split('-') : ['0', etime];
  return Number(days) * 86400 + rest.split(':').map(Number).reduce((a, v) => a * 60 + v, 0);
}

/** How long, as a person reads it. @param {number} s */
export const lasted = (s) => (s >= 86400 ? `${Math.floor(s / 86400)} d ${Math.floor((s % 86400) / 3600)} h`
  : s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min` : s >= 60 ? `${Math.floor(s / 60)} min` : `${s} s`);

/**
 * The supervisors (with their worker) among `ps` lines `pid ppid etime command`: a main.mjs process whose parent is
 * not one (a worker alone, its supervisor gone, is listed as itself).
 * @param {string} table
 * @returns {{ pid: number, worker: number | null, elapsed: string, seconds: number, code: string }[]}
 */
export function studiosIn(table) {
  const rows = table.split('\n').map((line) => /^\s*(\d+)\s+(\d+)\s+(\S+)\s+(.*)$/.exec(line)).filter((m) => m && MAIN.test(m[4]))
    .map((m) => ({ pid: Number(m?.[1]), ppid: Number(m?.[2]), elapsed: String(m?.[3]), command: String(m?.[4]) }));
  const pids = new Set(rows.map((r) => r.pid));
  return rows.filter((r) => !pids.has(r.ppid)).map((r) => {
    /* the package folder: the script's path (absolute, and maybe with spaces), after the program's */
    const before = r.command.slice(0, r.command.search(MAIN));
    const start = before.lastIndexOf(' /');
    return { pid: r.pid, worker: rows.find((w) => w.ppid === r.pid)?.pid ?? null, elapsed: r.elapsed, seconds: etimeSeconds(r.elapsed),
      code: start >= 0 ? before.slice(start + 1) : before };
  });
}

/** One process's ADUDIR_MOTION_HOME (its environment, as `ps eww` shows this user's), else the default home. @param {number} pid */
function homeOf(pid) {
  const r = spawnSync('ps', ['eww', '-o', 'command=', '-p', String(pid)], { encoding: 'utf8' });
  const m = /\bADUDIR_MOTION_HOME=(.*?)(?=\s[A-Z_][A-Z0-9_]*=|$)/.exec(r.stdout ?? '');
  return m?.[1]?.trim() || join(homedir(), '.adudir-motion');
}

/** A process's working folder. @param {number} pid */
function cwdOf(pid) {
  const r = spawnSync('lsof', ['-a', '-p', String(pid), '-d', 'cwd', '-Fn'], { encoding: 'utf8' });
  return (r.stdout ?? '').split('\n').find((l) => l.startsWith('n'))?.slice(1) ?? null;
}

/**
 * Every Studio the command line started on this machine, this user's, with where it listens when its home's run.json
 * names it. On Windows none are found this way ([]): `adu-motion studio stop` stops this home's.
 * @returns {Standalone[]}
 */
export function standaloneStudios() {
  if (process.platform === 'win32') return [];
  const r = spawnSync('ps', ['-Ao', 'pid=,ppid=,etime=,command='], { encoding: 'utf8', maxBuffer: 16 * 2 ** 20 });
  return studiosIn(r.stdout ?? '').map((s) => {
    const home = homeOf(s.worker ?? s.pid);
    /** @type {any} */
    let run = null;
    try { run = JSON.parse(readFileSync(join(home, 'run.json'), 'utf8')); } catch { /* none */ }
    const named = run && (run.pid === s.worker || run.pid === s.pid || run.supervisor === s.pid);
    return { ...s, home, cwd: cwdOf(s.pid), origin: named ? run.origin : null, key: named ? run.key : null };
  });
}

/**
 * Stop one: asked to quit when nothing is being exported or made (it says so otherwise), else ended (SIGTERM to its
 * supervisor, which stops its worker). @param {Standalone} s
 * @returns {Promise<{ stopped: boolean, why?: string }>}
 */
export async function stopStudio(s) {
  if (s.origin && s.key) {
    try {
      const res = await fetch(`${s.origin}/api/quit`, { method: 'POST', headers: { 'x-studio-key': s.key, 'content-type': 'application/json' },
        body: JSON.stringify({ whenIdle: true }), signal: AbortSignal.timeout(5000) });
      const said = /** @type {any} */ (await res.json().catch(() => ({})));
      if (res.status === 409) return { stopped: false, why: said.error ?? 'busy' };
      if (res.status === 423) return { stopped: false, why: said.error ?? 'kept by an app' };
      if (res.ok) return { stopped: true };
    } catch { /* not answering: ended below */ }
  }
  try { process.kill(s.pid, 'SIGTERM'); return { stopped: true }; } catch (e) { return { stopped: false, why: /** @type {Error} */ (e).message }; }
}

/** The lines `adu-motion status` shows for them. @param {Standalone[]} list @param {string} run */
export function studioLines(list, run = 'adu-motion') {
  if (!list.length) return ['engines  no background engine started by a command is running on this machine'];
  const lines = [`engines  ${list.length} background engine(s) started by a command on this machine (each stops after 10 unused minutes; \`${run} studio stop --all\` stops them now):`];
  for (const s of list) lines.push(`         · pid ${s.pid} · up ${lasted(s.seconds)}${s.origin ? ` · ${s.origin}` : ''} · in ${s.cwd ?? '?'} · code ${s.code || '?'}${s.home !== join(homedir(), '.adudir-motion') ? ` · home ${s.home}` : ''}`);
  return lines;
}

/**
 * `adu-motion studio stop [--all]`: this home's Studio the command started (the one the CLI uses), or with --all every
 * one on this machine. The desktop app's engine is never stopped.
 * @param {{ all?: boolean, run?: string }} options
 */
export async function studioStopCommand({ all = false, run = 'adu-motion' } = {}) {
  const { studioHome } = await import('./server/projects.mjs');
  const list = standaloneStudios();
  const mine = join(studioHome());
  const chosen = all ? list : list.filter((s) => s.home === mine);
  if (!chosen.length) return { code: 0, lines: [all ? 'no background engine started by a command is running' : `no background engine started by a command for this home (${mine}); \`${run} studio stop --all\` for every one`] };
  const lines = [];
  let failed = 0;
  for (const s of chosen) {
    const r = await stopStudio(s);
    if (!r.stopped) failed++;
    lines.push(`${r.stopped ? '✓ stopped' : '✗ kept'} pid ${s.pid} (up ${lasted(s.seconds)}, in ${s.cwd ?? '?'})${r.why ? `: ${r.why}` : ''}`);
  }
  return { code: failed ? 1 : 0, lines };
}
