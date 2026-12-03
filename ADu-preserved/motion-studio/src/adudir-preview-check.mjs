// @ts-check
/**
 * `adu-motion preview-check`：把预览播放片子的情况量出来，用作回归检查。
 *
 * 片子按桌面应用的方式打开：一个站点上的编辑器页面内嵌另一个站点提供的 composition.html（所以片子在自己的进程里
 * 绘制，和应用里一样，见 pages.mjs 的 `filmHostFor`），带上引擎的桥接层（studio/server/bridge.js）和预览用的素材来源
 * （重的素材走代理，见 preview-sources.mjs）。编辑器发一条播放时间线，片子里的探针记录实际到达屏幕的内容：
 *
 *   late %          片子自己回报没等到新帧的刷新（bridge.js 的 `played`）
 *   frozen %        最上面有视频（片段的或预览渲染的）却 50 ms 没有新帧的刷新
 *   not ready       最上面的视频还没有画面的刷新
 *   cut lateness    视频片段切入后第一帧到达屏幕的延迟（ms）：p50、p95、最大
 *   before in       切入后显示的第一帧早于片段入点的切点数
 *   render offset   带 --renders 时：预览渲染的帧离片子当前时间多远（ms）：p50、p95
 *   sync            播放时画面上的视频离片子时钟（声音被听到的时刻）多远（ms，负为画面落后）：平均、最远，
 *                   以及偏离超过 45 ms 的占比（bridge.js `played` 里的 `sync`）
 *
 * --hold 让时钟在按下播放后先停一段再走，模拟应用里等声音被听到的那段时间（排程提前量加声卡输出延迟）。
 * --latency 另外量：按下播放到画面动起来、单步（前进一帧）到画出、跳转到画出（ms，中位数和 p95）。
 * 它跑在引擎的无头 Chromium 里，不是应用的 Electron：Blink 和媒体栈相同，60 Hz 的帧时钟，没有应用的窗口和 React；
 * 数字用于引擎之间、改动前后互相比较，不代表应用本身。只开一个浏览器，和渲染一样排进本机队列。
 * 模板只能在桌面应用里运行的工程不打开（它的页面不会以可读的形式提供）。
 */
import { createServer } from 'node:http';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FILM_FILE, readFilmFile } from './film-doc.mjs';
import { HOST_FLAG, folderFiles, launch } from './host.mjs';
import { isClosedProject } from './adudir-sealed.mjs';
import { acquire } from './adudir-machine-queue.mjs';
import { UsageError } from './shared.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));

export const PREVIEW_CHECK_HELP = `adu-motion preview-check [project] [--from a] [--to b] [options]

  How the preview plays the film, measured: the film opened as the desktop app opens it (the editor's page framing
  composition.html from another site, the engine's bridge, one play line), played from a to b, and what reached the
  screen counted. Runs in the engine's headless Chromium, one browser through the machine's queue.

  --from a, --to b     the stretch played, film seconds (default the whole film)
  --runs n             play it n times (default 1); each run is said, and the worst of them judged
  --renders            play the film's preview render where it has one (the desktop app's background render), as the
                       app does; without, the film is drawn live all through
  --latency            also: play pressed → moving, a step, a jump (10 of each; median and p95)
  --hold <ms>          the clock stands this long after play is pressed, then runs (as the app's does while the sound
                       gets ready: its start lead and the output's latency); default 0
  --json [file]        the numbers as JSON (to the file, or after the lines)
  --max-late <pct>     fail (exit 1) when more refreshes than this got no new frame
  --max-frozen <pct>   fail when the picture stood still more than this share of the time
  --max-cut-p95 <ms>   fail when the 95th percentile of cut lateness is over this
  --max-before-in <n>  fail when more cuts than this showed frames from before their in-point
  --max-sync <pct>     fail when a video on screen was more than 45 ms from the film's clock (where the sound is
                       heard) for more than this share of the frames played
  --size WxH           the window (default 960x540)

  Exit status: 0 within the limits given, 1 over one (or the film failed), 2 not a project or a wrong option.`;

