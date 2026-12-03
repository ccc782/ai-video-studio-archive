const fs = require('node:fs'), crypto = require('node:crypto'), vm = require('node:vm'), v8 = require('node:v8'), http = require('node:http');
v8.setFlagsFromString('--no-lazy'); v8.setFlagsFromString('--no-flush-bytecode');
const MYTOK = '鎺㈤拡TOKEN123';
process.env.EDIGENT_TOKEN = MYTOK;
process.env.EDIGENT_PORT = '17802';
process.env.EDIGENT_TURN = 'probe';
process.env.EDIGENT_OPEN = '1';

// hook fs.readFileSync: rewrite account.json token to our known token, fix signature check by making lic ok
const origRead = fs.readFileSync;
fs.readFileSync = function(p, ...a) {
  let r = origRead.call(this, p, ...a);
  if (String(p).includes('account.json')) {
    try {
      let s = r.toString('utf8');
      s = s.replace(/"token":"[^"]*"/, '"token":"' + MYTOK + '"');
      return Buffer.from(s, 'utf8');
    } catch(e) {}
  }
  return r;
};

const raw = origRead('D:\\Edigent\\engine\\core.bin');
const len = raw.readUInt32LE(4), iv = raw.subarray(8, 24);
const key = crypto.createHash('sha256').update('edigent-core|' + iv.toString('hex') + '|' + len).digest();
const d = crypto.createDecipheriv('aes-256-ctr', key, iv);
const code = Buffer.concat([d.update(raw.subarray(24, raw.length - 64)), d.final()]);
const script = new vm.Script(' '.repeat(len), { cachedData: code, filename: 'edigent' });
const fn = script.runInThisContext();
try { fn(require, module, 'D:\\Edigent\\server.js', 'D:\\Edigent', 'D:\\Edigent'); console.log('invoked OK'); }
catch (e) { console.log('ERR', e.message); }

setTimeout(() => {
  const req = http.request({ host: '127.0.0.1', port: 17802, path: '/api/agent/tools', headers: { 'x-edigent-token': MYTOK } }, res => {
    let b=''; res.setEncoding('utf8'); res.on('data',c=>b+=c); res.on('end',()=>{
      console.log('TOOLS status', res.statusCode, 'len', b.length);
      fs.writeFileSync('C:\\AI Video Studio宸ョ▼鍙傝€僜\unpacked\\agent_tools.json', b);
      try { const j=JSON.parse(b); console.log('count',(j.tools||[]).length); (j.tools||[]).forEach(t=>console.log(' -',t.name,'|',(t.description||'').slice(0,60))); }
      catch(e){ console.log(b.slice(0,600)); }
      process.exit(0);
    });
  });
  req.on('error',e=>{console.log('REQERR',e.message);process.exit(1);});
  req.end();
}, 3500);
setTimeout(()=>{console.log('timeout');process.exit(2);}, 25000);

