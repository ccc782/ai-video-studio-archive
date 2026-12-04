'use strict';
// 验证解密产物能否被 V8 cachedData 接受（需带 server.js 的两个 flag）
// 用法: node verify_core.js <out.cached> <sourcePadLen>
const fs = require('node:fs');
const vm = require('node:vm');
const v8 = require('node:v8');
v8.setFlagsFromString('--no-lazy');
v8.setFlagsFromString('--no-flush-bytecode');
const [file, padLen] = process.argv.slice(2);
const code = fs.readFileSync(file);
const script = new vm.Script(' '.repeat(Number(padLen)), { cachedData: code, filename: 'edigent' });
console.log(JSON.stringify({
  file,
  node: process.version,
  v8: v8.getHeapStatistics ? process.versions.v8 : undefined,
  cachedDataRejected: script.cachedDataRejected,
  accepted: !script.cachedDataRejected
}, null, 2));
process.exit(script.cachedDataRejected ? 1 : 0);
