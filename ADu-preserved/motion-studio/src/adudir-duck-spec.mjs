// ADuDir: a clip's duck (data-adudir-duck: adudir-duck.mjs says what each field does), read and checked without
// anything of node's, so the desktop's renderer (job brief, timeline describe, duckBgmForVoice) reads and writes the
// same thing the host mixes.
export const DUCK = 'data-adudir-duck';
export const DUCK_DEFAULTS = Object.freeze({ under: ['voice'], speech: -17, pause: -13, ratio: 3, threshold: -40, attack: 0.04, release: 0.35, hold: 0.15, ramp: 0.15 });
const ROLES = new Set(['voice', 'footage', 'sfx', 'music']);
const finite = (n) => typeof n === 'number' && Number.isFinite(n);
/**
 * A clip's duck, checked and with its defaults; undefined when it has none. Throws (in the person's words) when it
 * cannot be read.
 * @param {string | undefined} raw
 */
export function parseDuck(raw) {
  if (raw === undefined || raw === null) return undefined;
  let v;
  try { v = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { throw new Error('自动压低（data-adudir-duck）不是有效 JSON'); }
  if (!v || typeof v !== 'object' || Array.isArray(v) || v.v !== 1) throw new Error('自动压低需要 {"v":1, …}');
  const known = new Set(['v', 'under', 'speech', 'pause', 'ratio', 'threshold', 'attack', 'release', 'hold', 'from', 'to', 'over', 'ramp', 'loudness']);
  const extra = Object.keys(v).filter((k) => !known.has(k));
  if (extra.length) throw new Error(`自动压低不认识 ${extra.join('、')}`);
  const spec = { ...DUCK_DEFAULTS, ...v };
  const range = (key, lo, hi) => { if (!finite(spec[key]) || spec[key] < lo || spec[key] > hi) throw new Error(`自动压低的 ${key} 需要 ${lo} 到 ${hi} 之间的数`); };
  if (!Array.isArray(spec.under) || !spec.under.length || spec.under.length > 16 || spec.under.some((u) => typeof u !== 'string' || !u || u.length > 200)) throw new Error('自动压低的 under 需要 1–16 个角色、轨道或片段名');
  range('speech', -60, 6); range('pause', -60, 6); range('ratio', 1, 50); range('threshold', -90, -5);
  range('attack', 0, 5); range('release', 0, 5); range('hold', 0, 5); range('ramp', 0, 5);
  for (const key of ['from', 'to']) if (spec[key] != null) range(key, 0, 86400);
  if (spec.from != null && spec.to != null && spec.to <= spec.from) throw new Error('自动压低的 to 需要在 from 之后');
  if (spec.loudness != null) range('loudness', -40, -5);
  if (spec.over != null) {
    if (!Array.isArray(spec.over) || spec.over.length > 128) throw new Error('自动压低的 over 最多 128 段');
    for (const o of spec.over) {
      if (!Array.isArray(o) || o.length !== 3 || !o.every(finite) || o[0] < 0 || o[1] <= o[0] || o[2] < -60 || o[2] > 6) throw new Error('自动压低的 over 每段是 [开始秒, 结束秒, dB]');
    }
  } else spec.over = [];
  return spec;
}

/** A clip's attributes with its duck set (or removed: null). */
export function duckAttrs(attrs, spec) {
  const next = { ...attrs };
  if (spec == null) delete next[DUCK];
  else { parseDuck(spec); next[DUCK] = JSON.stringify(spec); }
  return next;
}

/**
 * Whether a sound is one a duck follows: by its role, its track's id, or its clip id.
 * @param {{ clip?: string, trackId?: string | null, role?: string }} s @param {string[]} under
 */
export const followed = (s, under) => under.some((u) => (ROLES.has(u) ? s.role === u : u === s.clip || (s.trackId != null && u === s.trackId)));


/**
 * The fields a duck sets itself (not its defaults), checked: what to write back when a field changes, so a file says
 * only what was chosen. `null` for a field takes it back to its default.
 * @param {string | object | undefined} raw its JSON now (or none) @param {Record<string, unknown>} change
 */
export function duckWith(raw, change) {
  let own = {};
  if (raw !== undefined && raw !== null) { parseDuck(raw); own = typeof raw === 'string' ? JSON.parse(raw) : { ...raw }; }
  const next = { ...own, ...change, v: 1 };
  for (const [k, v] of Object.entries(next)) if (v === null || v === undefined) delete next[k];
  parseDuck(next);
  const ordered = { v: 1 };
  for (const k of ['under', 'speech', 'pause', 'ratio', 'threshold', 'attack', 'release', 'hold', 'from', 'to', 'over', 'ramp', 'loudness']) if (next[k] !== undefined) ordered[k] = next[k];
  return JSON.stringify(ordered);
}
