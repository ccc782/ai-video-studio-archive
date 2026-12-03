// ADuDir (issue #16, 11-13): what `adu-motion audit --mosaic` covers in a picture, and what it leaves. Before, every face
// Vision found was covered and every @name: the person's own face (a template's album cover in a screenshot of their own
// post) was blurred, while other people's comment avatars, the avatars of those who liked it and their nicknames written
// the Chinese way (「何瑞成：…」) were left, and the platform's own UI was not looked at at all.
//
// Now each thing found is someone's, and it is said whose and why:
//   ours     a face like the person's in the project's 口播 footage; a name the rules call ours (nicknames.allow,
//            brands.allow; a letter misread is still ours); an avatar beside our name; on the person's own post (the
//            bar only a post's author sees: 「1.5万浏览」 with 「公开」 or 「视频分析」/「流量…」) its author's avatar,
//            its counts and the video itself
//   others'  everything else: covered. Nicknames: an @name, and a short name before a colon (「何瑞成：」) or cut off
//            with an ellipsis; the avatar beside a comment; round avatars in the left column (who commented, who liked);
//            the viewers' avatars beside a view count; on someone else's post its author, counts and view statistics
// Not sure is covered: a face is only ours with a reason that can be said.
//
// Everything here is plain data in, plain data out (boxes are [x, y, w, h], 0–1 of the picture from its top left;
// round shapes are { cx, cy, r } with r a share of the picture's width), so it is tested without pictures.
import { overlap } from './adudir-vision.mjs';

/* CJK ideographs (and kana, hangul): a nickname written in Chinese has at least one */
const CJK = /[぀-ヿ㐀-䶿一-鿿가-힯豈-﫿]/;
/* words that come before a colon and are not someone's name (a label) */
const LABELS = /^(时间|日期|地点|地址|来源|备注|注|答|问|提示|标题|主题|作者|编辑|摄影|出品|导演|字幕|配音|音乐|文案|剪辑|主持|电话|微信|邮箱|价格|原价|现价|数量|状态|评分|总计|合计|结果|原因|步骤\s*\d*|第.{1,4}[步章节集期])$/;
/* our own interface's words (issue #31, 11-14): what ADu Director itself writes before a colon or ends with an ellipsis,
   which a screenshot of the app shows (found in frontend/ by grepping the full-width colons): the assistant panel's
   prompt (DeepProductionPanel.tsx 「说说要做什么：比如……」, the input's 「要它做什么…」), the lead-ins its hints use
   (「例如：」「比如：」), and the notices of the editor. Exact phrases, not a pattern: a real nickname is never one of these. */
export const OWN_UI = ['说说要做什么', '要它做什么', '正在准备', '例如', '比如', '举例', '示例', '输入', '输出', '预设', '当前', '场景与道具', '阿杜 AI 未登录', '无法打开 Motion', '在这里拿 Key'];
const OWN_UI_PLAIN = new Set(OWN_UI.map((x) => x.replace(/\s+/g, '').toLowerCase()));
/** Whether a name read off a picture is a phrase of the app's own interface (not someone's nickname). */
export const ownUi = (name) => OWN_UI_PLAIN.has(String(name).replace(/\s+/g, '').toLowerCase());
const ELLIPSIS = /(?:[⋯…]+|\.{2,}|。{2,})$/;

/** An @name in a line of text (not @38.3万, a count): { name, at } or null. */
export function atName(s) {
  const m = /[@＠](?![\d.,]+[万千kKmMwW]?(?:\s|$))[^\s@＠]{2,24}/.exec(s);
  return m ? { name: m[0], at: m.index } : null;
}

/**
 * A nickname written the Chinese way at the start of a line: a short name right before a colon (「何瑞成：说得好」,
 * 「阿杜 Next:」), or a name the app cut off with an ellipsis (「闪机侠二手机电脑…」, its colon lost). Not a time
 * (02:23), a label (时间：), or words without a Chinese character (an English subtitle ending in a colon).
 * @returns {{ name: string, at: number, end: number } | null} `end`: where the name (and its colon) ends in the line
 */
