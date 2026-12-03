// @ts-check
// ADuDir (EP41 report P1, c5): one queue for the whole computer. Renders from every window, Studio's exports, the
// desktop app's engine, a test instance and an evaluation each run their own browsers; each counted only its own, so
// together they ran the machine out of memory (a4's v5 and v7 renders, a2's evaluations, stopped by the system). Here
// every one takes a lease from one place before it starts browsers: browsers and memory, in a folder every process on
// the machine sees (~/.adudir-machine, ADUDIR_MACHINE_DIR names another). A lease is a file; a process that ended
// leaves one that no longer counts. What does not fit waits, and says for whom.
//
//   adu-motion queue                         who holds what, and what is free
//   adu-motion queue limit <n> [--for 2h]    at most n browsers on the machine for a while (a quiet period); off ends it
//   adu-motion queue run --browsers n -- …   a command that runs browsers of its own (an evaluation) holds n
//   adu-motion queue history [n]             who held the machine, how much, from when to when (history.jsonl)
import { appendFileSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { cpus, homedir, loadavg } from 'node:os';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { motionResourcePolicy } from './adudir-resource-budget.mjs';
import { removeTree } from './remove-tree.mjs';

const GiB = 2 ** 30;
export const machineDir = (env = process.env) => env.ADUDIR_MACHINE_DIR || join(homedir(), '.adudir-machine');

/** Whether a process runs. @param {number} pid */
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return /** @type {any} */ (e).code === 'EPERM'; } };

/** @typedef {{ id: string, pid: number, label: string, browsers: number, bytes: number, started: number, cwd: string, kind: string, cmd?: string, priority?: Priority }} Lease */
/** @typedef {'user' | 'assistant' | 'test' | 'background'} Priority */

/**
 * 总负责 11-14 (用户卡在「准备工程 · 排队中，等 23 HLG export rerun」): what the person started in the desktop app (opening or
 * preparing a project, its preview, an export) never waits for a window's or a test's work. Each lease has a priority —
 * user, then assistant (an outside assistant's or 阿杜's command), then test (an evaluation instance, `queue run`) — and
 * one waits only for work of its own priority or above; a person's work that starts pauses the tests running (their
 * processes stopped, and let go on when it ends). ADUDIR_QUEUE_PRIORITY names it; else an evaluation is a test, a named
 * assistant an assistant, the rest the person's. A lease of before this has none: the person's (it waits as it did).
 */
/* 总指挥 11-15: and below them all, background (the editor's idle pre-render): it takes only free room and gives way first */
export const RANKS = Object.freeze({ user: 0, assistant: 1, test: 2, background: 3 });
/** @param {NodeJS.ProcessEnv} [env] @returns {Priority} */
export function priorityOf(env = process.env) {
  const named = env.ADUDIR_QUEUE_PRIORITY;
  if (named === 'user' || named === 'assistant' || named === 'test' || named === 'background') return named;
  if (env.ADUDIR_PURPOSE === 'eval' || env.ADUDIR_PURPOSE === 'smoke') return 'test';
  if (env.ADUDIR_ASSISTANT_NAME?.trim()) return 'assistant';
  return 'user';
}
/** @param {Pick<Lease, 'priority' | 'cmd'>} l */
export const rankOf = (l) => RANKS[/** @type {Priority} */ (l.priority)]
  /* a lease of an older engine says no priority: a command run in the queue (`adu-motion queue run`) is a window's test */
  ?? (/(^|[\\/\s])adu-motion(\.mjs)? queue\b/.test(/** @type {any} */ (l).cmd ?? '') ? RANKS.test : RANKS.user);
/** The leases that count for work of `rank`: its own priority and above (the others give way to it). @param {Lease[]} held @param {number} rank */
export const countedFor = (held, rank) => held.filter((l) => rankOf(l) <= rank);

/** ADuDir (EP41, c5 11-09): the history kept: the last 7 days, at most 5000 leases. */
const HISTORY_DAYS = 7, HISTORY_LINES = 5000;