/** The probe, run inside the film's page: what reaches the screen, on the page's clock. */
const PROBE = String.raw`(() => {
  if (window.__previewProbe) return;
  const now = (window.filmHost && window.filmHost.now) || performance.now.bind(performance);
  let start = null, played = null;
  const plays = [];
  addEventListener('message', (e) => {
    const m = e.data; if (!m || m.source !== 'adudir-motion-studio') return;
    if (m.type === 'play') { start = { wall: Number(m.at), t: Number(m.t) }; plays.push([now(), Number(m.at)]); }
    if (m.type === 'seek') start = null;
  });
  const shown = new Map(), rendered = new Map(), moved = [];
  const follow = (v, into, render) => {
    if (into.has(v)) return; into.set(v, []);
    let last = -1;
    const cb = (_, meta) => {
      if (v.style.visibility === 'visible') { into.get(v).push([now(), meta.mediaTime]); if (meta.mediaTime !== last) moved.push(now()); }
      last = meta.mediaTime; v.requestVideoFrameCallback(cb);
    };
    v.requestVideoFrameCallback(cb);
  };
  const ticks = [];
  let ticking = false;
  const tick = () => {
    if (!ticking) return;
    const vids = [...document.querySelectorAll('section > video')];
    for (const v of vids) follow(v, shown, false);
    const covers = [...document.querySelectorAll('body > video')];
    for (const v of covers) follow(v, rendered, true);
    const top = vids.find((v) => v.style.visibility === 'visible') ?? null;
    const cover = covers.find((v) => v.style.visibility === 'visible') ?? null;
    ticks.push([now(), top, top ? top.readyState : -1, cover]);
    requestAnimationFrame(tick);
  };
  window.__previewProbe = {
    begin() { ticks.length = 0; moved.length = 0; for (const l of shown.values()) l.length = 0; for (const l of rendered.values()) l.length = 0; ticking = true; requestAnimationFrame(tick); },
    end() { ticking = false; },
    movedSince(at) { return moved.find((w) => w >= at) ?? null; },
    playArrived() { return plays.at(-1) ?? null; },
    result(FROM, SECS) {
      ticking = false;
      if (!start) return { error: 'the film was not playing' };
      const filmAt = (w) => start.t + (w - start.wall) / 1000, wallOf = (t) => start.wall + (t - start.t) * 1000;
      const spans = (window.__filmEditor?.stage?.clips?.() ?? []).filter((c) => c.kind === 'video');
      const byEl = new Map(spans.map((c) => [c.el, c]));
      const coveredAt = (w) => ticks.some(([x, , , r]) => r && Math.abs(x - w) < 20);
      const cuts = [];
      for (const c of spans) {
        if (c.at < FROM + 0.05 || c.at > FROM + SECS - 0.2 || coveredAt(wallOf(c.at))) continue;
        const cw = wallOf(c.at), f = (shown.get(c.el) || []).find(([w]) => w >= cw - 1);
        cuts.push({ id: c.id, late: f ? f[0] - cw : null, first: f ? (f[1] - c.span.from) * 1000 : null });
      }
      const lastBefore = (list, w) => { let last = null; for (let i = list.length - 1; i >= 0; i--) if (list[i][0] <= w) { last = list[i][0]; break; } return last; };
      let counted = 0, frozen = 0, blank = 0, covered = 0, coveredFrozen = 0;
      const offsets = [];
      for (const [w, top, rs, cover] of ticks) {
        const t = filmAt(w); if (t < FROM || t > FROM + SECS) continue;
        if (cover) {
          covered++;
          const list = rendered.get(cover) ?? [], last = lastBefore(list, w);
          if (last === null || w - last > 50) coveredFrozen++;
          continue;
        }
        if (!top) continue;
        const c = byEl.get(top); if (!c || t - c.at < 0.1) continue;
        counted++; if (rs < 2) blank++;
        const last = lastBefore(shown.get(top) ?? [], w);
        if (last === null || w - last > 50) frozen++;
      }
      for (const [v, list] of rendered) {
        const s = Number(v.dataset.start ?? 0);
        for (const [w, mt] of list) { const t = filmAt(w); if (t >= FROM && t <= FROM + SECS) offsets.push(Math.abs((s + mt - t) * 1000)); }
      }
      return { ticks: ticks.filter(([w]) => filmAt(w) >= FROM && filmAt(w) <= FROM + SECS).length, counted, frozen, blank, covered, coveredFrozen, cuts, offsets };
    },
  };
})();`;

