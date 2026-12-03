/**
 * ADuDir 专家代码模式：评测台和测试用的页面驱动（Playwright 无头 Chromium）。桌面端不用它，用应用自己的沙箱预览视图。
 *
 * 页面通过 127.0.0.1 上的临时静态服务打开（工程里的符号链接照常读取，例如链接进来的帧序列和素材），工程外的网络请求一律拦下。
 * 时间协议按页面自己暴露的接口：
 *   window.renderAt(秒)                adu-motion-video / AduNext 剧集
 *   window.renderFrame(整数帧, inputs)  html-canvas/1（meta.frameUnit === 'seconds' 时传秒）
 *   window.seek(秒, inputs)             旧 html-canvas
 *   window.film.frame(秒)               composition.html（引擎页面）
 * 就绪：window.READY（Promise）、document.title === 'done'、window.film.ready 任一满足。
 */
import { createReadStream, existsSync, realpathSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { launch, serve } from '../host.mjs';
import { DRAW_RECORDER_SOURCE, PROBE_SOURCE } from './render-check.mjs';
import { SEALED_GATE_HEADER, sealedGate } from '../adudir-sealed.mjs';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.mp4': 'video/mp4', '.webm': 'video/webm', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };

function staticServer(/** @type {string} */ root) {
  const base = realpathSync(resolve(root));
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
    const abs = resolve(base, `.${path}`);
    if (abs !== base && !abs.startsWith(base + sep)) return void res.writeHead(403).end();
    let file = abs;
    try { if (statSync(file).isDirectory()) file = join(file, 'index.html'); } catch { return void res.writeHead(404).end(); }
    if (!existsSync(file)) return void res.writeHead(404).end();
    res.writeHead(200, { 'content-type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream', 'cache-control': 'no-store' });
    createReadStream(file).pipe(res);
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${/** @type {any} */ (server.address()).port}`, close: () => new Promise((d) => { server.closeAllConnections?.(); server.close(() => d(undefined)); }) })));
}

/**
 * @param {{ root: string, entry?: string, width: number, height: number, fps?: number, frameUnit?: 'frames'|'seconds', readyTimeoutMs?: number, engine?: boolean, chromium?: string }} o
 *   engine：用引擎自己的服务打开（composition.html 需要它注入的宿主标记，否则会自己播放）；chromium：随应用打包的无头浏览器。
 */
export async function openPageDriver(o) {
  if (o.chromium && !process.env.ADUDIR_MOTION_CHROMIUM) process.env.ADUDIR_MOTION_CHROMIUM = o.chromium;
  const site = o.engine ? await serve(o.root) : await staticServer(o.root);
  const browser = await launch();
  /* c5 11-12 (闭源复测 第 35 例): the engine's own server gives a closed template's files only to a browser with its gate (as
     host.mjs's look and render do); compare's mark and the project alike */
  const context = await browser.newContext({ viewport: { width: o.width, height: o.height }, deviceScaleFactor: 1, ...(o.engine ? { extraHTTPHeaders: { [SEALED_GATE_HEADER]: sealedGate() } } : {}) });
  // canvas 页面的文字和画面元素靠拦截绘制调用来知道（布局检查用，见 render-check DRAW_RECORDER_SOURCE）
  await context.addInitScript(DRAW_RECORDER_SOURCE);
  const page = await context.newPage();
  /** @type {string[]} */ const errors = [];
  /** @type {string[]} */ const missing = [];
  page.on('pageerror', (e) => errors.push(String(e?.message ?? e)));
  // 系统字体（file:///System/Library/Fonts…）在页面里本来就加载不了，回退到同族字体，不算问题
  const noise = (/** @type {string} */ s) => /favicon|file:\/\/\/(System\/)?Library\/Fonts/.test(s);
  page.on('console', (m) => { if (m.type() === 'error' && !noise(m.text())) errors.push(`console: ${m.text()}`); });
  page.on('response', (r) => { if (r.status() >= 400 && !noise(r.url())) missing.push(r.url().replace(site.url, '')); });
  // 被主动取消的请求（引擎时间线接管 iframe 时会取消首次加载）不是缺失素材
  page.on('requestfailed', (r) => { if (!noise(r.url()) && !/ERR_ABORTED/.test(r.failure()?.errorText ?? '')) missing.push(r.url().replace(site.url, '')); });
  await context.route('**/*', (route) => (route.request().url().startsWith(site.url) || /^(data|blob):/.test(route.request().url()) ? route.continue() : route.abort()));
  const cdp = await context.newCDPSession(page);
  const fps = o.fps ?? 60;

  await page.goto(`${site.url}/${(o.entry ?? 'index.html').replace(/^\//, '')}`, { waitUntil: 'load', timeout: 60_000 });
  const protocol = await page.waitForFunction(() => {
    const w = /** @type {any} */ (window);
    const kind = typeof w.renderAt === 'function' ? 'renderAt' : w.film && typeof w.film.frame === 'function' ? 'film'
      : typeof w.renderFrame === 'function' ? 'renderFrame' : typeof w.seek === 'function' ? 'seek' : null;
    return kind;
  }, null, { timeout: o.readyTimeoutMs ?? 60_000 }).then((h) => h.jsonValue());
  await page.evaluate(async () => {
    const w = /** @type {any} */ (window);
    if (w.READY && typeof w.READY.then === 'function') await w.READY;
    if (w.film?.ready && typeof w.film.ready.then === 'function') await w.film.ready;
  });
  await page.waitForFunction(() => document.title === 'done' || /** @type {any} */ (window).READY || /** @type {any} */ (window).film?.ready || document.readyState === 'complete', null, { timeout: o.readyTimeoutMs ?? 60_000 });
  const duration = await page.evaluate(() => {
    const w = /** @type {any} */ (window);
    return Number(w.END ?? w.motionDuration ?? w.film?.duration ?? w.DURATION ?? 0) || null;
  });

  async function seek(/** @type {number} */ t) {
    await page.evaluate(async ({ t, protocol, fps, unit }) => {
      const w = /** @type {any} */ (window);
      // 只留这一帧的绘制记录：本页和同源 iframe 都清空
      const reset = (/** @type {any} */ win) => { try { win.__adudirDrawReset?.(); for (const f of win.document.querySelectorAll('iframe')) { try { if (f.contentWindow) reset(f.contentWindow); } catch { /* cross-origin */ } } } catch { /* ignore */ } };
      reset(w);
      if (protocol === 'renderAt' && typeof w.renderAt !== 'function') throw new Error('页面没有就绪：renderAt 不可用（脚本可能出错，先看 pageerror）');
      if (protocol === 'renderAt') await w.renderAt(t);
      else if (protocol === 'film') await w.film.frame(t);
      else if (protocol === 'renderFrame') await w.renderFrame(unit === 'seconds' ? t : Math.round(t * fps), w.__inputs);
      else await w.seek(t, w.__inputs);
      if (typeof w.imgWait === 'function') await w.imgWait();
      await Promise.all([...document.images].filter((i) => !i.complete).map((i) => new Promise((ok) => { i.onload = i.onerror = ok; })));
      if (document.fonts?.ready) await document.fonts.ready;
      await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
    }, { t, protocol, fps, unit: o.frameUnit ?? 'frames' });
  }

  async function capture(/** @type {{format:'png'|'jpeg', scale:number, quality?:number}} */ c) {
    const { data } = await cdp.send('Page.captureScreenshot', { format: c.format, ...(c.format === 'jpeg' ? { quality: c.quality ?? 62 } : {}), clip: { x: 0, y: 0, width: o.width, height: o.height, scale: c.scale }, captureBeyondViewport: false });
    return Buffer.from(data, 'base64');
  }

  async function probe() {
    const p = await page.evaluate(PROBE_SOURCE);
    return { ...p, errors: [...new Set(errors)], missing: [...new Set(missing)] };
  }

  /** 页面里的数据（字幕、时间线、人脸、素材清单），供 materials 用。 */
  async function globals(/** @type {string[]} */ names) {
    return page.evaluate((names) => {
      const w = /** @type {any} */ (window), out = /** @type {Record<string, unknown>} */ ({});
      for (const n of names) { try { const v = w[n]; if (v !== undefined && typeof v !== 'function') out[n] = JSON.parse(JSON.stringify(v)); } catch { /* not serialisable */ } }
      return out;
    }, names);
  }

  async function reload() {
    errors.length = 0; missing.length = 0;
    await page.reload({ waitUntil: 'load', timeout: 60_000 });
    // ES module 页面异步初始化：等它重新暴露同一个时间接口（改坏了就会在这里超时，作为页面报错交给模型）
    await page.waitForFunction((kind) => {
      const w = /** @type {any} */ (window);
      return kind === 'renderAt' ? typeof w.renderAt === 'function' : kind === 'film' ? typeof w.film?.frame === 'function' : kind === 'renderFrame' ? typeof w.renderFrame === 'function' : typeof w.seek === 'function';
    }, protocol, { timeout: o.readyTimeoutMs ?? 30_000 }).catch(() => { errors.push(`页面重新加载后没有就绪（${protocol} 不可用），可能是刚才的修改让脚本出错了`); });
    await page.evaluate(async () => {
      const w = /** @type {any} */ (window);
      if (w.READY && typeof w.READY.then === 'function') await w.READY;
      if (w.film?.ready && typeof w.film.ready.then === 'function') await w.film.ready;
    });
  }

  async function close() { await browser.close().catch(() => {}); await site.close(); }

  return { protocol, duration, view: { width: o.width, height: o.height }, fps, seek, capture, probe, globals, reload, close };
}
