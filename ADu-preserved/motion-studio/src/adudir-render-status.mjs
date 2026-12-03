// ADuDir EP41 R8: `adu-motion render --status`: what a render that stopped kept, and what the next render of the same
// thing will draw. Every render of the project whose chunks wait in its render folder (render-resume.mjs), or only the
// one a render with these arguments would resume: each chunk whole, missing, damaged (removed, so it is drawn again)
// or being drawn now; and whether the next render can use them at all (the engine changed, or a file the film was
// drawn from changed: it starts again). Nothing is drawn; a render drawing now is only looked at.
import { readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { CHUNK_NAME, chunkFolder, chunkProblem, chunksOf, engineIdentity, placeNames, renderingNow, RESUME_MANIFEST, signature } from './render-resume.mjs';
import { fmt, locate, outDir, parseTarget, shown } from './shared.mjs';

/** A frame rate as render keeps it (`60`, `30000/1001`), as a number. @param {unknown} rate */
const rateOf = (rate) => {
  const [n, d] = String(rate).split('/').map(Number);
  return Number.isFinite(n) && n > 0 ? n / (Number.isFinite(d) && d > 0 ? d : 1) : null;
};

/**
 * @param {string[]} args what `render` was given: a range picks the render of that stretch
 * @param {{ out?: string, alpha?: boolean, root?: string, all?: boolean }} [opts]
 */
export async function renderStatus(args, opts = {}) {
  const { film: target, range } = parseTarget(args);
  const loc = locate(target, opts.root);
  const renders = outDir(loc.dir, 'render');
  /* the render these arguments make (render.mjs names its output so; a host's export keeps its chunks elsewhere) */
  const ext = opts.alpha ? '.webm' : '.mp4';
  const out = resolve(opts.out ?? (range ? join(renders, `${loc.name}-${range[0]}-${range[1]}${ext}`) : join(loc.dir, `${loc.name}${ext}`)));
  const names = placeNames({ here: loc.dir, root: loc.root });
  const lines = [];
  let kept = 0;
  const folders = readdirSync(renders).filter((n) => n.startsWith('.chunks-')).map((n) => join(renders, n));
  const mine = chunkFolder(renders, out);
  const asked = opts.all || (!range && !opts.out) ? folders : folders.filter((f) => f === mine);
  for (const folder of asked.sort((a, b) => (a === mine ? -1 : b === mine ? 1 : a.localeCompare(b)))) {
    /** @type {{ key?: string, settings?: string, files?: Record<string, string>, at?: number } | null} */
    let manifest = null;
    try { manifest = JSON.parse(readFileSync(join(folder, RESUME_MANIFEST), 'utf8')); } catch { /* cut off: nothing to resume */ }
    /** @type {any} */
    let settings = null;
    try { settings = JSON.parse(manifest?.settings ?? ''); } catch { /* none */ }
    const key = typeof manifest?.key === 'string' ? manifest.key : '';
    const head = `${key ? shown(key) : folder}${manifest?.at ? ` · kept ${new Date(manifest.at).toLocaleString()}` : ''}`;
    if (!settings || !Array.isArray(settings.frames)) { lines.push(`? ${head}: its record cannot be read; the next render of it starts again`); continue; }
    kept++;
    const [f0, f1] = settings.frames;
    const fps = rateOf(settings.fps);
    const seconds = (/** @type {number} */ frames) => (fps ? fmt(frames / fps) : `${frames} frames`);
    const owner = renderingNow(folder);
    /* what stops the next render from using any of them */
    const blockers = [];
    if (settings.engine !== engineIdentity()) blockers.push('the engine changed since (an update): the next render starts again');
    /* EP41 F11: a render with subtitles burned in draws a page made again for each render (exports.mjs burnedForRender),
       in a folder taken away after: its own files are checked when the render resumes, not here */
    const burned = Object.hasOwn(manifest?.files ?? {}, '@here/film-subtitle.mjs');
    const changed = Object.entries(manifest?.files ?? {}).filter(([name, was]) => !(burned && name.startsWith('@here/')) && signature(names.path(name)) !== was).map(([name]) => name.replace(/^@(here|root)\//, ''));
    if (changed.length) blockers.push(`changed since: ${changed.slice(0, 5).join(', ')}${changed.length > 5 ? ` and ${changed.length - 5} more` : ''}; the next render starts again`);
    const expected = fps ? chunksOf(f0, f1, fps) : [];
    const present = new Map();
    const drawing = [];
    for (const entry of readdirSync(folder)) {
      const m = CHUNK_NAME.exec(entry);
      if (!m) continue;
      const c = { a: Number(m[2]), b: Number(m[3]) };
      if (m[1] === 'drawing') drawing.push(c); else present.set(`${c.a}-${c.b}`, { c, file: join(folder, entry) });
    }
    let whole = 0, frames = 0;
    const missing = [], damaged = [];
    for (const c of expected) {
      const p = present.get(`${c.a}-${c.b}`);
      if (!p) { missing.push(c); continue; }
      const problem = chunkProblem(p.file, c);
      if (problem) {
        damaged.push({ c, problem });
        /* drawn again by the next render (and never joined): taken away now, unless a render is using the folder */
        if (owner == null) rmSync(p.file, { force: true });
      } else { whole++; frames += c.b - c.a; }
    }
    const bytes = [...present.values()].reduce((n, p) => { try { return n + statSync(p.file).size; } catch { return n; } }, 0);
    lines.push(`${owner != null ? '▶' : blockers.length ? '✗' : whole === expected.length ? '✓' : '…'} ${head}`);
    lines.push(`  ${settings.size?.w ?? '?'}×${settings.size?.h ?? '?'} at ${fps ? Number(fps.toFixed(3)) : settings.fps} fps · ${seconds(f0)}–${seconds(f1)} · ${expected.length} chunks of up to ${expected[0] ? seconds(expected[0].b - expected[0].a) : '?'}`);
    lines.push(`  ${whole} of ${expected.length} chunks whole (${seconds(frames)} of ${seconds(f1 - f0)}, ${Math.round(bytes / 1e6)} MB)${missing.length ? ` · ${missing.length} still to draw` : ''}`);
    if (burned) lines.push('  subtitles burned in: the page that draws them is made again by each render, and checked when it resumes (same subtitles and style: the chunks are used)');
    if (owner != null) lines.push(`  being drawn now (process ${owner})${drawing.length ? `: ${drawing.sort((x, y) => x.a - y.a).map((c) => `${seconds(c.a)}–${seconds(c.b)}`).join(', ')}` : ''}`);
    for (const { c, problem } of damaged) lines.push(`  ✗ chunk ${seconds(c.a)}–${seconds(c.b)}: ${problem}; ${owner != null ? 'it is drawn again once the render now drawing ends' : 'removed, the next render draws it again'}`);
    for (const blocker of blockers) lines.push(`  ✗ ${blocker}`);
    if (owner == null && !blockers.length && whole < expected.length) lines.push(`  the same render command again draws only what is missing${missing.length + damaged.length ? ` (${seconds(missing.concat(damaged.map((d) => d.c)).reduce((n, c) => n + c.b - c.a, 0))})` : ''}`);
    if (owner == null && !blockers.length && whole === expected.length && expected.length) lines.push('  every chunk is whole: the same render command again only joins them');
  }
  if (!asked.length) {
    lines.push(range || opts.out
      ? `nothing kept for ${shown(out)}: its next render draws all of it`
      : `no render of ${shown(loc.dir)} has stopped with chunks kept (they wait in ${shown(renders)} for two weeks)`);
  }
  return { ok: true, lines, kept, files: [] };
}
