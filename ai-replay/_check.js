
'use strict';

/* ============ 配置 ============ */
const TYPE_COLOR = {
  fx:  [255,138,61],  // 花字 橙
  sub: [77,124,255],  // 字幕 蓝
  vid: [125,133,144], // 素材 灰
  mat: [60,207,142],  // 抠像 绿
  sfx: [226,185,59]   // 音效 黄
};
const TYPE_LABEL = {fx:'花字', sub:'字幕', vid:'素材', mat:'抠像', sfx:'音效'};
const TYPE_TOOL  = {fx:'add_layers', sub:'add_subtitle', vid:'add_clip', mat:'add_matte', sfx:'add_sfx'};
const FONT = '"Microsoft YaHei UI","Microsoft YaHei",sans-serif';
const MONO = 'Consolas,"Microsoft YaHei UI",monospace';

/* ============ 工具 ============ */
// 确定性伪随机：同一 t 永远得到同一值，光标轨迹才可复现
function rand(n){
  let e = Math.imul(n|0, 2654435761) + 1831565813 | 0;
  e = Math.imul(e ^ e>>>15, e|1);
  e ^= e + Math.imul(e ^ e>>>7, e|61);
  return ((e ^ e>>>14)>>>0) / 4294967296;
}
function rgba(c,a){ return `rgba(${c[0]},${c[1]},${c[2]},${a})`; }
function rr(ctx,x,y,w,h,r){
  ctx.beginPath();
  ctx.moveTo(x+r,y);
  ctx.arcTo(x+w,y,x+w,y+h,r);
  ctx.arcTo(x+w,y+h,x,y+h,r);
  ctx.arcTo(x,y+h,x,y,r);
  ctx.arcTo(x,y,x+w,y,r);
  ctx.closePath();
}
function fmt(t){
  const m=Math.floor(t/60), s=Math.floor(t%60);
  return String(m).padStart(2,'0')+':'+String(s).padStart(2,'0');
}
function tag(ctx,x,y,text,color,alpha=1){
  ctx.font=`bold 12px ${FONT}`;
  const w=ctx.measureText(text).width;
  ctx.save();
  ctx.globalAlpha=alpha;
  rr(ctx,x, y, w+20, 22, 11);
  ctx.fillStyle=rgba(color,.85); ctx.fill();
  ctx.lineWidth=1.5; ctx.strokeStyle=rgba(color,1); ctx.stroke();
  ctx.fillStyle='#fff'; ctx.textBaseline='middle';
  ctx.fillText(text, x+10, y+12);
  ctx.restore();
}

/* ============ 解析数据 ============ */
function parse(text){
  return text.split('\n').map((l,i)=>{
    const p=l.trim().split(/[,，]/);
    if(p.length<3) return null;
    const type=TYPE_COLOR[p[0]]?p[0]:'fx';
    return {
      id:i, type,
      t:Math.max(0, +p[1]||0),
      name:p.slice(2).join(',').trim() || TYPE_LABEL[type],
      x:p[3]!==undefined?+p[3]:null,
      y:p[4]!==undefined?+p[4]:null
    };
  }).filter(Boolean).sort((a,b)=>a.t-b.t);
}

/* ============ 主类 ============ */
class Replay {
  constructor(canvas){
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.W = canvas.width;
    this.H = canvas.height;
    this.fps = 30;
    this.speed = 4;
    this.t = 0;
    this.total = 0;
    this.events = [];
    this.reply = '';
    this.playing = false;
    this.recording = false;
    this.raf = null;
    this.last = 0;
    this.rec = null;
    this.chunks = [];
  }

  load(events, reply){
    this.events = events;
    this.reply = reply || '';
    const maxT = events.length ? events[events.length-1].t : 8;
    this.total = maxT + 4;              // 末尾留 4 秒给片尾
    this.titleF = maxT + 0.8;           // 片尾开始时刻
    // 没有给坐标的事件，按时间沿一条斜线自动排布
    this.events.forEach((e,i)=>{
      if(e.x===null || isNaN(e.x)) e.x = .35 + .45*rand(i*7+1);
      if(e.y===null || isNaN(e.y)) e.y = .25 + .5*rand(i*13+2);
    });
    this.t = 0;
    this.draw(0);
  }

