/* ═══════════════════════════════════════════════════════════
   驾考循环刷题 — 核心逻辑 v2
   科目一 + 科目四 双题库
   四大训练：顺序训练 / 随机训练 / 专项练习 / 难题攻克
   机制：
     · 顺序训练：按题库原顺序逐题过，可跳过已答对的
     · 随机训练：全库乱序，答错入错题库并排到本轮末尾重考，轮完进下一轮
     · 专项练习：按章节 / 题型 / 技巧类型 / 关键词筛选
     · 难题攻克：错题库 + 多选题 + 技巧为常识兜底的易错题
   ═══════════════════════════════════════════════════════════ */

const DB = window.BANK;
const LS = 'jxedt_loop_v3';

/* 多科目：BANK 可以是 {subjects:{1:...,4:...}} 或单库 */
const SUBJECTS = DB.subjects || { 1: DB };
function banksOf(sub) { return SUBJECTS[sub] || SUBJECTS[1]; }

let S = {
  sub: 1,                // 当前科目 1|4
  round: 1,
  queue: [],
  pos: 0,
  answered: {},          // 'sub:id' -> {ok, times, lastAt}
  wrongIds: [],          // 'sub:id'
  mode: 'random',        // random | sequence | topic | hard | exam
  topic: null,           // {kind, value, label}
  settings: { autoSkill: true, requeue: true, autoRound: true, comment: false, explain: true, skipOk: false },
  history: [],
  exam: null,
  roundDone: {},
  reqQueue: [],
  roundWrong: 0,
};

/* ── 当前题库 ── */
function QS() { return banksOf(S.sub).questions; }
function META() { return banksOf(S.sub).meta; }
function QMAP() {
  if (!QMAP['_c'] || QMAP['_s'] !== S.sub) {
    QMAP['_c'] = new Map(QS().map(q => [q.id, q]));
    QMAP['_s'] = S.sub;
  }
  return QMAP['_c'];
}
const key = id => S.sub + ':' + id;

/* ── 持久化 ── */
function save() {
  try {
    localStorage.setItem(LS, JSON.stringify({
      sub: S.sub, round: S.round, queue: S.queue, pos: S.pos, answered: S.answered,
      wrongIds: S.wrongIds, mode: S.mode, topic: S.topic, settings: S.settings,
      history: S.history, roundDone: S.roundDone, reqQueue: S.reqQueue,
    }));
  } catch (e) { console.warn('存档失败', e); }
}
function load() {
  try {
    const raw = localStorage.getItem(LS);
    if (!raw) return false;
    const d = JSON.parse(raw);
    Object.assign(S, {
      sub: d.sub || 1, round: d.round || 1, queue: d.queue || [], pos: d.pos || 0,
      answered: d.answered || {}, wrongIds: d.wrongIds || [],
      mode: d.mode || 'random', topic: d.topic || null,
      settings: Object.assign(S.settings, d.settings || {}),
      history: d.history || [], roundDone: d.roundDone || {},
      reqQueue: d.reqQueue || [],
    });
    return true;
  } catch { return false; }
}

/* ── 工具 ── */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
function shuffle(a) {
  const r = a.slice();
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}
function esc(s) {
  return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}
function wrongSet() { return new Set(S.wrongIds.filter(k => k.startsWith(S.sub + ':'))); }
function countOk() { return Object.values(S.answered).filter((a, i) => a.ok && Object.keys(S.answered)[i].startsWith(S.sub + ':')).length; }
function countNo() { return S.wrongIds.filter(k => k.startsWith(S.sub + ':')).length; }

/* ══════════ 队列构建 ══════════ */
function resetCounters() {
  S.roundWrong = 0; S.reqQueue = []; S.pos = 0; S.exam = null;
  S.roundDone = {};   // 新一轮清空回显标记
}

function startRandom(roundNo) {
  S.mode = 'random'; S.topic = null;
  S.round = roundNo || 1;
  resetCounters();
  // 错过的题优先（权重高），其余乱序
  const ws = wrongSet();
  const ids = QS().map(q => q.id);
  const err = shuffle(ids.filter(i => ws.has(key(i))));
  const fresh = shuffle(ids.filter(i => !ws.has(key(i))));
  S.queue = [...err, ...fresh];
  save(); renderQuiz(); showScreen('quiz');
}

function startSequence() {
  S.mode = 'sequence'; S.topic = null;
  S.round = 1;
  resetCounters();
  const ids = QS().map(q => q.id).sort((a, b) => a - b);
  S.queue = S.settings.skipOk
    ? ids.filter(i => { const a = S.answered[key(i)]; return !(a && a.ok); })
    : ids;
  if (!S.queue.length) { alert('本库所有题目都已答对，无需顺序训练。'); return; }
  save(); renderQuiz(); showScreen('quiz');
}

