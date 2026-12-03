// Canvas authoring semantics used by the CEF preflight and browser playback package.
export function randomFor(seed = 123456789) {
  let value = seed >>> 0;
  return () => {value = (Math.imul(value, 1664525) + 1013904223) >>> 0; return value / 4294967296;};
}

export async function openCanvasScene(scene, request, api) {
  if (typeof scene.render !== 'function' || (scene.setup !== undefined && typeof scene.setup !== 'function'))
    throw Error('Canvas scene requires render(frame) and optional setup(api)');
  const config = scene.config || {};
  if (!Number.isSafeInteger(request.frame_count) || request.frame_count < 1) throw Error('Invalid Canvas frame count');
  const width = config.width ?? request.width, height = config.height ?? request.height;
  if (![width, height].every(value => Number.isSafeInteger(value) && value >= 2 && value <= 4096))
    throw Error('Invalid Canvas scene design dimensions');
  const canvas = api.createCanvas(request.width, request.height);
  const parameters = JSON.parse(JSON.stringify(request.params || {}));
  const state = await scene.setup?.({...api, width, height, fps:request.fps, frameCount:request.frame_count, config,
    params:parameters, random:randomFor(request.seed)});
  return {
    canvas,
    async present(index) {
      if (!Number.isSafeInteger(index) || index < 0 || index >= request.frame_count) throw Error('Invalid Canvas frame index');
      // Recreate the context state, not the scene state, on every arbitrary seek.
      canvas.width = request.width; canvas.height = request.height;
      const ctx = canvas.getContext('2d');
      ctx.scale(request.width / width, request.height / height);
      await scene.render({ctx, time:index / request.fps, frame:index, index, width, height,
        fps:request.fps, frameCount:request.frame_count, progress:index / Math.max(1, request.frame_count - 1),
        config, params:parameters, state, random:randomFor((request.seed ?? 123456789) + index)});
      if (canvas.width !== request.width || canvas.height !== request.height) throw Error('Scene changed Canvas output dimensions');
    },
    async dispose() {await scene.dispose?.(state);},
  };
}
