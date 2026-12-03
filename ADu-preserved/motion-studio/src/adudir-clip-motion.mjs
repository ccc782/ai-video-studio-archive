// ADuDir: how a clip's picture moves, worked out from the film's time alone (seek-safe, so an export's parallel
// workers and a scrub draw the same frame): the transition at a cut (a cross dissolve's pair, with another kind of
// move: push, slide, wipe, zoom, blur, spin, a dip through black or white) and the clip's own entrance, exit and loop.
// timeline.mjs applies the result to the clip's element as CSS that place() leaves free (`translate`, `rotate`,
// `scale`, then `filter`, `clip-path`), and its opacity through the clip's fade. Pure: `node --test` runs it.
export const TRANSITION_KIND = 'data-adudir-transition';
export const CLIP_IN = 'data-adudir-in';
export const CLIP_OUT = 'data-adudir-out';
export const CLIP_LOOP = 'data-adudir-loop';

/** A transition names where its picture goes: `push-left`, the outgoing picture leaves to the left, the incoming
 * comes in from the right; `wipe-left`, the edge between them travels left. */
export const TRANSITION_KINDS = Object.freeze(['dissolve', 'push-left', 'push-right', 'push-up', 'push-down',
  'slide-left', 'slide-right', 'slide-up', 'slide-down', 'wipe-left', 'wipe-right', 'wipe-up', 'wipe-down',
  'zoom-in', 'zoom-out', 'blur', 'spin', 'flash-black', 'flash-white']);
/** Kinds whose two pictures cross-fade (light added, as the dissolve): the rest stay whole and move. */
const CROSSING = new Set(['dissolve', 'zoom-in', 'zoom-out', 'blur', 'spin']);
export const crossFades = kind => CROSSING.has(kind ?? 'dissolve');

export const IN_KINDS = Object.freeze(['fade', 'slide-up', 'slide-down', 'slide-left', 'slide-right', 'fly-up', 'fly-down',
  'fly-left', 'fly-right', 'pop', 'zoom-in', 'zoom-out', 'spin', 'blur', 'drop', 'stretch', 'wipe-right', 'wipe-left', 'wipe-down', 'wipe-up']);
export const OUT_KINDS = Object.freeze(['fade', 'slide-up', 'slide-down', 'slide-left', 'slide-right', 'fly-up', 'fly-down',
  'fly-left', 'fly-right', 'pop', 'zoom-in', 'zoom-out', 'spin', 'blur', 'fall', 'stretch', 'wipe-right', 'wipe-left', 'wipe-down', 'wipe-up']);
export const LOOP_KINDS = Object.freeze(['pulse', 'float', 'sway', 'shake', 'spin', 'blink', 'bounce', 'double-pulse', 'side-hop',
  'push-in', 'pull-out', 'pan-left', 'pan-right', 'pan-up', 'pan-down']);
/** Loops that are a camera move (a Ken Burns): once over the clip's whole length, its period not used; inside the
 * clip's own frame, so a picture in a corner pushes in where it is instead of growing. */
export const DRIFT_KINDS = Object.freeze(['push-in', 'pull-out', 'pan-left', 'pan-right', 'pan-up', 'pan-down']);
export const isDrift = kind => DRIFT_KINDS.includes(kind);
/** How far a camera move goes: the picture this much larger at its closest. */
export const DRIFT_SCALE = 0.15;
/** Seconds an entrance or exit may last, and a loop's period. */
export const MOTION_SECONDS = Object.freeze({ min: 0.05, max: 10 });
export const LOOP_SECONDS = Object.freeze({ min: 0.2, max: 10 });

export const IDENTITY = Object.freeze({ x: 0, y: 0, sx: 1, sy: 1, r: 0, o: 1, blur: 0, dim: 0, glow: 0, inset: null });

const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const finite = n => typeof n === 'number' && Number.isFinite(n);
export const ease = Object.freeze({
  out: p => 1 - (1 - p) ** 3,
  in: p => p ** 3,
  inOut: p => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2),
  backOut: p => 1 + 2.70158 * (p - 1) ** 3 + 1.70158 * (p - 1) ** 2,
  backIn: p => 2.70158 * p ** 3 - 1.70158 * p ** 2,
  bounceOut: p => {
    const n = 7.5625, d = 2.75;
    if (p < 1 / d) return n * p * p;
    if (p < 2 / d) return n * (p -= 1.5 / d) * p + 0.75;
    if (p < 2.5 / d) return n * (p -= 2.25 / d) * p + 0.9375;
    return n * (p -= 2.625 / d) * p + 0.984375;
  },
});

