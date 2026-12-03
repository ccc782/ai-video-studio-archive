// ADuDir: a picture's beat effect (卡点特效): on each beat of the film's music that falls while the clip is on screen,
// a short hit that dies away — a flash (闪光), a zoom punch (缩放), a shake (抖动), a blur (模糊) or a dark flash (闪黑).
// The beats are the ones kept on the film's music clips (data-adudir-beats, their files' seconds), placed where those
// clips play them; the hit is a pose (adudir-clip-motion.mjs) worked out from t alone, so a preview and an export draw
// the same frame. Pure: `node --test` runs it.
import { IDENTITY } from './adudir-clip-motion.mjs';

export const BEATFX_ATTR = 'data-adudir-beatfx';
export const BEATS_ATTR = 'data-adudir-beats';
export const BEATFX_KINDS = Object.freeze(['flash', 'zoom', 'shake', 'blur', 'dark']);
export const BEATFX_STRENGTH = Object.freeze({ min: 0.1, max: 1 });
/**
 * A hit's shape around its beat (s): whole for BEATFX_HOLD either side of it — so the frame nearest the beat is hit
 * fully whatever the frame rate and wherever the beat falls between frames (r41: an export's frame a few ms before
 * the beat came out much fainter than the preview at the beat) — rising over BEATFX_LEAD before that and dying away
 * over BEATFX_DECAY after (shorter when the next beat is near), both as bells, gone by the next beat.
 */
export const BEATFX_DECAY = 0.085;
export const BEATFX_LEAD = 0.025;
export const BEATFX_HOLD = 0.021;
const OVER = BEATFX_HOLD + 4 * BEATFX_DECAY;

/** A clip's beat effect, `zoom 0.6` (kind, strength): null when it has none; an unreadable one throws, as the reader lists it. */
export function clipBeatFx(clip) {
  const raw = clip?.attrs?.[BEATFX_ATTR];
  if (raw === undefined) return null;
  const m = /^\s*([a-z]+)\s+(\d+(?:\.\d+)?)\s*$/.exec(String(raw)), strength = m ? Number(m[2]) : NaN;
  if (!m || !BEATFX_KINDS.includes(m[1]) || !(strength >= BEATFX_STRENGTH.min && strength <= BEATFX_STRENGTH.max)) {
    throw new Error(`卡点特效需要 ${BEATFX_KINDS.join(' / ')} 之一和 ${BEATFX_STRENGTH.min}–${BEATFX_STRENGTH.max} 的强度`);
  }
  return { kind: m[1], strength };
}

/** The attribute's value for an effect, or null for none. */
export const beatFxValue = fx => (fx ? `${fx.kind} ${Math.round(fx.strength * 100) / 100}` : null);

/**
 * Where the film's beats fall (its seconds), in order, without repeats: each clip's kept beats that lie in the part of
 * its file it plays, placed where it plays them. A hidden or muted track's music beats nothing.
 */
export function filmBeatTimes(tracks) {
  const out = [];
  for (const track of tracks) {
    if (track.hidden || track.muted) continue;
    for (const clip of track.clips) {
      const raw = clip.attrs?.[BEATS_ATTR];
      if (!raw) continue;
      const speed = clip.speed > 0 ? clip.speed : 1, from = clip.time?.[0] ?? 0, to = clip.time?.[1] ?? Infinity, at = clip.at ?? 0;
      for (const beat of String(raw).trim().split(/\s+/).map(Number)) {
        if (Number.isFinite(beat) && beat >= from - 1e-6 && beat < to - 1e-6) out.push(Math.round((at + (beat - from) / speed) * 1000) / 1000);
      }
    }
  }
  out.sort((a, b) => a - b);
  return out.filter((t, i) => i === 0 || t - out[i - 1] > 0.02);
}

/** The last of `beats` (sorted) at or before t, and its index: -1 when none. */
function lastBeat(beats, t) {
  let lo = 0, hi = beats.length - 1, found = -1;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (beats[mid] <= t + 1e-9) { found = mid; lo = mid + 1; } else hi = mid - 1; }
  return found;
}

/** How strong a hit is `dt` s from its beat (1 on it), dying away over `decay`. */
export const beatEnvelope = (dt, decay = BEATFX_DECAY) => (dt < -BEATFX_HOLD ? Math.exp(-(((dt + BEATFX_HOLD) / BEATFX_LEAD) ** 2))
  : dt <= BEATFX_HOLD ? 1 : Math.exp(-(((dt - BEATFX_HOLD) / decay) ** 2)));

/**
 * The hit of `fx` at film time t for a clip on screen over `span` (its at and end), from the beat inside the span it
 * is nearest after (or just before, as it rises); IDENTITY when none is near. `frame`, the clip's own box (a shake
 * moves it by a share of it).
 */
export function beatFxPose(fx, t, beats, span, frame) {
  if (!fx || !beats?.length) return IDENTITY;
  const i = lastBeat(beats, t + BEATFX_HOLD + 3 * BEATFX_LEAD);
  if (i < 0 || beats[i] < span.at - 1e-6 || beats[i] >= span.end) return IDENTITY;
  const dt = t - beats[i], gap = i + 1 < beats.length ? beats[i + 1] - beats[i] : Infinity;
  /* a beat this close ahead is rising: one that has passed has its own hit, still dying away, as well */
  const decay = Math.min(BEATFX_DECAY, gap / 4);
  if (dt >= Math.min(OVER, BEATFX_HOLD + 4 * decay)) return IDENTITY;
  let env = beatEnvelope(dt, decay);
  if (dt < 0 && i > 0 && beats[i - 1] >= span.at - 1e-6) env = Math.max(env, beatEnvelope(t - beats[i - 1], Math.min(BEATFX_DECAY, (beats[i] - beats[i - 1]) / 4)));
  if (env < 0.005) return IDENTITY;
  const s = fx.strength;
  switch (fx.kind) {
    case 'flash': return { ...IDENTITY, glow: Math.min(1, 0.6 * s * env) };
    case 'zoom': { const k = 1 + 0.12 * s * env; return { ...IDENTITY, sx: k, sy: k }; }
    case 'shake': {
      const amp = 0.03 * s * env * Math.min(frame?.w ?? 1920, frame?.h ?? 1080), w = 2 * Math.PI * dt;
      return { ...IDENTITY, x: amp * Math.sin(w * 17 + i * 1.7), y: amp * Math.cos(w * 23 + i * 2.3) };
    }
    case 'blur': return { ...IDENTITY, blur: 16 * s * env };
    case 'dark': return { ...IDENTITY, dim: Math.min(1, 0.8 * s * env) };
    default: return IDENTITY;
  }
}

/** Every problem of the film's beat effects: an unreadable one, or one on a sound. */
export function beatFxProblems(tracks, kindOf) {
  const problems = [];
  tracks.forEach((track, ti) => track.clips.forEach((clip, ci) => {
    if (clip.attrs?.[BEATFX_ATTR] === undefined) return;
    const where = `tracks[${ti}].clips[${ci}] (${clip.id}): `;
    try { clipBeatFx(clip); } catch (error) { problems.push(where + error.message); return; }
    if (kindOf(clip) === 'sound') problems.push(where + '卡点特效只用于画面');
  }));
  return problems;
}