  // 光标当前位置：取最后一个已发生事件的位置，还没发生就停在中间偏左
  cursor(t){
    const done = this.events.filter(e=>e.t<=t);
    if(!done.length) return [this.W*.5, this.H*.55];
    const e = done[done.length-1];
    const x = e.x*this.W, y = e.y*this.H;
    const dt = Math.max(0, t - e.t);
    // 落点后轻微抖动，模拟人手
    return [x + Math.sin(t*6)*3*Math.min(1,dt*3), y + Math.cos(t*5)*2*Math.min(1,dt*3)];
  }

  draw(t){
    const ctx=this.ctx, W=this.W, H=this.H;
    ctx.clearRect(0,0,W,H);
    ctx.fillStyle='#0b0d12'; ctx.fillRect(0,0,W,H);

    // ---- 顶栏 ----
    ctx.fillStyle='#151821'; ctx.fillRect(0,0,W,46);
    ctx.fillStyle='#b388ff'; ctx.font=`bold 17px ${FONT}`; ctx.textBaseline='middle';
    ctx.fillText('Edigent',20,23);
    ctx.fillStyle='#8b949e'; ctx.font=`12px ${FONT}`;
    ctx.fillText('AI 后台实况 · 回放',110,23);
    ctx.fillStyle='#7d8590'; ctx.textAlign='right';
    ctx.fillText(fmt(t)+' / '+fmt(this.total), W-20,23);
    ctx.textAlign='left';

    // ---- 三栏布局 ----
    const leftW = Math.round(W*.32);
    const rightW = Math.round(W*.30);
    const midX = leftW+10, midW = W-leftW-rightW-30;
    const top=56, bottom=H-190;

    // 左侧聊天
    ctx.fillStyle='#11141b'; rr(ctx,10,top,leftW-10,bottom-top,8); ctx.fill();
    ctx.fillStyle='#8b949e'; ctx.font=`12px ${FONT}`;
    ctx.fillText('AI 助手',22,top+20);
    const userMsg='帮我把「视频」包装一下';
    ctx.fillStyle='#1b6ef3'; rr(ctx,20,top+38,leftW-52,44,8); ctx.fill();
    ctx.fillStyle='#fff'; ctx.font=`12px ${FONT}`;
    ctx.fillText(userMsg.slice(0,22),30,top+58);
    // AI 回复逐字
    const chars = Math.floor((t/Math.max(.001,this.total))*this.reply.length);
    const shown = this.reply.slice(0,chars);
    ctx.fillStyle='#c9d1d9'; ctx.font=`12px ${FONT}`; ctx.textBaseline='top';
    let line=top+100;
    shown.split('\n').forEach(l=>{
      const wrapped=l.match(/.{1,26}/g)||[''];
      wrapped.forEach(w=>{ if(line<bottom-30){ ctx.fillText(w,22,line); line+=20; } });
    });
    ctx.fillStyle='#b388ff'; ctx.fillText('● 在加包装…',22,bottom-34);
    ctx.textBaseline='middle';

    // 中间预览（原片占位 + 已加图层）
    ctx.fillStyle='#161a22'; rr(ctx,midX,top,midW,bottom-top,8); ctx.fill();
    const px=midX+10, py=top+10, pw=midW-20, ph=bottom-top-20;
    const g=ctx.createLinearGradient(px,py,px+pw,py+ph);
    g.addColorStop(0,'#2b1d4a'); g.addColorStop(.5,'#1b2a4a'); g.addColorStop(1,'#3a1f2e');
    ctx.fillStyle=g; rr(ctx,px,py,pw,ph,6); ctx.fill();
    // 已出现的层，画成半透明色块
    this.events.filter(e=>e.t<=t).forEach((e,i)=>{
      const bx=px+e.x*pw-30, by=py+e.y*ph-12;
      ctx.save(); ctx.globalAlpha=.75;
      rr(ctx,bx,by,60,24,6); ctx.fillStyle=rgba(TYPE_COLOR[e.type],.5); ctx.fill();
      ctx.strokeStyle=rgba(TYPE_COLOR[e.type],1); ctx.lineWidth=1; ctx.stroke();
      ctx.fillStyle='#fff'; ctx.font=`10px ${FONT}`; ctx.textAlign='center';
      ctx.fillText(e.name.slice(0,7),bx+30,by+12); ctx.restore();
    });
    ctx.textAlign='left';
    ctx.fillStyle='#7d8590'; ctx.font=`11px ${FONT}`;
    ctx.fillText('预览',midX+14,top+18);

    // 右侧代码面板
    const rx=W-rightW;
    ctx.fillStyle='#11141b'; rr(ctx,rx,top,rightW-10,bottom-top,8); ctx.fill();
    ctx.fillStyle='#e6e6e6'; ctx.font=`bold 13px ${FONT}`;
    ctx.fillText('Edigent AI 写的代码',rx+14,top+22);
    ctx.fillStyle='#7d8590'; ctx.font=`11px ${MONO}`;
    ctx.fillText('工具调用',rx+14,top+44);
    ctx.textAlign='right'; ctx.fillText('时间',W-24,top+44); ctx.textAlign='left';
    const done=this.events.filter(e=>e.t<=t);
    done.forEach((e,i)=>{
      const y=top+66+i*24;
      if(y>bottom-20) return;
      const cur=(i===done.length-1 && t-e.t<1.2);
      if(cur){ ctx.fillStyle='#1d4ea6'; ctx.fillRect(rx+8,y-14,rightW-26,22); }
      ctx.fillStyle=rgba(TYPE_COLOR[e.type],1);
      ctx.fillRect(rx+14,y-9,9,12);
      ctx.fillStyle=cur?'#fff':'#c9d1d9'; ctx.font=`11px ${MONO}`;
      const code=`${TYPE_TOOL[e.type]}({ name: "${e.name.slice(0,10)}", start: ${e.t.toFixed(2)} })`;
      ctx.fillText(code.slice(0,32),rx+30,y);
      ctx.fillStyle='#7d8590'; ctx.textAlign='right';
      ctx.fillText(fmt(e.t),W-24,y); ctx.textAlign='left';
    });

    // ---- 时间轴 ----
    const ty=bottom+16, th=H-ty-10;
    ctx.fillStyle='#0f1219'; rr(ctx,10,ty,W-20,th,8); ctx.fill();
    ctx.fillStyle='#7d8590'; ctx.font=`11px ${FONT}`;
    for(let s=0;s<=Math.ceil(this.total/5)*5;s+=5){
      const x=40+ (s/this.total)*(W-70);
      ctx.fillText(fmt(s),x,ty+16);
      ctx.strokeStyle='#23262d'; ctx.beginPath(); ctx.moveTo(x,ty+24); ctx.lineTo(x,ty+th-6); ctx.stroke();
    }
    // 轨道色块
    ['fx','sub','vid','mat','sfx'].forEach((tp,row)=>{
      const y=ty+30+row*22;
      ctx.fillStyle='#6e7681'; ctx.font=`10px ${FONT}`;
      ctx.fillText(TYPE_LABEL[tp],14,y+8);
      this.events.filter(e=>e.type===tp).forEach(e=>{
        const x=40+(e.t/this.total)*(W-70);
        const alpha=e.t<=t?1:.25;
        ctx.save(); ctx.globalAlpha=alpha;
        rr(ctx,x,y,26,14,4); ctx.fillStyle=rgba(TYPE_COLOR[tp],.7); ctx.fill();
        ctx.restore();
      });
    });
    // 播放头
    const headX=40+(t/this.total)*(W-70);
    ctx.strokeStyle='#f85149'; ctx.lineWidth=1.5;
    ctx.beginPath(); ctx.moveTo(headX,ty+22); ctx.lineTo(headX,ty+th-4); ctx.stroke();

    // ---- 假光标 + 气泡 ----
    if(t<this.titleF){
      const [cx,cy]=this.cursor(t);
      // 残影
      for(let k=3;k>=1;k--){
        const pt=Math.max(0,t-k*0.06);
        const [ox,oy]=this.cursor(pt);
        ctx.fillStyle=`rgba(255,255,255,${0.10/k})`;
        ctx.beginPath(); ctx.arc(ox,oy,6,0,Math.PI*2); ctx.fill();
      }
      // 最近事件的气泡
      const near=done[done.length-1];
      if(near && t-near.t<2.2){
        const a=Math.min(1,(t-near.t)/.3)*Math.min(1,(2.2-(t-near.t))/.5);
        tag(ctx,cx+14,cy+10, TYPE_LABEL[near.type]+'-'+near.id, TYPE_COLOR[near.type], a);
      }
      // 光标本体
      ctx.fillStyle='#fff'; ctx.strokeStyle='#111'; ctx.lineWidth=2;
      ctx.beginPath();
      ctx.moveTo(cx,cy); ctx.lineTo(cx,cy+16); ctx.lineTo(cx+4.5,cy+12);
      ctx.lineTo(cx+8,cy+19); ctx.lineTo(cx+10.5,cy+18); ctx.lineTo(cx+7,cy+11);
      ctx.lineTo(cx+13,cy+11); ctx.closePath();
      ctx.fill(); ctx.stroke();
    }

    // ---- 片尾 ----
    if(t>=this.titleF){
      const s=t-this.titleF;
      ctx.fillStyle=`rgba(0,0,0,${Math.min(1,s/1.2)})`; ctx.fillRect(0,0,W,H);
      if(s>1.2){
        const a=Math.min(1,(s-1.2)/1.2);
        ctx.save(); ctx.globalAlpha=a;
        rr(ctx,W/2-95,H/2-120,190,150,40); ctx.fillStyle='#b388ff'; ctx.fill();
        ctx.fillStyle='#fff'; ctx.font=`bold 74px ${FONT}`; ctx.textAlign='center';
        ctx.fillText('Edi',W/2-78,H/2-18);
        ctx.fillStyle='#8b5cf6'; ctx.fillText('gent',W/2+18,H/2-18);
        ctx.fillStyle='#fff'; ctx.font=`bold 30px ${FONT}`;
        ctx.fillText('本视频全程由 Edigent 剪辑',W/2,H/2+110);
        ctx.restore(); ctx.textAlign='left';
      }
    }
  }

