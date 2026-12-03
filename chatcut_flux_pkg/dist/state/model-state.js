import isEqual from "lodash/isEqual.js";
import { current, isDraft, enablePatches, Immer } from "immer";
enablePatches();
const drafts = new Immer({ autoFreeze: false });
/** Tracks an isolated synchronous state recipe without inferring business intent. */
export function produceModelState(before, update) {
    if (Object.prototype.toString.call(update) === "[object AsyncFunction]")
        throw new TypeError("A model update must be synchronous");
    let replacement;
    const [state, patches, inverse] = drafts.produceWithPatches(before, (draft) => {
        const value = update(draft);
        if (value && typeof value.then === "function")
            throw new TypeError("A model update must be synchronous");
        if (value !== undefined && value !== draft) {
            const beforeReplacement = current(draft);
            replacement = materializeModelState(value, beforeReplacement);
            replaceChangedValues(beforeReplacement, replacement, draft);
        }
    });
    return {
        state: patches.length ? (replacement ?? state) : before,
        patches,
        inverse,
    };
}
export function applyModelStatePatches(state, patches) {
    return drafts.applyPatches(state, patches);
}
/** Materializes a draft before using the platform structured-clone algorithm. */
export function cloneModelState(value) {
    return structuredClone(materializeModelState(value));
}
// Snapshot borrowed drafts before applying replacements can move their array entries.
function materializeModelState(value, previous) {
    const seen = new WeakMap();
    function materialize(value, previous) {
        if (value === previous)
            return value;
        if (isDraft(value))
            return plainModelState(value);
        if (value === null || typeof value !== "object")
            return value;
        if (!Array.isArray(value) &&
            Object.getPrototypeOf(value) !== Object.prototype &&
            Object.getPrototypeOf(value) !== null)
            return value;
        const known = seen.get(value);
        if (known)
            return known;
        seen.set(value, value);
        let copy;
        for (const [key, child] of Object.entries(value)) {
            const next = materialize(child, isContainer(previous)
                ? previous[key]
                : undefined);
            if (next === child)
                continue;
            copy ??= Array.isArray(value) ? [...value] : { ...value };
            copy[key] = next;
        }
        const result = copy ?? value;
        seen.set(value, result);
        return result;
    }
    return materialize(value, previous);
}
/** Reads the current draft as ordinary data without requiring an independent copy. */
export function plainModelState(value) {
    return (isDraft(value) ? current(value) : value);
}
/** Compares model contents rather than object identity. */
export function equalModelState(left, right) {
    return isEqual(left, right);
}
function replaceChangedValues(before, after, draft) {
    const previous = before;
    const next = after;
    const target = draft;
    for (const key of Object.keys(previous))
        if (!Object.hasOwn(next, key))
            delete target[key];
    if (Array.isArray(draft) && Array.isArray(after))
        draft.length = after.length;
    for (const key of Object.keys(next)) {
        const left = previous[key], right = next[key];
        if (Object.hasOwn(previous, key) && left === right)
            continue;
        if (left instanceof Date &&
            right instanceof Date &&
            left.getTime() === right.getTime())
            continue;
        if (isContainer(left) &&
            isContainer(right) &&
            Array.isArray(left) === Array.isArray(right) &&
            isDraft(target[key]))
            replaceChangedValues(left, right, target[key]);
        else
            target[key] = right;
    }
}
function isContainer(value) {
    return (value !== null &&
        typeof value === "object" &&
        (Array.isArray(value) ||
            Object.getPrototypeOf(value) === Object.prototype ||
            Object.getPrototypeOf(value) === null));
}
