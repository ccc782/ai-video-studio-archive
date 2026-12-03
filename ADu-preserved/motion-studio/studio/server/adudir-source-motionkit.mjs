// Readable MotionKit pages keep their inputs as JSON, including styled child pages.
// Edit those actual inputs through the ordinary source transaction, never execute
// a template in Node or fabricate a layer tree for a movie.
import { parse as parseJS } from 'acorn';
import { parse as parseHTML } from 'parse5';
import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { posix } from 'node:path';
import { inside } from './files.mjs';
import { sourceLockReason } from './adudir-source-ops.mjs';

const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const hash = value => createHash('sha256').update(value).digest('hex');
const fingerprint = documents => hash(JSON.stringify(documents.map(d => [d.path, d.text])));
const pointer = parts => '/' + parts.map(s => String(s).replaceAll('~', '~0').replaceAll('/', '~1')).join('/');
const labels = { text: '文字', sub: '补充说明', title: '标题', word: '关键词', kicker: '引导文字', line1: '第一行', line2: '第二行', label: '文字标签', unit: '单位', who: '署名', prefix: '前缀', items: '要点', steps: '步骤', note: '说明', value: '数值', from: '起始数值', decimals: '小数位', x: '横向位置', y: '纵向位置' };
const labelOf = key => Object.hasOwn(labels, key) ? labels[key] : key;
const scalar = (value, parts) => parts.reduce((v, key) => object(v) || Array.isArray(v) ? Object.hasOwn(v, key) ? v[key] : undefined : undefined, value);

