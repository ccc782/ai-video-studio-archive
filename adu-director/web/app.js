/* 导演台前端 —— 原生 JS，无构建 */
'use strict';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mediaURL = p => '/media?p=' + encodeURIComponent(p || '');
const fmt = n => (Math.round(n * 10) / 10).toFixed(1);

const S = {
  projects: [], pid: null, project: null, shots: [], assets: [],
  tab: 'write', cfg: null, voices: [], bgmPath: '', pendingShot: null,
  pollTimer: null, curJob: null, lastCmd: ''
};

/* ================= API ================= */
async function api(path, opt = {}) {
  const r = await fetch(path, opt);
  const ct = r.headers.get('content-type') || '';
  const data = ct.includes('json') ? await r.json() : { text: await r.text() };
  if (!r.ok) throw new Error(data.error || ('HTTP ' + r.status));
  return data;
}
const jpost = (p, b) => api(p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b || {}) });

function toast(msg, bad) {
  const t = $('#toast');
  t.textContent = msg; t.className = 'toast on' + (bad ? ' bad' : '');
  clearTimeout(t._h); t._h = setTimeout(() => t.className = 'toast', 2400);
}
async function copy(txt) {
  try { await navigator.clipboard.writeText(txt); toast('已复制'); } catch { toast('复制失败', true); }
}
function download(name, text, mime = 'text/plain;charset=utf-8') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: mime }));
  a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/* ================= 启动 ================= */
async function boot() {
  try {
    const ff = await api('/api/ffmpeg');
    const box = $('#ffbox');
    box.className = 'ffbox ' + (ff.ok ? 'ok' : 'bad');
    box.textContent = ff.ok ? `ffmpeg 就绪${ff.libass ? ' · 字幕OK' : ' · 无libass'}` : ff.hint;
    box.title = ff.version || '';
  } catch { $('#ffbox').textContent = 'ffmpeg 检测失败'; }

  try {
    const v = await api('/api/voices');
    S.voices = v.voices || [];
    const box = $('#ttbox');
    box.className = 'ffbox ' + (v.shell && S.voices.length ? 'ok' : 'bad');
    box.textContent = !v.shell ? '无 PowerShell，配音不可用'
      : S.voices.length ? `语音 ${S.voices.length} 个 · ${S.voices.filter(x => x.zh).length} 中文`
        : '系统没装语音包';
  } catch { $('#ttbox').textContent = '语音检测失败'; }

  try { S.cfg = (await api('/api/config')).config; } catch { }
  await refreshLicense();
  await loadProjects();
  bindUI();
  paintCfg();
}

async function loadProjects() {
  const d = await api('/api/projects');
  S.projects = d.projects || [];
  renderProjects();
  if (!S.pid && S.projects.length) return selectProject(S.projects[0].id);
  if (!S.pid) showEmpty(true);
}

function renderProjects() {
  $('#plist').innerHTML = S.projects.map(p => `
    <div class="pitem ${p.id === S.pid ? 'on' : ''}" data-id="${p.id}">
      <span>${esc(p.name)}</span>
      <em class="del" data-del="${p.id}" title="删除">×</em>
    </div>`).join('') || '<div class="hint" style="padding:8px 10px">还没有项目</div>';
}

function showEmpty(on) {
  $('#empty').hidden = !on;
  if (on) ['write', 'board', 'prompt', 'assets', 'render'].forEach(k => { $('#tab-' + k).hidden = true; });
  $$('#tabs button').forEach(b => b.disabled = on);
}

/* ================= 项目 ================= */
async function selectProject(pid) {
  S.pid = pid;
  const d = await api('/api/projects/' + pid);
  S.project = d.project; S.shots = d.shots || []; S.assets = d.assets || [];
  const meta = JSON.parse(S.project.meta || '{}');
  $('#pname').value = S.project.name || '';
  $('#style').value = S.project.style || '电影感写实';
  $('#aspect').value = S.project.aspect || '16:9';
  $('#profile').value = meta.profile || '叙事标准';
  $('#script').value = meta.script || '';
  $('#cast').value = meta.cast || '';
  renderProjects(); showEmpty(false);
  switchTab(S.tab || 'write');
  paintStats();
}

async function newProject() {
  const name = prompt('项目名称', '未命名项目');
  if (name === null) return;
  const d = await jpost('/api/projects', { name: name || '未命名项目', style: $('#style').value, aspect: $('#aspect').value, fps: 24 });
  await loadProjects(); await selectProject(d.id);
}

function paintStats() {
  const total = S.shots.reduce((a, s) => a + (+s.duration || 0), 0);
  const ready = S.shots.filter(s => s.video_path || s.image_path).length;
  const voiced = S.shots.filter(s => s.audio_path).length;
  $('#pill-scene').textContent = S.shots.length + ' 镜';
  $('#pill-dur').textContent = fmt(total) + 's';
  $('#pill-ready').textContent = `${ready} 画面 · ${voiced} 配音`;
  const sc = $('#script').value;
  $('#scriptStat').textContent = sc ? `${sc.replace(/\s/g, '').length} 字` : '';
}

/* ================= Tab ================= */
function switchTab(t) {
  S.tab = t;
  $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
  ['write', 'board', 'prompt', 'assets', 'render'].forEach(k => { $('#tab-' + k).hidden = (k !== t); });
  if (t === 'board') { renderBoard(); renderCues(); }
  if (t === 'prompt') renderPrompts();
  if (t === 'assets') renderAssets();
  if (t === 'render') { renderStrip(); renderInfo(); }
}

