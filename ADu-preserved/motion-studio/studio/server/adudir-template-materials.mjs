// @ts-check
/**
 * c5 11-12 P2 (替换素材 skipped what an import does): a generator template's project (September and the like) says how
 * its footage is brought in — media-jobs.json, the media jobs its prepare left, done once on this computer by
 * backend/vlog/rhythm_build.py materialize: a 4K or HDR clip conformed (covering the template's frame, HDR to SDR,
 * H.264 every `gop` frames), any other clip copied with each in-point moved to the middle of the frame showing there (a
 * phone's varying frame rate: every decode agrees on that frame). A clip put in later by 替换素材 is brought in the same
 * way, judged by its own picture (a 4K HLG phone clip replacing a light one is conformed though the clip it replaces was
 * only copied). A project without media-jobs.json is an ordinary one: 替换素材 is the same import as the media pane's.
 *
 * Kept in step with rhythm_build.py: HDR_TO_SDR, the conform's filters and encoder settings, mid_frame.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { mkdir, rename, rm } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';
import { runMediaWork, runMediaTool, mediaSlots, isMediaAbort } from './adudir-media-tools.mjs';
import { probe } from './derived.mjs';
import { readable } from './files.mjs';

export const MEDIA_JOBS = 'media-jobs.json';
/** rhythm_build.py HDR_TO_SDR: the same conversion the template's own conform makes */
export const HDR_TO_SDR = 'colorspace=all=bt709:iall=bt2020:itrc=bt2020-10:fast=0:format=yuv420p';
const HDR = new Set(['arib-std-b67', 'smpte2084']);
const VIDEO = /\.(mp4|mov|m4v|webm|mkv|avi)$/i;
const SLOTS = mediaSlots(1), PROBE_SLOTS = mediaSlots(2);
const RECIPE = 'adudir-template-conform/1';

/**
 * @typedef {{ kind: string, clip?: string, out?: string, snap?: boolean, conform?: { cover?: [number, number], sdr?: boolean, gop?: number } }} MediaJob
 * @typedef {{ job: MediaJob | null, cover: [number, number] | null, gop: number }} MaterialRule
 * @typedef {{ conform: { cover: [number, number], sdr: boolean, gop: number } } | { snap: true }} MaterialPlan
 */

/**
 * The project's material rule for a clip whose file is `clipSrc` (its src, fragment and all): the footage job that made
 * it (or none: a clip the template did not bring), the frame the template conforms to and its key-frame distance.
 * Null for a project without media jobs (an ordinary project). @param {string} root @param {string} clipSrc
 * @returns {MaterialRule | null}
 */
