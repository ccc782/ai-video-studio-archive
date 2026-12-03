// ADuDir: bounded declarative element animation, shared by the document, preview and export.
export const KEYFRAME_CHANNELS = Object.freeze(['x', 'y', 'sx', 'sy', 'r', 'opacity']);
export const KEYFRAME_LIMITS = Object.freeze({x:[-100000,100000],y:[-100000,100000],sx:[.001,100],sy:[.001,100],r:[-36000,36000],opacity:[0,1]});
export const KEYFRAME_EASES = Object.freeze(['linear','hold','ease','ease-in','ease-out','ease-in-out']);
const curves = {ease:[.25,.1,.25,1],'ease-in':[.42,0,1,1],'ease-out':[0,0,.58,1],'ease-in-out':[.42,0,.58,1]};
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const finite = v => typeof v === 'number' && Number.isFinite(v);
export const keyframeCount = keys => KEYFRAME_CHANNELS.reduce((n,k)=>n+(Array.isArray(keys?.[k])?keys[k].length:0),0);
export function keyframeProblems(keys,where='keyframes: ') {
  const problems=[];
  if(!object(keys)||keys.v!==1||Object.keys(keys).some(k=>k!=='v'&&!KEYFRAME_CHANNELS.includes(k)))return[where+'expected version 1 and known animation channels.'];
  if(!keyframeCount(keys))problems.push(where+'at least one keyframe is required.');
  for(const prop of KEYFRAME_CHANNELS) {
    const points=keys[prop];if(points===undefined)continue;
    if(!Array.isArray(points)||!points.length||points.length>256){problems.push(where+prop+' needs 1–256 ordered keyframes.');continue;}
    let previous=-Infinity;const ids=new Set();
    for(const p of points) {
      if(!object(p)||Object.keys(p).some(k=>!['id','t','value','ease'].includes(k))||typeof p.id!=='string'||!/^[-\w]{1,64}$/.test(p.id)||ids.has(p.id)
        ||!finite(p.t)||p.t<0||p.t>86400||p.t<=previous||!finite(p.value)||p.value<KEYFRAME_LIMITS[prop][0]||p.value>KEYFRAME_LIMITS[prop][1]) {
        problems.push(where+prop+' has invalid identity, time, order or value.');break;
      }
      ids.add(p.id);previous=p.t;
      if(p.ease!==undefined&&!KEYFRAME_EASES.includes(p.ease)&&!(Array.isArray(p.ease)&&p.ease.length===4&&p.ease.every(finite)&&p.ease[0]>=0&&p.ease[0]<=1&&p.ease[2]>=0&&p.ease[2]<=1&&Math.abs(p.ease[1])<=5&&Math.abs(p.ease[3])<=5)) {
        problems.push(where+prop+' has an invalid easing curve.');break;
      }
    }
  }
  return problems;
}
const coordinate=(q,a,b)=>3*(1-q)*(1-q)*q*a+3*(1-q)*q*q*b+q*q*q;
/** CSS cubic-bezier uses x as elapsed time, not the curve parameter. Fixed bisection is seek/order independent. */
export function keyframeProgress(t,ease='linear') {
  if(t<=0)return 0;if(t>=1)return 1;if(ease==='hold')return 0;if(ease==='linear')return t;
  const c=Array.isArray(ease)?ease:curves[ease];if(!c)return t;
  let lo=0,hi=1;for(let i=0;i<36;i++){const q=(lo+hi)/2;if(coordinate(q,c[0],c[2])<t)lo=q;else hi=q;}
  return coordinate((lo+hi)/2,c[1],c[3]);
}
export function sampleKeyframe(points,t) {
  if(!points?.length)return undefined;
  if(t<=points[0].t)return points[0].value;
  const last=points[points.length-1];if(t>=last.t)return last.value;
  let lo=0,hi=points.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(points[m].t<=t)lo=m;else hi=m;}
  const a=points[lo],b=points[hi],progress=keyframeProgress((t-a.t)/(b.t-a.t),a.ease);
  return a.value+(b.value-a.value)*progress;
}
export function sampleKeyframes(keys,t) {
  const out={};if(!keys||!finite(t))return out;
  for(const prop of KEYFRAME_CHANNELS)if(keys[prop]?.length){const value=sampleKeyframe(keys[prop],t),[min,max]=KEYFRAME_LIMITS[prop];out[prop]=Math.min(max,Math.max(min,value));}
  return out;
}
