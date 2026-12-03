// @ts-check
import { readNativeVersionReference } from './adudir-version-reference.mjs';
import { elementFrameTarget } from '../../src/adudir-element-frame.mjs';
/**
 * The engine's Studio server (ADu Director Motion): one process for the whole editor. Two origins, so a web page can never reach the editor:
 *
 *   http://127.0.0.1:<port>      the editor's pages and its API. The API needs the launch key: as a cookie, set by
 *                                any page's address with ?key=… (/open?key=… too), or as `x-studio-key` (the CLI).
 *                                The key stays in the pages' address, so a copied address opens Studio anywhere on
 *                                this machine (another browser, an agent's preview). Writes from a browser must come
 *                                from this origin.
 *   http://localhost:<port + 1>  the film itself: project files, read only, for the preview (see pages.mjs).
 *
 * Both answer only requests addressed to 127.0.0.1, localhost or [::1] at their own port (ownHost): another site
 * whose name is pointed at this machine (DNS rebinding) gets nothing, not even /api/health.
 */
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { createServer } from 'node:http';
import { mkdir, readFile, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { EditError, editProjectFilm, readProjectFilm, waitForFilmEdits, withFilmWriter } from './film.mjs';
// ADuDir: read declared source controls through the authenticated engine; no filesystem bridge in the renderer.
import { readSourceControls } from './adudir-source-text.mjs';
import { readDOMTimingControls } from './adudir-dom-timing.mjs';
import { namesItsShots } from './adudir-prepared-page.mjs';
import { FileError, bringIn, collect, extractAudio, freezeFrame, importFile, inside, listFiles, makeFolder, moveCheck, moveFile, readable, relink, reverseVideo, trashFile, voiceEffect } from './files.mjs';
import { listProjectMedia } from './adudir-project-media.mjs';
import { replacementInfo } from './adudir-media-replacement.mjs';
import { bringAsTemplate, midFrame } from './adudir-template-materials.mjs';
import { withMediaDomain, settleMediaDomain, MediaWorkAborted, isMediaAbort, runMediaWork } from './adudir-media-tools.mjs';
import { ExportError, createExports, draftApps, exportCapabilities, exportsRoot, projectSizes } from './exports.mjs';
// ADuDir: only the native host opts into bounded, private export snapshots.
import { createExportSnapshots } from './adudir-export-snapshots.mjs';
import { MediaError, frame, loudness, poster, probe, shots, voiced, waveform } from './derived.mjs';
import { HistoryError, checkout, commitChanges, deleteBranch, discardChanges, historyFiles, log, mergeBranch, renameBranch, restoreCommit, status as historyStatus } from './history.mjs';
import {renderVersionFrames} from './adudir-version-frames.mjs';
import {createNativeRestores} from './adudir-native-restore.mjs';
import {importPortableHistory,exportPortableHistory,quickVersionList,hasLocalHistory,prunedVersions,KEEP_AUTO} from './adudir-history-portable.mjs'; // ADuDir: native named versions survive .motion save without Git configuration.
import { ownHost, startPages } from './pages.mjs';
import { HttpError, cookie, json, readJson } from './http.mjs';
import { BETA_REFUSAL, betaAllowedFor } from '../../src/adudir-beta.mjs';
import { acceptWebSocket } from './websocket.mjs';
import {
  ProjectError, createFolder, createProject, deleteFolder, deleteProject, libraryRoot, listFolders, listProjects, locateProject, markOpened,
  moveProjectToFolder, openProject, projectById, renameFolder, renameProject, studioHome, studioKey, TOOL_DIR,
} from './projects.mjs';
import { FetchError, createFetches } from './fetch-repo.mjs';
import { BrowseError, browseFolder, browsePlaces } from './browse.mjs';
import { listExamples } from './examples.mjs';
import { pickFiles, pickFolder } from './folder-picker.mjs';
import { readPrefs, writePrefs } from './prefs.mjs';
import { clearProxyStore, ensureProxies, proxyStoreUsage } from './proxies.mjs';
import { ensureFilm, ensurePreviews, knownLate, pausePreviews } from './preview-cache.mjs';
import { ensureClosedCopies } from './closed-copies.mjs';
import { hostUpdateInfo, olderThanThis } from '../client.mjs';
import { writeAtomic } from './atomic.mjs';
import { loadedCode } from '../../src/adudir-code-identity.mjs';
import { createWatchers } from './watch.mjs';
import { installedFonts } from './fonts.mjs';
import { projectFonts, resolveIn } from './project-fonts.mjs';
import { FILM_PAGE, PageFrameError, closePageFrames, filmPoster, pageFacts, pageFrame, pageParams, warmFilmPoster } from './pageframes.mjs';
import { FILM_FILE, clipKind, isPage } from '../../src/film-doc.mjs';
import { ProjectFormatError } from '../../src/project-format.mjs';
import { captionRoutes } from './captions.mjs';
import { projectSettingsRoute } from './project-settings.mjs';
import { voiceScriptRoute } from './adudir-voice-script-route.mjs';
import { markersRoute } from './markers.mjs';
import { duckRoute } from './adudir-duck-route.mjs';
import { cuesRoute } from './adudir-cues-route.mjs';
import { transitionPageRoutes } from './transition-pages.mjs';
import { createAsks, getRoute, subtitleTranscriber, subtitleTranslator } from './get.mjs';
import { watchAssistantProjects } from './adudir-assistant-watch.mjs';

/** @typedef {import('./http.mjs').Req} Req @typedef {import('./http.mjs').Res} Res */

/* the session cookie's name carries the port: cookies are per host, not per port, so two Studios on 127.0.0.1 (an
   installed one and a checkout, say) would otherwise sign each other's pages out */
const cookieName = (/** @type {number} */ port) => `adudir_motion_studio_${port}`;
/* and its twin for a page shown inside another site's frame (an agent's preview pane): a SameSite=Strict cookie is
   neither kept nor sent there, so Studio would say "open it from the address…" however it was opened. This one is
   Partitioned (CHIPS): kept for that frame's top-level site only, so a page elsewhere never has it unless it framed the
   address with the key itself; and a write still has to come from the editor's own origin (authorize) */
const framedCookieName = (/** @type {number} */ port) => `${cookieName(port)}_framed`;
/** How long `/open` waits, after a restart, for the pages of the Studio before to come back (they retry every second). */
const PAGES_BACK_MS = 3000;
/** ADuDir 11-15: a project's paid routes and what they are called when the person quits while one runs */
const PAID_PROJECT_ROUTES = /** @type {Record<string, string>} */ ({ 'subtitles/transcribe': '识别字幕', 'subtitles/translate': '翻译字幕', 'voice-script/speak': '生成配音' });

/**
 * Start Studio. `port` 0 picks a free one. `advertise`:
 * write where it listens to ~/.adudir-motion/run.json (removed on close), which is how the CLI finds this machine's Studio,
 * and open with the machine's key (see studioKey); otherwise the key is new each launch.
 * `onQuit`: what `POST /api/quit` does (by default, close); `stays`: it does nothing and says so (an app's Studio,
 * which its window needs). (11-09: there is no editor page to serve: the desktop app is the editor.) `working`: the folders an app's agent
 * is working in right now (an app with a chat), which cannot be deleted meanwhile. Resolves once both servers listen.
 * `host` (ADuDir, EP41 R7): the app this Studio runs inside (the desktop editor): its name is in /api/health, so the CLI
 * says which one it reached, and `adu-motion open <folder>` is shown in the app (`host.open`), not in a browser.
 * @param {{ port?: number, key?: string, openBrowser?: (url: string) => void, advertise?: boolean, onQuit?: () => void, stays?: boolean, working?: () => string[], authorizeCommit?:(proof:{token:string,root:string,base:string,opsSha256:string})=>Promise<void>, host?: { name: string, open?: (project: { id: string, name: string, path: string }, opts?: { keep?: boolean }) => void, working?: (project: { id: string, name: string, path: string }) => void, request?: (op: string, payload?: unknown, timeoutMs?: number) => Promise<unknown> }, idleQuitMs?: number }} [options]
 */
export async function startStudio({ port = 4747, key, openBrowser = systemBrowser, advertise = false, onQuit, stays = false, working = () => [], authorizeCommit, host, idleQuitMs = 0 } = {}) {
  /** @type {ReturnType<typeof watchAssistantProjects> | null} */
  let assistantWatch = null;
  /* EP41: the code this Studio starts from, taken now (its modules load once: later changes need a restart) */
  loadedCode();
  // ADuDir: background derived work keeps this server lifetime, not another Studio's lifetime.
  const mediaLifetime = new AbortController();
  let COOKIE = cookieName(port);
  let FRAMED = framedCookieName(port);
  /** The key from either session cookie. */
  const cookieKey = (/** @type {Req} */ req) => (sameKey(cookie(req, COOKIE)) ? cookie(req, COOKIE) : cookie(req, FRAMED));
  key ??= advertise ? studioKey() : randomBytes(24).toString('hex');
  const watchers = createWatchers();
  /* ADuDir EP41 (a4 report P0 ②): media coming in checked against the rules of what may show (src/adudir-audit.mjs
     intakeCheck), one project at a time, never waited for; what it finds goes to the pages showing the project */
  const intakeQueues = new Map();
  const intake = (/** @type {string} */ root, /** @type {unknown[]} */ paths) => {
    const rels = /** @type {string[]} */ (paths.filter((p) => typeof p === 'string' && p));
    if (!rels.length) return;
    const run = () => import('../../src/adudir-audit.mjs').then(async (m) => {
      if (!m.intakeOn()) return;
      const { findings } = await m.intakeCheck(root, rels);
      if (findings.length) watchers.emit(root, { type: 'intake-audit', paths: rels, findings });
    }).catch(() => {});
    const next = (intakeQueues.get(root) ?? Promise.resolve()).then(run);
    intakeQueues.set(root, next);
    void next.finally(() => { if (intakeQueues.get(root) === next) intakeQueues.delete(root); });
  };
  /** questions about spending for the person, in the pages showing a project (see get.mjs) */
  const asks = createAsks({ emit: (root, event) => watchers.emit(root, event), roots: watchers.roots });
  /** the editor pages open right now, and whether each is in sight: `/open` switches them to a project */
  /** @type {Map<(event: unknown) => void, { visible: boolean }>} */
  const editorPages = new Map();
  /** a page connected: what `/open` waits on after a restart, while the pages of the Studio before come back */
  let pageCame = () => {};
  /** media being made for an agent's `adu-motion get` right now (it would be lost, and paid for, if Studio stopped) */
  let making = 0;
  /** ADuDir 11-15 (用户：「导出等重要操作提醒用户，其它直接关闭」): the paid media being made now, by what and for which
   *  project, reported with the exports (exports-activity) so the app says them when the person quits */
  const makingNow = new Map();
  let makingSeq = 0;
  /** @template T @param {string} label @param {string} name @param {() => Promise<T>} run @returns {Promise<T>} */
  const madeWhile = async (label, name, run) => {
    const id = `m${Date.now().toString(36)}-${++makingSeq}`;
    makingNow.set(id, { id, label, name });
    making += 1;
    try { return await run(); } finally { making -= 1; makingNow.delete(id); }
  };
  /** ADuDir (EP41): when Studio was last asked anything, or last had a page, an export or media being made */
  let lastUsed = Date.now();
  /** whether an app's agent is working in the project at `path` now */
  const agentIn = (/** @type {string} */ path) => working().some((folder) => resolve(folder) === resolve(path));
  /** how many editor pages have connected since Studio started: whether one opened an address `/open` gave out */
  let pagesConnected = 0;
  /** @type {(event: unknown) => void} */
  const toPages = (event) => { for (const send of editorPages.keys()) send(event); };
  let origin = '';
  let filmOrigin = '';

  /** where each project's exports report their progress: the pages watching it */
  const exportRoots = new Map();
  // ADuDir: libraryRoot is a function; the embedded host always supplies its private ADUDIR_MOTION_HOME.
  const nativeRestores=createNativeRestores({cacheDir:join(process.env.ADUDIR_MOTION_HOME??libraryRoot(),'version-restores')});
  const exportSnapshots = process.env.ADUDIR_EXPORT_SNAPSHOTS === '1' ? createExportSnapshots({ cacheDir: join(process.env.ADUDIR_MOTION_HOME ?? libraryRoot(), 'export-snapshots') }) : null;
  const exports = createExports({ snapshots: exportSnapshots, onChange: (job) => { const root = exportRoots.get(job.project); if (root) watchers.emit(root, { type: 'export', job }); } });
  /** films fetched from GitHub into the library (fetch-repo.mjs), each opened as a project when it lands */
  const fetches = createFetches({ library: libraryRoot, open: (folder) => openProject(folder) });

  const sameKey = (/** @type {string | null | undefined} */ given) => typeof given === 'string' && given.length === key.length
    && timingSafeEqual(Buffer.from(given), Buffer.from(key));

  /** The caller holds the key; a browser write must also come from the editor's own origin. */
  function authorize(/** @type {Req} */ req) {
    if (sameKey(/** @type {string | undefined} */ (req.headers['x-studio-key']))) return;
    if (!sameKey(cookieKey(req))) throw new HttpError(401, 'open Studio from the address `adu-motion open` prints');
    if (req.method !== 'GET' && req.method !== 'HEAD' && req.headers.origin !== origin) throw new HttpError(403, 'not from Studio');
  }

  /*
   * The editor pages' streams of events, over WebSockets (websocket.mjs): `/api/events`, what the CLI's `open` sends
   * (and how many pages are open), and `/api/projects/:id/events`, a project's changes and the questions for the
   * person. Each returns how it stops.
   */
  /** @param {(event: unknown) => void} send @param {{ visible: boolean }} page */
  const editorStream = (send, page) => {
    editorPages.set(send, page);
    pagesConnected += 1;
    pageCame();
    return () => { editorPages.delete(send); };
  };
  /** @param {{ path: string }} project @param {(event: any) => void} send */
  const projectStream = (project, send) => {
    const stop = watchers.subscribe(project.path, send);
    for (const ask of asks.pending(project.path)) send(ask);
    return stop;
  };

  /** @param {Req} req @param {Res} res */
  async function route(req, res) {
    const url = new URL(req.url ?? '/', origin);
    const path = url.pathname;

    /* which Studio this is: the CLI replaces an older one, and finds its own home's when run.json is gone. Asked
       without the key, so it says nothing of the machine: its home only as a digest (homeTag), no process id */
    /* EP41: `code`, the commit and code this process started from, so `adu-motion status` tells one behind the files */
    if (path === '/api/health') return json(res, 200, { product: 'adudir-motion-studio', version: VERSION, home: homeTag(), filmOrigin, code: loadedCode(), ...(host ? { host: host.name } : {}) });
    /* 11-09 (用户：不用网页版): the engine serves no editor page (no /open, no editor files): projects open in the ADu
       Director desktop app, which talks to the API with the key; a browser that comes here is told so */
    if (!path.startsWith('/api/')) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' });
      return res.end('ADu Director has no web version: open the project in the ADu Director desktop app.');
    }

    authorize(req);
    const parts = path.slice('/api/'.length).split('/').map(decodeURIComponent);

    /* stop: another app is taking over this machine's Studio, or `adu-motion open` starts it afresh (`whenIdle`: not
       while an export runs or media is made — it would be lost). `pages`: how many were open, to come back */
    /* ADuDir: the desktop app's view of every export (keep awake, finished notices, restart gate) */
    if (parts[0] === 'exports-activity' && parts.length === 1 && req.method === 'GET') return json(res, 200, { ...exports.activity(), making: [...makingNow.values()] });

    if (parts[0] === 'quit' && parts.length === 1 && req.method === 'POST') {
      const { whenIdle = false } = /** @type {{ whenIdle?: boolean }} */ ((await readJson(req).catch(() => null)) ?? {});
      if (whenIdle && exports.busy()) return json(res, 409, { error: 'an export is running' });
      if (whenIdle && making) return json(res, 409, { error: 'media is being made' });
      /* not busy, but kept (423, not 409: the app asks its own Studio whether it is busy this way) */
      if (stays) return json(res, 423, { error: 'it is the ADu Director app\'s, which keeps it' });
      json(res, 200, { pages: editorPages.size });
      setImmediate(() => (onQuit ?? (() => { void studio.close(); }))());
      return;
    }
    /* EP41 F19 (用户 11-08: 第三方助手开发时，桌面版的时间线也应该更新): an assistant's look / lint / render in a
       project tells the desktop app it is working there. The app opens it when the person has no project open, and
       when they have another one open only says so (F13: their own work is never taken off the screen). A Studio not
       in the app has no one to tell. */
    if (parts[0] === 'working' && req.method === 'POST') {
      const { path: folder } = /** @type {{ path?: string }} */ (await readJson(req));
      if (typeof folder !== 'string' || !isAbsolute(folder)) throw new HttpError(400, 'the project folder\'s full path, please');
      if (!existsSync(join(folder, FILM_FILE))) throw new HttpError(404, 'not a project: no composition.html there');
      if (!host?.working) return json(res, 200, { project: null, host: null });
      const project = await openProject(folder);
      /* worked in by an assistant: from now on its writes alone tell the app too (adudir-assistant-watch.mjs) */
      try { mkdirSync(join(folder, '.adudir-motion'), { recursive: true }); writeFileSync(join(folder, '.adudir-motion', 'opened'), ''); } catch { /* a folder it cannot write in is still shown */ }
      host.working(project);
      void assistantWatch?.refresh().catch(() => {});
      return json(res, 200, { project, host: host.name });
    }
    /* `adu-motion open [folder]`: open it (no folder: the project opened last, else the Projects window) and show it.
       Every Studio page open already switches to it; when one is in sight (not a tab behind others, a window
       minimized, an agent's hidden browser), nothing more opens: one window is enough. Else in a browser: the
       agent's own when it opens the address within `fallback` seconds, else the person's (`now`: at once, for a
       person at a terminal, who has no other). `pages`: how many the Studio before this one had, waited for up to a
       few seconds while they come back (Studio was just started afresh) */
    if (parts[0] === 'open' && req.method === 'POST') {
      const { path: folder, fallback = 15, now = false, pages: before = 0, keep = false } = /** @type {{ path?: string, fallback?: number, now?: boolean, pages?: number, keep?: boolean }} */ (await readJson(req));
      if (folder != null && (typeof folder !== 'string' || !folder)) throw new HttpError(400, 'which folder?');
      /* a relative path would be read from Studio's own folder, not the caller's */
      if (folder != null && !isAbsolute(folder)) throw new HttpError(400, 'the folder\'s full path, please');
      /* the last one still there as a project: a folder whose composition.html was taken away is not made one again */
      const last = folder == null ? (await listProjects()).find((p) => !p.missing && existsSync(join(p.path, FILM_FILE))) : null;
      const project = folder != null ? await openProject(folder) : last ? await openProject(last.path) : null;
      /* ADuDir (EP41 R7): inside the desktop app the project is shown there, as it is (a folder edited in place), and no
         browser opens: the person watches the app */
      /* 11-09 (c5): with no project to show, the desktop app's engine still answers as the app: never its keyed address
         (an assistant was told to open it in a browser), never a browser */
      if (host?.open) {
        /* 用户 11-13 (66): `adu-motion open --keep` — a project an assistant opens for the person goes into 我的工程 at once */
        if (project) host.open(project, keep === true ? { keep: true } : undefined);
        return json(res, 200, { project: project ?? null, url: null, pages: 0, host: host.name });
      }
      /* 11-09 (用户：不用网页版): a Studio outside the desktop app shows nothing in a browser any more */
      throw new HttpError(409, 'open the project in the ADu Director desktop app: there is no web version');
    }

    /* 总负责 11-13: `adu-motion open --eval <file.motion>`: asked of the desktop app, which opens it only in an evaluation
       instance (a development build with ADUDIR_PURPOSE=eval) */
    if (parts[0] === 'open-eval' && parts.length === 1 && req.method === 'POST') {
      if (!host?.request) throw new HttpError(404, 'this Studio is not running inside the ADu Director app');
      const { file } = /** @type {{ file?: unknown }} */ (await readJson(req));
      if (typeof file !== 'string' || !isAbsolute(file)) throw new HttpError(400, 'the .motion file\'s full path, please');
      return json(res, 200, await host.request('eval-open-motion', { file }));
    }
    /* EP41 (F6): the desktop app this engine runs in: its own code, the projects with unsaved changes, whether a
       restart can go ahead now (`adu-motion status`); and a restart that loses nothing (`adu-motion app restart`):
       the app saves, or keeps a recovery copy of, every unsaved project first, and opens them again once it is back */
    if (parts[0] === 'app' && (parts.length === 1 || (parts.length === 2 && (parts[1] === 'restart' || parts[1] === 'shot')))) {
      if (!host?.request) throw new HttpError(404, 'this Studio is not running inside the ADu Director app');
      if (parts.length === 1 && req.method === 'GET') return json(res, 200, await host.request('status'));
      if (parts[1] === 'restart' && req.method === 'POST') {
        const { mode = null } = /** @type {{ mode?: unknown }} */ ((await readJson(req).catch(() => null)) ?? {});
        if (mode !== null && mode !== 'save-all' && mode !== 'snapshot') throw new HttpError(400, 'mode: save-all, snapshot, or none');
        return json(res, 200, await host.request('restart', { mode }, 120_000));
      }
      /* c5 11-09: a clean picture of the app's own window (adu-motion app shot); the app checks what it is asked */
      if (parts[1] === 'shot' && req.method === 'POST') {
        const body = (await readJson(req).catch(() => null)) ?? {};
        /* a recording (c5 11-09) answers when it has been recorded and encoded */
        const record = typeof body.record === 'number' && Number.isFinite(body.record) ? Math.min(300, Math.max(0, body.record)) : 0;
        /* 内测资格 (总指挥 11-16 Mac 1.3.1): a recording is a film out of the app — a picture stays free */
        /* 总指挥 11-21: or `export` opened to everyone (a recording is a film out of the app) */
        if (record > 0 && !betaAllowedFor(['export'])) throw new HttpError(403, BETA_REFUSAL, { code: 'beta_required' });
        return json(res, 200, await host.request('shot', body, 90_000 + record * 1000 + (record ? 120_000 : 0)));
      }
    }
    /* this Studio's version, and the latest on npm (Settings → General; `?check=1` asks npm now) */
    if (parts[0] === 'version' && parts.length === 1 && req.method === 'GET') {
      const now = url.searchParams.get('check') === '1';
      const { latest, checkedAt } = await hostUpdateInfo({ force: now, waitMs: 4000 });
      return json(res, 200, { version: VERSION, latest, newer: Boolean(latest && olderThanThis(VERSION, latest)), checkedAt, checking: false, source: FROM_SOURCE });
    }
    /* the fonts installed here (what a web page can draw with, in the preview and the export alike) */
    if (parts[0] === 'fonts' && parts.length === 1 && req.method === 'GET') return json(res, 200, { fonts: await installedFonts() });

    /* ADuDir 11-09: no /api/providers (pasted keys and choices were the web version's Settings, which is gone); media
       comes through the MotionGit account linked in the desktop app (providers/index.mjs) */
    /* ── `adu-motion get`: media from a provider, landed in the project; spending is asked here first (see get.mjs) ── */
    if (parts[0] === 'get') {
      /* ADuDir 内测资格 (用户 11-15): paid media is making a video — asked as in the app (src/adudir-beta.mjs) */
      /* 总指挥 11-21: or 阿杜's media opened to everyone — voice-over, a transcript, a picture (ai-voice / ai-local / ai-create;
         which one is in the body, read by getRoute: any of the three open, as the `ai` group) */
      if (req.method === 'POST' && !betaAllowedFor(['ai-voice', 'ai-local', 'ai-create'])) throw new HttpError(403, BETA_REFUSAL, { code: 'beta_required' });
      /* the media itself (POST /api/get); a spending question (get/ask) waits on the person and is not said at quitting */
      if (req.method === 'POST' && parts.length === 1) return await madeWhile('AI 生成素材', '', () => getRoute(req, res, parts.slice(1), asks));
      making += req.method === 'POST' ? 1 : 0;
      try { return await getRoute(req, res, parts.slice(1), asks); } finally { making -= req.method === 'POST' ? 1 : 0; }
    }

    /* the system's folder dialog, opened here for a page in a browser (folder-picker.mjs): { path } (null: cancelled);
       501 when this system has none Studio can open */
    if (parts[0] === 'pick-folder' && parts.length === 1 && req.method === 'POST') {
      const { title, at } = /** @type {{ title?: unknown, at?: unknown }} */ (await readJson(req).catch(() => ({})) ?? {});
      try {
        const path = await pickFolder({ title: typeof title === 'string' && title.trim() ? title.trim().slice(0, 120) : 'Choose a folder', at: typeof at === 'string' ? at : null });
        return json(res, 200, { path });
      } catch (e) {
        throw new HttpError(501, /** @type {Error} */ (e).message);
      }
    }
    /* ADuDir: the proxies every project shares (proxies.mjs): what the store holds { dir, files, bytes, limit }; emptied */
    if (parts[0] === 'proxy-store' && parts.length === 1 && req.method === 'GET') return json(res, 200, await proxyStoreUsage());
    if (parts[0] === 'proxy-store' && parts[1] === 'clear' && parts.length === 2 && req.method === 'POST') {
      const cleared = await clearProxyStore();
      return json(res, 200, { cleared, ...(await proxyStoreUsage()) });
    }
    /* Studio's own preferences, the same for every project (prefs.mjs) */
    if (parts[0] === 'prefs' && parts.length === 1) {
      if (req.method === 'GET') return json(res, 200, readPrefs());
      if (req.method === 'PATCH') return json(res, 200, writePrefs(await readJson(req)));
    }
    /* the system's file dialog (folder-picker.mjs pickFiles), several at once: { paths } (none: cancelled); 501 when
       this system has none */
    if (parts[0] === 'pick-files' && parts.length === 1 && req.method === 'POST') {
      const { title } = /** @type {{ title?: unknown }} */ (await readJson(req).catch(() => ({})) ?? {});
      try {
        return json(res, 200, { paths: await pickFiles({ title: typeof title === 'string' && title.trim() ? title.trim().slice(0, 120) : 'Choose files', at: null }) });
      } catch (e) {
        throw new HttpError(501, /** @type {Error} */ (e).message);
      }
    }
    /* the web editor's folder browser (browse.mjs): `path`'s folders, only under the home folder, and where to start */
    if (parts[0] === 'browse' && parts.length === 1 && req.method === 'GET') {
      const listing = await browseFolder(url.searchParams.get('path'));
      const places = await browsePlaces({ library: libraryRoot(), recent: (await listProjects()).filter((p) => !p.missing).map((p) => p.path) });
      return json(res, 200, { ...listing, ...places });
    }
    /* the example films (examples.mjs): none when the index cannot be read */
    if (parts[0] === 'examples' && parts.length === 1 && req.method === 'GET') return json(res, 200, { examples: await listExamples() });

    if (parts[0] !== 'projects') throw new HttpError(404, 'no such API');
    if (parts.length === 1) {
      if (req.method === 'GET') return json(res, 200, { projects: (await listProjects()).map((p) => (agentIn(p.path) ? { ...p, working: true } : p)) });
      /* `create` false: only a folder holding a film opens (the editor asks before starting one in a folder) */
      if (req.method === 'POST') {
        const body = /** @type {{ path?: string, name?: string, create?: boolean }} */ (await readJson(req));
        return json(res, 200, { project: body.path ? await openProject(body.path, { create: body.create !== false }) : await createProject(body.name) });
      }
    }
    /* a film from GitHub (fetch-repo.mjs): POST { url } `projects/fetch` starts it → { job }; GET `projects/fetch/:id`
       says how it goes (`project` once it is opened); DELETE stops it */
    if (parts[1] === 'fetch') {
      if (parts.length === 2 && req.method === 'POST') return json(res, 200, { job: fetches.start(/** @type {{ url?: string }} */ (await readJson(req)).url) });
      if (parts.length === 3 && req.method === 'GET') return json(res, 200, { job: fetches.get(parts[2]) });
      if (parts.length === 3 && req.method === 'DELETE') { fetches.cancel(parts[2]); return json(res, 200, {}); }
    }
    /* the Projects list's folders (projects.mjs): GET / POST { name, parentId? } `projects/folders`, PATCH { name } /
       DELETE `projects/folders/:id` (with the folders inside it; answers the ids of the projects that were in them), PUT { folderId }
       `projects/:id/folder` (null: no folder) */
    if (parts[1] === 'folders' && parts.length <= 3) {
      if (parts.length === 2 && req.method === 'GET') return json(res, 200, { folders: await listFolders() });
      if (parts.length === 2 && req.method === 'POST') {
        const { name, parentId } = /** @type {{ name?: string, parentId?: string | null }} */ (await readJson(req));
        return json(res, 200, { folder: await createFolder(name, parentId) });
      }
      if (parts.length === 3 && req.method === 'PATCH') return json(res, 200, { folder: await renameFolder(parts[2], /** @type {{ name?: string }} */ (await readJson(req)).name) });
      if (parts.length === 3 && req.method === 'DELETE') return json(res, 200, { projects: await deleteFolder(parts[2]) });
    }
    if (parts.length === 3 && parts[2] === 'folder' && req.method === 'PUT') {
      const { folderId = null } = /** @type {{ folderId?: string | null }} */ (await readJson(req));
      return json(res, 200, { project: await moveProjectToFolder(parts[1], folderId || null) });
    }
    /* a project whose folder was moved: the folder it is in now (projects.mjs locateProject) */
    if (parts.length === 3 && parts[2] === 'locate' && req.method === 'POST') {
      const { path: folder } = /** @type {{ path?: string }} */ (await readJson(req));
      if (typeof folder !== 'string' || !isAbsolute(folder)) throw new HttpError(400, 'the folder\'s full path, please');
      return json(res, 200, { project: await locateProject(parts[1], folder) });
    }
    const project = await projectById(parts[1]);
    const rest = parts.slice(2).join('/');
    /* a project whose folder is gone (moved, renamed or deleted outside Studio): taking it off the list is all there is */
    if (!existsSync(project.path) && !(!rest && req.method === 'DELETE')) {
      throw new HttpError(410, 'This project’s folder is not there any more: it was moved, renamed or deleted.', { code: 'missing' });
    }
    /* ── subtitles: the film's lines, the person's subtitle style, translation (see captions.mjs) ── */
    /* ADuDir 11-15: recognising and translating subtitles and voicing lines are paid, and said when the person quits */
    const paidRoute = req.method === 'POST' && Object.hasOwn(PAID_PROJECT_ROUTES, rest) ? PAID_PROJECT_ROUTES[rest] : undefined;
    if (paidRoute) {
      if (await madeWhile(paidRoute, project.name, async () => await captionRoutes(req, res, project.path, rest, { translate: subtitleTranslator, transcribe: await subtitleTranscriber() })
        || await voiceScriptRoute(req, res, project.path, rest))) return;
    }
    if (await captionRoutes(req, res, project.path, rest, { translate: subtitleTranslator, transcribe: await subtitleTranscriber() })) return;
    /* ── end subtitles ── */
    /* the editor's settings of the project: its frame rate, its tracks' names (see project-settings.mjs) */
    if (await projectSettingsRoute(req, res, project.path, rest)) return;
    /* ADuDir (EP41): the voice-over script line by line, voiced again where it changed (adudir-voice-script-route.mjs) */
    if (await voiceScriptRoute(req, res, project.path, rest)) return;
    /* its markers (markers.mjs): Studio's own, beside composition.html */
    if (await markersRoute(req, res, project.path, rest)) return;
    /* ADuDir: the preview's music ducking under the voice (data-adudir-duck), worked out as render works it out */
    if (await duckRoute(req, res, project.path, rest)) return;
    /* ADuDir (EP41 P1): the film's cues, for an editor that shows and drags them (cues.json) */
    if (await cuesRoute(req, res, project.path, rest)) return;
    /* the page under a dip to white, kept once (transition-pages.mjs) */
    if (await transitionPageRoutes(req, res, project.path, rest)) return;
    if (!rest) {
      /* `folder`: the project's files on the film's origin, where the preview loads them */
      if (req.method === 'GET') {
        const film = await readProjectFilm(project.path);
        /* opened: its card in the projects list gets a picture before the list first shows it */
        if (film.doc?.tracks.some((t) => t.clips.length)) warmFilmPoster(project.path, pages.folderUrl(project));
        return json(res, 200, { project, folder: pages.folderUrl(project), ...film });
      }
      if (req.method === 'PATCH') {
        const { name } = /** @type {{ name?: string }} */ (await readJson(req));
        const renamed = await renameProject(project.id, String(name ?? ''));
        /* its address stays: the preview open on it keeps loading from the folder by its new name */
        pages.folderUrl(renamed);
        return json(res, 200, { project: renamed });
      }
      /* the project is deleted: its folder goes to the Trash (pages showing it go back to the list) */
      if (req.method === 'DELETE') {
        /* its files are being written, and its chat is mid-turn: stopped first, by the person */
        if (agentIn(project.path)) throw new HttpError(409, 'An agent is running in this project: stop it first, then delete the project.', { code: 'agent-running' });
        await deleteProject(project.id);
        return json(res, 200, {});
      }
    }
    /* an editor page shows it: the person opened it, so it is the one `adu-motion open` alone comes back to */
    if (rest === 'opened' && req.method === 'POST') return json(res, 200, { project: await markOpened(project.id) });
    /* the fonts its pages declare with @font-face, and with `page` (a project path) the families that page can draw with
       and names (project-fonts.mjs): the font menu's "In this project" */
    if (rest === 'fonts' && req.method === 'GET') {
      const page = url.searchParams.get('page');
      return json(res, 200, await projectFonts(project.path, page ? resolveIn('', page) : null));
    }
    /* ── version history: git, every change of it the person's (history.mjs) ──
         GET    history                          → { status, commits }: the branch checked out, the branches, the
                                                   uncommitted changes, the film's files against the folder's, and
                                                   the commits of the branch, newest first
         GET    history/files                    → { held, ignored }: the film's files, and the others (never kept)
         GET    history/poster/:commit           the film's picture when it was committed (404: none was taken)
         POST   history/commit    { message }    commit the uncommitted changes
         POST   history/discard                  put the film back as the last commit holds it
         POST   history/restore   { commit }     the film as a commit holds it, as uncommitted changes
         POST   history/checkout  { branch, create?, from?, carry? }   check out a branch (or make one)
         PATCH  history/branches/:name { name }  rename a branch
         DELETE history/branches/:name[?force=1] delete one
         POST   history/merge     { branch, message, prefer? }          merge a branch into the one checked out
       Every change tells the project's pages ({ type: 'history' }); one that changed the folder, the film too. While
       one runs, they hear how far it is ({ type: 'history-progress', op, phase, done, total }). */
    if (parts[2] === 'native-history' && (parts.length === 3 || parts.length === 4 && ['export','prepare','restore','text','release','frames','reference'].includes(parts[3]))) {
      // W0029: a project opened from a .motion has its versions only in the pack; list them from its header at once
      // (the full import runs behind, outside this request's time limit) instead of importing hundreds of MB first.
      if(parts.length===3&&req.method==='GET'){
        const skip=Number(url.searchParams.get('offset')??0);
        if(!Number.isSafeInteger(skip)||skip<0||skip>1000000000)throw new HttpError(400,'版本页码无效');
        const quick=await quickVersionList(project.path,{skip,head:url.searchParams.get('head'),onImported:()=>watchers.emit(project.path,{type:'history'})});
        if(quick)return json(res,200,quick);
      }
      return runMediaWork(async()=>{
        if(!(parts.length===3&&req.method==='GET'&&hasLocalHistory(project.path)))await importPortableHistory(project.path);
        if(parts[3]==='export'&&req.method==='POST')return withFilmWriter(project.path,async()=>{await exportPortableHistory(project.path);return json(res,200,{ok:true});});
        if(parts.length===4&&req.method==='POST'){
          const body=await readJson(req);let result;
          // 总指挥 11-16: an automatic version past the newest KEEP_AUTO is no longer kept (its own media dropped)
          if(['reference','prepare'].includes(parts[3])&&typeof body.commit==='string'&&(await prunedVersions(project.path)).has(body.commit))throw new HistoryError(`这个自动版本已经清理（自动版本只保留最近 ${KEEP_AUTO} 个），不能再对比、恢复或引用`,409,'portable');
          if(parts[3]==='reference')result=await readNativeVersionReference(project.path,body.commit,body);
          else if(parts[3]==='prepare')result=await nativeRestores.prepare(project.path,body.commit,body.base);
          else {
            if(typeof body.token!=='string'||!/^[a-f0-9-]{36}$/.test(body.token))throw new HttpError(400,'恢复记录无效');
            if(parts[3]==='frames')result=await nativeRestores.use(project.path,body.token,(/** @type {{before:string,after:string,token:string}} */ snapshot)=>renderVersionFrames(pages,snapshot,{clip:body.clip,seconds:body.seconds}));
            else if(parts[3]==='text')result=await nativeRestores.text(project.path,body.token,body.path);
            else if(parts[3]==='release'){await nativeRestores.release(project.path,body.token);result={ok:true};}
            else {result=await nativeRestores.apply(project.path,body.token,body.direction??'restore');watchers.emit(project.path,{type:'film',rev:(await readProjectFilm(project.path)).rev});watchers.emit(project.path,{type:'history'});}
          }
          return json(res,200,result);
        }
        if(parts.length!==3)throw new HttpError(405,'unsupported history action');
        if(req.method==='GET')return withFilmWriter(project.path,async()=>{
          const skip=Number(url.searchParams.get('offset')??0),head=url.searchParams.get('head');
          if(!Number.isSafeInteger(skip)||skip<0||skip>1000000000)throw new HttpError(400,'版本页码无效');
          const state=await historyStatus(project.path);if(skip&&head!==state.head)throw new HttpError(409,'版本列表已更新，请刷新');
          // automatic versions no longer kept are not listed (pages count the history's own commits, so they stay stable)
          const rows=state.head?await log(project.path,{ref:state.head,limit:41,skip}):[],hidden=await prunedVersions(project.path);
          return json(res,200,{status:state,commits:rows.slice(0,40).filter(row=>!hidden.has(row.commit)),next:rows.length>40?skip+40:null});
        });
        if(req.method==='POST')return withFilmWriter(project.path,async()=>{
          const body=await readJson(req),message=typeof body.message==='string'?body.message.trim():'';
          if(!message||message.length>120||/[\x00-\x1f\x7f]/.test(message))throw new HttpError(400,'请输入1–120字版本名称');
          const current=await readProjectFilm(project.path);if(typeof body.base!=='string'||body.base!==current.rev)throw new HttpError(409,'时间线已有新修改，请刷新后记录版本');
          let commit=null;try{commit=await commitChanges(project.path,message);}catch(error){if(!(error instanceof HistoryError)||error.code!=='nothing')throw error;}
          try{await exportPortableHistory(project.path);}catch(error){throw new HistoryError(`记录仍保留在本机，但版本归档未完成；请修复后重试：${error instanceof Error?error.message:String(error)}`,409,'portable');}watchers.emit(project.path,{type:'history'});
          return json(res,200,{commit,unchanged:commit===null});
        });
        throw new HttpError(405,'unsupported history action');
      // Windows 11-16: reading the list is the person waiting on the 「版本记录」 dialog, not background work queued behind an agent's job
      },{timeout:120000,priority:req.method==='GET'?'interactive':'media'});
    }
    if (parts[2] === 'history') return withFilmWriter(project.path,async()=>{
      const history = parts.slice(3);
      const changed = () => watchers.emit(project.path, { type: 'history' });
      /** @param {string} op */
      const onProgress = (op) => (/** @type {{ phase: string, done: number, total: number }} */ p) => watchers.emit(project.path, { type: 'history-progress', op, ...p });
      if (!history.length && req.method === 'GET') {
        const [state, commits] = await Promise.all([historyStatus(project.path, { onProgress: onProgress('load') }), log(project.path)]);
        return json(res, 200, { status: state, commits });
      }
      if (history[0] === 'files' && history.length === 1 && req.method === 'GET') return json(res, 200, await historyFiles(project.path));
      if (history[0] === 'poster' && history.length === 2 && req.method === 'GET') {
        if (!/^[0-9a-f]{40}$/.test(history[1])) throw new HttpError(400, 'which commit?');
        const jpeg = await readFile(join(project.path, TOOL_DIR, 'cache', 'commits', `${history[1]}.jpg`)).catch(() => null);
        if (!jpeg) throw new HttpError(404, 'no picture of that commit');
        res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=31536000, immutable', 'content-length': jpeg.length });
        return res.end(jpeg);
      }
      if (history[0] === 'commit' && req.method === 'POST') {
        const { message } = /** @type {{ message?: string }} */ (await readJson(req));
        const sha = await commitChanges(project.path, String(message ?? ''), { onProgress: onProgress('commit') });
        changed();
        /* the film's picture as it was committed, for the commit's card: drawn after the answer (it takes a moment) */
        void pageFrame(project.path, pages.folderUrl(project), FILM_PAGE, -1, 480)
          .then(async (jpeg) => {
            const dir = join(project.path, TOOL_DIR, 'cache', 'commits');
            await mkdir(dir, { recursive: true });
            await writeAtomic(join(dir, `${sha}.jpg`), jpeg);
          })
          .then(changed, () => {});
        return json(res, 200, { commit: sha });
      }
      if (history[0] === 'discard' && req.method === 'POST') {
        await discardChanges(project.path, { onProgress: onProgress('discard') });
        changed();
        return json(res, 200, await readProjectFilm(project.path));
      }
      if (history[0] === 'restore' && req.method === 'POST') {
        const { commit: target } = /** @type {{ commit?: string }} */ (await readJson(req));
        const { missing } = await restoreCommit(project.path, String(target ?? ''), { onProgress: onProgress('restore') });
        changed();
        /* `missing`: media of that version history no longer has (left as it is in the folder) */
        return json(res, 200, { missing, ...(await readProjectFilm(project.path)) });
      }
      if (history[0] === 'checkout' && req.method === 'POST') {
        const { branch, create, from, carry } = /** @type {{ branch?: string, create?: boolean, from?: string, carry?: 'leave' | 'bring' }} */ (await readJson(req));
        const back = await checkout(project.path, { target: String(branch ?? ''), create: create === true, ...(from ? { from: String(from) } : {}), carry: carry === 'bring' ? 'bring' : 'leave', onProgress: onProgress('checkout') });
        changed();
        /* `parkedBack` false: the changes left on that branch collide with it now and stay put away */
        return json(res, 200, { parkedBack: back, ...(await readProjectFilm(project.path)) });
      }
      if (history[0] === 'branches' && history.length === 2) {
        if (req.method === 'PATCH') {
          const { name } = /** @type {{ name?: string }} */ (await readJson(req));
          const renamed = await renameBranch(project.path, history[1], String(name ?? ''));
          changed();
          return json(res, 200, { name: renamed });
        }
        if (req.method === 'DELETE') {
          await deleteBranch(project.path, history[1], { force: url.searchParams.get('force') === '1' });
          changed();
          return json(res, 200, {});
        }
      }
      if (history[0] === 'merge' && req.method === 'POST') {
        const { branch, message, prefer } = /** @type {{ branch?: string, message?: string, prefer?: string }} */ (await readJson(req));
        const merged = await mergeBranch(project.path, { branch: String(branch ?? ''), message: String(message ?? ''), ...(prefer === 'ours' || prefer === 'theirs' ? { prefer } : {}), onProgress: onProgress('merge') });
        changed();
        return json(res, 200, { merged, ...(await readProjectFilm(project.path)) });
      }
      throw new HttpError(404, 'no such history action');
    });
    /* c5 11-12 P2: a time of a video moved to the middle of the frame showing there (a template's footage in-points) */
    if (rest === 'media-mid-frame' && req.method === 'GET') {
      const rel = url.searchParams.get('path') ?? '', t = Number(url.searchParams.get('t'));
      if (!rel || !Number.isFinite(t) || t < 0) throw new HttpError(400, '请给出视频和时间');
      return json(res, 200, { t: await midFrame(project.path, rel, t) });
    }
    if (rest === 'media-replacement' && req.method === 'POST') {
      const request = new AbortController(), disconnected = () => { if (!res.writableEnded) request.abort(); };
      res.once('close', disconnected);
      try {
        if (res.destroyed) request.abort();
        const { clip, replace } = await readJson(req);
        if (typeof clip !== 'string' || clip.length > 500 || typeof replace !== 'string') throw new HttpError(400, '请选择工程媒体');
        const before = await readProjectFilm(project.path);
        request.signal.throwIfAborted();
        /* c5 11-12 P2: a generator template's project brings the new clip as its media jobs bring footage
           (adudir-template-materials.mjs): conformed when 4K or HDR, else its in-points on frame middles */
        const row = before.value?.tracks.flatMap((track) => track.clips).find((c) => c.id === clip);
        const asTemplate = row ? await bringAsTemplate(project.path, String(row.src ?? ''), replace, /** @type {NonNullable<typeof before.value>} */ (before.value).stage, request.signal) : null;
        request.signal.throwIfAborted();
        const info = await replacementInfo(project.path, before, clip, asTemplate?.replace ?? replace, request.signal);
        if ((await readProjectFilm(project.path)).rev !== before.rev) throw new HttpError(409, '工程正在变化，请重新核对');
        return json(res, 200, asTemplate ? { ...info, material: asTemplate.material } : info);
      } finally { res.off('close', disconnected); }
    }
    // ADuDir EP41 (a4 report P0 ④): the rules of what may show in this project, as audit reads them (adudir-rules.mjs):
    // the editor marks what breaks the layout ones while the person works.
    if (rest === 'rules' && req.method === 'GET') {
      const { readRules } = await import('../../src/adudir-rules.mjs');
      const { rules, from, problems } = /** @type {{ rules: { layout?: unknown }, from: string[], problems: unknown }} */ (readRules(project.path));
      return json(res, 200, { layout: rules.layout ?? null, from: from.map((f) => f.split(/[\\/]/).pop()), problems });
    }
    // ADuDir F15: a page clip's declared parameters (film.params), read off-stage for an assistant: `{ clip, src, decl, problems }`.
    if (rest === 'page-params' && req.method === 'GET') {
      await waitForFilmEdits(project.path);
      const film = (await readProjectFilm(project.path)).value, id = url.searchParams.get('clip');
      if (!film) throw new HttpError(422, '工程的片子读不出来');
      const row = film.tracks.flatMap(track => track.clips).find(clip => clip.id === id);
      const rel = row ? String(row.src).split(/[?#]/)[0] : '';
      if (!row || !/\.html?$/i.test(rel)) throw new HttpError(404, '没有这个代码场景');
      const { params, problems } = await pageParams(project.path, pages.folderUrl(project), rel).catch((e) => {
        throw new HttpError(e instanceof PageFrameError ? 404 : 422, String(e?.message ?? e));
      });
      return json(res, 200, { clip: row.id, src: row.src, decl: params, problems });
    }
    // ADuDir: a page clip's HTML and its rev, for an edit that writes it back whole (pageText: a pasted element).
    if (rest === 'page-source' && req.method === 'GET') {
      await waitForFilmEdits(project.path);
      const film = (await readProjectFilm(project.path)).value, id = url.searchParams.get('clip');
      if (!film) throw new HttpError(422, '工程的片子读不出来');
      const row = film.tracks.flatMap(track => track.clips).find(clip => clip.id === id);
      if (!row || !/\.html?$/i.test(String(row.src).split(/[?#]/)[0])) throw new HttpError(404, '没有这个代码场景');
      const file = inside(project.path, String(row.src).split(/[?#]/)[0]);
      if ((await stat(file)).size > 2 * 1024 * 1024) throw new HttpError(413, '页面文件过大');
      const text = await readFile(file, 'utf8');
      return json(res, 200, { clip: row.id, src: row.src, text, base: createHash('sha256').update(text).digest('hex').slice(0, 16) });
    }
    if (rest === 'source-controls' && req.method === 'GET') {
      await waitForFilmEdits(project.path);
      const film = (await readProjectFilm(project.path)).value, clip = url.searchParams.get('clip');
      let controls;
      /* 教程窗口 11-17 (611): a prepared template page that names its shots (READY.json) is shown by them and by what it
         shows, as every template film is — not by the scenes its author declared in its source (adudir-prepared-page.mjs) */
      if (process.env.ADUDIR_HOST_ORIGINS && await namesItsShots(project.path, film, clip)) controls = null;
      else try { controls = await readSourceControls(project.path, film, clip); }
      catch (error) {
        // Unsupported/inconsistent author syntax never unlocks source writes.
        // The native host can still inventory this page's observed DOM timing;
        // it returns no editable source fields for that fallback.
        if (!process.env.ADUDIR_HOST_ORIGINS) throw error;
      }
      return json(res, 200, { controls: controls ?? (process.env.ADUDIR_HOST_ORIGINS ? await readDOMTimingControls(project.path, pages.folderUrl(project), film, clip) : null) });
    }
    if (rest === 'edit' && req.method === 'POST') {
      // ADuDir: strict undo rejects a value newer than its selective inverse.
      const { base = null, ops, strict = false, document, commitLease } = /** @type {{ base?: string | null, ops?: import('./film.mjs').Op[], strict?: boolean, document?:import('./adudir-film-document.mjs').FilmDocumentRequest,commitLease?:unknown }} */ (await readJson(req));
      if (commitLease !== undefined && (typeof commitLease !== 'string' || !/^[\w-]{1,80}$/.test(commitLease) || !authorizeCommit || strict !== true || typeof base !== 'string')) throw new HttpError(409, '专家采纳授权无效，请重新核对工程');
      try {
        const beforePublish = commitLease === undefined ? undefined : async () => {
          try {
            if (!authorizeCommit) throw new Error('host authorization unavailable');
            await authorizeCommit({ token: /** @type {string} */(commitLease), root: project.path, base: /** @type {string} */(base), opsSha256: createHash('sha256').update(JSON.stringify(ops ?? [])).digest('hex') });
          }
          catch { throw new EditError('工程、账户或采纳回执已改变，未写入本次修改', 'conflict'); }
        };
        return json(res, 200, await editProjectFilm(project.path, base, ops ?? [], { strict: strict === true, ...(document!==undefined?{document}:{}), ...(beforePublish ? {beforePublish} : {}) }));
      } catch (e) {
        if (!(e instanceof EditError)) throw e;
        /* the person's view is out of date or the edit cannot be: send the film as it is now with the reason */
        const now = await readProjectFilm(project.path);
        throw new HttpError(e.kind === 'conflict' ? 409 : 422, e.message, { rev: now.rev, doc: now.doc });
      }
    }
    /* a video's sound, made a file of its own beside it (files.mjs extractAudio) */
    if (rest === 'files/audio' && req.method === 'POST') {
      const { path: from } = /** @type {{ path?: string }} */ (await readJson(req));
      return json(res, 200, { path: await extractAudio(project.path, String(from ?? '')) });
    }
    /* files or folders of this computer copied in (cloned where the disk can) or linked (files.mjs bringIn): the paths
       given (the desktop app knows a dropped file's), else the person's pick in the system's dialog. { landed } */
    if (rest === 'files/bring' && req.method === 'POST') {
      const { into, mode, paths, folder, title } = /** @type {{ into?: unknown, mode?: unknown, paths?: unknown, folder?: unknown, title?: unknown }} */ (await readJson(req));
      const how = mode === 'link' ? 'link' : 'copy';
      const ask = { title: typeof title === 'string' && title.trim() ? title.trim().slice(0, 120) : 'Choose', at: null };
      const picked = Array.isArray(paths) ? paths.map(String)
        : await (folder === true ? pickFolder(ask).then((p) => (p ? [p] : [])) : pickFiles(ask)).catch((e) => { throw new HttpError(501, String(e?.message ?? e)); });
      const landed = await bringIn(project.path, String(into ?? 'assets'), picked, how);
      intake(project.path, Array.isArray(landed) ? landed : []);
      return json(res, 200, { landed });
    }
    /* a link pointed somewhere else (files.mjs relink): the path given, else the person's pick. { path } (null: cancelled) */
    if (rest === 'files/relink' && req.method === 'POST') {
      const { path: rel, to, folder, title } = /** @type {{ path?: unknown, to?: unknown, folder?: unknown, title?: unknown }} */ (await readJson(req));
      const ask = { title: typeof title === 'string' && title.trim() ? title.trim().slice(0, 120) : 'Choose', at: null };
      const where = typeof to === 'string' ? to
        : await (folder === true ? pickFolder(ask) : pickFiles(ask).then((p) => p[0] ?? null)).catch((e) => { throw new HttpError(501, String(e?.message ?? e)); });
      return json(res, 200, { path: where ? await relink(project.path, String(rel ?? ''), where) : null });
    }
    /* the proxies the preview plays heavy footage from (proxies.mjs), asked for when not made yet: each video's state */
    if (rest === 'proxies' && req.method === 'POST') {
      const { proxies } = readPrefs();
      const videos = (await listFiles(project.path)).files.filter((f) => f.kind === 'video').map((f) => f.path);
      if (!proxies.on) {
        // Keep the required HEVC picture on Windows, and the closed-GOP seek copies for other footage.
        const required = process.platform === 'win32' ? await ensureProxies(project.path, videos, proxies.height, { hevcOnly: true }) : {};
        const closed = await ensureClosedCopies(project.path, videos.filter(rel => !Object.hasOwn(required, rel)));
        return json(res, 200, { on: false, height: proxies.height, states: { ...closed, ...required } });
      }
      return json(res, 200, { on: true, height: proxies.height, states: await ensureProxies(project.path, videos, proxies.height) });
    }
    /* ADuDir: renders of the stretches the preview played late (preview-cache.mjs), asked for when not
       made yet: each one's name and state, at the proxies' size (none for a project whose template only runs in the
       desktop app). GET: the stretches known to play late (from an earlier session) and theirs */
    if (rest === 'preview-cache' && (req.method === 'POST' || req.method === 'GET')) {
      const { ranges, fps, film, pause } = /** @type {{ ranges?: unknown, fps?: unknown, film?: any, pause?: unknown }} */ (req.method === 'GET'
        ? { ranges: knownLate(project.path), fps: url.searchParams.get('fps') }
        : await readJson(req));
      const rate = Number(fps);
      const list = Array.isArray(ranges) ? ranges.filter((r) => Array.isArray(r) && r.length === 2 && r.every(Number.isFinite) && r[1] > r[0] && r[0] >= 0).slice(0, 50) : [];
      if (!(rate > 0 && rate <= 240)) throw new HttpError(400, 'fps: a frame rate');
      const { proxies } = readPrefs();
      /* ADuDir (track B): the person did something (played, edited, scrubbed): the project's preview renders stop now */
      if (pause === true) pausePreviews(project.path);
      /* ADuDir (track B): the whole film's render (preview-cache.mjs ensureFilm): `film.start` asks for it (the editor is
         idle); `film.rev` is the film the editor shows */
      const asked = film && typeof film === 'object' ? film : null;
      const whole = asked ? ensureFilm(project.path, { fps: rate, height: proxies.height, proxies,
        at: Number(asked.at) || 0, duration: Number(asked.duration) || 0, start: asked.start === true && pause !== true,
        rev: typeof asked.rev === 'string' ? asked.rev : null }) : null;
      /* the stretches that play late: not while the film's render covers them all */
      const covered = whole?.state === 'ready';
      return json(res, 200, { late: list, ranges: list.length && !covered && pause !== true ? ensurePreviews(project.path, /** @type {[number, number][]} */ (list), rate, proxies.height) : [],
        ...(whole ? { film: whole } : {}) });
    }
    /* what a link leads to copied into the project in its place (files.mjs collect) */
    if (rest === 'files/collect' && req.method === 'POST') {
      const { path: rel } = /** @type {{ path?: unknown }} */ (await readJson(req));
      return json(res, 200, { path: await collect(project.path, String(rel ?? '')) });
    }
    /* a video's frame made a still beside it (files.mjs freezeFrame): the timeline's freeze frame */
    if (rest === 'files/still' && req.method === 'POST') {
      const { path: from, ms } = /** @type {{ path?: string, ms?: number }} */ (await readJson(req));
      return json(res, 200, { path: await freezeFrame(project.path, String(from ?? ''), Number(ms)) });
    }
    /* ADuDir: a part of a video played backwards, beside it (files.mjs reverseVideo): the timeline's 倒放 */
    /* ADuDir: a video's or sound's voice changed, beside it (files.mjs voiceEffect): the clip's 声音效果 */
    if (rest === 'files/voice' && req.method === 'POST') {
      const { path: from, kind } = /** @type {{ path?: string, kind?: string }} */ (await readJson(req));
      return json(res, 200, { path: await voiceEffect(project.path, String(from ?? ''), String(kind ?? '')) });
    }
    if (rest === 'files/reverse' && req.method === 'POST') {
      const { path: from, start, end } = /** @type {{ path?: string, start?: number, end?: number }} */ (await readJson(req));
      return json(res, 200, { path: await reverseVideo(project.path, String(from ?? ''), Number(start), Number(end)) });
    }
    if (rest === 'files') {
      const at = url.searchParams.get('path') ?? '';
      // ADuDir: native template discovery is wider than Studio's writable assets/ browser.
      if (req.method === 'GET') return json(res, 200, await (url.searchParams.get('scope') === 'project' ? listProjectMedia(project.path) : listFiles(project.path)));
      /* the body is the file itself, streamed to disk: an import of any size */
      if (req.method === 'PUT') {
        const { path: landed } = await importFile(project.path, at, req);
        /* a picture, video or sound that cannot be read (a broken or mislabelled file) is kept, and said: it would
           only fail later, as a blank tile or a clip that never plays. Read as the kind its ending says: a picture
           or a video with no picture in it (a size of 0), a sound with no sound */
        const kind = isPage(landed) ? null : clipKind(landed);
        const unreadable = kind
          ? await probe(project.path, landed).then(
            (/** @type {{ width?: number, height?: number, audio?: boolean }} */ facts) => (kind === 'sound'
              ? (facts.audio ? null : 'there is no sound in it')
              : (Number(facts.width) > 0 && Number(facts.height) > 0 ? null : 'there is no picture in it')),
            (e) => (e instanceof MediaError && e.status !== 501 ? e.message : null))
          : null;
        intake(project.path, [landed]);
        return json(res, 200, { path: landed, ...(unreadable ? { unreadable } : {}) });
      }
      if (req.method === 'PATCH') {
        const { from, to, check } = /** @type {{ from?: string, to?: string, check?: boolean }} */ (await readJson(req));
        /* `check`: what the move could not keep true (paths a page makes while it runs), nothing moved */
        if (check === true) return json(res, 200, { unseen: await moveCheck(project.path, String(from ?? ''), String(to ?? '')) });
        return json(res, 200, await moveFile(project.path, String(from ?? ''), String(to ?? '')));
      }
      if (req.method === 'DELETE') {
        await trashFile(project.path, at);
        return json(res, 200, {});
      }
    }
    /* ADuDir (11-10, an assistant checking where the subtitles fall): the film at one second as `adu-motion look` draws
       it, its subtitles burned in as an export burns them (look --subtitles); a PNG */
    if (rest === 'look-frame' && req.method === 'GET') {
      /* `t`: one second; or `from`–`to` with `count`: a contact sheet of that stretch, its sound under it (look a-b) */
      const t = Number(url.searchParams.get('t')), from = Number(url.searchParams.get('from')), to = Number(url.searchParams.get('to')), count = Number(url.searchParams.get('count') ?? 12);
      const sheet = url.searchParams.has('from');
      if (sheet ? !(from >= 0 && to > from && to - from <= 600 && Number.isInteger(count) && count >= 2 && count <= 60) : !(t >= 0 && t <= 86400)) throw new HttpError(400, 't: a film second, or from, to (at most 600 s apart) and count (2–60)');
      await waitForFilmEdits(project.path);
      const { look } = await import('../../src/look.mjs');
      const result = await look([project.path, sheet ? `${from}-${to}` : String(t)], { subtitles: url.searchParams.get('subtitles') === '1', ...(sheet ? { count } : {}) });
      const file = result.files?.[0];
      if (result.ok === false || !file || !existsSync(file)) throw new HttpError(422, (result.lines ?? []).join('\n').slice(0, 600) || 'look drew nothing');
      const picture = await readFile(file);
      res.writeHead(200, { 'content-type': /\.jpe?g$/i.test(file) ? 'image/jpeg' : 'image/png', 'cache-control': 'no-store', 'content-length': picture.length,
        'x-look-lines': encodeURIComponent((result.lines ?? []).filter(line => !line.includes(file)).join('\n').slice(0, 1500)) });
      return res.end(picture);
    }
    /* what Studio works out from a media file: its length and size, a poster, a frame, a waveform (see derived.mjs) */
    if (rest === 'media' && req.method === 'GET') {
      const at = url.searchParams.get('path') ?? '';
      const what = url.searchParams.get('what');
      /* a web page says its own length and size (none: it has no end) */
      if (what === 'probe' && isPage(at)) {
        return json(res, 200, await pageFacts(project.path, pages.folderUrl(project), at).catch((e) => {
          throw new HttpError(e instanceof PageFrameError ? 404 : 422, String(e?.message ?? e));
        }));
      }
      if (what === 'probe') return json(res, 200, await probe(project.path, at));
      if (what === 'wave') return json(res, 200, await waveform(project.path, at));
      /* ADuDir: where a video cuts between shots (its own seconds), for 按镜头切分 */
      if (what === 'shots') return json(res, 200, await shots(project.path, at, Number(url.searchParams.get('threshold') ?? 0.3)));
      /* ADuDir: where its sound has a voice (between silences of 0.15 s or more), for the rough cut to see speech its words miss */
      if (what === 'voiced') return json(res, 200, await voiced(project.path, at));
      /* the loudness of a part of its sound (`from`, `to`: its own seconds): what "Normalize loudness" sets volumes by */
      if (what === 'loudness') {
        const to = url.searchParams.get('to');
        return json(res, 200, await loudness(project.path, at, Number(url.searchParams.get('from') ?? 0), to == null ? undefined : Number(to)));
      }
      /* a web page has no file to cut a frame from: it is drawn, as an export draws it (pageframes.mjs); a page clip's
         frame (`clip`, its id) with the person's changes in it, as the film shows them */
      const clipId = what === 'frame' ? url.searchParams.get('clip') : null;
      // ADuDir: use one film snapshot for the clip's tweaks and responsive layout; no renderer size arguments.
      const picture = isPage(at) ? (await readProjectFilm(project.path)).value : null;
      const picturedClip = clipId ? picture?.tracks.flatMap(track => track.clips).find(clip => clip.id === clipId && clip.src === at) : null;
      // ADuDir: target crops require an exact authored page clip; plain media requests cannot select another document.
      /** @type {import('../../src/adudir-element-frame.mjs').ElementFrameTarget|undefined} */
      let element;
      if (url.searchParams.has('element')) {
        if (what !== 'frame' || !picturedClip) throw new HttpError(400, '元素缩略图需要当前代码片段');
        try { element = elementFrameTarget(JSON.parse(url.searchParams.get('element') ?? '')); }
        catch { throw new HttpError(400, '无效的元素缩略图目标'); }
      }
      const tweaks = picturedClip?.overrides ?? null;
      const size = picturedClip?.size ?? picture?.stage;
      const viewport = size ? {width:size.w,height:size.h} : undefined;
      const page = isPage(at) && (what === 'poster' || what === 'frame')
        ? () => pageFrame(project.path, pages.folderUrl(project), at, what === 'poster' ? -1 : Number(url.searchParams.get('ms')), what === 'poster' ? 480 : Number(url.searchParams.get('w')), tweaks, viewport, element).catch((e) => {
          throw new HttpError(e instanceof PageFrameError ? 404 : 422, String(e?.message ?? e));
        })
        : null;
      const jpeg = page ? await page()
        : what === 'poster' ? await poster(project.path, at)
        : what === 'frame' ? await frame(project.path, at, Number(url.searchParams.get('ms')), Number(url.searchParams.get('w')))
        : null;
      if (!jpeg) throw new HttpError(400, 'what: probe, poster, frame, wave, loudness or shots');
      /* a media file's frame: the address names the file's version (the page adds its mtime), so the browser keeps
         it. A page's: it changes with any file the page loads, which the address cannot say, so it is asked again
         each time, an unchanged one answered in a word (304) */
      if (page) {
        const tag = `"${createHash('sha1').update(jpeg).digest('hex').slice(0, 16)}"`;
        if (req.headers['if-none-match'] === tag) { res.writeHead(304, { etag: tag, 'cache-control': 'private, no-cache' }); return res.end(); }
        res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'private, no-cache', etag: tag, 'content-length': jpeg.length });
        return res.end(jpeg);
      }
      res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=86400', 'content-length': jpeg.length });
      return res.end(jpeg);
    }
    /* exports (what one asks: see exports.mjs). GET also says where they go by default, what this machine encodes and
       how many subtitle cues the film has (the subtitle choices need some), and how big the project and its parts are */
    /* ADuDir 内测资格 (用户 11-15): an export, or a render slot (a template's film), is making a video. 总指挥 11-20: either is
       also open when the signed policy opens it to everyone — an export (`export`), a render slot (`templates`, or the
       体验 templates' `trial`: the app's main process already asked whether this project is one) — as the app's own gate */
    if (rest === 'exports' && req.method === 'POST' && !betaAllowedFor(['export'])) throw new HttpError(403, BETA_REFUSAL, { code: 'beta_required' });
    if (rest === 'render-slot' && req.method === 'POST' && !betaAllowedFor(['templates', 'trial'])) throw new HttpError(403, BETA_REFUSAL, { code: 'beta_required' });
    if (rest === 'render-slot' && req.method === 'POST') {
      exportRoots.set(project.id, project.path);
      return json(res, 200, { job: exports.reserve(project) });
    }
    if (parts[2] === 'render-slot' && parts[3] && req.method === 'POST') {
      if (!exports.list(project.id).some(job => job.id === parts[3] && job.reservation)) throw new HttpError(404, 'render slot not in this project');
      const body = await readJson(req); exports.releaseReserved(parts[3], body?.ok === true);
      return json(res, 200, {ok:true});
    }
    if (rest === 'exports') {
      if (req.method === 'GET') {
        // ADuDir: the desktop's queue watchers (a template render's slot every 200 ms, home's activity every 3 s) ask
        // only for the jobs: the rest below walks the whole work tree several times, reads the captions and the fonts
        if (url.searchParams.get('only') === 'jobs') return json(res, 200, { exports: exports.list(project.id) });
        return json(res, 200, { exports: exports.list(project.id), folder: exportsRoot(), can: await exportCapabilities(), drafts: draftApps(), subtitles: await exports.subtitles(project.path), project: await projectSizes(project.path) });
      }
      if (req.method === 'POST') {
        exportRoots.set(project.id, project.path);
        const body = /** @type {any} */ (await readJson(req));
        /* several at once: `{ jobs: [ask…], folder? }` → `{ exports }`; one: the ask itself → `{ export }` */
        if (body && typeof body === 'object' && 'jobs' in body) return json(res, 200, { exports: exports.startAll(project, body) });
        return json(res, 200, { export: exports.start(project, body) });
      }
    }
    if (parts[2] === 'exports' && parts[3] && parts[4] === 'reorder' && req.method === 'POST') {
      if (!exports.list(project.id).some(job => job.id === parts[3])) throw new HttpError(404, 'export not in this project');
      const body = await readJson(req);
      exports.reorder(parts[3], body?.direction);
      return json(res, 200, { ok: true });
    }
    if (parts[2] === 'exports' && parts[3] && req.method === 'DELETE') {
      if (exports.list(project.id).some((j) => j.id === parts[3])) exports.cancel(parts[3]);
      return json(res, 200, {});
    }
    /* a finished export, shown where it is on the person's computer, or opened in its app */
    if (parts[2] === 'exports' && parts[3] && (parts[4] === 'reveal' || parts[4] === 'open') && req.method === 'POST') {
      const job = exports.list(project.id).find((j) => j.id === parts[3]);
      const file = job?.outputs[0];
      if (!file || !existsSync(file)) throw new HttpError(404, 'that export is not there any more');
      if (parts[4] === 'reveal') reveal(file);
      else openFile(file);
      return json(res, 200, {});
    }
    /* the film's middle frame: the project's card in the projects list */
    if (rest === 'poster' && req.method === 'GET') {
      /* a film with nothing in it yet has no picture to show (its card shows its own face, not a black frame) */
      const { doc } = await readProjectFilm(project.path);
      if (!doc?.tracks.some((t) => t.clips.length)) throw new HttpError(404, 'the film is empty');
      const jpeg = await filmPoster(project.path, pages.folderUrl(project)).catch((e) => {
        throw new HttpError(e instanceof PageFrameError ? 404 : 422, String(e?.message ?? e));
      });
      res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=60', 'content-length': jpeg.length });
      return res.end(jpeg);
    }
    /* a file or folder of the project, shown where it is on the person's computer */
    if (rest === 'reveal' && req.method === 'POST') {
      const { path: rel, original } = /** @type {{ path?: string, original?: boolean }} */ (await readJson(req));
      /* no path: the project's own folder; `original`: where a linked file is kept */
      const abs = !rel ? project.path : original === true ? realpathSync(readable(project.path, String(rel))) : readable(project.path, String(rel));
      if (!existsSync(abs)) throw new HttpError(404, 'that is not there any more');
      reveal(abs);
      return json(res, 200, {});
    }
    if (rest === 'folders' && req.method === 'POST') {
      const { path: folder } = /** @type {{ path?: string }} */ (await readJson(req));
      return json(res, 200, { path: await makeFolder(project.path, String(folder ?? '')) });
    }
    throw new HttpError(404, 'no such API');
  }

  const editor = createServer((req, res) => {
    lastUsed = Date.now();
    if (!ownHost(req, /** @type {import('node:net').AddressInfo} */ (editor.address()).port)) { json(res, 403, { error: 'not this address' }); return; }
    withMediaDomain(mediaLifetime.signal, () => route(req, res)).catch((/** @type {unknown} */ e) => {
      if (isMediaAbort(e)) { if (!res.destroyed && !res.headersSent) json(res, e instanceof MediaWorkAborted ? e.status : 499, { error: 'Media work cancelled' }); return; }
      const status = e instanceof HttpError || e instanceof ProjectError || e instanceof ProjectFormatError || e instanceof FileError || e instanceof HistoryError || e instanceof MediaError || e instanceof ExportError
        || e instanceof FetchError || e instanceof BrowseError ? e.status : 500;
      if (status === 500) console.error(e);
      if (res.headersSent) return res.end();
      json(res, status, { error: e instanceof Error ? e.message : String(e), ...(e instanceof HttpError ? e.extra : {}),
        ...((e instanceof ProjectError || e instanceof ProjectFormatError || e instanceof FetchError || e instanceof BrowseError) && e.code ? { code: e.code } : {}),
        ...(e instanceof HistoryError && e.code ? { code: e.code, ...('commits' in e ? { commits: e.commits } : {}) } : {}) });
    });
  });
  /* the streams: the key, as for the API, and only from the editor's own origin (another site's page could otherwise
     listen with the person's cookie) */
  /** the streams' sockets: not the server's connections once upgraded, so closing Studio ends them itself */
  /** @type {Set<import('node:stream').Duplex>} */
  const streamSockets = new Set();
  editor.on('upgrade', (req, socket) => {
    streamSockets.add(socket);
    socket.once('close', () => { streamSockets.delete(socket); lastUsed = Date.now(); });
    /* an upgraded socket is no longer the server's to watch: a page gone mid-request (a reset, a write after it left)
       would otherwise be an error no one hears, which ends Studio. That connection only is dropped */
    socket.on('error', () => socket.destroy());
    const refuse = (/** @type {string} */ status) => socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`);
    if (!ownHost(req, /** @type {import('node:net').AddressInfo} */ (editor.address()).port)) return refuse('403 Forbidden');
    void (async () => {
      const path = new URL(req.url ?? '/', origin).pathname;
      const keyed = sameKey(/** @type {string | undefined} */ (req.headers['x-studio-key'])) || (sameKey(cookieKey(req)) && req.headers.origin === origin);
      if (!keyed) return refuse('401 Unauthorized');
      const parts = path.split('/').slice(1).map(decodeURIComponent);
      /** @type {() => void} */
      let stop = () => {};
      if (path === '/api/events') {
        /* in sight or not, as the page says when it connects and whenever that changes */
        const page = { visible: new URL(req.url ?? '/', origin).searchParams.get('visible') !== '0' };
        const send = acceptWebSocket(req, socket, () => stop(), (text) => {
          try { const said = JSON.parse(text); if (typeof said?.visible === 'boolean') page.visible = said.visible; } catch { /* not ours */ }
        });
        if (send) stop = editorStream(send, page);
        return;
      }
      if (parts.length === 4 && parts[0] === 'api' && parts[1] === 'projects' && parts[3] === 'events') {
        const project = await projectById(parts[2]).catch(() => null);
        if (!project || !existsSync(project.path)) return refuse('404 Not Found');
        const send = acceptWebSocket(req, socket, () => stop());
        if (send) stop = projectStream(project, send);
        return;
      }
      refuse('404 Not Found');
    })().catch(() => refuse('500 Internal Server Error'));
  });
  await new Promise((done, fail) => { editor.once('error', fail); editor.listen(port, '127.0.0.1', () => done(undefined)); });
  const address = /** @type {import('node:net').AddressInfo} */ (editor.address());
  origin = `http://127.0.0.1:${address.port}`;
  COOKIE = cookieName(address.port);
  FRAMED = framedCookieName(address.port);
  /* the film's port is the next one: when it is not free, the editor's is let go again, so a caller can try others */
  const pages = await startPages({ port: port ? address.port + 1 : 0, editorOrigin: () => origin, secret: key, projects: listProjects }).catch(async (e) => {
    watchers.closeAll();
    await new Promise((done) => editor.close(() => done(undefined)));
    throw e;
  });
  filmOrigin = pages.origin;
  if (advertise) {
    mkdirSync(studioHome(), { recursive: true });
    /* `supervisor`: the process that starts this one again if it ends unexpectedly (main.mjs), stopped with it */
    const supervisor = Number(process.env.ADUDIR_MOTION_STUDIO_SUPERVISOR) || undefined;
    writeFileSync(runFile(), `${JSON.stringify({ pid: process.pid, ...(supervisor ? { supervisor } : {}), origin, filmOrigin: pages.origin, key })}\n`, { mode: 0o600 });
  }

  /** @type {Promise<void> | null} */
  let closing = null;
  /* EP41 F19: in the desktop app, a write from outside in a folder an assistant works in tells the app (it shows it) */
  assistantWatch = host?.working ? watchAssistantProjects({ list: listProjects, tell: (project) => host.working?.(project) }) : null;
  const studio = {
    origin,
    filmOrigin: pages.origin,
    port: address.port,
    key,
    close() { return closing ??= shutDown(); },
  };
  /* ADuDir (EP41): a Studio the command line started (main.mjs) stops by itself once no command has asked it anything,
     no page has been open and nothing has been exported or made for `idleQuitMs` (10 minutes): one left behind by every
     agent's render held its memory for hours. The app's own Studio (its engine) is the app's, and never gets this */
  const idle = idleQuitMs > 0 ? setInterval(() => {
    if (streamSockets.size || exports.busy() || making) { lastUsed = Date.now(); return; }
    if (Date.now() - lastUsed < idleQuitMs) return;
    clearInterval(idle ?? undefined);
    console.log(`unused for ${idleQuitMs >= 60_000 ? `${Math.round(idleQuitMs / 60_000)} min` : `${Math.round(idleQuitMs / 1000)} s`} (no command, no page open, no export): stopping`);
    (onQuit ?? (() => { void studio.close(); }))();
  }, Math.max(250, Math.min(60_000, idleQuitMs / 4))) : null;
  idle?.unref();
  async function shutDown() {
    if (idle) clearInterval(idle);
    mediaLifetime.abort(new MediaWorkAborted());
    /* the file is ours unless a later Studio has written its own (with the same key: it is the machine's) */
    if (advertise && advertised()?.pid === process.pid) rmSync(runFile(), { force: true });
    exports.stopAll();
    // ADuDir: do not exit with outstanding immutable input trees.
    await exports.settled();
    await settleMediaDomain(mediaLifetime.signal);
    await exportSnapshots?.dispose();
    await nativeRestores.dispose();
    fetches.stopAll();
    await closePageFrames();
    watchers.closeAll();
    assistantWatch?.close();
    await pages.close();
    editor.closeAllConnections();
    for (const socket of streamSockets) socket.destroy();
    await new Promise((done) => editor.close(() => done(undefined)));
  }
  return studio;
}

/** Run from a checkout of the repository (the editor's source is beside its build), not from an installed package. */
const FROM_SOURCE = existsSync(new URL('./server.test.mjs', import.meta.url)) || existsSync(new URL('../../src/film-doc.test.mjs', import.meta.url));

/** This package's version: the CLI replaces a Studio older than itself. */
export const VERSION = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version;

/**
 * Studio's home as /api/health says it: its SHA-256 (hex), so the CLI can tell its own home's Studio without anyone
 * asking learning where the home is (and with it the person's name).
 */
export const homeTag = () => createHash('sha256').update(studioHome()).digest('hex');

/** Where the Studio running on this machine says it listens (see `advertise`). */
export const runFile = () => join(studioHome(), 'run.json');

/** @returns {{ pid: number, origin: string, filmOrigin: string, key: string } | null} */
function advertised() {
  try { return JSON.parse(readFileSync(runFile(), 'utf8')); } catch { return null; }
}

/** A file in the system's file manager, selected. */
function reveal(/** @type {string} */ file) {
  /* Explorer takes `/select,"<path>"` as one argument, quoted inside: Node's own quoting of a path with spaces it
     does not read (export names always have spaces) */
  if (process.platform === 'win32') {
    try { spawn('explorer.exe', [`/select,"${file}"`], { stdio: 'ignore', detached: true, windowsVerbatimArguments: true }).on('error', () => {}).unref(); } catch { /* no file manager */ }
    return;
  }
  const [cmd, ...args] = process.platform === 'darwin' ? ['open', '-R', file] : ['xdg-open', join(file, '..')];
  try { spawn(cmd, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref(); } catch { /* no file manager */ }
}

/**
 * The command that opens a file in its app, or an address in the person's browser. Never through a shell: on Windows
 * `cmd /c start` would read `&`, `|` or `^` in a file's name, or in an address's query, as commands of its own.
 * @param {string} target @param {NodeJS.Platform} [platform]
 */
export function opener(target, platform = process.platform) {
  if (platform === 'win32') return /^https?:\/\//i.test(target) ? ['rundll32', 'url.dll,FileProtocolHandler', target] : ['explorer.exe', target];
  return platform === 'darwin' ? ['open', target] : ['xdg-open', target];
}

/** A file in the app the system opens it with. */
function openFile(/** @type {string} */ file) {
  const [cmd, ...args] = opener(file);
  try { spawn(cmd, args, { stdio: 'ignore', detached: true, windowsHide: true }).on('error', () => {}).unref(); } catch { /* nothing opens it */ }
}

/** The person's browser, at `url`. */
function systemBrowser(/** @type {string} */ url) {
  const [cmd, ...args] = opener(url);
  try { spawn(cmd, args, { stdio: 'ignore', detached: true, windowsHide: true }).on('error', () => {}).unref(); } catch { /* no browser to open */ }
}

