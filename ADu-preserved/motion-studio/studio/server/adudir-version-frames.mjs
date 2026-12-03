// ADuDir: render immutable before/after snapshots, aligned by clip identity and clip-local seconds.
import {basename} from 'node:path';
import {readProjectFilm} from './film.mjs';
import {captureVersionFrame,versionFrameInfo,closeVersionFrames} from './pageframes.mjs';
import {kindOf} from '../../src/film-doc.mjs';
import {checkMediaWork} from './adudir-media-tools.mjs';
import {HistoryError} from './history.mjs';
const fail=message=>{throw new HistoryError(message,400,'comparison');};
function sceneRows(value,spans){
 const byId=new Map((Array.isArray(spans)?spans:[]).filter(s=>s&&typeof s.id==='string'&&Number.isFinite(s.at)&&Number.isFinite(s.end)&&s.end>=s.at).map(s=>[s.id,s]));
 return value.tracks.flatMap(t=>t.clips).filter(c=>kindOf(c)!=='sound'&&byId.has(c.id)).map(c=>({id:c.id,label:c.attrs?.title||basename(c.src)||c.id,...byId.get(c.id)}));
}
export function versionAlignment(before,after,clip,offset=0){
 if(typeof offset!=='number'||!Number.isFinite(offset)||offset<0||offset>86400)fail('对比时间无效');
 const old=new Map(after.scenes.map(row=>[row.id,row])),now=new Map(before.scenes.map(row=>[row.id,row])),ids=[...new Set([...now.keys(),...old.keys()])];
 const scenes=ids.map(id=>({id,label:now.get(id)?.label??old.get(id)?.label??id,before:now.has(id),after:old.has(id)}));
 const selected=clip===null?null:clip===undefined?(ids.find(id=>now.has(id)&&old.has(id))??ids[0]??null):clip;
 if(selected!==null&&(typeof selected!=='string'||!ids.includes(selected)))fail('该片段不在对比版本中');
 const rows=selected===null?[{at:0,end:before.duration},{at:0,end:after.duration}]:[now.get(selected),old.get(selected)],duration=Math.max(0,...rows.map(r=>r?Math.max(0,r.end-r.at):0));
 const seconds=Math.min(offset,Math.max(0,duration-.001));
 return{clip:selected,scenes,duration,seconds,times:rows.map(r=>!r||seconds>=r.end-r.at?null:r.at+seconds)};
}
/** Every temporary film-origin capability is revoked, including failed or canceled captures.
 * @param {Awaited<ReturnType<import('./pages.mjs').startPages>>} pages
 * @param {{before:string,after:string,token:string}} snapshot
 * @param {{clip?:string|null,seconds?:number}} [options] */
export async function renderVersionFrames(pages,snapshot,{clip,seconds=0}={}){
 const descriptors=['before','after'].map(side=>({id:`native-compare-${snapshot.token}-${side}`,path:snapshot[side]})),bases=descriptors.map(d=>pages.folderUrl(d));
 try{
  const info=[];
  for(let i=0;i<2;i++){
   checkMediaWork();const film=await readProjectFilm(descriptors[i].path);if(!film.value)fail('对比快照无法读取');const data=await versionFrameInfo(descriptors[i].path,bases[i]);
   info.push({...data,scenes:sceneRows(film.value,data.spans)});
  }
  checkMediaWork();const aligned=versionAlignment(info[0],info[1],clip,seconds),frames=[];
  for(let i=0;i<2;i++){checkMediaWork();frames.push(aligned.times[i]===null?null:'data:image/jpeg;base64,'+(await captureVersionFrame(descriptors[i].path,bases[i],aligned.times[i])).toString('base64'));}
  return{...aligned,before:{image:frames[0],time:aligned.times[0]},after:{image:frames[1],time:aligned.times[1]}};
 }finally{
  try{await Promise.all(bases.map(base=>closeVersionFrames(base)));}finally{for(const descriptor of descriptors)pages.forgetProject(descriptor.id);}
 }
}
