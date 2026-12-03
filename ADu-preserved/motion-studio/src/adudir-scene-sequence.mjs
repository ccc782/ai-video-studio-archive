// ADuDir: arrange declared page scenes through the existing film graph, including their layered media and source cues.
import {kindOf,clipFade} from './film-doc.mjs';
import {planSceneHistory} from './adudir-scene-history.mjs';
import {sceneTrackIdentities,bindSceneTrackIdentities,joinedTrackIdentities} from './adudir-track-identity.mjs';
const PREFIX='data-adudir-scene-';
const attr=(clip,key)=>clip.attrs?.[PREFIX+key];
// Match film source/program clocks; millisecond rounding can extend real audio past its last sample.
const round=value=>Number.isFinite(value)?Number(value.toFixed(9))||0:value;
const near=(a,b)=>Math.abs(a-b)<=.0011;
const copy=value=>structuredClone(value);
const idOk=value=>typeof value==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(value);
const speed=clip=>kindOf(clip)==='page'||kindOf(clip)==='still'?1:clip.speed??1;
const span=clip=>{
 if(!Array.isArray(clip.time)||clip.time.length!==2||!clip.time.every(Number.isFinite)||clip.time[1]<=clip.time[0]||!(speed(clip)>0))throw Error('编排前请先确定所有关联片段的入点和出点');
 return[clip.at??0,(clip.at??0)+(clip.time[1]-clip.time[0])/speed(clip)];
};
export const sceneGroups=source=>source.groups.filter(group=>group.role===undefined||group.role==='scene').map(({id,label,start,end})=>({id,label,start:round(start),end:round(end)}));

/** All positions are program time. The source page still draws its own original seconds, preserving its animations. */
export function sceneSequenceView(film,source){
 try{
  if(!film||!source)throw Error('请先选择一个带场景声明的代码片段');
  const anchor=film.tracks.flatMap(t=>t.clips).find(c=>c.id===source.clip);
  if(!anchor||kindOf(anchor)!=='page'||anchor.src!==source.src)throw Error('选中的代码场景已经变化');
  const groups=sceneGroups(source),seen=new Set();
  if(!groups.length||groups.some((g,i)=>typeof g.id!=='string'||seen.has(g.id)||!seen.add(g.id)||!Number.isFinite(g.start)||!Number.isFinite(g.end)||g.end<=g.start||i&& !near(groups[i-1].end,g.start)))throw Error('场景声明需要连续且不重复的完整时间范围');
  const key=attr(anchor,'root');let items,from,to;
  if(key){
   if(!idOk(key))throw Error('场景编排身份无效');
   const pages=film.tracks.flatMap((track,trackIndex)=>track.clips.filter(c=>attr(c,'root')===key&&attr(c,'owner')==='1'&&kindOf(c)==='page'&&c.src===source.src).map(c=>({clip:c,trackIndex}))).sort((a,b)=>(a.clip.at??0)-(b.clip.at??0));
   const owners=new Set();items=pages.map(({clip,trackIndex})=>{
    const group=groups.find(g=>g.id===attr(clip,'group')),id=attr(clip,'instance'),[start,end]=span(clip);
    if(!group||!idOk(id)||owners.has(id)||!near(clip.time[0],group.start)||!near(clip.time[1],group.end))throw Error('场景片段范围已有手动调整，请先撤销该范围修改再编排');
    owners.add(id);return{id,scene:group.id,label:group.label,start,end,clip:clip.id,trackIndex};
   });
   if(!items.length||items.some((item,i)=>i&&!near(items[i-1].end,item.start)))throw Error('场景之间已有空隙或重叠，请先恢复连续排列');
   from=items[0].start;to=items.at(-1).end;
  }else{
   const[start,end]=span(anchor);
   if(!near(anchor.time[0],groups[0].start)||!near(anchor.time[1],groups.at(-1).end))throw Error('请选完整代码场景编排；当前片段已经裁剪');
   from=start;to=end;
   const trackIndex=film.tracks.findIndex(t=>t.clips.includes(anchor));
   items=groups.map((g,i)=>({id:'scene-'+i,scene:g.id,label:g.label,start:round(start+g.start-anchor.time[0]),end:round(start+g.end-anchor.time[0]),clip:anchor.id,trackIndex}));
  }
  return{ok:true,key:key??null,clip:anchor.id,src:source.src,base:source.base,groups,items,from:round(from),to:round(to)};
 }catch(error){return{ok:false,reason:error.message,items:[],groups:[]}}
}

