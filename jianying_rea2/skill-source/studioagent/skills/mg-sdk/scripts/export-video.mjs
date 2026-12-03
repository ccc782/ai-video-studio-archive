import {spawn, spawnSync} from 'node:child_process';
import {constants, existsSync} from 'node:fs';
import {copyFile, mkdtemp, readFile, realpath, rm, stat} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import {packageMotionGraphic, deployedTools} from './package.mjs';
import {preflightCanvasInCef} from './cef-preflight.mjs';

const help = `Export a Canvas MG authoring project to MP4 (host CEF frames + deployed encoder)
  export-video.mjs --source output/animation.zip --out output/animation.mp4 [--audio music.wav] [--background '#000000']
Use the preview ZIP or pass a Canvas project directory to package it first.
Uses the packaged request dimensions, fps, frame_count and current params. Optional audio is padded/trimmed
to the video duration. Requires a scene.mjs project; legacy HTML uses the client export path.
Only run when the user explicitly requests video. Does not register assets or change the canvas.
`;

export async function reviewExportedVideo(path, env = process.env) {
  if (!env.HUBCLI_SDK_ENTRY) throw Object.assign(Error('视频审核通道不可用，请通过 Agent 合成视频'), {code:'c2v_review_unavailable'});
  const {createClient} = await import(env.HUBCLI_SDK_ENTRY);
  const receipt = await createClient({env}).invoke('media.reviewVideo', {request_id:crypto.randomUUID(), path});
  if (receipt.status !== 'succeeded' || receipt.data?.status !== 'passed') {
    const failure = receipt.errors?.[0];
    throw Object.assign(Error(failure?.message || '视频审核暂不可用，请稍后重试'), {
      code:failure?.code || 'c2v_review_unavailable', task_id:receipt.data?.task_id,
    });
  }
}

