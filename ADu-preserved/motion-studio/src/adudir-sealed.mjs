// @ts-check
// ADuDir C19 phase 2 (DECISIONS 41 「效果优先」): a closed template's instance inside a project. What 阿杜 reads and
// changes is the same as for an open template (readable page code in the same layout, the same tools); only how it is
// kept differs: each file sealed on its own under .adudir-motion/sealed/<instance_id>/, opened only by the desktop's main
// process (it holds the key), which every reader here asks (the tool bridge, look / render, Studio's preview).
//
// The index (.adudir-motion/sealed/index.json, no file content in it) says which instance is mounted at which folder of
// the project and which blob is each file now. A page of the instance is named by its project path
// (`pages/template-934/pages/index.html`) everywhere — composition.html's clips, write_file, look — and only this layer
// knows the bytes are elsewhere. Undo puts a blob pointer back, so taking a step back needs no key.
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

export const SEALED_DIR = '.adudir-motion/sealed';
export const SEALED_INDEX = 'index.json';
export const SEALED_PROFILE = 'adudir.sealed-project/1';
/** what a third party (its own assistant, the command line, a copied command) is told (DECISIONS 40, 44: 专业版模板, said as
 *  what a .motion client gives, with where to get one; never 加密 / 闭源 / 保护 / 只能 / 限制) */
export const CLIENTS_URL = 'https://motiongit.com/clients';
export const CLOSED_REFUSAL = `这个工程用了专业版模板。专业版模板依赖较多，需要在阿杜导演等支持 .motion 格式的客户端中使用：请在阿杜导演里打开这个工程，让阿杜帮你完成（客户端见 ${CLIENTS_URL}）。`;
/** the header a render's own browser sends for the instance's files (a page asked for by anyone else on this machine
 *  is not answered): set per process, see sealedGate() */
export const SEALED_GATE_HEADER = 'x-adudir-film-gate';

/**
 * @typedef {{ blob: string, bytes: number }} SealedFile
 * @typedef {{ template_id: number, version: string, title?: string, mount: string, entry: string, created_at: string,
 *   previous_instance_id?: string | null, inputs?: { params?: Record<string, unknown>, assets?: unknown[] }, files: Record<string, SealedFile>,
 *   origin?: Record<string, { blob: string, sha256: string }>, analysis?: boolean, demo?: boolean }} SealedInstance
 *   origin (DECISIONS 44): each file as it came from MotionGit — its blob and content's sha256; a file whose blob is
 *   another is one the person (阿杜 for them) changed. analysis: the footage analysis it was made from is kept beside it
 *   (<instance_id>/analysis.json, the person's own data, in the clear)
 *   demo (用户 11-17): a 专业版模板's protected demo, watched read-only: never made again, updated or saved
 * @typedef {{ profile: string, instances: Record<string, SealedInstance>, active: Record<string, string> }} SealedIndex
 */

const indexFile = (/** @type {string} */ root) => join(root, SEALED_DIR, SEALED_INDEX);

/** The project's index, or null (an open project). Read each time: small, and written by two processes (the desktop's
 *  store, the tool bridge's undo), so no copy of it is kept. @param {string} root @returns {SealedIndex | null} */
export function readSealedIndex(root) {
  let value;
  try { value = JSON.parse(readFileSync(indexFile(root), 'utf8')); } catch { return null; }
  if (value?.profile !== SEALED_PROFILE || typeof value.instances !== 'object' || typeof value.active !== 'object') return null;
  return value;
}

/** Written whole (a temporary file renamed over it). @param {string} root @param {SealedIndex} value */
export function writeSealedIndex(root, value) {
  const dir = join(root, SEALED_DIR);
  mkdirSync(dir, { recursive: true });
  const file = indexFile(root), tmp = `${file}.${process.pid}.${randomBytes(3).toString('hex')}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(value, null, 1)}\n`);
  renameSync(tmp, file);
}