export function commentName(s) {
  const line = String(s ?? '').trim();
  const offset = String(s ?? '').indexOf(line);
  const colon = /^(.{1,20}?)\s*[：:]/.exec(line);
  if (colon) {
    const raw = colon[1], name = raw.replace(ELLIPSIS, '').trim();
    const after = line[colon[0].length] ?? '';
    if (/\d$/.test(raw) && /^\d/.test(after)) return null;
    if (name.length >= 2 && CJK.test(name) && !LABELS.test(name) && !ownUi(name) && name.split(/\s+/).length <= 3 && !/[，。,!！?？、；;]/.test(name)) return { name, at: offset, end: offset + colon[0].length };
    return null;
  }
  /* a name cut off by the app: the whole line, a few words ending in an ellipsis */
  if (ELLIPSIS.test(line)) {
    const name = line.replace(ELLIPSIS, '').trim();
    if (name.length >= 3 && name.length <= 20 && !ownUi(name) && (name.match(new RegExp(CJK.source, 'g')) ?? []).length >= 2 && !/\s/.test(name) && !/[，。,!！?？、；;]/.test(name)) return { name, at: offset, end: offset + line.length };
  }
  return null;
}

const plain = (s) => String(s).toLowerCase().replace(/[\s·・._\-—@＠:：]+/g, '');
function apart(a, b) {
  const d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0]; d[0] = i;
    for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = t; }
  }
  return d[b.length];
}

/**
 * Whether a name read off a picture is one of ours: it holds one of our names (or is held in one: a name the app cut
 * short), or it is one of them with a letter misread (「阿社 Next」 for 阿杜Next). @returns the name of ours it is, or null
 * @param {string} name @param {string[]} own
 */
export function ownName(name, own) {
  const n = plain(name);
  if (n.length < 2) return null;
  for (const o of own) {
    const p = plain(o);
    if (p.length < 2) continue;
    if (n.includes(p) || p.includes(n) || (Math.min(n.length, p.length) >= 4 && apart(n, p) <= 1)) return o;
  }
  return null;
}

/* a platform's counts: 462, 1.2万, 3.4w, 10k (a like, comment, favourite or share count) */
const COUNT = /^(?:0|[1-9]\d*(?:\.\d+)?\s*[万千wWkK]?\+?)$/;
const VIEWS = /(\d[\d.,]*\s*[万千wWkKmM]?)\s*(?:次)?(?:浏览|播放|观看|阅读)|(\d[\d.,]*\s*[kKmM]?)\s*views?\b/;
const ANALYTICS = /视频分析|作品分析|数据分析|作品数据|流量|完播率|播放分析|数据中心|投放|上热门|DOU\+/i;
const VISIBILITY = /^(公开|私密|仅自己可见|好友可见|朋友可见|仅粉丝可见|互关好友可见|仅互关好友可见)$/;

/**
 * A screenshot of a platform's post (a short-video app's player): the counts in its right column (likes, comments,
 * favourites), view statistics, and the bar only a post's author sees (a view count with its visibility 「公开」 or
 * its analytics 「视频分析」「流量下降较多」), which says it is the person's own post.
 * @param {{ s: string, box: number[] }[]} text
 */
export function platformUi(text) {
  const counts = text.filter((l) => COUNT.test(l.s.trim()) && l.box[0] + l.box[2] / 2 > 0.86 && l.box[1] > 0.3);
  const views = text.filter((l) => VIEWS.test(l.s));
  const analytics = text.filter((l) => ANALYTICS.test(l.s));
  const visibility = text.filter((l) => VISIBILITY.test(l.s.trim()));
  const post = counts.length >= 2 || views.length > 0;
  const ownPost = views.length > 0 && (visibility.length > 0 || analytics.length > 0);
  return { post, ownPost, counts, views, analytics, visibility };
}

/** Where in the picture a box is, in words (top left, middle right…). */
export function placeOf(box) {
  const x = box[0] + box[2] / 2, y = box[1] + box[3] / 2;
  const v = y < 1 / 3 ? 'top' : y < 2 / 3 ? 'middle' : 'bottom', h = x < 0.3 ? 'left' : x > 0.7 ? 'right' : 'centre';
  return v === 'middle' && h === 'centre' ? 'centre' : `${v} ${h}`;
}

/** The part of a line's box that holds characters `from`–`to` (a CJK character as wide as two others). */
export function partBox(line, from, to) {
  const wide = (ch) => (CJK.test(ch) || /[＀-￯]/.test(ch) ? 2 : 1);
  const chars = Array.from(line.s), total = chars.reduce((t, c) => t + wide(c), 0) || 1;
  const units = (n) => Array.from(line.s.slice(0, n)).reduce((t, c) => t + wide(c), 0);
  const a = units(from) / total, b = units(to) / total;
  return [line.box[0] + line.box[2] * a, line.box[1], line.box[2] * Math.max(0.02, b - a), line.box[3]];
}

