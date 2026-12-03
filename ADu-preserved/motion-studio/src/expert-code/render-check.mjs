/**
 * ADuDir 专家代码模式（C11 code/1）：渲染检查与看帧。
 *
 * 和浏览器无关：调用方给一个 driver（评测台用 Playwright：playwright-driver.mjs；桌面端用应用自己的沙箱预览视图），
 * driver 只需要三件事：
 *   seek(t)                       把页面画到第 t 秒（按页面协议：renderAt / renderFrame / seek / film.frame），等图片和字体就绪；
 *   capture({ format, scale, quality }) → Buffer   整个画面的截图；
 *   probe()                        页面里所有看得见的文字框（DOM 页面）以及页面报错、缺失素材的累计。
 *
 * 检查只回文字，不回图片：空帧、单帧闪烁、同一时刻画两次不一致、文字出画、文字互相压住、页面报错、素材缺失。
 * 看帧（frames）才回低清 JPEG，由客户端按 C11 第 5 节作为帧消息交给模型。
 */
import { inflateSync } from 'node:zlib';

/** 检查用的缩小比例：1920 宽 → 480，够看空帧和闪烁，解码也快。 */
const CHECK_SCALE = 0.25;
const FRAME_EDGE = 640;
/** 对照（修改前 / 现在）每次最多 3 个时间点，用更大的图看清细节（下巴被裁、字被截）；Aripu 11-08 建议 ≥960。 */
export const COMPARE_FRAME_EDGE = 960;
const FRAME_MAX_BYTES = 118 * 1024;

/** 最小 PNG 解码：8 位、非隔行的 RGB / RGBA（Chromium 截图就是这两种）。返回每像素 4 字节 RGBA。 */
export function decodePng(/** @type {Buffer} */ png) {
  if (png.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG');
  let off = 8, width = 0, height = 0, type = 0, depth = 0, interlace = 0;
  /** @type {Buffer[]} */
  const idat = [];
  while (off < png.length) {
    const len = png.readUInt32BE(off), kind = png.toString('ascii', off + 4, off + 8), data = png.subarray(off + 8, off + 8 + len);
    if (kind === 'IHDR') { width = data.readUInt32BE(0); height = data.readUInt32BE(4); depth = data[8]; type = data[9]; interlace = data[12]; }
    else if (kind === 'IDAT') idat.push(data);
    else if (kind === 'IEND') break;
    off += 12 + len;
  }
  if (depth !== 8 || interlace || (type !== 2 && type !== 6)) throw new Error(`unsupported PNG (type ${type}, depth ${depth})`);
  const bpp = type === 6 ? 4 : 3, stride = width * bpp, raw = inflateSync(Buffer.concat(idat));
  const out = Buffer.alloc(width * height * 4), prev = Buffer.alloc(stride), line = Buffer.alloc(stride);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)], src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? line[x - bpp] : 0, b = prev[x], c = x >= bpp ? prev[x - bpp] : 0;
      let v = src[x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      line[x] = v & 255;
    }
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4, i = x * bpp;
      out[o] = line[i]; out[o + 1] = line[i + 1]; out[o + 2] = line[i + 2]; out[o + 3] = bpp === 4 ? line[i + 3] : 255;
    }
    line.copy(prev);
  }
  return { width, height, data: out };
}

/** 亮度均值与标准差（0–255）。 */
export function lumaStats(/** @type {{data: Buffer}} */ img) {
  let sum = 0, sq = 0, n = 0;
  for (let i = 0; i < img.data.length; i += 12) { // 每 3 个像素取 1 个（奇数步长，避开条纹周期）
    const l = 0.2126 * img.data[i] + 0.7152 * img.data[i + 1] + 0.0722 * img.data[i + 2];
    sum += l; sq += l * l; n++;
  }
  const mean = sum / n;
  return { mean, std: Math.sqrt(Math.max(0, sq / n - mean * mean)) };
}

/** 两张同尺寸图的平均绝对差（0–255）。 */
export function meanDiff(/** @type {{data: Buffer, width: number, height: number}} */ a, /** @type {{data: Buffer, width: number, height: number}} */ b) {
  if (a.width !== b.width || a.height !== b.height) return 255;
  let sum = 0, n = 0;
  for (let i = 0; i < a.data.length; i += 12) { sum += Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]); n += 3; }
  return sum / n;
}

/**
 * 画面四周一圈（短边的 2%）里「不是背景」的像素占比：和这一圈的亮度中位数差 28 以上的算内容。
 * 修改后比修改前明显变多，说明有东西贴到边上或出了画（canvas 页面拿不到文字框，只能这样看）。
 */
