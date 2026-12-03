// @ts-check
import { setPriority } from 'node:os';
// ADuDir: cancellable derived-media work owns its queue slot, process group, and complete shutdown promise.
import { AsyncLocalStorage } from 'node:async_hooks';
import { spawn } from 'node:child_process';
import { closeProcessGroup } from '../../src/adudir-process-group.mjs';
import { withMotionResources } from '../../src/adudir-resource-budget.mjs';

/** @typedef {{ signal: AbortSignal, domain?: AbortSignal, priority?:'interactive'|'media' }} Work */
/** @type {AsyncLocalStorage<{domain?:AbortSignal, work?:Work}>} */
const context = new AsyncLocalStorage();
/** @type {Set<{domain?:AbortSignal, done:Promise<unknown>}>} */
const tasks = new Set();
/** @type {Map<number,{tool:string,domain?:AbortSignal}>} */
const processes = new Map();
/** @type {((event:{action:'start'|'end',pid:number})=>void)|null} */
let observer = null;
/** @param {typeof observer} receive */
export const setMediaProcessObserver = receive => { observer = receive; };
/** @param {'start'|'end'} action @param {number} pid */
const observe = (action, pid) => { try { observer?.({ action, pid }); } catch { /* the owning host may already be gone */ } };
export class MediaWorkAborted extends Error {
  /** @param {boolean} [timeout] */
  constructor(timeout = false) { super(timeout ? 'Media verification timed out' : 'Media work cancelled'); this.name = 'AbortError'; this.code = 'ABORT_ERR'; this.status = timeout ? 408 : 499; }
}
/** @param {unknown} error */
export const isMediaAbort = error => error instanceof MediaWorkAborted || error instanceof Error && error.name === 'AbortError';
/** @param {AbortSignal|undefined} signal */
function check(signal) { if (signal?.aborted) throw signal.reason instanceof MediaWorkAborted ? signal.reason : new MediaWorkAborted(); }
export function checkMediaWork() { check(context.getStore()?.work?.signal ?? context.getStore()?.domain); }
// ADuDir: history subprocesses may join the same owned cancellation/lifecycle domain.
export const hasOwnedToolWork = () => Boolean(context.getStore()?.work);
/** The running media work's signal (aborted with its Studio, or past its time), for a tool that takes one. */
export const mediaWorkSignal = () => context.getStore()?.work?.signal ?? context.getStore()?.domain;
/** @template T @param {AbortSignal} signal @param {()=>T} run @returns {T} */
export const withMediaDomain = (signal, run) => context.run({ domain: signal }, run);
/** @template T @param {()=>Promise<T>} run @param {{signal?:AbortSignal,timeout?:number,priority?:'interactive'|'media'}} [options] @returns {Promise<T>} */
export async function runMediaWork(run, { signal, timeout, priority = 'media' } = {}) {
  const parent = context.getStore();
  if (parent?.work) { checkMediaWork(); return run(); }
  const controller = new AbortController(), domain = parent?.domain;
  const signals = [...new Set([domain, signal].filter(Boolean))];
  const abort = () => controller.abort(new MediaWorkAborted());
  for (const source of signals) { if (source?.aborted) abort(); else source?.addEventListener('abort', abort, { once: true }); }
  const timer = timeout ? setTimeout(() => controller.abort(new MediaWorkAborted(true)), timeout) : null;
  const work = { signal: controller.signal, domain, priority };
  const done = context.run({ domain, work }, async () => { checkMediaWork(); const value = await run(); checkMediaWork(); return value; });
  const record = { domain, done }; tasks.add(record);
  try { return await done; }
  finally { if (timer) clearTimeout(timer); for (const source of signals) source?.removeEventListener('abort', abort); tasks.delete(record); }
}
/** @param {AbortSignal} domain */
export async function settleMediaDomain(domain) {
  while ([...tasks].some(task => task.domain === domain)) await Promise.allSettled([...tasks].filter(task => task.domain === domain).map(task => task.done));
  for (const [pid, process] of processes) if (process.domain === domain) {
    await closeProcessGroup(pid); processes.delete(pid); observe('end', pid);
  }
}
export const mediaWorkStatus = () => ({ tasks: tasks.size, processes: [...processes].map(([pid, process]) => ({ pid, tool: process.tool })) });
/** @typedef {{size:number,busy:number,waiting:{start:()=>void,cancel:()=>void}[]}} MediaSlots */
/** @param {number} size @returns {MediaSlots} */
export const mediaSlots = size => ({ size, busy: 0, waiting: [] });
/** @param {MediaSlots} slots @param {AbortSignal} signal */
async function acquire(slots, signal) {
  check(signal);
  let released = false;
  const release = () => { if (released) return; released = true; slots.busy--; slots.waiting.shift()?.start(); };
  if (slots.busy < slots.size) { slots.busy++; return release; }
  await new Promise((resolve, reject) => {
    const cleanup = () => signal.removeEventListener('abort', item.cancel);
    const item = { start: () => { cleanup(); slots.busy++; resolve(undefined); }, cancel: () => { const index = slots.waiting.indexOf(item); if (index >= 0) slots.waiting.splice(index, 1); cleanup(); reject(signal.reason ?? new MediaWorkAborted()); } };
    slots.waiting.push(item); signal.addEventListener('abort', item.cancel, { once: true });
    if (signal.aborted) item.cancel();
  });
  try { check(signal); return release; } catch (error) { release(); throw error; }
}
/** @param {string} name @param {string[]} args @param {MediaSlots} slots @param {boolean} [stderrOut]
 * @param {{cwd?:string,env?:NodeJS.ProcessEnv,input?:string|Buffer,maxOutput?:number,onStart?:()=>void,onStdout?:(bytes:Buffer)=>void,stream?:boolean,background?:boolean}} [options] `background`: lowest processor priority (work nobody asked for)
 * `stream`: stdout only goes to `onStdout` a piece at a time, kept nowhere and with no limit (upstream #447: a waveform of
 * a recording of hours outgrew the 64 MB); the result is then empty. @returns {Promise<Buffer>} */
