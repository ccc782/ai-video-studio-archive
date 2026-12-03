/**
 * The Node the app's own scripts run with (the `adu-motion` command, the agents' adapters): Electron itself, as Node
 * (ELECTRON_RUN_AS_NODE). On macOS its Helper, not the app's main program: the main program run as Node would still
 * put a second app icon in the Dock. Reads no Electron module.
 */
import { existsSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

export function nodeBinary(execPath = process.execPath, platform = process.platform) {
  if (!process.versions.electron || platform !== 'darwin') return execPath;
  const name = basename(execPath);
  const helper = join(dirname(execPath), '..', 'Frameworks', `${name} Helper.app`, 'Contents', 'MacOS', `${name} Helper`);
  return existsSync(helper) ? helper : execPath;
}

/**
 * adudir-23 11-12: the Node a child process of the app's own runs with — what the Electron main process registered
 * (registerAppNode(childNode), electron/motion-editor/child-node.ts: in a packaged app the Motion toolchain's Node,
 * since the RunAsNode fuse turns Electron-as-Node off there). The main process imports this file twice (bundled, and
 * once more through the engine package's dynamic imports), so the registration lives on a global, not in a module
 * variable. Nothing registered: Electron as Node through its Helper (development, and Electron run as Node), else this
 * Node itself. `app`: the app's own Node (scripts go through as-node.mjs, which takes ELECTRON_RUN_AS_NODE back out).
 */
const APP_NODE = Symbol.for('adudir.childNode');

export function registerAppNode(resolve) {
  globalThis[APP_NODE] = resolve;
}

export function appNode() {
  const resolve = globalThis[APP_NODE];
  if (typeof resolve === 'function') {
    const node = resolve();
    return { command: node.execPath, env: { ...node.env }, app: true };
  }
  if (process.versions.electron) return { command: nodeBinary(), env: { ELECTRON_RUN_AS_NODE: '1' }, app: true };
  return { command: process.execPath, env: {}, app: false };
}