const center = (b) => [b[0] + b[2] / 2, b[1] + b[3] / 2];
const inside = (b, r, slack = 0) => { const [x, y] = center(b); return x >= r[0] - slack && x <= r[0] + r[2] + slack && y >= r[1] - slack && y <= r[1] + r[3] + slack; };
const clamp = (b) => { const x = Math.max(0, b[0]), y = Math.max(0, b[1]); return [x, y, Math.max(0, Math.min(1, b[0] + b[2]) - x), Math.max(0, Math.min(1, b[1] + b[3]) - y)]; };
/** a round shape's box (r a share of the width; `aspect` height / width) */
export const shapeBox = (c, aspect) => [c.cx - c.r, c.cy - c.r / aspect, 2 * c.r, (2 * c.r) / aspect];

/* faces closer than this to one in the 口播 footage are the same person (a still of that recording); feature prints
   are not made to tell people apart, so only what is nearly the same picture counts */
export const OWN_FACE = 0.4;
const LEFT = 0.25, RIGHT = 0.8;

/**
 * What to cover in a picture and what to leave, each with why.
 * @param {{
 *   text: { s: string, box: number[] }[],
 *   faces: { box: number[], print?: Float32Array | number[] }[],
 *   shapes?: { cx: number, cy: number, r: number, strict: boolean, flat: boolean }[],
 *   aspect: number,
 *   own?: string[],
 *   ownerPrints?: (Float32Array | number[])[], ownerFrom?: string,
 *   distance?: (a: any, b: any) => number,
 *   busy?: (cx: number, cy: number, r: number) => boolean,
 * }} seen what was read off the picture; own: our names; ownerPrints: faces of the person in the 口播 footage
 * @returns {{ cover: { box: number[], what: string, why: string }[], keep: { what: string, why: string }[], platform: ReturnType<typeof platformUi> }}
 */
