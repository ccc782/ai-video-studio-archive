import {readFile, realpath} from 'node:fs/promises';
import {join, dirname, relative, isAbsolute, sep} from 'node:path';
import {SourceTextModule, createContext, runInContext} from 'node:vm';
import {loadCanvas} from './canvas-runtime.mjs';
import {openCanvasScene} from './canvas-scene.mjs';

// Shared by task-side preflight and MP4 export; author modules keep the same reduced API.
export async function createCanvasSession(source) {
  const native = loadCanvas();
  const root = await realpath(source);
  async function local(path) {
    if (typeof path !== 'string' || !path || /[\\:\u0000-\u001f?#]/.test(path) || path.split('/').some(p => !p || p === '.' || p === '..'))
      throw Error('Canvas assets require package-relative paths');
    const resolved = await realpath(join(root, path)), rel = relative(root, resolved);
    if (!rel || rel === '..' || rel.startsWith('..' + sep) || isAbsolute(rel)) throw Error('Canvas asset is outside source');
    return resolved;
  }
  return async function session(request) {
    const context = createContext({}, {codeGeneration:{strings:false, wasm:false}});
    runInContext(`globalThis.Date = undefined; Math.random = () => {throw Error('Use the supplied seeded random()');};`, context);
    const modules = new Map();
    async function module(path) {
      if (!/\.(?:mjs|js)$/.test(path)) throw Error('Canvas imports must be local JavaScript modules');
      if (modules.has(path)) return modules.get(path);
      const text = await readFile(path, 'utf8');
      const value = new SourceTextModule(text, {context, identifier:path,
        importModuleDynamically() {throw Error('Dynamic imports are unsupported in Canvas scenes');}});
      modules.set(path, value);
      return value;
    }
    const entry = await module(await local('scene.mjs'));
    await entry.link(async (specifier, referencing) => {
      if (!specifier.startsWith('./') || /[\\:\u0000-\u001f?#]/.test(specifier)) throw Error('Canvas imports must be package-relative');
      const path = relative(root, join(dirname(referencing.identifier), specifier)).split(sep).join('/');
      return module(await local(path));
    });
    await entry.evaluate({timeout:5000});
    let pixels = 0;
    const api = {
      createCanvas(width, height) {
        if (![width, height].every(v => Number.isSafeInteger(v) && v >= 1 && v <= 4096) || (pixels += width * height) > 64 * 1024 * 1024)
          throw Error('Canvas allocation budget exceeded');
        return native.createCanvas(width, height);
      },
      async loadImage(path) {return native.loadImage(await local(path));},
      async registerFont(path, family) {
        if (typeof family !== 'string' || !family || family.length > 128 || !native.GlobalFonts.registerFromPath(await local(path), family))
          throw Error('Canvas font could not load');
      },
    };
    return openCanvasScene(entry.namespace, request, api);
  };
}
