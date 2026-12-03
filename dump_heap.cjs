const fs = require('node:fs'), crypto = require('node:crypto'), vm = require('node:vm'), v8 = require('node:v8');
v8.setFlagsFromString('--no-lazy'); v8.setFlagsFromString('--no-flush-bytecode');
const raw = fs.readFileSync('D:\\Edigent\\engine\\core.bin');
const len = raw.readUInt32LE(4), iv = raw.subarray(8, 24);
const key = crypto.createHash('sha256').update('edigent-core|' + iv.toString('hex') + '|' + len).digest();
const d = crypto.createDecipheriv('aes-256-ctr', key, iv);
const code = Buffer.concat([d.update(raw.subarray(24, raw.length - 64)), d.final()]);
const script = new vm.Script(' '.repeat(len), { cachedData: code, filename: 'edigent' });
script.runInThisContext()(require, module, 'D:\\Edigent\\server.js', 'D:\\Edigent', 'D:\\Edigent');
const snap = v8.getHeapSnapshot();
const chunks = [];
snap.on('data', c => chunks.push(c));
snap.on('end', () => {
  const buf = Buffer.concat(chunks);
  fs.writeFileSync('C:\\AI Video Studio工程参考\\unpacked\\heap.heapsnapshot', buf);
  console.log('heap snapshot', buf.length);
});