export async function runMediaTool(name, args, slots, stderrOut = false, options = {}) {
  const work = context.getStore()?.work;
  if (!work) throw new Error('Media tool needs an owned task');
  // Queued background jobs must not occupy the local pool while waiting for the desktop budget;
  // otherwise they can block a preview even though the desktop reserved interactive capacity.
  return withMotionResources({ kind: work.priority ?? 'media', signal: work.signal }, async lease => {
    const release = await acquire(slots, work.signal);
    try {
      check(work.signal);
      return await new Promise((resolve, reject) => {
      const child = spawn(name, args, { detached: true, windowsHide: true, cwd: options.cwd, env: options.env, stdio: [options.input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'] });
      const pid = child.pid;
      /* 用户 11-13: work the person did not ask for (preview proxies) last in line for the processor and the disk */
      if (options.background && pid) {
        try { setPriority(pid, 19); } catch { /* left as it is */ }
      }
      /** @type {Buffer[]} */ const stdout = [];
      /** @type {Buffer[]} */ const stderr = [];
      let outBytes = 0, errBytes = 0;
      /** @type {Error|null} */ let failure = null;
      /** @type {Promise<void>|null} */ let closing = null;
      /** @type {(value?:void)=>void} */ let closed;
      /** @type {(error:unknown)=>void} */ let failedClose;
      lease.retainUntil(new Promise((resolve, reject) => { closed = resolve; failedClose = reject; }));
      const close = () => {
        if (!closing) {
          closing = pid ? closeProcessGroup(pid) : Promise.resolve();
          void closing.then(closed, failedClose);
        }
        return closing;
      };
      const abort = () => { void close().catch(() => {}); };
      if (pid) { processes.set(pid, { tool: name, domain: work.domain }); observe('start', pid); }
      work.signal.addEventListener('abort', abort, { once: true });
      if (work.signal.aborted) abort();
      child.stdout?.on('data', bytes => {
        outBytes += bytes.length;
        if (!options.stream && outBytes > (options.maxOutput ?? (64 << 20))) { failure = new Error('Media output exceeded its limit'); abort(); }
        else { if (!options.stream) stdout.push(bytes); try { options.onStdout?.(bytes); } catch (error) { failure = error instanceof Error ? error : new Error(String(error)); abort(); } }
      });
      child.stderr?.on('data', bytes => { errBytes += bytes.length; if (errBytes > (64 << 20)) { failure = new Error('Media diagnostics exceeded their limit'); abort(); } else stderr.push(bytes); });
      child.once('error', error => { failure = error; });
      child.stdin?.on('error', error => { if (/** @type {NodeJS.ErrnoException} */(error).code !== 'EPIPE') failure = error; });
      if (options.input !== undefined) child.stdin?.end(options.input);
      child.once('exit', () => { void close().catch(() => {}); }); // Reap descendants even if their parent exits first.
      child.once('close', (code, signal) => {
        void (async () => {
          try {
            await close();
            if (pid) { processes.delete(pid); observe('end', pid); }
            check(work.signal);
            if (failure) throw failure;
            if (code !== 0) throw Object.assign(new Error(Buffer.concat(stderr).toString().trim().split('\n').pop() || `Media tool exited (${signal ?? code})`), { stderr: Buffer.concat(stderr) });
            resolve(Buffer.concat(stderrOut ? stderr : stdout));
          } catch (error) { reject(error); }
          finally { work.signal.removeEventListener('abort', abort); }
        })();
      });
      try { options.onStart?.(); } catch (error) { failure = error instanceof Error ? error : new Error(String(error)); abort(); }
      });
    } finally { release(); }
  });
}
