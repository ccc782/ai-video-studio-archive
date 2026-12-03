import { subtract } from "../time.js";
export function limitThumbnailTimestamps(timestamps, limit) {
    const unique = [...new Set(timestamps)].sort((left, right) => subtract(left, right));
    if (limit <= 0)
        return [];
    if (unique.length <= limit)
        return unique;
    if (limit === 1)
        return [unique[Math.floor((unique.length - 1) / 2)]];
    const selected = [];
    for (let index = 0; index < limit; index++) {
        selected.push(unique[Math.floor((index * (unique.length - 1)) / (limit - 1))]);
    }
    return selected;
}
