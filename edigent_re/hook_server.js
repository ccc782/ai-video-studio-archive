'use strict';
const v8=require('node:v8'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
v8.setFlagsFromString('--no-lazy'); v8.setFlagsFromString('--no-flush-bytecode');
const ROOT='C:\\AI';
const raw=fs.readFileSync(path.join(ROOT,'engine','core.bin'));
const len=raw.readUInt32LE(4),iv=raw.subarray(8,24);
const key=crypto.createHash('sha256').update('edigent-core|'+iv.toString('hex')+'|'+len).digest();
const d=crypto.createDecipheriv('aes-256-ctr',key,iv);
const code=Buffer.concat([d.update(raw.subarray(24,raw.length-64)),d.final()]);
const script=new vm.Script(' '.repeat(len),{cachedData:code,filename:'edigent'});

const LOG='C:\\AI Video Studio工程参考\\edigent_re\\hook.log';
function log(tag,data){
  let s;
  if(typeof data==='string') s=data;
  else {try{s=JSON.stringify(data)}catch(e){s=String(data)}}
  try{fs.appendFileSync(LOG,'\n['+tag+'] '+s+'\n')}catch(e){}
}
log('START',new Date().toISOString());

const cp=require('node:child_process');
const origSpawn=cp.spawn;
cp.spawn=function(cmd,args,opts){
  log('SPAWN',{cmd:String(cmd),args:args?args.map(String):[],opts:opts?{cwd:opts.cwd}:null});
  const ch=origSpawn.apply(this,arguments);
  try{if(ch.stdin&&ch.stdin.write){const w=ch.stdin.write.bind(ch.stdin);ch.stdin.write=function(data){log('STDIN',data);return w.apply(null,arguments);};}}catch(e){log('HOOKERR',String(e))}
  return ch;
};
for(const name of ['node:http','node:https']){
  const mod=require(name),orig=mod.request;
  mod.request=function(){
    try{log('HTTP-'+name,Array.from(arguments).map(x=>x&&typeof x==='object'?JSON.stringify(x):String(x)).join(' '))}catch(e){}
    const req=orig.apply(this,arguments);
    const ow=req.write;
    if(ow)req.write=function(data){log('HTTPBODY',data);return ow.apply(this,arguments)};
    return req;
  };
}
const origFetch=globalThis.fetch;
globalThis.fetch=function(){
  try{log('FETCH',Array.from(arguments).map(x=>x&&typeof x==='object'?JSON.stringify(x):String(x)).join(' '))}catch(e){}
  return origFetch.apply(this,arguments);
};

const m={exports:{}};
script.runInThisContext()(require,m,'C:\\AI\\server.js','C:\\AI','C:\\AI');
log('LOADED',Object.keys(m.exports||{}));