/**
 * A lease that ended, written to the machine's history (history.jsonl): who held it (its process, label, folder, the
 * command), how many browsers, from when to when, and how it ended (released, or its process gone). Trimmed to the
 * last 7 days and 5000 leases once the file grows.
 * @param {string} dir @param {Lease} lease @param {'released' | 'gone'} how @param {number} [ended]
 */
export function noteEnded(dir, lease, how, ended = Date.now()) {
  const file = join(dir, 'history.jsonl');
  try {
    mkdirSync(dir, { recursive: true });
    appendFileSync(file, `${JSON.stringify({ id: lease.id, pid: lease.pid, label: lease.label, kind: lease.kind, browsers: lease.browsers, cwd: lease.cwd, cmd: lease.cmd ?? null, started: lease.started, ended, how })}\n`);
    if (statSync(file).size > 256 * 1024) trimHistory(file, ended);
  } catch { /* a history it cannot write: the queue works without it */ }
}

/** @param {string} file @param {number} now */
function trimHistory(file, now) {
  const lines = readFileSync(file, 'utf8').split('\n').filter(Boolean);
  const since = now - HISTORY_DAYS * 86400_000;
  const kept = lines.filter((l) => { try { return JSON.parse(l).ended >= since; } catch { return false; } }).slice(-HISTORY_LINES);
  if (kept.length === lines.length) return;
  writeFileSync(`${file}.${process.pid}.part`, kept.length ? `${kept.join('\n')}\n` : '');
  renameSync(`${file}.${process.pid}.part`, file);
}

/** The history's last `n` leases, oldest first. @param {string} [dir] @param {number} [n] */
export function history(dir = machineDir(), n = 50) {
  try { return readFileSync(join(dir, 'history.jsonl'), 'utf8').split('\n').filter(Boolean).slice(-n).map((l) => JSON.parse(l)); } catch { return []; }
}

/** A lease as said where someone waits: its label, browsers, process and since when. @param {Lease} l */
export const holder = (l) => `${l.label} (${l.browsers} browser${l.browsers === 1 ? '' : 's'}, pid ${l.pid}, since ${new Date(l.started).toTimeString().slice(0, 5)})`;

/** The leases held now (those of processes that ended removed). @param {string} [dir] @returns {Lease[]} */
export function leases(dir = machineDir()) {
  /* 总负责 11-14: what a person's work paused, and it died without letting go: let go on */
  resumeOrphans(dir);
  const at = join(dir, 'leases');
  let names = [];
  try { names = readdirSync(at).filter((n) => n.endsWith('.json')); } catch { return []; }
  /** @type {Lease[]} */
  const out = [];
  for (const n of names) {
    try {
      const l = JSON.parse(readFileSync(join(at, n), 'utf8'));
      if (alive(l.pid)) out.push(l);
      /* its process ended without letting go (killed): into the history once, by whoever removes its file */
      else { let removed = false; try { unlinkSync(join(at, n)); removed = true; } catch { /* another took it */ } if (removed) noteEnded(dir, l, 'gone'); }
    } catch { /* being written */ }
  }
  return out;
}

/**
 * ADuDir (C16 AD-17): memory a long-lived process of someone else's holds (the deep-production agent's serve, started by
 * the desktop app): a memory-only lease in that process's name, at once (it does not wait: the process runs already),
 * kept while it runs and gone with it (a lease of a process that ended counts no more). One per process and label:
 * held again, it is replaced. Returns its release.
 * @param {{ pid: number, bytes: number, label: string, dir?: string }} o
 */
export function hold({ pid, bytes, label, dir = machineDir() }) {
  if (!(Number.isInteger(pid) && pid > 0) || !alive(pid)) throw new Error(`queue hold: no process ${pid}`);
  if (!(bytes > 0)) throw new Error('queue hold: a size of memory is needed (--memory <GB>)');
  const at = join(dir, 'leases');
  const id = `held-${pid}-${label.replace(/[^a-z0-9]+/gi, '-').toLowerCase().slice(0, 40)}`;
  const file = join(at, `${pid}-${id}.json`);
  /** @type {Lease} */
  const lease = { id, pid, label, browsers: 0, bytes, started: Date.now(), cwd: process.cwd(), kind: 'held' };
  locked(dir, () => { mkdirSync(at, { recursive: true }); writeFileSync(`${file}.part`, JSON.stringify(lease)); renameSync(`${file}.part`, file); });
  return { release: () => { rmSync(file, { force: true }); noteEnded(dir, lease, 'released'); } };
}

