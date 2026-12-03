import { bindAudioServices } from "../../../bindings/audio-services.js";
import { toByteArray } from "base64-js";
import { bindProcessingServices } from "../../../bindings/processing-services.js";
import { bindPlayback } from "../../../bindings/playback.js";
import { bindMobilePlayer, } from "./mobile-player.js";
export { getMobileSessionId } from "./mobile-player.js";
/** Maps React Native transport to the same SDK services as the renderer binding. */
export function createMobileClient(options) {
    const active = new Set();
    let closing;
    function invoke(call) {
        if (closing)
            return Promise.reject(new Error("Flux mobile binding is closed"));
        const work = call();
        active.add(work);
        void work.then(() => active.delete(work), () => active.delete(work));
        return work;
    }
    const listen = (name, listener) => options.events.addListener(name, (event) => listener(event));
    const scopes = new Map();
    const processing = bindProcessingServices(async (input, onEvent) => {
        const id = "id" in input ? input.id : undefined;
        const subscription = id
            ? listen("FluxProcessingEvent", (delivery) => {
                if (delivery.operationId === id)
                    onEvent(JSON.parse(delivery.event));
            })
            : undefined;
        let retained = false;
        try {
            const result = JSON.parse(await invoke(() => options.binding.executeProcessing(JSON.stringify(input))));
            if (input.command === "sync-model" && subscription) {
                scopes.get(input.owner)?.remove();
                scopes.set(input.owner, subscription);
                retained = true;
            }
            if (input.command === "clear-project" || input.command === "close") {
                scopes.get(input.owner)?.remove();
                scopes.delete(input.owner);
            }
            return result;
        }
        finally {
            if (!retained)
                subscription?.remove();
        }
    });
    const deliveries = new Set();
    let resourcesClosing;
    function resource(kind) {
        const execute = async (input) => {
            if (resourcesClosing)
                throw new Error("Resource scope is closed");
            return JSON.parse(await invoke(() => options.binding.executeResource(kind, JSON.stringify(input))));
        };
        return {
            request: (request) => execute({
                command: "request",
                request,
            }),
            cancelRequest: (requestId) => execute({ command: "cancel", requestId }),
            retireAssets: async (assetIds) => {
                await execute({ command: "retire-assets", assetIds });
            },
            readResource: async (resourceId) => {
                if (resourcesClosing)
                    throw new Error("Resource scope is closed");
                return toByteArray(await invoke(() => options.binding.readResource(kind, resourceId)));
            },
            onEvent(callback) {
                if (resourcesClosing)
                    throw new Error("Resource scope is closed");
                const subscription = listen("FluxResourceEvent", (delivery) => {
                    if (delivery.kind === kind)
                        callback(JSON.parse(delivery.event));
                });
                deliveries.add(subscription);
                return () => {
                    subscription.remove();
                    deliveries.delete(subscription);
                };
            },
        };
    }
    const resources = {
        thumbnail: {
            ...resource(0),
            readFrame: async (request) => toByteArray(await invoke(() => options.binding.readThumbnail(JSON.stringify(request)))),
        },
        waveform: {
            ...resource(1),
            readWaveform: async (request) => toByteArray(await invoke(() => options.binding.readWaveform(JSON.stringify(request)))),
        },
        dispose() {
            return (resourcesClosing ??= options.binding
                .closeResources()
                .finally(() => {
                for (const delivery of deliveries)
                    delivery.remove();
                deliveries.clear();
            }));
        },
    };
    async function executeSession(channel, input, event, invoke) {
        const id = "id" in input ? input.id : undefined;
        const subscription = id
            ? listen(channel, (delivery) => {
                if (delivery.operationId === id)
                    event(JSON.parse(delivery.event));
            })
            : undefined;
        try {
            return JSON.parse(await invoke(JSON.stringify(input)));
        }
        finally {
            subscription?.remove();
        }
    }
    const playback = bindPlayback({
        modelFiles: options.modelFiles,
        completeModels: processing.completeModels,
        createPlayer: () => bindMobilePlayer(options.binding, options.binding.createSession(), {
            onProcessing(id, listener) {
                const subscription = listen("FluxPlaybackProcessing", (delivery) => {
                    if (delivery.sessionId === id)
                        listener?.(JSON.parse(delivery.event));
                });
                return () => subscription.remove();
            },
            onState(id, listener) {
                const subscription = listen("FluxPlayerState", (delivery) => {
                    if (delivery.sessionId === id)
                        listener(JSON.parse(delivery.state));
                });
                return () => subscription.remove();
            },
            onFrame(id, listener) {
                const subscription = listen("FluxFramePresented", (delivery) => {
                    if (delivery.sessionId === id)
                        listener(delivery.timestamp < 0 ? null : delivery);
                });
                return () => subscription.remove();
            },
        }),
    });
    return {
        processing,
        playback,
        resources,
        capture: {
            execute: (input, onEvent) => executeSession("FluxCaptureEvent", input, onEvent, (input) => invoke(() => options.binding.executeCapture(input))),
        },
        export: {
            execute: (input, onEvent) => executeSession("FluxExportEvent", input, onEvent, (input) => invoke(() => options.binding.executeExport(input))),
        },
        media: {
            ...bindAudioServices(async (input) => JSON.parse(await invoke(() => options.binding.executeAudio(JSON.stringify(input))))),
            readInfo: async (path) => JSON.parse(await invoke(() => options.binding.readMediaInfo(path))),
            readFrameTimestamp: async (path, timestamp) => JSON.parse(await invoke(() => options.binding.readMediaFrameTimestamp(path, timestamp))),
        },
        dispose: () => (closing ??= (async () => {
            await playback.dispose();
            await Promise.allSettled(active);
        })()),
    };
}
