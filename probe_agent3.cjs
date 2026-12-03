const fs = require('node:fs'), crypto = require('node:crypto'), vm = require('node:vm'), v8 = require('node:v8'), http = require('node:http');
v8.setFlagsFromString('--no-lazy'); v8.setFlagsFromString('--no-flush-bytecode');
const MYTOK = 'PROBETOKEN123xyz';
process.env.EDIGENT_TOKEN = MYTOK;
process.env.EDIGENT_PORT = '17802';
process.env.EDIGENT_TURN = 'probe';
process.env.EDIGENT_OPEN = '1';

function patch(buf, p) {
  if (!String(p).includes('account.json')) return buf;
  try {
    let s = buf.toString('utf8');
    s = s.replace(/"token"\s*:\s*"[^"]*"/, '"token":"' + MYTOK + '"');
    console.log('[hook] account.json token patched');
    return Buffer.from(s, 'utf8');
  } catch (e) { return buf; }
}
const origSync = fs.readFileSync;
fs.readFileSync = function (p, ...a) { return patch(origSync.call(this, p, ...a), p); };
const origAsync = fs.readFile;
fs.readFile = function (p, ...a) {
  const r = origAsync.call(this, p, ...a);
  if (a.length && typeof a[a.length - 1] === 'function') {
    const cb = a[a.length - 1];
    a[a.length - 1] = (e, d) => cb(e, e ? d : patch(d, p));
    return origAsync.call(this, p, ...a);
  }
  return r;
};
if (fs.promises) {
  const pr = fs.promises.readFile;
  fs.promises.readFile = async function (p, ...a) { return patch(await pr.call(this, p, ...a), p); };
}

const raw = origSync('D:\\Edigent\\engine\\core.bin');
const len = raw.readUInt32LE(4), iv = raw.subarray(8, 24);
const key = crypto.createHash('sha256').update('edigent-core|' + iv.toString('hex') + '|' + len).digest();
const d = crypto.createDecipheriv('aes-256-ctr', key, iv);
const code = Buffer.concat([d.update(raw.subarray(24, raw.length - 64)), d.final()]);
const script = new vm.Script(' '.repeat(len), { cachedData: code, filename: 'edigent' });
const fn = script.runInThisContext();
try { fn(require, module, 'D:\\Edigent\\server.js', 'D:\\Edigent', 'D:\\Edigent'); console.log('[ok] core invoked'); }
catch (e) { console.log('[err] core', e.message); }

function query(path, outName, cb) {
  const req = http.request({ host: '127.0.0.1', port: 17802, path, headers: { 'x-edigent-token': MYTOK } }, res => {
    let b = ''; res.setEncoding('utf8'); res.on('data', c => b += c); res.on('end', () => {
      console.log('[res]', path, res.statusCode, 'len', b.length);
      fs.writeFileSync(outName, b);
      if (cb) cb(b, res.statusCode);
    });
  });
  req.on('error', e => { console.log('[reqerr]', e.message); if (cb) cb('', 0); });
  req.end();
}

setTimeout(() => {
  query('/api/agent/tools', 'C:\\AI Video Studio工程参考\\unpacked\\agent_tools.json', (b, st) => {
    try {
      const j = JSON.parse(b);
      const tools = j.tools || [];
      console.log('[tools] count', tools.length);
      tools.forEach(t => console.log('  -', t.name, '|', (t.description || '').slice(0, 90)));
    } catch (e) { console.log('[parse]', b.slice(0, 300)); }
    process.exit(0);
  });
}, 3500);
setTimeout(() => { console.log('[timeout]'); process.exit(2); }, 25000);
