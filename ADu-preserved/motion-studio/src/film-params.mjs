// ADuDir: a page's declared parameters (R6). One module for both sides, so what Studio writes is what a page reads:
// the page imports it from its host (`__film/film-params.mjs`), Studio's inspector and tools import it from here.
// No imports, no Node: it runs in a page as it is.
//
// A page declares what the person may tune in `window.film.params`:
//
//   params: {
//     accent:   { type: 'color',  default: '#ff5a36', label: '强调色' },
//     speed:    { type: 'number', default: 1, min: 0.5, max: 2, step: 0.1, label: '速度' },
//     headline: { type: 'text',   default: '涨粉 6w+', label: '标题', maxLength: 40 },
//     showLogo: { type: 'toggle', default: true, label: '显示 Logo' },
//   }
//
// A value lives where the page's CSS already looks: the custom property `--<name>` on the page's root element. The
// person's values are composition.html's existing `:root` override (`{"at":":root","style":{"--accent":"#00e0ff"}}`),
// so the film's format does not change, and every host that applies overrides applies them. Only values that differ
// from the declared default are written.

export const PARAM_TYPES = Object.freeze(['color', 'number', 'text', 'toggle']);
/** At most this many: composition.html's `:root` override holds 64 custom properties, a template palette the rest. */
export const PARAM_MAX = 40;
const NAME = /^[a-z][A-Za-z0-9_]{0,39}$/;
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const TEXT_MAX = 2000;
const FIELDS = {
  color: [],
  number: ['min', 'max', 'step', 'unit'],
  text: ['maxLength', 'multiline'],
  toggle: [],
};
const COMMON = ['type', 'default', 'label', 'group', 'hint'];
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const finite = (v) => typeof v === 'number' && Number.isFinite(v);
const shortText = (v, n) => typeof v === 'string' && v.length <= n;

/** The custom property that holds parameter `name`. */
export const paramProperty = (name) => `--${name}`;

/**
 * The parameters a page declares, checked: `{ params, problems }`. `params` is a list in declared order of plain
 * objects (`name`, `type`, `default`, `label`, and the type's own fields), each one usable as it is; a declaration that
 * is not one is left out and said in `problems` (in Chinese, for the person and the page's author).
 * @param {any} film `window.film`, or its `params` object
 */
export function readParamDecl(film) {
  const raw = isObject(film?.params) ? film.params : isObject(film) && !('frame' in film) ? film : null;
  /** @type {any[]} */ const params = [];
  /** @type {string[]} */ const problems = [];
  if (!raw) return { params, problems };
  for (const [name, spec] of Object.entries(raw)) {
    const where = `参数 ${name}：`;
    if (params.length >= PARAM_MAX) { problems.push(`最多声明 ${PARAM_MAX} 个参数，${name} 及之后的没有生效。`); break; }
    if (!NAME.test(name)) { problems.push(`${where}名字要以小写字母开头，只用字母、数字和下划线，最多 40 个字符。`); continue; }
    if (!isObject(spec)) { problems.push(`${where}要写成对象，如 { type: 'color', default: '#ff5a36' }。`); continue; }
    const type = spec.type;
    if (!PARAM_TYPES.includes(type)) { problems.push(`${where}type 只能是 ${PARAM_TYPES.join(' / ')}。`); continue; }
    const extra = Object.keys(spec).filter((k) => !COMMON.includes(k) && !FIELDS[type].includes(k));
    if (extra.length) problems.push(`${where}不认识的字段 ${extra.join('、')}，已忽略。`);
    const out = { name, type, label: shortText(spec.label, 40) && spec.label ? spec.label : name };
    if (shortText(spec.group, 40) && spec.group) out.group = spec.group;
    if (shortText(spec.hint, 200) && spec.hint) out.hint = spec.hint;
    if (type === 'number') {
      for (const k of ['min', 'max', 'step']) if (spec[k] !== undefined) {
        if (finite(spec[k]) && (k !== 'step' || spec[k] > 0)) out[k] = spec[k];
        else problems.push(`${where}${k} 要是数字${k === 'step' ? '且大于 0' : ''}。`);
      }
      if (out.min !== undefined && out.max !== undefined && !(out.max > out.min)) {
        problems.push(`${where}max 要大于 min。`); continue;
      }
      if (spec.unit !== undefined) { if (shortText(spec.unit, 12)) out.unit = spec.unit; else problems.push(`${where}unit 要是不超过 12 个字的文字。`); }
    }
    if (type === 'text') {
      if (spec.maxLength !== undefined) {
        if (Number.isInteger(spec.maxLength) && spec.maxLength > 0 && spec.maxLength <= TEXT_MAX) out.maxLength = spec.maxLength;
        else problems.push(`${where}maxLength 要是 1 到 ${TEXT_MAX} 的整数。`);
      }
      if (spec.multiline === true) out.multiline = true;
    }
    const value = valid(out, spec.default);
    if (value === undefined) { problems.push(`${where}default 必须写，而且要是 ${type} 类型能用的值。`); continue; }
    out.default = value;
    params.push(out);
  }
  return { params, problems };
}