export function planCover({ text, faces, shapes = [], aspect, own = [], ownerPrints = [], ownerFrom = '', distance = () => Infinity, busy = () => false }) {
  const cover = [], keep = [];
  const ui = platformUi(text);
  const add = (box, what, why) => { const b = clamp(box); if (b[2] > 0 && b[3] > 0 && !cover.some((c) => inside(b, c.box) && b[2] * b[3] <= c.box[2] * c.box[3] * 1.1)) cover.push({ box: b, what, why }); };
  const round = shapes.filter((c) => !c.flat);
  const shapeAt = (b) => round.map((c) => ({ c, box: shapeBox(c, aspect) })).filter((x) => inside(b, x.box)).sort((a, z) => a.c.r - z.c.r)[0];

  /* names: @names and nicknames before a colon; each comment's avatar beside its name */
  /** @type {{ box: number[], own: boolean, name: string }[]} avatar places beside a comment's name */
  const rows = [];
  for (const line of text) {
    const at = atName(line.s);
    if (at) {
      const ours = ownName(at.name, own);
      if (ours) keep.push({ what: `the name 「${at.name}」`, why: `ours (${ours})` });
      else add(partBox(line, at.at, at.at + at.name.length), `the name 「${at.name}」`, 'an @name: someone\'s account');
    }
    const nick = commentName(line.s);
    if (!nick || (at && at.at <= nick.at)) continue;
    const ours = ownName(nick.name, own);
    const nameBox = partBox(line, nick.at, nick.end);
    if (ours) keep.push({ what: `the name 「${nick.name}」`, why: `ours (${ours})` });
    else add(nameBox, `the name 「${nick.name}」`, 'a nickname (before a colon, or cut short by the app): someone\'s comment');
    /* its avatar: the round picture left of it, else where a comment's avatar sits (a platform's screenshot only) */
    const [x, y, , h] = line.box, hw = h * aspect;
    const near = round.map((c) => ({ c, box: shapeBox(c, aspect) }))
      .filter(({ box }) => box[0] + box[2] <= x + 0.01 && x - (box[0] + box[2]) < 0.2 && box[1] < y + 3 * h && box[1] + box[3] > y - h)
      .sort((a, z) => (x - a.box[0]) - (x - z.box[0]))[0];
    const place = near ? near.box : ui.post && x - 0.4 * hw > 0.03 ? [x - 4.2 * hw, y - 0.5 * h, 3.8 * hw, 3.1 * h] : null;
    if (!place) continue;
    rows.push({ box: place, own: !!ours, name: nick.name });
    if (ours) keep.push({ what: `the avatar beside 「${nick.name}」`, why: 'beside our name' });
    else add(place, `the avatar beside 「${nick.name}」's comment`, 'someone else\'s comment');
  }

  /* faces */
  /** @type {{ cx: number, cy: number, r: number }[]} other people's avatars in the left column, to find the rest of it */
  const column = [];
  for (const f of faces) {
    const [fx, fy] = center(f.box), where = placeOf(f.box);
    const near = ownerPrints.length && f.print ? Math.min(...ownerPrints.map((p) => distance(f.print, p))) : Infinity;
    if (near < OWN_FACE) { keep.push({ what: `the face ${where}`, why: `the person in the 口播 footage${ownerFrom ? ` (${ownerFrom})` : ''}` }); continue; }
    /* a comment's avatar: said with its name (left beside ours, covered beside another's) */
    if (rows.some((r) => inside(f.box, r.box, 0.01))) continue;
    if (ui.post && fx > RIGHT) {
      if (ui.ownPost) keep.push({ what: `the avatar ${where}`, why: 'the author of the person\'s own post (the bar only its author sees)' });
      else { const s = shapeAt(f.box); add(s ? s.box : grow(f.box, 2.2, aspect), `the avatar ${where}`, 'the author of someone else\'s post'); }
      continue;
    }
    const s = shapeAt(f.box);
    const avatar = s || (fx < LEFT && fy > 0.4 && f.box[2] < 0.06);
    if (ui.post && avatar) {
      const box = s ? s.box : grow(f.box, 2.8, aspect);
      add(box, `the avatar ${where}`, 'someone else\'s face in the avatar column (who commented or liked)');
      if (fx < LEFT) column.push({ cx: box[0] + box[2] / 2, cy: box[1] + box[3] / 2, r: box[2] / 2 });
      continue;
    }
    if (ui.ownPost) { keep.push({ what: `the face ${where}`, why: 'in the video of the person\'s own post (the bar only its author sees)' }); continue; }
    add(grow(f.box, 1.4, aspect), `the face ${where}`, 'not recognised as the person\'s (only a face like the 口播 footage, beside our name or on our own post is)');
  }

  /* round avatars with no face (a cartoon, a pet, flowers) in the left column; a button (a flat icon, one with a word
     on it like 弹) and the phone's status bar are not avatars */
  const labelled = (box) => text.some((l) => l.s.trim().length <= 2 && inside(l.box, box));
  const leftRound = round.filter((c) => c.cx < LEFT && c.cy > 0.06 && !labelled(shapeBox(c, aspect)));
  const strictLeft = leftRound.filter((c) => c.strict);
  for (const c of leftRound) {
    const box = shapeBox(c, aspect);
    if (rows.some((r) => inside(box, r.box, 0.01)) || cover.some((k) => inside(box, k.box))) continue;
    /* one lines up with another avatar (or, on a platform's post, it is whole) */
    const lined = [...column, ...strictLeft].some((a) => a !== c && Math.abs(a.cx - c.cx) < 0.035 && Math.abs(a.cy - c.cy) * aspect < 0.5);
    if (!(lined || (ui.post && c.strict))) continue;
    add(box, `the round avatar ${placeOf(box)}`, 'a round picture in the avatar column (who commented or liked)');
    column.push({ cx: c.cx, cy: c.cy, r: c.r });
  }
  /* the rest of that column (an avatar half hidden behind a waveform, one with a badge over its edge): looked for two
     avatars' height above and below what was found */
  const col = column.filter((c) => c.cx < LEFT).sort((a, b) => a.cy - b.cy);
  if (ui.post && col.length) {
    const mid = (k) => col.map((c) => c[k]).sort((a, b) => a - b)[Math.floor(col.length / 2)];
    const cx = mid('cx'), r = mid('r'), d = (2 * r) / aspect;
    /* the places something is (not an even background), next ones together: one cover each run */
    const step = d / 4, runs = [];
    for (let cy = col[0].cy - 2.2 * d; cy <= col.at(-1).cy + 2.2 * d; cy += step) {
      const box = [cx - r, cy - r / aspect, 2 * r, (2 * r) / aspect];
      if (cy - d / 2 < 0.06 || cy + d / 2 > 1 || cover.some((k) => overlap(box, k.box) > 0.25) || rows.some((w) => overlap(box, w.box) > 0.25) || !busy(cx, cy, r)) continue;
      const last = runs.at(-1);
      if (last && cy - last[1] <= step * 1.01) last[1] = cy; else runs.push([cy, cy]);
    }
    for (const [a, b] of runs) {
      const box = [cx - r, a - r / aspect, 2 * r, b - a + (2 * r) / aspect];
      add(box, `the round avatar ${placeOf(box)}`, 'in the same column of avatars');
    }
  }

  /* the platform's own UI */
  if (ui.post) {
    for (const v of ui.views) {
      const m = VIEWS.exec(v.s), from = m ? m.index : 0, hw = v.box[3] * aspect;
      /* where its number starts: measured from the line's start, and back from its end (a CJK character about as wide
         as the line is tall, a digit 0.6 of that); Vision often reads the avatars before it as a few letters (•PM529浏览),
         so the later of the two, and a little more when it did */
      const tail = Array.from(v.s.slice(from).trimEnd()).reduce((t, ch) => t + (CJK.test(ch) ? 1 : /[.,·:]/.test(ch) ? 0.3 : 0.6), 0) * hw;
      const start = Math.max(partBox(v, from, from + 1)[0], v.box[0] + v.box[2] - tail) + (from > 0 ? 0.008 : 0) - 0.002;
      /* the viewers' avatars a view count shows beside it */
      if (start - 0.02 > 0) add([Math.max(0, start - 3.4 * hw), v.box[1] - 0.35 * v.box[3], Math.min(start, 3.4 * hw), 1.7 * v.box[3]], `the viewers' avatars beside 「${v.s.slice(from).trim()}」`, 'people who watched it');
    }
    const shown = [...ui.counts, ...ui.views, ...ui.analytics].map((l) => l.s.trim());
    if (ui.ownPost) {
      if (shown.length) keep.push({ what: `the counts and statistics 「${shown.join(' · ')}」`, why: 'the person\'s own post (the bar only its author sees)' });
    } else {
      for (const l of [...ui.counts, ...ui.views, ...ui.analytics]) add(grow(l.box, 1.15, aspect), `「${l.s.trim()}」`, ui.counts.includes(l) ? 'a like, comment or favourite count of someone else\'s post' : 'view statistics of someone else\'s post');
      /* the author's avatar (round, in the right column, the topmost there) */
      const author = round.filter((c) => c.cx > RIGHT).sort((a, b) => a.cy - b.cy).find((c) => c.strict);
      if (author) add(shapeBox(author, aspect), `the avatar ${placeOf(shapeBox(author, aspect))}`, 'the author of someone else\'s post');
    }
  }
  return { cover, keep, platform: ui };
}