function startTopic(kind, value, label) {
  S.mode = 'topic';
  S.topic = { kind, value, label };
  S.round = 1;
  resetCounters();
  let list = QS();
  if (kind === 'chapter') list = list.filter(q => String(q.ch) === String(value));
  else if (kind === 'type') list = list.filter(q => q.t === Number(value));
  else if (kind === 'skill') list = list.filter(q => (q.skt || '') === value);
  else if (kind === 'kw') {
    const kw = String(value).trim();
    list = list.filter(q => q.q.includes(kw) || (q.sk || '').includes(kw) || (q.ex || '').includes(kw));
  }
  if (!list.length) { alert('没有符合条件的题目。'); return; }
  S.queue = shuffle(list.map(q => q.id));
  save(); renderQuiz(); showScreen('quiz');
}

function startHard() {
  S.mode = 'hard'; S.topic = { kind: 'hard', value: 'all', label: '难题攻克' };
  S.round = 1;
  resetCounters();
  const ws = wrongSet();
  const ids = QS().map(q => q.id);
  // 难题 = 错过的 + 多选题 + 技巧靠常识兜底/无技巧的 + 带图的
  const hard = ids.filter(i => {
    const q = QMAP().get(i);
    if (ws.has(key(i))) return true;
    if (q.t === 3) return true;
    if (!q.sk || q.skt === '常识兜底') return true;
    return false;
  });
  if (!hard.length) { alert('暂未筛出难题，先做一轮随机训练吧。'); return; }
  S.queue = shuffle(hard);
  save(); renderQuiz(); showScreen('quiz');
}

function startWrong() {
  const ws = [...wrongSet()];
  if (!ws.length) { alert('错题库还是空的，先去刷题吧～'); return; }
  S.mode = 'hard'; S.topic = { kind: 'wrong', value: 'all', label: '错题专项' };
  S.round = 1;
  resetCounters();
  S.queue = shuffle(ws.map(k => Number(k.split(':')[1])));
  save(); renderQuiz(); showScreen('quiz');
}

let timerId = null;
function startExam() {
  const isK4 = S.sub === 4;
  const n = isK4 ? 50 : 100;
  const secs = isK4 ? 30 * 60 : 45 * 60;
  S.mode = 'exam'; S.topic = null;
  resetCounters();
  S.exam = { ids: shuffle(QS()).slice(0, n).map(q => q.id), answers: {}, startAt: Date.now(), left: secs, total: secs, pass: 90 };
  save(); renderQuiz(); showScreen('quiz');
  clearInterval(timerId);
  timerId = setInterval(() => {
    if (!S.exam) { clearInterval(timerId); return; }
    S.exam.left--;
    if (S.exam.left <= 0) { clearInterval(timerId); finishExam(); return; }
    const t = $('#quizIndex');
    if (t) t.textContent = fmt(S.exam.left) + ' · ' + (S.pos + 1) + '/' + S.exam.ids.length;
  }, 1000);
}
function fmt(s) {
  s = Math.max(0, s);
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
}

/* ══════════ 渲染 ══════════ */
function curId() {
  if (S.mode === 'exam') return S.exam ? S.exam.ids[S.pos] : null;
  return S.queue[S.pos];
}
function curQ() {
  const id = curId();
  return id == null ? null : QMAP().get(id);
}