/** `value` as parameter `spec` takes it (a color in lower case, a number kept in its range), or undefined. */
function valid(spec, value) {
  switch (spec.type) {
    case 'color': return typeof value === 'string' && HEX.test(value.trim()) ? value.trim().toLowerCase() : undefined;
    case 'number': {
      if (!finite(value)) return undefined;
      let v = value;
      if (spec.min !== undefined) v = Math.max(spec.min, v);
      if (spec.max !== undefined) v = Math.min(spec.max, v);
      return v;
    }
    case 'text': return typeof value === 'string' ? value.slice(0, spec.maxLength ?? TEXT_MAX) : undefined;
    case 'toggle': return typeof value === 'boolean' ? value : undefined;
    default: return undefined;
  }
}

/**
 * How a value is written into the custom property: a color as it is (`#00e0ff`), a number bare (`1.5`, no unit: CSS
 * multiplies, `calc(var(--size) * 1px)`), a switch `1` or `0`, words as a JSON string (`"涨粉 6w+"`, a CSS string too).
 * Null when `value` is not one this parameter takes.
 */
export function encodeParam(spec, value) {
  const v = valid(spec, value);
  if (v === undefined) return null;
  switch (spec.type) {
    case 'color': return /** @type {string} */ (v);
    case 'number': return String(Number(/** @type {number} */ (v).toPrecision(12)));
    case 'text': return JSON.stringify(v);
    case 'toggle': return v ? '1' : '0';
    default: return null;
  }
}

/**
 * The value a custom property's text holds (`getPropertyValue('--accent')`), as parameter `spec` takes it; the
 * declared default when it is empty or not one (a page's own CSS may also write the words without quotes).
 */
export function decodeParam(spec, raw) {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (!text) return spec.default;
  /** @type {any} */ let value;
  switch (spec.type) {
    case 'color': value = text; break;
    case 'number': value = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i.test(text) ? Number(text) : undefined; break;
    case 'text':
      if (/^"[\s\S]*"$/.test(text)) { try { value = JSON.parse(text); } catch { value = text.slice(1, -1); } }
      else if (/^'[\s\S]*'$/.test(text)) value = text.slice(1, -1);
      else value = text;
      break;
    case 'toggle': value = text === '1' || text === 'true' ? true : text === '0' || text === 'false' ? false : undefined; break;
  }
  const v = valid(spec, value);
  return v === undefined ? spec.default : v;
}

/**
 * The `:root` style that says `values` ({ name: value }) for these parameters: only those that differ from their
 * default, each as `encodeParam` writes it. A value a parameter does not take is left out.
 * @param {any[]} params from readParamDecl
 * @param {Record<string, any>} values
 */
export function paramStyle(params, values) {
  /** @type {Record<string, string>} */ const style = {};
  for (const spec of params) {
    if (!(spec.name in values)) continue;
    const encoded = encodeParam(spec, values[spec.name]);
    if (encoded === null || encoded === encodeParam(spec, spec.default)) continue;
    style[paramProperty(spec.name)] = encoded;
  }
  return style;
}

/** The values a clip's overrides give these parameters: every parameter, its default when no override says it. */
export function paramValues(params, overrides) {
  const root = rootEntry(overrides);
  return Object.fromEntries(params.map((spec) => [spec.name, decodeParam(spec, String(root?.style?.[paramProperty(spec.name)] ?? ''))]));
}

const rootEntry = (overrides) => (Array.isArray(overrides) ? overrides.find((o) => isObject(o) && o.at === ':root' && !o.n && !o.when) : undefined);

/**
 * A clip's overrides with these parameters set to `values` (others unchanged), as Studio writes them back: the
 * declared parameters' custom properties in the `:root` entry are replaced, any other property of it (a template
 * palette) kept; the entry goes when nothing is left in it. Returns a new list; `overrides` is not changed.
 * @param {any[] | undefined} overrides
 * @param {any[]} params from readParamDecl
 * @param {Record<string, any>} values every parameter's value, or only those that change
 */
export function withParams(overrides, params, values) {
  const list = Array.isArray(overrides) ? overrides.map((o) => (isObject(o) ? { ...o } : o)) : [];
  const current = paramValues(params, list);
  const style = paramStyle(params, { ...current, ...values });
  const declared = new Set(params.map((spec) => paramProperty(spec.name)));
  const at = list.findIndex((o) => isObject(o) && o.at === ':root' && !o.n && !o.when);
  const kept = at >= 0 ? Object.fromEntries(Object.entries(list[at].style ?? {}).filter(([k]) => !declared.has(k))) : {};
  const merged = { ...kept, ...style };
  if (at >= 0) {
    const { style: _old, ...rest } = list[at];
    const next = Object.keys(merged).length ? { ...rest, style: merged } : rest;
    if (Object.keys(next).length > 1) list[at] = next; else list.splice(at, 1);
  } else if (Object.keys(merged).length) list.push({ at: ':root', style: merged });
  return list;
}

