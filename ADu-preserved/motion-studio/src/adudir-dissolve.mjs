// ADuDir: centered cross dissolves. Nominal cuts stay fixed; only verified source handles overlap.
import { clipTransition, crossFades } from './adudir-clip-motion.mjs';
export const DISSOLVE_FROM = 'data-adudir-dissolve-from';
export const DISSOLVE_DURATION = 'data-adudir-dissolve-duration';
const finite = n => typeof n === 'number' && Number.isFinite(n);
const EPS = 1e-6;
const still = c => !c.sound && /\.(png|jpe?g|webp|avif|gif|bmp|svg)(?:[?#]|$)/i.test(c.src ?? '');
const visual = c => !c.sound && !/\.(mp3|m4a|wav|aac|ogg|oga|opus|flac|aiff?|weba)(?:[?#]|$)/i.test(c.src ?? '');
export function clipDissolve(clip) {
  const from = clip?.attrs?.[DISSOLVE_FROM], raw = clip?.attrs?.[DISSOLVE_DURATION];
  if (from === undefined && raw === undefined) return null;
  const duration = Number(raw);
  if (typeof from !== 'string' || !from || from.length > 256 || typeof raw !== 'string' || !raw.trim()
    || !finite(duration) || duration <= 0 || duration > 30) throw new Error('叠化需要来源片段与 0–30 秒的正时长');
  return { from, duration };
}
/** rows carry the measured nominal span, not the extended presentation span. Unknown facts are never fabricated. */
export function dissolvePairs(tracks, facts = new Map(), requireHandles = false) {
  const pairs = [], byId = new Map();
  tracks.forEach((track, ti) => track.clips.forEach(clip => {
    const known = facts.get(clip.id), speed = clip.speed ?? 1, from = clip.time?.[0] ?? 0;
    const to = clip.time?.[1] ?? known?.native;
    const length = known?.length ?? (finite(to) ? (to - from) / speed : null);
    byId.set(clip.id, { clip, ti, at: clip.at ?? 0, from, to, speed, length, native: known?.native });
  }));
  for (const right of byId.values()) {
    const d = clipDissolve(right.clip); if (!d) continue;
    const where = `叠化 ${d.from} → ${right.clip.id}：`, left = byId.get(d.from), half = d.duration / 2;
    if (!left || left === right || left.ti !== right.ti || !visual(left.clip) || !visual(right.clip)) throw new Error(where + '需要同轨的两个画面片段');
    if (finite(left.length) && Math.abs(left.at + left.length - right.at) > 1e-3) throw new Error(where + '两个片段必须在同一切点相邻');
    if ([left, right].some(row => finite(row.length) && half > row.length + EPS)) throw new Error(where + '半段叠化不能超出片段时长');
    if (right.at - half < -EPS) throw new Error(where + '叠化区间不能早于时间线起点');
    if (!still(right.clip) && right.from < half * right.speed - EPS) throw new Error(where + `入端素材余量不足，需要 ${half * right.speed} 秒`);
    if (!still(left.clip)) {
      if (finite(left.native) && finite(left.to) && left.from + (right.at + half - left.at) * left.speed > left.native + EPS) throw new Error(where + `出端素材余量不足，需要 ${half * left.speed} 秒`);
      if (requireHandles && (!finite(left.native) || !finite(left.length))) throw new Error(where + '出端素材时长尚未确认');
    }
    if (!still(right.clip) && finite(right.native) && right.from + half * right.speed > right.native + EPS) throw new Error(where + '入端叠化超出素材末尾');
    const start = right.at - half, end = right.at + half;
    if (tracks[right.ti].clips.some(other => {
      if (other.id === left.clip.id || other.id === right.clip.id) return false;
      const row = byId.get(other.id); return finite(row?.length) && row.at < end - EPS && row.at + row.length > start + EPS;
    })) throw new Error(where + '叠化区间还有第三个片段，请先处理重叠');
    /* the pair's move (adudir-clip-motion.mjs): a dissolve's is the fades alone, and says nothing */
    const kind = clipTransition(right.clip);
    pairs.push({ from: left.clip.id, to: right.clip.id, duration: d.duration, cut: right.at, start, end, track: right.ti, ...(kind !== 'dissolve' ? { kind } : {}) });
  }
  for (let i = 0; i < pairs.length; i++) for (let j = 0; j < i; j++) {
    const a = pairs[i], b = pairs[j];
    if (a.track === b.track && a.start < b.end - EPS && b.start < a.end - EPS) throw new Error('相邻叠化区间重叠，请缩短时长');
  }
  return pairs;
}
export function dissolveProblems(tracks, facts, requireHandles = false) {
  try { dissolvePairs(tracks, facts, requireHandles); return []; } catch (error) { return [error.message]; }
}
/**
 * A seek-safe presentation envelope shared by the picture and its sound; the edit's cut is unchanged. The sound
 * always crosses; a picture that moves instead (a push, a wipe) keeps its own fades (`sight`, when they differ).
 */
export function dissolvePresentation(row, pairs, span, fade) {
  const incoming = pairs.find(p => p.to === row.id), outgoing = pairs.find(p => p.from === row.id);
  const lead = (incoming?.duration ?? 0) / 2, tail = outgoing ? outgoing.end - (row.at ?? 0) - span.length : 0;
  const sound = [Math.max(fade?.[0] ?? 0, incoming?.duration ?? 0), Math.max(fade?.[1] ?? 0, outgoing?.duration ?? 0)];
  const sight = [Math.max(fade?.[0] ?? 0, incoming && crossFades(incoming.kind) ? incoming.duration : 0),
    Math.max(fade?.[1] ?? 0, outgoing && crossFades(outgoing.kind) ? outgoing.duration : 0)];
  return { at: (row.at ?? 0) - lead, end: (row.at ?? 0) + span.length + tail,
    from: span.from - (still(row) ? 0 : lead * span.speed), to: span.to + (still(row) ? 0 : tail * span.speed),
    fade: sound, ...(sight[0] !== sound[0] || sight[1] !== sound[1] ? { sight } : {}) };
}
