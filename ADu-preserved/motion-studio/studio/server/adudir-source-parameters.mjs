// ADuDir: bounded semantic parameter patches. Code and paths never come from renderer input.
export const roundSourceNumber=n=>Math.round(n*1e9)/1e9;
export function parameterMetadata(plan,digest){
 const saved=plan.adudirSourceParameters??plan.adudirSourceNumbers;
 if(!saved)return{saved,stale:false};
 const fields=saved.fields,sites=saved.sites;
 const invalidFields=!Array.isArray(fields)||fields.length>10000||fields.some(f=>!f||typeof f.id!=='string'||!f.id||f.id.length>500)||new Set(fields?.map?.(f=>f?.id)).size!==fields?.length;
 const invalidSites=sites!=null&&(!Array.isArray(sites)||sites.length>5000||new Set(sites.map(s=>s?.id)).size!==sites.length||sites.some(s=>!s||typeof s.id!=='string'||s.id.length>500||!Number.isInteger(s.args)||s.args<1||s.args>32||!Array.isArray(s.keys)||s.keys.length>100||new Set(s.keys).size!==s.keys.length||s.keys.some(k=>typeof k!=='string')||s.opts!==null&&(!Number.isInteger(s.opts)||s.opts<0||s.opts>32)));
 const missingSites=saved.schema==='adudir.source-parameters/2'&&!Array.isArray(sites);
 const invalidReferences=!invalidFields&&Array.isArray(sites)&&fields.some(f=>f.site!=null&&(typeof f.site!=='string'||!sites.some(s=>s?.id===f.site)||typeof f.slot!=='string'||typeof f.missing!=='boolean'));
 const stale=!['adudir.source-parameters/2','adudir.source-parameters/1','adudir.source-numbers/1'].includes(saved.schema)||saved.sourceSha256!==digest||invalidFields||invalidSites||missingSites||invalidReferences;
 return{saved,stale};
}
function originalOf({source,node,values,saved,id,originKind}){
 const field=Array.isArray(saved?.fields)?saved.fields.find(f=>f.id===id):undefined,expr=field?.expression;
 const resolved=typeof expr==='string'?values.expression(expr,node):undefined;
 const valid=typeof expr==='string'&&expr.length<=500&&(!field.kind||field.kind===originKind)&&resolved===field.value&&(originKind==='number'?typeof resolved==='number'&&Number.isFinite(resolved):typeof resolved==='string');
 return{original:valid?expr:source.slice(node.start,node.end),originalValue:valid?field.value:originKind==='number'?values.number(node):values.text(node),bad:field&&!valid};
}
export function numericParameter({source,node,values,saved,id,prop,label,min,max,unit,reason,display=n=>n,write=n=>n,integer=false,excludeZero=false,range,original}){
 if(!node)return null;
 const raw=values.number(node),value=display(raw),origin=original??originalOf({source,node,values,saved,id,originKind:'number'});
 const issue=reason||(node.end-node.start>500?'数值表达式过长，需要核对源码':!Number.isFinite(value)?'这个属性由实时轨迹或动态表达式控制':origin.bad?'原始数值表达式映射无效':value<min-1e-7||value>max+1e-7?'原始参数超出本场景可编辑范围':integer&&!Number.isInteger(value)?'此参数需要整数':excludeZero&&value===0?'数值0会使用模板默认值，此参数暂不直接调整':undefined);
 return{id,prop,label,kind:'number',value:Number.isFinite(value)?roundSourceNumber(Math.min(max,Math.max(min,value))):null,min,max,unit,integer,excludeZero,range,editable:!issue,...(issue?{reason:issue}:{}),
  start:node.start,end:node.end,original:origin.original,originalValue:origin.originalValue,originKind:'number',encode:(n,targets)=>{
   const next=roundSourceNumber(write(n,targets));if(!Number.isFinite(next))throw new Error('源对象时间或数值映射无效');const isDefault=Math.abs(next-origin.originalValue)<1e-9;return{text:isDefault?origin.original:String(next),isDefault};
  }};
}
const hex=rgb=>'#'+rgb.map(n=>Math.round(n).toString(16).padStart(2,'0')).join('');
export function parseSourceColor(value,format='css'){
 if(typeof value!=='string')return null;let rgb,alpha=1;const text=value.trim().toLowerCase();
 const named={white:'#ffffff',black:'#000000',red:'#ff0000',blue:'#0000ff',transparent:'#00000000'};
 const v=named[text]??text;
 if(format==='css'&&/^#(?:[a-f0-9]{3,4}|[a-f0-9]{6}|[a-f0-9]{8})$/.test(v)){
  const code=v.length<=5?v.slice(1).split('').map(c=>c+c).join(''):v.slice(1);rgb=[0,2,4].map(i=>parseInt(code.slice(i,i+2),16));if(code.length===8)alpha=parseInt(code.slice(6),16)/255;
 }else{
  const match=format==='css'?/^rgba?\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)(?:\s*,\s*([0-9.]+))?\s*\)$/.exec(v):/^\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)\s*$/.exec(v);
  if(!match)return null;rgb=match.slice(1,4).map(Number);alpha=match[4]==null?1:Number(match[4]);
 }
 if(!rgb.every(n=>Number.isFinite(n)&&n>=0&&n<=255)||!Number.isFinite(alpha)||alpha<0||alpha>1)return null;
 return{rgb,alpha,hex:hex(rgb)};
}
function colorExpression({format,original,old,rgb,alpha}){
 if(old&&hex(rgb)===old.hex&&Math.abs(alpha-old.alpha)<1e-9)return original;
 const text=format==='triple'?rgb.join(','):alpha===1?hex(rgb):`rgba(${rgb.join(',')},${roundSourceNumber(alpha)})`;
 return JSON.stringify(text);
}
export function colorParameters({source,node,values,saved,id,prop,label,reason,format='css',original,patchKey}){
 if(!node)return[];
 const current=parseSourceColor(values.text(node),format),fields=[];
 for(const channel of format==='css'?['color','alpha']:['color']){
  const fieldId=channel==='color'?id:JSON.stringify([...JSON.parse(id).slice(0,-1),prop+'.alpha']);
  const origin=original??originalOf({source,node,values,saved,id:fieldId,originKind:'color'}),old=parseSourceColor(origin.originalValue,format);
  const issue=reason||(!current?'颜色来自动态表达式或暂未支持的格式':origin.bad||!old?'原始颜色表达式映射无效':node.end-node.start>500?'颜色表达式过长':undefined);
  const field={id:fieldId,prop:channel==='color'?prop:prop+'.alpha',label:channel==='color'?label:label+'透明度',kind:channel==='color'?'color':'number',
   value:current?channel==='color'?current.hex:roundSourceNumber(current.alpha*100):null,...(channel==='alpha'?{min:0,max:100,unit:'%'}:{}),
   editable:!issue,...(issue?{reason:issue}:{}),start:node.start,end:node.end,original:origin.original,originalValue:origin.originalValue,originKind:'color'};
  field.encode=value=>{
   const wanted=channel==='color'?parseSourceColor(value):null,rgb=channel==='color'?wanted.rgb:current.rgb,alpha=channel==='alpha'?value/100:current.alpha;
   const shared={key:patchKey??node.start+':'+node.end,format,original:origin.original,old,rgb:current.rgb,alpha:current.alpha};
   return{text:colorExpression({...shared,rgb,alpha}),isDefault:old&&hex(rgb)===old.hex&&Math.abs(alpha-old.alpha)<1e-9,shared,channel,desired:channel==='color'?rgb:alpha};
  };
  fields.push(field);
 }
 return fields;
}
export function sourceParameterPatch(objects,op,ErrorType,targets=new Map()){
 const object=objects.find(o=>o.fields.some(f=>f.id===op.field)),field=object?.fields.find(f=>f.id===op.field),color=op.op==='sourceColor',limits=field?.range?.(targets)??field;
 if(!field?.editable||color!==(field.kind==='color')||color&&!/^#[a-f0-9]{6}$/i.test(op.value??'')||!color&&(!Number.isFinite(op.value)||op.value<limits.min||op.value>limits.max||field.integer&&!Number.isInteger(op.value)||field.excludeZero&&op.value===0))throw new ErrorType(field?.reason||'源对象参数超出可编辑范围','invalid');
 if(field.prop==='in'&&object.fields.some(f=>f.prop==='out'&&f.value!=null&&(f.targetValue?.(targets)??targets.get(f.id)??f.value)<op.value))throw new ErrorType('入场时间不能晚于退场时间','invalid');
 return{defaultBinding:field.defaultBinding,start:field.start,end:field.end,field:field.id,...field.encode(color?op.value.toLowerCase():op.value,targets),...(field.timeShift?{timeValue:op.value}:{})};
}
/** RGB and alpha share one literal. Coalesce only these declared channels; all other overlaps remain errors. */
export function mergeSourceParameterPatches(patches){
 const out=[];
 for(const p of patches){
  const prior=p.shared&&out.find(o=>o.shared&&o.shared.key===p.shared.key);
  if(!prior){out.push(p);continue;}
  const desired=prior.wanted??{rgb:prior.shared.rgb,alpha:prior.shared.alpha};
  desired[prior.channel==='color'?'rgb':'alpha']=prior.desired;desired[p.channel==='color'?'rgb':'alpha']=p.desired;
  prior.wanted=desired;prior.text=colorExpression({...prior.shared,...desired});prior.isDefault=prior.shared.old&&hex(desired.rgb)===prior.shared.old.hex&&Math.abs(desired.alpha-prior.shared.old.alpha)<1e-9;
 }
 return out;
}
export function sourceParameterMappings(objects,saved){
 const fields=new Map((Array.isArray(saved?.fields)?saved.fields:[]).map(f=>[f.id,f]));
 for(const f of objects.flatMap(o=>o.fields).filter(f=>f.editable))fields.set(f.id,{id:f.id,expression:f.original,value:f.originalValue,kind:f.originKind,...(f.defaultBinding?{site:f.defaultBinding.site.id,slot:f.defaultBinding.name,missing:f.defaultBinding.missing}:{})});
 return[...fields.values()];
}