/**
 * In a page: its parameters, read. Writes each declared default as `--<name>` on the root element when nothing sets
 * that property yet (so `var(--accent)` works in CSS with no JS at all), and returns `param(name)`, the value now;
 * `param.all()` is every value. Read them inside `frame(t)`: the picture depends on t and the parameters only, and a
 * host draws the frame again whenever the person changes one. A page that prepares something from a parameter (a
 * layout of the title) can listen for `filmparamchange` on window: `event.detail.changed` names what changed.
 * Declaration problems are reported once on the console.
 * @param {any} film `window.film`
 * @param {{ root?: HTMLElement, win?: Window }} [options]
 */
export function useParams(film, { root = document.documentElement, win = window } = {}) {
  const { params, problems } = readParamDecl(film);
  for (const problem of problems) console.warn(`[film.params] ${problem}`);
  const byName = new Map(params.map((spec) => [spec.name, spec]));
  const css = win.getComputedStyle(root);
  for (const spec of params) {
    const property = paramProperty(spec.name);
    if (!css.getPropertyValue(property).trim()) root.style.setProperty(property, /** @type {string} */ (encodeParam(spec, spec.default)));
  }
  const param = (/** @type {string} */ name) => {
    const spec = byName.get(name);
    if (!spec) throw new Error(`film.params 里没有声明 ${name}`);
    return decodeParam(spec, css.getPropertyValue(paramProperty(name)));
  };
  param.all = () => Object.fromEntries(params.map((spec) => [spec.name, param(spec.name)]));
  param.params = params;
  let last = JSON.stringify(param.all());
  if (typeof MutationObserver === 'function' && params.length) {
    new MutationObserver(() => {
      const values = param.all(), now = JSON.stringify(values);
      if (now === last) return;
      const before = JSON.parse(last);
      last = now;
      const changed = params.map((spec) => spec.name).filter((name) => JSON.stringify(before[name]) !== JSON.stringify(values[name]));
      win.dispatchEvent(new CustomEvent('filmparamchange', { detail: { changed, values } }));
    }).observe(root, { attributes: true, attributeFilter: ['style', 'class'] });
  }
  return param;
}

/**
 * EP41 F15: a page clip's parameters as an assistant reads them (`adu-motion job` brief, timeline describe): each one's
 * name, kind, label, value now (the clip's override, else the default), its default, whether the person or an
 * assistant changed it, and what it takes (range, unit, length). Plain JSON, in declared order.
 * @param {any[]} params from readParamDecl
 * @param {any[] | undefined} overrides the clip's
 */
export function describeParams(params, overrides) {
  const values = paramValues(params, overrides);
  return params.map((spec) => {
    const value = values[spec.name];
    const takes = spec.type === 'number' ? { ...(spec.min !== undefined ? { min: spec.min } : {}), ...(spec.max !== undefined ? { max: spec.max } : {}), ...(spec.step !== undefined ? { step: spec.step } : {}), ...(spec.unit ? { unit: spec.unit } : {}) }
      : spec.type === 'text' ? { ...(spec.maxLength ? { maxLength: spec.maxLength } : {}), ...(spec.multiline ? { multiline: true } : {}) } : {};
    return { name: spec.name, type: spec.type, label: spec.label, value, default: spec.default,
      changed: encodeParam(spec, value) !== encodeParam(spec, spec.default), ...takes, ...(spec.group ? { group: spec.group } : {}), ...(spec.hint ? { hint: spec.hint } : {}) };
  });
}

/**
 * EP41 F15: one change an assistant asks for (`{ name, value }`, value null: back to the default), checked against the
 * declaration, as the clip's next overrides. Throws (in Chinese, for the person) when the parameter is not declared or
 * the value is not one it takes; a number outside its range is refused, not quietly clamped.
 * @param {any[] | undefined} overrides @param {any[]} params from readParamDecl @param {{ name: unknown, value: unknown }} edit
 */
export function paramEdit(overrides, params, edit) {
  const spec = params.find((item) => item.name === edit?.name);
  if (!spec) throw new Error(`这个页面没有声明参数 ${String(edit?.name)}${params.length ? `（有：${params.map((p) => p.name).join('、')}）` : ''}`);
  if (edit.value === null) return withParams(overrides, params, { [spec.name]: spec.default });
  if (spec.type === 'number' && typeof edit.value === 'number' && ((spec.min !== undefined && edit.value < spec.min) || (spec.max !== undefined && edit.value > spec.max))) {
    throw new Error(`参数 ${spec.name} 要在 ${spec.min ?? '-∞'}–${spec.max ?? '∞'}${spec.unit ?? ''} 之间`);
  }
  if (spec.type === 'text' && typeof edit.value === 'string' && edit.value.length > (spec.maxLength ?? 2000)) throw new Error(`参数 ${spec.name} 最多 ${spec.maxLength ?? 2000} 个字`);
  if (encodeParam(spec, edit.value) === null) {
    const kind = { color: '#rrggbb 颜色', number: '数字', text: '文字', toggle: 'true 或 false' }[spec.type];
    throw new Error(`参数 ${spec.name} 要填${kind}`);
  }
  return withParams(overrides, params, { [spec.name]: edit.value });
}
