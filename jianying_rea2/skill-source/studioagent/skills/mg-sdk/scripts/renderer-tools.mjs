import {readFile, realpath} from 'node:fs/promises';
import {isAbsolute, join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {deployedSDKRoot} from './sdk-runtime.mjs';

/** PC authoring always uses the same CEF host as playback; never fall back to a second renderer. */
export async function deployedCefTools(env = process.env) {
  if (env.CUSTOM_AGENT_MG_SHELL_ACCESS === 'restricted') {
    const reason = env.CUSTOM_AGENT_MG_SHELL_DENIAL_REASON;
    throw Error('MG Shell command was not granted CEF access. ' + (reason ? reason + ' ' : '') +
      'Use a separate Shell call with workdir and the injected MG packager or video exporter. For timestamped frames use pack --frames with --review-moments.');
  }
  if (env.LYRA_MG_HOST_CONFIG) {
    if (!isAbsolute(env.LYRA_MG_HOST_CONFIG)) throw Error('MG host configuration must be absolute');
    const tools = JSON.parse(await readFile(env.LYRA_MG_HOST_CONFIG, 'utf8'));
    if (tools.renderer !== 'cef') throw Error('PC MG requires the host CEF renderer; legacy browser configuration is not supported');
    if (typeof tools.runtimeRoot !== 'string' || !isAbsolute(tools.runtimeRoot)) throw Error('Invalid deployed MG SDK path');
    await realpath(tools.runtimeRoot);
    const {validateCefPort} = await import(pathToFileURL(join(tools.runtimeRoot,'script/motion_graph/browser_tools.mjs')).href);
    validateCefPort(tools.cef);
    return tools;
  }
  const runtimeRoot = await deployedSDKRoot(env);
  const {resolveCefTools} = await import(pathToFileURL(join(runtimeRoot,'script/motion_graph/cef_deployment.mjs')).href);
  return resolveCefTools({env,runtimeRoot});
}