/** The machine's cap for now, if one was set and has not ended. @param {string} [dir] */
export function limitNow(dir = machineDir()) {
  try {
    const l = JSON.parse(readFileSync(join(dir, 'limit.json'), 'utf8'));
    if (l.until && Date.now() > l.until) { rmSync(join(dir, 'limit.json'), { force: true }); return null; }
    return Number.isInteger(l.browsers) && l.browsers > 0 ? l : null;
  } catch { return null; }
}

/** What the machine has: browsers (the policy's, or the cap) and memory for them. @param {string} [dir] */
export function capacity(dir = machineDir()) {
  const policy = motionResourcePolicy();
  const cap = limitNow(dir);
  return { browsers: cap ? Math.min(cap.browsers, policy.units) : policy.units, bytes: Math.max(3 * GiB, policy.memory - policy.hostBytes), cap, policy };
}

/** Run `work` holding the machine's lock (a folder made whole or not at all; one left by a process that died goes). @param {string} dir @param {() => any} work */
function locked(dir, work) {
  const lock = join(dir, 'lock');
  mkdirSync(dir, { recursive: true });
  for (let i = 0; ; i++) {
    try { mkdirSync(lock); break; } catch (e) {
      if (/** @type {any} */ (e).code !== 'EEXIST') throw e;
      try { if (Date.now() - statSync(lock).mtimeMs > 10_000) removeTree(lock); } catch { /* gone */ }
      if (i > 200) throw new Error('the machine queue is locked');
      const until = Date.now() + 25; while (Date.now() < until) { /* a moment */ }
    }
  }
  try { return work(); } finally { removeTree(lock); }
}

/**
 * 总负责 11-13 (用户：本机同一时间只跑一个渲染、导出或 4K 分析；全量测试和 tsc 跟渲染错开): the kinds that run one at a time
 * on the machine — a render or export (`render`), a command run in the queue (`other`: browsers of its own; `heavy`: a
 * type check, a test suite, a 4K analysis, a deep run). One waits while another of them is held by a process that is not
 * its own ancestor (a render started inside `queue run` is that run's). Not: `preview` (gives way instead), `ffmpeg`,
 * `held` (a serve's memory).
 */
export const HEAVY_KINDS = new Set(['render', 'other', 'heavy']);
/** How loaded the machine is when the preview's background renders do not start: its 1-minute load over its cores. */
export const BUSY_LOAD = 1.5;

/** This process and those it was started from (`ps`; none on Windows). */
let ancestry = /** @type {Set<number> | null} */ (null);
export function ancestors() {
  if (ancestry) return ancestry;
  const out = new Set([process.pid]);
  if (process.platform !== 'win32') {
    let pid = process.ppid;
    for (let i = 0; i < 16 && pid > 1 && !out.has(pid); i++) {
      out.add(pid);
      try { pid = Number(execFileSync('ps', ['-o', 'ppid=', '-p', String(pid)], { encoding: 'utf8', timeout: 2000 }).trim()); } catch { break; }
    }
  }
  return (ancestry = out);
}

/** The heavy work held by others (not this process or one it was started from). @param {Lease[]} held */
export const heavyOthers = (held, mine = ancestors(), rank = /** @type {number} */ (RANKS.test)) => held.filter((l) => HEAVY_KINDS.has(l.kind) && !mine.has(l.pid) && rankOf(l) <= rank);

/**
 * 总负责 11-13: whether the machine is too busy for work that gives way (the preview's background renders): another's
 * heavy work held, or a load over BUSY_LOAD × its cores.
 * 总负责 11-14: the person's preview does not give way to a test's work (paused for it), nor to the load it makes.
 * @param {Lease[]} held @param {{ load?: number, cores?: number, mine?: Set<number>, priority?: Priority }} [o]
 */
export function machineBusy(held, o = {}) {
  const rank = RANKS[o.priority ?? priorityOf()], load = o.load ?? loadavg()[0], cores = o.cores ?? Math.max(1, cpus().length);
  const tests = held.some((l) => rankOf(l) > rank && HEAVY_KINDS.has(l.kind));
  return heavyOthers(held, o.mine, rank).length > 0 || (!tests && load > BUSY_LOAD * cores);
}