export function edgeBusy(/** @type {{data: Buffer, width: number, height: number}} */ img) {
  const { width: w, height: h, data } = img, band = Math.max(2, Math.round(Math.min(w, h) * 0.02));
  /** @type {number[]} */
  const lum = [];
  const at = (/** @type {number} */ x, /** @type {number} */ y) => { const o = (y * w + x) * 4; lum.push(0.2126 * data[o] + 0.7152 * data[o + 1] + 0.0722 * data[o + 2]); };
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (x < band || x >= w - band || y < band || y >= h - band) at(x, y);
  if (!lum.length) return 0;
  const median = [...lum].sort((a, b) => a - b)[lum.length >> 1];
  return lum.filter((l) => Math.abs(l - median) > 28).length / lum.length;
}

/**
 * 四周一圈里，修改前后亮度变化超过 40 的像素占比；以及整幅画面里明显变了的像素占比（判断是不是整屏转场）。
 * 某一边几乎整条都变了（≥85% 的长度）当作边框 / 装饰条（例如通栏的竖色条），不算贴边：被裁的内容只碰到边的一段。
 */
export function edgeChange(/** @type {{data: Buffer, width: number, height: number}} */ a, /** @type {{data: Buffer, width: number, height: number}} */ b) {
  if (a.width !== b.width || a.height !== b.height) return { edge: 1, whole: 1 };
  const { width: w, height: h } = a, band = Math.max(2, Math.round(Math.min(w, h) * 0.02));
  const lum = (/** @type {Buffer} */ d, /** @type {number} */ o) => 0.2126 * d[o] + 0.7152 * d[o + 1] + 0.0722 * d[o + 2];
  const moved = (/** @type {number} */ x, /** @type {number} */ y) => { const o = (y * w + x) * 4; return Math.abs(lum(b.data, o) - lum(a.data, o)) > 40; };
  let wn = 0, wc = 0;
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) { wn++; if (moved(x, y)) wc++; }
  // 每条边：沿边每个位置，这一圈厚度里有没有变的像素；变了的像素数
  /** @type {{cover: number, changed: number, total: number}[]} */
  const sides = [];
  const side = (/** @type {number} */ len, /** @type {(i:number, k:number) => [number, number]} */ at) => {
    let hit = 0, changed = 0, total = 0;
    for (let i = 0; i < len; i += 2) { let any = false; for (let k = 0; k < band; k++) { const [x, y] = at(i, k); total++; if (moved(x, y)) { changed++; any = true; } } if (any) hit++; }
    sides.push({ cover: hit / Math.ceil(len / 2), changed, total });
  };
  side(w, (i, k) => [i, k]); side(w, (i, k) => [i, h - 1 - k]); side(h, (i, k) => [k, i]); side(h, (i, k) => [w - 1 - k, i]);
  const kept = sides.filter((sd) => sd.cover < 0.85);
  const total = kept.reduce((n, sd) => n + sd.total, 0), changed = kept.reduce((n, sd) => n + sd.changed, 0);
  return { edge: total ? changed / total : 0, whole: wn ? wc / wn : 0 };
}

/** 一帧里的文字（DOM 文字框 + canvas 画的字，都带实际像素字号）和人物窗（DOM 取点，或 canvas 的视频绘制被后画内容盖住的比例）。 */
export function layoutFacts(/** @type {any} */ probe) {
  /** @type {{text:string, px:number, x:number, y:number, w:number, h:number, a:number}[]} */
  const texts = [];
  const seen = new Set();
  for (const b of [...(probe?.boxes ?? []), ...(probe?.draws ?? []).filter((/** @type {any} */ d) => d.kind === 'text')]) {
    if (!b.px || b.w < 1 || b.h < 1) continue;
    const key = `${b.text}|${Math.round(b.x / 4)}|${Math.round(b.y / 4)}`; // 描边 + 填充画两次只算一个
    if (seen.has(key)) continue;
    seen.add(key); texts.push({ text: b.text, px: b.px, x: b.x, y: b.y, w: b.w, h: b.h, a: b.a ?? b.alpha ?? 1 });
  }
  /** @type {{who:string, x:number, y:number, w:number, h:number, covered:number}[]} */
  const presenters = [...(probe?.presenters ?? [])];
  const draws = probe?.draws ?? [];
  for (const v of draws.filter((/** @type {any} */ d) => d.kind === 'video')) {
    let area = 0;
    for (const d of draws) if (d.n > v.n && d.kind !== 'video' && (d.kind === 'text' || (d.alpha ?? 1) > 0.8)) area += overlapArea(v, d);
    presenters.push({ who: 'canvas video', x: v.x, y: v.y, w: v.w, h: v.h, covered: Math.min(1, area / Math.max(1, v.w * v.h)) });
  }
  return { texts, presenters };
}

