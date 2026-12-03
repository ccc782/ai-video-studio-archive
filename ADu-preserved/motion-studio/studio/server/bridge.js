/*
 * Studio's bridge into the film's timeline page (src/timeline.mjs), injected after the host flag and before the
 * page's own script. The editor, on another origin, drives the film through it:
 *
 *   editor → { source: 'adudir-motion-studio', type: 'seek', t, seq, behind }   draw the film at t (`behind`: this load
 *                                         is not shown yet, another one is: its first picture is waited for whole)
 *            { type: 'play', t, at, rate, fps }   ADuDir (upstream #93): play film second t at `at` (ms on this page's
 *                                         clock), `rate` film seconds a second (0: held where it is, the sound getting
 *                                         ready); the frames are drawn here, on the film's frame grid, until a seek
 *            { type: 'clock', ping }      what this page's clock says now (to put the editor's moments on it)
 *            { type: 'renders', list }    ADuDir (upstream #93): stretches rendered for the preview to play in their
 *                                         place while the film plays: [{ a, b, src }]
 *            { type: 'update', film, head, seq }  composition.html changed: change the film in place if it can be
 *            { type: 'preview', clip, overrides }   show a tweak on a page, not kept (null: stop showing)
 *            { type: 'pick', x, y, seq }          what is under this stage point
 *   film   → { source: 'adudir-motion-composition', type: 'ready', duration, width, height, sounds, spans, origin }
 *            { type: 'clock', ping, now }         this page's clock (performance.now) when the ping came
 *            { type: 'played', frames, drawn, late, ms, spans, sync }   播放期间大约每秒一次，覆盖 `ms` 毫秒：屏幕
 *                                         刷新次数、画出的片子帧数、没等到新帧的刷新次数、按片子每半秒统计的
 *                                         [起点, 刷新次数, 迟到次数]；`sync`（有视频在播时才带）：画面上的视频离
 *                                         片子时钟多远 { n 帧数, mean 平均, worst 最远, over 超过 45 ms 的帧数 }，
 *                                         毫秒，负为画面落后
 *            { type: 'seeked', t, seq }           the frame at t is on screen
 *            { type: 'updated', seq, inPlace, duration, sounds, spans }   (inPlace false: load the page again)
 *            { type: 'learned', duration, sounds, spans }   a page opened for the first time said its own length and size
 *            { type: 'picked', seq, target }      (null: nothing there)
 *            { type: 'error', message }           the film or a page failed
 *
 * Only the editor's origin is listened to and answered (the server puts it in for EDITOR).
 */