/* ================= 拆镜 ================= */
async function doBreak() {
  if (!S.pid) return toast('先新建项目', true);
  const script = $('#script').value.trim();
  if (!script) return toast('剧本是空的', true);
  const btn = $('#btnBreak');
  btn.disabled = true; btn.innerHTML = '<span class="spin"></span> 拆镜中';
  try {
    const d = await jpost('/api/projects/' + S.pid + '/breakdown', {
      script, profile: $('#profile').value, model: $('#model').value,
      cast: $('#cast').value, keep_ids: $('#keepIds').checked
    });
    S.shots = d.shots; paintStats(); switchTab('board');
    toast(`拆出 ${S.shots.length} 个镜头`);
  } catch (e) { toast(e.message, true); }
  btn.disabled = false; btn.textContent = '拆镜 →';
}

async function doOneClick() {
  if (!S.pid) return toast('先新建项目', true);
  if (!$('#script').value.trim()) return toast('剧本是空的', true);
  switchTab('render');
  const steps = ['breakdown', 'compile', 'tts', 'generate', 'render'];
  const provider = $('#provider').value;
  if (provider === 'mock') toast('本地占位通道：会先生成占位视频再合成');
  setLog('全流程启动…');
  try {
    const d = await jpost('/api/projects/' + S.pid + '/pipeline', {
      script: $('#script').value, profile: $('#profile').value, cast: $('#cast').value,
      model: $('#model').value, steps, provider,
      height: +$('#height').value, fps: +$('#rfps').value, crf: +$('#crf').value,
      burn_subtitles: $('#burnSub').checked, font: $('#font').value,
      bgm_path: S.bgmPath || null, bgm_volume: +$('#bgmVol').value,
      aspect: S.project.aspect, keep_ids: true
    });
    followJob(d.job_id, async r => {
      await refreshProject();
      if (r?.out) setPlayer(r.out, r.info);
    });
  } catch (e) { toast(e.message, true); }
}

/* ================= 分镜表 ================= */
const SIZES = ['大远景', '远景', '全景', '中景', '中近景', '近景', '特写', '大特写'];
const CAMERAS = ['平视', '俯拍', '仰拍', '侧拍', '过肩', '主观', '上帝视角'];
const MOVES = ['固定', '推镜', '拉镜', '摇镜', '移镜', '跟拍', '升降', '环绕', '手持'];
const TRANS = ['硬切', '动作接', '叠化', '黑场', '白闪', '左划', '圆开', '擦除'];
const opts = (arr, cur) => arr.map(v => `<option ${v === cur ? 'selected' : ''}>${v}</option>`).join('');

function renderBoard() {
  const box = $('#board');
  if (!S.shots.length) { box.innerHTML = '<div class="hint">还没有分镜，先去「剧本」页拆镜。</div>'; return; }
  box.innerHTML = S.shots.map(shotCard).join('');
  wireBoard(); paintStats();
}

function shotCard(s, i) {
  let thumb;
  if (s.video_path) thumb = `<video src="${mediaURL(s.video_path)}" muted preload="metadata"></video>`;
  else if (s.image_path) thumb = `<img src="${mediaURL(s.image_path)}" alt="">`;
  else thumb = `<div class="ph">${esc((s.dialogue || s.action || '空白镜头')).slice(0, 90)}</div>`;
  const pct = Math.min(100, (+s.duration || 0) / 12 * 100);
  const flags = [s.video_path ? 'V' : '', s.image_path ? 'I' : '', s.audio_path ? 'A' : ''].filter(Boolean).join(' ');
  return `
  <div class="shot" draggable="true" data-id="${s.id}">
    <div class="shot-h">
      <span class="grip">⠿</span>
      <span class="shot-n">${String(i + 1).padStart(2, '0')}</span>
      <span class="shot-scene">${esc(s.scene || '')}</span>
      ${flags ? `<span class="badge" style="font-size:9px">${flags}</span>` : ''}
      <button class="btn ghost" data-act="up">↑</button>
      <button class="btn ghost" data-act="del">×</button>
    </div>
    <div class="thumb" data-thumb="${s.id}">
      ${thumb}<div class="drop">点击 / 拖入 素材</div>
    </div>
    <div class="shot-b">
      <div><span class="lbl">景别 / 机位 / 运镜</span>
        <div class="grid3">
          <select data-f="size">${opts(SIZES, s.size)}</select>
          <select data-f="camera">${opts(CAMERAS, s.camera)}</select>
          <select data-f="move">${opts(MOVES, s.move)}</select>
        </div>
      </div>
      <div class="grid2">
        <div><span class="lbl">时长 s</span><input type="number" step="0.5" min="0.3" max="30" value="${s.duration}" data-f="duration"></div>
        <div><span class="lbl">转场</span><select data-f="transition">${opts(TRANS, s.transition)}</select></div>
      </div>
      <div class="durbar"><i style="width:${pct}%"></i></div>
      <div><span class="lbl">画面 / 动作</span>
        <textarea data-f="action" spellcheck="false">${esc(s.action || '')}</textarea></div>
      <div><span class="lbl">台词 / 旁白</span>
        <textarea data-f="dialogue" spellcheck="false" placeholder="（无台词）">${esc(s.dialogue || '')}</textarea></div>
      <div class="grid2">
        <div><span class="lbl">说话人</span><input type="text" value="${esc(s.speaker || '')}" data-f="speaker"></div>
        <div><span class="lbl">音效</span><input type="text" value="${esc(s.sfx || '')}" data-f="sfx"></div>
      </div>
      <div><span class="lbl">提示词</span>
        <div class="pbox ${s.prompt ? '' : 'empty'}" data-copy="${s.id}">${s.prompt ? esc(s.prompt) : '未生成 —— 去「提示词」页编译'}</div></div>
    </div>
  </div>`;
}

