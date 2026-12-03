import { MemoryToRenderConverter } from "../converters/memory-to-render-converter.js";
import { produceModelState } from "../state/model-state.js";
/** A player's projection of one Project. Execution and preparation stay in C++. */
export function observeProjectPlayback(project, commands, projectView, projectViewPreservesPatches) {
    const converter = new MemoryToRenderConverter();
    let attached = true;
    let accepted;
    let acceptedView;
    let completion = {
        accepted: false,
        code: "project-detached",
    };
    let tail = Promise.resolve();
    const enqueue = (work) => {
        const pending = tail.then(work);
        tail = pending.then(() => { }, () => {
            accepted = undefined;
            acceptedView = undefined;
        });
        return pending;
    };
    const view = (state) => projectView ? projectView(state) : state;
    const load = async (state, display) => {
        if (!attached)
            return { accepted: false, code: "project-detached" };
        const model = converter.convert(display);
        const revision = commands.nextRevision();
        const result = await commands.load({
            ...model,
            revision,
            timelines: model.timelines.map((timeline) => timeline.id === model.timelineId ? { ...timeline, revision } : timeline),
        });
        if (result.accepted && attached) {
            accepted = state;
            acceptedView = display;
            completion = {
                ...result,
                presentationWatermark: result.acceptedRevision,
            };
        }
        return result;
    };
    const initial = project.getSnapshot();
    const ready = enqueue(() => attached
        ? Promise.resolve(view(initial)).then((display) => load(initial, display))
        : Promise.resolve({ accepted: false, code: "project-detached" }));
    const synchronize = async (state, change) => {
        if (!attached)
            return { accepted: false, code: "project-detached" };
        if (accepted === state)
            return completion;
        const display = await view(state);
        if (!attached)
            return { accepted: false, code: "project-detached" };
        const timelineId = display.state.timelineId;
        const beforeTimeline = acceptedView?.timelines[timelineId];
        const timeline = display.timelines[timelineId];
        const reusePatches = change &&
            accepted === change.before &&
            projectViewPreservesPatches?.(change);
        const patches = projectView && acceptedView && !reusePatches
            ? produceModelState(acceptedView, () => display).patches
            : change?.patches;
        if (acceptedView &&
            accepted &&
            (!change || accepted === change.before) &&
            beforeTimeline &&
            timeline &&
            patches &&
            patches.every((patch) => patch.path.length > 2 &&
                patch.path[0] === "timelines" &&
                patch.path[1] === timelineId)) {
            const conversion = converter.convert(display, beforeTimeline, timeline, patches.map((patch) => ({ ...patch, path: patch.path.slice(2) })));
            if (conversion.kind === "incremental") {
                if (conversion.operations.length) {
                    const result = await commands.update({
                        timelineId,
                        operations: conversion.operations,
                        compositionWidth: timeline.compositionWidth,
                        compositionHeight: timeline.compositionHeight,
                        watermark: commands.nextRevision(),
                    });
                    if (!result.ok)
                        throw Object.assign(new Error(result.error?.message ?? result.code), result.error ?? { code: result.code });
                    if (completion.accepted)
                        completion = {
                            ...completion,
                            acceptedRevision: result.acceptedWatermark,
                            presentationWatermark: result.presentationWatermark,
                        };
                }
                if (attached) {
                    accepted = state;
                    acceptedView = display;
                }
                return completion;
            }
        }
        if (acceptedView && !converter.hasPlaybackChanges(acceptedView, display)) {
            accepted = state;
            acceptedView = display;
            return completion;
        }
        const result = await load(state, display);
        if (!result.accepted)
            throw Object.assign(new Error(result.error?.message ?? "Project model rejected"), result.error ?? { code: result.code });
        return completion;
    };
    const release = project.subscribe((change) => enqueue(async () => {
        await synchronize(change.state, change);
    }));
    return {
        ready,
        project,
        synchronize() {
            const state = project.getSnapshot();
            return enqueue(() => synchronize(state));
        },
        updateRender(request) {
            return enqueue(async () => {
                if (!attached)
                    throw new Error("Project playback was detached");
                accepted = undefined;
                acceptedView = undefined;
                return commands.update({
                    ...request,
                    watermark: Math.max(request.watermark, commands.nextRevision()),
                });
            });
        },
        release() {
            attached = false;
            release();
        },
    };
}
