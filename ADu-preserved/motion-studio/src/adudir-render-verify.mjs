// ADuDir (EP41 report P0, `render --verify`): a rendered film checked before it is called done. Every problem EP41's
// assistant found by measuring frames itself is looked for here, on the film as it came out:
//
//   cuts      each clip's first frame in the film, against the same moment drawn afresh as `look` draws it (F20: a frame
//             with no clip on it, only the HUD); and against the frames either side (F16: two shots averaged into a
//             grey frame)
//   flashes   a black frame or two inside the film (a stretch of black at its start or end, or a long one, is a fade)
//   decoding  the whole file decodes without an error
//   sound     integrated loudness and true peak (EBU R128), held to `--loudness` when it was asked for
//
// The pictures are compared small (160 × 90, grey): a blurred frame and a sharp one of the same moment differ only along
// what moves, a frame of another shot or of nothing differs everywhere.
import { execFile } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { frameSeconds } from './frame-rate.mjs';
import { SRGB_TO_BT709 } from './adudir-bt709-curve.mjs';
import { removeTree } from './remove-tree.mjs';

const W = 160, H = 90, PX = W * H;
/** A cut frame this far (mean grey difference, 0–255) from its moment drawn afresh is not that moment. EP41: right cuts
 * 1.9–4.6 (a blurred frame against a sharp one, JPEG), a missing clip 15.3, two shots averaged 100 */
export const CUT_APART = 9;
/** How far into its frame a cut's moment is drawn afresh: a hair past the time the render drew it, enough to catch a clip
 * that starts a nanosecond late (F20: nothing on its first frame) and far less than any frame's own edge. adudir-83
 * 11-12: 1 ms (with the host's own step into the frame) crossed a frame edge 1.7 ms away in 60 fps phone footage
 * (IMG_6741#t=1.15, next frame at 1.151667; a .mov's clock ticks 1/600 s): the check drew the next source frame and
 * called a right cut wrong (grey 9.7). 0.1 ms stays inside the frame the render took. */
const FRESH_AFTER = 0.0001;
/** A flash: black for at most this long, inside the film. */
const FLASH_S = 0.1;
/**
 * 总指挥 11-21 (986 September 2.2.6: a film 27.9 s black went out as done — only flashes were looked for): a stretch of
 * near-black this long, anywhere in the film, is said — to look at, not a failure (a film may mean it). Fades and dips
 * to black are far shorter; a held black at a start or an end is a second or two.
 */
export const LONG_BLACK_S = 3;
/** Brighter than this in the middle of a near-black stretch (YMAX, 0–255): words or a light on a dark page, not black. */
const BRIGHT_Y = 160;
/** blackdetect's stretches, as it said them. @param {string} said */
export const blackStretches = (said) => [...said.matchAll(/black_start:([\d.]+) black_end:([\d.]+) black_duration:([\d.]+)/g)]
  .map((m) => ({ from: Number(m[1]), to: Number(m[2]), long: Number(m[3]) }));

/** The brightest of the frame in the middle of a stretch: a dark title page with small light words is near-black to
 *  blackdetect (most of its pixels are), never to the eye. @param {string} file @param {{ from: number, to: number }} s
 * @param {AbortSignal} [signal] */
export async function brightInside(file, s, signal) {
  const at = (s.from + s.to) / 2;
  const r = await run(['-v', 'error', '-ss', at.toFixed(3), '-i', file, '-frames:v', '1', '-vf', 'signalstats,metadata=print:key=lavfi.signalstats.YMAX:file=-', '-f', 'null', '-'], { signal });
  const y = Number(/YMAX=([\d.]+)/.exec(r.stdout.toString('utf8'))?.[1]);
  return Number.isFinite(y) && y >= BRIGHT_Y;
}

/** The long near-black stretches of blackdetect's, without those with light words in them.
 * @param {string} file @param {{ from: number, to: number, long: number }[]} stretches @param {AbortSignal} [signal] */
export async function longBlacks(file, stretches, signal) {
  const out = [];
  for (const s of stretches) if (s.long >= LONG_BLACK_S && !(await brightInside(file, s, signal))) out.push(s);
  return out;
}