/** A clip's transition in (its kind, set on the incoming clip of a dissolve pair): `dissolve` when none is named. */
export function clipTransition(clip) {
  const kind = clip?.attrs?.[TRANSITION_KIND];
  if (kind === undefined) return 'dissolve';
  if (!TRANSITION_KINDS.includes(kind)) throw new Error(`未知的转场「${kind}」`);
  return kind;
}

function timed(value, kinds, limits, what) {
  if (value === undefined) return null;
  const m = /^\s*([a-z-]+)\s+(\d+(?:\.\d+)?)\s*$/.exec(String(value));
  const seconds = m ? Number(m[2]) : NaN;
  if (!m || !kinds.includes(m[1]) || !finite(seconds) || seconds < limits.min || seconds > limits.max) {
    throw new Error(`${what}需要已知的样式和 ${limits.min}–${limits.max} 秒的时长`);
  }
  return { kind: m[1], seconds };
}

/** A clip's own entrance, exit and loop, as its attributes say (`pop 0.5`): null for each it has not. */
export function clipAnimation(clip) {
  const attrs = clip?.attrs ?? {};
  return {
    in: timed(attrs[CLIP_IN], IN_KINDS, MOTION_SECONDS, '入场动画'),
    out: timed(attrs[CLIP_OUT], OUT_KINDS, MOTION_SECONDS, '出场动画'),
    loop: timed(attrs[CLIP_LOOP], LOOP_KINDS, LOOP_SECONDS, '循环动画'),
  };
}
export const hasAnimation = a => Boolean(a && (a.in || a.out || a.loop));

/** Every problem of the film's transitions and animations, as the reader lists them. */
export function clipMotionProblems(tracks) {
  const problems = [];
  tracks.forEach((track, ti) => track.clips.forEach((clip, ci) => {
    const where = `tracks[${ti}].clips[${ci}] (${clip.id}): `;
    try { clipAnimation(clip); } catch (error) { problems.push(where + error.message); }
    if (clip.attrs?.[TRANSITION_KIND] === undefined) return;
    try { clipTransition(clip); } catch (error) { problems.push(where + error.message); return; }
    if (clip.attrs?.['data-adudir-dissolve-from'] === undefined) problems.push(where + '转场样式需要和前一个片段的转场一起设置');
  }));
  return problems;
}

/** Entrance and exit fitted into a clip `length` long: shortened alike when together longer. */
export function fittedAnimation(animation, length) {
  const a = animation?.in?.seconds ?? 0, b = animation?.out?.seconds ?? 0;
  const k = a + b > length && a + b > 0 ? Math.max(0, length) / (a + b) : 1;
  return { in: a * k, out: b * k };
}

const pose = patch => ({ ...IDENTITY, ...patch });

/**
 * The picture of one side of a transition `progress` (0–1) through it: `role` 'from' the outgoing clip, 'to' the
 * incoming one. Distances in px of the stage. A crossing kind's opacity is the clips' fades' (dissolvePresentation).
 */
