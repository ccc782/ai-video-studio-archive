// ADuDir: a picture's colour grade (色温 / 色调 / 阴影 / 高光 / 暗角): `data-adudir-grade="temp tint shadows highlights
// [vignette]"`, each −1…1 (the vignette 0…1). One curve per channel as an SVG table the clip's own filter refers to:
// shadows lift (or sink) the darks, highlights the lights, each a bump that leaves black, white and the other end
// alone; then warmth moves red against blue and tint green against magenta; then the vignette darkens towards the
// corners of the clip's own box (a radial gradient multiplied in). The same filter in a preview and in an export's
// frames. Pure but for `gradeDefs`, which writes the filter into a document.
export const GRADE_ATTR = 'data-adudir-grade';
export const GRADE_KEYS = Object.freeze(['temp', 'tint', 'shadows', 'highlights', 'vignette']);
const STEPS = 32;

/** A clip's grade, `{temp, tint, shadows, highlights, vignette}`: null when it has none (or all are 0); an unreadable one throws. */
export function clipGrade(clip) {
  const raw = clip?.attrs?.[GRADE_ATTR];
  if (raw === undefined) return null;
  const parts = String(raw).trim().split(/\s+/).map(Number);
  if ((parts.length !== 4 && parts.length !== 5) || !parts.every(n => Number.isFinite(n) && n >= -1 && n <= 1) || (parts[4] ?? 0) < 0) throw new Error('调色需要 4 个 −1–1 的数（色温 色调 阴影 高光），可再加 0–1 的暗角');
  if (parts.every(n => n === 0)) return null;
  const [temp, tint, shadows, highlights, vignette = 0] = parts;
  return { temp, tint, shadows, highlights, vignette };
}

/** The attribute's value for a grade (its vignette only when it has one), or null for none. */
export const gradeValue = g => (!g || GRADE_KEYS.every(k => !g[k]) ? null : (g.vignette ? GRADE_KEYS : GRADE_KEYS.slice(0, 4)).map(k => String(Math.round((g[k] ?? 0) * 100) / 100)).join(' '));

/** The filter's id: one per grade (in hundredths), shared by every clip graded alike. */
export const gradeId = g => `adudir-grade-${GRADE_KEYS.map(k => String(Math.round((g[k] ?? 0) * 100)).replace('-', 'm')).join('_')}`;

const clamp = n => Math.min(1, Math.max(0, n));
const bump = (x, at) => Math.exp(-(((x - at) / 0.2) ** 2));
/** The three channels' tables (feFuncR/G/B tableValues): the tone curve, then warmth and tint as gains. */
export function gradeTables(g) {
  const ends = x => 4 * x * (1 - x); // 0 at black and at white: neither ever moves
  /* at most 0.18 a bump: the curve never turns back, however shadows and highlights are set (0.3 inverted the midtones) */
  const tone = x => clamp(x + 0.18 * g.shadows * bump(x, 0.25) * ends(x) + 0.18 * g.highlights * bump(x, 0.75) * ends(x));
  const gains = [1 + 0.12 * g.temp, 1 - 0.1 * g.tint, 1 - 0.12 * g.temp];
  /* and never falling between two steps (rounding): a table that rises */
  const text = gain => { let last = 0; return Array.from({ length: STEPS + 1 }, (_, i) => { last = Math.max(last, Math.round(clamp(tone(i / STEPS) * gain) * 10000) / 10000); return String(last); }).join(' '); };
  return { r: text(gains[0]), g: text(gains[1]), b: text(gains[2]) };
}

/** The clip's CSS with its grade's filter first in its own `filter` (before its look). */
export function gradedCss(css, g) {
  if (!g) return css;
  const ref = `url(#${gradeId(g)})`, re = /(^|;)(\s*)filter\s*:\s*([^;]*)/i;
  return re.test(css ?? '') ? css.replace(re, (_, lead, space, value) => `${lead}${space}filter: ${value.trim() === 'none' ? ref : `${ref} ${value.trim()}`}`) : `${css ? `${css.replace(/;?\s*$/, '')}; ` : ''}filter: ${ref}`;
}

