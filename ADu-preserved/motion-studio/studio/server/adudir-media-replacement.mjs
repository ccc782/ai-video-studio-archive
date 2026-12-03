// @ts-check
// ADuDir: validate actual media and file identities for a previewed replacement, inside the film edit queue.
import { createHash } from 'node:crypto';
import { realpath, stat } from 'node:fs/promises';
import { clipKind } from '../../src/film-doc.mjs';
import { MEDIA_INFO_FIELDS, mediaSourcePath, planMediaReplacement } from '../../src/adudir-media-replacement.mjs';
import { readable } from './files.mjs';
import { probe } from './derived.mjs';
import { isMediaAbort } from './adudir-media-tools.mjs';
import {replacementCaptionReview,prepareReplacementCaptions} from './adudir-media-captions.mjs';

/** @typedef {import('../../src/adudir-media-replacement.mjs').MediaSourceInfo} MediaSourceInfo */
/** @param {string} root @param {string} src */
async function identity(root, src) {
  const file = await realpath(readable(root, src));
  const info = await stat(file);
  if (!info.isFile()) throw new Error('素材不是普通文件');
  return createHash('sha256').update(JSON.stringify([file, info.dev, info.ino, info.mode, info.size, info.mtimeMs, info.ctimeMs])).digest('hex');
}
/** Old missing/unreadable sources are a supported relink case; replacement targets must actually decode.
 * @param {string} root @param {string} src @param {AbortSignal} [signal] @returns {Promise<MediaSourceInfo>} */
export async function mediaSourceInfo(root, src, signal) {
  signal?.throwIfAborted();
  if (!mediaSourcePath(src)) throw new Error('请选择工程内的视频、音频或图片');
  const kind = clipKind(src);
  if (!kind || kind === 'page') throw new Error('请选择工程媒体');
  /** @type {MediaSourceInfo} */
  const value = { kind, revision: null, available: false, duration: null, width: null, height: null, audio: false };
  try { value.revision = await identity(root, src); } catch (error) {
    if (/** @type {NodeJS.ErrnoException} */ (error).code === 'ENOENT') return value;
    throw error;
  }
  try {
    const facts = await probe(root, src, { fresh: true, signal });
    if (await identity(root, src) !== value.revision) throw new Error('素材在读取期间改变，请重新核对');
    for (const key of /** @type {const} */ (['duration', 'width', 'height'])) value[key] = Number.isFinite(facts[key]) && facts[key] > 0 ? facts[key] : null;
    value.audio = facts.audio === true;
    value.available = value.kind === 'still' ? Number(value.width) > 0 && Number(value.height) > 0
      : value.kind === 'sound' ? value.audio && Number(value.duration) > 0 : Number(value.width) > 0 && Number(value.height) > 0 && Number(value.duration) > 0;
  } catch (error) {
    if (signal?.aborted || isMediaAbort(error)) throw error;
    if (await identity(root, src).catch(() => null) !== value.revision) throw new Error('素材在读取期间改变，请重新核对');
    // Decoder failures describe an unavailable source, without exposing ffmpeg output/private filesystem paths.
  }
  return value;
}

/** @param {string} root @param {{rev:string,value:import('./ops.mjs').FilmValue|null}} film @param {string} clip @param {string} replace @param {AbortSignal} [signal] */
export async function replacementInfo(root, film, clip, replace, signal) {
  const selected = film.value?.tracks.flatMap(track => track.clips).filter(row => row.id === clip) ?? [];
  if (selected.length !== 1) throw new Error('请选择有效的媒体片段');
  const src = selected[0].src;
  const controller = new AbortController();
  const abort = () => controller.abort(signal?.reason);
  if (signal?.aborted) abort(); else signal?.addEventListener('abort', abort, { once: true });
  const pending = [mediaSourceInfo(root, src, controller.signal), mediaSourceInfo(root, replace, controller.signal)];
  try {
    const [source, target] = await Promise.all(pending);
    controller.signal.throwIfAborted();
    const captions=source.kind!=='still'?await replacementCaptionReview(root,src,replace):undefined;controller.signal.throwIfAborted();
    return { rev: film.rev, clip, src, replace, source, target, ...(captions?{captions}:{}) };
  } catch (error) { controller.abort(); await Promise.allSettled(pending); throw error; }
  finally { signal?.removeEventListener('abort', abort); }
}

/** @param {string} root @param {import('./ops.mjs').Op[]} ops @param {boolean} strict @param {typeof import('./ops.mjs').EditError} ErrorType @param {import('./ops.mjs').FilmValue} [film] */
export async function prepareMediaReplacements(root, ops, strict, ErrorType, film = undefined) {
  const changes = ops.filter(op => op.op === 'replaceMedia');
  if (!changes.length) return { verify: async () => {} };
  // Only pure witnesses may accompany other edits or each other. A real replacement still
  // owns one independently confirmed operation, including its impact/caption policy.
  if (!strict || changes.some(op => op.checkOnly !== true) && ops.length !== 1) throw new ErrorType('素材替换需要单独确认完整影响范围', 'invalid');
  const guardedClips = new Set();
  /** @type {Map<string, MediaSourceInfo>} */
  const expectedVersions = new Map();
  for (const op of changes) {
    if (op.checkOnly === true && guardedClips.has(op.clip)) throw new ErrorType('同一片段不能重复或冲突地声明素材守卫', 'invalid');
    guardedClips.add(op.clip);
    for (const [src, expected] of /** @type {[string, MediaSourceInfo][]} */ ([[op.src, op.source], [op.replace, op.target]])) {
      const prior = expectedVersions.get(src);
      if (prior && (!expected || MEDIA_INFO_FIELDS.some(key => prior[key] !== expected[key]))) throw new ErrorType('同一素材的守卫版本互相冲突', 'conflict');
      if (expected) expectedVersions.set(src, expected);
    }
  }
  /** @type {{ facts: [string, MediaSourceInfo][], captions: Awaited<ReturnType<typeof prepareReplacementCaptions>> }[]} */
  const prepared = [];
  for (const op of changes) {
    const actual = await Promise.all([mediaSourceInfo(root, op.src), mediaSourceInfo(root, op.replace)]);
    for (const [expected, info] of /** @type {[MediaSourceInfo, MediaSourceInfo][]} */ ([[op.source, actual[0]], [op.target, actual[1]]])) {
      if (!expected || Object.keys(expected).length !== MEDIA_INFO_FIELDS.length || MEDIA_INFO_FIELDS.some(key => expected[key] !== info[key])) throw new ErrorType('素材已改变，请重新核对替换预览', 'conflict');
    }
    const captions = await prepareReplacementCaptions(root, film, op, ErrorType);
    prepared.push({ facts: /** @type {[string, MediaSourceInfo][]} */ ([[op.src, actual[0]], [op.replace, actual[1]]]), captions });
  }
  return { ops: [...ops, ...prepared.flatMap(entry => entry.captions.ops)], verify: async () => {
    for (const entry of prepared) {
      for (const [src, facts] of entry.facts) {
        if (await identity(root, src).catch(error => error?.code === 'ENOENT' ? null : Promise.reject(error)) !== facts.revision) throw new ErrorType('素材在提交期间改变，请重新核对替换预览', 'conflict');
      }
      await entry.captions.verify();
    }
  } };
}

export { planMediaReplacement };