export function transitionPose(kind, progress, role, stage) {
  const p = clamp(progress), from = role === 'from', W = stage.w, H = stage.h;
  const m = ease.inOut(p);
  const [verb, way] = kind.split('-');
  const dx = way === 'left' ? -1 : way === 'right' ? 1 : 0, dy = way === 'up' ? -1 : way === 'down' ? 1 : 0;
  switch (verb) {
    case 'push': return from ? pose({ x: dx * W * m, y: dy * H * m }) : pose({ x: -dx * W * (1 - m), y: -dy * H * (1 - m) });
    case 'slide': return from ? IDENTITY : pose({ x: -dx * W * (1 - m), y: -dy * H * (1 - m) });
    case 'wipe': {
      if (from) return IDENTITY;
      const hidden = 100 * (1 - m);
      return pose({ inset: [dy < 0 ? hidden : 0, dx > 0 ? hidden : 0, dy > 0 ? hidden : 0, dx < 0 ? hidden : 0] });
    }
    case 'zoom': {
      const inward = way === 'in';
      return from ? pose({ sx: 1 + (inward ? 0.35 : -0.25) * m, sy: 1 + (inward ? 0.35 : -0.25) * m })
        : pose({ sx: 1 + (inward ? -0.25 : 0.35) * (1 - m), sy: 1 + (inward ? -0.25 : 0.35) * (1 - m) });
    }
    case 'blur': return pose({ blur: 0.03 * Math.min(W, H) * (from ? m : 1 - m) });
    case 'spin': return from ? pose({ r: 120 * m, sx: 1 - 0.4 * m, sy: 1 - 0.4 * m }) : pose({ r: -120 * (1 - m), sx: 0.6 + 0.4 * m, sy: 0.6 + 0.4 * m });
    case 'flash': {
      /* through black or white: the outgoing picture there by the middle, the incoming one out of it after */
      const k = from ? clamp(2 * p) : clamp(2 * (1 - p));
      const shown = from ? p < 0.5 : p >= 0.5;
      return pose({ o: shown ? 1 : 0, ...(way === 'white' ? { glow: k } : { dim: k }) });
    }
    default: return IDENTITY;
  }
}

/** An entrance's picture `progress` (0–1) through it; an exit's, as the entrance it mirrors played back. */
function entrance(kind, p, stage) {
  const D = 0.1 * Math.min(stage.w, stage.h), [verb, way] = kind.split('-');
  const dx = way === 'left' ? -1 : way === 'right' ? 1 : 0, dy = way === 'up' ? -1 : way === 'down' ? 1 : 0;
  const o = ease.out(clamp(p * 1.6));
  switch (verb) {
    case 'fade': return pose({ o: ease.out(p) });
    case 'slide': { const m = ease.out(p); return pose({ x: -dx * D * (1 - m), y: -dy * D * (1 - m), o }); }
    case 'fly': { const m = ease.out(p); return pose({ x: -dx * stage.w * (1 - m), y: -dy * stage.h * (1 - m) }); }
    case 'pop': { const s = 0.3 + 0.7 * ease.backOut(p); return pose({ sx: s, sy: s, o: ease.out(clamp(p * 3)) }); }
    case 'zoom': { const m = ease.out(p), s = way === 'in' ? 0.5 + 0.5 * m : 1.5 - 0.5 * m; return pose({ sx: s, sy: s, o }); }
    case 'spin': { const m = ease.out(p), s = 0.3 + 0.7 * m; return pose({ r: -180 * (1 - m), sx: s, sy: s, o }); }
    case 'blur': return pose({ blur: 0.025 * Math.min(stage.w, stage.h) * (1 - ease.out(p)), o });
    case 'drop': return pose({ y: -0.25 * stage.h * (1 - ease.bounceOut(p)), o: ease.out(clamp(p * 4)) });
    case 'stretch': return pose({ sx: Math.max(0.001, ease.backOut(p)), o: ease.out(clamp(p * 3)) });
    case 'wipe': {
      /* wipe-right: the edge travels right, the picture shown from its left */
      const hidden = 100 * (1 - ease.inOut(p));
      return pose({ inset: [dy < 0 ? hidden : 0, dx > 0 ? hidden : 0, dy > 0 ? hidden : 0, dx < 0 ? hidden : 0] });
    }
    default: return IDENTITY;
  }
}
/** The entrance an exit plays backwards: leaving up is coming in from above, played back. */
const MIRROR = { up: 'down', down: 'up', left: 'right', right: 'left' };
function exit(kind, q, stage) {
  const [verb, way] = kind.split('-');
  if (verb === 'fall') { const m = ease.in(q); return pose({ y: 0.25 * stage.h * m, o: 1 - ease.in(clamp((q - 0.4) / 0.6)) }); }
  if (verb === 'pop') { const s = 1 - 0.7 * ease.backIn(q); return pose({ sx: Math.max(0.001, s), sy: Math.max(0.001, s), o: 1 - ease.in(clamp((q - 0.6) / 0.4)) }); }
  if (verb === 'zoom') { const m = ease.in(q), s = way === 'in' ? 1 + 0.5 * m : 1 - 0.5 * m; return pose({ sx: s, sy: s, o: 1 - m }); }
  if (verb === 'wipe') {
    /* wipe-right: the edge travels right, taking the picture away from its left */
    const hidden = 100 * ease.inOut(q), dx = way === 'left' ? -1 : way === 'right' ? 1 : 0, dy = way === 'up' ? -1 : way === 'down' ? 1 : 0;
    return pose({ inset: [dy > 0 ? hidden : 0, dx < 0 ? hidden : 0, dy < 0 ? hidden : 0, dx > 0 ? hidden : 0] });
  }
  /* an ease-out entrance played backwards eases in: an exit sets off slowly and leaves quickly */
  return entrance(way && MIRROR[way] ? `${verb}-${MIRROR[way]}` : kind, 1 - q, stage);
}

