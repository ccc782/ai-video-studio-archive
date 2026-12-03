// @ts-check
/**
 * EP41 (F6 + 版本可见): `adu-motion status` and `adu-motion app restart`, the command's side.
 *
 * status   the engine this command reaches (the desktop app's, or a Studio the command started), the code it started
 *          from and whether that is behind the code on disk now (the engine loads its modules once: a newer commit
 *          runs only after a restart), and, inside the desktop app, the app's own code, its projects with unsaved
 *          changes, whether a restart can go ahead now and recovery copies waiting.
 * restart  the desktop app saves (--save-all) or keeps a recovery copy of (--snapshot) every unsaved project, closes
 *          and starts again; the command waits for its engine to come back. A restart that would lose anything does not
 *          happen: the app says why.
 */
import { gitProgram } from '../src/adudir-git.mjs';
import { spawnSync } from 'node:child_process';
import { codeDigest, gitCommit, PACKAGE_DIR } from '../src/adudir-code-identity.mjs';
import { running } from './client.mjs';
import { removeTree } from '../src/remove-tree.mjs';

const short = (/** @type {string | null | undefined} */ commit) => (commit ? commit.slice(0, 9) : '?');

/** @param {string} origin @param {number} [ms] */
async function health(origin, ms = 1500) {
  try {
    const said = await (await fetch(`${origin}/api/health`, { signal: AbortSignal.timeout(ms) })).json();
    return said?.product === 'adudir-motion-studio' ? said : null;
  } catch { return null; }
}

