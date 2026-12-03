import {copyFile, mkdir, writeFile} from 'node:fs/promises';
import {join, dirname} from 'node:path';
import {CanvasSeekMismatch, preflightCanvasInCef} from './cef-preflight.mjs';

import {parameterPlan} from './parameter-preview.mjs';

// Each attempt owns its package and keyframes. The caller only publishes the selected pair.
export async function packageCanvasSource(options) {
  try {
    const receipt = await buildCanvasCandidate(options);
    return {output:options.output, frames:options.frames, receipt};
  } catch (error) {
    if (!(error instanceof CanvasSeekMismatch)) throw error;
    options.signal?.throwIfAborted();
    const output = options.output + '-stable';
    const frames = options.frames && options.frames + '-stable';
    const seekRecheck = {mode:'stable-2d', check:error.check, frame:error.frame};
    try {
      const receipt = await buildCanvasCandidate({...options, output, frames}, seekRecheck);
      return {output, frames, receipt};
    } catch (retryError) {
      if (retryError instanceof CanvasSeekMismatch) {
        retryError.seekRecheck = seekRecheck;
        retryError.message += ' after stable 2D recheck';
      }
      throw retryError;
    }
  }
}

async function buildCanvasCandidate({source, output, frames, sampleIndices, inventory, request, parameterSchema, editor, sdk, tools, signal, diagnosticRoot, validationPolicy = 'strict'}, seekRecheck) {
  const reserved = ['index.html', 'mg-canvas-scene.mjs', 'mg-canvas-browser.mjs', 'mg-canvas-request.mjs', 'mg-package.json'];
  if (inventory.files.some(file => reserved.includes(file.path))) throw Error('Canvas project uses a reserved playback filename');
  const manifest = {schema:'lyra.mg-package.v1', artifactKind:'resource', framework:'frame-source',
    entry:'index.html', protocol:request.schema, driver:'explicit-frame-source-v1', defaultRequest:request,
    inputDeclarations:{}, parameterSchema:parameterSchema || {type:'object'}, ...(editor ? {editor} : {}),
    authoringSourceHash:inventory.content_hash};
  // Use the same resolved defaults during preflight, initial playback and node import.
  const description = sdk.editor.describeEditor(manifest, request.params || {});
  request = {...request, params:description.parameters};
  manifest.defaultRequest = request;
  await mkdir(output);
  for (const file of inventory.files) {
    await mkdir(dirname(join(output, file.path)), {recursive:true});
    await copyFile(join(source, file.path), join(output, file.path));
  }
  for (const [sourceName, target] of [['canvas-scene.mjs', 'mg-canvas-scene.mjs'], ['canvas-browser.mjs', 'mg-canvas-browser.mjs']])
    await copyFile(new URL(sourceName, import.meta.url), join(output, target));
  await writeFile(join(output, 'mg-canvas-request.mjs'),
    `export const seed = ${JSON.stringify(request.seed ?? 123456789)};\nexport const stableCanvas = ${Boolean(seekRecheck)};\n`, {flag:'wx'});
  await writeFile(join(output, 'index.html'), '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;overflow:hidden;background:transparent}canvas{display:block;width:100vw;height:100vh}</style></head><body><script type="module" src="mg-canvas-browser.mjs"></script></body></html>', {flag:'wx'});
  const {inspectSourceDirectory} = await import(new URL('source_inventory.mjs', sdk.moduleURL).href);
  const files = (await inspectSourceDirectory(output)).files.map(({path, sha256}) => ({path, sha256}));
  Object.assign(manifest, {files, sourceFiles:files});
  await writeFile(join(output, 'mg-package.json'), JSON.stringify(manifest, null, 2) + '\n', {flag:'wx'});
  await sdk.contract.validatePackage(output);
  const result = await preflightCanvasInCef({source:output, request, frames, sampleIndices,
    plan:parameterPlan(description,{includeInternal:true}), diagnosticRoot:seekRecheck && diagnosticRoot, signal,validationPolicy}, tools);
  if (seekRecheck) result.seekRecheck = seekRecheck;
  manifest.offlinePreflight = {...result,pass:true};
  await writeFile(join(output, 'mg-package.json'), JSON.stringify(manifest, null, 2) + '\n');
  return result;
}