/** A bounded semantic op; its declared windows are checked against the real source bundle by the serialized writer. */
export function checkSceneSequenceOp(op){
 if(!op||op.op!=='sceneSequence'||typeof op.clip!=='string'||typeof op.src!=='string'||!/^[a-f0-9]{64}$/.test(op.base??'')||!idOk(op.key)
  ||!Array.isArray(op.groups)||!op.groups.length||!Array.isArray(op.items)||!op.items.length)throw Error('场景编排参数无效');
 if(op.mode!=null&&!['arrange','join'].includes(op.mode)||op.focus!=null&&!idOk(op.focus))throw Error('场景操作无效');
 if(op.items.some(item=>item?.restore)&&!/^[a-f0-9]{64}$/.test(op.library??''))throw Error('原场景库版本无效');
 if(op.recoveries!==undefined){
  if(!Array.isArray(op.recoveries)||!op.items.some(item=>item?.restore))throw Error('轨道恢复必须与原场景加入一起提交');const seen=new Set();
  for(const recovery of op.recoveries){const target=recovery?.target;if(!recovery||!Number.isSafeInteger(recovery.origin)||recovery.origin<0||seen.has(recovery.origin)||!seen.add(recovery.origin)||!target||typeof target!=='object'||Array.isArray(target)||!(target.new===true&&Object.keys(target).length===1||target.new===undefined&&Number.isSafeInteger(target.track)&&target.track>=0&&(target.expect===null||typeof target.expect==='string'&&target.expect.length>0&&target.expect.length<=200)&&Object.keys(target).every(k=>['track','expect'].includes(k))))throw Error('原轨道恢复目标无效');}
 }
 const ids=new Set();for(const item of op.items){if(!idOk(item.id)||ids.has(item.id)||!ids.add(item.id)||typeof item.scene!=='string'||item.copy!=null&&!idOk(item.copy)||item.restore!=null&&item.restore!==true||item.restore&&item.copy!=null)throw Error('场景实例身份无效');}
 if(op.groups.some(g=>typeof g.id!=='string'||typeof g.label!=='string'||g.label.length>100||![g.start,g.end].every(Number.isFinite)||g.end<=g.start))throw Error('场景范围无效');
}

const same=(a,b)=>{
 if(a===b)return true;if(!a||!b||typeof a!=='object'||typeof b!=='object')return false;
 if(Array.isArray(a)||Array.isArray(b))return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>same(v,b[i]));
 const keys=Object.keys(a).filter(k=>a[k]!==undefined);return keys.length===Object.keys(b).filter(k=>b[k]!==undefined).length&&keys.every(k=>same(a[k],b[k]));
};
function cleanSceneClip(clip){
 const next=copy(clip),attrs={...next.attrs};
 if(attr(clip,'link'))attrs['data-link']=attr(clip,'link');
 for(const key of['root','instance','group','owner','label','link','origin','boundary'])delete attrs[PREFIX+key];
 if(Object.keys(attrs).length)next.attrs=attrs;else delete next.attrs;
 next.overrides=(next.overrides??[]).flatMap(row=>{if(row.at)return[row];const{fade,...rest}=row;return Object.keys(rest).length?[rest]:[]});
 if(!next.overrides.length)delete next.overrides;return next;
}
function joinScenes(tracks,key){
 const origins=new Map(),untouched=tracks.map(()=>[]);
 tracks.forEach((clips,track)=>clips.forEach(clip=>{
  if(attr(clip,'root')===key||attr(clip,'boundary')===key){const origin=attr(clip,'origin');if(typeof origin!=='string'||!origin)throw Error('场景缺少原片段身份，不能合为整段');const list=origins.get(origin)??[];list.push({clip,track});origins.set(origin,list);}
  else untouched[track].push(clip);
 }));
 for(const[origin,rows]of origins){
  rows.sort((a,b)=>(a.clip.at??0)-(b.clip.at??0));const first=rows[0],last=rows.at(-1),base=cleanSceneClip(first.clip),fields=clip=>{const{id,at,time,...rest}=cleanSceneClip(clip);return rest};
  for(const[rowIndex,row]of rows.entries()){
   if(row.track!==first.track||!same(fields(row.clip),fields(first.clip)))throw Error('场景已有独立外观或媒体修改，无法合为整段；当前修改已保留');
   if(rowIndex){const previous=rows[rowIndex-1].clip;if(!near(span(previous)[1],row.clip.at??0)||!near(previous.time[1],row.clip.time[0]))throw Error('原素材范围不连续，无法合为整段');}
   const fade=clipFade(row.clip);if(fade&&(rowIndex>0&&fade[0]>0||rowIndex<rows.length-1&&fade[1]>0))throw Error('场景内部存在独立淡变，无法合为整段');
  }
  base.id=origin;base.time=[first.clip.time[0],last.clip.time[1]];
  const fades=[clipFade(first.clip)?.[0]??0,clipFade(last.clip)?.[1]??0];
  if(fades.some(v=>v>0)){const own=base.overrides?.find(o=>!o.at);if(own)own.fade=fades;else(base.overrides??=[]).push({fade:fades});}
  untouched[first.track].push(base);
 }
 const ids=untouched.flat().map(c=>c.id);if(new Set(ids).size!==ids.length)throw Error('原片段身份已被其它内容使用，无法合为整段');
 return untouched;
}

