import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { measureText, summarizeSlot } from './text_layout.mjs';

const [runtime, entry, input, output] = process.argv.slice(2);
if (!runtime || !entry || !input || !output) throw Error('Missing service-created layout paths');
if (fs.statSync(input).size > 2 * 1024 * 1024) throw Error('Layout input exceeds limit');
const request = JSON.parse(fs.readFileSync(input, 'utf8'));
if (request.schema_version !== 1 || request.groups.length > 200 || request.sample_count > 6000) throw Error('Invalid layout request bounds');
if (![[1920, 1080], [1080, 1920]].some(([width, height]) => width === request.width && height === request.height)) throw Error('Invalid layout dimensions');
const { chromium } = await import(pathToFileURL(path.resolve(runtime, 'node_modules/playwright-core/index.mjs')).href);
const { chrome } = await import(pathToFileURL(path.resolve(runtime, 'scripts/chrome.mjs')).href);
const thumbnailDirectory = path.join(path.dirname(output), 'shot-thumbnail-raw');
if (request.capture_thumbnails) fs.mkdirSync(thumbnailDirectory);
let browser;
try {
  browser = await chromium.launch({ executablePath: chrome(), args: ['--allow-file-access-from-files'] });
  const page = await browser.newPage({ viewport: { width: request.width, height: request.height }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('requestfailed', request => errors.push(`Resource failed: ${request.url()}`));
  await page.route('**/*', route => /^https?:/i.test(route.request().url()) ? route.abort() : route.continue());
  await page.goto(pathToFileURL(path.resolve(entry)).href);
  await page.waitForFunction(() => window.READY, null, { timeout: 90000 });
  await page.evaluate(async () => { await window.READY; await document.fonts.ready; });
  const slots = [];
  const thumbnails = [];
  for (const group of request.groups) {
    const history = new Map(group.records.map(record => [record.slot_id, []]));
    for (const frame of group.frames) {
      const transition = await page.evaluate(async ({ frame, sceneIndex }) => {
        await window.renderAt(frame / 60);
        const sc = SCENES[sceneIndex];
        if (sc.el.style.display === 'none') throw Error('Layout scene identity does not match rendered frame');
        // Decode only active media, as the real preview does. Hidden scenes may
        // have intentionally cancelled image decodes.
        const visible = [...sc.el.querySelectorAll('img')].filter(img => {
          if (!(img.getAttribute('src') || img.currentSrc)) return false;
          for (let el = img; el; el = el.parentElement) {
            const style = getComputedStyle(el);
            if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
          }
          return true;
        });
        await Promise.all(visible.map(async img => {
          const expected = img.src;
          try { await img.decode(); }
          catch (error) {
            if (error.name !== 'EncodingError' || img.src !== expected || !img.complete || !img.naturalWidth) throw error;
            await new Promise(resolve => requestAnimationFrame(resolve)); await img.decode();
          }
          if (img.src !== expected || !img.naturalWidth) throw Error('Visible layout image failed to decode');
        }));
        await new Promise(resolve => requestAnimationFrame(resolve));
        return [sceneIndex, sceneIndex + 1].some(index => {
          const next = SCENES[index], plan = window.MACRO_PLAN.scenes[index];
          return index > 0 && next?.opt.trans && Math.abs(frame - plan.output_start_frame) <= (next.opt.td || .5) * 30 + 2;
        });
      }, { frame, sceneIndex: group.scene_index });
      const measured = await page.evaluate(measureText, { sceneIndex: group.scene_index, records: group.records });
      for (const row of measured) history.get(row.slot_id).push({ frame, transition: !!transition, observations: row.observations });
      if (request.capture_thumbnails && frame === group.thumbnail?.frame) {
        const filename = `shot-${String(group.scene_index).padStart(3, '0')}.jpg`;
        if (group.thumbnail.filename !== filename) throw Error('Invalid thumbnail identity');
        // Capture the same decoded, native-sized composition inspected above.
        // No source-video or template-demo image stands in for this frame.
        const bytes = await page.screenshot({ type: 'jpeg', quality: 65 });
        if (bytes.length > 2 * 1024 * 1024) throw Error('Shot thumbnail exceeds limit');
        fs.writeFileSync(path.join(thumbnailDirectory, filename), bytes, { flag: 'wx' });
        thumbnails.push({ ...group.thumbnail });
      }
    }
    for (const record of group.records) slots.push(summarizeSlot(record, history.get(record.slot_id)));
  }
  if (errors.length) throw Error(errors.slice(0, 20).join('\n'));
  const blocking = slots.filter(slot => slot.status === 'persistent_overflow').length;
  const review = slots.filter(slot => !['persistent_overflow', 'no_overflow_observed', 'initial_only'].includes(slot.status)).length;
  const overlaps = slots.filter(slot => slot.overlap_review).length;
  const overlapCoverage = slots.every(slot => slot.overlap_samples_complete) ? 'sampled' : 'bounded';
  fs.writeFileSync(output, JSON.stringify({ schema_version: 1, input_sha256: request.input_sha256,
    fps: 60, total_frames: request.total_frames, width: request.width, height: request.height,
    coverage: request.coverage, sampled_frames: request.sample_count,
    status: blocking ? 'needs_text_changes' : review || overlaps || overlapCoverage === 'bounded' || request.coverage !== 'complete' ? 'review_required' : 'no_overflow_observed',
    blocking_count: blocking, review_count: review, overlap_count: overlaps, overlap_coverage: overlapCoverage, slots,
    ...(request.capture_thumbnails ? { thumbnails } : {}),
    scope: 'Sampled DOM text ranges at peak authored opacity; persistent horizontal clipping only blocks; vertical ranges and escaped positioned content require review; axis-aligned inset and rounded central strips only. Presenter overlap uses sparse native hit stacks, review only; no glyph pixels, mask alpha, other overlays, semantics or full visual acceptance.' }), { flag: 'wx' });
  console.log(JSON.stringify({ sampled_frames: request.sample_count, slots: slots.length, blocking, review, overlaps, overlapCoverage }));
} finally { await browser?.close(); }