function renderQuiz() {
  const pw = $('.progress-wrap');
  const id = curId();
  if (id == null) { pw.classList.remove('on'); return; }
  const q = QMAP().get(id);
  if (!q) return;
  const isExam = S.mode === 'exam';
  const total = isExam ? S.exam.ids.length : S.queue.length;

  pw.classList.add('on');
  const modeName = isExam ? '模拟考试'
    : S.mode === 'sequence' ? '顺序训练'
    : S.mode === 'topic' ? '专项练习'
    : S.mode === 'hard' ? (S.topic && S.topic.label) || '难题攻克'
    : '第 ' + S.round + ' 轮';
  $('#progressFill').style.width = (S.pos / total * 100) + '%';
  $('#progressText').innerHTML =
    `<span>${modeName} · ${S.sub === 4 ? '科目四' : '科目一'}</span>
     <span>${S.pos + 1} / ${total} · 对 ${countOk()} · 错 ${countNo()}</span>`;

  $('#roundTag').textContent = isExam ? '考试' : (S.sub === 4 ? '科四' : '科一') + ' · 第' + S.round + '轮';
  $('#quizType').textContent = q.t === 1 ? '判断题' : q.t === 3 ? '多选题' : '单选题';
  $('#quizIndex').textContent = isExam
    ? fmt(S.exam.left) + ' · ' + (S.pos + 1) + '/' + total
    : (S.pos + 1) + ' / ' + total;

  $('#qTagRound').textContent = modeName;
  const ch = (META().chapters || []).find(c => String(c.id) === String(q.ch));
  $('#qTagChapter').textContent = ch ? ch.name : (q.ch ? '第' + q.ch + '章' : '');
  $('#qTagType').textContent = q.t === 3 ? '多选题' : q.t === 1 ? '判断题' : '单选题';

  $('#qText').textContent = q.q;
  $('#qImg').innerHTML = q.img
    ? `<img src="${q.img}" decoding="async" onerror="this.onerror=null;this.src='/exam/images/_missing.png'">` : '';

  const keys = ['A', 'B', 'C', 'D'];
  $('#qOptions').innerHTML = q.o.map((txt, i) =>
    `<button class="opt" data-i="${i}"><span class="opt-key">${keys[i]}</span><span class="opt-txt">${esc(txt)}</span></button>`
  ).join('');
  $$('#qOptions .opt').forEach(b => b.addEventListener('click', () => pick(+b.dataset.i)));

  // 全部重置
  $('#qFeedback').className = 'feedback';
  $('#qFeedback').textContent = '';
  $$('.fix-note').forEach(el => el.remove());
  $('#qSkill').style.display = 'none';
  $('#qExplain').style.display = 'none';
  $('#qComment').style.display = 'none';
  $('#btnNext').disabled = true;
  $('#btnNext').textContent = (S.pos + 1 >= total) ? (isExam ? '交卷' : '完成本轮') : '下一题';
  window.__sel = null; window.__selId = null;

  // 考试：回显已选
  if (isExam && S.exam.answers[id] != null) {
    const picked = S.exam.answers[id];
    $$('#qOptions .opt').forEach((b, i) => {
      b.classList.add('locked');
      if (picked.includes(i)) b.classList.add('correct');
    });
    $('#btnNext').disabled = false;
  }
  // 练习模式：本轮已答过的题回显
  if (!isExam && S.roundDone[id + '_' + S.sub + '_' + S.mode + '_' + S.round]) {
    revealOnly(q, id);
    $('#btnNext').disabled = false;
  }
}

function pick(i) {
  const id = curId();
  const q = QMAP().get(id);
  const isExam = S.mode === 'exam';
  const multi = q.t === 3;

  if (isExam) {
    let sel = S.exam.answers[id] || [];
    sel = multi
      ? (sel.includes(i) ? sel.filter(x => x !== i) : [...sel, i])
      : [i];
    S.exam.answers[id] = sel;
    $$('#qOptions .opt').forEach((b, k) => b.classList.toggle('correct', sel.includes(k)));
    $('#btnNext').disabled = sel.length === 0;
    save();
    return;
  }

  if (multi) {
    let sel = (window.__sel && window.__selId === id) ? window.__sel : [];
    sel = sel.includes(i) ? sel.filter(x => x !== i) : [...sel, i];
    window.__sel = sel; window.__selId = id;
    $$('#qOptions .opt').forEach((b, k) => b.classList.toggle('correct', sel.includes(k)));
    $('#btnNext').disabled = true;
    if (sel.length === q.a.length) setTimeout(() => judge(id, sel), 180);
    return;
  }
  judge(id, [i]);
}