function wireBoard() {
  const box = $('#board');
  box.onclick = async e => {
    const card = e.target.closest('.shot'); if (!card) return;
    const id = card.dataset.id;
    if (e.target.closest('[data-act="del"]')) {
      if (!confirm('删除这个镜头？')) return;
      await api('/api/shots/' + id, { method: 'DELETE' });
      await refreshShots(); return;
    }
    if (e.target.closest('[data-act="up"]')) {
      const i = S.shots.findIndex(x => x.id === id);
      if (i > 0) { [S.shots[i - 1], S.shots[i]] = [S.shots[i], S.shots[i - 1]]; await persistOrder(); renderBoard(); }
      return;
    }
    const pb = e.target.closest('[data-copy]');
    if (pb && !pb.classList.contains('empty')) return copy(pb.textContent);
    if (e.target.closest('[data-thumb]')) { S.pendingShot = id; $('#mediaPicker').click(); }
  };

  box.onchange = async e => {
    const f = e.target.dataset.f, card = e.target.closest('.shot');
    if (!f || !card) return;
    await api('/api/shots/' + card.dataset.id, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ [f]: e.target.value })
    });
    const s = S.shots.find(x => x.id === card.dataset.id);
    if (s) { s[f] = f === 'duration' ? +e.target.value : e.target.value; paintStats(); }
  };

  box.oninput = e => {
    const f = e.target.dataset.f, card = e.target.closest('.shot');
    if (!f || !card || !['action', 'dialogue', 'speaker', 'sfx'].includes(f)) return;
    clearTimeout(card._t);
    card._t = setTimeout(async () => {
      await api('/api/shots/' + card.dataset.id, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [f]: e.target.value })
      });
      const s = S.shots.find(x => x.id === card.dataset.id); if (s) s[f] = e.target.value;
    }, 420);
  };

  let dragEl = null;
  box.ondragstart = e => { const c = e.target.closest('.shot'); if (!c) return; dragEl = c; c.classList.add('drag'); };
  box.ondragend = () => { dragEl?.classList.remove('drag'); $$('.shot.over', box).forEach(x => x.classList.remove('over')); dragEl = null; };
  box.ondragover = e => {
    e.preventDefault();
    const c = e.target.closest('.shot');
    if (!c || c === dragEl) return;
    $$('.shot.over', box).forEach(x => x !== c && x.classList.remove('over'));
    c.classList.add('over');
  };
  box.ondrop = async e => {
    e.preventDefault();
    const c = e.target.closest('.shot'); if (!c || !dragEl || c === dragEl) return;
    const from = S.shots.findIndex(x => x.id === dragEl.dataset.id);
    const to = S.shots.findIndex(x => x.id === c.dataset.id);
    if (from < 0 || to < 0) return;
    const [m] = S.shots.splice(from, 1); S.shots.splice(to, 0, m);
    await persistOrder(); renderBoard();
  };

  $$('[data-thumb]', box).forEach(t => {
    t.ondragover = e => { e.preventDefault(); t.classList.add('dragover'); };
    t.ondragleave = () => t.classList.remove('dragover');
    t.ondrop = async e => {
      e.preventDefault(); e.stopPropagation(); t.classList.remove('dragover');
      const f = e.dataTransfer.files[0]; if (!f) return;
      await uploadAndBind(f, t.dataset.thumb);
    };
  });
}

async function persistOrder() {
  await jpost('/api/projects/' + S.pid + '/reorder', { ids: S.shots.map(s => s.id) });
}
async function refreshShots() {
  S.shots = (await api('/api/projects/' + S.pid + '/shots')).shots;
  renderBoard(); paintStats();
}
async function refreshProject() {
  const d = await api('/api/projects/' + S.pid);
  S.shots = d.shots; S.assets = d.assets; S.project = d.project;
  paintStats();
  if (S.tab === 'board') renderBoard();
  if (S.tab === 'assets') renderAssets();
  if (S.tab === 'render') renderStrip();
}

async function uploadAndBind(file, shotId) {
  const a = await uploadOne(file);
  if (!a) return;
  const field = a.kind === 'video' ? 'video_path' : a.kind === 'audio' ? 'audio_path' : 'image_path';
  await jpost('/api/projects/' + S.pid + '/save_shot_media', { shot_id: shotId, field, path: a.path });
  await refreshShots(); toast('素材已绑定');
}

async function uploadOne(file) {
  const fd = new FormData(); fd.append('file', file);
  try {
    const d = await api('/api/projects/' + S.pid + '/assets', { method: 'POST', body: fd });
    return (d.assets || [])[0];
  } catch (e) { toast('上传失败：' + e.message, true); return null; }
}

/* ================= 提示词 ================= */
function renderPrompts() {
  const box = $('#promptList');
  if (!S.shots.length) { box.innerHTML = '<div class="hint">还没有分镜。</div>'; return; }
  box.innerHTML = S.shots.map((s, i) => `
    <div class="pcard">
      <div class="pcard-h">
        <div class="meta">镜 ${String(i + 1).padStart(2, '0')} · ${esc(s.size)} · ${esc(s.move)} · ${s.duration}s</div>
        <button class="btn ghost xs" data-cp="${s.id}">复制</button>
      </div>
      <div class="ptxt" data-cpbody>${esc(s.prompt || '（未生成）')}</div>
      ${s.negative ? `<div class="neg">NEG: ${esc(s.negative)}</div>` : ''}
    </div>`).join('');
  box.onclick = e => {
    const b = e.target.closest('[data-cp]');
    if (b) { const s = S.shots.find(x => x.id === b.dataset.cp); return copy(s?.prompt || ''); }
    const t = e.target.closest('[data-cpbody]'); if (t) copy(t.textContent);
  };
}