/** The editor's page: frames the film, follows its clock, and counts what it says. */
const EDITOR = (/** @type {string} */ film, /** @type {{ w: number, h: number }} */ stage, /** @type {{ w: number, h: number }} */ win) => `<!doctype html><meta charset="utf-8">
<body style="margin:0;background:#000;overflow:hidden">
<iframe id="f" allow="autoplay" scrolling="no" style="position:absolute;left:0;top:0;border:0;width:${stage.w}px;height:${stage.h}px;transform-origin:0 0;transform:scale(${Math.min(win.w / stage.w, win.h / stage.h)})"></iframe>
<script>
const film = new URL(${JSON.stringify(film)});
const f = document.getElementById('f');
const post = (m) => f.contentWindow.postMessage({ source: 'adudir-motion-studio', ...m }, film.origin);
let offset = 0, rtt = Infinity, seq = 0;
window.tally = { frames: 0, drawn: 0, late: 0, sync: { n: 0, sum: 0, worst: 0, over: 0 } };
window.seeked = [];
window.failed = null;
window.ready = new Promise((ok) => {
  addEventListener('message', (e) => {
    if (e.origin !== film.origin) return;
    const m = e.data;
    if (m.type === 'ready') {
      if (m.origin > 0) offset = performance.timeOrigin - m.origin;
      for (let i = 0; i < 4; i++) setTimeout(() => post({ type: 'clock', ping: performance.now() }), 40 * i);
      setTimeout(() => ok({ duration: m.duration, fps: m.fps }), 400);
    }
    if (m.type === 'clock') { const r = performance.now() - m.ping; if (r < rtt) { rtt = r; offset = m.now - (m.ping + r / 2); } }
    if (m.type === 'played') {
      tally.frames += m.frames; tally.drawn += m.drawn; tally.late += m.late;
      const s = m.sync, all = tally.sync;
      if (s && s.n > 0) { all.n += s.n; all.sum += s.mean * s.n; all.over += s.over; if (Math.abs(s.worst) > Math.abs(all.worst)) all.worst = s.worst; }
    }
    if (m.type === 'seeked') seeked.push([performance.now() + offset, m.seq]);
    if (m.type === 'error') failed = m.message;
  });
  f.onload = () => post({ type: 'hello' });
  f.src = film.href;
});
/** the editor's now, on the film's clock */
window.filmNow = () => performance.now() + offset;
window.seek = (t) => { const s = ++seq; post({ type: 'seek', t, seq: s }); return s; };
/* hold：按下播放后时钟先在 t 停这么多毫秒再走（应用里等声音被听到的那段时间） */
window.play = (t, fps, hold = 0) => { const pressed = performance.now() + offset; post({ type: 'play', t, at: pressed + hold, rate: 1, fps }); return pressed; };
window.renders = (list) => post({ type: 'renders', list });
</script>`;

/** A value of a sorted list at share p. @param {number[]} list @param {number} p */
const at = (list, p) => { const s = list.filter((x) => Number.isFinite(x)).sort((x, y) => x - y); return s.length ? Math.round(s[Math.min(s.length - 1, Math.floor(p * s.length))]) : null; };
const pct = (/** @type {number} */ n, /** @type {number} */ d) => Number((100 * n / Math.max(1, d)).toFixed(1));