function judge(id, picked) {
  const q = QMAP().get(id);
  const sorted = [...picked].sort((a, b) => a - b);
  const right = [...q.a].sort((a, b) => a - b);
  const ok = sorted.length === right.length && sorted.every((v, k) => v === right[k]);
  const k = key(id);

  const prev = S.answered[k] || { times: 0 };
  S.answered[k] = { ok, times: prev.times + 1, lastAt: Date.now() };
  if (!S.roundDone) S.roundDone = {};
  S.roundDone[id + '_' + S.sub + '_' + S.mode + '_' + S.round] = true;

  if (ok) {
    S.wrongIds = S.wrongIds.filter(x => x !== k);
  } else {
    S.roundWrong = (S.roundWrong || 0) + 1;
    if (!S.wrongIds.includes(k)) S.wrongIds.unshift(k);
    if (S.settings.requeue) {
      if (!S.reqQueue) S.reqQueue = [];
      if (!S.reqQueue.includes(id)) S.reqQueue.push(id);
    }
  }

  $$('#qOptions .opt').forEach((b, i) => {
    b.classList.add('locked');
    if (right.includes(i)) b.classList.add('correct');
    else if (picked.includes(i)) b.classList.add('wrong');
    else b.classList.add('dim');
  });

  const fb = $('#qFeedback');
  fb.className = 'feedback on ' + (ok ? 'ok' : 'no');
  fb.textContent = ok ? '✅ 回答正确' : '❌ 回答错误，正确答案：' + right.map(x => 'ABCD'[x]).join('');

  // 技巧：每道题都给
  if (S.settings.autoSkill && q.sk) {
    $('#qSkillText').textContent = q.sk;
    $('#qSkill').style.display = 'block';
  }
  if (S.settings.explain && q.ex) {
    $('#qExplainText').textContent = q.ex;
    $('#qExplain').style.display = 'block';
  }
  if (S.settings.comment && q.cm && q.cm.length) {
    $('#qCommentText').innerHTML = q.cm.map(c =>
      `<div class="cm-item"><span class="cm-user">${esc(c.u || '匿名')}</span>${esc(c.c)}</div>`).join('');
    $('#qComment').style.display = 'block';
  }
  if (q.fix) {
    const d = document.createElement('div');
    d.className = 'feedback on fix-note';
    d.style.cssText = 'color:var(--amber);font-weight:400;font-size:12.5px;margin-top:8px';
    d.textContent = '⚖️ 已按现行法律修正：' + (q.fix['依据'] || '');
    fb.after(d);
  }

  $('#btnNext').disabled = false;
  // 模拟考试：答对自动进入下一题；答错停留，方便查看
  if (S.mode === 'exam' && ok) {
    setTimeout(function () { if (typeof next === 'function') next(); }, 700);
  }
  save();
  updateProgress();
}

function revealOnly(q, id) {
  const right = [...q.a].sort((a, b) => a - b);
  $$('#qOptions .opt').forEach((b, i) => {
    b.classList.add('locked');
    if (right.includes(i)) b.classList.add('correct');
    else b.classList.add('dim');
  });
  const a = S.answered[key(id)] || { ok: true, times: 1 };
  const fb = $('#qFeedback');
  fb.className = 'feedback on ' + (a.ok ? 'ok' : 'no');
  fb.textContent = a.ok
    ? `✅ 此题已答对（第 ${a.times} 次作答）`
    : '❌ 此题答错过，正确答案：' + right.map(x => 'ABCD'[x]).join('');
  if (q.sk) { $('#qSkillText').textContent = q.sk; $('#qSkill').style.display = 'block'; }
}

function updateProgress() {
  const total = S.mode === 'exam' ? S.exam.ids.length : S.queue.length;
  $('#progressFill').style.width = (S.pos / total * 100) + '%';
}

/* ══════════ 导航 ══════════ */
function next() {
  const id = curId();
  if (id == null) return;
  const answered = S.mode === 'exam' ? S.exam.answers[id] : S.roundDone[id + '_' + S.sub + '_' + S.mode + '_' + S.round];
  if (!answered) {
    const fb = $('#qFeedback');
    fb.className = 'feedback on no';
    fb.textContent = '请先选择一个答案';
    return;
  }
  if (S.mode === 'exam') {
    if (S.pos + 1 >= S.exam.ids.length) { finishExam(); return; }
    S.pos++; save(); renderQuiz(); return;
  }
  // 到队尾：把本轮错题追加，形成循环重考
  if (S.pos + 1 >= S.queue.length) {
    if (S.reqQueue && S.reqQueue.length && S.settings.requeue) {
      const add = S.reqQueue.filter(x => !S.queue.slice(S.pos + 1).includes(x));
      S.reqQueue = [];
      if (add.length) {
        S.queue.push(...add);
        S.pos++;
        save(); renderQuiz();
        return;
      }
    }
    finishRound(); return;
  }
  S.pos++;
  save(); renderQuiz();
}
function prev() {
  if (S.pos > 0) { S.pos--; save(); renderQuiz(); }
}