(() => {
  /* a page inside the timeline page (a clip of the film) has the film's own page for parent, not the editor: it says
     nothing (a message to the editor's origin would only be refused) */
  try { if (parent !== window && parent.location.origin === location.origin) return; } catch { /* the parent is the editor */ }
  const EDITOR = __EDITOR__;
  /* ADuDir: the desktop app's own window (its renderer origin, given by the app) drives the film too */
  const HOSTS = [EDITOR, ...__HOST_ORIGINS__];
  const replyTo = (origin) => (origin === 'null' || origin === 'file://' ? '*' : origin);
  let answering = EDITOR;
  const post = (message) => parent.postMessage({ source: 'adudir-motion-composition', ...message }, replyTo(answering));
  // ADuDir: keep a startup failure for a native host that connects after loading.
  let failure = null;
  const fail = (error) => { failure = String(error?.message ?? error ?? 'the film failed'); post({ type: 'error', message: failure }); };
  window.addEventListener('error', (e) => fail(e.error ?? e.message));
  window.addEventListener('unhandledrejection', (e) => fail(e.reason));

  /* window.film is set by the page's module script, which runs after this one: wait for it */
  const film = new Promise((resolve) => {
    const look = () => (window.film && typeof window.film.frame === 'function' ? resolve(window.film) : setTimeout(look, 10));
    look();
  });
  const facts = (f) => ({ duration: f.duration, width: f.width, height: f.height, sounds: window.__filmSounds?.() ?? [], spans: window.__filmSpans?.() ?? [] });
  const editor = () => window.__filmEditor;
  /* ADuDir: the film's own frame rate (<meta name="film-fps">; 30 without one), the grid frames are drawn on while it
     plays; `auto` (as its footage is) has none here: drawn at each refresh */
  const filmFps = () => {
    const said = globalThis.document?.querySelector?.('meta[name="film-fps"]')?.getAttribute('content')?.trim();
    const n = Number(said ?? 30);
    return said === 'auto' || !(n > 0) ? 0 : n;
  };
  /* the page's real clock: the host holds performance.now() at a frame's t while it draws one (src/host.mjs) */
  const clock = () => (window.filmHost?.now ?? performance.now.bind(performance))();
  /* ADuDir: whether this host says when the film plays (a 'play'): its seeks are then still moments. One that never
     has sends a moment each frame while playing, and the timeline tells playing from their pace (legacyPlay) */
  let says = false;

  /* the film once loaded, or null: one that fails to load (a clip with no length, a missing file) says why once, here,
     and draws and answers nothing after — a page error for each later message would only repeat it */
  const loaded = film.then(async (f) => {
    try {
      await f.ready;
      post({ type: 'ready', ...facts(f), origin: globalThis.performance?.timeOrigin ?? 0, fps: filmFps() });
      /* a page opened late (timeline.mjs load, upstream #240) tells its own length: the editor's clip facts follow */
      if (editor()) {
        editor().learned = () => post({ type: 'learned', ...facts(f) });
        /* ADuDir (upstream 0.3.2, refreshStill): a picture a page loads came after its still moment was drawn: that
           moment is drawn again (not while playing: the next frame draws it; not twice at once) */
        editor().redraw = () => {
          if (line || refreshStill) return;
          refreshStill = true;
          requestAnimationFrame(draw);
        };
      }
      return f;
    } catch (e) { fail(e); return null; }
  });

  /* one frame at a time: a seek that comes while one is drawing waits, and only the latest waiting one is drawn */
  const FRAME_WAIT_MS = 1000;
  /* a load of the film behind the one shown: the editor swaps it in at its first picture, so that picture is waited
     for whole (its videos' files loaded, sought there), up to this long; let go sooner, it swapped in black */
  const BEHIND_WAIT_MS = 20_000;
  let drawing = false;
  let next = null;
  /* ADuDir (upstream 0.3.2): the still moment to be drawn again (see redraw), without a seek to answer */
  let refreshStill = false;
  /* the moment last asked for (drawn, being drawn or waiting): what an edit changed in place is drawn at */
  let asked = 0;
  // ADuDir: identify the applied edit, not just the clock; a timed-out draw is never editable geometry.
  let applied = 0, askedSeq = 0, outstanding = 0, reconcile = false;
  const retrySettled = () => {
    if (outstanding || !reconcile) return;
    reconcile = false;
    next ??= { t: asked, seq: askedSeq };
    draw();
  };
  const draw = async () => {
    if (drawing || (!next && !refreshStill)) return;
    drawing = true;
    const seek = next;
    const t = seek?.t ?? asked, seq = seek?.seq ?? askedSeq, behind = seek?.behind;
    next = null;
    refreshStill = false;
    let reported = false;
    try {
      const f = await loaded;
      if (!f) { drawing = false; return; }
      /* a person is watching: the timeline draws for them (videos play by themselves, a scrub does not wait for them to
         be composited); a page on its own draws its frame. A frame that does not come within a moment is let go: one
         stuck page or video must not stop the picture. */
      const watch = editor()?.watch;
      // ADuDir: old slow work can mutate a newer frame after its timeout. Wait for it to settle, then reconcile.
      const edit = applied;
      let timer, finished = false;
      outstanding++;
      const work = Promise.resolve().then(() => watch ? watch(t, says ? null : undefined) : f.frame(t));
      work.then(() => { finished = true; outstanding--; retrySettled(); }, (error) => {
        finished = true; outstanding--; reconcile = false; reported = true; fail(error);
      });
      try { await Promise.race([work, new Promise((done) => { timer = setTimeout(done, behind ? BEHIND_WAIT_MS : FRAME_WAIT_MS); })]); }
      finally { clearTimeout(timer); }
      const complete = finished && outstanding === 0 && edit === applied;
      if (!complete) reconcile = true;
      if (seek) post({ type: 'seeked', t, seq, edit, complete });
    } catch (e) { if (!reported) fail(e); }
    drawing = false;
    retrySettled();
    draw();
  };

  /*
   * ADuDir (upstream #93). Playing: the frames are drawn here, one each time the screen refreshes, from the line the
   * editor gave (where the film is, from its sound as it is heard), not one message a frame from the editor: a busy
   * editor does not hold the picture. Each frame is the film where it will be when that frame reaches the screen (a
   * refresh from now), on the film's frame grid, so a 30 fps film on a 60 Hz screen draws each of its frames once and
   * shows it twice. A frame still being drawn when the next refresh comes is let finish; the one after it is the film
   * where it is then (frames are dropped, never queued).
   */
  let line = null;
  let raf = 0;
  /* the last frame drawn while playing, and how long the screen takes between frames (ms, measured as it plays) */
  let lastT = null;
  let refresh = 1000 / 60;
  let lastTick = 0;
  /* what the editor is told about how playing goes: frames drawn and late, and late frames per half second of film */
  let tally = { frames: 0, drawn: 0, late: 0, since: 0, spans: new Map() };
  const requestFrame = () => { if (!raf) raf = requestAnimationFrame(tick); };
  const lineAt = (ms) => line.t + (Math.max(0, ms - line.at) / 1000) * line.rate;
  async function tick() {
    raf = 0;
    if (!line) return;
    requestFrame();
    const f = await loaded;
    if (!f || !line) return;
    const now = clock();
    const gap = lastTick ? now - lastTick : 0;
    lastTick = now;
    if (gap > 2 && gap < 60) refresh += (Math.min(gap, refresh * 2) - refresh) * 0.1;
    /* refreshes the screen got no new frame for (this one came more than half a frame after it was due) */
    const late = gap > refresh * 1.5 ? Math.round(gap / refresh) - 1 : 0;
    const end = Math.max(0, (f.duration ?? Infinity) - 1e-3);
    let t = Math.min(lineAt(now + refresh), end);
    if (line.fps > 0) t = Math.min(Math.floor(t * line.fps + 1e-6) / line.fps, end);
    count(t, late || (drawing && t !== lastT ? 1 : 0));
    if (drawing || t === lastT) return;
    lastT = t;
    drawing = true;
    tally.drawn += 1;
    asked = t;
    try {
      const watch = editor()?.watch;
      /* `wait`：时钟还要在 line.t 停多少秒（声音还没被听到）。画面上的视频据此跟着停、并赶在时钟开始走时起步
         （timeline.mjs 的 startOnTime）；这段时间片子的帧不变，不会再画新的帧。
         `at`：`now` 是本页时钟这一刻的值，画到某个视频时已经过去的时间由 timeline 自己补上（playNow） */
      const play = { rate: line.rate, now: Math.min(lineAt(now), end), wait: Math.max(0, line.at - now) / 1000, at: now };
      let timer;
      await Promise.race([watch ? watch(t, line.rate > 0 ? play : null) : f.frame(t), new Promise((done) => { timer = setTimeout(done, FRAME_WAIT_MS); })]);
      clearTimeout(timer);
    } catch (e) { fail(e); }
    drawing = false;
    /* a seek that came while this frame drew (the film stopped): drawn now */
    if (next) draw();
  }
  /** Count a refresh while playing at film second t, and tell the editor how it went about once a second. */
  function count(t, late) {
    tally.frames += 1;
    tally.late += late;
    const half = Math.floor(t * 2) / 2;
    const span = tally.spans.get(half) ?? [0, 0];
    span[0] += 1 + late;
    span[1] += late;
    tally.spans.set(half, span);
    const now = clock();
    if (!tally.since) tally.since = now;
    if (now - tally.since >= 1000) say();
  }
  function say() {
    /* `sync`：这段时间画面上的视频离片子时钟多远（timeline.mjs 的 synced），没有视频在播时不带 */
    const sync = editor()?.synced?.() ?? null;
    if (tally.frames) post({ type: 'played', frames: tally.frames, drawn: tally.drawn, late: tally.late, ms: Math.round(clock() - tally.since), spans: [...tally.spans].map(([t, [frames, late]]) => [t, frames, late]), ...(sync ? { sync } : {}) });
    tally = { frames: 0, drawn: 0, late: 0, since: 0, spans: new Map() };
  }
  function stop() {
    if (!line) return;
    line = null;
    lastT = null;
    lastTick = 0;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    say();
  }

  window.addEventListener('message', async (e) => {
    if (e.source !== parent || !HOSTS.includes(e.origin) || e.data?.source !== 'adudir-motion-studio') return;
    answering = e.origin;
    const m = e.data;
    if (m.type === 'clock') { post({ type: 'clock', ping: m.ping, now: clock() }); return; }
    if (m.type === 'seek') { stop(); next = m; asked = m.t; askedSeq = m.seq; draw(); return; }
    if (m.type === 'play') {
      says = true;
      const fps = Number(m.fps), rate = Number(m.rate);
      line = { t: Number(m.t) || 0, at: Number(m.at) || clock(), rate: Number.isFinite(rate) && rate >= 0 ? rate : 1, fps: fps > 0 ? fps : filmFps() };
      next = null;
      refreshStill = false;
      lastT = null;
      requestFrame();
      return;
    }
    const f = await loaded;
    // ADuDir: replay an early error after the host announces its own origin.
    if (!f) { if (m.type === 'hello' && failure) post({ type: 'error', message: failure }); return; }
    // ADuDir: another trusted host announces itself before waiting for ready.
    if (m.type === 'hello') { post({ type: 'ready', ...facts(f) }); return; }
    if (m.type === 'update') {
      let inPlace = false;
      try { inPlace = Boolean(await editor()?.update(m.film, m.head)); } catch { inPlace = false; }
      if (inPlace) applied = m.seq; // ADuDir: timeline.update is serialized; this is the document actually applied.
      post({ type: 'updated', seq: m.seq, inPlace, ...(inPlace ? facts(f) : {}) });
      /* the moment asked for, drawn again as the film is now; not the last one drawn, which is older while a draw
         is still going (the first one, as the film comes up): the picture went back there, the playhead stayed */
      /* playing, the next frame draws it */
      if (inPlace && line) lastT = null;
      else if (inPlace && !next) { askedSeq = Math.max(askedSeq, m.seq); next = { t: asked, seq: askedSeq }; draw(); }
    }
    if (m.type === 'renders') editor()?.renders?.(m.list);
    if (m.type === 'preview') editor()?.preview(m.clip, m.overrides);
    if (m.type === 'pick') post({ type: 'picked', seq: m.seq, target: editor()?.pick(m.x, m.y) ?? null });
  });
})();
