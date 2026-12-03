// @ts-nocheck
/*
 * ADuDir (track A, 11-12): an editor's preview of a video clip drawn from decoded frames.
 *
 * The film's own <video> element stays where it is, wearing everything the film puts on it (its place, its CSS, its
 * grade, its fades, moves and dissolve blend, the canvas fill drawing from it), but it plays a MediaStream instead of
 * its file: frames decoded with WebCodecs (VideoDecoder, the machine's hardware decoder), demuxed with Mediabunny, are
 * written to a MediaStreamTrackGenerator each time the film is drawn. Chromium shows such a frame through the same video
 * compositor as a file's, so the picture is the same to the level (measured in the app's Electron 45 for BT.709 limited
 * and full range, BT.601 full range, HLG and PQ HEVC 10-bit, 4K HEVC: no pixel differs); a frame drawn into a canvas is
 * up to 33 levels off, which is why no canvas is used.
 *
 * One decoder per source file (not per clip): frames are decoded around the playhead and around the cuts coming up
 * (the film says where, `want`), kept while near them, within a memory budget that shrinks when the machine is short
 * of memory, each VideoFrame closed as it goes. A frame is the one for source second t when it is the last frame that
 * starts at or before t (a millisecond in) and the frame after it is known to start after t: a gap in a variable frame
 * rate keeps the frame before it (c5 1a41e65a3), a picture's last frame is kept to its end. A run of decoding starts at
 * a key frame; frames before that key (the leading pictures of an open GOP, RASL) are never kept from that run.
 *
 * Only for an editor's preview (live draws). Exports, `look`, render and their checks never load this module: their
 * frames are the <video> element's, sought and waited for (timeline.mjs showVideoAt), as before. A clip whose file this
 * cannot play the same (no hardware decoder for its codec, alpha, a rotation, a server that does not answer ranges, a
 * file that changes under it) plays from its <video> as before.
 */

/** s: a frame starting this little after t is t's (the host seeks a millisecond in, see host.mjs). */
export const FRAME_EPS = 0.001;
/** bytes the decoded frames may take at most, by the machine's memory pressure (normal / warning / critical). */
export const BUDGETS = { normal: 512 * 2 ** 20, warn: 256 * 2 ** 20, critical: 64 * 2 ** 20 };
/** ms: a source no clip uses is closed this long after (its frames freed). */
const CLOSE_AFTER_MS = 4000;

/**
 * The frame for source second `t` among `entries` (sorted by `ts`, each `{ ts, next }`, `next` the start of the frame
 * after it when known, Infinity after a file's last frame): `{ entry, exact }`. `entry` is the last frame starting at
 * or before t (the first frame for a t before it, when that one is the file's first); `exact` when nothing can start
 * between it and t (its `next` is known and after t).
 */
export function frameFor(entries, t) {
  let lo = 0, hi = entries.length - 1, at = -1;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (entries[mid].ts <= t + FRAME_EPS) { at = mid; lo = mid + 1; } else hi = mid - 1; }
  if (at < 0) { const first = entries[0]; return first?.first ? { entry: first, exact: true } : { entry: null, exact: false }; }
  const entry = entries[at];
  return { entry, exact: entry.next != null && entry.next > t + FRAME_EPS };
}

/** Whether the frame for each of `times` (source seconds) is among `entries`, known to be it (see frameFor). */
export function covers(entries, times) {
  for (const t of times) if (!frameFor(entries, t).exact) return false;
  return true;
}

/** Whether a frame starting at `ts` and lasting until `next` is the one for any of `times`. */
export const showsAny = (ts, next, times) => times.some((t) => ts <= t + FRAME_EPS && t + FRAME_EPS < next);

/** How far (s) `ts` is from the nearest of a source's needs (each `{ a, b }`): 0 inside one, Infinity with none. */
export function distance(ts, needs) {
  let best = Infinity;
  for (const n of needs) best = Math.min(best, ts < n.a ? n.a - ts : ts > n.b ? ts - n.b : 0);
  return best;
}