/* ================= 素材库 ================= */
function renderAssets() {
  const box = $('#agrid');
  if (!S.assets.length) { box.innerHTML = '<div class="hint">还没有素材。</div>'; return; }
  box.innerHTML = S.assets.map(a => {
    let pv;
    if (a.kind === 'video') pv = `<video src="${mediaURL(a.path)}" muted preload="metadata"></video>`;
    else if (a.kind === 'image') pv = `<img src="${mediaURL(a.path)}">`;
    else pv = `<div class="ph">${a.kind === 'audio' ? '♪ 音频' : '文件'}</div>`;
    const field = a.kind === 'video' ? 'video_path' : a.kind === 'audio' ? 'audio_path' : 'image_path';
    return `<div class="acard">
      <div class="aprev">${pv}</div>
      <div class="ainfo"><b>${esc(a.name)}</b><span>${a.kind}</span></div>
      <div class="row">
        <select data-bindsel="${a.id}" class="slim" style="flex:1">
          <option value="">绑定到镜头…</option>
          ${S.shots.map(s => `<option value="${s.id}|${field}">镜 ${s.idx} · ${esc(s.size)}</option>`).join('')}
        </select>
      </div>
      <div class="row" style="margin-top:6px">
        ${a.kind === 'audio' ? `<button class="btn ghost xs" data-bgm="${a.path}">设为BGM</button>` : ''}
        <button class="btn ghost xs" data-delasset="${a.id}">删除</button>
      </div>
    </div>`;
  }).join('');

  box.onchange = async e => {
    const sel = e.target.closest('[data-bindsel]'); if (!sel || !sel.value) return;
    const [shotId, field] = sel.value.split('|');
    const a = S.assets.find(x => x.id === sel.dataset.bindsel);
    await jpost('/api/projects/' + S.pid + '/save_shot_media', { shot_id: shotId, field, path: a.path });
    await refreshShots(); toast('已绑定');
  };
  box.onclick = async e => {
    const b = e.target.closest('[data-bgm]');
    if (b) { S.bgmPath = b.dataset.bgm; $('#bgmName').textContent = '已选'; toast('BGM 已设置'); return; }
    const d = e.target.closest('[data-delasset]');
    if (d) { await api('/api/assets/' + d.dataset.del, { method: 'DELETE' }); await refreshProject(); }
  };
}

/* ================= 成片 ================= */
function renderInfo() {
  const total = S.shots.reduce((a, s) => a + (+s.duration || 0), 0);
  $('#renderInfo').textContent = S.shots.length ? `${S.shots.length} 镜 · 约 ${fmt(total)}s` : '';
}

const XF = { '硬切': 0.05, '动作接': 0.04, '叠化': 0.6, '黑场': 0.7, '白闪': 0.15, '左划': 0.4, '圆开': 0.5, '擦除': 0.4 };

function renderStrip() {
  const box = $('#strip');
  if (!S.shots.length) { box.innerHTML = ''; return; }
  let t = 0;
  box.innerHTML = S.shots.map((s, i) => {
    const d = +s.duration || 0;
    if (i > 0) {
      const td = Math.min(XF[s.transition] ?? 0.05, d / 2, (+S.shots[i - 1].duration || 3) / 2);
      t = Math.max(0, t - td);
    }
    const start = t; t += d;
    const src = s.image_path ? `<img src="${mediaURL(s.image_path)}">` : `<div style="height:37px;background:#0d1016"></div>`;
    const pct = Math.min(100, d / 6 * 100);
    return `<div class="sclip" data-seek="${start}" title="跳到 ${fmt(start)}s">
      <span class="n">${i + 1}</span>${src}
      <div class="bar"><i style="width:${pct}%"></i></div>
      <div class="sz">${s.duration}s</div></div>`;
  }).join('');
  box.onclick = e => {
    const c = e.target.closest('[data-seek]'); if (!c) return;
    const v = $('#player video');
    if (v) v.currentTime = +c.dataset.seek;
    else toast('先合成一次');
  };
}

function setLog(t) { $('#log').textContent = t; const l = $('#log'); l.scrollTop = l.scrollHeight; }
function setPlayer(out, info) {
  $('#player').innerHTML = `<video src="${mediaURL(out)}" controls autoplay></video>`;
  if (info) $('#renderInfo').textContent = `完成 · ${info.w}×${info.h} · ${fmt(info.total)}s`;
}

function followJob(jid, onDone) {
  clearInterval(S.pollTimer);
  S.curJob = jid;
  S.pollTimer = setInterval(async () => {
    try {
      const j = await api('/api/job/' + jid);
      if (j.log) { $('#log').textContent = j.log; const l = $('#log'); l.scrollTop = l.scrollHeight; }
      if (j.status === 'done' || j.status === 'failed') {
        clearInterval(S.pollTimer); S.curJob = null;
        if (j.status === 'done') { toast('完成'); onDone && onDone(j.result); }
        else toast('失败了，看日志', true);
      }
    } catch (e) { clearInterval(S.pollTimer); S.curJob = null; toast(e.message, true); }
  }, 800);
}

async function doTts() {
  if (!S.pid) return toast('先新建项目', true);
  switchTab('render'); setLog('配音中…');
  try {
    const d = await jpost('/api/projects/' + S.pid + '/tts', { voice: S.cfg?.tts?.voice || '', fit_duration: true });
    followJob(d.job_id, refreshProject);
  } catch (e) { toast(e.message, true); }
}

async function doGenerate() {
  if (!S.pid) return toast('先新建项目', true);
  switchTab('render'); setLog('出片中…');
  const provider = $('#provider').value;
  try {
    const d = await jpost('/api/projects/' + S.pid + '/generate', {
      provider, force: $('#genForce').checked,
      height: +$('#height').value, fps: +$('#rfps').value
    });
    followJob(d.job_id, refreshProject);
  } catch (e) { toast(e.message, true); }
}

