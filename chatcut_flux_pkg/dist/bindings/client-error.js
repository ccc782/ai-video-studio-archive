export class HostClientError extends Error {
    code;
    line;
    path;
    exitCode;
    operation;
    signal;
    stderrTail;
    stderrTailTruncated;
    hostProcess;
    data;
    constructor(code, message, options = {}) {
        super(message, options.error === undefined ? undefined : { cause: options.error });
        this.name = "HostClientError";
        this.code = code;
        this.hostProcess = options.hostProcess;
        this.data = options.hostProcess
            ? { hostProcess: options.hostProcess }
            : undefined;
        this.line = options.line;
        this.path = options.path;
        this.exitCode = options.exitCode;
        this.operation = options.operation;
        this.signal = options.signal;
        this.stderrTail = options.stderrTail;
        this.stderrTailTruncated = options.stderrTailTruncated;
    }
    toFluxError() {
        return {
            code: this.code,
            hostProcess: this.hostProcess,
            message: this.message,
            source: "flux-host",
            operation: this.operation,
            line: this.line,
            path: this.path,
            exitCode: this.exitCode,
            signal: this.signal,
            stderrTail: this.stderrTail,
            stderrTailTruncated: this.stderrTailTruncated,
        };
    }
}