function finishRound() {
  clearInterval(timerId);
  const total = S.queue.length;
  const wrong = S.roundWrong || 0;
  S.history.push({ sub: S.sub, mode: S.mode, round: S.round, total, wrong, at: Date.now() });

  if (S.mode !== 'random') {
    const label = S.mode === 'sequence' ? '顺序训练' : S.mode === 'topic' ? '专项练习' : (S.topic && S.topic.label) || '难题攻克';
    alert(`${label}完成！\n共 ${total} 题，答错 ${wrong} 题。\n错题库当前 ${countNo()} 题。`);
    S.mode = 'random';
    goHome(); return;
  }

  $('#mrTitle').textContent = `第 ${S.round} 轮完成！`;
  const rate = total ? Math.round((total - wrong) / Math.max(total, 1) * 100) : 0;
  const poolSize = QS().length;
  $('#mrStats').innerHTML = `
    <div class="mr-row"><span>本轮题量</span><b>${total}</b></div>
    <div class="mr-row"><span>本轮答错</span><b style="color:var(--red)">${wrong}</b></div>
    <div class="mr-row"><span>本轮正确率</span><b style="color:${rate >= 90 ? 'var(--green)' : 'var(--amber)'}">${rate}%</b></div>
    <div class="mr-row"><span>错题库累计</span><b style="color:var(--amber)">${countNo()}</b></div>
    <div class="mr-row"><span>本库掌握</span><b>${countOk()} / ${poolSize}</b></div>`;
  $('#modalRound').classList.add('on');
  save();
}
$('#mrNext').onclick = () => {
  $('#modalRound').classList.remove('on');
  startRandom(S.round + 1);
};
$('#mrWrong').onclick = () => {
  $('#modalRound').classList.remove('on');
  startWrong();
};

function finishExam() {
  clearInterval(timerId);
  const ids = S.exam.ids;
  let ok = 0;
  ids.forEach(id => {
    const q = QMAP().get(id);
    const sel = (S.exam.answers[id] || []).slice().sort((a, b) => a - b);
    const right = [...q.a].sort((a, b) => a - b);
    const good = sel.length === right.length && sel.every((v, k) => v === right[k]);
    if (good) ok++;
    else {
      const k = key(id);
      if (!S.wrongIds.includes(k)) S.wrongIds.unshift(k);
    }
  });
  const total = ids.length;
  const score = Math.round(ok / total * 100);
  const passLine = 90;
  const pass = score >= passLine;
  $('#mrTitle').textContent = pass ? '🎉 考试通过' : '😢 考试未通过';
  $('#mrStats').innerHTML = `
    <div class="mr-row"><span>得分</span><b style="color:${pass ? 'var(--green)' : 'var(--red)'};font-size:24px">${score}</b></div>
    <div class="mr-row"><span>答对 / 总题</span><b>${ok} / ${total}</b></div>
    <div class="mr-row"><span>及格线</span><b>${passLine} 分</b></div>
    <div class="mr-row"><span>用时</span><b>${fmt(S.exam.total - S.exam.left)}</b></div>`;
  $('#mrNext').textContent = '再考一次';
  $('#mrNext').onclick = () => { $('#modalRound').classList.remove('on'); startExam(); };
  $('#mrWrong').textContent = '练错题';
  $('#mrWrong').onclick = () => { $('#modalRound').classList.remove('on'); startWrong(); };
  S.mode = 'random'; S.exam = null;
  $('#modalRound').classList.add('on');
  save();
}

/* ══════════ 首页 ══════════ */
function goHome() {
  clearInterval(timerId);
  $('.progress-wrap').classList.remove('on');
  renderHome();
  showScreen('home');
}

function renderHome() {
  const total = QS().length;
  const ok = countOk(), no = countNo();
  $('#homeStats').innerHTML = `
    <div class="stat-card"><div class="sc-num green">${ok}</div><div class="sc-lbl">已掌握</div></div>
    <div class="stat-card"><div class="sc-num red">${no}</div><div class="sc-lbl">错题库</div></div>
    <div class="stat-card"><div class="sc-num blue">${Math.max(0, total - ok - no)}</div><div class="sc-lbl">未做</div></div>
    <div class="stat-card"><div class="sc-num amber">${S.round}</div><div class="sc-lbl">当前轮次</div></div>`;

  const hasQueue = S.queue.length && S.pos < S.queue.length;
  $('#continueDesc').textContent = hasQueue
    ? `${S.mode === 'random' ? '第 ' + S.round + ' 轮' : '上次训练'} · 第 ${S.pos + 1}/${S.queue.length} 题`
    : '暂无可继续的进度';

  const sub = S.sub;
  const ws = countNo();
  $('#hardDesc').textContent = ws
    ? `错题库 ${ws} 题 + 多选题 + 无技巧题`
    : '错题库为空，可练多选题与易错题';
  $('#examDesc').textContent = sub === 4
    ? '科目四 50 题 / 30 分钟 / 90 分及格'
    : '科目一 100 题 / 45 分钟 / 90 分及格';

  $('#n1').textContent = (SUBJECTS[1] ? SUBJECTS[1].questions.length : '—');
  $('#n4').textContent = (SUBJECTS[4] ? SUBJECTS[4].questions.length : '—');

  $$('#subjectTabs .subj').forEach(b => b.classList.toggle('active', Number(b.dataset.sub) === S.sub));
}