/** @param {{ origin: string, key: string }} run @param {string} path @param {{ method?: string, json?: unknown, ms?: number }} [init] */
async function call(run, path, init = {}) {
  const res = await fetch(`${run.origin}/api/${path}`, {
    method: init.method ?? 'GET',
    headers: { 'x-studio-key': run.key, ...(init.json === undefined ? {} : { 'content-type': 'application/json' }) },
    ...(init.json === undefined ? {} : { body: JSON.stringify(init.json) }),
    signal: AbortSignal.timeout(init.ms ?? 30_000),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error ?? `the engine answered ${res.status}`);
  return body;
}

/**
 * Which areas changed between the commit the app started from and the checkout now (its main process and the local
 * service load once, at the app's start). [] when none, null when it cannot be told (no git, an installed app).
 * @param {string | null} from @param {string | null} cwd
 */
function appChanges(from, cwd) {
  const git = gitProgram();   // W0062: no usable git (an installed app on a Mac without the developer tools): not told
  if (!from || !cwd || !git) return null;
  const r = spawnSync(git, ['-C', cwd, 'diff', '--name-only', from, 'HEAD', '--', 'electron', 'backend'], { encoding: 'utf8', windowsHide: true, timeout: 5000 });
  if (r.status !== 0) return null;
  const files = r.stdout.split('\n').filter((f) => f && !/\.(test|vtest)\.[^.]+$|\/tests?\//.test(f));
  return [...new Set(files.map((f) => (f.startsWith('electron/') ? '主进程（electron）' : '本机服务（backend）')))];
}

/**
 * What a command needs to know about the engine it reaches: null when none runs.
 * @returns {Promise<null | { run: { origin: string, key: string }, said: any, studioBehind: boolean, now: { commit: string | null, digest: string } }>}
 */
export async function engineState() {
  let run;
  try { run = await running(); } catch { return null; }
  if (!run) return null;
  const said = await health(run.origin);
  if (!said) return null;
  const now = { commit: gitCommit(PACKAGE_DIR)?.commit ?? null, digest: codeDigest(PACKAGE_DIR) };
  return { run, said, now, studioBehind: Boolean(said.code?.digest && said.code.digest !== now.digest) };
}

/** One line for commands that go through the engine (open, get): said only when the engine runs older code. */
/**
 * 23 11-14: the folders the desktop app has open now (a project opened from a folder; a .motion opened has its own
 * workspace, swept by the app itself); [] when no app runs or it cannot be asked.
 * @returns {Promise<string[]>}
 */
export async function appOpenFolders() {
  const state = await engineState().catch(() => null);
  if (!state || state.said?.host !== 'adudir-desktop') return [];
  try {
    const app = await call(state.run, 'app', { ms: 10_000 });
    return (app?.sessions ?? []).map((/** @type {any} */ s) => s.folder).filter((f) => typeof f === 'string');
  } catch { return []; }
}

export async function staleNotice(run = 'adu-motion') {
  const state = await engineState().catch(() => null);
  if (!state?.studioBehind) return null;
  return `⚠ the engine ${state.said.host === 'adudir-desktop' ? 'in ADu Director ' : ''}runs older code (started at ${short(state.said.code?.commit)}, the files are now at ${short(state.now.commit)}): \`${run} ${state.said.host === 'adudir-desktop' ? 'app restart' : 'open'}\` runs the new code — 引擎运行的是旧代码，重启后才会用上新代码`;
}

/** `adu-motion status`. @param {string} [run] */
export async function statusCommand(run = 'adu-motion') {
  const result = await engineStatus(run);
  /* EP41: every Studio a command started on this machine, wherever from (they pile up: one per agent's render) */
  const { standaloneStudios, studioLines } = await import('./adudir-studios.mjs');
  return { code: result.code, lines: [...result.lines, ...studioLines(standaloneStudios(), run)] };
}

/** @param {string} run */
async function engineStatus(run) {
  const state = await engineState();
  if (!state) return { code: 0, lines: ['engine   none running: `' + run + ' open` starts one (or open the ADu Director app)'] };
  const { said, now } = state;
  const lines = [];
  const desktop = said.host === 'adudir-desktop';
  lines.push(`engine   ${desktop ? 'ADu Director desktop app' : 'a background engine started by a command'} at ${state.run.origin} · motion-studio ${said.version}`);
  if (said.code) {
    lines.push(`code     started ${said.code.startedAt} at ${short(said.code.commit)}${said.code.subject ? ` ${said.code.subject.slice(0, 70)}` : ''}`);
    lines.push(state.studioBehind
      ? `         ⚠ behind: the engine's files changed since it started (now ${short(now.commit)}): \`${run} ${desktop ? 'app restart' : 'open'}\` to run them`
      : `         up to date with the files on disk${now.commit ? ` (${short(now.commit)})` : ''}`);
  } else lines.push('code     this engine is older than version reporting: restart it to run the current code');
  if (!desktop) return { code: 0, lines };
  /** @type {any} */
  let app;
  try { app = await call(state.run, 'app', { ms: 30_000 }); } catch (e) { lines.push(`app      cannot ask the app: ${/** @type {Error} */ (e).message}`); return { code: 1, lines }; }
  const a = app.app;
  lines.push(`app      pid ${a.pid} · profile ${a.profile}${a.packaged ? ` · version ${a.version}` : ' · development run'}`);
  if (a.commit) {
    const changed = appChanges(a.commit, a.cwd);
    const behind = a.mainRebuilt || (changed && changed.length);
    lines.push(`         started ${a.startedAt} at ${short(a.commit)}${a.subject ? ` ${a.subject.slice(0, 70)}` : ''}`);
    lines.push(behind ? `         ⚠ behind: ${[a.mainRebuilt ? 'its main process was rebuilt' : null, changed?.length ? `${changed.join('、')} changed since` : null].filter(Boolean).join('; ')}: \`${run} app restart\` to run it`
      : '         up to date');
  }
  const unsaved = app.sessions.filter((/** @type {any} */ s) => s.unsaved);
  lines.push(`projects ${app.sessions.length} open${unsaved.length ? `, ${unsaved.length} with unsaved changes:` : ', nothing unsaved'}`);
  for (const s of unsaved) {
    const how = s.canSave ? 'saves to its .motion' : s.canSnapshot ? 'never saved: --snapshot keeps a recovery copy' : 'protected template: only the person can save or drop it';
    lines.push(`         · ${s.name}${s.file ? ` (${s.file})` : ''} — ${how}`);
  }
  if (app.blocker) lines.push(`restart  not now: ${app.blocker}`);
  else if (app.restarting) lines.push('restart  under way');
  else lines.push(`restart  ${unsaved.length ? `\`${run} app restart --save-all\` or \`--snapshot\`` : `\`${run} app restart\``} restarts it without asking anyone`);
  if (app.lastRestart && app.lastRestart.outcome !== 'started') lines.push(`         the last one ${app.lastRestart.outcome}${app.lastRestart.reason ? `: ${app.lastRestart.reason}` : ''}`);
  if (app.recoveries.length) lines.push(`recovery ${app.recoveries.length} copies waiting (opened at the next start): ${app.recoveries.map((/** @type {any} */ r) => r.name).join('、')}`);
  return { code: 0, lines };
}

/**
 * `adu-motion app restart [--save-all | --snapshot] [--no-wait]`.
 * @param {{ mode: 'save-all' | 'snapshot' | null, wait?: boolean, say?: (line: string) => void, run?: string }} options
 */
export async function restartCommand({ mode, wait = true, say = () => {}, run = 'adu-motion' }) {
  const state = await engineState();
  if (!state) return { code: 1, lines: ['the ADu Director app is not running (no engine answers): start it from the desktop'] };
  if (state.said.host !== 'adudir-desktop') return { code: 2, lines: [`this engine was started by the command, not the ADu Director app: \`${run} open\` starts it afresh`] };
  /** @type {any} */
  let answer;
  try { answer = await call(state.run, 'app/restart', { method: 'POST', json: { mode }, ms: 150_000 }); }
  catch (e) { return { code: 1, lines: [`not restarted: ${/** @type {Error} */ (e).message}`] }; }
  const plan = (answer.actions ?? []).filter((/** @type {any} */ a) => a.action !== 'keep')
    .map((/** @type {any} */ a) => `         · ${a.name}: ${{ save: 'saved', snapshot: 'recovery copy kept, opened again after the restart', blocked: 'cannot be kept' }[/** @type {'save'} */ (a.action)] ?? a.action}`);
  if (!answer.ok) {
    /* nothing was done: only which projects stand in the way */
    const held = (answer.actions ?? []).filter((/** @type {any} */ a) => a.action !== 'keep')
      .map((/** @type {any} */ a) => `         · ${a.name}: ${a.action === 'blocked' ? 'unsaved, and can be neither saved nor copied (protected template)' : 'unsaved'}`);
    return { code: 1, lines: [`not restarted: ${answer.reason}`, ...held] };
  }
  const lines = [`restarting ADu Director${answer.relaunch === 'pnpm dev' ? ' (development run: pnpm dev starts again)' : ''}`, ...plan];
  if (!wait) return { code: 0, lines: [...lines, `         \`${run} status\` shows it once it is back`] };
  for (const line of lines) say(line);
  /* the old engine goes as the app quits; the new one writes its own run.json once it listens */
  const before = { origin: state.run.origin, started: state.said.code?.startedAt };
  const deadline = Date.now() + 240_000;
  let left = false;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 1000));
    if (!left) { left = !(await health(before.origin, 800)); if (left) say('         the app has closed; waiting for it to start again…'); continue; }
    const now = await engineState().catch(() => null);
    if (now && now.said.host === 'adudir-desktop' && now.said.code?.startedAt !== before.started) {
      const done = await statusCommand(run);
      return { code: 0, lines: ['ADu Director is back', ...done.lines] };
    }
  }
  /* it never closed: something stopped the restart (the app says what) */
  if (!left) {
    const app = await call(state.run, 'app').catch(() => null);
    return { code: 1, lines: [`not restarted${app?.lastRestart?.reason ? `: ${app.lastRestart.reason}` : ': the app is still running'}`] };
  }
  return { code: 1, lines: ['the app closed but has not come back within 4 minutes: start it from the desktop (recovery copies open then)'] };
}