/** How long a lease is waited for before who holds the machine is said. */
export const WAIT_SAID_MS = Number(process.env.ADUDIR_MACHINE_WAIT_SAID_MS) || 60_000;

/**
 * Take browsers from the machine: as many as `browsers` (at least `least`) with `perBrowser` bytes each, waiting while
 * fewer are free. Inside a command that holds a lease (`queue run`: ADUDIR_MACHINE_LEASE), that lease's browsers are
 * the most there are, and nothing more is taken.
 * @param {{ label: string, browsers: number, least?: number, perBrowser?: number, kind?: string, signal?: AbortSignal,
 *   say?: (line: string) => void, dir?: string, env?: NodeJS.ProcessEnv, saidAfter?: number, waitMs?: number,
 *   onWait?: (w: { waitedMs: number, held: Lease[] }) => void, bytes?: number, noWait?: boolean, load?: number, priority?: Priority }} o `load`: the
 *   machine's 1-minute load as given (tests), else read `browsers` 0 with `bytes`: memory only
 *   (a type check, a test suite, a build), waiting while others' leave less than that; `onWait`: told when it starts waiting and every 30 s
 *   after (AD-17 `queued`). `saidAfter`: ms
 *   waited before who holds the machine is said (WAIT_SAID_MS), then every 30 s. ADuDir (c5 11-09): `waitMs`, how long
 *   to wait for all `browsers` before starting with what is free (at least `least`); `grow` takes more later
 * @returns {Promise<{ browsers: number, waitedMs: number, release: () => void, resize: (browsers: number, perBrowser?: number) => number,
 *   grow: (browsers: number) => number, others: () => Lease[], room: () => number, inherited: boolean }>}
 */
