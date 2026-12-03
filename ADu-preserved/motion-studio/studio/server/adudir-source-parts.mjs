// ADuDir: audited composite children retain real DOM identity and the original helper's animation.
// The engine alone generates and verifies wrappers. Renderer input contains only semantic field ids/numbers.
import {parseExpressionAt} from 'acorn';
import {parseFragment} from 'parse5';
import {createHash} from 'node:crypto';
import {sourceNodes} from './adudir-source-ast.mjs';
import {SOURCE_CLOCK_KERNEL} from './adudir-source-time-shift.mjs';
import {PART_TIME_RUNTIME} from './adudir-source-part-runtime.mjs';
import {sourceClockAt} from '../../src/adudir-source-clock.mjs';
const round=n=>Math.round(n*1e9)/1e9,hash=s=>createHash('sha256').update(s).digest('hex');
const LEGACY_DEFAULT=[0,0,0,1,0,1],DEFAULT=[...LEGACY_DEFAULT,0,0],PROPS=['in','x','y','s','r','o','out','shift'];
const HTML_HELPERS={pill:'ab85d445730e1adc19acc9440fb0ba200873c1d1d39b483338edd993b1f8cbb5',toolPill:'1dbefef55b85cea37a9903da3f501ebb2f820ca9970f525c3c12bafbf8c58c9a'};
const sameLayout=(a,b)=>a.bounds.length===b.bounds.length&&a.bounds.every((n,i)=>n===b.bounds[i])&&a.starts.length===b.starts.length&&a.starts.every((row,i)=>row[0]===b.starts[i][0]&&row[1]===b.starts[i][1]);
const RUNTIME=`function __adudirPartsV1(target,t,points,kind,configs,count,draw){if(kind==='row'?target.length!==count:target.firstElementChild?.children.length!==count)return;for(const[key,delta,x,y,s,r,o]of configs){const n=kind==='row'?target[Number(key)]:target.querySelector(key==='lead'?'.l1':key==='next'?'.l2':':scope > div > div:first-child');if(!n)continue;const mark=globalThis.Symbol.for('adudir.part-style/1');if(!globalThis.Object.prototype.hasOwnProperty.call(n,mark))globalThis.Object.defineProperty(n,mark,{value:{transform:n.style.transform,opacity:n.style.opacity}});if(key!=='kick'){const local=(${SOURCE_CLOCK_KERNEL})(t,delta,points);if(kind==='row'){const one=[];one.length=Number(key)+1;one[Number(key)]=n;draw(one,local)}else{const fake={_x:target._x,_y:target._y,_ax:target._ax,_ay:target._ay,style:{},querySelector:q=>q===(key==='lead'?'.l1':'.l2')?n:{style:{}}};draw(fake,local)}}const transform=key==='kick'?n[mark].transform:n.style.transform,opacity=key==='kick'?n[mark].opacity:n.style.opacity;n.style.transform=(x||y||s!==1||r?'translate('+x+'px,'+y+'px) rotate('+r+'deg) scale('+s+') ':'')+transform;n.style.opacity=String(Number(opacity||1)*o)}}`;
function copiedCall(text){
  const call=parseExpressionAt(text,0,{ecmaVersion:'latest'});
  if(call.type!=='CallExpression'||call.arguments[0]?.type!=='Identifier'||call.arguments[1]?.type!=='Identifier'||call.end!==text.length)throw new Error('组合动作调用无法核对');
  const a=call.arguments[0],b=call.arguments[1];
  return text.slice(0,a.start)+'__adudirTarget'+text.slice(a.end,b.start)+'__adudirTime'+text.slice(b.end);
}
function render(text,target,time,points,kind,configs,count=configs.length,layout,format){
  format??=configs.some(row=>row[7]!==0||row[8]!==0||row[0]==='kick'&&row[1]!==0)?2:1;
  const defaults=format===1?LEGACY_DEFAULT:DEFAULT;
  configs=configs.map(row=>row.slice(0,defaults.length+1)).filter(row=>row.slice(1).some((n,i)=>n!==defaults[i]));
  if(!configs.length)return{text,innerOffset:0};
  const prefix='(()=>{const __adudirOriginalV1=',runtime=format===1?RUNTIME:PART_TIME_RUNTIME;
  const suffix=`;(${runtime})(${target},${time},${JSON.stringify(points)},${JSON.stringify(kind)},${JSON.stringify(configs)},${count},${format===2?JSON.stringify(layout)+',':''}(__adudirTarget,__adudirTime)=>${copiedCall(text)});return __adudirOriginalV1;})()`;
  return{text:prefix+text+suffix,innerOffset:prefix.length};
}
function candidate(node,source){
  if(node?.type!=='CallExpression'||node.arguments.length||node.callee.type!=='ArrowFunctionExpression'||node.callee.params.length||node.callee.body.type!=='BlockStatement')return null;
  const body=node.callee.body.body,decl=body[0]?.declarations?.[0],call=decl?.init,apply=body[1]?.expression;
  if(body.length!==3||decl?.id.name!=='__adudirOriginalV1'||call?.type!=='CallExpression'||!['__adudirPartsV1','__adudirPartsV2'].includes(apply?.callee?.id?.name)||body[2]?.argument?.name!=='__adudirOriginalV1')return null;
  const args=apply.arguments,format=apply.callee.id.name==='__adudirPartsV2'?2:1;if(args.length!==(format===2?8:7)||args[0]?.type!=='Identifier'||args[1]?.type!=='Identifier')return null;
  try{
    const points=JSON.parse(source.slice(args[2].start,args[2].end)),kind=JSON.parse(source.slice(args[3].start,args[3].end)),configs=JSON.parse(source.slice(args[4].start,args[4].end)),count=JSON.parse(source.slice(args[5].start,args[5].end));
    if(!Number.isInteger(count)||count<1||count>100||!['title','row'].includes(kind)||!Array.isArray(points)||points.length>10000||!Array.isArray(configs)||configs.length>100)return null;
    if(points.length<2||points.some((p,i)=>!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite)||i>0&&(p[0]<=points[i-1][0]||p[1]<=points[i-1][1])))return null;
    if(configs.some(row=>!Array.isArray(row)||row.length!==(format===2?9:7)||typeof row[0]!=='string'||!row.slice(1).every(Number.isFinite))||new Set(configs.map(r=>r[0])).size!==configs.length)return null;
    const layout=format===2?JSON.parse(source.slice(args[6].start,args[6].end)):undefined;
    if(format===2&&(!Array.isArray(layout?.bounds)||layout.bounds.length!==2||!layout.bounds.every(Number.isFinite)||layout.bounds[1]<=layout.bounds[0]||!Array.isArray(layout.starts)||layout.starts.length!==count||layout.starts.some(row=>!Array.isArray(row)||row.length!==2||typeof row[0]!=='string'||!Number.isFinite(row[1]))))return null;
    const value={node,call,target:args[0].name,time:args[1].name,points,kind,configs,count,layout,format};
    return render(source.slice(call.start,call.end),value.target,value.time,points,kind,configs,count,layout,format).text===source.slice(node.start,node.end)?value:null;
  }catch{return null;}
}
export function sourcePartsView(program,source){
  const wrappers=sourceNodes(program).map(node=>candidate(node,source)).filter(Boolean).sort((a,b)=>a.node.start-b.node.start);
  const authored=nodes=>nodes.filter(node=>{
    let lo=0,hi=wrappers.length-1,found=-1;while(lo<=hi){const mid=(lo+hi)>>1;if(wrappers[mid].node.start<=node.start){found=mid;lo=mid+1}else hi=mid-1;}
    if(found<0)return true;const row=wrappers[found];return node.end>row.node.end||node.start>=row.call.start&&node.end<=row.call.end;
  });
  return{authored,find:call=>wrappers.find(row=>row.call===call)};
}
const elements=n=>(n?.childNodes??[]).filter(n=>n.tagName),textOf=n=>n?.nodeName==='#text'?n.value:(n?.childNodes??[]).map(textOf).join('');
function fragment(html){
  if(typeof html!=='string'||html.length>200000)return null;
  const errors=[],tree=parseFragment(html,{onParseError:e=>errors.push(e),sourceCodeLocationInfo:true});
  const stack=[[tree,0]];let count=0;while(stack.length){const[node,depth]=stack.pop();if(++count>20000||depth>128)return null;for(const child of node.childNodes??[])stack.push([child,depth+1]);}
  if(errors.length)return null;return tree;
}
/** Resolve shape only for fixed literals and two byte-audited one-span helpers; never call authored functions. */
function rowMarkup(node,source,values,definitions){
  const literal=values.text(node);if(literal!=null)return{html:literal,ranges:[]};
  if(node?.type!=='TemplateLiteral'||node.expressions.length>100)return null;
  let html=node.quasis[0].value.cooked;const ranges=[];
  for(let i=0;i<node.expressions.length;i++){
    const expr=node.expressions[i],label=values.text(expr.arguments?.[0]),name=expr.callee?.name,defs=definitions.filter(d=>d.name===name),def=defs[0];
    const valid=fn=>{const ds=definitions.filter(d=>d.name===fn);return ds.length===1&&!ds[0].binding?.unsafe&&hash(source.slice(ds[0].ast.start,ds[0].ast.end))===HTML_HELPERS[fn];};
    if(expr.type!=='CallExpression'||!Object.hasOwn(HTML_HELPERS,name??'')||defs.length!==1||def.binding!==values.binding(expr.callee)||!valid(name)||name==='toolPill'&&!valid('pill')||label==null)return null;
    const opts=expr.arguments[1];if(expr.arguments.length>2||opts&&(opts.type!=='ObjectExpression'||opts.properties.some(p=>p.type!=='Property'||p.computed||p.method||p.kind!=='init'||values.text(p.value)==null&&!Number.isFinite(values.number(p.value))||/["<>]/.test(values.text(p.value)??''))))return null;
    const shape=fragment('<span>'+label+'</span>'),top=elements(shape);if(top.length!==1||top[0].tagName!=='span')return null;
    const at=html.length;html+='<span>'+label+'</span>';ranges.push({at,end:html.length,source:expr.arguments[0]});html+=node.quasis[i+1].value.cooked;
  }
  return{html,ranges};
}
export function compositeSourceParts({source,owner,ctor,anim,rowAlias,group,time,fps,values,definitions,saved,parents,body,view}){
  if(!['title2At','rowPop'].includes(anim?.callee.name)||!time)return[];
  const kind=anim.callee.name==='title2At'?'title':'row',wrapped=view.find(anim),container=wrapped?.node??anim,parent=parents.get(container);
  let reason=owner.reason;
  if(!(parent?.type==='ExpressionStatement'&&parents.get(parent)===body?.body))reason??='这个组合动作受条件或共享结果控制，需要专用适配';
  if(wrapped&&(wrapped.kind!==kind||wrapped.target!==anim.arguments[0].name||wrapped.time!==anim.arguments[1].name||JSON.stringify(wrapped.points)!==JSON.stringify(time.points)))reason??='组合部件封装或时钟已变化，请核对源码';
  const option=(n,key)=>n?.type==='ObjectExpression'?n.properties.find(p=>!p.computed&&(p.key.name??p.key.value)===key)?.value:null;
  let specs=[],at=values.number(anim.arguments[2]),gap;
  if(kind==='title'){
    gap=values.number(option(anim.arguments[4],'gap'))||.18;
    const a=values.text(ctor.arguments[1]),b=values.text(ctor.arguments[2]),kickNode=option(ctor.arguments[5],'kick'),kick=kickNode?values.text(kickNode):'';
    if(a==null||b==null||kickNode&&kick==null)return[];
    const tree=fragment(`<div>${kick?'<div>'+kick+'</div>':''}<div class="l1">${a}</div><div class="l2">${b}</div></div>`),root=elements(tree);
    if(root.length!==1||elements(root[0]).length!==(kick?3:2))return[];
    const nodes=[tree];let lead=0,next=0;while(nodes.length){const n=nodes.pop(),cls=n.attrs?.find(a=>a.name==='class')?.value.split(/\s+/)??[];lead+=cls.includes('l1')?1:0;next+=cls.includes('l2')?1:0;nodes.push(...(n.childNodes??[]));}if(lead!==1||next!==1)return[];
    specs=[{key:'lead',label:'首行',selector:':scope > div > .l1',at,range:ctor.arguments[1]},{key:'next',label:'次行',selector:':scope > div > .l2',at:at+gap,range:ctor.arguments[2]}];
    if(kick)specs.unshift({key:'kick',label:'章节标注',selector:':scope > div > div:first-child',at:group.sourceStart,range:kickNode,static:true});
  }else{
    gap=anim.arguments[3]?values.number(anim.arguments[3]):.12;const markup=rowMarkup(ctor.arguments[1],source,values,definitions),tree=fragment(markup?.html),roots=elements(tree);
    if(roots.length!==1||roots[0].tagName!=='div')return[];
    const children=elements(roots[0]);if(!children.length||children.length>100)return[];
    specs=children.map((child,i)=>({key:String(i),label:'标签 '+(i+1)+' · '+textOf(child).trim().replace(/\s+/g,' ').slice(0,30),selector:':scope > div > :nth-child('+(i+1)+')',at:at+i*gap,
      range:markup.ranges.find(row=>row.at===child.sourceCodeLocation?.startOffset&&row.end===child.sourceCodeLocation?.endOffset)?.source}));
  }
  if(!Number.isFinite(at)||!Number.isFinite(gap))return[];
  if(wrapped&&(wrapped.count!==specs.length||wrapped.configs.some(row=>!specs.some(spec=>spec.key===row[0]))))reason??='组合部件数量或身份已变化，请核对源码';
  const fieldId=(spec,prop)=>JSON.stringify([...JSON.parse(owner.id),'part',spec.key,prop]);
  const originName=(spec,prop)=>'part/'+(['out','shift'].includes(prop)||spec.static&&prop==='in'?2:1)+':'+prop;
  for(const spec of specs)for(const[prop,i]of PROPS.map((p,i)=>[p,i])){
    const record=saved?.fields?.find(f=>f.id===fieldId(spec,prop)),required=wrapped&&(wrapped.format===2||i<6&&!(spec.static&&prop==='in'));
    if(record&&(record.kind!=='part'||record.expression!==originName(spec,prop)||record.value!==DEFAULT[i])||required&&!record)reason??='组合部件缺少有效的参数来源';
  }
  const configs=specs.map(spec=>{const row=wrapped?.configs.find(row=>row[0]===spec.key);return[spec.key,...DEFAULT.map((n,i)=>row?.[i+1]??n)]});
  if(wrapped?.format===1&&specs.some((spec,i)=>spec.static&&configs[i][1]!==0))reason??='旧版标注时间封装无效，请核对源码';
  const parentField=prop=>owner.fields.find(f=>f.prop===prop),none=new Map();
  const plannedStart=(spec,targets)=>{
    if(spec.static)return group.outputStart;
    const entrance=targets.has(parentField('in')?.id)?time.source(targets.get(parentField('in').id)):at;
    const spacing=targets.has(parentField('gap')?.id)?time.source(time.output(entrance)+targets.get(parentField('gap').id))-entrance:gap;
    return time.output(entrance+(kind==='row'?Number(spec.key):spec.key==='next'?1:0)*spacing);
  };
  const plannedEnd=targets=>{
    if(kind==='row')return group.outputEnd;
    const out=targets.has(parentField('out')?.id)?time.source(targets.get(parentField('out').id)):values.number(anim.arguments[3]);
    return Number.isFinite(out)?Math.min(group.outputEnd,time.output(out+.3)):group.outputEnd;
  };
  const layoutFor=targets=>({bounds:[group.outputStart,plannedEnd(targets)],starts:specs.map(spec=>[spec.key,plannedStart(spec,targets)])});
  if(wrapped?.format===2&&!sameLayout(wrapped.layout,layoutFor(none)))reason??='组合部件的原始显示范围或入场已变化，请核对源码';
  const stateFor=(index,targets)=>{
    const spec=specs[index],config=configs[index],move=targets.get(fieldId(spec,'shift'))??config[8],base=plannedStart(spec,targets),end=plannedEnd(targets);
    const start=targets.has(fieldId(spec,'in'))?targets.get(fieldId(spec,'in'))-move:base+config[1];
    const finish=targets.has(fieldId(spec,'out'))?targets.get(fieldId(spec,'out'))-move:end+config[7];
    return{move,base,end,start,finish,inside:round(start+move),outside:round(finish+move)};
  };
  const frame=1/fps;
  const limits=(index,prop,targets)=>{
    const v=stateFor(index,targets),lower=Math.max(group.outputStart,group.outputStart+v.move),upper=Math.min(v.end,v.end+v.move);
    if(prop==='in')return{min:lower,max:Math.min(upper,v.outside-frame)};
    if(prop==='out')return{min:Math.max(lower,v.inside+frame),max:upper};
    if(prop==='shift')return{min:round(group.outputStart-v.start),max:round(v.end-v.finish)};
    return{min:prop==='s'?.001:prop==='o'?0:prop==='r'?-36000:-100000,max:prop==='s'?100:prop==='o'?100:prop==='r'?36000:100000};
  };
  const desiredFor=targets=>configs.map((row,j)=>{
    const v=stateFor(j,targets),spec=specs[j];return row.map((n,k)=>{
      if(k===0)return n;const prop=PROPS[k-1],id=fieldId(spec,prop);
      return round(prop==='in'?v.start-v.base:prop==='out'?v.finish-v.end:prop==='shift'?v.move:targets.has(id)?prop==='o'?targets.get(id)/100:targets.get(id):n);
    });
  });
  const buildFor=targets=>(_,text=source.slice(anim.start,anim.end))=>render(text,anim.arguments[0].name,anim.arguments[1].name,time.points,kind,desiredFor(targets),specs.length,layoutFor(targets));
  const parts=specs.map((spec,index)=>{
    const config=configs[index],v=stateFor(index,none),id=JSON.stringify([...JSON.parse(owner.id),'part',spec.key]);
    const part={id,parent:owner.id,scene:group.id,label:spec.label,role:'组合部件',timing:'independent',start:v.inside,end:v.outside,
      note:'显示范围和位置独立；组合的淡出与其它效果仍作用于部件。',fields:[],reason,nodeIdentity:false,ctorStart:-1,ctorEnd:-1,textRanges:spec.range?[spec.range]:[]};
    for(const[prop,i]of PROPS.map((p,i)=>[p,i])){
      const range=limits(index,prop,none),displayed=prop==='in'?v.inside:prop==='out'?v.outside:prop==='shift'?v.move:prop==='o'?round(config[i+1]*100):config[i+1],origin=DEFAULT[i];
      const defaultValue=prop==='in'?round(v.base+v.move):prop==='out'?round(v.end+v.move):prop==='o'?100:origin;
      const editable=!reason&&Number.isFinite(displayed)&&range.min<=range.max&&(['in','out'].includes(prop)||displayed>=range.min-1e-7&&displayed<=range.max+1e-7);
      const field={id:fieldId(spec,prop),prop,label:{in:'入场时间',out:'显示结束',shift:'整体时间偏移',x:'水平偏移',y:'垂直偏移',s:'缩放',r:'旋转',o:'不透明度'}[prop],kind:'number',value:displayed,...range,unit:['in','out','shift'].includes(prop)?'s':['x','y'].includes(prop)?'px':prop==='r'?'°':prop==='s'?'倍':'%',
        ...(defaultValue>=range.min-1e-7&&defaultValue<=range.max+1e-7?{defaultValue}:{}),defaulted:config[i+1]===origin,editable,
        start:container.start,end:container.end,original:originName(spec,prop),originalValue:origin,originKind:'part',partWrap:owner.id,range:targets=>limits(index,prop,targets)};
      if(!field.editable)field.reason=reason??'该部件位于组合可显示范围外';
      if(['in','out'].includes(prop))field.targetValue=targets=>stateFor(index,targets)[prop==='in'?'inside':'outside'];
      field.encode=(value,targets=new Map([[field.id,value]]))=>{
        const desired=desiredFor(targets),build=buildFor(targets);
        return{text:build().text,isDefault:desired[index][i+1]===origin,timeWrap:{call:anim,build},partWrap:owner.id};
      };
      part.fields.push(field);
    }
    if(!reason&&v.inside>=group.outputStart-1e-7&&v.outside<=v.end+1e-7&&v.outside-v.inside>=frame-1e-7&&part.fields.every(f=>!['in','out','shift'].includes(f.prop)||f.editable))part.motionTime={v:1,points:time.points,start:sourceClockAt(time.points,v.start,1),exit:sourceClockAt(time.points,v.finish,1),tail:0,end:'out',shift:true,
      local:{field:fieldId(spec,'shift'),offset:v.move,range:[round(v.start),round(v.finish)],parent:[group.outputStart,v.end]}};
    return part;
  });
  owner.identityParts=parts.map((part,i)=>({id:part.id,selector:specs[i].selector}));
  if(wrapped&&!reason)owner.partsContainer={start:container.start,end:container.end,call:anim,build:buildFor(none),buildFor};
  if(reason&&wrapped){owner.reason=reason;for(const field of owner.fields){field.editable=false;field.reason=reason;}}
  return parts;
}
/** Parent edits must rebuild the copied helper call too, even when no child field changes in this batch. */
export function preserveSourcePartCalls(objects,patches,targets=new Map()){
  const out=[...patches];
  for(const owner of objects){const p=owner.partsContainer;if(!p||out.some(row=>row.partWrap===owner.id))continue;
    if(out.some(row=>row.start>=p.call.start&&row.end<=p.call.end))out.push({start:p.start,end:p.end,text:'',timeWrap:{call:p.call,build:p.buildFor?.(targets)??p.build},partWrap:owner.id});
  }
  return out;
}
