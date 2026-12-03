/* 错题攻坚 — 记录每道题的错误次数，生成高频错题攻坚清单。
   独立于原 app 的 wrongIds，不改动判定逻辑。 */
(function () {
  'use strict';
  var KEY = '{{SECRET_q87he3fd}}';
  // { "1:273": {n: 3, last: timestamp, ok: 1}, ... }
  var W = {};
  try { W = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) {}
  function save() { try { localStorage.setItem(KEY, JSON.stringify(W)); } catch (e) {} }
  function key(sub, id) { return sub + ':' + id; }

  function currentId() {
    if (typeof curId !== 'function') return null;
    return curId();
  }
  function currentSub() { return (typeof S !== 'undefined' && S) ? S.sub : 1; }

  // 从原 app 的反馈中捕捉错误，统计次数
  var lastSig = '';
  function watchFeedback() {
    var fb = document.getElementById('qFeedback');
    if (!fb) { setTimeout(watchFeedback, 400); return; }
    var mo = new MutationObserver(function () {
      var cl = fb.className || '', txt = fb.textContent || '';
      if (cl.indexOf('no') < 0 || txt.indexOf('请选择') >= 0) return;
      var id = currentId(); if (id == null) return;
      var k = key(currentSub(), id);
      var sig = k + '_' + (document.getElementById('quizIndex') || {}).textContent;
      if (sig === lastSig) return;
      lastSig = sig;
      var e = W[k] || { n: 0, ok: 0 };
      e.n++; e.last = Date.now();
      W[k] = e; save();
      renderBadge();
    });
    mo.observe(fb, { attributes: true, attributeFilter: ['class'], childList: true, characterData: true, subtree: true });
  }
  // 答对后减少计数（不是删除，保留历史）
  var lastOk = '';
  function watchCorrect() {
    var fb = document.getElementById('qFeedback');
    if (!fb) { setTimeout(watchCorrect, 400); return; }
    var mo = new MutationObserver(function () {
      var cl = fb.className || '';
      if (cl.indexOf('ok') < 0) return;
      var id = currentId(); if (id == null) return;
      var k = key(currentSub(), id);
      var sig = k + '_' + (document.getElementById('quizIndex') || {}).textContent;
      if (sig === lastOk) return;
      lastOk = sig;
      if (W[k]) { W[k].ok = (W[k].ok || 0) + 1; save(); renderBadge(); }
    });
    mo.observe(fb, { attributes: true, attributeFilter: ['class'], childList: true, characterData: true, subtree: true });
  }

  function ranked() {
    return Object.keys(W).filter(function (k) { return (W[k].n || 0) > 0; })
      .sort(function (a, b) { return (W[b].n - W[b].ok) - (W[a].n - W[a].ok); });
  }
  function badge() {
    var r = ranked().filter(function (k) { return k.indexOf(currentSub() + ':') === 0; });
    return r.length;
  }
  function renderBadge() {
    var b = document.getElementById('wrongBadge');
    if (b) b.textContent = badge();
  }

  // 攻坚清单弹窗
  function openPanel() {
    var list = ranked().filter(function (k) { return k.indexOf(currentSub() + ':') === 0; }).slice(0, 100);
    var rows = list.map(function (k, i) {
      var id = Number(k.split(':')[1]);
      var q = (typeof QMAP === 'function') ? QMAP().get(id) : null;
      var e = W[k];
      var txt = q ? q.q : ('题目 #' + id);
      if (txt.length > 42) txt = txt.slice(0, 42) + '…';
      return '<div class="wr-row"><span class="wr-n">' + (i + 1) + '</span>' +
        '<span class="wr-q">' + esc(txt) + '</span>' +
        '<span class="wr-c">错 ' + e.n + ' 次</span></div>';
    }).join('');
    var panel = document.createElement('div'); panel.id = 'wrongPanel';
    panel.innerHTML = '<div class="wr-card"><div class="wr-head"><h3>🎯 攻坚清单</h3>' +
      '<button id="wrClose" type="button">✕</button></div>' +
      '<p class="wr-sub">按未攻克次数排序 · 当前科目 · 共 ' + list.length + ' 题</p>' +
      '<div class="wr-list">' + (rows || '<p class="wr-empty">还没有错题记录，去刷题吧。</p>') + '</div>' +
      '<button class="wr-start" id="wrStart" type="button">开始攻坚（' + Math.min(list.length, 30) + ' 题）</button></div>';
    document.body.appendChild(panel);
    document.getElementById('wrClose').onclick = function () { panel.remove(); };
    document.getElementById('wrStart').onclick = function () {
      if (!list.length) return;
      panel.remove();
      var ids = list.slice(0, 30).map(function (k) { return Number(k.split(':')[1]); });
      if (typeof S !== 'undefined' && typeof resetCounters === 'function' && typeof showScreen === 'function') {
        S.mode = 'hard'; S.topic = { kind: 'wrong-rank', value: 'all', label: '攻坚错题' };
        S.round = 1; resetCounters(); S.queue = ids; S.pos = 0;
        if (typeof save === 'function') save();
        if (typeof renderQuiz === 'function') renderQuiz();
        showScreen('quiz');
      }
    };
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function injectButton() {
    if (document.getElementById('wrongBtn')) return;
    var bar = document.querySelector('.topbar .tb-right') || document.querySelector('.topbar') || document.body;
    var b = document.createElement('button'); b.id = 'wrongBtn'; b.className = 'wrong-btn';
    b.innerHTML = '🎯 <span id="wrongBadge">' + badge() + '</span>';
    b.title = '错题攻坚';
    b.onclick = openPanel;
    bar.appendChild(b);
  }
  function boot() { injectButton(); watchFeedback(); watchCorrect(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
