// ADuDir: shared quiet-model policy adapted from, independent of networking or Electron.
export const WAIT_MINUTES = 15;
export const WAIT_MS = WAIT_MINUTES * 60_000;
export const modelRequestSettings = Object.freeze({
  httpIdleTimeoutMs: WAIT_MS,
  retry: Object.freeze({ enabled: true, maxRetries: 1 }),
});
