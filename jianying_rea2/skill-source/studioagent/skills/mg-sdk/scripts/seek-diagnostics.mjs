import {mkdtemp,writeFile} from 'node:fs/promises';
import {join} from 'node:path';

// Only invoked after the stable retry also fails. Use a new directory for each failure.
export async function saveSeekComparison(directory, expected, actual, decode) {
  const root = await mkdtemp(join(directory,'mg-seek-diff-'));
  const forward = join(root,'forward.png'), repeated = join(root,'repeated.png');
  await Promise.all([writeFile(forward,expected),writeFile(repeated,actual)]);
  let a, b;
  try {a = await decode(expected); b = await decode(actual);}
  catch (error) {return {forward,repeated,diagnosticError:error.message};}
  if (a.width !== b.width || a.height !== b.height) return {forward,repeated,dimensionsMatch:false};
  let changedPixels = 0, maxChannelDelta = 0;
  for (let i=0; i<a.data.length; i+=4) {
    let delta = 0;
    for (let ch=0; ch<4; ch++) delta = Math.max(delta,Math.abs(a.data[i+ch]-b.data[i+ch]));
    if (delta) changedPixels++;
    maxChannelDelta = Math.max(delta,maxChannelDelta);
  }
  return {forward,repeated,width:a.width,height:a.height,changedPixels,maxChannelDelta};
}
