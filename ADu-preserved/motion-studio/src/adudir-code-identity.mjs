// ADuDir (EP41): which code a running engine was started from, so `adu-motion status` can tell an engine that is behind
// the code on disk (its ES modules load once: a change takes effect only when the engine starts again). The engine
// takes this when it starts; the command takes the same of the files as they are now, and compares.
import { gitProgram } from './adudir-git.mjs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

/** This package's folder (packages/motion-studio). */
export const PACKAGE_DIR = fileURLToPath(new URL('..', import.meta.url));

/** What the engine runs: its entry, the drawing engine and Studio's server (not tests, not the editor's page). */
const PARTS = ['adudir-engine.mjs', 'package.json', 'src', 'studio/server', 'studio/client.mjs', 'studio/native-version-client.mjs', 'bin'];
const CODE = /\.(m?js|cjs|json|py)$/;
const TEST = /\.(test|vtest)\.[^.]+$/;

/** @param {string} dir @param {string[]} out */
function walk(dir, out) {
  let names;
  try { names = readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const entry of names) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.name === '__pycache__') continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path, out);
    else if (entry.isFile() && CODE.test(entry.name) && !TEST.test(entry.name)) out.push(path);
  }
}

/**
 * A digest of the engine's code as it is in `root` now: every file's place and content. Two digests are equal exactly
 * when the engine would load the same code (a commit that changed nothing here leaves it as it was).
 * @param {string} [root]
 */
export function codeDigest(root = PACKAGE_DIR) {
  const files = [];
  for (const part of PARTS) {
    const path = join(root, part);
    let stat;
    try { stat = statSync(path); } catch { continue; }
    if (stat.isDirectory()) walk(path, files);
    else if (stat.isFile()) files.push(path);
  }
  const digest = createHash('sha256');
  for (const file of files.map((f) => relative(root, f).split(sep).join('/')).sort()) {
    digest.update(file).update('\0');
    try { digest.update(readFileSync(join(root, file))); } catch { digest.update('missing'); }
    digest.update('\0');
  }
  return digest.digest('hex').slice(0, 16);
}

/**
 * The git commit `dir` is checked out at, and its subject; null outside a git checkout (an installed app).
 * @param {string} [dir]
 * @returns {{ commit: string, subject: string } | null}
 */
export function gitCommit(dir = PACKAGE_DIR) {
  /* W0062: no usable git (an installed app on a Mac without the developer tools): never run (macOS would ask to install them at every start) */
  const git = gitProgram(); if (!git) return null;
  const r = spawnSync(git, ['-C', dir, 'log', '-1', '--format=%H%x00%s'], { encoding: 'utf8', windowsHide: true, timeout: 5000 });
  if (r.status !== 0 || !r.stdout) return null;
  const [commit, subject = ''] = r.stdout.trim().split('\0');
  return /^[0-9a-f]{40}$/.test(commit) ? { commit, subject } : null;
}

/** @type {{ commit: string | null, subject: string | null, digest: string, startedAt: string } | null} */
let loaded = null;
/** The code this process started from: taken once, the first time it is asked (the engine asks as it starts). */
export function loadedCode() {
  if (loaded) return loaded;
  const git = gitCommit();
  loaded = { commit: git?.commit ?? null, subject: git?.subject ?? null, digest: codeDigest(), startedAt: new Date().toISOString() };
  return loaded;
}