/**
 * `adu-motion app shot` (c5 11-09, for promotional pictures): a clean PNG of the ADu Director window (never the menu
 * bar, the Dock or other apps), of a project at a moment when asked, or of its program picture alone (--preview);
 * saved in the project (shots/) or at --out, then read with the Mac's Vision against the rules of what may show
 * (another company's tool, an address, faces). `{ code, lines }`.
 * @param {{ project?: string | null, at?: number, clip?: string, preview?: boolean, out?: string, run?: string }} o
 */
export async function shotCommand({ project = null, at, clip, preview = false, inspect, panel, out, record, fps, scrub, play, captions = true, run = 'adu-motion' }) {
  const { existsSync, mkdirSync, writeFileSync } = await import('node:fs');
  const { basename, dirname, join, resolve } = await import('node:path');
  const state = await engineState();
  if (!state) return { code: 1, lines: ['the ADu Director app is not running (no engine answers): start it from the desktop'] };
  if (state.said.host !== 'adudir-desktop') return { code: 2, lines: ['a picture of the app needs the ADu Director app (this engine was started by the command)'] };
  if (record != null) return recordCommand({ state, project, at, clip, preview, inspect, panel, out, record, fps, scrub, play, captions, run });
  /** @type {any} */
  let shot;
  const began = Date.now();
  try { shot = await call(state.run, 'app/shot', { method: 'POST', json: { ...(project ? { project } : {}), ...(at != null ? { at } : {}), ...(clip ? { clip } : {}), ...(preview ? { preview: true } : {}), ...(inspect ? { inspect } : {}), ...(panel ? { panel } : {}), ...(captions === false ? { captions: false } : {}) }, ms: 120_000 }); }
  catch (e) { return { code: 1, lines: [`no picture: ${/** @type {Error} */ (e).message}`] }; }
  if (typeof shot?.png !== 'string') return { code: 1, lines: ['no picture: the app sent none'] };
  const stamp = (shot.at != null ? `${Number(shot.at).toFixed(2)}s` : new Date().toISOString().replace(/[:.]/g, '-'));
  const file = out ? resolve(out) : join(project ?? process.cwd(), 'shots', `${project ? basename(project) : 'adudir'}${shot.clip ? `-${shot.clip}` : ''}${shot.inspected ? `-inspect-${shot.inspected}` : ''}-${stamp}${shot.preview ? '-picture' : ''}.png`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, Buffer.from(shot.png, 'base64'));
  const lines = [`→ ${file}  ${shot.width}×${shot.height}${shot.at != null ? ` · ${Number(shot.at).toFixed(2)}s` : ''}${shot.preview ? ' · the program picture alone' : ' · the window'}${shot.inspected ? ` · ${shot.inspected} in the properties panel` : ''}`];
  /* the selection and the side panel were put back as they were; the project was not changed */
  if (shot.stalled) lines.push('~ the window was covered (macOS stops painting it): it was asked to paint for the picture; look at it to be sure it is the moment you wanted');
  if (shot.inspected && !shot.inspectReady) lines.push(`~ ${shot.inspected}'s controls were not drawn within 15 s: the properties panel may show them still loading`);
  /* what shows in it, against the rules (the project's, else the account's) */
  const asked = Date.now();
  const checked = await checkPictures([{ file }], project);
  /* c5 11-09: a slow shot says where the time went (the app's steps, the reading of the picture) */
  const total = Date.now() - began;
  if (total > 10_000 || process.env.ADUDIR_SHOT_TIMING) {
    const steps = Object.entries(shot.timing ?? {}).filter(([k]) => k !== 'total').map(([k, v]) => `${k} ${(Number(v) / 1000).toFixed(1)} s`).join(', ');
    lines.push(`~ took ${(total / 1000).toFixed(1)} s: the app ${((asked - began) / 1000).toFixed(1)} s${steps ? ` (${steps})` : ''}, reading the picture ${((Date.now() - asked) / 1000).toFixed(1)} s`);
  }
  if (!checked) return { code: 0, lines: [...lines, '~ not checked for other companies\' tools: that needs macOS (Vision)'] };
  if (checked.found.some((f) => f.startsWith('!'))) return { code: 1, lines: [...lines, ...checked.found, `✗ the picture shows what may not show${shot.preview ? '' : `; the program picture alone has none of the app around it: ${run} app shot ${project ?? ''} --preview`.replace(/\s+--/, ' --')}`] };
  return { code: 0, lines: [...lines, ...checked.found, `✓ checked: no other company's tool, address or word the rules forbid (Vision read ${checked.read} line(s))`] };
}

