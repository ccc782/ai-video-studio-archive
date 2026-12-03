import { maskControlToRender, rebaseMaskControl } from "../mask-control.js";
import { convertClipTiming, timelineDurationFrames } from "./clip-timing.js";
import { validateMotionGraphicAnalysisProject } from "../motion-graphic-analysis.js";
import { colorGradeLutReferences, colorGradeToRender } from "../color-grade.js";
import { isCaptionCardVoicedOnlyByDisabledItems } from "../captions/caption-source-visibility.js";
import isEqual from "lodash/isEqual.js";
import { createTimelinePatchChange, } from "../state/timeline-change.js";
import { findBuiltinPixelEffect } from "../builtins/pixel-effects.js";
import { flattenAssetProperties, getAssetPropertyReferences, } from "../assets/properties.js";
import { hasCaptionTemplate, captionProcessingSignature, } from "../captions/caption-templates.js";
import { compileClipTiming } from "../speed-curve.js";
import { resolvePixelCapabilities } from "../processing-capabilities.js";
import { add, convertFrameRangeToMicroseconds, convertFramePositionToMicroseconds, convertFrameToMicroseconds, convertNumberToFrame, convertNumberToMicroseconds, subtract, } from "../time.js";
import { resolveAudioCapabilities, resolveMotionGraphicCapabilities, capabilityConditionsUseProperties, } from "../processing-capabilities.js";
import { findBuiltinAudioEffect } from "../builtins/audio-effects.js";
import { convertCaptionCardTiming, convertMemoryTimelineStateToRender, convertRenderCaptionModelsToOperations, } from "./memory-to-render-operations.js";
import { BUILTIN_AUDIO_EFFECT_IDS, BUILTIN_AUDIO_TRANSITION_IDS, BUILTIN_PIXEL_EFFECT_IDS, BUILTIN_PIXEL_TRANSITION_IDS, } from "../builtins/index.js";
import { getSoloedAudioTrackIds, isTrackAudioMuted, } from "../timeline/track-audio-state.js";
import { effectiveComposite, effectiveItem, flattenItemControls, } from "../item-controls.js";
export { convertRenderCaptionModelsToOperations };
class RenderCache {
    previous;
    #entries = new Map();
    constructor(previous) {
        this.previous = previous;
    }
    asset(key, inputs, convert) {
        return this.#get("asset", key, inputs, convert);
    }
    audioEffectItem(key, inputs, convert) {
        return this.#get("audioEffectItem", key, inputs, convert);
    }
    item(key, inputs, convert) {
        return this.#get("item", key, inputs, convert);
    }
    pixelEffectItem(key, inputs, convert) {
        return this.#get("pixelEffectItem", key, inputs, convert);
    }
    track(key, inputs, convert) {
        return this.#get("track", key, inputs, convert);
    }
    transitionItem(key, inputs, convert) {
        return this.#get("transitionItem", key, inputs, convert);
    }
    #get(kind, key, inputs, convert) {
        let entriesByKey = this.#entries.get(kind);
        if (!entriesByKey) {
            entriesByKey = new Map();
            this.#entries.set(kind, entriesByKey);
        }
        const previous = entriesByKey.get(key) ?? this.previous?.get(kind)?.get(key);
        if (previous &&
            previous.inputs.length === inputs.length &&
            inputs.every((input, index) => Object.is(previous.inputs[index], input))) {
            entriesByKey.set(key, previous);
            return previous.render;
        }
        const render = convert();
        entriesByKey.set(key, { inputs, render });
        return render;
    }
    get values() {
        return this.#entries;
    }
}
export class MemoryToRenderConverter {
    #projects = new Map();
    #playbackAssetIds = new WeakMap();
    #lastPlaybackComparison;
    /** Property edits can change capability conditions or appearance inputs. */
    requiresMediaProcessingSync(project, before, after, patches) {
        if (convertCaptionCardTiming(before, after, patches) ||
            convertClipTiming(before, after, project.frameRate, patches))
            return false;
        return this.#requiresMediaProcessingSync(project, createTimelinePatchChange(before, after, patches));
    }
    #requiresMediaProcessingSync(project, timelineChange) {
        if (captionProcessingSignature(timelineChange.before.captions) !==
            captionProcessingSignature(timelineChange.after.captions))
            return true;
        return timelineChange.changes.some((change) => {
            if (change.opcode === "STATE.PATCH" ||
                change.opcode === "ITEM.UPDATE" ||
                change.opcode === "EFFECT.UPDATE") {
                const conversion = convertMemoryTimelineStateToRender({ ...timelineChange, changes: [change] }, project.frameRate);
                if (conversion.kind === "full")
                    return true;
                return conversion.operations.some((operation) => {
                    if (operation.type === "captions.card.properties.set" ||
                        operation.type === "captions.track.properties.set" ||
                        operation.type === "captions.item.properties.set")
                        return false;
                    if (operation.type === "animation.track.set")
                        return operation.path.startsWith("colorGrade.");
                    if (operation.type !== "item.properties.set")
                        return true;
                    return this.processorPropertiesRequireSync(project, timelineChange.after, operation.itemId, operation.namespace, new Set([
                        ...Object.keys(operation.set ?? {}),
                        ...(operation.unset ?? []),
                    ]), timelineChange.before);
                });
            }
            return true;
        });
    }
    processorPropertiesRequireSync(project, timeline, itemId, namespace, keys, beforeTimeline) {
        if (namespace === "motionGraphic.props") {
            const item = timeline.items[itemId];
            const asset = item && "assetId" in item ? project.assets[item.assetId] : undefined;
            if (!asset || asset.type !== "motion-graphic")
                return true;
            return capabilityConditionsUseProperties(asset.capabilities ?? [], keys);
        }
        if (namespace !== "pixelEffect.props" && namespace !== "audioEffect.props")
            return false;
        const pixel = namespace === "pixelEffect.props";
        const effect = (pixel ? timeline.pixelEffects : timeline.audioEffects).find((entry) => entry.id === itemId);
        if (!effect)
            return true;
        const asset = project.assets[effect.assetId] ??
            (pixel
                ? findBuiltinPixelEffect(effect.assetId)
                : findBuiltinAudioEffect(effect.assetId));
        if (!asset ||
            (asset.type !== "pixel-effect" && asset.type !== "audio-effect"))
            return true;
        const affected = capabilityConditionsUseProperties(asset.capabilities ?? [], keys);
        return affected;
    }
    getPlaybackAssetIds(project) {
        const render = this.convert(project);
        const cached = this.#playbackAssetIds.get(render);
        if (cached)
            return cached;
        const ids = Object.freeze([
            ...new Set([
                ...render.audioAssets,
                ...render.audioEffectAssets,
                ...render.audioTransitionAssets,
                ...render.captionsAssets,
                ...render.gifAssets,
                ...render.imageAssets,
                ...render.lutAssets,
                ...render.motionGraphicAssets,
                ...render.pixelEffectAssets,
                ...render.pixelTransitionAssets,
                ...render.svgAssets,
                ...render.videoAssets,
            ].map((asset) => asset.id)),
        ]);
        this.#playbackAssetIds.set(render, ids);
        return ids;
    }
    /** Compares playback inputs for the selected Timeline and its dependencies. */
    hasPlaybackChanges(before, after, timelineId) {
        if (before === after)
            return false;
        const select = (project) => timelineId && project.state.timelineId !== timelineId
            ? {
                ...project,
                state: { ...project.state, timelineId: timelineId },
            }
            : project;
        const beforeRender = this.convert(select(before));
        const afterRender = this.convert(select(after));
        const previous = this.#lastPlaybackComparison;
        if (previous &&
            ((previous.before === beforeRender && previous.after === afterRender) ||
                (previous.before === afterRender && previous.after === beforeRender)))
            return previous.changed;
        const changed = !isEqual(beforeRender, afterRender);
        this.#lastPlaybackComparison = {
            before: beforeRender,
            after: afterRender,
            changed,
        };
        return changed;
    }
    convert(memoryProject, ...update) {
        if (update.length) {
            const [before, after, patches] = update;
            const timing = convertCaptionCardTiming(...update) ??
                convertClipTiming(before, after, memoryProject.frameRate, patches);
            if (timing)
                return { kind: "incremental", operations: [timing] };
        }
        validateMotionGraphicAnalysisProject(memoryProject);
        if (update.length) {
            const [before, after, patches] = update;
            const timelineChange = createTimelinePatchChange(before, after, patches);
            // Capability declarations follow committed timing and property conditions.
            const hasCapabilityConsumers = Object.values(memoryProject.timelines).some((timeline) => captionProcessingSignature(timeline.captions) !== "[]" ||
                [
                    ...timeline.pixelEffects,
                    ...timeline.audioEffects,
                    ...Object.values(timeline.items).filter((item) => item.type === "motion-graphic"),
                ].some((item) => {
                    if (!("assetId" in item))
                        return false;
                    const asset = memoryProject.assets[item.assetId] ??
                        findBuiltinPixelEffect(item.assetId) ??
                        findBuiltinAudioEffect(item.assetId);
                    return (asset && "capabilities" in asset && !!asset.capabilities?.length);
                }));
            const conversion = convertMemoryTimelineStateToRender(timelineChange, memoryProject.frameRate);
            const appearanceFieldsOnly = conversion.kind === "incremental" &&
                conversion.operations.length > 0 &&
                conversion.operations.every((operation) => operation.type === "item.properties.set" &&
                    operation.namespace === "appearance");
            if (hasCapabilityConsumers &&
                this.#requiresMediaProcessingSync(memoryProject, timelineChange) &&
                !appearanceFieldsOnly)
                return { kind: "full" };
            if (conversion.kind === "incremental" &&
                conversion.operations.some((operation) => {
                    if (operation.type !== "item.properties.set" ||
                        (operation.namespace !== "pixelEffect.props" &&
                            operation.namespace !== "colorGrade"))
                        return false;
                    const effect = after.pixelEffects.find((effect) => effect.id === operation.itemId);
                    const asset = effect &&
                        (memoryProject.assets[effect.assetId] ??
                            findBuiltinPixelEffect(effect.assetId));
                    const properties = asset && "properties" in asset ? asset.properties : undefined;
                    const keys = new Set([
                        ...Object.keys(operation.set ?? {}),
                        ...(operation.unset ?? []),
                    ]);
                    if (operation.namespace === "colorGrade")
                        return [...keys].some((key) => key === "sourceLut" || key.endsWith(".lookLut"));
                    return flattenAssetProperties(properties).some((property) => property.type === "lut" && keys.has(property.key));
                }))
                return { kind: "full" };
            if (conversion.kind !== "incremental")
                return conversion;
            const affectedCapabilities = new Set(conversion.operations.flatMap((operation) => {
                if (operation.type !== "item.properties.set" ||
                    operation.namespace !== "pixelEffect.props")
                    return [];
                const effect = after.pixelEffects.find((effect) => effect.id === operation.itemId);
                if (!effect)
                    return [];
                const asset = memoryProject.assets[effect.assetId] ??
                    findBuiltinPixelEffect(effect.assetId);
                const keys = new Set([
                    ...Object.keys(operation.set ?? {}),
                    ...(operation.unset ?? []),
                ]);
                return asset?.type === "pixel-effect" &&
                    capabilityConditionsUseProperties(asset.capabilities ?? [], keys)
                    ? [operation.itemId]
                    : [];
            }));
            if (!affectedCapabilities.size)
                return conversion;
            const previewProject = memoryProject.timelines[after.id] === after
                ? memoryProject
                : {
                    ...memoryProject,
                    timelines: { ...memoryProject.timelines, [after.id]: after },
                };
            const timeline = this.convert(previewProject).timelines.find((candidate) => candidate.id === after.id);
            const effects = new Map(timeline?.pixelEffectItems.map((effect) => [effect.id, effect]));
            return {
                ...conversion,
                operations: conversion.operations.map((operation) => operation.type === "item.properties.set" &&
                    operation.namespace === "pixelEffect.props" &&
                    affectedCapabilities.has(operation.itemId)
                    ? {
                        ...operation,
                        resolvedCapabilities: (() => {
                            const rendered = effects.get(operation.itemId);
                            if (rendered)
                                return rendered.resolvedCapabilities;
                            const effect = after.pixelEffects.find((effect) => effect.id === operation.itemId);
                            const asset = effect &&
                                (memoryProject.assets[effect.assetId] ??
                                    findBuiltinPixelEffect(effect.assetId));
                            return effect && asset?.type === "pixel-effect"
                                ? resolvePixelCapabilities(asset, effect)
                                : undefined;
                        })(),
                    }
                    : operation),
            };
        }
        const { assets: memoryAssets, frameRate, projectId: memoryProjectId, state: memoryState, timelines: memoryTimelines, } = memoryProject;
        const { timelineId: memoryTimelineId } = memoryState;
        const recent = this.#projects.get(memoryProjectId);
        const previous = recent?.[0];
        const cached = recent?.find((entry) => entry?.frameRate === frameRate &&
            entry.memoryTimelineId === memoryTimelineId &&
            entry.memoryAssets === memoryAssets &&
            entry.memoryTimelines === memoryTimelines);
        if (cached) {
            if (cached !== previous)
                this.#projects.set(memoryProjectId, [cached, previous]);
            return cached.renderProject;
        }
        const renderCache = new RenderCache(previous?.renderCache);
        const renderProject = this.#convertProject(memoryProject, renderCache);
        this.#projects.set(memoryProjectId, [
            {
                frameRate,
                memoryTimelineId,
                memoryAssets,
                memoryTimelines,
                renderCache: renderCache.values,
                renderProject,
            },
            previous,
        ]);
        return renderProject;
    }
    #convertProject(memoryProject, renderCache) {
        const { assets: memoryAssets, frameRate, projectId: memoryProjectId, state: memoryState, timelines: memoryTimelines, } = memoryProject;
        const { timelineId: memoryTimelineId } = memoryState;
        const memoryReachableTimelines = collectReachableTimelines(memoryTimelineId, memoryTimelines);
        const renderVideoStreams = memoryReachableTimelines.map(({ memoryTimeline }) => convertVideoStreams(memoryTimeline, memoryAssets));
        const renderTimelines = memoryReachableTimelines.map(({ memoryTimelineId, memoryTimeline }) => convertTimeline(memoryTimelineId, memoryTimeline, memoryAssets, renderCache, frameRate));
        const renderItems = renderTimelines.flatMap((renderTimeline) => [
            ...renderTimeline.audioItems,
            ...renderTimeline.captionsItems,
            ...renderTimeline.gifItems,
            ...renderTimeline.imageItems,
            ...renderTimeline.motionGraphicItems,
            ...renderTimeline.svgItems,
            ...renderTimeline.videoItems,
        ]);
        const usedAssetIds = new Set(renderItems.map((item) => item.assetId));
        for (const effect of renderTimelines.flatMap((timeline) => timeline.pixelEffectItems)) {
            const asset = memoryAssets[effect.assetId] ?? findBuiltinPixelEffect(effect.assetId);
            const properties = asset && "properties" in asset ? asset.properties : undefined;
            for (const reference of getAssetPropertyReferences(properties, effect.propertyOverrides))
                usedAssetIds.add(reference.assetId);
        }
        for (const { memoryTimeline: timeline } of memoryReachableTimelines) {
            for (const item of Object.values(timeline.items)) {
                if (item.type === "audio" ||
                    item.enabled === false ||
                    item.colorGrade?.enabled === false)
                    continue;
                for (const reference of colorGradeLutReferences(item.colorGrade))
                    usedAssetIds.add(reference.assetId);
            }
        }
        const renderReferencedAssets = Object.values(memoryAssets)
            .filter((memoryAsset) => usedAssetIds.has(memoryAsset.id))
            .flatMap((memoryAsset) => renderCache.asset(`referenced:${memoryAsset.id}`, [memoryAsset], () => convertAsset(memoryAsset)))
            .filter((renderAsset) => renderAsset.type === "lut" ||
            renderAsset.type === "captions" ||
            renderAsset.path !== "" ||
            renderAsset.type === "motion-graphic");
        const hasMotionGraphics = renderTimelines.some((renderTimeline) => renderTimeline.motionGraphicItems.length > 0 ||
            renderTimeline.captionsItems.some(hasCaptionTemplate));
        const renderMediaAssets = hasMotionGraphics
            ? convertEmbeddedMediaAssetsWithCache(memoryAssets, renderCache)
            : renderReferencedAssets;
        const renderVideoAssets = [
            ...renderMediaAssets.filter((renderAsset) => renderAsset.type === "video"),
            ...uniqueAssets(renderVideoStreams.flatMap(({ videoAssets }) => videoAssets)),
        ];
        const renderCaptionsAssets = renderReferencedAssets.filter((renderAsset) => renderAsset.type === "captions");
        const renderAudioAssets = [
            ...renderReferencedAssets.filter((renderAsset) => renderAsset.type === "audio"),
            ...uniqueAssets(renderVideoStreams.flatMap(({ audioAssets }) => audioAssets)),
        ];
        const renderImageAssets = renderMediaAssets.filter((renderAsset) => renderAsset.type === "image");
        const renderLutAssets = renderReferencedAssets.filter((asset) => asset.type === "lut");
        const renderGifAssets = renderMediaAssets.filter((renderAsset) => renderAsset.type === "gif");
        const renderMotionGraphicAssets = renderReferencedAssets.filter((renderAsset) => renderAsset.type === "motion-graphic");
        const renderSvgAssets = renderMediaAssets.filter((renderAsset) => renderAsset.type === "svg");
        const renderPixelEffectItems = renderTimelines.flatMap((renderTimeline) => renderTimeline.pixelEffectItems);
        const renderAudioEffectItems = renderTimelines.flatMap((renderTimeline) => renderTimeline.audioEffectItems);
        const renderAudioTransitionItems = renderTimelines.flatMap((renderTimeline) => renderTimeline.audioTransitionItems);
        const renderPixelTransitionItems = renderTimelines.flatMap((renderTimeline) => renderTimeline.pixelTransitionItems);
        const usedPixelEffectAssetIds = new Set(renderPixelEffectItems.map((renderItem) => renderItem.assetId));
        const usedAudioEffectAssetIds = new Set(renderAudioEffectItems.map((renderItem) => renderItem.assetId));
        const usedAudioTransitionAssetIds = new Set(renderAudioTransitionItems.map((renderItem) => renderItem.assetId));
        const usedPixelTransitionAssetIds = new Set(renderPixelTransitionItems.map((renderItem) => renderItem.assetId));
        const renderPixelEffectAssets = Array.from(usedPixelEffectAssetIds)
            .flatMap((memoryAssetId) => {
            const memoryAsset = memoryAssets[memoryAssetId];
            return memoryAsset?.type === "pixel-effect" &&
                !BUILTIN_PIXEL_EFFECT_IDS.has(memoryAsset.id)
                ? [memoryAsset]
                : [];
        })
            .map((memoryAsset) => renderCache.asset(`pixelEffect:${memoryAsset.id}`, [memoryAsset], () => convertPixelEffectAsset(memoryAsset)));
        const renderAudioEffectAssets = Object.values(memoryAssets)
            .filter((memoryAsset) => memoryAsset.type === "audio-effect" &&
            usedAudioEffectAssetIds.has(memoryAsset.id) &&
            !BUILTIN_AUDIO_EFFECT_IDS.has(memoryAsset.id))
            .map((memoryAsset) => renderCache.asset(`audioEffect:${memoryAsset.id}`, [memoryAsset], () => {
            if (!("path" in memoryAsset) || !memoryAsset.path) {
                throw new Error(`Audio Effect ${memoryAsset.id} has no path`);
            }
            return {
                path: memoryAsset.path,
                runtime: memoryAsset.runtime,
                description: memoryAsset.description,
                id: memoryAsset.id,
                name: memoryAsset.name,
                properties: memoryAsset.properties,
                type: memoryAsset.type,
            };
        }));
        const renderAudioTransitionAssets = Object.values(memoryAssets)
            .filter((memoryAsset) => memoryAsset.type === "audio-transition" &&
            usedAudioTransitionAssetIds.has(memoryAsset.id) &&
            !BUILTIN_AUDIO_TRANSITION_IDS.has(memoryAsset.id))
            .map((memoryAsset) => {
            if (!memoryAsset.path) {
                throw new Error(`Audio Transition ${memoryAsset.id} has no path`);
            }
            return {
                id: memoryAsset.id,
                path: memoryAsset.path,
                properties: memoryAsset.properties ?? [],
                type: memoryAsset.type,
            };
        });
        const renderPixelTransitionAssets = Object.values(memoryAssets)
            .filter((memoryAsset) => memoryAsset.type === "pixel-transition" &&
            usedPixelTransitionAssetIds.has(memoryAsset.id) &&
            !BUILTIN_PIXEL_TRANSITION_IDS.has(memoryAsset.id))
            .map((memoryAsset) => renderCache.asset(`pixelTransition:${memoryAsset.id}`, [memoryAsset], () => {
            if (!memoryAsset.path) {
                throw new Error(`Pixel Transition ${memoryAsset.id} has no path`);
            }
            return {
                path: memoryAsset.path,
                runtime: memoryAsset.runtime,
                id: memoryAsset.id,
                properties: flattenAssetProperties(memoryAsset.properties),
                type: memoryAsset.type,
            };
        }));
        const model = {
            timelineId: memoryTimelineId,
            frameRate,
            audioEffectAssets: renderAudioEffectAssets,
            audioTransitionAssets: renderAudioTransitionAssets,
            audioAssets: renderAudioAssets,
            captionsAssets: renderCaptionsAssets,
            pixelEffectAssets: renderPixelEffectAssets,
            pixelTransitionAssets: renderPixelTransitionAssets,
            gifAssets: renderGifAssets,
            imageAssets: renderImageAssets,
            lutAssets: renderLutAssets,
            motionGraphicAssets: renderMotionGraphicAssets,
            projectId: memoryProjectId,
            revision: 0,
            svgAssets: renderSvgAssets,
            timelines: renderTimelines,
            videoAssets: renderVideoAssets,
        };
        return model;
    }
}
export const memoryToRenderConverter = new MemoryToRenderConverter();
function convertTimeline(memoryTimelineId, memoryTimeline, memoryAssets, renderCache, frameRate) {
    const renderTrackItems = convertTracks(memoryTimeline, memoryAssets, renderCache, frameRate);
    const timelineItems = convertTimelineItems(memoryTimeline, memoryAssets, renderCache, frameRate);
    const renderedItemIds = new Set([...Object.values(renderTrackItems).flat(), ...timelineItems].map((item) => item.id));
    const hasTarget = (target) => target.kind !== "item" || renderedItemIds.has(target.itemId);
    const hasEndpoints = (transition) => renderedItemIds.has(transition.incomingItemId) &&
        renderedItemIds.has(transition.outgoingItemId);
    const durationFrames = timelineDurationFrames(memoryTimeline, frameRate);
    const renderTimeline = {
        audioEffectItems: memoryTimeline.audioEffects
            .filter((effect) => hasTarget(effect.target))
            .map((memoryEffect) => renderCache.audioEffectItem(`${memoryTimelineId}:${memoryEffect.id}`, [memoryEffect, memoryAssets[memoryEffect.assetId]], () => ({
            assetId: memoryEffect.assetId,
            enabled: memoryEffect.enabled,
            id: memoryEffect.id,
            propertyOverrides: memoryEffect.propertyOverrides,
            sortOrder: memoryEffect.sortOrder,
            target: memoryEffect.target,
            type: memoryEffect.type,
            resolvedCapabilities: (() => {
                const asset = memoryAssets[memoryEffect.assetId] ??
                    findBuiltinAudioEffect(memoryEffect.assetId);
                return asset?.type === "audio-effect"
                    ? resolveAudioCapabilities(asset, memoryEffect)
                    : [];
            })(),
        }))),
        audioItems: renderTrackItems.audioItems,
        captionsItems: convertCaptions(memoryTimeline, renderCache, frameRate, durationFrames),
        compositionHeight: memoryTimeline.compositionHeight,
        compositionWidth: memoryTimeline.compositionWidth,
        duration: convertFrameToMicroseconds(durationFrames, frameRate),
        pixelEffectItems: [
            ...[...memoryTimeline.pixelEffects]
                .filter((effect) => hasTarget(effect.target))
                .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) ||
                (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
                .map((memoryEffect) => {
                let startFrame = memoryEffect.startFrame;
                const durationFrames = memoryEffect.durationFrames;
                if (memoryEffect.target.kind === "item") {
                    const target = memoryTimeline.items[memoryEffect.target.itemId];
                    if (!target) {
                        throw new Error(`Missing pixel effect target item ${memoryEffect.target.itemId}`);
                    }
                    startFrame = add(startFrame, target.startFrame);
                }
                return renderCache.pixelEffectItem(`${memoryTimelineId}:${memoryEffect.id}`, [
                    memoryEffect,
                    memoryAssets[memoryEffect.assetId],
                    startFrame,
                    durationFrames,
                    frameRate,
                ], () => {
                    const { trackId: _, ...renderEffect } = memoryEffect;
                    const asset = memoryAssets[memoryEffect.assetId] ??
                        findBuiltinPixelEffect(memoryEffect.assetId);
                    const effect = {
                        ...renderEffect,
                        mask: maskControlToRender(memoryEffect.mask, startFrame, frameRate),
                        duration: convertFrameRangeToMicroseconds(startFrame, durationFrames, frameRate),
                        start: convertFrameToMicroseconds(startFrame, frameRate),
                    };
                    effect.resolvedCapabilities = resolvePixelCapabilities(asset?.type === "pixel-effect" ? asset : {}, effect);
                    return effect;
                });
            }),
        ].map((effect, sortOrder) => ({ ...effect, sortOrder })),
        gifItems: renderTrackItems.gifItems,
        id: memoryTimelineId,
        imageItems: renderTrackItems.imageItems,
        motionGraphicItems: renderTrackItems.motionGraphicItems,
        revision: 0,
        solidItems: renderTrackItems.solidItems,
        smoothAudioCuts: memoryTimeline.smoothAudioCuts,
        svgItems: renderTrackItems.svgItems,
        textItems: renderTrackItems.textItems,
        timelineItems,
        tracks: convertTimelineTracks(memoryTimeline, renderCache),
        audioTransitionItems: memoryTimeline.audioTransitions
            .filter(hasEndpoints)
            .map((memoryTransition) => renderCache.transitionItem(`${memoryTimelineId}:${memoryTransition.id}`, [memoryTransition], () => {
            const { durationFrames, ...transition } = memoryTransition;
            return {
                ...transition,
                duration: convertFrameToMicroseconds(durationFrames, frameRate),
            };
        })),
        pixelTransitionItems: memoryTimeline.pixelTransitions
            .filter(hasEndpoints)
            .map((memoryTransition) => renderCache.transitionItem(`${memoryTimelineId}:${memoryTransition.id}`, [memoryTransition], () => {
            const { durationFrames, ...transition } = memoryTransition;
            return {
                ...transition,
                duration: convertFrameToMicroseconds(durationFrames, frameRate),
            };
        })),
        videoItems: renderTrackItems.videoItems,
    };
    return renderTimeline;
}
const PROJECTED_MEDIA_ID_PREFIX = "__memory_video_stream__";
function convertVideoStreams(memoryTimeline, memoryAssets) {
    const renderAudioAssets = [];
    const renderVideoAssets = [];
    for (const memoryVideoTrack of memoryTimeline.videoTracks) {
        const converted = convertVideoTrack(memoryVideoTrack, memoryTimeline, memoryAssets);
        renderVideoAssets.push(...converted.videoAssets);
    }
    for (const memoryAudioTrack of memoryTimeline.audioTracks) {
        for (const memoryItemId of memoryAudioTrack.items) {
            const memoryItem = memoryTimeline.items[memoryItemId];
            if (memoryItem?.type !== "audio" || memoryItem.enabled === false)
                continue;
            const memoryAsset = memoryAssets[memoryItem.assetId];
            if (memoryAsset?.type !== "video")
                continue;
            const renderAudioAsset = {
                ...projectedAssetBase(memoryAsset, projectedMediaAssetId("audio", memoryItem.assetId)),
                type: "audio",
            };
            renderAudioAssets.push(renderAudioAsset);
        }
    }
    return {
        audioAssets: renderAudioAssets,
        videoAssets: renderVideoAssets,
    };
}
function convertVideoTrack(memoryVideoTrack, memoryTimeline, memoryAssets) {
    const renderVideoAssets = [];
    for (const memoryItemId of memoryVideoTrack.items) {
        const memoryItem = memoryTimeline.items[memoryItemId];
        if (memoryItem?.type !== "video" || memoryItem.enabled === false)
            continue;
        const memoryAsset = memoryAssets[memoryItem.assetId];
        if (memoryAsset?.type !== "video")
            continue;
        const renderVideoAsset = {
            ...projectedAssetBase(memoryAsset, projectedVideoAssetId(memoryItem)),
            sourceAssetId: memoryItem.assetId,
            type: "video",
        };
        renderVideoAssets.push(renderVideoAsset);
    }
    return {
        videoAssets: renderVideoAssets,
    };
}
function projectedVideoAssetId(item) {
    return `${PROJECTED_MEDIA_ID_PREFIX}:video:asset:${encodeURIComponent(item.assetId)}:default`;
}
function projectedMediaAssetId(streamKind, memoryAssetId) {
    return `${PROJECTED_MEDIA_ID_PREFIX}:${streamKind}:asset:${encodeURIComponent(memoryAssetId)}`;
}
function uniqueAssets(renderAssets) {
    return Array.from(new Map(renderAssets.map((renderAsset) => [renderAsset.id, renderAsset])).values());
}
function projectedAssetBase(memoryAsset, renderAssetId) {
    const renderAssetBase = {
        fileName: getAssetFileName(memoryAsset),
        id: renderAssetId,
        path: memoryAsset.path,
    };
    const contentSha256 = memoryAsset.contentSha256;
    if (typeof contentSha256 === "string" &&
        /^[a-f\d]{64}$/.test(contentSha256.trim().toLowerCase())) {
        renderAssetBase.contentSha256 = contentSha256.trim().toLowerCase();
    }
    return renderAssetBase;
}
function collectReachableTimelines(memoryTimelineId, memoryTimelines) {
    const memoryReachableTimelines = [];
    const memoryVisitedTimelineIds = new Set();
    const visit = (memoryTimelineId) => {
        if (memoryVisitedTimelineIds.has(memoryTimelineId))
            return;
        memoryVisitedTimelineIds.add(memoryTimelineId);
        const memoryTimeline = memoryTimelines[memoryTimelineId];
        if (!memoryTimeline)
            return;
        memoryReachableTimelines.push({ memoryTimelineId, memoryTimeline });
        for (const memoryItem of Object.values(memoryTimeline.items)) {
            if (memoryItem.type === "timeline" && memoryItem.enabled !== false)
                visit(memoryItem.assetId);
        }
    };
    visit(memoryTimelineId);
    return memoryReachableTimelines;
}
function convertPixelEffectAsset(memoryAsset) {
    if (!memoryAsset.path) {
        throw new Error(`Pixel Effect ${memoryAsset.id} has no path`);
    }
    return {
        path: memoryAsset.path,
        runtime: memoryAsset.runtime,
        id: memoryAsset.id,
        properties: flattenAssetProperties(memoryAsset.properties),
        capabilities: memoryAsset.capabilities,
        ...(memoryAsset.capabilities?.some((entry) => entry.list)
            ? { propertyDefinitions: memoryAsset.properties }
            : {}),
        type: memoryAsset.type,
    };
}
function convertTimelineTracks(memoryTimeline, renderCache) {
    const soloedTrackIds = getSoloedAudioTrackIds(memoryTimeline);
    return [...memoryTimeline.videoTracks, ...memoryTimeline.audioTracks].map((memoryTrack, index) => renderCache.track(`${memoryTimeline.id}:model:${memoryTrack.id}`, [memoryTrack, index, isTrackAudioMuted(memoryTrack, soloedTrackIds)], () => ({
        audioDucking: memoryTrack.audioDucking ?? null,
        hidden: memoryTrack.hidden,
        id: memoryTrack.id,
        type: memoryTrack.type,
        locked: memoryTrack.locked,
        muted: isTrackAudioMuted(memoryTrack, soloedTrackIds),
        order: index,
    })));
}
function convertTracks(memoryTimeline, memoryAssets, renderCache, frameRate) {
    const renderTrackItems = {
        audioItems: [],
        gifItems: [],
        imageItems: [],
        motionGraphicItems: [],
        solidItems: [],
        svgItems: [],
        textItems: [],
        videoItems: [],
    };
    for (const memoryTrack of [
        ...memoryTimeline.videoTracks,
        ...memoryTimeline.audioTracks,
    ]) {
        const trackItems = convertTrackItems(memoryTrack, memoryTimeline, memoryAssets, renderCache, frameRate);
        renderTrackItems.audioItems.push(...trackItems.audioItems);
        renderTrackItems.gifItems.push(...trackItems.gifItems);
        renderTrackItems.imageItems.push(...trackItems.imageItems);
        renderTrackItems.motionGraphicItems.push(...trackItems.motionGraphicItems);
        renderTrackItems.solidItems.push(...trackItems.solidItems);
        renderTrackItems.svgItems.push(...trackItems.svgItems);
        renderTrackItems.textItems.push(...trackItems.textItems);
        renderTrackItems.videoItems.push(...trackItems.videoItems);
    }
    const compareItems = (left, right) => {
        if (left.trackId !== right.trackId)
            return left.trackId.localeCompare(right.trackId);
        if (left.start !== right.start)
            return subtract(left.start, right.start);
        return left.id.localeCompare(right.id);
    };
    for (const renderItems of Object.values(renderTrackItems))
        renderItems.sort(compareItems);
    return renderTrackItems;
}
function convertTrackItems(memoryTrack, memoryTimeline, memoryAssets, renderCache, frameRate) {
    const renderTrackItems = {
        audioItems: [],
        gifItems: [],
        imageItems: [],
        motionGraphicItems: [],
        solidItems: [],
        svgItems: [],
        textItems: [],
        videoItems: [],
    };
    for (const memoryItemId of memoryTrack.items) {
        const storedItem = memoryTimeline.items[memoryItemId];
        if (!storedItem ||
            storedItem.enabled === false ||
            !isTimelineItemKind(storedItem.type))
            continue;
        const memoryItem = effectiveItem(storedItem, {
            asset: "assetId" in storedItem ? memoryAssets[storedItem.assetId] : undefined,
            frame: {
                height: memoryTimeline.compositionHeight,
                width: memoryTimeline.compositionWidth,
            },
        });
        const renderItem = flattenItemControls(memoryItem);
        const renderItemBase = {
            animation: memoryItem.animation,
            ...(memoryItem.type !== "audio"
                ? {
                    colorGrade: colorGradeToRender(memoryItem.colorGrade, memoryItem.startFrame, frameRate),
                    mask: maskControlToRender(memoryItem.mask, memoryItem.startFrame, frameRate),
                }
                : {}),
            ...("stabilization" in memoryItem
                ? { stabilization: memoryItem.stabilization }
                : {}),
            ...("appearance" in memoryItem
                ? { appearance: memoryItem.appearance }
                : {}),
            duration: convertFrameRangeToMicroseconds(memoryItem.startFrame, memoryItem.durationFrames, frameRate),
            id: memoryItem.id,
            start: convertFrameToMicroseconds(memoryItem.startFrame, frameRate),
            trackId: memoryTrack.id,
        };
        switch (memoryItem.type) {
            case "audio": {
                let assetId = memoryItem.assetId;
                if (memoryAssets[memoryItem.assetId]?.type === "video") {
                    assetId = projectedMediaAssetId("audio", memoryItem.assetId);
                }
                renderTrackItems.audioItems.push(renderCache.item(`${memoryTimeline.id}:${memoryItem.id}`, [memoryItem, memoryTrack.id, assetId], () => ({
                    ...renderItemBase,
                    processing: memoryItem.processing,
                    assetId,
                    fadeInDuration: convertFrameToMicroseconds(memoryItem.fadeInDurationFrames, frameRate),
                    fadeOutDuration: convertFrameToMicroseconds(memoryItem.fadeOutDurationFrames, frameRate),
                    audioPitchMode: memoryItem.audioPitchMode ?? "preservePitch",
                    decibelAdjustment: flattenItemControls(memoryItem)
                        .decibelAdjustment,
                    playbackRate: memoryItem.speed?.mode === "constant"
                        ? memoryItem.speed.rate
                        : 1,
                    ...compileClipTiming(memoryItem, convertFramePositionToMicroseconds(memoryItem.durationFrames, frameRate)),
                    type: memoryItem.type,
                })));
                break;
            }
            case "gif": {
                const renderGifItem = renderCache.item(`${memoryTimeline.id}:${memoryItem.id}`, [memoryItem, memoryTrack.id], () => ({
                    ...renderItemBase,
                    ...convertPixelItem(memoryItem, frameRate),
                    assetId: memoryItem.assetId,
                    borderRadius: renderItem.borderRadius,
                    cropBottom: renderItem.cropBottom,
                    cropLeft: renderItem.cropLeft,
                    cropRight: renderItem.cropRight,
                    cropTop: renderItem.cropTop,
                    keepAspectRatio: memoryItem.keepAspectRatio,
                    playbackRate: memoryItem.speed?.mode === "constant" ? memoryItem.speed.rate : 1,
                    ...compileClipTiming(memoryItem, convertFramePositionToMicroseconds(memoryItem.durationFrames, frameRate)),
                    type: memoryItem.type,
                }));
                renderTrackItems.gifItems.push(renderGifItem);
                break;
            }
            case "image": {
                const renderImageItem = renderCache.item(`${memoryTimeline.id}:${memoryItem.id}`, [memoryItem, memoryTrack.id], () => ({
                    ...renderItemBase,
                    ...convertPixelItem(memoryItem, frameRate),
                    assetId: memoryItem.assetId,
                    borderRadius: renderItem.borderRadius,
                    cropBottom: renderItem.cropBottom,
                    cropLeft: renderItem.cropLeft,
                    cropRight: renderItem.cropRight,
                    cropTop: renderItem.cropTop,
                    keepAspectRatio: memoryItem.keepAspectRatio,
                    type: memoryItem.type,
                }));
                renderTrackItems.imageItems.push(renderImageItem);
                break;
            }
            case "motion-graphic": {
                const renderMotionGraphicItem = renderCache.item(`${memoryTimeline.id}:${memoryItem.id}`, [memoryItem, memoryTrack.id, memoryAssets[memoryItem.assetId]], () => ({
                    ...renderItemBase,
                    ...convertPixelItem(memoryItem, frameRate),
                    capabilities: memoryItem.capabilities,
                    resolvedCapabilities: (() => {
                        const asset = memoryAssets[memoryItem.assetId];
                        return asset?.type === "motion-graphic"
                            ? resolveMotionGraphicCapabilities(asset, memoryItem)
                            : [];
                    })(),
                    assetId: memoryItem.assetId,
                    attributeOverrides: memoryItem.attributeOverrides ?? null,
                    animation: memoryItem.animation,
                    cropBottom: renderItem.cropBottom,
                    cropLeft: renderItem.cropLeft,
                    cropRight: renderItem.cropRight,
                    cropTop: renderItem.cropTop,
                    keepAspectRatio: memoryItem.keepAspectRatio,
                    playbackRate: memoryItem.playbackRate,
                    propertyOverrides: memoryItem.propertyOverrides ?? null,
                    type: memoryItem.type,
                }));
                renderTrackItems.motionGraphicItems.push(renderMotionGraphicItem);
                break;
            }
            case "solid": {
                const renderSolidItem = renderCache.item(`${memoryTimeline.id}:${memoryItem.id}`, [memoryItem, memoryTrack.id], () => ({
                    ...renderItemBase,
                    ...convertPixelItem(memoryItem, frameRate),
                    borderRadius: renderItem.borderRadius,
                    color: memoryItem.color,
                    keepAspectRatio: memoryItem.keepAspectRatio,
                    type: memoryItem.type,
                }));
                renderTrackItems.solidItems.push(renderSolidItem);
                break;
            }
            case "svg": {
                const renderSvgItem = renderCache.item(`${memoryTimeline.id}:${memoryItem.id}`, [memoryItem, memoryTrack.id], () => ({
                    ...renderItemBase,
                    ...convertPixelItem(memoryItem, frameRate),
                    assetId: memoryItem.assetId,
                    borderRadius: renderItem.borderRadius,
                    cropBottom: renderItem.cropBottom,
                    cropLeft: renderItem.cropLeft,
                    cropRight: renderItem.cropRight,
                    cropTop: renderItem.cropTop,
                    keepAspectRatio: memoryItem.keepAspectRatio,
                    type: memoryItem.type,
                }));
                renderTrackItems.svgItems.push(renderSvgItem);
                break;
            }
            case "text": {
                const renderTextItem = renderCache.item(`${memoryTimeline.id}:${memoryItem.id}`, [memoryItem, memoryTrack.id], () => ({
                    ...renderItemBase,
                    ...convertPixelItem(memoryItem, frameRate),
                    align: memoryItem.align,
                    background: memoryItem.background,
                    color: memoryItem.color,
                    direction: memoryItem.direction,
                    fontFamily: memoryItem.fontFamily,
                    fontSize: memoryItem.fontSize,
                    fontStyle: memoryItem.fontStyle,
                    letterSpacing: memoryItem.letterSpacing,
                    lineHeight: memoryItem.lineHeight,
                    resizeOnEdit: memoryItem.resizeOnEdit,
                    strokeColor: memoryItem.strokeColor,
                    strokeWidth: memoryItem.strokeWidth,
                    text: memoryItem.text,
                    type: memoryItem.type,
                }));
                renderTrackItems.textItems.push(renderTextItem);
                break;
            }
            case "video": {
                const memoryAsset = memoryAssets[memoryItem.assetId];
                if (memoryAsset?.type !== "video")
                    break;
                const renderVideoItem = renderCache.item(`${memoryTimeline.id}:${memoryItem.id}`, [memoryItem, memoryTrack.id, memoryAsset], () => ({
                    ...renderItemBase,
                    processing: memoryItem.processing,
                    ...convertPixelItem(memoryItem, frameRate),
                    assetId: projectedVideoAssetId(memoryItem),
                    borderRadius: renderItem.borderRadius,
                    cropBottom: renderItem.cropBottom,
                    cropLeft: renderItem.cropLeft,
                    cropRight: renderItem.cropRight,
                    cropTop: renderItem.cropTop,
                    keepAspectRatio: memoryItem.keepAspectRatio,
                    playbackRate: memoryItem.speed?.mode === "constant" ? memoryItem.speed.rate : 1,
                    ...compileClipTiming(memoryItem, convertFramePositionToMicroseconds(memoryItem.durationFrames, frameRate)),
                    type: memoryItem.type,
                }));
                renderTrackItems.videoItems.push(renderVideoItem);
                break;
            }
        }
    }
    return renderTrackItems;
}
function convertPixelItem(memoryItem, frameRate) {
    const composite = effectiveComposite(memoryItem);
    return {
        blendingMode: composite.blendingMode,
        borderRadius: composite.borderRadius,
        fadeInDuration: convertFrameToMicroseconds(memoryItem.fadeInDurationFrames, frameRate),
        fadeOutDuration: convertFrameToMicroseconds(memoryItem.fadeOutDurationFrames, frameRate),
        height: memoryItem.transform.height,
        left: memoryItem.transform.left,
        opacity: composite.opacity,
        rotation: memoryItem.transform.rotation,
        top: memoryItem.transform.top,
        width: memoryItem.transform.width,
    };
}
function convertTimelineItems(memoryTimeline, memoryAssets, renderCache, frameRate) {
    const renderTimelineItems = [];
    for (const memoryTrack of [
        ...memoryTimeline.videoTracks,
        ...memoryTimeline.audioTracks,
    ]) {
        for (const memoryItemId of memoryTrack.items) {
            const storedItem = memoryTimeline.items[memoryItemId];
            if (!storedItem ||
                storedItem.type !== "timeline" ||
                storedItem.enabled === false)
                continue;
            const memoryItem = effectiveItem(storedItem, {
                asset: memoryAssets[storedItem.assetId],
                frame: {
                    height: memoryTimeline.compositionHeight,
                    width: memoryTimeline.compositionWidth,
                },
            });
            renderTimelineItems.push(renderCache.item(`${memoryTimeline.id}:${memoryItem.id}`, [memoryItem, memoryTrack.id, frameRate], () => convertTimelineItem(memoryItem, memoryTrack.id, frameRate)));
        }
    }
    return renderTimelineItems;
}
function convertTimelineItem(memoryItem, memoryTrackId, frameRate) {
    const renderItem = flattenItemControls(memoryItem);
    return {
        animation: memoryItem.animation,
        colorGrade: colorGradeToRender(memoryItem.colorGrade, memoryItem.startFrame, frameRate),
        mask: maskControlToRender(memoryItem.mask, memoryItem.startFrame, frameRate),
        borderRadius: renderItem.borderRadius,
        blendingMode: renderItem.blendingMode,
        cropBottom: renderItem.cropBottom,
        cropLeft: renderItem.cropLeft,
        cropRight: renderItem.cropRight,
        cropTop: renderItem.cropTop,
        decibelAdjustment: renderItem.decibelAdjustment,
        duration: convertFrameRangeToMicroseconds(memoryItem.startFrame, memoryItem.durationFrames, frameRate),
        fadeInDuration: convertFrameToMicroseconds(memoryItem.fadeInDurationFrames, frameRate),
        fadeOutDuration: convertFrameToMicroseconds(memoryItem.fadeOutDurationFrames, frameRate),
        height: memoryItem.transform.height,
        id: memoryItem.id,
        keepAspectRatio: memoryItem.keepAspectRatio,
        left: memoryItem.transform.left,
        opacity: renderItem.opacity,
        playbackRate: memoryItem.playbackRate,
        rotation: memoryItem.transform.rotation,
        sourceIn: memoryItem.sourceIn,
        start: convertFrameToMicroseconds(memoryItem.startFrame, frameRate),
        assetId: memoryItem.assetId,
        top: memoryItem.transform.top,
        trackId: memoryTrackId,
        type: memoryItem.type,
        width: memoryItem.transform.width,
    };
}
/**
 * A Card voiced only by disabled Items is not heard, so it renders hidden while
 * its source is bypassed. The authored Card is unchanged and reappears on
 * re-enable; Cards without a resolvable source (manual, imported) are kept.
 */
