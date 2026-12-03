// @ts-check
/**
 * ADuDir: MotionGit with the person's linked MotionGit account (the key ADu Director keeps when they link it): its
 * voices and voice-over (`tts.speak`, model volc-tts-2.0), paid with MotionGit credits, timed word by word.
 *
 * The key is read from the linked account's key file each run (ADUDIR_MOTIONGIT_KEY_FILE, else where the app keeps it:
 * <user data>/agent-executor/agents/motiongit.key), so linking or switching the account in the app takes effect at
 * once; it is never written anywhere else. A key pasted in Studio for MotionGit is used the same way.
 *
 * A line is quoted, submitted under a fixed Idempotency-Key (the same model, voice, text, delivery instruction and
 * sample rate: the same key), and its task is polled until its audio is ready. What was quoted and submitted is kept
 * under the project's .adudir-motion/motiongit-tts/, so a run cut short and run again picks up the same task and
 * is not charged twice. `timing: true` returns each word's start and end, which become the line's transcript.
 */
import { createHash, randomUUID } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { call, extOf, fetchFailure, imageSize, landing, madePicture, modelOf, needed, noBalance, notes, number, round, sleep, text, translatedLines, translationAsk, wavSeconds } from './common.mjs';

/** @typedef {import('./contract.mjs').Provider} Provider @typedef {import('./contract.mjs').RunContext} RunContext */

const NAME = 'MotionGit';
const MODEL = 'volc-tts-2.0';
/** 总指挥 11-15 (the person's decision): video generation is not offered yet: not a verb, refused when asked. Pictures are. */
export const VIDEO_OPEN = false;
const ASR_MODEL = 'mg-asr';
const MODELS = { tts: [{ id: MODEL, name: 'MotionGit · 高品质配音 2.0' }], translate: [{ id: 'aripu-1', name: 'MotionGit · Aripu' }], asr: [{ id: ASR_MODEL, name: 'MotionGit · 口播识别' }],
  /* 总指挥 11-15 (免登录, MotionGit Creator API): pictures and clips, paid with the account's credits */
  /* 总指挥 11-15 P2 #6 (测试账户实测): MotionGit's images.generate offers native-image (GPT 2.5 image) only; a quote for
     seedream-4.5 is refused (400 不支持这个模型). Seedream is kept, second, for when it is offered. */
  image: [{ id: 'native-image', name: 'MotionGit · 生图' }, { id: 'seedream-4.5', name: 'MotionGit · Seedream 4.5' }],
  ...(VIDEO_OPEN ? { video: [{ id: 'seedance-2.0', name: 'MotionGit · Seedance 2.0' }] } : {}) };
const SAMPLE_RATE = 48000;
const MAX_TEXT = 2000;
const MAX_INSTRUCTION = 500;
const KEY_RE = /^(?:mg_|mgk_)[A-Za-z0-9_-]+$/;
const TERMINAL = new Set(['succeeded', 'partially_succeeded', 'failed', 'cancelled', 'reconciling']);

/** Where the person's ADu Director data lives (Electron's userData). */
function userData() {
  if (process.env.ADUDIR_USER_DATA) return process.env.ADUDIR_USER_DATA;
  if (process.platform === 'darwin') return join(homedir(), 'Library', 'Application Support', 'ADuDir');
  if (process.platform === 'win32') return join(process.env.APPDATA || join(homedir(), 'AppData', 'Roaming'), 'ADuDir');
  return join(process.env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'ADuDir');
}

/** The linked account's key file. */
export const keyFile = () => process.env.ADUDIR_MOTIONGIT_KEY_FILE?.trim() || join(userData(), 'agent-executor', 'agents', 'motiongit.key');

/**
 * The linked account's key, or null: the same rules as the app (a plain file, not a link, at most 16 KB, the
 * `adu-key:v1` header, an mg_/mgk_ key).
 */
export function accountKey(file = keyFile()) {
  try {
    const info = lstatSync(file);
    if (!info.isFile() || info.size > 16384) return null;
    const raw = readFileSync(file, 'utf8');
    const key = raw.startsWith('adu-key:v1\n') ? raw.slice('adu-key:v1\n'.length).trim() : '';
    return KEY_RE.test(key) ? key : null;
  } catch { return null; }
}

/**
 * motiongit 11-20 (B261118-55: MotionGit's bill showed these calls with no source): who is asking, `adudir/<app version>`,
 * when ADu Director runs the engine (it passes its version as ADUDIR_APP_VERSION). MotionGit only records it (no gate,
 * no price); without the variable (the engine run on its own) nothing is sent, as before.
 * @returns {Record<string, string>}
 */
export function clientHeader() {
  const version = process.env.ADUDIR_APP_VERSION?.trim();
  return version && /^[\w.+-]{1,60}$/.test(version) ? { 'x-motiongit-client': `adudir/${version}` } : {};
}

