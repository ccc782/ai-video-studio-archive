// ADuDir: adapt inside the isolated Pi child, retaining Electron's Node20 transport.
import { Agent, fetch, FormData, Headers, Request, Response, getGlobalDispatcher, setGlobalDispatcher } from 'undici';
import { WAIT_MS } from './pi-request-policy.mjs';

/** Install a matching fetch/dispatcher cohort in the Pi process only. The optional scale is for HTTP tests. */
export function installPiNetwork({ idleTimeoutMs = WAIT_MS } = {}) {
  const previous = { fetch: globalThis.fetch, FormData: globalThis.FormData, Headers: globalThis.Headers, Request: globalThis.Request, Response: globalThis.Response };
  const previousDispatcher = getGlobalDispatcher();
  const dispatcher = new Agent({ headersTimeout: idleTimeoutMs, bodyTimeout: idleTimeoutMs });
  // Node's built-in fetch supplies its own five-minute limit. Replace the whole fetch cohort,
  // rather than merely setting an Agent or mixing native Request/Response with undici6.
  setGlobalDispatcher(dispatcher);
  Object.assign(globalThis, { fetch, FormData, Headers, Request, Response });
  return async () => {
    if (getGlobalDispatcher() === dispatcher) {
      setGlobalDispatcher(previousDispatcher);
      Object.assign(globalThis, previous);
    }
    await dispatcher.destroy();
  };
}
