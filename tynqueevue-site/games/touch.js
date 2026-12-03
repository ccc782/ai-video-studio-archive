/* 通用触摸手势 → 方向键。仅对缺少触摸支持的键盘游戏使用。 */
(function () {
  if (!("ontouchstart" in window)) return;

  var MAP = {
    up:    { key: "ArrowUp",    keyCode: 38 },
    down:  { key: "ArrowDown",  keyCode: 40 },
    left:  { key: "ArrowLeft",  keyCode: 37 },
    right: { key: "ArrowRight", keyCode: 39 }
  };

  function fire(dir) {
    var m = MAP[dir];
    var e = new KeyboardEvent("keydown", { key: m.key, bubbles: true, cancelable: true });
    try {
      Object.defineProperty(e, "keyCode", { get: function () { return m.keyCode; } });
    } catch (err) {}
    document.dispatchEvent(e);
  }

  var sx = 0, sy = 0, active = false;

  document.addEventListener("touchstart", function (e) {
    if (e.touches.length !== 1) return;
    sx = e.touches[0].clientX;
    sy = e.touches[0].clientY;
    active = true;
  }, { passive: true });

  document.addEventListener("touchend", function (e) {
    if (!active) return;
    active = false;
    var t = e.changedTouches[0];
    var dx = t.clientX - sx, dy = t.clientY - sy;
    var ax = Math.abs(dx), ay = Math.abs(dy);
    if (Math.max(ax, ay) < 22) { fire("up"); return; }
    if (ax > ay) fire(dx > 0 ? "right" : "left");
    else fire(dy > 0 ? "down" : "up");
  }, { passive: true });

  document.addEventListener("DOMContentLoaded", function () {
    document.body.style.touchAction = "none";
  });
})();