/** The grade's filter in `document` (once): in the same SVG of no size as the keys, at the end of the body. */
export function gradeDefs(document, g) {
  const id = gradeId(g);
  if (document.getElementById(id)) return id;
  const NS = 'http://www.w3.org/2000/svg';
  let svg = document.getElementById('adudir-grades');
  if (!svg) {
    svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('id', 'adudir-grades'); svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('style', 'position:absolute;width:0;height:0;overflow:hidden');
    svg.appendChild(document.createElementNS(NS, 'defs'));
    document.body.appendChild(svg);
  }
  const filter = document.createElementNS(NS, 'filter');
  filter.setAttribute('id', id); filter.setAttribute('color-interpolation-filters', 'sRGB');
  filter.setAttribute('x', '0'); filter.setAttribute('y', '0'); filter.setAttribute('width', '1'); filter.setAttribute('height', '1');
  const transfer = document.createElementNS(NS, 'feComponentTransfer'), tables = gradeTables(g);
  for (const [tag, values] of [['feFuncR', tables.r], ['feFuncG', tables.g], ['feFuncB', tables.b]]) {
    const fn = document.createElementNS(NS, tag); fn.setAttribute('type', 'table'); fn.setAttribute('tableValues', values); transfer.appendChild(fn);
  }
  transfer.setAttribute('result', 'graded');
  filter.appendChild(transfer);
  /* the vignette: a radial gradient over the clip's own box (bounding-box units), multiplied in, the clip's alpha kept */
  if (g.vignette > 0) {
    filter.setAttribute('primitiveUnits', 'objectBoundingBox');
    const image = document.createElementNS(NS, 'feImage');
    for (const [k, v] of Object.entries({ x: '0', y: '0', width: '1', height: '1', preserveAspectRatio: 'none', result: 'shade', href: vignetteImage(g.vignette) })) image.setAttribute(k, v);
    const blend = document.createElementNS(NS, 'feBlend'); blend.setAttribute('in', 'graded'); blend.setAttribute('in2', 'shade'); blend.setAttribute('mode', 'multiply'); blend.setAttribute('result', 'shaded');
    const keep = document.createElementNS(NS, 'feComposite'); keep.setAttribute('in', 'shaded'); keep.setAttribute('in2', 'SourceGraphic'); keep.setAttribute('operator', 'in');
    filter.append(image, blend, keep);
  }
  svg.firstChild.appendChild(filter);
  return id;
}

/** The vignette's shade as an image: white in the middle, darker (by `v`) towards the corners. */
export function vignetteImage(v) {
  const edge = Math.round((1 - 0.75 * v) * 255);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" preserveAspectRatio="none"><defs><radialGradient id="v" cx="50%" cy="50%" r="72%"><stop offset="${Math.round(55 - 25 * v)}%" stop-color="#fff"/><stop offset="100%" stop-color="rgb(${edge},${edge},${edge})"/></radialGradient></defs><rect width="100" height="100" fill="url(#v)"/></svg>`;
  return `data:image/svg+xml;base64,${typeof btoa === 'function' ? btoa(svg) : Buffer.from(svg).toString('base64')}`;
}

/** Every problem of the film's grades: an unreadable one, or one on a clip with no picture of its own. */
export function gradeProblems(tracks, kindOf) {
  const problems = [];
  tracks.forEach((track, ti) => track.clips.forEach((clip, ci) => {
    if (clip.attrs?.[GRADE_ATTR] === undefined) return;
    const where = `tracks[${ti}].clips[${ci}] (${clip.id}): `;
    try { clipGrade(clip); } catch (error) { problems.push(where + error.message); return; }
    const kind = kindOf(clip);
    if (kind !== 'video' && kind !== 'still') problems.push(where + '调色只用于视频和图片');
  }));
  return problems;
}
