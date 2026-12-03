import { colorGradeValues } from "../color-grade.js";
import { ITEM_APPEARANCE_KINDS } from "../appearance/item.js";
import { hasCaptionTemplate } from "../captions/caption-templates.js";
import { isCaptionCardVoicedOnlyByDisabledItems } from "../captions/caption-source-visibility.js";
import { createTimelinePatchChange, } from "../state/timeline-change.js";
import { getSoloedAudioTrackIds, isTrackAudioMuted, } from "../timeline/track-audio-state.js";
import { flattenItemControls, isItemControlEnabled } from "../item-controls.js";
import { convertClipTiming } from "./clip-timing.js";
const CONTROLS = ["composite", "crop", "speed", "transform", "volume"];
const PRESENTATION_PROPERTIES = new Set([
    "blendingMode",
    "borderRadius",
    "cropBottom",
    "cropLeft",
    "cropRight",
    "cropTop",
    "height",
    "left",
    "opacity",
    "rotation",
    "top",
    "width",
]);
const TEXT_PROPERTIES = new Set([
    "align",
    "background",
    "color",
    "direction",
    "fontFamily",
    "fontSize",
    "fontStyle",
    "letterSpacing",
    "lineHeight",
    "strokeColor",
    "strokeWidth",
    "text",
]);
const SOLID_PROPERTIES = new Set(["color"]);
const CAPTION_STYLE_PROPERTIES = new Set([
    "reveal",
    "template",
    "align",
    "backgroundColor",
    "backgroundOpacity",
    "backgroundRadius",
    "color",
    "decorationSlot",
    "direction",
    "displayMode",
    "fontFallbacks",
    "fontFamily",
    "fontSize",
    "fontStyle",
    "fontWeight",
    "token",
    "activeToken",
    "stackedActiveStyle",
    "highlightColors",
    "highlightUnit",
    "letterSpacing",
    "lineHeight",
    "maxCharactersPerLine",
    "maxLines",
    "normalBackground",
    "padding",
    "pacing",
    "punctuationMode",
    "chineseScript",
    "shadowStrength",
    "stackedActiveOnTop",
    "stackedGap",
    "stackedLineTiltDeg",
    "strokeColor",
    "strokeOpacity",
    "strokeWidth",
    "textShadow",
    "textTransform",
    "verticalAlign",
    "wordGlow",
    "wordsPerPage",
]);
const MEMORY_ONLY_ITEM_PROPERTIES = new Set([
    "keepAspectRatio",
    "resizeOnEdit",
]);
export function convertMemoryTimelineStateToRender(timelineChange, frameRate) {
    if (timelineChange.changes.length === 1 &&
        timelineChange.changes[0]?.opcode === "STATE.PATCH") {
        const timing = convertCaptionCardTiming(timelineChange.before, timelineChange.after, timelineChange.changes[0].patches) ??
            convertClipTiming(timelineChange.before, timelineChange.after, frameRate, timelineChange.changes[0].patches);
        if (timing)
            return { kind: "incremental", operations: [timing] };
    }
    const operations = createRenderOperations(timelineChange, frameRate);
    return operations === null
        ? { kind: "full" }
        : { kind: "incremental", operations };
}
/** Uses complete transaction patches to recognize one card's display interval. */
export function convertCaptionCardTiming(before, after, patches) {
    const first = patches[0]?.path;
    if (!first)
        return;
    const [, , , trackIndex, , cardIndex] = first;
    if (before.id !== after.id ||
        before.projectId !== after.projectId ||
        before.type !== after.type ||
        typeof trackIndex !== "number" ||
        typeof cardIndex !== "number" ||
        !patches.every(({ path, op }) => path.length === 7 &&
            path[0] === "captions" &&
            path[1] === "captionModel" &&
            path[2] === "tracks" &&
            path[3] === trackIndex &&
            path[4] === "cards" &&
            path[5] === cardIndex &&
            ((op === "replace" && (path[6] === "start" || path[6] === "end")) ||
                path[6] === "timingEdited")))
        return;
    const previousItem = before.captions;
    const item = after.captions;
    const previousTrack = previousItem?.captionModel?.tracks[trackIndex];
    const track = item?.captionModel?.tracks[trackIndex];
    const previous = previousTrack?.cards[cardIndex];
    const card = track?.cards[cardIndex];
    if (!item ||
        !previousItem ||
        item.id !== previousItem.id ||
        !track ||
        !previousTrack ||
        track.id !== previousTrack.id ||
        !card ||
        !previous ||
        card.id !== previous.id ||
        card.hidden ||
        track.visible === false ||
        item.preset === "none" ||
        after.captionSettings?.enabled === false ||
        isCaptionCardVoicedOnlyByDisabledItems(card, (id) => after.items[id]?.enabled === false) ||
        item.template ||
        track.style?.template ||
        card.style?.template ||
        !Number.isSafeInteger(card.start) ||
        !Number.isSafeInteger(card.end) ||
        card.start < 0 ||
        card.end <= card.start ||
        previous.end <= previous.start ||
        (card.start === previous.start && card.end === previous.end))
        return;
    return {
        type: "captions.card.timing.set",
        itemId: item.id,
        trackId: track.id,
        cardId: card.id,
        start: card.start,
        end: card.end,
    };
}
/** Projects complete transaction patches without rediscovering changed Items. */
export function convertMemoryTimelinesToRender(before, after, frameRate, patches) {
    if (before.id !== after.id ||
        before.projectId !== after.projectId ||
        before.type !== after.type)
        return { kind: "full" };
    return convertMemoryTimelineStateToRender(createTimelinePatchChange(before, after, patches), frameRate);
}
/** Disabled Items and the Effects and Transitions that depend on them are absent from the render graph. */
function omittedRenderIds(timeline) {
    const ids = new Set();
    for (const item of Object.values(timeline.items))
        if (item.enabled === false)
            ids.add(item.id);
    if (!ids.size)
        return ids;
    for (const effect of [...timeline.pixelEffects, ...timeline.audioEffects])
        if (effect.target.kind === "item" && ids.has(effect.target.itemId))
            ids.add(effect.id);
    for (const transition of [
        ...timeline.pixelTransitions,
        ...timeline.audioTransitions,
    ])
        if (ids.has(transition.incomingItemId) ||
            ids.has(transition.outgoingItemId))
            ids.add(transition.id);
    return ids;
}
function createRenderOperations(timelineChange, frameRate) {
    // Item-local transactions cannot change unrelated render membership. Inspect
    // only their owners, including disabled Items absent from the render graph.
    if (timelineChange.changes.every((change) => change.opcode === "STATE.PATCH" &&
        change.patches.every(({ path }) => path[0] === "items" &&
            typeof path[1] === "string" &&
            path.length > 2))) {
        const operations = [];
        for (const change of timelineChange.changes) {
            const activePatches = [];
            for (const patch of change.patches) {
                const id = patch.path[1];
                const before = timelineChange.before.items[id];
                const after = timelineChange.after.items[id];
                if (!before ||
                    !after ||
                    before.id !== after.id ||
                    before.type !== after.type ||
                    (before.enabled === false) !== (after.enabled === false))
                    return null;
                if (after.enabled === false) {
                    if (before.startFrame !== after.startFrame ||
                        before.durationFrames !== after.durationFrames)
                        return null;
                }
                else
                    activePatches.push(patch);
            }
            const converted = convertStatePatches(timelineChange, {
                ...change,
                patches: activePatches,
            });
            if (converted === null)
                return null;
            operations.push(...converted);
        }
        return operations;
    }
    const omitted = omittedRenderIds(timelineChange.after);
    const previouslyOmitted = omittedRenderIds(timelineChange.before);
    if (omitted.size !== previouslyOmitted.size ||
        [...omitted].some((id) => !previouslyOmitted.has(id)))
        return null;
    // Captions voiced by disabled Items render hidden only through full conversion.
    if (omitted.size &&
        timelineChange.before.captions !== timelineChange.after.captions)
        return null;
    const operations = [];
    for (const change of timelineChange.changes) {
        let converted;
        switch (change.opcode) {
            case "STATE.PATCH":
                converted = convertStatePatches(timelineChange, change);
                break;
            case "CAPTIONS.UPDATE": {
                if (!change.before || !change.after)
                    return null;
                converted = convertCaptions(change.before, change.after, changedKeys(change.before, change.after));
                break;
            }
            case "RELATIONS.UPDATE":
            case "MARKERS.UPDATE":
                converted = [];
                break;
            case "TIMELINE.UPDATE":
                converted = changedKeys(change.before, change.after).every((key) => key === "compositionHeight" ||
                    key === "compositionWidth" ||
                    key === "primaryTrackId")
                    ? []
                    : null;
                break;
            case "EFFECT.UPDATE":
                if (change.after.effect.type === "pixel-effect" &&
                    change.before.effect.type === "pixel-effect" &&
                    change.after.effect.mask !== change.before.effect.mask)
                    return null;
                converted = convertPropertyOverrides(change.before.effect, change.after.effect, change.after.kind === "audio"
                    ? "audioEffect.props"
                    : "pixelEffect.props");
                break;
            case "ITEM.UPDATE":
                converted = convertItem(change.before, change.after);
                break;
            case "TRACK.UPDATE":
                converted = convertTrack(change.before.track, change.after.track);
                break;
            case "TRANSITION.UPDATE":
                converted = convertPropertyOverrides(change.before.transition, change.after.transition, change.after.kind === "audio"
                    ? "audioTransition.props"
                    : "pixelTransition.props");
                break;
            default:
                return null;
        }
        if (converted === null)
            return null;
        operations.push(...converted);
    }
    if (timelineChange.changes.some((change) => change.opcode === "TRACK.UPDATE")) {
        const trackOperations = new Map(operations
            .filter((operation) => operation.type === "track.properties.set")
            .map((operation) => [operation.trackId, operation]));
        const previousSolo = getSoloedAudioTrackIds(timelineChange.before);
        const nextSolo = getSoloedAudioTrackIds(timelineChange.after);
        const previousTracks = new Map([
            ...timelineChange.before.videoTracks,
            ...timelineChange.before.audioTracks,
        ].map((track) => [track.id, track]));
        for (const track of [
            ...timelineChange.after.videoTracks,
            ...timelineChange.after.audioTracks,
        ]) {
            const previous = previousTracks.get(track.id);
            if (!previous)
                return null;
            const muted = isTrackAudioMuted(track, nextSolo);
            if (muted !== isTrackAudioMuted(previous, previousSolo)) {
                const operation = trackOperations.get(track.id);
                if (operation)
                    operation.set.muted = muted;
                else
                    operations.push({
                        type: "track.properties.set",
                        trackId: track.id,
                        set: { muted },
                    });
            }
        }
    }
    return omitted.size
        ? operations.filter((operation) => !("itemId" in operation) || !omitted.has(operation.itemId))
        : operations;
}
function shallowEqual(before, after) {
    const left = before, right = after;
    const keys = Object.keys(left);
    return (keys.length === Object.keys(right).length &&
        keys.every((key) => Object.is(left[key], right[key])));
}
function convertStatePatches(timelineChange, change) {
    const operations = [];
    const items = new Set();
    const cards = new Map();
    const tracks = new Set();
    const captionProperties = new Set();
    for (const { path } of change.patches) {
        if (path[0] === "items" && typeof path[1] === "string" && path.length > 2) {
            const id = path[1];
            if (path[2] === "animation" &&
                path[3] === "tracks" &&
                typeof path[4] === "string") {
                const owner = timelineChange.after.items[id];
                if (!owner || owner.type === "audio" || owner.type === "timeline")
                    return null;
                operations.push({
                    type: "animation.track.set",
                    itemId: id,
                    path: path[4],
                    track: owner.animation?.tracks[path[4]] ?? null,
                });
            }
            else
                items.add(id);
            continue;
        }
        if (path[0] !== "captions" || typeof path[1] !== "string")
            return null;
        if (path[1] !== "captionModel") {
            captionProperties.add(path[1]);
            continue;
        }
        if (path[2] !== "tracks" || typeof path[3] !== "number")
            return null;
        const trackIndex = path[3];
        if (["style", "left", "top", "width", "height"].includes(String(path[4]))) {
            tracks.add(trackIndex);
            continue;
        }
        if (path[4] !== "cards" ||
            typeof path[5] !== "number" ||
            !["style", "textStyleRanges", "left", "top", "width", "height"].includes(String(path[6])))
            return null;
        cards.set(`${trackIndex}:${path[5]}`, { trackIndex, cardIndex: path[5] });
    }
    for (const id of items) {
        const before = timelineChange.before.items[id];
        const after = timelineChange.after.items[id];
        if (!before || !after)
            return null;
        const converted = convertItem(before, after);
        if (!converted)
            return null;
        operations.push(...converted);
    }
    const beforeItem = timelineChange.before.captions;
    const afterItem = timelineChange.after.captions;
    if (cards.size || tracks.size || captionProperties.size) {
        if (!beforeItem || !afterItem || beforeItem.id !== afterItem.id)
            return null;
        if (captionProperties.size) {
            const converted = convertCaptions(beforeItem, afterItem, [
                ...captionProperties,
            ]);
            if (!converted)
                return null;
            operations.push(...converted);
        }
        for (const { trackIndex, cardIndex } of cards.values()) {
            const beforeTrack = beforeItem.captionModel?.tracks[trackIndex];
            const afterTrack = afterItem.captionModel?.tracks[trackIndex];
            const before = beforeTrack?.cards[cardIndex];
            const after = afterTrack?.cards[cardIndex];
            if (!before ||
                !after ||
                before.id !== after.id ||
                beforeTrack?.id !== afterTrack?.id)
                return null;
            const patch = createCaptionPropertiesPatch(captionCardProperties(before), captionCardProperties(after));
            if (patch)
                operations.push({
                    ...patch,
                    type: "captions.card.properties.set",
                    itemId: afterItem.id,
                    trackId: afterTrack.id,
                    cardId: after.id,
                });
        }
        for (const index of tracks) {
            const before = beforeItem.captionModel?.tracks[index];
            const after = afterItem.captionModel?.tracks[index];
            if (!before || !after || before.id !== after.id)
                return null;
            const patch = createCaptionPropertiesPatch(captionModelTrackProperties(before), captionModelTrackProperties(after));
            if (patch)
                operations.push({
                    ...patch,
                    type: "captions.track.properties.set",
                    itemId: afterItem.id,
                    trackId: after.id,
                });
        }
    }
    return operations;
}
function convertItem(beforeItem, afterItem) {
    if (beforeItem.type !== afterItem.type || beforeItem.id !== afterItem.id) {
        return null;
    }
    if (CONTROLS.some((control) => isItemControlEnabled(beforeItem, control) !==
        isItemControlEnabled(afterItem, control)) ||
        !isItemControlEnabled(afterItem, "transform"))
        return null;
    const before = flattenItemControls(beforeItem);
    const after = flattenItemControls(afterItem);
    const changed = changedKeys(before, after);
    for (const control of ["composite", "crop", "volume"]) {
        const beforeControl = beforeItem[control];
        const afterControl = afterItem[control];
        if (beforeControl !== afterControl) {
            const effectiveKeys = control === "composite"
                ? ["opacity", "blendingMode", "borderRadius"]
                : control === "crop"
                    ? ["cropTop", "cropRight", "cropBottom", "cropLeft"]
                    : ["decibelAdjustment"];
            const beforeEnabled = beforeControl?.enabled ?? true;
            const afterEnabled = afterControl?.enabled ?? true;
            for (const key of effectiveKeys)
                if (!changed.includes(key) &&
                    (beforeEnabled !== afterEnabled ||
                        !Object.is(before[key], after[key])))
                    changed.push(key);
        }
    }
    for (const control of ["composite", "crop", "volume"]) {
        const index = changed.indexOf(control);
        if (index >= 0)
            changed.splice(index, 1);
    }
    const operations = [];
    if ((beforeItem.enabled !== false) !== (afterItem.enabled !== false))
        return null;
    // Disabled Items still count toward Timeline duration.
    if (afterItem.enabled === false &&
        (changed.includes("startFrame") || changed.includes("durationFrames")))
        return null;
    if (changed.includes("enabled"))
        changed.splice(changed.indexOf("enabled"), 1);
    if (changed.includes("appearance")) {
        if ((beforeItem.type !== "video" &&
            beforeItem.type !== "image" &&
            beforeItem.type !== "gif") ||
            (afterItem.type !== "video" &&
                afterItem.type !== "image" &&
                afterItem.type !== "gif"))
            return null;
        for (const kind of ITEM_APPEARANCE_KINDS) {
            if ((beforeItem.appearance?.[kind]?.enabled ?? false) !==
                (afterItem.appearance?.[kind]?.enabled ?? false))
                return null;
        }
        const previous = beforeItem.appearance ?? {};
        const next = afterItem.appearance ?? {};
        const operation = createRenderItemPropertiesSetOperation(afterItem.id, "appearance", changedKeys(previous, next), previous, next);
        if (operation)
            operations.push(operation);
        changed.splice(changed.indexOf("appearance"), 1);
    }
    if (changed.includes("mask"))
        return null;
    if (changed.includes("colorGrade")) {
        if (beforeItem.type === "audio" ||
            afterItem.type === "audio" ||
            !beforeItem.colorGrade ||
            !afterItem.colorGrade ||
            beforeItem.colorGrade.enabled !== afterItem.colorGrade.enabled ||
            beforeItem.colorGrade.corrections.length !==
                afterItem.colorGrade.corrections.length ||
            beforeItem.colorGrade.corrections.some((previous, index) => {
                const next = afterItem.colorGrade.corrections[index];
                return (previous.id !== next.id ||
                    previous.enabled !== next.enabled ||
                    previous.mask !== next.mask ||
                    previous.name !== next.name);
            }))
            return null;
        const previous = colorGradeValues(beforeItem.colorGrade);
        const next = colorGradeValues(afterItem.colorGrade);
        const operation = createRenderItemPropertiesSetOperation(afterItem.id, "colorGrade", changedKeys(previous, next), previous, next);
        if (operation && afterItem.colorGrade.enabled)
            operations.push(operation);
        changed.splice(changed.indexOf("colorGrade"), 1);
    }
    const presentationKeys = changed.filter((key) => PRESENTATION_PROPERTIES.has(key));
    const presentation = createRenderItemPropertiesSetOperation(afterItem.id, "presentation", presentationKeys, before, after);
    if (presentation)
        operations.push(presentation);
    const textKeys = beforeItem.type === "text" && afterItem.type === "text"
        ? changed.filter((key) => TEXT_PROPERTIES.has(key))
        : [];
    const text = createRenderItemPropertiesSetOperation(afterItem.id, "text.props", textKeys, before, after);
    if (text)
        operations.push(text);
    const solidKeys = beforeItem.type === "solid" && afterItem.type === "solid"
        ? changed.filter((key) => SOLID_PROPERTIES.has(key))
        : [];
    const solid = createRenderItemPropertiesSetOperation(afterItem.id, "solid.props", solidKeys, before, after);
    if (solid)
        operations.push(solid);
    const remaining = changed.filter((key) => !PRESENTATION_PROPERTIES.has(key) &&
        !textKeys.includes(key) &&
        !solidKeys.includes(key) &&
        !MEMORY_ONLY_ITEM_PROPERTIES.has(key));
    if (afterItem.type !== "motion-graphic") {
        return remaining.length === 0 ? operations : null;
    }
    if (beforeItem.type !== "motion-graphic" ||
        remaining.some((key) => key !== "attributeOverrides" && key !== "propertyOverrides")) {
        return null;
    }
    if (remaining.includes("attributeOverrides")) {
        operations.push({
            attributeOverrides: afterItem.attributeOverrides,
            itemId: afterItem.id,
            type: "motionGraphic.attributeOverrides.set",
        });
    }
    if (remaining.includes("propertyOverrides")) {
        const previous = asRecord(beforeItem.propertyOverrides);
        const next = asRecord(afterItem.propertyOverrides);
        const properties = createRenderItemPropertiesSetOperation(afterItem.id, "motionGraphic.props", changedKeys(previous, next), previous, next);
        if (properties)
            operations.push(properties);
    }
    return operations;
}
function convertCaptions(beforeItem, afterItem, changed) {
    const before = flattenItemControls(beforeItem);
    const after = flattenItemControls(afterItem);
    changed = changed.filter((key) => key !== "composite");
    for (const key of ["opacity", "blendingMode", "borderRadius"]) {
        if (!Object.is(before[key], after[key]) && !changed.includes(key))
            changed = [...changed, key];
    }
    // Enabling templates expands the render project's embedded media assets.
    if (!hasCaptionTemplate(beforeItem) && hasCaptionTemplate(afterItem)) {
        return null;
    }
    if (changed.includes("preset") &&
        (beforeItem.preset === "none") !== (afterItem.preset === "none")) {
        return null;
    }
    if (changed.some((key) => !PRESENTATION_PROPERTIES.has(key) &&
        !CAPTION_STYLE_PROPERTIES.has(key) &&
        key !== "captionModel" &&
        key !== "preset")) {
        return null;
    }
    const operations = [];
    const presentationKeys = changed.filter((key) => PRESENTATION_PROPERTIES.has(key));
    const presentation = createRenderItemPropertiesSetOperation(afterItem.id, "presentation", presentationKeys, before, after);
    if (presentation)
        operations.push(presentation);
    if (changed.includes("captionModel")) {
        operations.push(...convertRenderCaptionModelsToOperations({
            after: afterItem.captionModel ?? null,
            before: beforeItem.captionModel ?? null,
            itemId: afterItem.id,
        }));
    }
    const styleProperties = changed.filter((key) => CAPTION_STYLE_PROPERTIES.has(key));
    const stylePatch = createCaptionPropertiesPatch(captionStyleProperties(beforeItem, styleProperties), captionStyleProperties(afterItem, styleProperties));
    if (stylePatch) {
        operations.push({
            itemId: afterItem.id,
            ...stylePatch,
            type: "captions.item.properties.set",
        });
    }
    return operations;
}
export function convertRenderCaptionModelsToOperations({ after, before, itemId, }) {
    if (before === after || before?.tracks === after?.tracks)
        return [];
    if (!before ||
        !after ||
        !captionValuesEqualExcept(before, after, ["tracks"]) ||
        before.tracks.length !== after.tracks.length) {
        return [{ itemId, model: after, type: "captions.model.set" }];
    }
    const operations = [];
    for (let index = 0; index < before.tracks.length; index += 1) {
        const previousTrack = before.tracks[index];
        const track = after.tracks[index];
        if (!previousTrack || !track || previousTrack.id !== track.id) {
            return [{ itemId, model: after, type: "captions.model.set" }];
        }
        if (previousTrack === track)
            continue;
        if (!captionValuesEqualExcept(previousTrack, track, [
            "cards",
            "height",
            "left",
            "style",
            "top",
            "width",
        ])) {
            return [{ itemId, model: after, type: "captions.model.set" }];
        }
        if (previousTrack.cards !== track.cards) {
            if (previousTrack.cards.length !== track.cards.length) {
                return [{ itemId, model: after, type: "captions.model.set" }];
            }
            for (let cardIndex = 0; cardIndex < track.cards.length; cardIndex += 1) {
                const previousCard = previousTrack.cards[cardIndex];
                const card = track.cards[cardIndex];
                if (!previousCard || !card || previousCard.id !== card.id) {
                    return [{ itemId, model: after, type: "captions.model.set" }];
                }
                if (previousCard === card)
                    continue;
                if (!captionValuesEqualExcept(previousCard, card, [
                    "height",
                    "left",
                    "style",
                    "textStyleRanges",
                    "top",
                    "width",
                ])) {
                    return [{ itemId, model: after, type: "captions.model.set" }];
                }
                const patch = createCaptionPropertiesPatch(captionCardProperties(previousCard), captionCardProperties(card));
                if (patch) {
                    operations.push({
                        cardId: card.id,
                        itemId,
                        ...patch,
                        trackId: track.id,
                        type: "captions.card.properties.set",
                    });
                }
            }
        }
        const patch = createCaptionPropertiesPatch(captionModelTrackProperties(previousTrack), captionModelTrackProperties(track));
        if (patch) {
            operations.push({
                itemId,
                ...patch,
                trackId: track.id,
                type: "captions.track.properties.set",
            });
        }
    }
    return operations;
}
function captionCardProperties(card) {
    const properties = { ...(card.style ?? {}) };
    if (card.textStyleRanges !== undefined) {
        properties.textStyleRanges = card.textStyleRanges;
    }
    for (const property of ["height", "left", "top", "width"]) {
        if (card[property] !== undefined)
            properties[property] = card[property];
    }
    return properties;
}
function captionModelTrackProperties(track) {
    const { preset: _preset, ...style } = track.style ?? {};
    const properties = { ...style };
    for (const property of ["height", "left", "top", "width"]) {
        if (track[property] !== undefined)
            properties[property] = track[property];
    }
    return properties;
}
function createCaptionPropertiesPatch(before, after) {
    const set = {};
    const unset = [];
    const properties = new Set([...Object.keys(before), ...Object.keys(after)]);
    for (const property of properties) {
        if (captionValueEquals(before[property], after[property]))
            continue;
        if (!Object.prototype.hasOwnProperty.call(after, property)) {
            unset.push(property);
        }
        else {
            set[property] = after[property];
        }
    }
    if (Object.keys(set).length === 0 && unset.length === 0)
        return null;
    const patch = {};
    if (Object.keys(set).length > 0)
        patch.set = set;
    if (unset.length > 0)
        patch.unset = unset;
    return patch;
}
function captionStyleProperties(item, properties) {
    const itemProperties = item;
    const style = {};
    for (const property of properties) {
        if (Object.prototype.hasOwnProperty.call(itemProperties, property)) {
            style[property] = itemProperties[property];
        }
    }
    return style;
}
function captionValuesEqualExcept(before, after, excludedProperties) {
    const previous = before;
    const next = after;
    const excluded = new Set(excludedProperties);
    const properties = new Set([...Object.keys(previous), ...Object.keys(next)]);
    for (const property of properties) {
        if (excluded.has(property))
            continue;
        if (!captionValueEquals(previous[property], next[property]))
            return false;
    }
    return true;
}
function captionValueEquals(left, right) {
    if (Object.is(left, right))
        return true;
    if (Array.isArray(left) && Array.isArray(right)) {
        return (left.length === right.length &&
            left.every((value, index) => captionValueEquals(value, right[index])));
    }
    if (!isObjectRecord(left) || !isObjectRecord(right))
        return false;
    const leftKeys = Object.keys(left);
    const rightKeys = Object.keys(right);
    return (leftKeys.length === rightKeys.length &&
        leftKeys.every((key) => Object.prototype.hasOwnProperty.call(right, key) &&
            captionValueEquals(left[key], right[key])));
}
function isObjectRecord(value) {
    return typeof value === "object" && value !== null;
}
function convertTrack(before, after) {
    if (!arrayValuesEqual(before.items, after.items))
        return null;
    const set = {};
    if (before.hidden !== after.hidden)
        set.hidden = after.hidden;
    if (!optionalRecordValuesEqual(before.audioDucking, after.audioDucking)) {
        set.audioDucking = after.audioDucking ?? null;
    }
    if (Object.keys(set).length === 0)
        return [];
    const operation = {
        set,
        trackId: after.id,
        type: "track.properties.set",
    };
    return [operation];
}
function arrayValuesEqual(before, after) {
    return (before.length === after.length &&
        before.every((value, index) => Object.is(value, after[index])));
}
function optionalRecordValuesEqual(before, after) {
    if (Object.is(before, after))
        return true;
    if (!before || !after)
        return false;
    return shallowEqual(before, after);
}
function convertPropertyOverrides(beforeValue, afterValue, namespace) {
    const before = beforeValue;
    const after = afterValue;
    const changed = changedKeys(before, after);
    if (namespace === "pixelEffect.props" &&
        changed.includes("elementOverrides")) {
        if (changed.some((key) => key !== "elementOverrides" && key !== "propertyOverrides"))
            return null;
        const properties = convertPropertyOverrides({ ...before, elementOverrides: undefined }, { ...after, elementOverrides: undefined }, namespace);
        return [
            ...(properties ?? []),
            {
                type: "pixelEffect.elementOverrides.set",
                itemId: String(after.id),
                elementOverrides: (after.elementOverrides ??
                    null),
            },
        ];
    }
    if (changed.some((key) => key !== "propertyOverrides"))
        return null;
    const previous = asRecord(before.propertyOverrides);
    const next = asRecord(after.propertyOverrides);
    const operation = createRenderItemPropertiesSetOperation(String(after.id), namespace, changedKeys(previous, next), previous, next);
    return operation ? [operation] : [];
}
function createRenderItemPropertiesSetOperation(itemId, namespace, keys, previous, next) {
    const set = {};
    const unset = [];
    for (const key of keys) {
        if (!Object.prototype.hasOwnProperty.call(next, key) ||
            next[key] === undefined) {
            if (Object.prototype.hasOwnProperty.call(previous, key))
                unset.push(key);
        }
        else if (!Object.is(previous[key], next[key])) {
            set[key] = next[key];
        }
    }
    if (Object.keys(set).length === 0 && unset.length === 0)
        return null;
    return {
        itemId,
        namespace,
        ...(Object.keys(set).length > 0 ? { set } : {}),
        type: "item.properties.set",
        ...(unset.length > 0 ? { unset } : {}),
    };
}
function changedKeys(before, after) {
    return Array.from(new Set([...Object.keys(before), ...Object.keys(after)])).filter((key) => !Object.is(before[key], after[key]));
}
function asRecord(value) {
    return value && typeof value === "object"
        ? value
        : {};
}