/** A film made by another way (the app's exports): its long black stretches, read in one pass. A transparent film is
 *  black wherever nothing is drawn: none. @param {string} file @param {{ signal?: AbortSignal, alpha?: boolean }} [o] */
export async function scanLongBlack(file, { signal, alpha = false } = {}) {
  if (alpha) return [];
  const r = await run(['-v', 'info', '-i', file, '-an', '-vf', 'blackdetect=d=0:pix_th=0.06:pic_th=0.98', '-f', 'null', '-'], { signal });
  if (r.failed) return [];
  return longBlacks(file, blackStretches(r.stderr), signal);
}

/** What is said of them, to the person: 「第 12–39.9 秒几乎全黑（共 27.9 秒），确认一下是不是缺了画面」.
 * @param {{ from: number, to: number, long: number }[]} longs */
export function longBlackSaid(longs) {
  if (!longs.length) return '';
  const n = (/** @type {number} */ x) => String(Math.round(x * 10) / 10);
  return `${longs.slice(0, 3).map((s) => `第 ${n(s.from)}–${n(s.to)} 秒几乎全黑（共 ${n(s.long)} 秒）`).join('，')}${longs.length > 3 ? ` 等 ${longs.length} 段` : ''}，确认一下是不是缺了画面。`;
}

/** The picture's mean brightness frame by frame around a black (0.3 s each side): a dip goes down into it and comes back
 *  up, at least three frames each side, by a few levels at least; a flash is cut in (flat, then black).
 * @param {string} file @param {{ from: number, to: number }} f @param {AbortSignal} [signal] */
export async function isDip(file, f, signal) {
  const from = Math.max(0, f.from - 0.3), span = f.to - from + 0.3;
  const r = await run(['-v', 'error', '-ss', from.toFixed(3), '-t', span.toFixed(3), '-i', file, '-vf', 'scale=96:-2,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-', '-f', 'null', '-'], { signal });
  if (r.failed) return false;
  /** @type {{ t: number, y: number }[]} */
  const frames = [];
  let t = NaN;
  for (const line of r.stdout.toString('utf8').split('\n')) {
    const at = /pts_time:([\d.]+)/.exec(line); if (at) { t = from + Number(at[1]); continue; }
    const y = /YAVG=([\d.]+)/.exec(line); if (y && Number.isFinite(t)) frames.push({ t, y: Number(y[1]) });
  }
  const before = frames.filter((x) => x.t < f.from - 1e-3).map((x) => x.y), after = frames.filter((x) => x.t > f.to + 1e-3).map((x) => x.y);
  const steady = (/** @type {number[]} */ v, /** @type {1 | -1} */ way) => v.every((y, i) => i === 0 || way * (y - v[i - 1]) >= -3);
  return before.length >= 3 && after.length >= 3 && steady(before, -1) && steady(after, 1)
    && before[0] - before[before.length - 1] >= 6 && after[after.length - 1] - after[0] >= 6;
}

/** ffmpeg, its output and what it said; `failed` its own error when it did not finish (not found, an option it does not take).
 * @param {string[]} args @param {{ maxBuffer?: number, signal?: AbortSignal }} [o]
 * @returns {Promise<{ stdout: Buffer, stderr: string, failed: string | null }>} */
function run(args, { maxBuffer = 256 * 2 ** 20, signal } = {}) {
  return new Promise((done, fail) => {
    execFile('ffmpeg', ['-hide_banner', '-nostdin', ...args], { encoding: 'buffer', maxBuffer, signal, windowsHide: true }, (error, stdout, stderr) => {
      if (signal?.aborted) return fail(new Error('cancelled'));
      const said = String(stderr ?? '');
      done({ stdout: stdout ?? Buffer.alloc(0), stderr: said, failed: error ? (said.trim().split('\n').slice(-2).join(' ') || error.message) : null });
    });
  });
}

/** Mean absolute difference of two grey pictures. @param {Buffer} a @param {Buffer} b */
export const apart = (a, b) => { let s = 0; for (let i = 0; i < PX; i++) s += Math.abs(a[i] - b[i]); return s / PX; };
/** Mean grey. @param {Buffer} a */
const mean = (a) => { let s = 0; for (let i = 0; i < PX; i++) s += a[i]; return s / PX; };

/**
 * A frame averaged out of the two either side of it: its grey between theirs, theirs far apart (F16).
 * @param {number} before @param {number} at @param {number} after
 */