/** The API's address: https://motiongit.com, or a loopback test server (ADUDIR_MOTION_MOTIONGIT_URL); nothing else gets the key. */
export function apiBase() {
  const value = process.env.ADUDIR_MOTION_MOTIONGIT_URL?.trim();
  if (value) {
    try {
      const u = new URL(value);
      const loopback = u.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname);
      if (!u.username && !u.password && !u.search && !u.hash && (loopback || (u.protocol === 'https:' && u.hostname === 'motiongit.com' && !u.port))) {
        return `${u.origin}${u.pathname.replace(/\/+$/, '')}`.replace(/\/api\/v1$/, '');
      }
    } catch { /* the public address */ }
  }
  return 'https://motiongit.com';
}

/** The fixed key of one line: whatever runs it, however often, it is one operation. @param {Record<string, unknown>} input */
export const operationKey = (input) => `adudir-tts-${createHash('sha256').update(JSON.stringify({ model: MODEL, input })).digest('hex').slice(0, 40)}`;

/** Its words, as get lands them: `{ token, start, end }` in the file's seconds. @param {unknown} narration */
export function wordsOf(narration) {
  const sentences = Array.isArray(/** @type {any} */ (narration)?.sentences) ? /** @type {any[]} */ (/** @type {any} */ (narration).sentences) : [];
  return sentences.flatMap((s) => (Array.isArray(s?.words) ? s.words : []))
    .map((w) => ({ token: text(w?.text), start: number(w?.start), end: number(w?.end) }))
    .filter((w) => w.token && w.start !== null && w.end !== null && /** @type {number} */ (w.end) >= /** @type {number} */ (w.start))
    .map((w) => ({ token: w.token, start: round(/** @type {number} */ (w.start)), end: round(/** @type {number} */ (w.end)) }));
}

/** The voices the person can choose, as `get voice` gives them. */
async function voices(/** @type {Record<string, unknown>} */ args, /** @type {(path: string) => Promise<Response>} */ send) {
  const limit = number(args.limit) ?? 5;
  const language = text(args.language).toLowerCase();
  const query = new URLSearchParams({ model: MODEL, limit: String(Math.min(100, Math.max(1, limit))) });
  const prompt = text(args.prompt);
  if (prompt) query.set('q', prompt);
  if (args.gender === 'm' || args.gender === 'f') query.set('gender', args.gender === 'm' ? 'male' : 'female');
  if (language) query.set('language', language === 'zh' || language.startsWith('zh-') ? 'zh-cn' : language);
  const body = /** @type {any} */ (await (await send(`/api/v1/tts/voices?${query}`)).json());
  const items = /** @type {any[]} */ (Array.isArray(body?.items) ? body.items : []);
  return {
    files: [], index: [],
    receipt: {
      provider: 'motiongit', model: MODEL,
      voices: items.map((v) => ({
        voiceId: text(v.id), name: text(v.name), language: text(v.language_description) || (Array.isArray(v.languages) ? v.languages.join(', ') : ''),
        gender: v.gender === 'male' ? 'm' : v.gender === 'female' ? 'f' : '',
        description: [...(Array.isArray(v.categories) ? v.categories : []), ...(Array.isArray(v.capabilities) ? v.capabilities : [])].join(' · '),
      })).filter((v) => v.voiceId),
      ...(body?.total > items.length ? { more: `${body.total} voices match; --limit (up to 100) or --prompt narrows them` } : {}),
      ...(body?.default_voice ? { defaultVoice: text(body.default_voice) } : {}),
    },
  };
}

/** @typedef {{ operation: string, input: Record<string, unknown>, quote?: any, submitted_at?: string, task_id?: string, idem?: string }} LineState */

/** The kept state of one line. @param {string} root @param {string} operation */
const statePath = (root, operation) => join(root, '.adudir-motion', 'motiongit-tts', `${operation}.json`);
async function loadState(/** @type {string} */ file) {
  try { return /** @type {LineState} */ (JSON.parse(await readFile(file, 'utf8'))); } catch { return null; }
}
async function saveState(/** @type {string} */ file, /** @type {LineState} */ state) {
  await mkdir(join(file, '..'), { recursive: true, mode: 0o700 });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tmp, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
  await rename(tmp, file);
}

/**
 * An asset's bytes. MotionGit answers the download with a short-lived signed address (307); that one request is
 * followed, over https and without the key (the address carries its own signature).
 * @param {string} id @param {(path: string, init?: RequestInit) => Promise<Response>} send @param {RunContext} ctx
 */
