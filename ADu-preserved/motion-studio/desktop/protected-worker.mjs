// ADuDir: invoke the unmodified package helper's public API with private trust/key caches.
// Decryption and operation lifetime remain entirely inside the verified helper.
import '../src/adudir-windows-hide.mjs'; // first: no console window for what the helper starts (W0061)
import { readFile, writeFile, mkdir, rm, chmod } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { clearPythonCaches, instanceOfArgs } from '../src/python-caches.mjs';
// ADuDir: a cancel from the app, or the app going away, stops the helper. A cooperative (H1) helper is aborted and
// settles after its own cleanup; an earlier one stops with this process, as before.
let completed = false, cooperative = false;
const controller = new AbortController();
const cancel = () => { if (completed) return; if (cooperative) controller.abort(); else process.kill(process.pid, 'SIGTERM'); };
process.on('disconnect', cancel);
// ADuDir: the app's answer to a preview session it was handed (H1): the page is open, or it could not be.
let previewAnswer;
process.on('message', message => {
  if (message && message.type === 'cancel') cancel();
  if (message && (message.type === 'preview-opened' || message.type === 'preview-failed')) { const answer = previewAnswer; previewAnswer = undefined; answer?.(message); }
});
const finish = message => {
  completed = true;
  if (process.connected && process.send) process.send(message, () => { if (process.connected) process.disconnect(); });
};
// ADuDir: a template's structured refusal (motiongit.error/1) and its progress events cross the process boundary only as
// whitelisted, bounded JSON; Error properties are not carried by IPC on their own.
const ERROR_FIELDS = ['code', 'reason', 'message', 'path', 'shot', 'control', 'hint', 'actual', 'allowed', 'details'];
const bounded = (value, limit) => { try { const text = JSON.stringify(value); return text !== undefined && text.length <= limit ? JSON.parse(text) : undefined; } catch { return undefined; } };
const structured = error => {
  if (!error || typeof error !== 'object' || error.profile !== 'motiongit.error/1') return undefined;
  const fields = ERROR_FIELDS.flatMap(key => { const value = error[key] === undefined ? undefined : bounded(error[key], 8192); return value === undefined ? [] : [[key, value]]; });
  return bounded(Object.fromEntries([['profile', 'motiongit.error/1'], ...fields]), 16384);
};
const config = JSON.parse(await readFile(process.argv[2], 'utf8'));
cooperative = config.abortable === true;
// 用户反馈 B261120-44：实例里留下的 __pycache__ 会让模板之后每一步都被拒，跑之前、跑完都清一次
const instance = Array.isArray(config.args) ? instanceOfArgs(config.args) : null;
if (instance) clearPythonCaches(instance);
let verifiedCopy;
try {
  // ADuDir: hash the exact bytes used by import on EVERY operation, including a previously opened package.
  const bytes = await readFile(config.helper);
  if (!config.helperSha256 || createHash('sha256').update(bytes).digest('hex') !== config.helperSha256) throw new Error('随包 helper 校验失败，已拒绝执行');
  const directory = join(dirname(config.helper), '.verified-' + randomUUID());
  await mkdir(directory, { mode: 0o700 });
  verifiedCopy = join(directory, 'motion.mjs');
  await writeFile(verifiedCopy, bytes, { mode: 0o500, flag: 'wx' });
  await chmod(verifiedCopy, 0o500);
  const { runMotionCommand } = await import(pathToFileURL(verifiedCopy).href);
  const code = await runMotionCommand(config.args, {
    trustCacheDirectory: config.trustCacheDirectory,
    cacheDirectory: config.cacheDirectory,
    ...(cooperative ? { signal: controller.signal, timeoutMs: config.timeoutMs } : {}),
    ...(config.previewSession === true ? { onPreviewSession: info => new Promise((resolve, reject) => {
      const value = bounded(info, 8192);
      if (!value) { reject(new Error('Preview session description is not plain bounded JSON.')); return; }
      previewAnswer = answer => answer.type === 'preview-opened' ? resolve() : reject(new Error(String(answer.message || 'The app could not open the preview page.')));
      process.send?.({ type: 'preview-session', value });
    }) } : {}),
    print: value => process.send?.({ type: 'document', value: typeof value === 'string' ? JSON.parse(value) : value }),
    onEvent: event => { if (event && event.profile === 'motiongit.progress/1') { const value = bounded(event, 4096); if (value) process.send?.({ type: 'progress', value }); } },
    // ADuDir: the free template update's steps (`upgrade`: checking, downloading, verifying…), not its own stderr lines.
    progress: event => { const value = event && typeof event === 'object' ? bounded({ ...event, profile: 'motiongit.update-progress/1' }, 2048) : undefined; if (value) process.send?.({ type: 'update-progress', value }); },
  });
  finish({ type: 'done', code });
  process.exitCode = code;
} catch (error) {
  const detail = structured(error);
  finish({ type: 'failed', message: error instanceof Error ? error.message : String(error), ...(detail ? { error: detail } : {}) });
  process.exitCode = 2;
} finally {
  if (verifiedCopy) await rm(dirname(verifiedCopy), { recursive: true, force: true });
  if (instance) clearPythonCaches(instance);
}
