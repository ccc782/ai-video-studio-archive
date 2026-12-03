// ADuDir 内测资格 (用户 11-15): whether this computer may make videos and templates yet. adudir.com signs (Ed25519) the
// switch and the public beta day ("policy") and each computer's 内测资格 ("grant", for one device); the desktop keeps the
// last ones in its data folder (beta-access.json, electron/motion-editor/beta-access.ts) and this checks them — the same
// here for the app's main process, the engine's HTTP exports and paid media, and the `adu-motion` render / edit / get an
// assistant runs. Only the published key below counts, and only for this computer, so editing the file opens nothing.
// Stopped only where it is asked to be (ADUDIR_BETA_GATE=1: the packaged app sets it for its engine and its commands).
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { homedir, userInfo } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** kid → raw Ed25519 public key (base64) */
export const BETA_PUBLIC_KEYS = Object.freeze({ '28d0c385': 'pYsx3Fu6/jlXjxDGhFmlpDJ2Y2pK7dsw7+0SNmjuwSU=' });
/* 总指挥 11-16 (内测开放计划): friendly, and not the app's own words (preload.ts waits for the dialog on those only) */
export { BETA_ACCESS_MESSAGE as BETA_REFUSAL } from './adudir-beta-copy.mjs';
export const BETA_FILE = 'beta-access.json';
const SPKI_ED25519 = Buffer.from('302a300506032b6570032100', 'hex');
const unb64 = (/** @type {string} */ text) => Buffer.from(text.replace(/-/g, '+').replace(/_/g, '/'), 'base64');

/** A token signed by adudir.com (base64url(JSON) "." base64url(signature)): its fields, or null. */
export function readSigned(token, keys = BETA_PUBLIC_KEYS) {
  if (typeof token !== 'string' || token.length > 2000) return null;
  const [payload, signature, extra] = token.split('.');
  if (!payload || !signature || extra !== undefined) return null;
  try {
    const fields = JSON.parse(unb64(payload).toString('utf8'));
    const raw = fields && typeof fields.kid === 'string' ? keys[fields.kid] : undefined;
    if (!raw || fields.v !== 1) return null;
    const key = crypto.createPublicKey({ key: Buffer.concat([SPKI_ED25519, Buffer.from(raw, 'base64')]), format: 'der', type: 'spki' });
    return crypto.verify(null, unb64(payload), key, unb64(signature)) ? fields : null;
  } catch { return null; }
}

const defaultRun = (/** @type {string} */ cmd, /** @type {string[]} */ args, timeout = 5000) => execFileSync(cmd, args, { encoding: 'utf8', timeout, windowsHide: true });

function accountHome() {
  try { return userInfo().homedir; } catch { return homedir(); }
}

/**
 * 总指挥 11-17: the person's own data folder, where the packaged app keeps it (electron/canonical-profile.ts): Local, not
 * Roaming; XDG data, not config. Only this folder is the person's own computer for 内测资格.
 */
export function canonicalDataDir(platform = process.platform, env = process.env) {
  // B261118-01: the assistant has a private HOME. This identity belongs to the OS account, not the agent's config home.
  if (platform === 'darwin') return path.join(accountHome(), 'Library', 'Application Support', 'ADuDir');
  if (platform === 'win32') return path.join(env.LOCALAPPDATA || path.join(homedir(), 'AppData', 'Local'), 'ADuDir');
  return path.join(env.XDG_DATA_HOME || path.join(homedir(), '.local', 'share'), 'ADuDir');
}

/**
 * This computer: a hash of its hardware id (the id itself never leaves it); none to be had, one made once and kept in `dir`.
 * 总指挥 11-17: only the person's own data folder (`canonical`) counts as the computer. Any other folder — a test copy, a
 * launcher's profile — is a computer of its own: the random id kept in its `beta-device` file, so a fresh test folder is a
 * machine that never had 内测资格 (no code → stopped; a test code → let in; revoking it never touches the person's own computer).
 */
/** 总指挥 11-21 (P1): the same folder however it is written — Windows' paths in any case and either slash (an assistant's
 *  LOCALAPPDATA, the app's userData), a link to it @param {string} a @param {string} b @param {string} platform */
function sameFolder(a, b, platform = process.platform) {
  const real = (/** @type {string} */ p) => {
    if (platform !== process.platform) return p;
    try { return fs.realpathSync.native(p); } catch { return p; }
  };
  const key = (/** @type {string} */ p) => (platform === 'win32' ? path.win32.resolve(real(p)).toLowerCase() : path.posix.resolve(real(p)));
  return key(a) === key(b);
}

/** 总指挥 11-21 (W0252): whether `dir` is the person's own data folder (the only one that is this computer), for the log
 *  beside a refusal — the kind of folder, never the path @param {string} dir */
