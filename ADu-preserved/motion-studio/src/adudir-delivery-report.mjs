// ADuDir (EP41, `render --report`): a delivery report beside the film, for the person and whoever they hand it to: what
// the film is (size, length, rate, loudness), what --verify found, what went into it and where each piece came from
// (the built-in sound and music libraries with their licenses, voices made by MotionGit with their credits, the
// project's own files), which engine drew it and from which version of the project, and a picture of each shot.
// One HTML file, its pictures inside it.
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, join, relative, resolve, sep } from 'node:path';
import { codeDigest, gitCommit, PACKAGE_DIR } from './adudir-code-identity.mjs';
import { fontLicense } from './adudir-font-license.mjs';

const esc = (/** @type {unknown} */ v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] ?? c));
const sha = (/** @type {string} */ file) => createHash('sha256').update(readFileSync(file)).digest('hex');
const KIND = { image: /\.(png|jpe?g|webp|gif|svg|avif)$/i, video: /\.(mp4|mov|m4v|webm|mkv)$/i, audio: /\.(wav|mp3|m4a|aac|flac|ogg|opus)$/i, font: /\.(woff2?|ttf|otf)$/i };
const kindOf = (/** @type {string} */ f) => /** @type {(keyof typeof KIND) | null} */ (Object.keys(KIND).find((k) => KIND[/** @type {keyof typeof KIND} */ (k)].test(f)) ?? null);
const LABEL = { image: '图片', video: '视频', audio: '声音', font: '字体' };

/**
 * Where each media file came from: the built-in sound library or music library (matched by content: same size, then
 * same bytes), a voice MotionGit made (assets/audio/vo, with its records), or the project itself.
 * @param {string[]} files @param {string} root
 */
