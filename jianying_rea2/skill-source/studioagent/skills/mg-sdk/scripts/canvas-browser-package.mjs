import {cp, lstat, mkdtemp, readFile, realpath, rename, rm, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {basename, dirname, isAbsolute, join, relative, sep} from 'node:path';
import {pathToFileURL} from 'node:url';

const qualityChecksSkipped = [
  'first-middle-last-backward-seek', 'paused-frame-stability', 'fresh-session-parity',
];

async function absent(path) {
  try {await lstat(path);}
  catch (error) {if (error.code === 'ENOENT') return; throw error;}
  throw Error('MG adapter output already exists: ' + path);
}

async function optionalJson(root, path, contained) {
  try {
    const file = await contained(root, path);
    if ((await lstat(file)).size > 1024 * 1024) throw Error('Animation metadata exceeds the size limit');
    return JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {if (error.code !== 'ENOENT') throw error;}
}

function injectHead(html, script) {
  if (/<head(?:\s[^>]*)?>/i.test(html)) return html.replace(/<head(?:\s[^>]*)?>/i, head => head + script);
  return html.replace(/^(\s*<!doctype[^>]*>)?/i, prefix => prefix +
    '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' + script + '</head>');
}

async function bounded(promise) {
  let timer;
  try {
    return await Promise.race([promise, new Promise((_, reject) => {
      timer = setTimeout(() => reject(Object.assign(Error('Animation capability inspection timed out; check the entry and dependencies'),
        {code:'probe_timeout'})), 30000);
    })]);
  } finally {clearTimeout(timer);}
}

/** 画布专用 HTML 适配：复用 SDK 捕获/音轨契约，像素确定性不作为交付门槛；完整帧执行由调用方验证。 */
export async function adaptCanvasBrowserSource({sourceDir, output, render, audioChoice, tools, signal}) {
  signal?.throwIfAborted();
  if (tools?.renderer !== 'cef') throw Error('Canvas browser packaging requires the host CEF renderer');
  if (![sourceDir, output].every(value => typeof value === 'string' && isAbsolute(value)))
    throw Error('Absolute source/output required');
  const sourceStat = await lstat(sourceDir);
  if (!sourceStat.isDirectory() || sourceStat.isSymbolicLink()) throw Error('MG adapter source must be a regular directory');
  sourceDir = await realpath(sourceDir);
  const parent = await realpath(dirname(output)), part = relative(sourceDir, parent);
  if (!part || (part !== '..' && !part.startsWith('..' + sep) && !isAbsolute(part)))
    throw Error('MG adapter output must be outside source');
  await absent(output);

  const sdkDir = join(tools.runtimeRoot, 'script/motion_graph');
  const sdk = name => import(pathToFileURL(join(sdkDir, name)).href);
  const [{inspectSourceDirectory}, {resolveSourceAudio, validateSourceAudioChoice}, {contained}] = await Promise.all([
    sdk('source_inventory.mjs'), sdk('source_audio.mjs'), sdk('render_frames.mjs'),
  ]);
  validateSourceAudioChoice(audioChoice);
  const inventory = await inspectSourceDirectory(sourceDir);
  if (inventory.files.some(file => file.path === 'mg-package.json')) {
    const {adaptSource} = await sdk('source_adapter.mjs');
    return adaptSource({sourceDir, output, render, audioChoice, tools});
  }
  await resolveSourceAudio(sourceDir, inventory.files, audioChoice);
  const project = await optionalJson(sourceDir, 'project.json', contained);
  const resourceRoot = typeof project?.resourceDirectory === 'string'
    ? dirname(await contained(sourceDir, project.resourceDirectory + '/index.html')) : sourceDir;
  const entryPath = resourceRoot === sourceDir ? inventory.entry : 'index.html';
  if (!entryPath) throw Object.assign(Error('No unique runnable HTML entry was found; build the frontend project first'), {code:'html_entry_missing'});
  const entryFile = await contained(resourceRoot, entryPath), root = dirname(entryFile), entry = basename(entryFile);
  const hint = render ?? await optionalJson(root, 'request.json', contained) ??
    (root !== sourceDir ? await optionalJson(sourceDir, 'request.json', contained) : undefined);
  const runtime = createRequire(import.meta.url)(join(tools.runtimeRoot, 'resources/Resources/motiongraph/frame-runtime.js'));
  const validateRequest = value => {
    if (value?.schema !== 'lyra.mg-render.v1' || Object.keys(value.inputs || {}).length)
      throw Error('Canvas MG requires a v1 frame source and no host inputs');
    return runtime.validateRequest(value);
  };
  if (hint) validateRequest(hint);

  const [{openBrowser, loadBrowserTools}, {openOfflinePage}, {closeBrowser}, {packFrameSource},
    {editorFromMGKit}, {attachEditor}, {attachAudio}, {validatePackage}] = await Promise.all([
    sdk('browser_tools.mjs'), sdk('offline_page.mjs'), sdk('browser_lifecycle.mjs'), sdk('pack_frame_source.mjs'),
    sdk('import_mgkit.mjs'), sdk('editor_sdk.mjs'), sdk('audio_package.mjs'), sdk('package_contract.mjs'),
  ]);
  const work = await mkdtemp(join(parent, '.mg-canvas-browser-'));
  const playback = join(work, 'source'), pending = join(work, 'package');
  let browser, page, result;
  try {
    try {
      const client = await readFile(join(sdkDir, 'source_capability_client.js'), 'utf8');
      const browserTools = await loadBrowserTools(tools);
      signal?.throwIfAborted();
      browser = await openBrowser(browserTools);
      page = await openOfflinePage(browser, {source:root, entry,
        viewport:{width:hint?.width || 1280, height:hint?.height || 720}, scripts:[client], signal});
      const probe = await bounded(page.evaluate(value => {
        try {return {ok:true, value:window.__LYRA_MG_AUTO__.inspect(value)};}
        catch (error) {return {ok:false, code:error.code || 'capability_probe_failed', message:error.message};}
      }, hint));
      if (!probe.ok) throw Object.assign(Error(probe.message), {code:probe.code});
      const detected = probe.value, request = validateRequest(detected.request);
      await page.close(); page = undefined;

      // 只改播放副本；作者工程保留原始入口，避免二编消费已注入的适配层。
      await cp(root, playback, {recursive:true});
      for (const name of ['mg-auto-source.js', 'mg-auto-start.js']) {
        try {await lstat(join(playback, name));}
        catch (error) {if (error.code === 'ENOENT') continue; throw error;}
        throw Object.assign(Error('The project uses a reserved SDK adaptation filename: ' + name), {code:'reserved_path'});
      }
      await writeFile(join(playback, 'mg-auto-source.js'), client, {flag:'wx'});
      const install = `(() => {const start=()=>window.__LYRA_MG_AUTO__.install(${JSON.stringify({profile:detected.profile})});` +
        `if(document.readyState==='complete')start();else addEventListener('load',start,{once:true});})();`;
      await writeFile(join(playback, 'mg-auto-start.js'), install, {flag:'wx'});
      const html = await readFile(join(playback, entry), 'utf8');
      if (entry !== 'index.html') await rm(join(playback, entry));
      await writeFile(join(playback, 'index.html'), injectHead(html, '<script src="mg-auto-source.js"></script>') +
        '\n<script src="mg-auto-start.js"></script>');
      const description = detected.shot ? editorFromMGKit(detected.shot) : undefined;
      signal?.throwIfAborted();
      await packFrameSource({schema:'lyra.mg-pack-frame-source.v1', sourceDir:playback, output:pending, render:request,
        ...(description ? {parameterSchema:description.parameterSchema} : {})}, {...browserTools, browser});
      signal?.throwIfAborted();
      const manifestPath = join(pending, 'mg-package.json');
      const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
      const capabilities = {schema:'lyra.mg-source-capabilities.v1', consumable:true, profile:detected.profile,
        checks:['offline-load', 'first-three-frames'], qualityChecksSkipped:[...qualityChecksSkipped],
        unverified:[...qualityChecksSkipped, 'mobile-webview-pixel-parity', 'full-duration-pixel-parity']};
      manifest.importCapabilities = capabilities;
      manifest.offlinePreflight = {host:'cef', pass:true,
        scope:'Offline initialization and first three frames only; the caller must validate all-frame execution before delivery',
        qualityChecksSkipped:[...qualityChecksSkipped]};
      await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
      await attachEditor(pending, description?.editor);
      await attachAudio(pending, await resolveSourceAudio(pending, manifest.files, audioChoice, manifest.audio));
      const receipt = await validatePackage(pending);
      result = {kind:'package', packagePath:output,
        manifest:JSON.parse(await readFile(manifestPath, 'utf8')), receipt, capabilities};
    } finally {try {await page?.close();} finally {await closeBrowser(browser);}}
    signal?.throwIfAborted();
    await absent(output);
    await rename(pending, output);
    return result;
  } finally {await rm(work, {recursive:true, force:true});}
}
