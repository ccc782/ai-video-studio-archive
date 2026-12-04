'use strict';
// 通用 core.bin 解密器：用法 node decrypt_core.js <core.bin> <out.cached>
// 密钥公式取自 Edigent server.js（v1.0.0 与 v1.0.3 一致）
const fs = require('node:fs');
const crypto = require('node:crypto');
const [input, output] = process.argv.slice(2);
if (!input || !output) { console.error('usage: node decrypt_core.js <core.bin> <out.cached>'); process.exit(1); }
const raw = fs.readFileSync(input);
if (raw.toString('latin1', 0, 4) !== 'EDG1') throw new Error('not EDG1 container');
const len = raw.readUInt32LE(4);
const iv = raw.subarray(8, 24);
const key = crypto.createHash('sha256').update('edigent-core|' + iv.toString('hex') + '|' + len).digest();
const d = crypto.createDecipheriv('aes-256-ctr', key, iv);
const code = Buffer.concat([d.update(raw.subarray(24, raw.length - 64)), d.final()]);
fs.writeFileSync(output, code);
console.log(JSON.stringify({
  input, output,
  inputSize: raw.length,
  sourcePadLen: len,
  iv: iv.toString('hex'),
  keyHex: key.toString('hex'),
  decryptedSize: code.length,
  headHex: code.subarray(0, 32).toString('hex'),
  tailHex: code.subarray(-32).toString('hex')
}, null, 2));