/**
 * Which kept frames go to get within `budget` bytes: the farthest from their source's needs first (a source no clip
 * wants now first of all), never one inside a need while others are left. `kept`: `[{ source, entry }]`, `needsOf(source)`.
 * Returns the ones to close, and whether the needs themselves did not fit (`short`).
 */
export function toEvict(kept, total, budget, needsOf) {
  if (total <= budget) return { evict: [], short: false };
  const ranked = kept.map((k) => ({ ...k, d: distance(k.entry.ts, needsOf(k.source)) })).sort((x, y) => y.d - x.d);
  const evict = [];
  for (const k of ranked) {
    if (total <= budget) break;
    if (k.d === 0) return { evict, short: true };
    evict.push(k);
    total -= k.entry.bytes;
  }
  return { evict, short: false };
}

/** Bytes one decoded frame of this decoder config takes (4:2:0, 8 or 10 bit). */
export function frameBytes(config, w, h) {
  const deep = /^(hvc1|hev1)\.2\b|^av01\.\d\.\d\d[MH]\.10|^vp09\.0[23]\.\d\d\.10/.test(String(config?.codec ?? ''));
  return Math.ceil(w * h * 1.5 * (deep ? 2 : 1));
}

/**
 * Whether this browser can play clips from decoded frames the same as their files: WebCodecs and a stream generator,
 * and a GPU (a software renderer, SwiftShader or llvmpipe, composites a stream's frames in other colours than a file's).
 */
export function frameVideoSupport(win = globalThis) {
  if (!(typeof win.VideoDecoder === 'function' && typeof win.MediaStreamTrackGenerator === 'function'
    && typeof win.MediaStream === 'function' && typeof win.EncodedVideoChunk === 'function' && typeof win.Worker === 'function')) return false;
  try {
    const gl = win.document.createElement('canvas').getContext('webgl');
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    const renderer = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl?.getParameter(gl.RENDERER) ?? '');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return Boolean(gl) && !/swiftshader|llvmpipe|software/i.test(renderer);
  } catch { return false; }
}

/**
 * The film's frame videos. `worker`: the decoding worker's module address (adudir-frame-worker.mjs); `lib`: Mediabunny's;
 * `memory`: the host's memory-pressure address (none: the normal budget); `budget`: bytes, instead of the pressure's.
 */
