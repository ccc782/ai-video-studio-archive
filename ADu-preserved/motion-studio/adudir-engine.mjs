// ADuDir: the Motion editor engine entry, run by the desktop app as a child process
// (Electron's binary with ELECTRON_RUN_AS_NODE). It starts this engine's Studio
// on free loopback ports and tells the app where it listens over the IPC channel.
//
//   → { type: 'ready', origin, filmOrigin, key }
//   → { type: 'failed', message }
//   ← { type: 'quit' }
//   → { type: 'host-request', id, op, payload }   EP41: a question for the app (its status, a restart; C19: sealed-read)
//   ← { type: 'host-reply', id, ok, result | error }
import './src/adudir-windows-hide.mjs'; // first: no console window for what this engine starts (W0061)
import { startStudio } from './studio/server/server.mjs';
import { closeBrowsers } from './src/host.mjs';
import { setMediaProcessObserver } from './studio/server/adudir-media-tools.mjs';
import { connectParentMotionResources } from './src/adudir-resource-budget.mjs';
import { randomUUID } from 'node:crypto';
import { loadedCode } from './src/adudir-code-identity.mjs';
import { setSealedAccess } from './src/adudir-sealed.mjs';

if (process.env.ADUDIR_MOTION_RESOURCE_BROKER === '1') connectParentMotionResources();

const send = (message) => { try { process.send?.(message); } catch { /* the app is gone */ } };
setMediaProcessObserver(event => send({ type: 'media-process', ...event }));

// ADuDir: upstream npm/application updates are managed by the host application.
process.env.ADUDIR_MOTION_NO_UPDATE_CHECK = '1';
// ADuDir: native exports always honor the host's chosen folder, including NLE drafts.
process.env.ADUDIR_EXPORTS_FOLDER_ONLY = '1';
// ADuDir: all native editor exports render from an immutable workspace copy.
process.env.ADUDIR_EXPORT_SNAPSHOTS = '1';
// EP41: the code this engine runs, taken as it starts (adu-motion status compares it with the files on disk now)
loadedCode();
let studio = null;
let agentWorking = [];
let stopping = false;
const commitChecks = new Map();
function authorizeCommit(proof) {
  if (stopping || !process.connected) return Promise.reject(new Error('专家采纳授权不可用，请重新核对当前工程'));
  return new Promise((resolve, reject) => {
    const requestId = randomUUID();
    const timer = setTimeout(() => { commitChecks.delete(requestId); reject(new Error('专家采纳授权已过期，请重新核对当前工程')); }, 60_000);
    commitChecks.set(requestId, { resolve, reject, timer });
    send({ type: 'expert-commit-check', requestId, proof });
  });
}
/* EP41: questions for the app (adu-motion status, adu-motion app restart), answered over the same channel */
const hostRequests = new Map();
/** @param {string} op @param {unknown} payload @param {number} [timeoutMs] */
function askHost(op, payload, timeoutMs = 20_000) {
  if (stopping || !process.connected) return Promise.reject(new Error('阿杜导演正在关闭'));
  return new Promise((resolve, reject) => {
    const id = randomUUID();
    const timer = setTimeout(() => { hostRequests.delete(id); reject(new Error('阿杜导演没有回答（' + op + '）')); }, timeoutMs);
    hostRequests.set(id, { resolve, reject, timer });
    send({ type: 'host-request', id, op, payload });
  });
}
/* C19 phase 2: a closed template's files for the preview, one at a time from the app's memory (its pages on the film origin) */
setSealedAccess({ read: async (root, path) => Buffer.from((await askHost('sealed-read', { project: root, path })).data, 'base64') });
async function stop() {
  if (stopping) return;
  stopping = true;
  for (const check of commitChecks.values()) { clearTimeout(check.timer); check.reject(new Error('编辑器正在关闭')); }
  commitChecks.clear();
  for (const ask of hostRequests.values()) { clearTimeout(ask.timer); ask.reject(new Error('阿杜导演正在关闭')); }
  hostRequests.clear();
  await studio?.close().catch(() => {});
  await closeBrowsers().catch(() => {});
  process.exit(0);
}
process.on('message', (m) => {
  if (m?.type === 'quit') void stop();
  else if (m?.type === 'expert-commit-result' && typeof m.requestId === 'string') {
    const check = commitChecks.get(m.requestId);
    if (check) { commitChecks.delete(m.requestId); clearTimeout(check.timer); m.ok === true ? check.resolve() : check.reject(new Error('工程、账户或采纳回执已改变，未写入本次修改')); }
  }
  else if (m?.type === 'host-reply' && typeof m.id === 'string') {
    const ask = hostRequests.get(m.id);
    if (ask) { hostRequests.delete(m.id); clearTimeout(ask.timer); m.ok === true ? ask.resolve(m.result) : ask.reject(new Error(typeof m.error === 'string' ? m.error : '阿杜导演没有完成这个请求')); }
  }
  // ADuDir: only the parent process supplies these window-owned workspaces.
  else if (m?.type === 'agent-working' && Array.isArray(m.paths)) agentWorking = m.paths.filter(p => typeof p === 'string');
});
process.on('disconnect', () => { void stop(); });
process.on('SIGTERM', () => { void stop(); });
process.on('SIGINT', () => { void stop(); });

try {
  studio = await startStudio({
    port: 0,
    // ADuDir (EP41 R7): an assistant's `adu-motion` in its own terminal finds this engine by run.json (0600, beside the
    // profile's engine data, as a Studio started by the command writes it) and works in the app the person watches,
    // never starting a second Studio on the same data. The key is this launch's own.
    advertise: true,
    key: process.env.ADUDIR_STUDIO_KEY,
    host: { name: 'adudir-desktop', open: (project, options) => send({ type: 'open-project', project: { id: project.id, name: project.name, path: project.path }, ...(options?.keep ? { keep: true } : {}) }),
      /* EP41 F19: an assistant is working in this project (server.mjs /api/working) */
      working: (project) => send({ type: 'working-project', project: { id: project.id, name: project.name, path: project.path } }), request: askHost },
    stays: true,
    working: () => agentWorking,
    authorizeCommit,
    /* the editor never opens the system browser on its own: the app shows it */
    openBrowser: () => {},
  });
  send({ type: 'ready', origin: studio.origin, filmOrigin: studio.filmOrigin, key: studio.key });
} catch (e) {
  send({ type: 'failed', message: e?.message ?? String(e) });
  process.exit(1);
}
