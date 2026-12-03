// @ts-check
/**
 * ADuDir (C16, adudir-83 and c5 11-09): what costs the person credits through `adu-motion get` (a voice-over, a
 * recognition of speech, a subtitle translation) is priced first, kept under `--max-total` (over it: refused, nobody
 * asked), and asked of the person (C15: the desktop shows the question) unless `--yes` says they agreed already. An
 * assistant (the deep production MCP tools) never passes --yes and always a --max-total.
 *
 * Prices (c5): a voice-over line as MotionGit quotes it (a quote is free); recognition 5 credits a started minute,
 * exact, said before the speech is uploaded; translation an estimate (chat is not quoted), said to be one.
 */
import { execFile } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import { promisify } from 'node:util';
import { asrContext, normalizeAsrTerms, parseTemplateGlossary } from '../../src/adudir-asr-context.mjs';
import { asrCredits, translateCredits } from './providers/motiongit.mjs';
import { captionPath } from '../../src/adudir-media-captions.mjs';

const run = promisify(execFile);

/** The verbs that are priced and asked first. */
export const PAID_VERBS = new Set(['tts', 'asr']);

/** Paid generations priced by the provider's own quote inside the run (get.mjs ctx.priced): a picture, a clip. */
export const GENERATED_VERBS = new Set(['image', 'video']);

/**
 * What to do when no ADu Director window shows the project to ask the person in: run it again with --yes once they
 * agreed; or, for a caller that never passes --yes (the deep production tools, ADUDIR_GET_NO_YES=1, adudir-83), have
 * them open the project in ADu Director and try again.
 */
export function askAgainSaid() {
  return process.env.ADUDIR_GET_NO_YES === '1'
    ? 'Ask the person to open this project in ADu Director (the question about spending shows there), then try again.'
    : 'Ask the person; once they agree, run the same command again with --yes.';
}

/** `--max-total`, read: a number of credits, or null when not given. @param {unknown} value */
export function maxTotal(value) {
  if (value === undefined || value === null || value === true) return null;
  const n = Number(Array.isArray(value) ? value.at(-1) : value);
  if (!(Number.isFinite(n) && n >= 0)) throw Object.assign(new Error('--max-total is a number of credits (0 or more)'), { code: 2 });
  return n;
}

/** Refused before anyone is asked: the price is over the cap the caller set. @param {number} credits @param {number | null} max @param {boolean} estimated */
export function overMax(credits, max, estimated) {
  if (max === null || credits <= max) return null;
  return `This would cost ${estimated ? 'about ' : ''}${credits} credits, more than --max-total ${max}: it did not run and nothing was charged. Ask the person whether to spend more, then run it again with a higher --max-total.`;
}

/**
 * What the person is asked (C15): the title and body the desktop shows as they are (frontend use-motion-spend-asks.ts).
 * @param {{ kind: 'tts' | 'asr' | 'translate', credits: number, estimated: boolean, lines?: number, ids?: string[], seconds?: number, language?: string, provider?: string }} o
 */
export function paidSpend({ kind, credits, estimated, lines, ids, seconds, language, provider = 'MotionGit' }) {
  const cost = `${estimated ? '约 ' : ''}${credits} 积分`;
  const shown = (ids ?? []).slice(0, 12).join('、') + ((ids?.length ?? 0) > 12 ? ` 等 ${ids?.length} 句` : '');
  const what = kind === 'tts' ? { title: `配音 ${lines ?? 1} 句？`, body: `${shown ? `要配的句子：${shown}。` : ''}会从你的 MotionGit 账户扣 ${cost}。`, allowLabel: `配音（${cost}）` }
    : kind === 'asr' ? { title: '识别这段口播？', body: `${seconds ? `${Math.ceil(seconds)} 秒的录音，` : ''}只上传声音（不传画面），得到逐字字幕。会从你的 MotionGit 账户扣 ${cost}，识别失败会退回。`, allowLabel: `识别（${cost}）` }
      : { title: `翻译字幕${language ? `成 ${language}` : ''}？`, body: `${lines ?? 0} 句字幕。会从你的 MotionGit 账户扣${estimated ? '，这是估算，以实际为准' : ''}：${cost}。`, allowLabel: `翻译（${cost}）` };
  return { kind, provider, ...what, denyLabel: '不用了', maxCredits: credits, estimatedCredits: estimated ? credits : null, ...(ids?.length ? { ids: ids.slice(0, 200) } : {}), ...(lines ? { lines } : {}), ...(seconds ? { seconds: Math.ceil(seconds) } : {}) };
}

