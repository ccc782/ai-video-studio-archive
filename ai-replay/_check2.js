
'use strict';
const cv=document.getElementById('cv'),ctx=cv.getContext('2d');
const videoEl=document.getElementById('src');
const W=cv.width,H=cv.height;
const FONT='"Microsoft YaHei UI","Microsoft YaHei",sans-serif';
const COLORS={text:'#ff8a3d',subtitle:'#4d7cff',sfx:'#e2ab3b',matte:'#3ccf8e',zoom:'#b388ff',cut:'#f85149',transition:'#ff6b9d',video:'#7d8590'};
const LABEL={text:'花字',subtitle:'字幕',sfx:'音效',matte:'抠像',zoom:'镜头',cut:'剪切',transition:'转场',video:'素材'};

/* 缓动 */
const easeOutCubic=x=>1-Math.pow(1-x,3);
const easeInOut=x=>x<.5?2*x*x:1-Math.pow(-2*x+2,2)/2;
function easeOutBack(x){const c1=1.70158,c3=c1+1;return 1+c3*Math.pow(x-1,3)+c1*Math.pow(x-1,2);}
function clamp(v,a,b){return Math.max(a,Math.min(b,v));}
function lerp(a,b,t){return a+(b-a)*t;}
function fade(t,dur){return clamp(t/dur,0,1);}

/* 稳定伪随机 */
function rand(n){let e=Math.imul(n|0,2654435761)+1831565813|0;e=Math.imul(e^e>>>15,e|1);e^=e+Math.imul(e^e>>>7,e|61);return((e^e>>>14)>>>0)/4294967296;}
function rr(c,x,y,w,h,r){c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath();}
function fmt(t){return String(Math.floor(t/60)).padStart(2,'0')+':'+String(Math.floor(t%60)).padStart(2,'0');}

function parse(s){
  return s.split('\n').map(l=>{
    const p=l.trim().split(/[,，]/); if(p.length<3)return null;
    const type=COLORS[p[0]]?p[0]:'text';
    return {type,t:+p[1]||0,text:p.slice(2).join(','),x:p[3]!==undefined?+p[3]:null,y:p[4]!==undefined?+p[4]:null};
  }).filter(Boolean).sort((a,b)=>a.t-b.t);
}

