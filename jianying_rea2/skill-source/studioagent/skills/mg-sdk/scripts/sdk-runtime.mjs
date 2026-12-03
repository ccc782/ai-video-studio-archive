import {createHash} from 'node:crypto';
import {lstat, readFile, realpath} from 'node:fs/promises';
import {isAbsolute, join} from 'node:path';
import {pathToFileURL} from 'node:url';

/** SDK-only operations never inspect or launch the separately deployed browser. */
export async function deployedSDKRoot(env = process.env) {
  let root, deployment;
  if (env.LYRA_MG_HOST_CONFIG) {
    if (!isAbsolute(env.LYRA_MG_HOST_CONFIG)) throw Error('MG host configuration must be absolute');
    root = JSON.parse(await readFile(env.LYRA_MG_HOST_CONFIG, 'utf8')).runtimeRoot;
  } else if (env.CUSTOM_AGENT_NATIVE_CANVAS_DEV === '1') {
    root = env.CUSTOM_AGENT_MOTIONGRAPH_SDK_DIR;
  } else {
    if (!env.CUSTOM_AGENT_RUNTIME_ENV_ROOT || !isAbsolute(env.CUSTOM_AGENT_RUNTIME_ENV_ROOT))
      throw Error('MG SDK runtime environment is not deployed');
    deployment = join(env.CUSTOM_AGENT_RUNTIME_ENV_ROOT, 'motiongraph');
    root = join(deployment, 'sdk');
  }
  if (typeof root !== 'string' || !isAbsolute(root)) throw Error('MG SDK source must be absolute');
  root = await realpath(root);
  for (const name of ['script/motion_graph/host_api.mjs', 'script/motion_graph/browser_api.mjs',
    'script/motion_graph/source_inventory.mjs', 'resources/Resources/motiongraph/frame-runtime.js']) {
    if (!(await lstat(join(root, name))).isFile()) throw Error('Missing MG SDK file: ' + name);
  }
  if (deployment) {
    const manifest = JSON.parse(await readFile(join(deployment, 'host-tools.json'), 'utf8'));
    if (!['lyra.mg-browser-deployment.v1', 'lyra.mg-browser-deployment.v2', 'lyra.mg-cef-deployment.v1'].includes(manifest.schema))
      throw Error('Invalid MG SDK deployment manifest');
    // The SDK collector is loaded below only after its own declared digest is checked.
    const collector = 'sdk/script/motion_graph/runtime_bundle.mjs';
    const expected = manifest.files?.[collector];
    const hash = bytes => createHash('sha256').update(bytes).digest('hex');
    if (!expected || hash(await readFile(join(deployment, collector))) !== expected.sha256)
      throw Error('MG SDK deployment inventory mismatch');
    const sdk = await import(pathToFileURL(join(root, 'script/motion_graph/runtime_bundle.mjs')).href);
    const files = sdk.collectRuntimeBundle(root).files;
    for (const [name, actual] of Object.entries(files)) {
      const recorded = manifest.files['sdk/' + name];
      if (!recorded || recorded.sha256 !== actual.sha256 || recorded.size !== actual.size)
        throw Error('MG SDK deployment inventory mismatch: ' + name);
    }
    if (Object.keys(manifest.files).filter(name => name.startsWith('sdk/')).length !== Object.keys(files).length)
      throw Error('MG SDK deployment inventory is incomplete');
  }
  return root;
}
