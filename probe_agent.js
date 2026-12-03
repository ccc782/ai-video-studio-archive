// Load Edigent core in a controlled way: set our own token/port, then query /api/agent/tools
const fs = require('fs'), path = require('path'), crypto = require('crypto'), vm = require('vm'), v8 = require('node:v8'), http = require('node:http');
v8.setFlagsFromString('--no-lazy'); v8.setFlagsFromString('--no-flush-bytecode');
process.env.EDIGENT_TOKEN = 'mytoken123';
process.env.EDIGENT_PORT = '17802';
process.env.EDIGENT_TURN = 'probe';
process.env.EDIGENT_OPEN = '1';

const raw = fs.readFileSync('D:\\Edigent\\engine\\core.bin');
const len = raw.readUInt32LE(4), iv = raw.subarray(8, 24);
const key = crypto.createHash('sha256').update('edigent-core|' + iv.toString('hex') + '|' + len).digest();
const d = crypto.createDecipheriv('aes-256-ctr', key, iv);
const code = Buffer.concat([d.update(raw.subarray(24, raw.length - 64)), d.final()]);
const script = new vm.Script(' '.repeat(len), { cachedData: code, filename: 'edigent' });
console.log('rejected=', script.cachedDataRejected);
const module = { exports: {} };
const fn = script.runInThisContext();
try {
  fn(require, module, 'D:\\Edigent\\server.js', 'D:\\Edigent', 'D:\\Edigent');
  console.log('core fn invoked OK');
} catch (e) { console.log('core fn ERR', e.message); }

setTimeout(() => {
  const req = http.request({ host: '127.0.0.1', port: 17802, path: '/api/agent/tools', headers: { 'x-edigent-token': 'mytoken123' } }, res => {
    let b = ''; res.setEncoding('utf8'); res.on('data', c => b += c); res.on('end', () => {
      console.log('TOOLS status', res.statusCode, 'len', b.length);
      fs.writeFileSync('C:\\AI Video Studio工程参考\\unpacked\\agent_tools.json', b);
      try { const j = JSON.parse(b); console.log('tool count', (j.tools||[]).length); (j.tools||[]).forEach(t=>console.log(' -', t.name)); } catch(e) { console.log(b.slice(0,500)); }
      process.exit(0);
    });
  });
  req.on('error', e => { console.log('REQ ERR', e.message); process.exit(1); });
  req.end();
}, 3000);
setTimeout(() => { console.log('timeout'); process.exit(2); }, 20000);
