import {copyFile, link, lstat, mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile} from 'node:fs/promises';
import {constants} from 'node:fs';
import {createRequire} from 'node:module';
import {basename, dirname, isAbsolute, join, resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import {createHash} from 'node:crypto';
import {deployedCefTools as deployedTools} from './renderer-tools.mjs';
export {deployedTools};
import {packageCanvasSource} from './canvas-package.mjs';
import {attachAuthoring} from './authoring.mjs';
import {adaptCanvasBrowserSource} from './canvas-browser-package.mjs';
import {parameterPlan,inspectParameterFrames} from './parameter-preview.mjs';
import {reviewFramePlan} from './review-frames.mjs';

const help = `Standard MG source package (HTML or Canvas source, rendered by host CEF, no MP4)
  package.mjs template --out mg-source [--renderer browser|native-canvas]
  package.mjs pack --source mg-source --out output/animation-v1.zip [--frames output/keyframes-v1 [--review-moments moments.json]] [--authoring metadata.json] [--silent]
Review moments: up to six {timeSeconds,kind:"hold"|"transition",label} entries in a JSON array.
Default template: index.html implements window.__LYRA_MG_SOURCE__ for offline CEF.
Use browser for DOM/CSS/SVG, WebGL/Three.js, 3D, holographic HUD and shader/post-processing.
Use native-canvas for pure Canvas 2D; scene.mjs exports optional config/setup and render(frame).
request.json declares
width, height, fps, frame_count, params, inputs:{} and seed (lyra.mg-render.v1).
Optional parameter-schema.json / editor.json expose editable node parameters.
Canvas modules use a browser adapter; CEF validates all frames, seek, pause, fresh instances and editable parameters.
The packager emits HTML and a browser adapter for existing MG playback. No npm install.
HTML projects validate every frame in the host offline renderer and retain authoring/project snapshots.
--authoring retains canvas-node authoring metadata and source; --silent ignores undeclared audio assets. Do not mix the two entries.
Checkout metadata defaults to the adjacent <sourceDirectory>.authoring.json; --authoring overrides it. Stored audioChoice=silent preserves silent delivery.
Outputs are never overwritten. Keep source, cues and CREDITS in the task workspace.
Pack requires CUSTOM_AGENT_TEMP_DIR. All sources require the running PC CEF host. No Bun Canvas or standalone Chromium fallback.
`;

export async function createTemplate(output, {renderer = 'browser'} = {}) {
  if (!['browser', 'native-canvas'].includes(renderer)) throw Error('Use --renderer browser or native-canvas');
  await mkdir(output); // An existing project is never replaced.
  if (renderer === 'native-canvas') await copyFile(new URL('../assets/scene.mjs', import.meta.url), join(output, 'scene.mjs'), constants.COPYFILE_EXCL);
  for (const name of [...(renderer === 'browser' ? ['index.html'] : []), 'request.json', 'parameter-schema.json', 'editor.json']) {
    await writeFile(join(output, name), await readFile(new URL('../assets/browser/' + name, import.meta.url)), {flag:'wx'});
  }
  return {sourceDir:output};
}

async function optionalJson(root, name) {
  try {return JSON.parse(await readFile(join(root, name), 'utf8'));}
  catch (error) {if (error.code !== 'ENOENT') throw error;}
}

export async function packageMotionGraphic({source, output, frames, reviewMoments, authoring, silent = false, signal, validationPolicy = 'strict'}, tools) {
  signal?.throwIfAborted();
  if (!['strict', 'playable'].includes(validationPolicy)) throw Error('Unknown MG validation policy');
  if (!output.endsWith('.zip')) throw Error('MG output must be a .zip file');
  if (reviewMoments !== undefined && !frames) throw Error('--review-moments requires --frames');
  for (const path of [output, frames].filter(Boolean)) {
    try {await lstat(path); throw Error('Output already exists: ' + path);}
    catch (error) {if (error.code !== 'ENOENT') throw error;}
  }
  const native = await lstat(join(source, 'scene.mjs')).then(() => true, error => {if (error.code === 'ENOENT') return false; throw error;});
  tools ??= await deployedTools();
  if (tools.renderer !== 'cef') throw Error('PC MG packaging requires the host CEF renderer');
  const sdkDir = join(tools.runtimeRoot, 'script/motion_graph');
  const sdk = await import(pathToFileURL(join(sdkDir, 'host_api.mjs')).href);
  const {inspectSourceDirectory} = await import(pathToFileURL(join(sdkDir, 'source_inventory.mjs')).href);
  const sourceDirectory = await realpath(source);
  authoring ??= await optionalJson(dirname(sourceDirectory), basename(sourceDirectory) + '.authoring.json');
  silent ||= authoring?.audioChoice === 'silent';
  const inventory = await inspectSourceDirectory(sourceDirectory, {ignoreDevelopment:true});
  const work = await mkdtemp(join(dirname(output), '.mg-package-'));
  try {
    // 参数、作者文件和 SDK 适配使用同一快照，防止晚读原目录混入另一轮编辑。
    const snapshot = join(work, 'source'); await mkdir(snapshot);
    for (const file of inventory.files) {
      const bytes = await readFile(join(sourceDirectory, file.path));
      if (createHash('sha256').update(bytes).digest('hex') !== file.sha256) throw Error('MG source changed while preparing');
      await mkdir(dirname(join(snapshot, file.path)), {recursive:true});
      await writeFile(join(snapshot, file.path), bytes, {flag:'wx'});
    }
    const request = JSON.parse(await readFile(join(snapshot, 'request.json'), 'utf8'));
    const reviewFrames = reviewMoments === undefined ? undefined : reviewFramePlan(request, reviewMoments, 6);
    const sampleIndices = reviewFrames?.map(frame => frame.index);
    createRequire(import.meta.url)(join(tools.runtimeRoot, 'resources/Resources/motiongraph/frame-runtime.js')).validateRequest(request);
    if (request.schema !== 'lyra.mg-render.v1' || Object.keys(request.inputs ?? {}).length)
      throw Error('Canvas MG requires a v1 frame source and no host inputs');
    const parameterSchema = await optionalJson(snapshot, 'parameter-schema.json');
    const editor = await optionalJson(snapshot, 'editor.json');
    if (native) {
      const {output:packageDir, frames:stagedFrames, receipt} = await packageCanvasSource({
        source:snapshot, output:join(work,'package'), frames:frames ? join(work,'keyframes') : undefined, sampleIndices, inventory, request, signal, validationPolicy, diagnosticRoot:dirname(output),
        parameterSchema, editor, tools,
        sdk:{...sdk, moduleURL:pathToFileURL(join(sdkDir, 'host_api.mjs')).href}});
      if ((await inspectSourceDirectory(snapshot)).content_hash !== inventory.content_hash)
        throw Error('MG source snapshot changed during native preflight');
      let savedAuthoring;
      // Canvas-node generation opts into portable authoring and declared audio;
      // the main Agent's default native package keeps its existing shape.
      if (authoring !== undefined) {
        const {resolveSourceAudio} = await import(pathToFileURL(join(sdkDir, 'source_audio.mjs')).href);
        const {attachAudio} = await import(pathToFileURL(join(sdkDir, 'audio_package.mjs')).href);
        const audio = await resolveSourceAudio(snapshot, inventory.files, silent ? {silent:true} : undefined);
        await attachAudio(packageDir, audio);
        savedAuthoring = await attachAuthoring(packageDir, snapshot, {...authoring, ...(silent ? {audioChoice:'silent'} : {})});
        await sdk.contract.validatePackage(packageDir);
      }
      const archive = join(work, 'package.zip');
      const identity = await sdk.archive.archivePackage(packageDir, archive);
      if ((await inspectSourceDirectory(sourceDirectory, {ignoreDevelopment:true})).content_hash !== inventory.content_hash)
        throw Error('MG source changed during packaging');
      if (frames) {
        await mkdir(frames);
        for (const name of await readdir(stagedFrames)) await copyFile(join(stagedFrames, name), join(frames, name), constants.COPYFILE_EXCL);
      }
      signal?.throwIfAborted();
      await publish(archive, output);
      return {archive:output, sourceDirectory, sourceHash:inventory.content_hash, width:request.width, height:request.height,
        fps:request.fps, frameCount:request.frame_count, contentHash:identity.content_hash,
        renderer:'cef', checks:receipt.checks, preflight:receipt, visualReview:{status:'not_reviewed'}, ...(savedAuthoring ? {authoring:savedAuthoring} : {}), ...(frames ? {frames} : {}), ...(reviewFrames ? {reviewFrames} : {})};
    }
    // Only the canvas-node entry opts into playable delivery. Main Agent packaging
    // retains the SDK's strict seek/pause/reload checks by default.
    const packageDir = join(work, 'package');
    if (editor && parameterSchema) sdk.editor.describeEditor({editor,parameterSchema,defaultRequest:request},request.params ?? {});
    const adaptSource = validationPolicy === 'playable' ? adaptCanvasBrowserSource : sdk.adaptSource;
    const result = await adaptSource({sourceDir:snapshot, output:packageDir, render:request,
      ...(silent ? {audioChoice:{silent:true}} : {}),
      ...(validationPolicy === 'playable' ? {signal} : {}),
      tools});
    if (result.kind !== 'package') throw Error(result.capabilities.reason || 'Source does not implement the MG frame contract');
    const manifestPath = join(packageDir, 'mg-package.json');
    const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
    if (parameterSchema) manifest.parameterSchema = parameterSchema;
    if (editor) manifest.editor = editor;
    // 仅记录源码内容身份，不将本机路径或额外作者工程写进播放包。
    manifest.authoringSourceHash = inventory.content_hash;
    const description = sdk.editor.describeEditor(manifest, request.params ?? {});
    await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
    await sdk.contract.validatePackage(packageDir);
    const stagedFrames = frames ? join(work, 'keyframes') : undefined;
    let parameterEffects;
    {
      const {openBrowser,loadBrowserTools} = await import(pathToFileURL(join(sdkDir,'browser_tools.mjs')).href);
      const {BrowserMotionGraphSurface} = await import(pathToFileURL(join(sdkDir, 'browser_surface.mjs')).href);
      const {closeBrowser} = await import(pathToFileURL(join(sdkDir, 'browser_lifecycle.mjs')).href);
      const browserTools = await loadBrowserTools(tools);
      const browser = await openBrowser(browserTools);
      let surface;
      try {
        if (stagedFrames) await mkdir(stagedFrames);
        surface = await BrowserMotionGraphSurface.open(browser, packageDir, request);
        const forwardHashes = stagedFrames ? new Map() : undefined, plan = parameterPlan(description);
        const samples = new Set(sampleIndices ?? [0, Math.floor(request.frame_count / 2), request.frame_count - 1]);
        // 首中尾截图不能覆盖动画中途的异常；不导出截图时也必须验证完整播放序列。
        for (let index = 0; index < request.frame_count; index++) {
          signal?.throwIfAborted();
          // 预览用 floor(timeUs * fps / 1e6) 取帧，向上取整保证非整数微秒帧不会退一帧。
          const timeUs = Math.ceil(index * 1e6 / request.fps);
          try {await surface.present(timeUs);}
          catch (error) {throw Error(`MG browser preflight failed [frame=${index}, timeUs=${timeUs}]: ${error.message}`, {cause:error});}
          if (stagedFrames && samples.has(index)) {
            const png = await surface.capture();
            forwardHashes.set(index,createHash('sha256').update(png).digest('hex'));
            await writeFile(join(stagedFrames,`frame-${index}.png`),png,{flag:'wx'});
          }
        }
        await surface.close(); surface = undefined;
        parameterEffects = await inspectParameterFrames({plan, forwardHashes,
          request:{...request,params:description.parameters}, indices:[...samples], signal,
          open:variant => BrowserMotionGraphSurface.open(browser,packageDir,variant), decode:browserTools.decodePNG});
      } finally {try {await surface?.close();} finally {await closeBrowser(browser);}}
    }
    const savedAuthoring = await attachAuthoring(packageDir, snapshot, {...authoring,...(silent ? {audioChoice:'silent'} : {})});
    await sdk.contract.validatePackage(packageDir);
    const archive = join(work, 'package.zip');
    const identity = await sdk.archive.archivePackage(packageDir, archive);
    if ((await inspectSourceDirectory(sourceDirectory, {ignoreDevelopment:true})).content_hash !== inventory.content_hash)
      throw Error('MG source changed during packaging');
    // Atomic no-clobber publication, including a concurrent creator of the output path.
    if (frames) await mkdir(frames);
    try {
      if (frames) for (const name of await readdir(stagedFrames))
        await copyFile(join(stagedFrames, name), join(frames, name), constants.COPYFILE_EXCL);
      await publish(archive, output);
    } catch (error) {
      if (frames) await rm(frames, {recursive:true, force:true});
      throw error;
    }
    const checks = [...new Set([...(manifest.importCapabilities?.checks ?? []), 'all-frames'])];
    return {archive:output, sourceDirectory, sourceHash:inventory.content_hash, width:request.width, height:request.height, fps:request.fps,
      frameCount:request.frame_count, contentHash:identity.content_hash,
      renderer:'cef', visualReview:{status:'not_reviewed'}, preflight:{ok:true,host:'cef',renderer:'cef',renderedFrames:request.frame_count,checks,parameterEffects,
        ...(manifest.importCapabilities?.qualityChecksSkipped ? {qualityChecksSkipped:manifest.importCapabilities.qualityChecksSkipped} : {}),
        scope:validationPolicy === 'playable'
          ? 'PC CEF all-frame execution and keyframes; pixel equality is not required for canvas delivery'
          : 'PC CEF all-frame execution, sampled seek/pause/reload validation and keyframes; full-duration pixel review is separate'},
      checks, authoring:savedAuthoring, ...(frames ? {frames} : {}), ...(reviewFrames ? {reviewFrames} : {})};
  } finally {await rm(work, {recursive:true, force:true});}
}

async function publish(source, output) {
  try {await link(source, output);}
  catch (error) {
    if (!['ENOTSUP', 'EOPNOTSUPP', 'ENOSYS', 'EXDEV', 'EPERM'].includes(error.code)) throw error;
    await copyFile(source, output, constants.COPYFILE_EXCL);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let operation = process.argv[2];
  try {
    const {positionals, values} = parseArgs({allowPositionals:true, options:{
      help:{type:'boolean'}, out:{type:'string'}, source:{type:'string'}, frames:{type:'string'}, 'review-moments':{type:'string'}, authoring:{type:'string'}, silent:{type:'boolean'}, renderer:{type:'string'}}});
    operation = positionals[0];
    if (values.help || !positionals.length) console.log(help);
    else {
      if (!values.out) throw Error('--out is required');
      if (values['review-moments'] !== undefined && (positionals[0] !== 'pack' || !values.frames))
        throw Error('--review-moments requires pack with --frames');
      if (values.renderer !== undefined && positionals[0] !== 'template') throw Error('--renderer is only supported for template; pack uses the existing source entry');
      const output = resolve(values.out);
      if (positionals[0] === 'pack' && values.source) {
        if (!process.env.CUSTOM_AGENT_TEMP_DIR || !isAbsolute(process.env.CUSTOM_AGENT_TEMP_DIR))
          throw Error('MG packager requires an absolute task temporary directory (CUSTOM_AGENT_TEMP_DIR)');
      }
      const result = positionals[0] === 'template' ? await createTemplate(output, {renderer:values.renderer})
        : positionals[0] === 'pack' && values.source ? await packageMotionGraphic({source:resolve(values.source), output, silent:values.silent,
          ...(values['review-moments'] !== undefined ? {reviewMoments:JSON.parse(await readFile(values['review-moments'],'utf8'))} : {}),
          ...(values.frames ? {frames:resolve(values.frames)} : {}),
          ...(values.authoring ? {authoring:JSON.parse(await readFile(resolve(values.authoring),'utf8'))} : {})})
        : (() => {throw Error('Use template or pack --source');})();
      console.log(JSON.stringify({schema:'custom-agent.mg-package.v1', operation, receiptContext:process.env.CUSTOM_AGENT_MG_RECEIPT_CONTEXT, status:'succeeded', ...result}));
    }
  } catch (error) {console.error(JSON.stringify({schema:'custom-agent.mg-package.v1',operation,receiptContext:process.env.CUSTOM_AGENT_MG_RECEIPT_CONTEXT,status:'failed',error:error.message,
    ...(error.issues ? {code:error.code,issues:error.issues} : {}), ...(error.seekRecheck ? {seekRecheck:error.seekRecheck,check:error.check,frame:error.frame} : {}),
    ...(error.comparison ? {comparison:error.comparison} : {}), ...(error.diagnosticError ? {diagnosticError:error.diagnosticError} : {})})); process.exitCode = 1;}
}