async function doRender() {
  if (!S.pid) return toast('先新建项目', true);
  if (!S.shots.length) return toast('没有分镜', true);
  switchTab('render'); setLog('合成中…');
  const btn = $('#btnRender'); btn.disabled = true;
  try {
    const d = await jpost('/api/projects/' + S.pid + '/render', {
      height: +$('#height').value, fps: +$('#rfps').value, crf: +$('#crf').value,
      burn_subtitles: $('#burnSub').checked, font: $('#font').value,
      bgm_path: S.bgmPath || null, bgm_volume: +$('#bgmVol').value,
      aspect: S.project.aspect
    });
    followJob(d.job_id, r => setPlayer(r.out, r.info));
  } catch (e) { toast(e.message, true); }
  btn.disabled = false;
}

/* ================= 设置 ================= */
function paintCfg() {
  const c = S.cfg; if (!c) return;
  $('#cfgProvider').value = c.provider || 'mock';
  $('#provider').value = c.provider || 'mock';
  $('#k_ark').value = c.keys.ark || '';
  $('#k_dashscope').value = c.keys.dashscope || '';
  $('#k_minimax').value = c.keys.minimax || '';
  $('#k_minimax_group').value = c.keys.minimax_group || '';
  $('#k_kling_ak').value = c.keys.kling_ak || '';
  $('#k_kling_sk').value = c.keys.kling_sk || '';
  $('#m_ark').value = c.models.ark || '';
  $('#m_dashscope').value = c.models.dashscope || '';
  $('#m_minimax').value = c.models.minimax || '';
  $('#m_kling').value = c.models.kling || '';
  $('#cfgRate').value = c.tts.rate ?? 0; $('#rateVal').textContent = c.tts.rate ?? 0;
  const sel = $('#cfgVoice');
  sel.innerHTML = `<option value="">系统默认中文</option>` +
    S.voices.map(v => `<option value="${esc(v.name)}" ${v.name === c.tts.voice ? 'selected' : ''}>${esc(v.name)}${v.zh ? '' : '（非中文）'}</option>`).join('');
  if (c.render) {
    $('#height').value = c.render.height || 1080;
    $('#rfps').value = c.render.fps || 24;
    $('#crf').value = c.render.crf || 18; $('#crfVal').textContent = c.render.crf || 18;
    if (c.render.font) $('#font').value = c.render.font;
  }
}

async function saveCfg() {
  const body = {
    provider: $('#cfgProvider').value,
    keys: {
      ark: $('#k_ark').value.trim(), dashscope: $('#k_dashscope').value.trim(),
      minimax: $('#k_minimax').value.trim(), minimax_group: $('#k_minimax_group').value.trim(),
      kling_ak: $('#k_kling_ak').value.trim(), kling_sk: $('#k_kling_sk').value.trim()
    },
    models: {
      ark: $('#m_ark').value.trim(), dashscope: $('#m_dashscope').value.trim(),
      minimax: $('#m_minimax').value.trim(), kling: $('#m_kling').value.trim()
    },
    tts: { voice: $('#cfgVoice').value, rate: +$('#cfgRate').value },
    render: { height: +$('#height').value, fps: +$('#rfps').value, crf: +$('#crf').value, font: $('#font').value }
  };
  const d = await jpost('/api/config', body);
  S.cfg = d.config; paintCfg(); toast('已保存');
  $('#cfgMsg').textContent = '已保存到 data/config.json';
}

/* ---------- 授权 ---------- */
const LIC_LABEL = {
  active: '已授权', trial: '试用', expired: '已过期', none: '未授权',
  invalid: '令牌无效', other_device: '非本机', clock_tampered: '时间异常'
};

async function refreshLicense() {
  try {
    const d = await api('/api/license');
    S.lic = d;
    const box = $('#licbox');
    const ok = d.eligible;
    const cls = ok ? 'ok' : (d.gate ? 'bad' : 'off');
    const caps = d.capabilities || {};
    const lost = Object.entries(caps).filter(([k, v]) => !v).map(([k]) => k);
    box.className = 'licbox ' + cls;
    box.innerHTML = d.gate
      ? `<b>${ok ? '已授权' : '需要邀请码'}</b><span>${ok ? (d.days_left + ' 天 · ' + (d.method || '')) : '可用：拆镜 / 分镜表 / 体检'}</span>`
      : `<b>门未启用</b><span>本机不校验</span>`;
    box.title = lost.length ? '受限：' + lost.join(', ') : '';
    if ($('#licDevice') && d.device) $('#licDevice').textContent = d.device;
    if ($('#licState') && d.gate) {
      $('#licState').innerHTML =
        `强制校验 <b>开</b> · 资格 <b>${ok ? '有' : '无'}</b>` +
        (d.days_left != null ? ` · 剩余 <b>${d.days_left}</b> 天` : '') +
        (d.openFeatures?.length ? ` · 开放组 ${d.openFeatures.join('/')}` : '') +
        (d.reason ? `<br><span class="hint">${esc(d.reason)}</span>` : '');
    }
    return d;
  } catch { return null; }
}