export const blended = (before, at, after) => Math.abs(before - after) > 20 && Math.min(before, after) + 6 < at && at < Math.max(before, after) - 6 && Math.abs(after - at) > 6;

/**
 * The film's cuts in [from, to): the first frame of each clip that starts after the stretch's first frame, as the film
 * draws it (a clip shows from its start, to a microsecond: timeline.mjs showsAt).
 * @param {{ id: string, at: number }[]} clips @param {number} f0 @param {number} f1 @param {{ numerator: number, denominator: number }} rate
 */
/**
 * The frames to keep as an FFmpeg select expression: runs of frames as between(), summed as a balanced tree. One eq()
 * per frame joined by + nests past the expression parser's limit (~100) on a film with about 33 shots or more, and the
 * whole check failed with 「Cannot allocate memory」 (adudir-83 11-12; their patch, eval r1 41/41).
 * @param {number[]} frames sorted, distinct
 */
export function framePick(frames) {
  /** @type {[number, number][]} */
  const runs = [];
  for (const n of frames) { const last = runs.at(-1); if (last && n === last[1] + 1) last[1] = n; else runs.push([n, n]); }
  const tree = (/** @type {string[]} */ x) => (x.length === 1 ? x[0] : `(${tree(x.slice(0, x.length >> 1))}+${tree(x.slice(x.length >> 1))})`);
  return runs.length ? tree(runs.map(([a, b]) => `between(n\\,${a}\\,${b})`)) : '0';
}

export function cutFrames(clips, f0, f1, rate) {
  const fps = rate.numerator / rate.denominator;
  /** @type {Map<number, string[]>} */
  const at = new Map();
  for (const c of clips) {
    const f = Math.ceil((c.at - 1e-6) * fps - 1e-9);
    if (f <= f0 || f >= f1) continue;
    at.set(f, [...(at.get(f) ?? []), c.id]);
  }
  return [...at.entries()].sort((a, b) => a[0] - b[0]).map(([frame, ids]) => ({ frame, ids }));
}

/**
 * Check a rendered film.
 * @param {{ out: string, film: { seek: (t: number) => Promise<void>, capture: (o: any) => Promise<Buffer> } | null, clips: { id: string, at: number }[],
 *   f0: number, f1: number, rate: { numerator: number, denominator: number }, loudness?: number | null, hasSound: boolean, signal?: AbortSignal,
 *   dissolves?: { start: number, end: number }[], alpha?: boolean, curve?: boolean | null }} o
 * `curve`: the film's pictures were written with BT.709's curve (adudir-bt709-curve.mjs, 总指挥 11-16): each moment drawn
 * afresh is turned the same way before the two are compared (the darks of a page are 13 levels apart otherwise); null,
 * not known (a film made before it, `--check`): the nearer of the two.
 */
