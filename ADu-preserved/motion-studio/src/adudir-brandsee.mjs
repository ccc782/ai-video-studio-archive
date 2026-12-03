// ADuDir EP41 (a4 report P0 ②, contract C15): `adu-motion audit --look`, pictures that look like a screenshot of
// software but say nothing of whose it is, looked at by MotionGit (`motion.brandsee`, Aripu brandsee/1): is it another
// company's tool's interface? Paid from the person's linked MotionGit account, about a credit a picture, only for what
// was looked at.
//
// The person agrees every time (DECISIONS 27): the quote names how many pictures and what they may cost, and is asked
// of the person in ADu Director (the desktop app or a Studio page showing the project) with "pictures may show faces
// or private things"; nothing is uploaded before they agree, and there is no "do not ask again". Pictures leave as
// small JPEGs (≤120 KB, ≤1600 px, ≤1.15 MP), are not kept by MotionGit, and only the words come back.
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

export const BRANDSEE = { capability: 'motion.brandsee', model: 'aripu-1', profile: 'motiongit.brandsee-request/1' };
const PER_ORDER = 40, MAX_PICTURES = 120, MAX_BYTES = 120 * 1024, MAX_SIDE = 1600, MAX_PIXELS = 1_100_000;
const TERMINAL = new Set(['succeeded', 'partially_succeeded', 'failed', 'cancelled', 'reconciling']);

const run = (bin, argv) => new Promise((ok, fail) => execFile(bin, argv, { maxBuffer: 64 * 1024 * 1024, windowsHide: true }, (e, so, se) => (e ? fail(new Error(String(se || e.message).trim().slice(-300))) : ok(String(so)))));

