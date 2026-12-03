// ADuDir: a static adapter for the declared MotionGit macro schema. No template code is evaluated in Node.
// The first mapping requires declared slots, a matching runtime plan and exact AST-literal occurrence counts.
// Later edits retain explicit UTF-16 spans; a changed source hash never silently relocates those spans.
import { parse } from 'acorn';
import {sceneLibraryView} from './adudir-scene-library.mjs';
import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { posix } from 'node:path';
import { inside } from './files.mjs';
import { writeAtomic } from './atomic.mjs';
import { checkSourceTextOp, sourceLockReason } from './adudir-source-ops.mjs';
import { sourceNodes, sourceUnits } from './adudir-source-ast.mjs';
import { sourceObjects, sourceGroupBounds, numberPatch, sourceNumberMappings } from './adudir-source-objects.mjs';
import {preserveSourcePartCalls} from './adudir-source-parts.mjs';
import {materializeDefaultPatches,sourceDefaultMappings} from './adudir-source-defaults.mjs';
import { mergeSourceParameterPatches,parameterMetadata } from './adudir-source-parameters.mjs';
import { decorateSourceObjects } from './adudir-source-preview.mjs';
import { mergeTimeShiftPatches } from './adudir-source-time-shift.mjs';
import { loadMotionKitSource, motionKitSourceView, prepareMotionKitChanges } from './adudir-source-motionkit.mjs';
const hash = text => createHash('sha256').update(text).digest('hex');
const keyOf = (scene, slot) => JSON.stringify([scene, slot]);
const canonical = value => JSON.stringify(value, (_, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v);
const literal = (value, html) => JSON.stringify(html ? value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;') : value).slice(1, -1).replaceAll("'", "\\'").replaceAll('`', '\\`').replaceAll('${', '\\${');
function runtimePlan(text) {
  const assignments = parse(text, { ecmaVersion: 'latest', sourceType: 'script' }).body
    .filter(node => node.type === 'ExpressionStatement').map(node => node.expression)
    .filter(node => node.type === 'AssignmentExpression' && node.operator === '=' && node.left.type === 'MemberExpression'
      && !node.left.computed && node.left.object.name === 'window' && node.left.property.name === 'MACRO_PLAN');
  if (assignments.length !== 1) throw new Error('模板运行时缺少唯一的场景声明');
  const { start, end } = assignments[0].right;
  return { start, end, value: JSON.parse(text.slice(start, end)) };
}
// ADuDir: only complete HTML text runs, never substrings of another label, CSS or SVG attributes.
function htmlTextSpans(raw, encoded, exclusions = []) {
  const ranges = []; let tag = false, quote = '', textStart = -1;
  const keep = end => {
    if (textStart < 0) return;
    const value = raw.slice(textStart, end), left = value.length - value.trimStart().length;
    if (value === encoded) ranges.push({ start: textStart, end });
    else if (value.trim() === encoded) ranges.push({ start: textStart + left, end: textStart + left + encoded.length });
    // The declared role-label prefix precedes a literal numeric counter and
    // then an expression ("ROLE · 0${i + 1}"); the counter is not editable text.
    else if (/\s$/.test(encoded) && value.startsWith(encoded) && /^\d+$/.test(value.slice(encoded.length))) ranges.push({ start: textStart, end: textStart + encoded.length });
  };
  for (let i = 0; i < raw.length; i++) {
    const skip = exclusions.find(range => i === range.start);
    if (skip) { if (!tag) { keep(i); textStart = -1; } i = skip.end - 1; continue; }
    let c = raw[i];
    if (c === '\\' && /["'<>]/.test(raw[i + 1] ?? '')) c = raw[++i];
    if (tag) {
      if (quote) { if (c === quote) quote = ''; }
      else if (c === '"' || c === "'") quote = c;
      else if (c === '>') { tag = false; textStart = i + 1; }
    } else if (c === '<') { keep(i); tag = true; textStart = -1; }
  }
  if (!tag) keep(raw.length);
  return ranges;
}
async function bounded(file, limit = 2 * 1024 * 1024) {
  if ((await stat(file)).size > limit) throw new Error('场景源文件超出本次编辑范围');
  return readFile(file, 'utf8');
}
function unitsOf(text, groups) {
  return sourceUnits(text, groups).map(unit => sourceNodes(unit)
    .filter(node => node.type === 'TemplateLiteral' || node.type === 'Literal' && typeof node.value === 'string')
    .map(node => ({ start: node.start + 1, end: node.end - 1, template: node.type === 'TemplateLiteral',
      exclusions: node.type === 'TemplateLiteral' ? node.quasis.slice(0, -1).map((q, i) => ({ start: q.end - node.start - 1, end: node.quasis[i + 1].start - node.start - 1 })) : [] })));
}
function mapFields(source, plan) {
  const groups = plan.scenes;
  if (!Array.isArray(groups) || groups.length > 1000 || !Number.isFinite(plan.fps) || plan.fps <= 0) throw new Error('模板场景声明无效');
  const units = unitsOf(source, groups), seen = new Set(), fields = [];
  const saved = plan.adudirSourceText;
  const stale = saved && (saved.schema !== 'adudir.source-text/1' || saved.offsets !== 'utf16' || saved.sourceSha256 !== hash(source) || !Array.isArray(saved.fields));
  for (const [index, group] of groups.entries()) {
    if (typeof group.id !== 'string' || seen.has(group.id) || !Array.isArray(group.bindings)) throw new Error('模板场景身份无效');
    seen.add(group.id); const slots = new Set();
    for (const binding of group.bindings.filter(b => ['text', 'dynamicText'].includes(b.type))) {
      if (typeof binding.id !== 'string' || slots.has(binding.id) || typeof binding.value !== 'string') throw new Error('模板文字声明无效');
      slots.add(binding.id);
      const id = keyOf(group.id, binding.id), html = binding.renderContext === 'html', encoded = literal(binding.value, html);
      const field = { id, scene: group.id, slot: binding.id, value: binding.value, kind: binding.type, maxChars: Number.isInteger(binding.maxChars) && binding.maxChars > 0 ? Math.min(binding.maxChars, 4000) : 1000,
        start: group.outputStart, end: group.outputEnd, spans: [], html, reason: undefined };
      if (![field.start, field.end].every(Number.isFinite) || field.end <= field.start) throw new Error('场景时间声明无效');
      const cue = group.cues?.find(c => (c.id === binding.id || c.kind === binding.id) && Number.isFinite(c.outputFrame));
      if (cue) field.start = Math.max(field.start, Math.min(field.end, cue.outputFrame / plan.fps));
      const mapped = !stale && saved?.fields.find(f => f.id === id);
      if (saved) {
        if (stale) field.reason = '源代码已变化，请重新核对模板的文字映射';
        else if (mapped && Array.isArray(mapped.spans) && mapped.spans.length > 0 && mapped.spans.length <= 100
          && mapped.spans.every(s => Number.isInteger(s.start) && Number.isInteger(s.end) && s.end >= s.start && typeof s.html === 'boolean'
            && source.slice(s.start, s.end) === literal(binding.value, s.html) && units[index].some(u => s.start >= u.start && s.end <= u.end
              && !u.exclusions.some(e => s.start < u.start + e.end && s.end > u.start + e.start)))) field.spans = mapped.spans;
        else field.reason = '该文字缺少有效的源码映射';
      } else if (!encoded || !Array.isArray(binding.sourceSpans) || !binding.sourceSpans.length || binding.sourceSpans.length > 100
        || !binding.sourceSpans.every(s => s && Number.isInteger(s.start) && Number.isInteger(s.end) && s.start >= 0 && s.end > s.start)) field.reason = '该文字尚未声明完整源码位置';
      else {
        for (const unit of units[index]) {
          const raw = source.slice(unit.start, unit.end);
          if (!unit.template && raw === encoded) field.spans.push({ start: unit.start, end: unit.end, html });
          else for (const span of htmlTextSpans(raw, encoded, unit.exclusions)) field.spans.push({ start: unit.start + span.start, end: unit.start + span.end, html: true });
        }
        if (field.spans.length !== binding.sourceSpans.length || field.spans.length > 100) { field.spans = []; field.reason = '源文案的位置不唯一或与声明数量不同，需核对映射'; }
      }
      fields.push(field); if (fields.length > 10000) throw new Error('模板文字字段过多');
    }
  }
  const ordered = fields.flatMap(field => field.spans.map(span => ({ ...span, field }))).sort((a, b) => a.start - b.start || a.end - b.end);
  for (let i = 1; i < ordered.length; i++) if (ordered[i].start < ordered[i - 1].end) ordered[i].field.reason = ordered[i - 1].field.reason = '文字源码范围重叠，请核对映射';
  for (const field of fields) if (field.reason) field.spans = [];
  return fields;
}
async function load(root, film, clipId) {
  const clip = film?.tracks.flatMap(t => t.clips).find(c => c.id === clipId);
  if (!clip || !/\.html?$/i.test(clip.src)) return null;
  inside(root, clip.src);
  const home = posix.dirname(clip.src), paths = ['scenes.js', 'macro_plan.json', 'macro_plan.js'].map(file => posix.join(home, file));
  let texts;
  try { texts = await Promise.all(paths.map((p, i) => bounded(inside(root, p), i === 0 ? 5 * 1024 * 1024 : undefined))); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
  const [source, json, runtime] = texts, plan = JSON.parse(json);
  if (plan.schemaVersion !== 1 || typeof plan.pack !== 'string') throw new Error('暂未识别这个模板的源文案版本');
  const runtimeValue = runtimePlan(runtime);
  if (canonical(runtimeValue.value) !== canonical(plan)) throw new Error('模板声明与运行时不同步，请先核对源文件');
  const fields = mapFields(source, plan), objects = sourceObjects(source, plan), base = hash(JSON.stringify(texts));
  for(const field of objects.flatMap(o=>o.fields))if(!field.timeShift&&!field.partWrap&&fields.some(text=>text.spans.some(span=>span.start<field.end&&span.end>field.start))){field.editable=false;field.reason='此参数与声明文案使用同一源码范围，需要核对模板合同';}
  const checked = await Promise.all(paths.map((p, i) => bounded(inside(root, p), i === 0 ? 5 * 1024 * 1024 : undefined)));
  if (hash(JSON.stringify(checked)) !== base) throw new Error('场景源文件正在变化，请重新读取文案');
  return { clip, paths, texts, plan, fields, objects, base, lock:sourceLockReason(film,clip.src) };
}
function publicView(state) {
  if (!state) return null;
  const labels = { chapter: '章节说明', title: '标题', prefix: '引导语', conclusion: '结论文案', 'status-label': '状态标题', 'status-working': '进行状态', 'status-done': '完成状态', 'agent-role': '角色说明' };
  const fieldLabel = (f, index) => Object.hasOwn(labels, f.slot) ? labels[f.slot] : (/^keyword-\d+$/.test(f.slot) ? `关键词 ${Number(f.slot.slice(8)) + 1}` : `文字 ${index + 1}`);
  const groupLabel = (group, index) => ((typeof group.title === 'string' && group.title.trim() ? group.title : typeof group.texts?.chapter === 'string' ? group.texts.chapter.replace(/^\s*\/\/\s*/, '') : '').trim() || `场景 ${index + 1}`).slice(0, 100);
  const objectLabel=o=>{
    if(o.parent)return o.label;
    const label=[o.role,state.fields.find(f=>f.spans.some(s=>s.start>=o.ctorStart&&s.end<=o.ctorEnd))?.value.slice(0,30)??o.nameHint].filter(Boolean).join(' · ')||o.label;
    const peers=o.role?.startsWith('画布·')?state.objects.filter(other=>other.scene===o.scene&&other.role===o.role):[];
    return peers.length>1?label+' '+(peers.indexOf(o)+1):label;
  };
  return { clip: state.clip.id, src: state.clip.src, script: state.paths[0], base: state.base, groups: state.plan.scenes.map((group, index) => ({ id: group.id, label: groupLabel(group, index),
    ...sourceGroupBounds(group,state.plan.fps), objects: state.objects.filter(o => o.scene === group.id).map(o => ({ id: o.id,
      label: objectLabel(o), ...(o.parent ? {parent:o.parent,textFields:state.fields.filter(f=>f.spans.some(span=>(o.textRanges??[]).some(range=>span.start>=range.start&&span.end<=range.end))).map(f=>f.id)}:{}), ...(o.motionTime ? { motionTime: o.motionTime } : {}),
      timing: o.timing, ...(o.note ? { note:o.note } : {}), start: o.start, end: o.end, ...(state.lock || o.reason ? { reason: state.lock || o.reason } : {}), fields: o.fields.map(({ id, prop, label, kind, value, min, max, unit, integer, excludeZero, defaultValue, defaulted, editable, reason }) => ({ id, prop, label, kind, value, min, max, unit, integer, excludeZero, defaultValue, defaulted, editable:!state.lock && editable, ...(state.lock || reason ? { reason:state.lock || reason } : {}) })) })), fields: state.fields.filter(f => f.scene === group.id).map((f, index) => ({ id: f.id, label: fieldLabel(f, index), value: f.value, kind: f.kind, maxChars: f.maxChars,
      start: f.start, end: f.end, editable: !state.lock && Boolean(f.spans.length), ...(state.lock || f.reason ? { reason:state.lock || f.reason } : {}) })) })) };
}
export async function readSourceControls(root, film, clip) {
  const state = await load(root, film, clip);
  const kit = !state ? await loadMotionKitSource(root, film, clip) : null;
  const view = state ? publicView(state) : kit ? motionKitSourceView(kit) : null;
  if (view) view.sceneLibrary = await sceneLibraryView(root, film, view);
  return view;
}
// ADuDir: identity is response decoration on the page origin, never a hidden edit of the user's source files.
export async function readSourcePreview(root, script) {
  if (posix.basename(script) !== 'scenes.js') return null;
  const src = posix.join(posix.dirname(script), 'index.html');
  const state = await load(root, { tracks: [{ clips: [{ id: 'preview', src }] }] }, 'preview');
  if (!state || state.paths[0] !== script) return null;
  return { ...decorateSourceObjects(state.texts[0], state.objects, { script, base: state.base }), sourceSha256: hash(state.texts[0]), base: state.base };
}
/** @param {new (...args:any[]) => Error} [ErrorType] */
export async function prepareSourceText(root, film, ops, ErrorType = Error) {
  const sourceOps = ops.filter(op => ['sourceText','sourceNumber','sourceColor'].includes(op.op)), states = new Map(), changes = [], writes = [], guards = [];
  for (const op of sourceOps) {
    checkSourceTextOp(film, op, ErrorType);
    let state = states.get(op.src);
    if (!state) { state = await load(root, film, op.clip) ?? await loadMotionKitSource(root, film, op.clip); if (!state) throw new ErrorType('这个场景没有已声明的源文案', 'invalid'); states.set(op.src, state); state.ops = []; }
    if (state.base !== op.base) throw new ErrorType('场景源文案已有外部新修改，草稿已保留', 'conflict');
    if (state.ops.some(other => other.field === op.field)) throw new ErrorType('一次提交重复修改同一源文案', 'invalid');
    const field = state.fields.find(f => f.id === op.field);
    if (state.kind !== 'motion-kit' && op.op === 'sourceText' && (!field?.spans.length || [...op.text].length > field.maxChars)) throw new ErrorType(field?.reason || '源文案超出声明范围', 'invalid');
    state.ops.push(op);
  }
  for (const state of states.values()) {
    if (state.kind === 'motion-kit') { const kit = prepareMotionKitChanges(state, ErrorType); writes.push(...kit.writes); guards.push(...kit.guards); changes.push(...kit.changes); continue; }
    const targets=new Map(state.ops.filter(op=>op.op!=='sourceText').map(op=>[op.field,op.value]));
    const patches = mergeTimeShiftPatches(state.texts[0],preserveSourcePartCalls(state.objects,materializeDefaultPatches(mergeSourceParameterPatches(state.ops.flatMap(op => op.op !== 'sourceText' ? [numberPatch(state.objects, op, ErrorType,targets)] : state.fields.find(f => f.id === op.field).spans.map(span => ({ ...span, text: literal(op.text, span.html), field: op.field }))))),targets));
    patches.sort((a, b) => a.start - b.start);
    for (let i = 1; i < patches.length; i++) if (patches[i].start < patches[i - 1].end) throw new ErrorType('源对象参数范围重叠', 'invalid');
    let source = state.texts[0];
    for (const patch of [...patches].reverse()) source = source.slice(0, patch.start) + patch.text + source.slice(patch.end);
    const mappings = state.fields.filter(f => f.spans.length).map(field => ({ id: field.id, spans: field.spans.map(span => {
      const container=patches.find(p=>p.retained&&p.start<=span.start&&p.end>=span.end);
      if(container){
        const kept=container.retained.find(row=>row.start<=span.start&&row.end>=span.end&&(row.newEnd==null||row.field===field.id&&row.start===span.start&&row.end===span.end));
        if(!kept)throw new ErrorType('对象时间修改无法保留原文案映射','invalid');
        const shift=patches.filter(p=>p!==container&&p.end<=container.start).reduce((n,p)=>n+p.text.length-(p.end-p.start),0);
        const start=container.start+shift+kept.newStart+(span.start-kept.start);
        return{start,end:kept.newEnd==null?start+span.end-span.start:container.start+shift+kept.newEnd,html:span.html};
      }
      const own = patches.find(p => p.field === field.id && p.start === span.start), shift = patches.filter(p => p !== own && p.end <= span.start).reduce((n, p) => n + p.text.length - (p.end - p.start), 0);
      return { start: span.start + shift, end: span.start + shift + (own ? own.text.length : span.end - span.start), html: span.html };
    }) }));
    for (const op of state.ops.filter(op => op.op === 'sourceText')) {
      const field = state.fields.find(f => f.id === op.field), group = state.plan.scenes.find(g => g.id === field.scene);
      group.bindings.find(b => b.id === field.slot).value = op.text;
      for (const name of ['slots', 'texts']) if (group[name] && Object.hasOwn(group[name], field.slot)) group[name][field.slot] = op.text;
    }
    // ADuDir: remember the source as it was before this editor first added metadata, so a return to it can drop that metadata again.
    const origin = ['adudirSourceText', 'adudirSourceParameters', 'adudirSourceNumbers'].some(key => Object.hasOwn(state.plan, key)) ? state.plan.adudirSourceText?.originSha256 : hash(state.texts[0]);
    state.plan.adudirSourceText = { schema: 'adudir.source-text/1', offsets: 'utf16', sourceSha256: hash(source), fields: mappings, ...(typeof origin === 'string' ? { originSha256: origin } : {}) };
    const previous=state.plan.adudirSourceParameters??state.plan.adudirSourceNumbers,numbers = sourceNumberMappings(state.objects,previous);
    if (numbers.length&&!parameterMetadata(state.plan,hash(state.texts[0])).stale) {
      state.plan.adudirSourceParameters = { schema: 'adudir.source-parameters/2', sourceSha256: hash(source), fields: numbers, sites:sourceDefaultMappings(state.objects,previous) };
      delete state.plan.adudirSourceNumbers;
    }
    if (origin === hash(source)) { delete state.plan.adudirSourceText; delete state.plan.adudirSourceParameters; }
    const runtime = runtimePlan(state.texts[2]), json = state.texts[1], compact = json.trimEnd() === JSON.stringify(JSON.parse(json));
    // ADuDir: keep the plan's own JSON layout; with the metadata gone, undo then restores the original bytes.
    const after = [source, compact ? JSON.stringify(state.plan) + json.slice(json.trimEnd().length) : JSON.stringify(state.plan, null, 2) + '\n', state.texts[2].slice(0, runtime.start) + JSON.stringify(state.plan).replaceAll('<', '\\u003c') + state.texts[2].slice(runtime.end)];
    if (after.some((text, i) => Buffer.byteLength(text) > (i === 0 ? 5 : 2) * 1024 * 1024)) throw new ErrorType('修改后的场景源文件超出本次编辑范围', 'invalid');
    // ADuDir: re-parse the exact new bytes and mappings before any IO, including all escaping cases.
    mapFields(source, state.plan);
    const checkedObjects = sourceObjects(source, state.plan);
    // ADuDir: a text/parent edit must not leave a previously valid child wrapper targeting a new structure.
    for(const owner of state.objects.filter(o=>o.partsContainer)){
      const next=checkedObjects.find(o=>o.id===owner.id),parts=checkedObjects.filter(o=>o.parent===owner.id);
      const reset=next&&!next.reason&&parts.length>0&&parts.every(o=>o.fields.every(f=>f.editable&&f.defaulted));
      if(!next?.partsContainer&&!reset)throw new ErrorType('修改会改变已编辑部件的结构，请先恢复部件参数或核对源码','invalid');
    }
    for (const op of state.ops.filter(op => op.op !== 'sourceText')) {
      const changed = checkedObjects.flatMap(o => o.fields).find(f => f.id === op.field);
      if (!changed?.editable || (op.op==='sourceColor'?changed.value!==op.value.toLowerCase():Math.abs(changed.value - op.value) > 1e-7)) throw new ErrorType('源对象参数应用后无法重新确认', 'invalid');
    }
    const afterRev = hash(JSON.stringify(after));
    for (const op of state.ops) changes.push({ op: { ...op }, path: state.paths[0], before: op.op !== 'sourceText' ? state.objects.flatMap(o => o.fields).find(f => f.id === op.field).value : state.fields.find(f => f.id === op.field).value, after: op.op !== 'sourceText' ? checkedObjects.flatMap(o=>o.fields).find(f=>f.id===op.field).value : op.text, beforeRev: state.base, afterRev });
    state.paths.forEach((path, i) => writes.push({ path, before: state.texts[i], after: after[i] }));
  }
  const written = [];
  const rollback = async () => { for (const item of [...written].reverse()) { const file = inside(root, item.path); if (await bounded(file, 5 * 1024 * 1024) === item.after) await writeAtomic(file, item.before); } };
  return { changes, filePaths: writes.filter(item => item.before !== item.after).map(item => item.path), fileVersions: Object.fromEntries(writes.map(item => [item.path, hash(item.after)])), rollback, async write() {
    const verifyGuards = async () => { for (const item of guards) if (await bounded(inside(root, item.path)) !== item.before) throw new ErrorType('模板源定义在提交期间改变', 'conflict'); };
    await verifyGuards();
    for (const item of writes) if (await bounded(inside(root, item.path), 5 * 1024 * 1024) !== item.before) throw new ErrorType('场景源文件在提交期间改变', 'conflict');
    try {
      for (const item of writes) {
        await verifyGuards();
        const file = inside(root, item.path);
        if (await bounded(file, 5 * 1024 * 1024) !== item.before) throw new ErrorType('场景源文件在提交期间改变', 'conflict');
        await writeAtomic(file, item.after); written.push(item);
      }
      await verifyGuards();
    } catch (error) { await rollback(); throw error; }
  } };
}
