// One retry allowance and one deadline belong to the entire export, including all NLE clips.
const RETRYABLE = new Set(['browser_crashed', 'browser_disconnected', 'hardware_encoder_unavailable']);
export const exportFailureCode = error => typeof error?.code === 'string' ? error.code : error?.name === 'AbortError' ? 'cancelled' : 'execution_failed';

export function createExportAttempts({ abort, deadlineMs = 7_200_000, maxRetries = 1, verify, onChange = async () => {} }) {
  if (!Number.isFinite(deadlineMs) || deadlineMs <= 0 || !Number.isInteger(maxRetries) || maxRetries < 0 || maxRetries > 1) throw new Error('Invalid export execution budget');
  const startedAt = Date.now(), deadlineAt = startedAt + deadlineMs, attempts = [];
  let retries = 0;
  const expire = () => abort.abort(Object.assign(new Error('导出已达到总时限，已停止；已完成的工程内容保留'), { code: 'export_deadline' }));
  const timer = setTimeout(expire, deadlineMs); timer.unref?.();
  const check = () => { if (Date.now() >= deadlineAt && !abort.signal.aborted) expire(); abort.signal.throwIfAborted(); };
  const snapshot = () => ({ startedAt, deadlineAt, maxRetries, retries, attempts: attempts.map(item => ({ ...item })) });
  return {
    snapshot,
    dispose() { clearTimeout(timer); },
    async run(label, execute, { fallback } = {}) {
      for (;;) {
        check();
        const record = { sequence: attempts.length + 1, operation: label, startedAt: Date.now(), state: 'running', retry: retries };
        attempts.push(record); await onChange(snapshot());
        try {
          const value = await execute(); check(); record.state = 'done'; record.endedAt = Date.now(); await onChange(snapshot()); return value;
        } catch (error) {
          record.state = 'failed'; record.endedAt = Date.now(); record.code = exportFailureCode(abort.signal.aborted ? abort.signal.reason : error);
          record.error = String(error?.message ?? error).slice(0, 2000); await onChange(snapshot());
          check();
          // Only a verified frozen input permits replay. Caller-owned mutable CLI inputs never retry here.
          if (!verify || retries >= maxRetries || !RETRYABLE.has(record.code) || record.code === 'hardware_encoder_unavailable' && !fallback) throw error;
          await verify(abort.signal); check();
          retries++;
          if (record.code === 'hardware_encoder_unavailable') await fallback();
          await onChange(snapshot());
        }
      }
    },
  };
}
