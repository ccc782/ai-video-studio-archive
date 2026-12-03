import {createHash} from 'node:crypto';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

import {inspectParameterFrames} from './parameter-preview.mjs';
import {saveSeekComparison} from './seek-diagnostics.mjs';

export class CanvasSeekMismatch extends Error {
  constructor(check, message, frame) {
    super(`${message} (frame ${frame})`);
    this.check = check;
    this.frame = frame;
  }
}

/** Validate the generated browser adapter, including every Canvas frame, in the playback host. */
export async function preflightCanvasInCef({source, request, frames, sampleIndices, plan = {variants:[],untested:[]}, diagnosticRoot, signal, validationPolicy = 'strict'}, tools) {
  signal?.throwIfAborted();
  if (!['strict', 'playable'].includes(validationPolicy)) throw Error('Unknown MG validation policy');
  if (tools.renderer !== 'cef') throw Error('PC MG preflight requires CEF');
  const sdk = name => import(pathToFileURL(join(tools.runtimeRoot,'script/motion_graph',name)).href);
  const {openBrowser,loadBrowserTools} = await sdk('browser_tools.mjs');
  const {openOfflinePage} = await sdk('offline_page.mjs');
  const {BrowserMotionGraphSurface} = await sdk('browser_surface.mjs');
  const {closeBrowser} = await sdk('browser_lifecycle.mjs');
  const {CSP} = await sdk('render_frames.mjs');
  const scripts = await Promise.all(['frame-runtime.js','source-adapters.js','spatial-inputs.js'].map(name =>
    readFile(join(tools.runtimeRoot,'resources/Resources/motiongraph',name),'utf8')));
  const browserTools = await loadBrowserTools(tools);
  const browser = await openBrowser(browserTools);
  const indices = [...new Set([0,Math.floor(request.frame_count / 2),request.frame_count - 1])];
  // Additional requested PNGs only split the forward pass. Seek and parity compare the same baseline as before.
  const captureIndices = sampleIndices ?? indices;
  const hash = bytes => createHash('sha256').update(bytes).digest('hex');
  let page;
  const open = async params => {
    await page?.close();
    signal?.throwIfAborted();
    page = await openOfflinePage(browser,{source,viewport:{width:request.width,height:request.height},scripts,policy:CSP + "; media-src 'none'",signal});
    await page.evaluate(value => window.__LYRA_MG_PREVIEW__.initialize(value),{...request,params});
  };
  const present = (first,last = first) => page.evaluate(async ({first,last,fps}) => {
    const started = performance.now();
    for (let index = first; index <= last; index++) {
      await window.__LYRA_MG_PREVIEW__.presentAt(Math.ceil(index * 1e6 / fps));
      if (performance.now() - started >= 250) return index + 1;
    }
    return last + 1;
  },{first,last,fps:request.fps});
  const capture = () => page.screenshot({type:'png',omitBackground:true,timeout:30000});
  const qualityWarnings = [], checks = [];
  const mismatch = (check, message, index) => {
    if (validationPolicy === 'strict') {
      if (check === 'first-middle-last-backward-seek' || check === 'fresh-instance-parity')
        throw new CanvasSeekMismatch(check, message, index);
      throw Error(message);
    }
    if (!qualityWarnings.some(warning => warning.check === check))
      qualityWarnings.push({check,message:message + (index === undefined ? '' : ` (frame ${index})`)});
  };
  const checked = check => {if (!qualityWarnings.some(warning => warning.check === check)) checks.push(check);};
  try {
    await open(request.params);
    if (frames) await mkdir(frames);
    const expected = new Map(), diagnosticFrames = new Map();
    const compare = async (check, message, index, png) => {
      if (hash(png) === expected.get(index)) return;
      if (diagnosticRoot && validationPolicy === 'strict') {
        const error = new CanvasSeekMismatch(check,message,index);
        try {error.comparison = await saveSeekComparison(diagnosticRoot,diagnosticFrames.get(index),png,browserTools.decodePNG);}
        catch (cause) {error.diagnosticError = cause.message;}
        throw error;
      }
      mismatch(check,message,index);
    };
    // Batch JS evaluation without skipping frames; avoid one native round trip per frame on long clips.
    for (let first = 0; first < request.frame_count;) {
      signal?.throwIfAborted();
      const last = Math.min(first + 1199,captureIndices.find(index => index >= first));
      const next = await present(first,last);
      if (!Number.isSafeInteger(next) || next <= first || next > last + 1) throw Error('Invalid CEF frame batch receipt');
      if (next === last + 1 && captureIndices.includes(last)) {
        const png = await capture();
        expected.set(last,hash(png));
        if (diagnosticRoot && indices.includes(last)) diagnosticFrames.set(last,png);
        if (frames) await writeFile(join(frames,`frame-${last}.png`),png,{flag:'wx'});
      }
      first = next;
    }
    checks.push('all-frames');
    for (const index of [...indices].reverse()) {
      await present(index);
      await compare('first-middle-last-backward-seek','Canvas backward seek is not repeatable in CEF',index,await capture());
    }
    checked('first-middle-last-backward-seek');
    const paused = hash(await capture());
    await new Promise(resolve => setTimeout(resolve,100));
    if (paused !== hash(await capture())) mismatch('pause-stability','Canvas output changes while paused in CEF');
    checked('pause-stability');
    await page.close();
    page = undefined;
    signal?.throwIfAborted();
    // Use the same initialization and first presentation as preview and video export.
    const surface = await BrowserMotionGraphSurface.open(browser,source,request);
    try {
      for (const index of indices) {
        signal?.throwIfAborted();
        await surface.present(Math.ceil(index * 1e6 / request.fps));
        await compare('fresh-instance-parity','Canvas fresh instance is not repeatable in CEF',index,await surface.capture());
      }
    } finally {await surface.close();}
    checked('fresh-instance-parity');
    const parameterEffects = await inspectParameterFrames({plan, request, indices:captureIndices, forwardHashes:expected, signal, requireExecution:true,
      open:variant => BrowserMotionGraphSurface.open(browser,source,variant), decode:browserTools.decodePNG});
    checks.push('parameter-contract');
    return {ok:true,host:'cef',renderer:'cef',renderedFrames:request.frame_count,parameterVariants:plan.variants.length, parameterEffects,
      checks,...(qualityWarnings.length ? {qualityWarnings} : {}),
      scope:'PC CEF execution and keyframes; other WebViews require separate validation'};
  } finally {try {await page?.close();} finally {await closeBrowser(browser);}}
}
