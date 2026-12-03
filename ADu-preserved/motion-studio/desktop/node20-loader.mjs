// ADuDir: Pi 1.1 imports fs.globSync (Node 22) even with extensions disabled.
// Redirect only that dependency's import; leave built-ins and other agents alone.
export async function resolve(specifier, context, nextResolve) {
  if (specifier === 'node:fs' && context.parentURL?.endsWith('/@earendil-works/pi-coding-agent/dist/core/package-manager.js')) {
    return { url: new URL('./node20-fs.mjs', import.meta.url).href, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}
