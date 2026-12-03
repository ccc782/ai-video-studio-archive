import { Project } from "../project/project.js";
import { observeProjectPlayback } from "../project/playback.js";
import { HostClientError } from "./client-error.js";
import { reduceTimelineModel } from "../state/timeline-model-reducer.js";
import { installModelFiles } from "../models/install.js";
/** Business model projection; execution, preparation and draining belong to Player. */
class PlaybackModel {
    #commands;
    ready;
    #options;
    #closing;
    #model;
    #generation = 0;
    #revision = 0;
    #project;
    #detachProject() {
        this.#revision = Math.max(this.#revision, this.#model?.revision ?? 0);
        this.#project?.release();
        this.#project = undefined;
        ++this.#generation;
    }
    #loadPresentationRequestId = 0;
    #presentationWatermark = null;
    constructor(commands, ready, options) {
        this.#commands = commands;
        this.ready = ready;
        this.#options = options;
    }
    async #call(operation) {
        await this.ready;
        if (this.#closing)
            throw new HostClientError("host-disposed", "Playback session closed");
        return operation(this.#commands);
    }
    dispose() {
        if (this.#closing)
            return this.#closing;
        this.#detachProject();
        this.#model = undefined;
        this.#closing = this.ready
            .catch(() => { })
            .then(() => this.#commands.dispose());
        return this.#closing;
    }
    async clearModel() {
        this.#detachProject();
        this.#model = undefined;
        this.#presentationWatermark = null;
        await this.#call((player) => player.clearModel());
    }
    /** Borrows the accepted model; callers must not mutate it. */
    getAcceptedModel() {
        return this.#model ?? null;
    }
    loadProject(model) {
        if (model instanceof Project && this.#project?.project === model) {
            return this.#project.synchronize();
        }
        this.#detachProject();
        if (model instanceof Project) {
            this.#model = undefined;
            this.#project = observeProjectPlayback(model, {
                load: (value) => this.#loadModel(value),
                update: (request) => this.#updateModel(request),
                nextRevision: () => (this.#revision =
                    Math.max(this.#revision, this.#model?.revision ?? 0) + 1),
            }, this.#options.projectView, this.#options.projectViewPreservesPatches);
            return this.#project.ready;
        }
        return this.#loadModel(model);
    }
    async #loadModel(model) {
        const previous = this.#model;
        if (previous &&
            previous.projectId === model.projectId &&
            previous.timelineId === model.timelineId &&
            model.revision < previous.revision)
            return {
                accepted: true,
                acceptedRevision: previous.revision,
                presentationRequestId: this.#loadPresentationRequestId,
                reused: true,
            };
        const generation = this.#generation;
        const result = await this.#call((player) => player.loadProject(model));
        if (!result.accepted) {
            if (generation === this.#generation && !this.#closing)
                if (result.error)
                    this.#options.onRejectedModel?.(model, result.error);
            return { accepted: false, error: result.error };
        }
        if (generation === this.#generation && !this.#closing) {
            this.#model = model;
            this.#loadPresentationRequestId = result.presentationRequestId;
            this.#presentationWatermark = model.revision;
            await this.#options.onAcceptedModel?.(model, {
                presentationRequestId: result.presentationRequestId,
                presentationWatermark: model.revision,
            });
        }
        return {
            accepted: true,
            acceptedRevision: model.revision,
            presentationRequestId: result.presentationRequestId,
        };
    }
    async loadAssetPlayback(asset, options) {
        this.#detachProject();
        const generation = this.#generation;
        const result = await this.#call((player) => player.loadAssetPlayback(asset, options));
        if (!result.accepted)
            return { accepted: false, error: result.error };
        if (generation === this.#generation && !this.#closing) {
            this.#model = undefined;
            this.#presentationWatermark = null;
        }
        return {
            accepted: true,
            acceptedRevision: options.revision ?? 0,
            presentationRequestId: result.presentationRequestId,
        };
    }
    updateProject(request) {
        // Explicit render operations are used for transient editing and engine stories.
        // A later authored update must reconcile from the canonical Project.
        if (this.#project)
            return this.#project.updateRender(request);
        return this.#updateModel(request);
    }
    async #updateModel(request) {
        if (this.#model &&
            this.#model.timelineId === request.timelineId &&
            request.watermark <= this.#model.revision)
            return {
                ok: true,
                acceptedWatermark: this.#model.revision,
                presentationWatermark: this.#presentationWatermark,
            };
        const generation = this.#generation;
        const result = await this.#call((player) => player.updateProject(request));
        if (!result.ok &&
            generation === this.#generation &&
            !this.#closing &&
            this.#model) {
            const project = this.#model;
            const timeline = project.timelines.find((value) => value.id === request.timelineId);
            const next = timeline
                ? reduceTimelineModel(timeline, {
                    ...request,
                    revision: request.watermark,
                })
                : null;
            const rejected = next
                ? {
                    ...project,
                    revision: request.watermark,
                    timelines: project.timelines.map((value) => value.id === next.id ? next : value),
                }
                : project;
            this.#options.onRejectedModel?.(rejected, result.error ?? { code: result.code });
        }
        if (result.ok && generation === this.#generation && !this.#closing) {
            const project = this.#model;
            const timeline = project?.timelines.find((value) => value.id === request.timelineId);
            if (project &&
                timeline &&
                request.watermark > project.revision &&
                result.acceptedWatermark === request.watermark) {
                const next = reduceTimelineModel(timeline, {
                    ...request,
                    revision: request.watermark,
                });
                this.#model = next
                    ? {
                        ...project,
                        revision: request.watermark,
                        timelines: project.timelines.map((value) => value.id === next.id ? next : value),
                    }
                    : undefined;
                if (this.#model)
                    await this.#options.onAcceptedModel?.(this.#model, {
                        presentationWatermark: result.presentationWatermark,
                    });
            }
            this.#presentationWatermark = result.presentationWatermark;
        }
        return result;
    }
}
/** Shared SDK binding; only the platform bindings create handles and transport callbacks. */
export function bindPlayback(options) {
    const players = new Set();
    let closing;
    return {
        dispose() {
            return (closing ??= Promise.allSettled([...players].map((player) => player.dispose())).then((results) => {
                const errors = results.flatMap((result) => result.status === "rejected" ? [result.reason] : []);
                if (errors.length)
                    throw new AggregateError(errors, "Playback players failed to dispose");
            }));
        },
        createPlayer(observers = {}) {
            if (closing)
                throw new HostClientError("host-disposed", "Playback services closed");
            const player = options.createPlayer();
            const initialization = player.ready;
            const lifetime = new AbortController();
            const disposeBinding = player.dispose.bind(player);
            let disposed;
            const dispose = () => {
                lifetime.abort();
                return (disposed ??= disposeBinding());
            };
            // Preserve the binding's original model commands before publishing projections.
            const commands = {
                loadProject: player.loadProject.bind(player),
                loadAssetPlayback: player.loadAssetPlayback.bind(player),
                updateProject: player.updateProject.bind(player),
                clearModel: player.clearModel.bind(player),
                dispose,
            };
            const ready = initialization
                .then(async () => {
                const accepted = await player.setProcessingEventCallback((event) => {
                    if (event.kind === "model-files-required")
                        installModelFiles(options.modelFiles, options.completeModels, event, lifetime.signal);
                    try {
                        observers.onProcessingEvent?.(event);
                    }
                    catch (error) {
                        console.warn("[flux] Playback processing observer failed", error);
                    }
                });
                if (!accepted)
                    throw Object.assign(new Error("Playback processing subscription rejected"), { code: "initialization-failed", source: "playback" });
            })
                .catch(async (error) => {
                await dispose().catch((cause) => console.warn("[flux] Playback initialization cleanup failed", cause));
                throw error;
            });
            void ready.catch(() => { });
            const model = new PlaybackModel(commands, ready, observers);
            const controls = {
                play: player.play.bind(player),
                pause: player.pause.bind(player),
                seek: player.seek.bind(player),
                startScrub: player.startScrub.bind(player),
                scrubTo: player.scrubTo.bind(player),
                stopScrub: player.stopScrub.bind(player),
                setPlaybackRate: player.setPlaybackRate.bind(player),
            };
            const command = async (invoke) => {
                await ready;
                if (lifetime.signal.aborted)
                    throw new HostClientError("host-disposed", "Playback session closed");
                return invoke();
            };
            const published = Object.assign(player, {
                play: (position) => command(() => controls.play(position)),
                pause: () => command(() => controls.pause()),
                seek: (position) => command(() => controls.seek(position)),
                startScrub: () => command(() => controls.startScrub()),
                scrubTo: (position) => command(() => controls.scrubTo(position)),
                stopScrub: () => command(() => controls.stopScrub()),
                setPlaybackRate: (rate) => command(() => controls.setPlaybackRate(rate)),
                ready,
                loadProject: model.loadProject.bind(model),
                loadAssetPlayback: model.loadAssetPlayback.bind(model),
                updateProject: model.updateProject.bind(model),
                clearModel: model.clearModel.bind(model),
                getAcceptedModel: model.getAcceptedModel.bind(model),
                dispose: () => {
                    lifetime.abort();
                    return model.dispose().finally(() => players.delete(published));
                },
            });
            players.add(published);
            void ready.catch(() => players.delete(published));
            return published;
        },
    };
}