async function downloadAsset(id, send, ctx) {
  const url = `${apiBase()}/api/v1/assets/${encodeURIComponent(id)}/download`;
  const first = await fetch(url, { redirect: 'manual', signal: ctx.signal, headers: { authorization: `Bearer ${ctx.key}`, ...clientHeader() } })
    .catch((e) => { if (ctx.signal.aborted) throw e; throw new Error(`${NAME} could not be reached (${fetchFailure(e, url)}).`); });
  if (first.status >= 300 && first.status < 400) {
    const location = first.headers.get('location') ?? '';
    let to;
    try { to = new URL(location, apiBase()); } catch { throw new Error(`${NAME} sent the audio from an address that cannot be read.`); }
    const loopback = to.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(to.hostname);
    if (to.protocol !== 'https:' && !loopback) throw new Error(`${NAME} sent the audio from an address that is not https.`);
    const res = await fetch(to, { redirect: 'error', signal: ctx.signal }).catch((e) => { throw new Error(`${NAME}'s audio could not be downloaded (${fetchFailure(e, to)}).`); });
    if (!res.ok) throw new Error(`${NAME}'s audio download answered ${res.status}.`);
    return new Uint8Array(await res.arrayBuffer());
  }
  if (!first.ok) return new Uint8Array(await (await send(`/api/v1/assets/${encodeURIComponent(id)}/download`)).arrayBuffer()); // says why, as every call does
  return new Uint8Array(await first.arrayBuffer());
}

/** Lines being spoken in this process, by project and key: the same line asked twice at once waits for the first. */
const speaking = new Map();

/**
 * C16: whether this line was submitted from this project already (its task made once under its fixed key): voicing it
 * again replays that task and costs nothing, so it is neither priced nor asked again.
 * @param {string} root @param {{ text: string, voice: string, instruction?: string }} line
 */
export async function lineSubmitted(root, { text: said, voice, instruction }) {
  const input = { text: said, voice, sample_rate: SAMPLE_RATE, timing: true, ...(instruction ? { delivery_instruction: instruction } : {}) };
  const state = await loadState(statePath(root, operationKey(input)));
  return Boolean(state?.task_id || state?.submitted_at);
}

/** One line spoken: quoted, submitted once under its fixed key, polled, downloaded. */
async function speak(/** @type {Record<string, unknown>} */ args, /** @type {RunContext} */ ctx, /** @type {(path: string, init?: RequestInit) => Promise<Response>} */ send) {
  const voice = needed(args, 'voice');
  const said = needed(args, 'text');
  if ([...said].length > MAX_TEXT) throw new Error(`--text is at most ${MAX_TEXT} characters a line; split it.`);
  const instruction = text(args.instruction);
  if ([...instruction].length > MAX_INSTRUCTION) throw new Error(`--instruction is at most ${MAX_INSTRUCTION} characters.`);
  const path = landing('audio/vo', args.out, 'wav');
  const input = { text: said, voice, sample_rate: SAMPLE_RATE, timing: true, ...(instruction ? { delivery_instruction: instruction } : {}) };
  const operation = operationKey(input);
  const file = statePath(ctx.root, operation);
  while (speaking.has(file)) await speaking.get(file);
  let done = () => {};
  speaking.set(file, new Promise((ok) => { done = () => ok(undefined); }));
  try { return await speakLine({ args, ctx, send, said, voice, instruction, path, input, operation, file }); }
  finally { done(); speaking.delete(file); }
}

/**
 * 用户 11-16 (所有扣积分的操作都显示): what a finished MotionGit task took — its captured charges (0 when released or
 * refunded); null when it does not say (never the quote's maximum). Same rule as the desktop's expertTaskCredits.
 * @param {any} task
 */
export function capturedCredits(task) {
  if (task?.billing_status === 'released' || task?.billing_status === 'refunded') return 0;
  if (task?.billing_status !== 'captured' || !Array.isArray(task?.billing?.transactions)) return null;
  const rows = task.billing.transactions.filter((/** @type {any} */ r) => r?.kind === 'capture' && typeof r.amount === 'number' && Number.isFinite(r.amount) && r.amount > 0);
  return rows.length ? rows.reduce((/** @type {number} */ a, /** @type {any} */ r) => a + r.amount, 0) : null;
}

