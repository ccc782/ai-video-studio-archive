// @ts-check
/**
 * The film's origin: the projects' files, read only, on a port of their own. The preview's pages, pictures and sounds
 * load from here, so a web page (code an agent wrote) runs on another origin than the editor: it cannot read the
 * editor, its cookie or its API. Every project shares this one origin, each under a token of its own (`/p/<token>/…`).
 * The token is the project's id signed with Studio's key: a page cannot work out another project's address, and it is
 * the same after Studio restarts (with the machine's key, see studioKey), so a page left open keeps drawing its film
 * from the address it has. That is all that keeps projects apart: they are not isolated from each other. Pages of
 * every project share the origin's storage (localStorage, IndexedDB, caches), and a page can reach another project's
 * pages open at the same time (and learn its address from them).
 *
 * Only the film's own files are served: no dot file or folder (`.adudir-motion/`, `.git/`, `.env`), no name with a `:` (a
 * Windows stream), nothing a link leads to out of the folder. Only requests addressed to 127.0.0.1, localhost or
 * [::1] at this port are answered (ownHost).
 *
 * Pages get the host flag (the film's clock, see src/host.mjs) before any of their scripts, as `look` and `render`
 * give it, so a film draws here exactly as it renders. Everything may be read by the editor's origin (its sound mixer
 * fetches the media), which frames the pages. A media file asked for with `?film-sound` is its sound,
 * small (derived.mjs soundOf): what the mixer plays, never the whole of a video; 204 when it has none.
 */
