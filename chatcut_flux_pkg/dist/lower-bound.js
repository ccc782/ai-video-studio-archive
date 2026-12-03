/**
 * Index of the first element `>= value`, or the first `> value` when `strict`.
 * Callers pass a sorted sequence; the sequence is never mutated.
 */
export function lowerBound(values, value, strict = false) {
    let low = 0;
    let high = values.length;
    while (low < high) {
        const middle = (low + high) >>> 1;
        const candidate = values[middle];
        if (candidate < value || (strict && candidate === value))
            low = middle + 1;
        else
            high = middle;
    }
    return low;
}
/** Same search over an accessor, for sorted arrays of records. */
export function lowerBoundBy(length, at, value, strict = false) {
    let low = 0;
    let high = length;
    while (low < high) {
        const middle = (low + high) >>> 1;
        const candidate = at(middle);
        if (candidate < value || (strict && candidate === value))
            low = middle + 1;
        else
            high = middle;
    }
    return low;
}