function local(home, reference) {
  if (typeof reference !== 'string' || !reference || /[\\\0:?#%]/.test(reference) || posix.isAbsolute(reference)) throw new Error('模板源页面包含无法确定的资源位置');
  const relative = posix.normalize(posix.join(home, reference));
  if (relative === '..' || relative.startsWith('../')) throw new Error('模板源页面资源超出工程');
  return relative;
}
async function bounded(root, path) {
  const file = inside(root, path);
  const info = await stat(file);
  if (!info.isFile() || info.size > 2 * 1024 ** 2) throw new Error('模板参数源文件类型或大小无效');
  return readFile(file, 'utf8');
}
function tags(text) {
  const doc = parseHTML(text, { sourceCodeLocationInfo: true }), out = [];
  const visit = node => { if (node.tagName) out.push(node); for (const child of node.childNodes ?? []) visit(child); };
  visit(doc);
  return out;
}
const attr = (tag, name) => tag.attrs?.find(a => a.name === name)?.value;
const classic = tag => !attr(tag, 'type') || /^(?:text|application)\/(?:java|ecma)script$/i.test(attr(tag, 'type'));

/** Only one top-level JSON assignment is a data declaration. Calls and expressions are never evaluated. */
function assignment(text, name, offset = 0, inline = false) {
  const ast = parseJS(text, { ecmaVersion: 'latest', sourceType: 'script' });
  const matches = ast.body.flatMap(node => {
    const e = node.type === 'ExpressionStatement' ? node.expression : null;
    return e?.type === 'AssignmentExpression' && e.operator === '=' && e.left.type === 'MemberExpression'
      && !e.left.computed && e.left.object.name === 'window' && e.left.property.name === name ? [e.right] : [];
  });
  if (!matches.length) return null;
  if (matches.length !== 1) throw new Error('模板存在重复的参数声明');
  const node = matches[0], value = JSON.parse(text.slice(node.start, node.end));
  return { name, start: node.start + offset, end: node.end + offset, inline, value };
}
function inlineAssignments(text, name) {
  return tags(text).filter(n => n.tagName === 'script' && !attr(n, 'src') && classic(n)).flatMap(tag => {
    const start = tag.sourceCodeLocation?.startTag?.endOffset, end = tag.sourceCodeLocation?.endTag?.startOffset;
    if (start == null || end == null) return [];
    const found = assignment(text.slice(start, end), name, start, true);
    return found ? [found] : [];
  });
}
function timelineOf(document) { return document.assignment.name === 'STYLE_TIMELINE' ? document.assignment.value : document.assignment.value.timeline; }
function compatible(a, b) {
  return a?.duration === b?.duration && a?.layout === b?.layout && Array.isArray(a?.segments) && Array.isArray(b?.segments)
    && a.segments.length === b.segments.length && a.segments.every((s, i) => s.t0 === b.segments[i].t0 && s.t1 === b.segments[i].t1 && s.control === b.segments[i].control && s.variant === b.segments[i].variant);
}

/** Discover only data files actually loaded by a known page shape. Relative resources are checked by `inside`. */
export async function loadMotionKitSource(root, film, clipId) {
  const clip = film?.tracks.flatMap(t => t.clips).find(c => c.id === clipId);
  if (!clip || !/\.html?$/i.test(clip.src)) return null;
  const documents = [], inputs = [], specs = [];
  const read = async path => {
    let document = documents.find(d => d.path === path);
    if (!document) { document = { path, text: await bounded(root, path) }; documents.push(document); }
    return document;
  };
  const entry = await read(clip.src), htmlTags = tags(entry.text);
  if (htmlTags.some(n => n.tagName === 'base')) return null;
  const styled = inlineAssignments(entry.text, 'STYLE_TIMELINE');
  if (styled.length > 1) throw new Error('模板存在重复的场景时间线');
  if (styled.length) { entry.assignment = styled[0]; inputs.push(entry); }
  const pages = styled.length ? htmlTags.filter(n => n.tagName === 'iframe') : [null];
  if (!pages.length || pages.length > 32) return null;
  for (const page of pages) {
    const file = page ? local(posix.dirname(clip.src), attr(page, 'src')) : clip.src;
    const document = await read(file), nodes = tags(document.text);
    if (nodes.some(n => n.tagName === 'base')) return null;
    const scripts = nodes.filter(n => n.tagName === 'script' && classic(n) && attr(n, 'src')).map(n => local(posix.dirname(file), attr(n, 'src')));
    const dataFiles = scripts.filter(s => posix.basename(s) === 'inputs.js');
    const runtime = scripts.find(s => s === posix.join(posix.dirname(file), 'kit/timeline.js'));
    if (dataFiles.length !== 1 || !runtime) return null;
    // The actual runtime and its schema are part of the comparison baseline.
    await read(runtime);
    const spec = await read(posix.join(posix.dirname(file), 'kit/spec.json'));
    const schema = JSON.parse(spec.text);
    if (!object(schema.controls)) return null;
    specs.push(schema);
    const data = await read(dataFiles[0]);
    data.assignment = assignment(data.text, 'MOTION_INPUTS');
    if (!data.assignment || !object(data.assignment.value.timeline)) return null;
    if (!inputs.includes(data)) inputs.push(data);
  }
  if (!inputs.length) return null;
  const timeline = timelineOf(inputs[0]);
  if (!Number.isFinite(timeline.duration) || timeline.duration <= 0 || timeline.duration > 86400 || !Array.isArray(timeline.segments) || timeline.segments.length > 1000) throw new Error('模板源时间线无效');
  if (!inputs.every(input => compatible(timeline, timelineOf(input)))) throw new Error('模板主页面与风格页面的镜头时序不同步');
  const groups = [], fields = [], parameters = [], lock = sourceLockReason(film, clip.src);
  const addText = (group, parts, value, rule, label) => {
    if (typeof value !== 'string') return;
    const p = pointer(parts), id = `motion-kit:${p}`;
    const synced = inputs.every(input => scalar(timelineOf(input), parts) === value);
    const max = Math.min(4000, Number.isInteger(rule?.max) && rule.max > 0 ? rule.max : 1000);
    const reason = lock || group.reason || (!synced ? '风格页面的这段文字不同步，未开放源修改' : [...value].length > max ? '原文超出控件声明容量，需先核对源工程' : undefined);
    const field = { id, label, value, kind: 'text', maxChars: max, start: group.start, end: group.end, editable: !reason, ...(reason ? { reason } : {}) };
    group.fields.push(field); fields.push({ ...field, parts });
  };
  const visit = (group, parts, value, rule, label) => {
    if (rule?.type === 'string') addText(group, parts, value, rule, label);
    else if (['number', 'integer'].includes(rule?.type) && Number.isFinite(value)) {
      const min = Number.isFinite(rule.min) ? rule.min : -Number.MAX_SAFE_INTEGER, max = Number.isFinite(rule.max) ? rule.max : Number.MAX_SAFE_INTEGER;
      const reason = lock || group.reason || (!inputs.every(input => scalar(timelineOf(input), parts) === value) ? '风格页面参数不同步' : value < min || value > max ? '原数值超出声明范围' : undefined);
      const field = { id: `motion-kit:${pointer(parts)}`, prop: parts.slice(3).join('.'), label, value, min, max, unit: '', integer: rule.type === 'integer', editable: !reason, ...(reason ? { reason } : {}) };
      parameters.push({ ...field, parts });
      (group.objects ??= [{ id: group.id + ':control', label: group.label, start: group.start, end: group.end, timing: 'inherited', note: '控件按所属镜头时序运行。', fields: [] }])[0].fields.push(field);
    }
    else if (rule?.type === 'array' && Array.isArray(value)) value.forEach((item, i) => {
      const nested = rule.of === 'object' ? { type: 'object', props: rule.props } : { ...rule, type: rule.of };
      visit(group, [...parts, i], item, nested, `${label} ${i + 1}`);
    });
    else if (rule?.type === 'object' && object(value)) for (const [key, child] of Object.entries(value)) {
      if (Object.hasOwn(rule.props ?? {}, key)) visit(group, [...parts, key], child, rule.props[key], `${label} · ${rule.props[key].label || labelOf(key)}`);
    }
  };
  for (const [index, segment] of timeline.segments.entries()) {
    if (!object(segment) || !Number.isFinite(segment.t0) || !Number.isFinite(segment.t1) || segment.t0 < 0 || segment.t1 <= segment.t0 || segment.t1 > timeline.duration + 1e-6) throw new Error('模板镜头时间无效');
    const declarations = specs.map(spec => Object.hasOwn(spec.controls, segment.control) ? spec.controls[segment.control] : undefined);
    const declared = declarations[0];
    const group = { id: `motion-kit:segment:${index}`, role: 'scene', label: `${index + 1}. ${declared?.label || segment.control}`, start: segment.t0, end: segment.t1, fields: [] };
    if (!declarations.every(d => JSON.stringify(d?.props) === JSON.stringify(declared?.props))) group.reason = '风格页面控件定义不同步，未开放源修改';
    if (object(segment.props)) {
      for (const [key, value] of Object.entries(segment.props)) if (Object.hasOwn(declared?.props ?? {}, key)) visit(group, ['segments', index, 'props', key], value, declared.props[key], declared.props[key].label || labelOf(key));
    }
    groups.push(group);
  }
  const global = { id: 'motion-kit:global', role: 'overlay', label: '全片标题与品牌', start: 0, end: timeline.duration, fields: [] };
  for (const parts of [['header', 'shortTitle'], ['hud', 'brand']]) addText(global, parts, scalar(timeline, parts), { max: 1000 }, parts[0] === 'header' ? '全片标题' : '品牌');
  if (global.fields.length) groups.push(global);
  // Captions are the actual drawn text. Their source intervals remain unchanged.
  for (const [index, cue] of (Array.isArray(timeline.captions) ? timeline.captions : []).entries()) {
    if (!Number.isFinite(cue.s) || !Number.isFinite(cue.e) || cue.e <= cue.s) continue;
    const group = { id: `motion-kit:caption:${index}`, role: 'caption', label: `字幕 ${index + 1}`, start: cue.s, end: cue.e, fields: [] };
    addText(group, ['captions', index, 'text'], cue.text, { max: 4000 }, '字幕文字');
    if (group.fields.length) groups.push(group);
  }
  // A changed file during discovery never becomes an edit baseline.
  for (const document of documents) if (await bounded(root, document.path) !== document.text) throw new Error('模板源文件正在变化，请重新读取');
  return { kind: 'motion-kit', clip, documents, inputs, fields, parameters, groups, base: fingerprint(documents), paths: inputs.map(d => d.path), lock };
}

export function motionKitSourceView(state) {
  return { clip: state.clip.id, src: state.clip.src, script: state.paths[0], base: state.base, groups: state.groups };
}

/** Return ordinary source transaction writes/receipts; the existing film writer owns CAS and rollback. */
export function prepareMotionKitChanges(state, ErrorType) {
  const after = new Map(state.inputs.map(input => [input.path, structuredClone(input.assignment.value)]));
  for (const op of state.ops) {
    const field = (op.op === 'sourceText' ? state.fields : state.parameters).find(f => f.id === op.field), text = op.op === 'sourceText';
    if (!field?.editable) throw new ErrorType(field?.reason || '参数不属于已声明的可编辑输入', 'invalid');
    const invalid = text ? typeof op.text !== 'string' || [...op.text].length > field.maxChars
      : op.op !== 'sourceNumber' || !Number.isFinite(op.value) || op.value < field.min || op.value > field.max || field.integer && !Number.isInteger(op.value);
    if (invalid) throw new ErrorType('参数超出已声明的可编辑范围', 'invalid');
    for (const input of state.inputs) {
      const document = after.get(input.path), timeline = input.assignment.name === 'STYLE_TIMELINE' ? document : document.timeline;
      const parent = scalar(timeline, field.parts.slice(0, -1));
      if ((!object(parent) && !Array.isArray(parent)) || !Object.hasOwn(parent, field.parts.at(-1))) throw new ErrorType('模板源文字位置已改变', 'conflict');
      parent[field.parts.at(-1)] = text ? op.text : op.value;
    }
  }
  const writes = state.inputs.map(input => {
    const a = input.assignment, json = JSON.stringify(after.get(input.path)).replaceAll('<', '\\u003c').replaceAll('\u2028', '\\u2028').replaceAll('\u2029', '\\u2029');
    const text = input.text.slice(0, a.start) + json + input.text.slice(a.end);
    if (Buffer.byteLength(text) > 2 * 1024 ** 2) throw new ErrorType('修改后的模板输入过大', 'invalid');
    return { path: input.path, before: input.text, after: text };
  });
  const afterRev = fingerprint(state.documents.map(document => ({ ...document, text: writes.find(w => w.path === document.path)?.after ?? document.text })));
  return { writes, guards: state.documents.filter(d => !state.inputs.includes(d)).map(d => ({ path: d.path, before: d.text })),
    changes: state.ops.map(op => ({ op: { ...op }, path: state.paths[0], before: [...state.fields, ...state.parameters].find(f => f.id === op.field).value, after: op.op === 'sourceText' ? op.text : op.value, beforeRev: state.base, afterRev })) };
}
