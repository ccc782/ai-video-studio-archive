// ADuDir: fixed portable code, not function.toString(), so bundlers cannot rename captured bindings.
import {SOURCE_CLOCK_KERNEL} from './adudir-source-time-shift.mjs';
export const PART_TIME_RUNTIME=String.raw`function __adudirPartsV2(target,t,points,kind,configs,count,layout,draw){
  if(kind==='row'?target.length!==count:target.firstElementChild?.children.length!==count)return;
  const i=points.findIndex(p=>p[0]>=t),index=i<0?points.length-1:Math.max(1,i),a=points[index-1],b=points[index];
  const page=a[1]+(t-a[0])*(b[1]-a[1])/(b[0]-a[0]);
  for(const[key,delta,x,y,s,r,o,endDelta,move]of configs){
    const n=kind==='row'?target[Number(key)]:target.querySelector(key==='lead'?'.l1':key==='next'?'.l2':':scope > div > div:first-child');
    if(!n)continue;
    const mark=globalThis.Symbol.for('adudir.part-style/2');
    if(!globalThis.Object.prototype.hasOwnProperty.call(n,mark))globalThis.Object.defineProperty(n,mark,{value:{transform:n.style.transform,opacity:n.style.opacity,visibility:n.style.visibility}});
    if(key!=='kick'){
      const local=(${SOURCE_CLOCK_KERNEL})(t,delta+move,points);
      if(kind==='row'){const one=[];one.length=Number(key)+1;one[Number(key)]=n;draw(one,local)}
      else{const fake={_x:target._x,_y:target._y,_ax:target._ax,_ay:target._ay,style:{},querySelector:q=>q===(key==='lead'?'.l1':'.l2')?n:{style:{}}};draw(fake,local)}
    }
    const transform=key==='kick'?n[mark].transform:n.style.transform,opacity=key==='kick'?n[mark].opacity:n.style.opacity;
    n.style.transform=(x||y||s!==1||r?'translate('+x+'px,'+y+'px) rotate('+r+'deg) scale('+s+') ':'')+transform;
    const start=layout.starts.find(row=>row[0]===key)?.[1]+delta+move,end=layout.bounds[1]+endDelta+move;
    const shown=page>=start-1e-9&&page<end-1e-9;
    // Keep the box in layout: hiding one flex/block child must never move its siblings.
    n.style.opacity=shown?String(Number(opacity||1)*o):'0';
    n.style.visibility=shown?n[mark].visibility:'hidden';
  }
}`.replace(/\r\n?/g,'\n');
