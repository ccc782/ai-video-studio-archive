// ADuDir: guarded, reversible version restore. All authored writes join the existing film writer.
import {constants,createReadStream,createWriteStream} from 'node:fs';
import {pipeline} from 'node:stream/promises';
import {chmod,copyFile,link,lstat,mkdir,mkdtemp,open,readdir,readFile,realpath,rm,writeFile} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {basename,dirname,join,sep} from 'node:path';
import {HistoryError,withHistoryRepo} from './history.mjs';
import {readVersion,readBlobs,mediaPath,openRepo,keepFiles,writeTree,isMedia,pointerText} from './history-store.mjs';
import {freeBytes,gb} from '../../src/adudir-disk-space.mjs';
import {assertHistoryPath,exportPortableHistory,importPortableHistory} from './adudir-history-portable.mjs';
import {filmClosure,folderView,STUDIO_STATE} from './closure.mjs';
import {readProjectFilm,withFilmWriter} from './film.mjs';
import {readFilmFile} from '../../src/film-doc.mjs';
import {tempPath,replaceFile} from './atomic.mjs';
import {checkMediaWork} from './adudir-media-tools.mjs';
import { isRefPath } from '../../src/adudir-ref-folders.mjs';
const fail=message=>{throw new HistoryError(message,409,'restore');};
/* 总指挥 11-16 (Windows W0039: every restore failed 「目标版本快照已损坏」, and unchanged clips were listed as to be replaced):
   Windows keeps no Unix mode — a file reads back 0666 when it can be written and 0444 when not, whatever was set — so a
   version's 0644 never matched the file just written. There only whether it can be written counts. */
export const modeAsSeen=(mode,platform=process.platform)=>platform==='win32'?(mode&0o200?0o666:0o444):mode&0o777;
const same=(a,b)=>a===b||!!a&&!!b&&a.hash===b.hash&&modeAsSeen(a.mode)===modeAsSeen(b.mode);
// 11-12 走查: a version holds whole camera clips, so one file may be far over 512 MiB (portable versions allow 4 GiB).
const FILE_MAX=4*1024**3;
/*
 * 总指挥 11-16 (Windows W0035: a 1 GB project could compare and restore none of its versions, not even the one just
 * recorded): every medium of both sides was put in the snapshot, by a clone where the disk can — never on Windows (no
 * clone there), nor on a Mac when the project and the engine's cache are on two disks — else copied, against a fixed
 * 512 MB. Now the media the history keeps (its store, by content, never written again) are read where they are: a
 * snapshot holds only what the history has not (the person's files as they are now), and what is copied is measured
 * against the cache's disk: half its free room, never closer than RESERVE to full.
 */
const RESERVE=2*1024**3;
/** The bytes a restore may copy onto a disk with `free` bytes free (null: not known, the old 512 MB). */
export const restoreRoom=free=>free===null?512*1024**2:Math.max(0,Math.min(free-RESERVE,Math.floor(free/2)));
const roomIn=dir=>restoreRoom(freeBytes(dir));
const tooBig=room=>`这个版本要另外复制的素材超过磁盘现在能腾出的 ${gb(room)}（缓存所在的磁盘至少留 2 GB），暂时没法对比和恢复；腾出一些磁盘空间后再试`;
/** The same content (a file the history keeps is read-only: its mode is not the version's). */
const holds=(h,e)=>!!h&&!!e&&h.hash===e.hash&&h.size===e.size;
/* 总指挥 11-16 (Windows W0070: the first compare picture of a 1.4 GB project took 35 s; preparing it read the media three
   times: the project's files hashed, the history's copies hashed, the project's files hashed again at the end): a file
   as it was when hashed is told by its device, inode, size and time (its stamp); the history's media, named by their
   content and never written again, by their name and size. Every byte is still checked before one is written into the
   project (apply: the snapshot's files digested, each file written digested). */
