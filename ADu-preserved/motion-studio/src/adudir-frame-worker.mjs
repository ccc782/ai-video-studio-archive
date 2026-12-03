// @ts-nocheck
/*
 * ADuDir (track A, 11-12): the frame videos' decoding (adudir-frame-video.mjs), in a worker of the film's page, so that
 * reading the files and feeding the decoders never waits behind the page drawing the film (and never makes it late).
 *
 * The page asks, per file, for the frames of some moments (`jobs`: source seconds, most urgent first); this reads the
 * file (Mediabunny), decodes from the key frame before the most urgent job's first moment with the machine's decoder,
 * and hands back (transferred) each frame that is the one for a moment asked: the last frame starting at or before it,
 * the next frame starting after it. Frames before the key a run started at (the leading pictures of an open GOP) are
 * never handed back from that run. Nothing is kept here: the page keeps what it was given.
 *
 *   page → { type: 'open', id, href, lib }      → { type: 'opened', id, ok, why, bytes }
 *          { type: 'jobs', id, jobs: [{ key, times, urgency }] }   (all the file's jobs now; [] none)
 *          { type: 'close', id }
 *   this → { type: 'frame', id, ts, next, first, frame }   (frame transferred)
 *          { type: 'done', id, key }            (a job's moments all handed back, or past the file's end)
 *          { type: 'failed', id, why }          (the file cannot be played from frames any more)
 *          { type: 'stats', ... }               (asked with { type: 'stats' })
 */
import { FRAME_EPS, frameBytes, showsAny } from './adudir-frame-video.mjs';

/** decoders running at once (each a hardware decoder session) */
const DECODERS_AT_ONCE = 6;
/** packets queued in a decoder at most */
const QUEUE_MAX = 12;
/** s of source: a run goes on to a job this little past where it has got, rather than start again at a key */
const RUN_ON = 1.2;

let mb = null;
const sources = new Map();
const counts = { decoded: 0, runs: 0, handed: 0, firstOutMs: 0, firstOuts: 0 };

let running = 0;
const waiting = [];
const slot = (urgency) => new Promise((go) => { waiting.push({ urgency, go }); waiting.sort((a, b) => a.urgency - b.urgency); pump(); });
const pump = () => { while (running < DECODERS_AT_ONCE && waiting.length) { running++; waiting.shift().go(); } };
const release = () => { running--; pump(); };

class Unsupported extends Error {}