/**
 * Pictures read with the Mac's Vision against the rules of what may show (the project's, else the account's): what
 * was found (`!` breaks a rule), each said once, with when (`at`, a recording's second) it was first seen. Null off macOS.
 *
 * Faces (issue #31, 11-14): an app shot pictures our own editor, whose preview shows the project's own footage, so the
 * person in it is usually the project's owner (the presenter of its 口播 footage). Faces are told apart the way
 * `--mosaic` does (adudir-mosaic.mjs OWN_FACE): a face is the owner's only when its feature print is nearly identical
 * to one found in that footage (a still of that recording). Vision prints cannot tell people apart in general, so a
 * looser rule (any face in the preview, or the nearest print) would hide a stranger's face in a b-roll shot; faces
 * that match nothing of the project stay in the warning. No project, or no 口播 footage in it: every face is warned.
 * @param {{ file: string, at?: number }[]} pictures @param {string | null} project
 * @param {{ read?: Function, closely?: Function, owner?: (root: string) => Promise<{ prints: any[] }>, distance?: Function, vision?: boolean }} [deps] for tests
 */
export async function checkPictures(pictures, project, deps = {}) {
  const { existsSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { readPictures, visionAvailable } = await import('../src/adudir-vision.mjs');
  if (!(deps.vision ?? visionAvailable())) return null;
  const { compileRules, readRules, textHits } = await import('../src/adudir-rules.mjs');
  const { rules } = readRules(project && existsSync(join(project, 'composition.html')) ? project : null);
  const compiled = compileRules(rules);
  const seen = await (deps.read ?? readPictures)(pictures.map((p) => p.file));
  const found = new Map();
  let read = 0, faces = 0, facesAt = null;
  for (const { file, at } of pictures) {
    const one = seen.get(file);
    const when = at != null ? ` at ${at}s` : '';
    read += one?.text?.length ?? 0;
    for (const line of one?.text ?? []) for (const h of textHits(line.s, compiled, { read: true })) {
      const key = `${h.level} ${h.kind}: ${h.word}`;
      if (!found.has(key)) found.set(key, `${h.level} ${h.kind === 'brands' ? 'another company\'s brand' : h.kind}: "${h.word}" in "${line.s.slice(0, 60)}"${when}`);
    }
    if (one?.faces?.length) {
      const strangers = await strangerFaces(file, one.faces.length, project, deps);
      if (strangers > faces) { faces = strangers; facesAt = when; }
    }
  }
  const out = [...found.values()];
  /* 总负责 11-14: a picture Vision still could not read (read three times) is said: its words and faces were not checked */
  const unread = pictures.filter(({ file }) => !seen.get(file) || seen.get(file)?.error);
  if (unread.length) out.push(`~ ${unread.length} picture(s) Vision could not read, though read three times${unread[0].at != null ? ` (at ${unread.slice(0, 4).map((p) => `${p.at}s`).join(', ')})` : ''}: their words and faces were not checked — not "none there"`);
  if (faces) out.push(`~ ${faces} face(s)${facesAt ?? ''}: blur anyone who did not agree (adu-motion audit --mosaic <picture>)`);
  return { found: out, read };
}

/** How many of a picture's faces are not the project's owner (see checkPictures). @param {string} file @param {number} count @param {string | null} project @param {any} deps */
async function strangerFaces(file, count, project, deps) {
  if (!project) return count;
  const { existsSync } = await import('node:fs');
  const { join } = await import('node:path');
  if (!existsSync(join(project, 'composition.html')) && !deps.owner) return count;
  try {
    const { OWN_FACE } = await import('../src/adudir-mosaic.mjs');
    const vision = await import('../src/adudir-vision.mjs');
    const owner = await (deps.owner ?? (async (root) => (await import('../src/adudir-audit.mjs')).ownerFaces(root, join(root, '.adudir-motion', 'cache', 'audit'))))(project);
    if (!owner.prints.length) return count;
    const distance = deps.distance ?? vision.printDistance;
    const size = deps.closely ? 1 : await pictureAspect(file);
    const close = (await (deps.closely ?? vision.readFacesClosely)([{ file, aspect: size }], { prints: true })).get(file);
    if (!close || close.error) return count;
    const others = close.faces.filter((f) => !(f.print && Math.min(...owner.prints.map((p) => distance(f.print, p))) < OWN_FACE));
    /* a face the close look missed (or the plain read found alone) is not the owner's: never fewer than were found unmatched */
    return close.faces.length >= count ? others.length : others.length + (count - close.faces.length);
  } catch { return count; }
}

/** height / width of a picture. @param {string} file */
async function pictureAspect(file) {
  const { execFile } = await import('node:child_process');
  return new Promise((ok) => execFile('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', file],
    (e, so) => { const [w, h] = String(so).trim().split(',').map(Number); ok(!e && w > 0 && h > 0 ? h / w : 1); }));
}