/** A picture as MotionGit takes it: a JPEG within the limits, as base64. */
export async function brandseeJpeg(file) {
  const dir = await mkdtemp(join(tmpdir(), 'adudir-brandsee-'));
  try {
    const [w, h] = (await run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', file])).trim().split(',').map(Number);
    if (!(w > 0 && h > 0)) throw new Error('its size could not be read');
    let s = Math.min(1, MAX_SIDE / Math.max(w, h), Math.sqrt(MAX_PIXELS / (w * h)));
    for (let tries = 0; tries < 6; tries++, s *= 0.8) {
      const W = Math.max(2, Math.floor((w * s) / 2) * 2), H = Math.max(2, Math.floor((h * s) / 2) * 2);
      for (const q of [3, 6, 10, 16, 24]) {
        const out = join(dir, `${tries}-${q}.jpg`);
        await run('ffmpeg', ['-v', 'error', '-y', '-i', file, '-frames:v', '1', '-vf', `scale=${W}:${H}`, '-q:v', String(q), out]);
        const bytes = await readFile(out);
        if (bytes.length <= MAX_BYTES) return bytes.toString('base64');
      }
    }
    throw new Error('it could not be made small enough');
  } finally { await rm(dir, { recursive: true, force: true }); }
}

/** The credits a finished task took (its captured charges), or null when it does not say. */
const creditsOf = (task) => {
  if (task?.billing_status === 'released' || task?.billing_status === 'refunded') return 0;
  const rows = Array.isArray(task?.billing?.transactions) ? task.billing.transactions.filter((r) => r?.kind === 'capture' && Number.isFinite(r?.amount) && r.amount > 0) : [];
  return rows.length ? rows.reduce((a, r) => a + r.amount, 0) : null;
};

/**
 * Look at pictures (`[{ file, source }]`): quote, ask the person, upload, wait. `{ looked, failed, credits, lines }`:
 * `looked` the answers by source, `lines` what to tell (why nothing happened, what it cost).
 * @param {{ file: string, source: string }[]} pictures
 * @param {{ root: string, key: string | null, base: string, ask: (spend: object) => Promise<'allow' | 'deny' | 'timeout' | null>, say?: (line: string) => void, signal?: AbortSignal }} o
 */
export async function lookAt(pictures, { root, key, base, ask, say, signal = new AbortController().signal }) {
  const lines = [];
  /* what was looked at before (the same file, unchanged) is not sent or paid for again */
  const cacheFile = join(root, '.adudir-motion', 'cache', 'audit', 'brandsee.json');
  const cache = await readFile(cacheFile, 'utf8').then((t) => JSON.parse(t)).catch(() => ({}));
  const stampOf = async (file) => { try { const st = await stat(file); return `brandsee-v1:${st.size}:${Math.round(st.mtimeMs)}`; } catch { return null; } };
  const send = async (path, init = {}) => {
    const res = await fetch(`${base}${path}`, { ...init, redirect: 'error', signal, headers: { authorization: `Bearer ${key}`, ...(init.body ? { 'content-type': 'application/json' } : {}), ...init.headers } });
    const text = await res.text();
    if (!res.ok) throw Object.assign(new Error(`MotionGit answered ${res.status}: ${text.split(key).join('•••').slice(0, 300)}`), { status: res.status });
    return text ? JSON.parse(text) : {};
  };
  const quoteFor = (images) => send('/api/v1/quotes', { method: 'POST', body: JSON.stringify({ capability: BRANDSEE.capability, model: BRANDSEE.model, input: { profile: BRANDSEE.profile, language: 'zh', images } }) });
  /* the rules MotionGit judges by now (a quote is free): an answer given under other rules is looked at again (c5) */
  const rulesOf = (q) => (typeof q?.rules_version === 'string' ? q.rules_version : typeof q?.input?.rules_version === 'string' ? q.input.rules_version : null);
  let rules = null;
  if (key && pictures.length) {
    try { rules = rulesOf(await quoteFor(pictures.slice(0, PER_ORDER).map((_, i) => ({ id: `img_${String(i + 1).padStart(3, '0')}` })))); }
    catch (e) { if (e?.status === 401 || e?.status === 403) throw e; /* the cache stands; the run below says what is wrong */ }
  }
  /** @type {Map<string, any>} */
  const remembered = new Map();
  const fresh = [];
  let outdated = 0;
  for (const p of pictures) {
    const st = await stampOf(p.file), had = st && cache[p.file]?.stamp === st ? cache[p.file] : null;
    /* an answer kept before MotionGit said its rules' version is one under the first rules (c5) */
    if (had && (!rules || (had.rules ?? 'brandsee-v1') === rules)) remembered.set(p.source, had.seen);
    else { if (had) outdated++; fresh.push(p); }
  }
  if (remembered.size) lines.push(`${remembered.size} picture(s) looked at before, unchanged: their answers kept, nothing paid again${key ? '' : ' (no MotionGit account linked: whether its rules changed is not known)'}`);
  if (outdated) lines.push(`~ MotionGit judges by new rules now (${rules}): ${outdated} picture(s) looked at under the old ones are looked at again`);
  const list = fresh.slice(0, MAX_PICTURES);
  if (fresh.length > MAX_PICTURES) lines.push(`~ only the first ${MAX_PICTURES} of ${fresh.length} pictures are looked at in one run`);
  if (!list.length) return { looked: remembered, failed: [], credits: 0, lines: [...lines, ...(remembered.size ? [] : ['nothing to look at: no picture looks like an unnamed screenshot'])] };
  if (!key) return { looked: remembered, failed: [], credits: 0, lines: [...lines, '! no MotionGit account is linked: link one in ADu Director (Settings → Account), then run audit --look again. Nothing was sent.'] };
  const ids = list.map((_, i) => `img_${String(i + 1).padStart(3, '0')}`);
  const orders = [];
  for (let i = 0; i < list.length; i += PER_ORDER) orders.push(ids.slice(i, i + PER_ORDER));
  /* quotes: the ids alone, no pictures */
  const quotes = [];
  for (const order of orders) {
    const q = await quoteFor(order.map((id) => ({ id })));
    if (typeof q?.quote_id !== 'string' || !Number.isSafeInteger(q?.max_credits)) throw new Error('MotionGit answered the quote without an id or a limit');
    quotes.push(q);
  }
  const most = quotes.reduce((a, q) => a + q.max_credits, 0);
  const about = quotes.every((q) => Number.isFinite(q.estimated_credits)) ? quotes.reduce((a, q) => a + q.estimated_credits, 0) : null;
  const answer = await ask({
    kind: 'look', provider: 'MotionGit', model: 'brandsee', images: list.length, estimatedCredits: about, maxCredits: most,
    title: `看图检查：${list.length} 张像软件界面的截图`,
    body: `${outdated ? `判定规则已更新，之前看过的 ${outdated} 张要按新规则重新看。` : ''}把这 ${list.length} 张图交给 MotionGit 看是不是别家工具的界面。画面可能包含人脸或私人信息；图片不在服务端保存，只回文字结果。`,
    allowLabel: '同意并上传', denyLabel: '不用了',
  });
  if (answer === null) return { looked: remembered, failed: [], credits: 0, lines: [...lines, '! nobody has this project open in ADu Director to agree to it: open it there (the desktop app, or adu-motion open) and run audit --look again. Nothing was sent or charged.'] };
  if (answer !== 'allow') return { looked: remembered, failed: [], credits: 0, lines: [...lines, `the person ${answer === 'deny' ? 'said no' : 'did not answer'}: nothing was sent or charged`] };
  /* the pictures, after the go-ahead */
  const b64 = new Map();
  for (const [i, p] of list.entries()) {
    say?.(`making picture ${i + 1} of ${list.length} small enough to send…`);
    try { b64.set(ids[i], await brandseeJpeg(p.file)); } catch (e) { lines.push(`~ ${p.source}: not sent (${e.message})`); }
  }
  /** @type {Map<string, any>} */
  const looked = new Map(remembered);
  const failed = [];
  let credits = 0, unknownCredits = false;
  for (const [n, order] of orders.entries()) {
    const sendable = order.filter((id) => b64.has(id));
    if (!sendable.length) continue;
    /* the structure must be the quote's: an order with a picture that could not be made is quoted again without it */
    const q = sendable.length === order.length ? quotes[n] : await quoteFor(sendable.map((id) => ({ id })));
    say?.(`MotionGit is looking at ${sendable.length} picture${sendable.length > 1 ? 's' : ''}…`);
    const body = { capability: BRANDSEE.capability, model: BRANDSEE.model, quote_id: q.quote_id, max_credits: q.max_credits,
      input: { profile: BRANDSEE.profile, language: 'zh', consent: 'user_confirmed', images: sendable.map((id) => ({ id, image_b64: b64.get(id) })) } };
    const idem = `adudir-brandsee-${createHash('sha256').update(`${root}\0${q.quote_id}`).digest('hex').slice(0, 40)}`;
    const accepted = await send('/api/v1/generations', { method: 'POST', body: JSON.stringify(body), headers: { 'idempotency-key': idem } });
    if (!accepted?.task_id) throw new Error('MotionGit took the pictures without a task id');
    let task;
    for (let polls = 0; ; polls++) {
      task = await send(`/api/v1/tasks/${encodeURIComponent(String(accepted.task_id))}`);
      if (TERMINAL.has(task?.status) || polls > 400) break;
      await new Promise((r) => setTimeout(r, 1500));
    }
    const c = creditsOf(task);
    if (c == null) unknownCredits = true; else credits += c;
    const result = task?.brandsee && task.brandsee.type === 'brandsee' ? task.brandsee : null;
    if (!result) { failed.push(...sendable); lines.push(`~ MotionGit could not look at ${sendable.length} picture(s) (${task?.status ?? 'no answer'}${task?.error?.code ? `: ${task.error.code}` : ''})`); continue; }
    for (const id of sendable) {
      const r = result.images?.[id];
      const p = list[ids.indexOf(id)];
      if (r && typeof r === 'object') { looked.set(p.source, r); const st = await stampOf(p.file); if (st) cache[p.file] = { stamp: st, seen: r, rules: typeof result.rules_version === 'string' ? result.rules_version : rules }; } else failed.push(id);
    }
  }
  await mkdir(dirname(cacheFile), { recursive: true }).then(() => writeFile(cacheFile, JSON.stringify(cache))).catch(() => {});
  lines.push(`looked at by MotionGit now: ${looked.size - remembered.size} of ${list.length} picture(s)${failed.length ? `, ${failed.length} could not be` : ''}; ${unknownCredits ? `${credits}+ credits (the account's page says the rest)` : `${credits} credit${credits === 1 ? '' : 's'}`}`);
  return { looked, failed: failed.map((id) => list[ids.indexOf(id)]?.source).filter(Boolean), credits, lines };
}