/** @param {{ args: Record<string, unknown>, ctx: RunContext, send: (path: string, init?: RequestInit) => Promise<Response>, said: string, voice: string, instruction: string, path: string, input: Record<string, unknown>, operation: string, file: string }} o */
async function speakLine({ ctx, send, said, voice, instruction, path, input, operation, file }) {
  /** @type {LineState} */
  let state = (await loadState(file)) ?? { operation, input };
  /* 用户 11-16 (所有扣积分的操作都显示): what this line took is said only when it was submitted now (a line whose task was
     made before was charged then) */
  const submittedNow = !state.task_id;
  const post = (/** @type {string} */ route, /** @type {unknown} */ body, /** @type {string} */ idem = '') =>
    send(route, { method: 'POST', headers: { 'content-type': 'application/json', ...(idem ? { 'idempotency-key': idem } : {}) }, body: JSON.stringify(body) });

  if (!state.task_id) {
    /* a quote not yet submitted may be renewed; one already submitted is replayed exactly as it was */
    const expired = !state.quote || (!state.submitted_at && Date.parse(state.quote.expires_at ?? '') < Date.now() + 15_000);
    if (expired) {
      state = { operation, input, quote: await (await post('/api/v1/quotes', { capability: 'tts.speak', model: MODEL, input })).json() };
      if (!state.quote?.quote_id) throw new Error(`${NAME} answered the quote without an id.`);
      await saveState(file, state);
    }
    const q = state.quote;
    await ctx.priced?.(Number(q.max_credits ?? Number.NaN));
    ctx.signal?.throwIfAborted();
    state.submitted_at ??= new Date().toISOString();
    await saveState(file, state);
    const body = { quote_id: q.quote_id, capability: q.capability ?? 'tts.speak', model: q.model ?? MODEL, input: q.input ?? input, max_credits: q.max_credits };
    let res;
    try { res = await post('/api/v1/generations', body, state.idem ?? operation); }
    catch (e) {
      const message = /** @type {Error} */ (e)?.message ?? '';
      /* the line's key already made a task from another quote, whose record here was lost (the project's
         .adudir-motion/ cleared): MotionGit charged that once and will not again under this key. This quote gets a key
         of its own, so the line can be made; that is a new task, charged as one. */
      if (/answered 409/.test(message) && !state.idem) {
        state.idem = `${operation}-${createHash('sha256').update(String(q.quote_id)).digest('hex').slice(0, 12)}`;
        await saveState(file, state);
        res = await post('/api/v1/generations', body, state.idem);
      } else {
        /* a definite refusal (no credits, key refused, quote expired) made no task: the next run quotes afresh */
        if (/** @type {{ requestRejected?: boolean }} */ (e)?.requestRejected || /quote/i.test(message)) await saveState(file, { operation, input });
        throw e;
      }
    }
    const accepted = /** @type {any} */ (await res.json());
    if (!accepted?.task_id) throw new Error(`${NAME} accepted the line without a task id.`);
    state.task_id = String(accepted.task_id);
    await saveState(file, state);
  }
  let task;
  for (;;) {
    task = /** @type {any} */ (await (await send(`/api/v1/tasks/${encodeURIComponent(/** @type {string} */ (state.task_id))}`)).json());
    if (TERMINAL.has(task?.status)) break;
    await sleep(1500, ctx.signal);
  }
  if (task.status !== 'succeeded') {
    const code = text(task?.error?.code);
    if (/insufficient|balance|credits/i.test(code)) throw noBalance(NAME);
    throw new Error(`${NAME} could not speak this line (${task.status}${code ? `: ${code}` : ''}${task?.error?.message ? `, ${text(task.error.message)}` : ''}). Nothing was charged for a failed line.`);
  }
  const asset = (Array.isArray(task.result_assets) ? task.result_assets : []).find((/** @type {any} */ a) => a?.kind === 'audio' && a?.status === 'ready');
  if (!asset?.id) throw new Error(`${NAME} finished the line without its audio.`);
  const bytes = await downloadAsset(asset.id, send, ctx);
  const narration = task.narration;
  const measured = number(narration?.durationSec);
  const dur = measured ?? wavSeconds(bytes);
  const words = wordsOf(narration);
  return {
    files: [{ path, bytes }],
    index: [{ src: path, kind: 'audio', dur, text: said, voice, ...(words.length ? { words } : {}),
      from: { mode: 'synth', text: said, voice, provider: 'motiongit', model: MODEL, ...(instruction ? { instruction } : {}) } }],
    receipt: { provider: 'motiongit', model: MODEL, src: path, dur, voice, ...(instruction ? { instruction } : {}), words: words.length, task: state.task_id,
      ...(submittedNow && capturedCredits(task) != null ? { credits: capturedCredits(task) } : {}),
      ...notes(words.length ? [] : ['MotionGit sent no word timings for this line: run get asr --src on it for subtitles']) },
    cost: { note: 'paid with the linked MotionGit account\'s credits' },
  };
}

/**
 * ADuDir (EP41 report): subtitles translated by MotionGit's chat model (llm.chat, aripu-1), paid with the account's
 * credits: a first draft the person reads and corrects. Streamed (a long answer would otherwise be cut by the network
 * at about 100 s); an error said inside the stream is said as such.
 * @param {Record<string, unknown>} args @param {(path: string, init?: RequestInit) => Promise<Response>} send
 */
