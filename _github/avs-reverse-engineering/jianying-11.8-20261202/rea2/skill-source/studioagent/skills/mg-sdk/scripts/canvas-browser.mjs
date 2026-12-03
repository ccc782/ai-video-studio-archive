import * as scene from './scene.mjs';
import {openCanvasScene} from './mg-canvas-scene.mjs';
import {seed, stableCanvas} from './mg-canvas-request.mjs';

let session, options;
const localURL = path => {
  if (typeof path !== 'string' || !path || path.split('/').some(part => !part || part === '.' || part === '..') || /[\\:\u0000-\u001f?#]/.test(path))
    throw Error('Canvas assets require package-relative paths');
  return new URL(path.split('/').map(encodeURIComponent).join('/'), import.meta.url).href;
};
const api = {
  createCanvas(width, height) {
    if (![width, height].every(value => Number.isSafeInteger(value) && value >= 1 && value <= 4096)) throw Error('Invalid canvas size');
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    if (stableCanvas) {
      // The first 2D context determines rasterization for both the output and scene-owned sprites.
      const getContext = canvas.getContext.bind(canvas);
      canvas.getContext = (type, options) => type === '2d'
        ? getContext(type, {willReadFrequently:true, ...options})
        : getContext(type, options);
    }
    return canvas;
  },
  loadImage(path) {
    return new Promise((resolve, reject) => {
      const image = new Image(); image.onload = () => resolve(image); image.onerror = () => reject(Error('Canvas image could not load'));
      image.src = localURL(path);
    });
  },
  async registerFont(path, family) {
    if (typeof family !== 'string' || !family || family.length > 128) throw Error('Invalid font family');
    const font = new FontFace(family, 'url(' + JSON.stringify(localURL(path)) + ')');
    document.fonts.add(await font.load());
  },
};
async function initialize(value) {
  await session?.dispose();
  const previous = session?.canvas;
  // SDK initialize options use frameCount and a random function, while the
  // author request uses frame_count/seed. Preserve both runtimes' exact inputs.
  options = {...value, frame_count:value.frame_count ?? value.frameCount, seed};
  session = await openCanvasScene(scene, options, api);
  previous?.remove();
  document.body.append(session.canvas);
}
window.__LYRA_MG_SOURCE__ = {
  version:1, capture:'canvas', canvas:() => session.canvas,
  initialize,
  async updateParameters({params}) {await initialize({...options, params});},
  async renderFrame({index}) {await session.present(index);},
  async dispose() {await session?.dispose(); session?.canvas.remove(); session = undefined;},
};
