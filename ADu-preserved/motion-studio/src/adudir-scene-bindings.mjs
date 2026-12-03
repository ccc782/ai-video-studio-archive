// ADuDir: explicit user-approved original-lane associations stay in the film, with no side state or file paths.
export const SCENE_TRACK_BINDINGS='data-adudir-scene-bindings';
const valid=(key,index)=>typeof key==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(key)&&Number.isSafeInteger(index)&&index>=0;
export function sceneTrackBindings(track){
 const text=track.attrs?.[SCENE_TRACK_BINDINGS];if(text===undefined)return[];
 if(typeof text!=='string'||text.length>65536)throw Error('原轨道关联记录无效');
 let rows;try{rows=JSON.parse(text);}catch{throw Error('原轨道关联记录无法读取');}
 if(!Array.isArray(rows))throw Error('原轨道关联记录无效');const seen=new Set();
 for(const row of rows){if(!Array.isArray(row)||row.length!==2||!valid(row[0],row[1])||seen.has(JSON.stringify(row)))throw Error('原轨道关联身份重复或无效');seen.add(JSON.stringify(row));}
 return rows;
}
export function setSceneTrackBinding(track,key,origin,enabled){
 if(!valid(key,origin))throw Error('原轨道关联参数无效');
 if(hasSceneTrackBinding(track,key,origin)===enabled)return track;
 const rows=sceneTrackBindings(track).filter(row=>row[0]!==key||row[1]!==origin);if(enabled)rows.push([key,origin]);rows.sort((a,b)=>a[0].localeCompare(b[0])||a[1]-b[1]);
 const attrs={...track.attrs};if(rows.length)attrs[SCENE_TRACK_BINDINGS]=JSON.stringify(rows);else delete attrs[SCENE_TRACK_BINDINGS];
 const out={...track};if(Object.keys(attrs).length)out.attrs=attrs;else delete out.attrs;return out;
}
export const hasSceneTrackBinding=(track,key,origin)=>sceneTrackBindings(track).some(row=>row[0]===key&&row[1]===origin);
export function clearSceneTrackBindings(film,key){return{...film,tracks:film.tracks.map(track=>sceneTrackBindings(track).filter(row=>row[0]===key).reduce((next,row)=>setSceneTrackBinding(next,key,row[1],false),track))};}