/* ══════════ 专项练习 ══════════ */
let topicTab = 'chapter';
function renderTopic(kind) {
  topicTab = kind || topicTab;
  $$('#topicTabs .tab').forEach(t => t.classList.toggle('active', t.dataset.topic === topicTab));
  const body = $('#topicBody');
  const list = QS();

  if (topicTab === 'chapter') {
    const map = {};
    list.forEach(q => { map[q.ch] = (map[q.ch] || 0) + 1; });
    const chs = (META().chapters || []).filter(c => map[String(c.id)]);
    body.innerHTML = `<div class="topic-grid">${chs.map(c => `
      <div class="topic-item" data-kind="chapter" data-val="${c.id}">
        <div class="ti-name">${esc(c.name)}${c.core ? '<span class="ti-badge">核心</span>' : ''}</div>
        <div class="ti-num">${map[String(c.id)]} 题</div>
      </div>`).join('')}</div>`;
  } else if (topicTab === 'type') {
    const types = [
      { n: 1, name: '判断题' }, { n: 2, name: '单选题' }, { n: 3, name: '多选题' },
    ].map(t => ({ ...t, c: list.filter(q => q.t === t.n).length }));
    body.innerHTML = `<div class="topic-grid">${types.map(t => `
      <div class="topic-item" data-kind="type" data-val="${t.n}">
        <div class="ti-name">${t.name}</div><div class="ti-num">${t.c} 题</div>
      </div>`).join('')}</div>`;
  } else if (topicTab === 'skill') {
    const map = {};
    list.forEach(q => { const k = q.skt || '无'; map[k] = (map[k] || 0) + 1; });
    body.innerHTML = `<div class="topic-grid">${Object.entries(map).sort((a, b) => b[1] - a[1]).map(([k, v]) => `
      <div class="topic-item" data-kind="skill" data-val="${esc(k)}">
        <div class="ti-name">${esc(k)}</div><div class="ti-num">${v} 题</div>
      </div>`).join('')}</div>`;
  } else {
    body.innerHTML = `
      <div class="kw-box">
        <input class="kw-input" id="kwInput" placeholder="输入关键词，如：记分、酒驾、校车、停车">
        <button class="kw-btn" id="kwGo">搜索</button>
      </div>
      <div class="topic-grid" id="kwHot"></div>`;
    const hot = ['记分', '饮酒', '逃逸', '伪造', '校车', '超速', '停车', '灯光', 'ABS', '爆胎', '急救', '限速'];
    $('#kwHot').innerHTML = hot.map(h => `
      <div class="topic-item" data-kind="kw" data-val="${h}">
        <div class="ti-name">${h}</div>
        <div class="ti-num">${QS().filter(q => q.q.includes(h)).length} 题</div>
      </div>`).join('');
    $('#kwGo').onclick = () => {
      const v = $('#kwInput').value.trim();
      if (v) startTopic('kw', v, '关键词：' + v);
    };
    $('#kwInput').onkeydown = e => { if (e.key === 'Enter') $('#kwGo').click(); };
  }

  $$('#topicBody .topic-item').forEach(el => {
    el.onclick = () => {
      const kind = el.dataset.kind, val = el.dataset.val;
      const label = el.querySelector('.ti-name').textContent.trim();
      startTopic(kind, val, label);
    };
  });
}