export const isOwnDataDir = (dir, platform = process.platform) => sameFolder(dir, canonicalDataDir(platform), platform);

function computeDeviceIdentity(dir, platform = process.platform, run = defaultRun, canonical = canonicalDataDir(platform)) {
  let hardware = '';
  /* 总指挥 11-21（P1：内测用户「用助手的时候只让读取，不让写入」）: the hardware id asked of the system is there on every Mac and
     Windows computer, so a lookup that failed (timed out on a busy machine, the system tool slow to start) is asked once more
     with longer to answer — a computer taken for another one this run is a 内测 person refused everything that makes */
  const lookup = (/** @type {number} */ timeout) => {
    if (platform === 'darwin') return /"IOPlatformUUID"\s*=\s*"([^"]+)"/.exec(run('/usr/sbin/ioreg', ['-rd1', '-c', 'IOPlatformExpertDevice'], timeout))?.[1] ?? '';
    if (platform === 'win32') return /MachineGuid\s+REG_SZ\s+(\S+)/i.exec(run('reg', ['query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid'], timeout))?.[1] ?? '';
    return fs.readFileSync('/etc/machine-id', 'utf8').trim();
  };
  const ownFolder = sameFolder(dir, canonical, platform);
  if (ownFolder) {
    for (const timeout of [5000, 20000]) {
      try { hardware = lookup(timeout); } catch { hardware = ''; }
      if (hardware || (platform !== 'darwin' && platform !== 'win32')) break;
    }
  }
  // c7 11-22 (W0254 复核): a Mac's ioreg times out on a busy machine as Windows' reg does — asked again there too
  const retryable = ownFolder && (platform === 'win32' || platform === 'darwin') && !hardware;
  if (!hardware) {
    const file = path.join(dir, 'beta-device');
    try { hardware = fs.readFileSync(file, 'utf8').trim(); } catch { /* made below */ }
    if (!/^[a-f0-9]{32,}$/.test(hardware)) {
      hardware = crypto.randomBytes(16).toString('hex');
      try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file, hardware, { mode: 0o600 }); } catch { /* this run only */ }
    }
  }
  const id = crypto.createHash('sha256').update(`adudir-beta:${hardware}`).digest('hex').slice(0, 32);
  return { id, retryable };
}

export function computeDeviceId(dir, platform = process.platform, run = defaultRun, canonical = canonicalDataDir(platform)) {
  return computeDeviceIdentity(dir, platform, run, canonical).id;
}

/**
 * What the kept tokens say for this computer now. `kept`: { certificate?, policy?, seen? }.
 * 用户 11-15: the public beta day is not announced — none unless the server's signed switch names one; until the server has
 * said otherwise, the gate is on.
 * 总指挥 11-17: every token the server signs carries iat / exp (Unix seconds, 14 days; each ask of the server renews them), so
 * a revoked 内测资格 or a switched-off gate copied away cannot outlive them, and a token without exp (the pre-1.3.3 ones) is
 * not taken. `kept.seen` is the latest time this computer has seen: the clock is the later of it, now and the tokens' own iat,
 * so setting the system clock back does not give a token its days again.
 * 总指挥 11-18 (全员开放、限制部分功能): the signed policy may name feature groups (`open_features`) open to everyone while
 * the gate is on; `openFeatures` says them (electron/motion-editor/beta-gate.ts BETA_FEATURE groups the channels). `eligible`
 * stays the whole of it: the engine's commands and MCP tools still need 内测资格 unless the gate itself is off.
 * @returns {{ eligible: boolean, gate: boolean, publicBetaAt: string | null, openFeatures?: string[], method?: string, expired?: boolean }}
 */
export function evaluateBeta({ kept, device, now = Date.now(), enforce, keys = BETA_PUBLIC_KEYS }) {
  const policy = readSigned(kept?.policy, keys);
  const grant = readSigned(kept?.certificate, keys);
  const seen = Number(kept?.seen);
  let clock = Math.max(now, Number.isFinite(seen) ? seen : 0);
  for (const token of [policy, grant]) if (token && Number.isFinite(token.iat)) clock = Math.max(clock, token.iat * 1000);
  const fresh = (/** @type {any} */ token) => Boolean(token) && Number.isFinite(token.exp) && clock < token.exp * 1000;
  const signed = policy && policy.kind === 'policy' && fresh(policy) ? policy : null;
  const publicBetaAt = signed && typeof signed.public_beta_at === 'string' ? signed.public_beta_at : null;
  const gate = Boolean(enforce) && (signed ? signed.gate_enabled === true : true) && (publicBetaAt === null || now < Date.parse(publicBetaAt));
  const mine = grant && grant.kind === 'grant' && grant.device === device ? grant : null;
  const granted = mine && fresh(mine) ? mine : null;
  const expired = Boolean(mine) && !granted;
  const openFeatures = gate && signed && Array.isArray(signed.open_features)
    ? signed.open_features.filter((/** @type {unknown} */ item) => typeof item === 'string' && /^[a-z-]{1,32}$/.test(item)) : [];
  return { eligible: !gate || Boolean(granted), gate, publicBetaAt, ...(openFeatures.length ? { openFeatures } : {}), ...(granted ? { method: String(granted.method) } : {}), ...(expired ? { expired: true } : {}) };
}

