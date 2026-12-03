// @ts-check
// ADuDir C16 (AD-15, c5 11-09): FFmpeg for the agent, held to the project. Not a command line: a spec (inputs, an
// output, their options, a filter graph) this builds the arguments from, every path and option checked:
//  - no shell (arguments as an array), cwd the project; the file protocol only (-protocol_whitelist file on every input,
//    and no URL anywhere);
//  - every input and the output a real path in the project (an output under .adudir-motion only in its tmp/), never
//    composition.html or cues.json; files a filter reads (movie=, amovie=, sendcmd=, subtitles=, ass=, lut3d=,
//    fontfile=, textfile=…) in the project too; filters that reach out (zmq, azmq) or load code (ladspa, lv2, frei0r)
//    refused; muxers that write more files or to the network (tee, segment, hls, dash…) refused; options that write
//    reports or read scripts refused;
//  - on macOS under sandbox-exec: no network, writes only in the project (and /dev);
//  - 10 minutes at most.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { basename, dirname, join, relative, sep } from 'node:path';
import { inside, readable } from './paths.mjs';

export class FfmpegRefused extends Error {}

const MEDIA_OUT = /\.(mp4|mov|m4v|webm|mkv|mp3|wav|m4a|aac|flac|ogg|opus|png|jpe?g|webp|gif)$/i;
const DENIED_OPTIONS = new Set(['-i', '-y', '-n', '-report', '-vstats', '-vstats_file', '-progress', '-sdp_file', '-dump_attachment', '-attach',
  '-filter_script', '-filter_complex_script', '-/filter', '-/filter_complex', '-protocol_whitelist', '-protocol_blacklist', '-stdin', '-nostdin', '-hide_banner', '-loglevel', '-v', '-benchmark_all']);
const DENIED_FORMATS = new Set(['tee', 'segment', 'ssegment', 'stream_segment', 'hls', 'dash', 'smoothstreaming', 'image2pipe', 'pipe', 'fifo', 'fifo_test',
  'rtp', 'rtp_mpegts', 'rtsp', 'udp', 'tcp', 'http', 'srt', 'sap', 'mpegts_udp', 'icecast', 'rtmp']);
const DENIED_FILTERS = /\b(zmq|azmq|ladspa|lv2|frei0r|frei0r_src)\b/;
/* a filter's file arguments: its first positional value (movie=x), or a named one (filename=x) */
const FILTER_FILES = [/\b(?:movie|amovie|sendcmd|subtitles|ass|lut3d|haldclut|lut1d)\s*=\s*('(?:[^'\\]|\\.)*'|[^:,;\[\]'\s]+)/g,
  /\b(?:filename|file|fontfile|textfile|f|lut|shaders?)\s*=\s*('(?:[^'\\]|\\.)*'|[^:,;\[\]'\s]+)/g];
const URL = /^[a-z][a-z0-9+.-]*:(?!\\)/i;   // a protocol prefix (http:, pipe:, concat:…), not a Windows drive

/** @param {string} root @param {string} path @param {string} what */
function checkedPath(root, path, what, read = false) {
  if (typeof path !== 'string' || !path.trim()) throw new FfmpegRefused(`${what}: a path in the project`);
  if (URL.test(path) || path.includes('://')) throw new FfmpegRefused(`${what}: files of the project only, not ${path}`);
  /* 用户 11-13: what is read may be in a reference folder (read only); what is written, the project only */
  try { return read ? readable(root, path) : inside(root, path); } catch (e) { throw new FfmpegRefused(`${what}: ${/** @type {Error} */ (e).message}`); }
}

/** A filter graph's file arguments, each in the project. @param {string} root @param {string} graph */
function checkFilter(root, graph) {
  if (DENIED_FILTERS.test(graph)) throw new FfmpegRefused(`filter: ${graph.match(DENIED_FILTERS)?.[1]} is not allowed (it reaches out or loads code)`);
  for (const pattern of FILTER_FILES) {
    for (const m of graph.matchAll(pattern)) {
      const value = m[1].startsWith("'") ? m[1].slice(1, -1).replace(/\\(.)/g, '$1') : m[1];
      if (/^\d/.test(value) && !value.includes('/') && !value.includes('.')) continue;   // a number (f=2 in another filter)
      checkedPath(root, value, `filter ${m[0].split('=')[0].trim()}`);
    }
  }
}

/** @param {string} root @param {string[] | undefined} options @param {string} what */
function checkOptions(root, options, what) {
  if (options === undefined) return [];
  if (!Array.isArray(options) || options.some((o) => typeof o !== 'string')) throw new FfmpegRefused(`${what}: options are a list of strings`);
  for (let i = 0; i < options.length; i++) {
    const o = options[i];
    if (DENIED_OPTIONS.has(o)) throw new FfmpegRefused(`${what}: ${o} is not allowed here`);
    if (o.includes('://') || /^(?:pipe|tcp|udp|http|https|rtmp|rtsp|srt|concat|subfile|crypto|data|file|fd|unix|tls|async|cache|ftp|gopher|sftp|smb):/i.test(o)) throw new FfmpegRefused(`${what}: ${o}: files of the project only`);
    if ((o === '-f' || o === '-c:f') && DENIED_FORMATS.has(String(options[i + 1]).toLowerCase())) throw new FfmpegRefused(`${what}: -f ${options[i + 1]} is not allowed (it writes more files, or to the network)`);
    if (/^-(?:vf|af|filter(?::[av])?|filter_complex|lavfi)$/.test(o)) checkFilter(root, String(options[i + 1] ?? ''));
  }
  return options;
}

