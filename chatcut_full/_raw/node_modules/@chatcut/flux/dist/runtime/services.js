import { renderProject } from "../project/render.js";
import { Project } from "../project/project.js";
import { startTask } from "../task.js";
import { resourceCapabilities, } from "../resources/tasks.js";
import { HostClientError } from "../bindings/client-error.js";
import { ProcessingClient } from "../processing/client.js";
import { createCaptureSession, } from "../capture/session.js";
import { createExportSession } from "../export/session.js";
/** One SDK runtime owns session admission, file installation and transport cleanup. */
export function createRuntime(options) {
    const bindings = options.bindings;
    const processing = new ProcessingClient({
        binding: bindings.processing,
        files: options.modelFiles,
    });
    let capture;
    let exporter;
    const active = new Set();
    let closing;
    const assertOpen = () => {
        if (closing)
            throw new HostClientError("host-disposed", "Flux runtime is closed");
    };
    const ready = Promise.all([options.ready, processing.ready]).then(() => { });
    void ready.catch(() => { });
    const invoke = async (call) => {
        await ready;
        assertOpen();
        return call();
    };
    const track = (task) => {
        assertOpen();
        active.add(task);
        void task.result.then(() => active.delete(task), () => active.delete(task));
        return task;
    };
    const resources = resourceCapabilities(options.resources, invoke, track);
    const publicBindings = { ...bindings };
    delete publicBindings.resources;
    return {
        ...publicBindings,
        ready,
        project: {
            create(model) {
                assertOpen();
                return new Project(model);
            },
        },
        playback: {
            createPlayer: (observers) => {
                assertOpen();
                return bindings.playback.createPlayer(observers);
            },
        },
        media: {
            readInfo: (path) => invoke(() => bindings.media.readInfo(path)),
            readFrameTimestamp: (path, timestamp) => invoke(() => bindings.media.readFrameTimestamp(path, timestamp)),
            decodeAudio: (path, decodeOptions) => invoke(() => bindings.media.decodeAudio(path, decodeOptions)),
            transcodeAudio: (path, transcodeOptions) => invoke(() => bindings.media.transcodeAudio(path, transcodeOptions)),
            cancelAudio: (id) => invoke(() => bindings.media.cancelAudio(id)),
        },
        processing: {
            prepare: (model, runOptions) => {
                assertOpen();
                return track(processing.prepare(model, runOptions));
            },
            start: (request, runOptions) => {
                assertOpen();
                return track(processing.start(request, runOptions));
            },
            readResult: processing.readResult.bind(processing),
            syncModel: processing.syncModel.bind(processing),
            clearProject: processing.clearProject.bind(processing),
            cancelConsumer: processing.cancelConsumer.bind(processing),
            retryConsumer: processing.retryConsumer.bind(processing),
            readAppearance: processing.readAppearance.bind(processing),
            resolveProcessingRequirements: processing.resolveProcessingRequirements.bind(processing),
            readCachedResult: processing.readCachedResult.bind(processing),
            retainResult: processing.retainResult.bind(processing),
            discardResult: processing.discardResult.bind(processing),
            signal: processing.signal,
        },
        ...resources,
        capture: {
            capture(input) {
                assertOpen();
                capture ??= createCaptureSession({
                    binding: bindings.capture,
                    processing,
                });
                const model = renderProject(input.model);
                return track(startTask((signal) => capture.capture({ ...input, model, signal }), input.signal)).result;
            },
        },
        export: {
            startAudio(input) {
                assertOpen();
                exporter ??= createExportSession({
                    binding: bindings.export,
                    processing,
                });
                return track(exporter.startAudio(input));
            },
            startVideo(input) {
                assertOpen();
                exporter ??= createExportSession({
                    binding: bindings.export,
                    processing,
                });
                return track(exporter.startVideo(input));
            },
        },
        dispose() {
            return (closing ??= (async () => {
                for (const task of active)
                    task.cancel();
                const results = await Promise.allSettled([
                    capture?.dispose(),
                    exporter?.dispose(),
                ]);
                await Promise.allSettled([...active].map((task) => task.result));
                results.push(...(await Promise.allSettled([
                    processing.dispose(),
                    options.resources.dispose(),
                ])));
                results.push(...(await Promise.allSettled([bindings.dispose()])));
                const errors = results.flatMap((result) => result.status === "rejected" ? [result.reason] : []);
                if (errors.length)
                    throw new AggregateError(errors, "Flux runtime failed to close");
            })());
        },
    };
}