/* ══════════ 统计 ══════════ */
function renderStats() {
  const total = QS().length;
  const ok = countOk(), no = countNo(), undone = Math.max(0, total - ok - no);
  const pct = total ? Math.round(ok / total * 100) : 0;
  const deg = pct * 3.6;
  const rows = S.history.filter(h => h.sub === S.sub).slice(-10).reverse().map(h => {
    const mn = h.mode === 'random' ? `第 ${h.round} 轮` : h.mode === 'sequence' ? '顺序训练' : h.mode === 'topic' ? '专项练习' : h.mode === 'hard' ? '难题攻克' : '考试';
    return `<div class="sd-row"><span>${mn}</span><span class="sd-val">${h.total} 题 · 错 ${h.wrong}</span></div>`;
  }).join('') || '<div class="empty" style="padding:16px">还没有完成过训练</div>';

  $('#statsDetail').innerHTML = `
    <div class="sd-card">
      <div class="sd-title">${S.sub === 4 ? '科目四' : '科目一'} 掌握总览</div>
      <div class="donut-wrap">
        <div class="donut" style="background:conic-gradient(var(--green) 0 ${deg}deg, var(--bg3) ${deg}deg 360deg)">
          <div class="donut-inner"><div class="donut-num">${pct}%</div><div class="donut-lbl">掌握率</div></div>
        </div>
        <div class="legend">
          <div class="lg-row"><i class="lg-dot" style="background:var(--green)"></i>已掌握<span class="lg-num">${ok}</span></div>
          <div class="lg-row"><i class="lg-dot" style="background:var(--red)"></i>在错题库<span class="lg-num">${no}</span></div>
          <div class="lg-row"><i class="lg-dot" style="background:var(--bg3)"></i>未做<span class="lg-num">${undone}</span></div>
        </div>
      </div>
    </div>
    <div class="sd-card">
      <div class="sd-title">题库概况</div>
      <div class="sd-row"><span>本库题量</span><span class="sd-val">${total}</span></div>
      <div class="sd-row"><span>错题库剩余</span><span class="sd-val" style="color:var(--red)">${no}</span></div>
      <div class="sd-row"><span>当前轮次</span><span class="sd-val">第 ${S.round} 轮</span></div>
      <div class="sd-row"><span>累计作答</span><span class="sd-val">${Object.entries(S.answered).filter(([k]) => k.startsWith(S.sub + ':')).reduce((a, [, v]) => a + v.times, 0)} 次</span></div>
    </div>
    <div class="sd-card">
      <div class="sd-title">最近训练</div>${rows}
    </div>
    <div class="sd-card">
      <div class="sd-title">法律依据</div>
      <div class="sd-val" style="font-size:12.5px;color:var(--txt2);line-height:1.8">${esc(META().lawVersion || '')}</div>
      ${(META().legalFixes || []).length ? `<div style="margin-top:9px;font-size:12px;color:var(--amber)">已按现行法律修正 ${META().legalFixes.length} 道错题</div>` : ''}
    </div>`;
}

/* ══════════ 口诀表 ══════════ */
function renderTable(tab) {
  const M = META();
  let html = '';
  if (tab === 'score') {
    const groups = {};
    (M.scoreTable || []).forEach(r => (groups[r['分值']] = groups[r['分值']] || []).push(r));
    [12, 9, 6, 3, 1].forEach(s => {
      const list = groups[s];
      if (!list) return;
      html += `<div class="sd-card" style="margin-bottom:10px">
        <div class="sd-title"><span class="tb-mnem badge-${s}">${s} 分</span> 共 ${list.length} 项</div>`;
      list.forEach(r => {
        html += `<div class="tb-item" style="margin-bottom:7px">
          <div class="tb-key">${esc(r['违法'])}</div>
          <span class="tb-mnem">${esc(r['口诀'])}</span></div>`;
      });
      html += '</div>';
    });
  } else if (tab === 'penalty') {
    (M.penaltyTable || []).forEach(r => {
      html += `<div class="tb-item"><div class="tb-key">${esc(r['情形'])}</div>
        <div class="tb-val">${esc(r['处罚'])}</div>
        <span class="tb-mnem">${esc(r['口诀'])}</span></div>`;
    });
  } else if (tab === 'revoke') {
    html += `<div class="tb-item" style="background:rgba(245,158,11,.1);border-color:rgba(245,158,11,.3)">
      <div class="tb-key">总口诀</div>
      <div class="tb-val" style="font-size:17px;font-weight:700;color:var(--amber);letter-spacing:1px">${esc(M.mnemonic || '')}</div></div>`;
    (M.revokeTable || []).forEach(r => {
      html += `<div class="tb-item"><div class="tb-key">${esc(r['代码'])}</div><div class="tb-val">${esc(r['含义'])}</div></div>`;
    });
  } else if (tab === 'vis') {
    (M.visibility || []).forEach(r => {
      html += `<div class="tb-item"><div class="tb-key">${esc(r['条件'])}</div>
        <div class="tb-val">${esc(r['措施'])}</div><span class="tb-mnem">${esc(r['口诀'])}</span></div>`;
    });
  } else {
    Object.entries(M.limits || {}).forEach(([k, v]) => {
      html += `<div class="tb-item"><div class="tb-key">${esc(k)}</div>
        <div class="tb-val" style="font-size:16px;color:var(--txt);font-weight:600">${esc(v)}</div></div>`;
    });
  }
  $('#tableView').innerHTML = html;
}

/* ══════════ 屏幕 ══════════ */
function showScreen(name) {
  $$('.screen').forEach(s => s.classList.remove('active'));
  $('#screen-' + name).classList.add('active');
  window.scrollTo(0, 0);
}

