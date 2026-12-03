// @ts-check
// ADuDir: bounded caption snapshots and internal transcript Ops for a single media-replacement transaction.
import {constants} from 'node:fs';
import {open,lstat,readdir} from 'node:fs/promises';
import {basename,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {inside} from './files.mjs';
import {parseVtt} from './transcripts.mjs';
import {captionPath,sameCaptionSet,planReplacementCaptions} from '../../src/adudir-media-captions.mjs';
const LIMIT=2097152,TOTAL=8388608,LANGUAGE=/^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;
/** @param {import('node:fs').Stats} info */
const stamp=info=>[info.dev,info.ino,info.mode,info.size,info.mtimeMs,info.ctimeMs].join(':');
/** @param {string} text */
const fold=text=>['darwin','win32'].includes(process.platform)?text.normalize('NFC').toLowerCase():text;
/** @param {string} root @param {string} src */
async function languages(root,src){
  const base=captionPath(src),folder=dirname(inside(root,base)),stem=fold(basename(base).slice(0,-4));
  let names;try{names=await readdir(folder)}catch(error){if(/** @type {NodeJS.ErrnoException} */(error).code==='ENOENT')return[];throw error}
  const found=[],seen=new Set();
  for(const name of names){const normalized=fold(name);if(!normalized.startsWith(stem+'.')||!normalized.endsWith('.vtt'))continue;
    const language=normalized.slice(stem.length+1,-4);if(!LANGUAGE.test(language))continue;
    if(seen.has(language.toLowerCase()))throw new Error('字幕文件名重复');seen.add(language.toLowerCase());found.push(language);
  }
  if(found.length>32)throw new Error('字幕语种过多');return found.sort();
}
/** @param {string} root @param {string} relative */
async function readBounded(root,relative){
  const file=inside(root,relative);let before;
  try{before=await lstat(file)}catch(error){if(/** @type {NodeJS.ErrnoException} */(error).code==='ENOENT')return null;throw error}
  if(!before.isFile()||before.isSymbolicLink()||before.size>LIMIT)throw new Error('字幕文件不可安全读取');
  const handle=await open(file,constants.O_RDONLY|constants.O_NOFOLLOW);
  try{
    if(stamp(await handle.stat())!==stamp(before))throw new Error('字幕读取期间变化');inside(root,relative);
    const bytes=Buffer.alloc(before.size+1);let count=0;
    while(count<bytes.length){const{bytesRead}=await handle.read(bytes,count,bytes.length-count,count);if(!bytesRead)break;count+=bytesRead}
    inside(root,relative);
    if(count!==before.size||stamp(await handle.stat())!==stamp(before)||stamp(await lstat(file))!==stamp(before))throw new Error('字幕读取期间变化');
    const data=bytes.subarray(0,count),text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(data);
    if(!Buffer.from(text).equals(data))throw new Error('字幕编码无效');
    const body=text.replace(/^\uFEFF/,'').replace(/\r/g,'');
    if(!/^WEBVTT(?:[ \t].*)?(?:\n|$)/.test(body)||body.split(/\n{2,}/).some(block=>{const first=block.split('\n')[0]??'';return block.trim()&&!/^(?:WEBVTT|NOTE|STYLE|REGION)(?:[ \t]|$)/.test(first)&&parseVtt(block).lines.length!==1}))throw new Error('字幕格式无效');
    const lines=parseVtt(text).lines;
    if(lines.length>5000||lines.some(line=>!Number.isSafeInteger(line.startMs)||!Number.isSafeInteger(line.endMs)||line.startMs<0||line.endMs<=line.startMs))throw new Error('字幕时间无效');
    return{text,rev:createHash('sha256').update(data).digest('hex'),bytes:count,cues:lines.length,endMs:Math.max(0,...lines.map(line=>line.endMs))};
  }finally{await handle.close()}
}
/** @param {string} root @param {string} src
 * @returns {Promise<{info:import('../../src/adudir-media-captions.mjs').CaptionFileSet,texts:Map<string,string|null>}>} */
export async function readReplacementCaptionSet(root,src){
  try{
    const before=await languages(root,src),files=[],texts=new Map();let bytes=0;
    for(const language of[undefined,...before]){
      const read=await readBounded(root,captionPath(src,language));bytes+=read?.bytes??0;if(bytes>TOTAL)throw new Error('字幕总量过大');
      texts.set(language??'',read?.text??null);
      files.push({...language?{language}:{},rev:read?.rev??null,bytes:read?.bytes??0,cues:read?.cues??0,endMs:read?.endMs??0});
    }
    const after=await languages(root,src);if(before.length!==after.length||before.some((value,index)=>value!==after[index]))throw new Error('字幕语种在读取期间变化');
    return{info:{readable:true,files},texts};
  }catch{return{info:{readable:false,files:[]},texts:new Map()}}
}
/** @param {string} root @param {string} src @param {string} replace */
export async function replacementCaptionReview(root,src,replace){
  const[source,target]=await Promise.all([readReplacementCaptionSet(root,src),readReplacementCaptionSet(root,replace)]);return{source:source.info,target:target.info};
}
/** @param {string} root @param {import('./ops.mjs').FilmValue|undefined} film
 * @param {import('../../src/adudir-media-replacement.mjs').MediaReplacementOp} op
 * @param {new(message:string,kind:'invalid'|'conflict')=>Error} ErrorType
 * @returns {Promise<{ops:Extract<import('./ops.mjs').Op,{op:'transcript'}>[],verify:()=>Promise<void>}>} */
export async function prepareReplacementCaptions(root,film,op,ErrorType){
  if(op.captions===undefined)return{ops:[],verify:async()=>{}};
  if(!film)throw new ErrorType('字幕替换需要当前工程基线','invalid');
  const plan=planReplacementCaptions(film,op);if(plan.errors.length)throw new ErrorType(plan.errors.join('\n'),'conflict');
  const choice=op.captions;
  if(!choice)throw new ErrorType('字幕处理方式无效','invalid');
  const[source,target]=await Promise.all([readReplacementCaptionSet(root,op.src),readReplacementCaptionSet(root,op.replace)]),expected=choice.review;
  if(!sameCaptionSet(source.info,expected.source)||!sameCaptionSet(target.info,expected.target))throw new ErrorType('字幕已改变，请重新核对替换影响','conflict');
  const keeping=choice.policy==='keep';
  /** @type {Extract<import('./ops.mjs').Op,{op:'transcript'}>[]} */
  const ops=keeping&&!op.checkOnly?plan.changes.map(change=>({op:'transcript',clip:op.clip,src:op.replace,...change.language?{language:change.language}:{},base:change.before?.slice(0,16)??null,text:source.texts.get(change.language??'')??null})):[];
  return{ops,verify:async()=>{
    const[currentSource,currentTarget]=await Promise.all([readReplacementCaptionSet(root,op.src),readReplacementCaptionSet(root,op.replace)]);
    if(!sameCaptionSet(currentSource.info,source.info)||!sameCaptionSet(currentTarget.info,keeping?source.info:target.info))throw new ErrorType('字幕在提交期间改变，未覆盖后续输入','conflict');
  }};
}