const overlapArea = (/** @type {any} */ a, /** @type {any} */ b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/**
 * 修改前后同一时刻的布局对比，只报这次新出现的：
 * text_small（比模板自己最小的字还小一成以上）、text_offframe（字出画或被裁）、text_overlap（两段字互相压住）、covers_presenter（人物窗被盖住），
 * 以及修改前看得见、现在没了的（11-09，v6 两次改坏都是这样：章节标题被改成淡出、人物窗中途消失、名字标签被删）：
 * text_gone（字不见了或淡到看不清）、presenter_gone（人物窗不见了）。
 * @param {{texts:any[], presenters:any[]}} before @param {{texts:any[], presenters:any[]}} now
 * @param {{width:number, height:number}} view @param {number} minPx 修改前画面里模板自己最小的字（像素）
 */
export function layoutDelta(before, now, view, minPx) {
  /** @type {{kind:string, detail:string, texts?:string[]}[]} */
  const out = [];
  const off = (/** @type {any} */ b) => b.x < -3 || b.y < -3 || b.x + b.w > view.width + 3 || b.y + b.h > view.height + 3;
  const visible = (/** @type {any} */ b) => b.x + b.w > 0 && b.y + b.h > 0 && b.x < view.width && b.y < view.height;
  for (const b of now.texts.filter(visible)) {
    const was = before.texts.filter((a) => a.text === b.text);
    if (off(b) && !was.some(off)) out.push({ kind: 'text_offframe', detail: `「${b.text}」出了画面或被裁切（${Math.round(b.x)},${Math.round(b.y)} ${Math.round(b.w)}×${Math.round(b.h)}）`, texts: [b.text] });
    if (minPx > 0 && b.px < minPx * 0.9 && !was.some((a) => Math.abs(a.px - b.px) <= Math.max(1, a.px * 0.1)))
      out.push({ kind: 'text_small', detail: `「${b.text}」只有 ${Math.round(b.px)}px，比模板里原本最小的字（${Math.round(minPx)}px）还小` });
  }
  const vis = now.texts.filter(visible);
  for (let i = 0; i < vis.length; i++) for (let j = i + 1; j < vis.length; j++) {
    const a = vis[i], b = vis[j];
    // 同一段字、父子元素（外层文字包含内层）、逐字动画的单个字：都不算互相压住
    if (a.text === b.text || a.text.includes(b.text) || b.text.includes(a.text) || [...a.text].length <= 1 || [...b.text].length <= 1) continue;
    const o = overlapArea(a, b), small = Math.min(a.w * a.h, b.w * b.h);
    if (small < 1 || o / small < 0.3) continue;
    const pa = before.texts.filter((x) => x.text === a.text), pb = before.texts.filter((x) => x.text === b.text);
    if (pa.some((x) => pb.some((y) => overlapArea(x, y) / Math.max(1, Math.min(x.w * x.h, y.w * y.h)) >= 0.3))) continue;
    // 按位置也算「原来就叠着」：改了字（比如改名）但版式没动，修改前同一处已经有两段字的框这样交叠
    const here = { x: Math.max(a.x, b.x), y: Math.max(a.y, b.y), w: Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h: Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) };
    const bt = before.texts.filter(visible);
    if (bt.some((x, xi) => bt.some((y, yi) => yi > xi && overlapArea(x, y) > 0 && overlapArea({ x: Math.max(x.x, y.x), y: Math.max(x.y, y.y), w: Math.min(x.x + x.w, y.x + y.w) - Math.max(x.x, y.x), h: Math.min(x.y + x.h, y.y + y.h) - Math.max(x.y, y.y) }, here) > 0.5 * here.w * here.h))) continue;
    out.push({ kind: 'text_overlap', detail: `「${a.text}」和「${b.text}」压在一起`, texts: [a.text, b.text] });
    if (out.filter((x) => x.kind === 'text_overlap').length >= 3) break;
  }
  for (const p of now.presenters) {
    if (p.covered < 0.25) continue;
    const was = before.presenters.find((q) => q.who === p.who && overlapArea(q, p) > 0.5 * p.w * p.h) ?? before.presenters.find((q) => overlapArea(q, p) > 0.5 * p.w * p.h);
    if (was && p.covered - was.covered < 0.15) continue;
    out.push({ kind: 'covers_presenter', detail: `人物窗（${p.who}）有 ${Math.round(p.covered * 100)}% 被别的内容盖住${was ? `（修改前 ${Math.round(was.covered * 100)}%）` : ''}` });
  }
  // 修改前清楚可见、现在没了或淡了的字（单个字的逐字动画、改了字但原位置还有字的不算）
  const inFrame = (/** @type {any} */ b) => visible(b) && !off(b);
  /** 这段字现在不见了或淡了：返回说明，否则 null */
  const goneNote = (/** @type {any} */ b) => {
    if ((b.a ?? 1) < 0.6 || !inFrame(b) || [...b.text].length <= 1 || b.text.trim().length === 0) return null;
    const same = now.texts.filter((x) => x.text === b.text && visible(x));
    const best = same.reduce((m, x) => Math.max(m, x.a ?? 1), 0);
    if (same.length && best >= 0.35) return null;
    if (!same.length && now.texts.some((x) => (x.a ?? 1) >= 0.35 && overlapArea(x, b) > 0.5 * b.w * b.h)) return null; // 原位置换了字（改文案）
    if (before.texts.filter((x) => x.text === b.text).length > 1 && same.length) return null;
    return same.length ? `「${b.text}」修改前清楚可见，现在淡到 ${Math.round(best * 100)}% 看不清` : `「${b.text}」修改前在画面里，现在不见了`;
  };
  let gone = 0;
  for (const b of before.texts) {
    if (gone >= 3) break;
    const note = goneNote(b);
    if (!note) continue;
    // 嵌套的字（「AduNext」里的「Next」）：外层也一起不见了，只报外层
    if (before.texts.some((x) => x !== b && x.text !== b.text && x.text.includes(b.text) && overlapArea(x, b) > 0.5 * b.w * b.h && goneNote(x))) continue;
    gone++;
    out.push({ kind: 'text_gone', detail: note, texts: [b.text] });
  }
  // 修改前露着的人物窗，现在这一刻没了
  for (const q of before.presenters) {
    if (q.covered >= 0.5) continue;
    if (now.presenters.some((p) => overlapArea(p, q) > 0.3 * Math.min(p.w * p.h, q.w * q.h) || p.who === q.who)) continue;
    out.push({ kind: 'presenter_gone', detail: `修改前这一刻有人物窗（${q.who}），现在没有了` });
    break;
  }
  return out;
}