const stampOf=st=>`${st.dev}:${st.ino}:${st.size}:${st.mtimeNs}`;
const absent=async file=>{try{return await lstat(file);}catch(e){if(e.code==='ENOENT')return null;throw e;}};
async function safe(root,relative,create=false){
 assertHistoryPath(relative);const parts=relative.split('/');let current=root;
 if(!(await lstat(root)).isDirectory())fail('工程目录已改变');
 for(let i=0;i<parts.length-1;i++){
  current=join(current,parts[i]);let st=await absent(current);
  if(!st&&create){await mkdir(current,{mode:0o700});st=await lstat(current);}
  if(st&&(!st.isDirectory()||st.isSymbolicLink()))fail('恢复路径包含链接或非目录');
 }
 const file=join(root,relative),st=await absent(file);if(st&&(!st.isFile()||st.isSymbolicLink()))fail('恢复目标不是普通文件');return file;
}
async function digest(file,owned=true){
 const h=createHash('sha256'),fh=await open(file,constants.O_RDONLY|(constants.O_NOFOLLOW??0));
 try{const a=await fh.stat({bigint:true});if(!a.isFile()||a.size>BigInt(FILE_MAX))fail('恢复文件不是普通文件或超过4GiB限额');for await(const bytes of fh.createReadStream({autoClose:false})){if(owned)checkMediaWork();h.update(bytes);}const b=await fh.stat({bigint:true}),c=await lstat(file,{bigint:true});if(a.ino!==c.ino||a.dev!==c.dev||a.size!==b.size||a.mtimeNs!==b.mtimeNs||a.ctimeNs!==b.ctimeNs||b.mtimeNs!==c.mtimeNs||b.ctimeNs!==c.ctimeNs)fail('核对版本期间文件已有新修改');return{hash:h.digest('hex'),size:Number(b.size),mode:Number(b.mode)&0o777,stamp:stampOf(c)};}finally{await fh.close();}
}
async function inspect(root,path,owned=true){const file=await safe(root,path);return await absent(file)?digest(file,owned):null;}
const run=promisify(execFile);
/**
 * A copy-on-write clone (no new disk space), or false. Node cannot clone on macOS (FICLONE_FORCE is ENOSYS there), so
 * APFS clonefile through cp -c — only within one disk, since across disks cp -c quietly makes a full copy instead.
 */
async function cow(from,to,st){
 if(process.platform==='darwin'){if((await lstat(dirname(to))).dev!==st.dev)return false;try{await run('/bin/cp',['-c','-n',from,to]);return true;}catch{await rm(to,{force:true});return false;}}
 try{await copyFile(from,to,constants.COPYFILE_FICLONE_FORCE);return true;}catch{await rm(to,{force:true});return false;}
}
/**
 * Clones take no new disk space, so only a real copy is counted (returned) against `left` (of `room`, said when it is not
 * enough). `fast: false` for a file in the project itself: APFS reports a clone's source to the folder watcher as changed,
 * which would make every comparison stale. `shared` (a file the history keeps, put where it is only read): with no clone,
 * a hard link to it (the same bytes, no room taken; its mode stays the history's read-only one) before a copy; the files
 * linked are added to it. Never for a file put into the project: that is always a file of its own.
 */
