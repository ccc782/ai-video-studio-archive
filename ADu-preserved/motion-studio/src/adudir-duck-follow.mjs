// @ts-check
// ADuDir 11-14 (交接 #8 未完成: the desktop timeline's drags). `adudir-edit` move already takes along a music duck's
// `over` stretch that lies in the clip moved (the B-roll the music lifts under); a clip dragged on the desktop timeline
// left it at the old seconds. Pure: the timeline's commit (film-timeline.ts) turns the result into `attrs` edits, so
// the change is in the same undo step as the drag.
import { DUCK } from './adudir-duck-spec.mjs';

const TOL = 1e-3;
const r3 = (/** @type {number} */ n) => Math.round(n * 1000) / 1000;
const fin = (/** @type {unknown} */ n) => typeof n === 'number' && Number.isFinite(n);

/**
 * The ducks that follow clips moved in time. Each `over` stretch lying inside the old place of a moved clip (the
 * shortest such clip, when several hold it: a B-roll over the talking head) moves by what that clip moved, once; a
 * clip's own duck does not follow itself, and a duck on a locked track stays. `from` / `to` are film bounds and stay.
 * @param {{ tracks: { locked?: boolean, clips: { id: string, attrs?: Record<string, string> }[] }[] }} film the film before the edit
 * @param {{ id: string, from: number, to: number, by: number }[]} moves each moved clip's old [from, to) and its shift
 * @returns {{ clip: string, attrs: Record<string, string>, moved: number }[]}
 */
export function ducksFollowingMoves(film, moves) {
  const live = moves.filter((m) => fin(m.from) && fin(m.to) && m.to > m.from && fin(m.by) && Math.abs(m.by) > 1e-9);
  if (!live.length) return [];
  /** @type {{ clip: string, attrs: Record<string, string>, moved: number }[]} */
  const out = [];
  for (const track of film.tracks) {
    if (track.locked) continue;
    for (const row of track.clips) {
      const raw = row.attrs?.[DUCK];
      if (typeof raw !== 'string') continue;
      let own;
      try { own = JSON.parse(raw); } catch { continue; }
      if (!own || typeof own !== 'object' || own.v !== 1 || !Array.isArray(own.over)) continue;
      let moved = 0;
      const over = own.over.map((/** @type {unknown} */ o) => {
        if (!Array.isArray(o) || o.length !== 3 || !o.every(fin)) return o;
        const holder = live
          .filter((m) => m.id !== row.id && o[0] >= m.from - TOL && o[1] <= m.to + TOL)
          .sort((a, b) => (a.to - a.from) - (b.to - b.from))[0];
        if (!holder) return o;
        const a = r3(Math.max(0, o[0] + holder.by)), b = r3(o[1] + holder.by);
        if (!(b - a > 0.001)) return o;
        moved++;
        return [a, b, o[2]];
      });
      if (!moved) continue;
      out.push({ clip: row.id, attrs: { ...row.attrs, [DUCK]: JSON.stringify({ ...own, over }) }, moved });
    }
  }
  return out;
}