/**
 * A camera move `progress` (0–1) through the clip, in its frame (`frame`, its box on the stage: w, h, turned r°): the
 * picture larger about the frame's middle and shifted along the frame's own sides, the frame's edges kept where they
 * are by cropping the picture back to them (an inset of its own box). A pan sits at the larger size throughout and
 * travels across what that size spares: the camera goes left, so the picture's left side comes into view.
 */
export function driftPose(kind, progress, frame) {
  const p = clamp(progress), big = 1 + DRIFT_SCALE;
  const [s, fx, fy] = kind === 'push-in' ? [1 + DRIFT_SCALE * p, 0, 0] : kind === 'pull-out' ? [1 + DRIFT_SCALE * (1 - p), 0, 0]
    : kind === 'pan-left' ? [big, 2 * p - 1, 0] : kind === 'pan-right' ? [big, 1 - 2 * p, 0]
    : kind === 'pan-up' ? [big, 0, 2 * p - 1] : kind === 'pan-down' ? [big, 0, 1 - 2 * p] : [1, 0, 0];
  if (s - 1 < 1e-9) return IDENTITY;
  const ox = fx * (s - 1) * frame.w / 2, oy = fy * (s - 1) * frame.h / 2, rad = ((frame.r ?? 0) * Math.PI) / 180;
  const edge = f => (100 * (s - 1) * (1 - f)) / (2 * s), far = f => (100 * (s - 1) * (1 + f)) / (2 * s);
  return pose({ sx: s, sy: s, x: ox * Math.cos(rad) - oy * Math.sin(rad), y: ox * Math.sin(rad) + oy * Math.cos(rad), inset: [edge(fy), far(fx), far(fy), edge(fx)] });
}

/** A loop's picture at `phase` (0–1) of its period (a camera move's: of the clip, driftPose). */
export function loopPose(kind, phase, stage, frame = stage) {
  if (isDrift(kind)) return driftPose(kind, phase, frame);
  const D = Math.min(stage.w, stage.h), w = 2 * Math.PI * phase;
  switch (kind) {
    case 'pulse': { const s = 1 + 0.06 * (1 - Math.cos(w)) / 2; return pose({ sx: s, sy: s }); }
    case 'float': return pose({ y: -0.015 * D * Math.sin(w) });
    case 'sway': return pose({ r: 4 * Math.sin(w) });
    case 'shake': return pose({ x: 0.006 * D * Math.sin(4 * w), y: 0.003 * D * Math.sin(6 * w + 1) });
    case 'spin': return pose({ r: 360 * phase });
    case 'blink': return pose({ o: 0.55 + 0.45 * Math.cos(w) });
    case 'bounce': return pose({ y: -0.03 * D * Math.abs(Math.sin(Math.PI * phase)) });
    case 'double-pulse': {
      const first = Math.sin(Math.PI * clamp(phase / 0.32));
      const second = Math.sin(Math.PI * clamp((phase - 0.36) / 0.26));
      const size = 1 + 0.10 * first ** 2 + 0.055 * second ** 2;
      return pose({ sx: size, sy: size });
    }
    case 'side-hop': {
      const step = Math.sin(w);
      return pose({ x: 0.035 * D * step, y: -0.022 * D * step ** 2 });
    }
    default: return IDENTITY;
  }
}