/**
 * 改动扫描（11-08）：专家只会看自己挑的几个时刻，问题常在没挑的时刻（动作开头还空着、砸下来最大那一下贴边）。
 * 在每个检查时刻前后 half 秒内按 step 取帧，和修改前同一时刻成对比较，只报这次新出现的：
 * blank_new（修改前有画面、现在几乎纯色）、edge_new（四周新多出内容：贴边或出画）。返回要看的时刻 look_at。
 * @param {any} now 现在的页面 @param {any} base 修改前的页面 @param {number[]} times
 * @param {{ fps?: number, half?: number, step?: number, cap?: number }} [opts]
 */
export async function motionSweep(now, base, times, opts = {}) {
  const fps = opts.fps ?? 60, half = opts.half ?? 0.75, step = opts.step ?? 0.125, cap = opts.cap ?? 40;
  const grid = new Set();
  for (const t of times) for (let d = -half; d <= half + 1e-9; d += step) { const x = Math.round((t + d) * fps) / fps; if (x >= 0) grid.add(Math.round(x * 1000) / 1000); }
  let list = [...grid].sort((a, b) => a - b);
  if (list.length > cap) { const every = list.length / cap; list = Array.from({ length: cap }, (_, i) => list[Math.floor(i * every)]); }
  const shot = async (/** @type {any} */ d, /** @type {number} */ t) => { await d.seek(t); return decodePng(await d.capture({ format: 'png', scale: CHECK_SCALE })); };
  /** @type {{t:number, kind:string, detail:string}[]} */
  const flagged = [];
  const probing = typeof now.probe === 'function' && typeof base.probe === 'function';
  /** @type {{t:number, before:any, now:any}[]} */
  const layouts = [];
  for (const t of list) {
    const [a, b] = [await shot(base, t), await shot(now, t)];
    if (probing) layouts.push({ t, before: layoutFacts(await base.probe()), now: layoutFacts(await now.probe()) }); // 页面停在 t（seek 之后）
    if (meanDiff(a, b) < 2) continue; // 这一刻没变，不用管
    const sa = lumaStats(a), sb = lumaStats(b);
    if (sb.std < 2 && sa.std >= 2) { flagged.push({ t, kind: 'blank_new', detail: `修改前这一刻有画面，现在几乎是纯色（亮度 ${Math.round(sb.mean)}）：动作开头还没出来，或者被盖住了` }); continue; }
    // 贴边 / 出画：四周一圈明显变了、而且变成了「有内容」（不是内容离开边缘）；整屏转场（大半画面都换了）不算
    const { edge, whole } = edgeChange(a, b), ea = edgeBusy(a), eb = edgeBusy(b);
    if (whole < 0.6 && edge > 0.04 && eb > ea + 0.03) flagged.push({ t, kind: 'edge_new', detail: `画面四周新多出内容（边缘有 ${Math.round(edge * 100)}% 变了）：可能贴边、出画或被裁切` });
  }
  // 布局：「字太小」以修改前所有采样帧里模板自己最小的字为准（模板本来就有的小标签不算问题）
  const pxs = layouts.flatMap((l) => l.before.texts.map((x) => x.px)).filter((px) => px >= 6);
  const minPx = pxs.length ? Math.min(...pxs) : (now.view?.height ?? 1080) * 0.018;
  const view = now.view ?? base.view ?? { width: 1920, height: 1080 };
  // 出画 / 压字：文字在平移（相邻采样里大小不变、位置在变）就是滑进滑出画面的正常运动，不报；
  // 停着不动被裁、或者大小在变（砸入、放大越过终点）才报
  const sliding = (/** @type {number} */ i, /** @type {string} */ text) => {
    const box = layouts[i].now.texts.find((x) => x.text === text);
    if (!box) return false;
    return [layouts[i - 1], layouts[i + 1]].some((n) => {
      const other = n?.now.texts.find((x) => x.text === text);
      return other && Math.abs(other.w - box.w) <= box.w * 0.03 + 1 && Math.abs(other.h - box.h) <= box.h * 0.03 + 1 && Math.hypot(other.x - box.x, other.y - box.y) > 6;
    });
  };
  layouts.forEach((l, i) => {
    for (const { texts, ...f } of layoutDelta(l.before, l.now, view, minPx)) {
      if ((f.kind === 'text_offframe' || f.kind === 'text_overlap') && (texts ?? []).some((text) => sliding(i, text))) continue;
      flagged.push({ t: l.t, ...f });
    }
  });
  flagged.sort((x, y) => x.t - y.t);
  // 相邻的同类问题只留第一个和最后一个，免得一段动作报一串
  const kept = flagged.filter((f, i) => !(i > 0 && i < flagged.length - 1 && flagged[i - 1].kind === f.kind && flagged[i + 1].kind === f.kind && flagged[i + 1].t - flagged[i - 1].t <= 2 * step + 1e-9));
  return { scanned: list.length, flagged: kept.slice(0, 10), look_at: [...new Set(kept.map((f) => f.t))].slice(0, 6) };
}