async function copyOrClone(from,to,mode,{left=Infinity,room=left,fast=true,shared=null}={}){
 const st=await lstat(from);if(!st.isFile()||st.isSymbolicLink()||st.size>FILE_MAX)fail('恢复文件无效或超过4GiB限额');
 await mkdir(dirname(to),{recursive:true,mode:0o700});let copied=0;
 if(!(fast&&await cow(from,to,st))){
  if(shared&&await link(from,to).then(()=>true,()=>false)){shared.add(from);return 0;}
  if(st.size>left)fail(tooBig(room));copied=st.size;await pipeline(createReadStream(from,{end:st.size,flags:constants.O_RDONLY|(constants.O_NOFOLLOW??0)}),createWriteStream(to,{flags:'wx',mode:0o600}));
 }
 if((await lstat(to)).size!==st.size)fail('制作恢复快照时文件大小改变');await chmod(to,mode);return copied;
}
/** Where a side's file is: the history's own file (read where it is), else the snapshot's. */
const fileOf=async(record,side,path)=>record.from[side].get(path)??await safe(join(record.dir,side),path);
/** Whether a side's file still holds what was checked when it was prepared. */
const intact=async(record,side,path,entry,owned=true)=>{const kept=record.from[side].get(path);return kept?holds(await digest(kept,owned).catch(()=>null),entry):same(await digest(await safe(join(record.dir,side),path),owned),entry);};
const order=paths=>[...paths].sort((a,b)=>a==='composition.html'?1:b==='composition.html'?-1:a.localeCompare(b));
/** Cache lives inside the embedded engine's private home, never in a portable project. */
/* Windows W0050 (11-16): a snapshot from before owner.json said which history files it linked, removed on Windows, left
   them writable (a hard link shares the file's read-only mark, which its removal lifts, and nothing knew which to set
   back). The history's media are read-only again whenever this project's versions are compared: by content, they are
   never written. */
async function keepReadOnly(media){
 for(const name of await readdir(media).catch(()=>[])){
  if(!/^[0-9a-f]{64}$/.test(name))continue;const file=join(media,name),st=await lstat(file).catch(()=>null);
  if(st?.isFile()&&!st.isSymbolicLink()&&st.mode&0o222)await chmod(file,0o444).catch(()=>{});
 }
}
const OWNER='owner.json';
/** A snapshot folder removed. Windows removes no read-only file, and a hard link shares the history file's read-only mark:
 *  lifted for the removal (every file of it), put back on the history's files after. */
async function removeSnapshot(dir,linked=[]){
 const windows=process.platform==='win32';
 if(windows)for(const entry of await readdir(dir,{withFileTypes:true,recursive:true}).catch(()=>[]))if(entry.isFile())await chmod(join(entry.parentPath??entry.path,entry.name),0o644).catch(()=>{});
 try{await rm(dir,{recursive:true,force:true});}finally{if(windows)for(const file of linked)await chmod(file,0o444).catch(()=>{});}
}
/** `maxBytes` / `maxCache`: fixed limits (tests); without them, the room on the cache's disk (roomIn). `clones: false`
 *  (tests): as on a disk that cannot clone (Windows; a Mac's two disks). */