/**
 * `adu-motion app shot … --record <s> [--fps <n>]` (c5 11-09, a4's shots of the app at work): what the app's window
 * shows for that long (its own contents, the work done meanwhile seen), as an mp4 in <project>/shots/ or at --out,
 * then checked a frame a second against the rules, as a picture is.
 */
async function recordCommand({ state, project, at, clip, preview, inspect, panel, out, record, fps, scrub, play, captions = true, run }) {
  const { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, unlinkSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { basename, dirname, join, resolve } = await import('node:path');
  process.stderr.write(`  recording ${record} s of the ADu Director window${preview ? ' (the program picture)' : ''}${scrub ? `, the playhead going ${scrub[0]}–${scrub[1]} s frame by frame (it may take longer than ${record} s)` : play ? ', the film playing' : ': do what is to be seen now'}…\n`);
  /** @type {any} */
  let made;
  try {
    made = await call(state.run, 'app/shot', { method: 'POST', ms: 120_000 + record * 1000 + 150_000 + (scrub ? record * (fps ?? 30) * 3600 : 0),
      json: { ...(project ? { project } : {}), ...(at != null ? { at } : {}), ...(clip ? { clip } : {}), ...(preview ? { preview: true } : {}), ...(inspect ? { inspect } : {}), ...(panel ? { panel } : {}), record, ...(fps ? { fps } : {}), ...(scrub ? { scrub } : {}), ...(play ? { play: true } : {}), ...(captions === false ? { captions: false } : {}) } });
  } catch (e) { return { code: 1, lines: [`no recording: ${/** @type {Error} */ (e).message}`] }; }
  if (typeof made?.file !== 'string') return { code: 1, lines: ['no recording: the app sent none'] };
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const file = out ? resolve(out) : join(project ?? process.cwd(), 'shots', `${project ? basename(project) : 'adudir'}-record-${stamp}${made.preview ? '-picture' : ''}.mp4`);
  mkdirSync(dirname(file), { recursive: true });
  /* the app's temp folder to here (another disk, maybe): copied, then let go */
  copyFileSync(made.file, file);
  try { unlinkSync(made.file); } catch { /* the app's temp folder: cleared in time */ }
  /* 23 11-14: the editor switched to another project mid-recording: stopped there, what was recorded kept */
  if (made.stoppedBecause === 'project-switched') made.seconds = made.stoppedAt;
  const lines = [`→ ${file}  ${made.width}×${made.height} · ${made.seconds} s at ${made.fps} fps (${made.frames} frames${made.late ? `, ${made.late} repeated where the window fell behind` : ''}${made.unsettled ? `, ${made.unsettled} taken before the preview finished drawing` : ''})${made.preview ? ' · the program picture alone' : ' · the window'}`];
  if (made.stoppedBecause === 'project-switched') lines.push(`~ 窗口换了工程，录到 ${made.stoppedAt} s 停下（已录的部分保留在上面这个文件里）`);
  /* a frame a second, checked as a picture is */
  const dir = mkdtempSync(join(tmpdir(), 'adudir-record-check-'));
  try {
    const { ffmpeg } = await import('../src/shared.mjs');
    await ffmpeg(['-i', file, '-vf', 'fps=1', '-q:v', '3', join(dir, '%04d.jpg')], { timeoutMs: 120_000, what: 'taking a frame a second' }).done;
    const pictures = readdirSync(dir).filter((f) => f.endsWith('.jpg')).sort().map((f, i) => ({ file: join(dir, f), at: i }));
    const checked = await checkPictures(pictures, project);
    if (!checked) return { code: 0, lines: [...lines, '~ not checked for other companies\' tools: that needs macOS (Vision)'] };
    const said = `${pictures.length} frame(s), one a second`;
    if (checked.found.some((f) => f.startsWith('!'))) return { code: 1, lines: [...lines, ...checked.found, `✗ the recording shows what may not show (${said})${made.preview ? '' : `; the program picture alone has none of the app around it: ${run} app shot ${project ?? ''} --record ${record} --preview`.replace(/\s+--/, ' --')}`] };
    return { code: 0, lines: [...lines, ...checked.found, `✓ checked ${said}: no other company's tool, address or word the rules forbid (Vision read ${checked.read} line(s))`] };
  } catch (e) {
    return { code: 1, lines: [...lines, `✗ not checked: ${/** @type {Error} */ (e).message}`] };
  } finally { removeTree(dir); }
}
