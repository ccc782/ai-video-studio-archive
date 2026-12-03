// ADuDir: host-injected, read-only version lookup; never start Studio/browser or read an advertised key file.
import {parseArgs} from 'node:util';
export const VERSION_HELP=`adu-motion version <40-character commit> [--path composition.html] [--offset n] [--files-offset n] [--metadata]
Read an immutable version of the current native Motion session as JSON. No restore, edits, browser or media copies.
Source pages are UTF-16 offsets (use content.next); file pages use nextFiles. Unavailable binary/large files return metadata.
The desktop injects the session endpoint into this executor only. This command never discovers or starts another Studio.`;
export async function nativeVersionCommand(args,env=process.env){
 let parsed;
 try{parsed=parseArgs({args,allowPositionals:true,strict:true,options:{path:{type:'string'},offset:{type:'string'},'files-offset':{type:'string'},metadata:{type:'boolean'},help:{type:'boolean',short:'h'}}});}
 catch{return{code:2,lines:[VERSION_HELP]};}
 const {values:v,positionals:p}=parsed;if(v.help)return{code:0,lines:[VERSION_HELP]};
 const number=(s,max)=>s===undefined?0:/^\d+$/.test(s)&&Number.isSafeInteger(Number(s))&&Number(s)<=max?Number(s):null;
 const offset=number(v.offset,5242880),filesOffset=number(v['files-offset'],20000),path=v.path??'composition.html';
 if(p.length!==1||!/^[a-f0-9]{40}$/.test(p[0])||offset===null||filesOffset===null||!path||path.length>4096||path.startsWith('/')||/[\\:\x00-\x1f]/.test(path)||path.split('/').some(s=>!s||s==='.'||s==='..'))return{code:2,lines:[VERSION_HELP]};
 const origin=env.ADUDIR_STUDIO_ORIGIN,key=env.ADUDIR_STUDIO_KEY,id=env.ADUDIR_STUDIO_PROJECT_ID;
 if(!origin||!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)||!key||!id||!/^[a-zA-Z0-9_-]{1,200}$/.test(id)||env.ADUDIR_AGENT_MODE!=='motion')return{code:2,lines:['版本查询需要当前阿杜 Motion 本机执行器会话；没有启动任何服务。']};
 try{
  const response=await fetch(origin+'/api/projects/'+encodeURIComponent(id)+'/native-history/reference',{method:'POST',redirect:'error',headers:{'x-studio-key':key,'content-type':'application/json'},body:JSON.stringify({commit:p[0],path,offset,filesOffset,metadataOnly:v.metadata??false}),signal:AbortSignal.timeout(30000)});
  if(!response.ok)return{code:1,lines:['历史版本不可读取（'+response.status+'），请刷新版本列表核对。']};
  return{code:0,lines:[JSON.stringify(await response.json())]};
 }catch{return{code:1,lines:['历史版本查询未完成，请核对当前会话；没有恢复或修改文件。']};}
}
