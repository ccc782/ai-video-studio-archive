// @ts-check
// One admission budget for native rendering and media work. The desktop owns it; its engine uses the existing IPC.
import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { availableParallelism, cpus, freemem, loadavg, totalmem } from 'node:os';

const GiB = 2 ** 30;
export const RESOURCE_BUDGET_PROFILE = 'adudir.motion-resources/1';
/** @typedef {'interactive'|'media'|'render'|'helper'} ResourceKind */
/** @typedef {{kind:ResourceKind,maxUnits?:number,signal?:AbortSignal}} ResourceRequest */
/** @typedef {{kind:ResourceKind,units:number,waitedMs:number,release:()=>void,retainUntil:(closed:Promise<unknown>)=>void}} ResourceLease */
const kinds = new Set(['interactive', 'media', 'render', 'helper']);
/** @param {AbortSignal} [signal] */
const cancelled = signal => signal?.reason ?? Object.assign(new Error('后台任务已停止'), { name: 'AbortError', code: 'resource_cancelled' });
const ownerGone = () => Object.assign(new Error('应用资源调度已关闭'), { code: 'resource_owner_closed' });

/** A failed cleanup must never make unproven capacity reusable. Releasing waits for every registered close barrier. */
/** @param {{kind:ResourceKind,units:number,waitedMs:number}} details @param {()=>void} free @returns {ResourceLease} */
function ownedLease(details, free) {
  let requested = false, released = false, barriers = 0;
  const finish = () => { if (requested && !released && barriers === 0) { released = true; free(); } };
  return { ...details,
    release() { requested = true; finish(); },
    retainUntil(closed) {
      if (released) throw new Error('Cannot retain resources after release');
      barriers++;
      void closed.then(() => { barriers--; finish(); }, () => { /* No proof of closure: keep the reservation. */ });
    },
  };
}

/** Estimates, not an OS memory limit: preserve host/preview headroom before admitting browser/encoder pairs. */
export function motionResourcePolicy(threads = availableParallelism(), memory = totalmem()) {
  const hostBytes = Math.max(2 * GiB, Math.min(6 * GiB, memory / 4));
  const units = Math.max(1, Math.min(8, Math.floor((threads - 2) / 2), Math.floor((memory - hostBytes) / (3 * GiB))));
  return { profile: RESOURCE_BUDGET_PROFILE, units, backgroundUnits: Math.max(1, units - 1), hostBytes,
    estimatedBytesPerUnit: 3 * GiB, threads, memory };
}

/**
 * How busy the processors have been over the last few seconds, as a load (busy threads), sampled once a second. The
 * one-minute load average still counts a render that has just finished, so it halved the next export of a series
 * (r24: “第二轮预算回落为2” on an idle machine); until there are two samples a second apart it is what is used.
 * @param {{read?:()=>{times:Record<string,number>}[],now?:()=>number,fallback?:()=>number,windowMs?:number}} [options]
 */
export function createCpuLoad({ read = cpus, now = Date.now, fallback = () => loadavg()[0], windowMs = 3000 } = {}) {
  const sample = () => {
    let busy = 0, all = 0;
    const list = read();
    for (const cpu of list) { const total = Object.values(cpu.times).reduce((a, b) => a + b, 0); busy += total - cpu.times.idle; all += total; }
    return { at: now(), busy, all, threads: list.length };
  };
  /** @type {{at:number,busy:number,all:number,threads:number}[]} */ const samples = [sample()];
  const take = () => { samples.push(sample()); while (samples.length > 2 && samples.at(-1).at - samples[1].at >= windowMs) samples.shift(); };
  return {
    take,
    load() {
      const last = samples.at(-1), first = samples[0];
      if (!last || !first || last.at - first.at < 900 || last.all <= first.all) return fallback();
      return (last.busy - first.busy) / (last.all - first.all) * last.threads;
    },
  };
}

