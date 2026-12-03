// ADuDir: validate every compressed Git object before Git can expand an untrusted portable bundle to disk.
// Format-2 engine history stores files larger than 1MiB as external media, so 4MiB also covers trees and deltas.
import {open} from 'node:fs/promises';
import {inflateSync} from 'node:zlib';
import {HistoryError} from './history-store.mjs';
import {checkMediaWork} from './adudir-media-tools.mjs';
const MAX=4*1024**2,CHUNK=65536;
const fail=()=>{throw new HistoryError('版本对象过大、损坏或不属于受支持的便携历史格式',409,'portable');};
export async function checkHistoryBundle(file){
 const input=await open(file,'r');
 try{
  const size=(await input.stat()).size,header=Buffer.alloc(Math.min(size,2*1024**2));await input.read(header,0,header.length,0);
  const end=header.indexOf('\n\n');if(end<0||!header.subarray(0,end).toString().startsWith('# v2 git bundle\n'))fail();
  if(header.subarray(0,end).toString().split('\n').slice(1).some(line=>!/^[a-f0-9]{40} (?:HEAD|refs\/)/.test(line)))fail();
  let at=end+2,window=Buffer.alloc(0),start=-1;
  const byte=async()=>{
   if(at>=size-20)fail();
   if(at<start||at>=start+window.length){window=Buffer.alloc(Math.min(CHUNK,size-at));start=at;const n=await input.read(window,0,window.length,at);window=window.subarray(0,n.bytesRead);if(!window.length)fail();}
   return window[at++-start];
  };
  const pack=Buffer.alloc(12);if((await input.read(pack,0,12,at)).bytesRead!==12||pack.subarray(0,4).toString()!=='PACK'||![2,3].includes(pack.readUInt32BE(4)))fail();at+=12;
  const objects=pack.readUInt32BE(8);if(objects>1000000)fail();
  for(let i=0;i<objects;i++){
   checkMediaWork();let b=await byte(),length=b&15,bits=4;const type=(b>>4)&7;
   while(b&128){b=await byte();length+=(b&127)*2**bits;bits+=7;if(bits>53||length>MAX)fail();}
   if(![1,2,3,4,6,7].includes(type)||length>MAX)fail();
   if(type===6){let n=0;do{b=await byte();if(++n>10)fail();}while(b&128);}else if(type===7)at+=20;
   const limit=Math.min(MAX+CHUNK,size-20-at);if(limit<1)fail();const data=Buffer.alloc(limit);let read=0,decoded;
   while(read<limit){const n=await input.read(data,read,Math.min(CHUNK,limit-read),at+read);if(!n.bytesRead)fail();read+=n.bytesRead;
    try{decoded=inflateSync(data.subarray(0,read),{info:true,maxOutputLength:MAX});break;}catch(error){if(error.code!=='Z_BUF_ERROR')fail();}
   }
   if(!decoded||decoded.buffer.length!==length||!decoded.engine.bytesWritten)fail();at+=decoded.engine.bytesWritten;
   if(type===6||type===7){let index=0;for(let field=0;field<2;field++){let n=0,shift=0,c;do{c=decoded.buffer[index++];if(c===undefined||shift>28)fail();n+=(c&127)*2**shift;shift+=7;if(n>MAX)fail();}while(c&128);}}
  }
  if(at!==size-20)fail();
 }finally{await input.close();}
}
