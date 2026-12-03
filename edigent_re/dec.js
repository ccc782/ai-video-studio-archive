const fs=require('fs'),crypto=require('crypto');
const raw=fs.readFileSync('C:/AI/engine/core.bin');
const len=raw.readUInt32LE(4), iv=raw.subarray(8,24);
const key=crypto.createHash('sha256').update('edigent-core|'+iv.toString('hex')+'|'+len).digest();
const d=crypto.createDecipheriv('aes-256-ctr',key,iv);
const code=Buffer.concat([d.update(raw.subarray(24,raw.length-64)),d.final()]);
fs.writeFileSync(process.argv[2],code);
console.log('written',code.length,'to',process.argv[2]);