async function translate(args, send) {
  const ask = translationAsk(args.lines, args.language);
  const res = await send('/api/v1/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'text/event-stream' },
    body: JSON.stringify({ model: 'aripu-1', stream: true, temperature: 0.2, max_tokens: 8000,
      messages: [{ role: 'system', content: ask.system }, { role: 'user', content: ask.user }] }) });
  const body = await res.text();
  let answer = '';
  if (/event-stream/.test(res.headers.get('content-type') ?? '') || body.startsWith('data:') || body.startsWith(':')) {
    for (const line of body.split(/\r?\n/)) {
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (!data || data === '[DONE]') continue;
      let event;
      try { event = JSON.parse(data); } catch { continue; }
      if (event?.error) throw new Error(`${NAME} could not translate (${text(event.error.code ?? event.error.message ?? 'error')}).`);
      const piece = event?.choices?.[0]?.delta?.content;
      if (typeof piece === 'string') answer += piece;
    }
  } else {
    try { answer = String(JSON.parse(body)?.choices?.[0]?.message?.content ?? ''); } catch { answer = ''; }
  }
  return { files: [], index: [], receipt: { provider: 'motiongit', model: 'aripu-1', language: text(args.language), lines: translatedLines(answer, ask.count) },
    cost: { note: 'paid with the linked MotionGit account\'s credits' } };
}

/**
 * ADuDir (EP41): what voicing these lines would cost, as MotionGit quotes them (a quote is free and commits nothing):
 * the credits, summed, for the editor's button. A line already submitted under its key costs nothing again.
 * @param {{ text: string, voice: string, instruction?: string }[]} lines @param {string} key @param {AbortSignal} [signal]
 */
export async function quoteLines(lines, key, signal) {
  const base = apiBase();
  let credits = 0;
  for (const l of lines) {
    const input = { text: l.text, voice: l.voice, sample_rate: SAMPLE_RATE, timing: true, ...(l.instruction ? { delivery_instruction: l.instruction } : {}) };
    const res = await fetch(`${base}/api/v1/quotes`, { method: 'POST', redirect: 'error', signal, headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json', ...clientHeader() },
      body: JSON.stringify({ capability: 'tts.speak', model: MODEL, input }) }).catch((e) => { throw new Error(`${NAME} could not be reached (${fetchFailure(e, base)}).`); });
    if (!res.ok) throw new Error(`${NAME} answered the quote ${res.status}.`);
    credits += Number((await res.json())?.max_credits) || 0;
  }
  return credits;
}

/**
 * C10 / C16 (c5 11-09, price mg-asr-credits-20261108-v1): what recognising `seconds` of speech costs, exactly: 5 credits
 * a started minute, charged on success. Said before anything is uploaded (the recording leaves only once the person
 * agreed). @param {number} seconds
 */
export const asrCredits = (seconds) => (seconds > 0 ? 5 * Math.ceil(Math.ceil(seconds) / 60) : 0);

/**
 * C16 (c5 11-09): what translating `chars` characters of subtitles likely costs. Chat is not quoted (it is held by the
 * tokens at the request), so this is an estimate, said to be one: input ≈ chars × 1.2 + 800 (the instructions), output
 * ≈ chars × 1.5, at llm-v1's 5 credits per 10,000 input tokens and 25 per 10,000 output, at least 1.
 * @param {number} chars
 */
export function translateCredits(chars) {
  const input = chars * 1.2 + 800, output = chars * 1.5;
  return Math.max(1, Math.ceil((input * 5 + output * 25) / 10_000));
}

const ASR_ERROR = /** @type {Record<string, string>} */ ({
  unsupported_input_asset: 'the recording is not wav, mp3 or m4a audio', unsupported_audio_duration: 'speech has to be 1 second to 60 minutes long',
  input_duration_mismatch: 'the length sent and the length quoted differ: try again', not_found: 'the uploaded speech expired: try again',
});

/**
 * C10 `asr.transcribe` (mg-asr): the speech uploaded (only the speech: a small mono mp3 of it), quoted, submitted once
 * under a key of its own (the same recording, hint and language: the same task, not paid twice), waited for, and its
 * words, timed, back. The upload is taken away after; it expires anyway.
 * @param {Record<string, unknown>} args @param {RunContext} ctx @param {(path: string, init?: RequestInit) => Promise<Response>} send @param {string} base
 */
