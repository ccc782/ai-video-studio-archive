/* 驾考刷题 — 状态栏（正确率 / 错题数 / 30秒倒计时）
   只显示状态，无游戏化。新循环错满 10 题重置；专项等模式只统计。 */
(function () {
  'use strict';
  var KEY = 'tynqueevue_exam_game_v1';
  var LIMIT = 30, WINDOW = 100, MAXWRONG = 10;
  var G = { answered: 0, recent: [] };
  try { var s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s) G = Object.assign(G, s); } catch (e) {}
  function save() { try { localStorage.setItem(KEY, JSON.stringify(G)); } catch (e) {} }

  var timer = null, left = LIMIT, lastQ = '', locked = false, inExam = false;
  function isExam() { return inExam || (typeof S !== 'undefined' && S && S.mode === 'exam'); }
  function isLoop() { return !isExam() && (typeof S === 'undefined' || !S || S.mode === 'random'); }
  function wrongCount() { return G.recent.filter(function (x) { return !x; }).length; }
  function accuracy() { return G.recent.length ? Math.round(G.recent.filter(Boolean).length / G.recent.length * 100) : 100; }

  function hud() {
    if (document.getElementById('gameHud')) return;
    var d = document.createElement('div'); d.id = 'gameHud';
    d.innerHTML =
      '<div class="gh-cell gh-rate-cell"><span class="gh-label">正确率</span><span class="gh-rate" id="ghRate">100%</span>' +
      '<span class="gh-sep">·</span><span class="gh-label">错题</span><span class="gh-wrong" id="ghWrong">0/10</span></div>' +
      '<div class="gh-cell gh-time-cell"><span class="gh-time" id="ghTime">⏱ 30s</span>' +
      '<span class="gh-bar" id="ghBar"><i id="ghBarFill"></i></span></div>' +
      '<div class="gh-cell gh-last" id="ghLast"></div>';
    var pw = document.querySelector('.progress-wrap');
    if (pw && pw.parentNode) pw.parentNode.insertBefore(d, pw.nextSibling);
    else document.body.appendChild(d);
  }
  function upd() {
    var wc = wrongCount(), acc = accuracy();
    var r = document.getElementById('ghRate'), w = document.getElementById('ghWrong');
    if (r) { r.textContent = acc + '%'; r.classList.toggle('danger', acc < 90); }
    if (w) { w.textContent = String(wc); w.classList.toggle('danger', wc >= 8); }
    var last = document.getElementById('ghLast');
    if (last) last.textContent = isExam() ? '模拟考试' : (isLoop() ? '循环刷题' : '专项练习');
    var h = document.getElementById('gameHud'); if (h) h.classList.toggle('exam-mode', isExam());
    updTime();
  }
  function updTime() {
    var t = document.getElementById('ghTime'), b = document.getElementById('ghBar'), f = document.getElementById('ghBarFill');
    if (t) { t.textContent = isExam() ? '⏱ 考试计时' : '⏱ ' + left + 's'; t.classList.toggle('danger', !isExam() && left <= 10); }
    if (b) b.classList.toggle('danger', !isExam() && left <= 10);
    if (f) f.style.width = (left / LIMIT * 100) + '%';
  }
  function stopTimer() { if (timer) { clearInterval(timer); timer = null; } }
  function startTimer() {
    stopTimer(); left = LIMIT; locked = false; updTime();
    if (isExam()) return;
    timer = setInterval(function () {
      var scr = document.querySelector('.screen.active');
      if (!scr || scr.id !== 'screen-quiz' || isExam()) { stopTimer(); return; }
      if (locked) return;
      left--; updTime();
      if (left <= 0) { stopTimer(); timeout(); }
    }, 1000);
  }
  function popup(t, ok) {
    var p = document.createElement('div'); p.className = 'gh-pop ' + (ok ? 'good' : 'bad');
    p.textContent = t; document.body.appendChild(p);
    setTimeout(function () { if (p.parentNode) p.remove(); }, 950);
  }
  function record(ok) {
    G.answered++; G.recent.push(ok);
    if (G.recent.length > WINDOW) G.recent.shift();
  }
  function onResult(ok) {
    locked = true; stopTimer();
    if (isExam() || document.getElementById('gameOver')) return;
    record(ok);
    if (ok) {
      popup('✓ 正确', true);
      setTimeout(function () { if (typeof next === 'function') next(); }, 800);
    } else {
      popup('✕ 答错 ' + wrongCount() + ' 题', false);
    }
    save(); upd();
  }
  function timeout() {
    if (locked || isExam() || document.getElementById('gameOver')) return;
    locked = true; record(false);
    popup('⏱ 超时', false);
    save(); upd();
    setTimeout(function () { if (typeof next === 'function') next(); }, 800);
  }

  var last = '';
  function watch() {
    var fb = document.getElementById('qFeedback');
    if (!fb) { setTimeout(watch, 400); return; }
    var mo = new MutationObserver(function () {
      if (isExam()) return;
      var cl = fb.className || '', txt = fb.textContent || '';
      var idx = document.getElementById('quizIndex');
      var sig = (idx ? idx.textContent : '') + '_' + txt;
      if (cl.indexOf('on') < 0 || sig === last) return;
      if (cl.indexOf('ok') >= 0) { last = sig; onResult(true); }
      else if (cl.indexOf('no') >= 0 && txt.indexOf('请选择') < 0) { last = sig; onResult(false); }
    });
    mo.observe(fb, { attributes: true, attributeFilter: ['class'], childList: true, characterData: true, subtree: true });
  }
  function watchQuestion() {
    var idx = document.getElementById('quizIndex');
    if (!idx) { setTimeout(watchQuestion, 400); return; }
    var mo = new MutationObserver(function () {
      var v = idx.textContent || '';
      if (v && v !== lastQ) { lastQ = v; inExam = v.indexOf('考试') >= 0 || v.indexOf(':') >= 0; startTimer(); upd(); }
    });
    mo.observe(idx, { childList: true, characterData: true, subtree: true });
  }
  function boot() { hud(); upd(); watch(); watchQuestion(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
