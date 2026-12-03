// ADuDir: a scene inverse is one guarded graph delta, not hundreds of loosely replayed clip edits.
import {MOTION_TRACK_ID,trackIdentity,checkedTrackIdentities} from './adudir-track-identity.mjs';
import {readFilm} from './film-doc.mjs';
import {SCENE_TRACK_BINDINGS,sceneTrackBindings,hasSceneTrackBinding,setSceneTrackBinding} from './adudir-scene-bindings.mjs';
const MAX_BYTES=(4<<20)-16384; // Existing HTTP JSON budget, leaving room for the request envelope.
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const equal=(a,b)=>{
 if(a===b)return true;if(!object(a)||!object(b)){return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>equal(v,b[i]));}
 const keys=Object.keys(a).filter(k=>a[k]!==undefined);return keys.length===Object.keys(b).filter(k=>b[k]!==undefined).length&&keys.every(k=>Object.hasOwn(b,k)&&equal(a[k],b[k]));
};
const index=film=>new Map(film.tracks.flatMap((track,t)=>track.clips.map(clip=>[clip.id,{track:t,clip}])));
const ids=film=>film.tracks.map(t=>t.clips.map(c=>c.id));
const fail=()=>{throw Error('关联场景或声音已有后续修改，或轨道结构已变化；本次编排未撤销，当前修改已保留。')};
function checkSize(op){if(new TextEncoder().encode(JSON.stringify(op)).length>MAX_BYTES)throw Error('本次场景历史超过单次工程传输容量，未修改工程；请缩小编排范围');}

/** Build the exact inverse of a scene step. Only changed clip entries travel; no media/page/sidecar bytes. */
export function planSceneHistory(before,after){
 let structure;
 if(before.tracks.length!==after.tracks.length){
  const count=Math.min(before.tracks.length,after.tracks.length),longer=before.tracks.length>after.tracks.length?before:after;
  const oldPositions=index(before),newPositions=index(after);for(const[id,row]of oldPositions)if(newPositions.has(id)&&newPositions.get(id).track!==row.track)fail();
  const metadata=track=>{const{clips,...rest}=track,attrs={...rest.attrs};delete attrs[MOTION_TRACK_ID];delete attrs[SCENE_TRACK_BINDINGS];if(Object.keys(attrs).length)rest.attrs=attrs;else delete rest.attrs;return rest;};
  for(let i=0;i<count;i++){if(!equal(metadata(before.tracks[i]),metadata(after.tracks[i])))fail();const left=trackIdentity(before.tracks[i]),right=trackIdentity(after.tracks[i]);if(left&&right&&left!==right)fail();}
  structure={from:after.tracks.length,to:before.tracks.length,lanes:longer.tracks.slice(count).map(({clips,...metadata})=>structuredClone(metadata))};
  const pad=film=>({...film,tracks:[...film.tracks,...structure.lanes.slice(Math.max(0,film.tracks.length-count)).map(metadata=>({...metadata,clips:[]}))]});
  if(before.tracks.length===count)before=pad(before);else after=pad(after);
 }
 const old=index(before),now=index(after),edits=[],reordered=new Set();
 before.tracks.forEach((track,t)=>{
  const unchanged=id=>equal(old.get(id),now.get(id));
  const left=track.clips.map(c=>c.id).filter(unchanged),right=after.tracks[t].clips.map(c=>c.id).filter(unchanged);
  left.forEach((id,i)=>{if(right[i]!==id){reordered.add(id);reordered.add(right[i]);}});
 });
 for(const id of new Set([...old.keys(),...now.keys()]))if(reordered.has(id)||!equal(old.get(id),now.get(id)))edits.push({id,expect:now.get(id)??null,restore:old.get(id)??null});
 const affected=new Set(edits.map(edit=>edit.id)),stacks=[];
 after.tracks.forEach((track,t)=>{
  const byTime=new Map();for(const clip of track.clips){const at=clip.at??0,list=byTime.get(at)??[];list.push(clip.id);byTime.set(at,list);}
  for(const[at,list]of byTime)if(list.length>1&&list.some(id=>affected.has(id)))stacks.push({track:t,at,ids:list});
 });
 const identities=before.tracks.flatMap((track,t)=>trackIdentity(track)!==trackIdentity(after.tracks[t])?[{track:t,expect:trackIdentity(after.tracks[t]),restore:trackIdentity(track)}]:[]);
 const assignments=before.tracks.flatMap((track,t)=>{const previous=sceneTrackBindings(track),next=sceneTrackBindings(after.tracks[t]),keys=new Map([...previous,...next].map(row=>[JSON.stringify(row),row]));return[...keys.values()].flatMap(([key,origin])=>{const restore=hasSceneTrackBinding(track,key,origin),expect=hasSceneTrackBinding(after.tracks[t],key,origin);return restore!==expect?[{track:t,key,origin,expect,restore}]:[];});});
 const op={op:'sceneHistory',tracks:ids(after),order:ids(before),stacks,edits,...(identities.length?{identities}:{}),...(assignments.length?{assignments}:{}),...(structure?{structure}:{})};checkSize(op);return structuredClone(op);
}