async function sources(files, root) {
  /** @type {Map<number, { file: string, what: string, license: string, author?: string, link?: string }[]>} */
  const bySize = new Map();
  const add = (/** @type {string} */ file, /** @type {any} */ info) => {
    let size; try { size = statSync(file).size; } catch { return; }
    bySize.set(size, [...(bySize.get(size) ?? []), { file, ...info }]);
  };
  try {
    const { entries } = await import('./adudir-sfx-library.mjs');
    for (const e of entries()) add(resolve(e.dir, e.file), { what: `音效库 · ${e.title ?? e.id}`, license: e.license ?? '未写明', author: e.author, link: e.source_url });
  } catch { /* no library on this machine */ }
  try {
    const { libraryTracks } = await import('./adudir-music-library.mjs');
    for (const t of libraryTracks()) add(t.file, { what: `${t.source === 'mine' ? '自己的曲库' : '曲库'} · ${t.title}`, license: t.license || '未写明' });
  } catch { /* no library */ }
  /* the account's music folders (its rules: music.folders), by content too */
  try {
    const { readRules } = await import('./adudir-rules.mjs');
    /* `@library` is the built-in library, matched above */
    const folders = /** @type {string[]} */ (readRules(root)?.rules?.music?.folders ?? []).filter((f) => typeof f === 'string' && !f.startsWith('@'));
    const walk = (/** @type {string} */ d, depth = 0) => { if (depth > 3) return; let es = []; try { es = readdirSync(d, { withFileTypes: true }); } catch { return; }
      for (const e of es) { const f = join(d, e.name); if (e.isDirectory()) walk(f, depth + 1); else if (KIND.audio.test(e.name)) add(f, { what: `账户配乐目录 · ${relative(folders.find((x) => f.startsWith(x)) ?? d, f)}`, license: '账户自有曲库（账户规则里登记的配乐目录）' }); } };
    for (const folder of folders) walk(folder);
  } catch { /* no rules */ }
  /* the project's own word on where its files came from: SOURCES.json beside composition.html or in assets/, a file's
     or a folder's (ending in /) place → { source, license, author, link }, the longest place that holds a file says */
  /** @type {[string, any][]} */
  const declared = [];
  for (const at of [root, join(root, 'assets')]) {
    try {
      const said = JSON.parse(readFileSync(join(at, 'SOURCES.json'), 'utf8'));
      for (const [place, info] of Object.entries(said ?? {})) if (info && typeof info === 'object') declared.push([resolve(at, place) + (place.endsWith('/') ? sep : ''), info]);
    } catch { /* none */ }
  }
  declared.sort((a, b) => b[0].length - a[0].length);
  const said = (/** @type {string} */ file) => declared.find(([place]) => (place.endsWith(sep) ? file.startsWith(place) : file === place))?.[1] ?? null;
  return files.map((file) => {
    const rel = relative(root, file).split(sep).join('/');
    const own = said(resolve(file));
    if (own) return { file: rel, kind: kindOf(file), what: String(own.source ?? '工程登记'), license: String(own.license ?? '未写明'), author: String(own.author ?? ''), link: String(own.link ?? ''), declared: true };
    let size = -1; try { size = statSync(file).size; } catch { /* gone */ }
    const same = (bySize.get(size) ?? []);
    const digest = same.length ? sha(file) : '';
    const match = same.find((c) => { try { return sha(c.file) === digest; } catch { return false; } });
    if (match) return { file: rel, kind: kindOf(file), what: match.what, license: match.license, author: match.author ?? '', link: match.link ?? '' };
    if (kindOf(file) === 'font') { const f = fontLicense(file); if (f) return { file: rel, kind: 'font', what: `字体自带授权${f.copyright ? ` · ${f.copyright}` : ''}`, license: f.license, author: '', link: f.link ?? '' }; }
    if (/(^|\/)assets\/audio\/vo\//.test(rel)) return { file: rel, kind: kindOf(file), what: '配音（MotionGit 生成）', license: '随账户使用', author: '', link: '' };
    return { file: rel, kind: kindOf(file), what: '工程自带', license: '来源未记录：请确认授权', author: '', link: '' };
  });
}

/** What MotionGit work the project paid for, from its records (.adudir-motion/motiongit-*): by capability. @param {string} root */
function credits(root) {
  const base = join(root, '.adudir-motion');
  /** @type {Map<string, { n: number, credits: number, model: string }>} */
  const by = new Map();
  let dirs = [];
  try { dirs = readdirSync(base).filter((d) => d.startsWith('motiongit-')); } catch { return []; }
  for (const d of dirs) {
    for (const f of readdirSync(join(base, d)).filter((x) => x.endsWith('.json'))) {
      try {
        const r = JSON.parse(readFileSync(join(base, d, f), 'utf8'));
        const q = r.quote ?? {};
        const key = String(q.capability ?? d);
        const was = by.get(key) ?? { n: 0, credits: 0, model: String(q.model ?? '') };
        by.set(key, { n: was.n + 1, credits: was.credits + Number(q.max_credits ?? q.estimated_credits ?? 0), model: was.model || String(q.model ?? '') });
      } catch { /* not a record */ }
    }
  }
  return [...by.entries()].map(([capability, v]) => ({ capability, ...v }));
}

/** The project's own version (its history, .adudir-motion/history), when it has one. @param {string} root */
function projectVersion(root) {
  const dir = join(root, '.adudir-motion', 'history');
  if (!existsSync(dir)) return null;
  const r = spawnSync('git', ['--git-dir', dir, 'log', '-1', '--format=%H%x00%s%x00%cI'], { encoding: 'utf8' });
  if (r.status !== 0 || !r.stdout.trim()) return null;
  const [commit, subject, at] = r.stdout.trim().split('\0');
  return { commit, subject, at };
}

/** A small JPEG of the film at `t`, as a data address. @param {string} film @param {number} t */
function still(film, t) {
  try {
    const jpg = execFileSync('ffmpeg', ['-v', 'error', '-ss', t.toFixed(4), '-i', film, '-frames:v', '1', '-vf', 'scale=320:-2', '-q:v', '5', '-f', 'mjpeg', '-'], { maxBuffer: 8 * 2 ** 20 });
    return `data:image/jpeg;base64,${jpg.toString('base64')}`;
  } catch { return null; }
}

/**
 * Write `<film>.report.html`.
 * @param {{ out: string, root: string, media: any, verified: any, files: string[], loudness?: number | null,
 *   made: { seconds: number, workers: number, workersAsked?: number, workersOverTime?: { t: number, n: number }[], samples: number, frameQuality?: number | null, stack: number, fps: string, subtitles: boolean, range: [number, number] | null },
 *   browser: string, ffmpeg: string }} o
 */
/**
 * ADuDir (c5 11-09): the browsers it drew with, as they changed: "2 路" when it had them all along; else what it asked
 * for, what it started with, and when that changed ("要 2 路 · 开工 1 路 · 2 分 10 秒起 2 路").
 * @param {{ workers: number, workersAsked?: number, workersOverTime?: { t: number, n: number }[] }} made
 */
export function lanesSaid(made) {
  const over = made.workersOverTime ?? [];
  const start = over[0]?.n ?? made.workers, asked = made.workersAsked ?? made.workers;
  if (over.length <= 1 && start >= asked) return `${made.workers} 路`;
  const at = (/** @type {number} */ t) => (t < 60 ? `${Math.round(t)} 秒` : `${Math.floor(t / 60)} 分 ${Math.round(t % 60)} 秒`);
  return [`要 ${asked} 路`, `开工 ${start} 路`, ...over.slice(1).map((x) => `${at(x.t)}起 ${x.n} 路`)].join(' · ');
}

export async function deliveryReport({ out, root, media, verified, files, loudness = null, made, browser, ffmpeg }) {
  const engine = { ...(gitCommit(PACKAGE_DIR) ?? { commit: null, subject: null }), digest: codeDigest(),
    version: (() => { try { return JSON.parse(readFileSync(join(PACKAGE_DIR, 'package.json'), 'utf8')).version; } catch { return '?'; } })() };
  const project = projectVersion(root);
  const used = await sources([...new Set(files.filter((f) => kindOf(f) && existsSync(f)))].sort(), root);
  const paid = credits(root);
  const cuts = (verified?.checks ?? []).filter((/** @type {any} */ c) => c.check === 'cut');
  const shots = [0.05, ...cuts.map((/** @type {any} */ c) => c.at - (made.range?.[0] ?? 0) + 0.02)].map((t) => ({ t, src: still(out, t) })).filter((s) => s.src);
  const sound = (verified?.checks ?? []).find((/** @type {any} */ c) => c.check === 'loudness');
  const v = media?.media ?? media ?? {};
  const row = (/** @type {string} */ k, /** @type {unknown} */ val) => `<tr><th>${esc(k)}</th><td>${val}</td></tr>`;
  const html = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>交付报告 · ${esc(basename(out))}</title>
<style>
:root{--ink:#1d1d1f;--mute:#6e6e73;--line:#e5e5ea;--ok:#1a7f37;--bad:#c62828;--bg:#fff}
@media (prefers-color-scheme:dark){:root{--ink:#f2f2f7;--mute:#a1a1a6;--line:#3a3a3c;--ok:#4cc26a;--bad:#ff6b6b;--bg:#1c1c1e}}
body{font:14px/1.6 -apple-system,"PingFang SC",sans-serif;color:var(--ink);background:var(--bg);margin:0 auto;max-width:960px;padding:24px 16px}
h1{font-size:22px;margin:0 0 4px}h2{font-size:16px;margin:28px 0 8px;border-bottom:1px solid var(--line);padding-bottom:4px}
.sub{color:var(--mute)}table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:4px 8px;border-bottom:1px solid var(--line);vertical-align:top}
th{color:var(--mute);font-weight:500;white-space:nowrap;width:1%}.ok{color:var(--ok)}.bad{color:var(--bad)}
.shots{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:8px}.shots figure{margin:0}.shots img{width:100%;border-radius:4px;display:block}
.shots figcaption{color:var(--mute);font-size:12px}code{font:12px ui-monospace,Menlo,monospace}.wrap{word-break:break-all}
</style></head><body>
<h1>交付报告 · ${esc(basename(out))}</h1>
<div class="sub">${esc(new Date().toLocaleString('zh-CN'))} 生成 · ${verified ? (verified.ok ? '<b class="ok">✓ 出片检查全部通过</b>' : verified.usable !== false ? '<b>出片检查有几处可以看一眼，成片可以照常使用</b>' : '<b class="bad">✗ 成片解码有问题，不建议交付</b>') : '未做出片检查（加 --verify）'}</div>

<h2>成片</h2><table>
${row('文件', `<span class="wrap">${esc(out)}</span>`)}
${row('画面', `${esc(v.width)}×${esc(v.height)} · ${esc(v.fps ?? made.fps)} fps · ${esc(v.codec ?? '')} ${esc(v.pixelFormat ?? '')}`)}
${row('时长', `${Number(v.duration ?? 0).toFixed(3)} s · ${esc(v.frames ?? '')} 帧${made.range ? ` · 片段 ${made.range[0]}–${made.range[1]} s` : ''}`)}
${row('声音', sound ? esc(sound.said) : (v.audio?.length ? `${esc(v.audio[0].codec)} ${esc(v.audio[0].sampleRate)} Hz` : '无'))}
${row('完整性', v.decoded === 'incremental' ? '增量校验：每段画完时完整解码一次（复用的段核对当时的 sha256），拼接后检查容器、帧数、时长，拼接点前后各 1 秒和整条声音完整解码' : '整片完整解码')}
${row('截图质量', made.frameQuality == null ? '无损（PNG）' : `JPEG ${made.frameQuality}${made.frameQuality >= 95 ? '（与以往逐像素一致）' : '（肉眼与 95 一致，出片更快）'}`)}
${row('出片方式', `${made.samples > 1 ? `运动模糊 ${made.samples} 次采样${made.stack > 1 ? `（每页 ${made.stack} 份叠加）` : ''}` : '无运动模糊'}${made.subtitles ? ' · 烧录字幕' : ''}${loudness != null ? ` · 响度目标 ${loudness} LUFS` : ''} · ${lanesSaid(made)} · 用时 ${made.seconds.toFixed(0)} s`)}
</table>

<h2>出片检查</h2>${verified ? `<table>${verified.checks.map((/** @type {any} */ c) => row(c.check === 'cut' ? '切点' : c.check === 'black' ? '黑闪' : c.check === 'black-long' ? '长段黑屏' : c.check === 'decode' ? '解码' : c.check === 'loudness' ? '响度' : c.check,
    `<span class="${c.ok ? 'ok' : 'bad'}">${c.ok ? '✓' : '✗'}</span> ${esc(c.said)}`)).join('\n')}</table>` : '<p class="sub">这次没有检查。</p>'}

<h2>镜头</h2><div class="shots">${shots.map((s) => `<figure><img src="${s.src}" alt=""><figcaption>${((made.range?.[0] ?? 0) + s.t).toFixed(2)} s</figcaption></figure>`).join('')}</div>

<h2>素材与授权</h2><p class="sub">${used.length} 个文件；${used.filter((u) => /未记录/.test(u.license)).length ? `<b class="bad">${used.filter((u) => /未记录/.test(u.license)).length} 个来源未记录</b>，可在工程的 SOURCES.json（或 assets/SOURCES.json）里按文件或文件夹写明来源与授权` : '每个文件的来源都已认出'}。</p>
<table><tr><th>文件</th><th>类型</th><th>来源</th><th>授权</th></tr>
${used.map((u) => `<tr><td class="wrap"><code>${esc(u.file)}</code></td><td>${esc(LABEL[/** @type {keyof typeof LABEL} */ (u.kind ?? 'image')] ?? '')}</td><td>${esc(u.what)}${u.author ? ` · ${esc(u.author)}` : ''}${u.link ? ` · <a href="${esc(u.link)}">出处</a>` : ''}</td><td class="${/未记录|not for commercial|非商用/.test(u.license) ? 'bad' : ''}">${esc(u.license)}</td></tr>`).join('\n')}
</table>

<h2>积分</h2>${paid.length ? `<table>${paid.map((p) => row(p.capability === 'tts.speak' ? '配音' : p.capability.startsWith('asr') ? '识别' : p.capability, `${p.n} 次 · 报价上限合计 ${p.credits} 积分${p.model ? ` · ${esc(p.model)}` : ''}`)).join('\n')}</table><p class="sub">按工程里留下的 MotionGit 报价记录统计（实际按交付结算，不超过报价上限）。</p>` : '<p class="sub">工程里没有 MotionGit 的用量记录。</p>'}

<h2>版本</h2><table>
${row('引擎', `motion-studio ${esc(engine.version)} · ${engine.commit ? `<code>${esc(engine.commit.slice(0, 12))}</code> ${esc(engine.subject ?? '')}` : '（安装版，无提交号）'} · 代码摘要 <code>${esc(engine.digest)}</code>`)}
${row('工程', project ? `<code>${esc(project.commit.slice(0, 12))}</code> ${esc(project.subject)} · ${esc(project.at)}` : '工程还没有保存过版本')}
${row('浏览器 / ffmpeg', `${esc(browser)} · ${esc(ffmpeg)}`)}
</table>
</body></html>
`;
  const file = `${out}.report.html`;
  writeFileSync(file, html);
  return { file, engine, project, used, paid };
}
