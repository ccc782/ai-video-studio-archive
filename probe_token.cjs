const fs = require('node:fs'), crypto = require('node:crypto'), vm = require('node:vm'), v8 = require('node:v8'), http = require('node:http');
v8.setFlagsFromString('--no-lazy'); v8.setFlagsFromString('--no-flush-bytecode');
process.env.EDIGENT_TOKEN = '{{SECRET_xuovh6qd}}';
process.env.EDIGENT_PORT = '17803';
process.env.EDIGENT_TURN = 'probe';
process.env.EDIGENT_OPEN = '1';

const raw = fs.readFileSync('D:\\Edigent\\engine\\core.bin');
const len = raw.readUInt32LE(4), iv = raw.subarray(8, 24);
const key = crypto.createHash('sha256').update('edigent-core|' + iv.toString('hex') + '|' + len).digest();
const d = crypto.createDecipheriv('aes-256-ctr', key, iv);
const code = Buffer.concat([d.update(raw.subarray(24, raw.length - 64)), d.final()]);
const script = new vm.Script(' '.repeat(len), { cachedData: code, filename: 'edigent' });
script.runInThisContext()(require, module, 'D:\\Edigent\\server.js', 'D:\\Edigent', 'D:\\Edigent');
console.log('[ok] invoked');

const cands = ['ZZTEST123', 'edigent', 'probe', 'PROBETOKEN123xyz', 'edigent-core', '{{SECRET_xuovh6qd}}', ''];

function tryToken(tok, idx, done) {
  const headers = tok ? { 'x-edigent-token': tok } : {};
  const req = http.request({ host: '127.0.0.1', port: 17803, path: '/api/agent/tools', headers }, res => {
    let b = ''; res.setEncoding('utf8'); res.on('data', c => b += c); res.on('end', () => {
      console.log('tok=' + JSON.stringify(tok) + ' => ' + res.statusCode + ' ' + b.slice(0, 60));
      if (res.statusCode === 200) {
        fs.writeFileSync('C:\\AI Video Studio工程参考\\unpacked\\agent_tools.json', b);
        console.log('[SUCCESS] saved. tools=' + (JSON.parse(b).tools || []).length);
      }
      done();
    });
  });
  req.on('error', () => done());
  req.end();
}

let i = 0;
function next() {
  if (i >= cands.length) { process.exit(0); }
  const t = cands[i++];
  tryToken(t, i, next);
}
setTimeout(next, 3000);
setTimeout(() => { console.log('[timeout]'); process.exit(2); }, 25000);
