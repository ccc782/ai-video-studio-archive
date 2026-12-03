import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {createCanvasSession} from './canvas-session.mjs';

// Only the task's Shell invokes this child; never execute author code in the server.
// VM API reduction is defense in depth, not an OS sandbox for hostile JavaScript.
async function verify(job) {
  const session = await createCanvasSession(job.source);
  const hash = bytes => createHash('sha256').update(bytes).digest('hex');
  const request = job.request;
  const indices = [...new Set([0, Math.floor(request.frame_count / 2), request.frame_count - 1])];
  let current = await session(request);
  const capture = () => current.canvas.getContext('2d').getImageData(0, 0, request.width, request.height).data;
  const expected = new Map();
  try {
    if (job.frames) await mkdir(job.frames);
    for (let index = 0; index < request.frame_count; index++) {
      await current.present(index);
      if (indices.includes(index)) {
        expected.set(index, hash(capture()));
        if (job.frames) await writeFile(join(job.frames, `frame-${index}.png`), await current.canvas.encode('png'), {flag:'wx'});
      }
    }
    for (const index of [...indices].reverse()) {
      await current.present(index);
      if (hash(capture()) !== expected.get(index)) throw Error('Canvas backward seek is not repeatable');
    }
    const paused = hash(capture());
    await new Promise(resolve => setTimeout(resolve, 100));
    if (paused !== hash(capture())) throw Error('Canvas output changes while paused');
    await current.dispose(); current = await session(request);
    for (const index of indices) {
      await current.present(index);
      if (hash(capture()) !== expected.get(index)) throw Error('Canvas fresh instance is not repeatable');
    }
    for (const params of job.parameterVariants) {
      await current.dispose(); current = await session({...request, params});
      for (const index of indices) await current.present(index);
    }
    return {host:'bun-napi-canvas', renderedFrames:request.frame_count, parameterVariants:job.parameterVariants.length,
      checks:['all-frames', 'first-middle-last-backward-seek', 'pause-stability', 'fresh-instance-parity', 'parameter-contract'],
      scope:'Native Canvas execution only; browser playback and font appearance require separate validation'};
  } finally {await current.dispose();}
}

try {
  const job = JSON.parse(await readFile(process.argv[2], 'utf8'));
  const receipt = await verify(job);
  await writeFile(process.argv[3], JSON.stringify({ok:true, ...receipt}), {flag:'wx'});
} catch (error) {
  console.error(String(error.message).slice(0, 2000)); process.exitCode = 1;
}
