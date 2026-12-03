// ADuDir: append only audited optional arguments/properties; restoring a default removes only our generated tail.
// Original commas/comments stay in place, including trailing commas. Source text and renderer code are never evaluated.
const keyOf=p=>p.key?.name??p.key?.value;
const literal=value=>JSON.stringify(value);
export function defaultParameterSite({source,call,id,optsIndex,args={},keys={},values,saved}){
 const records=saved?.sites??[],record=records.find(s=>s.id===id),opts=optsIndex==null?null:call.arguments[optsIndex];
 const safeObject=!opts||opts.type==='ObjectExpression'&&opts.properties.every(p=>p.type==='Property'&&!p.computed&&!p.method&&p.kind==='init'&&!['__proto__','prototype','constructor'].includes(keyOf(p)))&&new Set(opts.properties.map(keyOf)).size===opts.properties.length;
 const origin=record??{id,args:call.arguments.length,keys:safeObject&&opts?.type==='ObjectExpression'?opts.properties.map(keyOf):[],opts:optsIndex??null};
 let reason;
 if(!safeObject||call.arguments.some(n=>n.type==='SpreadElement')||call.arguments.length>(optsIndex==null?Math.max(...Object.keys(args).map(Number),call.arguments.length-1)+1:optsIndex+1))reason='默认参数包含动态选项或额外参数，需要核对源码';
 else if(origin.opts!==(optsIndex??null)||origin.args>call.arguments.length||origin.args===0||origin.args>(optsIndex??Math.max(...Object.keys(args).map(Number)))+1||origin.keys.length>(opts?.properties.length??0)||origin.keys.some((key,i)=>key!==keyOf(opts.properties[i])))reason='默认参数的原始结构已变化';
 const originalObject=optsIndex!=null&&origin.args>optsIndex;
 if(!reason&&!originalObject&&origin.keys.length)reason='默认参数的原始选项结构无效';
 const observed=(saved?.fields??[]).filter(f=>f.site===id);
 if(!reason&&observed.some(f=>{
  if(f.slot?.startsWith('arg:')){const index=Number(f.slot.slice(4));return!Number.isInteger(index)||!Object.hasOwn(args,index)||f.missing!==(index>=origin.args);}
  if(f.slot?.startsWith('key:')){const key=f.slot.slice(4);return!Object.hasOwn(keys,key)||f.missing!==!origin.keys.includes(key);}
  return true;
 }))reason='默认参数来源与已保存记录不一致';
 const units=new Map(),site={id,origin,call,optsIndex,opts,source,values,units,reason};
 const location=index=>typeof index==='number'?'arg:'+index:'key:'+index;
 site.bind=index=>{
  const isArg=typeof index==='number',table=isArg?args:keys;
  if(!Object.hasOwn(table,index))return null;
  const defaultValue=table[index];if(!['number','string'].includes(typeof defaultValue)||typeof defaultValue==='number'&&!Number.isFinite(defaultValue))return null;
  const name=location(index);if(units.has(name))return units.get(name);
  const missing=isArg?index>=origin.args:!origin.keys.includes(index),node=isArg?call.arguments[index]:opts?.properties?.find(p=>keyOf(p)===index)?.value;
  const insertion=call.arguments.at(-1)?.end??call.end-1;
  const unit={name,index,isArg,missing,defaultValue,node:node??{type:'Literal',value:defaultValue,start:insertion,end:insertion},virtual:!node,fields:[],site};
  if(missing)unit.original={original:literal(defaultValue),originalValue:defaultValue};
  units.set(name,unit);return unit;
 };
 site.attach=(unit,field)=>{field.defaultBinding=unit;unit.fields.push(field);};
 // Generated tails may contain only known literal slots. Keep a bad origin record to prevent silent re-adoption.
 if(!reason){
  for(let i=origin.args;i<call.arguments.length;i++)if(i!==optsIndex&&!Object.hasOwn(args,i))site.reason='新增参数不属于已识别的默认值';
  const generated=(opts?.properties??[]).slice(originalObject?origin.keys.length:0);
  if(generated.some(p=>!Object.hasOwn(keys,keyOf(p))))site.reason='新增选项不属于已识别的默认值';
  if(optsIndex!=null&&origin.args<=optsIndex)for(let i=origin.args;i<optsIndex;i++)if(!Object.hasOwn(args,i))site.reason='缺少可确认的参数默认值，无法添加后续选项';
 }
 return site;
}
export function sourceDefaultMappings(objects,saved){
 const sites=new Map((saved?.sites??[]).map(s=>[s.id,s]));for(const o of objects)if(o.defaultSite)sites.set(o.defaultSite.id,o.defaultSite.origin);return[...sites.values()];
}
/** Coalesce generated tails after RGB/alpha merging, keeping original properties as independent AST patches. */
export function materializeDefaultPatches(patches){
 const out=[],groups=new Map();
 for(const p of patches){if(!p.defaultBinding?.missing){out.push(p);continue;}const site=p.defaultBinding.site;let group=groups.get(site.id);if(!group){group={site,changes:new Map()};groups.set(site.id,group);}group.changes.set(p.defaultBinding.name,p);}
 for(const{site,changes}of groups.values()){
  const{call,opts,optsIndex,origin,units,source}=site;
  if(site.reason)throw new Error(site.reason);
  const selected=unit=>{
   const changed=changes.get(unit.name);if(changed)return changed;
   const field=unit.fields[0];if(field?.editable)return field.encode(field.value);
   const raw=typeof unit.defaultValue==='number'?site.values.number(unit.node):site.values.text(unit.node);
   return{text:unit.virtual?literal(unit.defaultValue):source.slice(unit.node.start,unit.node.end),isDefault:unit.virtual||raw===unit.defaultValue};
  };
  const generatedKeys=(opts?.properties??[]).slice(origin.args>(optsIndex??Infinity)?origin.keys.length:0).map(keyOf);
  for(const unit of units.values())if(!unit.isArg&&unit.missing&&changes.has(unit.name)&&!generatedKeys.includes(unit.index))generatedKeys.push(unit.index);
  const props=generatedKeys.flatMap(key=>{const unit=units.get('key:'+key);if(!unit)throw new Error('新增选项无法确认');const value=selected(unit);return value.isDefault?[]:[literal(key)+':'+value.text];});
  if(optsIndex!=null&&origin.args>optsIndex){
   const at=origin.keys.length?opts.properties[origin.keys.length-1].end:opts.start+1,end=opts.properties.length>origin.keys.length?opts.properties.at(-1).end:at;
   if([...changes.values()].some(p=>!p.defaultBinding.isArg))out.push({start:at,end,text:(origin.keys.length&&props.length?',':'')+props.join(',')});
  }else{
   const entries=new Map();
   for(const unit of units.values())if(unit.isArg&&unit.missing){const value=selected(unit);if(!value.isDefault)entries.set(unit.index,value.text);}
   if(props.length)entries.set(optsIndex,'{'+props.join(',')+'}');
   const last=Math.max(origin.args-1,...entries.keys()),tail=[];
   for(let i=origin.args;i<=last;i++){
    if(entries.has(i))tail.push(entries.get(i));
    else{const unit=units.get('arg:'+i);if(!unit)throw new Error('无法确认补充参数的默认值');tail.push(literal(unit.defaultValue));}
   }
   const at=call.arguments[origin.args-1].end,end=call.arguments.length>origin.args?call.arguments.at(-1).end:at;
   out.push({start:at,end,text:tail.length?','+tail.join(','):''});
  }
 }
 return out;
}