class Anim{
  constructor(){this.items=[];this.t=0;this.total=0;this.speed=4;this.playing=false;this.last=0;this.recording=false;this.rec=null;this.chunks=[];}
  load(items){
    this.items=items;
    this.total=items.length?items[items.length-1].t+3:10;
    const n=this.items.length;
    this.items.forEach((e,i)=>{
      if(e.x===null||isNaN(e.x))e.x=.3+.4*rand(i*5+1);
      if(e.y===null||isNaN(e.y))e.y=.25+.5*rand(i*11+2);
      e.dur=.9; e.id=i;
    });
    this.t=0;this.draw(0);
  }
  bg(t){
    const g=ctx.createLinearGradient(0,0,W,H);
    const h=(t*.06)%1;
    g.addColorStop(0,`hsl(${255+h*40},38%,16%)`);
    g.addColorStop(.55,`hsl(${215+h*30},42%,12%)`);
    g.addColorStop(1,`hsl(${320+h*30},35%,15%)`);
    ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
    // 动态光斑，让画面不呆板
    for(let i=0;i<6;i++){
      const x=(.12+.16*i)*W+Math.sin(t*.8+i)*40;
      const y=(.2+rand(i)*.6)*H+Math.cos(t*.6+i)*30;
      const r=80+rand(i+9)*120;
      const rg=ctx.createRadialGradient(x,y,0,x,y,r);
      rg.addColorStop(0,`rgba(${120+rand(i)*100|0},${80+rand(i*3)*90|0},255,.22)`);
      rg.addColorStop(1,'rgba(0,0,0,0)');
      ctx.fillStyle=rg;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
    }
  }
  draw(t){
    /* 背景：优先用选中的视频帧 */
    if(videoEl.readyState>=2 && !videoEl.paused){
      try{ctx.drawImage(videoEl,0,0,W,H);}catch(e){this.bg(t);}
      ctx.fillStyle='rgba(0,0,0,.35)';ctx.fillRect(0,0,W,H);
    } else this.bg(t);

    const active=this.items.filter(e=>t>=e.t && t<e.t+e.dur);
    const done=this.items.filter(e=>t>=e.t+e.dur);
    const scaling=active.find(e=>e.type==='zoom');

    ctx.save();
    if(scaling){
      const p=(t-scaling.t)/scaling.dur;
      const z=1+.18*Math.sin(p*Math.PI);
      ctx.translate(W/2,H/2);ctx.scale(z,z);ctx.translate(-W/2,-H/2);
    }

    /* 已完成的元素静态留着 */
    done.forEach(e=>this.element(e,1,false));

    /* 正在发生的：带动画 */
    active.forEach(e=>{
      const p=(t-e.t)/e.dur;
      this.element(e,p,true);
      // 动作标签，飞入后淡出
      const a=Math.min(1,p*5)*Math.min(1,(1-p)*4);
      if(a>0){
        const lx=e.x*W+18, ly=e.y*H-46;
        ctx.save();ctx.globalAlpha=a;
        ctx.font=`bold 13px ${FONT}`;
        const tw=ctx.measureText(LABEL[e.type]).width;
        rr(ctx,lx,ly,tw+22,22,11);ctx.fillStyle=COLORS[e.type];ctx.fill();
        ctx.fillStyle='#fff';ctx.textBaseline='middle';ctx.fillText(LABEL[e.type],lx+11,ly+11);
        ctx.restore();ctx.textBaseline='alphabetic';
      }
    });

    /* 剪切瞬间：扫描线 */
    const cut=active.find(e=>e.type==='cut');
    if(cut){
      const p=(t-cut.t)/cut.dur;
      const x=cut.x*W;
      ctx.save();
      ctx.globalAlpha=Math.sin(p*Math.PI);
      ctx.strokeStyle='#f85149';ctx.lineWidth=3;
      ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,H);ctx.stroke();
      ctx.fillStyle='rgba(248,81,73,.12)';ctx.fillRect(0,0,x,H);
      ctx.restore();
    }

    /* 转场：黑条 wipe */
    const tr=active.find(e=>e.type==='transition');
    if(tr){
      const p=easeInOut((t-tr.t)/tr.dur);
      ctx.fillStyle='#000';
      ctx.fillRect(0,0,W*p,H);
      ctx.fillStyle='rgba(255,107,157,.5)';ctx.fillRect(W*p-4,0,4,H);
    }
    ctx.restore();

    /* 光标，跟随当前动作 */
    const cur=active[active.length-1]||done[done.length-1];
    if(cur){
      const cx=cur.x*W+Math.sin(t*5)*2, cy=cur.y*H+18+Math.cos(t*4)*2;
      ctx.save();ctx.fillStyle='#fff';ctx.strokeStyle='#000';ctx.lineWidth=2;
      ctx.beginPath();ctx.moveTo(cx,cy);ctx.lineTo(cx,cy+16);ctx.lineTo(cx+4,cy+12);
      ctx.lineTo(cx+7.5,cy+19);ctx.lineTo(cx+10,cy+18);ctx.lineTo(cx+6.5,cy+11);
      ctx.lineTo(cx+12,cy+11);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
    }

    /* 底部操作流 */
    this.flow(t);

