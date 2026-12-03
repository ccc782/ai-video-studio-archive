/* Minesweeper — vanilla JS, no dependencies.
   Board is a flat array; index = y * W + x. */
(function () {
  'use strict';

  var LEVELS = {
    easy:   { w: 9,  h: 9,  mines: 10, size: '34px' },
    medium: { w: 16, h: 16, mines: 40, size: '30px' },
    hard:   { w: 30, h: 16, mines: 99, size: '26px' }
  };

  var boardEl  = document.getElementById('board');
  var mineEl   = document.getElementById('mineCount');
  var timerEl  = document.getElementById('timer');
  var statusEl = document.getElementById('status');
  var faceEl   = document.getElementById('reset');
  var levelsEl = document.getElementById('levels');

  var W = 0, H = 0, MINES = 0;
  var cells = [];          // { mine, n, open, flag, el }
  var started = false, over = false, revealedCount = 0, flagCount = 0;
  var secs = 0, timerId = null;
  var level = 'easy';

  /* Icons are inline SVG so the board looks the same on every platform
     (emoji glyphs differ wildly between Windows, macOS and Android). */
  var ICON_FLAG =
    '<svg viewBox="0 0 24 24" width="68%" height="68%" aria-hidden="true">' +
      '<path d="M7 3v18" stroke="#e8ecff" stroke-width="2.4" stroke-linecap="round"/>' +
      '<path d="M7.6 4.2l9.4 3.6-9.4 3.6z" fill="#ff5b5b"/>' +
    '</svg>';

  var ICON_MINE =
    '<svg viewBox="0 0 24 24" width="74%" height="74%" aria-hidden="true">' +
      '<circle cx="12" cy="12" r="6" fill="#e8ecff"/>' +
      '<g stroke="#e8ecff" stroke-width="2" stroke-linecap="round">' +
        '<path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3"/>' +
        '<path d="M5.2 5.2l2.1 2.1M16.7 16.7l2.1 2.1M18.8 5.2l-2.1 2.1M7.3 16.7l-2.1 2.1"/>' +
      '</g>' +
    '</svg>';

  var ICON_CROSS =
    '<svg viewBox="0 0 24 24" width="62%" height="62%" aria-hidden="true">' +
      '<g stroke="#ff5b5b" stroke-width="2.6" stroke-linecap="round">' +
        '<path d="M6 6l12 12M18 6L6 18"/>' +
      '</g>' +
    '</svg>';
  function idx(x, y) { return y * W + x; }

  function neighbors(i) {
    var x = i % W, y = (i - x) / W, out = [];
    for (var dy = -1; dy <= 1; dy++) {
      for (var dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        var nx = x + dx, ny = y + dy;
        if (nx >= 0 && nx < W && ny >= 0 && ny < H) out.push(idx(nx, ny));
      }
    }
    return out;
  }

  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function stopTimer() {
    if (timerId !== null) { clearInterval(timerId); timerId = null; }
  }

  function startTimer() {
    stopTimer();
    timerId = setInterval(function () {
      if (secs < 999) { secs++; timerEl.textContent = String(secs).padStart(3, '0'); }
    }, 1000);
  }

  function setStatus(text, cls) {
    statusEl.textContent = text || '';
    statusEl.className = 'ms-status' + (cls ? ' ' + cls : '');
  }

  function newGame(lv) {
    level = lv || level;
    var cfg = LEVELS[level];
    W = cfg.w; H = cfg.h; MINES = cfg.mines;

    stopTimer();
    started = false; over = false; revealedCount = 0; flagCount = 0; secs = 0;
    cells = [];
    mineEl.textContent = String(MINES);
    timerEl.textContent = '000';
    faceEl.textContent = '🙂';
    setStatus('');

    boardEl.dataset.level = level;
    boardEl.style.gridTemplateColumns = 'repeat(' + W + ', var(--sz))';
    boardEl.textContent = '';

    var frag = document.createDocumentFragment();
    for (var i = 0; i < W * H; i++) {
      var el = document.createElement('div');
      el.className = 'ms-cell';
      el.dataset.i = String(i);
      el.setAttribute('role', 'gridcell');
      cells.push({ mine: false, n: 0, open: false, flag: false, el: el });
      frag.appendChild(el);
    }
    boardEl.appendChild(frag);

    Array.prototype.forEach.call(levelsEl.children, function (b) {
      b.setAttribute('aria-pressed', b.dataset.level === level ? 'true' : 'false');
    });
  }

  // First click is always safe: mines avoid the clicked cell and its neighbours.
  function placeMines(safe) {
    var forbidden = new Set(neighbors(safe));
    forbidden.add(safe);
    var pool = [];
    for (var i = 0; i < W * H; i++) if (!forbidden.has(i)) pool.push(i);
    shuffle(pool);
    for (var k = 0; k < MINES && k < pool.length; k++) cells[pool[k]].mine = true;

    for (var j = 0; j < cells.length; j++) {
      if (cells[j].mine) continue;
      var count = 0;
      var ns = neighbors(j);
      for (var m = 0; m < ns.length; m++) if (cells[ns[m]].mine) count++;
      cells[j].n = count;
    }
  }

  function paintOpen(i) {
    var c = cells[i];
    c.open = true;
    c.el.classList.add('open');
    c.el.classList.remove('flag');
    if (c.n > 0) {
      c.el.textContent = String(c.n);
      c.el.dataset.n = String(c.n);
    } else {
      c.el.textContent = '';
    }
    revealedCount++;
  }

  function floodOpen(start) {
    var stack = [start];
    while (stack.length) {
      var i = stack.pop();
      var c = cells[i];
      if (c.open || c.flag) continue;
      paintOpen(i);
      if (c.n === 0) {
        var ns = neighbors(i);
        for (var k = 0; k < ns.length; k++) {
          var j = ns[k];
          if (!cells[j].open && !cells[j].flag) stack.push(j);
        }
      }
    }
  }

  function reveal(i) {
    if (over) return;
    var c = cells[i];
    if (c.open || c.flag) return;

    if (!started) { started = true; placeMines(i); startTimer(); }

    if (c.mine) { lose(i); return; }
    floodOpen(i);
    checkWin();
  }

  function toggleFlag(i) {
    if (over) return;
    var c = cells[i];
    if (c.open) return;
    if (!c.flag && flagCount >= MINES) return;   // never allow more flags than mines
    c.flag = !c.flag;
    c.el.classList.toggle('flag', c.flag);
    c.el.innerHTML = c.flag ? ICON_FLAG : '';
    flagCount += c.flag ? 1 : -1;
    mineEl.textContent = String(MINES - flagCount);
  }

  // Chord: open all unflagged neighbours of a satisfied number.
  function chord(i) {
    if (over) return;
    var c = cells[i];
    if (!c.open || c.n === 0) return;
    var ns = neighbors(i), flags = 0, k;
    for (k = 0; k < ns.length; k++) if (cells[ns[k]].flag) flags++;
    if (flags !== c.n) return;
    for (k = 0; k < ns.length; k++) {
      var j = ns[k];
      if (cells[j].flag || cells[j].open) continue;
      if (cells[j].mine) { lose(j); return; }
      floodOpen(j);
    }
    checkWin();
  }

  function lose(hit) {
    over = true;
    stopTimer();
    faceEl.textContent = '💥';
    for (var i = 0; i < cells.length; i++) {
      var c = cells[i];
      if (c.mine && !c.flag) { c.el.classList.add('open'); c.el.innerHTML = ICON_MINE; }
      if (!c.mine && c.flag) { c.el.innerHTML = ICON_CROSS; }
    }
    if (hit != null) cells[hit].el.classList.add('boom');
    setStatus('踩到雷了。点笑脸重来。', 'lose');
  }

  function checkWin() {
    if (over) return;
    if (revealedCount !== W * H - MINES) return;
    over = true;
    stopTimer();
    faceEl.textContent = '😎';
    for (var i = 0; i < cells.length; i++) {
      if (cells[i].mine && !cells[i].flag) {
        cells[i].flag = true;
        cells[i].el.classList.add('flag');
        cells[i].el.innerHTML = ICON_FLAG;
      }
    }
    mineEl.textContent = '0';
    setStatus('清完了，用时 ' + secs + ' 秒。', 'win');
  }

  /* ---------- input ---------- */
  var pressTimer = null, longPressed = false, pressIdx = -1;

  boardEl.addEventListener('click', function (e) {
    var el = e.target.closest('.ms-cell');
    if (!el) return;
    if (longPressed) { longPressed = false; return; }   // long-press already flagged
    reveal(Number(el.dataset.i));
  });

  boardEl.addEventListener('contextmenu', function (e) {
    var el = e.target.closest('.ms-cell');
    if (!el) return;
    e.preventDefault();
    toggleFlag(Number(el.dataset.i));
  });

  boardEl.addEventListener('dblclick', function (e) {
    var el = e.target.closest('.ms-cell');
    if (!el) return;
    chord(Number(el.dataset.i));
  });

  boardEl.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'mouse') return;
    var el = e.target.closest('.ms-cell');
    if (!el) return;
    longPressed = false;
    pressIdx = Number(el.dataset.i);
    pressTimer = setTimeout(function () {
      longPressed = true;
      toggleFlag(pressIdx);
      if (navigator.vibrate) navigator.vibrate(15);
    }, 400);
  });

  function clearPress() {
    if (pressTimer !== null) { clearTimeout(pressTimer); pressTimer = null; }
  }
  boardEl.addEventListener('pointerup', clearPress);
  boardEl.addEventListener('pointercancel', function () { clearPress(); longPressed = false; });
  boardEl.addEventListener('pointerleave', clearPress);

  faceEl.addEventListener('click', function () { newGame(level); });

  levelsEl.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-level]');
    if (!b) return;
    newGame(b.dataset.level);
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'r' || e.key === 'R') newGame(level);
  });

  newGame('easy');
})();