/** A project with a closed template's instance in it — mounted, or named by a saved .motion's references not yet made
 *  again here (DECISIONS 44). @param {string} root */
/**
 * 总负责 11-13 (用户：「用模板那肯定还有用户引导啊」): a 专业版模板 started from the home page whose footage is looked at and
 * whose film is not made yet — 阿杜 asks the template's interview first (template_brief), then makes it once (template_make).
 * `.adudir-motion/pending-template.json` { profile, template_id, title, version, at }; gone once the film is made.
 */
export const PENDING_FILE = '.adudir-motion/pending-template.json';
export const PENDING_PROFILE = 'adudir.pending-template/1';
/** @param {string} root @returns {{ profile: string, template_id: number, title: string, version: string, at: string } | null} */
export function readPendingTemplate(root) {
  try {
    const value = JSON.parse(readFileSync(join(root, PENDING_FILE), 'utf8'));
    return value?.profile === PENDING_PROFILE && Number.isSafeInteger(value.template_id) && value.template_id > 0 ? value : null;
  } catch { return null; }
}
/** @param {string} root @param {{ template_id: number, title: string, version: string }} value */
export function writePendingTemplate(root, value) {
  const file = join(root, PENDING_FILE), tmp = `${file}.${process.pid}.${randomBytes(3).toString('hex')}.tmp`;
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(tmp, `${JSON.stringify({ profile: PENDING_PROFILE, template_id: value.template_id, title: value.title, version: value.version, at: new Date().toISOString() }, null, 1)}\n`);
  renameSync(tmp, file);
}
/** @param {string} root */
export function clearPendingTemplate(root) {
  try { rmSync(join(root, PENDING_FILE), { force: true }); } catch { /* gone */ }
}

export function isClosedProject(root) {
  const index = readSealedIndex(root);
  if (index && Object.values(index.active).some((id) => index.instances[id])) return true;
  const refs = readSealedRefs(root);
  return Boolean(refs && Object.keys(refs.instances).length);
}

/*
 * DECISIONS 44 (用户 11-12): a project made with a professional template is saved as a .motion holding only the person's
 * part: for each template mounted, what it is (template, version, mount) and everything it is made again from (the
 * parameters, the footage list, the footage analysis), and the files the person changed — each still sealed with the
 * instance's key, with the sha256 of the file it was changed from. The template's own files never go into the .motion:
 * opened in 阿杜导演 with the same account, the template is made again from these and the changes put back.
 */
export const SEALED_REFS = 'refs.json';
export const REFS_PROFILE = 'adudir.sealed-refs/1';
/**
 * @typedef {{ template_id: number, version: string, title?: string, mount: string, entry: string,
 *   inputs?: { params?: Record<string, unknown>, assets?: unknown[] }, analysis?: boolean,
 *   changed: Record<string, { blob: string, bytes: number, origin_sha256: string | null }> }} SealedRef
 * @typedef {{ profile: string, active: Record<string, string>, instances: Record<string, SealedRef> }} SealedRefs
 */
/** @param {string} root @returns {SealedRefs | null} */
export function readSealedRefs(root) {
  let value;
  try { value = JSON.parse(readFileSync(join(root, SEALED_DIR, SEALED_REFS), 'utf8')); } catch { return null; }
  if (value?.profile !== REFS_PROFILE || typeof value.instances !== 'object' || typeof value.active !== 'object') return null;
  return value;
}
/**
 * The references of what is mounted now (null: no closed template). A file without a recorded origin (mounted before
 * origins were kept) counts as changed: it goes into the .motion sealed, as before.
 * @param {string} root @returns {SealedRefs | null}
 */