export function createFrameVideos({ worker: workerUrl, lib, memory = null, budget: fixedBudget = null, giveUp = null } = {}) {
  const worker = new Worker(workerUrl, { type: 'module' });
  /* adudir-66 11-13 (总负责: webcodecs only with a way back the person does not notice): the machine critically short of
     memory, or the decoding worker gone (an error it did not catch, a crash), and frames are given up for the film:
     `giveUp` (the timeline plays every clip from its file again, as for an export's frame) */
  let gaveUp = false;
  const quit = (why) => { if (gaveUp) return; gaveUp = true; giveUp?.(why); };
  const workerGone = () => { for (const s of [...sources.values()]) fail(s); quit('worker'); };
  worker.addEventListener('error', workerGone);
  worker.addEventListener('messageerror', workerGone);
  /** @type {Map<string, any>} by address */
  const sources = new Map();
  const byId = new Map();
  let ids = 0;
  let total = 0;
  let level = 'normal';
  let short = false; // the needs did not fit the budget last time: the far ones wait until they do
  const budget = () => fixedBudget ?? BUDGETS[level] ?? BUDGETS.normal;
  /* how showing went (the bench reads them): exact frames written, frames not there yet while playing, waits */
  const counts = { exact: 0, missed: 0, stale: 0, waited: 0, evicted: 0 };
  let memoryTimer = 0;
  const pollMemory = () => {
    if (!memory || fixedBudget != null) return;
    clearTimeout(memoryTimer);
    fetch(memory, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((said) => {
      const next = said?.level === 'critical' || said?.level === 'warn' ? said.level : 'normal';
      if (next !== level) { level = next; trim(); }
      if (level === 'critical') quit('memory');
    }).catch(() => {}).finally(() => { if (sources.size) memoryTimer = setTimeout(pollMemory, 3000); });
  };
  /* each clip using a source (see attach) */
  const users = new Set();

  worker.addEventListener('message', ({ data: m }) => {
    const s = byId.get(m.id);
    if (m.type === 'stats') { statsWait?.(m); return; }
    if (!s) { if (m.frame) m.frame.close(); return; }
    if (m.type === 'opened') { s.opened(m); return; }
    if (m.type === 'failed') { fail(s); return; }
    if (m.type === 'done') return;
    if (m.type === 'frame') {
      if (s.closed) { m.frame.close(); return; }
      const at = s.entries.findIndex((e) => e.ts >= m.ts);
      if (at >= 0 && s.entries[at].ts === m.ts) { const e = s.entries[at]; if (e.next == null || e.next > m.next) e.next = m.next; m.frame.close(); }
      else { s.entries.splice(at < 0 ? s.entries.length : at, 0, { ts: m.ts, next: m.next, first: m.first, frame: m.frame, bytes: s.bytes }); total += s.bytes; }
      for (const w of [...s.waiters]) w.check();
      if (total > budget()) trim();
    }
  });

  function fail(s) {
    if (s.failed) return;
    s.failed = true;
    for (const u of [...users]) if (u.source === s) u.broken?.();
    close(s);
  }
  function close(s) {
    if (s.closed) return;
    s.closed = true;
    for (const e of s.entries) { e.frame.close(); total -= e.bytes; }
    s.entries = [];
    for (const w of [...s.waiters]) w.done(false);
    clearTimeout(s.again);
    worker.postMessage({ type: 'close', id: s.id });
    sources.delete(s.href);
    byId.delete(s.id);
  }
  function sourceOf(href) {
    let s = sources.get(href);
    if (!s) {
      s = { id: ++ids, href, entries: [], needs: [], users: 0, waiters: new Set(), bytes: 0, sent: '', sentAt: 0, gen: 0, closed: false, failed: false };
      s.ready = new Promise((ok) => { s.opened = (m) => { s.bytes = m.bytes ?? 0; ok(Boolean(m.ok)); }; });
      sources.set(href, s); byId.set(s.id, s);
      worker.postMessage({ type: 'open', id: s.id, href, lib });
      if (sources.size === 1) pollMemory();
    }
    clearTimeout(s.closing);
    return s;
  }
  /*
   * What the worker is asked for: each need's moments not kept yet, the waited ones first. A job the worker has
   * finished (or given up: it got past it) is not done again under the same key; when moments it handed back are let go
   * here (the budget) or are still missing a while after they were asked, the source's `gen` changes the keys, and they
   * are asked again.
   */
  const ASK_AGAIN_MS = 800;
  function ask(s) {
    if (s.closed) return;
    const jobs = [];
    for (const w of s.waiters) if (!frameFor(s.entries, w.t).exact) jobs.push({ key: `w${w.t}`, times: [w.t], urgency: -1 });
    for (const n of s.needs) {
      /* a clip playing on (`ahead`) with half its stretch ahead kept asks nothing yet: asking a frame more at each draw
         would take its file's decoder back from a clip of the same file coming on (a key frame decoded again each time,
         the cut late); asked again when less is left, it is decoded in one go */
      if (n.ahead) { let k = 0; while (k < n.times.length && frameFor(s.entries, n.times[k]).exact) k++; if (k >= Math.ceil(n.times.length / 2)) continue; }
      const times = n.times.filter((t) => !frameFor(s.entries, t).exact);
      if (times.length) jobs.push({ key: n.key, times, urgency: n.urgency });
    }
    const sent = JSON.stringify(jobs.map((j) => [j.key, j.times.length]));
    const now = performance.now();
    if (sent === s.sent) { if (!jobs.length || now - s.sentAt < ASK_AGAIN_MS) return; s.gen++; }
    s.sent = sent;
    s.sentAt = now;
    worker.postMessage({ type: 'jobs', id: s.id, jobs: jobs.map((j) => ({ ...j, key: `${j.key}#${s.gen}` })) });
    /* still (no draw comes to ask again): looked at once more after a while */
    clearTimeout(s.again);
    if (jobs.length) s.again = setTimeout(() => ask(s), ASK_AGAIN_MS + 50);
  }

  /** Bring the kept frames within the budget (see toEvict): never one on screen now. */
  function trim() {
    const shown = new Set([...users].map((u) => u.shown));
    const kept = [];
    for (const s of sources.values()) for (const entry of s.entries) if (!shown.has(entry)) kept.push({ source: s, entry });
    const { evict, short: over } = toEvict(kept, total, budget(), (s) => s.needs);
    short = over;
    for (const { source, entry } of evict) {
      const i = source.entries.indexOf(entry);
      if (i < 0) continue;
      source.entries.splice(i, 1);
      entry.frame.close();
      total -= entry.bytes;
      counts.evicted++;
      source.gen++; source.sent = ''; // asked again if wanted (see ask)
    }
  }

  let statsWait = null;
  return {
    /** Whether `href` can be played from frames here (opened once; false: play it from its <video>). */
    async open(href) {
      const s = sourceOf(href);
      const ok = await s.ready;
      if (!ok) close(s);
      return ok && !s.failed;
    },
    /**
     * Play `el` from `href`'s frames: it plays a stream they are written to. `broken`: called when that stops working
     * (a decode error, the file changed): the clip goes back to its <video>. Returns the clip's handle.
     */
    attach(el, href, broken) {
      const source = sourceOf(href);
      source.users++;
      const gen = new MediaStreamTrackGenerator({ kind: 'video' });
      const writer = gen.writable.getWriter();
      el.removeAttribute('src');
      el.srcObject = new MediaStream([gen]);
      el.muted = true;
      el.autoplay = true;
      el.play().catch(() => {});
      const user = { el, source, gen, writer, shown: null, want: null, broken, primed: false, waiter: null };
      users.add(user);
      return user;
    },
    detach(user) {
      if (!user || !users.has(user)) return;
      users.delete(user);
      user.want = null;
      user.waiter?.done(false);
      try { user.writer.close().catch(() => {}); } catch { /* closed */ }
      try { user.gen.stop(); } catch { /* stopped */ }
      /* its <video> as it was: not playing by itself once given its file again */
      user.el.autoplay = false;
      user.el.pause();
      if (user.el.srcObject) user.el.srcObject = null;
      user.shown = null;
      const s = user.source;
      if (--s.users <= 0 && !s.closed) s.closing = setTimeout(() => { if (s.users <= 0) close(s); }, CLOSE_AFTER_MS);
    },
    /**
     * Where frames are wanted, most urgent first: `[{ user, times, urgency, ahead? }]` (`times`: source seconds of a clip's
     * file; urgency: film seconds until they are on screen). Their frames are decoded, and kept while wanted.
     */
    want(list) {
      if (short && total < budget() * 0.7) short = false;
      const by = new Map();
      for (const n of list) {
        const s = n.user?.source;
        if (!s || s.closed || !n.times?.length) continue;
        /* the budget too small for every need: the far ones wait */
        if (short && n.urgency > 0.5) continue;
        if (!by.has(s)) by.set(s, []);
        const times = [...n.times].sort((x, y) => x - y);
        by.get(s).push({ times, a: times[0], b: times.at(-1), urgency: n.urgency, ahead: Boolean(n.ahead), key: times.join(',') });
      }
      for (const s of sources.values()) {
        s.needs = (by.get(s) ?? []).sort((x, y) => x.urgency - y.urgency);
        ask(s);
      }
    },
    /**
     * Show source second `t` on the clip: written now when its frame is kept. Otherwise, with `wait`, once it comes
     * (resolving true when it is on screen, or false when another moment was asked for meanwhile or `timeout` ms ran
     * out; it is still written when it comes, unless another moment was asked for); without, the nearest earlier frame
     * not before `floor` is shown meanwhile (false). `again`: write it even if it is the one shown.
     */
    show(user, t, { wait = false, timeout = 3000, floor = -Infinity, presented = false, again = false } = {}) {
      if (!users.has(user)) return Promise.resolve(false);
      user.want = t;
      const s = user.source;
      /* `again`: the clip just came on screen: its frame (written while it was hidden) is presented anew, so that what
         is on screen is said (requestVideoFrameCallback) as it shows */
      const write = (entry) => {
        if (user.shown === entry && !again) return false;
        again = false;
        user.shown = entry;
        /* the first frame a new stream is given only sets it up: it is written twice */
        if (!user.primed) { user.primed = true; user.writer.write(entry.frame.clone()).catch(() => {}); }
        user.writer.write(entry.frame.clone()).catch(() => {});
        return true;
      };
      /* on screen: a stream's new frame is the element's at once (drawn from it, it is the one), shown with the page's
         next frame; its frame callback can come much later on a still page, so it is not waited for */
      const confirm = () => (!presented ? Promise.resolve(true)
        : new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(() => done(true))); setTimeout(() => done(true), 100); }));
      user.waiter?.done(false);
      const found = frameFor(s.entries, t);
      if (found.entry && found.exact) {
        counts.exact++;
        return write(found.entry) ? confirm(found.entry) : Promise.resolve(true);
      }
      if (!wait) {
        counts.missed++;
        if (found.entry && found.entry.ts >= floor - FRAME_EPS && found.entry.ts <= t + FRAME_EPS) { counts.stale++; write(found.entry); }
        /* not among the needs (a jump while playing): asked for now */
        if (!s.needs.some((n) => n.times.includes(t))) { s.needs.unshift({ times: [t], a: t, b: t, urgency: 0, key: String(t) }); ask(s); }
        return Promise.resolve(false);
      }
      counts.waited++;
      return new Promise((resolve) => {
        const waiter = {
          t,
          check() { if (user.want !== t || !users.has(user)) { waiter.done(false); return; } const f = frameFor(s.entries, t); if (f.entry && f.exact) { write(f.entry); waiter.done(true, f.entry); } },
          done(ok, entry) {
            if (!s.waiters.delete(waiter)) return;
            if (user.waiter === waiter) user.waiter = null;
            clearTimeout(timer);
            if (ok && entry) confirm(entry).then(() => resolve(true)); else resolve(false);
          },
        };
        s.waiters.add(waiter);
        user.waiter = waiter;
        /* past the wait it is still drawn when it comes (a still moment's late frame), until another is asked for */
        const timer = setTimeout(() => resolve(false), timeout);
        ask(s);
      });
    },
    /** What is held now (tests, the bench): bytes, frames, sources, the budget, how showing went, the worker's tallies. */
    async stats() {
      const worked = await new Promise((ok) => { statsWait = ok; worker.postMessage({ type: 'stats' }); setTimeout(() => ok(null), 1000); });
      const all = [...sources.values()];
      return { bytes: total, frames: all.reduce((n, s) => n + s.entries.length, 0), sources: all.length, budget: budget(), level, short, ...counts, worker: worked };
    },
    /** Let everything go (an exact frame was asked of this page: its <video>s play their files again). */
    dispose() { for (const u of [...users]) this.detach(u); for (const s of [...sources.values()]) close(s); clearTimeout(memoryTimer); worker.terminate(); },
  };
}
