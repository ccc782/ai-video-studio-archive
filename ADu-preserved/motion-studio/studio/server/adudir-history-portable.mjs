// ADuDir: data-only, checksummed transport of the existing engine history; never ship or execute Git config/hooks.
//
// 总指挥 11-16 (versions.pack 333 MB on Windows, W0029): format 3. What changed from format 2, and why:
// - Media still unchanged in the project are named by their SHA-256 only (`external`), never copied into the pack: a
//   saved .motion carries the project's files itself. A medium only history has (deleted or changed in the project) is
//   in the pack, so nothing is lost.
// - The file is appended to, never rewritten for a new version: new history and new media go after what is there, then
//   a manifest and a fixed-size tail naming it. A write cut off half way (power, a killed engine) leaves the previous
//   tail intact before it; a reader finds the last whole one. When too much of the file is no longer used, it is written
//   again whole (to a temporary file, renamed over it).
// - Only the newest KEEP_AUTO (10) automatic versions (「阿杜改动前 · …」) are kept; older ones are hidden from the list,
//   cannot be restored, and media only they used are dropped. A version the person recorded is never removed, and no
//   commit is ever rewritten (every kept version keeps its id).
// - A format-2 pack is read as it always was and left as it is: opening a project never changes it (总指挥 11-16). It
//   becomes format 3 the next time history is written (a version recorded, the project saved): a .bak copy first, the
//   new file written and checked, put in place, checked again, and only then the .bak removed. Interrupted anywhere, the
//   next read or write finds the .bak and either keeps the checked new file or puts the .bak back.
import {createHash, randomUUID} from 'node:crypto';
import {constants, existsSync, readdirSync, readFileSync, statSync} from 'node:fs';
import {open, lstat, mkdir, mkdtemp, rename, rm, readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {withHistoryRepo, HistoryError} from './history.mjs';
import {readVersion, mediaPath, cloneFile} from './history-store.mjs';
import {runMediaWork,checkMediaWork} from './adudir-media-tools.mjs';
import {checkHistoryBundle} from './adudir-history-pack-check.mjs';
import {replaceFile, tempPath, writeAtomic} from './atomic.mjs';

export const PORTABLE_HISTORY = '.adudir-motion/versions.pack';
const MAGIC=Buffer.from('ADUDIR-VERSIONS2\n'),MAGIC3=Buffer.from('ADUDIR-VERSIONS3\n'),TAIL_MAGIC=Buffer.from('ADUDIR-V3-TAIL\n');
const TAIL=TAIL_MAGIC.length+8+4+32,MAX=4*1024**3,HEADER=2*1024**2,PIECE=1024**2,SCAN=1024**2;
/* automatic versions kept (electron/deep-agent/auto-version.ts names them): the newest 10. The older ones, and media
   only they used, are removed for good — the person's consent to this was asked for first (总指挥 11-16) */
export const KEEP_AUTO=10;
const AUTO=/^阿杜改动前 · \d{2}-\d{2} \d{2}:\d{2}$/,PRUNED='adudir-pruned.json';
/* a file this much (or more than half) unused is written again whole instead of appended to */
const DEAD_MAX=64*1024**2;
const hash=()=>createHash('sha256');
const fail=message=>{throw new HistoryError(message,409,'portable');};
/* tests only: the engine killed at a named point of a write, as a power cut would (adudir-versions-pack3.test.mjs) */
const crash=point=>{if(process.env.ADUDIR_TEST_PACK_CRASH===point)process.kill(process.pid,'SIGKILL');};
const exists=async file=>{try{return await lstat(file);}catch(error){if(error.code==='ENOENT')return null;throw error;}};
async function directory(file){const st=await exists(file);if(st&&!st.isDirectory())fail('版本目录不是普通目录');if(!st)await mkdir(file);}
async function plain(file){const st=await lstat(file);if(!st.isFile()||st.isSymbolicLink())fail('版本归档不允许符号链接');return st;}
async function portableRepo(root,task,timeout=120000){
 await directory(join(root,'.adudir-motion'));
 const git=join(root,'.adudir-motion','history');
 if(await exists(git)){
  await directory(git);
  const walk=async dir=>{for(const e of await readdir(dir,{withFileTypes:true})){if(e.isSymbolicLink())fail('历史目录不允许符号链接');if(e.isDirectory())await walk(join(dir,e.name));}};await walk(git);
  for(const p of ['commondir','objects/info/alternates','objects/info/http-alternates','info/grafts','config.worktree'])if(await exists(join(git,p)))fail('历史目录不允许外部对象或配置');
 }
 return runMediaWork(()=>withHistoryRepo(root,task),{timeout});
}
async function digest(file){await plain(file);const h=hash(),fh=await open(file,constants.O_RDONLY|(constants.O_NOFOLLOW??0));try{for await(const data of fh.createReadStream()){checkMediaWork();h.update(data);}}finally{await fh.close().catch(()=>{});}return h.digest('hex');}
async function refs(repo,file){
 const out=await repo.git(['bundle','list-heads',file]);const rows=[];
 for(const line of out.trim().split('\n').filter(Boolean)){
  const m=/^([a-f0-9]{40}) (.+)$/.exec(line);if(!m)fail('版本引用无效');
  if(m[2]==='HEAD')continue;
  if(!/^refs\/(heads|tags|adudir-motion\/parked)\/.+/.test(m[2])||m[2].length>300||/[\x00-\x20\x7f]/.test(m[2]))fail('版本引用越界');
  await repo.git(['check-ref-format',m[2]]);rows.push({oid:m[1],name:m[2]});
 }
 if(!rows.length||rows.length>10000||new Set(rows.map(r=>r.name)).size!==rows.length)fail('版本引用重复或为空');return rows;
}
const folded=s=>s.normalize('NFKC').replace(/\p{Default_Ignorable_Code_Point}/gu,'').toUpperCase();
const safePath=p=>typeof p==='string'&&p.length<=4096&&!/[\\:*?"<>|\x00-\x1f\x7f]/.test(p)&&!p.startsWith('/')&&!p.split('/').some(s=>!s||s==='.'||s==='..'||/[. ]$/.test(s)||['.GIT','NODE_MODULES'].includes(folded(s))||/^\.?(?:GIT|ADUDIR?)~\d/i.test(folded(s))||/^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/.test(folded(s)))
 &&(!p.split('/').some(s=>folded(s)==='.ADUDIR-MOTION')||/^\.adudir-motion\/(settings|markers|subtitles|scene-library)\.json$/.test(p)
 // 23 11-13: a closed template's index is in every version (history.mjs versionClosure: pointers only, no page)
 ||p==='.adudir-motion/sealed/index.json');
// ADuDir: the same boundary applies before a native restore materializes any historic path.
export function assertHistoryPath(p){if(!safePath(p))fail('历史版本包含越界路径或链接');}
/**
 * The media the kept versions need (by SHA-256: its size and a path a version had it at, the newest), and those only the
 * versions in `pruned` used. Every path of every version is checked, kept or not.
 */
async function mediaOf(repo,heads,pruned=new Set()){
 const commits=(await repo.git(['rev-list','--stdin'],{input:heads.map(r=>r.oid).join('\n')+'\n'})).trim().split('\n').filter(Boolean),media=new Map(),gone=new Map();
 for(const commit of commits)for(const[p,e]of await readVersion(repo,commit)){
  if(!safePath(p)||!['100644','100755'].includes(e.mode))fail('历史版本包含越界路径或链接');
  if(!e.media)continue;
  const known=media.get(e.media.sha256)??gone.get(e.media.sha256);if(known&&known.size!==e.media.size)fail('历史媒体大小冲突');
  const into=pruned.has(commit)?gone:media;if(!into.has(e.media.sha256))into.set(e.media.sha256,{size:e.media.size,path:p});
 }
 for(const id of media.keys())gone.delete(id);
 return {needed:media,gone};
}
/** Copy `size` bytes of `input` from `start` to `output` (at `outAt`, else where it stands), checking their SHA-256. */
async function copyRange(input,output,start,size,expected,outAt=null){
 const h=hash(),buffer=Buffer.alloc(Math.min(PIECE,Math.max(1,size)));let at=0;
 while(at<size){checkMediaWork();const{bytesRead}=await input.read(buffer,0,Math.min(buffer.length,size-at),start+at);if(!bytesRead)fail('版本归档内容不完整');const data=buffer.subarray(0,bytesRead);h.update(data);let n=0;while(n<data.length){const part=await output.write(data,n,data.length-n,outAt==null?null:outAt+at+n);if(!part.bytesWritten)fail('版本归档写入失败');n+=part.bytesWritten;}at+=bytesRead;}
 if(h.digest('hex')!==expected)fail('版本归档校验失败');
}
async function rangeDigest(input,start,size){const h=hash(),buffer=Buffer.alloc(Math.min(PIECE,Math.max(1,size)));let at=0;while(at<size){checkMediaWork();const{bytesRead}=await input.read(buffer,0,Math.min(buffer.length,size-at),start+at);if(!bytesRead)return null;h.update(buffer.subarray(0,bytesRead));at+=bytesRead;}return h.digest('hex');}
const opened=file=>open(file,constants.O_RDONLY|(constants.O_NOFOLLOW??0));

/* ── automatic versions kept: the newest KEEP_AUTO ───────────────────────────────────────────────────────────────── */
async function readPruned(gitDir){try{const v=JSON.parse(readFileSync(join(gitDir,PRUNED),'utf8'));return new Set(Array.isArray(v)?v.filter(c=>typeof c==='string'&&/^[a-f0-9]{40}$/.test(c)):[]);}catch{return new Set();}}
/** The versions no longer kept (older automatic versions), as this project's history says: hidden and not restored. */
export async function prunedVersions(root){return readPruned(join(root,'.adudir-motion','history'));}
async function prunedNow(repo,heads){
 const before=await readPruned(repo.gitDir),tips=new Set(heads.map(r=>r.oid));
 const out=await repo.git(['log','--format=%H%x1f%s%x1e','--stdin'],{input:heads.map(r=>r.oid).join('\n')+'\n'}),all=new Set(),auto=[];
 for(const record of out.split('\x1e')){const[commit,subject]=record.replace(/^\n/,'').split('\x1f');if(!commit)continue;all.add(commit);if(AUTO.test(subject??''))auto.push(commit);}
 const pruned=new Set([...before].filter(c=>all.has(c)));
 // newest first (git log's order): the ones after the newest KEEP_AUTO go, never a branch's own last version
 for(const commit of auto.slice(KEEP_AUTO))if(!tips.has(commit))pruned.add(commit);
 if(pruned.size!==before.size||[...pruned].some(c=>!before.has(c)))await writeAtomic(join(repo.gitDir,PRUNED),JSON.stringify([...pruned].sort()));
 return pruned;
}

/* ── media the project still has, unchanged: named, not carried ──────────────────────────────────────────────────── */
/** `rel` in the project as a plain file reached through plain folders (a link, linked footage, is never one). */
async function folderFile(root,rel){
 if(!safePath(rel)||rel.endsWith('.tmp'))return null;
 let at=root;const parts=rel.split('/');
 for(let i=0;i<parts.length;i++){at=join(at,parts[i]);const st=await exists(at);if(!st||st.isSymbolicLink()||(i<parts.length-1?!st.isDirectory():!st.isFile()))return null;}
 return at;
}
async function unchangedMedia(repo,needed){
 const named=new Map();
 for(const[id,{size,path}]of needed){
  checkMediaWork();if(!await folderFile(repo.root,path))continue;
  const st=await repo.hashes.stat(path);if(st&&Number(st.size)===size&&await repo.hashes.sha256(path,st)===id)named.set(id,path);
 }
 await repo.hashes.save();return named;
}

/* ── format 3: reading ───────────────────────────────────────────────────────────────────────────────────────────── */
async function packKind(file){
 const st=await exists(file);if(!st)return null;if(!st.isFile()||st.isSymbolicLink())fail('版本归档不允许符号链接');
 const fh=await opened(file);try{const b=Buffer.alloc(MAGIC.length);const{bytesRead}=await fh.read(b,0,b.length,0);if(bytesRead!==b.length)return 'invalid';return b.equals(MAGIC)?'v2':b.equals(MAGIC3)?'v3':'invalid';}finally{await fh.close();}
}
const entryIn=(e,end)=>e&&Number.isSafeInteger(e.offset)&&Number.isSafeInteger(e.size)&&e.size>=0&&e.offset>=MAGIC3.length&&e.offset+e.size<=end&&/^[a-f0-9]{64}$/.test(e.sha256);
function validManifest(m,at){
 if(m?.format!==3||typeof m.head!=='string'||!entryIn(m.bundle,at)||!Array.isArray(m.media)||!Array.isArray(m.external)||!Array.isArray(m.pruned)||m.media.length>20000||m.external.length>20000||m.pruned.length>200000)return false;
 if(!m.media.every(e=>entryIn(e,at))||!m.external.every(e=>e&&/^[a-f0-9]{64}$/.test(e.sha256)&&Number.isSafeInteger(e.size)&&e.size>=0&&safePath(e.path)))return false;
 const ids=[...m.media,...m.external].map(e=>e.sha256);if(new Set(ids).size!==ids.length)return false;
 return m.pruned.every(c=>typeof c==='string'&&/^[a-f0-9]{40}$/.test(c));
}
/** The manifest a tail ending at `end` names, if it is whole. */
async function tailAt(fh,end){
 if(end<MAGIC3.length+TAIL)return null;
 const t=Buffer.alloc(TAIL);if((await fh.read(t,0,TAIL,end-TAIL)).bytesRead!==TAIL||!t.subarray(0,TAIL_MAGIC.length).equals(TAIL_MAGIC))return null;
 const at=Number(t.readBigUInt64BE(TAIL_MAGIC.length)),length=t.readUInt32BE(TAIL_MAGIC.length+8),sum=t.subarray(TAIL_MAGIC.length+12).toString('hex');
 if(!Number.isSafeInteger(at)||at<MAGIC3.length||length<2||length>HEADER||at+length!==end-TAIL)return null;
 const bytes=Buffer.alloc(length);if((await fh.read(bytes,0,length,at)).bytesRead!==length||hash().update(bytes).digest('hex')!==sum)return null;
 let manifest;try{manifest=JSON.parse(bytes.toString());}catch{return null;}
 return validManifest(manifest,at)?{manifest,end,manifestAt:at}:null;
}
/** A format-3 pack's last whole state. `torn`: something was being added after it when the write stopped. */
async function readV3(file){
 const fh=await opened(file);
 try{
  const size=(await fh.stat()).size;if(size>MAX+HEADER)fail('版本归档超过当前4GB包上限');
  const head=Buffer.alloc(MAGIC3.length);if((await fh.read(head,0,head.length,0)).bytesRead!==head.length||!head.equals(MAGIC3))fail('版本归档格式无效');
  let found=await tailAt(fh,size);
  // a write cut off: look back for the last whole tail (each candidate checked by its manifest's SHA-256)
  for(let to=size;!found&&to>MAGIC3.length;to-=SCAN-TAIL_MAGIC.length){
   checkMediaWork();const from=Math.max(MAGIC3.length,to-SCAN),chunk=Buffer.alloc(to-from);await fh.read(chunk,0,chunk.length,from);
   for(let i=chunk.lastIndexOf(TAIL_MAGIC);i>=0&&!found;i=i?chunk.lastIndexOf(TAIL_MAGIC,i-1):-1)found=await tailAt(fh,from+i+TAIL);
   if(from===MAGIC3.length)break;
  }
  if(!found)fail('版本归档已损坏：找不到完整的版本清单');
  return {...found,size,torn:found.end<size};
 }finally{await fh.close();}
}
/** Check a format-3 pack whole: its last state is its end, and every range it names has its SHA-256. */
async function verifyV3(file,ranges=null){
 const p=await readV3(file);if(p.torn)fail('版本归档末尾不完整');
 const fh=await opened(file);
 try{for(const e of ranges??[p.manifest.bundle,...p.manifest.media])if(await rangeDigest(fh,e.offset,e.size)!==e.sha256)fail('版本归档校验失败');}finally{await fh.close();}
 return p;
}

/* ── format 3: writing ───────────────────────────────────────────────────────────────────────────────────────────── */
async function writeAt(fh,bytes,at){let n=0;while(n<bytes.length){const{bytesWritten}=await fh.write(bytes,n,bytes.length-n,at+n);if(!bytesWritten)fail('版本归档写入失败');n+=bytesWritten;}}
async function copyIn(fh,entry,at){const input=await opened(entry.file);try{await copyRange(input,fh,0,entry.size,entry.sha256,at);}finally{await input.close();}}
async function writeManifest(fh,at,manifest){
 const bytes=Buffer.from(JSON.stringify(manifest));if(bytes.length>HEADER)fail('版本清单过大');
 const tail=Buffer.alloc(TAIL);TAIL_MAGIC.copy(tail,0);tail.writeBigUInt64BE(BigInt(at),TAIL_MAGIC.length);tail.writeUInt32BE(bytes.length,TAIL_MAGIC.length+8);hash().update(bytes).digest().copy(tail,TAIL_MAGIC.length+12);
 await writeAt(fh,bytes,at);await writeAt(fh,tail,at+bytes.length);return at+bytes.length+TAIL;
}
/** The whole pack written to `temp`: the history, then the media not named in the project, then the manifest. */
async function writeWhole(temp,{bundle,stored,external,fields}){
 const fh=await open(temp,'wx',0o600),media=[];
 try{
  await writeAt(fh,MAGIC3,0);let at=MAGIC3.length;
  await copyIn(fh,bundle,at);const bundleAt={offset:at,size:bundle.size,sha256:bundle.sha256};at+=bundle.size;crash('mid-write');
  for(const m of stored){await copyIn(fh,m,at);media.push({sha256:m.sha256,size:m.size,offset:at});at+=m.size;}
  if(at>MAX)fail('版本归档超过当前4GB包上限');
  await writeManifest(fh,at,{...fields,bundle:bundleAt,media,external});await fh.sync();
 }finally{await fh.close();}
}

/**
 * The history into the project's pack (inside the history's queue). Returns false when there is no history yet.
 * Format 3: appended to when it is one, migrated (with its .bak) when it is format 2, written whole otherwise.
 */
async function exportInto(root,repo){
 const head=(await repo.git(['symbolic-ref','--quiet','HEAD'])).trim();
 if(!await repo.git(['rev-parse','--verify','--quiet','HEAD']).catch(()=>''))return false;
 await directory(join(root,'.adudir-motion'));await recoverInterrupted(root);
 const file=join(root,PORTABLE_HISTORY),kind=await packKind(file),bundleFile=join(repo.gitDir,`adudir-${randomUUID()}.bundle`);
 try{
  await repo.git(['bundle','create',bundleFile,'--all']);await checkHistoryBundle(bundleFile);const heads=await refs(repo,bundleFile);if(!heads.some(r=>r.name===head))fail('当前版本分支未包含在归档中');
  const pruned=await prunedNow(repo,heads),{needed,gone}=await mediaOf(repo,heads,pruned);
  // media only the versions no longer kept used: dropped from this history too
  for(const id of gone.keys())await rm(mediaPath(repo.gitDir,id),{force:true});
  // every medium a kept version needs is in this history's own store (restores read it there): checked before the pack is touched
  for(const[id,{size}]of needed){const st=await exists(mediaPath(repo.gitDir,id));if(!st||!st.isFile()||st.isSymbolicLink()||st.size!==size)fail('历史媒体缺失或已被修改，未覆盖原版本归档');}
  const inFolder=await unchangedMedia(repo,needed);
  const fields={format:3,head,refs:Object.fromEntries(heads.map(r=>[r.name,r.oid])),pruned:[...pruned].sort(),index:await versionIndex(repo,head,head,pruned)};
  const local=async id=>{const file=mediaPath(repo.gitDir,id),size=needed.get(id).size;if((await plain(file)).size!==size)fail('历史媒体缺失或已被修改，未覆盖原版本归档');return {file,size,sha256:id};};
  const bundle=async()=>({file:bundleFile,size:(await plain(bundleFile)).size,sha256:await digest(bundleFile)});
  let current=null;if(kind==='v3')try{current=await readV3(file);}catch{current=null;}
  if(current){
   const was=current.manifest,inPack=new Map(was.media.map(e=>[e.sha256,e]));
   const keep=[],add=[],external=[];
   for(const[id,{size}]of needed){if(inPack.has(id))keep.push(inPack.get(id));else if(inFolder.has(id))external.push({sha256:id,size,path:inFolder.get(id)});else add.push(await local(id));}
   const sameRefs=JSON.stringify(was.refs)===JSON.stringify(fields.refs),sameExternal=JSON.stringify(was.external.map(e=>[e.sha256,e.path]).sort())===JSON.stringify(external.map(e=>[e.sha256,e.path]).sort());
   if(sameRefs&&!add.length&&keep.length===was.media.length&&sameExternal&&JSON.stringify(was.pruned)===JSON.stringify(fields.pruned)&&was.head===head&&!current.torn)return true;
   const newBundle=sameRefs?null:await bundle(),live=MAGIC3.length+(newBundle??was.bundle).size+keep.reduce((n,e)=>n+e.size,0)+add.reduce((n,e)=>n+e.size,0);
   const end=current.end+(newBundle?.size??0)+add.reduce((n,e)=>n+e.size,0)+HEADER,dead=end-live-HEADER;
   if(dead<=DEAD_MAX&&dead<=live&&end<=MAX){
    // appended: what is there stays as it is; a write cut off before (torn) is cut away first
    const fh=await open(file,'r+'),ranges=[];
    try{
     if(current.torn)await fh.truncate(current.end);
     let at=current.end,bundleAt=was.bundle;
     if(newBundle){await copyIn(fh,newBundle,at);bundleAt={offset:at,size:newBundle.size,sha256:newBundle.sha256};ranges.push(bundleAt);at+=newBundle.size;}
     const media=[...keep];
     for(const m of add){await copyIn(fh,m,at);const e={sha256:m.sha256,size:m.size,offset:at};media.push(e);ranges.push(e);at+=m.size;}
     crash('mid-append');await fh.sync();
     await writeManifest(fh,at,{...fields,bundle:bundleAt,media,external});await fh.sync();
    }finally{await fh.close();}
    await verifyV3(file,ranges);return true;
   }
  }
  // written whole: a first pack, one written too long ago (mostly unused), a damaged one, or a format-2 one (migrated)
  const external=[],stored=[];
  for(const[id,{size}]of needed){if(inFolder.has(id))external.push({sha256:id,size,path:inFolder.get(id)});else stored.push(await local(id));}
  const temp=tempPath(file),bak=file+'.bak';
  try{
   if(kind==='v2'&&!await exists(bak)){const copy=tempPath(bak);try{await cloneFile(file,copy);const fh=await open(copy,'r+');try{await fh.sync();}finally{await fh.close();}await replaceFile(copy,bak);}finally{await rm(copy,{force:true});}}
   crash('after-bak');
   await writeWhole(temp,{bundle:await bundle(),stored,external,fields});await verifyV3(temp);
   crash('before-swap');checkMediaWork();if(await exists(file))await plain(file);await replaceFile(temp,file);crash('after-swap');
   if(kind==='v2'){await verifyV3(file);await rm(bak,{force:true});}
   return true;
  }finally{await rm(temp,{force:true});}
 }finally{await rm(bundleFile,{force:true});}
}

/**
 * Before any read or write of the pack: a migration cut off is finished or undone (its .bak kept until the new pack has
 * been checked in place), and no half-written temporary file stays.
 */
async function recoverInterrupted(root){
 const dir=join(root,'.adudir-motion'),file=join(root,PORTABLE_HISTORY),bak=file+'.bak';
 for(const name of await readdir(dir).catch(()=>[]))if(name.startsWith('versions.pack.')&&name.endsWith('.tmp'))await rm(join(dir,name),{force:true});
 if(!await exists(bak))return;
 let done=false;try{if(await packKind(file)==='v3'){await verifyV3(file);done=true;}}catch{done=false;}
 if(done)await rm(bak,{force:true});else{await plain(bak);await replaceFile(bak,file);}
}

/** One file per project: header, Git bundle bytes, and the media only history has. No executable configuration. */
export function exportPortableHistory(root){return portableRepo(root,repo=>exportInto(root,repo));}

/** Import objects only into a new trusted repo; validate every authored path before installing any refs. */
export function importPortableHistory(root,{timeout}={}){return portableRepo(root,async repo=>{
 if((await repo.git(['for-each-ref','--format=%(refname)'])).trim())return false;
 await directory(join(root,'.adudir-motion'));await recoverInterrupted(root);
 const file=join(root,PORTABLE_HISTORY),kind=await packKind(file);if(!kind)return false;
 if(kind==='invalid')fail('版本归档格式无效');
 const scratch=join(repo.gitDir,`adudir-import-${randomUUID()}`);await mkdir(scratch);
 try{
  const plan=kind==='v2'?await stageV2(repo,file,scratch):await stageV3(repo,root,file,scratch);
  await repo.git(['bundle','unbundle',plan.bundle]);
  await directory(join(repo.gitDir,'media'));
  for(const id of plan.media){const target=mediaPath(repo.gitDir,id);if(await exists(target)){if(await digest(target)!==id)fail('本机历史媒体已损坏');}else await rename(join(scratch,'media-'+id),target);}
  if(plan.pruned.size)await writeAtomic(join(repo.gitDir,PRUNED),JSON.stringify([...plan.pruned].sort()));
  // update-ref --stdin is a single Git transaction, so a rejected archive never installs half its branches.
  await repo.git(['update-ref','--stdin'],{input:'start\n'+plan.heads.map(r=>`create ${r.name} ${r.oid}`).join('\n')+'\nprepare\ncommit\n'});
  await repo.git(['symbolic-ref','HEAD',plan.head]);
 }finally{await rm(scratch,{recursive:true,force:true});}
 // a format-2 pack is left as it is here: it becomes format 3 the next time history is written (exportInto)
 return true;
},timeout);}

/** A format-2 pack's history and every medium, checked, into `scratch`. */
async function stageV2(repo,file,scratch){
 const st=await plain(file);if(st.size>MAX)fail('版本归档超过当前4GB包上限');
 const input=await opened(file);
 try{
  const prefix=Buffer.alloc(MAGIC.length+4);if((await input.read(prefix,0,prefix.length,0)).bytesRead!==prefix.length||!prefix.subarray(0,MAGIC.length).equals(MAGIC))fail('版本归档格式无效');
  const length=prefix.readUInt32BE(MAGIC.length);if(length<2||length>HEADER)fail('版本归档头无效');const bytes=Buffer.alloc(length);if((await input.read(bytes,0,length,prefix.length)).bytesRead!==length)fail('版本归档头不完整');
  let meta;try{meta=JSON.parse(bytes.toString());}catch{fail('版本归档头无法读取');}
  if(meta?.format!==2||typeof meta.head!=='string'||!Array.isArray(meta.media)||meta.media.length>20000)fail('版本归档清单无效');
  const entries=[meta.bundle,...meta.media];if(entries.some(e=>!e||!Number.isSafeInteger(e.size)||e.size<0||!/^[a-f0-9]{64}$/.test(e.sha256))||new Set(meta.media.map(e=>e.sha256)).size!==meta.media.length)fail('版本媒体清单无效');
  let at=prefix.length+length;if(at+entries.reduce((n,e)=>n+e.size,0)!==st.size)fail('版本归档长度不符');
  for(let i=0;i<entries.length;i++){const e=entries[i],out=await open(join(scratch,i?'media-'+e.sha256:'history.bundle'),'wx',0o600);try{await copyRange(input,out,at,e.size,e.sha256);}finally{await out.close();}at+=e.size;}
  const bundle=join(scratch,'history.bundle'),heads=await stageBundle(repo,bundle,meta.head,scratch,async staged=>{
   const {needed}=await mediaOf(staged.repo,staged.heads);if(needed.size!==meta.media.length||meta.media.some(e=>needed.get(e.sha256)?.size!==e.size))fail('版本归档媒体与历史不一致');
  });
  return {bundle,heads,head:meta.head,media:meta.media.map(e=>e.sha256),pruned:new Set()};
 }finally{await input.close();}
}
/** A format-3 pack: its history and the media it carries from it, those it names from the project's own files. */
async function stageV3(repo,root,file,scratch){
 const {manifest:m}=await readV3(file),input=await opened(file);
 try{
  const bundle=join(scratch,'history.bundle');{const out=await open(bundle,'wx',0o600);try{await copyRange(input,out,m.bundle.offset,m.bundle.size,m.bundle.sha256);}finally{await out.close();}}
  const pruned=new Set(m.pruned);
  const heads=await stageBundle(repo,bundle,m.head,scratch,async staged=>{
   const {needed}=await mediaOf(staged.repo,staged.heads,pruned),listed=[...m.media,...m.external];
   if(needed.size!==listed.length||listed.some(e=>needed.get(e.sha256)?.size!==e.size))fail('版本归档媒体与历史不一致');
  });
  for(const e of m.media){const out=await open(join(scratch,'media-'+e.sha256),'wx',0o600);try{await copyRange(input,out,e.offset,e.size,e.sha256);}finally{await out.close();}}
  for(const e of m.external){
   const from=await folderFile(root,e.path),to=join(scratch,'media-'+e.sha256);
   if(!from||(await lstat(from)).size!==e.size)fail(`版本记录用到的素材「${e.path}」已不在工程里，版本记录没有导入；放回这个文件后重新打开工程`);
   await cloneFile(from,to);if(await digest(to)!==e.sha256)fail(`版本记录用到的素材「${e.path}」已被改动，版本记录没有导入；放回原来的文件后重新打开工程`);
  }
  return {bundle,heads,head:m.head,media:[...m.media,...m.external].map(e=>e.sha256),pruned};
 }finally{await input.close();}
}
/** The bundle's refs, checked, and its objects checked in a disposable repository first (never the active history). */
async function stageBundle(repo,bundle,head,scratch,check){
 await checkHistoryBundle(bundle);
 const heads=await refs(repo,bundle);if(!heads.some(r=>r.name===head&&r.name.startsWith('refs/heads/')))fail('版本归档当前分支无效');
 const stagedRoot=join(scratch,'staged');await mkdir(stagedRoot);
 await withHistoryRepo(stagedRoot,async staged=>{await staged.git(['bundle','verify',bundle]);await staged.git(['bundle','unbundle',bundle]);await check({repo:staged,heads});});
 return heads;
}

/* ── W0029: list versions from the pack's header while the full history is brought in behind ───────────────────── */
const INDEX_LIMIT=2000,shownMessage=s=>{const m=/^studio: named "(.*)"$/.exec(s);return m?m[1]:s;};
/** The branch's kept commits, newest first (at most INDEX_LIMIT), as the version list shows them. */
async function versionIndex(repo,rev,branchRef,pruned=new Set()){
 const out=await repo.git(['log',`--max-count=${INDEX_LIMIT+pruned.size}`,'--format=%H%x1f%P%x1f%ct%x1f%s%x1e',rev,'--']),commits=[];
 let hidden=0;
 for(const record of out.split('\x1e')){const[commit,parents,at,subject]=record.replace(/^\n/,'').split('\x1f');if(!commit)continue;if(pruned.has(commit)){hidden++;continue;}if(commits.length<INDEX_LIMIT)commits.push({commit,parents:parents?parents.split(' ').filter(Boolean):[],at:Number(at)*1000,message:shownMessage(subject??'')});}
 const total=Number((await repo.git(['rev-list','--count',rev,'--'])).trim());
 return {branch:branchRef.replace(/^refs\/heads\//,''),head:commits[0]?.commit??null,total:Number.isSafeInteger(total)?Math.max(commits.length,total-hidden):commits.length,commits};
}
function validIndex(index){
 if(!index||typeof index!=='object'||typeof index.branch!=='string'||index.branch.length>300||!Array.isArray(index.commits)||index.commits.length>INDEX_LIMIT)return null;
 const commits=index.commits.filter(c=>c&&/^[a-f0-9]{40}$/.test(c.commit)&&Number.isFinite(c.at)&&typeof c.message==='string'&&c.message.length<=1000&&Array.isArray(c.parents)&&c.parents.every(p=>typeof p==='string'&&/^[a-f0-9]{40}$/.test(p)));
 if(commits.length!==index.commits.length||commits.length&&commits[0].commit!==index.head)return null;
 return {branch:index.branch,head:index.head??null,total:Number.isSafeInteger(index.total)?index.total:commits.length,commits};
}
/** Only the pack's header (format 2) or its last manifest (format 3): never the history or media behind it. */
async function headerOf(file){
 const st=await exists(file);if(!st)return null;if(!st.isFile()||st.isSymbolicLink())fail('版本归档不允许符号链接');
 const kind=await packKind(file);
 if(kind==='v3'){const p=await readV3(file);return {file,size:st.size,mtimeMs:st.mtimeMs,bundle:p.manifest.bundle,meta:p.manifest,index:validIndex(p.manifest.index)};}
 if(kind!=='v2')fail('版本归档格式无效');
 const input=await opened(file);
 try{
  const prefix=Buffer.alloc(MAGIC.length+4);if((await input.read(prefix,0,prefix.length,0)).bytesRead!==prefix.length)fail('版本归档格式无效');
  const length=prefix.readUInt32BE(MAGIC.length);if(length<2||length>HEADER)fail('版本归档头无效');const bytes=Buffer.alloc(length);if((await input.read(bytes,0,length,prefix.length)).bytesRead!==length)fail('版本归档头不完整');
  let meta;try{meta=JSON.parse(bytes.toString());}catch{fail('版本归档头无法读取');}
  if(meta?.format!==2||typeof meta.head!=='string'||!meta.bundle||!Number.isSafeInteger(meta.bundle.size)||meta.bundle.size<0||!/^[a-f0-9]{64}$/.test(meta.bundle.sha256))fail('版本归档清单无效');
  return {file,size:st.size,mtimeMs:st.mtimeMs,bundle:{offset:prefix.length+length,size:meta.bundle.size,sha256:meta.bundle.sha256},meta,index:validIndex(meta.index)};
 }finally{await input.close();}
}
/** The pack's header; while a migration is cut off, the one that will stand (the checked new pack, else the .bak). */
export async function readPortableHeader(root){
 const file=join(root,PORTABLE_HISTORY);
 try{return await headerOf(file);}catch(error){if(await exists(file+'.bak'))return headerOf(file+'.bak');throw error;}
}
/** A pack written before the header carried its list: read the history part only (small: media stay where they are). */
async function indexFromBundle(header){
 const scratch=await mkdtemp(join(tmpdir(),'adudir-versions-index-'));
 try{
  const bundle=join(scratch,'history.bundle'),input=await opened(header.file);
  try{const out=await open(bundle,'wx',0o600);try{await copyRange(input,out,header.bundle.offset,header.bundle.size,header.bundle.sha256);}finally{await out.close();}}finally{await input.close();}
  await checkHistoryBundle(bundle);
  const stagedRoot=join(scratch,'staged');await mkdir(stagedRoot);
  return await withHistoryRepo(stagedRoot,async staged=>{
   const heads=await refs(staged,bundle),head=heads.find(r=>r.name===header.meta.head);if(!head)fail('版本归档当前分支无效');
   await staged.git(['bundle','unbundle',bundle]);return versionIndex(staged,head.oid,head.name,new Set(header.meta.pruned??[]));
  });
 }finally{await rm(scratch,{recursive:true,force:true});}
}
const indexes=new Map(),imports=new Map(),importErrors=new Map();
/** The project already has its history here (any ref): the full list path applies. */
export function hasLocalHistory(root){
 const git=join(root,'.adudir-motion','history');if(!existsSync(join(git,'HEAD')))return false;
 try{if(statSync(join(git,'packed-refs')).size>0)return true;}catch{}
 const any=dir=>{let rows;try{rows=readdirSync(dir,{withFileTypes:true});}catch{return false;}return rows.some(e=>e.isFile()||e.isDirectory()&&any(join(dir,e.name)));};
 return any(join(git,'refs'));
}
/** Bring the pack's history in once, behind the list; a failure is told on the next read, which then tries again. */
export function importPortableHistoryInBackground(root,onSettled){
 if(imports.has(root))return imports.get(root);
 const job=importPortableHistory(root,{timeout:30*60*1000}).then(()=>{importErrors.delete(root);},error=>{importErrors.set(root,error instanceof Error?error.message:String(error));}).finally(()=>{imports.delete(root);onSettled?.();});
 imports.set(root,job);return job;
}
export const portableImportRunning=root=>imports.has(root);
/**
 * The version list of a project whose history is still only in its pack: from the header's index (or the pack's small
 * history part), within a second, while the whole history is imported behind it. `null`: the normal list applies.
 * @param {string} root @param {{skip?:number,head?:string|null,onImported?:()=>void}} [options]
 */
export async function quickVersionList(root,{skip=0,head=null,onImported}={}){
 if(hasLocalHistory(root))return null;
 const header=await readPortableHeader(root);if(!header)return null;
 if(importErrors.has(root)&&!imports.has(root)){const message=importErrors.get(root);importErrors.delete(root);throw new HistoryError(`版本记录读取失败：${message}`,409,'portable');}
 importPortableHistoryInBackground(root,onImported);
 let index=header.index;
 if(!index){
  const key=`${root}\0${header.size}\0${header.mtimeMs}`;
  if(!indexes.has(key)){indexes.clear();indexes.set(key,indexFromBundle(header).catch(error=>{indexes.delete(key);throw error;}));}
  try{index=await indexes.get(key);}catch(error){throw new HistoryError(`版本记录无法读取：${error instanceof Error?error.message:String(error)}`,409,'portable');}
 }
 if(skip&&head!==index.head)throw new HistoryError('版本列表已更新，请刷新',409,'portable');
 const rows=index.commits.slice(skip,skip+40).map(c=>({...c,body:'',tags:[],summary:{}}));
 return {status:{branch:index.branch,head:index.head,branches:[],changes:null,files:{held:0,heldBytes:0,ignored:0},importing:true},commits:rows,next:skip+40<index.commits.length?skip+40:null};
}