function hideCardsOfDisabledSources(model, items) {
    if (!model)
        return model;
    const disabled = new Set(Object.values(items)
        .filter((item) => item.enabled === false)
        .map((item) => item.id));
    if (!disabled.size)
        return model;
    return {
        ...model,
        tracks: model.tracks.map((track) => ({
            ...track,
            cards: track.cards.map((card) => isCaptionCardVoicedOnlyByDisabledItems(card, (id) => disabled.has(id))
                ? { ...card, hidden: true }
                : card),
        })),
    };
}
function convertCaptions(memoryTimeline, renderCache, frameRate, durationFrames) {
    const memoryItem = memoryTimeline.captions;
    if (memoryTimeline.captionSettings?.enabled === false)
        return [];
    if (!memoryItem)
        return [];
    const renderItem = flattenItemControls(memoryItem);
    return [
        renderCache.item(`${memoryTimeline.id}:${memoryItem.id}`, [memoryItem, memoryTimeline.items, durationFrames, frameRate], () => ({
            ...(memoryItem.mask
                ? {
                    mask: maskControlToRender(rebaseMaskControl(memoryItem.mask, {
                        duration: durationFrames,
                        oldDuration: durationFrames,
                        offset: convertNumberToFrame(0),
                        startFrame: convertNumberToFrame(0),
                        frameRate,
                    }), convertNumberToFrame(0), frameRate),
                }
                : {}),
            align: memoryItem.align,
            assetId: memoryItem.assetId,
            blendingMode: renderItem.blendingMode,
            borderRadius: renderItem.borderRadius,
            backgroundColor: memoryItem.backgroundColor,
            backgroundOpacity: memoryItem.backgroundOpacity,
            backgroundRadius: memoryItem.backgroundRadius,
            captionModel: hideCardsOfDisabledSources(memoryItem.captionModel, memoryTimeline.items),
            reveal: memoryItem.reveal,
            template: memoryItem.template,
            color: memoryItem.color,
            decorationSlot: memoryItem.decorationSlot,
            direction: memoryItem.direction,
            displayMode: memoryItem.displayMode,
            duration: convertFrameToMicroseconds(durationFrames, frameRate),
            fadeInDuration: convertNumberToMicroseconds(0),
            fadeOutDuration: convertNumberToMicroseconds(0),
            fontFallbacks: memoryItem.fontFallbacks,
            fontFamily: memoryItem.fontFamily,
            fontSize: memoryItem.fontSize,
            fontStyle: memoryItem.fontStyle,
            fontWeight: memoryItem.fontWeight,
            height: memoryItem.height,
            token: memoryItem.token,
            activeToken: memoryItem.activeToken,
            stackedActiveStyle: memoryItem.stackedActiveStyle,
            highlightColors: memoryItem.highlightColors,
            highlightUnit: memoryItem.highlightUnit,
            id: memoryItem.id,
            left: memoryItem.left,
            letterSpacing: memoryItem.letterSpacing,
            lineHeight: memoryItem.lineHeight,
            maxCharactersPerLine: memoryItem.maxCharactersPerLine,
            maxLines: memoryItem.maxLines,
            normalBackground: memoryItem.normalBackground,
            opacity: renderItem.opacity,
            padding: memoryItem.padding,
            pacing: memoryItem.pacing,
            punctuationMode: memoryItem.punctuationMode,
            chineseScript: memoryItem.chineseScript,
            preset: memoryItem.preset,
            rotation: memoryItem.rotation,
            shadowStrength: memoryItem.shadowStrength,
            sourceIn: convertNumberToMicroseconds(0),
            stackedActiveOnTop: memoryItem.stackedActiveOnTop,
            stackedGap: memoryItem.stackedGap,
            stackedLineTiltDeg: memoryItem.stackedLineTiltDeg,
            start: convertNumberToMicroseconds(0),
            strokeColor: memoryItem.strokeColor,
            strokeOpacity: memoryItem.strokeOpacity,
            strokeWidth: memoryItem.strokeWidth,
            textShadow: memoryItem.textShadow,
            textTransform: memoryItem.textTransform,
            top: memoryItem.top,
            type: memoryItem.type,
            verticalAlign: memoryItem.verticalAlign,
            width: memoryItem.width,
            wordGlow: memoryItem.wordGlow,
            wordsPerPage: memoryItem.wordsPerPage,
        })),
    ];
}
function getAssetFileName(memoryAsset) {
    return "filename" in memoryAsset && typeof memoryAsset.filename === "string"
        ? memoryAsset.filename
        : memoryAsset.id;
}
function convertAsset(memoryAsset) {
    if (memoryAsset.type !== "audio" &&
        memoryAsset.type !== "captions" &&
        memoryAsset.type !== "gif" &&
        memoryAsset.type !== "image" &&
        memoryAsset.type !== "lut" &&
        memoryAsset.type !== "motion-graphic" &&
        memoryAsset.type !== "svg" &&
        memoryAsset.type !== "video") {
        return [];
    }
    const path = "path" in memoryAsset ? memoryAsset.path : "";
    if (!path && memoryAsset.type !== "captions" && memoryAsset.type !== "lut") {
        return [];
    }
    const renderAssetBase = {
        fileName: getAssetFileName(memoryAsset),
        id: memoryAsset.id,
        path,
    };
    const contentSha256Value = readMemoryContentSha256(memoryAsset);
    const contentSha256 = contentSha256Value?.trim().toLowerCase();
    if (memoryAsset.type === "motion-graphic") {
        return [
            {
                ...renderAssetBase,
                ...(memoryAsset.analysis ? { analysis: memoryAsset.analysis } : {}),
                capabilities: memoryAsset.capabilities,
                description: memoryAsset.description,
                duration: memoryAsset.duration,
                height: memoryAsset.height,
                type: "motion-graphic",
                name: memoryAsset.name,
                properties: flattenAssetProperties(memoryAsset.properties),
                runtime: memoryAsset.runtime,
                width: memoryAsset.width,
            },
        ];
    }
    if (memoryAsset.type === "audio") {
        const renderAudioAsset = {
            fileName: renderAssetBase.fileName,
            id: renderAssetBase.id,
            type: "audio",
            path: renderAssetBase.path,
        };
        if (contentSha256 && /^[a-f\d]{64}$/.test(contentSha256)) {
            renderAudioAsset.contentSha256 = contentSha256;
        }
        return [renderAudioAsset];
    }
    if (memoryAsset.type === "captions") {
        return [{ id: memoryAsset.id, type: "captions" }];
    }
    if (memoryAsset.type === "image" || memoryAsset.type === "lut") {
        const renderFileAsset = {
            ...renderAssetBase,
            type: memoryAsset.type,
        };
        if (renderFileAsset.type === "image" &&
            contentSha256 &&
            /^[a-f\d]{64}$/.test(contentSha256)) {
            renderFileAsset.contentSha256 = contentSha256;
        }
        return [renderFileAsset];
    }
    if (memoryAsset.type === "svg") {
        return [{ ...renderAssetBase, type: "svg" }];
    }
    if (memoryAsset.type === "video") {
        const renderVideoAsset = {
            fileName: renderAssetBase.fileName,
            id: renderAssetBase.id,
            type: "video",
            path: renderAssetBase.path,
        };
        if (contentSha256 && /^[a-f\d]{64}$/.test(contentSha256)) {
            renderVideoAsset.contentSha256 = contentSha256;
        }
        return [renderVideoAsset];
    }
    return [
        {
            ...renderAssetBase,
            ...(contentSha256 ? { contentSha256 } : {}),
            type: "gif",
        },
    ];
}
function readMemoryContentSha256(asset) {
    if (!("contentSha256" in asset))
        return undefined;
    return asset.contentSha256;
}
export function convertEmbeddedMediaAssets(memoryAssets) {
    return Object.values(memoryAssets)
        .flatMap((memoryAsset) => convertAsset(memoryAsset))
        .filter((renderAsset) => (renderAsset.type === "gif" ||
        renderAsset.type === "image" ||
        renderAsset.type === "svg" ||
        renderAsset.type === "video") &&
        renderAsset.path !== "");
}
function convertEmbeddedMediaAssetsWithCache(memoryAssets, renderCache) {
    return Object.values(memoryAssets)
        .flatMap((memoryAsset) => renderCache.asset(`embedded:${memoryAsset.id}`, [memoryAsset], () => convertAsset(memoryAsset)))
        .filter((renderAsset) => (renderAsset.type === "gif" ||
        renderAsset.type === "image" ||
        renderAsset.type === "svg" ||
        renderAsset.type === "video") &&
        renderAsset.path !== "");
}
function isTimelineItemKind(kind) {
    return (kind === "audio" ||
        kind === "gif" ||
        kind === "image" ||
        kind === "motion-graphic" ||
        kind === "solid" ||
        kind === "svg" ||
        kind === "text" ||
        kind === "video");
}
