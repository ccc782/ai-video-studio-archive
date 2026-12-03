export function sameValues(before, after) {
    return (before === after ||
        (before.length === after.length &&
            before.every((value, index) => Object.is(value, after[index]))));
}
