// ADuDir: source-derived Canvas groups, not a second renderer. Unknown/dynamic code stays read-only.
import {createHash} from 'node:crypto';
import {sourceNodes} from './adudir-source-ast.mjs';
import {numericParameter,colorParameters,parseSourceColor,roundSourceNumber} from './adudir-source-parameters.mjs';
import {canvasHelperHashes,canvasContracts,canvasMethods,canvasBurstVariants,canvasDefaults} from './adudir-canvas-contracts.mjs';
import {defaultParameterSite} from './adudir-source-defaults.mjs';
import {objectTimeShift,attachTimeShift,shiftedSourceClock} from './adudir-source-time-shift.mjs';
const hash=s=>createHash('sha256').update(s).digest('hex');
function options(node){
 if(!node)return new Map();
 if(node.type!=='ObjectExpression'||node.properties.some(p=>p.type!=='Property'||p.computed||p.method||p.kind!=='init'))return null;
 const entries=node.properties.map(p=>[p.key.name??p.key.value,p.value]);return new Set(entries.map(p=>p[0])).size===entries.length?new Map(entries):null;
}
export function canvasSourceObjects({source,group,block,blockIndex,definitions,values,time:baseTime,saved,stale,temporal}){
 const all=temporal.authored(sourceNodes(block)),objects=[],ordinals=new Map();
 const sceneDecl=block.body.flatMap(n=>n.type==='VariableDeclaration'?n.declarations:[]).find(d=>d.id.name==='sc'),sceneBinding=sceneDecl&&values.binding(sceneDecl.id);
 const assignments=all.filter(n=>n.type==='AssignmentExpression'&&n.operator==='='&&n.left.type==='MemberExpression'&&!n.left.computed&&values.binding(n.left.object)===sceneBinding&&['bg','fg'].includes(n.left.property.name));
 for(const assign of assignments){
  const plane=assign.left.property.name,fn=assign.right;
  if(fn.type!=='ArrowFunctionExpression'||fn.params[0]?.type!=='Identifier')continue;
  const ctx=values.binding(fn.params[0]),ticks=temporal.authored(sourceNodes(fn.body)),sameCtx=n=>n?.type==='Identifier'&&values.binding(n)===ctx;
  const stateProperties=['fillStyle','strokeStyle','globalAlpha','globalCompositeOperation','lineWidth','lineCap','lineJoin','shadowColor','shadowBlur','shadowOffsetX','shadowOffsetY','font','textAlign','textBaseline','filter'];
  const contextChanged=ticks.some(n=>['AssignmentExpression','UpdateExpression'].includes(n.type)&&(sameCtx(n.left??n.argument)||n.left?.type==='MemberExpression'&&sameCtx(n.left.object)&&!stateProperties.includes(n.left.computed?values.text(n.left.property):n.left.property.name)));
  const repeated=assignments.filter(a=>a.left.property.name===plane&&values.binding(a.left.object)===values.binding(assign.left.object)).length!==1;
  for(const call of ticks.filter(n=>n.type==='CallExpression').sort((a,b)=>a.start-b.start)){
   const named=call.callee.type==='Identifier'&&Object.hasOwn(canvasContracts,call.callee.name)&&sameCtx(call.arguments[0]);
   const method=call.callee.type==='MemberExpression'&&!call.callee.computed&&sameCtx(call.callee.object)&&Object.hasOwn(canvasMethods,call.callee.property.name);
   if(!named&&!method)continue;
   const family=named?call.callee.name:call.callee.property.name,contract=named?canvasContracts[family]:canvasMethods[family];
   const matches=definitions.filter(d=>d.name===family),definition=matches.length===1?matches[0]:null;
   const digest=definition&&hash(source.slice(definition.ast.start,definition.ast.end));
   const verified=!named||definition?.binding===values.binding(call.callee)&&!definition.binding.unsafe&&canvasHelperHashes[family].includes(digest);
   const opts=options(call.arguments[contract.opts]),ordinalKey=plane+':'+family,ordinal=ordinals.get(ordinalKey)??0;ordinals.set(ordinalKey,ordinal+1);
   const id=JSON.stringify([group.id,'canvas',blockIndex,plane,family,ordinal]),fieldId=prop=>JSON.stringify([...JSON.parse(id),prop]);
   const warp=baseTime&&contract.at!=null&&fn.params[1]?.type==='Identifier'?objectTimeShift({source,call,timeName:fn.params[1].name,points:baseTime.points,kind:'canvas',parents:temporal.parents,saved:stale?undefined:saved,id,body:fn,values,input:fn.params[1]}):null;
   const offset=warp?.wrapped&&!warp.reason?warp.offset:0,time=baseTime&&shiftedSourceClock(baseTime,offset);
   const reason=stale?'源代码已变化，请重新核对画布映射':!verified?'画布辅助函数已变化或被重名覆盖':contextChanged||repeated?'画布回调存在额外替换，需要核对源码':!opts?'画布选项含动态展开或重复属性':warp?.wrapped&&warp.reason?warp.reason:undefined;
   const defaults=verified?canvasDefaults(family,digest,values,definition?.ast):null,site=defaults?defaultParameterSite({source,call,id:JSON.stringify([...JSON.parse(id),'defaults']),optsIndex:contract.opts,...defaults,values,saved:stale?undefined:saved}):null;
   if(site)for(const index of Object.keys(defaults.args??{}))site.bind(Number(index));
   const at=contract.at==null?NaN:values.number(call.arguments[contract.at]),lifeBinding=site?.bind('life'),lifeNode=lifeBinding?.node??opts?.get('life'),life=lifeNode?values.number(lifeNode):(contract.life??canvasBurstVariants[digest]?.life);
   const timed=Number.isFinite(at)&&Number.isFinite(life)&&life>0&&time&&fn.params[1]?.type==='Identifier'&&(values.binding(call.arguments[1])===values.binding(fn.params[1])||warp?.wrapped&&!warp.reason);
   const object={id,scene:group.id,name:family,role:'画布·'+contract.label,label:'画布·'+contract.label,
    timing:timed?'independent':'inherited',start:timed?Math.max(group.outputStart,baseTime.output(at)):group.outputStart,end:timed?Math.min(group.outputEnd,baseTime.output(at+life)):group.outputEnd,
    defaultSite:site,note:(plane==='bg'?'背景画布':'前景画布')+'；参数直接作用于原绘制函数。'+(timed?'粒子组保留原有生成与消失规则。':'时间随场景；动态轨迹单独说明。'),fields:[],reason,ctorStart:call.start,ctorEnd:call.end};
   if(timed)object.motionTime={v:1,points:time.points,start:at,exit:at+life,tail:0,end:'life',shift:true};
   const add=(prop,label,node,min,max,unit='',extra={},index)=>{const binding=site?.bind(index),field=numericParameter({source,node:binding?.node??node,values,saved,id:fieldId(prop),prop,label,min,max,unit,reason:reason||site?.reason,original:binding?.original,...extra});
    if(field){if(binding){site.attach(binding,field);const value=extra.display?extra.display(binding.defaultValue):binding.defaultValue;if(Number.isFinite(value)){field.defaultValue=roundSourceNumber(value);field.defaulted=binding.missing&&typeof field.value==='number'&&Math.abs(field.value-value)<1e-7;}}object.fields.push(field);}};
   const color=(prop,label,node,format,index)=>{const binding=site?.bind(index),list=colorParameters({source,node:binding?.node??node,values,saved,id:fieldId(prop),prop,label,reason:reason||site?.reason,format,original:binding?.original,patchKey:binding?site.id+':'+binding.name:undefined});
    for(const field of list)if(binding){site.attach(binding,field);const value=parseSourceColor(binding.defaultValue,format);if(value){field.defaultValue=field.kind==='color'?value.hex:roundSourceNumber(value.alpha*100);field.defaulted=binding.missing&&field.value===field.defaultValue;}}object.fields.push(...list);};
   for(const[prop,label,index,min,max,unit,integer]of contract.numbers??[]){
    if(family==='burst'&&!['x','y','count',...(canvasBurstVariants[digest]?.format==='css'?['radius','length','width']:['speed','gravity'])].includes(prop))continue;
    const node=typeof index==='number'?call.arguments[index]:opts?.get(index),angle=family==='arcRing'&&['from','to'].includes(prop);
    add(prop,label,node,min,max,unit,{integer,excludeZero:contract.nonzero?.includes(index),...(angle?{display:n=>n*180/Math.PI,write:n=>n*Math.PI/180}:{})},index);
   }
   for(const[prop,label,index,format]of contract.colors??[])color(prop,label,typeof index==='number'?call.arguments[index]:opts?.get(index),format==='variant'?canvasBurstVariants[digest]?.format:format,index);
   for(const[prop,label,index]of contract.arrays??[]){const node=call.arguments[index];if(node?.type==='ArrayExpression'&&node.elements.length<=100)node.elements.forEach((point,i)=>add(prop+'.'+i,label+' '+(i+1),point,-100000,100000,'px'));}
   const palette=opts?.get(contract.palette);if(palette?.type==='ArrayExpression'&&palette.elements.length<=100)palette.elements.forEach((node,i)=>color('palette.'+i,'粒子颜色 '+(i+1),node,'css'));
   if(contract.at!=null){
    const targetClock=targets=>baseTime&&shiftedSourceClock(baseTime,targets?.get(warp?.id)??offset);
    add('in','开始时间',call.arguments[contract.at],Math.max(group.outputStart,group.outputStart+offset),Math.min(group.outputEnd,group.outputEnd+offset),'s',time?{display:time.output,write:(n,targets)=>targetClock(targets).source(n),
      // ADuDir: a batch undo restores its final offset and entrance together.
      range:targets=>{const shift=targets.get(warp?.id)??offset;return{min:Math.max(group.outputStart,group.outputStart+shift),max:Math.min(group.outputEnd,group.outputEnd+shift)};}}:{reason:reason||'场景时间映射含保持或倒放'});
    add('life','持续时长',lifeNode,.001,group.outputEnd-group.outputStart,'s',time&&Number.isFinite(at)?{display:n=>time.output(at+n)-time.output(at),write:(n,targets)=>{const clock=targetClock(targets),start=clock.source(targets?.get(fieldId('in'))??clock.output(at));return clock.source(clock.output(start)+n)-start;}}:{reason:reason||'粒子起点或时间映射是动态表达式'},'life');
   }
   if(contract.gradient){
    const decl=ticks.find(n=>n.type==='VariableDeclarator'&&n.init===call&&n.id.type==='Identifier'),binding=decl&&values.binding(decl.id);
    if(binding&&binding.kind==='const'&&!binding.unsafe){
     const stops=ticks.filter(n=>n.type==='CallExpression'&&n.callee.type==='MemberExpression'&&!n.callee.computed&&n.callee.property.name==='addColorStop'&&values.binding(n.callee.object)===binding).sort((a,b)=>a.start-b.start);
     for(const[stopIndex,stop]of stops.entries()){
      add('stop.'+stopIndex+'.at','色标位置 '+(stopIndex+1),stop.arguments[0],0,1);
      const node=stop.arguments[1];
      if(node?.type==='TemplateLiteral'&&node.expressions.length===2&&node.quasis[0].value.cooked==='rgba('&&node.quasis[1].value.cooked===','&&node.quasis[2].value.cooked===')')color('stop.'+stopIndex+'.color','色标颜色 '+(stopIndex+1),node.expressions[0],'triple');
      else color('stop.'+stopIndex+'.color','色标颜色 '+(stopIndex+1),node,'css');
     }
    }
   }
   if(warp)attachTimeShift(object,warp,group);
   objects.push(object);
  }
 }
 return objects;
}