import { createHash, createHmac } from 'node:crypto';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { mkdir, rename, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { basename, dirname, isAbsolute, join, normalize, relative, sep } from 'node:path';
import { HOST_FLAG, folderFiles, isDirectAudioFile } from '../../src/host.mjs';
import { readableLink } from '../../src/media-links.mjs';
import { sealedFile } from '../../src/adudir-sealed.mjs';
import { librarySfxId } from '../../src/adudir-page-sfx.mjs';
import { readPrefs } from './prefs.mjs';
import { previewSource } from './preview-sources.mjs';
import { soundOf } from './derived.mjs';
import { runMediaWork, runMediaTool, mediaSlots, checkMediaWork, withMediaDomain, settleMediaDomain, MediaWorkAborted, isMediaAbort } from './adudir-media-tools.mjs';
import { SOURCE_OBJECT_QUERY, sourceIdentityScripts } from './adudir-source-preview.mjs';
import { readSourcePreview } from './adudir-source-text.mjs';
import { waitForFilmEdits } from './film.mjs';
import { isPreviewKey, previewDir, previewsAllowed } from './preview-cache.mjs';
import { decodePath } from '../../src/url-path.mjs';

const BRIDGE = readFileSync(new URL('./bridge.js', import.meta.url), 'utf8');

/* sounds a browser cannot play (AIFF, which macOS's `say` writes): the preview gets a WAV of each, made once */
const UNPLAYABLE = /\.(aif|aiff|aifc)$/i;
const PLAYABLE_DIR = join('.adudir-motion', 'cache', 'playable');
/** @type {Map<string, Promise<string | null>>} copies being made, by where they go */
const making = new Map();
const copySlots = mediaSlots(2);

/**
 * The playable copy of the project file `rel` (a WAV in .adudir-motion/cache/playable, named by the file's version), or null
 * when it is not a file inside `root` or ffmpeg cannot read it.
 * @param {string} root @param {string} rel
 */
async function playableCopy(root, rel) {
  return runMediaWork(async () => {
  const file = normalize(join(root, rel));
  if (!file.startsWith(root + sep)) return null;
  let info;
  try {
    info = statSync(file);
    if (!realpathSync(file).startsWith(realpathSync(root) + sep) && !readableLink(root, file)) return null;
  } catch { return null; }
  const name = `${createHash('sha1').update(`${rel}\0${info.size}\0${info.mtimeMs}`).digest('hex').slice(0, 20)}.wav`;
  const out = join(root, PLAYABLE_DIR, name);
  try { statSync(out); return name; } catch { /* not made yet */ }
  let made = making.get(out);
  if (!made) {
    made = (async () => {
      await mkdir(join(root, PLAYABLE_DIR), { recursive: true });
      const part = `${out}.part.wav`;
      try {
        await runMediaTool('ffmpeg', ['-hide_banner', '-nostdin', '-loglevel', 'error', '-y', '-i', file, '-vn', '-c:a', 'pcm_s16le', part], copySlots);
        checkMediaWork(); await rename(part, out);
      } catch (error) { await rm(part, { force: true }); if (isMediaAbort(error)) throw error; return null; }
      return name;
    })().finally(() => making.delete(out));
    making.set(out, made);
  }
  return made;
  });
}
const STAGE = readFileSync(new URL('./stage.js', import.meta.url), 'utf8');

/**
 * Whether a request was addressed to this machine at `port` by name (its Host): another site whose name is made to
 * point at 127.0.0.1 (DNS rebinding) is the same origin as nothing here, but its requests say its own name, and are
 * refused. Studio's two origins both ask it.
 * @param {import('node:http').IncomingMessage} req @param {number} port
 */
export function ownHost(req, port) {
  const host = String(req.headers.host ?? '').toLowerCase();
  const names = ['127.0.0.1', 'localhost', '[::1]'];
  /* a browser leaves the port out when it is the scheme's own */
  return names.some((name) => host === `${name}:${port}` || (port === 80 && host === name));
}

/**
 * Whether the decoded path `plain` of a project folder may be served: no part of it hidden (`.adudir-motion`, `.git`, `.env`,
 * `..`) or with a `:` (on Windows `name::$DATA` is the file `name`, and `.film:` the folder), and the file it names,
 * when there is one, really in the folder (not through a link out of it, but for media the person linked:
 * src/media-links.mjs) and not hidden by its real name either (on Windows `ENV~1` is the short name of `.env`).
 * @param {string} root @param {string} plain
 */
function servable(root, plain) {
  const parts = plain.split(/[\\/]+/).filter(Boolean);
  if (parts.some((part) => part.startsWith('.') || part.includes(':'))) return false;
  let real;
  try { real = realpathSync.native(join(root, ...parts)); } catch { return true; /* not there: answered 404 */ }
  let home;
  try { home = realpathSync.native(root); } catch { return false; }
  const back = relative(home, real);
  if (isAbsolute(back) || back.split(sep)[0] === '..') return readableLink(root, join(root, ...parts));
  return !back || !back.split(sep).some((part) => part.startsWith('.'));
}

/**
 * ADuDir: the film's host name, another site than the editor that frames it: `localhost`, or `127.0.0.1` when the desktop
 * app's own window is on localhost (run from its sources). @param {string[]} hostOrigins
 */
export function filmHostFor(hostOrigins) {
  const web = hostOrigins.map((o) => { try { return new URL(o); } catch { return null; } }).find((u) => u && (u.protocol === 'http:' || u.protocol === 'https:'));
  return web?.hostname === 'localhost' ? '127.0.0.1' : 'localhost';
}

/**
 * `secret`: what tokens are signed with (Studio's key). `projects`: the projects there are, for a token not seen since
 * this launch (a page open from before Studio restarted).
 * @param {{ port: number, editorOrigin: () => string, secret: string, projects: () => Promise<{ id: string, path: string }[]> }} options
 */
export async function startPages({ port, editorOrigin, secret, projects }) {
  const mediaLifetime = new AbortController();
  /* read by the editor (its mixer fetches the media). Framed by it with no frame-ancestors rule: that rule is checked
     against every frame up to the window, so Studio shown inside another app's frame (an agent's preview pane) would
     lose its picture; a page is reached only through its project's token, which only the editor has */
  const policy = () => ({
    'access-control-allow-origin': editorOrigin(),
    'x-content-type-options': 'nosniff',
  });
  /* Studio's scripts, told the editor's origin (the only one they answer) */
  /* ADuDir: the desktop app's renderer origins (ADUDIR_HOST_ORIGINS, comma-separated) may drive the film as well */
  const hostOrigins = (process.env.ADUDIR_HOST_ORIGINS ?? '').split(',').map((o) => o.trim()).filter(Boolean);
  const scripts = (/** @type {string[]} */ ...list) => list.map((js) => `<script>${js.replaceAll('__EDITOR__', JSON.stringify(editorOrigin())).replaceAll('__HOST_ORIGINS__', JSON.stringify(hostOrigins))}</script>`).join('');
  /* the timeline page (the preview) gets the bridge and the stage; a web page gets the bridge too, so the editor can
     play one on its own (the media pane's viewer) — inside the timeline it stays quiet: its parent is not the editor */
  const filesOf = (/** @type {string} */ root) => folderFiles(root, {
    pageHtml: sourceIdentityScripts,
    inject: `<script>${HOST_FLAG}</script>${scripts(BRIDGE)}`,
    timelineInject: `<script>${HOST_FLAG}</script>${scripts(BRIDGE, STAGE)}`,
    headers: policy(),
    /* heavy footage is played from its proxy once it is made, while proxies are on (proxies.mjs): the preview only.
       ADuDir (EP41, c5): a large video a render copied the size it is shown at, with a key frame every frame
       (adudir-video-display.mjs), is played from that copy first: a page that seeks its video each frame (s07b) shows
       59 of 60 frames a second from it, 48 from the proxy (a key frame each half second) */
    /* c5 11-12 P2: without proxies, an open-GOP video's closed-GOP copy (see preview-sources.mjs, which a preview render
       draws from too) */
    swap: (file) => previewSource(root, file, readPrefs().proxies),
  });

  /** a project's playable copies (UNPLAYABLE), served as its files are */
  const copiesOf = (/** @type {string} */ root) => folderFiles(join(root, PLAYABLE_DIR), { headers: policy() });

  /** @type {Map<string, { root: string, files: ReturnType<typeof folderFiles> }>} */
  const byToken = new Map();
  const tokenOf = (/** @type {string} */ id) => createHmac('sha256', secret).update(`film origin\0${id}`).digest().subarray(0, 18).toString('base64url');
  /** The project's token, pointing at its folder as it is now (a renamed folder keeps its token). */
  const serve = (/** @type {{ id: string, path: string }} */ project) => {
    const token = tokenOf(project.id);
    if (byToken.get(token)?.root !== project.path) byToken.set(token, { root: project.path, files: filesOf(project.path) });
    return token;
  };
  /** The folder a token reaches: one served since this launch, else the listed project it is the token of. */
  const entryOf = async (/** @type {string} */ token) => {
    if (!byToken.has(token)) {
      const project = (await projects().catch(() => [])).find((p) => tokenOf(p.id) === token);
      if (project) serve(project);
    }
    return byToken.get(token);
  };

  const server = createServer((req, res) => {
    void withMediaDomain(mediaLifetime.signal, () => handle(req, res)).catch(error => {
      if (res.destroyed) return;
      if (!res.headersSent) res.writeHead(isMediaAbort(error) ? 499 : 500);
      res.end();
    });
  });
  /** @param {import('node:http').IncomingMessage} req @param {import('node:http').ServerResponse} res */
  async function handle(req, res) {
    /* ADuDir: a request from the desktop app's own window (its mixer fetching sounds) is answered for that origin */
    const asking = String(req.headers.origin ?? '');
    if (asking && hostOrigins.includes(asking)) {
      const writeHead = res.writeHead.bind(res);
      res.writeHead = (/** @type {any[]} */ ...args) => {
        const h = args.find((a, i) => i > 0 && a && typeof a === 'object' && !Array.isArray(a));
        if (h) { h['access-control-allow-origin'] = asking; h.vary = 'origin'; }
        else res.setHeader('access-control-allow-origin', asking);
        // ADuDir: preserve all Node writeHead overloads when forwarding the original argument list.
        return Reflect.apply(writeHead, res, args);
      };
    }
    const headers = policy();
    if (!ownHost(req, /** @type {import('node:net').AddressInfo} */ (server.address()).port)) { res.writeHead(403, headers).end('not this address'); return; }
    const url = new URL(req.url ?? '/', 'http://pages');
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, headers).end(); return; }
    const match = /^\/p\/([\w-]+)(\/.*)?$/.exec(url.pathname);
    const entry = match && await entryOf(match[1]);
    if (!match || !entry) { res.writeHead(404, headers).end('not found'); return; }
    const path = match[2] ?? '/';
    /* what the address names once decoded (an escaped dot or `\` is the same name): never a hidden file or folder, a
       Windows stream, or a file out of the folder */
    /* decoded as the file server does (url-path.mjs: a `%` in a name kept): the checks below see the name it serves */
    const plain = decodePath(path);
    /* ADuDir: a library sound a page declares (`__film/sfx/<id>`): the library's file as it is, for the player too */
    if (librarySfxId(plain)) { if (!entry.files(req, res, path, url.searchParams)) res.writeHead(403, headers).end(); return; }
    /* ADuDir: a stretch of the film rendered for the preview to play in its place (preview-cache.mjs):
       from its cache, by its name only; none for a project whose template only runs in the desktop app */
    const render = /^\/__film\/preview\/([0-9a-f]+)\.mp4$/.exec(plain);
    if (render) {
      if (!isPreviewKey(render[1]) || !previewsAllowed(entry.root)) { res.writeHead(404, headers).end('not found'); return; }
      if (!folderFiles(previewDir(entry.root), { headers: policy() })(req, res, `/${render[1]}.mp4`, url.searchParams)) res.writeHead(404, headers).end('not found');
      return;
    }
    if (!servable(entry.root, plain)) { res.writeHead(404, headers).end('not found'); return; }
    // ADuDir: only opt-in preview scripts get source identities. Errors/unsupported versions keep their original code.
    if (url.searchParams.get(SOURCE_OBJECT_QUERY) === '1' && plain.endsWith('/scenes.js') && !req.headers.range) {
      try {
        await waitForFilmEdits(entry.root);
        const source = await readSourcePreview(entry.root, plain.replace(/^\/+/, ''));
        if (source?.count) {
          res.writeHead(200, { ...headers, 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store',
            'x-adudir-source-sha256': source.sourceSha256, 'x-adudir-source-base': source.base,
            'content-length': Buffer.byteLength(source.text) }).end(req.method === 'HEAD' ? undefined : source.text);
          return;
        }
      } catch { /* No identity is safer than guessing a stale or unsupported source map. */ }
    }
    if (url.searchParams.has('film-sound')) {
      const source = plain.replace(/^\/+/, '');
      // A sealed audio clip is already playable. Serve it through the existing sealed reader
      // so the mixer can fetch it without making a plaintext file or derivative on disk.
      if (isDirectAudioFile(source) && sealedFile(entry.root, source)) {
        if (!entry.files(req, res, path, url.searchParams)) res.writeHead(403, headers).end();
        return;
      }
      /* waited for while it is made (a few seconds for a long recording): the mixer plays the film without it meanwhile */
      let file;
      try {
        file = await soundOf(entry.root, source);
      } catch (/** @type {any} */ error) {
        if (error?.status === 404) { res.writeHead(404, headers).end('not found'); return; }
        if (isMediaAbort(error)) throw error;
        res.writeHead(503, { ...headers, 'cache-control': 'no-store' }).end('preview audio temporarily unavailable');
        return;
      }
      if (!file) { res.writeHead(204, headers).end(); return; }
      if (!folderFiles(dirname(file), { headers: policy() })(req, res, `/${basename(file)}`, url.searchParams)) res.writeHead(403, headers).end();
      return;
    }
    if (UNPLAYABLE.test(plain)) {
      const copy = await playableCopy(entry.root, plain.replace(/^\/+/, ''));
      if (!copy) { res.writeHead(404, headers).end('not found'); return; }
      if (!copiesOf(entry.root)(req, res, `/${copy}`, url.searchParams)) res.writeHead(403, headers).end();
      return;
    }
    if (!entry.files(req, res, path, url.searchParams)) res.writeHead(403, headers).end();
  }
  await new Promise((done, fail) => { server.once('error', fail); server.listen(port, '127.0.0.1', () => done(undefined)); });
  /* named `localhost`, not 127.0.0.1 as the editor is: another site to the browser, not only another origin, so it puts
     the film (footage decoding, pages drawing) in a process of its own, away from the editor's. ADuDir: the desktop
     app run from its sources has its window on http://localhost:<vite port> (ADUDIR_HOST_ORIGINS' first web origin):
     the film named localhost too was the same site, framed in the window's own process, and every frame of it waited on
     the editor's work while it played (11-12, half the refreshes late on a 5K display). Named the other way then. */
  const filmHost = filmHostFor(hostOrigins);
  const origin = `http://${filmHost}:${/** @type {import('node:net').AddressInfo} */ (server.address()).port}`;

  return {
    origin,
    /** The address of a project's folder on the film's origin; a renamed folder keeps it (pass the project as it is now). */
    folderUrl: (/** @type {{ id: string, path: string }} */ project) => `${origin}/p/${serve(project)}/`,
    // ADuDir: transient version snapshots are not library projects; revoke their read capability on release.
    forgetProject: (/** @type {string} */ id) => { byToken.delete(tokenOf(id)); },
    close: async () => {
      mediaLifetime.abort(new MediaWorkAborted());
      server.closeAllConnections();
      await settleMediaDomain(mediaLifetime.signal);
      await new Promise((done) => server.close(() => done(undefined)));
    },
  };
}
