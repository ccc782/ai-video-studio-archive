// ADuDir: which track became which across one edit. A track added or taken away moves every track under it to another
// number; their clips did not change (总负责 11-13: 「185 个片段有改动」 after one track was added on top).

/**
 * Each track before's number after, or -1 where it is gone: the run of tracks, in order, that keeps the most of their
 * clips (two empty tracks count as the same). Tracks are never thought to have swapped places.
 * @param {readonly { clips: readonly { id?: string }[] }[]} before
 * @param {readonly { clips: readonly { id?: string }[] }[]} after
 * @returns {number[]}
 */
export function trackMap(before, after) {
  const n = before.length, m = after.length;
  const owner = new Map();
  after.forEach((track, j) => { for (const clip of track.clips) if (clip.id) owner.set(clip.id, j); });
  /* how many of a track's clips are on each track after (two empty tracks: half a clip, the least that counts): the run
     kept is the one that keeps the most clips, so a track that only lost or took in one clip is the one that stayed
     (总负责 11-14: a clip moved onto the track under it, its own emptied: that one went, not the full one) */
  /** @type {number[][]} */
  const share = before.map((track) => {
    const row = new Array(m).fill(0);
    for (const clip of track.clips) { const j = clip.id ? owner.get(clip.id) : undefined; if (j !== undefined) row[j]++; }
    if (!track.clips.length) after.forEach((t, j) => { if (!t.clips.length) row[j] = 0.5; });
    return row;
  });
  const run = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) run[i][j] = Math.max(run[i + 1][j], run[i][j + 1], share[i][j] ? run[i + 1][j + 1] + share[i][j] : 0);
  const map = new Array(n).fill(-1);
  for (let i = 0, j = 0; i < n && j < m;) {
    if (share[i][j] && run[i][j] === run[i + 1][j + 1] + share[i][j]) { map[i] = j; i++; j++; }
    else if (run[i + 1][j] >= run[i][j + 1]) i++;
    else j++;
  }
  return map;
}

/** Whether every track kept its number: none added or taken away above another (one added under them all moves none). */
export const tracksStayed = (/** @type {readonly number[]} */ map) => map.every((j, i) => j === i);
