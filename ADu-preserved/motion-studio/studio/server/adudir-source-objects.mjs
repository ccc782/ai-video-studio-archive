// ADuDir: static parameters of the audited MotionGit mk/show/slamAt contract.
// Unknown helpers, lexical shadows and computed trajectories remain visible with a reason; no template eval.
import { createHash } from 'node:crypto';
import { sourceNodes, sourceProgramUnits } from './adudir-source-ast.mjs';
const hash = text => createHash('sha256').update(text).digest('hex');
import { numericParameter, parameterMetadata } from './adudir-source-parameters.mjs';
import { canvasSourceObjects } from './adudir-source-canvas.mjs';
import { staticSourceValues } from './adudir-source-values.mjs';
import { sourceHelperHashes as HELPERS, sourceConstructors as CTORS, sourceAnimations as ANIMS } from './adudir-source-contracts.mjs';
import { defaultParameterSite } from './adudir-source-defaults.mjs';
import { sourceTimeView, objectTimeShift, attachTimeShift, shiftedSourceClock } from './adudir-source-time-shift.mjs';
import {sourcePartsView,compositeSourceParts} from './adudir-source-parts.mjs';
const declarations = block => block.body.flatMap(n => n.type === 'VariableDeclaration' && n.kind === 'const' ? n.declarations : []);
const number=(node,values)=>values.number(node);
const round = value => Math.round(value * 1e9) / 1e9;
function clock(group, fps) {
  const points = group.knots?.map(k => [k.sourceAt, k.outputFrame / fps]) ?? [[group.sourceStart, group.outputStart], [group.sourceEnd, group.outputEnd]];
  if (points.length < 2 || points.some((p, i) => !p.every(Number.isFinite) || i > 0 && (p[0] <= points[i - 1][0] || p[1] <= points[i - 1][1]))) return null;
  if (Math.abs(points[0][0] - group.sourceStart) > .02 || Math.abs(points[0][1] - group.outputStart) > .02
    || Math.abs(points.at(-1)[0] - group.sourceEnd) > .02 || Math.abs(points.at(-1)[1] - group.outputEnd) > .02) return null;
  const convert = (value, from, to) => {
    const i = Math.max(1, points.findIndex(p => p[from] >= value)), a = value > points.at(-1)[from] ? points.at(-2) : points[i - 1], b = value > points.at(-1)[from] ? points.at(-1) : points[i];
    return round(a[to] + (value - a[from]) / (b[from] - a[from]) * (b[to] - a[to]));
  };
  return { points, output: n => convert(n, 0, 1), source: n => convert(n, 1, 0) };
}
// ADuDir: plans may round display seconds to six decimals; knots retain the authoritative frame boundary.
export function sourceGroupBounds(group,fps){
  const time=clock(group,fps);
  return{start:time?round(time.points[0][1]):group.outputStart,end:time?round(time.points.at(-1)[1]):group.outputEnd};
}
function option(node, key) {
  if (!node || node.type !== 'ObjectExpression' || node.properties.some(p => p.type !== 'Property' || p.computed || p.method || p.kind !== 'init')) return undefined;
  const all = node.properties.filter(p => (p.key.name ?? p.key.value) === key);
  return all.length === 1 ? all[0].value : undefined;
}
const rootName = n => n?.type === 'Identifier' ? n.name : n?.type === 'MemberExpression' ? rootName(n.object) : undefined;
/** Fields carry private spans and conversion functions only inside the engine; public views strip them. */
export function sourceObjects(source, plan) {
  const {saved,stale}=parameterMetadata(plan,hash(source));
  const objects = [], parsed=sourceProgramUnits(source,plan.scenes), values=staticSourceValues(parsed.program), originalTime=sourceTimeView(parsed.program,source), partsView=sourcePartsView(parsed.program,source);
  const temporal={parents:originalTime.parents,authored:nodes=>partsView.authored(originalTime.authored(nodes))};
  for (const [unitIndex, unit] of parsed.units.entries()) {
    const declared = plan.scenes[unitIndex], baseTime = clock(declared, plan.fps), bounds=sourceGroupBounds(declared,plan.fps);
    const group = {...declared,outputStart:bounds.start,outputEnd:bounds.end};
    const definitions = unit.body.flatMap(n => n.type === 'FunctionDeclaration' ? [{ name:n.id.name, ast:n, binding:values.binding(n.id) }]
      : n.type === 'VariableDeclaration' ? n.declarations.filter(d => d.id.type === 'Identifier' && ['FunctionExpression','ArrowFunctionExpression'].includes(d.init?.type)).map(d => ({ name:d.id.name, ast:d.init, binding:values.binding(d.id) })) : []);
    const helpers = Object.fromEntries(Object.entries(HELPERS).map(([name, digests]) => {
      const defs = definitions.filter(d => d.name === name);
      return [name, defs.length === 1 && defs[0].binding && !defs[0].binding.unsafe && digests.includes(hash(source.slice(defs[0].ast.start, defs[0].ast.end)))];
    }));
    const blocks = unit.body.filter(n => n.type === 'BlockStatement' && declarations(n).some(d => d.id.name === 'sc' && ['CallExpression', 'NewExpression'].includes(d.init?.type) && ['scene', 'Scene'].includes(d.init.callee.name)));
    for (const [blockIndex, block] of blocks.entries()) {
      const decls = declarations(block), env = values;
      const all = temporal.authored(sourceNodes(block)), update = block.body.filter(n => n.type === 'ExpressionStatement').map(n => n.expression)
        .filter(n => n.type === 'AssignmentExpression' && n.operator === '=' && n.left.type === 'MemberExpression' && !n.left.computed && n.left.object.name === 'sc' && n.left.property.name === 'update');
      const body = update.length === 1 && update[0].right.type === 'ArrowFunctionExpression' && update[0].right.params[0]?.type === 'Identifier' ? update[0].right : null;
      const ticks = body ? temporal.authored(sourceNodes(body.body)) : [], t = body?.params[0].name;
      for (const decl of decls.filter(d => d.id.type === 'Identifier' && d.init?.type === 'CallExpression' && Object.hasOwn(CTORS,d.init.callee.name ?? '')
        && d.init.arguments[0]?.object?.name === 'sc' && !d.init.arguments[0]?.computed && ['el','fr'].includes(d.init.arguments[0]?.property?.name))) {
        const name = decl.id.name, id = JSON.stringify([group.id, 'object', blockIndex, name]), ctor = decl.init, construction = CTORS[ctor.callee.name];
        const direct = all.filter(n => n.type === 'CallExpression' && n.arguments[0]?.type === 'Identifier' && n.arguments[0].name === name);
        // Audited perspective changes a child plane only; it cannot replace the root's position.
        const calls = direct.filter(n => !(n.callee.name === 'persp' && helpers.persp));
        const regular = ticks.filter(n => n.type === 'CallExpression' && n.arguments[0]?.name === name && Object.hasOwn(ANIMS,n.callee.name ?? '')
          && n.callee.name !== 'rowPop' && (ANIMS[n.callee.name].inherited || n.arguments[1]?.name === t));
        let anim = regular.length === 1 ? regular[0] : undefined, rowAlias, aliasUnsafe = false;
        if (!anim && calls.length === 1 && calls[0].callee.name === 'kids') {
          rowAlias = decls.find(d => d.init === calls[0] && d.id.type === 'Identifier');
          if (rowAlias) {
            const alias = rowAlias.id.name, uses = all.filter(n => n.type === 'CallExpression' && rootName(n.arguments[0]) === alias);
            const rows = ticks.filter(n => n.type === 'CallExpression' && n.callee.name === 'rowPop' && n.arguments[0]?.name === alias && n.arguments[1]?.name === t);
            aliasUnsafe = uses.length !== 1 || rows.length !== 1 || all.some(n => n.type === 'VariableDeclarator' && n !== rowAlias && n.id.name === alias
              || /Function/.test(n.type) && n.params?.some(p => p.name === alias)
              || ['AssignmentExpression','UpdateExpression'].includes(n.type) && rootName(n.left ?? n.argument) === alias
              || n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && rootName(n.callee.object) === alias);
            if (!aliasUnsafe) anim = rows[0];
          }
        }
        const animation = anim ? ANIMS[anim.callee.name] : null;
        const warp = anim && baseTime && !animation.inherited ? objectTimeShift({source,call:anim,timeName:t,points:baseTime.points,kind:'dom',root:name,parents:temporal.parents,saved:stale?undefined:saved,id,body,values,input:body.params[0]}) : null;
        const offset = warp?.wrapped && !warp.reason ? warp.offset : 0, time = baseTime && shiftedSourceClock(baseTime,offset);
        const timeMin=Math.max(group.outputStart,group.outputStart+offset),timeMax=Math.min(group.outputEnd,group.outputEnd+offset);
        const shadow = all.some(n => n.type === 'VariableDeclarator' && n !== decl && n.id.name === name || /Function/.test(n.type) && n.params?.some(p => p.name === name));
        const reassigned = all.some(n => ['AssignmentExpression', 'UpdateExpression'].includes(n.type) && rootName(n.left ?? n.argument) === name
          || n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && rootName(n.callee.object) === name
            && !['querySelector','querySelectorAll','getBoundingClientRect','getClientRects','getAttribute','hasAttribute','contains','matches'].includes(n.callee.property.name));
        const opts = anim?.arguments[animation.opts], props = opts?.type === 'ObjectExpression' ? opts.properties : [];
        const optionNames = props.map(p => p.key?.name ?? p.key?.value);
        const unsafeOptions = opts && (opts.type !== 'ObjectExpression' || props.some(p => p.type !== 'Property' || p.computed || p.method || p.kind !== 'init') || new Set(optionNames).size !== props.length);
        const helperShadow = all.some(n => n.type === 'VariableDeclarator' && Object.hasOwn(HELPERS, n.id.name ?? '') || n.type === 'FunctionDeclaration' && Object.hasOwn(HELPERS, n.id?.name ?? '') || /Function/.test(n.type) && n.params?.some(p => Object.hasOwn(HELPERS, p.name ?? '')));
        const required = [...construction.helpers, 'place', ...(animation?.helpers ?? [anim?.callee.name])];
        const reason = stale ? '源代码已变化，请重新核对对象映射' : !body || !anim || calls.length !== 1 || aliasUnsafe ? '该对象由复合动作或逐帧轨迹控制，尚未提供独立参数'
          : shadow || reassigned || helperShadow ? '对象存在重名或额外写入，需要核对源码作用域' : unsafeOptions ? '动画选项包含动态展开或重复属性，需要专用适配'
          : required.some(fn => !helpers[fn]) ? '动画辅助函数已变化，需要核对模板版本' : !time ? '场景时间映射含保持或倒放，需要专用时间适配' : warp?.wrapped&&warp.reason ? warp.reason : undefined;
        // An omitted optional out means no exit before the scene ends. Materialize only an audited option;
        // restoring this finite scene-bound default removes our property and recovers the original bytes.
        const site = anim && animation?.out && time ? defaultParameterSite({ source, call: anim, id: JSON.stringify([group.id,'object',blockIndex,name,'defaults']), optsIndex: animation.opts,
          keys: { [animation.out]: group.sourceEnd }, values, saved: stale ? undefined : saved }) : null;
        const outBinding = site?.bind(animation.out);
        const atNode = anim?.arguments[animation.at], outNode = animation?.outArg != null ? anim.arguments[animation.outArg] : outBinding?.node ?? option(opts,animation?.out);
        const at = number(atNode, env), out = number(outNode, env), od = number(option(opts,animation?.od), env);
        const role = construction.role ?? animation?.role ?? (sourceNodes(ctor).some(n => n.type === 'CallExpression' && n.callee.name === 'statHTML') ? '状态卡片' : undefined);
        const media = ctor.callee.name === 'img' && typeof ctor.arguments[1]?.value === 'string'
          ? group.bindings.find(b => b.type === 'image' && b.value === 'assets/'+ctor.arguments[1].value) : null;
        const mediaLabels = {giver:'交付者',transfer:'交接素材',receiver:'接收者',grainTexture:'纹理'};
        const nameHint = role === '图片' ? typeof media?.label === 'string' && media.label.trim() ? media.label.trim().slice(0,60)
          : mediaLabels[media?.id] ?? `素材 ${objects.filter(o => o.scene === group.id && o.role === '图片').length+1}` : undefined;
        const object = { id, scene: group.id, name, role, nameHint, label: `画面对象 ${objects.filter(o => o.scene === group.id).length + 1}`,
          timing: animation && !animation.inherited ? 'independent' : 'inherited', note: animation?.note,
          start: Number.isFinite(at) && baseTime ? Math.max(group.outputStart, baseTime.output(at)) : group.outputStart,
          end: Number.isFinite(out) && baseTime ? Math.min(group.outputEnd, baseTime.output(out + (Number.isFinite(od) && od !== 0 ? od : animation.exit))) : group.outputEnd,
          fields: [], reason: reason || site?.reason, defaultSite: site, nodeIdentity: !reason, ctorStart: ctor.start, ctorEnd: ctor.end };
        if (time && Number.isFinite(at) && Number.isFinite(out) && animation?.exit > 0) object.motionTime = { v: 1, points: time.points, start: at, exit: out,
          tail: Number.isFinite(od) && od !== 0 ? od : animation.exit, end: 'out', shift: ['show','slamAt','stampAt','hlAt'].includes(anim.callee.name),
          ...(!['show','slamAt','stampAt','hlAt'].includes(anim.callee.name) ? { reason: '该组合含持续轨迹或常驻子层，整体平移需专用适配' } : {}) };
        const fieldId=prop=>JSON.stringify([group.id,'object',blockIndex,name,prop]);
        const add = (prop,label,node,min,max,unit,anchor) => {
          const pivot=prop==='od'?'out':'in',isTime=unit==='s';
          const targetClock=targets=>baseTime&&shiftedSourceClock(baseTime,targets?.get(warp?.id)??offset);
          const chosen=targets=>isTime&&anchor!=null&&targets?.has(fieldId(pivot))&&time?targetClock(targets).source(targets.get(fieldId(pivot))):anchor;
          const display=n=>isTime?!time?NaN:anchor==null?time.output(n):time.output(anchor+n)-time.output(anchor):n;
          const write=(n,targets)=>isTime?!time?NaN:anchor==null?targetClock(targets).source(n):targetClock(targets).source(targetClock(targets).output(chosen(targets))+n)-chosen(targets):n;
          // ADuDir: validate simultaneous anchor/offset edits against their final clock, including undo.
          const range=targets=>{
            if(!isTime||!baseTime)return{min,max};
            const shift=targets.get(warp?.id)??offset,clock=targetClock(targets);
            const lower=Math.max(group.outputStart,group.outputStart+shift),upper=Math.min(group.outputEnd,group.outputEnd+shift);
            const entrance=targets.get(fieldId('in'))??(Number.isFinite(at)?clock.output(at):lower);
            return{min:anchor==null?prop==='out'?Math.max(lower,entrance):lower:min,
              max:anchor==null?upper:Math.max(.001,upper-clock.output(chosen(targets)))};
          };
          const binding = prop === 'out' ? outBinding : null;
          const field=numericParameter({source,node,values,saved:stale?undefined:saved,id:fieldId(prop),prop,label,min,max,unit,reason:object.reason||(isTime&&!time?'场景时间映射含保持或倒放，需要专用时间适配':undefined),display,write,range,original:binding?.original});
          if(field){ if(isTime&&anchor==null)field.targetValue=targets=>targets.get(field.id)??targetClock(targets)?.output(values.number(node));
            if(binding){ site.attach(binding,field);field.defaultValue=round(display(binding.defaultValue));field.defaulted=binding.missing&&Math.abs(field.value-field.defaultValue)<1e-7; } object.fields.push(field); }
        };
        if (anim) {
          if (atNode) add('in', animation.atLabel ?? '入场时间', atNode, timeMin, timeMax, 's');
          const start = Number.isFinite(at) && time ? time.output(at) : group.outputStart;
          if (animation.d) add('d', animation.dLabel ?? '入场时长', option(opts,animation.d), .001, Math.max(.001,group.outputEnd-start),'s',at);
          if (outNode && !(outNode.type === 'Literal' && outNode.value == null)) add('out','退场时间',outNode,Math.max(start,timeMin),timeMax,'s');
          if (animation.od) add('od','退场时长',option(opts,animation.od),.001,Math.max(.001,group.outputEnd-(time&&Number.isFinite(out)?time.output(out):start)),'s',out);
          const gap = animation.gapArg != null ? anim.arguments[animation.gapArg] : option(opts,animation.gap);
          if (gap) add('gap',animation.gapLabel ?? '错峰延时',gap,animation.gapArg != null ? 0 : .001,Math.max(.001,group.outputEnd-start),'s',at);
          for (const [prop,index] of [['x',construction.xy[0]],['y',construction.xy[1]]]) {
            const override = animation.geometryOptions === false ? null : option(opts,prop);
            const node = !override || override.type === 'Literal' && override.value == null ? ctor.arguments[index] : override;
            add(prop,prop==='x'?'水平位置':'垂直位置',node,-100000,100000,'px');
          }
          if (animation.rotate || animation.rotation != null) add('r','旋转',animation.rotation != null ? anim.arguments[animation.rotation] : option(opts,'r'),-36000,36000,'°');
          if (animation.geometryOptions !== false) add('s','缩放',option(opts,'s'),animation.scaleMin ?? .001,100,'倍');
          for (const [prop,label,index] of construction.dimensions ?? []) add(prop,label,ctor.arguments[index],1,10000,'px');
        }
        if(warp&&['show','slamAt','stampAt','hlAt','popAt'].includes(anim.callee.name))attachTimeShift(object,warp,group);
        else if(warp?.wrapped){object.reason='这个组合的局部时间尚未适配';for(const field of object.fields){field.editable=false;field.reason=object.reason;}}
        const parts=compositeSourceParts({source,owner:object,ctor,anim,rowAlias,group,time:baseTime,fps:plan.fps,values,definitions,saved:stale?undefined:saved,parents:temporal.parents,body,view:partsView});
        objects.push(object,...parts); if (objects.length > 5000) throw new Error('场景源对象过多');
      }
      objects.push(...canvasSourceObjects({source,group,block,blockIndex,definitions,values,time:baseTime,saved,stale,temporal}));
      if(objects.length>5000||objects.reduce((n,o)=>n+o.fields.length,0)>10000)throw new Error('场景源对象或参数过多');
    }
  }
  return objects;
}
export {sourceParameterPatch as numberPatch,sourceParameterMappings as sourceNumberMappings} from './adudir-source-parameters.mjs';
