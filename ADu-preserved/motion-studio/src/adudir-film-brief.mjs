// @ts-check
/**
 * 用户 11-14 (总负责: DeepSeek chat-demo 的 latest_reminder, MIT, src/services/chat/reply.ts): the project as it is, given
 * to 阿杜 with the person's message only when it changed since the one it was given last — whole the first time (in place
 * of a round spent on `status`), and after that what changed (the person's own edits in the editor), or nothing.
 *
 * Pure (fs and film-doc only): the desktop's main process reads it (no studio/server, host or playwright).
 */
import { templateOwed } from './adudir-template-first.mjs';
import { guidanceRoute, guidanceText } from './guidance/route.mjs';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { kindOf, readFilmFile } from './film-doc.mjs';
import { projectKind } from './adudir-project-kind.mjs';
import { projectFilmMotion } from './adudir-film-motion.mjs';
import { editCopyGuide, selectedPersonalTemplate } from './adudir-edit-copy-guide.mjs';
import { templateProductionGuidance } from './adudir-template-production.mjs';
import { activeInstances, readPendingTemplate } from './adudir-sealed.mjs';
import { referenceLines, unregisteredRefLines } from './adudir-ref-folders.mjs';
import { trackMap } from './adudir-track-map.mjs';

/** @typedef {{ root: string, print: string | null, doc: any, cues: any[], templateEntry?: string[] }} FilmState */

const r2 = (/** @type {number} */ n) => Math.round(n * 100) / 100;
const KIND = /** @type {Record<string, string>} */ ({ page: '页面', video: '视频', still: '图片', sound: '声音' });

