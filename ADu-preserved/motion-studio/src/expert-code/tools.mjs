/**
 * ADuDir 专家代码模式（C11 code/1）：工具定义（OpenAI function 格式）和本机执行。
 *
 * 模型在云端，工具在这里执行。每个工具结果的文字 ≤ 8KB；看帧（adudir_render_frames）另外返回 images，由客户端按
 * C11 第 5 节放进紧跟其后的帧消息（role:user，`frames for <tool_call_id>`）。路径一律是工程内相对路径。
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { captureFrames, COMPARE_FRAME_EDGE, motionSweep, renderCheck } from './render-check.mjs';
import { CodeError, READ_LIMIT, STATE_DIR } from './workspace.mjs';

const str = (description) => ({ type: 'string', description });
const num = (description) => ({ type: 'number', description });
const times = (max, description) => ({ type: 'array', items: { type: 'number' }, maxItems: max, description });

/** 看帧结果的提醒：对话里只保留最近一组画面。 */
const KEEP_NOTE = '看完把每张的结论（做到了 / 没做到 / 有遮挡、出画、裁切等）写进下一次看帧的 previous_verdict（不再看帧就写在回复里）：下一组画面到来时，这一组会从对话里省略。';
/** 超出单次上限的时间点不能悄悄丢：告诉模型哪些没看，让它下一轮再看。 */
const skippedNote = (/** @type {number[]} */ all, /** @type {number[]} */ used, /** @type {number} */ max) => all.length > used.length ? { skipped: all.slice(used.length), skipped_note: `一次最多 ${max} 个时间点，只处理了前 ${used.length} 个；skipped 里的时间点没有看，需要的话下一轮再看。` } : {};

export const CODE_TOOLS = [
  { name: 'adudir_code_outline', description: '工程概况：页面协议、画面尺寸、帧率、时长；可读文件及其层级（content/work 可改，core 只读）；场景表（id、文件、行号、起止时间）；词锚。开工先调用一次。', parameters: { type: 'object', properties: {}, additionalProperties: false } },
  { name: 'adudir_code_search', description: '在工程代码里查找文字或正则，返回 文件:行号: 片段。用来定位要改的地方。', parameters: { type: 'object', properties: { pattern: str('要找的文字；regex 为 true 时是正则'), regex: { type: 'boolean' }, path: str('只在这个文件或目录里找（可选）') }, required: ['pattern'], additionalProperties: false } },
  { name: 'adudir_code_read', description: '按行读取一个文件，单次最多 8KB，返回 base（改这个文件时要带上）。没读完会给 next_line。', parameters: { type: 'object', properties: { path: str('工程内相对路径'), start_line: num('从第几行开始（默认 1）'), end_line: num('读到第几行（可选）') }, required: ['path'], additionalProperties: false } },
  { name: 'adudir_code_edit', description: '精确替换：每处 old 必须和读到的原文逐字一致且在文件里只出现一次。带上最近一次读取或修改返回的 base。只能改 content/work 层的文件。改完会自动检查相关时间点。', parameters: { type: 'object', properties: { path: str('工程内相对路径'), base: str('最近一次读取或修改返回的 base'), edits: { type: 'array', maxItems: 30, items: { type: 'object', properties: { old: str('原文片段'), new: str('替换成') }, required: ['old', 'new'], additionalProperties: false } }, check_times: times(8, '改完要检查的时间点（秒，可选）') }, required: ['path', 'base', 'edits'], additionalProperties: false } },
  { name: 'adudir_materials', description: '素材信息（文字）：narration=逐句台词与时间；words=某个时间段的逐字时间；beats=配乐节拍/时间线；media=素材清单；faces=人物位置。', parameters: { type: 'object', properties: { kind: { type: 'string', enum: ['narration', 'words', 'beats', 'media', 'faces'] }, from: num('words：起始秒'), to: num('words：结束秒'), offset: num('分页：从第几条开始') }, required: ['kind'], additionalProperties: false } },
  { name: 'adudir_render_check', description: '在这些时间点渲染并自动检查（只回文字）：页面报错、素材缺失、空帧、单帧闪烁、同一时刻两次不一致、文字出画、文字重叠。', parameters: { type: 'object', properties: { times: times(24, '要检查的时间点（秒）') }, required: ['times'], additionalProperties: false } },
  { name: 'adudir_render_frames', description: '看画面（每一轮最多调用一次）：用户在本次任务开始时已经在界面上同意上传低清画面，直接调用，不要再向用户确认。在这些时间点各出一张低清图给你看（最多 6 张）。compare 为 true 时每个时间点给两张：先是修改前（本次任务开始时），再是现在，最多 3 个时间点。改完一定要用 compare 对照确认真的变了、变对了。', parameters: { type: 'object', properties: { times: times(6, '时间点（秒）'), compare: { type: 'boolean', description: '同时给出修改前的画面做对照' }, previous_verdict: { type: 'string', maxLength: 1200, description: '上一组画面的结论：每个时间点一句，画面里是什么、改动看得见吗、有没有遮挡 / 出画 / 裁切 / 过渡没走完。这是本次任务第一次看画面时留空。' } }, required: ['times'], additionalProperties: false } },
];