/** The desktop's data folder (Electron's userData), as the app hands it to its engine and commands. */
export function appDataDir(env = process.env, platform = process.platform) {
  if (env.ADUDIR_BETA_DIR) return env.ADUDIR_BETA_DIR;
  if (env.ADUDIR_APP_DATA_DIR) return env.ADUDIR_APP_DATA_DIR;
  return canonicalDataDir(platform, env);
}

/**
 * 用户 11-17 (「必须有内测验证码才能使用所有功能」): this copy of the engine is the one inside an installed app (its
 * resources hold app.asar next to motion-studio). There the commands ask whatever their environment says — a caller that
 * names a data folder of its own, or runs the CLI with Node directly, no longer drops the check.
 */
export function insideInstalledApp(moduleDir = path.dirname(fileURLToPath(import.meta.url))) {
  try { return fs.existsSync(path.join(moduleDir, '..', '..', 'app.asar')); } catch { return false; }
}
let installedHere = /** @type {boolean | null} */ (null);

export function readKept(dir) {
  try { const value = JSON.parse(fs.readFileSync(path.join(dir, BETA_FILE), 'utf8')); return value && typeof value === 'object' ? value : {}; } catch { return {}; }
}

/**
 * 总指挥 11-20（c7 走查：没有内测资格的电脑上，对所有人开放的「导出」实际导不出来——主进程按开放清单放行了，引擎这里只认
 * 内测资格）: whether the answer opens one of `features` — 内测资格, or a feature (or its group: `editing` opens
 * `editing-media`) the signed policy opens to everyone. The policy is the kept one checked as evaluateBeta checks it (our
 * key, its signature, its 14 days, the clock not set back): a policy edited on this computer opens nothing.
 * @param {{ eligible: boolean, openFeatures?: string[] }} answer
 * @param {readonly string[]} features
 */
export function betaOpens(answer, features) {
  if (answer.eligible) return true;
  const open = answer.openFeatures ?? [];
  return features.some((feature) => open.includes(feature) || (feature.includes('-') && open.includes(feature.slice(0, feature.indexOf('-')))));
}

let deviceHere = /** @type {({ dir: string, checkedAt: number, id: string, retryable: boolean }) | null} */ (null);

function betaStateHere(dir, now, keys = BETA_PUBLIC_KEYS) {
  if (deviceHere?.dir !== dir) deviceHere = { dir, checkedAt: now, ...computeDeviceIdentity(dir) };
  let kept = readKept(dir);
  // An MCP server can outlive a failed Windows registry (or Mac ioreg) lookup. Retry only if hardware may recover and there is a grant to recover.
  if (deviceHere.retryable && now - deviceHere.checkedAt >= 60_000) {
    const grant = readSigned(kept.certificate, keys);
    if (grant?.kind === 'grant' && grant.device !== deviceHere.id) {
      deviceHere = { dir, checkedAt: now, ...computeDeviceIdentity(dir) };
      kept = readKept(dir);
    }
  }
  return evaluateBeta({ kept, device: deviceHere.id, now, enforce: true, keys });
}

/** In the engine and the commands: may this computer make a video or a template now? (ADUDIR_BETA_GATE=1 to be asked) */
export function betaAllowedHere(env = process.env, now = Date.now(), installed = (installedHere ??= insideInstalledApp())) {
  if (env.ADUDIR_BETA_GATE !== '1' && !installed) return true;
  return betaStateHere(appDataDir(env), now).eligible;
}

/**
 * The same, for a making the signed policy may open to everyone (betaOpens): the engine's exports (`export`) and a
 * template's render slot (`templates`, `trial`). Everything else in the engine still asks betaAllowedHere.
 * @param {readonly string[]} features
 */
export function betaAllowedFor(features, env = process.env, now = Date.now(), installed = (installedHere ??= insideInstalledApp()), keys = BETA_PUBLIC_KEYS) {
  if (env.ADUDIR_BETA_GATE !== '1' && !installed) return true;
  return betaOpens(betaStateHere(appDataDir(env), now, keys), features);
}
