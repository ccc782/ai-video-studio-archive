// ADuDir: portable section identity survives track moves; display/mute/lock remain independent user settings.
import {clearSceneTrackBindings} from './adudir-scene-bindings.mjs';
export const MOTION_TRACK_ID='data-adudir-track-id';
export const trackIdentity=track=>track.attrs?.[MOTION_TRACK_ID]??null;
export function checkedTrackIdentities(tracks){
 const seen=new Set();return tracks.map(track=>{const id=trackIdentity(track);if(id===null)return null;if(typeof id!=='string'||!id||id.length>200||seen.has(id))throw Error('轨道身份重复或无效，请核对轨道后重试');seen.add(id);return id;});
}
export function sceneTrackIdentities(film,key){
 const ids=checkedTrackIdentities(film.tracks),seen=new Set(ids.filter(Boolean));
 return ids.map((id,i)=>{if(id)return id;const generated=`motion-track-${key}-${i}`;if(seen.has(generated))throw Error('原场景轨道身份冲突，请刷新后重试');seen.add(generated);return generated;});
}
export function bindSceneTrackIdentities(film,entry){
 if(!entry?.trackIds)return film;
 if(entry.trackIds.length!==film.tracks.length)throw Error('首次编排的轨道结构已变化');
 const ids=checkedTrackIdentities(film.tracks);
 return{...film,tracks:film.tracks.map((track,i)=>{if(ids[i]&&ids[i]!==entry.trackIds[i])throw Error('首次编排的轨道身份已变化');return{...track,attrs:{...track.attrs,[MOTION_TRACK_ID]:entry.trackIds[i]}};})};
}
/** Only ids created by this bank are removed when it rejoins; other active layouts keep shared lane identity. */
export function joinedTrackIdentities(film,entry){
 if(entry)film=clearSceneTrackBindings(film,entry.key);
 if(!entry?.trackIds||film.tracks.some(t=>t.clips.some(c=>c.attrs?.['data-adudir-scene-root']&&c.attrs['data-adudir-scene-root']!==entry.key)))return film;
 const created=new Set(entry.trackIds.filter((id,i)=>trackIdentity(entry.tracks[i])===null));
 return{...film,tracks:film.tracks.map(track=>{if(!created.has(trackIdentity(track)))return track;const attrs={...track.attrs};delete attrs[MOTION_TRACK_ID];const next={...track};if(Object.keys(attrs).length)next.attrs=attrs;else delete next.attrs;return next;})};
}
