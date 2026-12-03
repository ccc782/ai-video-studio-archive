// ADuDir: stable native cue identities use standard WebVTT identifiers, not a second subtitle document.
/** @param {unknown} id @returns {id is string} */
export const validCaptionId = id => typeof id === 'string' && /^[\w.:-]{1,120}$/.test(id);
/** A spoken line split for display becomes distinct source cues when edited. */
/** @param {{id?:string,startMs:number}} line @param {number} [part] @param {number} [parts] */
export function captionCueIdentity(line, part=0, parts=1) {
  if(validCaptionId(line.id)) {
    if(parts===1)return line.id;
    const next=`${line.id}.part-${part}`;if(next.length<=120)return next;
  }
  return `cue-${Math.round(line.startMs)}-${part}`;
}