export function sealedRefs(root) {
  const index = readSealedIndex(root);
  if (!index) return readSealedRefs(root);
  /** @type {SealedRefs} */
  const refs = { profile: REFS_PROFILE, active: {}, instances: {} };
  for (const [templateId, id] of Object.entries(index.active)) {
    const i = index.instances[id];
    if (!i) continue;
    refs.active[templateId] = id;
    /** @type {SealedRef['changed']} */
    const changed = {};
    for (const [rel, f] of Object.entries(i.files)) {
      const origin = i.origin?.[rel];
      if (!origin || origin.blob !== f.blob) changed[rel] = { blob: f.blob, bytes: f.bytes, origin_sha256: origin?.sha256 ?? null };
    }
    refs.instances[id] = { template_id: i.template_id, version: i.version, ...(i.title ? { title: i.title } : {}), mount: i.mount, entry: i.entry,
      ...(i.inputs ? { inputs: i.inputs } : {}), ...(i.analysis ? { analysis: true } : {}), changed };
  }
  return refs;
}
/**
 * What of a closed project a .motion carries (DECISIONS 44): refs.json (written now from the index), each changed file's
 * blob and each kept analysis — as the project names them. Empty: no closed template.
 * @param {string} root @returns {string[]}
 */
export function sealedPackageEntries(root) {
  const refs = sealedRefs(root);
  if (!refs || !Object.keys(refs.instances).length) return [];
  const file = join(root, SEALED_DIR, SEALED_REFS), text = `${JSON.stringify(refs, null, 1)}\n`;
  let same = false;
  try { same = readFileSync(file, 'utf8') === text; } catch { /* not written yet */ }
  if (!same) {
    mkdirSync(dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.${randomBytes(3).toString('hex')}.tmp`;
    writeFileSync(tmp, text);
    renameSync(tmp, file);
  }
  const out = [`${SEALED_DIR}/${SEALED_REFS}`];
  for (const [id, i] of Object.entries(refs.instances)) {
    for (const f of Object.values(i.changed)) if (existsSync(blobPath(root, id, f.blob))) out.push(`${SEALED_DIR}/${id}/${f.blob}`);
    if (i.analysis && existsSync(join(root, SEALED_DIR, id, 'analysis.json'))) out.push(`${SEALED_DIR}/${id}/analysis.json`);
  }
  return out;
}

/** The closed project `dir` is in (it, or a folder above it holding composition.html), or null. @param {string} dir */
export function closedProjectAt(dir) {
  for (let at = resolve(dir), up = ''; at !== up; up = at, at = resolve(at, '..')) {
    if (existsSync(join(at, 'composition.html'))) return isClosedProject(at) ? at : null;
  }
  return null;
}

/**
 * What a closed template's file is now, for the caches that key a render on its files' contents (render-resume.mjs
 * signature, adudir-shot-cache.mjs contentSignature): its instance and blob, new with every change. '' when `abs` is no
 * such file. Only asked for a path not on disk. @param {string} abs
 */
export function sealedSignature(abs) {
  const root = closedProjectAt(dirname(abs));
  const found = root ? sealedFile(root, abs) : null;
  return found ? `sealed:${found.instanceId}:${found.file.blob}` : '';
}

/** The instances mounted now. @param {string} root @returns {(SealedInstance & { id: string })[]} */
export function activeInstances(root) {
  const index = readSealedIndex(root);
  if (!index) return [];
  return Object.values(index.active).filter((id) => index.instances[id]).map((id) => ({ id, ...index.instances[id] }));
}

const toPosix = (/** @type {string} */ p) => p.split(sep).join('/');

/** `path` (absolute, or relative to the project) as the project names it, or null when outside it. @param {string} root @param {string} path */
export function projectRelative(root, path) {
  const abs = isAbsolute(path) ? resolve(path) : resolve(root, path);
  const rel = relative(resolve(root), abs);
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) return null;
  return toPosix(rel);
}

/**
 * The instance file at `path`, when it is one: its instance, its path in the instance and in the project, its blob.
 * @param {string} root @param {string} path absolute or project-relative
 * @returns {{ instanceId: string, instance: SealedInstance, rel: string, path: string, file: SealedFile } | null}
 */
export function sealedFile(root, path) {
  const index = readSealedIndex(root);
  if (!index) return null;
  const projectPath = projectRelative(root, path);
  if (!projectPath) return null;
  for (const instanceId of Object.values(index.active)) {
    const instance = index.instances[instanceId];
    if (!instance || !projectPath.startsWith(`${instance.mount}/`)) continue;
    const rel = projectPath.slice(instance.mount.length + 1);
    const file = instance.files[rel];
    if (file) return { instanceId, instance, rel, path: projectPath, file };
  }
  return null;
}

/**
 * 用户反馈 B261121-44: a path inside an active 专业版 instance's mount (its project path), else null — such a page is not
 * on disk outside the app. @param {string} root @param {string} path absolute or project-relative
 */
export function sealedPagePath(root, path) {
  const projectPath = projectRelative(root, path);
  if (!projectPath) return null;
  return activeInstances(root).some((i) => projectPath === i.mount || projectPath.startsWith(`${i.mount}/`)) ? projectPath : null;
}

/** A folder of an instance (its mount, or one inside it). @param {string} root @param {string} path */
export function sealedFolder(root, path) {
  const projectPath = projectRelative(root, path);
  if (!projectPath) return false;
  return activeInstances(root).some((i) => i.mount === projectPath || (projectPath.startsWith(`${i.mount}/`)
    && Object.keys(i.files).some((rel) => `${i.mount}/${rel}`.startsWith(`${projectPath}/`))));
}

/** Every file of the mounted instances, as the project names it. @param {string} root @returns {{ path: string, bytes: number, instanceId: string }[]} */
export function sealedFiles(root) {
  return activeInstances(root).flatMap((i) => Object.entries(i.files).map(([rel, f]) => ({ path: `${i.mount}/${rel}`, bytes: f.bytes, instanceId: i.id })));
}

/** An instance's id: MotionGit's (ins_…), or a 专业版模板's protected demo (demo_…, 用户 11-17: watched in a read-only
 *  demo, never saved). */
export const SEALED_ID = /^(?:ins_[A-Za-z0-9]{8,64}|demo_[a-f0-9]{32})$/;
/** Where a blob lives. @param {string} root @param {string} instanceId @param {string} blob */
export function blobPath(root, instanceId, blob) {
  if (!SEALED_ID.test(instanceId) || !/^[a-f0-9]{8,64}\.bin$/.test(blob)) throw new Error('sealed: bad blob name');
  return join(root, SEALED_DIR, instanceId, blob);
}
export const newBlobName = () => `${randomBytes(12).toString('hex')}.bin`;

/**
 * Point a file of an instance at another of its blobs (undo / redo of a step): no key needed. The blob must be there.
 * @param {string} root @param {string} instanceId @param {string} rel @param {string} blob
 */
export function pointSealedFile(root, instanceId, rel, blob) {
  const index = readSealedIndex(root);
  const instance = index?.instances[instanceId];
  if (!index || !instance?.files[rel]) throw new Error(`sealed: no ${rel} in ${instanceId}`);
  if (!existsSync(blobPath(root, instanceId, blob))) throw new Error(`sealed: ${rel}: that version is not in the project any more`);
  const next = structuredClone(index);
  next.instances[instanceId].files[rel] = { ...next.instances[instanceId].files[rel], blob };
  writeSealedIndex(root, next);
}

/** Mount another instance of the same template (a regenerate, or its undo). @param {string} root @param {number} templateId @param {string} instanceId */
export function activateInstance(root, templateId, instanceId) {
  const index = readSealedIndex(root);
  if (!index?.instances[instanceId]) throw new Error(`sealed: no instance ${instanceId}`);
  const next = structuredClone(index);
  next.active[String(templateId)] = instanceId;
  writeSealedIndex(root, next);
}

/**
 * 总指挥 11-20 (B261120-32, 方案 A): a template's first make (template_make) taken back — its instance off the mount (its
 * files stay in the project, as an old instance's do after a regenerate) and the template waiting for its film again, as
 * it was before it was made. The film is put back by whoever takes the step back (the step keeps it).
 * @param {string} root @param {{ template_id: number, after: string, title?: string, version?: string }} make
 */
export function unmakeTemplate(root, make) {
  const index = readSealedIndex(root);
  if (index && Object.hasOwn(index.active, String(make.template_id))) {
    const next = structuredClone(index);
    delete next.active[String(make.template_id)];
    writeSealedIndex(root, next);
  }
  writePendingTemplate(root, { template_id: make.template_id, title: make.title ?? '', version: make.version ?? '' });
}
/** Where a first make's step stands: the project as it left it, as it was before it, or neither (changed since). @param {string} root @param {{ template_id: number, after: string }} make */
export function madeNow(root, make) {
  const active = readSealedIndex(root)?.active[String(make.template_id)];
  return active === make.after ? 'after' : active === undefined ? 'before' : 'other';
}

// ───────────── reaching the desktop (the only one that opens a file) ─────────────

/**
 * @typedef {{ read(root: string, path: string): Promise<Buffer>, write?(root: string, path: string, bytes: Buffer): Promise<{ blob: string, previous: string, instanceId: string, rel: string }>,
 *   regenerate?(root: string, body: Record<string, unknown>): Promise<any> }} SealedAccess
 */
/** @type {SealedAccess | null} */
let access = null;
/** The way to the desktop for this process (the tool bridge: its tool host; Studio: its IPC; a render: the env). @param {SealedAccess | null} a */
export function setSealedAccess(a) { access = a; }
/** @returns {SealedAccess | null} */
export function sealedAccess() {
  if (!access) {
    const fromEnv = envAccess(process.env);
    if (fromEnv) access = fromEnv;
  }
  return access;
}

const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]']);
/**
 * The desktop's tool host (electron/deep-agent/tool-host.ts /sealed/*): loopback, its one-time token.
 * @param {{ host: string, token: string, fetch?: typeof fetch }} o @returns {SealedAccess}
 */
export function hostAccess({ host, token, fetch: fetcher = fetch }) {
  const url = (/** @type {string} */ op) => {
    const u = new URL(`/sealed/${op}`, host);
    if (u.protocol !== 'http:' || !LOOPBACK.has(u.hostname)) throw new Error('the desktop is reached on loopback only');
    return u;
  };
  const post = async (/** @type {string} */ op, /** @type {Record<string, unknown>} */ body) => {
    const res = await fetcher(url(op), { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const value = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(typeof value?.error === 'string' ? value.error : `阿杜导演没有打开这个文件（HTTP ${res.status}）`);
    return value;
  };
  return {
    read: async (root, path) => Buffer.from((await post('read', { project: root, path })).data, 'base64'),
    write: async (root, path, bytes) => post('write', { project: root, path, data: bytes.toString('base64') }),
    regenerate: async (root, body) => post('regenerate', { project: root, ...body }),
  };
}
/** From ADUDIR_DEEP_HOST / ADUDIR_DEEP_HOST_TOKEN (the tool bridge hands them to the look / render it runs). @param {NodeJS.ProcessEnv} env */
export function envAccess(env) {
  const host = env.ADUDIR_DEEP_HOST, token = env.ADUDIR_DEEP_HOST_TOKEN;
  if (!host || !token) return null;
  try { return hostAccess({ host, token }); } catch { return null; }
}

/** Plaintext of a project file, sealed or not (sealed: asked of the desktop). @param {string} root @param {string} path */
export async function readProjectFile(root, path) {
  const sealed = sealedFile(root, path);
  if (!sealed) return readFileSync(isAbsolute(path) ? path : join(root, path));
  const a = sealedAccess();
  if (!a) throw new Error(CLOSED_REFUSAL);
  return a.read(root, sealed.path);
}

let gate = '';
/** This process's gate for its own browser (a render's / look's): the instance's files are served to requests that carry it. */
export function sealedGate() { return (gate ||= randomBytes(18).toString('base64url')); }
