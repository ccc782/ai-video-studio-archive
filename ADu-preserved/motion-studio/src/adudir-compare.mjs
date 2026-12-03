/**
 * ADuDir AD-19 (deep production, C16): `adu-motion compare` — the film now against the film as it was marked, the
 * same moments drawn both ways and compared, so an assistant that changed one thing sees what else it changed.
 *
 *   adu-motion compare --mark [--name <n>]       keep the film as it is now (code copied, media linked) to compare with
 *   adu-motion compare [t … | a-b] [--name <n>]  compare: each moment and ±0.75 s around it (a stretch: across it)
 *
 * What it says is only what is new since the mark (expert-code render-check: motionSweep + layoutDelta): a picture gone
 * blank, new content at the edges, words too small, cut or off the frame, words run into each other, a presenter
 * covered, and (v6 eval 11-09: both broken runs did this) words or a presenter that were there and are gone or faded.
 * Each moment to look at is drawn as it was and as it is now, side by side in files, for the assistant to look at.
 * Nothing it says fails the command: `~` is to look at (the person may have asked for that change).
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { locate, outDir, shown, UsageError } from './shared.mjs';
import { TOOL_DIR } from './project-format.mjs';

export const COMPARE_HELP = `adu-motion compare --mark [--name <n>]
adu-motion compare [t …  | a-b] [--name <n>]

  Before you change a film, mark it; after, compare: the same moments drawn as they were and as they are now, and
  what is new said: a picture gone blank, new content at its edges, words too small, cut or off the frame, words run
  into each other, a presenter covered, and words or a presenter that were there and are gone or faded.

  --mark          keep the film as it is now to compare with (.adudir-motion/baseline/<name>/: its code copied, its
                  media linked); mark again to start over
  --name <n>      a mark of its own, by any words (default: start)
  t …             moments (seconds of the film): each one and 0.75 s either side of it, every 1/8 s
  a-b             a stretch, across it (at most 40 moments)
                  without either: the whole film, 40 moments spread over it

  Each moment to look at is written as <t>.before.jpg and <t>.now.jpg under .adudir-motion/cache/compare/: look at
  both. \`~\` is to look at, not a failure: a change the person asked for (a title they wanted gone) is said too.
  Exit status: 0 compared (whatever it says), 1 the film could not be drawn, 2 no mark yet or a wrong command.`;

const NAME = /^[\w.-]{1,40}$/;
const DEVICE = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i;   // names Windows keeps for devices
const baseDir = (root, name) => join(root, TOOL_DIR, 'baseline', name);

/**
 * 总指挥 11-20 (B261120-32: 阿杜 named its mark 「套用前」, was told 「--name is letters, digits, . _ -」, could make nothing
 * of it and stopped): a mark's name is a label, any words. The folder it is kept in is worked out here, never asked of
 * whoever names it: a plain name (letters, digits, . _ -, at most 40) is the folder itself, as before; any other label
 * has a folder of its own — what it has of plain letters, and a short hash of the whole label — the same one every
 * time that label is given. Never `.` or `..` (they were taken as names before: `--mark --name ..` would have put the
 * mark over .adudir-motion itself), nor a name Windows keeps for a device.
 * @param {unknown} given @returns {{ label: string, dir: string }} the label to say, the folder under baseline/
 */
export function markName(given) {
  const said = typeof given === 'string' ? given.normalize('NFC').trim() : '';
  if (!said) return { label: 'start', dir: 'start' };
  if (NAME.test(said) && !/^\.+$/.test(said) && !DEVICE.test(said)) return { label: said, dir: said };
  const plain = said.replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24).replace(/-+$/, '');
  const dir = `${plain && !DEVICE.test(plain) ? plain : 'mark'}-${createHash('sha256').update(said).digest('hex').slice(0, 10)}`;
  return { label: [...said].slice(0, 60).join(''), dir };
}

