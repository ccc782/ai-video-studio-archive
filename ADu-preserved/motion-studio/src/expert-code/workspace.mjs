/**
 * ADuDir 专家代码模式（C11 code/1）：一个代码工程的本机工作区。
 *
 * 只认工程根目录里的普通文件：路径一律是工程内相对路径（不出现本机绝对路径），符号链接和根目录外的东西只读、不进清单。
 * 每个文件分三层：content（文案、内容表、preset、数据）可改；work（场景代码、样式）可改；core（引擎、宿主、运行时、
 * 第三方库、符号链接进来的共享目录、压缩过的代码）只读。工程根目录的 `.adudir-code.json` 可以用 {core:[], content:[], work:[]}
 * （简单通配：`*` 不跨目录，`**` 跨目录）覆盖默认判断，模板清单将来写在这里。
 *
 * 修改只用「精确字符串替换」：每处 old 必须在当前文本里恰好出现一次，并且要带上读取时拿到的 base（内容 sha256 前 16 位），
 * 文件在这之间被用户或别的程序改过就整次拒绝。每次修改前把原文存进 `.adudir-code/checkpoints/<序号>/`，可以按序号撤销。
 *
 * Reads no Electron module, so `node --test` and the eval runner can use it.
 */
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, linkSync, lstatSync, mkdirSync, readdirSync, readFileSync, readlinkSync, realpathSync, renameSync, rmdirSync, rmSync, statSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import { blobPath, readSealedIndex, writeSealedIndex } from '../adudir-sealed.mjs';

export const STATE_DIR = '.adudir-code';
export const READ_LIMIT = 8 * 1024;
const TEXT_EXT = new Set(['.html', '.htm', '.js', '.mjs', '.cjs', '.css', '.json', '.svg', '.md', '.txt']);
const SKIP_DIRS = new Set(['node_modules', '.git', STATE_DIR, '.adudir-motion', '__pycache__']);
const CORE_DIR = /(^|\/)(lib|libs|vendor|vendors|third[-_]?party|node_modules|engine|runtime|adapter|audio_runtime|brand|fonts)(\/|$)/i;
const CORE_FILE = /(^|\/)(three(\.module)?(\.min)?\.js|gsap(\.min)?\.js|p5(\.min)?\.js|[^/]*\.min\.(js|css)|film\.js|macro_main\.js|auto_runtime\.js|presenter-framing\.js|time-mark\.js)$/i;
const CONTENT_FILE = /(^|\/)(data\/[^/]+\.(js|json)|[^/]*(face|media|tl|wall)\.(js|json)|presets\/[^/]+\.json|[^/]*(subs|chars|captions|content|copy|script|keywords|amounts|themes|cta|config)\.(js|json))$/i;
const MAX_LIST = 400;

export const sha16 = (/** @type {string|Buffer} */ text) => createHash('sha256').update(text).digest('hex').slice(0, 16);

