// @ts-check
/**
 * A film rendered in a process of its own (exports.mjs `renderApart`): its browsers and encoders are this process's,
 * so whatever breaks in them (a browser's pipe, a crash, memory running out) ends this render and says why, and Studio
 * keeps serving. Told `{ args, opts }` once; says `progress` / `stage`, then `done` (render's result) or `failed`; `cancel`
 * stops it.
 */
import '../../src/adudir-windows-hide.mjs'; // first: no console window for its browsers and encoders (W0061)
import { render } from '../../src/render.mjs';
import { setSealedAccess } from '../../src/adudir-sealed.mjs';

/* 11-13 (总负责, September 986: an export failed with every template page 「there is no such file」): a closed template's
   files are opened by the desktop for Studio (adudir-engine.mjs sealed-read). This process asks Studio, its parent,
   which asks the desktop: its file server answers its own browser, the mix gets the template's sounds */
/** @type {Map<number, { done: (b: Buffer) => void, fail: (e: Error) => void }>} */
const asked = new Map();
let nextAsk = 0;
process.on('message', (/** @type {any} */ m) => {
  if (m?.type !== 'sealed-reply' || !asked.has(m.id)) return;
  const pending = asked.get(m.id); asked.delete(m.id);
  if (typeof m.data === 'string') pending?.done(Buffer.from(m.data, 'base64')); else pending?.fail(new Error(String(m.error ?? '阿杜导演没有打开这个文件')));
});
setSealedAccess({ read: (root, path) => new Promise((done, fail) => {
  const id = ++nextAsk;
  asked.set(id, { done, fail });
  process.send?.({ type: 'sealed-read', id, root, path }, (/** @type {Error | null} */ error) => { if (error) { asked.delete(id); fail(error); } });
}) });

/* Studio gone (it stopped, or was ended): nothing will take this render, and its browsers and encoders end with it */
process.on('disconnect', () => process.exit(1));

process.once('message', async (/** @type {{ args: string[], opts: Record<string, unknown> }} */ { args, opts }) => {
  const abort = new AbortController();
  process.on('message', (/** @type {{ type?: string }} */ m) => { if (m?.type === 'cancel') abort.abort(); });
  /* 总负责 11-13 (三个渲染同时跑，负载 67): a preview render gives way as soon as heavy work of another starts or the machine
     is too loaded; preview-cache.mjs asks for it again later (MACHINE_BUSY) */
  let gaveWay = false;
  /** @type {ReturnType<typeof setInterval> | null} */
  let watch = null;
  const busy = async () => {
    try {
      const q = await import('../../src/adudir-machine-queue.mjs');
      if (q.machineBusy(q.leases())) { gaveWay = true; if (watch) clearInterval(watch); abort.abort(); }
    } catch { /* looked at again */ }
  };
  if (opts.preview) { watch = setInterval(() => { void busy(); }, 3000); watch.unref?.(); }
  /** @param {unknown} message */
  const say = (message) => new Promise((done) => { process.send?.(message, () => done(undefined)); });
  try {
    /* ADuDir (track B): a preview render draws each video from what the preview plays (preview-sources.mjs) */
    const sources = /** @type {{ root: string, proxies: { on: boolean, height: number } } | undefined} */ (opts.previewSources);
    const swap = sources ? (await import('./preview-sources.mjs')).previewSource : null;
    const result = await render(args, {
      ...opts, signal: abort.signal,
      ...(sources && swap ? { swap: (/** @type {string} */ file) => swap(sources.root, file, sources.proxies) } : {}),
      /* ADuDir (track B): where the film's clips were as it was drawn (render.mjs onPlan) */
      ...(opts.preview ? { onPlan: (/** @type {unknown} */ plan) => { process.send?.({ type: 'plan', plan }); } } : {}),
      onProgress: (/** @type {number} */ done, /** @type {number} */ total) => { process.send?.({ type: 'progress', done, total }); },
      onStage: (/** @type {string} */ phase) => { process.send?.({ type: 'stage', phase }); },
      /* ADuDir (c5 11-09): waiting for the machine's browsers: who holds them */
      onWaiting: (/** @type {string} */ line) => { process.send?.({ type: 'waiting', line }); },
      /* ADuDir (c5 11-09): browsers asked for and drawing, who holds the rest */
      onLanes: (/** @type {unknown} */ lanes) => { process.send?.({ type: 'lanes', lanes }); },
    });
    await say({ type: 'done', result });
    process.exit(0);
  } catch (e) {
    await say({ type: 'failed', error: e instanceof Error ? e.message : String(e), code: gaveWay ? 'MACHINE_BUSY' : /** @type {any} */ (e)?.code });
    process.exit(1);
  }
});