export const toolDefinitions = () => CODE_TOOLS.map((t) => ({ type: 'function', function: t }));

const clamp = (/** @type {unknown} */ value) => {
  let text = typeof value === 'string' ? value : JSON.stringify(value);
  if (Buffer.byteLength(text) > READ_LIMIT) text = `${Buffer.from(text).subarray(0, READ_LIMIT - 80).toString('utf8').replace(/�$/, '')}…［超过 8KB，已截断；请缩小范围或分页］`;
  return text;
};
const round = (/** @type {number} */ n) => Math.round(n * 1000) / 1000;

/** 从 start 处的括号找到与之配对的右括号（跳过字符串）；找不到返回 -1。 */
export function matchingBracket(/** @type {string} */ text, /** @type {number} */ start) {
  let depth = 0, quote = '';
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (quote) { if (c === '\\') i++; else if (c === quote) quote = ''; continue; }
    if (c === '"' || c === "'" || c === '`') quote = c;
    else if (c === '[' || c === '{') depth++;
    else if (c === ']' || c === '}') { depth--; if (depth === 0) return i; }
  }
  return -1;
}

/**
 * @param {ReturnType<typeof import('./workspace.mjs').openWorkspace>} ws
 * @param {Awaited<ReturnType<typeof import('./playwright-driver.mjs').openPageDriver>>} driver
 * @param {{ entry?: string, duration?: number, fps?: number, defaultCheck?: number[] }} meta
 */