async function transcribe(args, ctx, send, base) {
  const src = needed(args, 'src');
  const speech = await ctx.read(src);
  const context = text(args.context).slice(0, 2000);
  const language = /^(zh|en)$/.test(text(args.language)) ? text(args.language) : '';
  const post = (/** @type {string} */ route, /** @type {unknown} */ body, idem = '') =>
    send(route, { method: 'POST', headers: { 'content-type': 'application/json', ...(idem ? { 'idempotency-key': idem } : {}) }, body: JSON.stringify(body) });
  const upload = /** @type {any} */ (await (await post('/api/v1/assets/uploads', { mime: 'audio/mpeg', max_bytes: speech.length, purpose: 'voiceover' })).json());
  if (typeof upload?.upload_url !== 'string' || typeof upload?.asset_id !== 'string') throw new Error(`${NAME} gave no upload address.`);
  const target = new URL(upload.upload_url, `${base}/api/v1/`);
  /* MotionGit's own address takes the key; another (a signed storage address) must not get it */
  const own = target.origin === new URL(base).origin;
  const put = await fetch(target, { method: 'PUT', redirect: 'error', signal: ctx.signal, body: /** @type {any} */ (speech),
    headers: { 'content-type': 'audio/mpeg', ...(own ? { authorization: `Bearer ${ctx.key}` } : {}) } }).catch((e) => { throw new Error(`${NAME}: the speech did not upload (${fetchFailure(e, String(target))}).`); });
  if (!put.ok) throw new Error(`${NAME}: the speech did not upload (${put.status}).`);
  try {
    const input = { asset_id: upload.asset_id, words: true, ...(context ? { context } : {}), ...(language ? { language } : {}) };
    const quote = /** @type {any} */ (await (await post('/api/v1/quotes', { capability: 'asr.transcribe', model: ASR_MODEL, input })).json());
    await ctx.priced?.(Number(quote?.max_credits ?? Number.NaN));
    ctx.signal.throwIfAborted();
    const idem = `adudir-asr-${createHash('sha256').update(speech).update(JSON.stringify({ context, language })).digest('hex').slice(0, 40)}`;
    const task = /** @type {any} */ (await (await post('/api/v1/generations', { quote_id: quote?.quote_id, capability: 'asr.transcribe', model: ASR_MODEL, input: quote?.input ?? input, max_credits: quote?.max_credits }, idem)).json());
    if (typeof task?.task_id !== 'string') throw new Error(`${NAME} started no recognition task.`);
    let state = task;
    while (!['succeeded', 'failed', 'cancelled'].includes(state?.status)) {
      await sleep(1500, ctx.signal);
      state = /** @type {any} */ (await (await send(`/api/v1/tasks/${encodeURIComponent(task.task_id)}`)).json());
    }
    if (state.status !== 'succeeded') {
      const code = text(state?.error?.code);
      throw new Error(`${NAME} could not recognise the speech (${ASR_ERROR[code] ?? text(state?.error?.message ?? code ?? state.status)}); its credits were returned.`);
    }
    /** @type {{ token: string, start: number, end: number }[]} */
    const words = [];
    const lines = [];
    for (const sentence of Array.isArray(state?.narration?.sentences) ? state.narration.sentences : []) {
      const said = text(sentence?.text);
      const a = Number(sentence?.start), b = Number(sentence?.end);
      if (!said || !(b > a)) continue;
      lines.push(said);
      let cursor = a;
      for (const w of Array.isArray(sentence.words) ? sentence.words : []) {
        const token = String(w?.text ?? '');
        const ws = Math.max(Number(w?.start), cursor, a), we = Math.min(Number(w?.end), b);
        if (!token.trim() || /^[\s，。！？、；：,.!?;:…“”"'（）()《》〈〉【】\[\]—\-]+$/.test(token) || !(we > ws)) continue;
        words.push({ token, start: round(ws), end: round(we) }); cursor = we;
      }
    }
    const said = lines.join('');
    return { files: [], index: [{ src, text: said, words, transcribed: true }],
      receipt: { provider: 'motiongit', model: ASR_MODEL, src, text: said, words: words.length, task: task.task_id, credits: Number(quote?.max_credits) || null, ...(context ? { hinted: context.length } : {}) },
      cost: { note: 'paid with the linked MotionGit account\'s credits' } };
  } finally {
    await send(`/api/v1/assets/${encodeURIComponent(upload.asset_id)}`, { method: 'DELETE' }).catch(() => {});
  }
}

/* ── 总指挥 11-15 (免登录): pictures (images.generate) and clips (videos.generate) through the Creator API ── */

/** Seedream's sizes by the shape asked. */
const SEEDREAM_SIZES = /** @type {Record<string, string>} */ ({ '16:9': '2560x1440', '9:16': '1440x2560', '1:1': '2048x2048' });
/** native-image's (its sizes 1024x1024, 1536x1024, 1024x1536): asked no size it makes 16:9 (1672x941, 11-15 实测), which
    1536x1024 (3:2) is not; upright and square by their sizes. */
const NATIVE_SIZES = /** @type {Record<string, string | null>} */ ({ '16:9': null, '9:16': '1024x1536', '1:1': '1024x1024' });
const VIDEO_SECONDS = [5, 10, 15];
const VIDEO_RATIOS = ['16:9', '9:16', '1:1'];
/** How many times one call sends its generation again after the network dropped it or MotionGit answered 5xx. */
const SUBMIT_TRIES = 3;

/**
 * One paid generation: quoted, submitted under this call's own Idempotency-Key (总指挥 11-15: a retry inside the call —
 * the network dropped, a timeout — is the same task and never charged twice; asked again, even with the same words, a
 * new picture or clip is made and charged as one), polled until done; its first ready asset of `kind` downloaded.
 * @param {{ capability: string, model: string, input: Record<string, unknown>, kind: string, ctx: RunContext, send: (path: string, init?: RequestInit) => Promise<Response>, what: string, pollMs: number, wait?: (ms: number, signal: AbortSignal) => Promise<unknown> }} o
 */
async function generated({ capability, model, input, kind, ctx, send, what, pollMs, wait = sleep }) {
  const idem = `adudir-${capability.replace(/\W/g, '-')}-${randomUUID()}`;
  const post = (/** @type {string} */ route, /** @type {unknown} */ body, /** @type {string} */ key = '') =>
    send(route, { method: 'POST', headers: { 'content-type': 'application/json', ...(key ? { 'idempotency-key': key } : {}) }, body: JSON.stringify(body) });
  const q = /** @type {any} */ (await (await post('/api/v1/quotes', { capability, model, input })).json());
  if (!q?.quote_id) throw new Error(`${NAME} answered the quote without an id.`);
  /* 总指挥 11-15 (P2 #7): the price, before anything is submitted: over --max-total it stops here, nothing charged */
  await ctx.priced?.(Number(q.max_credits ?? Number.NaN));
  ctx.signal?.throwIfAborted();
  const body = { quote_id: q.quote_id, capability: q.capability ?? capability, model: q.model ?? model, input: q.input ?? input, max_credits: q.max_credits };
  let accepted;
  for (let attempt = 1; ; attempt++) {
    try { accepted = /** @type {any} */ (await (await post('/api/v1/generations', body, idem)).json()); break; }
    catch (e) {
      const message = /** @type {Error} */ (e)?.message ?? '';
      /* only a send that may not have arrived is sent again, with the same key: MotionGit makes it once */
      if (attempt >= SUBMIT_TRIES || ctx.signal.aborted || !/could not be reached|answered 5\d\d/.test(message)) throw e;
      await wait(1000 * attempt, ctx.signal);
    }
  }
  const taskId = accepted?.task_id ?? accepted?.task?.id;
  if (!taskId) throw new Error(`${NAME} accepted the ${what} without a task id.`);
  let task;
  for (;;) {
    task = /** @type {any} */ (await (await send(`/api/v1/tasks/${encodeURIComponent(String(taskId))}`)).json());
    if (TERMINAL.has(task?.status)) break;
    await wait(pollMs, ctx.signal);
  }
  if (task.status !== 'succeeded' && task.status !== 'partially_succeeded') {
    const code = text(task?.error?.code);
    if (/insufficient|balance|credits/i.test(code)) throw noBalance(NAME);
    throw new Error(`${NAME} could not make the ${what} (${task.status}${code ? `: ${code}` : ''}${task?.error?.message ? `, ${text(task.error.message)}` : ''}). Nothing was charged for it.`);
  }
  const asset = (Array.isArray(task.result_assets) ? task.result_assets : []).find((/** @type {any} */ a) => (!a?.kind || a.kind === kind) && (a?.status ?? 'ready') === 'ready');
  if (!asset?.id) throw new Error(`${NAME} finished the ${what} without it.`);
  return { bytes: await downloadAsset(asset.id, send, ctx), asset, task: String(taskId) };
}

/** `get image`: one picture from the prompt, in the shape asked (16:9, 9:16 or 1:1). */
async function picture(/** @type {Record<string, unknown>} */ args, /** @type {RunContext} */ ctx, /** @type {(path: string, init?: RequestInit) => Promise<Response>} */ send) {
  const prompt = needed(args, 'prompt');
  if ([...prompt].length > 2000) throw new Error('--prompt is at most 2000 characters.');
  const model = modelOf(MODELS, 'image', ctx);
  const said = [...(args.transparent ? ['--transparent: MotionGit makes opaque pictures'] : [])];
  const ratio = text(args.ratio) || '16:9';
  const shape = SEEDREAM_SIZES[ratio] ? ratio : ['9:21', '2:3', '3:4', '4:5', '9:16'].includes(ratio) ? '9:16' : ['4:3', '5:4', '1:1'].includes(ratio) ? '1:1' : '16:9';
  if (shape !== ratio) said.push(`MotionGit makes 16:9, 9:16 and 1:1 pictures: ${shape}`);
  const size = model === 'native-image' ? NATIVE_SIZES[shape] : SEEDREAM_SIZES[shape];
  const input = { prompt, count: 1, ...(size ? { size } : {}) };
  const made = await generated({ capability: 'images.generate', model, input, kind: 'image', ctx, send, what: 'picture', pollMs: 1500 });
  const path = landing('image', args.out, extOf(made.asset?.mime_type ?? made.asset?.content_type, 'png'));
  /* 总指挥 P2 #6 (11-15 实测): MotionGit's native-image made 1672x941 though 1024x1536 and 1024x1024 were asked (the
     quote keeps the size; the picture does not). A picture of another shape than asked is said, not placed as if it fit */
  /* 总指挥 11-15 (MotionGit eab29170 后实测): native-image's upright is 1024x1536 (2:3), what was asked of it: compared with
     the size sent when one was, else the shape */
  const got = imageSize(made.bytes);
  const [rw, rh] = (size ?? shape).split(/[x:]/).map(Number);
  if (got && Math.abs(Math.log((got.w / got.h) / (rw / rh))) > 0.15) said.push(`MotionGit made it ${got.w}x${got.h}, not ${size ?? shape} as asked: crop it (crop_cover) or ask for it again before placing it`);
  else if (got && size && size !== SEEDREAM_SIZES[shape] && Math.abs(Math.log((got.w / got.h) / (Number(shape.split(':')[0]) / Number(shape.split(':')[1])))) > 0.05) said.push(`${model} makes ${shape} as ${size}: crop it to ${shape} (crop_cover) if the frame needs exactly that`);
  return { ...madePicture({ path, bytes: made.bytes, prompt, provider: 'motiongit', model, notes: said }), cost: { note: 'paid with the linked MotionGit account\'s credits' } };
}

/** `get video`: one clip with sound from the prompt: 5, 10 or 15 seconds, 16:9, 9:16 or 1:1, 720p. */
async function clip(/** @type {Record<string, unknown>} */ args, /** @type {RunContext} */ ctx, /** @type {(path: string, init?: RequestInit) => Promise<Response>} */ send) {
  const prompt = needed(args, 'prompt');
  if ([...prompt].length > 2000) throw new Error('--prompt is at most 2000 characters.');
  const model = modelOf(MODELS, 'video', ctx);
  const said = [];
  for (const flag of ['first-frame', 'last-frame', 'input-reference']) if (args[flag] !== undefined) said.push(`--${flag}: MotionGit makes clips from the prompt only; it was left out`);
  const asked = number(args.duration) ?? 5;
  const seconds = VIDEO_SECONDS.reduce((best, s) => (Math.abs(s - asked) < Math.abs(best - asked) ? s : best), VIDEO_SECONDS[0]);
  if (seconds !== asked) said.push(`MotionGit makes 5, 10 or 15 second clips: ${seconds} s`);
  const ratio = text(args['aspect-ratio']);
  const tall = ['9:21', '2:3', '3:4', '9:16'].includes(ratio);
  const shape = VIDEO_RATIOS.includes(ratio) ? ratio : tall ? '9:16' : ['4:3', '1:1'].includes(ratio) ? '1:1' : '16:9';
  if (ratio && ratio !== 'adaptive' && shape !== ratio) said.push(`MotionGit makes 16:9, 9:16 and 1:1 clips: ${shape}`);
  const resolution = '720p';
  const input = { prompt, duration: seconds, resolution, ratio: shape, generate_audio: true };
  const made = await generated({ capability: 'videos.generate', model, input, kind: 'video', ctx, send, what: 'clip', pollMs: 5000 });
  const path = landing('video', args.out, 'mp4');
  return {
    files: [{ path, bytes: made.bytes }],
    index: [{ src: path, kind: 'video', dur: seconds, hasAudio: true, from: { mode: 'generate', prompt, provider: 'motiongit', model, resolution, sec: seconds } }],
    receipt: { provider: 'motiongit', model, src: path, dur: seconds, hasAudio: true, resolution, task: made.task, ...notes(said) },
    cost: { note: 'paid with the linked MotionGit account\'s credits' },
  };
}

/** @type {Provider & { accountKey: () => string | null }} */
const motiongit = {
  id: 'motiongit',
  name: NAME,
  env: 'MOTIONGIT_API_KEY',
  keysUrl: 'https://motiongit.com/settings/api',
  billingUrl: 'https://motiongit.com/settings/credits/topup',
  verbs: /** @type {any} */ (['voice', 'tts', 'translate', 'asr', 'image', ...(VIDEO_OPEN ? ['video'] : [])]),
  /* the speech uploaded for recognition: a small mono mp3 (get.mjs speechOf) */
  speechFormat: 'mp3',
  models: MODELS,
  accountKey: () => accountKey(),
  checkKey(key) {
    if (!KEY_RE.test(key)) throw new Error('A MotionGit key starts with mgk_ (made at motiongit.com → Settings → API).');
  },
  async run(verb, args, ctx) {
    const base = apiBase();
    const send = (/** @type {string} */ path, /** @type {RequestInit} */ init = {}) =>
      call(NAME, `${base}${path}`, { ...init, redirect: 'error', headers: { authorization: `Bearer ${ctx.key}`, ...clientHeader(), ...init.headers } }, ctx);
    if (verb === 'voice') return voices(args, send);
    if (verb === 'tts') return speak(args, ctx, send);
    if (verb === 'translate') return translate(args, send);
    if (verb === 'asr') return transcribe(args, ctx, send, base);
    if (verb === 'image') return picture(args, ctx, send);
    if (verb === 'video' && VIDEO_OPEN) return clip(args, ctx, send);
    throw new Error(`${NAME} does not do ${verb}.`);
  },
};

export default motiongit;
