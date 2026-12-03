// ADuDir: a deliverable becomes visible only after its owned temporary file is complete and validated.
import { createHash, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { constants } from 'node:fs';
import { link, lstat, mkdir, mkdtemp, open, realpath, rename, rm } from 'node:fs/promises';
import { basename, dirname, extname, join, resolve } from 'node:path';

export class ArtifactError extends Error {
  constructor(code, message, options) { super(message, options); this.name = 'ArtifactError'; this.code = code; }
}
const aborted = signal => { if (signal?.aborted) throw new ArtifactError('cancelled', '制作已取消'); };
const identity = s => `${s.dev}:${s.ino}:${s.size}:${s.mtimeNs}:${s.ctimeNs}`;
const executable = (value, fallback) => typeof value === 'string' && value ? value : fallback;

/**
 * A folder made if it is not there. Windows 真机 11-16 (T11): Node's recursive mkdir of a drive root (E:\ chosen as the
 * export folder) throws EPERM even though the drive is there and writable: every export to it failed with
 * 「没有权限写入所选位置」. There an EPERM on a folder that exists is taken as made; elsewhere mkdir answers as before.
 * @param {string} folder
 */
export async function ensureFolder(folder) {
  try { await mkdir(folder, { recursive: true }); }
  catch (error) {
    if (process.platform !== 'win32' || error?.code !== 'EPERM' || !(await lstat(folder).catch(() => null))?.isDirectory()) throw error;
  }
}

/** A bounded child, stopped on cancellation, with a close barrier before callers may remove its files. */
export function inspectProcess(command, args, { signal, timeoutMs = 120_000, maxBytes = 2 << 20 } = {}) {
  aborted(signal);
  return new Promise((accept, reject) => {
    const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    let stdout = '', stderr = '', failure, escalation, bytes = 0;
    const stop = error => {
      failure ??= error;
      child.kill('SIGTERM');
      escalation ??= setTimeout(() => child.kill('SIGKILL'), 1000);
      escalation.unref();
    };
    const cancel = () => stop(new ArtifactError('cancelled', '制作已取消'));
    const timeout = setTimeout(() => stop(new ArtifactError('validation_timeout', '成片完整性检查超时')), timeoutMs);
    timeout.unref();
    signal?.addEventListener('abort', cancel, { once: true });
    if (signal?.aborted) cancel();
    const collect = target => data => {
      bytes += data.length;
      if (bytes > maxBytes) { stop(new ArtifactError('validation_output_limit', '成片检查返回过多诊断信息')); return; }
      if (target === 'out') stdout += data.toString(); else stderr += data.toString();
    };
    child.stdout.on('data', collect('out'));
    child.stderr.on('data', collect('err'));
    child.on('error', error => { failure ??= new ArtifactError('validation_tool_failed', '无法启动成片检查工具', { cause: error }); });
    child.on('close', code => {
      clearTimeout(timeout); clearTimeout(escalation); signal?.removeEventListener('abort', cancel);
      if (failure) reject(failure);
      else if (signal?.aborted) reject(new ArtifactError('cancelled', '制作已取消'));
      else if (code !== 0) reject(new ArtifactError('invalid_media', `成片完整性检查失败：${stderr.trim().slice(-2000) || `exit ${code}`}`));
      else accept({ stdout, stderr });
    });
  });
}

/** Content identity, not a path/mtime shortcut. Refuse symlinks and writes during the read. */
export async function artifactDigest(file, signal, { allowEmpty = false } = {}) {
  aborted(signal);
  const before = await lstat(file, { bigint: true });
  if (!before.isFile() || before.isSymbolicLink() || before.size < 0n || !allowEmpty && before.size === 0n) throw new ArtifactError('invalid_artifact', '未生成完整的普通成片文件');
  const handle = await open(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    if (identity(before) !== identity(await handle.stat({ bigint: true }))) throw new ArtifactError('artifact_changed', '检查期间成片已被替换');
    const hash = createHash('sha256');
    for await (const chunk of handle.createReadStream({ autoClose: false, signal })) { aborted(signal); hash.update(chunk); }
    if (identity(before) !== identity(await handle.stat({ bigint: true })) || identity(before) !== identity(await lstat(file, { bigint: true }))) {
      throw new ArtifactError('artifact_changed', '检查期间成片内容发生变化');
    }
    return { sha256: hash.digest('hex'), bytes: Number(before.size), identity: identity(before) };
  } finally { await handle.close(); }
}

/** A filesystem without hard links (for example an external ExFAT drive) uses an exclusively owned empty slot. */
export async function publishArtifactFile(file, final, { signal, onReservation, forceReservation = false, linkFile = link } = {}) {
  aborted(signal);
  if (!forceReservation) {
    try { await linkFile(file, final); return; }
    /* 用户反馈 B261120-35（Windows「成片已校验，但无法发布到目标目录」）: a hard link is only the quick way. A drive that
       has none answers with codes beyond the four once listed (a network share or exFAT: ERROR_INVALID_FUNCTION, which
       libuv calls EISDIR, among others), and the export failed. Any refusal but 「already there」 takes the reservation
       path below, which is as safe: it opens the name exclusively ('wx') and moves the file in by rename. */
    catch (error) { if (error?.code === 'EEXIST') throw error; aborted(signal); }
  }
  const handle = await open(final, 'wx', 0o600);
  let owned;
  try { owned = await handle.stat({ bigint: true }); await syncBestEffort(handle); } finally { await handle.close(); }
  const same = async () => { const now = await lstat(final, { bigint: true }).catch(() => null); return now?.isFile() && !now.isSymbolicLink() && now.dev === owned.dev && now.ino === owned.ino && now.birthtimeNs === owned.birthtimeNs && now.size === 0n; };
  try {
    await onReservation?.(owned); aborted(signal);
    if (!await same()) throw new ArtifactError('publication_owner_changed', '导出目标文件归属已改变');
    await rename(file, final);
  } catch (error) { if (await same()) await rm(final); throw error; }
}

const rateOf = value => {
  const match = /^(\d+)\/(\d+)$/.exec(String(value));
  return match && Number(match[2]) > 0 ? Number(match[1]) / Number(match[2]) : Number(value);
};

/** Probe AND decode every video/audio packet; a readable header or nonzero file size is insufficient. */
/* ADuDir (EP41, c5): `joins` (seconds), for a film joined from chunks each decoded whole as it was made (or, kept from
   before, the same bytes as when it was): the film's picture is checked by its packets counted, and decoded whole a
   second either side of each join (where joining could break it), its sound decoded whole; as sure as decoding all of
   it, without decoding all of it again. Without `joins`, every frame is decoded, as before. */
export async function validateVideoArtifact(file, { signal, ffprobe, ffmpeg, expected = {}, timeoutMs = 600_000, joins = null } = {}) {
  const before = await artifactDigest(file, signal);
  const probe = await inspectProcess(executable(ffprobe, 'ffprobe'), ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file], { signal, timeoutMs: Math.min(timeoutMs, 30_000) });
  let data;
  try { data = JSON.parse(probe.stdout); } catch (cause) { throw new ArtifactError('invalid_media', '无法读取成片媒体信息', { cause }); }
  const video = data.streams?.find(stream => stream.codec_type === 'video');
  const audio = data.streams?.filter(stream => stream.codec_type === 'audio') ?? [];
  const duration = Number(video?.duration ?? data.format?.duration);
  const fps = rateOf(video?.avg_frame_rate ?? video?.r_frame_rate);
  /* ADuDir (r23): the average rate (frames ÷ container length) is the check; where parts rendered by several browsers
     are joined it may miss by the container's rounding (a few ticks a seam), accepted only while the nominal rate is
     exact. Frames and length are checked on their own below and by the full decode. */
  const nominal = rateOf(video?.r_frame_rate ?? video?.avg_frame_rate);
  if (!video || !Number.isInteger(video.width) || video.width <= 0 || !Number.isInteger(video.height) || video.height <= 0
    || !Number.isFinite(duration) || duration <= 0 || !Number.isFinite(fps) || fps <= 0) throw new ArtifactError('invalid_media', '成片缺少有效画面、时长或帧率');
  if (expected.width != null && video.width !== expected.width || expected.height != null && video.height !== expected.height) throw new ArtifactError('media_dimensions_mismatch', '成片尺寸与导出任务不一致');
  const wanted = expected.fps == null ? null : rateOf(expected.fps);
  const rateOk = wanted === null || Math.abs(fps - wanted) <= 1e-5 || Math.abs(nominal - wanted) <= 1e-5 && Math.abs(fps - wanted) <= wanted * 0.002;
  if (!rateOk) throw new ArtifactError('media_fps_mismatch', '成片帧率与导出任务不一致');
  if (expected.duration != null && Math.abs(duration - expected.duration) > Math.max(0.1, 2 / fps)) throw new ArtifactError('media_duration_mismatch', '成片时长与导出任务不一致');
  if (expected.audio === true && audio.length === 0) throw new ArtifactError('media_audio_missing', '成片缺少任务要求的音轨');
  if (expected.audio === false && audio.length > 0) throw new ArtifactError('media_audio_unexpected', '无声导出意外包含音轨');
  let frames;
  if (Array.isArray(joins)) {
    const counted = await inspectProcess(executable(ffprobe, 'ffprobe'), ['-v', 'error', '-select_streams', 'v:0', '-count_packets', '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', file], { signal, timeoutMs });
    frames = Number(/\d+/.exec(counted.stdout)?.[0] ?? NaN);
    /* the seconds either side of each join, those that touch made one stretch; four decoded at once */
    const stretches = [];
    for (const at of [...joins].sort((a, b) => a - b)) {
      const from = Math.max(0, at - 1), to = at + 1, last = stretches.at(-1);
      if (last && from <= last[1]) last[1] = to; else stretches.push([from, to]);
    }
    const decode = ([from, to]) => inspectProcess(executable(ffmpeg, 'ffmpeg'), ['-hide_banner', '-nostdin', '-v', 'error', '-xerror', '-err_detect', 'explode', '-ss', String(from), '-i', file,
      '-t', String(to - from), '-map', '0:v:0', '-fps_mode', 'passthrough', '-f', 'null', '-'], { signal, timeoutMs });
    const queue = [...stretches];
    await Promise.all(Array.from({ length: Math.min(4, queue.length) }, async () => { for (let s = queue.shift(); s; s = queue.shift()) await decode(s); }));
    if (audio.length) await inspectProcess(executable(ffmpeg, 'ffmpeg'), ['-hide_banner', '-nostdin', '-v', 'error', '-xerror', '-err_detect', 'explode', '-i', file, '-map', '0:a', '-f', 'null', '-'], { signal, timeoutMs });
  } else {
    const decoded = await inspectProcess(executable(ffmpeg, 'ffmpeg'), ['-hide_banner', '-nostdin', '-v', 'error', '-xerror', '-err_detect', 'explode', '-i', file,
      '-map', '0:v:0', '-map', '0:a?', '-fps_mode', 'passthrough', '-progress', 'pipe:1', '-nostats', '-f', 'null', '-'], { signal, timeoutMs });
    frames = Number([...decoded.stdout.matchAll(/^frame=(\d+)\s*$/gm)].at(-1)?.[1]);
  }
  if (!Number.isSafeInteger(frames) || frames < 1) throw new ArtifactError('media_decode_empty', '成片没有可完整解码的视频帧');
  if (expected.frames != null && frames !== expected.frames) throw new ArtifactError('media_frames_mismatch', `成片帧数不完整：需要 ${expected.frames}，实际 ${frames}`);
  const after = await artifactDigest(file, signal);
  if (before.sha256 !== after.sha256 || before.identity !== after.identity) throw new ArtifactError('artifact_changed', '检查期间成片发生变化');
  return { ...after, media: { decoded: Array.isArray(joins) ? 'incremental' : 'full', duration, frames, width: video.width, height: video.height, fps: video.avg_frame_rate ?? video.r_frame_rate,
    codec: video.codec_name, pixelFormat: video.pix_fmt, colorSpace: video.color_space ?? null, colorPrimaries: video.color_primaries ?? null,
    colorTransfer: video.color_transfer ?? null, colorRange: video.color_range ?? null,
    audio: audio.map(stream => ({ codec: stream.codec_name, sampleRate: Number(stream.sample_rate), channels: stream.channels, duration: Number(stream.duration ?? data.format?.duration) })) } };
}

