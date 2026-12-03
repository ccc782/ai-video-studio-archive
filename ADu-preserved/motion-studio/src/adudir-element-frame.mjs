// @ts-check
/** ADuDir: selectors are data, never executable code; require one exact element instance. */
export function elementFrameTarget(/** @type {unknown} */ value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('无效的元素缩略图目标');
  const item = /** @type {{at?:unknown;n?:unknown}} */(value);
  if (Object.keys(value).some(key => key !== 'at' && key !== 'n') || typeof item.at !== 'string' || !item.at.trim() || item.at.length > 4096 || /[\x00-\x1f]/.test(item.at)
    || item.n !== undefined && (typeof item.n !== 'number' || !Number.isSafeInteger(item.n) || item.n < 1 || item.n > 100000)) throw new Error('无效的元素缩略图目标');
  return { at: item.at, ...(typeof item.n === 'number' ? { n: item.n } : {}) };
}

/** Runs in the already-seeked page. A viewport intersection is honest contextual artwork, not an invented isolated object.
 * @param {{at:string;n?:number}} target */
export function elementFrameRegion(target) {
  let nodes;
  try { nodes = document.querySelectorAll(target.at); } catch { return null; }
  if (target.n === undefined && nodes.length !== 1) return null;
  const element = nodes[(target.n ?? 1) - 1];
  if (!element || element === document.body || element === document.documentElement || ['SCRIPT','STYLE','LINK','META'].includes(element.tagName.toUpperCase())) return null;
  for (let node = element; node; node = node.parentElement) {
    const style = getComputedStyle(node);
    if (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse' || Number(style.opacity) === 0) return null;
  }
  const r = element.getBoundingClientRect(), x = Math.max(0, r.left), y = Math.max(0, r.top);
  const width = Math.min(innerWidth, r.right) - x, height = Math.min(innerHeight, r.bottom) - y;
  if (![x,y,width,height].every(Number.isFinite) || width < 1 || height < 1) return null;
  return { x, y, width, height };
}