function check(op){
 if(!object(op)||op.op!=='sceneHistory'||!Array.isArray(op.edits)||!Array.isArray(op.tracks)||!Array.isArray(op.order)||!Array.isArray(op.stacks)||op.tracks.length!==op.order.length)throw Error('场景历史参数无效');
 checkSize(op);
 if(op.structure!==undefined){const shape=op.structure;if(!object(shape)||![shape.from,shape.to].every(n=>Number.isSafeInteger(n)&&n>=0)||shape.from===shape.to||Math.max(shape.from,shape.to)!==op.tracks.length||!Array.isArray(shape.lanes)||shape.lanes.length!==Math.abs(shape.from-shape.to)||shape.lanes.some(lane=>!object(lane)||Object.hasOwn(lane,'clips')||readFilm({tracks:[{...lane,clips:[]}]}).problems.length))throw Error('场景历史新轨道结构无效');const short=Math.min(shape.from,shape.to),empty=shape.from<shape.to?op.tracks:op.order;if(empty.slice(short).some(row=>row.length))throw Error('场景历史新轨道基线无效');}
 if(op.assignments!==undefined&&!Array.isArray(op.assignments))throw Error('场景历史原轨道关联无效');const bindings=new Set();
 for(const binding of op.assignments??[]){const key=JSON.stringify([binding?.track,binding?.key,binding?.origin]);if(!object(binding)||!Number.isInteger(binding.track)||binding.track<0||binding.track>=op.tracks.length||typeof binding.key!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(binding.key)||!Number.isSafeInteger(binding.origin)||binding.origin<0||typeof binding.expect!=='boolean'||typeof binding.restore!=='boolean'||bindings.has(key)||!bindings.add(key))throw Error('场景历史原轨道关联无效');}
 const validId=id=>typeof id==='string'&&id.length>0;
 for(const rows of[op.tracks,op.order]){
  const seen=new Set();for(const row of rows){if(!Array.isArray(row))throw Error('场景轨道身份无效');for(const id of row)if(!validId(id)||seen.has(id)||!seen.add(id))throw Error('场景轨道身份重复或无效');}
 }
 const identityTracks=new Set();
 if(op.identities!==undefined&&!Array.isArray(op.identities))throw Error('场景历史轨道身份无效');
 for(const identity of op.identities??[]){if(!object(identity)||!Number.isInteger(identity.track)||identity.track<0||identity.track>=op.tracks.length||identityTracks.has(identity.track)||!identityTracks.add(identity.track)||[identity.expect,identity.restore].some(id=>id!==null&&(typeof id!=='string'||!id||id.length>200)))throw Error('场景历史轨道身份无效');}
 const seen=new Set(),expected=new Map(op.tracks.flatMap((row,t)=>row.map(id=>[id,t]))),target=new Map(op.order.flatMap((row,t)=>row.map(id=>[id,t])));
 for(const stack of op.stacks)if(!object(stack)||!Number.isInteger(stack.track)||stack.track<0||stack.track>=op.tracks.length||!Number.isFinite(stack.at)||stack.at<0||!Array.isArray(stack.ids)||stack.ids.length<2||new Set(stack.ids).size!==stack.ids.length||stack.ids.some(id=>expected.get(id)!==stack.track))throw Error('场景叠放身份无效');
 for(const edit of op.edits){
  if(!object(edit)||!validId(edit.id)||seen.has(edit.id)||!seen.add(edit.id)||edit.expect===null&&edit.restore===null)throw Error('场景历史片段身份无效');
  for(const[field,layout]of[['expect',expected],['restore',target]]){
   const entry=edit[field];if(entry===null){if(layout.has(edit.id))throw Error('场景历史缺少片段');continue;}
   if(!object(entry)||!Number.isInteger(entry.track)||entry.track<0||entry.track>=op.tracks.length||!object(entry.clip)||entry.clip.id!==edit.id||typeof entry.clip.src!=='string'||layout.get(edit.id)!==entry.track)throw Error('场景历史范围无效');
  }
 }
 // Untouched ids must describe the same track on either side; never use a forged ordering to move them.
 for(const[id,t]of expected)if(!seen.has(id)&&target.get(id)!==t)throw Error('场景历史遗漏轨道修改');
 for(const[id,t]of target)if(!seen.has(id)&&expected.get(id)!==t)throw Error('场景历史遗漏片段修改');
}

