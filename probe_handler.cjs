const fs = require('node:fs'), crypto = require('node:crypto'), vm = require('node:vm'), v8 = require('node:v8'), http = require('node:http');
v8.setFlagsFromString('--no-lazy'); v8.setFlagsFromString('--no-flush-bytecode');
let capturedHandler = null;
const origCreate = http.createServer;
http.createServer = function (handler) { capturedHandler = handler; console.log('[hook] createServer captured'); return origCreate.call(this, handler); };

const raw = fs.readFileSync('D:\\Edigent\\engine\\core.bin');
const len = raw.readUInt32LE(4), iv = raw.subarray(8, 24);
const key = crypto.createHash('sha256').update('edigent-core|' + iv.toString('hex') + '|' + len).digest();
const d = crypto.createDecipheriv('aes-256-ctr', key, iv);
const code = Buffer.concat([d.update(raw.subarray(24, raw.length - 64)), d.final()]);
const script = new vm.Script(' '.repeat(len), { cachedData: code, filename: 'edigent' });
try { script.runInThisContext()(require, module, 'D:\\Edigent\\server.js', 'D:\\Edigent', 'D:\\Edigent'); console.log('[ok] invoked'); }
catch (e) { console.log('[err]', e.message); }
console.log('[handler]', typeof capturedHandler);
fs.writeFileSync('C:\\AI Video Studio工程参考\\unpacked\\handler_type.txt', String(typeof capturedHandler));
process.exit(0);
