// ADuDir: shared source-caption decisions; pure metadata planning, no file IO or renderer-supplied file text.
import {kindOf} from './film-doc.mjs';
const LANGUAGE=/^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;
const norm=value=>value.normalize('NFC').toLowerCase();
/* 23 11-14 (#9 宣传片实测): a file of a reference folder (assets/ref/<id>/…) is the person's own and never written to:
   its subtitles live in the project, at the same place under assets/ref-captions/<id>/…; every other file's beside it */
export const REF_CAPTIONS='assets/ref-captions';
export const captionBase=src=>{const m=/^(\/?)assets\/ref\/(.+)$/.exec(String(src));return m?`${m[1]}${REF_CAPTIONS}/${m[2]}`:String(src);};
export const captionSourceKey=src=>norm(captionBase(src).replace(/\.[^./]+$/,''));
export const captionPath=(src,language)=>captionBase(src).replace(/\.[^./]+$/,'')+(language?'.'+language:'')+'.vtt';
export function captionNotice(src,file){
  const key=captionSourceKey(src),name=norm(file);
  return name===key+'.vtt'||name.startsWith(key+'.')&&name.endsWith('.vtt')&&LANGUAGE.test(name.slice(key.length+1,-4));
}
export const captionSourcesOverlap=(src,other)=>captionNotice(src,captionPath(other))||captionNotice(other,captionPath(src));
export function captionSourceLocked(film,src){
  return film.tracks.some(track=>track.clips.some(clip=>['video','sound'].includes(kindOf(clip))&&captionSourcesOverlap(src,clip.src)
    &&(track.locked||clip.overrides?.some(row=>!row.at&&row.lock))));
}
export function validCaptionSet(set){
  if(!set||typeof set.readable!=='boolean'||!Array.isArray(set.files)||set.files.length>33||Object.keys(set).some(key=>!['readable','files'].includes(key)))return false;
  if(!set.readable)return set.files.length===0;
  const seen=new Set();let total=0;
  return set.files.length>0&&set.files.some(file=>file.language===undefined)&&set.files.every(file=>{
    if(!file||Object.keys(file).some(key=>!['language','rev','bytes','cues','endMs'].includes(key))||file.language!==undefined&&!LANGUAGE.test(file.language))return false;
    const key=norm(file.language??'');if(seen.has(key))return false;seen.add(key);
    return(file.rev===null||typeof file.rev==='string'&&/^[a-f0-9]{64}$/.test(file.rev))&&Number.isSafeInteger(file.bytes)&&file.bytes>=0&&file.bytes<=2097152&&(total+=file.bytes)<=8388608
      &&Number.isSafeInteger(file.cues)&&file.cues>=0&&file.cues<=5000&&Number.isFinite(file.endMs)&&file.endMs>=0
      &&(file.rev!==null||file.bytes===0&&file.cues===0&&file.endMs===0);
  });
}
export function sameCaptionSet(a,b){
  if(!validCaptionSet(a)||!validCaptionSet(b)||a.readable!==b.readable||a.files.length!==b.files.length)return false;
  return a.files.every(file=>{const other=b.files.find(row=>(row.language??'')===(file.language??''));return other&&['rev','bytes','cues','endMs'].every(key=>other[key]===file[key])});
}
export const sameCaptionReview=(a,b)=>Boolean(a&&b&&sameCaptionSet(a.source,b.source)&&sameCaptionSet(a.target,b.target));
export function planReplacementCaptions(film,op){
  const errors=[],notes=[],peers=[],changes=[];
  if(op.captions===undefined)return{errors,notes,peers,changes,needsConsent:false};
  if(!op.captions||typeof op.captions!=='object'||Object.keys(op.captions).some(key=>!['policy','review','replaceExisting'].includes(key))){errors.push('字幕处理方式无效');return{errors,notes,peers,changes,needsConsent:false}}
  const{policy,review,replaceExisting}=op.captions;
  if(!review||!validCaptionSet(review.source)||!validCaptionSet(review.target)){errors.push('字幕基线不完整，请重新核对素材');return{errors,notes,peers,changes,needsConsent:false}}
  if(!['target','keep'].includes(policy)){errors.push('请选择替换后的字幕处理方式');return{errors,notes,peers,changes,needsConsent:false}}
  if(policy==='target'){
    notes.push(!review.target.readable?'新素材字幕无法安全核对，本次不改字幕文件，请先修复后编辑':review.target.files.some(file=>file.rev)?'使用新素材现有字幕；旧字幕文件仍保留':'新素材没有字幕，替换后不会显示旧字幕；旧字幕文件仍保留');
    return{errors,notes,peers,changes,needsConsent:false};
  }
  if(!review.source.readable||!review.target.readable){errors.push('字幕无法安全读取，不能保留旧字幕；可使用新素材字幕后重新转写');return{errors,notes,peers,changes,needsConsent:false}}
  if(!review.source.files.some(file=>file.language===undefined&&file.cues>0))errors.push('原素材没有可保留的原文字幕');
  const all=new Set([...review.source.files,...review.target.files].map(file=>file.language??''));
  for(const language of all){const before=review.target.files.find(file=>(file.language??'')===language),after=review.source.files.find(file=>(file.language??'')===language);if((before?.rev??null)!==(after?.rev??null))changes.push({...(language?{language}:{}),before:before?.rev??null,after:after?.rev??null})}
  const writes=changes.map(change=>captionPath(op.replace,change.language));
  const sourceFiles=review.source.files.filter(file=>file.rev).map(file=>norm(captionPath(op.src,file.language)));
  if(writes.some(file=>sourceFiles.includes(norm(file))))errors.push('新旧素材的字幕文件名互相重叠，请先为替代素材使用不同名称');
  const affected=film.tracks.flatMap((track,index)=>track.clips.map(clip=>({clip,track,index}))).filter(row=>op.scope==='source'?row.clip.src===op.src:row.clip.id===op.clip);
  const selected=new Set(affected.map(row=>row.clip.id));
  for(const[trackIndex,track]of film.tracks.entries())for(const clip of track.clips){
    if(!['video','sound'].includes(kindOf(clip))||!writes.some(file=>captionNotice(clip.src,file)))continue;
    if(track.locked||clip.overrides?.some(row=>!row.at&&row.lock))errors.push('新素材的字幕仍被锁定片段使用，请先解锁再保留旧字幕');
    if(!selected.has(clip.id))peers.push({clip:clip.id,track:trackIndex,name:clip.attrs?.title||clip.src.split('/').pop()});
  }
  const needsConsent=changes.some(change=>change.before!==null)||peers.length>0;
  if(needsConsent&&replaceExisting!==true)errors.push('请确认新素材已有字幕及额外引用的影响，或选择使用新素材字幕');
  notes.push('保留整份旧字幕与原素材时间，不自动对齐新配音；原字幕文件不改动');
  if(op.timing==='restart')notes.push('从新素材开头取片会改变字幕在节目中的出现位置，请继续校准或重新转写');
  const last=Math.max(0,...review.source.files.map(file=>file.endMs));
  if(last>Number(op.target.duration)*1000)notes.push('部分旧字幕超出新素材时长，仍会保留；节目只显示可播放范围，编辑前请校准时间');
  return{errors:[...new Set(errors)],notes,peers,changes,needsConsent};
}
