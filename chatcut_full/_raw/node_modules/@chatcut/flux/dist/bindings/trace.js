import { writeSync } from "node:fs";
export function traceBindingStep(step) {
    try {
        // Flush before calling the engine; buffered stderr can be lost on a crash.
        writeSync(2, `[flux_binding] ${JSON.stringify({
            step,
            pid: process.pid,
        })}\n`);
    }
    catch {
        // A closed stderr pipe must not change host execution.
    }
}
