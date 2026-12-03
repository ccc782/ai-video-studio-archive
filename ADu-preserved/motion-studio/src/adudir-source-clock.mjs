// ADuDir: declarative monotone source/page clocks shared by engine discovery and native timeline gestures.
/** @param {readonly (readonly [number,number])[]} points @param {number} value @param {0|1} [from] */
export function sourceClockAt(points, value, from = 0) {
  if (!Number.isFinite(value) || points.length < 2 || points.some((p, i) => !p.every(Number.isFinite) || i > 0 && (p[0] <= points[i-1][0] || p[1] <= points[i-1][1]))) throw new Error('场景时间映射无效');
  const found = points.findIndex(p => p[from] >= value), index = found < 0 ? points.length - 1 : Math.max(1, found);
  const a = points[index-1], b = points[index], to = from === 0 ? 1 : 0;
  return a[to] + (value - a[from]) * (b[to] - a[to]) / (b[from] - a[from]);
}
/** Whole motion retains its exact easing inside the same affine region, including its exit tail.
 * @param {readonly (readonly [number,number])[]} points @param {number} start @param {number} end @returns {[number,number]|null} */
export function sourceShiftRange(points, start, end) {
  sourceClockAt(points, start);
  if (!(end > start)) return null;
  const regions = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i-1], b = points[i], slope = (b[1]-a[1])/(b[0]-a[0]), last = regions.at(-1);
    // Bound accumulated page-time error, not just slope error (which grows with a long scene).
    if (last && Math.abs(last.start[1]+(b[0]-last.start[0])*last.slope-b[1]) <= 1e-7) last.end = b;
    else regions.push({ start: a, end: b, slope });
  }
  const region = regions.find(r => start >= r.start[0]-1e-7 && end <= r.end[0]+1e-7);
  return region ? [region.start[1], region.end[1] - (end-start)*region.slope] : null;
}