/* ══════════ 事件 ══════════ */
$$('#subjectTabs .subj').forEach(b => {
  b.onclick = () => {
    const sub = Number(b.dataset.sub);
    if (sub === S.sub) return;
    if (!SUBJECTS[sub]) { alert('该科目题库尚未载入'); return; }
    S.sub = sub;
    QMAP['_c'] = null;
    // 切科目：清空当前队列，重新开始
    S.queue = []; S.pos = 0;
    renderHome(); save();
  };
});

$$('.mode-card').forEach(el => {
  el.onclick = () => {
    const m = el.dataset.mode;
    if (m === 'continue') {
      if (!S.queue.length || S.pos >= S.queue.length) { alert('没有可继续的进度，请选择一种训练模式开始。'); return; }
      renderQuiz(); showScreen('quiz');
    } else if (m === 'sequence') {
      if (!confirm('顺序训练：按题库原顺序逐题过一遍。开始？')) return;
      startSequence();
    } else if (m === 'random') {
      if (S.mode === 'random' && S.queue.length && S.pos < S.queue.length) {
        if (!confirm(`第 ${S.round} 轮还有 ${S.queue.length - S.pos} 题未做完，重新开始吗？`)) return;
      }
      startRandom(1);
    } else if (m === 'topic') {
      renderTopic('chapter'); showScreen('topic');
    } else if (m === 'hard') {
      startHard();
    } else if (m === 'exam') {
      const n = S.sub === 4 ? 50 : 100;
      const mm = S.sub === 4 ? 30 : 45;
      if (!confirm(`开始模拟考试？${n} 题 · ${mm} 分钟 · 90 分及格`)) return;
      startExam();
    }
  };
});

$$('[data-back]').forEach(b => b.onclick = () => goHome());
$('#quizBack').onclick = () => {
  if (S.mode === 'exam') {
    if (!confirm('确定退出考试？本次成绩不保存。')) return;
    S.exam = null; clearInterval(timerId);
  }
  goHome();
};
$('#btnNext').onclick = next;
$('#btnPrev').onclick = prev;

$('#btnStats').onclick = () => { renderStats(); showScreen('stats'); };
$('#btnTable').onclick = () => { renderTable('score'); showScreen('table'); };
$('#btnSetting').onclick = () => {
  $('#setAutoSkill').checked = S.settings.autoSkill;
  $('#setRequeue').checked = S.settings.requeue;
  $('#setAutoRound').checked = S.settings.autoRound;
  $('#setComment').checked = S.settings.comment;
  $('#setExplain').checked = S.settings.explain;
  $('#setSkipOk').checked = S.settings.skipOk;
  showScreen('setting');
};
[['setAutoSkill', 'autoSkill'], ['setRequeue', 'requeue'], ['setAutoRound', 'autoRound'],
 ['setComment', 'comment'], ['setExplain', 'explain'], ['setSkipOk', 'skipOk']].forEach(([id, k]) => {
  $('#' + id).onchange = e => { S.settings[k] = e.target.checked; save(); };
});

$('#btnReset').onclick = () => {
  if (!confirm('清空全部进度？错题库、轮次记录、答题记录都会删除，无法恢复。')) return;
  localStorage.removeItem(LS);
  location.reload();
};

$$('#tableTabs .tab').forEach(t => {
  t.onclick = () => {
    $$('#tableTabs .tab').forEach(x => x.classList.remove('active'));
    t.classList.add('active');
    renderTable(t.dataset.tab);
  };
});
$$('#topicTabs .tab').forEach(t => {
  t.onclick = () => renderTopic(t.dataset.topic);
});

document.addEventListener('keydown', e => {
  if (!$('#screen-quiz').classList.contains('active')) return;
  const map = { 'A': 0, 'B': 1, 'C': 2, 'D': 3, '1': 0, '2': 1, '3': 2, '4': 3 };
  const k = e.key.toUpperCase();
  if (k in map) {
    const b = $$('#qOptions .opt')[map[k]];
    if (b && !b.classList.contains('locked')) b.click();
  } else if (e.key === 'Enter' || e.key === 'ArrowRight') {
    if (!$('#btnNext').disabled) next();
  } else if (e.key === 'ArrowLeft') prev();
});

/* ══════════ 启动 ══════════ */
(function init() {
  load();
  if (!SUBJECTS[S.sub]) S.sub = 1;
  renderHome();
  showScreen('home');
  const subs = Object.keys(SUBJECTS).map(k => `科${k === '1' ? '一' : '四'} ${SUBJECTS[k].questions.length}题`);
  console.log('题库载入：', subs.join(' / '));
})();