/** Swap used past this share is tight whatever the memory (c5 11-09). */
const SWAP_FULL = 0.95;
/** Swap used past this share is tight when the memory to be had is also under SWAP_HIGH_NEEDS. */
const SWAP_HIGH = 0.85;
/** What two browser/encoder pairs need (motionResourcePolicy: 3 GiB each). */
const SWAP_HIGH_NEEDS = 6 * GiB;

/**
 * ADuDir (EP41, c5 11-09): the memory a render can have now. On macOS os.freemem() is the free pages alone: a machine
 * whose memory is mostly file cache (footage read a minute ago) read as nearly full, and an export was let one browser
 * (EP41 cold: 326 s). What the system gives back at once counts too: free + inactive + purgeable + speculative pages
 * (vm_stat). It is still tight when the kernel says memory pressure is warn or critical, swap is over 95% used, or
 * swap is over 85% used and the memory to be had is under 6 GB (two browsers).
 * Elsewhere: os.freemem(), as it was.
 * @param {{ vmStat: string, swapUsage?: string, pressureLevel?: string | number }} read the commands' outputs
 * @returns {{ freeBytes: number, tight: boolean } | null} null when vm_stat cannot be read
 */
export function darwinMemory({ vmStat, swapUsage = '', pressureLevel = '' }) {
  const page = Number(/page size of (\d+) bytes/.exec(vmStat)?.[1]);
  const pages = (/** @type {string} */ name) => Number(new RegExp(`^Pages ${name}:\\s+(\\d+)`, 'm').exec(vmStat)?.[1] ?? NaN);
  const counts = ['free', 'inactive', 'purgeable', 'speculative'].map(pages);
  if (!(page > 0) || counts.some((n) => !Number.isFinite(n))) return null;
  const freeBytes = counts.reduce((a, b) => a + b, 0) * page;
  const mb = (/** @type {string} */ name) => {
    const m = new RegExp(`${name} = ([\\d.]+)([KMG])`).exec(swapUsage);
    return m ? Number(m[1]) * { K: 1 / 1024, M: 1, G: 1024 }[/** @type {'K'|'M'|'G'} */ (m[2])] : NaN;
  };
  const swapTotal = mb('total'), swapUsed = mb('used');
  const swap = swapTotal > 0 ? swapUsed / swapTotal : 0;
  /* kern.memorystatus_vm_pressure_level: 1 normal, 2 warn, 4 critical */
  const level = Number(String(pressureLevel).trim());
  /* macOS keeps what it swapped out, and grows the swap file, so a share over 85% stays for days on a machine with
     memory to spare (EP41: 85.8% swapped, 8.7 GB to be had, pressure normal: an export let one browser). It counts
     when the memory to be had is also under what two browsers need; past 95% it always does (paging any more stalls
     the machine) */
  const tight = level === 2 || level === 4 || swap > SWAP_FULL || (swap > SWAP_HIGH && freeBytes < SWAP_HIGH_NEEDS);
  return { freeBytes, tight };
}

/** How long one reading of the system's memory is used (an admission reads it; the queue re-checks every 250 ms). */
const MEMORY_READ_MS = 2000;
/** @type {{ at: number, value: { freeBytes: number, tight: boolean } } | undefined} */ let memoryRead;
/** The memory a render can have now (darwinMemory on macOS, os.freemem() elsewhere), read at most every 2 s. */
export function memoryNow(now = Date.now()) {
  if (process.platform !== 'darwin') return { freeBytes: freemem(), tight: false };
  if (memoryRead && now - memoryRead.at < MEMORY_READ_MS) return memoryRead.value;
  const run = (/** @type {string} */ cmd, /** @type {string[]} */ args) => { try { return spawnSync(cmd, args, { encoding: 'utf8', timeout: 2000 }).stdout ?? ''; } catch { return ''; } };
  const value = darwinMemory({ vmStat: run('vm_stat', []), swapUsage: run('sysctl', ['-n', 'vm.swapusage']), pressureLevel: run('sysctl', ['-n', 'kern.memorystatus_vm_pressure_level']) })
    ?? { freeBytes: freemem(), tight: false };
  memoryRead = { at: now, value };
  return value;
}