/** Same-volume staging. link() atomically publishes an already validated file and refuses all existing targets. */
/* ADuDir (EP41 F21): `replace` (render --overwrite): a film already at the destination is replaced by the new one in one
   rename, never left half written; without it one there refuses the publication, as before */
/* 用户反馈 B261120-35: a film just finished is often still held for a moment on Windows — the antivirus reading the new
   file, a sync folder taking it. Three tries 0.1–0.2 s apart (0.3 s in all) gave up while it was still held; now
   about 10 s. Only these codes, only on Windows: never a collision, a full disk or a refusal that stays. */
export const PUBLICATION_RETRY_MS = [250, 500, 1000, 2000, 3000, 3000];
export function publicationRetryable(cause, attempt, platform = process.platform) {
  return platform === 'win32' && ['EPERM', 'EACCES', 'EBUSY'].includes(cause?.code) && attempt < PUBLICATION_RETRY_MS.length;
}
/** the failure as the person reads it, with the system's code (the next report then says which) */
/* 外置硬盘、U 盘、网络盘常见的几种失败也说成白话：FAT32 的盘单个文件最大 4 GB；导出途中盘被拔掉或网络断开；路径太长或名字
   这个盘不接受；成片和导出文件夹不在同一个盘上。 */
export function publicationFailedMessage(cause) {
  const code = typeof cause?.code === 'string' && /^[A-Z][A-Z0-9_]{1,30}$/.test(cause.code) ? cause.code : '';
  const hint = ['EPERM', 'EACCES', 'EBUSY'].includes(code) ? '：文件被别的程序占着（杀毒软件或同步网盘常这样），等一会儿再导出一次，或换一个导出文件夹'
    : code === 'ENOSPC' ? '：磁盘空间不够' : code === 'EROFS' ? '：这个位置只能读不能写，请换一个导出文件夹'
    : code === 'EFBIG' ? '：这个盘单个文件不能这么大（FAT32 格式的 U 盘或移动硬盘最多 4 GB），请导出到 NTFS 或 exFAT 格式的盘，或导出更短、更低分辨率的片子'
    : ['ENOENT', 'ENODEV', 'EIO', 'ENXIO', 'ENETUNREACH', 'ECONNRESET'].includes(code) ? '：导出文件夹所在的盘不见了或连接断了（U 盘、移动硬盘被拔下或网络盘断开），接好后再导出一次'
    : ['ENAMETOOLONG', 'EINVAL'].includes(code) ? '：路径太长，或文件名这个盘不接受，请换一个短一点的文件夹或文件名'
    : code === 'EXDEV' ? '：成片和导出文件夹不在同一个盘上，请重新选一次导出文件夹' : '';
  return `成片已校验，但无法发布到目标目录${code ? `（${code}）` : ''}${hint}`;
}

