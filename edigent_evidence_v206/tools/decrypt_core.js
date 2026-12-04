const v8=require('node:v8'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
v8.setFlagsFromString('--no-lazy');v8.setFlagsFromString('--no-flush-bytecode');
const src=process.argv[2], out=process.argv[3];
const raw=fs.readFileSync(src);
console.log('magic',raw.toString('latin1',0,4),'len',raw.length,'padLen',raw.readUInt32LE(4));
const len=raw.readUInt32LE(4),iv=raw.subarray(8,24);
const key=crypto.createHash('sha256').update('edigent-core|'+iv.toString('hex')+'|'+len).digest();
const d=crypto.createDecipheriv('aes-256-ctr',key,iv);
const code=Buffer.concat([d.update(raw.subarray(24,raw.length-64)),d.final()]);
fs.writeFileSync(out,code);
console.log('out',code.length,'tail64',raw.subarray(raw.length-64).toString('hex'));
// V8 verify
const script=new vm.Script(' '.repeat(len),{cachedData:code,filename:'edigent'});
console.log('cachedDataRejected',script.cachedDataRejected);