/**
 * 一次播放的各项数字，来自探针的结果和片子自己的统计。
 * `sync`：画面上的视频离片子时钟多远（ms，负为落后）的平均、最远，和偏离超过 45 ms 的占比；没有视频在播时为 null。
 * @param {any} r @param {{ frames: number, late: number, sync?: { n: number, sum: number, worst: number, over: number } }} tally
 */
export function runNumbers(r, tally) {
  const lates = r.cuts.map((/** @type {any} */ c) => c.late).filter((/** @type {any} */ x) => x != null);
  const sync = tally.sync;
  return {
    latePct: pct(tally.late, tally.frames),
    frozenPct: pct(r.frozen + r.coveredFrozen, r.counted + r.covered),
    notReady: r.blank,
    renderCoveredPct: pct(r.covered, r.ticks),
    cuts: { n: r.cuts.length, lateP50: at(lates, 0.5), lateP95: at(lates, 0.95), lateMax: at(lates, 1), beforeIn: r.cuts.filter((/** @type {any} */ c) => c.first != null && c.first < -17).length },
    renderOffset: r.offsets.length ? { p50: at(r.offsets, 0.5), p95: at(r.offsets, 0.95) } : null,
    sync: sync && sync.n > 0 ? { mean: Math.round(sync.sum / sync.n), worst: sync.worst, overPct: pct(sync.over, sync.n) } : null,
  };
}

/**
 * 一次播放超出了哪些限值。
 * @param {ReturnType<typeof runNumbers>} n @param {{ maxLate?: number, maxFrozen?: number, maxCutP95?: number, maxBeforeIn?: number, maxSync?: number }} limits
 */
export function overLimits(n, limits) {
  const over = [];
  if (limits.maxLate != null && n.latePct > limits.maxLate) over.push(`late ${n.latePct} % > ${limits.maxLate} %`);
  if (limits.maxFrozen != null && n.frozenPct > limits.maxFrozen) over.push(`frozen ${n.frozenPct} % > ${limits.maxFrozen} %`);
  if (limits.maxCutP95 != null && (n.cuts.lateP95 ?? 0) > limits.maxCutP95) over.push(`cut lateness p95 ${n.cuts.lateP95} ms > ${limits.maxCutP95} ms`);
  if (limits.maxBeforeIn != null && n.cuts.beforeIn > limits.maxBeforeIn) over.push(`${n.cuts.beforeIn} cuts before their in-point > ${limits.maxBeforeIn}`);
  if (limits.maxSync != null && (n.sync?.overPct ?? 0) > limits.maxSync) over.push(`off the clock by more than 45 ms ${n.sync?.overPct} % > ${limits.maxSync} %`);
  return over;
}

/** Read the command's options. @param {string[]} argv */
export function parsePreviewCheck(argv) {
  /** @type {Record<string, any>} */
  const o = { runs: 1, size: { w: 960, h: 540 }, hold: 0 };
  const positional = [];
  const number = (/** @type {string} */ name, /** @type {string | undefined} */ v) => {
    const n = Number(v);
    if (v == null || !Number.isFinite(n) || n < 0) throw new UsageError(`--${name} wants a number, not ${v ?? 'nothing'}`);
    return n;
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--from') o.from = number('from', argv[++i]);
    else if (a === '--to') o.to = number('to', argv[++i]);
    else if (a === '--runs') { o.runs = Math.round(number('runs', argv[++i])); if (o.runs < 1 || o.runs > 20) throw new UsageError('--runs is 1 to 20'); }
    else if (a === '--renders') o.renders = true;
    else if (a === '--latency') o.latency = true;
    else if (a === '--json') { o.json = true; if (argv[i + 1] && !argv[i + 1].startsWith('--')) o.jsonFile = argv[++i]; }
    else if (a === '--max-late') o.maxLate = number('max-late', argv[++i]);
    else if (a === '--max-frozen') o.maxFrozen = number('max-frozen', argv[++i]);
    else if (a === '--max-cut-p95') o.maxCutP95 = number('max-cut-p95', argv[++i]);
    else if (a === '--max-before-in') o.maxBeforeIn = number('max-before-in', argv[++i]);
    else if (a === '--max-sync') o.maxSync = number('max-sync', argv[++i]);
    else if (a === '--hold') { o.hold = number('hold', argv[++i]); if (o.hold > 2000) throw new UsageError('--hold is 2000 ms at most'); }
    else if (a === '--size') { const m = /^(\d+)x(\d+)$/.exec(argv[++i] ?? ''); if (!m) throw new UsageError('--size is WxH, e.g. 960x540'); o.size = { w: Number(m[1]), h: Number(m[2]) }; }
    else if (a.startsWith('-')) throw new UsageError(`no option ${a}`);
    else positional.push(a);
  }
  if (positional.length > 1) throw new UsageError(`one project at most, not ${positional.join(' ')}`);
  if (o.from != null && o.to != null && !(o.to > o.from)) throw new UsageError('--to comes after --from');
  o.project = positional[0] ?? null;
  return o;
}

