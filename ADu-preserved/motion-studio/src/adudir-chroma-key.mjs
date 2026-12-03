// ADuDir: a clip's chroma key (抠像 / 绿幕): the screen's colour made see-through, as an SVG filter the clip's own filter
// refers to. Its alpha falls as a pixel's green (or blue) rises above the mean of its other two channels — a green
// screen goes, skin, white and grey stay — and in what stays that excess is pulled down (the green fringe), never
// added where there is none (a darken against the source: SVG's min). The same filter in a preview and in an export's
// frames. Pure but for `keyDefs`, which writes the filter into a document.
export const KEY_ATTR = 'data-adudir-key';
export const KEY_COLORS = Object.freeze(['green', 'blue']);
export const KEY_STRENGTH = Object.freeze({ min: 0.1, max: 1 });

/** A clip's key, `green 0.5` (colour, strength): null when it has none; an unreadable one throws, as the reader lists it. */
export function clipKey(clip) {
  const raw = clip?.attrs?.[KEY_ATTR];
  if (raw === undefined) return null;
  const m = /^\s*(green|blue)\s+(\d+(?:\.\d+)?)\s*$/.exec(String(raw)), strength = m ? Number(m[2]) : NaN;
  if (!m || !(strength >= KEY_STRENGTH.min && strength <= KEY_STRENGTH.max)) throw new Error(`抠像需要 green 或 blue 和 ${KEY_STRENGTH.min}–${KEY_STRENGTH.max} 的强度`);
  return { color: m[1], strength };
}

/** The filter's id: one per colour and strength (in hundredths), shared by every clip keyed alike. */
export const keyId = key => `adudir-key-${key.color}-${Math.round(key.strength * 100)}`;

/**
 * The two colour matrices (feColorMatrix values, rows R G B A): `alpha`, the mask — alpha = A − gain·(key − mean of
 * the others); `spill`, the key channel pulled toward that mean (taken only where it lowers it: see keyDefs).
 */
export function keyMatrices(key) {
  const gain = 2 + 10 * key.strength, spill = 0.25 + 0.4 * key.strength, h = gain / 2, s = spill / 2;
  const g = key.color === 'green';
  const text = rows => rows.map(row => row.map(n => String(Math.round(n * 10000) / 10000)).join(' ')).join('  ');
  return {
    alpha: text(g ? [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [h, -gain, h, 1, 0]] : [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [h, h, -gain, 1, 0]]),
    spill: text(g ? [[1, 0, 0, 0, 0], [s, 1 - spill, s, 0, 0], [0, 0, 1, 0, 0], [0, 0, 0, 1, 0]] : [[1, 0, 0, 0, 0], [0, 1, 0, 0, 0], [s, s, 1 - spill, 0, 0], [0, 0, 0, 1, 0]]),
  };
}

/** The clip's CSS with its key's filter first in its own `filter` (what it says after: its look, its shadow). */
export function keyedCss(css, key) {
  if (!key) return css;
  const ref = `url(#${keyId(key)})`, re = /(^|;)(\s*)filter\s*:\s*([^;]*)/i;
  /* `filter: none` is replaced, not added to (url(#key) none is no filter at all) */
  return re.test(css ?? '') ? css.replace(re, (_, lead, space, value) => `${lead}${space}filter: ${value.trim() === 'none' ? ref : `${ref} ${value.trim()}`}`) : `${css ? `${css.replace(/;?\s*$/, '')}; ` : ''}filter: ${ref}`;
}

/** The key's filter in `document` (once): an SVG of no size holding it, at the end of the body. */
export function keyDefs(document, key) {
  const id = keyId(key);
  if (document.getElementById(id)) return id;
  const NS = 'http://www.w3.org/2000/svg';
  let svg = document.getElementById('adudir-keys');
  if (!svg) {
    svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('id', 'adudir-keys'); svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('style', 'position:absolute;width:0;height:0;overflow:hidden');
    svg.appendChild(document.createElementNS(NS, 'defs'));
    document.body.appendChild(svg);
  }
  const filter = document.createElementNS(NS, 'filter');
  filter.setAttribute('id', id); filter.setAttribute('color-interpolation-filters', 'sRGB');
  filter.setAttribute('x', '0'); filter.setAttribute('y', '0'); filter.setAttribute('width', '1'); filter.setAttribute('height', '1');
  const { alpha, spill } = keyMatrices(key);
  const add = (tag, attrs) => { const el = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v); filter.appendChild(el); };
  add('feColorMatrix', { in: 'SourceGraphic', type: 'matrix', values: spill, result: 'spill' });
  add('feBlend', { in: 'SourceGraphic', in2: 'spill', mode: 'darken', result: 'clean' });
  add('feColorMatrix', { in: 'SourceGraphic', type: 'matrix', values: alpha, result: 'mask' });
  add('feComposite', { in: 'clean', in2: 'mask', operator: 'in' });
  svg.firstChild.appendChild(filter);
  return id;
}

/** Every problem of the film's keys: an unreadable one, or one on a clip with no picture of its own to key. */
export function chromaKeyProblems(tracks, kindOf) {
  const problems = [];
  tracks.forEach((track, ti) => track.clips.forEach((clip, ci) => {
    if (clip.attrs?.[KEY_ATTR] === undefined) return;
    const where = `tracks[${ti}].clips[${ci}] (${clip.id}): `;
    try { clipKey(clip); } catch (error) { problems.push(where + error.message); return; }
    const kind = kindOf(clip);
    if (kind !== 'video' && kind !== 'still') problems.push(where + '抠像只用于视频和图片');
  }));
  return problems;
}