function cutFade(clip,lo,hi,start,end){
 const fade=clipFade(clip);if(!fade)return;
 // A clipped partial ramp cannot be expressed by protocol fade:[in,out]. Preserve it by refusing, never restarting it.
 if(lo>start+.001&&lo<start+fade[0]-.001||hi<end-.001&&hi>end-fade[1]+.001)throw Error('场景边界穿过片段淡变，请先把淡变边界移到场景内');
 const next=[near(lo,start)?Math.min(fade[0],hi-lo):0,near(hi,end)?Math.min(fade[1],hi-lo):0];
 const overrides=(clip.overrides??[]).map(row=>row.at?row:{...row,fade:next});
 clip.overrides=overrides;
}
function slice(clip,lo,hi,start,end){
 const next=copy(clip),rate=speed(clip);next.at=round(lo);next.time=[round(clip.time[0]+(lo-start)*rate),round(clip.time[0]+(hi-start)*rate)];
 cutFade(next,lo,hi,start,end);return next;
}

/** Pure mutation used by actual applyOps, not a second timeline store. No paths, scripts or media bytes are supplied. */
function planSceneSequence(film,op,library=null){
 checkSceneSequenceOp(op);
 // Role belongs to the discovered source contract, never to an operation's untrusted window payload.
 const view=sceneSequenceView(film,{clip:op.clip,src:op.src,base:op.base,groups:op.groups.map(({id,label,start,end})=>({id,label,start,end}))});
 if(!view.ok)throw Error(view.reason);
 if(view.key&&view.key!==op.key)throw Error('场景编排身份已变化');
 if(!view.key&&film.tracks.some(t=>t.clips.some(c=>attr(c,'root')===op.key)))throw Error('场景编排身份重复');
 // ADuDir: only the serialized writer supplies checked recovery metadata; renderer sends intentions, not tracks.
 if(library?.placement)film={...film,tracks:[...film.tracks.map((track,i)=>{if(!Object.hasOwn(library.placement.attrs??{},i))return track;const next={...track};if(library.placement.attrs[i])next.attrs=library.placement.attrs[i];else delete next.attrs;return next;}),...(library.placement.append??[]).map(metadata=>({...copy(metadata),clips:[]}))]};
 const current=new Map(view.items.map(i=>[i.id,i]));
 // ADuDir: do not silently detach manually displaced media from its owning scene on the next arrangement.
 if(view.key)for(const clip of film.tracks.flatMap(t=>t.clips).filter(c=>attr(c,'root')===view.key)){
  const owner=current.get(attr(clip,'instance')),[start,end]=span(clip);
  if(!owner||start<owner.start-.0011||end>owner.end+.0011)throw Error('场景关联片段已离开所属范围，请先恢复位置');
 }
 // ADuDir: restored pieces come only from the writer's checked asset record, never renderer clip payloads.
 const restored=new Map();
 for(const item of op.items){
  if(item.restore){
   const scene=library?.key===op.key&&library.src===op.src?library.scenes.find(scene=>scene.id===item.scene):null;
   if(!scene||current.has(item.id))throw Error('原场景库不可用或实例身份已存在，请刷新后重试');
   restored.set(item.id,{id:'library-'+item.id,scene:item.scene,start:scene.start,end:scene.end,rows:scene.rows});
  }else{const original=current.get(item.copy??item.id);if(!original||original.scene!==item.scene||item.id!==original.id&&current.has(item.id))throw Error('场景实例来源已经变化');}
 }
 const originalFor=item=>item.restore?restored.get(item.id):current.get(item.copy??item.id);
 if(op.mode==='join'&&(!view.key||op.items.length!==op.groups.length||op.items.some((item,i)=>item.scene!==op.groups[i].id)))throw Error('请保留每个原场景一次，才能合为整段');
 if(op.mode!=='join'&&op.items.length===view.items.length&&op.items.every((item,i)=>item.id===view.items[i].id&&item.scene===view.items[i].scene&&!item.copy&&!item.restore))return film;
 if(!view.key)film=bindSceneTrackIdentities(film,library);
 const originalIds=new Set(film.tracks.flatMap(t=>t.clips.map(c=>c.id))),used=new Set(),groups=new Map(op.groups.map(g=>[g.id,g]));
 const pieces=new Map(view.items.map(item=>[item.id,[]])),outside=film.tracks.map(()=>[]);
 let changedTracks=new Set(),pieceIndex=0;
 for(const [trackIndex,track]of film.tracks.entries())for(const clip of track.clips){
  if((clip.at??0)>=view.to-.001){outside[trackIndex].push(copy(clip));continue;}
  const[start,end]=span(clip),overlap=start<view.to-.001&&end>view.from+.001;
  if(!overlap){outside[trackIndex].push(copy(clip));continue;}
  if(attr(clip,'root')&&attr(clip,'root')!==(view.key??op.key))throw Error('这个范围包含另一组场景编排，请分别调整');
  if(track.locked||clip.overrides?.some(o=>o.lock))throw Error('关联画面或声音已锁定，请先解锁再编排');
  changedTracks.add(trackIndex);
  const boundary=(lo,hi)=>{const part=slice(clip,lo,hi,start,end);part.attrs={...part.attrs,[PREFIX+'boundary']:op.key,[PREFIX+'origin']:attr(clip,'origin')??clip.id};return part};
  if(start<view.from-.001)outside[trackIndex].push(boundary(start,view.from));
  if(end>view.to+.001)outside[trackIndex].push(boundary(view.to,end));
  for(const item of view.items){
   const lo=Math.max(start,item.start),hi=Math.min(end,item.end);if(hi<=lo+.0001)continue;
   if(view.key&&attr(clip,'root')===view.key&&attr(clip,'instance')!==item.id)throw Error('场景关联片段已离开所属范围，请先恢复位置');
   pieces.get(item.id).push({trackIndex,clip:slice(clip,lo,hi,start,end),offset:round(lo-item.start),original:clip.id,index:pieceIndex++});
  }
 }
 // External links would be silently broken by splitting. Let the person unlink/expand their edit first.
 const links=new Set([...pieces.values()].flatMap(rows=>rows.map(row=>row.clip.attrs?.['data-link']).filter(Boolean)));
 if(outside.some(rows=>rows.some(clip=>links.has(clip.attrs?.['data-link']))))throw Error('关联片段还连接着编排范围外的内容，请先解除链接或扩大范围');
 // Reintroduced media stay on their original tracks; track identity/metadata was checked by the writer.
 for(const original of restored.values()){
  const rows=original.rows.map(row=>({...copy(row),index:pieceIndex++}));
  for(const row of rows){if(!film.tracks[row.trackIndex]||film.tracks[row.trackIndex].locked||row.clip.overrides?.some(o=>o.lock))throw Error('原场景关联轨道已锁定或不存在，未加入场景');changedTracks.add(row.trackIndex);}
  pieces.set(original.id,rows);
 }
 let at=view.from;
 let landed=film.tracks.map(()=>[]);
 for(const item of op.items){
  const original=originalFor(item),group=groups.get(item.scene),length=round(original.end-original.start);
  for(const row of pieces.get(original.id)){
   const clip=copy(row.clip),keep=!item.restore&&item.id===original.id&&!used.has(row.original)&&!outside.some(rows=>rows.some(c=>c.id===row.original));
   clip.id=keep?row.original:`motion-scene-${op.key}-${item.id}-${row.index}`;
   if(used.has(clip.id)||!keep&&originalIds.has(clip.id))throw Error('生成的场景片段身份重复');used.add(clip.id);
   clip.at=round(at+row.offset);clip.attrs={...clip.attrs,[PREFIX+'root']:op.key,[PREFIX+'instance']:item.id,[PREFIX+'group']:item.scene,[PREFIX+'origin']:attr(clip,'origin')??row.original};
   if(kindOf(clip)==='page'&&clip.src===op.src&&(!view.key?row.original===op.clip:attr(clip,'owner')==='1')){clip.attrs[PREFIX+'label']=group.label;clip.attrs[PREFIX+'owner']='1';}
   if(clip.attrs['data-link']){const original=attr(clip,'link')??clip.attrs['data-link'];clip.attrs[PREFIX+'link']=original;clip.attrs['data-link']='scene-'+op.key+'-'+item.id+'-'+original;}
   landed[row.trackIndex].push(clip);
  }
  at=round(at+length);
 }
 const delta=round(at-view.to);
 for(const [trackIndex,rows]of outside.entries())for(const clip of rows){
  if((clip.at??0)>=view.to-.001&&delta){if(film.tracks[trackIndex].locked||clip.overrides?.some(o=>o.lock))throw Error('后续片段或轨道已锁定，无法同步移动');clip.at=round((clip.at??0)+delta);changedTracks.add(trackIndex);}
  if(used.has(clip.id)){clip.id=`motion-scene-${op.key}-outside-${pieceIndex++}`;if(originalIds.has(clip.id)||used.has(clip.id))throw Error('片段身份重复');}used.add(clip.id);
  landed[trackIndex].push(clip);
 }
 if(op.mode==='join')landed.forEach((rows,i)=>{if(rows.some(c=>attr(c,'root')===op.key||attr(c,'boundary')===op.key))changedTracks.add(i)});
 if(op.mode==='join')landed=joinScenes(landed,op.key);
 const planned={...film,tracks:film.tracks.map((track,i)=>changedTracks.has(i)?{...track,clips:landed[i].sort((a,b)=>(a.at??0)-(b.at??0))}:track)};
 return op.mode==='join'?joinedTrackIdentities(planned,library):planned;
}