/** A box grown `k` times about its middle (a face's box to its whole avatar or head). */
function grow(b, k, aspect) {
  const [x, y] = center(b), w = b[2] * k, h = Math.max(b[3] * k, (b[2] * k) / aspect * 0.9);
  return [x - w / 2, y - h / 2, w, h];
}

/**
 * Round shapes (avatars, round buttons) in the side columns of a picture, found in its pixels (RGB, `w` × `h`, a
 * small copy): a circle with an edge all round it and an even background outside. `strict`: the ring is whole; else
 * up to a third of it is hidden (a badge, a waveform over it). `flat`: three colours or fewer inside (an icon, a button).
 * @param {Uint8Array} rgb @param {number} w @param {number} h
 * @returns {{ cx: number, cy: number, r: number, strict: boolean, flat: boolean }[]} cx, cy in 0–1; r a share of `w`
 */
export function roundShapes(rgb, w, h) {
  const at = (x, y) => { const i = (Math.min(h - 1, Math.max(0, Math.round(y))) * w + Math.min(w - 1, Math.max(0, Math.round(x)))) * 3; return [rgb[i], rgb[i + 1], rgb[i + 2]]; };
  const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const N = 36, ANG = Array.from({ length: N }, (_, k) => [Math.cos((k / N) * 2 * Math.PI), Math.sin((k / N) * 2 * Math.PI)]);
  const found = [];
  const rMin = Math.max(5, Math.round(w * 0.018)), rMax = Math.round(w * 0.075);
  for (let r = rMin; r <= rMax; r++) {
    for (let cy = r; cy < h - r; cy++) for (let cx = r; cx < w - r; cx++) {
      if (cx > w * LEFT && cx < w * RIGHT) continue;
      let edges = 0, miss = 0;
      const outs = [];
      for (const [c, s] of ANG) {
        const o = at(cx + c * r * 1.25, cy + s * r * 1.25);
        outs.push(o);
        if (d(at(cx + c * r * 0.8, cy + s * r * 0.8), o) > 40) edges++; else if (++miss > N * 0.3) break;
      }
      if (miss > N * 0.3) continue;
      const mean = [0, 1, 2].map((j) => outs.reduce((t, o) => t + o[j], 0) / outs.length);
      const even = outs.filter((o) => d(o, mean) < 30).length / outs.length;
      const strict = edges >= N * 0.9 && even >= 0.8;
      if (!strict && even < 0.55) continue;
      /* round, not a rounded square: the edge is as far from the middle all round */
      const pos = [];
      for (const [c, s] of ANG) {
        let best = 0, where = 0;
        for (let t = 0.65; t <= 1.35; t += 0.05) { const j = d(at(cx + c * r * t, cy + s * r * t), at(cx + c * r * (t + 0.05), cy + s * r * (t + 0.05))); if (j > best) { best = j; where = t + 0.025; } }
        if (best > 30) pos.push(where);
      }
      if (pos.length < N * 0.65) continue;
      const m = pos.reduce((t, p) => t + p, 0) / pos.length, sd = Math.sqrt(pos.reduce((t, p) => t + (p - m) ** 2, 0) / pos.length);
      if (sd > 0.07 || Math.abs(m - 1) > 0.15) continue;
      found.push({ cx, cy, r, score: edges / N + even - sd * 3, strict });
    }
  }
  found.sort((a, b) => b.strict - a.strict || b.score - a.score || b.r - a.r);
  const keep = [];
  for (const f of found) if (!keep.some((k) => Math.hypot(k.cx - f.cx, k.cy - f.cy) < Math.max(k.r, f.r))) keep.push(f);
  return keep.map((k) => ({ cx: k.cx / w, cy: k.cy / h, r: k.r / w, strict: k.strict, flat: flatInside(at, k.cx, k.cy, k.r) }));
}