/** 文字框之间的问题：出画、互相压住。boxes 来自 driver.probe()（CSS 像素，画面左上角为原点）。 */
export function layoutIssues(/** @type {{text:string, x:number, y:number, w:number, h:number, who:string}[]} */ boxes, /** @type {{width:number, height:number}} */ view) {
  /** @type {{kind:string, detail:string}[]} */
  const issues = [];
  const say = (/** @type {string} */ s) => JSON.stringify(s.length > 18 ? `${s.slice(0, 18)}…` : s);
  for (const b of boxes) {
    const inside = b.x < view.width && b.y < view.height && b.x + b.w > 0 && b.y + b.h > 0;
    const out = Math.max(0, -b.x, -b.y, b.x + b.w - view.width, b.y + b.h - view.height);
    if (inside && out > 8) issues.push({ kind: 'offscreen', detail: `文字 ${say(b.text)}（${b.who}）有 ${Math.round(out)}px 出了画面` });
  }
  const list = boxes.filter((b) => b.w > 2 && b.h > 2).slice(0, 160);
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j];
    const ix = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), iy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    if (ix <= 0 || iy <= 0) continue;
    const small = Math.min(a.w * a.h, b.w * b.h), area = ix * iy;
    const contains = (p, q) => p.x <= q.x + 1 && p.y <= q.y + 1 && p.x + p.w >= q.x + q.w - 1 && p.y + p.h >= q.y + q.h - 1;
    if (area / small > 0.3 && !contains(a, b) && !contains(b, a)) {
      issues.push({ kind: 'text_overlap', detail: `文字 ${say(a.text)}（${a.who}）和 ${say(b.text)}（${b.who}）重叠 ${Math.round((area / small) * 100)}%` });
      if (issues.length > 12) return issues;
    }
  }
  return issues;
}

