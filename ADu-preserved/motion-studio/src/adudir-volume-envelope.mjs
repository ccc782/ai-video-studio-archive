// Source-clock audio automation, shared by the document, live player and export.
export const VOLUME_ENVELOPE = 'data-adudir-volume-envelope';
export const MAX_VOLUME_POINTS = 512;
const finite = n => typeof n === 'number' && Number.isFinite(n);

export function checkVolumeEnvelope(points) {
  if (!Array.isArray(points) || points.length < 2 || points.length > MAX_VOLUME_POINTS) throw new Error(`音量曲线需要 2–${MAX_VOLUME_POINTS} 个节点`);
  let previous = -Infinity;
  for (const p of points) {
    if (!Array.isArray(p) || p.length !== 2 || !finite(p[0]) || p[0] < 0 || p[0] > 86400 || p[0] <= previous || !finite(p[1]) || p[1] < 0 || p[1] > 1) throw new Error('音量曲线节点需要递增的源时间与 0–1 增益');
    previous = p[0];
  }
  return points;
}
export function clipVolumeEnvelope(clip) {
  const raw = clip?.attrs?.[VOLUME_ENVELOPE];
  if (raw === undefined) return undefined;
  let value;
  try { value = JSON.parse(raw); } catch { throw new Error('音量曲线不是有效 JSON'); }
  if (!value || value.v !== 1 || Object.keys(value).some(k => k !== 'v' && k !== 'points')) throw new Error('音量曲线需要版本 1 的节点数据');
  return checkVolumeEnvelope(value.points);
}
export function volumeEnvelopeAttrs(attrs, points) {
  const next = { ...attrs };
  if (points === undefined || points === null) delete next[VOLUME_ENVELOPE];
  else next[VOLUME_ENVELOPE] = JSON.stringify({ v: 1, points: checkVolumeEnvelope(points) });
  return next;
}
export function volumeAt(points, sourceTime) {
  if (!points?.length) return 1;
  if (sourceTime <= points[0][0]) return points[0][1];
  const last = points.at(-1); if (sourceTime >= last[0]) return last[1];
  let lo = 0, hi = points.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (points[mid][0] <= sourceTime) lo = mid; else hi = mid; }
  const [a, x] = points[lo], [b, y] = points[hi];
  return x + (y - x) * (sourceTime - a) / (b - a);
}
/** Local programme seconds; seeking and retiming start at the actual source gain. */
export function volumeSteps(points, from, speed, local, length) {
  if (!points?.length) return [[local, 1]];
  const steps = [[local, volumeAt(points, from + local * speed)]];
  for (const [source, gain] of points) {
    const t = (source - from) / speed;
    if (t > local && t < length) steps.push([t, gain]);
  }
  if (length > local) steps.push([length, volumeAt(points, from + length * speed)]);
  return steps;
}
/** Per-sample FFmpeg gain. Only validated numbers enter the expression, never project-authored code. */
export function volumeEnvelopeFilter(points, from = 0, speed = 1) {
  if (!points?.length) return '';
  checkVolumeEnvelope(points);
  const n = value => String(value); // Preserve one-sample transitions and precise source anchors.
  const u = `(t*${n(speed)}+${n(from)})`, terms = [n(points[0][1])];
  for (let i = 1; i < points.length; i++) {
    const [a, x] = points[i - 1], [b, y] = points[i];
    if (x !== y) terms.push(`(${n(y - x)})*clip((${u}-${n(a)})/${n(b - a)},0,1)`);
  }
  return `aeval='val(ch)*clip(${terms.join('+')},0,1)':c=same`;
}