/** The stage size and frame rate composition.html says (1920 × 1080 and 30 when it says none). */
export function filmShape(html) {
  const vp = /<meta\s+name=["']viewport["']\s+content=["']([^"']*)["']/i.exec(html)?.[1] ?? '';
  const width = Number(/width\s*=\s*(\d+)/.exec(vp)?.[1]) || 1920, height = Number(/height\s*=\s*(\d+)/.exec(vp)?.[1]) || 1080;
  const said = /<meta\s+name=["']film-fps["']\s+content=["']([^"']*)["']/i.exec(html)?.[1];
  const fps = Number(said) > 0 ? Number(said) : said === 'auto' ? 60 : 30;
  return { width, height, fps };
}

/** The moments to compare: as asked (t …, a-b), or spread over the whole film. */
export function compareTimes(args, duration, cap = 40) {
  const times = [], ranges = [];
  for (const a of args) {
    if (/^\d+(\.\d+)?$/.test(a)) times.push(Number(a));
    else if (/^\d+(\.\d+)?-\d+(\.\d+)?$/.test(a)) {
      const [x, y] = a.split('-').map(Number);
      if (!(y > x)) throw new UsageError(`range ${a}: the end must be after the start`);
      ranges.push([x, y]);
    } else throw new UsageError(`compare: ${a} is not a moment (12.4) or a stretch (10-20)`);
  }
  const spread = ([x, y], n) => Array.from({ length: n }, (_, i) => Math.round((x + ((y - x) * (i + 0.5)) / n) * 1000) / 1000);
  if (ranges.length) return { sweep: false, times: ranges.flatMap((r) => spread(r, Math.max(1, Math.floor(cap / ranges.length)))) };
  if (times.length) return { sweep: true, times };
  if (!(duration > 0)) throw new UsageError('compare: the film says no length; name the moments (t …) or a stretch (a-b)');
  return { sweep: false, times: spread([0, duration], cap) };
}

export async function compare(args, opts = {}) {
  const { label: name, dir } = markName(opts.name);
  const { root } = locate('.');
  const base = baseDir(root, dir);
  const { snapshotBaseline } = await import('./expert-code/workspace.mjs');
  if (opts.mark) {
    const { copied, linked } = snapshotBaseline(root, base);
    writeFileSync(join(base, '..', `${dir}.json`), JSON.stringify({ name, dir, at: new Date().toISOString(), copied, linked }, null, 2));
    return { ok: true, lines: [`marked the film as it is now (${name}: ${copied} files copied, ${linked} media linked); \`adu-motion compare [t … | a-b]\` compares with it`] };
  }
  if (!existsSync(join(base, 'composition.html'))) {
    return { ok: false, usage: true, lines: [`compare: no mark ${name} yet: \`adu-motion compare --mark${name === 'start' ? '' : ` --name ${NAME.test(name) ? name : JSON.stringify(name)}`}\` before you change the film`] };
  }
  const shape = filmShape(readFileSync(join(root, 'composition.html'), 'utf8'));
  const { openPageDriver } = await import('./expert-code/playwright-driver.mjs');
  const { captureFrames, COMPARE_FRAME_EDGE, motionSweep } = await import('./expert-code/render-check.mjs');
  // Keep the composition on both sides and reuse the engine's FFmpeg still when Chromium cannot present a video frame.
  const o = { entry: 'composition.html?film-still=ffmpeg', engine: true, ...shape };
  let then, now;
  try {
    then = await openPageDriver({ root: base, ...o });
    now = await openPageDriver({ root, ...o });
    const { sweep, times } = compareTimes(args, now.duration ?? then.duration);
    const s = await motionSweep(now, then, times, sweep ? { fps: shape.fps } : { fps: shape.fps, half: 0, cap: 40 });
    const lines = [`compared ${s.scanned} moment${s.scanned === 1 ? '' : 's'} with the mark ${name}`];
    if (!s.flagged.length) {
      lines.push('nothing new: no blank picture, nothing new at the edges, no words too small, cut, off the frame or run together, no presenter covered, nothing that was there gone or faded');
      return { ok: true, lines };
    }
    for (const f of s.flagged) lines.push(`~ ${f.t.toFixed(2)} s  ${f.kind}  ${f.detail}`);
    const dir = outDir(root, 'compare');
    const view = { width: shape.width, height: shape.height };
    const big = { maxEdge: COMPARE_FRAME_EDGE }; // 960：小字也看得清
    const [was, is] = [await captureFrames(then, s.look_at, view, big), await captureFrames(now, s.look_at, view, big)];
    lines.push('look at each, as it was and as it is now (a change the person asked for is fine: say so):');
    for (let i = 0; i < was.length; i++) {
      const t = was[i].t.toFixed(2), a = join(dir, `${t}.before.jpg`), b = join(dir, `${t}.now.jpg`);
      writeFileSync(a, was[i].jpeg); writeFileSync(b, is[i].jpeg);
      lines.push(`  ${t} s  ${shown(a)}  ${shown(b)}`);
    }
    return { ok: true, lines };
  } catch (error) {
    if (/\b(?:video_frame_not_presented|video_decode_failed)\b|source image cannot be decoded/i.test(String(error))) {
      return { ok: false, lines: ['这台电脑暂时取不到对比画面。请保留当前模板，改用已导出的视频对比画面，或先跳过对比。'] };
    }
    throw error;
  } finally {
    await Promise.allSettled([then?.close(), now?.close()]);
  }
}