/** @param {{threads?:number,memory?:number,pressure?:()=>{freeBytes:number,load:number,tight?:boolean}}} [options] */
export function createMotionResourceBudget({ threads = availableParallelism(), memory = totalmem(), pressure } = {}) {
  // The processors' recent load, not the one-minute average (createCpuLoad); sampled while the budget is open.
  /** @type {ReturnType<typeof setInterval>|undefined} */ let sampler;
  if (!pressure) {
    const cpu = createCpuLoad();
    sampler = setInterval(cpu.take, 1000); sampler.unref?.();
    pressure = () => ({ ...memoryNow(), load: cpu.load() });
  }
  const readPressure = pressure;
  const policy = motionResourcePolicy(threads, memory);
  /** @typedef {{request:ResourceRequest,at:number,resolve:(lease:ResourceLease)=>void,reject:(error:unknown)=>void,cancel:()=>void}} Waiting */
  /** @type {Waiting[]} */ const waiting = [];
  /** @type {Set<ResourceLease>} */ const active = new Set();
  /** @type {ReturnType<typeof setInterval>|undefined} */ let timer;
  let closed = false;
  const limits = () => {
    const state = readPressure();
    // Pressure reduces new admissions; it never kills valid work or strands the queue behind a zero limit.
    /* ADuDir (EP41): `tight`, the system's own word that memory is short (swap nearly full, pressure warn or critical) */
    const lowMemory = Boolean(/** @type {{tight?:boolean}} */ (state).tight) || state.freeBytes < Math.min(512 * 2 ** 20, memory * .02);
    const busyCpu = state.load > threads * .9;
    const background = lowMemory ? 1 : busyCpu ? Math.max(1, Math.ceil(policy.backgroundUnits / 2)) : policy.backgroundUnits;
    return { ...state, lowMemory, busyCpu, background };
  };
  const schedule = () => {
    if (closed) return;
    const current = limits();
    for (const item of [...waiting].sort((a, b) => Number(b.request.kind === 'interactive') - Number(a.request.kind === 'interactive'))) {
      // A helper admitted under pressure still owns the background lane when pressure later improves.
      if (item.request.kind !== 'interactive' && [...active].some(lease => lease.kind === 'helper')) continue;
      const used = [...active].reduce((n, lease) => n + lease.units, 0);
      const backgroundUsed = [...active].filter(lease => lease.kind !== 'interactive').reduce((n, lease) => n + lease.units, 0);
      const free = Math.min(policy.units - used, item.request.kind === 'interactive' ? policy.units : current.background - backgroundUsed);
      if (free < 1) continue;
      const requested = item.request.kind === 'render' ? Math.min(policy.backgroundUnits, item.request.maxUnits ?? policy.backgroundUnits)
        : item.request.kind === 'helper' ? current.background : 1;
      // Opaque helpers run alone in the background budget. Their signed internals are not changed by the host.
      if (item.request.kind === 'helper' && backgroundUsed > 0) break;
      const units = Math.min(free, requested);
      waiting.splice(waiting.indexOf(item), 1); item.request.signal?.removeEventListener('abort', item.cancel);
      const lease = ownedLease({ kind: item.request.kind, units, waitedMs: Date.now() - item.at },
        () => { active.delete(lease); schedule(); });
      active.add(lease); item.resolve(lease);
    }
    if (waiting.length && !timer) timer = setInterval(schedule, 250);
    if (!waiting.length && timer) { clearInterval(timer); timer = undefined; }
  };
  return {
    policy,
    /** @param {ResourceRequest} request @returns {Promise<ResourceLease>} */
    acquire(request) {
      if (closed) return Promise.reject(ownerGone());
      if (!kinds.has(request.kind) || request.maxUnits != null && (!Number.isInteger(request.maxUnits) || request.maxUnits < 1 || request.maxUnits > 64)) return Promise.reject(new Error('Invalid resource request'));
      if (request.signal?.aborted) return Promise.reject(cancelled(request.signal));
      return new Promise((resolve, reject) => {
        const item = { request, at: Date.now(), resolve, reject, cancel: () => {
          const at = waiting.indexOf(item); if (at < 0) return;
          waiting.splice(at, 1); request.signal?.removeEventListener('abort', item.cancel); reject(cancelled(request.signal)); schedule();
        } };
        waiting.push(item); request.signal?.addEventListener('abort', item.cancel, { once: true });
        if (request.signal?.aborted) item.cancel(); else schedule();
      });
    },
    snapshot: () => ({ policy, pressure: limits(), active: [...active].map(({ kind, units, waitedMs }) => ({ kind, units, waitedMs })),
      waiting: waiting.map(item => ({ kind: item.request.kind, waitedMs: Date.now() - item.at })) }),
    close() {
      closed = true; clearInterval(timer); timer = undefined; clearInterval(sampler); sampler = undefined;
      for (const item of waiting.splice(0)) { item.request.signal?.removeEventListener('abort', item.cancel); item.reject(ownerGone()); }
      // Active owners release only after their actual subprocesses/IO have finished.
    },
  };
}