/**
 * A clip's own animation at film time `t`, on screen from `at` for `length` seconds: its entrance over its first
 * seconds, its exit over its last (shortened alike to fit), its loop throughout, counted from `at` (a camera move once
 * across it, in `frame`, its box on the stage: the stage's own when not given).
 */
export function animationPose(animation, t, at, length, stage, frame = stage) {
  if (!hasAnimation(animation)) return IDENTITY;
  const local = t - at, fit = fittedAnimation(animation, length);
  let out = IDENTITY;
  if (animation.loop) {
    const phase = isDrift(animation.loop.kind) ? (length > 0 ? clamp(local / length) : 0) : ((local / animation.loop.seconds) % 1 + 1) % 1;
    out = composePose(out, loopPose(animation.loop.kind, phase, stage, frame));
  }
  if (animation.in && fit.in > 0 && local < fit.in) out = composePose(out, entrance(animation.in.kind, clamp(local / fit.in), stage));
  if (animation.out && fit.out > 0 && local > length - fit.out) out = composePose(out, exit(animation.out.kind, clamp((local - (length - fit.out)) / fit.out), stage));
  return out;
}

const insetOf = (a, b) => (!a ? b : !b ? a : a.map((v, i) => Math.max(v, b[i])));
/** Two moves at once: offsets added, sizes and opacity multiplied, turns added, the larger crop of each edge. */
export function composePose(a, b) {
  if (a === IDENTITY) return b;
  if (b === IDENTITY) return a;
  return { x: a.x + b.x, y: a.y + b.y, sx: a.sx * b.sx, sy: a.sy * b.sy, r: a.r + b.r, o: a.o * b.o,
    blur: a.blur + b.blur, dim: clamp(a.dim + b.dim), glow: clamp(a.glow + b.glow), inset: insetOf(a.inset, b.inset) };
}
export const isIdentity = p => p === IDENTITY || (p.x === 0 && p.y === 0 && p.sx === 1 && p.sy === 1 && p.r === 0 && p.o === 1 && !p.blur && !p.dim && !p.glow && !p.inset?.some(v => v > 0));

const num = (n, digits = 3) => { const k = 10 ** digits, v = Math.round(n * k) / k; return Object.is(v, -0) ? 0 : v; };
/**
 * The CSS of a pose for a clip whose box is centred at `center` (px of the stage, where its element's own transform
 * puts it): its turn and size about that centre. `zoom`, the box's size on the stage over its element's own (a page
 * is drawn at its size, then scaled), so a blur is the same on the stage whatever the page's size. `own`, the clip's
 * own filter (its look), kept before what the move adds. Null for what the pose leaves alone.
 */
export function poseCss(p, center, zoom = 1, own = '') {
  const rad = (p.r * Math.PI) / 180, cos = Math.cos(rad), sin = Math.sin(rad), [cx, cy] = center;
  const turned = p.r !== 0 || p.sx !== 1 || p.sy !== 1;
  const tx = cx + p.x - (cos * p.sx * cx - sin * p.sy * cy), ty = cy + p.y - (sin * p.sx * cx + cos * p.sy * cy);
  const filters = [];
  if (p.blur > 0.01) filters.push(`blur(${num(p.blur / (zoom > 0 ? zoom : 1), 2)}px)`);
  if (p.dim > 0) filters.push(`brightness(${num(1 - p.dim)})`);
  if (p.glow > 0) filters.push(`contrast(${num(1 - p.glow)}) brightness(${num(1 + p.glow)})`);
  return {
    translate: turned || p.x || p.y ? `${num(tx, 2)}px ${num(ty, 2)}px` : null,
    rotate: p.r ? `${num(p.r, 2)}deg` : null,
    scale: p.sx !== 1 || p.sy !== 1 ? `${num(p.sx, 4)} ${num(p.sy, 4)}` : null,
    filter: filters.length ? [own && own !== 'none' ? own : '', ...filters].filter(Boolean).join(' ') : null,
    'clip-path': p.inset?.some(v => v > 0) ? `inset(${p.inset.map(v => `${num(clamp(v, 0, 100), 3)}%`).join(' ')})` : null,
  };
}