/**
 * 在若干时间点做检查，只回文字。
 * @param {{ seek(t:number):Promise<void>, capture(o:{format:'png'|'jpeg', scale:number, quality?:number}):Promise<Buffer>, probe():Promise<{boxes:any[], errors:string[], missing:string[], view:{width:number,height:number}, canvas:boolean}> }} driver
 * @param {number[]} times
 * @param {{ fps?: number, flicker?: boolean, determinism?: boolean }} [opts]
 */
export async function renderCheck(driver, times, opts = {}) {
  const fps = opts.fps ?? 60, step = 1 / fps;
  /** @type {{t:number, kind:string, detail:string}[]} */
  const issues = [];
  const shot = async (/** @type {number} */ t) => { await driver.seek(t); return decodePng(await driver.capture({ format: 'png', scale: CHECK_SCALE })); };
  let canvas = false, textBoxes = 0;
  const list = [...new Set(times.map((t) => Math.max(0, Math.round(t * fps) / fps)))].slice(0, 24);
  for (const t of list) {
    const img = await shot(t);
    const probe = await driver.probe();
    canvas ||= probe.canvas; textBoxes += probe.boxes.length;
    const { std, mean } = lumaStats(img);
    if (std < 2) issues.push({ t, kind: 'blank', detail: `画面几乎是纯色（亮度 ${Math.round(mean)}），可能没画出东西` });
    for (const i of layoutIssues(probe.boxes, probe.view)) issues.push({ t, ...i });
    if (opts.flicker !== false && t >= step) {
      const before = await shot(t - step), after = await shot(t + step);
      const a = meanDiff(before, img), b = meanDiff(img, after), skip = meanDiff(before, after);
      if (Math.min(a, b) > 14 && skip < 0.4 * Math.min(a, b)) issues.push({ t, kind: 'flicker', detail: `这一帧和前后帧都差很多（${a.toFixed(1)} / ${b.toFixed(1)}），前后两帧却相近，像是单帧闪烁或残影` });
    }
    if (opts.determinism !== false) {
      await shot(t + 0.77);
      const again = await shot(t);
      const d = meanDiff(img, again);
      if (d > 1.5) issues.push({ t, kind: 'nondeterministic', detail: `同一时刻画两次不一样（差 ${d.toFixed(1)}）：画面要只由时间 t 决定，不能依赖上一帧、CSS 动画、Date.now 或未设种子的随机数` });
    }
  }
  const final = await driver.probe();
  for (const e of final.errors.slice(0, 8)) issues.push({ t: -1, kind: 'pageerror', detail: e.slice(0, 240) });
  for (const m of final.missing.slice(0, 8)) issues.push({ t: -1, kind: 'missing_asset', detail: m.slice(0, 240) });
  return {
    ok: issues.length === 0,
    issues,
    stats: { times: list.length, text_boxes: textBoxes, layout_checks: canvas && !textBoxes ? 'canvas 页面：文字出画和重叠只能靠看帧' : 'dom' },
  };
}

/** 低清帧：长边不超过 640，JPEG。返回 [{t, jpeg: Buffer}]。 */
export async function captureFrames(/** @type {any} */ driver, /** @type {number[]} */ times, /** @type {{width:number,height:number}} */ view, { maxEdge = FRAME_EDGE, quality = 62 } = {}) {
  const scale = Math.min(1, maxEdge / Math.max(view.width, view.height));
  const out = [];
  for (const t of times.slice(0, 6)) {
    await driver.seek(t);
    // 每张 ≤120KB（C11 §5）：大图先按给定质量，超了就降质量重拍
    let jpeg = await driver.capture({ format: 'jpeg', scale, quality });
    for (const q of [50, 40, 30]) { if (jpeg.length <= FRAME_MAX_BYTES || q >= quality) break; jpeg = await driver.capture({ format: 'jpeg', scale, quality: q }); }
    out.push({ t, jpeg });
  }
  return out;
}

/**
 * 页面里执行：看得见的文字框（只取直接含文字的元素）。作为字符串交给 driver 在页面里执行。
 * 透明度按祖先累乘；visibility:hidden / display:none / 尺寸为 0 的跳过。
 */