export function createNativeRestores({cacheDir,maxBytes=undefined,maxCache=undefined,maxRecords=8,ttl=60*60*1000,clones=true,onProgress=async(_info)=>{}}){
 const clone=(from,to,mode,options={})=>copyOrClone(from,to,mode,{...options,fast:clones&&options.fast!==false});
 const records=new Map();let disposed=false;
 const erase=async record=>{if(record.leases){record.releasePending=true;return;}records.delete(record.id);await removeSnapshot(record.dir,record.linked);};
 /* 总指挥 11-16 (Windows W0039: two snapshots stayed after the window closed and two restarts): an engine that ends without
    letting its snapshots go (a restart, a crash) left them for good. Each says whose it is (owner.json: the engine's pid,
    when, the history files linked in); the next compare removes those of an engine no longer running, those of this one
    no record holds, and any older than an hour. One from before (no owner.json): when ten minutes old. */
 const isRunning=pid=>{try{process.kill(pid,0);return true;}catch(e){return e?.code==='EPERM';}};
 const own=record=>writeFile(join(record.dir,OWNER),JSON.stringify({pid:process.pid,at:record.at,linked:[...record.linked]})).catch(()=>{});
 async function sweep(){
  let names;try{names=await readdir(cacheDir);}catch{return;}
  const held=new Set([...records.values()].map(r=>r.dir));
  for(const name of names){
   const dir=join(cacheDir,name);if(!name.startsWith('restore-')||held.has(dir))continue;
   const st=await lstat(dir).catch(()=>null);if(!st?.isDirectory()||st.isSymbolicLink())continue;
   let owner=null;try{owner=JSON.parse(await readFile(join(dir,OWNER),'utf8'));}catch{/* one from before owners were said */}
   const age=Date.now()-(Number.isFinite(owner?.at)?owner.at:st.mtimeMs);
   const stale=owner?owner.pid===process.pid||!isRunning(owner.pid)||age>ttl:age>10*60*1000;
   if(stale)await removeSnapshot(dir,Array.isArray(owner?.linked)?owner.linked.filter(f=>typeof f==='string'):[]).catch(()=>{});
  }
 }
 const trim=async()=>{for(const r of records.values())if(!r.busy&&!r.leases&&(Date.now()>r.expires||records.size>=maxRecords))await erase(r);};
 const get=async(root,id)=>{const record=records.get(id);if(!record||disposed||record.root!==await realpath(root)||record.expires<Date.now())fail('恢复记录已过期，请从版本记录重新核对');if(record.busy||record.releasePending)fail('版本恢复仍在进行或已关闭');return record;};
 const verify=async(record,expected)=>{for(const[path,entry]of expected){checkMediaWork();if(!same(await inspect(record.root,path),entry))fail(`${path} 已有新修改，未覆盖当前文件；请重新对比`);}};
 async function checkpoint(record){
  const commit=await withHistoryRepo(record.root,async repo=>{
   const head=(await repo.git(['rev-parse','--verify','--quiet','HEAD']).catch(()=>'')).trim();
   // Commit the verified immutable BEFORE bytes, never re-read mutable authored files for this safety version.
   const staged=openRepo(join(record.dir,'before'),repo.gitDir),version=await keepFiles(staged,[...record.before].filter(([p,e])=>e&&!record.from.before.has(p)).map(([p])=>p),null);
   // what the history keeps already: its pointer only (as keepFiles writes one for a medium)
   for(const[path]of record.from.before){const e=record.before.get(path),oid=(await repo.git(['hash-object','-w','--no-filters','--stdin'],{input:pointerText(e.hash,e.size)})).trim();version.set(path,{oid,mode:e.mode&0o111?'100755':'100644',media:{sha256:e.hash,size:e.size}});}
   const tree=await writeTree(repo,version);
   for(const[path,e]of record.before)if(e&&!await intact(record,'before',path,e))fail('恢复前快照已损坏，未写入工程');
   if(head&&tree===(await repo.git(['rev-parse',`${head}^{tree}`])).trim())return head;
   const commit=(await repo.git(['commit-tree',tree,...(head?['-p',head]:[]),'-m','恢复前 · '+new Date().toLocaleString('zh-CN')])).trim(),ref=(await repo.git(['symbolic-ref','HEAD'])).trim();
   await repo.git(['update-ref',ref,commit,head||'']);record.made={commit,head,ref};return commit;
  });
  await exportPortableHistory(record.root);return commit;
 }
 /* 总指挥 11-16 (Windows W0039: each failed restore left one more 「恢复前」 version): a restore that failed and was undone
    completely leaves the project as the safety version holds it — that version goes again (only when the project is
    exactly that, and while it is still the last one: anything recorded after it stays, and so does it) */
 async function dropCheckpoint(record){
  const made=record.made;record.made=null;if(!made)return;
  try{
   const dropped=await withHistoryRepo(record.root,async repo=>{
    if((await repo.git(['rev-parse','--verify','--quiet','HEAD']).catch(()=>'')).trim()!==made.commit)return false;
    await repo.git(made.head?['update-ref',made.ref,made.head,made.commit]:['update-ref','-d',made.ref,made.commit]);return true;
   });
   if(dropped){record.checkpoint=undefined;await exportPortableHistory(record.root);}
  }catch{/* kept: a version too many, never one too few */}
 }
 async function apply(record,direction){
  if(!['restore','undo','redo'].includes(direction))fail('无效的恢复操作');
  const forward=direction!=='undo',expected=forward?record.before:record.after,target=forward?record.after:record.before,side=forward?'after':'before';
  if(direction==='restore'&&record.state!=='prepared'||direction==='undo'&&record.state!=='applied'||direction==='redo'&&record.state!=='undone')fail('这条恢复记录已经改变，请刷新');
  if(record.leases)fail('画面对比正在生成，请等待完成');
  record.busy=true;const written=[];
  try{
   await verify(record,expected);
   // Check ALL backups before the first authored write; a missing/corrupt old medium cannot make a partial restore.
   for(const path of record.changed){const entry=target.get(path);if(entry&&!await intact(record,side,path,entry))fail('恢复快照已损坏，未写入工程');}
   if(direction==='restore')record.checkpoint=await checkpoint(record);
   await verify(record,expected);
   for(const path of order(record.changed)){
    checkMediaWork();const entry=target.get(path),file=await safe(record.root,path,!!entry);
    if(!same(await inspect(record.root,path),expected.get(path)))fail(`${path} 已有新修改，恢复中止`);
    if(entry){const temp=tempPath(file);try{await clone(await fileOf(record,side,path),temp,entry.mode);if(!same(await digest(temp),entry))fail('目标版本快照已损坏，未发布文件');if(!same(await inspect(record.root,path),expected.get(path)))fail(`${path} 已有新修改，恢复中止`);await replaceFile(temp,file);}finally{await rm(temp,{force:true});}}
    else await rm(file,{force:true});written.push(path);await onProgress({root:record.root,phase:direction,done:written.length,total:record.changed.length});
   }
   await verify(record,target);record.state=forward?'applied':'undone';record.expires=Date.now()+ttl;
   return{token:record.id,checkpoint:record.checkpoint,changed:record.changed.length,state:record.state};
  }catch(error){
   const conflicts=[];
   // Roll back only this operation's exact bytes. Later external writes are never restored over.
   for(const path of written.reverse())try{
    if(!same(await inspect(record.root,path,false),target.get(path))){conflicts.push(path);continue;}
    const entry=expected.get(path),file=await safe(record.root,path,!!entry);
    if(entry){const temp=tempPath(file);try{await clone(await fileOf(record,forward?'before':'after',path),temp,entry.mode);if(!same(await digest(temp,false),entry))fail('恢复前快照已损坏');if(!same(await inspect(record.root,path,false),target.get(path))){conflicts.push(path);continue;}await replaceFile(temp,file);}finally{await rm(temp,{force:true});}}else await rm(file,{force:true});
   }catch{conflicts.push(path);}
   if(conflicts.length)throw new HistoryError(`恢复中止；新修改已保留（${conflicts.join('、')}）。恢复前版本仍在版本记录中。`,409,'restore');
   // the project exactly as the safety version holds it (no outside write meanwhile): nothing in it is anywhere else
   if(direction==='restore'&&await verify(record,record.before).then(()=>true,()=>false))await dropCheckpoint(record);
   throw error;
  }finally{record.busy=false;}
 }
 /** The compare's pictures play each side from its folder: the history's files are put there first (once), by a clone or
  *  a hard link where the disk can, else copied against the room left. */
 async function show(record){
  if(record.shown)return;const room=maxBytes??roomIn(record.dir),placed=new Map();let copied=0;
  for(const side of ['before','after'])for(const[path,from]of record.from[side]){
   // checked when prepared (the history's files are never written again); clone() checks the size it put there. The same
   // content again (a clip both sides use): from the one placed already, on this disk, by a clone or a link when it can
   checkMediaWork();const to=await safe(join(record.dir,side),path,true);if(await absent(to))continue;const first=placed.get(from);
   copied+=first?await clone(first,to,0o600,{left:room-copied,room,shared:new Set()}):await clone(from,to,0o600,{left:room-copied,room,shared:record.linked});placed.set(from,first??to);
  }
  record.bytes+=copied;record.shown=true;await own(record);
 }
 return{
  async prepare(root,commit,base){return withFilmWriter(root,async()=>{
   if(disposed)fail('引擎已关闭');await importPortableHistory(root);await trim();root=await realpath(root);
   const current=await readProjectFilm(root);if(base!==current.rev)fail('时间线已有新修改，请刷新后对比');
   if(!current.value)fail('当前时间线无法读取，请先修复');
   if(current.value.tracks.some(t=>t.locked||t.clips.some(c=>c.overrides?.some(o=>o.lock))))fail('请先解锁轨道和图层，再恢复整个版本');
   if(!/^[a-f0-9]{40}$/.test(commit))fail('请选择有效版本');
   await mkdir(cacheDir,{recursive:true,mode:0o700});await chmod(cacheDir,0o700);await sweep();
   const dir=await mkdtemp(join(cacheDir,'restore-')),id=randomUUID(),budget=maxBytes??roomIn(cacheDir),known=new Map();
   // from: a side's files the history keeps, read where they are; linked: those hard-linked in for the compare's pictures
   const record={id,root,dir,at:Date.now(),before:new Map(),after:new Map(),from:{before:new Map(),after:new Map()},linked:new Set(),made:null,shown:false,changed:[],state:'prepared',expires:Date.now()+ttl,bytes:0,busy:false};
   await own(record);
   /** a file the history keeps, read once however many paths hold it */
   /** a file the history keeps, as its name says (its content's digest) when its size is right */
   const stored=async(file,size)=>{if(!known.has(file)){const st=await lstat(file).catch(()=>null);known.set(file,st?.isFile()&&!st.isSymbolicLink()?{hash:basename(file),size:st.size,mode:Number(st.mode)&0o777}:null);}const h=known.get(file);return h&&h.size===size?h:null;};
   /** the project's files as they were hashed above: their stamps (a file written meanwhile has another) */
   const unchanged=async()=>{for(const[path,entry]of record.before){checkMediaWork();const st=await lstat(join(root,path),{bigint:true}).catch(e=>{if(e.code==='ENOENT')return null;throw e;});if(entry?stamp(st)!==entry.stamp:st)fail(`${path} 已有新修改，未覆盖当前文件；请重新对比`);}};
   const stamp=st=>st&&st.isFile()&&!st.isSymbolicLink()?stampOf(st):null;
   try{
    await mkdir(join(dir,'before'));await mkdir(join(dir,'after'));
    await withHistoryRepo(root,async repo=>{
     // Only reachable commits from this trusted history, never arbitrary object names/ref expressions.
     const heads=(await repo.git(['for-each-ref','--format=%(objectname)'])).trim().split('\n').filter(Boolean),reachable=await repo.git(['rev-list','--stdin'],{input:heads.join('\n')+'\n'});if(!reachable.split('\n').includes(commit))fail('版本不在当前工程历史中');
     await keepReadOnly(join(repo.gitDir,'media'));
     const target=await readVersion(repo,commit),closure=await filmClosure(folderView(root)),paths=new Set([...closure.keys(),...target.keys(),...STUDIO_STATE].filter(p=>!isRefPath(p))); // 用户 11-13: a reference folder's files are never restored or copied
     if(paths.size>20000)fail('恢复文件数量超过当前限额');
     const aliases=new Set();for(const path of paths){const alias=path.normalize('NFKC').toUpperCase();if(aliases.has(alias))fail('恢复路径存在大小写或规范化歧义');aliases.add(alias);}
     for(const path of paths){
      assertHistoryPath(path);const entry=await inspect(root,path);record.before.set(path,entry);if(!entry)continue;
      // the person's file as it is now: the history's copy of the same content when it keeps one, else a copy of it
      const kept=mediaPath(repo.gitDir,entry.hash);if(isMedia(path,entry.size)&&holds(await stored(kept,entry.size),entry)){record.from.before.set(path,kept);continue;}
      record.bytes+=await clone(await safe(root,path),join(dir,'before',path),entry.mode,{left:budget-record.bytes,room:budget,fast:false});if(!same(await digest(join(dir,'before',path)),entry))fail('制作恢复快照时工程已有新修改');
     }
     for(const[path,e]of target){
      assertHistoryPath(path);if(!['100644','100755'].includes(e.mode))fail('历史版本包含链接');const mode=e.mode==='100755'?0o755:0o644;
      if(e.media){const from=mediaPath(repo.gitDir,e.media.sha256);const st=await lstat(from).catch(()=>null);if(!st||!st.isFile()||st.isSymbolicLink()||st.size!==e.media.size)fail('历史媒体缺失或不是普通文件');const h=await stored(from,e.media.size);if(!h||h.hash!==e.media.sha256)fail('历史媒体已损坏');record.from.after.set(path,from);record.after.set(path,{hash:h.hash,size:h.size,mode});continue;}
      record.bytes+=e.size??0;if(record.bytes>budget)fail(tooBig(budget));const file=join(dir,'after',path);await mkdir(dirname(file),{recursive:true});
      const bytes=(await readBlobs(repo,[e.oid])).get(e.oid);if(!bytes)fail('历史源文件缺失');const fh=await open(file,'wx',mode);try{await fh.writeFile(bytes);}finally{await fh.close();}
      record.after.set(path,await digest(file));
     }
     // Other takes/unused media stay exactly as they are; settings absent in the old version revert to defaults.
     for(const[path,e]of record.before)if(!target.has(path))record.after.set(path,STUDIO_STATE.includes(path)?null:e);
     for(const path of record.before.keys())if(!same(record.before.get(path),record.after.get(path)))record.changed.push(path);
     if(!record.after.get('composition.html')||!readFilmFile(await readFile(await fileOf(record,'after','composition.html'),'utf8')).value)fail('目标版本不是有效时间线');
    });
    if(records.size>=maxRecords)fail('恢复快照数量已达上限，请稍后重试');
    if(maxCache!==undefined&&[...records.values()].reduce((n,r)=>n+r.bytes,record.bytes)>maxCache)fail('恢复快照总量超过上限，请先完成其它恢复');
    await unchanged();record.commit=commit;records.set(id,record);
    return{token:id,commit,changed:record.changed.map(path=>({path,before:record.before.get(path)?.size??null,after:record.after.get(path)?.size??null})),expires:record.expires};
   }catch(error){await rm(dir,{recursive:true,force:true});throw error;}
  });},
  async text(root,id,path){const record=await get(root,id);if(!record.changed.includes(path))fail('文件不在本次对比中');const read=async(side,entry)=>{if(!entry)return null;if(entry.size>64*1024||!/\.(?:html?|[cm]?js|css|json|svg|vtt|srt|txt)$/i.test(path))return undefined;return readFile(await fileOf(record,side,path),'utf8');};return{path,before:await read('before',record.before.get(path)),after:await read('after',record.after.get(path))};},
  async use(root,id,task){
   const record=await get(root,id);if(record.leases||record.releasePending)fail('画面对比正在生成或已经关闭，请稍后重试');record.leases=1;
   try{await show(record);return await task({before:join(record.dir,'before'),after:join(record.dir,'after'),token:record.id});}
   finally{record.leases--;if(record.releasePending)await erase(record);}
  },
  async apply(root,id,direction='restore'){return withFilmWriter(root,async()=>apply(await get(root,id),direction));},
  async release(root,id){const record=await get(root,id);if(record.state!=='prepared')return;await erase(record);},
  active:()=>records.size,
  async dispose(){disposed=true;for(const record of records.values())await erase(record);},
 };
}
