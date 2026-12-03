// The reference host (SPEC §4): serves a film folder over HTTP, opens its page in Chromium and asks it for frames.
import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { guard } from './browser-memory.mjs';
import { createServer } from 'node:http';
import { freemem, totalmem } from 'node:os';
import { pipeline } from 'node:stream';
import { createReadStream, existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { basename, dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { chromium } from 'playwright-core';
import { DEFAULT_STAGE, FILM_FILE, readFilmFile } from './film-doc.mjs';
import { readableLink } from './media-links.mjs';
import { librarySfxId } from './adudir-page-sfx.mjs';
import { libraryFile } from './adudir-sfx-library.mjs';
import { STACK_PAGE } from './adudir-sample-stack.mjs';
import { readCueFacts } from './adudir-cues.mjs';
import { libFile, vendorLib } from './adudir-libs.mjs';
import { SEALED_GATE_HEADER, sealedAccess, sealedFile, sealedGate } from './adudir-sealed.mjs';
import { decodePath } from './url-path.mjs';
import { frameShape } from './adudir-frame-shape.mjs';
import { stillFrame } from './adudir-still-frame.mjs';
import { isIsoMovieFile, movieClockOf } from './adudir-movie-clock.mjs';

// Media seeks that land inside the frame they name. A plain `video.currentTime = t` at a frame boundary otherwise
// shows the previous frame about a third of the time. Every page that draws a film by seeking video runs it first,
// so the same t shows the same source frame in `look`, `render` and Studio's export.
// ADuDir (EP41 R8): with the frame grid of a video (`filmHost.frameGrid` on the top page, set by a render:
// adudir-frame-grid.mjs), a seek inside the frame a paused video already shows is not made again (motion blur's 8
// moments a frame each seeked, and each seek decoded again from a keyframe): the picture is that frame either way.
// It reads as made (currentTime, 'seeking' and 'seeked'); one within half a millisecond of a frame's edge is made. A
// film's own video clips are left to the timeline, which seeks one only when it moves and waits for the frame it asked for.
export const SEEK_INSIDE_FRAME = `(()=>{const d=Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype,'currentTime');if(d.set.__film)return;const held=new WeakMap();const gridOf=(el)=>{let g;try{g=window.top.filmHost&&window.top.filmHost.frameGrid}catch(e){return null}if(!g)return null;try{return g[decodeURIComponent(new URL(el.currentSrc||el.src,location.href).pathname)]||null}catch(e){return null}};const frameOf=(g,t)=>{const x=(t-g[0])/g[1],i=Math.floor(x);return(x-i)*g[1]<5e-4||(i+1-x)*g[1]<5e-4?NaN:i};const films=new WeakMap();const clip=(el)=>{const doc=el.ownerDocument;if(!el.parentNode||el.parentNode.localName!=='section'||!doc)return false;let f=films.get(doc);if(f===undefined)films.set(doc,f=!!doc.querySelector('script[src$="__film/timeline.mjs"]'));return f};const set=function(v){const t=Number(v)+0.001,g=clip(this)?null:gridOf(this);if(g&&this.paused&&!this.seeking&&this.readyState>=2){const h=held.get(this);if(h&&h.src===this.currentSrc&&h.i===frameOf(g,t)&&d.get.call(this)===h.at){h.asked=t;setTimeout(()=>{this.dispatchEvent(new Event('seeking'));this.dispatchEvent(new Event('seeked'))});return}}d.set.call(this,t);if(g){const i=frameOf(g,t);if(i===i)held.set(this,{src:this.currentSrc,i,at:d.get.call(this)});else held.delete(this)}};set.__film=true;Object.defineProperty(HTMLMediaElement.prototype,'currentTime',{configurable:true,enumerable:true,get(){const r=d.get.call(this),h=held.get(this);return h&&h.asked!==undefined&&r===h.at?h.asked:r},set})})();`;
// The film's clock, for a page hosted to be drawn. Until the host draws the first frame the page runs on real time
// (loading may wait on timers and clocks); from then on, everything a page can read time from says the frame's t:
// `performance.now()` and requestAnimationFrame's timestamp are t in ms, `Date` is t after a fixed epoch, CSS and
// Web Animations the page left running stand at t (a CSS transition, whose progress is history, is finished; a CSS
// animation the page's styles have since taken away is cancelled, as Chrome 145 keeps one it had paused), and
// `Math.random` restarts from a seed of t (and runs from a fixed seed while loading). So a page drawn with CSS
// keyframes, a requestAnimationFrame loop or random particles still draws the same picture for the same t, whatever
// was drawn before. The host calls `filmHost.time(t)` before `film.frame(t)` and `filmHost.settle(t)` after it;
// `filmHost.now()` is the real clock, for the host's own waiting.
export const FILM_CLOCK = `(()=>{const H=window.filmHost;if(!H||H.time)return;const P=performance,now=P.now.bind(P),D=Date,raf=window.requestAnimationFrame.bind(window),EPOCH=D.UTC(2026,0,1);let v=null,seed=0x2545f491;H.now=now;P.now=()=>v==null?now():v;function FilmDate(...a){const d=a.length||v==null?new D(...a):new D(EPOCH+v);return new.target?d:d.toString()}FilmDate.prototype=D.prototype;FilmDate.now=()=>v==null?D.now():EPOCH+v;FilmDate.parse=D.parse;FilmDate.UTC=D.UTC;window.Date=FilmDate;window.requestAnimationFrame=(cb)=>raf((ts)=>cb(v==null?ts:v));Math.random=()=>{seed=seed+0x6d2b79f5|0;let x=Math.imul(seed^seed>>>15,1|seed);x=x+Math.imul(x^x>>>7,61|x)^x;return((x^x>>>14)>>>0)/4294967296};const mine=new WeakSet();H.time=(t)=>{v=t*1000;seed=(Math.round(t*1e6)^0x2545f491)|0};H.settle=(t)=>{const named=new Map(),gone=(a)=>{const e=a.effect,el=e&&e.target;if(!el)return false;const k=e.pseudoElement||'';let m=named.get(el);if(!m)named.set(el,m=new Map());let s=m.get(k);if(!s)m.set(k,s=new Set(getComputedStyle(el,k||null).animationName.split(',').map(n=>n.trim().replace(/^["']|["']$/g,''))));return!s.has(a.animationName)};for(const a of document.getAnimations?.()??[]){if(typeof CSSTransition!=='undefined'&&a instanceof CSSTransition){a.finish();continue}if(typeof CSSAnimation!=='undefined'&&a instanceof CSSAnimation&&gone(a)){a.cancel();continue}if(!mine.has(a)){if(a.playState==='paused'||a.playState==='idle')continue;mine.add(a)}a.pause();a.currentTime=t*1000}}})();`;
// Before any page script: the host flag, the seek fix and the clock above.
// ADuDir (EP41 P1): a page's cues and voice lines, from the film it plays in (timeline.mjs answers `__filmCues`), in the
// page's own seconds, at once (a page may time itself as its script starts): `filmHost.cue(name)` a cue's second,
// `filmHost.line(clipId)` a voice clip's words ({ at, end, text, chars: [{ c, at }] }, punctuation's at null),
// `filmHost.cues()` every cue by name. undefined when the page is not in a film (opened alone).
export const FILM_CUES = `(()=>{const H=window.filmHost;if(!H||H.cue)return;const ask=(k,a)=>{try{const p=window.parent;if(!p||p===window||typeof p.__filmCues!=='function')return undefined;return p.__filmCues(k,window.frameElement,a)}catch(e){return undefined}};H.cue=(n)=>ask('cue',n);H.line=(id)=>ask('line',id);H.cues=()=>ask('cues')})();`;
export const HOST_FLAG = `window.filmHost={version:'0.1',name:'film'};${SEEK_INSIDE_FRAME}${FILM_CLOCK}${FILM_CUES}`;

const TIMELINE = readFileSync(fileURLToPath(new URL('./timeline.mjs', import.meta.url)), 'utf8');
/* what composition.html says, as Studio reads it too: the timeline imports it from here */
const FILM_DOC = readFileSync(fileURLToPath(new URL('./film-doc.mjs', import.meta.url)), 'utf8');
const PROJECT_FORMAT = readFileSync(fileURLToPath(new URL('./project-format.mjs', import.meta.url)), 'utf8');
/* a page clip's overrides, applied: the timeline imports it from here, and so do Studio's thumbnails of a page clip */
const OVERRIDES = readFileSync(fileURLToPath(new URL('./overrides.mjs', import.meta.url)), 'utf8');
const FILM_PARAMS = readFileSync(fileURLToPath(new URL('./film-params.mjs', import.meta.url)), 'utf8'); // ADuDir R6: a page's declared parameters.
const VOLUME_ENVELOPE = readFileSync(fileURLToPath(new URL('./adudir-volume-envelope.mjs', import.meta.url)), 'utf8');
const DISSOLVE = readFileSync(fileURLToPath(new URL('./adudir-dissolve.mjs', import.meta.url)), 'utf8');
const CLIP_MOTION = readFileSync(fileURLToPath(new URL('./adudir-clip-motion.mjs', import.meta.url)), 'utf8'); // ADuDir: transitions and clip animation.
const SPEED_RAMP = readFileSync(fileURLToPath(new URL('./adudir-speed-ramp.mjs', import.meta.url)), 'utf8'); // ADuDir: speed curves.
const CHROMA_KEY = readFileSync(fileURLToPath(new URL('./adudir-chroma-key.mjs', import.meta.url)), 'utf8'); // ADuDir: chroma key.
const FLIP = readFileSync(fileURLToPath(new URL('./adudir-flip.mjs', import.meta.url)), 'utf8'); // ADuDir: mirrored pictures.
const CANVAS_FILL = readFileSync(fileURLToPath(new URL('./adudir-canvas-fill.mjs', import.meta.url)), 'utf8'); // ADuDir: canvas backgrounds.
const BEAT_FX = readFileSync(fileURLToPath(new URL('./adudir-beat-fx.mjs', import.meta.url)), 'utf8'); // ADuDir: beat effects.
const GRADE = readFileSync(fileURLToPath(new URL('./adudir-grade.mjs', import.meta.url)), 'utf8'); // ADuDir: colour grades.
const KEYFRAMES = readFileSync(fileURLToPath(new URL('./adudir-keyframes.mjs', import.meta.url)), 'utf8'); // ADuDir: same sampler for preview/export/posters.
const BOX_KEYS = readFileSync(fileURLToPath(new URL('./adudir-box-keys.mjs', import.meta.url)), 'utf8'); // ADuDir (#8): a clip's box over time.
const PAGE_SFX = readFileSync(fileURLToPath(new URL('./adudir-page-sfx.mjs', import.meta.url)), 'utf8'); // ADuDir: a page's own sound effects.
const FRAME_VIDEO = readFileSync(fileURLToPath(new URL('./adudir-frame-video.mjs', import.meta.url)), 'utf8'); // ADuDir: an editor's preview video from decoded frames.
const FRAME_WORKER = readFileSync(fileURLToPath(new URL('./adudir-frame-worker.mjs', import.meta.url)), 'utf8'); // ADuDir: and its decoding worker.
/* ADuDir: Mediabunny (MPL-2.0, licenses/mediabunny.txt), unmodified, at a fixed version: the frame videos' demuxer.
   Read when first asked for and checked against its hash: never served altered. */
const MEDIABUNNY = { file: 'vendor/mediabunny-1.47.0.min.mjs', sha256: 'd7d59487cb0bc042e3b125fc5afe71a83da680b135bc70a94f26ccf90a39196f', bytes: null };
function mediabunnyBytes() {
  if (MEDIABUNNY.bytes) return MEDIABUNNY.bytes;
  const bytes = readFileSync(fileURLToPath(new URL(`./${MEDIABUNNY.file}`, import.meta.url)));
  if (createHash('sha256').update(bytes).digest('hex') !== MEDIABUNNY.sha256) throw new Error(`${MEDIABUNNY.file} does not match its hash`);
  return (MEDIABUNNY.bytes = bytes);
}
/**
 * ADuDir: the machine's memory pressure as the frame videos' budget follows it ('normal', 'warn', 'critical'): macOS
 * says it (kern.memorystatus_vm_pressure_level 1/2/4); elsewhere free memory under 10 % / 4 % of it. Read at most
 * every two seconds.
 */
let pressure = { at: 0, level: 'normal' };
export function memoryPressure() {
  if (Date.now() - pressure.at < 2000) return Promise.resolve(pressure.level);
  const byFree = () => { const free = freemem() / totalmem(); return free < 0.04 ? 'critical' : free < 0.1 ? 'warn' : 'normal'; };
  return new Promise((done) => {
    if (process.platform !== 'darwin') { done(byFree()); return; }
    execFile('/usr/sbin/sysctl', ['-n', 'kern.memorystatus_vm_pressure_level'], { timeout: 1000 }, (e, out) => {
      const n = Number(String(out).trim());
      done(e || !Number.isFinite(n) ? byFree() : n >= 4 ? 'critical' : n >= 2 ? 'warn' : 'normal');
    });
  }).then((level) => { pressure = { at: Date.now(), level }; return level; });
}

/**
 * The start of a film, before the timeline takes its clips over: nothing shows, a page clip has the stage's size to
 * lay itself out for while it loads (the timeline then places every clip on the element itself), and a video or sound
 * clip loads nothing as it is read (the timeline gives a video its file when the playhead comes near it): a film of a
 * hundred clips would otherwise open a hundred files at once, and its first frame wait behind them.
 */
const filmStart = (stage) => `<style>html,body{margin:0;overflow:hidden}:where(body){background:#000}`
  + `body>section{display:contents}body>section>:is(iframe,video,img,audio){position:absolute;left:0;top:0;margin:0;visibility:hidden}`
  + `body>section>iframe{border:0;width:${stage.w}px;height:${stage.h}px}:where(body>section>:is(video,img)){object-fit:contain}</style>`
  + `<script>${HOLD_MEDIA}</script>`
  + `<script type="module" src="__film/timeline.mjs"></script>`;
/* a clip's <video> or <audio> as the parser makes it: no loading (a media element starts loading in a task after its
   src is set; this runs before, at the end of the parser's task) */
const HOLD_MEDIA = `(()=>{const o=new MutationObserver((list)=>{for(const m of list)for(const n of m.addedNodes)if((n.localName==='video'||n.localName==='audio')&&n.parentNode?.localName==='section')n.preload='none'});o.observe(document,{childList:true,subtree:true});document.addEventListener('DOMContentLoaded',()=>o.disconnect(),{once:true})})();`;

/** bytes: the most of a media file one answer to an open range carries (see folderFiles) */
export const MEDIA_PIECE = 1 << 20;

/** media served without a type of its own (phones' and cameras' .mov, and the like): pieced as the typed ones are */
const MEDIA_EXTS = new Set(['.mov', '.m4v', '.mkv', '.mxf', '.avi', '.mts', '.m2ts', '.3gp', '.aif', '.aiff', '.caf']);
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.gif': 'image/gif', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.wav': 'audio/wav',
  '.aac': 'audio/aac', '.ogg': 'audio/ogg', '.oga': 'audio/ogg', '.opus': 'audio/ogg', '.flac': 'audio/flac',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.woff2': 'font/woff2', '.woff': 'font/woff',
  '.ttf': 'font/ttf', '.otf': 'font/otf', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.wasm': 'application/wasm',
  '.glsl': 'text/plain', '.txt': 'text/plain',
};

export function isDirectAudioFile(file) {
  return TYPES[extname(file).toLowerCase()]?.startsWith('audio/') ?? false;
}

/** Keep open media ranges bounded so a paused video cannot hold a browser connection indefinitely. */
function sendByteRange(req, res, headers, file, size, send) {
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
  if (!range || (!range[1] && !range[2])) return false;
  const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
  const type = headers['content-type'];
  const media = type.startsWith('video/') || type.startsWith('audio/') || MEDIA_EXTS.has(extname(file).toLowerCase());
  const limit = range[1] && !range[2] && media ? start + MEDIA_PIECE - 1 : Infinity;
  const end = Math.min(range[1] && range[2] ? Number(range[2]) : Infinity, size - 1, limit);
  if (start > end || start >= size) {
    res.writeHead(416, { ...headers, 'content-range': `bytes */${size}` }).end();
  } else {
    res.writeHead(206, { ...headers, 'content-range': `bytes ${start}-${end}/${size}`, 'content-length': end - start + 1 });
    send(start, end);
  }
  return true;
}

/**
 * A handler that serves the files of `root` for one request, at `path` (the part of the URL inside the folder): HTML
 * with `inject` put before any page script (unless `?film-host=0`, the page as a visitor sees it), media with ranges.
 * `headers` go on every response (a host adds its own policy); the film (composition.html) is played by the built-in
 * timeline, and gets `timelineInject` instead of `inject` (a host that drives it, like Studio, adds its bridge there). Returns false when the path is not inside
 * `root`, or leads out of it through a link.
 * `swap(file)` may name another file to serve in a file's place (a render's fast-seeking copy of a video, seekable.mjs;
 * the preview's proxy of heavy footage, studio/server/proxies.mjs); not for `?film-facts`, which asks what the file is.
 * `missed(file)` is told of a file in the folder asked for and not there, or refused (a link out of the folder): a
 * render keys its chunks on those too, as the page would draw otherwise once the file is there (render-resume.mjs).
 * @param {string} root @param {{ inject?: string, timelineInject?: string, headers?: Record<string, string>, swap?: (file: string) => string | null, missed?: (file: string) => void, pageHtml?: (html: string) => string, seen?: (file: string, referer: string | null) => void }} [options]
 */
export function folderFiles(root, { inject = `<script>${HOST_FLAG}</script>`, timelineInject = inject, headers: extraHeaders = {}, swap, missed, pageHtml, seen, gate } = {}) {
  root = resolve(root);
  const vendored = new Set();
  const hostedHtml = (html, rel) => {
    const film = rel === `/${FILM_FILE}` || rel.endsWith(`/${FILM_FILE}`);
    const start = film ? timelineInject + filmStart(readFilmFile(html).doc?.stage ?? DEFAULT_STAGE) : inject;
    return injectFirst(film ? holdPages(html) : pageHtml?.(html) ?? html, start);
  };
  return (req, res, path, query) => {
    /* beside any film, wherever in the folder it is (its page asks for them relative to itself) */
    if (path.endsWith('/__film/timeline.mjs')) {
      // the built-in timeline: plays a composition.html (see timeline.mjs)
      res.writeHead(200, { ...extraHeaders, 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' }).end(TIMELINE);
      return true;
    }
    if (path.endsWith('/__film/project-format.mjs')) {
      res.writeHead(200, { ...extraHeaders, 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' }).end(PROJECT_FORMAT);
      return true;
    }
    if (path.endsWith('/__film/film-doc.mjs')) {
      res.writeHead(200, { ...extraHeaders, 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' }).end(FILM_DOC);
      return true;
    }
    if (path.endsWith('/__film/overrides.mjs')) {
      res.writeHead(200, { ...extraHeaders, 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' }).end(OVERRIDES);
      return true;
    }
    /* ADuDir: a shared library at a fixed version (adudir-libs.mjs): checked against its manifest, and the project
       using it gets its own copy in vendor/ the first time (so it goes anywhere and renders offline) */
    const lib = /\/__film\/lib\/([a-z0-9][a-z0-9-]{0,63})\/(\d+\.\d+\.\d+)\.mjs$/.exec(path);
    if (lib) {
      let file = null, problem = '';
      try { file = libFile(lib[1], lib[2]); } catch (e) { problem = e.message; }
      if (!file) { res.writeHead(problem ? 500 : 404, { ...extraHeaders, 'content-type': 'text/plain; charset=utf-8' }).end(problem || `${lib[1]}@${lib[2]} is not built into ADu Director (adu-motion lib list)`); return true; }
      if (existsSync(join(root, FILM_FILE)) && !vendored.has(`${lib[1]}@${lib[2]}`)) {
        vendored.add(`${lib[1]}@${lib[2]}`);
        try { vendorLib(root, lib[1], lib[2]); } catch { /* said by adu-motion lib and audit; serving goes on */ }
      }
      res.writeHead(200, { ...extraHeaders, 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' }).end(file.bytes);
      return true;
    }
    if (path.endsWith('/__film/film-params.mjs')) { // ADuDir R6: pure, static runtime a page imports; never project-authored code.
      res.writeHead(200, { ...extraHeaders, 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' }).end(FILM_PARAMS);
      return true;
    }
    if (path.endsWith('/__film/adudir-volume-envelope.mjs')) {
      res.writeHead(200, { ...extraHeaders, 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' }).end(VOLUME_ENVELOPE);
      return true;
    }
    if (path.endsWith('/__film/adudir-dissolve.mjs')) {
      res.writeHead(200, { ...extraHeaders, 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' }).end(DISSOLVE);
      return true;
    }
    if (path.endsWith('/__film/adudir-clip-motion.mjs')) { // ADuDir: pure, static runtime; never project-authored code.
      res.writeHead(200, { ...extraHeaders, 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' }).end(CLIP_MOTION);
      return true;
    }
    if (path.endsWith('/__film/adudir-flip.mjs')) { // ADuDir: pure, static runtime; never project-authored code.
      res.writeHead(200, { ...extraHeaders, 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' }).end(FLIP);
      return true;
    }
    if (path.endsWith('/__film/adudir-canvas-fill.mjs')) { // ADuDir: pure, static runtime; never project-authored code.
      res.writeHead(200, { ...extraHeaders, 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' }).end(CANVAS_FILL);
      return true;
    }
    if (path.endsWith('/__film/adudir-beat-fx.mjs')) { // ADuDir: pure, static runtime; never project-authored code.
      res.writeHead(200, { ...extraHeaders, 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' }).end(BEAT_FX);
      return true;
    }
    if (path.endsWith('/__film/adudir-grade.mjs')) { // ADuDir: pure, static runtime; never project-authored code.
      res.writeHead(200, { ...extraHeaders, 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' }).end(GRADE);
      return true;
    }
    if (path.endsWith('/__film/adudir-chroma-key.mjs')) { // ADuDir: pure, static runtime; never project-authored code.
      res.writeHead(200, { ...extraHeaders, 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' }).end(CHROMA_KEY);
      return true;
    }
    if (path.endsWith('/__film/adudir-speed-ramp.mjs')) { // ADuDir: pure, static runtime; never project-authored code.
      res.writeHead(200, { ...extraHeaders, 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' }).end(SPEED_RAMP);
      return true;
    }
    if (path.endsWith('/__film/adudir-box-keys.mjs')) { // ADuDir (#8): pure, static runtime; never project-authored code.
      res.writeHead(200, { ...extraHeaders, 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' }).end(BOX_KEYS);
      return true;
    }
    if (path.endsWith('/__film/adudir-keyframes.mjs')) { // ADuDir: pure, static runtime; never project-authored code.
      res.writeHead(200, { ...extraHeaders, 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' }).end(KEYFRAMES);
      return true;
    }
    if (path.endsWith('/__film/stack.html')) { // ADuDir (EP41 R8): a blurred render's moments drawn over each other (adudir-sample-stack.mjs).
      res.writeHead(200, { ...extraHeaders, 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }).end(injectFirst(STACK_PAGE, inject));
      return true;
    }
    if (path.endsWith('/__film/adudir-frame-video.mjs')) { // ADuDir: static runtime of an editor's preview; never project-authored code.
      res.writeHead(200, { ...extraHeaders, 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' }).end(FRAME_VIDEO);
      return true;
    }
    if (path.endsWith('/__film/adudir-frame-worker.mjs')) { // ADuDir: static runtime of an editor's preview; never project-authored code.
      res.writeHead(200, { ...extraHeaders, 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' }).end(FRAME_WORKER);
      return true;
    }
    if (path.endsWith('/__film/mediabunny-1.47.0.mjs')) {
      let bytes = null, problem = '';
      try { bytes = mediabunnyBytes(); } catch (e) { problem = /** @type {Error} */ (e).message; }
      if (!bytes) { res.writeHead(500, { ...extraHeaders, 'content-type': 'text/plain; charset=utf-8' }).end(problem); return true; }
      res.writeHead(200, { ...extraHeaders, 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'max-age=3600' }).end(bytes);
      return true;
    }
    if (path.endsWith('/__film/memory')) { // ADuDir: the frame videos' budget follows the machine's memory pressure.
      void memoryPressure().then((level) => res.writeHead(200, { ...extraHeaders, 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify({ level })));
      return true;
    }
    if (path.endsWith('/__film/adudir-page-sfx.mjs')) { // ADuDir: pure, static runtime; never project-authored code.
      res.writeHead(200, { ...extraHeaders, 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' }).end(PAGE_SFX);
      return true;
    }
    /* ADuDir: a sound of ADu Director's library a page declares (adudir-page-sfx.mjs), served from the library beside any film */
    const libraryId = librarySfxId(path);
    if (libraryId) {
      const file = libraryFile(libraryId);
      if (!file) { res.writeHead(404, extraHeaders).end(`no sound ${libraryId} in the library`); return true; }
      return folderFiles(dirname(file), { headers: extraHeaders })(req, res, `/${basename(file)}`, query);
    }
    if (path.endsWith('/__film/cues.json')) {
      /* ADuDir (EP41 P1): the film's cues and its voice clips' words (adudir-cues.mjs), for its pages: worked out from
         the film beside it now (its cues.json, its clips' .vtt and .beats.json), so a rewritten line is heard at once */
      const answer = (status, value) => res.writeHead(status, { ...extraHeaders, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }).end(JSON.stringify(value));
      let rel;
      try { rel = decodeURIComponent(path.slice(0, -'__film/cues.json'.length)); } catch { return answer(400, { error: 'bad address' }); }
      const dir = normalize(join(root, rel));
      if ((dir !== root && !dir.startsWith(root + sep)) || rel.includes('\\') || rel.includes('\0')) return answer(400, { error: 'bad address' });
      try {
        const read = readFilmFile(readFileSync(join(dir, FILM_FILE), 'utf8'));
        if (!read.doc) return answer(200, { cues: [], lines: {}, problems: read.problems });
        return answer(200, readCueFacts(dir, read.doc));
      } catch (e) { return answer(200, { cues: [], lines: {}, problems: [/** @type {Error} */ (e).message] }); }
    }
    if (path.endsWith('/__film/frame-duration')) {
      /* how long a video's frames last, for the timeline's exact frames (`?of=` the video's address; under Studio's prefix,
         found in the folder as the still is: withinMount) */
      /* 总指挥 11-16 (Windows W0055, before the final package): under Studio's prefix not looked up (as before bbcbbdd04): a
         page there would wait for a long original's every packet before its first frame */
      const file = fileInRoot(root, query?.get('of') ?? '');
      const answer = (timing) => res.writeHead(200, { ...extraHeaders, 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(timing ?? { seconds: null, end: null }));
      if (!file) answer(null);
      /* vfr-last-frame 11-16: the frames of what the browser plays in the file's place (a render's seekable copy, a
         preview's proxy), not of the file: a copy re-encoded at its nominal rate ends where its own frames end (W0009,
         JAWN0110.MOV on Windows: its copy, each frame put on the 1/30 s grid, ended 0.0083 s before the original, and
         the moment asked between the two ends had no frame), and says its own frames' lengths (B-frames). The clip's
         own length (the timeline's mediaEnd) stays the file's: `film-facts` asks the file itself */
      else void frameTiming(swap?.(file) ?? file).then(answer);
      return true;
    }
    if (path.endsWith('/__film/still')) {
      /* ADuDir (总指挥 11-16): a video's frame decoded by ffmpeg, for a picture drawn to be looked at whose video frame did
         not come from the browser (HEVC on Windows: adudir-still-frame.mjs); the file itself, never a stand-in */
      const file = fileInRoot(root, withinMount(req, path, query?.get('of') ?? '')), at = Number(query?.get('t'));
      if (!file || !Number.isFinite(at) || at < 0) { res.writeHead(400, extraHeaders).end('a still needs ?of=<video> and t=<seconds>'); return true; }
      void stillFrame(file, at).then(
        (bytes) => res.writeHead(200, { ...extraHeaders, 'content-type': 'image/jpeg', 'cache-control': 'no-store' }).end(bytes),
        (e) => res.writeHead(422, { ...extraHeaders, 'content-type': 'text/plain; charset=utf-8' }).end(String(/** @type {Error} */ (e)?.message ?? e)));
      return true;
    }
    let rel = decodePath(path);
    /* an address speaks in `/`: a `\` in it (escaped as %5C) would be a separator on Windows, past every check */
    if (rel.includes('\\') || rel.includes('\0')) { res.writeHead(400, extraHeaders).end('bad address'); return true; }
    if (rel.endsWith('/')) rel += 'index.html';
    const asked = normalize(join(root, rel));
    if (asked !== root && !asked.startsWith(root + sep)) return false;
    /* ADuDir (EP41, incremental render): each file asked for, and by which page (its referer), there or not */
    seen?.(asked, req.headers.referer ?? null);
    /* ADuDir C19 phase 2: a closed template's file (adudir-sealed.mjs), opened by the desktop for this request only; a
       render's own browser says the gate (`gate`), anything else on this machine asking this port gets nothing */
    const sealed = sealedFile(root, asked);
    if (sealed) {
      const access = sealedAccess();
      if (!access || (gate && req.headers[SEALED_GATE_HEADER] !== gate)) { missed?.(asked); res.writeHead(404, extraHeaders).end('not found'); return true; }
      const type = TYPES[extname(asked).toLowerCase()] ?? 'application/octet-stream';
      const injectHtml = type.startsWith('text/html') && query?.get('film-host') !== '0';
      const headers = { ...extraHeaders, 'content-type': type, 'cache-control': 'no-store',
        ...(injectHtml ? {} : { 'accept-ranges': 'bytes' }) };
      if (req.method === 'HEAD') {
        if (!injectHtml && Number.isSafeInteger(sealed.file.bytes) && sealed.file.bytes >= 0) headers['content-length'] = sealed.file.bytes;
        res.writeHead(200, headers).end();
        return true;
      }
      access.read(root, sealed.path).then((bytes) => {
        if (res.destroyed) return;
        if (injectHtml) {
          const html = bytes.toString('utf8');
          res.writeHead(200, headers).end(hostedHtml(html, rel));
          return;
        }
        if (sendByteRange(req, res, headers, asked, bytes.length, (start, end) => res.end(bytes.subarray(start, end + 1)))) return;
        res.writeHead(200, { ...headers, 'content-length': bytes.length }).end(bytes);
      }, (e) => {
        if (res.destroyed || res.headersSent) return;
        const said = String(e?.message ?? e);
        /* c5 11-12: Studio's preview (no gate: a render's browser always has one, and fails as before) shows why the
           template's part is not there, as a page in its place; the person's own layers play on around it */
        if (!gate && type.startsWith('text/html')) {
          const text = said.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);
          res.writeHead(200, { ...headers, 'content-type': 'text/html; charset=utf-8' }).end(`<!doctype html><meta charset="utf-8"><body style="margin:0;display:grid;place-items:center;height:100vh;background:#111;color:#ddd;font:20px/1.6 system-ui,sans-serif;padding:0 8%;text-align:center"><p data-adudir-sealed-unavailable>${text}</p></body>`);
          return;
        }
        res.writeHead(502, { ...extraHeaders, 'content-type': 'text/plain; charset=utf-8' }).end(said);
      });
      return true;
    }
    try { statSync(asked); } catch { missed?.(asked); res.writeHead(404, extraHeaders).end('not found'); return true; }
    // a link out of the folder is not followed: a film from elsewhere can bring one to any of the person's files. Only
    // media the person linked is (src/media-links.mjs)
    let inRoot = false;
    try { inRoot = within(realpathSync(root), realpathSync(asked)) || readableLink(root, asked); } catch { /* gone meanwhile */ }
    if (!inRoot) { missed?.(asked); return false; }
    /* what a file is (its length and size: `film-facts`) is the file's own, never its copy's */
    const file = (query?.has('film-facts') ? null : swap?.(asked)) ?? asked;
    /* upstream #447: given up while what serves it was being made (a media element that seeked on, a page closed; the
       sound route awaits its copy first): nothing to send */
    if (res.destroyed) return true;
    let stat;
    try { stat = statSync(file); } catch { res.writeHead(404, extraHeaders).end('not found'); return true; }
    if (stat.isDirectory()) { res.writeHead(302, { ...extraHeaders, location: `${path}/` }).end(); return true; }
    const type = TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream';
    const headers = { ...extraHeaders, 'content-type': type, 'cache-control': 'no-store', 'accept-ranges': 'bytes' };
    /* a HEAD has no body (the browser cancels one that brings it) */
    if (req.method === 'HEAD' && query?.has('film-facts') && isIsoMovieFile(file)) {
      void movieClockOf(file).then(clock => {
        if (res.destroyed) return;
        const timing = clock ? {
          'x-adudir-movie-start': clock.start, 'x-adudir-movie-end': clock.end,
          'access-control-expose-headers': 'x-adudir-movie-start, x-adudir-movie-end',
        } : {};
        res.writeHead(200, { ...headers, ...timing }).end();
      });
      return true;
    }
    if (req.method === 'HEAD') { res.writeHead(200, headers).end(); return true; }
    if (type.startsWith('text/html') && query?.get('film-host') !== '0') {
      res.writeHead(200, headers).end(hostedHtml(readFileSync(file, 'utf8'), rel));
      return true;
    }
    if (sendByteRange(req, res, headers, file, stat.size, (start, end) => {
      pipeline(createReadStream(file, { start, end }), res, () => {});
    })) return true;
    res.writeHead(200, { ...headers, 'content-length': stat.size });
    // ADuDir: a cancelled preview is normal; pipeline owns both sides and handles its expected error.
    pipeline(createReadStream(file), res, () => {});
    return true;
  };
}

const within = (folder, path) => path === folder || path.startsWith(folder.endsWith(sep) ? folder : folder + sep);

/** The file an address names inside `root` (not through a link out of it, but for media the person linked), or null. */
/**
 * 总指挥 11-16 (Windows W0039 #3: the version compare's pictures asked for a still and got 400): a page served under a
 * prefix (Studio's pages, `/p/<token>/…`: the folder is `path` there) names its video by its own address, prefix and all;
 * that address within the folder. A page served from the folder's root (look) names it as it is.
 * @param {import('node:http').IncomingMessage} req @param {string} path @param {string} address
 */
export function withinMount(req, path, address) {
  let full;
  try { full = new URL(req.url ?? '/', 'http://host').pathname; } catch { return address; }
  const mount = full.endsWith(path) ? full.slice(0, full.length - path.length) : '';
  return mount && address.startsWith(`${mount}/`) ? address.slice(mount.length) : address;
}

function fileInRoot(root, address) {
  let rel = decodePath(address);
  if (!rel.startsWith('/') || rel.includes('\\') || rel.includes('\0')) return null;
  const file = normalize(join(root, rel));
  if (!file.startsWith(root + sep)) return null;
  try { return (within(realpathSync(root), realpathSync(file)) || readableLink(root, file)) && statSync(file).isFile() ? file : null; } catch { return null; }
}

/** @type {Map<string, Promise<{seconds: number, end: number | null, start?: number} | null>>} */
const frameDurations = new Map();
/* s: how much of a video's end is always read for its irregular frames (vfr-last-frame 11-16) */
const TAIL_READ_SEC = 1;
/**
 * How long a video's frames last on average (ffprobe's frame rate), once per version of the file; null when ffprobe
 * cannot tell (no ffprobe, no video stream).
 * @param {string} file
 */
function frameTiming(file) {
  let key;
  try { const stat = statSync(file); key = `${file}\0${stat.size}\0${stat.mtimeMs}`; } catch { return Promise.resolve(null); }
  if (!frameDurations.has(key)) {
    frameDurations.set(key, new Promise((done) => {
      execFile('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=avg_frame_rate,r_frame_rate,start_time,duration:format=format_name', '-of', 'json', file],
        { timeout: 20_000, windowsHide: true }, (error, stdout) => {
          if (error) { frameDurations.delete(key); done(null); return; }
          let info;
          try { info = JSON.parse(String(stdout)); } catch { /* nothing to read */ }
          const stream = info?.streams?.[0];
          const rates = [stream?.avg_frame_rate, stream?.r_frame_rate].map((r) => String(r ?? '').split('/').map(Number))
            .map(([n, d]) => (n > 0 && d > 0 ? n / d : 0));
          const rate = rates.find((r) => r > 0 && r <= 1000);
          const duration = Number(stream?.duration), start = Number(stream?.start_time ?? 0);
          const head = Number.isFinite(start) && start > 0 && info?.format?.format_name?.split(',').includes('mov') ? { start } : {};
          const end = duration > 0 && Number.isFinite(duration) && Number.isFinite(start) ? start + duration : null;
          if (!rate) { done(null); return; }
          /* c5 11-12 (IMG_7907): an iPhone clip of variable frame rate drops frames now and then; a moment asked inside
             such a gap shows the frame before it (as a player does), and the timeline is told where the gaps are. A
             clip of one frame rate (average = nominal) is not looked at: its timing is as before */
          const [avg, nominal] = rates;
          /* vfr-last-frame 11-16 (JAWN0110.MOV, Windows: 29.9987 fps over 188.94 s, not "dropped"): a file of one frame
             rate may still say a longer frame near its end (a re-encoded copy's B-frames), and the browser shows that
             frame for the last moments of the clip; its last second is read whatever the rate says */
          /* seek-enc-timebase 11-16 (W0009): an uneven video (a frame missing, or frames a quarter of a frame off the
             grid: adudir-frame-shape.mjs, the judgement its seekable copy is made by) has frames longer than the average
             one, which the timeline takes a frame's length for: one 5/600 s late lasts 1.25 frames, and a moment in its
             last quarter was refused (its seekable copy, its frames put on the grid, used to hide it). Its packets are
             read whole, and every frame longer than the average is told. A phone's steady clip (its average a hair off
             the nominal rate) is not uneven: its timing is as before */
          /* a render's seekable copy (served in the file's place, named for its content in the cache's seek folder):
             its shape is kept beside it, read once for good; a file played as it is (an original in a preview) is kept in the
             engine's cache by its version (adudir-frame-shape.mjs engineKeep), never in the person's folders */
          const copy = /[\\/]cache[\\/]seek[\\/][0-9a-f]{24}\.(mp4|webm)$/.exec(file);
          void frameShape(file, copy ? { dir: dirname(file), name: `copy-${basename(file, extname(file))}` } : undefined).then((shape) => {
            const uneven = Boolean(shape?.uneven);
            const whole = framesDropped(avg, nominal, duration) || uneven;
            const from = Number.isFinite(end) ? Math.max(0, end - TAIL_READ_SEC) : 0;
            if (!whole && !(from > 0)) { done({ seconds: 1 / rate, end, ...head }); return; }
            execFile('ffprobe', ['-v', 'error', '-select_streams', 'v:0', ...(whole ? [] : ['-read_intervals', `${from}%`]), '-show_entries', 'packet=pts_time,duration_time', '-of', 'csv=p=0', file],
              { timeout: 60_000, windowsHide: true, maxBuffer: 1 << 26 }, (failed, packets) => {
                const { gaps, long } = failed ? { gaps: [], long: [] } : frameGaps(String(packets), 1 / (nominal > 0 ? nominal : rate), uneven ? 1 / rate : undefined);
                done({ seconds: 1 / rate, end, ...head, ...(gaps.length ? { gaps } : {}), ...(long.length ? { long } : {}) });
              });
          });
        });
    }));
  }
  return frameDurations.get(key);
}

/**
 * Whether a video's average frame rate says frames are missing from its nominal one: by as much as half a frame over
 * its length. 23 11-13 (理小路 c039, 60 fps, 1402 frames in 23.38 s, one dropped at 16.25 s: average 59.957, 0.07% off
 * — under the 0.5% this asked before): its gap was never listed, a frame asked inside it was never taken for presented,
 * and the export stopped at 85% (video_frame_not_presented). Without a length, any difference over 0.01%.
 * @param {number} avg @param {number} nominal @param {number} duration seconds (NaN when unknown)
 */
export function framesDropped(avg, nominal, duration) {
  if (!(avg > 0 && nominal > 0)) return false;
  return Number.isFinite(duration) && duration > 0 ? Math.abs(avg - nominal) * duration >= 0.5 : Math.abs(avg - nominal) / nominal > 0.0001;
}

/**
 * A variable-frame-rate video's irregular frames, each as [its time, when it ends] (seconds, presentation times, in
 * order, at most 5000 of each): `gaps` where no frame comes for longer than its frames last (a dropped frame: the frame
 * before the gap to the next one), `long` a frame the file itself says lasts that long (its duration: Chromium shows
 * it so, another frame starting meanwhile or not).
 * @param {string} packets ffprobe's packet pts_time,duration_time, one a line (decode order) @param {number} interval the nominal frame interval
 * @param {number} [average] the average frame interval, for an uneven video
 */
/** at most this many gaps, and long frames, are told of one video */
const MAX_SPANS = 5000;
export function frameGaps(packets, interval, average) {
  /* a gap: no frame for longer than one and a half (or, told the average, longer than the average one, which the
     timeline takes a frame's length for: seek-enc-timebase 11-16) */
  const apart = average > 0 ? Math.min(interval * 1.5, average + 0.0005) : interval * 1.5;
  const frames = packets.split('\n').map((line) => line.split(',').map((v) => v.trim()))
    .filter(([t]) => t && t !== 'N/A').map(([t, d]) => [Number(t), Number(d)]).filter(([t]) => Number.isFinite(t)).sort((a, b) => a[0] - b[0]);
  /** @type {[number, number][]} */
  const gaps = [], long = [];
  let cut = false;
  for (let i = 0; i < frames.length; i++) {
    const [t, d] = frames[i];
    if (i + 1 < frames.length && frames[i + 1][0] - t > apart) { if (gaps.length < MAX_SPANS) gaps.push([t, frames[i + 1][0]]); else cut = true; }
    if (Number.isFinite(d) && d > interval * 1.5) { if (long.length < MAX_SPANS) long.push([t, t + d]); else cut = true; }
  }
  /* seek-enc-timebase 11-16: a frame after the last one told is taken by the average again; said, not silent */
  if (cut) console.warn(`adu-motion: more than ${MAX_SPANS} irregular frames in a video: only the first ${MAX_SPANS} are told to the timeline`);
  return { gaps, long };
}

/** The existing scalar API; the timeline additionally needs the picture's own end, not the audio/container end. */
export async function frameDuration(file) { return (await frameTiming(file))?.seconds ?? null; }

/**
 * Serve `root`. HTML gets the host flag injected before any page script;
 * ?film-host=0 serves the page untouched, as a visitor would see it.
 */
export function serve(root, { port = 0, swap, missed, seen } = {}) {
  const files = folderFiles(root, { swap, missed, seen, gate: sealedGate() });
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    if (!files(req, res, url.pathname, url.searchParams)) res.writeHead(403).end();
  });
  return new Promise((ok) => server.listen(port, '127.0.0.1', () => ok({
    server, url: `http://127.0.0.1:${server.address().port}`,
    close: () => new Promise((done) => { server.closeAllConnections?.(); server.close(() => done()); }),
  })));
}

/** Put `tag` before any script of the page: after <head> if there is one before the first script, else after the doctype. */
/**
 * The film's page clips served without loading: each <iframe>'s `src` is `data-film-src`. The timeline opens pages
 * itself, a few at a time and only those near the playhead in a film of many (it reads the clips from the file as
 * written); a page the parser had started loading would be cut short, a failed request to every host.
 * @param {string} html
 */
export function holdPages(html) {
  return html.replace(/<iframe\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi, (tag) => tag.replace(
    /(\s)([^\s=>"'/]+)(\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>"']+))?/g,
    (attr, space, name, value = '') => (name.toLowerCase() === 'src' ? `${space}data-film-src${value}` : attr),
  ));
}

export function injectFirst(html, tag) {
  const firstScript = html.search(/<script\b/i);
  const prefix = firstScript < 0 ? html : html.slice(0, firstScript);
  const head = /<head\b[^>]*>/i.exec(prefix);
  if (head) return html.slice(0, head.index + head[0].length) + tag + html.slice(head.index + head[0].length);
  const doctype = /^\s*<!doctype[^>]*>/i.exec(html);
  return doctype ? doctype[0] + tag + html.slice(doctype[0].length) : tag + html;
}

/**
 * ADuDir R8: a render's browsers draw as fast as they can, not at the screen's 60 Hz. Without these each frame waits
 * for two vsyncs to settle (the double requestAnimationFrame in seek) and two more for the screenshot: 50 ms of a
 * 1080p frame that takes 4 ms to draw. The double rAF stays, so a frame is still captured once it is on screen
 * (measured pixel-identical with and without these flags). For renders only: Studio's live preview keeps the clock.
 */
export const RENDER_LAUNCH_ARGS = Object.freeze(['--disable-gpu-vsync', '--disable-frame-rate-limit']);

/**
 * A browser for pages: Playwright's headless shell by default. It draws the same pixels as the full Chromium (WebGL
 * included), is the smaller download, starts inside agents'
 * OS sandboxes where the full Chromium cannot, and is the build Studio's engine uses — one browser on the machine.
 * A visible window needs the full Chromium (`headed`). A host may pick another build, add arguments and its own
 * environment.
 */
export async function launch({ headed = false, channel = headed ? 'chromium' : null, args: extra = [], env } = {}) {
  /* CanvasDrawElement: HTML-in-Canvas (drawElementImage, texElementImage2D), so a page can draw its own DOM into 2D or WebGL */
  /* ADuDir: sRGB, as the desktop app's monitor renders (electron/main-runtime.ts): filters worked out alike in both */
  /* upstream #370 (总负责 11-14: a stability fix before release): no Skia Graphite — with it, a 2D canvas drawing hundreds
     of strokes each through `ctx.filter = 'blur(…)'` had the GPU process take 7 to 9 GB for one frame (two such browsers
     froze a 16 GB Mac); without it, 400 MB, as fast. ADUDIR_RENDER_GRAPHITE=1 keeps it (only to compare the two). */
  const graphite = process.env.ADUDIR_RENDER_GRAPHITE === '1' ? [] : ['--disable-skia-graphite'];
  const args = ['--ignore-gpu-blocklist', '--enable-gpu-rasterization', ...graphite, '--autoplay-policy=no-user-gesture-required', '--hide-scrollbars', '--enable-blink-features=CanvasDrawElement', '--force-color-profile=srgb', ...extra];
  /* ADuDir: the desktop app ships its own headless Chromium (resources/motion-toolchain); use it when given */
  const executablePath = !headed && !channel && process.env.ADUDIR_MOTION_CHROMIUM ? process.env.ADUDIR_MOTION_CHROMIUM : undefined;
  const epoch = launchEpoch;
  const open = async (/** @type {string[]} */ angle) => {
    // ADuDir: register the probe too; cancellation cannot start a fallback or leave a late browser unowned.
    if (epoch !== launchEpoch) throw new FrameError('browser launch cancelled');
    /* upstream #370: a switch of no meaning to Chromium, so its process (and every one it starts) is found to be watched:
       one of them past a quarter of the machine's memory ends it (browser-memory.mjs) */
    const marker = `--adudir-browser=${randomUUID()}`;
    const browser = await chromium.launch({ ...(channel ? { channel } : {}), ...(executablePath ? { executablePath } : {}), headless: !headed, args: [...args, ...angle, marker], ...(env ? { env } : {}) });
    if (epoch !== launchEpoch) { await browser.close().catch(() => {}); throw new FrameError('browser launch cancelled'); }
    guard(browser, marker);
    LIVE.add(browser);
    browser.on('disconnected', () => LIVE.delete(browser));
    return browser;
  };
  // ADuDir: upstream #73/#74, preserving explicit ANGLE, native Chromium path and host environment.
  const browser = await (extra.some((a) => /^--use-angle(?:=|$)/.test(a)) ? open([])
    : process.platform === 'darwin' ? open(['--use-angle=metal'])
    : process.platform === 'win32' ? onWindows(open)
    : open([]));
  if (epoch !== launchEpoch) { await browser.close().catch(() => {}); throw new FrameError('browser launch cancelled'); }
  return browser;
}

/** ADuDir: upstream #74; Windows WARP (Microsoft Basic Render Driver) draws WebGL on the CPU too. */
export const SOFTWARE_GL = /swiftshader|llvmpipe|software|basic render/i;

/** The page's WebGL renderer as the driver names it; 'none' without WebGL. */
const readRenderer = () => {
  const gl = document.createElement('canvas').getContext('webgl2') || document.createElement('canvas').getContext('webgl');
  if (!gl) return 'none';
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
};

/** @param {import('playwright-core').Browser} browser */
async function rendererOf(browser) {
  const page = await browser.newPage();
  try { return await page.evaluate(readRenderer); } finally { await page.close(); }
}

/**
 * ADuDir: upstream #73. Probe Vulkan once on Windows, then share the selected backend across render workers.
 * Software, unavailable or crashed Vulkan falls back to Chromium's default, after closing the rejected probe.
 * @param {(browser: import('playwright-core').Browser) => Promise<string>} [renderer]
 */
export function vulkanFirst(renderer = rendererOf) {
  /** @type {Promise<string[]> | null} */
  let chosen = null;
  /** @param {(angle: string[]) => Promise<import('playwright-core').Browser>} open */
  return async (open) => {
    if (chosen) return open(await chosen);
    /** @type {(angle: string[]) => void} */
    let choose = () => {};
    chosen = new Promise(resolve => { choose = resolve; });
    const vulkan = ['--use-angle=vulkan'];
    const browser = await open(vulkan).catch(() => null);
    const gpu = browser ? await inTime(renderer(browser), 30_000, 'no renderer').catch(() => 'none') : 'none';
    if (browser && typeof gpu === 'string' && gpu.trim() && gpu !== 'none' && !SOFTWARE_GL.test(gpu)) {
      choose(vulkan);
      return browser;
    }
    await browser?.close().catch(() => {});
    choose([]);
    return open([]);
  };
}
const onWindows = vulkanFirst();

/** Every browser launch() opened and that is still open. */
const LIVE = new Set();
let launchEpoch = 0;
/** Close them all: what waits on one (a render, a poster) fails at once instead of never answering. */
export async function closeBrowsers() {
  launchEpoch++; // ADuDir: also retire launches/probes that have not returned yet.
  await Promise.allSettled([...LIVE].map((b) => b.close()));
}

/**
 * How long a film may take to be ready (its pages and media loaded) before that counts as failing. A film that says
 * how far it is (the built-in timeline counts its clips loaded, `__filmProgress`) may take as long as it needs, as
 * long as it gets further within this time.
 */
const READY_MS = 60_000;

/** How long a frame's picture may take once it is drawn. 总指挥 11-15: the engine's own tests (test/isolate-home.mjs) allow
 *  more, so a machine others keep busy does not fail them; everything else, as always, 30 s. */
const CAPTURE_MS = Number(process.env.ADUDIR_TEST_CAPTURE_MS) > 0 ? Number(process.env.ADUDIR_TEST_CAPTURE_MS) : 30_000;

/** A frame that threw inside the page: the film's fault, reported as such rather than as a crash of the tool. */
export class FrameError extends Error {}

/**
 * `work`, or a FrameError saying `why` once `ms` pass. The limit is kept here, not in the page: a page whose code
 * never yields (a loop that never ends) never runs its own timers either.
 * @template T @param {Promise<T>} work @param {number} ms @param {string} why @returns {Promise<T>}
 */
function inTime(work, ms, why) {
  let timer;
  const late = new Promise((_, fail) => { timer = setTimeout(() => fail(new FrameError(why)), ms); });
  /* given up on, it may still fail later: heard, so it cannot end the process */
  work.catch(() => {});
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

/**
 * `work` in `page`, or a FrameError saying `why` once `ms` pass without it getting further: a page that says how far
 * it is (`window.__filmProgress()`, a number that grows) has `ms` again each time it grows; one that does not has `ms`.
 * @template T @param {import('playwright-core').Page} page @param {Promise<T>} work @param {number} ms @param {string} why
 * @returns {Promise<T>}
 */
async function whileMoving(page, work, ms, why) {
  work.catch(() => {});
  let since = Date.now();
  let last = null;
  for (;;) {
    let timer;
    const tick = new Promise((done) => { timer = setTimeout(done, Math.min(1000, ms)); });
    const finished = await Promise.race([work.then(() => true, () => true), tick.then(() => false)]);
    clearTimeout(timer);
    if (finished) return work;
    /* a page whose code never yields does not answer either: that is no progress */
    const now = await inTime(page.evaluate(() => /** @type {any} */ (window).__filmProgress?.() ?? null), 1000, '').catch(() => null);
    if (now != null && now !== last) { last = now; since = Date.now(); }
    if (Date.now() - since >= ms) throw new FrameError(last == null ? why : `film.ready stopped: nothing more loaded in ${ms / 1000} s`);
  }
}

/** Why a page that ran out of time did: said when it no longer answers at all (its code still running). */
const stuck = async (/** @type {import('playwright-core').Page} */ page) =>
  (await inTime(page.evaluate(() => 0), 1000, '').then(() => false, () => true)) ? ' (the page is still running code: a loop that never ends?)' : '';

/**
 * ADuDir (EP42): page problems as one line each, the same message said once with where in the film it came
 * ("at 138.000 s" or "at 138.000–138.333 s, 21 frames"), the first ones first.
 * @param {{ message: string, t?: number }[]} problems
 */
export function problemSummary(problems) {
  /** @type {Map<string, { first?: number, last?: number, n: number }>} */
  const seen = new Map();
  for (const p of problems) {
    const s = seen.get(p.message) ?? { n: 0 };
    s.n++;
    if (Number.isFinite(p.t)) { s.first = Math.min(s.first ?? Infinity, /** @type {number} */ (p.t)); s.last = Math.max(s.last ?? -Infinity, /** @type {number} */ (p.t)); }
    seen.set(p.message, s);
  }
  const sec = (/** @type {number} */ t) => `${t.toFixed(3)} s`;
  return [...seen].map(([message, s]) => {
    if (s.first === undefined) return message;
    const where = s.first === s.last ? sec(s.first) : `${s.first.toFixed(3)}–${sec(/** @type {number} */ (s.last))}`;
    return `${message} (at ${where}${s.n > 1 ? `, ${s.n} frames` : ''})`;
  }).join('; ');
}

/** One web page in one browser tab. */
/**
 * A request cancelled because the document that asked for it is gone (its frame detached, or now showing another document:
 * a page put to rest is sent to about:blank): what it would have loaded is needed by no picture. @param {any} request
 * @param {string | undefined} askedFrom the frame's address when it was asked
 */
export function abortedElsewhere(request, askedFrom) {
  let frame;
  try { frame = request.frame(); } catch { return true; }
  if (!frame || frame.isDetached()) return true;
  return askedFrom !== undefined && frame.url() !== askedFrom;
}

/** The problems that stand when judged now (a load cancelled with the document that asked for it is not one). @param {{ problems: any[] }} film */
export const standingProblems = (film) => film.problems.filter((p) => !p.gone?.());

export class FilmPage {
  /** A closed page may leave a CDP screenshot unanswered. Its lifetime also bounds every drawing wait. */
  async drawing(work, timeoutMs, why) {
    let fail;
    const closed = new Promise((_, reject) => { fail = reject; });
    const stopped = () => fail(this.infrastructureFailure ?? Object.assign(new FrameError('Chromium page closed while drawing'),
      this.closing ? {} : { code: 'browser_disconnected' }));
    this.page.on('close', stopped);
    this.page.on('crash', stopped);
    this.browser.on('disconnected', stopped);
    try {
      if (this.closing || this.page.isClosed() || !this.browser.isConnected()) stopped();
      return await inTime(Promise.race([work, closed]), timeoutMs, why);
    } finally {
      this.page.removeListener('close', stopped);
      this.page.removeListener('crash', stopped);
      this.browser.removeListener('disconnected', stopped);
    }
  }

  static async open(browser, origin, entry, { stills = false, scale = 1, transparent = false, black = false, offline = false, network = {}, waitMs = 10_000, readyMs = READY_MS, viewport = { width: 1920, height: 1080 } } = {}) {
    const film = new FilmPage();
    film.problems = [];
    film.browser = browser;
    film.origin = origin;
    film.entry = entry;
    film.scale = scale;
    film.infrastructureFailure = null;
    film.closing = false;
    const disconnected = () => { if (!film.closing) film.infrastructureFailure ??= Object.assign(new FrameError('Chromium disconnected while drawing'), { code: 'browser_disconnected' }); };
    film.removeCrashListeners = () => browser.removeListener('disconnected', disconnected);
    browser.on('disconnected', disconnected);
    try {
    // ADuDir: responsive pages initialize in the same clip/stage viewport used by the live timeline.
    film.context = await browser.newContext({ viewport, deviceScaleFactor: scale, extraHTTPHeaders: { [SEALED_GATE_HEADER]: sealedGate() } });
    film.page = await film.context.newPage();
    film.page.on('crash', () => { film.infrastructureFailure ??= Object.assign(new FrameError('Chromium page crashed while drawing'), { code: 'browser_crashed' }); });
    const problems = film.problems;
    /* ADuDir (EP42): each problem keeps the film time being drawn when it came (`t`, seconds), so a failed export says where */
    const at = () => (Number.isFinite(film.drawingAt) ? { t: film.drawingAt } : {});
    film.page.on('pageerror', (e) => problems.push({ kind: 'error', message: e.message, ...at() }));
    film.page.on('console', (m) => { if (m.type() === 'error' && !/status of 404/.test(m.text())) problems.push({ kind: 'console', message: m.text(), ...at() }); }); // 404s are reported by URL below
    /* 总指挥 11-21（c7 测导出时撞到：约 80 帧处 net::ERR_ABORTED …/fonts/noto-serif-sc-700/117.woff2，导出停下）: a page put to rest
       (its iframe sent to about:blank after its clip) cancels what it was still loading — a font's next range among them — and
       that stopped the render though nothing on screen needed it. A font request keeps the document that asked for it; one
       aborted is said only if that document is still the one there when it is judged (abortedElsewhere) */
    const askedBy = new WeakMap();
    film.page.on('request', (r) => { if (r.resourceType() === 'font') { try { askedBy.set(r, r.frame().url()); } catch { /* no frame */ } } });
    film.page.on('requestfailed', (r) => {
      const why = r.failure()?.errorText ?? 'failed';
      if (why === 'net::ERR_ABORTED' && r.resourceType() === 'media') return; // media elements cancel range requests routinely
      if (why === 'net::ERR_ABORTED' && r.method() === 'HEAD') return; // a file's presence asked (timeline.mjs): its status is the answer
      if (why === 'net::ERR_BLOCKED_BY_CLIENT') return; // reported by the offline route with its reason
      const gone = why === 'net::ERR_ABORTED' && r.resourceType() === 'font' ? () => abortedElsewhere(r, askedBy.get(r)) : undefined;
      problems.push({ kind: 'request', message: `${why} ${r.url()}`, ...at(), ...(gone ? { gone } : {}) });
    });
    film.page.on('response', (r) => { if (r.status() >= 400 && !r.url().endsWith('/favicon.ico')) problems.push({ kind: 'request', message: `${r.status()} ${r.url()}`, ...at() }); });
    if (offline) {
      // A host that plays pages in an isolated surface with only some origins open (`network.allow`): probe them the
      // same way, so a page that reaches elsewhere fails here, with a reason, instead of later as a blank clip.
      // `network.fetch` may answer the open origins itself (a cache), so checking a page twice does not fetch twice.
      const allow = new Set(network.allow ?? []);
      await film.context.route((url) => !url.href.startsWith(origin + '/') && !/^(data|blob):/.test(url.protocol), async (route) => {
        const url = route.request().url();
        let at = '';
        try { at = new URL(url).origin; } catch { /* not a URL */ }
        if (!allow.has(at)) {
          problems.push({ kind: 'request', message: `web pages load only from their own folder${allow.size ? ` and ${[...allow].map((o) => o.replace('https://', '')).join(', ')}` : ''}: ${url}` });
          return route.abort('blockedbyclient');
        }
        if (!network.fetch) return route.continue();
        try {
          const answer = await network.fetch(url, route.request().headers());
          return route.fulfill({ status: answer.status, headers: answer.headers, body: answer.body });
        } catch (e) {
          problems.push({ kind: 'request', message: `could not load ${url}: ${e?.message ?? e}` });
          return route.abort('blockedbyclient');
        }
      });
    }
    /* a page that never loads is closed: its tab would go on running */
    /* 总指挥 11-16 (Windows #7): `stills` (look's pictures, never a render's): a video frame the browser cannot present is
       shown as ffmpeg decodes it (timeline.mjs film-still) */
    const address = new URL(entry, origin + '/'); if (stills) address.searchParams.set('film-still', 'ffmpeg');
    await film.page.goto(address.href, { waitUntil: 'load', timeout: 60_000 }).catch(async (e) => { await film.context.close(); throw e; });
    /* what else the page said, once (not what `said` already says), and failed files by their path in the folder */
    const failed = (said = '') => {
      const req = [...new Set(problems.filter((p) => p.kind === 'request').map((p) => p.message.replace(`${origin}/`, '')))]
        .filter((m) => !said.includes(m.slice(m.indexOf(' ') + 1)));
      /* by its first line: what is said is cut there */
      const err = problems.filter((p) => p.kind === 'error').map((p) => p.message.replace(/^Error: /, '')).filter((m) => !said.includes(m.split('\n')[0]));
      return `${err.length ? `; the page threw: ${err.join(' | ')}` : ''}${req.length ? `; failed to load: ${req.join(', ')}` : ''}`;
    };
    try {
      await film.page.waitForFunction(() => window.film && typeof window.film.frame === 'function', null, { timeout: waitMs, polling: 50 });
    } catch {
      await film.context.close();
      throw new FrameError(`window.film with a frame() function did not appear within ${waitMs / 1000} s${failed()}`);
    }
    /* a ready that never comes (a file that never loads, a loop that never ends) is said, rather than waited on for ever */
    film.meta = await whileMoving(film.page, film.page.evaluate(async (fallback) => {
      const a = window.film;
      await (typeof a.ready === 'function' ? a.ready() : a.ready);
      await document.fonts?.ready;
      /* a page without a size of its own, opened on its own, is 1920 × 1080 (inside a film it is the stage's); one
         without a duration has no end (null) */
      const sized = a.width != null || a.height != null;
      return { duration: a.duration ?? null, width: sized ? a.width : fallback.width, height: sized ? a.height : fallback.height, sized,
        /* an edit's sound, from the built-in timeline (a single page has none) */
        sounds: window.__filmSounds?.() ?? [] };
    }, viewport), readyMs, `film.ready did not finish within ${readyMs / 1000} s`).catch(async (e) => {
      const late = e instanceof FrameError ? await stuck(film.page) : '';
      await film.context.close();
      if (e instanceof FrameError) throw new FrameError(`${entry.startsWith('__film/') ? '' : `${entry}: `}${e.message}${late}${failed(e.message)}`);
      const why = String(e.message).replace(/^page\.evaluate: /, '').split('\n')[0].replace(/^Error: /, '');
      /* the built-in timeline says what failed in its own words; a page's own ready is named as such */
      throw new FrameError(`${entry.startsWith('__film/') ? why : `film.ready failed: ${why}`}${failed(why)}`);
    });
    if (film.meta.width > 0 && film.meta.height > 0) await film.page.setViewportSize({ width: film.meta.width, height: film.meta.height });
    film.cdp = await film.context.newCDPSession(film.page);
    // What a page does not paint is white by the browser's default: transparent for alpha exports, black where the
    // picture stands for the film (a moment with nothing below is black).
    if (transparent || black) await film.cdp.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: transparent ? 0 : 1 } });
    return film;
    } catch (error) {
      const failure = film.infrastructureFailure ?? error;
      await film.close().catch(() => {});
      throw failure;
    }
  }

  /** Draw t and wait until the picture is complete; a frame that never finishes fails after `timeoutMs`. */
  async seek(t, { timeoutMs = 60_000, exposure = null, layoutOnly = false } = {}) {
    this.drawingAt = t;
    const drawn = this.page.evaluate(async ([t, exposure, layoutOnly]) => {
      if (!window.film || typeof window.film.frame !== 'function') throw new Error('window.film.frame is gone (the page reloaded or replaced it)');
      /* ADuDir (EP41 F16): a moment of a blurred frame, and that frame's own time: the film shows that frame's clips */
      if (window.filmHost) window.filmHost.exposure = exposure;
      window.filmHost?.time?.(t);
      await window.film.frame(t);
      window.filmHost?.settle?.(t);
      /* W0017: laid out only (its videos' boxes measured, shownSizes): nothing to wait for but the layout */
      if (layoutOnly) { await new Promise((r) => requestAnimationFrame(() => r())); return; }
      /* 总指挥 11-17 (单页模板取帧时人像偶尔是黑圆): a picture the page shows at t that its frame just put on (a new src still
         loading) or has not decoded yet is waited for, as videos are below: each picture once per address, 5 s at most */
      const decoded = window.__filmPictures ??= new WeakMap();
      const showing = [...document.images].filter((im) => {
        const src = im.currentSrc || im.src;
        if (!src || decoded.get(im) === src || im.checkVisibility?.({ visibilityProperty: true }) === false) return false;
        const r = im.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight;
      });
      if (showing.length) await Promise.race([Promise.all(showing.map((im) => im.decode().catch(() => {}).then(() => { decoded.set(im, im.currentSrc || im.src); }))), new Promise((r) => setTimeout(r, 5000))]);
      // media the page moved but did not wait for: until the new frame is decoded, then until it is on screen
      // (`seeked` comes before the compositor shows the frame; captured then, it is still the previous one). One not
      // in the picture (hidden, or holding no file: a film's video away from t) is not waited for.
      await Promise.all([...document.querySelectorAll('video')].map((v) => (v.seeking || v.readyState < 2)
        && v.networkState !== v.NETWORK_EMPTY && v.checkVisibility?.({ visibilityProperty: true }) !== false
        ? new Promise((r) => {
          /* ADuDir (EP41 R8): or two frames drawn, when they come first (a headless browser's frame callback comes a second late: timeline.mjs mediaShown) */
          const shown = () => (typeof v.requestVideoFrameCallback === 'function' ? (v.requestVideoFrameCallback(() => r()), requestAnimationFrame(() => requestAnimationFrame(() => r())), setTimeout(r, 1000)) : r());
          v.addEventListener('seeked', shown, { once: true }); v.addEventListener('loadeddata', shown, { once: true }); setTimeout(r, 3000);
        })
        : null));
      // one frame commits style and layout; the capture after it draws a frame of its own, with every layer rasterized.
      // ADuDir (EP41 cold renders): it was two frames (the second to let filters and 3D finish rasterizing); with the
      // capture's own frame that second one drew nothing new: every shot of EP41 the same frame for frame (3D, video,
      // filters: s01b, s07b, s11), its shots a third faster to draw; three compositor frames a frame were what took the
      // browser's and the GPU process's time
      await new Promise((r) => requestAnimationFrame(() => r()));
    }, [t, exposure, layoutOnly]).catch((e) => {
      if (this.infrastructureFailure) throw this.infrastructureFailure;
      const why = String(e.message).replace(/^page\.evaluate: /, '').split('\n')[0].replace(/^Error: /, '');
      /* Keep the request's reason even when the frame error already names the file. */
      const origin = new URL(this.page.url()).origin;
      const failed = [...new Set(this.problems.filter((p) => p.kind === 'request').map((p) => p.message.replace(`${origin}/`, '').replace(/[?#]\S+$/, '')))]
        .filter((m) => !/^net::ERR_ABORTED /.test(m) && !why.includes(m));
      const errors = [...new Set(this.problems.filter((p) => p.kind === 'error').map((p) => p.message.split(/\r?\n/, 1)[0]))]
        .filter((m) => m && !why.includes(m)).slice(-3);
      /* the built-in timeline names the clip and its time itself */
      const said = /^clip "/.test(why) ? why : `frame(${Number(t.toFixed(3))}) threw: ${why}`;
      throw new FrameError(`${said}${errors.length ? ` (the page threw: ${errors.join(' | ')})` : ''}${failed.length ? ` (failed to load: ${failed.join(', ')})` : ''}`);
    });
    const why = `frame(${Number(t.toFixed(3))}) did not finish within ${timeoutMs / 1000} s`;
    await this.drawing(drawn, timeoutMs, why).catch(async (e) => { throw e.message === why ? new FrameError(`${why}${await stuck(this.page)}`) : e; });
  }

  /** PNG (or JPEG) of the viewport as composited. */
  async capture({ format = 'png', quality, region, width } = {}) {
    // Without a clip, headless Chromium returns CSS pixels; a clip at the device pixel ratio returns real pixels.
    // ADuDir: element previews crop the measured composited frame, without changing authored layout or DPR.
    const area = region ?? { x: 0, y: 0, width: this.meta.width, height: this.meta.height };
    if (![area.x, area.y, area.width, area.height].every(Number.isFinite) || area.x < 0 || area.y < 0 || area.width <= 0 || area.height <= 0 || area.x + area.width > this.meta.width + .01 || area.y + area.height > this.meta.height + .01) throw new Error('Invalid frame region');
    const scale = region ? Math.min(1, Math.max(32, Math.min(960, width ?? 160)) / Math.max(area.width, area.height)) : this.scale;
    const clip = { ...area, scale };
    // R8: PNG is lossless at any zlib level; the fast one takes a quarter of the time (alpha renders, 1080p: 205 → 58 ms)
    const { data } = await this.drawing(this.cdp.send('Page.captureScreenshot', { format, quality, clip, fromSurface: true, optimizeForSpeed: true }),
      CAPTURE_MS, `the picture did not come within ${CAPTURE_MS / 1000} s`).catch(error => { throw this.infrastructureFailure ?? error; });
    return Buffer.from(data, 'base64');
  }

  async gpu() {
    return this.page.evaluate(readRenderer);
  }

  async close() { this.closing = true; this.removeCrashListeners?.(); await this.context?.close(); }
}
