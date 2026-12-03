// ADuDir: the part of ducking a browser runs (no Node modules): the gain curve a player multiplies in, from what
// `/api/projects/:id/ducks` answers. adudir-duck.mjs works the curve out on the host and re-exports this.
export const DUCK_RATE = 100;

/**
 * For a player: the stretch of a duck's gains (as `/api/projects/:id/ducks` answers: linear, `rate` a second from film
 * second `at`) that plays from film second `start` to `end`, to hand to Web Audio as
 * `gain.setValueCurveAtTime(values, contextTimeOf(start), duration)`. Before its first point and after its last, the
 * nearest value holds. Null when there is nothing to play.
 * @param {{ at: number, gains: ArrayLike<number> }} duck @param {number} start @param {number} end @param {number} [rate]
 * @returns {{ values: Float32Array, start: number, duration: number } | null}
 */
export function duckCurve(duck, start, end, rate = DUCK_RATE) {
  if (!duck?.gains?.length || !(end > start)) return null;
  const n = Math.max(2, Math.round((end - start) * rate) + 1), values = new Float32Array(n), last = duck.gains.length - 1;
  for (let i = 0; i < n; i++) {
    const x = (start + i / rate - duck.at) * rate, a = Math.max(0, Math.min(last, Math.floor(x))), b = Math.min(last, a + 1), f = Math.max(0, Math.min(1, x - a));
    values[i] = duck.gains[a] * (1 - f) + duck.gains[b] * f;
  }
  return { values, start, duration: (n - 1) / rate };
}
