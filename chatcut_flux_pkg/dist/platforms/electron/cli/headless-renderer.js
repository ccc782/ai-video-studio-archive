import { fluxRuntimeArgument } from "../runtime/configuration.js";
import { bindProcessingServices } from "../../../bindings/processing-services.js";
import { HostClientError } from "../../../bindings/client-error.js";
export async function createHeadlessRenderer(options) {
    const { app, BrowserWindow } = await import("electron");
    options.signal.throwIfAborted();
    await app.whenReady();
    options.signal.throwIfAborted();
    const window = new BrowserWindow({
        show: false,
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: false,
            sandbox: false,
            backgroundThrottling: false,
            additionalArguments: [
                fluxRuntimeArgument({
                    resourceDirectory: options.artifactsDir,
                    storageRoot: options.storageRoot,
                }),
            ],
        },
    });
    let closing;
    let failure;
    let fail;
    const disconnected = new Promise((_, reject) => {
        fail = reject;
    });
    void disconnected.catch(() => undefined);
    const callbacks = new Map();
    const captureOwners = new Set();
    const exportOwners = new Set();
    const processingOwners = new Set();
    let nextCallback = 0;
    let nextSubscription = 0;
    const ownerCallbacks = new Map();
    const retire = (error) => {
        if (failure)
            return;
        failure = error;
        callbacks.clear();
        ownerCallbacks.clear();
        fail(error);
    };
    const abortStartup = () => {
        retire(new DOMException("Headless startup cancelled", "AbortError"));
        window.destroy();
    };
    window.webContents.on("render-process-gone", (_, details) => {
        retire(new HostClientError("host-exited", `Flux Renderer exited (${details.reason}, ${details.exitCode})`, { exitCode: details.exitCode }));
    });
    window.webContents.debugger.on("detach", (_, reason) => {
        if (!closing)
            retire(new HostClientError("host-exited", `Flux Renderer connection closed (${reason})`));
    });
    window.webContents.debugger.on("message", (_, method, parameters) => {
        if (method !== "Runtime.bindingCalled" ||
            parameters.name !== "fluxHeadlessEvent")
            return;
        try {
            const event = JSON.parse(parameters.payload);
            callbacks.get(event.id)?.(...event.args);
        }
        catch (error) {
            console.warn("[flux] Headless callback failed", error);
        }
    });
    const evaluate = async (expression) => {
        if (failure)
            throw failure;
        const result = await Promise.race([
            window.webContents.debugger.sendCommand("Runtime.evaluate", {
                expression,
                awaitPromise: true,
                returnByValue: true,
            }),
            disconnected,
        ]);
        if (result.exceptionDetails) {
            throw new HostClientError("host-exited", result.result?.description ??
                result.exceptionDetails.text ??
                "Flux Renderer evaluation failed");
        }
        return result.result?.value;
    };
    options.signal.addEventListener("abort", abortStartup, { once: true });
    try {
        await window.loadURL("data:text/html,<html><body></body></html>");
        options.signal.throwIfAborted();
        window.webContents.debugger.attach("1.3");
        await window.webContents.debugger.sendCommand("Runtime.enable");
        await window.webContents.debugger.sendCommand("Runtime.addBinding", {
            name: "fluxHeadlessEvent",
        });
        await evaluate(`(async () => {
      await globalThis.flux.runtime.initialize(${JSON.stringify({ resourceDirectory: options.artifactsDir, storageRoot: options.storageRoot })});
      const client = globalThis.flux;
      globalThis.fluxHeadlessCall = async (group, method, args, listeners) => {
        try {
          for (const [index, id] of listeners)
            args[index] = (...values) => globalThis.fluxHeadlessEvent(JSON.stringify({id,args:values}));
          const target = group ? client[group] : client;
          return {ok:true,value:await target[method](...args)};
        } catch (error) {
          return {ok:false,error:{name:error.name,code:error.code,message:error.message}};
        }
      };
    })()`);
        options.signal.throwIfAborted();
    }
    catch (error) {
        closing = Promise.resolve();
        if (!window.isDestroyed())
            window.destroy();
        throw error;
    }
    finally {
        options.signal.removeEventListener("abort", abortStartup);
    }
    const call = async (group, method, args) => {
        if (closing)
            throw new HostClientError("host-disposed", "Headless Renderer is closing");
        const listeners = [];
        const values = args.map((argument, index) => {
            if (typeof argument !== "function")
                return argument;
            const id = ++nextCallback;
            callbacks.set(id, argument);
            listeners.push([index, id]);
            return null;
        });
        const owner = group === "processing" &&
            method === "execute" &&
            args[0].command === "sync-model"
            ? args[0].owner
            : undefined;
        const generation = ++nextSubscription;
        if (owner) {
            const record = ownerCallbacks.get(owner) ?? {
                generation,
                ids: new Set(),
            };
            record.generation = generation;
            for (const [, id] of listeners)
                record.ids.add(id);
            ownerCallbacks.set(owner, record);
        }
        try {
            const reply = await evaluate(`globalThis.fluxHeadlessCall(${JSON.stringify(group)},${JSON.stringify(method)},${JSON.stringify(values)},${JSON.stringify(listeners)})`);
            if (!reply.ok)
                throw Object.assign(new Error(reply.error.message), reply.error);
            if (group === "capture" && method === "execute") {
                const input = args[0];
                if (input.command === "create" && typeof reply.value === "string")
                    captureOwners.add(reply.value);
                if (input.command === "close")
                    captureOwners.delete(input.owner);
            }
            if (group === "export" && method === "execute") {
                const input = args[0];
                if (input.command === "create" && typeof reply.value === "string")
                    exportOwners.add(reply.value);
                if (input.command === "close")
                    exportOwners.delete(input.owner);
            }
            if (group === "processing" && method === "execute") {
                const input = args[0];
                if (input.command === "create" && typeof reply.value === "string")
                    processingOwners.add(reply.value);
                if (input.command === "close")
                    processingOwners.delete(input.owner);
            }
            return reply.value;
        }
        finally {
            if (!owner) {
                for (const [, id] of listeners)
                    callbacks.delete(id);
            }
            else {
                const record = ownerCallbacks.get(owner);
                if (record?.generation === generation) {
                    const current = new Set(listeners.map(([, id]) => id));
                    for (const id of record.ids)
                        if (!current.has(id))
                            callbacks.delete(id);
                    record.ids = current;
                }
            }
            if (group === "processing" &&
                method === "execute" &&
                ["clear-project", "close"].includes(args[0].command)) {
                const owner = args[0].owner;
                for (const id of ownerCallbacks.get(owner)?.ids ?? [])
                    callbacks.delete(id);
                ownerCallbacks.delete(owner);
            }
        }
    };
    const methods = (group, names) => Object.fromEntries(names.map((method) => [
        method,
        (...args) => call(group, method, args),
    ]));
    return {
        capture: methods("capture", ["execute"]),
        media: methods("media", ["readInfo"]),
        runtime: methods("runtime", [
            "probeGraphicsSupport",
        ]),
        processing: bindProcessingServices((input, event) => call("processing", "execute", [input, event])),
        export: methods("export", ["execute"]),
        dispose() {
            if (!closing) {
                closing = (async () => {
                    try {
                        if (!failure) {
                            await Promise.all([...captureOwners].map((owner) => evaluate(`globalThis.flux.capture.execute(${JSON.stringify({ command: "close", owner })},()=>{})`)));
                            captureOwners.clear();
                            await Promise.all([...exportOwners].map((owner) => evaluate(`globalThis.flux.export.execute(${JSON.stringify({ command: "close", owner })},()=>{})`)));
                            exportOwners.clear();
                            await Promise.all([...processingOwners].map((owner) => evaluate(`globalThis.flux.processing.execute(${JSON.stringify({ command: "close", owner })},()=>{})`)));
                            processingOwners.clear();
                            await evaluate("globalThis.fluxHeadlessCall('runtime', 'shutdownProcessing', [], [])");
                        }
                    }
                    finally {
                        callbacks.clear();
                        ownerCallbacks.clear();
                        if (!window.isDestroyed()) {
                            if (window.webContents.debugger.isAttached())
                                window.webContents.debugger.detach();
                            window.destroy();
                        }
                    }
                })();
            }
            return closing;
        },
    };
}