export function createCodeTools(ws, driver, meta = {}, { openBaseline, frameMemo = true } = /** @type {{ openBaseline?: () => Promise<any>, frameMemo?: boolean }} */ ({})) {
  /** 修改前（任务开始时）的页面：第一次需要对照时才打开。 */
  let baseline = null;
  const baselineDriver = async () => (baseline ??= openBaseline ? await openBaseline() : null);
  let dirty = false;
  let editSeq = 0;
  /** 这次任务改过文件（没改过就不用和修改前比） */
  let dirtyEver = false;
  /** @type {Map<string, { edit: number, count: number }>} */
  const seenFrames = new Map();
  const fps = meta.fps ?? driver.fps ?? 60;
  const duration = meta.duration ?? driver.duration ?? null;

  async function freshPage() { if (dirty) { await driver.reload(); dirty = false; } }

  async function outline() {
    const { files, linked } = ws.listFiles();
    await freshPage();
    const runtime = await driver.globals(['__scenes', 'SCENES']);
    const table = /** @type {any[]} */ (Array.isArray(runtime.__scenes) ? runtime.__scenes : Array.isArray(runtime.SCENES) ? runtime.SCENES : []);
    /** @type {any[]} */
    let scenes = table.slice(0, 80).map((s) => ({ id: String(s.id ?? s.name ?? ''), t0: Number(s.t0 ?? s.start ?? s.s), t1: Number(s.t1 ?? s.end ?? s.e) })).filter((s) => Number.isFinite(s.t0));
    /** @type {string[]} */
    const anchors = [];
    const located = [];
    for (const f of files) {
      if (f.tier === 'core' || !/\.(m?js|html)$/.test(f.path) || f.bytes > 400_000) continue;
      const lines = readFileSync(join(ws.root, f.path), 'utf8').split('\n');
      lines.forEach((line, i) => {
        const sc = /new\s+Scene\(\s*([\d.]+)\s*,\s*([\d.]+)/.exec(line);
        if (sc) located.push({ id: `${f.path}:${i + 1}`, file: f.path, line: i + 1, t0: Number(sc[1]), t1: Number(sc[2]) });
        const obj = /\bid\s*:\s*['"]([\w-]+)['"]/.exec(line);
        if (obj && /\b(t0|draw|start)\b/.test(lines.slice(i, i + 3).join(' '))) {
          const t0 = /\bt0\s*:\s*([^,}]+)/.exec(lines.slice(i, i + 3).join(' '));
          located.push({ id: obj[1], file: f.path, line: i + 1, t0expr: t0 ? t0[1].trim().slice(0, 40) : undefined });
        }
        for (const m of line.matchAll(/\bw\(\s*['"]([^'"]{1,16})['"]/g)) if (anchors.length < 60 && !anchors.includes(m[1])) anchors.push(m[1]);
      });
    }
    if (scenes.length) scenes = scenes.map((s) => ({ ...s, ...(located.find((l) => l.id === s.id) ? { file: located.find((l) => l.id === s.id).file, line: located.find((l) => l.id === s.id).line } : {}) }));
    else scenes = located.slice(0, 80);
    return {
      contract: { protocol: driver.protocol, width: driver.view.width, height: driver.view.height, fps, duration },
      files: files.map((f) => `${f.path} [${f.tier}] ${f.lines}行 ${Math.round(f.bytes / 1024)}KB${f.minified ? ' 压缩' : ''}`),
      linked_readonly: linked.slice(0, 30),
      scenes,
      anchors,
      note: anchors.length ? '代码里用 w(\'词\') 这类词锚把画面对到台词时间；改时间优先改词锚或偏移，不要直接写死秒数。' : undefined,
    };
  }

  async function materials(/** @type {any} */ input) {
    await freshPage();
    const own = join(ws.root, STATE_DIR, 'narration.json'); // C10 的 narration（客户端识别后写入）
    const g = await driver.globals(['SUBS', 'SUBG', 'CHARS', 'TL', 'FACE', 'MEDIA', 'WALL']);
    const offset = Math.max(0, Math.floor(input.offset ?? 0));
    /** @type {{text:string, start:number, end:number, en?:string, words?:{text:string,start:number,end:number}[]}[]} */
    let sentences = [];
    const subs = Array.isArray(g.SUBS) ? g.SUBS : staticArray(['data/subs.js', 'subs.js', 'data/subs.json', 'src/subs.js']);
    if (existsSync(own)) sentences = JSON.parse(readFileSync(own, 'utf8')).sentences ?? [];
    else if (Array.isArray(subs)) sentences = subs.map((s) => ({ text: s.zh ?? s.text ?? '', en: s.en, start: Number(s.s ?? s.t0 ?? s.start), end: Number(s.e ?? s.t1 ?? s.end),
      words: Array.isArray(s.chars) ? s.chars.filter((c) => c[1] != null).map((c) => ({ text: c[0], start: c[1], end: c[2] })) : undefined }));
    if (input.kind === 'narration') {
      if (!sentences.length) return '这个工程没有找到逐句台词。';
      const rows = sentences.slice(offset).map((s, i) => `${offset + i + 1}. [${round(s.start)}–${round(s.end)}] ${s.text}${s.en ? ` | ${s.en}` : ''}`);
      return `共 ${sentences.length} 句。\n${rows.join('\n')}`;
    }
    if (input.kind === 'words') {
      const from = Number(input.from ?? 0), to = Number(input.to ?? from + 10);
      const words = sentences.flatMap((s) => s.words ?? []).filter((w) => w.end >= from && w.start <= to);
      return words.length ? words.map((w) => `${w.text}@${round(w.start)}`).join(' ') : '这个时间段没有逐字时间。';
    }
    if (input.kind === 'beats') { const tl = g.TL ?? staticObject(['data/tl.js', 'tl.js', 'work/tl.json']); return tl ?? '这个工程没有配乐时间线（TL）。'; }
    if (input.kind === 'media') {
      const m = g.MEDIA ?? staticObject(['data/media.js', 'media.js']) ?? {};
      const rows = Object.entries(m).map(([k, v]) => `${k}: ${typeof v === 'object' && v ? Object.entries(v).filter(([kk]) => kk !== 'dir').map(([kk, vv]) => `${kk}=${vv}`).join(' ') : String(v)}`);
      return rows.length ? rows.join('\n') : '这个工程没有素材清单（MEDIA）。';
    }
    if (input.kind === 'faces') {
      const face = g.FACE ?? staticObject(['data/face.js', 'face.js']);
      if (!face) return '这个工程没有人物位置（FACE）。';
      return Object.fromEntries(Object.entries(face).slice(0, 6).map(([k, v]) => [k, Array.isArray(v) ? { samples: v.length, first: v.slice(0, 3) } : v]));
    }
    return '未知类型。';
  }

  /** 修改前就有的问题按 时间点+类型 记下来；检查结果只把新增的算作问题（原工程自带的问题不该让模型去修，也不算它改坏的）。 */
  const baselineIssues = new Map();
  async function checkAgainstBaseline(/** @type {number[]} */ at, /** @type {any} */ opts) {
    const now = await renderCheck(driver, at, opts);
    const base = await baselineDriver().catch(() => null);
    if (!base) return now;
    const need = at.filter((t) => !baselineIssues.has(`${opts.flicker === false ? 'q' : 'f'}:${t}`));
    if (need.length) {
      const before = await renderCheck(base, need, opts);
      for (const t of need) baselineIssues.set(`${opts.flicker === false ? 'q' : 'f'}:${t}`, before.issues.filter((i) => Math.abs(i.t - Math.round(t * (meta.fps ?? 60)) / (meta.fps ?? 60)) < 1e-6 || i.t === -1).map((i) => `${i.kind}|${i.t === -1 ? '' : i.detail.replace(/[\d.]+/g, '#')}`));
    }
    const known = new Set(need.length ? [] : []);
    for (const t of at) for (const k of baselineIssues.get(`${opts.flicker === false ? 'q' : 'f'}:${t}`) ?? []) known.add(k);
    const key = (/** @type {any} */ i) => `${i.kind}|${i.t === -1 ? '' : i.detail.replace(/[\d.]+/g, '#')}`;
    const fresh = now.issues.filter((i) => !known.has(key(i)));
    const old = now.issues.length - fresh.length;
    return { ok: fresh.length === 0, issues: fresh, stats: { ...now.stats, ...(old ? { existed_before: `${old} 个问题修改前就有，没有算进去` } : {}) } };
  }

  /** 改动扫描：检查时刻前后各 0.75 秒，和修改前成对比较，找新出现的空白、贴边/出画（只在有修改前页面时）。 */
  async function sweepAround(/** @type {number[]} */ at) {
    if (!dirtyEver || !at.length) return null;
    const base = await baselineDriver().catch(() => null);
    if (!base) return null;
    try { return await motionSweep(driver, base, at, { fps }); } catch { return null; }
  }
  const sweepFields = (/** @type {any} */ sweep) => sweep?.look_at.length
    ? { look_at: sweep.look_at, flagged: sweep.flagged, look_note: '自动扫描在这些时刻发现了修改前没有的问题（look_at / flagged：空白、贴边或出画、字太小、字被裁、字互相压住、人物窗被盖住，以及原来在画面里的字或人物窗现在不见了、淡到看不清）：请用 adudir_render_frames（compare: true）逐个看过，每一类要么改好，要么说明修改前同一时刻就是这样。字或人物窗不见了：除非用户要求删掉或隐藏，否则就是改坏了，先恢复再交付。' }
    : sweep ? { sweep: `已扫描 ${sweep.scanned} 帧，没有新出现的空白或贴边` } : {};

  /** 数据文件里的第一个 JSON 数组 / 对象字面量（`export const X = [...]`、`window.X = {...}`）。 */
  function staticLiteral(/** @type {string[]} */ names, /** @type {'[' | '{'} */ open) {
    for (const name of names) {
      const file = join(ws.root, name);
      if (!existsSync(file)) continue;
      const text = readFileSync(file, 'utf8');
      const at = text.search(open === '[' ? /=\s*\[/ : /=\s*\{/);
      if (at < 0) continue;
      const start = text.indexOf(open, at), end = matchingBracket(text, start);
      if (end < 0) continue;
      try { return JSON.parse(text.slice(start, end + 1)); } catch { /* not plain JSON */ }
    }
    return null;
  }
  const staticArray = (/** @type {string[]} */ names) => staticLiteral(names, '[');
  const staticObject = (/** @type {string[]} */ names) => staticLiteral(names, '{');

  /**
   * @param {string} name
   * @param {any} input
   * @returns {Promise<{ text: string, images?: { t: number, jpeg: Buffer }[], edited?: boolean }>}
   */
  async function execute(name, input) {
    try {
      if (name === 'adudir_code_outline') return { text: clamp(await outline()) };
      if (name === 'adudir_code_search') {
        let found = ws.search(input);
        // 模型常把 a|b 当成「或」写进字面查找：查不到时按正则再查一次，并告诉它
        if (!found.hits.length && !input.regex && /\|/.test(input.pattern ?? '')) { try { found = { ...ws.search({ ...input, regex: true }), note: '按正则查找（pattern 里有 |）' }; } catch { /* invalid regex */ } }
        return { text: clamp(found) };
      }
      if (name === 'adudir_code_read') return { text: clamp(ws.read(input)) };
      if (name === 'adudir_code_edit') {
        const result = ws.edit(input);
        dirty = true;
        dirtyEver = true;
        editSeq++;
        const at = Array.isArray(input.check_times) && input.check_times.length ? input.check_times : meta.defaultCheck ?? [];
        let check = null;
        let sweep = null;
        if (at.length) { await freshPage(); check = await checkAgainstBaseline(at.slice(0, 8), { fps, flicker: false, determinism: false }); sweep = await sweepAround(at.slice(0, 8)); }
        return { text: clamp({ ...result, ...(check ? { check: { ok: check.ok, issues: check.issues.slice(0, 10), ...skippedNote(at, at.slice(0, 8), 8), ...sweepFields(sweep) } } : {}) }), edited: true };
      }
      if (name === 'adudir_materials') return { text: clamp(await materials(input)) };
      if (name === 'adudir_render_check') {
        await freshPage(); const all = input.times ?? [];
        const result = await checkAgainstBaseline(all.slice(0, 24), { fps }), sweep = await sweepAround(all.slice(0, 8));
        return { text: clamp({ ...result, ...skippedNote(all, all.slice(0, 24), 24), ...sweepFields(sweep) }) };
      }
      if (name === 'adudir_render_frames') {
        // 历史里只留最近一组画面：同一批时间点、中间没改过，最多再看一次，再要就提醒它按当时记下的结论继续
        const key = `${input.compare ? 'c' : 'p'}:${(input.times ?? []).map(Number).join(',')}`;
        const seen = frameMemo ? seenFrames.get(key) : undefined;
        if (seen && seen.edit === editSeq && seen.count >= 2) return { text: clamp({ ok: false, code: 'already_seen', error: `这些时间点已经看过 ${seen.count} 次，之后没有修改，画面不会变。请按你看过之后写下的结论继续；要确认别的地方就换时间点，或者先修改再看。` }) };
        seenFrames.set(key, { edit: editSeq, count: seen && seen.edit === editSeq ? seen.count + 1 : 1 });
        await freshPage();
        const base = input.compare ? await baselineDriver() : null;
        if (input.compare && base) {
          const all = (input.times ?? []), at = all.slice(0, 3);
          const before = await captureFrames(base, at, base.view, { maxEdge: COMPARE_FRAME_EDGE }), now = await captureFrames(driver, at, driver.view, { maxEdge: COMPARE_FRAME_EDGE });
          const pairs = at.flatMap((t, i) => [{ ...before[i], label: `${t}s 修改前` }, { ...now[i], label: `${t}s 现在` }]);
          return { text: clamp({ ok: true, frames: pairs.map((p) => p.label), ...skippedNote(all, at, 3), note: `画面在下一条消息里，按「修改前、现在」成对排列。${frameMemo ? KEEP_NOTE : ''}` }), images: pairs };
        }
        const all = input.times ?? [], shots = await captureFrames(driver, all.slice(0, 6), driver.view);
        const noCompare = !input.compare && editSeq > 0 ? { hint: '这次没有和修改前对照；要确认改动是否生效，请用 compare: true（每次最多 3 个时间点）。' } : {};
        return { text: clamp({ ok: true, frames: shots.map((s) => s.t), ...skippedNote(all, all.slice(0, 6), 6), ...noCompare, ...(input.compare ? { note: `没有修改前的画面可对照；画面在下一条消息里。${frameMemo ? KEEP_NOTE : ''}` } : { note: `画面在下一条消息里，按时间顺序排列。${frameMemo ? KEEP_NOTE : ''}` }) }), images: shots };
      }
      return { text: clamp({ ok: false, error: '没有这个工具。' }) };
    } catch (error) {
      if (error instanceof CodeError) return { text: clamp({ ok: false, code: error.code, error: error.message }) };
      return { text: clamp({ ok: false, code: 'tool_failed', error: String(/** @type {any} */ (error)?.message ?? error).slice(0, 400) }) };
    }
  }

  async function close() { if (baseline) await baseline.close(); }

  return { execute, close, checkAgainstBaseline, definitions: toolDefinitions() };
}
