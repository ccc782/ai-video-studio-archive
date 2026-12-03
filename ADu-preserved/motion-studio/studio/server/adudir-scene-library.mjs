// ADuDir: original scene asset records are engine-owned metadata, never a second live timeline.
import {readFile,stat,lstat,realpath,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {writeAtomic} from './atomic.mjs';
import {inProject} from './files.mjs';
import {readFilm,kindOf} from '../../src/film-doc.mjs';
import {sceneTrackBindings,setSceneTrackBinding,SCENE_TRACK_BINDINGS} from '../../src/adudir-scene-bindings.mjs';
import {MOTION_TRACK_ID,trackIdentity,checkedTrackIdentities} from '../../src/adudir-track-identity.mjs';
import {captureSceneLibrary,sceneSequenceView} from '../../src/adudir-scene-sequence.mjs';
export class SceneLibraryError extends Error { constructor(message,cause){super(message,{cause});this.name='SceneLibraryError';} }
export const SCENE_LIBRARY_FILE='.adudir-motion/scene-library.json';
const MAX_BYTES=16<<20;
const hash=text=>createHash('sha256').update(text??'').digest('hex');
const object=v=>v&&typeof v==='object'&&!Array.isArray(v);
const canonical=v=>JSON.stringify(v,(_k,row)=>object(row)?Object.fromEntries(Object.keys(row).sort().map(key=>[key,row[key]])):row);
const same=(a,b)=>canonical(a)===canonical(b);
const roots=film=>new Set(film.tracks.flatMap(t=>t.clips.map(c=>c.attrs?.['data-adudir-scene-root']).filter(Boolean)));
const windows=groups=>groups.map(({id,start,end})=>({id,start,end}));
function validate(entry){
 if(!object(entry)||!Array.isArray(entry.groups)||!Array.isArray(entry.tracks)||!Array.isArray(entry.scenes)||entry.groups.length!==entry.scenes.length||typeof entry.key!=='string'||typeof entry.src!=='string')throw Error('原场景库记录无效，请保留当前工程并核对原始模板');
 if(entry.tracks.some(track=>!object(track)||Object.hasOwn(track,'clips')))throw Error('原场景库轨道记录无效');
 if(entry.trackIds!==undefined&&(!Array.isArray(entry.trackIds)||entry.trackIds.length!==entry.tracks.length||entry.trackIds.some(id=>typeof id!=='string'||!id||id.length>200)||new Set(entry.trackIds).size!==entry.trackIds.length))throw Error('原场景库轨道身份无效');
 const ids=new Set(),clips=entry.tracks.map(()=>[]);
 for(const [i,scene]of entry.scenes.entries()){
  const group=entry.groups[i];
  if(!object(scene)||!object(group)||typeof scene.id!=='string'||ids.has(scene.id)||!ids.add(scene.id)||scene.id!==group.id||![scene.start,scene.end].every(Number.isFinite)||scene.end<=scene.start||scene.start!==group.start||scene.end!==group.end||!Array.isArray(scene.rows)||!scene.rows.length)throw Error('原场景库时间范围无效');
  let owner=false;
  for(const row of scene.rows){
   if(!object(row)||!Number.isInteger(row.trackIndex)||row.trackIndex<0||row.trackIndex>=clips.length||!object(row.clip)||!Number.isFinite(row.offset)||row.offset<0||typeof row.original!=='string'||!row.original||!Array.isArray(row.clip.time)||row.clip.time.length!==2)throw Error('原场景库关联素材无效');
   const clip=row.clip,rate=['page','still'].includes(kindOf(clip))?1:clip.speed??1;
   if(!(rate>0)||!Number.isFinite(rate)||row.offset+(clip.time[1]-clip.time[0])/rate>scene.end-scene.start+.0011)throw Error('原场景库素材超出所属范围');
   if(clip.attrs?.['data-adudir-scene-owner']==='1'&&clip.src===entry.src&&clip.time[0]===scene.start&&clip.time[1]===scene.end)owner=true;
   clips[row.trackIndex].push(clip);
  }
  if(!owner)throw Error('原场景库缺少完整画面');
 }
 if(readFilm({tracks:clips.map((rows,i)=>({...entry.tracks[i],clips:rows}))}).problems.length)throw Error('原场景库关联图无法读取');
}
// Fixed internal asset path: the public file API deliberately refuses all of .adudir-motion/.
async function libraryFile(root,create=false){
 const home=await realpath(root),directory=join(home,'.adudir-motion');
 if(create)await mkdir(directory,{recursive:true});
 for(const [file,folder] of [[directory,true],[join(directory,'scene-library.json'),false]]){
  try{const info=await lstat(file);if(info.isSymbolicLink()||!(folder?info.isDirectory():info.isFile()))throw Error('原场景库必须是工程内普通文件，不能使用链接');}
  catch(error){if(error.code!=='ENOENT')throw error;}
 }
 return join(directory,'scene-library.json');
}
async function readStore(root){
 const file=await libraryFile(root);let text=null;
 try{if((await stat(file)).size>MAX_BYTES)throw Error('原场景库记录超过容量，请保留工程并核对');text=await readFile(file,'utf8');}
 catch(error){if(error.code!=='ENOENT')throw error;}
 const value=text===null?{version:1,entries:[]}:JSON.parse(text);
 if(value.version!==1||!Array.isArray(value.entries))throw Error('无法识别原场景库版本');
 const seen=new Set();for(const entry of value.entries){validate(entry);if(seen.has(entry.key))throw Error('原场景库身份重复');seen.add(entry.key);}
 return{text,value,rev:hash(text)};
}
/** Resolve each required original lane once; a missing lane only disables scenes that actually use it. */
function libraryDestinations(entry,film){
 const needed=new Set(entry.scenes.flatMap(scene=>scene.rows.map(row=>row.trackIndex))),result=new Map();
 if(entry.trackIds){
  const current=checkedTrackIdentities(film.tracks),positions=new Map(current.flatMap((id,i)=>id?[[id,i]]:[]));
  for(const index of needed){const at=positions.get(entry.trackIds[index]);result.set(index,at===undefined?{reason:'原场景关联轨道已删除或身份缺失，请先恢复该轨道'}:{at});}
 }else{
  // Without section ids, surviving bank-owned origins are the only proof. Never guess an empty lane by index.
  const origins=new Map();film.tracks.forEach((track,index)=>track.clips.forEach(clip=>{if(clip.attrs?.['data-adudir-scene-root']!==entry.key&&clip.attrs?.['data-adudir-scene-boundary']!==entry.key)return;const id=clip.attrs?.['data-adudir-scene-origin'];if(id){const positions=origins.get(id)??new Set();positions.add(index);origins.set(id,positions);}}));
  const found=new Map([...needed].map(index=>[index,new Set()]));
  for(const scene of entry.scenes)for(const row of scene.rows)for(const at of origins.get(row.original)??[])found.get(row.trackIndex).add(at);
  for(const[index,positions]of found)result.set(index,positions.size===1?{at:[...positions][0]}:{reason:'旧原场景库的关联轨道缺少唯一来源身份，不能猜测目标空轨道；请核对原始工程'});
 }
 const aliases=new Map();film.tracks.forEach((track,index)=>{for(const[key,origin]of sceneTrackBindings(track)){if(key!==entry.key||!needed.has(origin))continue;const candidates=aliases.get(origin)??new Set();candidates.add(index);aliases.set(origin,candidates);}});
 for(const[origin,candidates]of aliases)result.set(origin,candidates.size===1?{at:[...candidates][0]}:{reason:'原轨道关联指向多个目标，请重新确认目标轨道'});
 return result;
}
function recoveryPlacement(entry,film,selected,recoveries=[]){
 const mapping=libraryDestinations(entry,film),needed=new Set(entry.scenes.filter(scene=>selected.has(scene.id)).flatMap(scene=>scene.rows.map(row=>row.trackIndex)));
 const tracks=film.tracks.slice(),used=new Set(checkedTrackIdentities(tracks).filter(Boolean)),attrs={},append=[];
 const mint=stem=>{let id=stem,n=2;while(used.has(id))id=stem+'-'+n++;used.add(id);return id;};
 for(const recovery of recoveries){
  const origin=recovery.origin;if(!needed.has(origin)||!mapping.get(origin)?.reason)throw Error('这个原轨道不需要恢复，或不属于本次场景');
  for(let i=0;i<tracks.length;i++)tracks[i]=setSceneTrackBinding(tracks[i],entry.key,origin,false);
  const target=recovery.target;let at;
  if(target.new===true){
   const metadata=structuredClone(entry.tracks[origin]);metadata.attrs={...metadata.attrs};delete metadata.attrs[SCENE_TRACK_BINDINGS];
   const original=entry.trackIds?.[origin];metadata.attrs[MOTION_TRACK_ID]=original&&!used.has(original)?(used.add(original),original):mint(`motion-track-${entry.key}-recovered-${origin}`);
   at=tracks.length;tracks.push({...metadata,clips:[]});
  }else{
   at=target.track;if(!tracks[at]||at>=film.tracks.length||trackIdentity(film.tracks[at])!==target.expect)throw Error('所选目标轨道已变化，请重新选择');
   if(tracks[at].locked)throw Error('所选目标轨道已锁定，请先解锁');
   if(trackIdentity(tracks[at])===null)tracks[at]={...tracks[at],attrs:{...tracks[at].attrs,[MOTION_TRACK_ID]:mint(`motion-track-${entry.key}-target-${at}`)}};
  }
  tracks[at]=setSceneTrackBinding(tracks[at],entry.key,origin,true);mapping.set(origin,{at});
 }
 tracks.forEach((track,i)=>{if(i>=film.tracks.length){const{clips,...metadata}=track;append.push(metadata);}else if(!same(track.attrs??{},film.tracks[i].attrs??{}))attrs[i]=track.attrs??null;});
 const scenes=entry.scenes.filter(scene=>selected.has(scene.id)).map(scene=>({...scene,rows:scene.rows.map(row=>{const destination=mapping.get(row.trackIndex);if(destination.reason)throw Error(destination.reason);return{...row,trackIndex:destination.at};})}));
 return{...entry,scenes,...(recoveries.length?{placement:{attrs,append}}:{})};
}
function sourceReason(entry,source){return entry.src!==source.src||!same(windows(entry.groups),windows(source.groups))?'源场景范围已有修改，不能套用旧原场景记录':null;}
/** Public summaries never expose stored clip payloads, paths or a writable metadata file. */
export async function sceneLibraryView(root,film,source){
 const key=film.tracks.flatMap(t=>t.clips).find(c=>c.id===source.clip)?.attrs?.['data-adudir-scene-root'];
 if(!key)return undefined;
 let store;try{store=await readStore(root);}catch(error){return{key,rev:'',scenes:[],reason:'原场景库暂不可用：'+String(error.message??error)};}
 const entry=store.value.entries.find(row=>row.key===key);
 if(!entry)return{key,rev:store.rev,scenes:[],reason:'此工程尚未保存原场景记录；旧编排不能自动补回已移除的关联素材'};
 let mapping,why=sourceReason(entry,source);try{mapping=libraryDestinations(entry,film);}catch(error){why=String(error.message??error);}
 const scenes=entry.groups.map(({id,start,end},i)=>{const missing=[...new Set(entry.scenes[i].rows.map(row=>row.trackIndex))].filter(origin=>mapping?.get(origin)?.reason).map(origin=>({origin,label:entry.tracks[origin].attrs?.title||`原轨道 ${origin+1}`,reason:mapping.get(origin).reason}));const unavailable=why??missing[0]?.reason;return{id,start,end,...(unavailable?{reason:unavailable}:{}),...(!why&&missing.length?{recoveries:missing}:{})};});
 return{key,rev:store.rev,scenes,...(why?{reason:why}:{})};
}
/** A portable original-asset record is retained through graph undo, like existing source media files. */
async function prepareSceneLibraryData(root,film,ops){
 const op=ops.find(row=>row.op==='sceneSequence');
 if(!op)return{entry:null,filePaths:[],fileVersions:{},write:async()=>{},verify:async()=>{},rollback:async()=>{}};
 const store=await readStore(root),view=sceneSequenceView(film,{clip:op.clip,src:op.src,base:op.base,groups:op.groups});
 if(!view.ok)throw Error(view.reason);
 let entry=store.value.entries.find(row=>row.key===op.key),created=false,written=null;
 if(!view.key){
  const captured=captureSceneLibrary(film,op);validate(captured);
  if(entry&&!same(entry,captured))throw Error('原场景库身份已存在且内容不同，请刷新后重试');
  if(!entry){entry=captured;created=true;}
 }
 if(op.items.some(row=>row.restore)){
  if(op.library!==store.rev||!entry)throw Error('原场景库已有新修改或缺失，请刷新后重新加入');
  const why=sourceReason(entry,{src:op.src,groups:op.groups});if(why)throw Error(why);
 }
 const restored=new Set(op.items.filter(item=>item.restore).map(item=>item.scene));
 const media=entry?.scenes.filter(scene=>restored.has(scene.id)).flatMap(scene=>scene.rows.map(row=>row.clip.src))??[];
 const verifyMedia=async()=>{for(const src of new Set(media)){const file=inProject(root,src);if(!file||!(await stat(file).catch(()=>null))?.isFile())throw Error('原场景关联素材缺失或不可访问：'+src);}};
 await verifyMedia();
 const expected=()=>written??store.text;
 const verify=async()=>{if((await readStore(root)).text!==expected())throw Error('原场景库在编排期间发生变化，当前文件未覆盖');await verifyMedia();};
 const planned=restored.size?recoveryPlacement(entry,film,restored,op.recoveries):entry;
 return{entry:planned,verify,
  // Original assets survive graph undo; report their actual creation separately.
  get filePaths(){return written===null?[]:[SCENE_LIBRARY_FILE];},
  get fileVersions(){return written===null?{}:{[SCENE_LIBRARY_FILE]:hash(written)};},
  async write(after){
   if(!created||!roots(after).has(op.key))return;
   const entries=[...store.value.entries,entry];
   const text=JSON.stringify({version:1,entries})+'\n';
   if(Buffer.byteLength(text)>MAX_BYTES)throw Error('原场景库元数据超过容量，未修改时间线');
   await verify();await writeAtomic(await libraryFile(root,true),text);written=text;
  },
  async rollback(){
   if(written===null)return;
   // Keep any newer external file; never overwrite it to clean up an unsuccessful graph write.
   let latest;try{latest=await readStore(root);}catch{return;}
   if(latest.text!==written)return;
   if(store.text!==null)await writeAtomic(await libraryFile(root,true),store.text);
   // A first captured original record is a valid source asset even if graph publication failed.
   // Retain it under its unique key, just as existing media are retained by undo.
  }
 };
}

/** Source assets used only by removed scenes must remain in version/relocation dependency closure. */
export function sceneLibraryClips(text){
 if(typeof text!=='string'||Buffer.byteLength(text)>MAX_BYTES)throw Error('原场景库记录超出范围');
 const value=JSON.parse(text);if(value.version!==1||!Array.isArray(value.entries))throw Error('原场景库版本无效');
 for(const entry of value.entries)validate(entry);
 return value.entries.flatMap(entry=>entry.scenes.flatMap(scene=>scene.rows.map(row=>row.clip)));
}

/** Domain conflicts travel as checked edit errors; actual filesystem failures keep their IO error classification. */
export async function prepareSceneLibrary(root,film,ops){
 const run=async action=>{try{return await action();}catch(error){if(error?.code||error instanceof SceneLibraryError)throw error;throw new SceneLibraryError(String(error.message??error),error);}};
 const prepared=await run(()=>prepareSceneLibraryData(root,film,ops));
 return{...prepared,get filePaths(){return prepared.filePaths;},get fileVersions(){return prepared.fileVersions;},write:after=>run(()=>prepared.write(after)),verify:()=>run(()=>prepared.verify()),rollback:()=>run(()=>prepared.rollback())};
}