export async function exportCanvasVideo({source, output, audio, background = '#000000', signal}, env = process.env) {
  if (!process.versions.bun) throw Error('MG video export requires the deployed Host Bun');
  source = await realpath(resolve(source)); output = resolve(output);
  const fromArchive = (await stat(source)).isFile() && source.toLowerCase().endsWith('.zip');
  if (!fromArchive && !existsSync(join(source, 'scene.mjs'))) throw Error('MP4 export requires a Canvas scene.mjs project; use client export for legacy HTML');
  if (!output.endsWith('.mp4')) throw Error('MG video output must be a .mp4 file');
  if (existsSync(output)) throw Error('Output already exists: ' + output);
  if (!/^#[\da-fA-F]{6}$/.test(background)) throw Error('MP4 background must be an opaque RGB color');
  const tools = await deployedTools(env), sdkRoot = tools.runtimeRoot;
  const module = name => import(pathToFileURL(join(sdkRoot,'script/motion_graph',name)).href);
  const {loadBrowserTools,openBrowser} = await module('browser_tools.mjs');
  const {BrowserMotionGraphSurface} = await module('browser_surface.mjs');
  const {closeBrowser} = await module('browser_lifecycle.mjs');
  const browserTools = await loadBrowserTools(tools);
  const sdk = await import(pathToFileURL(join(sdkRoot, 'script/motion_graph/host_api.mjs')).href);
  const contract = createRequire(import.meta.url)(join(sdkRoot, 'resources/Resources/motiongraph/frame-runtime.js'));
  const ffmpeg = env.FFMPEG_BIN?.trim() || 'ffmpeg';
  const probe = spawnSync(ffmpeg, ['-hide_banner', '-encoders'], {encoding:'utf8', timeout:15000, windowsHide:true});
  if (probe.error || probe.status !== 0) throw Error('Cannot inspect deployed ffmpeg: ' + (probe.error?.message || probe.stderr));
  const encoder = ['libx264', 'h264_videotoolbox', 'h264_mf'].find(name => new RegExp('\\b' + name + '\\b').test(probe.stdout));
  if (!encoder) throw Error('Deployed ffmpeg has no supported H.264 encoder');
  signal?.throwIfAborted();
  const work = await mkdtemp(join(dirname(output), '.mg-video-'));
  let session, browser, child, done, stderr = '';
  const rgb = [1,3,5].map(start => parseInt(background.slice(start,start + 2),16));
  try {
    const archive = fromArchive ? source : join(work,'animation.zip');
    if (!fromArchive) await packageMotionGraphic({source,output:archive,signal}, tools);
    const packed = join(work,'package');
    await sdk.archive.restorePackage(archive,packed,await sdk.archive.inspectArchive(archive));
    const manifest = JSON.parse(await readFile(join(packed,'mg-package.json'),'utf8'));
    const request = contract.validateRequest(manifest.defaultRequest);
    if (request.schema !== 'lyra.mg-render.v1' || Object.keys(request.inputs ?? {}).length ||
        !existsSync(join(packed,'scene.mjs')) || !existsSync(join(packed,'mg-canvas-browser.mjs')))
      throw Error('Canvas MP4 export requires a packaged Canvas v1 frame source with no host inputs; use client export for legacy HTML');
    request.params = sdk.editor.describeEditor(manifest, request.params || {}).parameters;
    // Verify a supplied archive's actual frames rather than trusting its preflight metadata.
    if (fromArchive) await preflightCanvasInCef({source:packed,request,signal}, tools);
    browser = await openBrowser(browserTools);
    session = await BrowserMotionGraphSurface.open(browser,packed,request);
    const duration = request.frame_count / request.fps, temporary = join(work, 'video.mp4');
    const args = ['-hide_banner', '-loglevel', 'error', '-nostdin', '-f', 'rawvideo', '-pixel_format', 'rgba',
      '-video_size', `${request.width}x${request.height}`, '-framerate', String(request.fps), '-i', 'pipe:0'];
    if (audio) args.push('-i', await realpath(resolve(audio)));
    args.push('-map', '0:v:0');
    if (audio) args.push('-map', '1:a:0', '-af', 'apad', '-c:a', 'aac', '-ar', '48000', '-ac', '2');
    else args.push('-an');
    args.push('-c:v', encoder, '-b:v', '8M', '-pix_fmt', 'yuv420p', '-frames:v', String(request.frame_count),
      '-t', String(duration), '-movflags', '+faststart', temporary);
    child = spawn(ffmpeg, args, {windowsHide:true, stdio:['pipe', 'ignore', 'pipe'], signal});
    child.stderr.on('data', bytes => {stderr = (stderr + bytes).slice(-4000);});
    child.stdin.on('error', () => {}); // Write callbacks report early encoder exits below.
    done = new Promise(resolveDone => {
      child.once('error', error => resolveDone({error}));
      child.once('close', (code, exitSignal) => resolveDone({code, exitSignal}));
    });
    for (let index = 0; index < request.frame_count; index++) {
      signal?.throwIfAborted();
      await session.present(Math.ceil(index * 1e6 / request.fps));
      const {data:pixels} = await browserTools.decodePNG(await session.capture());
      // Composite the CEF RGBA result on the requested opaque export background.
      for (let offset = 0; offset < pixels.length; offset += 4) {
        const alpha = pixels[offset + 3] / 255;
        for (let channel = 0; channel < 3; channel++)
          pixels[offset + channel] = Math.round(pixels[offset + channel] * alpha + rgb[channel] * (1 - alpha));
        pixels[offset + 3] = 255;
      }
      await new Promise((resolveWrite, reject) => child.stdin.write(
        Buffer.from(pixels.buffer, pixels.byteOffset, pixels.byteLength), error => error ? reject(error) : resolveWrite()));
    }
    child.stdin.end();
    const result = await done;
    if (result.error || result.code !== 0) throw result.error || Error(`ffmpeg exited with ${result.code ?? result.exitSignal}`);
    if (!(await stat(temporary)).size) throw Error('ffmpeg produced an empty MP4');
    signal?.throwIfAborted();
    await reviewExportedVideo(temporary, env);
    signal?.throwIfAborted();
    await copyFile(temporary, output, constants.COPYFILE_EXCL);
    return {status:'succeeded', path:output, width:request.width, height:request.height, fps:request.fps,
      frameCount:request.frame_count, durationSec:duration, encoder, renderer:'cef'};
  } catch (error) {
    child?.kill('SIGKILL');
    if (done) await done;
    throw Object.assign(Error(`${error.message}${stderr.trim() ? '\nffmpeg: ' + stderr.trim() : ''}`, {cause:error}),
      {code:error.code, task_id:error.task_id});
  } finally {
    try {await session?.close();}
    finally {try {await closeBrowser(browser);} finally {await rm(work, {recursive:true, force:true});}}
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  process.once('SIGINT', cancel); process.once('SIGTERM', cancel);
  try {
    const {values} = parseArgs({options:{source:{type:'string'}, out:{type:'string'}, audio:{type:'string'},
      background:{type:'string'}, help:{type:'boolean'}}});
    if (values.help) console.log(help);
    else {
      if (!values.source || !values.out) throw Error(help);
      console.log(JSON.stringify(await exportCanvasVideo({source:values.source, output:values.out,
        audio:values.audio, background:values.background, signal:controller.signal})));
    }
  } catch (error) {
    console.error(JSON.stringify({status:'failed', error:error.message, code:error.code, task_id:error.task_id})); process.exitCode = 1;
  } finally {process.removeListener('SIGINT', cancel); process.removeListener('SIGTERM', cancel);}
}