/* ---------- Cue 条 ---------- */
async function renderCues() {
  if (!S.pid) return;
  try {
    const d = await api(`/api/projects/${S.pid}/cues`);
    const bar = $('#cuebar');
    const list = d.cues || [];
    if (!list.length) { bar.hidden = true; return; }
    bar.hidden = false;
    bar.innerHTML = `<span class="cuelbl">CUE</span>` + list.map(c => {
      const cls = c.status === 'lost' ? 'lost' : c.status === 'doubt' ? 'doubt' : 'ok';
      const mark = c.status === 'lost' ? '✗' : c.status === 'doubt' ? '?' : '';
      const t = c.time == null ? '—' : fmt(c.time) + 's';
      return `<span class="cue ${cls}" title="${esc(c.kind)} · ${esc(c.status)}">${esc(c.id)} ${mark} <i>${t}</i></span>`;
    }).join('') + (d.lost?.length || d.doubt?.length
      ? `<button class="btn ghost xs" data-confirm-cues>确认现状</button>` : '');
    bar.onclick = async e => {
      if (!e.target.closest('[data-confirm-cues]')) return;
      await postOps([{ op: 'cue_confirm' }], '确认 cue 现状');
    };
  } catch { $('#cuebar').hidden = true; }
}

async function postOps(ops, why) {
  try {
    const d = await jpost(`/api/projects/${S.pid}/edit`, { ops, why });
    S.shots = d.shots;
    renderBoard(); renderCues(); paintStats();
    toast(`rev ${d.rev} · ${d.diff.length} 处改动`);
    return d;
  } catch (e) {
    toast(e.message, true);
    throw e;
  }
}

/* ---------- 体检面板 ---------- */
function paintCheck(card, rep) {
  const panel = $('#checkPanel');
  panel.hidden = false;
  const r = card.readiness || {};
  $('#checkMeta').textContent =
    `总分 ${card.total} / 100 · ${card.passed ? '达标' : '未达标'} · 素材 ${r.material ?? 0}% · 配音 ${r.voice ?? '-'}`;

  const dims = Object.entries(card.dims).map(([k, v]) => {
    const weak = k === card.weakest;
    return `<div class="srow">
      <span class="sname ${weak ? 'weak' : ''}">${v.label}</span>
      <div class="sbar"><i style="width:${v.score}%;${weak ? 'background:linear-gradient(90deg,#f2555a,#f5b544)' : ''}"></i></div>
      <span class="sval">${v.score}</span>
    </div>`;
  }).join('');

  const dimIssues = Object.entries(card.dims)
    .filter(([, v]) => v.issues.length)
    .map(([, v]) => `<li><b>${v.label}</b>：${v.issues.map(esc).join('；')}</li>`).join('');

  const lintItems = (rep?.issues || []).slice(0, 14).map(i =>
    `<li class="${i.severity}">${i.severity === 'error' ? '✕' : '!'} <b>${esc(i.ref)}</b> ${esc(i.message)}</li>`).join('');

  $('#checkBody').innerHTML = `
    <div class="sgrid">${dims}</div>
    ${dimIssues ? `<ul class="ilist">${dimIssues}</ul>` : ''}
    ${lintItems ? `<div class="sub">机器校验：${rep.error_count} error / ${rep.warning_count} warning</div>
      <ul class="ilist">${lintItems}</ul>` : `<div class="sub">机器校验：干净</div>`}
  `;
}