export async function verifyRender({ out, film, clips, f0, f1, rate, loudness = null, hasSound, signal, dissolves = [], alpha = false, curve = true }) {
  const total = f1 - f0;
  const cuts = cutFrames(clips, f0, f1, rate).filter((c) => c.frame - f0 >= 1 && c.frame - f0 < total - 1);
  /** @type {{ check: string, ok: boolean, said: string, at?: number }[]} */
  const checks = [];

  /* 1. the whole file decodes */
  const decoded = await run(['-v', 'error', '-i', out, '-f', 'null', '-'], { signal });
  const errors = decoded.failed && !decoded.stderr.trim() ? [decoded.failed] : decoded.stderr.trim().split('\n').filter(Boolean);
  checks.push({ check: 'decode', ok: !errors.length, said: errors.length ? `${errors.length} decoding errors: ${errors.slice(0, 3).join(' | ')}` : 'decodes without an error' });

  /* 2. one pass: the frames around each cut, small and grey; black stretches; loudness */
  const wanted = [...new Set(cuts.flatMap((c) => [c.frame - 1, c.frame, c.frame + 1].map((f) => f - f0)))].sort((a, b) => a - b);
  const pick = framePick(wanted);
  const graph = [`[0:v]split[a][b]`, `[a]select='${pick}',scale=${W}:${H}:flags=area,format=gray[s]`, `[b]blackdetect=d=0:pix_th=0.06:pic_th=0.98,nullsink`];
  if (hasSound) graph.push('[0:a]ebur128=peak=true,anullsink');
  const pass = await run(['-v', 'info', '-i', out, '-filter_complex', graph.join(';'), '-map', '[s]', '-fps_mode', 'passthrough', '-f', 'rawvideo', '-'], { signal });
  if (pass.failed) checks.push({ check: 'frames', ok: false, said: `the film's frames and sound could not be read: ${pass.failed}` });
  /** @type {Map<number, Buffer>} */
  const shot = new Map();
  wanted.forEach((n, i) => { const b = pass.stdout.subarray(i * PX, (i + 1) * PX); if (b.length === PX) shot.set(n, b); });

  /* 3. each cut's moment drawn afresh, as look draws it */
  /** each cut's moment drawn afresh, small and grey: with BT.709's curve as the film was written, and as drawn
   * @type {Map<number, Buffer[]>} */
  const fresh = new Map();
  if (film && cuts.length) {
    const dir = mkdtempSync(join(tmpdir(), 'adu-verify-'));
    try {
      const files = [];
      for (const [i, c] of cuts.entries()) {
        if (signal?.aborted) throw new Error('cancelled');
        /* a millisecond into the frame, as look is asked a moment by hand: a cut drawn right only on the frame's exact
           time (F20: a clip start read a nanosecond late) shows up as two pictures; the picture of a millisecond later
           is the same one */
        await film.seek(frameSeconds(c.frame, rate) + FRESH_AFTER);
        const file = join(dir, `${String(i).padStart(4, '0')}.png`);
        writeFileSync(file, await film.capture({ format: 'png' }));
        files.push(file);
      }
      for (const turned of curve == null ? [true, false] : [curve]) {
        const drawn = await run(['-v', 'error', '-framerate', '1', '-i', join(dir, '%04d.png'), '-vf', `${turned ? `${SRGB_TO_BT709},` : ''}scale=${W}:${H}:flags=area,format=gray`, '-f', 'rawvideo', '-'], { signal });
        cuts.forEach((c, i) => { const b = drawn.stdout.subarray(i * PX, (i + 1) * PX); if (b.length === PX) fresh.set(c.frame, [...(fresh.get(c.frame) ?? []), b]); });
      }
    } finally { removeTree(dir); }
  }

  for (const c of cuts) {
    const at = frameSeconds(c.frame, rate);
    const [before, frame, after] = [c.frame - 1, c.frame, c.frame + 1].map((f) => shot.get(f - f0));
    if (!before || !frame || !after) { checks.push({ check: 'cut', ok: false, at, said: `${c.ids.join(', ')} at ${at.toFixed(3)} s: its frames could not be read from the film` }); continue; }
    const [a, b, d] = [before, frame, after].map(mean);
    /* a dissolve averages two shots on purpose */
    const dissolving = dissolves.some((p) => at >= p.start - 1e-6 && at < p.end);
    const mix = !dissolving && blended(a, b, d);
    const looks = fresh.get(c.frame) ?? [];
    const off = looks.length ? Math.min(...looks.map((look) => apart(frame, look))) : null;
    /* the moment drawn afresh decides (a shot that opens on a flash of its own looks blended by its grey alone); without
       it, the grey either side does */
    const ok = off != null ? off <= CUT_APART : !mix;
    checks.push({ check: 'cut', ok, at,
      said: `${c.ids.join(', ')} at ${at.toFixed(3)} s (frame ${c.frame}): grey ${a.toFixed(0)} | ${b.toFixed(0)} | ${d.toFixed(0)}${off != null ? `, ${off.toFixed(1)} from the moment drawn afresh` : ''}${ok ? '' : mix ? ' ✗ two shots averaged (the cut inside the exposure)' : ' ✗ not the picture of its moment (a clip missing, or another one)'}` });
  }

  /* 4. black: a flash inside the film is a fault; black at its start or end, or longer, is a fade */
  const end = total / (rate.numerator / rate.denominator);
  const stretches = blackStretches(pass.stderr);
  const flashes = stretches.filter((s) => s.long <= FLASH_S && s.from > 0.05 && s.to < end - 0.05);
  /* 阿杜-模板制作 11-13 (A1-2 at 82.067 s: a designed dip to dark between two shots, brightness 38 → 29 → 40, called a
     flash): a black that the picture goes down into and comes back up from, frame by frame, is a dip — a transition, not
     a fault; only a black cut in suddenly is a flash */
  const dips = [], faults = [];
  for (const f of alpha ? [] : flashes) (await isDip(out, f, signal) ? dips : faults).push(f);
  /* a transparent film is black wherever nothing is drawn: no flash to tell */
  if (!alpha) checks.push({ check: 'black', ok: !faults.length,
    said: [faults.length ? `${faults.length} black flashes: ${faults.slice(0, 5).map((s) => `${s.from.toFixed(3)} s`).join(', ')}` : 'no black frame flashes inside the film',
      ...(dips.length ? [`${dips.length} dips to dark (faded down and up, a transition): ${dips.slice(0, 5).map((s) => `${s.from.toFixed(3)} s`).join(', ')}`] : [])].join('; ') });
  /* 总指挥 11-21: a long stretch of near-black (LONG_BLACK_S), anywhere — said to look at, never failed */
  if (!alpha) {
    const longs = await longBlacks(out, stretches, signal);
    checks.push({ check: 'black-long', ok: !longs.length, at: longs[0]?.from,
      said: longs.length ? `${longs.length} long near-black stretch${longs.length > 1 ? 'es' : ''}: ${longs.slice(0, 3).map((s) => `${s.from.toFixed(1)}–${s.to.toFixed(1)} s (${s.long.toFixed(1)} s)`).join(', ')} — look whether a picture is missing` : `no near-black stretch of ${LONG_BLACK_S} s or more` });
  }

  /* 5. loudness */
  if (hasSound) {
    const summary = pass.stderr.slice(pass.stderr.lastIndexOf('Summary:'));
    const integrated = Number(/I:\s+(-?[\d.]+) LUFS/.exec(summary)?.[1]);
    const peak = Number(/Peak:\s+(-?[\d.]+) dBFS/.exec(summary)?.[1]);
    const held = loudness == null || (Math.abs(integrated - loudness) <= 1 && peak <= -0.9);
    checks.push({ check: 'loudness', ok: Number.isFinite(integrated) && held,
      said: `${integrated} LUFS, true peak ${peak} dBTP${loudness != null ? ` (asked ${loudness} LUFS, peaks under -1 dBTP)` : ''}` });
  }

  const failed = checks.filter((c) => !c.ok);
  /* 总指挥 11-15: `ok`, every check passed; `usable`, the film can be delivered (it decodes, its frames and sound read).
     A cut, a black flash or the loudness off is said, to look at; the render is done all the same */
  const report = { ok: !failed.length, usable: !failed.some((c) => FATAL_CHECKS.has(c.check)), checked: new Date().toISOString(), film: out, frames: total, cuts: cuts.length, checks };
  writeFileSync(`${out}.verify.json`, `${JSON.stringify(report, null, 1)}\n`);
  return report;
}

