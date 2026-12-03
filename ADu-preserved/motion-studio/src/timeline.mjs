import { clipVolumeEnvelope } from './adudir-volume-envelope.mjs';
// The film: composition.html, played. The host serves composition.html with this module (and, before it, its own start, filmStart
// in host.mjs); the file's own elements are the clips: an <iframe> a web page, a <video>, an <img> a still, an
// <audio> a sound for the mix. Where each plays and sits is what film-doc.mjs reads in the file, the same reading
// Studio plays and exports by; how each looks is the file's own CSS. Track 0, the first <section>, is on top.
import { dissolvePairs, dissolvePresentation } from './adudir-dissolve.mjs';
import { boxAt, clipBoxKeys } from './adudir-box-keys.mjs'; // ADuDir (#8): a clip's box over time.
import { animationPose, clipAnimation, clipMotionProblems, composePose, crossFades, IDENTITY, isIdentity, poseCss, transitionPose } from './adudir-clip-motion.mjs'; // ADuDir: transitions and clip animation.
import { RAMP_ATTR, rampPoints, rampRate } from './adudir-speed-ramp.mjs'; // ADuDir: speed curves.
import { clipKey, keyDefs, keyedCss } from './adudir-chroma-key.mjs'; // ADuDir: chroma key.
import { clipFlip } from './adudir-flip.mjs'; // ADuDir: mirrored pictures.
import { clipFill, fillCanvasBox, paintFill } from './adudir-canvas-fill.mjs'; // ADuDir: canvas backgrounds.
import { beatFxPose, clipBeatFx, filmBeatTimes } from './adudir-beat-fx.mjs'; // ADuDir: beat effects.
import { clipGrade, gradeDefs, gradedCss } from './adudir-grade.mjs'; // ADuDir: colour grades.
import { LIBRARY_SFX_DIR, placePageSfx, readPageSfx } from './adudir-page-sfx.mjs'; // ADuDir: a page's own sound effects.
import { clipFade, clipSpan, clipTag, declarations, fadeGain, filmHead, fittedFade, kindOf, parseFilm, pictureRect, readFilmFile, sourceAt, MEDIA_RATE_MAX, MEDIA_RATE_MIN, mediaPlays } from './film-doc.mjs';
import { override, restore,beforeOverrideFrame } from './overrides.mjs';

/* the file as written (without what the host puts in it), read as every reader reads it */
const own = new URL(location.href);
own.searchParams.set('film-host', '0');
const ownText = await (await fetch(own, { cache: 'no-store' })).text();
const read = readFilmFile(ownText);
/* what the tracks and the stage are not (the styles, the fonts): changed, the film is loaded again, not changed in
   place. The stage is the viewport's size, and changes in place (see change) */