/** Validate every affected entry and track anchor before producing any result. Unrelated later fields/clips survive. */
export function applySceneHistory(film,op){
 check(op);
 const original=film;
 if(op.structure){
  if(film.tracks.length!==op.structure.from)fail();
  if(op.structure.from<op.structure.to)film={...film,tracks:[...film.tracks,...op.structure.lanes.map(metadata=>({...structuredClone(metadata),clips:[]}))]};
 }else if(film.tracks.length!==op.tracks.length)fail();
 for(const binding of op.assignments??[])if(hasSceneTrackBinding(film.tracks[binding.track],binding.key,binding.origin)!==binding.expect)fail();
 for(const identity of op.identities??[])if(trackIdentity(film.tracks[identity.track])!==identity.expect)fail();
 const now=index(film),affected=new Set(op.edits.map(edit=>edit.id)),changedTracks=new Set(op.edits.flatMap(e=>[e.expect?.track,e.restore?.track].filter(t=>t!==undefined)));
 for(const[track,known]of op.tracks.entries()){
  if(changedTracks.has(track)&&(known.length&&!known.some(id=>now.get(id)?.track===track)||!known.length&&film.tracks[track].clips.length))fail();
  for(const id of known)if(now.has(id)&&now.get(id).track!==track)fail();
 }
 for(const edit of op.edits){
  if(!equal(now.get(edit.id)??null,edit.expect))fail();
  for(const entry of[edit.expect,edit.restore])if(entry&&film.tracks[entry.track].locked)throw Error('关联轨道已锁定，请先解锁再撤销场景编排');
 }
 for(const stack of op.stacks){
  const expected=stack.ids.filter(id=>now.get(id)?.track===stack.track&&(now.get(id)?.clip.at??0)===stack.at),members=new Set(expected),current=film.tracks[stack.track].clips.map(c=>c.id).filter(id=>members.has(id));
  const positions=list=>{const sequence=[],anchors=new Map();for(const id of list){if(affected.has(id))sequence.push(id);else anchors.set(id,sequence.length);}return{sequence,anchors};};
  const a=positions(expected),b=positions(current);
  if(!equal(a.sequence,b.sequence)||[...a.anchors].some(([id,count])=>b.anchors.get(id)!==count))fail();
 }
 const tracks=film.tracks.map((track,t)=>changedTracks.has(t)?{...track,clips:track.clips.filter(clip=>!affected.has(clip.id))}:track);
 const restored=new Map(op.edits.filter(e=>e.restore).map(e=>[e.id,e.restore]));
 tracks.forEach((track,t)=>{
  if(!changedTracks.has(t))return;
  const untouched=new Map(track.clips.map(clip=>[clip.id,clip])),anchored=new Map(),loose=[];
  // Restore authored same-time stacking around surviving anchors. Never reorder unrelated current clips.
  let following;
  for(let i=op.order[t].length-1;i>=0;i--){
   const id=op.order[t][i],current=untouched.get(id);if(current){following=id;continue;}
   const entry=restored.get(id);if(!entry)continue;const clip=structuredClone(entry.clip),anchor=following;
   if(!anchor)loose.push(clip);else{const bucket=anchored.get(anchor)??[];bucket.push(clip);anchored.set(anchor,bucket);}
  }
  track.clips=track.clips.flatMap(clip=>[...(anchored.get(clip.id)??[]).reverse(),clip]).concat(loose.reverse());
 });
 for(const binding of op.assignments??[])tracks[binding.track]=setSceneTrackBinding(tracks[binding.track],binding.key,binding.origin,binding.restore);
 // Only the identity field is restored; newer mute/hidden/title/custom metadata are retained.
 for(const identity of op.identities??[]){
  const track={...tracks[identity.track]},attrs={...track.attrs};
  if(identity.restore===null){if(!sceneTrackBindings(track).length)delete attrs[MOTION_TRACK_ID];}else attrs[MOTION_TRACK_ID]=identity.restore;
  if(Object.keys(attrs).length)track.attrs=attrs;else delete track.attrs;
  tracks[identity.track]=track;
 }
 if(op.identities?.length||op.structure)checkedTrackIdentities(tracks);
 if(op.structure&&op.structure.to<op.structure.from){
  // Only unused trailing lanes go; a later setting or clip consumes its lane and keeps its index stable.
  while(tracks.length>op.structure.to){const at=tracks.length-1,{clips,...metadata}=tracks[at];if(clips.length||!equal(metadata,op.structure.lanes[at-op.structure.to]))break;tracks.pop();}
 }
 return{...original,tracks};
}