/** The checks a film cannot be delivered without (it decodes; its frames and sound can be read). The rest (each cut the
 *  picture of its moment, no black flash, the loudness asked) are heuristics a film is made without: said, not failed. */
export const FATAL_CHECKS = new Set(['decode', 'frames']);

/** What the render says of it. @param {Awaited<ReturnType<typeof verifyRender>>} report @param {string} shownFile */
export function verifyLines(report, shownFile) {
  const cuts = report.checks.filter((c) => c.check === 'cut');
  const failed = report.checks.filter((c) => !c.ok);
  const usable = report.usable ?? !failed.some((c) => FATAL_CHECKS.has(c.check));
  const lines = [report.ok
    ? `✓ verified: ${cuts.length} cuts each the picture of its moment, no two shots averaged; ${report.checks.filter((c) => c.check !== 'cut').map((c) => c.said).join('; ')}`
    : usable ? `~ verify: the film is made; ${failed.length} of ${report.checks.length} checks to look at`
      : `✗ verify failed (${failed.length} of ${report.checks.length} checks): the film is not ready to deliver`];
  for (const c of failed) lines.push(`  ${FATAL_CHECKS.has(c.check) ? '✗' : '~'} ${c.check}: ${c.said}`);
  lines.push(`  report: ${shownFile}`);
  return lines;
}
