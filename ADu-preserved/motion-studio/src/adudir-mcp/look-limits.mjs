// 补齐方案 3 (总负责 11-13): how many pictures one tool call may bring back and how large — the evaluation's switches
// (ADUDIR_DEEP_LOOK_IMAGES 4–16, ADUDIR_DEEP_LOOK_SIDE 1280–2048 px), else 4 × 1280. More than 4 also lets look's range
// go to 60 frames and bring each frame whole besides the sheet.
/** @param {string | undefined} raw @param {number} fallback @param {number} most */
const limit = (raw, fallback, most) => { const n = Number(raw); return Number.isInteger(n) && n >= fallback && n <= most ? n : fallback; };
export const IMAGES_MAX = limit(process.env.ADUDIR_DEEP_LOOK_IMAGES, 4, 16);
export const IMAGE_SIDE = limit(process.env.ADUDIR_DEEP_LOOK_SIDE, 1280, 2048);
export const LOOK_DENSE = IMAGES_MAX > 4;