class Source {
  constructor(id, href) {
    this.id = id;
    this.href = href;
    this.jobs = [];
    this.closed = false;
  }
  async open(lib) {
    mb ??= import(lib);
    const m = await mb;
    let size = null;
    const fetchFn = async (input, init) => {
      const r = await fetch(input, init);
      const ranged = Boolean(new Headers(init?.headers).get('range'));
      const said = r.headers.get('content-range');
      const whole = said ? Number(said.split('/')[1]) : Number(r.headers.get('content-length'));
      /* a host that does not answer ranges (a closed template's file is read whole), or a file swapped under the reader
         (a proxy or closed-GOP copy made meanwhile): its bytes would be mixed. Its clips go back to their <video> */
      if (r.ok && ranged && r.status !== 206) throw new Unsupported('no ranges');
      if (r.ok && Number.isFinite(whole)) { if (size == null) size = whole; else if (whole !== size) { this.fail('the file changed'); throw new Unsupported('the file changed'); } }
      return r;
    };
    this.input = new m.Input({ source: new m.UrlSource(this.href, { fetchFn, maxCacheSize: 32 * 2 ** 20 }), formats: m.ALL_FORMATS });
    const track = await this.input.getPrimaryVideoTrack();
    if (!track) throw new Unsupported('no video track');
    if (track.rotation) throw new Unsupported('rotated');
    if (await track.canBeTransparent()) throw new Unsupported('alpha');
    const config = await track.getDecoderConfig();
    if (!config) throw new Unsupported('unknown codec');
    /* only what the machine's decoder plays: a software decode (10-bit H.264) is the <video>'s to do, as it does now */
    const hw = await VideoDecoder.isConfigSupported({ ...config, hardwareAcceleration: 'prefer-hardware' }).catch(() => null);
    if (!hw?.supported) throw new Unsupported(`${config.codec}: no hardware decoder`);
    this.config = { ...config, hardwareAcceleration: 'prefer-hardware', optimizeForLatency: true };
    this.sink = new m.EncodedPacketSink(track);
    this.first = await this.sink.getFirstPacket({ metadataOnly: true });
    this.bytes = frameBytes(config, track.codedWidth, track.codedHeight);
    return this.bytes;
  }
  fail(why) {
    if (this.failed) return;
    this.failed = true;
    this.letGo();
    postMessage({ type: 'failed', id: this.id, why });
  }
  /** the jobs' moments not handed back yet */
  open_(job) { return job.times.filter((t) => !job.got.has(t)); }
  job() { return this.jobs.find((j) => j.got.size < j.times.length && !j.over) ?? null; }
  /* a frame out of the current run: handed back once the next one says how long it lasts (see settle) */
  keep(run, frame) {
    const ts = frame.timestamp / 1e6;
    /* before the key the run started at: a leading picture of an open GOP, not decodable from there */
    if (ts < run.keyTs - 1e-6 || this.closed) { frame.close(); return; }
    counts.decoded++;
    if (run.firstOut == null) { run.firstOut = performance.now() - run.started; counts.firstOutMs += run.firstOut; counts.firstOuts++; }
    if (run.pending) this.settle(run, run.pending, ts);
    run.pending = { ts, frame, first: run.atStart && run.outTs === -Infinity };
    run.outTs = ts;
  }
  settle(run, p, next) {
    const lo = p.first ? -Infinity : p.ts;
    let wanted = false;
    for (const job of this.jobs) for (const t of job.times) if (!job.got.has(t) && lo <= t + FRAME_EPS && t + FRAME_EPS < next) { job.got.add(t); wanted = true; }
    if (!wanted) { p.frame.close(); return; }
    counts.handed++;
    postMessage({ type: 'frame', id: this.id, ts: p.ts, next, first: p.first, frame: p.frame }, [p.frame]);
    for (const job of this.jobs) if (job.got.size === job.times.length && !job.told) { job.told = true; postMessage({ type: 'done', id: this.id, key: job.key }); }
  }
  async startRun(t) {
    this.stopRun();
    const key = (await this.sink.getKeyPacket(t, { verifyKeyPackets: true })) ?? (await this.sink.getFirstPacket());
    if (!key || this.closed) return null;
    counts.runs++;
    const run = { started: performance.now(), keyTs: key.timestamp, next: key, outTs: -Infinity, fedTs: -Infinity, pending: null, ended: false,
      atStart: Math.abs(key.timestamp - (this.first?.timestamp ?? 0)) < 1e-6 };
    /* one decoder per file, reset for each run (a new one is a new hardware session, tens of ms): what it had under
       way is dropped by the reset, never handed to the new run */
    if (!this.decoder || this.decoder.state === 'closed') {
      this.decoder = new VideoDecoder({
        output: (frame) => { const now = this.run; if (now && now.decoder === this.decoder) this.keep(now, frame); else frame.close(); },
        error: (e) => { if (this.run) this.fail(String(e?.message ?? e)); },
      });
    } else if (this.decoder.state === 'configured') this.decoder.reset();
    this.decoder.configure(this.config);
    run.decoder = this.decoder;
    this.run = run;
    return run;
  }
  /** the run given up: its frame waiting for its next let go, its decoder reset (kept for the next run) */
  stopRun() {
    const run = this.run;
    this.run = null;
    run?.pending?.frame.close();
    if (run) run.pending = null;
    if (this.decoder?.state === 'configured') { try { this.decoder.reset(); } catch { /* closed */ } }
  }
  /** its decoder let go (nothing asked of the file a while) */
  letGo() {
    this.stopRun();
    if (this.decoder && this.decoder.state !== 'closed') { try { this.decoder.close(); } catch { /* closed */ } }
    this.decoder = null;
  }
  async serve() {
    if (this.serving || this.closed || this.failed) return;
    this.serving = true;
    try {
      /* one job at a time per slot: a file busy with a far job does not hold up another's near one */
      for (let job = this.job(); job && !this.closed && !this.failed; job = this.job()) {
        await slot(job.urgency);
        try {
          /* the slot is kept from job to job of this file while none more urgent waits for one */
          for (let now = this.job(); now && !this.closed && !this.failed; now = this.job()) {
            await this.decode(now);
            const next = this.job();
            if (!next || (waiting.length && waiting[0].urgency < next.urgency)) break;
          }
        } finally { release(); }
      }
    } catch (e) { if (!(e instanceof Unsupported)) this.fail(String(e?.message ?? e)); }
    finally {
      this.serving = false;
      /* nothing more asked of it: its decoder (a hardware session, its reference frames) let go after a moment */
      clearTimeout(this.idle);
      this.idle = setTimeout(() => { if (!this.serving && !this.job()) this.letGo(); }, 1500);
    }
  }
  async decode(job) { // eslint-disable-line no-param-reassign
    const left = this.open_(job);
    const a = Math.min(...left);
    let b = Math.max(...left);
    let run = this.run;
    /* the run goes on to it when it has not passed it (its last frame out may still be it: pending) and it is near */
    const onward = run && !run.ended && a + FRAME_EPS >= run.keyTs && a + FRAME_EPS >= run.outTs && a - Math.max(run.outTs, run.fedTs) < RUN_ON;
    if (!onward) run = await this.startRun(a);
    if (!run) return;
    let fed = 0;
    while (this.run === run && !this.closed) {
      if (job.got.size === job.times.length) { const top = this.job(); if (!top) return; job = top; const rest = this.open_(top); if (!(Math.min(...rest) + FRAME_EPS >= run.outTs && Math.min(...rest) - Math.max(run.outTs, run.fedTs) < RUN_ON)) return; b = Math.max(...rest); continue; }
      /* past its moments and some not handed back (the run started past them): left; a new job asks again */
      if (run.outTs > b + 0.5) { job.over = true; return; }
      /* the jobs asked again (each frame drawn asks for the moments from there on): the most urgent one now goes on
         from here when it can; else it is served from its own key */
      const top = this.job();
      if (top !== job) {
        if (!top) return;
        const rest = this.open_(top), at = Math.min(...rest);
        if (!(at + FRAME_EPS >= run.keyTs && at + FRAME_EPS >= run.outTs && at - Math.max(run.outTs, run.fedTs) < RUN_ON)) return;
        job = top;
        b = Math.max(...rest);
      }
      /* a job far off gives its decoder up to a near one waiting for it */
      if (waiting.length && waiting[0].urgency < job.urgency - 0.25) return;
      if (!run.next) {
        await run.decoder.flush().catch(() => {});
        if (this.run !== run) return;
        run.ended = true;
        /* the file's last frame lasts to its end */
        if (run.pending) { this.settle(run, run.pending, Infinity); run.pending = null; }
        for (const j of this.jobs) if (j.got.size < j.times.length && Math.min(...this.open_(j)) >= run.keyTs) j.over = true;
        return;
      }
      if (run.decoder.decodeQueueSize >= QUEUE_MAX) { await new Promise((ok) => { run.decoder.addEventListener('dequeue', ok, { once: true }); setTimeout(ok, 30); }); continue; }
      const packet = run.next;
      run.decoder.decode(packet.toEncodedVideoChunk());
      run.fedTs = packet.timestamp;
      run.next = await this.sink.getNextPacket(packet);
      /* let its frames come out (they are handled between packets) */
      if (++fed % 8 === 0) await new Promise((ok) => queueMicrotask(ok));
    }
  }
  close() {
    this.closed = true;
    this.letGo();
    try { this.input?.dispose?.(); } catch { /* gone */ }
    sources.delete(this.id);
  }
}

addEventListener('message', async ({ data: m }) => {
  if (m.type === 'open') {
    const s = new Source(m.id, m.href);
    sources.set(m.id, s);
    try { const bytes = await s.open(m.lib); postMessage({ type: 'opened', id: m.id, ok: true, bytes }); }
    catch (e) { s.close(); postMessage({ type: 'opened', id: m.id, ok: false, why: String(e?.message ?? e) }); }
    return;
  }
  if (m.type === 'stats') { postMessage({ type: 'stats', ...counts, running, sources: sources.size }); return; }
  const s = sources.get(m.id);
  if (!s) return;
  if (m.type === 'jobs') {
    const had = new Map(s.jobs.map((j) => [j.key, j]));
    /* a job asked again goes on with what it has got */
    s.jobs = m.jobs.map((j) => had.get(j.key) && !had.get(j.key).over ? Object.assign(had.get(j.key), { urgency: j.urgency }) : { key: j.key, times: j.times, urgency: j.urgency, got: new Set() });
    void s.serve();
  }
  if (m.type === 'close') s.close();
});
