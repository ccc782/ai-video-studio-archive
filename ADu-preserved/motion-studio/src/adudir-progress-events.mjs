// @ts-check
// ADuDir (C16 AD-17): progress events `adudir.progress/1` of a render or look an assistant asked for (AduVideoSys/contracts/
// C16-AD17-progress-events.md). One event, three ways: a file the caller names (--events: the MCP tool bridge reads it),
// the project's own `.adudir-motion/jobs/<job>.jsonl` with `<job>.json` the latest state (the desktop's panel reads
// these, whatever happens to the agent's process), and MCP progress (the bridge turns them into it).
import { appendFileSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';

export const PROGRESS_PROFILE = 'adudir.progress/1';
const KEEP_DAYS = 7, KEEP_JOBS = 200;
/** progress events at most this often (ms); every other kind as it happens */
const PROGRESS_EVERY_MS = 500;
const JOB_ID = /^[a-z0-9-]{8,64}$/;

/** A job id made here: r-YYYYMMDD-HHMMSS-xxxx. */
export function newJobId(now = new Date()) {
  const p = (/** @type {number} */ n) => String(n).padStart(2, '0');
  return `r-${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}${p(now.getSeconds())}-${randomBytes(2).toString('hex')}`;
}

/** Whether `id` can name a job (and a file). @param {unknown} id */
export const isJobId = (id) => typeof id === 'string' && JOB_ID.test(id);

/** Seconds as the panel says them: "2 分 10 秒", "45 秒". @param {number} s */
export const saidSeconds = (s) => (s < 60 ? `${Math.max(0, Math.round(s))} 秒` : `${Math.floor(s / 60)} 分 ${Math.round(s % 60)} 秒`);

/**
 * The events of one job.
 * @param {{ tool: 'render' | 'look' | 'get', job?: string, root: string, file?: string | null, resume?: { tool: string, argv: string[] } | null, what?: string | null,
 *   now?: () => number }} o `root`: the project the job is of (its jobs folder); `file`: the caller's (--events);
 *   `resume`: what runs it again (the same command), kept on every checkpoint and in the snapshot
 */
export function progressEvents({ tool, job, root, file = null, resume = null, what = null, now = Date.now }) {
  if (job != null && !isJobId(job)) throw new Error(`--job: a job id is 8 to 64 of a-z, 0-9 and -, not ${JSON.stringify(job)}`);
  const id = job ?? newJobId();
  const dir = join(root, '.adudir-motion', 'jobs');
  try { mkdirSync(dir, { recursive: true }); prune(dir, id, now()); } catch { /* a project it cannot write: the caller's file only */ }
  const log = join(dir, `${id}.jsonl`), snap = join(dir, `${id}.json`);
  let seq = 0, lastProgress = 0, ended = false;
  /** @type {Record<string, any>} */
  /* 总负责 11-14 (第三方助手): who runs it (an outside assistant, named by adu-motion: Claude Code, Codex …) and what of the
     film (its range, its second), for the desktop's status line while it runs */
  const state = { v: 1, job: id, tool, who: process.env.ADUDIR_ASSISTANT_NAME?.trim() || null, what, pid: process.pid, seq: 0, state: 'queued', started: now(), updated: now(), out: null, frames: null, done: 0, etaS: null,
    stage: null, lanes: null, waiting: null, resume: resume ? { ...resume, resumeOf: id } : null, last: null };
  const write = (/** @type {string} */ path, /** @type {string} */ text) => { try { appendFileSync(path, text); } catch { /* gone: the others still */ } };
  const snapshot = () => {
    try { writeFileSync(`${snap}.part`, JSON.stringify(state)); renameSync(`${snap}.part`, snap); } catch { /* as above */ }
  };
  /**
   * @param {string} type @param {Record<string, any>} fields @param {string} text
   * @returns {Record<string, any> | null} the event, or null when not said (a progress too soon, or after the end)
   */
  const emit = (type, fields, text) => {
    if (ended) return null;
    const at = now();
    if (type === 'progress' && at - lastProgress < PROGRESS_EVERY_MS && fields.done < fields.total) return null;
    if (type === 'progress') lastProgress = at;
    const event = { v: 1, job: id, tool, seq: ++seq, at, type, ...fields, text };
    const line = `${JSON.stringify(event)}\n`;
    if (file) write(file, line);
    write(log, line);
    Object.assign(state, { seq, updated: at, last: event });
    if (type === 'queued') Object.assign(state, { state: 'queued', waiting: { waitedMs: fields.waitedMs, heldBy: fields.heldBy } });
    if (type === 'started') Object.assign(state, { state: 'running', waiting: null, out: fields.out ?? null, frames: fields.frames ?? null, done: fields.reused ?? 0 });
    if (type === 'lanes') state.lanes = { asked: fields.asked, current: fields.current, heldBy: fields.heldBy, why: fields.why ?? null, since: fields.since };
    if (type === 'stage') state.stage = fields.stage;
    if (type === 'progress') Object.assign(state, { done: fields.done, frames: fields.total, etaS: fields.etaS });
    if (type === 'checkpoint' && fields.resume) state.resume = fields.resume;
    if (type === 'done' || type === 'failed' || type === 'cancelled') { ended = true; state.state = type; }
    snapshot();
    return event;
  };
  snapshot();
  return {
    job: id,
    emit,
    get ended() { return ended; },
    /** the resume of this job, as checkpoints carry it */
    get resume() { return state.resume; },
  };
}

/** Jobs past KEEP_DAYS, and past the newest KEEP_JOBS, removed (both files). @param {string} dir @param {string} keep @param {number} at */
function prune(dir, keep, at) {
  const jobs = readdirSync(dir).filter((n) => n.endsWith('.json') && !n.endsWith('.part'))
    .map((n) => { try { return { id: n.slice(0, -5), t: statSync(join(dir, n)).mtimeMs }; } catch { return null; } })
    .filter((j) => j && j.id !== keep).sort((a, b) => /** @type {any} */ (b).t - /** @type {any} */ (a).t);
  jobs.forEach((j, i) => {
    if (!j || (i < KEEP_JOBS - 1 && at - j.t < KEEP_DAYS * 86400_000)) return;
    for (const ext of ['.json', '.jsonl']) { const f = join(dir, `${j.id}${ext}`); if (existsSync(f)) rmSync(f, { force: true }); }
  });
}