/** `a/**\/b.js`, `src/*.js` → RegExp over posix relative paths. */
export function globToRegExp(/** @type {string} */ glob) {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*' && glob[i + 1] === '*') { re += '.*'; i++; if (glob[i + 1] === '/') i++; }
    else if (c === '*') re += '[^/]*';
    else if (c === '?') re += '[^/]';
    else re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`);
}

export class CodeError extends Error {
  constructor(/** @type {string} */ code, /** @type {string} */ message) { super(message); this.code = code; }
}

/**
 * @param {string} rootDir 工程根目录
 * @param {{ now?: () => number, policy?: { core?: string[], content?: string[], work?: string[] } }} [options]
 *   policy：宿主给的分层规则（桌面端按 Motion 工作区的结构给），优先于工程里的 .adudir-code.json 和默认判断。
 */
export function openWorkspace(rootDir, options = {}) {
  const root = realpathSync(resolve(rootDir));
  const fromFile = readOverrides(root);
  const pick = (/** @type {unknown} */ v) => (Array.isArray(v) ? v.filter((g) => typeof g === 'string').map(globToRegExp) : []);
  const overrides = { core: [...pick(options.policy?.core), ...fromFile.core], content: [...pick(options.policy?.content), ...fromFile.content], work: [...pick(options.policy?.work), ...fromFile.work] };
  const now = options.now ?? Date.now;

  /** 相对路径 → 根目录内的真实路径；越界、符号链接、不存在都拒绝。 */
  function locate(/** @type {string} */ rel, { mustExist = true, allowLink = false } = {}) {
    if (typeof rel !== 'string' || !rel || rel.includes('\0') || rel.startsWith('/') || /^[A-Za-z]:/.test(rel)) throw new CodeError('bad_path', '路径必须是工程内的相对路径。');
    const abs = resolve(root, rel);
    if (abs !== root && !abs.startsWith(root + sep)) throw new CodeError('bad_path', '路径不在工程里。');
    const posix = relative(root, abs).split(sep).join('/');
    if (posix.split('/').some((part) => SKIP_DIRS.has(part))) throw new CodeError('bad_path', '这个位置不开放。');
    // 每一级都不能是符号链接（共享素材目录、链到别处的库只读）。
    let cursor = root;
    for (const part of posix.split('/')) {
      cursor = join(cursor, part);
      if (!existsSync(cursor)) { if (mustExist) throw new CodeError('not_found', `没有这个文件：${posix}`); break; }
      if (lstatSync(cursor).isSymbolicLink() && !allowLink) throw new CodeError('read_only', `${posix} 链接到工程外的共享内容，只读。`);
    }
    return { abs, rel: posix };
  }

  function tierOf(/** @type {string} */ rel) {
    for (const tier of /** @type {const} */ (['core', 'content', 'work'])) if (overrides[tier].some((re) => re.test(rel))) return tier;
    if (CORE_DIR.test(rel) || CORE_FILE.test(rel)) return 'core';
    if (CONTENT_FILE.test(rel)) return 'content';
    return 'work';
  }

  /** 工程里可读的文本文件（不进符号链接目录，链接本身作为只读条目列出）。 */
  function listFiles() {
    /** @type {{path:string, tier:string, lines:number, bytes:number, linked?:boolean, minified?:boolean}[]} */
    const files = [];
    /** @type {string[]} */
    const linked = [];
    const walk = (/** @type {string} */ dir) => {
      for (const name of readdirSync(dir).sort()) {
        if (SKIP_DIRS.has(name) || name.startsWith('.')) continue;
        const abs = join(dir, name), rel = relative(root, abs).split(sep).join('/');
        const st = lstatSync(abs);
        if (st.isSymbolicLink()) { linked.push(rel); continue; }
        if (st.isDirectory()) { walk(abs); continue; }
        if (!st.isFile() || !TEXT_EXT.has(extname(name).toLowerCase())) continue;
        if (files.length >= MAX_LIST) continue;
        const text = st.size <= 4 * 1024 * 1024 ? readFileSync(abs, 'utf8') : '';
        const lines = text ? text.split('\n').length : 0;
        const minified = st.size > 20_000 && lines > 0 && st.size / lines > 2_000;
        const tier = tierOf(rel);
        // 一两行的大数据文件（字幕、人脸、素材表）是内容，不是压缩过的引擎代码
        files.push({ path: rel, tier: minified && tier !== 'content' ? 'core' : tier, lines, bytes: st.size, ...(minified && tier !== 'content' ? { minified: true } : {}) });
      }
    };
    walk(root);
    return { files, linked };
  }

  function readText(/** @type {string} */ rel) {
    const { abs, rel: posix } = locate(rel, { allowLink: true });
    const st = statSync(abs);
    if (!st.isFile()) throw new CodeError('not_file', `${posix} 不是文件。`);
    if (!TEXT_EXT.has(extname(posix).toLowerCase())) throw new CodeError('not_text', `${posix} 不是代码或文本文件。`);
    return { abs, rel: posix, text: readFileSync(abs, 'utf8') };
  }

  /**
   * 按行读取，单次不超过 READ_LIMIT 字节；超长的单行截断并注明。
   * @param {{ path: string, start_line?: number, end_line?: number }} req
   */
  function read(req) {
    const { rel, text } = readText(req.path);
    const lines = text.split('\n');
    const finalNewline = text.endsWith('\n');
    if (finalNewline) lines.pop();
    const start = Math.max(1, Math.floor(req.start_line ?? 1));
    const want = Math.min(lines.length, Math.floor(req.end_line ?? lines.length));
    let out = '', end = start - 1, truncatedLine = false;
    for (let n = start; n <= want; n++) {
      let line = lines[n - 1];
      if (line.length > 2_000) { line = `${line.slice(0, 2_000)} …［此行共 ${line.length} 字，后面已省略；需要改这一行时用更长的 old 片段定位］`; truncatedLine = true; }
      const piece = n < lines.length || finalNewline ? `${line}\n` : line;
      if (out.length && Buffer.byteLength(out + piece) > READ_LIMIT) break;
      out += piece; end = n;
    }
    return { path: rel, base: sha16(text), start_line: start, end_line: end, total_lines: lines.length, text: out,
      ...(end < want ? { next_line: end + 1 } : {}), ...(truncatedLine ? { note: '有超长的行被截断。' } : {}) };
  }

  /** 在可读文件里按字面或正则查找，返回 path:line 与片段。 */
  function search(/** @type {{ pattern: string, regex?: boolean, path?: string }} */ req) {
    if (typeof req.pattern !== 'string' || !req.pattern) throw new CodeError('bad_input', '需要 pattern。');
    let re;
    try { re = req.regex ? new RegExp(req.pattern, 'i') : null; } catch { throw new CodeError('bad_input', '正则写法无效。'); }
    const { files } = listFiles();
    const scope = req.path ? files.filter((f) => f.path === req.path || f.path.startsWith(`${req.path.replace(/\/$/, '')}/`)) : files;
    /** @type {string[]} */
    const hits = [];
    let bytes = 0;
    for (const file of scope) {
      if (file.minified) continue;
      const lines = readFileSync(join(root, file.path), 'utf8').split('\n');
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const at = re ? line.search(re) : line.indexOf(req.pattern);
        if (at < 0) continue;
        const from = Math.max(0, at - 80);
        const hit = `${file.path}:${i + 1}: ${from ? '…' : ''}${line.slice(from, at + 160).trim()}`;
        bytes += Buffer.byteLength(hit) + 1;
        if (bytes > READ_LIMIT) return { hits, truncated: true };
        hits.push(hit);
      }
    }
    return { hits, truncated: false };
  }

  let checkpointSeq = nextCheckpointSeq(root);

  /**
   * 精确替换。全部 old 都能唯一定位才写入；写入前存检查点。
   * @param {{ path: string, base: string, edits: { old: string, new: string }[] }} req
   */
  function edit(req) {
    const { abs, rel, text } = readText(req.path);
    locate(rel); // 符号链接只读
    const tier = tierOf(rel);
    const info = listEntry(rel);
    if (tier === 'core' || info?.minified) throw new CodeError('read_only', `${rel} 属于引擎或共享代码，只读。`);
    if (req.base !== sha16(text)) throw new CodeError('stale', `${rel} 在你读取之后变了，请重新读取再改。`);
    if (!Array.isArray(req.edits) || !req.edits.length || req.edits.length > 30) throw new CodeError('bad_input', 'edits 需要 1–30 处修改。');
    let next = text;
    /** @type {[number, number][]} */
    const changed = [];
    for (const [i, e] of req.edits.entries()) {
      if (typeof e?.old !== 'string' || typeof e?.new !== 'string' || !e.old) throw new CodeError('bad_input', `第 ${i + 1} 处修改缺少 old 或 new。`);
      if (e.old === e.new) throw new CodeError('bad_input', `第 ${i + 1} 处修改前后相同。`);
      const at = next.indexOf(e.old);
      if (at < 0) throw new CodeError('no_match', `第 ${i + 1} 处的 old 在文件里找不到（要和读到的原文逐字一致，包括空格和换行）。`);
      if (next.indexOf(e.old, at + 1) >= 0) throw new CodeError('ambiguous', `第 ${i + 1} 处的 old 出现了不止一次，请多带几行上下文让它唯一。`);
      next = next.slice(0, at) + e.new + next.slice(at + e.old.length);
      const line = next.slice(0, at).split('\n').length;
      changed.push([line, line + e.new.split('\n').length - 1]);
    }
    const seq = checkpointSeq++;
    const cpDir = join(root, STATE_DIR, 'checkpoints', String(seq).padStart(4, '0'));
    mkdirSync(join(cpDir, dirname(rel)), { recursive: true });
    writeFileSync(join(cpDir, rel), text);
    writeFileSync(join(cpDir, '.meta.json'), JSON.stringify({ path: rel, before: sha16(text), after: sha16(next), at: now() }));
    const tmp = `${abs}.adudir-tmp`;
    writeFileSync(tmp, next);
    renameSync(tmp, abs);
    return { ok: true, path: rel, base: sha16(next), checkpoint: seq, changed_lines: changed, total_lines: next.split('\n').length };
  }

  /** 撤销到某个检查点之前：按序号倒序恢复这之后的每一次修改（文件当前内容必须是那次修改之后的样子）。 */
  function undo(/** @type {number} */ seq) {
    const dir = join(root, STATE_DIR, 'checkpoints');
    if (!existsSync(dir)) throw new CodeError('not_found', '没有可撤销的修改。');
    const all = readdirSync(dir).filter((n) => /^\d{4}$/.test(n)).map(Number).filter((n) => n >= seq).sort((a, b) => b - a);
    if (!all.length) throw new CodeError('not_found', '没有这个检查点。');
    /** @type {string[]} */
    const restored = [];
    for (const n of all) {
      const cp = join(dir, String(n).padStart(4, '0'));
      const meta = JSON.parse(readFileSync(join(cp, '.meta.json'), 'utf8'));
      const { abs } = locate(meta.path);
      if (sha16(readFileSync(abs, 'utf8')) !== meta.after) throw new CodeError('stale', `${meta.path} 在那次修改之后又被改过，不能自动撤销。`);
      writeFileSync(abs, readFileSync(join(cp, meta.path)));
      renameSync(cp, `${cp}.undone-${now()}`);
      restored.push(meta.path);
    }
    return { ok: true, restored };
  }

  function listEntry(/** @type {string} */ rel) { return listFiles().files.find((f) => f.path === rel); }

  return { root, locate, tierOf, listFiles, read, search, edit, undo, readText };
}

function readOverrides(/** @type {string} */ root) {
  const empty = { core: [], content: [], work: [] };
  const file = join(root, '.adudir-code.json');
  if (!existsSync(file)) return empty;
  try {
    const raw = JSON.parse(readFileSync(file, 'utf8'));
    const pick = (/** @type {unknown} */ v) => (Array.isArray(v) ? v.filter((g) => typeof g === 'string').map(globToRegExp) : []);
    return { core: pick(raw.core), content: pick(raw.content), work: pick(raw.work) };
  } catch { return empty; }
}

function nextCheckpointSeq(/** @type {string} */ root) {
  const dir = join(root, STATE_DIR, 'checkpoints');
  if (!existsSync(dir)) return 1;
  const nums = readdirSync(dir).map((n) => Number.parseInt(n, 10)).filter(Number.isFinite);
  return nums.length ? Math.max(...nums) + 1 : 1;
}

/**
 * 删除快照：快照里重建的链接（如 assets/ref/<id> 指向用户的素材文件夹）只摘掉链接本身，绝不进入链接目标。
 * 不能用 rmSync 递归：Electron 45 自带的 Node 在 Windows 上会顺着目录链接删掉目标里的文件。路径不存在时什么也不做。
 */
export function removeSnapshot(/** @type {string} */ target) {
  const st = lstatSync(target, { throwIfNoEntry: false });
  if (!st) return;
  if (st.isSymbolicLink()) { try { unlinkSync(target); } catch { rmdirSync(target); } return; }
  if (!st.isDirectory()) { rmSync(target, { force: true }); return; }
  for (const name of readdirSync(target)) removeSnapshot(join(target, name));
  rmdirSync(target);
}

/**
 * 快照里重建一个链接。用户反馈 B261120-48 / -52 / -53（Windows，compare 一直报「EPERM: operation not permitted, symlink …
 * assets\\ref\\r1」）：Windows 的普通用户不能建符号链接。在 Windows 上，指向文件夹的用 junction（不需要权限；
 * removeSnapshot 只拆链接、不顺着进去删，同 removeTree 的规矩），指向文件的用硬链接，跨盘就复制。建不出来就跳过这一个
 * （返回 false）：「修改前」那一帧少了它，但对照照样做，不让整个 compare 失败。
 * @param {string} abs @param {string} to @returns {boolean}
 */
export function relinkInSnapshot(abs, to, platform = process.platform) {
  try {
    if (platform !== 'win32') { const said = readlinkSync(abs); symlinkSync(said.startsWith('/') ? said : realpathSync(abs), to); return true; }
    const real = realpathSync(abs);
    if (statSync(real).isDirectory()) symlinkSync(real, to, 'junction');
    else { try { linkSync(real, to); } catch { copyFileSync(real, to); } }
    return true;
  } catch { return false; }
}

/**
 * 修改前的快照：把工程目录镜像到 dest，代码和文本文件复制（≤4MB），其余文件（媒体、字体）硬链接，原有的符号链接照原样重建。
 * 用来渲染「修改前」的画面做对照；快照只读，用完删掉。
 */
export function snapshotBaseline(/** @type {string} */ rootDir, /** @type {string} */ dest) {
  const root = realpathSync(resolve(rootDir));
  removeSnapshot(dest);
  mkdirSync(dest, { recursive: true });
  let copied = 0, linked = 0;
  const walk = (/** @type {string} */ dir, /** @type {string} */ out) => {
    for (const name of readdirSync(dir)) {
      if (name === STATE_DIR || name === '.adudir-motion' || name === '.git' || name === 'node_modules') continue;
      const abs = join(dir, name), to = join(out, name), st = lstatSync(abs);
      if (st.isSymbolicLink()) { if (relinkInSnapshot(abs, to)) linked++; }
      else if (st.isDirectory()) { mkdirSync(to); walk(abs, to); }
      else if (st.isFile() && TEXT_EXT.has(extname(name).toLowerCase()) && st.size <= 4 * 1024 * 1024) { copyFileSync(abs, to); copied++; }
      // 媒体用硬链接（同一块盘上不占空间，引擎的服务也当普通文件读；它不跟随指向文件夹外的符号链接），跨盘就复制
      else if (st.isFile()) { try { linkSync(abs, to); } catch { copyFileSync(abs, to); } linked++; }
    }
  };
  walk(root, dest);
  /* C19 phase 2 (c5 11-12, 对比评测 第 35 例): a closed template's files are not on disk; the mark keeps where they pointed
     (its sealed index, the mounted instances only) and their sealed blobs linked — never a plaintext — so the mark is
     drawn as it was, each file read from the desktop's memory as the project's are (closed-tool-host allows the mark) */
  const index = readSealedIndex(root);
  if (index) {
    const active = Object.fromEntries(Object.entries(index.active).filter(([, id]) => index.instances[id]));
    const instances = Object.fromEntries(Object.values(active).map((id) => [id, index.instances[id]]));
    for (const [id, instance] of Object.entries(instances)) for (const file of Object.values(instance.files)) {
      const from = blobPath(root, id, file.blob), to = blobPath(dest, id, file.blob);
      mkdirSync(dirname(to), { recursive: true });
      try { linkSync(from, to); } catch { copyFileSync(from, to); }
      linked++;
    }
    writeSealedIndex(dest, { ...index, active, instances });
  }
  return { copied, linked };
}
