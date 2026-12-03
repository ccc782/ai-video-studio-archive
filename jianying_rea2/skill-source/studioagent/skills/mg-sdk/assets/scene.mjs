export const config = {width:1280, height:720};

export function render({ctx, time, width, height, params}) {
  const clamp = value => Math.max(0, Math.min(1, value));
  ctx.fillStyle = '#111827'; ctx.fillRect(0, 0, width, height);
  const progress = 1 - (1 - clamp(time / 1.2)) ** 3;
  const x = width * (0.15 + progress * 0.35);
  const y = height * 0.4 - Math.sin(clamp(time / 1.2) * Math.PI) * height * 0.14;
  ctx.fillStyle = params.accent;
  ctx.beginPath(); ctx.arc(x, y, height * 0.12, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = clamp((time - 0.6) / 0.6);
  ctx.fillStyle = '#f9fafb'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `600 ${Math.round(height * 0.075)}px sans-serif`;
  ctx.fillText(params.title, width / 2, height * 0.72);
}