/**
 * 页面加载前注入（每个同源文档各一份）：拦截 canvas 的 fillText / strokeText / drawImage / fillRect，
 * 记下这一帧画了什么、在哪（文档 CSS 像素）。canvas 页面拿不到文字框，布局检查靠它（11-09，AD-11 降改坏率）。
 * 每次 seek 前清空（__adudirDrawReset），probe 时随 boxes 一起带回。
 */
export const DRAW_RECORDER_SOURCE = `(() => {
  if (window.__adudirDraws) return;
  const draws = window.__adudirDraws = [];
  let others = 0;
  window.__adudirDrawReset = () => { draws.length = 0; others = 0; };
  const P = window.CanvasRenderingContext2D && CanvasRenderingContext2D.prototype;
  if (!P) return;
  const place = (ctx, pts) => {
    const c = ctx.canvas; if (!c || !c.getBoundingClientRect) return null;
    const r = c.getBoundingClientRect(); if (r.width < 1 || !c.width) return null;
    const sx = r.width / c.width, sy = r.height / c.height, m = ctx.getTransform();
    const xs = [], ys = [];
    for (const [x, y] of pts) { xs.push(r.left + (m.a * x + m.c * y + m.e) * sx); ys.push(r.top + (m.b * x + m.d * y + m.f) * sy); }
    const x0 = Math.min(...xs), y0 = Math.min(...ys);
    return { x: x0, y: y0, w: Math.max(...xs) - x0, h: Math.max(...ys) - y0, scale: Math.hypot(m.a, m.b) * sx };
  };
  // 文字单独计数：图表一帧能画上千个矩形，共用一个上限时后画的标题会被挤掉（11-09，财经模板的章节标题）
  const push = (d) => { if (d.kind === 'text' ? draws.length - others < 400 : others < 600) { if (d.kind !== 'text') others++; draws.push(d); } };
  const text = (orig) => function (t, x, y, ...rest) {
    try {
      const s = String(t ?? '').trim();
      if (s && this.globalAlpha > 0.15) {
        const px = Number((/([\\d.]+)px/.exec(this.font) || [])[1]) || 10, w = this.measureText(String(t)).width;
        const ax = this.textAlign === 'center' ? x - w / 2 : this.textAlign === 'right' || this.textAlign === 'end' ? x - w : x;
        const bl = this.textBaseline, top = bl === 'top' || bl === 'hanging' ? y : bl === 'middle' ? y - px / 2 : bl === 'bottom' || bl === 'ideographic' ? y - px : y - px * 0.8;
        const b = place(this, [[ax, top], [ax + w, top], [ax, top + px], [ax + w, top + px]]);
        if (b) push({ kind: 'text', text: s.slice(0, 40), px: Math.round(px * b.scale * 10) / 10, x: b.x, y: b.y, w: b.w, h: b.h, alpha: this.globalAlpha, n: draws.length });
      }
    } catch {}
    return orig.call(this, t, x, y, ...rest);
  };
  P.fillText = text(P.fillText); P.strokeText = text(P.strokeText);
  const drawImage = P.drawImage;
  P.drawImage = function (src, ...a) {
    try {
      if (this.globalAlpha > 0.15) {
        const sw = src.videoWidth || src.naturalWidth || src.width || 0, sh = src.videoHeight || src.naturalHeight || src.height || 0;
        const [dx, dy, dw, dh] = a.length >= 8 ? a.slice(4, 8) : a.length >= 4 ? a.slice(0, 4) : [a[0], a[1], sw, sh];
        const b = place(this, [[dx, dy], [dx + dw, dy], [dx, dy + dh], [dx + dw, dy + dh]]);
        if (b && b.w > 2 && b.h > 2) push({ kind: typeof HTMLVideoElement !== 'undefined' && src instanceof HTMLVideoElement ? 'video' : 'image', x: b.x, y: b.y, w: b.w, h: b.h, alpha: this.globalAlpha, n: draws.length });
      }
    } catch {}
    return drawImage.call(this, src, ...a);
  };
  const fillRect = P.fillRect;
  P.fillRect = function (x, y, w, h) {
    try { if (this.globalAlpha > 0.8 && Math.abs(w * h) > 0) { const b = place(this, [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]); if (b) push({ kind: 'rect', x: b.x, y: b.y, w: b.w, h: b.h, alpha: this.globalAlpha, n: draws.length }); } } catch {}
    return fillRect.call(this, x, y, w, h);
  };
})()`;

