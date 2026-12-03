// Reproduce server.js decryption of engine/core.bin -> plain V8 code cache
const fs = require('fs'), path = require('path'), crypto = require('crypto'), vm = require('vm');
const raw = fs.readFileSync('D:\\Edigent\\engine\\core.bin');
if (raw.toString('latin1', 0, 4) !== 'EDG1') throw new Error('bad magic');
const len = raw.readUInt32LE(4);
const iv = raw.subarray(8, 24);
const key = crypto.createHash('sha256').update('edigent-core|' + iv.toString('hex') + '|' + len).digest();
const d = crypto.createDecipheriv('aes-256-ctr', key, iv);
const code = Buffer.concat([d.update(raw.subarray(24, raw.length - 64)), d.final()]);
// trailing 64 bytes: verify hmac if present
const tail = raw.subarray(raw.length - 64);
console.log('len(script spaces)=', len, 'code bytes=', code.length, 'tail=', tail.toString('hex').slice(0, 32));
fs.writeFileSync('C:\\AI Video Studio工程参考\\unpacked\\core.dec.bin', code);
// also try loading as code cache to confirm validity
try {
  const s = new vm.Script(' '.repeat(len), { cachedData: code, filename: 'edigent' });
  console.log('cachedDataRejected=', s.cachedDataRejected);
} catch (e) { console.log('vm load err', e.message); }