export async function acquire({ label, browsers, least = 1, perBrowser = 3 * GiB, bytes = 0, kind = 'render', signal, say = () => {}, dir = machineDir(), env = process.env, saidAfter = WAIT_SAID_MS, waitMs = 0, onWait, noWait = false, load, priority = priorityOf(env) }) {
  if (env.ADUDIR_MACHINE_LEASE) {
    const held = Number(env.ADUDIR_MACHINE_BROWSERS) || 1;
    const n = Math.max(1, Math.min(browsers, held));
    const lease = { browsers: n, waitedMs: 0, release: () => {}, inherited: true, others: () => [], room: () => held,
      resize: (/** @type {number} */ b) => (lease.browsers = Math.max(1, Math.min(b, n))),
      /* inside a command's lease: as many as it holds, never more */
      grow: (/** @type {number} */ b) => (lease.browsers = Math.max(lease.browsers, Math.min(b, held))) };
    return lease;
  }
  const t0 = Date.now();
  const id = randomUUID();
  const rank = RANKS[/** @type {Priority} */ (priority)] ?? RANKS.user;
  let told = 0, toldWait = -Infinity;
  /* while it waits, work below it does not start ahead of it (waiting/<pid>-<id>.json) */
  const waitingFile = join(dir, 'waiting', `${process.pid}-${id}.json`);
  const stopWaiting = () => { try { rmSync(waitingFile, { force: true }); } catch { /* gone */ } };
  for (;;) {
    if (signal?.aborted) { stopWaiting(); throw signal.reason ?? new Error('cancelled'); }
    const got = locked(dir, () => {
      const all = leases(dir);
      /* only its own priority and above count; and a waiting one above it goes first */
      const held = countedFor(all, rank);
      if (waitingAbove(dir, rank, id)) return { wait: true, held: all.filter((l) => rankOf(l) < rank), room: capacity(dir), usedB: held.reduce((n, l) => n + l.browsers, 0), above: true };
      const room = capacity(dir);
      const usedB = held.reduce((n, l) => n + l.browsers, 0), usedBytes = held.reduce((n, l) => n + l.bytes, 0);
      /* ADuDir (c5 11-09): no browsers, only memory (tsc, a test suite, a build: `queue run --browsers 0 --memory N`):
         waits while the memory others set aside leaves less than `bytes`; the first on an empty machine starts */
      /* 总负责 11-13: heavy work one at a time; what gives way does not start while the machine is busy */
      if (noWait && machineBusy(all, { load, priority })) return { busy: true };
      if (!noWait && HEAVY_KINDS.has(kind) && heavyOthers(held, ancestors(), rank).length) return { wait: true, held: heavyOthers(held, ancestors(), rank), room, usedB, one: true };
      if (browsers === 0) {
        if (held.length && room.bytes - usedBytes < bytes) return { wait: true, held, room, usedB };
        /** @type {Lease} */
        const lease = { id, pid: process.pid, label, browsers: 0, bytes, started: Date.now(), cwd: process.cwd(), kind, priority, cmd: process.argv.slice(1, 3).join(' ').slice(0, 200) };
        mkdirSync(join(dir, 'leases'), { recursive: true });
        const file = join(dir, 'leases', `${process.pid}-${id}.json`);
        writeFileSync(`${file}.part`, JSON.stringify(lease)); renameSync(`${file}.part`, file);
        return { lease, file };
      }
      const free = Math.max(0, Math.min(room.browsers - usedB, Math.floor((room.bytes - usedBytes) / perBrowser)));
      /* c5 11-12: what gives way (the preview's background renders): only into room that is free now, never queued for it,
         never the first-on-an-empty-machine start whatever its estimate */
      if (noWait && free < browsers) return { busy: true };
      /* the first in an empty machine always starts (one browser at least), whatever its estimate */
      const n = held.length ? Math.min(browsers, free) : Math.max(1, Math.min(browsers, room.browsers));
      /* ADuDir (c5): all asked for while `waitMs` lasts, then what is free (one at least) */
      const need = Date.now() - t0 < waitMs ? browsers : least;
      if (n < Math.min(need, browsers) && held.length) return { wait: true, held, room, usedB };
      /** @type {Lease} */
      const lease = { id, pid: process.pid, label, browsers: n, bytes: n * perBrowser, started: Date.now(), cwd: process.cwd(), kind, priority, cmd: process.argv.slice(1, 3).join(' ').slice(0, 200) };
      mkdirSync(join(dir, 'leases'), { recursive: true });
      const file = join(dir, 'leases', `${process.pid}-${id}.json`);
      writeFileSync(`${file}.part`, JSON.stringify(lease)); renameSync(`${file}.part`, file);
      return { lease, file };
    });
    if ('busy' in got) { stopWaiting(); throw Object.assign(new Error('the machine is busy: given way'), { code: 'MACHINE_BUSY' }); }
    if (!('wait' in got)) {
      stopWaiting();
      let ended = false;
      /* the person's work: the tests running pause for it, and go on when it ends */
      const paused = rank === RANKS.user && (HEAVY_KINDS.has(kind) || browsers > 0) ? pauseBelow(dir, got.lease) : [];
      const release = () => { if (ended) return; ended = true; rmSync(got.file, { force: true }); process.removeListener('exit', release); noteEnded(dir, got.lease, 'released'); resumePaused(dir, got.lease.id, paused); };
      process.once('exit', release);
      const lease = got.lease;
      /* fewer browsers, or more memory each (a render that draws 4 moments a page): never more browsers than taken */
      const resize = (/** @type {number} */ b, /** @type {number} */ per = lease.bytes / lease.browsers) => {
        const n = Math.max(1, Math.min(b, lease.browsers));
        locked(dir, () => { lease.browsers = n; lease.bytes = n * per; writeFileSync(`${got.file}.part`, JSON.stringify(lease)); renameSync(`${got.file}.part`, got.file); });
        return n;
      };
      /* ADuDir (c5 11-09): more browsers, as many as are free, up to `b` (a render takes what others let go); the bytes
         each as now. Returns how many it holds */
      const grow = (/** @type {number} */ b) => {
        if (ended) return lease.browsers;
        const per = lease.bytes / lease.browsers;
        return locked(dir, () => {
          const others = leases(dir).filter((l) => l.id !== lease.id), room = capacity(dir);
          const usedB = others.reduce((n, l) => n + l.browsers, 0), usedBytes = others.reduce((n, l) => n + l.bytes, 0);
          const most = Math.max(0, Math.min(room.browsers - usedB, Math.floor((room.bytes - usedBytes) / per)));
          const n = Math.max(lease.browsers, Math.min(b, most));
          if (n !== lease.browsers) { lease.browsers = n; lease.bytes = n * per; writeFileSync(`${got.file}.part`, JSON.stringify(lease)); renameSync(`${got.file}.part`, got.file); }
          return n;
        });
      };
      const others = () => leases(dir).filter((l) => l.id !== lease.id);
      /* the most the machine has for one render now (its limit, or its policy's) */
      const room = () => capacity(dir).browsers;
      return { get browsers() { return lease.browsers; }, waitedMs: Date.now() - t0, release, resize, grow, others, room, inherited: false };
    }
    if (rank < RANKS.test) { try { mkdirSync(join(dir, 'waiting'), { recursive: true }); writeFileSync(waitingFile, JSON.stringify({ pid: process.pid, id, rank, label, at: Date.now() })); } catch { /* not said: it still waits */ } }
    if (Date.now() - toldWait >= 30_000) { toldWait = Date.now(); onWait?.({ waitedMs: Date.now() - t0, held: got.held }); }
    /* ADuDir (c5 11-09): after a minute of waiting, who holds the machine (and every 30 s after). The desktop app reads
       this line (Studio export job `waitingFor`, d96115b6f): `by <label> (N browsers, pid N, since HH:MM)` (holder);
       changing that wording, tell adudir-38 */
    if (Date.now() - t0 >= saidAfter && Date.now() - told >= 30_000) {
      told = Date.now();
      /* its turn (one heavy job at a time), not room: said so; the `by <holder>` part as ever (the desktop reads it) */
      if ('one' in got && got.one) say(`waiting ${Math.round((Date.now() - t0) / 1000)} s for its turn (one render, export or heavy job at a time) by ${got.held.map(holder).join(', ')}`);
      else say(`waiting ${Math.round((Date.now() - t0) / 1000)} s for ${browsers === 0 ? `${(bytes / GiB).toFixed(0)} GB of memory` : 'a browser'}: ${got.usedB} of ${got.room.browsers} in use${got.room.cap ? ` (limited to ${got.room.cap.browsers}${got.room.cap.reason ? `: ${got.room.cap.reason}` : ''})` : ''} by ${got.held.map(holder).join(', ')}`);
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
}

/** Whether work above `rank` waits now (its process alive, said in the last 10 s). @param {string} dir @param {number} rank @param {string} self */
function waitingAbove(dir, rank, self) {
  let names = [];
  try { names = readdirSync(join(dir, 'waiting')).filter((n) => n.endsWith('.json')); } catch { return false; }
  for (const n of names) {
    try {
      const w = JSON.parse(readFileSync(join(dir, 'waiting', n), 'utf8'));
      if (w.id === self) continue;
      if (!alive(w.pid) || Date.now() - w.at > 10_000) { rmSync(join(dir, 'waiting', n), { force: true }); continue; }
      if (w.rank < rank) return true;
    } catch { /* being written */ }
  }
  return false;
}

/** A process and those under it (`ps`; none on Windows). @param {number} pid */
function processTree(pid) {
  if (process.platform === 'win32') return [pid];
  let rows = [];
  try { rows = execFileSync('ps', ['-axo', 'pid=,ppid='], { encoding: 'utf8', timeout: 3000 }).trim().split('\n').map((l) => l.trim().split(/\s+/).map(Number)); } catch { return [pid]; }
  const out = [pid];
  for (let i = 0; i < out.length; i++) for (const [p, pp] of rows) if (pp === out[i] && !out.includes(p)) out.push(p);
  return out;
}

/**
 * The tests' work running (their leases' processes and all under them) stopped for the person's `lease`; kept in
 * paused/<its id>.json so they go on when it ends — or, if it died, when anyone next looks (resumeOrphans). Returns the pids.
 * @param {string} dir @param {Lease} lease
 */
export function pauseBelow(dir, lease) {
  if (process.platform === 'win32') return [];
  /* a test's work and the editor's idle pre-render (background, 总指挥 11-15) */
  const tests = leases(dir).filter((l) => rankOf(l) >= RANKS.test && l.pid !== process.pid && !ancestors().has(l.pid));
  const pids = [...new Set(tests.flatMap((l) => processTree(l.pid)))].filter((p) => p !== process.pid && !ancestors().has(p));
  if (!pids.length) return [];
  try { mkdirSync(join(dir, 'paused'), { recursive: true }); writeFileSync(join(dir, 'paused', `${lease.id}.json`), JSON.stringify({ by: lease.pid, label: lease.label, pids, at: Date.now() })); } catch { /* still paused */ }
  for (const p of pids) { try { process.kill(p, 'SIGSTOP'); } catch { /* ended */ } }
  return pids;
}

/** Let the paused go on (the person's work ended). @param {string} dir @param {string} id @param {number[]} pids */
export function resumePaused(dir, id, pids) {
  for (const p of pids) { try { process.kill(p, 'SIGCONT'); } catch { /* ended */ } }
  try { rmSync(join(dir, 'paused', `${id}.json`), { force: true }); } catch { /* gone */ }
}

/** Work paused by a person's work whose process is gone (killed before it let go): let go on. @param {string} [dir] */
export function resumeOrphans(dir = machineDir()) {
  let names = [];
  try { names = readdirSync(join(dir, 'paused')).filter((n) => n.endsWith('.json')); } catch { return; }
  for (const n of names) {
    try { const p = JSON.parse(readFileSync(join(dir, 'paused', n), 'utf8')); if (!alive(p.by)) resumePaused(dir, n.replace(/\.json$/, ''), p.pids); } catch { /* being written */ }
  }
}

/** Set (or with `browsers` null, end) the machine's cap. @param {number | null} browsers @param {{ forMs?: number, reason?: string, dir?: string }} [o] */
export function setLimit(browsers, { forMs, reason, dir = machineDir() } = {}) {
  mkdirSync(dir, { recursive: true });
  if (browsers == null) { rmSync(join(dir, 'limit.json'), { force: true }); return null; }
  const limit = { browsers, ...(forMs ? { until: Date.now() + forMs } : {}), ...(reason ? { reason } : {}), by: process.pid, at: Date.now() };
  writeFileSync(join(dir, 'limit.json'), JSON.stringify(limit));
  return limit;
}

/** `adu-motion queue`'s lines. @param {string} [dir] */
export function queueLines(dir = machineDir()) {
  const held = leases(dir).sort((a, b) => a.started - b.started), room = capacity(dir);
  const used = held.reduce((n, l) => n + l.browsers, 0);
  const lines = [`machine  ${used} of ${room.browsers} browsers in use · ${(held.reduce((n, l) => n + l.bytes, 0) / GiB).toFixed(1)} of ${(room.bytes / GiB).toFixed(1)} GB set aside`
    + (room.cap ? ` · limited to ${room.cap.browsers}${room.cap.until ? ` until ${new Date(room.cap.until).toLocaleTimeString()}` : ''}${room.cap.reason ? ` (${room.cap.reason})` : ''}` : '')];
  /* 总负责 11-14: whose it is when not the person's, and paused for the person's work */
  const pausedPids = new Set();
  try { for (const n of readdirSync(join(dir, 'paused'))) { try { for (const p of JSON.parse(readFileSync(join(dir, 'paused', n), 'utf8')).pids ?? []) pausedPids.add(p); } catch { /* being written */ } } } catch { /* none */ }
  const tag = (/** @type {Lease} */ l) => `${l.priority && l.priority !== 'user' ? ` [${l.priority}]` : ''}${pausedPids.has(l.pid) ? ' (paused: the person\'s work runs)' : ''}`;
  for (const l of held) lines.push(`         · ${l.label}${tag(l)}: ${l.browsers ? `${l.browsers} browser${l.browsers > 1 ? 's' : ''}, ` : 'memory only, '}${(l.bytes / GiB).toFixed(0)} GB · pid ${l.pid} · ${Math.round((Date.now() - l.started) / 1000)} s · in ${l.cwd}`);
  if (!held.length) lines.push('         nothing running');
  return lines;
}