/* 把成片写盘刷新（FlushFileBuffers / fsync）。部分外置盘驱动和网络盘不支持这个操作，回「不支持」一类的错误；这时数据已经
   交给系统，跳过刷新照常发布，和常见软件一样。其它错误（空间、权限、拔盘）照旧报出来。 */
const SYNC_UNSUPPORTED = new Set(['EINVAL', 'ENOTSUP', 'EOPNOTSUPP', 'ENOSYS', 'EISDIR']);
export async function syncBestEffort(handle) {
  try { await handle.sync(); }
  catch (error) { if (!SYNC_UNSUPPORTED.has(error?.code)) throw error; }
}

export async function createArtifactPublication(destination, { ownerId = randomUUID(), signal, replace = false } = {}) {
  aborted(signal);
  const requested = resolve(destination);
  await ensureFolder(dirname(requested));
  const parent = await realpath(dirname(requested));
  const final = join(parent, basename(requested));
  const stage = await mkdtemp(join(parent, '.adu-publish-'));
  const stageIdentity = await lstat(stage, { bigint: true });
  const file = join(stage, `artifact${extname(final)}`);
  let receipt = null, disposed = false;
  const sameStage = async () => {
    const current = await lstat(stage, { bigint: true });
    if (!current.isDirectory() || current.isSymbolicLink() || current.ino !== stageIdentity.ino || current.dev !== stageIdentity.dev) throw new ArtifactError('publication_owner_changed', '成片临时目录的归属已改变');
  };
  const dispose = async () => {
    if (disposed) return;
    await sameStage();
    await rm(stage, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 });
    disposed = true;
  };
  return {
    file, destination: final, ownerId,
    async publish(validate = artifactDigest) {
      if (disposed || receipt) throw new ArtifactError('publication_closed', '成片发布事务已结束');
      aborted(signal); await sameStage();
      const proof = await validate(file, signal);
      const current = await artifactDigest(file, signal);
      if (!proof || proof.sha256 !== current.sha256 || proof.bytes !== current.bytes || proof.identity !== current.identity) throw new ArtifactError('artifact_changed', '成片校验记录已失效');
      // Windows 真机 11-16: FlushFileBuffers needs a handle with write access (read-only → EPERM fsync, every export failed)
      const handle = await open(file, (process.platform === 'win32' ? constants.O_RDWR : constants.O_RDONLY) | (constants.O_NOFOLLOW ?? 0));
      try { await syncBestEffort(handle); } finally { await handle.close(); }
      aborted(signal); await sameStage();
      // A short Windows sharing violation may be transient. Never retry a collision or a full/unsupported disk.
      for (let attempt = 0; ; attempt++) {
        try { await publishArtifactFile(file, final, { signal }); break; }
        catch (cause) {
          if (cause.code === 'EEXIST' && replace) { aborted(signal); await rename(file, final); break; }
          if (cause.code === 'EEXIST') throw new ArtifactError('publication_conflict', '目标成片已存在，请选择新的文件名', { cause });
          if (!publicationRetryable(cause, attempt)) throw new ArtifactError('publication_failed', publicationFailedMessage(cause), { cause });
          await new Promise(resolve => setTimeout(resolve, PUBLICATION_RETRY_MS[attempt])); aborted(signal);
        }
      }
      // There is no await between the publish result and its receipt: cancellation after publication is completion.
      receipt = { profile: 'adudir.production-artifact/1', ownerId, path: final, sha256: current.sha256, bytes: current.bytes,
        publishedAt: Date.now(), ...(proof.media ? { media: proof.media } : {}) };
      return receipt;
    },
    dispose,
  };
}