/** Three colours or fewer fill a circle's inside (an icon and its edges, not a picture). */
function flatInside(at, cx, cy, r) {
  const bins = new Map();
  let n = 0;
  for (let y = -r * 0.7; y <= r * 0.7; y += 1) for (let x = -r * 0.7; x <= r * 0.7; x += 1) {
    if (x * x + y * y > r * r * 0.49) continue;
    const [R, G, B] = at(cx + x, cy + y), key = (R >> 5) * 64 + (G >> 5) * 8 + (B >> 5);
    bins.set(key, (bins.get(key) ?? 0) + 1); n++;
  }
  const top = [...bins.values()].sort((a, b) => b - a);
  return (top[0] + (top[1] ?? 0) + (top[2] ?? 0)) / (n || 1) >= 0.88;
}

/** Whether something other than an even background is at a circle (an avatar half hidden). */
export function busyAt(rgb, w, h, cx, cy, r) {
  const px = cx * w, py = cy * h, pr = r * w;
  const at = (x, y) => { const i = (Math.min(h - 1, Math.max(0, Math.round(y))) * w + Math.min(w - 1, Math.max(0, Math.round(x)))) * 3; return [rgb[i], rgb[i + 1], rgb[i + 2]]; };
  const vals = [];
  for (let y = -pr * 0.7; y <= pr * 0.7; y += 1) for (let x = -pr * 0.7; x <= pr * 0.7; x += 1) if (x * x + y * y <= pr * pr * 0.49) vals.push(at(px + x, py + y));
  if (!vals.length) return false;
  const mean = [0, 1, 2].map((j) => vals.reduce((t, v) => t + v[j], 0) / vals.length);
  const spread = vals.reduce((t, v) => t + Math.hypot(v[0] - mean[0], v[1] - mean[1], v[2] - mean[2]), 0) / vals.length;
  return spread > 28 && !flatInside(at, px, py, pr);
}