/** @type {ReturnType<typeof createMotionResourceBudget>|undefined} */ let local;
export const motionResourceBudget = () => local ??= createMotionResourceBudget();
/** @type {((request:ResourceRequest)=>Promise<ResourceLease>)|undefined} */ let parentAcquire;
/** @type {AsyncLocalStorage<{lease:ResourceLease,active:boolean}>} */ const scope = new AsyncLocalStorage();
export const currentMotionResourceUnits = () => { const inherited = scope.getStore(); return inherited?.active ? inherited.lease.units : undefined; };
/** Nested media steps use their enclosing export's reservation, avoiding a queue deadlock. */
/** @template T @param {ResourceRequest} request @param {(lease:ResourceLease)=>Promise<T>} run @returns {Promise<T>} */
export async function withMotionResources(request, run) {
  const inherited = scope.getStore();
  if (inherited?.active) {
    const nested = { lease: inherited.lease, active: true };
    const running = scope.run(nested, async () => {
      try { request.signal?.throwIfAborted(); return await run(nested.lease); }
      finally { nested.active = false; }
    });
    // A parent may start background work without awaiting it. Its reservation must still cover that work's lifetime.
    nested.lease.retainUntil(running.then(() => undefined, () => undefined));
    return running;
  }
  const lease = await (parentAcquire ? parentAcquire(request) : motionResourceBudget().acquire(request));
  const owned = { lease, active: true };
  try { request.signal?.throwIfAborted(); return await scope.run(owned, () => run(lease)); }
  finally { owned.active = false; lease.release(); }
}

/** Only the owning child IPC channel may reserve resources; never a renderer payload or workspace file. */
/** @param {import('node:child_process').ChildProcess} child
 * @param {{closed:Promise<unknown>,budget?:ReturnType<typeof createMotionResourceBudget>}} options */