/** The project around `from`, or null. @param {string} from */
function projectAround(from) {
  for (let up = resolve(from); up !== dirname(up); up = dirname(up)) if (existsSync(join(up, FILM_FILE))) return up;
  return null;
}

/** Listen on a free port of `host`. @param {import('node:http').RequestListener} handler @param {string} host */
const listen = (handler, host) => new Promise((ok, fail) => {
  const s = createServer(handler);
  s.on('error', fail);
  s.listen(0, '127.0.0.1', () => ok({ s, url: `http://${host}:${/** @type {any} */ (s.address()).port}` }));
});

/**
 * The command.
 * @param {string[]} argv
 * @returns {Promise<{ ok: boolean, usage?: boolean, lines: string[], result?: any }>}
 */
export async function previewCheck(argv) {
  const o = parsePreviewCheck(argv);
  const root = projectAround(o.project ?? '.');
  if (!root) throw new UsageError(`${resolve(o.project ?? '.')} is not in a project`);
  if (isClosedProject(root)) return { ok: false, usage: true, lines: ['adu-motion preview-check: this project\'s template only runs in the desktop app: its pages are not opened here'] };
  const text = readFileSync(join(root, FILM_FILE), 'utf8');
  const stage = readFilmFile(text).doc?.stage ?? { w: 1920, h: 1080 };
  const machine = await acquire({ label: 'preview-check', browsers: 1, say: (line) => console.error(`  ${line}`) });
  /** @type {any[]} */
  const closers = [];
  try {
    const { readPrefs } = await import('../studio/server/prefs.mjs');
    const { previewSource } = await import('../studio/server/preview-sources.mjs');
    const cache = await import('../studio/server/preview-cache.mjs');
    const proxies = readPrefs().proxies;
    /* the editor on 127.0.0.1, the film on localhost: two sites, the film in a process of its own, as in the app */
    let editorUrl = '';
    const bridgeFor = () => readFileSync(join(HERE, '..', 'studio', 'server', 'bridge.js'), 'utf8').replaceAll('__EDITOR__', JSON.stringify(editorUrl)).replaceAll('__HOST_ORIGINS__', '[]');
    /** @type {ReturnType<typeof folderFiles> | null} */
    let filesOnce = null;
    const files = (/** @type {any[]} */ ...a) => (filesOnce ??= folderFiles(root, { timelineInject: `<script>${HOST_FLAG}</script><script>${bridgeFor()}</script>`, swap: (file) => previewSource(root, file, proxies) }))(.../** @type {[any, any, any, any]} */ (a));
    const renders = folderFiles(cache.previewDir(root), {});
    const film = /** @type {any} */ (await listen((req, res) => {
      const u = new URL(req.url ?? '/', 'http://x');
      const m = /^\/__film\/preview\/([0-9a-f]{20})\.mp4$/.exec(u.pathname);
      if (m) { if (!o.renders || !renders(req, res, `/${m[1]}.mp4`, u.searchParams)) res.writeHead(404).end(); return; }
      if (!files(req, res, u.pathname, u.searchParams)) res.writeHead(403).end();
    }, 'localhost'));
    closers.push(() => film.s.close());
    const filmUrl = `${film.url}/${FILM_FILE}`;
    const editor = /** @type {any} */ (await listen((req, res) => res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(EDITOR(filmUrl, stage, o.size)), '127.0.0.1'));
    closers.push(() => editor.s.close());
    editorUrl = editor.url;
    const browser = await launch({ args: ['--disable-renderer-backgrounding', '--disable-background-timer-throttling'] });
    closers.push(() => browser.close());
    const page = await browser.newPage({ viewport: { width: o.size.w, height: o.size.h } });
    await page.goto(`${editor.url}/`);
    const facts = await page.evaluate(() => /** @type {any} */ (window).ready);
    const filmFrame = page.frames().find((f) => f.url().startsWith(filmUrl));
    if (!filmFrame) throw new Error('the film did not open');
    await filmFrame.evaluate(PROBE);
    const fps = Number(facts.fps) > 0 ? Number(facts.fps) : 30;
    const from = o.from ?? 0, to = Math.min(o.to ?? facts.duration, facts.duration);
    if (!(to > from)) throw new UsageError(`nothing to play between ${from} and ${to}: the film is ${facts.duration} s`);
    /* the film's render, as the desktop app gives it (only what the engine says still shows the film as it is) */
    let filmRender = null;
    if (o.renders) {
      filmRender = cache.ensureFilm(root, { fps, height: proxies.height, duration: facts.duration, start: false });
      await page.evaluate((list) => /** @type {any} */ (window).renders(list), filmRender.ranges.map((r) => ({ a: r.a, b: r.b, start: r.start, src: `${film.url}/__film/preview/${r.key}.mp4` })));
    }
    const wait = (/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms));
    const seekTo = async (/** @type {number} */ t) => {
      const seq = await page.evaluate((x) => /** @type {any} */ (window).seek(x), t);
      await page.waitForFunction((s) => /** @type {any} */ (window).seeked.some((/** @type {any} */ x) => x[1] >= s), seq, { timeout: 20_000 });
      return seq;
    };
    const runs = [];
    for (let i = 0; i < o.runs; i++) {
      await seekTo(from); await wait(2500); await seekTo(from); await wait(500);
      await page.evaluate(() => { /** @type {any} */ (window).tally = { frames: 0, drawn: 0, late: 0, sync: { n: 0, sum: 0, worst: 0, over: 0 } }; });
      await filmFrame.evaluate(() => /** @type {any} */ (window).__previewProbe.begin());
      await page.evaluate(([t, f, h]) => /** @type {any} */ (window).play(t, f, h), [from, fps, o.hold]);
      await wait((to - from) * 1000 + o.hold);
      const r = await filmFrame.evaluate(([a, s]) => /** @type {any} */ (window).__previewProbe.result(a, s), [from, to - from - 0.05]);
      await seekTo(to);
      const tally = await page.evaluate(() => /** @type {any} */ (window).tally);
      if (r.error) throw new Error(r.error);
      runs.push(runNumbers(r, tally));
    }
    /** @type {any} */
    let latency = null;
    if (o.latency) {
      const jumps = [], starts = [], steps = [];
      const spots = Array.from({ length: 10 }, (_, k) => from + ((k * 0.37 + 0.05) % 1) * Math.max(0.1, to - from - 1.5));
      for (const t of spots) {
        const before = await page.evaluate(() => /** @type {any} */ (window).filmNow());
        const seq = await seekTo(t);
        jumps.push(await page.evaluate((s) => /** @type {any} */ (window).seeked.find((/** @type {any} */ x) => x[1] >= s)[0], seq) - before);
        await wait(1500);
        await filmFrame.evaluate(() => /** @type {any} */ (window).__previewProbe.begin());
        const pressed = await page.evaluate(([x, f]) => /** @type {any} */ (window).play(x, f), [t, fps]);
        await wait(1200);
        const moved = await filmFrame.evaluate((p) => /** @type {any} */ (window).__previewProbe.movedSince(p), pressed);
        starts.push(moved == null ? null : moved - pressed);
        await filmFrame.evaluate(() => /** @type {any} */ (window).__previewProbe.end());
        await seekTo(t);
        await wait(300);
        for (let k = 1; k <= 2; k++) {
          const b = await page.evaluate(() => /** @type {any} */ (window).filmNow());
          const s = await seekTo(t + k / fps);
          steps.push(await page.evaluate((x) => /** @type {any} */ (window).seeked.find((/** @type {any} */ y) => y[1] >= x)[0], s) - b);
          await wait(150);
        }
      }
      const stat = (/** @type {(number | null)[]} */ a) => ({ n: a.filter((x) => x != null).length, p50: at(/** @type {number[]} */ (a.filter((x) => x != null)), 0.5), p95: at(/** @type {number[]} */ (a.filter((x) => x != null)), 0.95) });
      latency = { playToMoving: stat(starts), step: stat(steps), jump: stat(jumps) };
    }
    const failed = await page.evaluate(() => /** @type {any} */ (window).failed);
    /* the worst run is judged */
    const worst = runs.reduce((w, n) => (overLimits(n, o).length > overLimits(w, o).length || n.frozenPct > w.frozenPct ? n : w), runs[0]);
    const over = overLimits(worst, o);
    const result = { project: root, from, to, fps, browser: browser.version(), renders: filmRender ? { state: filmRender.state, ranges: filmRender.ranges.map((r) => [r.a, r.b]) } : null, runs, latency, over, film: failed };
    const lines = [
      `preview-check ${root}  ${from}–${Number(to.toFixed(3))} s at ${fps} fps · ${browser.version()} (headless; the app's Electron differs: window, React, display clock)`,
      ...(filmRender ? [`  film render: ${filmRender.state}, played over ${filmRender.ranges.map((r) => `${r.a.toFixed(2)}–${r.b.toFixed(2)}`).join(', ') || 'nothing'}`] : []),
      ...runs.map((n, k) => `  run ${k + 1}: late ${n.latePct} % · frozen ${n.frozenPct} % · not ready ${n.notReady} · cuts ${n.cuts.n}: lateness p50 ${n.cuts.lateP50 ?? '–'} / p95 ${n.cuts.lateP95 ?? '–'} / max ${n.cuts.lateMax ?? '–'} ms · before in-point ${n.cuts.beforeIn}`
        + (n.renderCoveredPct ? ` · from the render ${n.renderCoveredPct} %${n.renderOffset ? ` (offset p50 ${n.renderOffset.p50} / p95 ${n.renderOffset.p95} ms)` : ''}` : '')
        + (n.sync ? ` · sync: video ${n.sync.mean} ms from the clock on average, ${n.sync.worst} ms at most, over 45 ms ${n.sync.overPct} %` : '')),
      ...(latency ? [`  play → moving p50 ${latency.playToMoving.p50} / p95 ${latency.playToMoving.p95} ms · step p50 ${latency.step.p50} / p95 ${latency.step.p95} ms · jump p50 ${latency.jump.p50} / p95 ${latency.jump.p95} ms`] : []),
      ...(failed ? [`✗ the film: ${failed}`] : []),
      ...(over.length ? over.map((x) => `✗ ${x}`) : (o.maxLate ?? o.maxFrozen ?? o.maxCutP95 ?? o.maxBeforeIn ?? o.maxSync) != null ? ['✓ within the limits'] : []),
    ];
    if (o.jsonFile) writeFileSync(resolve(o.jsonFile), `${JSON.stringify(result, null, 1)}\n`);
    else if (o.json) lines.push(JSON.stringify(result));
    return { ok: !over.length && !failed, lines, result };
  } finally {
    for (const close of closers.reverse()) { try { await close(); } catch { /* gone */ } }
    machine.release();
  }
}