/** A clip's place on the film, [from, to] seconds (to: null when its end is not written). */
function place(/** @type {any} */ c) {
  const at = c.at ?? 0, speed = c.speed > 0 ? c.speed : 1;
  return [at, Array.isArray(c.time) && c.time.length === 2 ? at + (c.time[1] - c.time[0]) / speed : null];
}
const span = (/** @type {any} */ c) => { const [a, b] = place(c); return b == null ? `${r2(a)} s 起` : `${r2(a)}–${r2(b)} s`; };
const file = (/** @type {any} */ c) => String(c.src ?? '').split(/[?#]/)[0];

/** The film in `root` now: its doc and cues, and a print that changes when either does. @param {string} root @returns {FilmState} */
export function filmState(root) {
  const hash = createHash('sha256');
  let text = null, cuesText = null;
  try { text = readFileSync(join(root, 'composition.html'), 'utf8'); } catch { /* none */ }
  try { cuesText = readFileSync(join(root, 'cues.json'), 'utf8'); } catch { /* none */ }
  if (text == null) return { root, print: null, doc: null, cues: [] };
  const templateEntry = templateEntryLines(root);
  hash.update(text).update('\0').update(cuesText ?? '').update('\0').update(JSON.stringify(templateEntry));
  let cues = [];
  try { cues = cuesText ? JSON.parse(cuesText)?.cues ?? [] : []; } catch { /* unreadable */ }
  return { root, print: hash.digest('hex'), templateEntry, doc: readFilmFile(text).value ?? null, cues: Array.isArray(cues) ? cues : [] };
}

/** The same entry decision in the first-turn host note and an explicit status call.
 * @param {string} root */
export function templateEntryLines(root) {
  const pending = readPendingTemplate(root);
  if (pending) return [`已选专业版模板「${pending.title}」，等首次制作。先读 template_brief，按本模板访谈和素材确定参数，再用 template_make。`, guidanceText().templateFirstRule];
  if (activeInstances(root).length) return ['已选专业版模板。制作或重新编排先读 template_brief，沿用 user_set 和本模板引导。'];
  const selected = selectedPersonalTemplate(root);
  if (selected) return [`当前工程已选「${selected.name}」${selected.version}。套用时按名称和精确版本查 template_list，用该 id 和 version 调 template_start，按返回的制作引导继续。只改时间线的一处时直接定位该镜头。`,
    ...(templateOwed(root) ? [guidanceText().templateFirstRule] : [])];
  const copy = editCopyGuide(root);
  /* 用户反馈 B261120-26（Windows，定制模板「闪机侠 · 科技评测」；同一问题四单）: this note said 「用现有页面做片」 of a local
     author package whose pages cannot draw without this episode's data, so 阿杜 opened them (look: 「window.film … did not
     appear」, 404 data/input.js), found no template of that name in the library, and told the person seven times to
     「打开能预览的同款定制版」 while the person answered 「直接用定制版」 seven times.
     193414f30 said why, once, and offered three other ways. 用户 11-20（总指挥转达）: 「客户本地的助手有代码能力，差什么部分让它
     直接在本地做就行；只要是代码，内置助手和第三方助手都能改」; 模板引导是一条省 token、更快的路线，不是限制. So the note now takes
     the assistant on: make this episode by the package's own notes (localPackageLines). */
  if (copy?.needsPreparation) return localPackageLines(copy);
  if (copy) {
    const guidance = templateProductionGuidance(copy.guide);
    return [`当前是模板「${copy.name ?? ''}」的可编辑副本。用现有页面做片；本模板的公开说明由 template/motion.json 的 ai.guide 指定（默认 guide.json）。`,
      guidance.standard, ...guidance.focus];
  }
  const kind = projectKind(root);
  return [kind ? `模板类型：${kind.label}（${kind.kind}）` : '模板类型：还没确认（从零做模板或成片时先和用户确认，再用 project_kind 记下；用户指定了已有模板则直接按该模板的引导制作）'];
}

/**
 * A local author package opened as a copy: what an assistant is told about it — each route's own words
 * (guidance/adudir-assistant.mjs, guidance/adu-external.mjs). @param {{ name?: string, needsPreparation?: { program?: string, doc?: string, platforms?: string[] } }} copy
 * @param {string} [platform] this computer's (process.platform) @param {import('./guidance/route.mjs').GuidanceRoute} [route] this process's when not said
 */
export function localPackageLines(copy, platform = process.platform, route = guidanceRoute()) { return guidanceText(route).localPackageLines(copy, platform); }

/**
 * The project now, as `status` says it (its folder, length, kind, templates, reference folders), with its tracks and
 * pages: what 阿杜 would call status for at the start of a turn. @param {FilmState} s @param {{ home?: string, pages?: number }} [o]
 */
export function briefLines(s, o = {}) {
  const doc = s.doc, tracks = doc?.tracks ?? [];
  const clips = tracks.flatMap((/** @type {any} */ t) => t.clips);
  const end = Math.max(0, ...clips.map((/** @type {any} */ c) => place(c)[1] ?? place(c)[0]));
  const lines = [`工程文件夹：${s.root}（内置的 read / grep / glob 用这个绝对路径）`, `工程：${basename(s.root)}`,
    doc ? `片段：${clips.length} 个，${tracks.length} 条轨道，约 ${end.toFixed(1)} 秒；画面 ${doc.stage?.w ?? '?'}×${doc.stage?.h ?? '?'}${doc.fps ? `，${doc.fps} fps` : ''}` : 'composition.html 还没有（或读不出来）'];
  lines.push(...(s.templateEntry ?? templateEntryLines(s.root)));
  /* 总指挥 / 模板问题 11-22（动效分档）: the tier this project's film is made at, one line (what it asks is in the tool
     service's own words, engine adudir-film-motion.mjs); a project from before the tiers says nothing */
  const tier = projectFilmMotion(s.root);
  if (tier) lines.push(`成片动效：${tier === 'ultra' ? 'Ultra' : '标准'}`);
  if (tracks.length) {
    lines.push('轨道（0 在最上面，盖住下面的）：');
    tracks.forEach((/** @type {any} */ t, i) => {
      const count = new Map();
      for (const c of t.clips) { const kind = KIND[kindOf(c) ?? ''] ?? '其它'; count.set(kind, (count.get(kind) ?? 0) + 1); }
      const first = t.clips[0], last = t.clips.at(-1);
      lines.push(`  轨 ${i}：${[...count].map(([kind, n]) => `${kind} ${n}`).join('、') || '空'}${first ? `（${first.id ?? file(first)}${t.clips.length > 1 ? ` … ${last.id ?? file(last)}` : ''}）` : ''}`);
    });
  }
  const pages = clips.filter((/** @type {any} */ c) => kindOf(c) === 'page'), max = o.pages ?? 12;
  for (const c of pages.slice(0, max)) lines.push(`页面 ${c.id ?? '—'}：${file(c)}（${span(c)}）`);
  if (pages.length > max) lines.push(`…另 ${pages.length - max} 个页面（locate 按字、颜色找）`);
  if (s.cues.length) lines.push(`线索：${s.cues.slice(0, 12).map((/** @type {any} */ c) => c.name).join('、')}${s.cues.length > 12 ? ` 等 ${s.cues.length} 个` : ''}`);
  try {
    for (const i of activeInstances(s.root)) lines.push(`模板 ${i.mount}/：${i.title ?? i.template_id}（入口 ${i.entry}），代码可改：用 read 读（内置的 read / grep 打不开这些页面），write_file / edit_file 改；换参数重做用 template_regenerate`);
  } catch { /* none */ }
  if (o.home) {
    try {
      const refs = referenceLines(s.root, o.home);
      if (refs.length) lines.push('引用文件夹（只读；放进时间线用 assets/ref/<id>/<路径>，不要复制）：', ...refs);
    } catch { /* none */ }
    try { lines.push(...unregisteredRefLines(s.root)); } catch { /* none */ }
  }
  return lines;
}

/** What of a clip changed, in a few words (its place, its part of the file, its file, how it looks or sounds). */
function clipChange(/** @type {any} */ a, /** @type {any} */ b) {
  const out = [];
  if (file(a) !== file(b)) out.push(`换了文件 ${file(a)} → ${file(b)}`);
  if ((a.at ?? 0) !== (b.at ?? 0)) out.push(`挪到 ${r2(b.at ?? 0)} s（原 ${r2(a.at ?? 0)} s）`);
  if (JSON.stringify(a.time ?? null) !== JSON.stringify(b.time ?? null)) out.push(`播放段 ${JSON.stringify(a.time ?? null)} → ${JSON.stringify(b.time ?? null)}（现在 ${span(b)}）`);
  const what = /** @type {Record<string, string>} */ ({ box: '位置大小', style: '样式', volume: '音量', speed: '速度', overrides: '页面里的文字或样式', attrs: '属性（转场、关键帧、压低等）', size: '尺寸' });
  const changed = Object.keys(what).filter((key) => JSON.stringify(a[key] ?? null) !== JSON.stringify(b[key] ?? null));
  if (changed.length) out.push(`改了${changed.map((key) => what[key]).join('、')}`);
  return out;
}

/**
 * What changed between two states of the film, one line each (clips added, removed, moved, trimmed, on another track,
 * restyled; the picture's shape; cues); null when there is too much to say in a few lines (more than `max`).
 * @param {FilmState} was @param {FilmState} now @param {number} [max]
 */
export function changeLines(was, now, max = 16) {
  if (JSON.stringify(was.templateEntry) !== JSON.stringify(now.templateEntry)) return null;
  if (!was.doc || !now.doc) return null;
  const lines = [];
  const sa = was.doc.stage ?? {}, sb = now.doc.stage ?? {};
  if (sa.w !== sb.w || sa.h !== sb.h) lines.push(`画面 ${sa.w}×${sa.h} → ${sb.w}×${sb.h}`);
  if ((was.doc.fps ?? null) !== (now.doc.fps ?? null)) lines.push(`帧率 ${was.doc.fps ?? '默认'} → ${now.doc.fps ?? '默认'}`);
  const where = (/** @type {any} */ doc) => { const m = new Map(); doc.tracks.forEach((/** @type {any} */ t, ti) => t.clips.forEach((/** @type {any} */ c) => { if (c.id) m.set(c.id, { c, ti }); })); return m; };
  const a = where(was.doc), b = where(now.doc), map = trackMap(was.doc.tracks, now.doc.tracks);
  for (const [id, y] of b) {
    const x = a.get(id);
    if (!x) { lines.push(`+ 新增 ${id}：${KIND[kindOf(y.c) ?? ''] ?? ''} ${file(y.c)}，轨 ${y.ti}，${span(y.c)}`); continue; }
    const said = clipChange(x.c, y.c);
    if (map[x.ti] !== y.ti) said.push(`换到轨 ${y.ti}（原轨 ${x.ti}）`);
    if (said.length) lines.push(`${id}：${said.join('；')}`);
  }
  for (const [id, x] of a) if (!b.has(id)) lines.push(`- 删除 ${id}（${file(x.c)}，原 ${span(x.c)}）`);
  const order = (/** @type {any[]} */ list) => new Map(list.filter((c) => c?.name).map((c) => [c.name, JSON.stringify(c)]));
  const ca = order(was.cues), cb = order(now.cues);
  const added = [...cb.keys()].filter((n) => !ca.has(n)), gone = [...ca.keys()].filter((n) => !cb.has(n)), moved = [...cb.keys()].filter((n) => ca.has(n) && ca.get(n) !== cb.get(n));
  if (added.length || gone.length || moved.length) lines.push(`线索：${[added.length ? `新增 ${added.join('、')}` : '', gone.length ? `删除 ${gone.join('、')}` : '', moved.length ? `改了 ${moved.join('、')}` : ''].filter(Boolean).join('；')}`);
  return lines.length > max ? null : lines;
}