/** ADuDir: only the published edit, never the internal original-asset capture, needs a transport inverse. */
export function applySceneSequence(film,op,library=null){
 const planned=planSceneSequence(film,op,library);
 planSceneHistory(film,planned);film.tracks=planned.tracks;return film;
}

/** ADuDir: immutable original scene asset metadata, captured before the first arrangement/removal.
 * It references existing workspace media only; it is not a second active timeline or executable source. */
export function captureSceneLibrary(film,op){
 const view=sceneSequenceView(film,{clip:op.clip,src:op.src,base:op.base,groups:op.groups});
 if(!view.ok||view.key)throw Error('原场景库只能从完整未编排场景创建');
 const full={...op,mode:'arrange',items:view.items.map((item,i)=>({id:'library-'+i,scene:item.scene,copy:item.id}))};
 const arranged=planSceneSequence(film,full);
 const scenes=view.items.map((item,i)=>({id:item.scene,start:op.groups[i].start,end:op.groups[i].end,rows:arranged.tracks.flatMap((track,trackIndex)=>track.clips.filter(clip=>attr(clip,'root')===op.key&&attr(clip,'instance')==='library-'+i).map((clip,index)=>({trackIndex,clip:copy(clip),offset:round((clip.at??0)-item.start),original:attr(clip,'origin'),index})))}));
 return{key:op.key,src:op.src,groups:copy(op.groups),trackIds:sceneTrackIdentities(film,op.key),tracks:film.tracks.map(({clips,...metadata})=>copy(metadata)),scenes};
}