const VIEWPORT = /<meta\b[^>]*\bname\s*=\s*["']?viewport\b[^>]*>/i;
const styleOf = (text) => text.replace(VIEWPORT, '');
const head = styleOf(filmHead(ownText));
if (!read.doc) throw new Error(read.problems.length === 1 ? read.problems[0] : `composition.html has ${read.problems.length} problems:\n  ${read.problems.join('\n  ')}`);
let doc = read.doc;
/* the stage, the same object while the film is shown: an edit of its size changes it in place (see reshape) */
const stage = { ...doc.stage };
Object.assign(document.body.style, { width: stage.w + 'px', height: stage.h + 'px', margin: '0', overflow: 'hidden', position: 'relative' });
/* the clips' elements, in the order the file has them (the reading above checked that is all a track holds) */
const CLIP_TAGS = new Set(['iframe', 'video', 'img', 'audio']);
const sections = [...document.body.children].filter((el) => el.localName === 'section');
const elements = sections.map((s) => { s.style.display = 'contents'; return [...s.children].filter((el) => CLIP_TAGS.has(el.localName)); });
const url = (src) => new URL(src, location.href);
/* an editor's preview (`?film-missing=skip`) plays on past a clip whose file is not there: the clip keeps its time,
   but is neither loaded, drawn nor heard. Anything else (a check, an export) says the missing file and stops */
const SKIP_MISSING = new URL(location.href).searchParams.get('film-missing') === 'skip';
/* ADuDir (总指挥 11-16, Windows #7: 看画面 had no frame of a phone's HEVC video until its proxy was made): a picture drawn
   to be looked at (`?film-still=ffmpeg`: Studio's frames, never an export) shows a video frame the browser did not
   present as ffmpeg decodes it from the file (the host's __film/still), in the video's own place and fit */
const FILM_STILL = new URL(location.href).searchParams.get('film-still') === 'ffmpeg';
/** the frame of `v`'s file at `seconds` of its own, from the host, put where its picture goes */
async function showStill(v, seconds) {
  const src = url(v.currentSrc || v.getAttribute('src') || '');
  const address = new URL(`__film/still?of=${encodeURIComponent(src.pathname)}&t=${seconds.toFixed(3)}`, location.href).href;
  const picture = new Image();
  picture.src = address;
  await picture.decode();
  const look = getComputedStyle(v), fit = look.objectFit || 'contain';
  v.style.backgroundImage = `url("${address}")`;
  v.style.backgroundSize = fit === 'cover' ? 'cover' : fit === 'fill' ? '100% 100%' : fit === 'none' ? 'auto' : 'contain';
  v.style.backgroundPosition = look.objectPosition || '50% 50%';
  v.style.backgroundRepeat = 'no-repeat';
  v.dataset.filmStill = '1';
}
/** a frame the browser did not present, or a file it cannot decode at all (HEVC where it has no decoder) */
const stillable = (error) => error?.code === 'video_frame_not_presented' || error?.message === 'video_decode_failed';
/** the video's own frame came: no still over it */
function clearStill(v) {
  if (!v.dataset.filmStill) return;
  delete v.dataset.filmStill;
  for (const name of ['background-image', 'background-size', 'background-position', 'background-repeat']) v.style.removeProperty(name);
}
/** ADuDir: the length a missing, untrimmed video or sound keeps in an editor's preview (the editor's own guess). */
const MISSING_SECONDS = 5;
/*
 * ADuDir (track A, 11-12): an editor's preview (`?film-missing=skip`) asked for `film-decode=webcodecs` plays its video
 * clips from decoded frames (adudir-frame-video.mjs): play, a step or a jump shows its frame at the next refresh rather
 * than when the <video> has sought and started. Each clip's own <video> element still shows it (only what it plays
 * changes), so it looks as before; a clip the browser cannot play that way plays its file as before (`c.domOnly`). An
 * exact frame (an export's, `look`'s: draw(t, false)) never comes from frames: asked of a page playing from them, every
 * clip goes back to its file first (see dropFrames).
 */
const FRAME_DECODE = SKIP_MISSING && new URL(location.href).searchParams.get('film-decode') === 'webcodecs';
/** the film's frame videos (adudir-frame-video.mjs), or null: every video plays its file */
let frameVideos = null;
const framesLoaded = FRAME_DECODE
  ? import('./adudir-frame-video.mjs').then((m) => {
    if (!m.frameVideoSupport()) return;
    frameVideos = m.createFrameVideos({ worker: new URL('./adudir-frame-worker.mjs', import.meta.url).href, lib: new URL('./mediabunny-1.47.0.mjs', import.meta.url).href, memory: new URL('__film/memory', own).href,
      /* adudir-66 11-13: critically short of memory, or the decoder's worker gone: every clip plays its file again (the
         next frame drawn wakes each as a <video>), frames let go for good */
      giveUp: (why) => { window.__filmFramesGaveUp = why; queueMicrotask(() => { dropFrames(); window.__filmEditor?.redraw?.(); }); } });
    window.__filmFrames = () => frameVideos?.stats() ?? null;
  }).catch(() => {})
  : Promise.resolve();
const ready = (a) => Promise.resolve(typeof a.ready === 'function' ? a.ready() : a.ready);

/** A gate that runs what is given to it when fewer than `most` of its runs are going. */
function gate(most) {
  let busy = 0;
  const waiting = [];
  return async (fn) => {
    if (busy >= most) await new Promise((go) => waiting.push(go));
    busy++;
    try { return await fn(); } finally { busy--; waiting.shift()?.(); }
  };
}
/* a browser opens about six connections to one server: more files asked at once only wait behind each other */
const limited = gate(6);

/**
 * Each media file's own length and picture size, read once (the clips of one recording share it); null: unreadable.
 * Asked as `?film-facts`: a host that plays a lighter copy in a file's place (a proxy) answers this with the file.
 */
const factsBySrc = new Map();
function factsOf(src) {
  const href = url(src).href;
  if (!factsBySrc.has(href)) {
    factsBySrc.set(href, limited(async () => {
      const facts = new URL(href);
      facts.searchParams.set('film-facts', '1');
      const browser = new Promise((ok) => {
        /* A video element reads a sound's length too. It releases the file once read. */
        const m = document.createElement('video');
        m.preload = 'metadata'; m.muted = true;
        const done = (facts) => { m.removeAttribute('src'); m.load(); ok(facts); };
        m.onloadedmetadata = () => done({ duration: m.duration, w: m.videoWidth, h: m.videoHeight });
        m.onerror = () => done(null);
        m.src = facts.href;
      });
      if (facts.origin !== location.origin || !/\.(?:mp4|mov|m4v|3gp|3g2|mj2)$/i.test(facts.pathname)) return browser;
      // Chromium can report a relative duration for an ISO movie while its seeks use absolute timestamps.
      const movie = fetch(facts, { method: 'HEAD' }).then(response => {
        const start = Number.parseFloat(response.headers.get('x-adudir-movie-start') ?? '');
        const end = Number.parseFloat(response.headers.get('x-adudir-movie-end') ?? '');
        return response.ok && Number.isFinite(start) && Number.isFinite(end) && start >= 0 && end > start ? { start, end } : null;
      }).catch(() => null);
      const [media, clock] = await Promise.all([browser, movie]);
      if (!media || !clock) return media;
      return { ...media, movieStart: clock.start, duration: Math.max(Number.isFinite(media.duration) ? media.duration : 0, clock.end) };
    }));
  }
  return factsBySrc.get(href);
}

/**
 * Put a clip's element where film-doc's pictureRect says its picture lands in `box`. A page is drawn at its own size
 * (`c.nw` × `c.nh`) and scaled into place; a video or still is laid out at its box's size, so the file's CSS for it
 * (object-fit, border-radius, a mask) speaks in stage px. `c.w` × `c.h` is the element's own frame either way.
 * Everything that places it is written here, on the element itself: nothing in the file's CSS moves a clip.
 */
function place(c, box) {
  c.boxKeyed = null; // ADuDir (#8): placed anew; a keyed box is put on again at the next frame (keyedBox)
  const at = pictureRect(c.kind, { w: c.nw, h: c.nh }, stage, box);
  const page = c.kind === 'page';
  c.w = page ? c.nw : at.w; c.h = page ? c.nh : at.h;
  const k = page ? ` scale(${at.w / c.nw}, ${at.h / c.nh})` : '';
  /* ADuDir: mirrored about the middle of its box (adudir-flip.mjs), before its own size is put on */
  const [fx, fy] = clipFlip(c.row), flip = fx !== 1 || fy !== 1 ? ` scale(${fx}, ${fy})` : '';
  c.center = [at.x + at.w / 2, at.y + at.h / 2]; c.zoom = page ? at.w / c.nw : 1; c.frame = { w: at.w, h: at.h, r: at.r }; // ADuDir: where moveAt turns and sizes it, and the frame a camera move keeps.
  Object.assign(c.el.style, {
    position: 'absolute', left: '0', top: '0', right: 'auto', bottom: 'auto', margin: '0', translate: 'none', rotate: 'none', scale: 'none',
    width: c.w + 'px', height: c.h + 'px', transformOrigin: '0 0',
    transform: `translate(${at.x + at.w / 2}px, ${at.y + at.h / 2}px) rotate(${at.r}deg)${flip} translate(${-at.w / 2}px, ${-at.h / 2}px)${k}`,
  });
}

/**
 * A clip's own CSS on its element: only what changed, on the element as it is (rewritten whole, a playing video drops
 * the frame it shows). Its place is not in it: place() writes that.
 */
function wear(c, css, row = c.row) {
  /* ADuDir: a keyed clip (adudir-chroma-key.mjs) wears its key's filter first in its own (the reader has checked it) */
  let key = null, grade = null;
  try { key = c.kind === 'video' || c.kind === 'still' ? clipKey(row) : null; } catch { key = null; }
  /* ADuDir: and its colour grade (adudir-grade.mjs) after the key, before its look */
  try { grade = c.kind === 'video' || c.kind === 'still' ? clipGrade(row) : null; } catch { grade = null; }
  if (grade) { gradeDefs(document, grade); css = gradedCss(css, grade); }
  if (key) { keyDefs(document, key); css = keyedCss(css, key); }
  /* adudir-66 11-12 (2b): a video under an SVG filter (its grade, its key) is its own layer for the compositor. Without,
     among such clips coming on and going off every few frames (a rewind montage of one file, 1080p), Chromium now and
     then drew a video's new frame another way: its filter and the BT.709 display curve every other frame has both left
     out, the picture its file's own values (about 1 frame in 100 past the first few hundred; 9–10 levels darker in the
     mid-tones, the same at black and white). One the clip's CSS sets itself is left as it is */
  if (c.kind === 'video' && (grade || key) && !/(^|;)\s*will-change\s*:/i.test(css)) css = `${css.replace(/;?\s*$/, '')}; will-change: filter`;
  if (c.css === css) return;
  /* its own opacity may change: the fade is taken off, its base read again, and put back at once (a frame between
     showed the clip whole where its fade has it faint, as an inspector's value is dragged) */
  unfade(c);
  c.base = undefined;
  const before = new Map(declarations(c.css)), after = new Map(declarations(css));
  for (const prop of before.keys()) if (!after.has(prop)) c.el.style.removeProperty(prop);
  for (const [prop, value] of after) if (before.get(prop) !== value) c.el.style.setProperty(prop, value.replace(/\s*!important\s*$/i, ''));
  c.css = css;
  refade(c);
}

/** A clip's look, as the file says it (its class and its own CSS), then its place and whether it shows. */
function dress(c, row) {
  if (!c.el) return;
  if ((c.el.getAttribute('class') ?? '') !== (row.class ?? '')) { unfade(c); c.base = undefined; c.el.setAttribute('class', row.class ?? ''); refade(c); }
  wear(c, row.style ?? '', row);
  if (c.kind === 'page' && !c.el.style.border) c.el.style.border = '0';
  c.el.style.zIndex = String(doc.tracks.length - c.ti); // track 0 on top
  c.el.style.visibility = c.shown ? 'visible' : 'hidden';
  place(c, row.box);
}

/**
 * A clip's fades (SPEC §1): at `t` its picture shows `fadeGain` of its own opacity (its CSS's, `c.base`, read with
 * the fade off), set on its element with priority so no rule of the film's CSS hides it. Worked out from t alone.
 */
function fadeAt(c, t) {
  c.fadeT = t;
  const p = c.presentation;
  // ADuDir: a picture that moves through its transition keeps its own fades (`sight`); its move may fade it too.
  const k = (p ? fadeGain(t - p.at, p.end - p.at, p.sight ?? p.fade) : c.fade ? fadeGain(t - c.at, c.span.length, c.fade) : 1) * (c.pose?.o ?? 1);
  if (k >= 1) { unfade(c); return; }
  if (c.base == null) { unfade(c); c.base = Number(getComputedStyle(c.el).opacity); }
  c.el.style.setProperty('opacity', String(c.base * k), 'important');
  c.faded = true;
}
/** The fade of a clip on screen, as at the moment it was last drawn (its look or its fades changed since). */
function refade(c) {
  if (c.shown && c.fadeT != null) fadeAt(c, c.fadeT);
}
/** The clip's own opacity back on its element, as its CSS says it. */
function unfade(c) {
  if (!c.faded) return;
  const own = new Map(declarations(c.css)).get('opacity');
  if (own) c.el.style.setProperty('opacity', own.replace(/\s*!important\s*$/i, ''));
  else c.el.style.removeProperty('opacity');
  c.faded = false;
}

/* ADuDir (总负责 11-13, #8): a clip's box over time (adudir-box-keys.mjs): placed by its box at t, and its corners, when
   either changed since the last frame drawn; a clip without box keys is left as dress placed it */
function keyedBox(c, t) {
  if (!c.boxKeys || !c.el || c.kind === 'sound') return;
  const { box, radius } = boxAt(c.row.box, c.boxKeys, t - c.at);
  const key = `${box.x},${box.y},${box.w},${box.h},${box.r},${radius}`;
  if (c.boxKeyed === key) return;
  place(c, box);
  if (radius !== undefined) c.el.style.setProperty('border-radius', `${radius}px`);
  c.boxKeyed = key;
}

/* ADuDir: a clip's move at t (adudir-clip-motion.mjs): its side of a transition, then its own entrance, exit and
   loop, written over what place() leaves free on its element; its opacity goes through its fade (fadeAt). */
const MOVED = ['translate', 'rotate', 'scale', 'filter', 'clip-path'];
const ownStyle = (c, prop) => (new Map(declarations(c.css ?? '')).get(prop) ?? '').replace(/\s*!important\s*$/i, '');
function moveAt(c, t) {
  keyedBox(c, t);
  let pose = IDENTITY;
  for (const p of dissolves) {
    if (p.kind === undefined || t < p.start || t >= p.end || (p.from !== c.id && p.to !== c.id)) continue;
    pose = composePose(pose, transitionPose(p.kind, (t - p.start) / (p.end - p.start), p.from === c.id ? 'from' : 'to', stage));
  }
  const span = c.presentation ?? { at: c.at, end: c.end };
  if (c.animation) pose = composePose(pose, animationPose(c.animation, t, span.at, span.end - span.at, stage, c.frame ?? stage));
  /* ADuDir: a hit on each beat of the film's music while it is on screen (adudir-beat-fx.mjs) */
  if (beatTimes.length) { let fx = null; try { fx = clipBeatFx(c.row); } catch { fx = null; } if (fx) pose = composePose(pose, beatFxPose(fx, t, beatTimes, span, c.frame ?? stage)); }
  c.pose = pose;
  const css = isIdentity(pose) ? null : poseCss(pose, c.center ?? [stage.w / 2, stage.h / 2], c.zoom ?? 1, ownStyle(c, 'filter'));
  for (const prop of MOVED) {
    const value = css?.[prop];
    if (value) { c.el.style.setProperty(prop, value, 'important'); (c.moved ??= new Set()).add(prop); continue; }
    if (!c.moved?.delete(prop)) continue;
    if (prop === 'translate' || prop === 'rotate' || prop === 'scale') { c.el.style.setProperty(prop, 'none'); continue; }
    const own = ownStyle(c, prop);
    if (own) c.el.style.setProperty(prop, own); else c.el.style.removeProperty(prop);
  }
}

/** `n` frames of the page's rendering: what was changed before is committed to the compositor. */
const frames = (n) => new Promise((done) => { const next = () => (--n > 0 ? requestAnimationFrame(next) : done()); requestAnimationFrame(next); });

const SAME_TIME = 1e-4; // s: a video's currentTime is kept to the microsecond, so a time set is read back a hair off
const PRESENT_MS = 1000; // how long a sought frame may take to be on screen before the seek is made again
const SEEK_TRIES = 3;
/* s: a picture this little shorter than its own sound (the same-source tail an adopted film keeps under it) has no
   frame for its last moments; its last frame is what is on screen there */
const HOLD_MAX_SEC = 0.12;
const presentedVideoFrames = new WeakMap();
const presentedMedia = new WeakMap(); // the media time of the frame each video last presented
const videoSeeks = new WeakMap();

/** Decoder wait with complete listener/timer cleanup, including a superseding preview seek. */
/* adudir-66 11-13 (三亚 2.2.2 first opened, a busy machine): a video that failed to load or decode once — its first audio
   packet refused by the decoder, a file asked for before its server was up — was never tried again: its frame never
   came and the preview said 「画面无法绘制」 until loaded again by hand. A failed element gets a fresh load (it asks for
   its file again; the frame's own check still decides what is on screen) — twice in its life at most, so a file that
   keeps failing is said, not loaded over and over. */
const VIDEO_RELOADS = 2;
const videoReloads = new WeakMap();
function reloadOnce(v) {
  const n = videoReloads.get(v) ?? 0;
  if (n >= VIDEO_RELOADS) return false;
  videoReloads.set(v, n + 1);
  v.load();
  return true;
}

function decodedVideo(v, active, onCancel, timeout = 10000) {
  if (!active()) return Promise.resolve(false);
  if (v.error && !reloadOnce(v)) return Promise.reject(new Error('video_decode_failed'));
  if (!v.seeking && v.readyState >= 2) return Promise.resolve(true);
  return new Promise((resolve, reject) => {
    let timer;
    const finish = (ok, error) => {
      clearTimeout(timer); v.removeEventListener('seeked', ready); v.removeEventListener('loadeddata', ready); v.removeEventListener('error', failed);
      onCancel.delete(cancel);
      if (error && active()) reject(error); else resolve(ok && active());
    };
    const ready = () => { if (!v.seeking && v.readyState >= 2) finish(true); };
    const failed = () => { if (!reloadOnce(v)) finish(false, new Error('video_decode_failed')); };
    const cancel = () => finish(false);
    onCancel.add(cancel);
    v.addEventListener('seeked', ready); v.addEventListener('loadeddata', ready); v.addEventListener('error', failed);
    timer = setTimeout(() => finish(false, new Error('video_seek_timeout')), timeout);
    ready();
  });
}

/**
 * Put a video on the frame at `t` and wait until that frame is the one on screen. `seeked` fires when the decoder
 * has the frame, not when the compositor shows it: captured right after, the picture is still the previous one
 * (often a stretch back, after a long seek), and the same t drew different pictures. The frame callback is the
 * moment the new frame is presented. Knowing how long the video's frames last (`frame`, from the host), the frame for t
 * is told by its time: the old frame, shown again as its video turns visible, is not taken for it, even after the seek
 * is done. Not knowing, a frame presented before the seek is done is taken for the old one when it is nearer where the
 * video was.
 */
async function showVideoAt(v, t, timing = null, { force = false, current = () => true } = {}) {
  const frame = timing?.seconds ?? null, pictureEnd = timing?.end;
  const pictureStart = timing?.start;
  // The render's fast-seeking copy has no audio; its element duration is only the picture's length.
  const mediaEnd = Number.isFinite(timing?.mediaEnd) ? timing.mediaEnd : v.duration;
  videoSeeks.get(v)?.();
  let cancelled = false;
  const onCancel = new Set();
  const cancel = () => { cancelled = true; for (const done of onCancel) done(); };
  videoSeeks.set(v, cancel);
  const active = () => !cancelled && current();
  try {
  /* a seek still under way (the start a video was woken at, see wake): its `seeked` and its frame would be taken for
     this one's, and the picture captured was the earlier time's */
  if (!await decodedVideo(v, active, onCancel)) return;
  /* the same time again (to the microsecond the element keeps): no seek, nothing new to present (a seek there would
     present nothing, and the wait would run out) */
  const prior = presentedVideoFrames.get(v);
  if (!force && prior?.src === v.currentSrc && Math.abs(prior.at - t) < SAME_TIME && Math.abs(v.currentTime - prior.currentTime) < SAME_TIME) return;
  const before = v.currentTime;
  let sought = false;
  /* the frame a seek to t lands in starts less than one frame before t (and the seek goes a millisecond in, see host.mjs);
     a previous frame exactly one interval behind must not acknowledge the new seek. Without the frame's length, the old
     frame is the one nearer where the video was than where it is sought (a frame there would look the same) */
  /* Only a measured short picture tail may hold. A stale frame near the end, an unknown picture end, or a
     longer missing span must still fail the presentation barrier. Frame length locates the final frame;
     it is not added to the permitted audio/picture gap. */
  const inGap = Array.isArray(timing?.gaps) ? timing.gaps.find(([a, b]) => t + 0.002 >= a && t + 0.00001 < b) ?? null : null;
  const holdTail = frame > 0 && pictureEnd > 0 && Number.isFinite(mediaEnd)
    && mediaEnd - pictureEnd >= -0.002 && mediaEnd - pictureEnd <= HOLD_MAX_SEC + 1e-9
    && t >= pictureEnd - 0.00001 && t <= mediaEnd + 0.002;
  const tail = (m) => holdTail && m <= pictureEnd + 0.002 && m <= t + 0.002 && pictureEnd - m <= frame + 0.002;
  // A movie may put its first frame after time zero. Hold that measured frame before the picture starts.
  const holdHead = pictureStart > 0 && t + 0.002 < pictureStart;
  const head = (m) => holdHead && Math.abs(m - pictureStart) <= 0.002;
  /* Seeking into an audio-only tail may clear Chromium's picture. Seek inside the final video frame itself. */
  /* inside a gap Chromium lands now on the frame before it, now on the one after (by its own rounding): sought at the
     frame before (a millisecond in, as every seek), it is that one each time */
  const seekTime = holdHead ? pictureStart + 0.001 : holdTail ? Math.max(0, pictureEnd - frame + 0.001) : inGap ? inGap[0] + 0.001 : t;
  /* c5 11-12 (IMG_7907): in a variable-frame-rate video a frame lasts until the next one; asked inside a gap where
     frames were dropped, the frame before the gap is the one for t (as a player shows it), however far t is into it */
  /* the frame at m lasts until the next one (a gap) or as long as the file says (a long frame): it is the one for t
     when that reaches t */
  const gap = (m) => [...(timing?.gaps ?? []), ...(timing?.long ?? [])].some(([a, b]) => Math.abs(m - a) <= 0.002 && t + 0.002 >= a && t + 0.00001 < b);
  /* vfr-last-frame 11-16 (JAWN0110.MOV, an iPhone HEVC of variable frame rate, last of a film): asked inside its last
     frame or in the short sound-only tail after it, Chromium showed an earlier frame whose length, as the file it plays
     says it (a B-frame copy gives lengths in decode order), reaches past the moment sought; its own last frame never
     came and the export stopped on its very last frame. There a frame the seek itself presented (its frame callback,
     the seek done) is the one a player shows, within the tail allowance of the end. A frame merely still on screen
     (`held` below) is not: that stays as strict as before */
  const nearEnd = frame > 0 && pictureEnd > 0 && t >= pictureEnd - frame - 0.00001 && (holdTail || t < pictureEnd - 0.00001);
  const fresh = (m) => nearEnd && sought && m >= pictureEnd - frame - HOLD_MAX_SEC - 0.002 && m <= seekTime + 0.002;
  const right = (m) => (frame ? m <= t + 0.002 && (t + 0.00001 - m < frame || gap(m)) : sought || Math.abs(m - t) <= Math.abs(m - before)) || head(m) || tail(m) || fresh(m);
  const callback = typeof v.requestVideoFrameCallback === 'function';
  /* a seek made just after the file loaded can decode its frame and never present it (Chromium): the picture stays on
     the frame it had (the clip's first, where it was woken), however long it is waited for. Not presented in a
     moment, the seek is made again; the last try waits as long as a slow machine may need */
  for (let tries = 1; ; tries++) {
    const last = tries === SEEK_TRIES || !callback;
    let handle = 0;
    let timer = 0;
    const presented = callback
      ? new Promise((done) => {
        const finish = shown => { clearTimeout(timer); if (handle) v.cancelVideoFrameCallback?.(handle); onCancel.delete(cancelWait); done(shown); };
        const cancelWait = () => finish(false);
        onCancel.add(cancelWait);
        const next = () => { handle = v.requestVideoFrameCallback((now, meta) => { if (!active()) { finish(false); return; } presentedMedia.set(v, meta.mediaTime); if (right(meta.mediaTime)) finish(true); else next(); }); };
        next();
        timer = setTimeout(() => finish(false), last ? 3000 : PRESENT_MS);
      })
      : null;
    /* again, half a millisecond on (the same frame): a seek to where the element already is may be skipped */
    if (!active()) return;
    v.currentTime = seekTime + (tries - 1) * 0.0005;
    try { await decodedVideo(v, active, onCancel); }
    catch (error) { clearTimeout(timer); if (handle) v.cancelVideoFrameCallback?.(handle); throw error; }
    sought = true;
    /* a variable-frame-rate video sought within the frame already on screen (a gap, a long frame) presents nothing new:
       that frame is the one, after a moment rather than the whole wait */
    const already = presentedMedia.get(v);
    const shown = presented ? await (callback && Number.isFinite(already) && (gap(already) || head(already))
      ? Promise.race([presented, new Promise((done) => setTimeout(() => done(false), 80))]) : presented) : true;
    clearTimeout(timer);
    if (handle) v.cancelVideoFrameCallback?.(handle);
    if (!active()) return;
    /* past the picture's last frame, within the tail of the media's end: no frame for t will come, the last one stays */
    const held = presentedMedia.get(v);
    /* a seek inside a gap lands on the frame already shown: nothing new is presented, and the one there is right */
    if (shown || (callback && Number.isFinite(held) && (head(held) || tail(held) || gap(held)))) { if (!callback) await frames(2); presentedVideoFrames.set(v, { at: t, currentTime: v.currentTime, src: v.currentSrc }); return; }
    if (last) throw Object.assign(new Error('video_frame_not_presented'), { code: 'video_frame_not_presented' });
  }
  } finally { cancel(); if (videoSeeks.get(v) === cancel) videoSeeks.delete(v); }
}

/**
 * Every video a page moved in its frame, until its new frame is on screen (SPEC §4: a host waits for pending seeks):
 * decoded (`seeked`), then presented (the frame callback, or two frames drawn since), each with a time limit so a
 * stalled video cannot hold the film. A page's own footage is as exact as a video clip's.
 * ADuDir (EP41 R8): a headless browser calls a paused video's frame callback only 1–1.5 s after its seek (the frame
 * is on screen long before: two frames after `seeked`, a capture shows it, frame for frame), so every frame of a page
 * with footage waited about a second in a render; two frames are waited for instead when they come first.
 */
/* 总指挥 11-17 (单页模板取帧时人像偶尔是黑圆; 用户自己的模板工程也会碰到): a page's exact frame waits for the pictures it
   shows at t that its frame just put on (a new src still loading) or has not decoded yet, as for its videos — each
   picture once per address (a picture shown before is not waited for again), PICTURE_WAIT_MS at most */
const PICTURE_WAIT_MS = 5000;
const picturesDecoded = new WeakMap();
function picturesShown(page) {
  const win = page.defaultView ?? window;
  const showing = [...page.images].filter((im) => {
    const src = im.currentSrc || im.src;
    if (!src || picturesDecoded.get(im) === src || im.checkVisibility?.({ visibilityProperty: true }) === false) return false;
    const r = im.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.right > 0 && r.bottom > 0 && r.left < win.innerWidth && r.top < win.innerHeight;
  });
  if (!showing.length) return null;
  return Promise.race([Promise.all(showing.map((im) => im.decode().catch(() => {}).then(() => { picturesDecoded.set(im, im.currentSrc || im.src); }))),
    new Promise((done) => setTimeout(done, PICTURE_WAIT_MS))]);
}
function mediaShown(page) {
  return Promise.all([...page.querySelectorAll('video')].map((v) => (v.seeking || v.readyState < 2 ? new Promise((done) => {
    const win = v.ownerDocument.defaultView ?? window;
    const shown = () => (typeof v.requestVideoFrameCallback === 'function' ? (v.requestVideoFrameCallback(() => done()), win.requestAnimationFrame(() => win.requestAnimationFrame(() => done())), setTimeout(done, 1000)) : done());
    v.addEventListener('seeked', shown, { once: true });
    v.addEventListener('loadeddata', shown, { once: true });
    setTimeout(done, 10000);
  }) : null)));
}

/*
 * 片子播放时，视频自己播放，不逐帧定位（定位要从上一个关键帧解码，关键帧间隔长的素材每帧都更贵，播放会卡）。
 * 它靠调速贴住片子的时钟（声音被听到的时刻）：偏离超过 ROLL_STEER（连续两帧）就加快或放慢，回到 ROLL_SETTLE
 * 以内恢复原速；只有偏离超过 ROLL_SEEK 才重新定位。调速幅度随偏差大小变化（ROLL_PULL：偏 100 ms 时快 40%；
 * 不低于 ROLL_NUDGE，不超过 ROLL_PULL_MAX），不到一秒追回。幅度不能固定成很小的值：按下播放时 play() 起步慢、
 * 时钟为等声音停住，都会让视频一下子偏出一两百毫秒，小幅度要好几秒才追平，这期间画面和声音对不上。
 * 播放速度只在变化时才写入（每次写入对媒体管线都是开销）。
 * 宿主说明片子在播放（watch 的 `play`：速率、此刻片子的时间、时钟还要停多久，见 startOnTime）；静止画面和拖动
 * 时间轴走定位（见 glance）。
 * 即将出场的视频提前定位，并在切点前一点开始播放，出场时已和时钟同步；比这段预跑还短的片段（几帧的闪切）停在
 * 自己的第一帧上，到切点才开始（见 getReady）。片子停下时所有视频都停；向 window.film 要的帧（导出用）始终是
 * 精确帧。从不说明是否在播放的宿主（每帧发一个时刻）：按顺序、接近时钟节奏到来的帧视为在播放（legacyPlay）。
 */
const ROLL_STEP = 0.5;   // s: legacy hosts: a frame further on than this from the last one is a jump
const ROLL_SEEK = 0.5;    // s: a playing video further off the film's clock than this is sought again
const ROLL_STEER = 0.025; // 秒：偏离超过这个值且连续两帧，开始用调速追回（声音比画面早 45 ms 人就能察觉，留出余量）
const ROLL_SETTLE = 0.01; // s: back within this, it plays at its own pace again
const ROLL_NUDGE = 0.03;  // 追回时调速幅度的下限
const ROLL_PULL = 4;      // 每秒：偏离 d 秒（片子时间）时，播放速度加快或放慢 d × 这个值
const ROLL_PULL_MAX = 0.5; // 调速幅度的上限：最快 1.5 倍，最慢 0.5 倍
const ROLL_PULL_STEP = 0.02; // 播放速度按这个步长写入，避免每帧都写
const CUE_AHEAD = 1.5;   // s: how long before its clip starts a video is sought, ready
const PREROLL = 0.35;    // s: how long before its clip starts a video plays, hidden, to be in step at its cut (ADuDir: 0.2 upstream; room to catch up, see roll's `hidden`)
const START_LAG = 0.08;  // s: how long play() takes to get a video going (at first: see startLag)
/** ADuDir: a clip on screen for less than its run-up (film s) is not run up to its cut: it waits on its first frame */
const SHORT_CLIP = PREROLL + START_LAG;
/*
 * ADuDir: how long play() takes here to get a video going, learned as the film plays: a video started ahead of its cut
 * (getReady) is, as it comes on, ahead of the film's clock or behind it by how far this was off, and it is corrected by
 * part of that. A busy film (many videos coming on at once) takes two or three times START_LAG; a video started on
 * START_LAG came on frames behind its cut, showing frames from before it.
 */
let startLag = START_LAG / 2; // 轻的片子几乎立刻起步；繁忙时的实际耗时在播放中学到（learnLag、learnStart）
const LAG_MIN = 0.02, LAG_MAX = 0.3;
/** 秒：超过这么久才动起来的视频不只是在起步（文件还在加载、正在定位），这次耗时不计入 startLag */
const LAG_LEARNT_MAX = 0.6;
/**
 * 对暂停的视频调用 play()。`ahead`：在切点之前提前起步，出场时由 learnLag 据实际位置修正 startLag。
 * 在画面上起步的视频记下调用 play() 的时刻和位置（`started`），等它真正动起来时算出 play() 花了多久（learnStart）；
 * `ready`：起步时画面已经就绪。还在定位或加载的视频晚动起来不是 play() 慢，那次耗时不能当成起步耗时。
 */
function start(c, ahead = false) {
  const v = c.el;
  c.started = ahead ? null : { at: performance.now(), from: v.currentTime, ready: !v.seeking && v.readyState >= 3 };
  c.el.play().catch((e) => { if (e?.name === 'NotAllowedError') c.held = true; });
  c.ahead = ahead;
}
/** 取消还在等待的起步（startOnTime）：片子停了、片段离开画面，或改由别的方式跟随时钟。 */
function unstart(c) {
  if (c.startTimer) { clearTimeout(c.startTimer); c.startTimer = 0; }
  c.started = null;
}
/**
 * 在画面上起步的视频现在动了：算出这次 play() 的起步耗时，记在这个片段自己身上（`c.lag`），并按一部分计入
 * startLag。各个文件差别很大（只有画面的文件几乎立刻就动，带音轨的要等音频输出起来），所以同一片段再次起步时
 * 用它自己的耗时，startLag 只用于还没量过的片段。
 */
function learnStart(c) {
  const v = c.el, { at, from, ready } = c.started;
  c.started = null;
  const lag = (performance.now() - at) / 1000 - (v.currentTime - from) / Math.max(MEDIA_RATE_MIN, v.playbackRate || 1);
  if (!ready || !(lag < LAG_LEARNT_MAX)) return;
  const took = Math.max(0, lag);
  c.lag = Math.min(LAG_MAX, c.lag == null ? took : c.lag + (took - c.lag) * 0.5);
  startLag = Math.max(LAG_MIN, Math.min(LAG_MAX, startLag + (took - startLag) * 0.3));
}
/**
 * 片子的时钟还要停 `wait` 秒（按下播放后声音还没被听到，或播放中途声音重新排程），时钟重新走之前不会再有新的帧
 * 画过来。画面上的视频跟着停住，并在时钟开始走之前提前一个 play() 的起步耗时（这个片段量过就用它自己的
 * `c.lag`，否则用 startLag）起步，让画面和声音一起动。
 * 如果立刻起步，时钟停着的这段时间视频会一直往前跑，比声音早出这么多（声卡延迟大时可达四分之一秒）；
 * 如果 play() 自己更慢，则落在后面。返回 true 表示视频正停着等自己的起步时刻。
 */
function startOnTime(c, speed, wait) {
  const v = c.el;
  if (c.startTimer) { clearTimeout(c.startTimer); c.startTimer = 0; }
  const lead = wait - (c.lag ?? startLag);
  /* 剩下的时间不够 play() 起步：现在就起步（由 roll 处理），已在播放的继续播放 */
  if (lead <= 0.004 || c.held) return false;
  if (!v.paused) v.pause();
  c.started = null; c.steer = 0; c.off = 0;
  const timer = c.startTimer = setTimeout(() => {
    if (c.startTimer !== timer) return;
    c.startTimer = 0;
    if (!v.paused || v.seeking || c.held) return;
    const pace = Math.max(MEDIA_RATE_MIN, Math.min(MEDIA_RATE_MAX, speed));
    if (Math.abs(v.playbackRate - pace) > 1e-4) v.playbackRate = pace;
    start(c);
  }, lead * 1000);
  return true;
}
/** A video started ahead of its cut, on screen now: how far it is from where it should be says how far startLag was off. */
function learnLag(c, want, speed) {
  if (!c.ahead) return;
  c.ahead = false;
  const v = c.el;
  if (v.paused || v.seeking || !(speed > 0)) return;
  const off = (v.currentTime - want) / speed; // > 0: started too early
  if (Math.abs(off) < 0.4) startLag = Math.max(LAG_MIN, Math.min(LAG_MAX, startLag - off * 0.3));
}
let rollStop = 0;
/** the last frame drawn for a legacy host: its t and when (to tell playing, in step with the clock, from a scrub) */
let lastLive = { t: -Infinity, at: 0 };
/** the last frame a host said plays, and when: a moment drawn meanwhile without saying (a page opened again by the
    stage, stage.js) goes on playing on its line rather than stopping every video for a frame */
let lastPlay = null;
function playedOn() {
  if (!lastPlay) return null;
  const s = (performance.now() - lastPlay.at) / 1000;
  return s < 0.2 ? { rate: lastPlay.play.rate, now: lastPlay.play.now + s * lastPlay.play.rate } : null;
}
/** A legacy host's frame (one that never says whether the film plays): playing when it follows the last at about the clock's pace. */
function legacyPlay(t) {
  const now = performance.now();
  const pace = (t - lastLive.t) / Math.max(1e-3, (now - lastLive.at) / 1000);
  const playing = t >= lastLive.t && t - lastLive.t < ROLL_STEP && pace > 0.5 && pace < 2;
  lastLive = { t, at: now };
  return playing ? { rate: 1, now: t, legacy: true } : null;
}
/**
 * 片子此刻的时间，以及它的时钟还要停多久（秒）。宿主给的 `play.now` 是它读时钟那一刻（`play.at`：本页时钟的
 * 毫秒数）的值；同一帧里排在前面的片段画完才轮到这个视频（页面的绘制是同步执行的），这段时间必须补上：
 * 不补会被当成视频超前，追回之后视频反而真的落后这么多。宿主没给 `play.at` 时按原值。
 */
function playNow(play) {
  const wait = play.wait > 0 ? play.wait : 0;
  if (!(play.at >= 0)) return { now: play.now, wait };
  const passed = Math.max(0, ((window.filmHost?.now ?? performance.now.bind(performance))() - play.at) / 1000);
  return { now: play.now + Math.max(0, passed - wait) * play.rate, wait: Math.max(0, wait - passed) };
}
/** ADuDir: a clip's curve (adudir-speed-ramp.mjs), when it has a known one. */
const rampOf = row => { const kind = row?.attrs?.[RAMP_ATTR]; return kind && rampPoints(kind) ? kind : null; };
/** ADuDir: how fast a video plays `local` seconds into its clip: its speed, along its curve when it has one. */
function paceAt(c, local) {
  const speed = c.span.speed ?? 1, ramp = rampOf(c.row);
  return ramp && c.span.length > 0 ? speed * rampRate(ramp, Math.max(0, Math.min(1, local / c.span.length))) : speed;
}
/**
 * 片子以 `rate` 播放时，让正在播放的视频保持在 `want`（片段内第 `local` 秒）：偏离时调速追回，偏得太远才定位。
 * `hidden`：出场前的预跑（getReady），没人看得到它的速度，所以大幅调速（最快 2 倍、最慢一半），保证出场时已在
 * 片子的时钟上；预跑起步晚了（定位或 play() 在繁忙时变慢）而不这样追，出场时会露出入点之前的帧。
 * `wait`：此刻片子的时钟还要停多少秒（见 startOnTime）。
 */
function roll(c, want, local = 0, rate = 1, hidden = false, wait = 0) {
  const v = c.el;
  presentedVideoFrames.delete(v);
  videoSeeks.get(v)?.();
  if (c.movieStart > 0 && want < c.movieStart) {
    // Earlier seeks are clamped forward by Chromium. Hold the first picture until its source clock starts.
    unstart(c);
    if (!v.paused) v.pause();
    if (!v.seeking && v.readyState >= 1 && (c.lastWant !== c.movieStart || Math.abs(v.currentTime - c.movieStart) > ROLL_STEER)) v.currentTime = c.movieStart;
    c.steer = 0; c.off = 0; c.lastWant = c.movieStart;
    return;
  }
  const speed = paceAt(c, local) * rate;
  /* ADuDir: upstream #295. A speed the browser does not play (faster than 16×, slower than 1/16×) is followed by seeking */
  if (!mediaPlays(speed)) { unstart(c); if (!v.paused) v.pause(); c.steer = 0; c.off = 0; step(c, want); return; }
  /* 时钟停着：画面上的视频跟着停，并赶在时钟开始走的时刻起步 */
  if (!hidden && wait > 0 && startOnTime(c, speed, wait)) { c.lastWant = want; return; }
  if (c.startTimer) { clearTimeout(c.startTimer); c.startTimer = 0; }
  if (c.started && !v.paused && !v.seeking && v.currentTime > c.started.from + 1e-3) learnStart(c);
  const drift = v.currentTime - want;
  if (Math.abs(drift) > ROLL_SEEK || v.ended) { v.currentTime = want; c.steer = 0; c.off = 0; c.started = null; }
  else if (Math.abs(drift) > ROLL_STEER) { c.off = (c.off ?? 0) + 1; if (c.off >= 2) c.steer = drift > 0 ? -1 : 1; }
  else { c.off = 0; if (Math.abs(drift) < ROLL_SETTLE) c.steer = 0; }
  const gain = hidden ? Math.max(0.5, Math.min(2, 1 - (drift / Math.max(1e-3, speed)) * 6)) : 1 + pull(c, drift / Math.max(1e-3, speed));
  /* nudged within those rates: a 16× clip a little behind would ask for more than the browser takes, and it throws */
  const pace = Math.max(MEDIA_RATE_MIN, Math.min(MEDIA_RATE_MAX, speed * gain));
  if (Math.abs(v.playbackRate - pace) > 1e-4) v.playbackRate = pace;
  if (v.paused) start(c);
  c.lastWant = want;
}
/**
 * 画面上的视频偏离片子时钟 `off` 秒（片子时间，> 0 为超前）时，播放速度该加快（返回值 > 0）还是放慢多少：
 * 贴近时钟时不调（见 ROLL_STEER、ROLL_SETTLE）；追回过程中偏得越远调得越多，按步长取值。
 */
function pull(c, off) {
  if (!c.steer) return 0;
  const size = Math.min(ROLL_PULL_MAX, Math.max(ROLL_NUDGE, Math.round((Math.abs(off) * ROLL_PULL) / ROLL_PULL_STEP) * ROLL_PULL_STEP));
  return off > 0 ? -size : size;
}
/** 秒：声音比画面早出这么多，人就能察觉（画面早于声音时容忍度更大）。偏离超过它的帧单独计数。 */
const SYNC_SEEN = 0.045;
/** 播放期间画面上的视频离片子时钟多远的累计：{ n 帧数, sum 偏差之和, worst 最远的一次, over 超过 SYNC_SEEN 的帧数 }，宿主取走后清空（见 __filmEditor.synced）。 */
let syncTally = null;
/**
 * 记下此刻画面上一个正在播放的视频离片子时钟多远（片子时间，> 0 为超前），供宿主写进日志和回归检查。
 * 时钟停着、正在定位、还没有画面的时刻不计：这时偏差说明不了画面和声音对不对得上。
 */
function noteSync(c, want, speed, wait) {
  const v = c.el;
  if (wait > 0 || c.held || v.seeking || v.readyState < 2 || !mediaPlays(speed) || (c.movieStart > 0 && want < c.movieStart)) return;
  const off = (v.currentTime - want) / speed;
  syncTally ??= { n: 0, sum: 0, worst: 0, over: 0 };
  syncTally.n += 1;
  syncTally.sum += off;
  if (Math.abs(off) > Math.abs(syncTally.worst)) syncTally.worst = off;
  if (Math.abs(off) > SYNC_SEEN) syncTally.over += 1;
}
/**
 * A video the browser will not play here (an embedding app's autoplay rules): while the film plays it is stepped
 * instead, each frame sought without waiting for it, so the picture still moves. It is tried again after a pause.
 */
function step(c, want) {
  const v = c.el;
  presentedVideoFrames.delete(v);
  videoSeeks.get(v)?.();
  c.lastWant = want;
  if (!v.seeking && Math.abs(v.currentTime - want) > 1 / 30) v.currentTime = want;
}
/** the page is being laid out only (its videos' boxes measured): the top window's flag, read from a page inside it too */
function layoutOnly() {
  try { return globalThis.top?.__filmLayoutOnly === true || globalThis.__filmLayoutOnly === true; } catch { return globalThis.__filmLayoutOnly === true; }
}
/** how long a video laid out only may take to say its size (its metadata) */
const SIZE_MS = 1500;
/** a video's file given to it (once), and a moment for its metadata: its box as a page sized by it lays it out */
async function sized(c) {
  const v = c.el;
  if (!v) return;
  if (!(v.currentSrc || v.getAttribute('src')) && c.row?.src) { v.preload = 'metadata'; v.src = url(c.row.src).href; }
  /* waited for once: one that says nothing (a file the browser cannot read) does not hold every moment after it */
  if (v.readyState >= 1 || v.error || c.sizeAsked) return;
  c.sizeAsked = true;
  await new Promise((done) => {
    const finish = () => { clearTimeout(timer); v.removeEventListener('loadedmetadata', finish); v.removeEventListener('error', finish); done(undefined); };
    const timer = setTimeout(finish, SIZE_MS);
    v.addEventListener('loadedmetadata', finish); v.addEventListener('error', finish);
  });
}
/**
 * Paused/scrubbed video uses the export's presentation barrier. An already proven picture is reusable, while a
 * hidden warm-up only decodes; first becoming visible proves presentation before acknowledging the new picture.
 */
async function glance(c, want, appears = false) {
  /* W0017 (Windows 11-16: a September film of two phone HEVC clips stopped at 「准备工程 · 2%」 for 27 minutes): measuring
     how big each video is shown (adudir-video-display.mjs shownSizes) needs the page laid out, not its pictures decoded.
     There, a video is given its file and a moment for its size (its metadata), never sought nor waited for: a headless
     browser that cannot decode it (HEVC on Windows) waited five seconds at each of 319 moments, for nothing */
  if (layoutOnly()) { c.lastWant = want; await sized(c); return; }
  /* ADuDir (track A): one playing from frames waits for its frame and sees it on screen (see showFrames) */
  if (frameVideos && !c.domOnly) {
    c.lastWant = want;
    if (!c.fv) { await wake(c); if (c.lastWant !== want) return; }
    if (c.fv) { await frameVideos.show(c.fv, want, { wait: true, presented: c.shown }); return; }
  }
  const v = c.el;
  if (!v.paused) v.pause();
  c.lastWant = want;
  /* its file still loading: sought once it is, unless another moment was asked for meanwhile. Sought even when it
     loaded right there (its first second): a paused video's first frame may not be painted by itself (one loaded
     while its page was hidden or transparent, as Studio's preview loading behind the picture), and the picture
     stayed black until the playhead moved */
  let justLoaded = false;
  if (v.readyState < 2) {
    await wake(c);
    if (c.lastWant !== want || !c.awake) return;
    justLoaded = true;
  }
  const current = () => c.lastWant === want && Boolean(c.awake);
  // A hidden edit warm-up can decode but cannot promise presentation. Its next visible draw proves the picture.
  if (!c.shown) {
    presentedVideoFrames.delete(v);
    if (justLoaded || v.seeking || Math.abs(v.currentTime - want) >= SAME_TIME) v.currentTime = want;
    await decodedVideo(v, current, new Set(), 3000);
    return;
  }
  if (appears) await frames(2);
  if (!current()) return;
  /* ADuDir (69's walk-through, 11-13: a restored project, an iPhone 4K HEVC original, no proxy): an editor's still
     preview whose frame is decoded but not presented in time is not a broken film. It is sought again, then its file
     let go and opened afresh (the decoder's state with it), and if that frame still does not come the picture stays as
     it is (the next draw tries again) rather than the whole preview giving way to an error. An export's exact frame
     (draw(t, false)) keeps the strict rule. */
  for (let attempt = 0; ; attempt++) {
    try {
      await showVideoAt(v, want, await frameOf(c), { force: justLoaded || appears || attempt > 0, current });
      if (FILM_STILL) clearStill(v);
      return;
    } catch (error) {
      if (FILM_STILL && stillable(error) && current()) { await showStill(v, want); return; }
      if (!SKIP_MISSING || error?.code !== 'video_frame_not_presented' || !current()) throw error;
      if (attempt === 1) { rest(c); await wake(c); if (!current()) return; }
      if (attempt >= 2) { c.notPresented = (c.notPresented ?? 0) + 1; return; }
    }
  }
}
/**
 * A video whose clip starts `lead` film seconds from now, the film playing at `rate`: sought ahead (to PREROLL before
 * its first frame), started a moment before that point comes (play() takes a moment to get going), then kept in step
 * until its cut. ADuDir: a clip shorter than that run-up (a flash cut, SHORT_CLIP) is sought to its first frame and
 * waits there, decoded: it starts at its cut (roll), showing its own first frame at once rather than frames from before
 * its in-point, or none at all when the run-up was longer than the clip before it.
 */
function getReady(c, lead, rate = 1) {
  const v = c.el;
  const speed = paceAt(c, 0) * rate;
  const first = sourceAt(c.span, 0, c.row);
  if (c.span.length < SHORT_CLIP || !mediaPlays(speed)) {
    if (c.cued !== first || c.lastWant !== first) {
      if (!v.paused) v.pause();
      v.currentTime = first;
      c.cued = c.lastWant = first;
    }
    /* started as long before its cut as play() takes, from its first frame: on screen it shows that frame, moving */
    if (mediaPlays(speed) && lead < startLag && v.paused && !v.seeking && !c.held) { v.playbackRate = speed; start(c, true); }
    return;
  }
  const cue = Math.max(0, first - PREROLL * speed);
  const rolling = (first - cue) / speed; // the lead at which the video is at `cue`
  if (lead < rolling) { roll(c, first - lead * speed, -lead, rate, true); return; }
  if (c.cued !== cue || c.lastWant !== cue) {
    if (!v.paused) v.pause();
    v.currentTime = cue;
    c.cued = c.lastWant = cue;
  }
  if (lead < rolling + startLag && v.paused && !v.seeking && !c.held) { v.playbackRate = speed; start(c, true); }
}
function stopRolling() {
  for (const c of clips) {
    if (c.kind !== 'video' || c.fv) continue; // ADuDir (track A): a frame video's stream is never paused (it would freeze)
    unstart(c);
    if (!c.el.paused) c.el.pause();
    c.steer = 0; c.off = 0;
  }
}

/*
 * A video holds its file only near the playhead: a film of a hundred clips does not open a hundred files (a browser
 * loads a few at a time, and each one held keeps a decoder and its buffers). Every frame drawn wakes the videos on at
 * t, then the ones about to come on, nearest first; one far from t lets its file go. A frame waits for its own
 * videos to be loaded, so an export's frame is as exact as ever.
 */
const WAKE_AHEAD = 4;   // s: a video this close to coming on is given its file (more than CUE_AHEAD)
const WAKE_BEHIND = 1;  // s: and one that went off this recently keeps it (a scrub back)
const KEEP = 12;        // s: one further than this from t lets its file go
const AWAKE_MAX = 12;   // videos holding their files at once, besides those on at t
const LOAD_MS = 30_000; // how long an export's frame waits for a video's file before that is an error

/**
 * Give a video its file; for an exact frame, to start at its source second `from`. Resolves once its first frame is
 * there (or it failed: a frame of it then shows nothing). A page is opened (see wakePage).
 */
function wake(c, from = null) {
  if (c.awake) return c.awake;
  if (c.kind === 'page') return wakePage(c);
  if (frameVideos && !c.domOnly && !framesKeepUp(c)) c.domOnly = true;
  if (frameVideos && !c.domOnly) return wakeFrames(c);
  const v = c.el;
  v.preload = 'auto';
  /* without the fragment: which seconds play is the film's to keep (a browser would stop the video at its end) */
  v.src = url(c.row.src).href;
  /* an exact frame's video loads at that frame: one sought at once after loading can stay on its first frame
     (Chromium). Not while a person watches: a start set before loading stalls the whole picture for a moment */
  if (from > 0) v.currentTime = from;
  c.awake = new Promise((done) => {
    v.addEventListener('loadeddata', () => done(), { once: true });
    v.addEventListener('error', () => done(), { once: true });
  });
  return c.awake;
}

/**
 * ADuDir (track A): a video clip played from its file's decoded frames: its element plays a stream they are written to
 * (adudir-frame-video.mjs). Resolves once the file is known to play that way; one that cannot is played from its file
 * (`domOnly`), and one that stops working on the way (a decode error, its file changed) goes back to it then.
 */
function wakeFrames(c) {
  const href = url(c.row.src).href;
  const mine = c.awake = frameVideos.open(href).then((ok) => {
    if (c.awake !== mine) return undefined;
    if (!ok || !frameVideos) { c.domOnly = true; c.awake = null; return wake(c); }
    c.fv = frameVideos.attach(c.el, href, () => { if (c.fv) { rest(c); c.domOnly = true; } });
    /* what is wanted of it now (the film still: no draw comes to say it, and a play pressed would find nothing) */
    wantAgain();
    return undefined;
  });
  return mine;
}
/**
 * ADuDir (track A): whether a clip's frames can be decoded as fast as it plays: a clip faster than FRAMES_SPEED_MAX
 * (a time-lapse at 15×) needs each frame of its file decoded for every few it shows, more than a decoder keeps up with
 * frame by frame; its <video> plays it as before, at its own pace.
 */
const FRAMES_SPEED_MAX = 4;
function framesKeepUp(c) {
  const ramp = rampOf(c.row);
  let fastest = 1;
  if (ramp) for (let i = 0; i <= 20; i++) fastest = Math.max(fastest, rampRate(ramp, i / 20));
  return Math.abs(c.span?.speed ?? 1) * fastest <= FRAMES_SPEED_MAX;
}
/** ADuDir (track A): an exact frame asked of a page playing from frames: every clip plays its file again, for good. */
function dropFrames() {
  if (!frameVideos) return;
  const fv = frameVideos;
  for (const c of clips) if (c.kind === 'video' && (c.fv || (c.awake && !c.domOnly))) rest(c);
  frameVideos = null;
  fv.dispose();
}
/**
 * ADuDir (track A): where the film wants frames, given each draw, as the source seconds of the film's own frames (its
 * <meta name="film-fps">, as the bridge draws it while playing; `auto`: 60): for the clips on at t, from t on (playing,
 * as far as the film plays in FRAMES_AHEAD; still, a step either way); for the clips coming on, their first frames,
 * sooner first. Only those frames are kept (a 60 fps file in a 30 fps film: every other one).
 */
const FRAMES_AHEAD = 0.4;           // s of film, playing
const FRAMES_STILL = [0.2, 0.5];    // s of film behind and ahead of a still moment (a step, a play pressed)
const FRAMES_COMING = [2.5, 1.5];   // s of film: clips coming on this soon get their first frames, playing / still
const FRAMES_LEAD_IN = [0.3, 0.1];  // s of film of a clip coming on: within 0.5 s of its cut / further
const FRAMES_JUMP = [1, -1];        // s of film: still, the frames a jump lands on are decoded too
const FILM_FPS = (() => {
  const said = document.querySelector('meta[name="film-fps"]')?.getAttribute('content')?.trim();
  const n = Number(said ?? 30);
  return said === 'auto' || !(n > 0) ? 60 : n;
})();
/**
 * The source seconds of clip c's frames at film seconds from…to, within its presentation: on the film's frame grid
 * (as it plays), or a whole number of frames from `anchor` (still: a step goes a frame from where the playhead is,
 * which need not be on the grid); and `also`.
 */
function frameTimes(c, from, to, also = null, anchor = 0) {
  const a = c.presentation.at, b = c.presentation.end - EDGE, out = [];
  const lo = Math.max(from, a), hi = Math.min(to, b);
  for (let k = Math.ceil((lo - anchor) * FILM_FPS - 1e-6); anchor + k / FILM_FPS <= hi + 1e-9 && out.length < 64; k++) out.push(sourceAt(c.span, anchor + k / FILM_FPS - c.at, c.row));
  if (also != null && also >= a - EDGE && also <= b) out.push(sourceAt(c.span, Math.min(Math.max(also, a), b) - c.at, c.row));
  return out;
}
/** the moment and play of the last draw (see wantFrames), and a wantFrames for them once clips have woken meanwhile */
let framesAt = null;
let wantSoon = 0;
function wantAgain() {
  if (wantSoon || !framesAt) return;
  wantSoon = setTimeout(() => { wantSoon = 0; if (framesAt) wantFrames(framesAt.t, framesAt.play); }, 0);
}
/* ms: a still moment is only its own frames until the playhead has stayed this long (a scrub, keys held): then the
   frames around it too, for a step, a jump or play pressed */
const FRAMES_SETTLE_MS = 200;
let framesSettle = 0;
function wantFrames(t, play, settled = false) {
  if (!frameVideos) return;
  framesAt = { t, play };
  clearTimeout(framesSettle);
  if (!play && !settled) framesSettle = setTimeout(() => { if (framesAt?.t === t && !framesAt.play) wantFrames(t, null, true); }, FRAMES_SETTLE_MS);
  const list = [];
  const rate = play?.rate > 0 ? play.rate : 1;
  for (const c of clips) {
    if (!c.fv || c.hidden || c.missing) continue;
    const a = c.presentation.at;
    if (showsAt(a, c.presentation.end, t)) {
      if (play) list.push({ user: c.fv, times: frameTimes(c, t, t + FRAMES_AHEAD * rate, t), urgency: 0, ahead: true });
      else if (!settled) list.push({ user: c.fv, times: frameTimes(c, t, t - 1, t), urgency: 0 });
      else {
        /* steps from here, and the film's own frames from here (play pressed draws those) */
        list.push({ user: c.fv, times: [...frameTimes(c, t, t + FRAMES_STILL[1], t, t), ...frameTimes(c, t, t + FRAMES_STILL[1])], urgency: 0 });
        list.push({ user: c.fv, times: frameTimes(c, t - FRAMES_STILL[0], t - 1e-6, null, t), urgency: 0.4 });
      }
    } else if (!play && !settled) continue;
    else if (a > t && a - t < (play ? FRAMES_COMING[0] * rate : FRAMES_COMING[1])) {
      const urgency = (a - t) / rate;
      list.push({ user: c.fv, times: frameTimes(c, a, a + (urgency < 0.5 ? FRAMES_LEAD_IN[0] : FRAMES_LEAD_IN[1]) * rate), urgency });
    }
    /* still: the moments a jump of a second either way lands on (Shift+←/→), one frame each */
    if (!play && settled) for (const j of FRAMES_JUMP) if (showsAt(a, c.presentation.end, t + j)) list.push({ user: c.fv, times: frameTimes(c, t + j, t + j - 1, t + j), urgency: 0.6 });
  }
  list.sort((x, y) => x.urgency - y.urgency);
  frameVideos.want(list);
}
/**
 * ADuDir (track A): a clip playing from frames at film second t (its own t: within its presentation). Playing, its frame
 * is written now if decoded (else the nearest earlier one of its own, never one from before it comes on); still, it is
 * waited for and seen on screen. A clip coming on (`coming`) gets its first frame while hidden, so it cuts in on it.
 */
/* adudir-66 11-13 (the preview-feel bench, frames read back from the screen): a frame written to the clip's stream is
   on screen a refresh after the film's own frame, so playing from frames was a frame behind (p50 33 ms) where the
   <video> path was not. Playing, a clip is given the frame for this far further on (s of film). */
const FRAME_LEAD = Number(new URL(location.href).searchParams.get('film-frame-lead') ?? 1 / 30);
function showFrames(c, t, play, { coming = false, presented = false, again = false } = {}) {
  const from = sourceAt(c.span, c.presentation.at - c.at, c.row);
  /* a clip's first frame is never led past: at its cut it shows that frame, then runs on led */
  const lead = FRAME_LEAD * (play?.rate ?? 1);
  const ahead = play && !coming ? (t - c.presentation.at < lead ? Math.max(t, c.presentation.at) : Math.min(t + lead, c.presentation.end - EDGE)) : t;
  const want = coming ? frameTimes(c, c.presentation.at, c.presentation.end)[0] ?? from : sourceAt(c.span, ahead - c.at, c.row);
  c.lastWant = want;
  if (play || coming) return frameVideos.show(c.fv, want, { floor: from, again });
  return frameVideos.show(c.fv, want, { wait: true, presented, again });
}

/** Let a video's file go: its decoder and buffers are freed. A page is closed (see restPage). */
function rest(c) {
  if (c.kind === 'page') { restPage(c); return; }
  if (c.fv) { frameVideos?.detach(c.fv); c.fv = null; }
  const v = c.el;
  presentedVideoFrames.delete(v);
  videoSeeks.get(v)?.();
  if (!v.paused) v.pause();
  v.preload = 'none';
  if (v.hasAttribute('src')) { v.removeAttribute('src'); v.load(); }
  c.awake = null;
  c.lastWant = c.cued = undefined;
  c.held = false;
}

/*
 * A page is open only near the playhead too, once a film has more of them than PAGES_AWAKE: each open page keeps its
 * document, its libraries and its canvases, and a browser keeps only 16 WebGL contexts at once (more, and the oldest
 * page's 3D goes blank). A film of fewer pages keeps them all open, as loaded. A page opened again is the same page:
 * a frame is a function of t (SPEC §3), so it draws what it drew before.
 */
const PAGES_AWAKE = 8;
/* pages opening at once: with PAGES_AWAKE open, no more WebGL contexts than a browser keeps */
const pageLimited = gate(4);
/** the pages open now (or opening) */
const pagesAwake = new Set();

/**
 * Open a page clip's file and wait for its window.film to be ready. Rejects when the page is not a film; resolves
 * without opening when it was let go meanwhile (see restPage).
 */
function wakePage(c) {
  const mine = c.waking = {};
  c.awake = pageLimited(async () => {
    await cuesLoaded; // ADuDir (EP41 P1): a page has its cues as its script starts
    if (c.waking !== mine) return;
    const el = c.el;
    /* a film is a picture, never scrolled: a page a little larger than its frame shows no scrollbars (some browsers
       always draw them; exports draw none) */
    el.setAttribute('scrolling', 'no');
    /* still open (closed while it loaded, see restPage): taken up again as it is; else the document there now
       (blank) is not the page's, and its window.film, if any, is gone once the page commits */
    const href = url(c.row.src).href;
    const navigate = el.getAttribute('src') !== href;
    const before = navigate ? el.contentDocument : null;
    // A browser error document may have no readable contentDocument. The requested URL still needs to change.
    if (navigate) el.src = href;
    const now = window.filmHost?.now ?? performance.now.bind(performance);
    const t0 = now();
    const film = () => {
      const doc = el.contentDocument;
      return doc && doc !== before ? doc.defaultView?.film : null;
    };
    while (typeof film()?.frame !== 'function') {
      if (c.waking !== mine) return;
      if (now() - t0 > 10000) throw new Error(`${c.row.src}: window.film with a frame() function did not appear`);
      await new Promise((r) => setTimeout(r, 20));
    }
    const win = el.contentWindow;
    await ready(win.film);
    if (c.waking !== mine) return;
    c.win = win;
    c.child = win.film;
    c.touched = new Map();
    c.drawn = false;
    /* ADuDir (upstream 0.3.2, refreshStill): a still preview may have drawn a page before its pictures came (a canvas
       drawing an image, a lazy image after the document's load): the editor draws the same moment again as each comes */
    const loadedImages = new Set();
    win.document.addEventListener('load', ({ target }) => {
      if (c.waking !== mine || !c.shown || target?.localName !== 'img') return;
      const src = target.currentSrc || target.src;
      if (!src || loadedImages.has(src)) return;
      loadedImages.add(src);
      window.__filmEditor.redraw?.();
    }, { capture: true });
    /* ADuDir: the sound effects it declares for its own moments (SPEC §2.2), kept while it rests; read again each time it
       opens, and the film's sound worked out again when they changed after the film was up (an editor's preview opens
       pages near the playhead) */
    const declared = readPageSfx(c.child.sfx);
    /* each one's length, as a sound clip's is read (a file that is not there is left out, and said) */
    const page = url(c.row.src);
    const lengths = await Promise.all(declared.sfx.map((e) => factsOf(e.id ? LIBRARY_SFX_DIR + encodeURIComponent(e.id) : new URL(/** @type {string} */ (e.src), page).href)));
    if (c.waking !== mine) return;
    const heardSfx = declared.sfx.flatMap((e, i) => {
      const d = lengths[i]?.duration;
      if (Number.isFinite(d) && d > 0) return [{ ...e, dur: d }];
      declared.problems.push(`film.sfx[${i}]: ${e.id ? `no sound ${e.id} in ADu Director's library` : `${e.src}: no such sound file`}`);
      return [];
    });
    const sfxKey = JSON.stringify(heardSfx);
    if (sfxKey !== c.sfxKey) {
      const had = c.sfxKey !== undefined || heardSfx.length > 0;
      c.sfxKey = sfxKey; c.sfx = heardSfx; c.sfxProblems = declared.problems;
      if (had && clips.includes(c)) { hear(); window.__filmEditor.learned?.(); }
    }
    /* its own size, when it says one (else its clip's size, or the stage's: see settle) */
    if (c.child.width > 0 && c.child.height > 0) c.own = { w: c.child.width, h: c.child.height };
    /* opened for the first time after the film was up (see load, upstream #240): its own length and size, which the
       film had not waited for, placed by now (it shows only once drawn) and told to the editor */
    if (c.unread) {
      c.unread = false;
      const length = c.child.duration;
      c.native = Number.isFinite(length) && length > 0 ? length : undefined;
      if (c.own && (c.own.w !== c.nw || c.own.h !== c.nh)) { c.nw = c.own.w; c.nh = c.own.h; place(c, c.row.box); }
      window.__filmEditor.learned?.();
    }
    window.__filmEditor.stage.woke?.();
  });
  pagesAwake.add(c);
  /* one woken ahead and not waited for: its failure is said when a frame of it is drawn */
  c.awake.catch(() => {});
  return c.awake;
}

/**
 * Close a page clip's document: its length and size stay known, its tweaks are put on again when it opens. Closed once
 * its own files are in: a request cut short is a failed one, which a host reports.
 */
function restPage(c) {
  pagesAwake.delete(c);
  c.awake = c.waking = null;
  c.win = c.child = null;
  c.drawn = false;
  c.touched = new Map();
  const el = c.el;
  const close = () => { if (!c.awake && el.isConnected) el.setAttribute('src', 'about:blank'); };
  if (!el.hasAttribute('src') || el.contentDocument?.readyState === 'complete') close();
  else el.addEventListener('load', close, { once: true });
}

/* ADuDir: upstream #257. */
const PAGE_LOAD_MS = 30_000; // how long an exact frame waits for a page's pictures and fonts before it is drawn without them
/** each page document's wait (see pageLoaded): a page opened again is a new document, waited for again */
const pageLoads = new WeakMap();
/**
 * For an exact frame, wait until a page's document has loaded: its pictures (its images, its CSS backgrounds) and its
 * fonts. Its film is ready before them unless its `ready` waits for them (SPEC §2), and a page without that showed its
 * pictures in a preview but lost them in an export. One loaded already is drawn at once; one still loading after
 * PAGE_LOAD_MS is drawn as it is, said once.
 */
function pageLoaded(c) {
  const doc = c.win.document;
  if (doc.readyState === 'complete' && doc.fonts.status === 'loaded') return null;
  if (!pageLoads.has(doc)) {
    let timer;
    const late = new Promise((done) => { timer = setTimeout(() => done(false), PAGE_LOAD_MS); });
    const loaded = Promise.all([
      doc.readyState === 'complete' ? null : new Promise((done) => c.win.addEventListener('load', done, { once: true })),
      doc.fonts.ready,
    ]).then(() => true);
    pageLoads.set(doc, Promise.race([loaded, late]).then((ok) => {
      clearTimeout(timer);
      if (!ok) console.error(`clip "${c.id}" (${c.src}): its page did not finish loading within ${PAGE_LOAD_MS / 1000} s (a picture or font): drawn without it`);
    }));
  }
  return pageLoads.get(doc);
}
/**
 * Wake the videos and pages near t (those on at t always), and let those far from it rest. `only`: wake only those on
 * at t, and let none rest unless far too many are awake (a scrub: the rest is done once it stops, see draw). `exact`:
 * for an exact frame (an export's), each video woken at the frame it is wanted at.
 */
/* ADuDir (track A): a clip playing from frames holds no file of its own (its file's decoder is shared, see
   adudir-frame-video.mjs): more of them are woken ahead, so a run of flash cuts has its first frames in time */
const FRAME_AWAKE_MAX = 32;
function near(t, { only = false, exact = false } = {}) {
  nearOf('video', frameVideos ? FRAME_AWAKE_MAX : AWAKE_MAX, t, only, exact);
  nearOf('page', PAGES_AWAKE, t, only, exact);
}
function nearOf(kind, max, t, only, exact) {
  const off = (c) => { const a=c.presentation?.at??c.at,b=c.presentation?.end??c.end;return t<a?a-t:t>=b?t-b:0; };
  const all = clips.filter((c) => c.kind === kind);
  const wanted = all
    .filter((c) => !c.hidden && !c.missing && (only ? off(c) === 0 : t < c.at ? c.at - t <= WAKE_AHEAD : t - c.end <= WAKE_BEHIND))
    .sort((a, b) => off(a) - off(b));
  const on = wanted.filter((c) => off(c) === 0).length;
  const keep = new Set(wanted.slice(0, Math.max(on, max)));
  for (const c of keep) wake(c, exact && kind === 'video' ? sourceAt(c.span, Math.min(Math.max(0, t - c.at), c.span.length), c.row) : null);
  /* the rest: videos far off rest, and the farthest while too many are awake (pages: only then, and never more than
     max, a scrub's included) */
  const most = only && kind === 'video' ? 2 * max : max;
  const awake = all.filter((c) => c.awake && !keep.has(c)).sort((a, b) => off(b) - off(a));
  let over = keep.size + awake.length - most;
  for (const c of awake) {
    /* one an edit is putting on screen (see cue) stays awake, wherever it is now */
    if (cueing.has(c)) continue;
    if ((kind === 'video' && !only && (c.hidden || off(c) > KEEP)) || over > 0) { rest(c); over--; }
  }
}
/** a scrub's last moment, its neighbors woken (and the far ones let go) once it stops */
let settleNear = 0;
/** the moment last drawn (or being drawn): what an edit puts on there is made ready before the edit shows */
let shownT = null;
/** clips being made ready for an edit (see cue): their files are not let go meanwhile */
// ADuDir: a late warm-up must settle before a new draw of that page can supply editable geometry.
const cueing = new Map();
function holdCue(c) {
  let held = cueing.get(c);
  if (!held) {
    let resolve;
    const done = new Promise(r => { resolve = r; });
    held = { count: 0, done, resolve }; cueing.set(c, held);
  }
  held.count++;
  return () => { if (--held.count === 0) { cueing.delete(c); held.resolve(); } };
}
/** how long an edit waits for what it puts on screen; then it shows anyway, the rest drawn as it comes */
const CUE_MS = 5000;

/** @type {Map<string, Promise<{seconds: number, start?: number, end: number | null, gaps?: [number, number][], long?: [number, number][]} | null>>} */
const frameLengths = new Map();
/** a variable-frame-rate video's irregular frames as the host said them (host.mjs frameGaps) */
const spans = (said, key) => (Array.isArray(said?.[key]) && said[key].length ? { [key]: said[key].filter((g) => Array.isArray(g) && g.length === 2 && g.every(Number.isFinite)) } : {});
/**
 * A video's frame interval and measured picture end (host.mjs, from ffprobe); null from a host that cannot tell.
 * Keep its original media duration too: a fast-seeking picture-only proxy must not shorten the allowed source tail.
 */
function frameOf(c) {
  const src = url(c.row.src);
  /* a video from another site: not the host's to say */
  if (src.origin !== location.origin) return Promise.resolve(null);
  if (!frameLengths.has(src.pathname)) {
    frameLengths.set(src.pathname, fetch(new URL(`__film/frame-duration?of=${encodeURIComponent(src.pathname)}`, location.href))
      .then((r) => (r.ok ? r.json() : null)).then((said) => (said?.seconds > 0 ? { seconds: said.seconds, start: Number.isFinite(said.start) ? said.start : undefined, end: Number.isFinite(said.end) ? said.end : null,
        ...spans(said, 'gaps'), ...spans(said, 'long') } : null)).catch(() => null));
  }
  return frameLengths.get(src.pathname).then(timing => timing ? { ...timing, mediaEnd: c.native } : null);
}

/** Wait for a video's file for an exact frame: too long is the film's error, said by the clip. */
function loaded(c) {
  let timer;
  const late = new Promise((_, fail) => {
    timer = setTimeout(() => fail(new Error(`clip "${c.id}" (${c.src}): its video did not load within ${LOAD_MS / 1000} s`)), LOAD_MS);
  });
  return Promise.race([wake(c), late]).finally(() => clearTimeout(timer));
}

/**
 * Every clip of the film, as loaded: its element, its source's own length (`native`) and picture size, and what
 * composition.html says of it now (`row`). A sound has no element. `sounds` is worked out from these, so an edit to a clip's
 * fields is applied by changing its record (see update).
 */
const clips = [];
const sounds = [];
let dissolves = [];
let beatTimes = []; // ADuDir: the film's beats (adudir-beat-fx.mjs), from its music clips.
const groupStyles = new Map();
function dissolveGroups(t) {
  const active = new Set(dissolves.filter(p => t >= p.start && t < p.end).map(p => p.track));
  sections.forEach((section, ti) => {
    if (active.has(ti)) {
      if (!groupStyles.has(section)) groupStyles.set(section, section.getAttribute('style'));
      for (const [key,value] of Object.entries({display:'block',position:'absolute',inset:'0',width:'100%',height:'100%',isolation:'isolate','z-index':String(doc.tracks.length-ti),background:'transparent',border:'0',margin:'0',padding:'0'})) section.style.setProperty(key,value,'important');
    } else if (groupStyles.has(section)) {
      const style = groupStyles.get(section); if (style === null) section.removeAttribute('style'); else section.setAttribute('style',style);
      groupStyles.delete(section);
    }
  });
}
/* ADuDir: each track's canvas background (adudir-canvas-fill.mjs), right before its section so it is under its clips
   (the same z-index, earlier) and over the tracks below; drawn after each frame, and after an edit, from the filled
   pictures on screen at their opacity now. A track with none on screen shows none. */
const fillCanvases = new Map();
function fillCanvasOf(ti) {
  let canvas = fillCanvases.get(ti);
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.setAttribute('data-adudir-fill-canvas', '');
    canvas.setAttribute('aria-hidden', 'true');
    fillCanvases.set(ti, canvas);
  }
  const section = sections[ti];
  if (section && canvas.nextSibling !== section) section.before(canvas);
  const box = fillCanvasBox(stage);
  Object.assign(canvas.style, { position: 'absolute', left: box.x + 'px', top: box.y + 'px', width: box.w + 'px', height: box.h + 'px', margin: '0', pointerEvents: 'none', zIndex: String(doc.tracks.length - ti) });
  return canvas;
}
function paintFills() {
  const layers = new Map();
  for (const c of clips) {
    if (!c.shown || !c.el || (c.kind !== 'video' && c.kind !== 'still')) continue;
    let fill = null;
    try { fill = clipFill(c.row); } catch { fill = null; }
    if (!fill) continue;
    /* a picture that moves through its transition (a push, a wipe) is whole all through it: its background is shared
       with its neighbour's by how far the transition has got, so the two add up to one (r39: a white band in a push) */
    let share = 1;
    for (const p of dissolves) {
      if (p.kind === undefined || crossFades(p.kind) || shownT == null || shownT < p.start || shownT >= p.end || (p.from !== c.id && p.to !== c.id)) continue;
      const progress = (shownT - p.start) / (p.end - p.start);
      share *= p.from === c.id ? 1 - progress : progress;
    }
    if (!layers.has(c.ti)) layers.set(c.ti, []);
    layers.get(c.ti).push({ fill, source: c.el, nw: c.nw, nh: c.nh, alpha: Number(getComputedStyle(c.el).opacity) * share, flip: clipFlip(c.row) });
  }
  for (const [ti, canvas] of fillCanvases) if (!layers.has(ti)) canvas.style.visibility = 'hidden';
  for (const [ti, list] of layers) { const canvas = fillCanvasOf(ti); paintFill(canvas, stage, list); canvas.style.visibility = 'visible'; }
}
function dissolveBlend(c, on) {
  if (on) { c.el.style.setProperty('mix-blend-mode','plus-lighter','important'); c.dissolveBlend = true; }
  else if (c.dissolveBlend) {
    const value = new Map(declarations(c.css)).get('mix-blend-mode');
    if (value) c.el.style.setProperty('mix-blend-mode',value.replace(/\s*!important\s*$/i,'')); else c.el.style.removeProperty('mix-blend-mode');
    c.dissolveBlend = false;
  }
}

/** A clip's timing, volume and placement from its composition.html row (its source already loaded). */
function settle(c, row, track, ti) {
  const where = `clip "${row.id}" (${row.src})`;
  c.row = row;
  c.ti = ti;
  c.track = ti;
  c.at = row.at ?? 0;
  /* a hidden track's clips are loaded (an editor shows them, grayed) but neither drawn nor heard */
  c.hidden = Boolean(track.hidden);
  c.volume = track.muted || c.hidden || c.missing ? 0 : (row.volume ?? 1);
  /* ADuDir: a missing file not trimmed (no #t=) has no length to place it by: in an editor's preview it keeps a
     stand-in one (MISSING_SECONDS), as the editor's timeline shows it, and the film plays on */
  const untold = c.missing && !(Number.isFinite(c.native) && c.native > 0) && row.time?.length !== 2 && (c.kind === 'video' || c.kind === 'sound');
  c.span = clipSpan(row, untold ? MISSING_SECONDS : c.native, where);
  c.end = c.at + c.span.length;
  c.fade = fittedFade(clipFade(row), c.span.length);
  try { c.animation = clipAnimation(row); } catch { c.animation = null; } // ADuDir: validated by the reader and by update.
  try { c.boxKeys = clipBoxKeys(row); } catch { c.boxKeys = null; } // ADuDir (#8): validated by the reader.
  /* a page that sets no size of its own is laid out at its clip's size, else the stage's */
  if (c.kind === 'page') { const own = c.own ?? row.size ?? stage; c.nw = own.w; c.nh = own.h; }
  dress(c, row);
  /* the tweaks of a page's elements (the clip's own entry, its fades, is not one) */
  const tweaks = row.overrides?.filter((o) => o.at !== undefined);
  if (c.kind === 'page' && JSON.stringify(c.overrides ?? []) !== JSON.stringify(tweaks ?? [])) {
    restore(c);
    c.overrides = tweaks?.length ? tweaks : undefined;
  }
}

/** The film's sound: each sound clip's and each video's own, placed where its clip sits (`clip`: whose). */
function hear() {
  sounds.length = 0;
  beatTimes = filmBeatTimes(doc.tracks); // ADuDir: where the music's beats fall, for beat effects.
  /* ADuDir: a missing clip (an editor's preview, SKIP_MISSING) has no length of its own to check a dissolve's handle
     against: it is played as missing, the film on past it (a check or an export stopped at it already) */
  dissolves = dissolvePairs(doc.tracks, new Map(clips.map(c => [c.id, {native:c.native,length:c.span.length}])), !clips.some(c => c.missing));
  if(dissolves.length&&!CSS.supports('mix-blend-mode','plus-lighter'))throw new Error('当前渲染器不支持原生叠化混合，请更新桌面渲染器。');
  for (const c of clips) { c.presentation = dissolvePresentation(c.row,dissolves,c.span,c.fade); c.presentation.fade = fittedFade(c.presentation.fade,c.presentation.end-c.presentation.at); }
  for (const c of clips) {
    /* ADuDir: a clip on a speed curve is not heard: its sound would be stretched and squeezed unevenly */
    if (c.volume <= 0 || (c.kind !== 'sound' && c.kind !== 'video') || rampOf(c.row)) continue;
    sounds.push({ clip: c.id, src: url(c.row.src).pathname, at: c.presentation.at, from: c.presentation.from, to: c.presentation.to, volume: c.volume, speed: c.span.speed,
      ...(clipVolumeEnvelope(c.row) ? { envelope: clipVolumeEnvelope(c.row) } : {}),
      ...(c.presentation.fade.some(n=>n>0) ? { fade: c.presentation.fade } : {}),
      /* ADuDir: where it sits (a duck follows tracks by id) and its duck, worked out by the host when it mixes */
      ...(doc.tracks[c.track]?.attrs?.['data-adudir-track-id'] ? { trackId: doc.tracks[c.track].attrs['data-adudir-track-id'] } : {}),
      ...(c.row.attrs?.['data-adudir-duck'] !== undefined ? { duck: c.row.attrs['data-adudir-duck'] } : {}) });
  }
  /* ADuDir: each page's own sound effects (adudir-page-sfx.mjs), where its clip plays those moments now */
  for (const c of clips) {
    if (c.kind !== 'page' || !c.sfx?.length) continue;
    const page = url(c.row.src);
    /* on a speed curve, each moment where the curve shows it (adudir-page-sfx.mjs) */
    const ramp = rampOf(c.row);
    /* a curve is over the clip's own span (film-doc.mjs sourceAt), not a transition's handles */
    sounds.push(...placePageSfx(ramp ? { id: c.id, at: c.at, from: c.span.from, to: c.span.to, speed: c.span.speed, volume: c.volume, ramp, length: c.span.length }
      : { id: c.id, at: c.presentation.at, from: c.presentation.from, to: c.presentation.to, speed: c.span.speed, volume: c.volume }, c.sfx,
      (e) => e.id ? url(LIBRARY_SFX_DIR + encodeURIComponent(e.id)).pathname : new URL(/** @type {string} */ (e.src), page).pathname)
      .map((x) => ({ ...x, ...(doc.tracks[c.track]?.attrs?.['data-adudir-track-id'] ? { trackId: doc.tracks[c.track].attrs['data-adudir-track-id'] } : {}) })));
  }
}

/**
 * A clip's file has to be there: a missing one is said at once, by its name (not as a page that never answered).
 * In an editor's preview (SKIP_MISSING) it is not an error: false, and the clip is played as missing.
 */
async function mustBeThere(src) {
  const res = await fetch(url(src), { method: 'HEAD' }).catch(() => null);
  if (!(res && res.status === 404)) return true;
  if (SKIP_MISSING) return false;
  throw new Error(`${src}: there is no such file`);
}

/** Clips loaded so far: what a host waiting for `ready` sees moving (see host.mjs). */
let progress = 0;

/**
 * Take over one clip's element (`el`, the file's own, or one an update made): read its source and make its record.
 * A video's file is read for its length and size only; it loads when the playhead comes near (see near).
 */
async function load(row, track, ti, el) {
  const kind = kindOf(row);
  /* the element's own style as the file wrote it, its place (left, top…) included: place() writes over that */
  const c = { kind, id: row.id, src: row.src, track: ti, el, node: el, touched: new Map(), found: [], drawn: false, shown: false, css: el.getAttribute('style') ?? '' };
  if (kind === 'sound') {
    /* a sound is heard in the mix (see hear), never by its element */
    el.pause?.();
    el.preload = 'none';
    c.el = null;
    const facts = await factsOf(row.src);
    if (!facts && !(await mustBeThere(row.src))) c.missing = true;
    c.native = facts?.duration ?? 0;
  } else if (kind === 'still') {
    await el.decode().catch(() => {});
    if (!el.naturalWidth && !(await mustBeThere(row.src))) c.missing = true;
    c.nw = el.naturalWidth || stage.w; c.nh = el.naturalHeight || stage.h;
  } else if (kind === 'video') {
    el.muted = true; el.playsInline = true;
    rest(c);
    const facts = await factsOf(row.src);
    if (!facts && !(await mustBeThere(row.src))) c.missing = true;
    c.native = facts?.duration ?? NaN;
    c.movieStart = facts?.movieStart;
    c.nw = facts?.w || stage.w; c.nh = facts?.h || stage.h;
  } else if (!(await mustBeThere(row.src))) {
    /* a page that is not there: its clip keeps its time, at the stage's size */
    c.missing = true;
    c.nw = stage.w; c.nh = stage.h;
  } else if (SKIP_MISSING && row.time?.length === 2) {
    /* an editor's preview: a page whose #t= is its length opens when the playhead comes near (see near), its own
       length and size learned then (see wakePage); the film is up without waiting for every page of a long film
       (upstream #240). Exports and checks open every page as before. */
    c.row = row;
    c.unread = true;
  } else {
    /* opened to read its length (the host serves it unopened, see holdPages; filmStart gives it the stage's size) */
    c.row = row;
    await wakePage(c);
    /* a page without a duration has no end: its clip's #t= is its length, as a still's */
    const length = c.child.duration;
    c.native = Number.isFinite(length) && length > 0 ? length : undefined;
    /* more pages than are kept open: the ones read later close again until the playhead comes near (see near) */
    if ([...pagesAwake].filter((p) => p.child).length > PAGES_AWAKE) restPage(c);
  }
  settle(c, row, track, ti);
  progress++;
  return c;
}

/**
 * Load clips side by side (a few files at a time, see limited) and give their records in file order; a clip that
 * fails is said, the first one in the file's order when several do.
 */
async function loadAll(list) {
  const settled = await Promise.allSettled(list.map(({ row, track, ti, el }) => load(row, track, ti, el)));
  const failed = settled.find((s) => s.status === 'rejected');
  if (failed) throw failed.reason;
  return settled.map((s) => s.value);
}

/* ADuDir (EP41 P1): the film's cues and its voice clips' words (host `__film/cues.json`, adudir-cues.mjs), worked out
   where each clip plays now; a page asks for them in its own seconds (host.mjs FILM_CUES: filmHost.cue / line / cues).
   Loaded before any page opens, so a page has them as its script starts. */
const cueTable = fetch(new URL('__film/cues.json', own), { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null)
  .then((v) => ({ cues: Array.isArray(v?.cues) ? v.cues : [], lines: v?.lines && typeof v.lines === 'object' ? v.lines : {} }));
let cueData = { cues: [], lines: {} };
/* the first reading, put in place once: a later one (__filmEditor.cues) is not overwritten by it */
const cuesLoaded = cueTable.then((v) => { if (!cuesRead) { cueData = v; cuesRead = true; } });
let cuesRead = false;
const ms = (t) => (t == null ? null : Math.round(t * 1000) / 1000);
/** Where a clip plays now: its place on the film and its file's seconds (once loaded), else as its row says. */
function placeOf(id) {
  const c = clips.find((x) => x.row.id === id);
  const row = c?.row ?? doc.tracks.flatMap((t) => t.clips).find((r) => r.id === id);
  if (!row) return null;
  const speed = c?.span?.speed ?? (row.speed > 0 ? row.speed : 1), from = c?.span?.from ?? row.time?.[0] ?? 0;
  const length = c?.span?.length ?? (Array.isArray(row.time) && row.time.length === 2 ? (row.time[1] - from) / speed : Infinity);
  return { at: c?.at ?? row.at ?? 0, from, speed, length };
}
/** A film second of a cue (adudir-cues.mjs cueFilmTime, here where the film plays). */
function cueSecond(fact) {
  const off = fact.offset ?? 0;
  if (fact.source === undefined && fact.edge === undefined) return fact.at == null ? null : ms(fact.at + off);
  const p = placeOf(fact.clip);
  if (!p) return fact.at ?? null;
  if (fact.edge === 'start') return ms(p.at + off);
  if (fact.edge === 'end') return ms(p.at + p.length + off);
  const t = p.at + (fact.source - p.from) / p.speed;
  return t < p.at - 1e-6 || t > p.at + p.length + 1e-6 ? (fact.at ?? null) : ms(t + off);
}
/** The page clip a frame is (its record once placed; while the film loads, its row: a page opens before it is placed). */
function askingClip(frame) {
  if (!frame) return null;
  const c = clips.find((x) => x.el === frame);
  if (c?.span) return { at: c.at, span: c.span, row: c.row };
  for (let ti = 0; ti < elements.length; ti++) {
    const ci = elements[ti]?.indexOf(frame) ?? -1;
    const row = ci >= 0 ? doc.tracks[ti]?.clips[ci] : null;
    if (row && typeof row.at === 'number') return { at: row.at, span: { from: row.time?.[0] ?? 0, speed: 1, length: Infinity }, row: null };
  }
  return null;
}
/* what each page asked for and was told (its frame → key → answer), so a cue changed reopens only the pages it changes */
const cueAsked = new Map();
window.__filmCues = (kind, frame, arg) => {
  const answer = cueAnswer(kind, frame, arg);
  if (frame) { if (!cueAsked.has(frame)) cueAsked.set(frame, new Map()); cueAsked.get(frame).set(JSON.stringify([kind, arg ?? null]), JSON.stringify(answer ?? null)); }
  return answer;
};
function cueAnswer(kind, frame, arg) {
  const c = askingClip(frame);
  /* in the asking page's own seconds (its span, unclamped: a moment before it starts is negative); the film's own when
     the asker is not one of its pages */
  const local = (t) => (t == null ? null : c ? (c.row ? sourceAt(c.span, t - c.at, c.row) : c.span.from + (t - c.at)) : t);
  if (kind === 'cue') { const f = cueData.cues.find((x) => x.name === arg); return f ? local(cueSecond(f)) ?? undefined : undefined; }
  if (kind === 'cues') return Object.fromEntries(cueData.cues.map((f) => [f.name, local(cueSecond(f))]));
  if (kind === 'line') {
    const words = cueData.lines[arg], p = words && placeOf(arg);
    if (!p) return undefined;
    const film = (s) => ms(p.at + (s - p.from) / p.speed);
    /* 总负责 11-13 (对比窗口 #11): the words this clip plays, not its whole recording's — a word looked up by its text
       (indexOf) found the same word said before the clip's in point, outside the clip. A word is the clip's when it
       starts in its part of the file; punctuation goes with the word before it */
    const to = p.from + p.length * p.speed;
    let keep = false;
    const played = words.filter(([, s]) => { if (s != null) keep = s >= p.from - 1e-6 && s < to - 1e-6; return keep; });
    return { at: local(p.at), end: local(ms(p.at + p.length)), text: played.map((w) => w[0]).join(''),
      chars: played.map(([ch, s]) => ({ c: ch, at: s == null ? null : local(film(s)) })) };
  }
  return undefined;
}

/* window.film is there at once and `ready` is the loading: a film of many pages (each with its own libraries and
   fonts from the network) takes longer to load than a host waits for the object to appear. Ready is every clip's
   length and place known and every page ready; a video's picture loads when a frame needs it. */
const loading = (async () => {
  await framesLoaded; // ADuDir (track A)
  /* 总负责 11-13 (对比窗口 #21): the cues and voice lines are in before any page opens, so filmHost.line() / cue() answer
     a page's first frame (and its script as it starts) — one of two look instances got nothing and drew it twice */
  await cuesLoaded;
  clips.push(...await loadAll(doc.tracks.flatMap((track, ti) => track.clips.map((row, ci) => ({ row, track, ti, el: elements[ti][ci] })))));
  hear();
})();
/* a film that cannot load (a clip with no length, a missing file) is the host's to report, once, when it awaits
   `ready`: until it does, that is not an error nobody handled */
loading.catch(() => {});

/*
 * ADuDir (upstream #93): renders, stretches of the film the editor had rendered into a video because they played late
 * (studio/server/preview-cache.mjs), given as `{ a, b, src, start }` (`start`: the film second the file starts at; a
 * stretch's own by default). While the film plays through one, its video plays above everything, kept on the film's
 * clock as a video clip is; the clips under it are drawn only a few times a second, out of sight, and every frame again
 * just before it ends, so they are on screen as it ends. Stopped, the film is drawn as ever and the render goes once
 * that is on screen. A film exported or looked at has none.
 *
 * ADuDir (track B): the whole film rendered while the editor was idle comes as one file, given as the stretches of it
 * still the film's (all of it, or around what was edited since): within one there is no seam to hand over at. Far from
 * a render's end (RENDER_FAR) the clips under it are not drawn at all and their videos rest; from there they are drawn
 * a few times a second to get ready, then every frame (RENDER_HANDOVER). Stopped inside a render, it is sought to where
 * the film stopped, out of sight, so play starts from it at once.
 */
const renders = [];
const RENDER_HANDOVER = 0.5; // s: how long before a render ends the clips under it are drawn every frame again
const RENDER_WARM = 0.25;    // s: before that, they are drawn this often, out of sight (see draw)
const RENDER_FAR = 3;        // s: further than this from a render's end, the clips under it are not drawn at all
const RENDER_CUE_MS = 200;   // ms: stopped this long inside a render, it is sought there (out of sight) for play
const RENDER_SEEK = 0.1;     // s: a render this far from the film's clock while it plays is sought, not steered
/** the film second the clips under a render were last drawn at */
let warmAt = -Infinity;
/** the render playing now, or null */
let renderOn = null;
/** the clips' videos were let rest under a render (far from its end) */
let rested = false;
let renderCue = 0;
/** The renders the film has now (each a video clip of its own, kept while it is the same stretch of the same file). */
function setRenders(list) {
  const keyOf = (r) => `${r.src}\0${r.a}\0${r.b}\0${r.start ?? r.a}`;
  const kept = new Map(renders.map((r) => [keyOf({ src: r.row.src, a: r.at, b: r.end, start: r.start }), r]));
  const next = [];
  for (const { a, b, src, start = a } of list) {
    const key = keyOf({ src, a, b, start });
    const had = kept.get(key);
    if (had) { kept.delete(key); next.push(had); continue; }
    const el = document.createElement('video');
    el.muted = true; el.playsInline = true; el.preload = 'none';
    /* ADuDir (track B): where its file starts on the film, for a probe (preview-check) to tell its frames' film time */
    el.dataset.start = String(start);
    Object.assign(el.style, { position: 'absolute', left: '0', top: '0', margin: '0', objectFit: 'fill', visibility: 'hidden', pointerEvents: 'none' });
    document.body.append(el);
    next.push({ kind: 'video', id: `render ${a}-${b}`, el, at: a, end: b, start, span: { from: a - start, to: b - start, speed: 1, length: b - a }, row: { src }, awake: null });
  }
  for (const r of kept.values()) { r.el.pause(); r.el.removeAttribute('src'); r.el.load(); r.el.remove(); if (renderOn === r) renderOn = null; }
  renders.splice(0, renders.length, ...next);
}
/** ADuDir (track B): a render's file given to its video, once; `preload` 'metadata' while stopped (cued): a film's
 *  render is hundreds of MB, and its video buffering on after a seek held up the sound's own loading as play was
 *  pressed (1–3 s in the app on a busy disk), 'auto' while it plays. */
function wakeRender(r, preload = 'auto') {
  if (r.el.preload !== preload) r.el.preload = preload;
  if (!r.awake) { r.el.src = r.row.src; r.awake = true; }
}
/**
 * ADuDir (track B): stopped at t: the render t is in (if any) is sought there once the film has stayed there a moment,
 * out of sight and paused, so pressing play shows it moving at once (not after a seek into it).
 */
function cueRender(t) {
  clearTimeout(renderCue);
  const r = renders.find((x) => t >= x.at && t < x.end);
  if (!r) return;
  renderCue = setTimeout(() => {
    if (shownT !== t || lastPlay) return;
    wakeRender(r, 'metadata');
    const want = r.span.from + (t - r.at);
    if (!r.el.paused) r.el.pause();
    if (Math.abs(r.el.currentTime - want) > 0.5 / Math.max(1, doc.fps ?? 30)) r.el.currentTime = want;
  }, RENDER_CUE_MS);
}
/**
 * While playing (`play`), at frame t: the render the film is in plays and shows, one coming up gets ready. True when
 * the clips are not to be drawn this frame (a render covers them, not near its end).
 */
function playRenders(t, play) {
  if (!play) { if (renders.length) cueRender(t); rested = false; }
  const on = play ? renders.find((r) => play.now >= r.at && play.now < r.end) ?? null : null;
  for (const r of renders) {
    Object.assign(r.el.style, { width: stage.w + 'px', height: stage.h + 'px', zIndex: String(doc.tracks.length + 2) });
    r.readying = false;
    if (r === on) continue;
    if (play && r.at > play.now && r.at - play.now < WAKE_AHEAD * play.rate) {
      wakeRender(r);
      if (r.at - play.now < CUE_AHEAD * play.rate) { getReady(r, (r.at - play.now) / play.rate, play.rate); r.readying = true; }
      continue;
    }
    /* stopped: the one cued where the film stopped stays as it is (see cueRender) */
    if (!play) continue;
    if (!r.el.paused) r.el.pause();
    /* far from where the film plays: its file let go, as a video clip's (see near) */
    if (r.awake && (r.at - play.now > KEEP || play.now - r.end > KEEP)) { r.el.removeAttribute('src'); r.el.load(); r.awake = null; }
  }
  if (!on) { renderOn = null; rested = false; return false; }
  wakeRender(on);
  /* ADuDir (track B): a render is the film's own frames: more than a few frames off (it was not where the film stopped:
     the film changed under it, a page reloaded) it is sought there, the film drawn live meanwhile, rather than nudged
     3 % at a time (a third of a second off took ten seconds to close in the app) */
  const want = on.span.from + (play.now - on.at);
  if (!on.el.seeking && Math.abs(on.el.currentTime - want) > RENDER_SEEK * Math.max(1, play.rate)) on.el.currentTime = want;
  roll(on, want, play.now - on.at, play.rate, false, play.wait > 0 ? play.wait : 0);
  /* not ready, or seeking (its frame there not decoded yet: what it shows is from before): the film drawn live */
  if (on.el.readyState < 2 || on.el.seeking) { renderOn = null; rested = false; return false; }
  /* ADuDir (track A): clips from frames move at once; the render (its <video>) takes over only once it plays in step */
  if (frameVideos && (on.el.paused || Math.abs(on.el.currentTime - want) > 2 * ROLL_STEER)) { renderOn = null; rested = false; return false; }
  renderOn = on;
  on.el.style.visibility = 'visible';
  /* ADuDir (track B): far from its end, the clips under it are not drawn (see draw: drawn "now"), and their videos rest */
  if ((on.end - t) / Math.max(0.01, play.rate) > RENDER_FAR) {
    /* (track A: a frame video's stream is never paused, see stopRolling; its frames are not asked for meanwhile, see draw) */
    if (!rested) { rested = true; for (const c of clips) if (c.kind === 'video' && !c.fv) { unstart(c); if (!c.el.paused) c.el.pause(); } }
    warmAt = t;
    return true;
  }
  rested = false;
  /* near its end: the clips under it are drawn a few times a second, out of sight, their videos playing on: paused, a
     page's many would be let go by the browser (it suspends paused players past a few), and at the render's end each is
     still in step */
  return t < on.end - RENDER_HANDOVER;
}
/** The renders but `keep` go from the screen (the film drawn under them is all there). */
function hideRenders(keep = null) {
  for (const r of renders) {
    if (r === keep) continue;
    if (r.el.style.visibility !== 'hidden') r.el.style.visibility = 'hidden';
    /* ADuDir: one running up to its start (getReady) runs on: paused here, it was started again the next frame */
    if (!r.readying) unstart(r);
    if (!r.el.paused && !r.readying) r.el.pause();
  }
}

/**
 * Draw the film at t. `live`: a person is watching (an editor, or the film opened as a page), so videos play by
 * themselves while frames come in order, and a scrub's frame does not wait for its video to be on screen; otherwise
 * the frame is exact (an export's, `look`'s).
 */
// ADuDir R6 (MANUAL「可调参数」): a page reads its declared parameters, the custom properties of its `:root` override,
// while it draws. They are put on before frame(t) too (an override is otherwise put on after it), remembered like any
// override's change, so taking one away puts the page's own value back.
const rootStyles = (list) => (list ?? []).filter((o) => (o.at === ':root' || o.at === 'html') && !o.n && !o.when && o.style).map((o) => o.style);
function paramsBeforeFrame(c, list) {
  const root = c.win?.document?.documentElement;
  if (!root) return;
  for (const style of rootStyles(list)) for (const [k, v] of Object.entries(style)) {
    if (!k.startsWith('--')) continue;
    let saved = c.touched.get(root);
    if (!saved) { saved = { props: new Map(), texts: null }; c.touched.set(root, saved); }
    if (!saved.props.has(k)) saved.props.set(k, [root.style.getPropertyValue(k), root.style.getPropertyPriority(k)]);
    root.style.setProperty(k, String(v), 'important');
  }
}
/**
 * 总指挥 11-21（B261121-44, 996「同一时刻两张画面」, motiongit 定位的第 3 个根因）: one frame of a page at a time. A page draws
 * its moment with page-wide state (its current time, a video it waits on), so two frame() calls on it at once mix their
 * moments. Three ways reach a page's frame — the draw, a warm-up before its cut, a parameter's repaint (not awaited) — and a
 * draw its host gave up on (timed out) is still running in the page: each call waits for the one before on the same page
 * to have really ended. A page loaded again (a new window, so a new film) starts afresh: a hung page never holds its next.
 */
function onePageAtATime(c, work) {
  const film = c.child;
  if (!film) return Promise.resolve();
  const tail = c.frameTail && c.frameTailFor === film ? c.frameTail : Promise.resolve();
  // the page's clock, overrides and parameters belong to the frame being drawn: all of it waits its turn
  const run = tail.then(() => (c.child === film ? work(film) : undefined));
  c.frameTail = run.then(() => {}, () => {});
  c.frameTailFor = film;
  return run;
}
/** ADuDir R6: a page that declares parameters draws them in frame(t): when one changes, its moment is drawn again. */
async function repaintParams(c) {
  if (c.kind !== 'page' || !c.drawn || !c.child || !c.win?.film?.params || shownT == null) return;
  const t = shownT;
  if (c.hidden || !showsAt(c.at, c.end, t)) return;
  const local = sourceAt(c.span, t - c.at, c.row, c.native), time = c.span.from + (t - c.at) * c.span.speed;
  const list = () => c.preview ?? c.overrides;
  await onePageAtATime(c, async (film) => {
    beforeOverrideFrame(c, list(), time);
    paramsBeforeFrame(c, list());
    c.win.filmHost?.time?.(local);
    try { await film.frame(local); } catch { return; }
    c.win.filmHost?.settle?.(local);
    c.overrideTime = time;
    override(c, list());
  }).catch(() => {});
}
const paramsKey = (list) => JSON.stringify(rootStyles(list));

/* ADuDir (EP41 F20): whether a clip shows at t. A composition's times are read to a nanosecond (film-doc toSeconds), and
   a frame's time is a division: a clip placed on a frame (at="12.416666666666666", frame 745 at 60 fps) was read as
   12.416666667, after the frame, while the clip before it had ended: that frame showed no clip at all. Its edges are
   taken a microsecond early (far less than a frame, far more than the rounding), the end as the start: a cut stays
   one frame */
const EDGE = 1e-6;
const showsAt = (/** @type {number} */ start, /** @type {number} */ end, /** @type {number} */ t) => t >= start - EDGE && t < end - EDGE;

async function draw(t, live, play = undefined) {
  if (!live) dropFrames(); // ADuDir (track A): an exact frame is always the <video>'s
  shownT = t;
  clearTimeout(rollStop);
  /* ADuDir (upstream #93): the host says the film plays (`play`: { rate, now }, `now` the film second this moment, t the
     frame on its way to the screen) or that it is still (null). A host that never says (undefined) is followed as
     before: frames in order at about the clock's pace are playing, and when they stop coming every video stops */
  if (play === undefined && live) play = playedOn() ?? legacyPlay(t);
  else lastLive = { t: -Infinity, at: 0 };
  if (live && play && !play.legacy) lastPlay = { play, at: performance.now() };
  else if (live && play === null) lastPlay = null;
  const playing = live && play != null;
  if (!playing) stopRolling();
  else if (play.legacy) rollStop = setTimeout(stopRolling, 150);
  clearTimeout(settleNear);
  if (live && !playing) { near(t, { only: true }); settleNear = setTimeout(() => near(t), 250); } else near(t, { exact: !live });
  /* a render of this stretch plays instead of the clips (see setRenders). Under it they are drawn a few times a
     second, out of sight: what a page loads as it goes comes as it would, not all at once as the render ends */
  const covered = live && playRenders(t, playing ? play : null);
  /* ADuDir (track A): the frames the clips want; none while a render plays far from its end (its clips not drawn) */
  if (live && frameVideos && !(covered && rested)) wantFrames(t, playing ? play : null);
  if (covered && Math.abs(t - warmAt) < RENDER_WARM) return;
  warmAt = t;
  dissolveGroups(t);
  /* ADuDir (EP41 F16): a moment of a blurred frame (the host's `filmHost.exposure`: the frame's own time) shows the
     clips that frame shows, each at a moment inside its own span: a cut is between two frames, never inside one
     exposure (a hard cut on a frame's time drew half of each shot, white and black averaged to a grey frame) */
  const exposure = live ? null : window.filmHost?.exposure ?? null;
  const asked = t, shownAt = exposure ?? asked;
  await Promise.all(clips.map(async (c) => {
    if (c.kind === 'sound') return;
    const on = !c.hidden && !c.missing && showsAt(c.presentation.at, c.presentation.end, shownAt);
    const t = !on ? asked : Math.min(Math.max(asked, c.presentation.at), c.presentation.end - EDGE);
    dissolveBlend(c, on && dissolves.some(p => crossFades(p.kind) && (p.from === c.id || p.to === c.id) && t >= p.start && t < p.end));
    c.shown = on;
    const appears = on && c.el.style.visibility !== 'visible';
    c.el.style.visibility = on ? 'visible' : 'hidden';
    if (on) { moveAt(c, t); fadeAt(c, t); }
    if (!on) {
      if (c.kind !== 'video') return;
      /* ADuDir (track A): one coming on soon shows its first frame, hidden, so it cuts in on it */
      if (frameVideos && !c.domOnly) { if (c.fv && c.presentation.at > t && c.presentation.at - t < (playing ? FRAMES_COMING[0] * play.rate : FRAMES_COMING[1])) showFrames(c, t, null, { coming: true }); return; }
      unstart(c);
      if (playing && c.awake && c.at > t && c.at - play.now < CUE_AHEAD * play.rate) getReady(c, (c.at - play.now) / play.rate, play.rate);
      else { videoSeeks.get(c.el)?.(); if (!c.el.paused) c.el.pause(); c.lastWant = c.cued = undefined; }
      return;
    }
    if (c.kind === 'still') return;
    /* ADuDir (track A): from frames; one still opening its file is drawn by the next frame (playing) or waited for (glance) */
    if (c.kind === 'video' && c.fv) { await showFrames(c, t, playing ? play : null, { presented: true, again: appears }); return; }
    if (c.kind === 'video' && frameVideos && !c.domOnly && playing) return;
    if (c.kind === 'video') {
      const want = sourceAt(c.span, t - c.at, c.row);
      if (playing) {
        /* 它此刻该在的位置（不是正要画出的那一帧）：视频自己的时钟会走到那一帧 */
        const { now: filmNow, wait } = playNow(play);
        const local = Math.min(Math.max(filmNow, c.presentation.at), c.presentation.end - EDGE) - c.at, now = sourceAt(c.span, local, c.row);
        const pace = paceAt(c, local) * play.rate;
        learnLag(c, now, pace);
        if (c.held) step(c, now); else roll(c, now, local, play.rate, false, wait);
        noteSync(c, now, pace, wait);
        return;
      }
      c.held = false;
      /* W0054 (Windows 11-17: a September export of two phone HEVC clips stopped at 「准备工程 · 2%」 for 21 minutes, again):
         an export's page is not live, so W0017's laid-out-only measure (glance) never reached it — each of 280 moments
         waited ≈5 s for a frame the headless browser never presented (video_frame_not_presented, swallowed by
         shownSizes). Laid out only, a video is given its file and a moment for its size, as in the editor */
      if (live || layoutOnly()) { await glance(c, want, appears); return; }
      if (!c.el.paused) c.el.pause();
      c.lastWant = want;
      try {
        await loaded(c);
        /* a video coming on: shown before it is sought. A frame made current in the moment it turns visible is said to
           be presented, yet the picture keeps the frame it had for a second or so (Chromium, its frames sent apart from
           the page's): the same t drew two pictures */
        if (appears) await frames(2);
        await showVideoAt(c.el, want, await frameOf(c));
        if (FILM_STILL) clearStill(c.el);
      } catch (error) {
        /* 总指挥 11-16 (Windows #7): a picture drawn to be looked at shows that moment as ffmpeg decodes it; an export
           keeps requiring the browser to present the exact frame. */
        if (FILM_STILL && stillable(error)) { await showStill(c.el, want); return; }
        if (error?.code !== 'video_frame_not_presented') throw error;
        // Reopen once after the seek retries. A new decoder can present the same source time without using a stale frame.
        rest(c);
        presentedMedia.delete(c.el);
        wake(c, want);
        await loaded(c);
        c.lastWant = want;
        await frames(2);
        await showVideoAt(c.el, want, await frameOf(c), { force: true });
      }
      return;
    }
    /* a page closed while the playhead was far (see near): opened again, then drawn; one that will not open is the
       film's error in an exact frame, and shows nothing to a person watching */
    if (!c.child) {
      /* adudir-66 11-13 (总负责, the preview-feel bench): while the film plays, a page still opening is opened alongside,
         not waited for. One slow to open (or not a film page: up to 10 s for its window.film) held every clip of the
         film, a frame a second at most (bridge.js gives up on a frame after 1 s): its cuts came 400–660 ms late */
      /* (its own flag: c.waking is wakePage's, which tells an opening let go from the one going on) */
      if (playing) { if (!c.openingAside && !c.waking) { c.openingAside = true; void wake(c).catch(() => {}).finally(() => { c.openingAside = false; }); } return; }
      try { await wake(c); } catch (e) { if (live) return; throw new Error(`clip "${c.id}" (${c.src}): ${e?.message ?? e}`); }
      if (!c.child || !c.shown) return;
    }
    /* an exact frame shows the page's pictures: it waits for them, as a video clip's frame waits for its file */
    if (!live) await pageLoaded(c);
    const local = sourceAt(c.span, t - c.at, c.row, c.native);
    if (cueing.has(c)) await cueing.get(c).done; // ADuDir: do not let a timed-out cue paint over this frame later.
    if (!c.child || !c.shown) return;
    await onePageAtATime(c, async (film) => {
      if (!c.shown) return;
      beforeOverrideFrame(c, undefined, c.span.from + (t-c.at)*c.span.speed); // ADuDir: unkeyed axes keep the current authored animation; occurrence windows switch before the page draws.
      paramsBeforeFrame(c, c.preview ?? c.overrides); // ADuDir R6: parameters are read while the page draws.
      /* ADuDir (EP41 F16): a film inside this one keeps its own cuts out of the exposure too: the frame's time, in the clip's */
      if (c.win.filmHost) c.win.filmHost.exposure = exposure == null ? null : sourceAt(c.span, Math.min(Math.max(exposure, c.presentation.at), c.presentation.end - EDGE) - c.at, c.row, c.native);
      c.win.filmHost?.time?.(local);
      /* a page's error says which clip and which of its own seconds, not only the film's t */
      try { await film.frame(local); }
      catch (e) { throw new Error(`clip "${c.id}" (${c.src}) at its ${Number(local.toFixed(3))}s: ${e?.message ?? e}`); }
      c.win.filmHost?.settle?.(local);
      if (!live) await Promise.all([mediaShown(c.win.document), picturesShown(c.win.document)]);
      c.drawn = true;
      c.overrideTime = c.span.from + (t-c.at)*c.span.speed; // ADuDir: source clock keeps keys stable through trim/move/hold.
      override(c, c.preview ?? c.overrides);
    });
  }));
  /* the film drawn: a render not playing now goes */
  if (renders.length) hideRenders(playing ? renderOn : null);
  if (shownT === t) paintFills(); // ADuDir: canvas backgrounds, from the pictures this frame shows.
}

window.film = {
  get duration() { return Math.max(0.001, ...clips.filter((c) => !c.hidden).map((c) => c.end)); },
  width: stage.w, height: stage.h,
  ready: loading,
  frame(t) { return draw(t, false); },
};

/* for every tool that plays the film's sound (render, look, Studio's preview and exports): what is heard, where, how
   loud; `src` is a path on the film's origin */
window.__filmSounds = () => sounds;
window.__filmDissolves = () => dissolves;
/* for a host waiting for `ready`: how many clips have loaded, so a long film still loading is told from a stuck one */
window.__filmProgress = () => progress;
/* adudir-66 11-13 (对比窗口 #28): for `look`: what is on screen now, top first — each video with the frame it presented
   (its media time) and where it was sought, each page with its box — so two pictures of the same t that differ are told
   apart: a video that showed another frame, or what is drawn over and around the videos */
window.__filmShownNow = () => {
  const z = (c) => Number(getComputedStyle(c.el).zIndex) || 0;
  return clips.filter((c) => c.shown && c.el && (c.kind === 'video' || c.kind === 'page'))
    .map((c, i) => ({ c, i })).sort((a, b) => z(b.c) - z(a.c) || b.i - a.i).map(({ c }) => ({
      kind: c.kind, id: c.id, src: c.src,
      rect: (({ left, top, width, height }) => ({ x: left, y: top, w: width, h: height }))(c.el.getBoundingClientRect()),
      ...(c.kind === 'video' ? { media: presentedMedia.get(c.el) ?? null, want: c.lastWant ?? null } : {}),
    }));
};
/* for `look`: where each picture starts, to check the picture is there */
window.__filmCuts = () => clips.filter((c) => c.kind !== 'sound' && !c.hidden).map((c) => ({ id: c.id, src: c.src, at: c.at, end: c.end }));
/* for an editor: where every clip sits on the film, sounds included, in seconds, its source's own length and picture
   size (a page's width × height, a video's frame, a still's pixels; none for a sound), whether it is a page that sets
   no size of its own (`reflows`: laid out at its clip's size, else the stage's), and how a picture looks */
window.__filmSpans = () => clips.map((c) => ({
  id: c.id, src: c.src, track: c.track, at: c.at, end: c.end, native: Number.isFinite(c.native) ? c.native : null,
  ...(c.kind !== 'sound' && c.nw > 0 && c.nh > 0 ? { w: c.nw, h: c.nh } : {}),
  ...(c.kind === 'page' && !c.own ? { reflows: true } : {}),
  ...(c.el ? { look: lookOf(c) } : {}),
}));
/**
 * For `look` (总负责 11-14, 对比窗口 #29): each picture showing now that a picture over it covers whole, for all its time, and
 * that cannot be seen through — so none of it ever shows (a page put on a track under the film's background). Opaque only when sure: a page
 * whose own background is solid, an mp4 / mov video or a jpg filling its box, at full opacity, square, not blended,
 * clipped or filtered, its box square on the stage. What it covers is what of the clip is on the stage.
 */
window.__filmCovered = () => {
  const shown = clips.filter((c) => c.kind !== 'sound' && c.el && !c.hidden && c.el.style.visibility === 'visible' && seen(window, c.el)).sort((a, b) => a.ti - b.ti);
  const rectOf = (c) => {
    const m = matrixOf(c), pts = [[0, 0], [c.w, 0], [c.w, c.h], [0, c.h]].map(([x, y]) => m.transformPoint(new DOMPoint(x, y)));
    return { square: Math.abs(m.b) < 1e-6 && Math.abs(m.c) < 1e-6, l: Math.min(...pts.map((p) => p.x)), t: Math.min(...pts.map((p) => p.y)), r: Math.max(...pts.map((p) => p.x)), b: Math.max(...pts.map((p) => p.y)) };
  };
  const solidColor = (v) => { const m = /rgba?\(([^)]+)\)/.exec(v ?? ''); if (!m) return false; const parts = m[1].split(/[ ,/]+/).filter(Boolean); return parts.length < 4 || Number(parts[3]) >= 0.99; };
  const opaque = (c) => {
    let opacity = 1;
    for (let node = c.el; node && node.nodeType === 1; node = node.parentElement) opacity *= Number(getComputedStyle(node).opacity);
    if (opacity < 0.999) return false;
    const css = getComputedStyle(c.el);
    if (parseFloat(css.borderTopLeftRadius) > 0 || parseFloat(css.borderBottomRightRadius) > 0 || (css.clipPath && css.clipPath !== 'none') || (css.filter && css.filter !== 'none')
      || css.mixBlendMode !== 'normal' || (css.maskImage && css.maskImage !== 'none')) return false;
    const file = String(c.src ?? '').split(/[?#]/)[0].toLowerCase();
    if (c.kind === 'page') {
      try { const doc = c.win?.document; return Boolean(doc) && (solidColor(c.win.getComputedStyle(doc.documentElement).backgroundColor) || (doc.body && solidColor(c.win.getComputedStyle(doc.body).backgroundColor))); }
      catch { return false; }
    }
    if (!(c.kind === 'video' ? /\.(mp4|m4v|mov)$/.test(file) : /\.(jpe?g)$/.test(file))) return false;
    /* letterboxed (contain, or scale-down) shows what is under it at the bars */
    const fit = css.objectFit;
    return fit === 'cover' || fit === 'fill' || !(c.nw > 0 && c.nh > 0) || Math.abs(c.nw / c.nh - c.w / c.h) < 0.01;
  };
  const out = [];
  for (const [i, c] of shown.entries()) {
    const me = rectOf(c), l = Math.max(0, me.l), t = Math.max(0, me.t), r = Math.min(stage.w, me.r), b = Math.min(stage.h, me.b);
    if (r - l < 1 || b - t < 1) continue;
    const over = shown.slice(0, i).find((d) => {
      /* over it for all its time: a page over the talking head for a while is meant; one it never comes out from is not */
      if (d.ti >= c.ti || !(d.at <= c.at + 0.01 && (d.end ?? Infinity) >= (c.end ?? Infinity) - 0.01)) return false;
      const o = rectOf(d);
      return o.square && o.l <= l + 1 && o.t <= t + 1 && o.r >= r - 1 && o.b >= b - 1 && opaque(d);
    });
    if (over) out.push({ id: c.id, track: c.ti, by: over.id, byTrack: over.ti });
  }
  return out;
};
/**
 * How a picture looks as all of the film's CSS for it makes it (its classes and its own style): what an editor shows.
 * Its opacity is its own, not as a fade has it now.
 */
function lookOf(c) {
  const css = getComputedStyle(c.el);
  return {
    fit: css.objectFit, position: css.objectPosition, radius: css.borderTopLeftRadius, opacity: c.faded && c.base != null ? String(c.base) : css.opacity,
    blend: css.mixBlendMode, clip: css.clipPath, filter: css.filter,
  };
}
/* for `look`: the person's tweaks inside pages, whether each still finds its element in the frames drawn, and fades */
window.__filmOverrides = () => clips.filter((c) => (c.overrides?.length || c.fade) && !c.hidden).map((c) => ({
  id: c.id, src: c.src, drawn: c.drawn, overrides: (c.overrides ?? []).map((o, i) => ({ ...o, found: Boolean(c.found[i]) })),
  ...(c.fade ? { fade: clipFade(c.row), ...(c.row.overrides?.some((o) => o?.at === undefined && o.by === 'author') ? { fadeBy: 'author' } : {}) } : {}),
}));

/* ── for an editor: change the film in place, find what is under a point, show a tweak before it is kept ── */

/** A clip's element as composition.html holds it (film-doc's clipTag), for a clip an edit added; its file is not loaded yet. */
function element(row) {
  const shell = document.createElement('template');
  shell.innerHTML = clipTag(row);
  const el = document.importNode(shell.content.firstElementChild, true);
  if (el.localName === 'video' || el.localName === 'audio') el.preload = 'none';
  /* a page opens when it is loaded (see wakePage), a few at a time */
  if (el.localName === 'iframe') el.removeAttribute('src');
  /* out of sight until it is placed and drawn: a page loading would show at its own size in the corner */
  el.style.visibility = 'hidden';
  return el;
}

/** Track `ti`'s section; one more is made after the last for a track the film did not have when it loaded. */
function sectionOf(ti, track) {
  while (sections.length <= ti) {
    const s = document.createElement('section');
    for (const flag of ['hidden', 'muted', 'locked']) if (track[flag] && sections.length === ti) s.setAttribute(flag, '');
    s.style.display = 'contents';
    if (sections.length) sections.at(-1).after(s); else document.body.append(s);
    sections.push(s);
  }
  return sections[ti];
}

/**
 * The film after an edit, changed in place: clips kept (by id, with the same source) take their new fields, clips
 * added get elements and load (a video's file only once the playhead comes near), clips gone are taken out. False
 * when the film has to be loaded again: another head (its styles), or a clip that cannot load (that says why). Another
 * stage is changed in place too (reshape).
 */
async function change(value, look) {
  if (look != null && styleOf(look) !== head) return false;
  const next = parseFilm(value);
  const rows = next.tracks.flatMap((track, ti) => track.clips.map((row) => ({ row, track, ti })));
  const byId = new Map(clips.map((c) => [c.id, c]));
  const kept = (row) => { const c = byId.get(row.id); return c && c.src === row.src && c.kind === kindOf(row) ? c : null; };
  /* each new element right after the one before it on its track, where that one is */
  if(rows.some(({row,ti})=>{const c=kept(row);return c&&c.node.parentElement!==sections[ti]&&typeof sectionOf(ti,next.tracks[ti]??{}).moveBefore!=='function';}))return false;
  const fresh = [];
  let before = null;
  rows.forEach(({ row, track, ti }, i) => {
    if (i === 0 || rows[i - 1].ti !== ti) before = null;
    const c = kept(row);
    if (c) { const section=sectionOf(ti,track);if(c.node.parentElement!==section)section.moveBefore(c.node,before?before.nextSibling:section.firstChild);before=c.node;return; }
    const el = element(row);
    if (before) before.after(el); else sectionOf(ti, track).prepend(el);
    before = el;
    fresh.push({ row, track, ti, el });
  });
  let made;
  try { made = new Map((await loadAll(fresh)).map((c) => [c.id, c])); }
  catch { for (const f of fresh) f.el.remove(); return false; }
  const records = rows.map(({ row }) => made.get(row.id) ?? kept(row));
  if (shownT != null) {
    const t = shownT;
    let timer;
    const late = new Promise((done) => { timer = setTimeout(done, CUE_MS); });
    const ready = Promise.all(rows.map(({ row, track }, i) => cue(records[i], row, track, t, made.has(row.id)).catch(() => {})));
    await Promise.race([ready, late]);
    clearTimeout(timer);
  }
  const paramsBefore = new Map(records.map((c) => [c, paramsKey(c.overrides)])); // ADuDir R6
  try { if (clipMotionProblems(next.tracks).length) throw new Error('motion'); dissolvePairs(next.tracks,new Map(rows.map(({row},i)=>[row.id,{native:records[i].native,length:clipSpan(row,records[i].native,row.id).length}])),true); reshape(next.stage); doc = next; rows.forEach(({ row, track, ti }, i) => settle(records[i], row, track, ti)); }
  catch { return false; }
  /* what the change put on at the moment shown and made ready shows now, with the clips it took away going: the
     picture changes at once, not first without them until that moment is drawn again */
  if (shownT != null) {
    for (const c of records) {
      const on = c.el && !c.hidden && !c.missing && shownT >= c.at && shownT < c.end;
      const ready = c.kind === 'still' || (c.kind === 'video' && c.el.readyState >= 2) || (c.kind === 'page' && made.has(c.id) && c.drawn);
      if (on && !c.shown && ready) { c.shown = true; c.el.style.visibility = 'visible'; moveAt(c, shownT); fadeAt(c, shownT); }
    }
  }
  const now = new Set(records);
  for (const c of clips) {
    if (now.has(c)) continue;
    if (c.kind === 'video' || c.kind === 'page') rest(c);
    c.node.remove();
  }
  clips.splice(0, clips.length, ...records);
  for (const c of records) if (paramsBefore.get(c) !== paramsKey(c.overrides)) await repaintParams(c); // ADuDir R6
  hear();
  paintFills(); // ADuDir: canvas backgrounds as the edit has them.
  window.__filmEditor.stage.updated?.();
  return true;
}
/**
 * The stage at another size, in place: the body, the viewport and what the film says of its size. Every clip is
 * placed again after (settle): a picture without a box fills the new stage, a page without a size of its own is laid
 * out at it, a boxed one stays where its box says.
 */
function reshape(next) {
  if (next.w === stage.w && next.h === stage.h) return;
  stage.w = next.w; stage.h = next.h;
  Object.assign(document.body.style, { width: stage.w + 'px', height: stage.h + 'px' });
  document.querySelector('meta[name="viewport"]')?.setAttribute('content', `width=${stage.w}, height=${stage.h}`);
  window.film.width = stage.w; window.film.height = stage.h;
}
/* edits are changed in the order they came, each once the one before is done */
let changing = Promise.resolve(true);

/**
 * Make ready, out of sight, what an edit puts on screen at `t` (`row` on `track`: the clip as the edit has it): a
 * video not showing now is given its file and sought to its frame there, a page just added is drawn there. Until
 * then the picture stays as it was: it does not go black while a file loads, and a page does not show its first
 * state before its frame. A video on screen already keeps its picture until its new frame is drawn.
 */
async function cue(c, row, track, t, fresh) {
  if (track.hidden || c.missing || (c.kind !== 'video' && !(fresh && c.kind === 'page'))) return;
  if (c.kind === 'video' && c.shown && c.el.readyState >= 2) return;
  let span;
  try { span = clipSpan(row, c.native, row.id); } catch { return; }
  const at = row.at ?? 0;
  if (t < at || t >= at + span.length) return;
  const endCue = holdCue(c); // ADuDir: multiple warm-ups of one decoder share a counted settlement barrier.
  try {
    if (c.kind === 'video') { await glance(c, sourceAt(span, t - at, row)); return; }
    await wake(c);
    if (!c.child) return;
    const local = sourceAt(span, t - at, row, c.native);
    await onePageAtATime(c, async (film) => {
      beforeOverrideFrame(c, c.overrides, span.from + (t-at)*span.speed);
      paramsBeforeFrame(c, c.overrides); // ADuDir R6
      c.win.filmHost?.time?.(local);
      await film.frame(local);
      c.win.filmHost?.settle?.(local);
      c.drawn = true;
      c.overrideTime = span.from + (t-at)*span.speed; // ADuDir: warm frames use the same animation clock.
      override(c, c.overrides);
    });
  } finally { endCue(); }
}

/** Where a clip's own pixel (x, y) is on the stage: its placement, as the browser applies it. */
const matrixOf = (c) => new DOMMatrix(getComputedStyle(c.el).transform);
const toStage = (c, x, y) => { const p = matrixOf(c).transformPoint(new DOMPoint(x, y)); return [p.x, p.y]; };

/** A selector that finds this element in its page (a unique id or class, else its path), and which match it is. */
function selectorOf(el) {
  const page = el.ownerDocument;
  const unique = (s) => { try { return page.querySelectorAll(s).length === 1; } catch { return false; } };
  if (el.id && unique(`#${CSS.escape(el.id)}`)) return { at: `#${CSS.escape(el.id)}` };
  for (const cls of el.classList) if (unique(`${el.localName}.${CSS.escape(cls)}`)) return { at: `${el.localName}.${CSS.escape(cls)}` };
  const parts = [];
  for (let node = el; node && node !== page.body && node.nodeType === 1; node = node.parentElement) {
    if (node !== el && node.id) { parts.unshift(`#${CSS.escape(node.id)}`); break; }
    const same = [...node.parentElement.children].filter((n) => n.localName === node.localName);
    parts.unshift(same.length > 1 ? `${node.localName}:nth-of-type(${same.indexOf(node) + 1})` : node.localName);
  }
  const at = parts.join(' > ');
  const all = [...page.querySelectorAll(at)];
  return all.length > 1 ? { at, n: all.indexOf(el) + 1 } : { at };
}

/** Whether a person sees the element: not hidden, and not faded out along the way up. */
function seen(win, el) {
  let opacity = 1;
  for (let node = el; node && node.nodeType === 1; node = node.parentElement) {
    const style = win.getComputedStyle(node);
    if (style.visibility === 'hidden' || style.display === 'none') return false;
    opacity *= Number(style.opacity);
  }
  return opacity > 0.05;
}

const STYLE_KEYS = ['color', 'font-family', 'font-size', 'font-weight', 'line-height', 'letter-spacing', 'text-align', 'background-color', 'opacity', 'border-radius'];

/** What an editor shows of a target: its corners on the stage, its text when it holds text alone, its style. */
function describe(c, el) {
  const r = el ? el.getBoundingClientRect() : { left: 0, top: 0, right: c.w, bottom: c.h };
  const quad = [[r.left, r.top], [r.right, r.top], [r.right, r.bottom], [r.left, r.bottom]].map(([x, y]) => toStage(c, x, y));
  if (!el) return { clip: c.id, kind: c.kind, quad };
  const computed = c.win.getComputedStyle(el);
  return {
    clip: c.id, kind: 'element', quad, ...selectorOf(el), tag: el.localName,
    text: el.childElementCount === 0 && el.textContent.trim() ? el.textContent : null,
    style: Object.fromEntries(STYLE_KEYS.map((k) => [k, computed.getPropertyValue(k)])),
  };
}

window.__filmEditor = {
  /** Draw the film at t for a person watching it (see draw). */
  watch: (t, play) => draw(t, true, play),
  /** ADuDir (upstream #93): the stretches rendered for the preview, `{ a, b, src }` (see setRenders); [] none. */
  renders(list) { setRenders(Array.isArray(list) ? list.filter((r) => r && r.b > r.a && typeof r.src === 'string' && (r.start == null || (Number.isFinite(r.start) && r.start <= r.a))) : []); },
  /**
   * 自上次取走以来，播放时画面上的视频离片子时钟（声音被听到的时刻）多远，取走即清空；没有可计的帧时为 null。
   * { n: 帧数, mean: 平均偏差, worst: 最远的一次, over: 偏离超过 45 ms 的帧数 }，偏差单位毫秒，负为画面落后。
   */
  synced() {
    const s = syncTally;
    syncTally = null;
    return s ? { n: s.n, mean: Math.round((s.sum / s.n) * 1000), worst: Math.round(s.worst * 1000), over: s.over } : null;
  },
  /**
   * For Studio's stage (studio/server/stage.js): the clips as loaded, a clip placed by a box not kept yet (null: by
   * its own again), `updated`, which the stage sets to hear of each update made in place, and `woke`, to hear of a page
   * opened again (see wakePage).
   */
  stage: {
    clips: () => clips,
    place(id, box) {
      const c = clips.find((x) => x.id === id);
      if (c?.el && c.kind !== 'sound') place(c, box ?? c.row.box);
    },
    /** Show a clip in CSS of its own not kept yet (null: its own again), as an inspector's value is dragged. */
    look(id, css) {
      const c = clips.find((x) => x.id === id);
      if (!c?.el) return;
      wear(c, css ?? c.row.style ?? '');
      place(c, c.row.box);
    },
    updated: null,
    woke: null,
  },
  /** Set by a host (the editor's bridge) to hear of a page's own length and size learned as it first opens (see load). */
  learned: null,
  /** ADuDir (upstream 0.3.2): set by a host to draw the still moment again (a page's picture came after it was drawn). */
  redraw: null,
  /**
   * The film after an edit (`look`: its file's filmHead, when the edit came from the file; another one than this film
   * was loaded with needs the page loaded again): changed in place (see change), resolving to true, or to false when
   * the page has to be loaded again.
   */
  update(value, look) {
    changing = changing.then(() => change(value, look)).catch(() => false);
    return changing;
  },
  /**
   * ADuDir (EP41 P1): the film's cues changed (cues.json: a cue dragged, set, a line voiced again): read them again; a
   * page that asked for one whose answer is now different is opened again (it may have timed itself by it as its
   * script started). Resolves to the clips reopened; the host draws the frame again.
   */
  async cues() {
    const v = await fetch(new URL('__film/cues.json', own), { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (!v) return [];
    await cuesLoaded;
    cueData = { cues: Array.isArray(v.cues) ? v.cues : [], lines: v.lines && typeof v.lines === 'object' ? v.lines : {} };
    const reopened = [];
    for (const [frame, asked] of cueAsked) {
      const differs = [...asked].some(([key, was]) => { const [kind, arg] = JSON.parse(key); return JSON.stringify(cueAnswer(kind, frame, arg ?? undefined) ?? null) !== was; });
      if (!differs) continue;
      const c = clips.find((x) => x.el === frame);
      cueAsked.delete(frame);
      if (c?.kind === 'page') { restPage(c); reopened.push(c.id); }
    }
    return reopened;
  },
  /** Show `overrides` on a page clip instead of its own until called with null (a drag, a typed word). */
  preview(id, overrides) {
    const c = clips.find((x) => x.id === id && x.kind === 'page');
    if (!c) return;
    const before = paramsKey(c.preview ?? c.overrides); // ADuDir R6
    restore(c);
    c.preview = overrides ?? undefined;
    if (c.drawn) override(c, c.preview ?? c.overrides);
    if (before !== paramsKey(c.preview ?? c.overrides)) void repaintParams(c); // ADuDir R6: the parameter's picture now
  },
  /** What is on top under the stage point (x, y) now: an element of a page, or a clip. */
  pick(x, y) {
    const shown = clips.filter((c) => c.el && c.el.style.visibility === 'visible').sort((a, b) => a.ti - b.ti);
    for (const c of shown) {
      const local = matrixOf(c).inverse().transformPoint(new DOMPoint(x, y));
      if (local.x < 0 || local.y < 0 || local.x > c.w || local.y > c.h) continue;
      if (c.kind !== 'page' || !c.win) return describe(c, null);
      /* the topmost element a person can see there: one faded out or hidden (a line still to come) is passed over */
      const page = c.win.document;
      const el = page.elementsFromPoint(local.x, local.y).find((e) => e !== page.body && e !== page.documentElement && seen(c.win, e));
      return describe(c, el ?? null);
    }
    return null;
  },
};

if (!window.filmHost) {
  await loading;
  const t0 = performance.now();
  const loop = async () => { const t = ((performance.now() - t0) / 1000) % film.duration; await draw(t, true, { rate: 1, now: t }); requestAnimationFrame(loop); };
  loop();
}
