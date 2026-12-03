/** Review samples augment the existing execution checks; they do not change playback. */
export function reviewFramePlan({frame_count: frameCount, fps}, moments = [], maxMoments = 3) {
  if (!Number.isSafeInteger(frameCount) || frameCount < 1 || !Number.isFinite(fps) || fps <= 0)
    throw Error('Invalid review frame specification');
  if (!Array.isArray(moments) || moments.length > maxMoments) throw Error(`Review supports at most ${maxMoments} authored moments`);
  const samples = new Map();
  const add = (index, label) => {
    const previous = samples.get(index);
    samples.set(index, {index, timeSeconds:index / fps, label:previous ? previous.label + ' / ' + label : label});
  };
  add(0, 'start'); add(Math.floor(frameCount / 2), 'middle'); add(frameCount - 1, 'end');
  for (const moment of moments) {
    if (!moment || !Number.isFinite(moment.timeSeconds) || moment.timeSeconds < 0 || moment.timeSeconds >= frameCount / fps ||
        !['hold', 'transition'].includes(moment.kind) || typeof moment.label !== 'string' || !moment.label.trim() || moment.label.length > 80)
      throw Error('Review moment requires timeSeconds inside the clip, hold/transition and a short label');
    const index = Math.min(frameCount - 1, Math.floor(moment.timeSeconds * fps));
    if (moment.kind === 'transition') {
      add(Math.max(0, index - 1), moment.label + ' (before)');
      add(Math.min(frameCount - 1, index + 1), moment.label + ' (after)');
    } else add(index, moment.label);
  }
  return [...samples.values()].sort((a, b) => a.index - b.index);
}