/** A media file's length in seconds (ffprobe), or null. @param {string} file */
export async function mediaSeconds(file) {
  try {
    const { stdout } = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { timeout: 30_000 });
    const s = Number(String(stdout).trim());
    return Number.isFinite(s) && s > 0 ? s : null;
  } catch { return null; }
}

/** What recognising this recording costs, exactly. @param {string} file */
export async function asrPrice(file) {
  const seconds = await mediaSeconds(file);
  if (seconds === null) throw new Error(`could not read how long ${basename(file)} is`);
  return { credits: asrCredits(seconds), seconds, estimated: false };
}

/** What translating these lines likely costs (an estimate). @param {readonly string[]} lines */
export function translatePrice(lines) {
  const chars = lines.reduce((n, l) => n + [...String(l)].length, 0);
  return { credits: translateCredits(chars), estimated: true, chars };
}

/**
 * The hint for recognising `src` in the project (C10, the desktop's own order and limit: adudir-asr-context.mjs): the
 * person's proper nouns (.adudir-motion/asr-terms.txt and `--terms`), the template glossaries the project opened
 * (.adudir-motion/templates/<id>/guide.json), the project's name, then its voice-over script and the subtitles already
 * there (other recordings'). And the glossaries' known mishearings, put right after.
 * @param {string} root @param {string} src @param {{ terms?: string }} [o]
 */
export function asrHint(root, src, { terms } = {}) {
  const read = (/** @type {string} */ rel) => { try { return readFileSync(join(root, rel), 'utf8'); } catch { return ''; } };
  const own = normalizeAsrTerms([read('.adudir-motion/asr-terms.txt'), terms ?? ''].join('\n'));
  /** @type {string[]} */
  const glossary = [];
  /** @type {Record<string, string[]>} */
  const heard = {};
  const templates = join(root, '.adudir-motion', 'templates');
  for (const id of existsSync(templates) ? readdirSync(templates) : []) {
    let parsed = null;
    try { parsed = parseTemplateGlossary(JSON.parse(readFileSync(join(templates, id, 'guide.json'), 'utf8'))); } catch { /* none */ }
    for (const t of parsed?.terms ?? []) if (!glossary.includes(t)) glossary.push(t);
    for (const [t, v] of Object.entries(parsed?.heard ?? {})) heard[t] = [...new Set([...(heard[t] ?? []), ...v])];
  }
  /** @type {string[]} */
  const texts = [];
  try {
    const script = JSON.parse(read('voice/script.json') || '[]');
    for (const l of Array.isArray(script) ? script : []) if (typeof l?.text === 'string') texts.push(l.text);
  } catch { /* none */ }
  const self = captionPath(src);
  const walk = (/** @type {string} */ dir, depth = 0) => {
    if (depth > 4 || texts.join('').length > 4000) return;
    for (const entry of existsSync(dir) ? readdirSync(dir, { withFileTypes: true }) : []) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path, depth + 1);
      else if (entry.name.endsWith('.vtt') && relative(root, path).split('\\').join('/') !== self && statSync(path).size < 200_000) {
        for (const line of readFileSync(path, 'utf8').split('\n')) if (line.trim() && !/-->|^WEBVTT|^NOTE|^\d+$/.test(line.trim())) texts.push(line.trim());
      }
    }
  };
  walk(join(root, 'assets'));
  return { context: asrContext(basename(root).replace(/-[0-9a-f]{8}$/i, ''), texts, { terms: own, glossary }), heard };
}