/**
 * The arguments for a spec, every part checked; throws FfmpegRefused.
 * @param {string} root the project (a real path)
 * @param {{ inputs: { path: string, options?: string[] }[], output: { path: string, options?: string[] }, filter_complex?: string, overwrite?: boolean }} spec
 * @returns {{ args: string[], output: string, pattern: boolean, existed: boolean }}
 */
export function ffmpegArgs(root, spec) {
  if (!spec || !Array.isArray(spec.inputs) || !spec.inputs.length || spec.inputs.length > 16) throw new FfmpegRefused('inputs: 1 to 16 files of the project');
  if (!spec.output || typeof spec.output.path !== 'string') throw new FfmpegRefused('output: { path } in the project');
  const args = ['-hide_banner', '-nostdin', '-loglevel', 'error'];
  const outputPath = checkedPath(root, spec.output.path, 'output'), rel = relative(root, outputPath).split(sep).join('/');
  if (!MEDIA_OUT.test(rel)) throw new FfmpegRefused(`output: a media or picture file (.mp4 .mov .webm .mp3 .wav .png .jpg .webp .gif …), not ${rel}`);
  if (rel === 'composition.html' || rel === 'cues.json') throw new FfmpegRefused('output: not the film or its cues');
  if (rel.split('/').some((part) => part.startsWith('.')) && !rel.startsWith('.adudir-motion/tmp/')) throw new FfmpegRefused('output: under .adudir-motion only in .adudir-motion/tmp/');
  const pattern = /%\d*d/.test(basename(rel)), existed = !pattern && existsSync(outputPath);
  if (existed && spec.overwrite !== true) throw new FfmpegRefused(`output: ${rel} is there already (overwrite: true replaces it)`);
  args.push(spec.overwrite === true ? '-y' : '-n');
  for (const [i, input] of spec.inputs.entries()) {
    const options = checkOptions(root, input.options, `input ${i + 1}`);
    const file = checkedPath(root, input.path, `input ${i + 1}`, true);
    if (!/%\d*d/.test(basename(file)) && !existsSync(file)) throw new FfmpegRefused(`input ${i + 1}: no such file ${relative(root, file)}`);
    args.push(...options, '-protocol_whitelist', 'file', '-i', file);
  }
  if (spec.filter_complex !== undefined) {
    if (typeof spec.filter_complex !== 'string') throw new FfmpegRefused('filter_complex: a filter graph');
    checkFilter(root, spec.filter_complex);
    args.push('-filter_complex', spec.filter_complex);
  }
  args.push(...checkOptions(root, spec.output.options, 'output'), outputPath);
  return { args, output: outputPath, pattern, existed };
}

/** The sandbox for one run: no network, writes in the project (and /dev) only. @param {string} root */
export function sandboxProfile(root) {
  const q = (/** @type {string} */ p) => `"${p.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
  return `(version 1)(allow default)(deny network*)(deny file-write* (require-not (require-any (subpath ${q(root)}) (subpath "/dev"))))`;
}

/**
 * Run a checked spec: under sandbox-exec on macOS, 10 minutes at most. Returns the files it made (a pattern: each).
 * @param {string} root @param {Parameters<typeof ffmpegArgs>[1]} spec @param {{ signal?: AbortSignal, timeoutMs?: number }} [o]
 */
export async function runFfmpeg(root, spec, o = {}) {
  const { args, output, pattern, existed } = ffmpegArgs(root, spec);
  const sandboxed = process.platform === 'darwin' && existsSync('/usr/bin/sandbox-exec');
  const [cmd, argv] = sandboxed ? ['/usr/bin/sandbox-exec', ['-p', sandboxProfile(root), 'ffmpeg', ...args]] : ['ffmpeg', args];
  /* its folder made first (FFmpeg does not): checked in the project above */
  mkdirSync(dirname(output), { recursive: true });
  const before = pattern ? new Set(readdirSync(dirname(output))) : null;
  /* the machine's queue: no browser, 1 GB (f5 91f573a15): it waits while others hold the memory */
  const { acquire } = await import('../adudir-machine-queue.mjs');
  const lease = await acquire({ label: `mcp ffmpeg · ${basename(root)}`, browsers: 0, bytes: 2 ** 30, kind: 'ffmpeg', signal: o.signal });
  const t0 = Date.now();
  const result = await new Promise((ok, fail) => {
    const proc = spawn(cmd, argv, { cwd: root, stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
    let err = '', timedOut = false;
    proc.stderr.on('data', (d) => { err = (err + d).slice(-8192); });
    const stop = () => { if (proc.exitCode === null) proc.kill('SIGKILL'); };
    const timer = setTimeout(() => { timedOut = true; stop(); }, o.timeoutMs ?? 10 * 60_000);
    o.signal?.addEventListener('abort', stop, { once: true });
    proc.on('error', fail);
    proc.on('close', (code) => { clearTimeout(timer); o.signal?.removeEventListener('abort', stop); ok({ code, err: err.trim(), timedOut }); });
  }).finally(() => lease.release());
  if (result.timedOut) throw new Error('ffmpeg: stopped after 10 minutes');
  if (result.code !== 0) throw new Error(`ffmpeg: ${result.err || `exit ${result.code}`}`);
  const made = pattern
    ? readdirSync(dirname(output)).filter((f) => !before?.has(f)).sort().map((f) => join(dirname(output), f))
    : [output];
  return { made: made.filter((f) => existsSync(f) && statSync(f).isFile()), existed, sandboxed, seconds: (Date.now() - t0) / 1000 };
}