export const PROBE_SOURCE = `(() => {
  const vw = innerWidth, vh = innerHeight, boxes = [], draws = [], presenters = [];
  const op = (el) => { let o = 1; for (let e = el; e && e.nodeType === 1; e = e.parentElement) { const s = e.ownerDocument.defaultView.getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden') return 0; o *= Number(s.opacity); } return o; };
  const who = (el) => el.id ? '#' + el.id : (el.className && typeof el.className === 'string' ? el.tagName.toLowerCase() + '.' + el.className.trim().split(/\\s+/).slice(0, 2).join('.') : el.tagName.toLowerCase());
  let canvas = false;
  // 文档及其同源 iframe（模板页面在整部片的 iframe 里）：坐标按 iframe 的位置和缩放换算到整个画面
  const collect = (doc, ox, oy, k, alpha, where) => {
    if (!doc || !doc.body) return;
    canvas ||= !!doc.querySelector('canvas');
    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
    const seen = new Set();
    for (let n = walker.nextNode(); n && boxes.length < 400; n = walker.nextNode()) {
      const text = n.textContent.trim(); const el = n.parentElement;
      if (!text || !el || seen.has(el) || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(el.tagName)) continue;
      seen.add(el);
      const a = alpha * op(el);
      if (a < 0.05) continue;
      const range = doc.createRange(); range.selectNodeContents(el); const r = range.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      const cs = doc.defaultView.getComputedStyle(el), er = el.getBoundingClientRect();
      const tscale = el.offsetWidth ? er.width / el.offsetWidth : 1; // CSS transform 的缩放
      boxes.push({ text: (el.innerText ? el.innerText.trim() : text).slice(0, 40), x: ox + r.x * k, y: oy + r.y * k, w: r.width * k, h: r.height * k, px: Math.round(parseFloat(cs.fontSize) * k * (tscale > 0 ? tscale : 1) * 10) / 10, a: Math.round(a * 100) / 100, who: where + who(el) });
    }
    // 人物窗（视频，或 class / id 里带 cam、talk、presenter、avatar 的较大元素）：在它范围里取 5×5 个点，看最上层是不是它自己
    for (const el of doc.querySelectorAll('video, [class*="cam"], [class*="talk"], [class*="presenter"], [class*="avatar"], [id*="cam"], [id*="talk"], [id*="presenter"]')) {
      const r = el.getBoundingClientRect();
      if (r.width * r.height < 0.02 * doc.defaultView.innerWidth * doc.defaultView.innerHeight || alpha * op(el) < 0.3) continue;
      let pts = 0, covered = 0;
      for (let i = 1; i <= 5; i++) for (let j = 1; j <= 5; j++) {
        const x = r.x + r.width * i / 6, y = r.y + r.height * j / 6;
        if (x < 0 || y < 0 || x >= doc.defaultView.innerWidth || y >= doc.defaultView.innerHeight) continue;
        pts++;
        const top = doc.elementFromPoint(x, y);
        if (top && top !== el && !el.contains(top) && !top.contains(el) && op(top) > 0.5) covered++;
      }
      if (pts) presenters.push({ who: where + who(el), x: ox + r.x * k, y: oy + r.y * k, w: r.width * k, h: r.height * k, covered: covered / pts });
    }
    const dw = doc.defaultView && doc.defaultView.__adudirDraws;
    if (dw) for (const d of dw) draws.push({ ...d, x: ox + d.x * k, y: oy + d.y * k, w: d.w * k, h: d.h * k, ...(d.px ? { px: d.px * k } : {}), where });
    for (const f of doc.querySelectorAll('iframe')) {
      let inner; try { inner = f.contentDocument; } catch { continue; }
      const fr = f.getBoundingClientRect(), a = alpha * op(f);
      if (!inner || fr.width < 1 || a < 0.05) continue;
      const iw = f.contentWindow.innerWidth || fr.width;
      collect(inner, ox + fr.x * k, oy + fr.y * k, k * (fr.width / iw), a, where + (f.id ? f.id + ' › ' : 'iframe › '));
    }
  };
  collect(document, 0, 0, 1, 1, '');
  return { boxes, draws: [...draws.filter((d) => d.kind === 'text').slice(0, 400), ...draws.filter((d) => d.kind !== 'text').slice(0, 600)].sort((a, b) => a.n - b.n), presenters: presenters.slice(0, 6), view: { width: vw, height: vh }, canvas };
})()`;