export function attachMotionResourceBudget(child, { closed, budget = motionResourceBudget() }) {
  /** @type {Map<string,{controller:AbortController,lease?:ResourceLease,cancelled:boolean}>} */ const requests = new Map();
  let disconnected = false;
  const failChannel = () => { disconnect(); if (child.connected) { try { child.disconnect(); } catch { /* already closed */ } } };
  /** @param {unknown} message */
  const send = message => {
    if (!child.connected) { disconnect(); return; }
    try { child.send(/** @type {any} */(message), error => { if (error) failChannel(); }); }
    catch { failChannel(); }
  };
  /** @param {any} message */
  const receive = message => {
    if (message?.type !== 'motion-resource' || typeof message.id !== 'string' || !/^[a-z0-9-]{1,80}$/.test(message.id)) return;
    const { id, action } = message;
    if (action === 'request') {
      if (disconnected || requests.has(id)) return;
      if (requests.size >= 128 || !kinds.has(message.kind)) { send({ type: 'motion-resource', action: 'failed', id }); return; }
      const record = { controller: new AbortController(), cancelled: false, lease: /** @type {ResourceLease|undefined} */(undefined) };
      requests.set(id, record);
      void budget.acquire({ kind: message.kind, maxUnits: message.maxUnits, signal: record.controller.signal }).then(lease => {
        if (record.cancelled || disconnected) { lease.release(); requests.delete(id); return; }
        record.lease = lease;
        send({ type: 'motion-resource', action: 'granted', id, units: lease.units, waitedMs: lease.waitedMs });
      }, () => { requests.delete(id); send({ type: 'motion-resource', action: 'failed', id }); });
    } else if (action === 'cancel' || action === 'release') {
      const record = requests.get(id); if (!record) return;
      record.cancelled = true; record.controller.abort(); record.lease?.release(); requests.delete(id);
    }
  };
  const disconnect = () => {
    disconnected = true;
    for (const record of requests.values()) if (!record.lease) { record.cancelled = true; record.controller.abort(); }
  };
  child.on('message', receive); child.on('disconnect', disconnect);
  const detach = () => {
    disconnect(); child.removeListener('message', receive); child.removeListener('disconnect', disconnect);
  };
  const finish = () => {
    detach();
    for (const record of requests.values()) record.lease?.release(); requests.clear();
  };
  // The host's process-group close barrier, not IPC disconnect alone, proves that a granted slot is reusable.
  // A failed close cannot establish that encoders are gone. Keep their reservations charged to this host.
  void closed.then(finish, detach);
}

/** Called once by the embedded engine before it accepts requests. An absent owner never silently disables limits. */
export function connectParentMotionResources() {
  if (parentAcquire) return;
  /** @type {Map<string,{request:ResourceRequest,resolve:(lease:ResourceLease)=>void,reject:(error:unknown)=>void,abort:()=>void}>} */ const pending = new Map();
  let closed = !process.connected;
  const disconnect = () => {
    closed = true;
    for (const item of pending.values()) { item.request.signal?.removeEventListener('abort', item.abort); item.reject(ownerGone()); }
    pending.clear();
  };
  const failChannel = () => { disconnect(); if (process.connected) { try { process.disconnect(); } catch { /* already closed */ } } };
  /** @param {Record<string,unknown>} message */
  const send = message => {
    if (!process.connected || !process.send) { failChannel(); return; }
    try { process.send(message, error => { if (error) failChannel(); }); } catch { failChannel(); }
  };
  process.on('message', (/** @type {any} */ message) => {
    if (message?.type !== 'motion-resource' || !['granted', 'failed'].includes(message.action)) return;
    const item = pending.get(message.id);
    if (!item) { if (message.action === 'granted') send({ type: 'motion-resource', action: 'release', id: message.id }); return; }
    pending.delete(message.id); item.request.signal?.removeEventListener('abort', item.abort);
    if (message.action === 'failed' || !Number.isInteger(message.units) || message.units < 1) { item.reject(ownerGone()); return; }
    item.resolve(ownedLease({ kind: item.request.kind, units: message.units, waitedMs: message.waitedMs },
      () => send({ type: 'motion-resource', action: 'release', id: message.id })));
  });
  process.once('disconnect', disconnect);
  parentAcquire = request => {
    if (closed || !process.connected) return Promise.reject(ownerGone());
    if (request.signal?.aborted) return Promise.reject(cancelled(request.signal));
    return new Promise((resolve, reject) => {
      const id = randomUUID();
      const abort = () => { if (!pending.delete(id)) return; request.signal?.removeEventListener('abort', abort); send({ type: 'motion-resource', action: 'cancel', id }); reject(cancelled(request.signal)); };
      pending.set(id, { request, resolve, reject, abort }); request.signal?.addEventListener('abort', abort, { once: true });
      send({ type: 'motion-resource', action: 'request', id, kind: request.kind, maxUnits: request.maxUnits });
      if (request.signal?.aborted) abort();
    });
  };
}
