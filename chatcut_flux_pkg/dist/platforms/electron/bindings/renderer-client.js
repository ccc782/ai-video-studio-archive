import { bindPlayback } from "../../../bindings/playback.js";
import { bindAudioServices } from "../../../bindings/audio-services.js";
import { bindProcessingServices } from "../../../bindings/processing-services.js";
import { HostClientError } from "../../../bindings/client-error.js";
import { validateMotionGraphicCode } from "../validator/motion-graphic/index.js";
import { validateAudioEffectCode } from "../validator/audio-effect/validation.js";
import { validateAudioTransitionCode } from "../validator/audio-transition/validation.js";
import { validatePixelEffectCode } from "../validator/pixel-effect/validation.js";
import { validatePixelTransitionCode } from "../validator/pixel-transition/index.js";
/** Owns the Renderer runtime's shared services; sessions borrow this client. */
export function createRendererClient(options) {
    const binding = options.ready.then(() => options.binding);
    const active = new Set();
    const processingOperations = new Set();
    const processingOwners = new Set();
    const processingCreations = new Set();
    const captureOwners = new Set();
    const captureCreations = new Set();
    const exportOwners = new Set();
    const exportCreations = new Set();
    let closing;
    const invoke = (call) => {
        if (closing)
            return Promise.reject(new HostClientError("host-disposed", "Renderer client disposed"));
        const work = binding.then((client) => {
            if (closing)
                throw new HostClientError("host-disposed", "Renderer client disposed");
            return call(client);
        });
        active.add(work);
        void work.then(() => active.delete(work), () => active.delete(work));
        return work;
    };
    const callbacks = new Map();
    const subscribe = (channel, callback, install) => {
        const generation = {};
        subscriptions.set(channel, generation);
        return invoke((client) => {
            const accepted = install(client, callback === null
                ? null
                : (event) => {
                    if (subscriptions.get(channel) === generation)
                        callback(event);
                });
            if (accepted) {
                if (callback)
                    callbacks.set(channel, () => install(client, null));
                else
                    callbacks.delete(channel);
            }
            return accepted;
        });
    };
    const subscriptions = new Map();
    const playback = bindPlayback({
        createPlayer: () => Object.assign(options.binding.playback.createPlayer(), {
            ready: binding,
        }),
        modelFiles: options.modelFiles,
        completeModels: (input) => invoke((client) => client.processing.execute({ command: "complete-models", ...input }, () => { })),
    });
    return {
        playback,
        capture: {
            execute: (input, onEvent) => {
                const work = invoke((client) => client.capture.execute(input, onEvent)).then((result) => {
                    if (input.command === "create" && typeof result === "string")
                        captureOwners.add(result);
                    if (input.command === "close")
                        captureOwners.delete(input.owner);
                    return result;
                });
                if (input.command === "create") {
                    captureCreations.add(work);
                    void work
                        .finally(() => captureCreations.delete(work))
                        .catch(() => { });
                }
                return work;
            },
        },
        color: {
            sample: (model, options) => invoke((client) => client.color.sample(model, options)),
        },
        runtime: {
            probeGraphicsSupport: () => invoke((client) => client.runtime.probeGraphicsSupport()),
        },
        export: {
            execute: (input, onEvent) => {
                const work = invoke((client) => client.export.execute(input, onEvent)).then((result) => {
                    if (input.command === "create" && typeof result === "string")
                        exportOwners.add(result);
                    if (input.command === "close")
                        exportOwners.delete(input.owner);
                    return result;
                });
                if (input.command === "create") {
                    exportCreations.add(work);
                    void work.finally(() => exportCreations.delete(work)).catch(() => { });
                }
                return work;
            },
        },
        systemFonts: {
            add: (path) => invoke((client) => client.systemFonts.add(path)),
            directory: () => invoke((client) => client.systemFonts.directory()),
            list: () => invoke((client) => client.systemFonts.list()),
            refresh: () => invoke((client) => client.systemFonts.refresh()),
            remove: (path) => invoke((client) => client.systemFonts.remove(path)),
        },
        luts: {
            add: (path) => invoke((client) => client.luts.add(path)),
            directory: () => invoke((client) => client.luts.directory()),
            list: () => invoke((client) => client.luts.list()),
            refresh: () => invoke((client) => client.luts.refresh()),
            remove: (path) => invoke((client) => client.luts.remove(path)),
        },
        logging: {
            setEventCallback: (callback) => subscribe("logging", callback, (client, listener) => client.logging.setEventCallback(listener)),
        },
        media: {
            ...bindAudioServices((input) => invoke((client) => client.media.executeAudio(input))),
            readInfo: (path) => invoke((client) => client.media.readInfo(path)),
            readFrameTimestamp: (path, timestamp) => invoke((client) => client.media.readFrameTimestamp(path, timestamp)),
        },
        processing: bindProcessingServices((input, event) => {
            if ("owner" in input && input.owner && input.command !== "close")
                processingOwners.add(input.owner);
            const operation = "id" in input &&
                input.id &&
                ["run", "prepare", "acquire-result", "sync-model"].includes(input.command)
                ? input.id
                : undefined;
            if (operation)
                processingOperations.add(operation);
            const work = invoke((client) => client.processing.execute(input, event))
                .then((result) => {
                if (input.command === "create" && typeof result === "string")
                    processingOwners.add(result);
                if (input.command === "close")
                    processingOwners.delete(input.owner);
                return result;
            })
                .finally(() => {
                if (operation)
                    processingOperations.delete(operation);
            });
            if (input.command === "create") {
                processingCreations.add(work);
                void work
                    .finally(() => processingCreations.delete(work))
                    .catch(() => { });
            }
            return work;
        }),
        validation: {
            validateAudioEffectCode: (input, options) => invoke((client) => validateAudioEffectCode(client.validation.validateAudioEffectCode, input, options)),
            validateAudioTransitionCode: (input, options) => invoke((client) => validateAudioTransitionCode(client.validation.validateAudioTransitionCode, input, options)),
            validateMotionGraphicCode: (input, options) => invoke((client) => validateMotionGraphicCode(client.validation.validateMotionGraphicCode, input, options)),
            validatePixelEffectCode: (input, options) => invoke((client) => validatePixelEffectCode(client.validation.validatePixelEffectCode, input, options)),
            validatePixelTransitionCode: (input, options) => invoke((client) => validatePixelTransitionCode(client.validation.validatePixelTransitionCode, input, options)),
        },
        dispose() {
            return (closing ??= (async () => {
                const playbackResults = await Promise.allSettled([playback.dispose()]);
                const client = await binding;
                await Promise.allSettled(captureCreations);
                await Promise.allSettled([...captureOwners].map((owner) => client.capture.execute({ command: "close", owner }, () => { })));
                captureOwners.clear();
                await Promise.allSettled(exportCreations);
                await Promise.allSettled([...exportOwners].map((owner) => client.export.execute({ command: "close", owner }, () => { })));
                exportOwners.clear();
                await Promise.allSettled(processingCreations);
                await Promise.allSettled([...processingOwners].map((owner) => client.processing.execute({ command: "close", owner }, () => { })));
                await Promise.allSettled([...processingOperations].map((id) => client.processing.execute({ command: "cancel", id }, () => { })));
                await Promise.allSettled(active);
                const results = [
                    ...playbackResults,
                    ...(await Promise.allSettled([...callbacks.values()].map((remove) => Promise.resolve().then(remove)))),
                ];
                subscriptions.clear();
                callbacks.clear();
                try {
                    const client = await binding;
                    await client.runtime.shutdownProcessing();
                }
                catch (reason) {
                    results.push({ status: "rejected", reason });
                }
                const errors = results.flatMap((result) => result.status === "rejected" ? [result.reason] : []);
                if (errors.length)
                    throw new AggregateError(errors, "Renderer services failed to close");
            })());
        },
    };
}