    /* 片尾 */
    if(t>this.total-2.2){
      const s=t-(this.total-2.2);
      ctx.fillStyle=`rgba(0,0,0,${Math.min(1,s/1.2)})`;ctx.fillRect(0,0,W,H);
      if(s>1.2){
        ctx.save();ctx.globalAlpha=Math.min(1,(s-1.2)/1);
        ctx.font=`bold 66px ${FONT}`;ctx.textAlign='center';
        ctx.fillStyle='#fff';ctx.fillText('Edi',W/2-72,H/2);
        ctx.fillStyle='#b388ff';ctx.fillText('gent',W/2+28,H/2);
        ctx.font=`18px ${FONT}`;ctx.fillStyle='#8b949e';
        ctx.fillText('剪辑过程 · 快放回放',W/2,H/2+48);
        ctx.restore();ctx.textAlign='left';
      }
    }
  }

  element(e,p,animating){
    const x=e.x*W,y=e.y*H;
    const q=animating?clamp(p,0,1):1;
    ctx.save();
    if(e.type==='text'){
      const s=animating?easeOutBack(q):1;
      ctx.translate(x,y);ctx.scale(s,s);
      ctx.globalAlpha=animating?Math.min(1,q*3):1;
      ctx.font=`bold 46px ${FONT}`;ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.lineWidth=9;ctx.strokeStyle='#000';ctx.strokeText(e.text,0,0);
      ctx.fillStyle='#ff8a3d';ctx.fillText(e.text,0,0);
      ctx.textAlign='left';ctx.textBaseline='alphabetic';
    }
    else if(e.type==='subtitle'){
      const dy=animating?(1-easeOutCubic(q))*40:0;
      ctx.globalAlpha=animating?Math.min(1,q*2.5):1;
      ctx.font=`bold 30px ${FONT}`;ctx.textAlign='center';
      ctx.fillStyle='#000';ctx.fillRect(W/2-330,H-92,660,50);
      ctx.fillStyle='#fff';ctx.fillText(e.text,W/2,H-58+dy);
      ctx.textAlign='left';
    }
    else if(e.type==='sfx'){
      const s=animating?easeOutBack(q):1;
      ctx.translate(x,y);ctx.scale(s,s);
      ctx.globalAlpha=animating?Math.min(1,q*3):1;
      const a=animating?q*Math.PI*2:0;
      ctx.strokeStyle='#e2ab3b';ctx.lineWidth=3;
      for(let i=0;i<3;i++){
        ctx.globalAlpha=(animating?Math.min(1,q*3):1)*(.7-i*.2);
        ctx.beginPath();ctx.arc(0,0,18+i*16,0,Math.PI*2);ctx.stroke();
      }
      ctx.globalAlpha=1;ctx.fillStyle='#e2ab3b';
      ctx.font=`bold 22px ${FONT}`;ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillText('♪',0,1);ctx.textAlign='left';ctx.textBaseline='alphabetic';
    }
    else if(e.type==='matte'){
      const a=animating?easeOutCubic(q):1;
      ctx.globalAlpha=a*.85;
      const mx=x-40,my=y-70;
      rr(ctx,mx,my,80,140,40);ctx.fillStyle='rgba(60,207,142,.25)';ctx.fill();
      ctx.strokeStyle='#3ccf8e';ctx.lineWidth=2;ctx.stroke();
      ctx.beginPath();ctx.arc(mx+40,my+38,20,0,Math.PI*2);ctx.stroke();
      ctx.fillStyle='#3ccf8e';ctx.font=`12px ${FONT}`;ctx.textAlign='center';
      ctx.fillText('抠像',mx+40,my+95);ctx.textAlign='left';
    }
    else if(e.type==='video'){
      const dx=animating?(1-easeOutCubic(q))*260:0;
      ctx.globalAlpha=animating?Math.min(1,q*2):1;
      rr(ctx,x-110+dx,y-62,220,124,8);
      ctx.fillStyle='rgba(125,133,144,.5)';ctx.fill();
      ctx.strokeStyle='#7d8590';ctx.stroke();
      ctx.fillStyle='#fff';ctx.font=`14px ${FONT}`;ctx.textAlign='center';
      ctx.fillText(e.text,x+dx,y+5);ctx.textAlign='left';
    }
    ctx.restore();
  }

  flow(t){
    const items=this.items.filter(e=>e.t<=t);
    const y=H-26;
    ctx.fillStyle='rgba(0,0,0,.55)';ctx.fillRect(0,H-64,W,64);
    ctx.font=`11px ${FONT}`;ctx.textBaseline='middle';
    let x=16;
    items.slice(-12).forEach((e,i,arr)=>{
      const w=ctx.measureText(LABEL[e.type]+' '+e.text).width+20;
      const isNew=i===arr.length-1 && t-e.t<.9;
      ctx.save();
      if(isNew)ctx.translate(0,(1-easeOutBack(clamp((t-e.t)/.4,0,1)))*18);
      rr(ctx,x,y-11,w,22,6);
      ctx.fillStyle=isNew?COLORS[e.type]:'rgba(255,255,255,.08)';ctx.fill();
      ctx.fillStyle=isNew?'#fff':'#8b949e';
      ctx.fillText(LABEL[e.type]+' '+e.text,x+10,y);
      ctx.restore();
      x+=w+8;
    });
    ctx.textBaseline='alphabetic';
  }

  loop(ts){
    if(!this.playing)return;
    if(!this.last)this.last=ts;
    const dt=(ts-this.last)/1000;this.last=ts;
    this.t+=dt*this.speed;
    if(this.t>=this.total){
      this.t=this.total;this.draw(this.t);this.stop();
      if(this.recording)this.stopRec();return;
    }
    this.draw(this.t);
    document.getElementById('seek').value=Math.round(this.t/this.total*1000);
    document.getElementById('clock').textContent=fmt(this.t)+' / '+fmt(this.total);
    this.raf=requestAnimationFrame(n=>this.loop(n));
  }
  play(){
    if(this.t>=this.total)this.t=0;
    this.playing=true;this.last=0;
    if(videoEl.readyState>=2){videoEl.currentTime=0;videoEl.play().catch(()=>{});}
    this.raf=requestAnimationFrame(n=>this.loop(n));
  }
  stop(){this.playing=false;cancelAnimationFrame(this.raf);videoEl.pause();}
  reset(){this.stop();this.t=0;videoEl.pause();this.draw(0);}
  startRec(){
    const mime=['video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'].find(t=>MediaRecorder.isTypeSupported(t))||'';
    this.chunks=[];
    this.rec=new MediaRecorder(cv.captureStream(30),{mimeType:mime,videoBitsPerSecond:8e6});
    this.rec.ondataavailable=e=>{if(e.data.size)this.chunks.push(e.data);};
    this.rec.onstop=()=>{
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob(this.chunks,{type:mime||'video/webm'}));
      a.download='剪辑过程.webm';a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),5000);
    };
    this.rec.start(200);this.recording=true;this.reset();this.play();
  }
  stopRec(){this.recording=false;if(this.rec&&this.rec.state!=='inactive')this.rec.stop();}
}

const A=new Anim();
function apply(){A.stop();A.load(parse(document.getElementById('data').value));document.getElementById('clock').textContent='00:00 / '+fmt(A.total);}
document.getElementById('play').onclick=()=>A.play();
document.getElementById('pause').onclick=()=>A.stop();
document.getElementById('reset').onclick=apply;
document.getElementById('speed').onchange=e=>A.speed=+e.target.value;
document.getElementById('seek').oninput=e=>{
  A.stop();A.t=+e.target.value/1000*A.total;A.draw(A.t);
  document.getElementById('clock').textContent=fmt(A.t)+' / '+fmt(A.total);
};
document.getElementById('rec').onclick=()=>{
  const b=document.getElementById('rec');
  if(A.recording){A.stopRec();b.textContent='● 录制导出';}
  else{A.startRec();b.textContent='■ 停止录制';}
};
document.getElementById('file').onchange=e=>{
  const f=e.target.files[0];if(!f)return;
  videoEl.src=URL.createObjectURL(f);
  videoEl.load();
};
apply();