  // ---- 播放控制 ----
  loop(ts){
    if(!this.playing) return;
    if(!this.last) this.last=ts;
    const dt=(ts-this.last)/1000;
    this.last=ts;
    this.t += dt*this.speed;
    if(this.t>=this.total){ this.t=this.total; this.draw(this.t); this.stop(); if(this.recording) this.stopRecord(); return; }
    this.draw(this.t);
    document.getElementById('seek').value=Math.round(this.t/this.total*1000);
    document.getElementById('clock').textContent=fmt(this.t)+' / '+fmt(this.total);
    this.raf=requestAnimationFrame(n=>this.loop(n));
  }
  play(){ if(this.t>=this.total) this.t=0; this.playing=true; this.last=0; this.raf=requestAnimationFrame(n=>this.loop(n)); }
  stop(){ this.playing=false; cancelAnimationFrame(this.raf); }
  reset(){ this.stop(); this.t=0; this.draw(0); document.getElementById('seek').value=0; }

  // ---- 录制导出 ----
  startRecord(){
    const types=['video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'];
    const mime=types.find(t=>MediaRecorder.isTypeSupported(t))||'';
    this.chunks=[];
    const stream=this.cv.captureStream(this.fps);
    this.rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:8e6});
    this.rec.ondataavailable=e=>{ if(e.data.size) this.chunks.push(e.data); };
    this.rec.onstop=()=>{
      const blob=new Blob(this.chunks,{type:mime||'video/webm'});
      const a=document.createElement('a');
      a.href=URL.createObjectURL(blob);
      a.download='AI后台实况.webm';
      a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),5000);
    };
    this.rec.start(200);
    this.recording=true;
    this.reset();
    this.play();
  }
  stopRecord(){
    this.recording=false;
    if(this.rec && this.rec.state!=='inactive') this.rec.stop();
  }
}

/* ============ 绑定 ============ */
const rp = new Replay(document.getElementById('cv'));
function apply(){
  rp.stop();
  rp.load(parse(document.getElementById('data').value), document.getElementById('chat').value.trim());
  document.getElementById('clock').textContent='00:00 / '+fmt(rp.total);
}
document.getElementById('play').onclick=()=>rp.play();
document.getElementById('pause').onclick=()=>rp.stop();
document.getElementById('reset').onclick=apply;
document.getElementById('speed').onchange=e=>{ rp.speed=+e.target.value; };
document.getElementById('seek').oninput=e=>{
  rp.stop(); rp.t=+e.target.value/1000*rp.total; rp.draw(rp.t);
  document.getElementById('clock').textContent=fmt(rp.t)+' / '+fmt(rp.total);
};
document.getElementById('rec').onclick=()=>{
  const b=document.getElementById('rec');
  if(rp.recording){ rp.stopRecord(); b.textContent='● 录制导出 WebM'; }
  else { rp.startRecord(); b.textContent='■ 停止录制'; }
};
apply();