export function templateMaterials(root, clipSrc) {
  let doc;
  try { doc = JSON.parse(readFileSync(join(root, MEDIA_JOBS), 'utf8')); } catch { return null; }
  /** @type {MediaJob[] | null} */
  const jobs = Array.isArray(doc?.jobs) ? doc.jobs.filter((/** @type {unknown} */ j) => j && typeof j === 'object') : null;
  if (!jobs) return null;
  const rel = String(clipSrc ?? '').split(/[?#]/)[0];
  const job = jobs.find((j) => j.kind === 'footage' && j.out === rel) ?? null;
  const box = (/** @type {unknown} */ c) => Array.isArray(c) && c.length === 2 && c.every((n) => Number.isSafeInteger(n) && n > 0) ? /** @type {[number, number]} */ ([c[0], c[1]]) : null;
  const cover = box(job?.conform?.cover) ?? jobs.map((j) => box(j.conform?.cover)).find(Boolean) ?? null;
  const gop = Number(job?.conform?.gop ?? jobs.find((j) => Number(j.conform?.gop) > 0)?.conform?.gop ?? 15);
  return { job, cover, gop: Number.isSafeInteger(gop) && gop > 0 ? gop : 15 };
}

/**
 * How a clip with these facts (derived.mjs probe: its size as shown, its transfer) comes into this template: conformed
 * when it is HDR or bigger than the template's frame, else copied with its in-points on frame middles.
 * @param {MaterialRule} rule @param {{ width?: number, height?: number, transfer?: string | null }} facts @param {{ w: number, h: number }} stage
 * @returns {MaterialPlan}
 */
export function materialPlan(rule, facts, stage) {
  const cover = rule.cover ?? /** @type {[number, number]} */ ([stage.w, stage.h]);
  const hdr = HDR.has(String(facts.transfer ?? ''));
  const big = Math.max(Number(facts.width) || 0, Number(facts.height) || 0) > Math.max(cover[0], cover[1]);
  return hdr || big ? { conform: { cover, sdr: hdr, gop: rule.gop } } : { snap: true };
}

/** @param {'ffmpeg'|'ffprobe'} name @param {string[]} args @param {import('./adudir-media-tools.mjs').MediaSlots} slots */
async function tool(name, args, slots) {
  try { return await runMediaTool(name, args, slots); }
  catch (error) {
    if (isMediaAbort(error)) throw error;
    throw new Error(error instanceof Error ? error.message : String(error));
  }
}

/**
 * The template's conform of `rel` (rhythm_build.py materialize's `conform` job), made once beside it in assets/footage
 * and named by its source and recipe: the project path of the copy.
 * @param {string} root @param {string} rel @param {{ cover: [number, number], sdr: boolean, gop: number }} conform @param {AbortSignal} [signal]
 */
export async function conformFootage(root, rel, conform, signal) {
  const src = readable(root, rel), info = statSync(src);
  const [W, H] = conform.cover;
  const key = createHash('sha256').update(`${RECIPE}\0${rel}\0${info.size}\0${info.mtimeMs}\0${W}x${H}\0${conform.sdr}\0${conform.gop}`).digest('hex').slice(0, 10);
  const out = `assets/footage/${basename(rel, extname(rel))}-${key}-${Math.min(W, H)}p.mp4`, dst = join(root, out);
  if (existsSync(dst)) return out;
  const vf = `${conform.sdr ? `${HDR_TO_SDR},` : ''}scale=${W}:${H}:force_original_aspect_ratio=increase:flags=lanczos,scale=trunc(iw/2)*2:trunc(ih/2)*2`;
  const part = `${dst}.${process.pid}.part.mp4`;
  await mkdir(join(root, 'assets', 'footage'), { recursive: true });
  try {
    await runMediaWork(() => tool('ffmpeg', ['-v', 'error', '-y', '-i', src, '-map', '0:v:0', '-map', '0:a?', '-vf', vf,
      '-c:v', 'libx264', '-preset', 'medium', '-crf', '14', '-g', String(conform.gop), '-pix_fmt', 'yuv420p',
      '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
      '-map_metadata', '0', '-movflags', 'use_metadata_tags', '-c:a', 'copy', part], SLOTS), { signal, priority: 'interactive' });
    await rename(part, dst);
  } finally { await rm(part, { force: true }); }
  return out;
}

/**
 * `t` (seconds of `rel`) moved to the middle of the frame showing there (rhythm_build.py mid_frame): the last frame
 * starting at or before it and the next one; `t` as it is when that cannot be read.
 * @param {string} root @param {string} rel @param {number} t @param {AbortSignal} [signal]
 */
export async function midFrame(root, rel, t, signal) {
  if (!(t >= 0)) return t;
  const file = readable(root, rel);   // a file of the project only: refused, not read, otherwise
  const out = String(await runMediaWork(() => tool('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-read_intervals', `${Math.max(0, t - 1)}%${t + 0.5}`,
    '-show_entries', 'frame=best_effort_timestamp_time', '-of', 'csv=p=0', file], PROBE_SLOTS), { signal, priority: 'interactive' }).catch(() => ''));
  const pts = [...new Set(out.split('\n').map((line) => line.split(',')[0].trim()).filter((f) => f && f !== 'N/A').map(Number).filter(Number.isFinite))].sort((a, b) => a - b);
  for (let i = 0; i + 1 < pts.length; i++) if (pts[i] <= t + 1e-9 && t + 1e-9 < pts[i + 1]) return Math.round(((pts[i] + pts[i + 1]) / 2) * 1e4) / 1e4;
  return t;
}

/**
 * A replacement brought into this project as its template brings footage: the file to use (the conformed copy, or the
 * one brought in) and what was done; null for a project without media jobs, or a replacement that is not a video.
 * @param {string} root @param {string} clipSrc @param {string} replace @param {{ w: number, h: number }} stage @param {AbortSignal} [signal]
 * @returns {Promise<{ replace: string, material: { conformed: boolean, sdr?: boolean, snap?: boolean } } | null>}
 */
export async function bringAsTemplate(root, clipSrc, replace, stage, signal) {
  if (!VIDEO.test(replace)) return null;
  const rule = templateMaterials(root, clipSrc);
  if (!rule) return null;
  const facts = await probe(root, replace, { signal });
  const plan = materialPlan(rule, facts, stage);
  if ('conform' in plan) return { replace: await conformFootage(root, replace, plan.conform, signal), material: { conformed: true, sdr: plan.conform.sdr } };
  return { replace, material: { conformed: false, snap: true } };
}
