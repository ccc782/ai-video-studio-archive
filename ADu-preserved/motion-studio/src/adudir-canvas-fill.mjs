// ADuDir: a picture's canvas background (画布背景): what shows on the stage around a video or still that does not fill
// it — the picture itself, filling the stage and blurred (`blur 0.5`, its strength), or a colour (`color #101820`).
// Each track has a canvas of its own under its clips (timeline.mjs), drawn from the pictures of its filled clips on
// screen, each as faint as its clip is now and added together, so a crossfade between two filled clips crossfades their
// backgrounds too; preview and export draw it alike. Pure but for paintFill, which draws on a canvas.
export const FILL_ATTR = 'data-adudir-fill';
export const FILL_STRENGTH = Object.freeze({ min: 0.1, max: 1 });
/** The canvas is drawn at this share of the stage's size: it is blurred, so no more is seen. */
export const FILL_SCALE = 0.25;

/** A clip's background, `{kind:'blur', strength}` or `{kind:'color', color}`: null when it has none; an unreadable one throws. */
export function clipFill(clip) {
  const raw = clip?.attrs?.[FILL_ATTR];
  if (raw === undefined) return null;
  const blur = /^\s*blur\s+(\d+(?:\.\d+)?)\s*$/.exec(String(raw)), color = /^\s*color\s+(#[0-9a-f]{6})\s*$/i.exec(String(raw));
  if (blur && Number(blur[1]) >= FILL_STRENGTH.min && Number(blur[1]) <= FILL_STRENGTH.max) return { kind: 'blur', strength: Number(blur[1]) };
  if (color) return { kind: 'color', color: color[1].toLowerCase() };
  throw new Error(`画布背景需要 blur 和 ${FILL_STRENGTH.min}–${FILL_STRENGTH.max} 的强度，或 color 和 #rrggbb`);
}

/** The attribute's value for a background, or null for none. */
export const fillValue = fill => !fill ? null : fill.kind === 'blur' ? `blur ${Math.round(fill.strength * 100) / 100}` : `color ${fill.color.toLowerCase()}`;

/** How far a blur spreads (its standard deviation), in stage px: a share of the stage's short side. */
export const fillBlur = (strength, stage) => (0.01 + 0.06 * strength) * Math.min(stage.w, stage.h);

/**
 * The canvas's place around the stage: past each edge by three of the strongest blur's spread, where a blur fades
 * into what is past the picture, so the stage itself shows none of that.
 */
export function fillCanvasBox(stage) {
  const m = Math.ceil(3 * fillBlur(FILL_STRENGTH.max, stage));
  return { x: -m, y: -m, w: stage.w + 2 * m, h: stage.h + 2 * m, margin: m };
}

/** Where a picture `nw` × `nh` lands to cover a `w` × `h` box, centred (its overflow cut off). */
export function coverRect(nw, nh, w, h) {
  const k = nw > 0 && nh > 0 ? Math.max(w / nw, h / nh) : 1, cw = (nw > 0 ? nw : w) * k, ch = (nh > 0 ? nh : h) * k;
  return { x: (w - cw) / 2, y: (h - ch) / 2, w: cw, h: ch };
}

/**
 * Draw a track's backgrounds on its canvas (sized by fillCanvasBox × FILL_SCALE): each layer `{fill, source, nw, nh,
 * alpha, flip:[fx, fy]}` covering the canvas, its picture blurred or its colour, at its alpha, added to the ones before
 * (two clips crossfading sum to one). A picture not decoded yet adds nothing.
 */
export function paintFill(canvas, stage, layers) {
  const box = fillCanvasBox(stage), w = Math.max(1, Math.round(box.w * FILL_SCALE)), h = Math.max(1, Math.round(box.h * FILL_SCALE));
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.filter = 'none';
  ctx.clearRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'lighter';
  for (const layer of layers) {
    const alpha = Math.max(0, Math.min(1, layer.alpha ?? 1));
    if (alpha <= 0) continue;
    ctx.globalAlpha = alpha;
    if (layer.fill.kind === 'color') { ctx.filter = 'none'; ctx.fillStyle = layer.fill.color; ctx.fillRect(0, 0, w, h); continue; }
    const ready = layer.source && (layer.source.localName === 'video' ? layer.source.readyState >= 2 : layer.source.complete !== false);
    if (!ready) continue;
    const at = coverRect(layer.nw, layer.nh, w, h), [fx, fy] = layer.flip ?? [1, 1];
    ctx.filter = `blur(${(fillBlur(layer.fill.strength, stage) * FILL_SCALE).toFixed(2)}px)`;
    ctx.setTransform(fx, 0, 0, fy, fx < 0 ? w : 0, fy < 0 ? h : 0);
    try { ctx.drawImage(layer.source, at.x, at.y, at.w, at.h); } catch { /* a picture that will not draw adds nothing */ }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.filter = 'none';
}

/** Every problem of the film's backgrounds: an unreadable one, or one on a clip that is not a video or a still. */
export function canvasFillProblems(tracks, kindOf) {
  const problems = [];
  tracks.forEach((track, ti) => track.clips.forEach((clip, ci) => {
    if (clip.attrs?.[FILL_ATTR] === undefined) return;
    const where = `tracks[${ti}].clips[${ci}] (${clip.id}): `;
    try { clipFill(clip); } catch (error) { problems.push(where + error.message); return; }
    const kind = kindOf(clip);
    if (kind !== 'video' && kind !== 'still') problems.push(where + '画布背景只用于视频和图片');
  }));
  return problems;
}