/* ---------- 绑定 ---------- */
function bindUI() {
  $('#btnNew').onclick = newProject;
  $('#btnNew2').onclick = newProject;

  $('#plist').onclick = async e => {
    const del = e.target.closest('[data-del]');
    if (del) {
      e.stopPropagation();
      if (!confirm('删除整个项目？')) return;
      await api('/api/projects/' + del.dataset.del, { method: 'DELETE' });
      if (S.pid === del.dataset.del) { S.pid = null; S.shots = []; showEmpty(true); }
      return loadProjects();
    }
    const it = e.target.closest('.pitem'); if (it) selectProject(it.dataset.id);
  };

  $('#tabs').onclick = e => { const b = e.target.closest('button'); if (b && !b.disabled) switchTab(b.dataset.tab); };
  $('#pname').onchange = async e => {
    if (!S.pid) return;
    await jpost('/api/projects/' + S.pid, { name: e.target.value });
    const p = S.projects.find(x => x.id === S.pid); if (p) p.name = e.target.value;
    renderProjects();
  };

  $('#btnBreak').onclick = doBreak;
  $('#btnOneClick').onclick = doOneClick;

  $('#btnAutorun').onclick = async () => {
    if (!S.pid) return toast('先新建项目', true);
    if (!$('#script').value.trim()) return toast('剧本是空的', true);
    switchTab('render'); setLog('全自动启动…');
    try {
      const d = await jpost('/api/projects/' + S.pid + '/autorun', {
        script: $('#script').value, profile: $('#profile').value, cast: $('#cast').value,
        model: $('#model').value, provider: $('#provider').value,
        height: +$('#height').value, fps: +$('#rfps').value, crf: +$('#crf').value,
        burn_subtitles: $('#burnSub').checked, font: $('#font').value,
        bgm_path: S.bgmPath || null, bgm_volume: +$('#bgmVol').value
      });
      followJob(d.job_id, async r => {
        await refreshProject();
        if (r?.out) setPlayer(r.out, null);
        const lines = (r.stages || []).map(s => `${s.stage.padEnd(10)} ${s.ok ? 'OK ' : 'FAIL'} ${s.ms}ms  ${s.note}`);
        if (r.degraded?.length) lines.push('降级：' + r.degraded.map(x => `${x.stage}→${x.mode}`).join('，'));
        lines.push('', r.passed ? '✓ 可交付：成片' : '△ 只是草稿，看上面卡在哪');
        $('#log').textContent = lines.join('\n');
      });
    } catch (e) { toast(e.message, true); }
  };
  $('#script').oninput = paintStats;
  $('#btnSample').onclick = () => {
    $('#script').value = `【内景 老式茶馆 清晨】
木门被推开，风把门帘掀起一角。
林晚走进来，风衣下摆还带着外面的雨气。
林晚：你还是来了。
陈默没有回答，只是把一只粗陶茶杯推到她面前。
陈默：茶凉了。
林晚盯着那杯茶，很久没有说话。
【外景 老巷 日】
两人一前一后走出茶馆，巷子里积着雨水。
林晚：那年你也是这样，一句话不说就走。
陈默停下脚步，回头看她。
陈默：我说了，你也不会留下。`;
    paintStats();
  };
  $('#btnClear').onclick = () => { $('#script').value = ''; paintStats(); };

  $('#btnAddShot').onclick = async () => {
    if (!S.pid) return toast('先新建项目', true);
    await jpost('/api/projects/' + S.pid + '/shots', {});
    await refreshShots();
  };
  $('#btnCompileAll').onclick = async () => {
    try {
      const d = await jpost('/api/projects/' + S.pid + '/compile', { model: $('#model').value, force: true, cast: $('#cast').value });
      S.shots = d.shots; renderBoard(); toast('提示词已重编译');
    } catch (e) { toast(e.message, true); }
  };
  $('#btnBatchSize').onclick = async () => {
    if (!S.shots.length) return toast('没有分镜', true);
    const v = prompt('全部镜头改成哪个景别？\n' + SIZES.join(' / '), '中景');
    if (!v) return;
    if (!SIZES.includes(v.trim())) return toast('景别不在列表里', true);
    for (const s of S.shots) {
      await api('/api/shots/' + s.id, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ size: v.trim() }) });
    }
    await refreshShots(); toast('已批量修改');
  };
  $('#btnExportMd').onclick = async () => {
    const d = await api('/api/projects/' + S.pid + '/md');
    download((S.project?.name || 'storyboard') + '_分镜.md', d.text, 'text/markdown;charset=utf-8');
  };

  /* ---------- 受检写入 ---------- */
  $('#btnOps').onclick = () => {
    if (!S.shots.length) return toast('没有分镜', true);
    $('#opsModal').hidden = false;
    $('#opsMsg').textContent = '';
    const first = S.shots[2] || S.shots[0];
    $('#opsBody').value =
`[{"op":"set","i":0,"duration":4.5},
 {"op":"cue","id":"burst","word":"三年","clip":"${first.id}"}]`;
  };
  $('#btnCloseOps').onclick = () => { $('#opsModal').hidden = true; };
  $('#opsModal').onclick = e => { if (e.target.id === 'opsModal') $('#opsModal').hidden = true; };

  $('#btnOpsHelp').onclick = () => {
    const table = S.shots.map((s, i) =>
      `${i + 1}. ${s.id}  ${s.size}/${s.camera}/${s.move}  ${s.duration}s  ${(s.dialogue || s.action || '').slice(0, 16)}`
    ).join('\n');
    $('#opsOut').textContent = table;
  };

  $('#btnRunOps').onclick = async () => {
    const why = $('#opsWhy').value.trim();
    let ops;
    try {
      ops = JSON.parse($('#opsBody').value);
    } catch (e) { return toast('JSON 语法错：' + e.message, true); }
    if (!Array.isArray(ops)) ops = [ops];
    const btn = $('#btnRunOps');
    btn.disabled = true;
    try {
      const d = await jpost(`/api/projects/${S.pid}/edit`, { ops, why });
      S.shots = d.shots;
      renderBoard(); renderCues(); paintStats();
      $('#opsOut').textContent =
        `rev ${d.rev}\n` + d.diff.map(x => '· ' + x).join('\n') +
        `\n\nwarnings ${d.warnings} · errors ${d.errors}`;
      $('#opsMsg').textContent = `已写入 rev ${d.rev}`;
      toast(`已写入 ${d.diff.length} 处`);
    } catch (e) {
      $('#opsOut').textContent = '拒绝写入：\n' + e.message;
      $('#opsMsg').textContent = '闸门拦下';
      toast(e.message, true);
    }
    btn.disabled = false;
  };

  $('#btnUndo').onclick = async () => {
    if (!S.pid) return;
    if (!confirm('撤回最近一次写入？')) return;
    try {
      const d = await jpost(`/api/projects/${S.pid}/undo`, {});
      S.shots = d.shots;
      renderBoard(); renderCues(); paintStats();
      toast(`已撤回「${d.undone}」`);
    } catch (e) { toast(e.message, true); }
  };

  $('#btnPurity').onclick = async () => {
    if (!S.shots.length) return toast('没有分镜', true);
    switchTab('render'); setLog('确定性校验中…');
    try {
      const d = await jpost(`/api/projects/${S.pid}/purity`, {});
      followJob(d.job_id, r => toast(r.ok ? `一致（${r.checked} 镜抽检）` : `${r.unstable} 镜不稳定`, !r.ok));
    } catch (e) { toast(e.message, true); }
  };

  /* ---------- 体检 / 自动打磨 ---------- */
  $('#btnCheck').onclick = async () => {
    if (!S.shots.length) return toast('没有分镜', true);
    try {
      const [card, rep] = await Promise.all([
        api(`/api/projects/${S.pid}/score`),
        api(`/api/projects/${S.pid}/lint?model=${encodeURIComponent($('#model').value)}`)
      ]);
      paintCheck(card, rep);
    } catch (e) { toast(e.message, true); }
  };

  $('#btnPolish').onclick = async () => {
    if (!S.shots.length) return toast('没有分镜', true);
    const btn = $('#btnPolish');
    btn.disabled = true; btn.innerHTML = '<span class="spin"></span> 打磨中';
    switchTab('render'); setLog('自动打磨中…');
    try {
      const d = await jpost(`/api/projects/${S.pid}/autopolish`, {
        model: $('#model').value, rounds: 6, target: 78, apply: true
      });
      followJob(d.job_id, async r => {
        await refreshProject();
        toast(`打磨完成 ${r.start_total} → ${r.final_total}`);
        if (S.tab === 'board') switchTab('board');
        const card = await api(`/api/projects/${S.pid}/score`);
        const rep = await api(`/api/projects/${S.pid}/lint?model=${encodeURIComponent($('#model').value)}`);
        paintCheck(card, rep);
      });
    } catch (e) { toast(e.message, true); }
    btn.disabled = false; btn.textContent = '⚡ 自动打磨';
  };

  $('#btnRegenPrompt').onclick = async () => {
    try {
      const d = await jpost('/api/projects/' + S.pid + '/compile', { model: $('#pmModel').value, force: true, cast: $('#cast').value });
      S.shots = d.shots; renderPrompts(); toast('已重生成');
    } catch (e) { toast(e.message, true); }
  };
  $('#btnCopyAll').onclick = () => copy(S.shots.map((s, i) =>
    `# 镜${String(i + 1).padStart(2, '0')}  ${s.size} ${s.move} ${s.duration}s\n${s.prompt || ''}`).join('\n\n'));
  $('#btnExportJson').onclick = () => download((S.project?.name || 'prompts') + '.json',
    JSON.stringify({ project: S.project, shots: S.shots }, null, 2), 'application/json');

  $('#btnUploadAsset').onclick = () => $('#assetPicker').click();
  $('#assetPicker').onchange = async e => {
    const fs = [...e.target.files]; e.target.value = '';
    for (const f of fs) await uploadOne(f);
    await refreshProject(); toast(`上传 ${fs.length} 个`);
  };

  $('#btnTts').onclick = doTts;
  $('#btnGenerate').onclick = doGenerate;
  $('#btnRender').onclick = doRender;
  $('#btnCancel').onclick = async () => {
    if (!S.curJob) return toast('没有在跑的任务', true);
    await jpost('/api/projects/' + S.pid + '/cancel', { job_id: S.curJob });
    toast('已请求停止');
  };

  $('#crf').oninput = e => $('#crfVal').textContent = e.target.value;
  $('#bgmVol').oninput = e => $('#volVal').textContent = e.target.value;
  $('#cfgRate').oninput = e => $('#rateVal').textContent = e.target.value;

  $('#btnBgm').onclick = () => {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'audio/*';
    inp.onchange = async () => {
      const a = await uploadOne(inp.files[0]);
      if (a) { S.bgmPath = a.path; $('#bgmName').textContent = a.name; }
    };
    inp.click();
  };

  $('#btnCopyLog').onclick = () => copy($('#log').textContent);

  $('#btnSrt').onclick = async () => { const d = await api('/api/projects/' + S.pid + '/srt'); download('subtitle.srt', d.text); };
  $('#btnAss').onclick = async () => { const d = await api('/api/projects/' + S.pid + '/ass'); download('subtitle.ass', d.text); };
  $('#btnTxt').onclick = async () => { const d = await api('/api/projects/' + S.pid + '/txt'); download('script.txt', d.text); };
  $('#btnCopyCmd').onclick = () => S.lastCmd ? copy(S.lastCmd) : toast('先合成一次', true);

  $('#licbox').onclick = async () => { await refreshLicense(); $('#licModal').hidden = false; };
  $('#btnCloseLic').onclick = () => { $('#licModal').hidden = true; };
  $('#licModal').onclick = e => { if (e.target.id === 'licModal') $('#licModal').hidden = true; };
  $('#licDevice').onclick = () => copy($('#licDevice').textContent);

  $('#btnLicRedeem').onclick = async () => {
    const t = $('#licToken').value.trim();
    if (!t) return toast('先粘令牌', true);
    try {
      const d = await jpost(`/api/projects/${S.pid}/license-redeem`, { token: t });
      $('#licMsg').textContent = d.eligible ? `已激活 · 剩余 ${d.days_left} 天` : (d.reason || '未通过');
      toast(d.eligible ? '授权已激活' : '令牌未被接受', !d.eligible);
      refreshLicense(); paintStats();
    } catch (e) { $('#licMsg').textContent = e.message; toast(e.message, true); }
  };

  $('#btnLicPolicy').onclick = async () => {
    const t = $('#licToken').value.trim();
    if (!t) return toast('先粘策略令牌', true);
    try {
      const d = await jpost(`/api/projects/${S.pid}/license-install-policy`, { token: t });
      $('#licMsg').textContent = `策略已装 · 门=${d.gate ? '开' : '关'}`;
      refreshLicense();
    } catch (e) { $('#licMsg').textContent = e.message; toast(e.message, true); }
  };

  $('#btnLicRevoke').onclick = async () => {
    if (!confirm('撤销本机授权？')) return;
    await jpost(`/api/projects/${S.pid}/license-revoke`, {});
    $('#licMsg').textContent = '已撤销本机';
    refreshLicense();
  };

  $('#btnSettings').onclick = () => { $('#modal').hidden = false; };
  $('#btnCloseModal').onclick = () => { $('#modal').hidden = true; };
  $('#modal').onclick = e => { if (e.target.id === 'modal') $('#modal').hidden = true; };
  $('#btnSaveCfg').onclick = saveCfg;
  $('#btnTestCfg').onclick = async () => {
    const d = await jpost('/api/config/test', { provider: $('#cfgProvider').value });
    $('#cfgMsg').textContent = d.msg;
    toast(d.msg, !d.ok);
  };

  $('#mediaPicker').onchange = async e => {
    const f = e.target.files[0]; const id = S.pendingShot;
    e.target.value = '';
    if (!f || !id) return;
    await uploadAndBind(f, id);
    S.pendingShot = null;
  };
}

boot();