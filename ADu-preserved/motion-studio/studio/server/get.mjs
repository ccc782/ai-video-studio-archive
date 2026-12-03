// @ts-check
/**
 * `adu-motion get`: media for a project (voice-over, music, sound effects, transcripts, pictures, video) from a provider
 * (providers/): in ADu Director, the person's MotionGit account linked in the desktop app (11-09: no keys of other
 * services). The CLI sends the verb and its options to the engine (`/api/get`); here they are checked, a provider is
 * picked (`--via`, else the choice in providers.json, else the linked account for what it makes; none, nothing runs), it runs, and what comes back lands in the project: files under assets/ only, and timed speech's
 * transcript beside it (transcripts.mjs). The answer is the receipt the agent reads, without what it cost.
 *
 * Who makes the media, with which model and for what price is the person's business: the agent is told what it can get
 * here now, and for what is not, where the person links their account or that ADu Director does not offer it.
 *
 * A video clip is made at once, like a picture (总指挥 11-15, the person's rule: credits are taken without a question or a
 * confirmation, for an outside assistant's command too). A retry inside one run is never charged twice; asked again, a
 * new clip is made.
 *
 * A provider whose account has no balance left for a run (code 'balance', the same for every provider) is said once to
 * the person, in the Studio pages showing the project (a `notice` event, with where to top it up), and to the agent,
 * which stops. Nothing anyone reads here carries an amount: that is on each provider's own page.
 *
 * Subtitle translation goes through the provider chosen for `translate` too (`subtitleTranslator`, for captions.mjs).
 *
 * Web search and reading web pages (WEB_VERBS) are listed only for an agent without web tools of its own: the app's
 * own agents say so with ADUDIR_MOTION_GET_WEB=1 (the CLI asks for them); an agent like Claude Code or Codex searches with
 * its own. Either can run them.
 */
import { randomUUID } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { lstat, mkdir, mkdtemp, readFile, realpath, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path';
import { FILM_FILE, clipKind } from '../../src/film-doc.mjs';
import { spokenLines } from './captions.mjs';
import { captionFolder, dropTranscripts, readTranscript, transcriptPath, translationsOf, vttOf, writeTranscript } from './transcripts.mjs';
import { movePersonCaptions } from './adudir-caption-person.mjs';
import { inside } from './files.mjs';
import { HttpError, json, readJson } from './http.mjs';
import { kindOf, modelFor, providerKey } from './keys.mjs';
import { LINK_MOTIONGIT, NO_OTHER_KEYS, chooseProvider, listProviders, providerSettings } from './providers/index.mjs';
import { CALL_TIMEOUT_SEC, callService, servicesHelp } from './custom-services.mjs';
import { freezeTranscriptInput, inspectTranscriptSource, recoverTranscriptInputs, transcriptDigest, transcriptFreshness } from './adudir-transcript-identity.mjs';
import { claimTranscriptInput, claimTranscriptRequest } from './adudir-transcript-requests.mjs';
import { mediaSlots, runMediaTool, runMediaWork } from './adudir-media-tools.mjs';
import { speechTail } from '../../src/adudir-speech-tail.mjs';
import { GENERATED_VERBS, asrHint, asrPrice, maxTotal, overMax, translatePrice } from './adudir-paid-gets.mjs';
import { lineSubmitted } from './providers/motiongit.mjs';
import { correctHeard } from '../../src/adudir-asr-context.mjs';
import { captionBase } from '../../src/adudir-media-captions.mjs';

/**
 * @typedef {import('./http.mjs').Req} Req @typedef {import('./http.mjs').Res} Res
 * @typedef {import('./providers/contract.mjs').Provider} Provider
 * @typedef {import('./providers/contract.mjs').RunResult} RunResult
 * @typedef {import('./providers/contract.mjs').Spend} Spend
 * @typedef {import('./providers/contract.mjs').Verb} Verb
 * @typedef {import('./captions.mjs').TranslateLines} TranslateLines
 */

/**
 * An option: `value` names what it takes in the help (none: a switch). `path`: a project file it names, which must be
 * a recording (`speech`) or a picture.
 * @typedef {{ value?: string, required?: boolean, repeat?: boolean, choices?: string[], min?: number, max?: number,
 *   integer?: boolean, default?: string | number, alias?: string, path?: 'speech' | 'picture' }} Option
 * @typedef {{ help: string, dir?: string, timeoutSec: number, options: Record<string, Option> }} VerbSpec
 */

const out = /** @type {Option} */ ({ value: 'name', required: true });
const prompt = /** @type {Option} */ ({ value: 'text', required: true });
/** C16: the most a paid get may cost; over it, it is refused before anyone is asked (adudir-paid-gets.mjs) */
const maxCredits = /** @type {Option} */ ({ value: 'credits', min: 0 });

/** The verbs, their options and where their files go. A provider takes the options it can honor and says so for the rest. */
export const VERBS = /** @type {Record<string, VerbSpec>} */ ({
  voice: {
    help: 'Find voices for tts: voiceId, name, language, gender and description.',
    timeoutSec: 60,
    options: { language: { value: 'code' }, gender: { value: 'gender', choices: ['m', 'f'] }, prompt: { value: 'text' },
      limit: { value: 'n', min: 1, max: 100, integer: true, default: 5, alias: 'n' } },
  },
  tts: {
    help: 'Voice-over: one line spoken. Returns src, dur, out (where to end its clip: its last syllable whole, word timings end it early) and its transcript: a WebVTT of the text in pause-separated cues, in source seconds. Its word timing is kept, so never run asr on it. --instruction says how to say it (MotionGit: e.g. 非常兴奋; others ignore it). Lines may run in parallel (2 to 4 at once); the same line run again is not paid twice with MotionGit. --speed 1.15: said faster (0.5–2, the pitch kept), its word timings and transcript those of the faster file — never speed a voice-over up afterwards with ffmpeg (its transcript would not fit it).',
    dir: 'assets/audio/vo', timeoutSec: 300,
    options: { out, text: { value: 'text', required: true }, voice: { value: 'voiceId', required: true }, instruction: { value: 'text' },
      speed: { value: 'ratio', min: 0.5, max: 2 }, 'max-total': maxCredits },
  },
  sfx: {
    help: 'A sound effect. Returns src, its measured dur and, when measured, attack (seconds into the file where the hit is) and peakDb. --sec is a request: the dur returned is what it is.',
    dir: 'assets/audio/sfx', timeoutSec: 300,
    options: { out, prompt, sec: { value: 'seconds', min: 0.5, max: 22 } },
  },
  music: {
    help: 'Music. Returns src and its measured dur. --sec is a request and the track is often longer: play the part you need with a media fragment on the clip\'s src (#t=in,out).',
    dir: 'assets/audio/music', timeoutSec: 300,
    options: { out, prompt, sec: { value: 'seconds', min: 3, max: 300 } },
  },
  asr: {
    help: 'Transcribe a recording in the project. Returns a preview of the text and its transcript: a WebVTT of the whole text in pause-separated cues, each labeled with the pause before it; cut only in pauses of 0.12 s or more. Exact source and ASR-configuration matches are reused. Imported/edited subtitles are preserved; --force explicitly replaces them. Timed synthesized speech needs no ASR. --keep-words: the recording was cut shorter (or changed): its subtitles keep their words (the person\'s corrections too) and are only timed again from it heard now; lines cut out of it go, translations move with their lines; one step in 剪辑动态 (adu-motion edit --undo).',
    timeoutSec: 900,
    options: { src: { value: 'path', required: true, path: 'speech' }, force: {}, 'keep-words': {}, language: { value: 'code', choices: ['zh', 'en'] },
      terms: { value: 'text' }, 'max-total': maxCredits },
  },
  'image-search': {
    help: 'Find pictures on the web and download them (1 to 8). Returns their paths and sizes.',
    dir: 'assets/image', timeoutSec: 300,
    options: { out, prompt, n: { value: 'n', min: 1, max: 8, integer: true, default: 1, alias: 'limit' } },
  },
  image: {
    help: 'Make one picture. Returns its path and size. With MotionGit it is priced by its quote first: over --max-total nothing is made or charged.',
    dir: 'assets/image', timeoutSec: 300,
    options: { out, prompt, ratio: { value: 'ratio', choices: ['16:9', '9:16', '1:1', '4:3', '3:4', '3:2', '2:3'], default: '3:2' },
      quality: { value: 'level', choices: ['low', 'high'], default: 'low' }, transparent: {}, 'max-total': maxCredits },
  },
  video: {
    help: 'Make one video clip. Returns src, dur, its size and preview frames. Slow (minutes). Each run makes a new clip.',
    dir: 'assets/video', timeoutSec: 1200,
    options: { out, prompt, force: {}, duration: { value: 'seconds', min: 4, max: 30, integer: true, default: 5 },
      'aspect-ratio': { value: 'ratio', choices: ['16:9', '9:16', '4:3', '3:4', '1:1', '21:9', '9:21', '3:2', '2:3', 'adaptive'] },
      'first-frame': { value: 'path', path: 'picture' }, 'last-frame': { value: 'path', path: 'picture' },
      'input-reference': { value: 'path', path: 'picture', repeat: true }, 'max-total': maxCredits },
  },
  'web-search': {
    help: 'Search the web (up to 3 --query at once). Returns the pages that match: title, URL and an excerpt of each. web-fetch reads a whole page.',
    timeoutSec: 120,
    options: { query: { value: 'text', required: true, repeat: true } },
  },
  'web-fetch': {
    help: 'Read public web pages (up to 3 --url at once): each page\'s text is saved as Markdown. Returns its path, title and how it starts.',
    dir: 'assets/fetch', timeoutSec: 120,
    options: { url: { value: 'url', required: true, repeat: true } },
  },
  call: {
    help: 'A request to one of the person\'s own services (below), with its key added by Studio. Its answer comes back as it is: text or JSON here, a file saved under assets/<service>/. What it means is yours to read.',
    timeoutSec: CALL_TIMEOUT_SEC,
    options: { service: { value: 'id', required: true }, path: { value: '/path', default: '/' },
      method: { value: 'method', choices: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] }, json: { value: 'json' },
      form: { value: 'name=value', repeat: true }, file: { value: 'name=path', repeat: true }, body: { value: 'path' },
      header: { value: 'Name: value', repeat: true }, out: { value: 'name' } },
  },
});

/** Listed only for an agent without web tools of its own (see the top). */
export const WEB_VERBS = ['web-search', 'web-fetch'];

/* ADuDir 11-09 (the person's decision: no web version, no keys of other services): what makes media here is the
   person's MotionGit account, linked in the desktop app; the other kinds are not offered, made in code instead */
/** The account that makes media in ADu Director (providers/motiongit.mjs), and the kinds it makes. */
const account = () => listProviders().find((p) => p.accountKey);
const byAccount = (/** @type {string} */ verb) => Boolean(account()?.verbs.includes(/** @type {any} */ (verb)));
/** Where the person links it and what it makes, said the same way everywhere. */
export const WHERE_TO_CONNECT = `${LINK_MOTIONGIT}: it makes voice-over, word-timed subtitles from a recording (asr), subtitle translation and pictures (image), paid with MotionGit credits. ${NO_OTHER_KEYS}.`;
/** What is not here, and for each: the account that makes it, or that ADu Director does not offer it. @param {string[]} verbs */
const notConnected = (verbs) => {
  const linked = verbs.filter(byAccount), other = verbs.filter((v) => !byAccount(v));
  return [...(linked.length ? [`Not linked here: ${linked.join(', ')}. ${WHERE_TO_CONNECT}`] : []),
    ...(other.length ? [`Not offered in ADu Director: ${other.join(', ')} (${NO_OTHER_KEYS}).`] : [])].join(' ');
};
/** What the agent does instead, for what is not here. @param {string[]} verbs */
const instead = (verbs) => `${verbs.some(byAccount) ? 'Tell the person. Until then, make' : 'Make'} it in code instead and save it under assets/.`;
/** Whether any of the services, connected or not, can make `verb`. */
const offered = (/** @type {string} */ verb) => listProviders().some((p) => /** @type {readonly string[]} */ (p.verbs).includes(verb));
/** The whole of `adu-motion get` when nothing is connected. */
const nothing = () => `Nothing makes media here yet. ${WHERE_TO_CONNECT} Until then, make sound and pictures in code and save them under assets/. `
  + `\`adu-motion get <what> --help\` shows what one kind takes (${Object.keys(VERBS).filter((v) => !WEB_VERBS.includes(v) && offered(v)).join(', ')}).`;

/** What `call` says when the person has added no service of their own. */
const NO_OWN_SERVICES = `The person has added no services of their own, and there is no place to add one: ${NO_OTHER_KEYS}.`;

/** Each kind of media, in words (finding voices is part of voice-over). */
const WORDS = /** @type {Record<string, string>} */ ({
  tts: 'voice-over', music: 'music', sfx: 'sound effects', asr: 'subtitles from a recording (asr)', image: 'images', 'image-search': 'image search',
  video: 'video', translate: 'subtitle translation', 'web-search': 'web search',
});
/** What makes media in ADu Director, and where the person links it (ADuDir 11-09: never a list of services to pay with keys). */
export const services = () => {
  const kinds = [...new Set((account()?.verbs ?? []).filter((v) => WORDS[v]).map((v) => WORDS[v]))];
  const said = kinds.length > 1 ? `${kinds.slice(0, -1).join(', ')} and ${kinds.at(-1)}` : kinds.join('');
  return `Media in ADu Director: ${said}, through the person's MotionGit account, priced and confirmed by the person before it is paid. ${LINK_MOTIONGIT}. ${NO_OTHER_KEYS}.`;
};

/** How long the person has to answer a question about spending. */
const ASK_WAIT_MS = 15 * 60_000;
/** The most a file sent to a provider may be (a recording's speech, a frame). */
const MAX_INPUT_BYTES = 48 << 20;
const speechSlots = mediaSlots(2);
/** @type {Set<string>} */ const activeTranscriptions = new Set();
/** @param {Provider} provider @param {string|undefined} model @param {string} key */
const asrPolicy = (provider, model, key) => transcriptDigest(JSON.stringify({ profile: 'adudir.motion-asr/2', provider: provider.id, model: model ?? null, speech: provider.speechFormat ?? 'source-format', endpoint: process.env[`ADUDIR_MOTION_${provider.id.toUpperCase()}_URL`] ?? '', key }));
/** @param {Provider} provider @param {string|undefined} model @param {string} key */
const translationPolicy = (provider, model, key) => transcriptDigest(JSON.stringify({ profile: 'adudir.motion-translation/1', provider: provider.id, model: model ?? provider.models?.translate?.[0]?.id ?? null, endpoint: process.env[`ADUDIR_MOTION_${provider.id.toUpperCase()}_URL`] ?? '', key }));
/** Receipt fields about money: the person sees what was spent on the provider's own page, the agent sees what landed. */
const BILLING = new Set(['budget', 'balance', 'spent', 'plan', 'planName', 'price', 'prices', 'usd', 'cost', 'costUsd', 'charged']);

/** Why a get did not run; `code` is the CLI's exit status (2: not a project or a wrong command, 1: it did not run). */
export class GetError extends Error {
  /** @param {string} message @param {1 | 2} [code] */
  constructor(message, code = 1) {
    super(message);
    this.code = code;
  }
}
const usage = (/** @type {string} */ message) => new GetError(message, 2);

/* ── options ─────────────────────────────────────────────────────────────── */

/** An option as the help writes it: `--out <name>`, `[--n <n>]`. @param {string} name @param {Option} o */
export function flagHelp(name, o) {
  const flag = o.value ? `--${name} <${o.choices ? o.choices.join('|') : o.value}>` : `--${name}`;
  return o.required ? flag : `[${flag}]`;
}

/**
 * The verb's options from what the CLI sent (`{ name: string | true | (string | true)[] }`): known, typed, checked and
 * with their defaults. Paths must be files of the project of the right kind. Throws a GetError (exit 2) saying what is
 * wrong.
 * @param {string} root @param {string} verb @param {Record<string, unknown>} given
 */
export async function checkArgs(root, verb, given) {
  const spec = VERBS[verb];
  if (!spec) throw usage(`there is no ${verb || 'verb'}; there is ${Object.keys(VERBS).join(', ')}`);
  const all = Object.entries(spec.options).map(([n, o]) => flagHelp(n, o)).join(' ');
  /** @type {Record<string, unknown>} */
  const args = {};
  for (const [flag, raw] of Object.entries(given)) {
    const name = spec.options[flag] ? flag : Object.keys(spec.options).find((n) => spec.options[n].alias === flag);
    if (!name) throw usage(`${verb} has no --${flag}; it takes ${all}`);
    const option = spec.options[name];
    const values = Array.isArray(raw) ? raw : [raw];
    if (values.length > 1 && !option.repeat) throw usage(`--${name} is given once`);
    if (!option.value) {
      if (values.some((v) => v !== true && v !== 'true')) throw usage(`--${name} takes no value`);
      args[name] = true;
      continue;
    }
    const typed = values.map((v) => {
      if (typeof v !== 'string' || !v.trim()) throw usage(`--${name} needs a value: ${flagHelp(name, option)}`);
      if (option.choices && !option.choices.includes(v)) throw usage(`--${name} is one of ${option.choices.join(', ')}`);
      if (option.min === undefined) return v;
      const n = Number(v);
      if (!Number.isFinite(n) || (option.integer && !Number.isInteger(n)) || n < option.min || n > /** @type {number} */ (option.max)) {
        throw usage(`--${name} is ${option.integer ? 'a whole number' : 'a number'} from ${option.min} to ${option.max}`);
      }
      return n;
    });
    args[name] = option.repeat ? typed : typed[0];
  }
  for (const [name, option] of Object.entries(spec.options)) {
    if (args[name] === undefined && option.default !== undefined) args[name] = option.default;
    if (args[name] === undefined && option.required) throw usage(`${verb} needs ${flagHelp(name, option)}`);
  }
  if (typeof args.out === 'string' && (!/^[\p{L}\p{N}][\p{L}\p{N}._-]{0,120}$/u.test(args.out) || /\.[a-z0-9]{2,4}$/i.test(args.out))) {
    throw usage('--out is a simple name, without a folder or an extension (e.g. --out intro)');
  }
  for (const [name, option] of Object.entries(spec.options)) {
    if (!option.path || args[name] === undefined) continue;
    for (const rel of /** @type {string[]} */ ([args[name]].flat())) await projectFile(root, rel, name, option.path);
  }
  if (args['last-frame'] && !args['first-frame']) throw usage('--last-frame needs --first-frame');
  if (args['first-frame'] && args['input-reference']) throw usage('--first-frame and --input-reference do not go together');
  return args;
}

/** A file of the project the option names, of the kind it wants. @param {string} root @param {string} rel @param {string} name @param {'speech' | 'picture'} want */
async function projectFile(root, rel, name, want) {
  let abs;
  /* 23 11-14 (#9): speech may be a reference folder's (assets/ref/…, read where it is): its transcript is in the project */
  const ref = want === 'speech' && captionBase(rel) !== rel;
  try { abs = inside(root, rel, ref ? { read: true } : {}); } catch { throw usage(`--${name} ${rel} is not a path inside the project`); }
  if (!(await stat(abs).catch(() => null))?.isFile()) throw usage(`--${name} ${rel} is not in the project`);
  const kind = clipKind(rel);
  if (want === 'speech' ? kind !== 'sound' && kind !== 'video' : kind !== 'still') {
    throw usage(`--${name} wants ${want === 'speech' ? 'a sound or video file' : 'a picture'}; ${basename(rel)} is not one`);
  }
  // ADuDir: ASR writes beside its source; dot/tool directories must never receive sidecars.
  if (want === 'speech' && !ref && [relative(root, abs), relative(await realpath(root), await realpath(abs))].some(path => path.split(sep).some(part => part.startsWith('.')))) {
    throw usage(`--${name} ${rel} belongs to the tools (a name starting with a dot), and its transcript would go beside it: copy it elsewhere in the project first`);
  }
}

/* ── running ─────────────────────────────────────────────────────────────── */

/**
 * The question asked in Studio: 'allow', 'deny', 'timeout', or null when no page shows the project.
 * @typedef {(spend: Spend) => Promise<'allow' | 'deny' | 'timeout' | null>} Ask
 */

/**
 * What the person is told in Studio, without a question: a provider whose account has no balance left for a run.
 * @typedef {{ kind: 'balance', provider: string, providerId: string }} Notice
 */

/**
 * Run `verb` for the project at `root` and land what it makes. Resolves with the receipt for the agent; throws a
 * GetError (or a provider's own Error) saying why it did not run.
 * `model`: the provider's model for this run, instead of the person's choice for this kind of media.
 * @param {string} root @param {string} verb @param {Record<string, unknown>} given
 * `tell`: says a Notice to the person in Studio.
 * `charged`: 用户 11-16 (所有扣积分的操作都显示) — what MotionGit took for a line spoken now (tts), for the editor that
 * shows it; the receipt the agent reads is not changed.
 * @param {{ via?: string, model?: string, yes?: boolean, ask?: Ask, tell?: (notice: Notice) => void, signal?: AbortSignal,
 *   billed?: (billing: { credits: number, estimated: boolean, charged?: number }) => void, charged?: (credits: number) => void }} [options]
 */
export async function runGet(root, verb, given, options = {}) {
  if (verb !== 'asr') return runGetOwned(root, verb, given, options);
  const validated = await checkArgs(root, verb, given);
  /* 23 11-14 (#9): a reference folder's file has its transcript in assets/ref-captions/…, made here the first time */
  await captionFolder(root, transcriptPath(String(validated.src)));
  const target = inside(root, transcriptPath(String(validated.src)));
  const identity = join(await realpath(dirname(target)), basename(target).normalize('NFC').toLowerCase());
  if (activeTranscriptions.has(identity)) throw new GetError('This recording is already being transcribed; wait for that request before starting another.');
  activeTranscriptions.add(identity);
  try { return await runGetOwned(root, verb, given, options); }
  finally { activeTranscriptions.delete(identity); }
}

/** @param {string} root @param {string} verb @param {Record<string, unknown>} given
 * @param {{ via?: string, model?: string, yes?: boolean, ask?: Ask, tell?: (notice: Notice) => void, signal?: AbortSignal,
 *   billed?: (billing: { credits: number, estimated: boolean, charged?: number }) => void, charged?: (credits: number) => void }} options
 * `billed`: what the person agreed to spend on a paid run that went through (C16 adudir-83: the caller's events, never
 * the model's receipt); `charged`: what MotionGit took for a tts line spoken now (用户 11-16, the editor's 「用了 N 积分」) */
async function runGetOwned(root, verb, given, { via, model, ask, tell, billed, charged, signal = new AbortController().signal }) {
  const args = await checkArgs(root, verb, given);
  /* aicode-22 11-15 (D), 总指挥 P2 #10: the subtitles' words kept, only timed again (adudir-caption-realign.mjs) */
  const keepWords = verb === 'asr' && args['keep-words'] === true;
  if (keepWords && !(await readTranscript(root, String(args.src)))?.lines?.length) throw usage(`--keep-words: ${String(args.src)} has no subtitles to keep the words of; get asr without it makes them.`);
  if (keepWords && args.force === true) throw usage('--keep-words keeps the words; --force replaces them: one or the other.');
  const forced = args.force === true || keepWords;
  if (verb === 'call') {
    const { custom } = await providerSettings();
    const service = custom.find((s) => s.id === args.service);
    if (!service) throw usage(custom.length ? `There is no service ${args.service}: there is ${custom.map((s) => s.id).join(', ')}` : NO_OWN_SERVICES);
    const { service: _, ...rest } = args;
    try { return await callService(root, service, /** @type {Parameters<typeof callService>[2]} */ (rest), signal); }
    catch (e) { throw /** @type {{ status?: number }} */ (e)?.status === 400 ? usage(/** @type {Error} */ (e).message) : e; }
  }
  signal.throwIfAborted();
  const asrSource = verb === 'asr' ? await inspectTranscriptSource(root, String(args.src), signal) : null;
  let existing = asrSource ? await transcriptFreshness(root, String(args.src), transcriptPath(String(args.src)), { source: asrSource, signal }) : null;
  if (asrSource && existing?.receipt && existing.receipt.source.src !== asrSource.source.src && existing.receipt.source.sha256 !== asrSource.source.sha256) throw new GetError('This subtitle path belongs to a different recording with the same base name. Rename one recording before transcription.');
  if (existing && !forced && (['unverified', 'edited'].includes(existing.state) || existing.receipt?.origin === 'manual')) {
    return show(await speechReceipt(root, 'asr', String(args.src), { skip: true, note: 'Existing edited or imported subtitles were preserved; their current source/model identity is not certified. Review them, or use --force only to intentionally replace them.' }));
  }
  if (existing?.state === 'current' && existing.receipt?.origin === 'tts' && !forced) {
    return show(await speechReceipt(root, 'asr', String(args.src), { skip: true, note: 'The timed voice-over transcript matches these exact source bytes; no ASR was called.' }));
  }
  const settings = await providerSettings();
  /* `--via` names one: when it cannot, it says why (no such provider, not this verb, no key) */
  const provider = await chooseProvider(/** @type {Verb} */ (verb), { via: via ?? null, settings }).catch((e) => { throw usage(e.message); });
  if (!provider) {
    throw new GetError(`${notConnected([verb])} ${instead([verb])}`);
  }

  /* the model named for this run: one the provider has for this kind of media */
  const kind = /** @type {Verb} */ (kindOf(verb));
  const offered = provider.models?.[kind] ?? [];
  if (model !== undefined && !offered.some((m) => m.id === model)) {
    throw usage(offered.length ? `--model is one of ${offered.map((m) => m.id).join(', ')} with ${provider.name}` : `${provider.name} names no models for ${verb}`);
  }
  const runModel = model ?? modelFor(settings, provider, verb);

  const capturedKey = providerKey(provider, settings)?.key ?? '';
  const policy = asrPolicy(provider, runModel, capturedKey);
  const asrInput = asrSource ? { sha256: asrSource.source.sha256, bytes: asrSource.source.bytes, suffix: extname(String(args.src)).toLowerCase() } : null;
  const checkAsrConfiguration = async () => {
    if (!asrSource) return;
    const latest = await providerSettings(), selected = await chooseProvider('asr', { via: via ?? null, settings: latest });
    if (!selected || asrPolicy(selected, model ?? modelFor(latest, selected, 'asr'), providerKey(selected, latest)?.key ?? '') !== policy) throw new GetError('The ASR account or model changed during transcription; the old result did not replace subtitles.');
  };
  if (asrSource && !forced && (await transcriptFreshness(root, String(args.src), transcriptPath(String(args.src)), { source: asrSource, policy, signal })).state === 'current') {
    return show(await speechReceipt(root, 'asr', String(args.src), { skip: true, note: 'The transcript matches these exact source bytes and the selected ASR configuration; no ASR was called.' }));
  }
  const spec = VERBS[verb];
  const said = /** @type {string[]} */ ([]);
  const clock = deadline(spec.timeoutSec + 60, signal);
  /** @type {Awaited<ReturnType<typeof freezeTranscriptInput>> | null} */ let frozen = null;
  /** @type {Awaited<ReturnType<typeof claimTranscriptRequest>> | null} */ let destinationRequest = null;
  /** @type {Awaited<ReturnType<typeof claimTranscriptRequest>> | null} */ let request = null;
  /** @type {Promise<Uint8Array> | null} */ let speech = null;
  /* 总指挥 11-15 (P2 #7): a picture or a clip made with MotionGit is priced by its quote, inside the run: kept under
     --max-total and counted as spent, as a voice-over is */
  const needsQuote = GENERATED_VERBS.has(verb) || verb === 'tts';
  const generationCap = needsQuote ? maxTotal(args['max-total']) : null;
  /** @type {{ credits: number, estimated: boolean } | null} */ let generationPrice = null;
  /** @type {number | null} */ let approvedAsrCredits = null;
  const approveCharge = async (/** @type {number} */ credits) => {
    if (!Number.isFinite(credits) || credits < 0) throw new GetError('MotionGit did not return a valid credit quote.');
    if (!ask || provider.id !== 'motiongit' || credits === 0) return;
    clock.signal.throwIfAborted();
    clock.pause();
    try {
      const currentAccount = async () => {
        if (providerKey(provider, await providerSettings())?.key !== capturedKey) throw new GetError('The MotionGit account changed. Nothing was submitted.');
      };
      await currentAccount();
      const offer = /** @type {Spend} */ ({ kind: verb, provider: 'MotionGit', maxCredits: credits, externalCredits: true });
      const answer = await ask(offer);
      if (answer !== 'allow') throw new GetError(answer === null
        ? 'Open this project in ADu Director so the person can confirm the credit charge. Nothing was submitted.'
        : 'The person did not approve this charge. Nothing was submitted; do not retry without their request.');
      clock.signal.throwIfAborted();
      await currentAccount();
      clock.signal.throwIfAborted();
    } finally { clock.resume(); }
  };
  const ctx = {
    key: capturedKey,
    model: runModel,
    root,
    signal: clock.signal,
    say: (/** @type {string} */ line) => { said.push(line); },
    read: (/** @type {string} */ path) => verb === 'asr' && path === args.src
      ? speech ??= readInput(root, path, true, clock.signal, provider.speechFormat, frozen)
      : readInput(root, path, false, clock.signal),
    ...(needsQuote ? { priced: async (/** @type {number} */ credits) => {
      const refused = overMax(credits, generationCap, false);
      if (refused) throw new GetError(refused);
      await approveCharge(credits);
      generationPrice = { credits, estimated: false };
    } } : verb === 'asr' && provider.id === 'motiongit' && ask ? { priced: async (/** @type {number} */ credits) => {
      if (approvedAsrCredits === null || !Number.isFinite(credits) || credits < 0 || credits > approvedAsrCredits) {
        throw Object.assign(new GetError('The ASR quote exceeded the confirmed amount or was invalid. Nothing was submitted.'), { requestRejected: true });
      }
    } } : {}),
  };
  try {
    if (asrSource) {
      await recoverTranscriptInputs();
      destinationRequest = await claimTranscriptRequest(root, transcriptPath(String(args.src)), clock.signal);
      // Another process may have completed or a user may have edited the VTT
      // between the first read and acquiring execution ownership.
      existing = await transcriptFreshness(root, String(args.src), transcriptPath(String(args.src)), { source: asrSource, policy, signal: clock.signal });
      if (existing.receipt && existing.receipt.source.src !== asrSource.source.src && existing.receipt.source.sha256 !== asrSource.source.sha256) throw new GetError('This subtitle path belongs to a different recording with the same base name. Rename one recording before transcription.');
      if (!forced && (existing.state === 'current' || ['unverified', 'edited'].includes(existing.state) || existing.receipt?.origin === 'manual')) {
        return show(await speechReceipt(root, 'asr', String(args.src), { skip: true, note: 'The existing transcript was preserved; no ASR was called.' }));
      }
      if (!asrInput) throw new GetError('The ASR input identity is missing.');
      request = await claimTranscriptInput(root, asrInput, policy, clock.signal);
      const previous = await request.previous(asrInput, policy);
      if (previous.found && args.force !== true) {
        if (!previous.transcript) throw new GetError('The previous ASR response had no usable word timings. It was not resubmitted; review the recording before explicitly requesting --force.');
        await checkAsrConfiguration();
        clock.signal.throwIfAborted();
        /* the same recording heard before: its words time the subtitles again, nothing charged */
        if (keepWords) return [...said, await keepWordsLand(root, String(args.src), previous.transcript, 'heard before (the same recording): no ASR was called')].join('\n');
        await writeTranscript(root, String(args.src), previous.transcript, undefined,
          { origin: 'asr', source: asrSource, policy, expectedDigest: existing.digest, signal: clock.signal });
        return show(await speechReceipt(root, 'asr', String(args.src), { skip: true, note: 'Recovered the completed ASR result; no ASR was called.' }));
      }
    }
    if (asrSource) frozen = await freezeTranscriptInput(root, String(args.src), asrSource, clock.signal);
    clock.signal.throwIfAborted();
    // Finish local audio preparation before recording a potentially accepted
    // remote request. Preparation failures can safely be tried again.
    if (asrSource) await ctx.read(String(args.src));
    /* C16 (83, c5): a voice-over or a recognition paid with the person's credits is priced, kept under --max-total and
       asked first (the speech is uploaded only after they agreed); the recognition gets the project's hint (C10) */
    /** @type {Record<string, string[]>} */ let heard = {};
    /** @type {{ credits: number, estimated: boolean, charged?: number } | null} */ let billing = null;
    const line = verb === 'tts' ? { text: String(args.text), voice: String(args.voice), ...(args.instruction ? { instruction: String(args.instruction) } : {}) } : null;
    const max = verb === 'asr' ? maxTotal(args['max-total']) : null;
    /* Recovered speech can be reused without charging. A fresh external command needs the app's approval. */
    const submitted = Boolean(line && provider.id === 'motiongit' && await lineSubmitted(root, line));
    if (submitted) billing = { credits: 0, estimated: false };
    if (verb === 'asr' && provider.id === 'motiongit' && (max !== null || ask)) {
      const price = await asrPrice(inside(root, String(args.src), { read: true }));
      const refused = overMax(price.credits, max, price.estimated);
      if (refused) throw new GetError(refused);
      await approveCharge(price.credits);
      approvedAsrCredits = price.credits;
      billing = { credits: price.credits, estimated: price.estimated };
    }
    /* the recognition gets the project's hint (C10), asked or not */
    if (verb === 'asr' && provider.id === 'motiongit' && !submitted) {
      const hint = asrHint(root, String(args.src), { terms: typeof args.terms === 'string' ? args.terms : undefined });
      if (hint.context) args.context = hint.context;
      heard = hint.heard;
    }
    await checkAsrConfiguration();
    clock.signal.throwIfAborted();
    if (asrInput) await request?.begin(asrInput, policy);
    const { speed, ...asked } = args;
    const result = await provider.run(/** @type {Verb} */ (verb), verb === 'tts' ? asked : args, ctx);
    if (generationPrice) billing = generationPrice;
    /* 总指挥 11-15 P2 #11: the line at another speed, made here from the one the service spoke (so the same line at
       another speed is not paid again), its words timed with it */
    if (verb === 'tts' && typeof speed === 'number') await atSpeed(result, speed, clock.signal);
    /* C10: a template glossary's known mishearings put back, in the text and in each word */
    if (verb === 'asr' && Object.keys(heard).length) {
      for (const row of result.index ?? []) {
        if (typeof row.text === 'string') row.text = correctHeard(row.text, heard);
        if (Array.isArray(row.words)) for (const w of row.words) if (typeof w?.token === 'string') w.token = correctHeard(w.token, heard);
      }
    }
    // A late successful response remains reusable for the initiating identity,
    // even if cancellation/account changes prohibit applying it to the VTT.
    if (asrSource) await request?.received(asrTranscript(result));
    clock.signal.throwIfAborted();
    await checkAsrConfiguration();
    if (keepWords) {
      const heard = asrTranscript(result);
      if (!heard) throw new GetError(`${provider.name} heard no timed words in ${String(args.src)}; the subtitles were left as they are.`);
      const kept = await keepWordsLand(root, String(args.src), heard, 'heard again');
      if (billing) billed?.(Number.isFinite(Number(result.receipt?.credits)) ? { ...billing, charged: Number(result.receipt.credits) } : billing);
      return [...said, kept].join('\n');
    }
    await land(root, verb, args, result, asrSource ? { origin: 'asr', source: asrSource, policy, expectedDigest: existing?.digest ?? null, signal: clock.signal } : undefined);
    /* a recognition is charged its quote exactly on success (C10 §6.1) */
    if (billing) billed?.(verb === 'asr' && Number.isFinite(Number(result.receipt?.credits)) ? { ...billing, charged: Number(result.receipt.credits) } : billing);
    if (verb === 'tts' && typeof result.receipt?.credits === 'number' && Number.isFinite(result.receipt.credits)) charged?.(result.receipt.credits);
    if (verb === 'tts') await withTail(root, result);
    /* ADuDir EP41 (a4 report P0 ②): what came in, checked against the rules of what may show (an image search's
       picture of another company's tool is said now, not when the film is done) */
    const landedPaths = verb === 'asr' ? [] : (result.files ?? []).map((f) => f?.path).filter((p) => landable(p) && !String(p).endsWith('.vtt'));
    const checked = landedPaths.length ? await import('../../src/adudir-audit.mjs').then((m) => (m.intakeOn() ? m.intakeCheck(root, landedPaths) : null)).catch(() => null) : null;
    return [...said, show(await receiptFor(root, verb, args, result.receipt)),
      ...(checked?.lines.length ? ['', 'Checked against the rules of what may show (adu-motion audit): ! breaks a rule the person set, do not use it; ~ look at it', ...checked.lines] : [])].join('\n');
  } catch (e) {
    if (asrSource && /** @type {{ requestRejected?: boolean }} */ (e)?.requestRejected === true) await request?.rejected();
    if (clock.timedOut() && verb === 'asr') throw new GetError(`${provider.name} exceeded the waiting limit. No transcript was applied; the service may already have accepted the request. Check its status before explicitly requesting transcription again.`);
    if (clock.timedOut()) throw new GetError(`${provider.name} did not finish within ${spec.timeoutSec + 60} s, so Studio stopped waiting. Nothing landed in the project; try again later.`);
    if (/** @type {{ code?: string }} */ (e)?.code === 'balance') {
      tell?.({ kind: 'balance', provider: provider.name, providerId: provider.id });
      throw new GetError(`This did not run: ${provider.name} doesn't have enough balance. The person can top it up at ${provider.billingUrl}, `
        + 'or switch to another service. Nothing was made. Stop and tell them; do not run it again until they say so.');
    }
    throw e;
  } finally {
    clock.clear();
    try { await frozen?.cleanup(); }
    finally {
      try { await request?.close(); }
      finally { await destinationRequest?.close(); }
    }
  }
}

/**
 * A time limit that stops while the person is being asked (they may take minutes; the provider does not).
 * @param {number} seconds @param {AbortSignal} outer
 */
function deadline(seconds, outer) {
  const controller = new AbortController();
  let left = seconds * 1000, since = Date.now(), fired = false;
  /** @type {NodeJS.Timeout | undefined} */
  let timer;
  const start = () => { since = Date.now(); timer = setTimeout(() => { fired = true; controller.abort(); }, Math.max(0, left)); };
  start();
  return {
    signal: AbortSignal.any([outer, controller.signal]),
    pause() { clearTimeout(timer); left -= Date.now() - since; },
    resume: start,
    clear() { clearTimeout(timer); },
    timedOut: () => fired,
  };
}

/** A project file for a provider; ASR always uses its independently copied source.
 * @param {string} root @param {string} rel @param {boolean} speech @param {AbortSignal} signal @param {'mp3'} [speechFormat]
 * @param {Awaited<ReturnType<typeof freezeTranscriptInput>> | null} [frozen] */
async function readInput(root, rel, speech, signal, speechFormat, frozen) {
  signal.throwIfAborted();
  /* 宣传片实测 #9 复测: a reference folder's recording is read through its link (the rest of #9 already did; this read did not) */
  const abs = inside(root, rel, /^assets\/ref\//.test(String(rel)) ? { read: true } : {});
  if (speech && !frozen) throw new GetError('Transcription requires a frozen source input.');
  const bytes = speech && frozen ? await speechOf(frozen.path, frozen.speechPath, signal, speechFormat) : await readFile(abs);
  signal.throwIfAborted();
  if (bytes.length > MAX_INPUT_BYTES) throw new GetError(`${rel} exceeds the 48 MiB provider input limit; split it into smaller parts first.`);
  return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

/** Bounded audio preparation joins the existing cancellable media process domain.
 * @param {string} abs @param {string} to @param {AbortSignal} signal @param {'mp3'} [speechFormat] */
async function speechOf(abs, to, signal, speechFormat) {
  const ext = extname(abs).toLowerCase();
  const format = speechFormat === 'mp3' || ext === '.mp3' ? { codec: ['-c:a', 'libmp3lame', '-b:a', '32k'], f: 'mp3' }
    : ['.mp4', '.m4a', '.m4v', '.mov', '.3gp'].includes(ext) ? { codec: ['-c:a', 'aac', '-b:a', '32k'], f: 'mp4' }
    : ext === '.wav' ? { codec: ['-c:a', 'pcm_s16le'], f: 'wav' }
    : { codec: ['-c:a', 'libopus', '-b:a', '24k'], f: ext === '.webm' ? 'webm' : 'matroska' };
  await runMediaWork(() => runMediaTool('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-i', abs, '-vn', '-map', '0:a:0', '-ac', '1', '-ar', '16000',
    ...(speechFormat === 'mp3' ? ['-af', 'aresample=async=1:first_pts=0'] : []), ...format.codec, '-fs', String(MAX_INPUT_BYTES + 1), '-f', format.f, to], speechSlots), { signal, timeout: 180_000 });
  signal.throwIfAborted();
  if ((await stat(to)).size > MAX_INPUT_BYTES) throw new GetError('The compressed speech exceeds 48 MiB; split the recording first. No audio was uploaded.');
  return readFile(to);
}

/** Whether `abs` is inside `root` once links are followed: the nearest folder of it that is there decides. */
async function landsInside(/** @type {string} */ root, /** @type {string} */ abs) {
  const top = await realpath(root);
  for (let dir = dirname(abs); ; dir = dirname(dir)) {
    const real = await realpath(dir).catch(() => null);
    if (real) return real === top || real.startsWith(`${top}${sep}`);
    if (dirname(dir) === dir) return false;
  }
}

/** A path a provider may write: under assets/, with nothing odd in it. @param {unknown} path @returns {path is string} */
function landable(path) {
  return typeof path === 'string' && path.startsWith('assets/') && !/[\\\u0000-\u001f:]/.test(path)
    && !path.split('/').some((part) => !part || part === '.' || part === '..');
}

/** A row's word times, as `{ token, startSec, endSec? }` (rows carry `start` / `end`). @param {unknown} raw */
function wordsOf(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((w) => {
    if (!w || typeof w !== 'object' || typeof w.token !== 'string' || !w.token) return [];
    const start = Number(w.startSec ?? w.start), end = Number(w.endSec ?? w.end);
    return Number.isFinite(start) && start >= 0 ? [{ token: w.token, startSec: start, ...(Number.isFinite(end) && end >= start ? { endSec: end } : {}) }] : [];
  });
}

/** Persist only the existing editable transcript contract, not provider metadata.
 * @param {RunResult} result @returns {import('./transcripts.mjs').Transcript|null} */
function asrTranscript(result) {
  for (const row of result.index ?? []) {
    const words = wordsOf(row?.words);
    if (!words.length) continue;
    const text = typeof row.text === 'string' && row.text.trim() ? row.text : words.map(word => word.token).join(' ');
    const dur = Number(row.dur), lines = spokenLines(text, words, Number.isFinite(dur) && dur > 0 ? dur * 1000 : undefined);
    if (!lines.length) continue;
    const speaker = typeof row.cast === 'string' && row.cast.trim() ? row.cast.trim() : undefined;
    return { lines, ...(speaker ? { speaker } : {}) };
  }
  return null;
}

/**
 * 总指挥 11-15 P2 #11 (`get tts --speed`): the spoken line said faster or slower with its pitch kept (ffmpeg atempo), its
 * word timings and length divided by the speed, so the transcript written beside it is the faster file's and stays true.
 * @param {RunResult} result @param {number} speed @param {AbortSignal} signal
 */
async function atSpeed(result, speed, signal) {
  if (!(speed > 0) || Math.abs(speed - 1) < 0.001) return;
  const file = (result.files ?? []).find((f) => typeof f?.path === 'string' && clipKind(f.path) === 'sound');
  if (!file) return;
  const dir = await mkdtemp(join(tmpdir(), 'adudir-tts-speed-'));
  try {
    const ext = extname(file.path) || '.wav', from = join(dir, `said${ext}`), to = join(dir, `faster${ext}`);
    await writeFile(from, file.bytes);
    await runMediaWork(() => runMediaTool('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-i', from, '-map', '0:a:0', '-af', `atempo=${speed}`, to], speechSlots), { signal, timeout: 120_000 });
    file.bytes = await readFile(to);
  } finally { await rm(dir, { recursive: true, force: true }); }
  const at = (/** @type {unknown} */ t) => (typeof t === 'number' && Number.isFinite(t) ? Math.round((t / speed) * 1000) / 1000 : t);
  for (const row of result.index ?? []) {
    if (Array.isArray(row.words)) row.words = row.words.map((/** @type {any} */ w) => ({ ...w, start: at(w?.start), end: at(w?.end) }));
    if (typeof row.dur === 'number') row.dur = at(row.dur);
  }
  const receipt = /** @type {Record<string, unknown>} */ (result.receipt ?? (result.receipt = {}));
  if (!Array.isArray(receipt)) receipt.speed = speed;
}

/**
 * aicode-22 11-15 (D), 总指挥 P2 #10: `get asr --keep-words`: the subtitles' words as they are, timed by what was heard
 * (adudir-caption-realign.mjs); lines cut out of the recording go; its translations move with their lines; a line the
 * person typed stays theirs, at its new time. One step in 剪辑动态. Returns what to say.
 * @param {string} root @param {string} src @param {import('./transcripts.mjs').Transcript} heard @param {string} how
 */
async function keepWordsLand(root, src, heard, how) {
  const { realignLines, moveTranslation } = await import('./adudir-caption-realign.mjs');
  const path = transcriptPath(src);
  const now = await readTranscript(root, src);
  if (!now?.lines.length) throw new GetError(`${src} has no subtitles any more; nothing was changed.`);
  const { lines, moves, dropped } = realignLines(now.lines, heard.lines);
  if (!lines.length) throw new GetError(`None of the subtitles' words were heard in ${src} now; nothing was changed. Is it the recording they belong to?`);
  const options = { ...(now.speaker ? { speaker: now.speaker } : {}), ...(now.cut ? { cut: true } : {}) };
  const files = [{ path, text: vttOf(lines, options) }];
  for (const language of await translationsOf(root, src)) {
    const translated = await readTranscript(root, src, language);
    if (translated) files.push({ path: transcriptPath(src, language), text: vttOf(moveTranslation(translated.lines, moves), { ...(translated.speaker ? { speaker: translated.speaker } : {}) }) });
  }
  const { writeFiles } = await import('../../src/adudir-edit.mjs');
  const step = writeFiles(root, files, { why: `get asr --keep-words ${src}`, by: process.env.ADUDIR_ASSISTANT_NAME?.trim() || 'cli' });
  await movePersonCaptions(root, path, moves);
  const clock = (/** @type {number} */ ms) => `${(ms / 1000).toFixed(2)} s`;
  return [
    `${src}: ${lines.length} subtitle line${lines.length === 1 ? '' : 's'} timed again (${how}), their words kept${files.length > 1 ? `; ${files.length - 1} translation${files.length > 2 ? 's' : ''} moved with them` : ''}.`,
    ...(dropped.length ? [`${dropped.length} not heard any more (cut out of the recording), taken out:`, ...dropped.slice(0, 12).map((l) => `  ${clock(l.startMs)} ${l.text}`), ...(dropped.length > 12 ? [`  … ${dropped.length - 12} more`] : [])] : []),
    ...(step.changed.length ? ['one step in 剪辑动态: adu-motion edit --undo takes it back'] : ['nothing changed']),
  ].join('\n');
}

/**
 * Land what a provider made: its files under assets/ (nothing else, no `..`), and for speech whose words came timed
 * (a voice-over from a service that times them, a transcript), its transcript beside it (transcripts.mjs). A voice-over
 * without word times gets none: `get asr` makes it.
 * @param {string} root @param {string} verb @param {Record<string, unknown>} args @param {RunResult} result
 * @param {Parameters<typeof writeTranscript>[4]} [provenance]
 */
async function land(root, verb, args, result, provenance) {
  for (const file of verb === 'asr' ? [] : result.files ?? []) {
    if (!landable(file?.path) || file.path.endsWith('.vtt')) continue;
    const abs = join(root, file.path);
    /* a link the project brings under assets/ is not written through to wherever it leads */
    if (!(await landsInside(root, abs))) continue;
    if ((await lstat(abs).catch(() => null))?.isSymbolicLink()) await rm(abs);
    await mkdir(dirname(abs), { recursive: true });
    await writeFile(abs, file.bytes);
    /* a sound or video made again under its name: the old take's subtitles go (its own are written below) */
    const kind = clipKind(file.path);
    if (kind === 'sound' || kind === 'video') await dropTranscripts(root, file.path);
  }
  if (verb === 'asr') {
    const transcript = asrTranscript(result);
    if (transcript) await writeTranscript(root, String(args.src), transcript, undefined, provenance);
    return;
  }
  if (verb !== 'tts' && verb !== 'asr') return;
  for (const row of result.index ?? []) {
    const src = verb === 'asr' ? String(args.src) : row?.src;
    const words = wordsOf(row?.words);
    // ADuDir: ASR source already passed projectFile; only generated TTS must live in assets/.
    if ((verb === 'tts' && !landable(src)) || !words.length) continue;
    const text = typeof row.text === 'string' && row.text.trim() ? row.text : words.map((w) => w.token).join(' ');
    const dur = Number(row.dur);
    const lines = spokenLines(text, words, Number.isFinite(dur) && dur > 0 ? dur * 1000 : undefined);
    if (!lines.length) continue;
    const speaker = typeof row.cast === 'string' && row.cast.trim() ? row.cast.trim() : undefined;
    await writeTranscript(root, src, { lines, ...(speaker ? { speaker } : {}) }, undefined, provenance ?? { origin: 'tts' });
    if (verb === 'asr') break;
  }
}

/**
 * ADuDir (EP41 report): a voice-over line's tail, from its file (adudir-speech-tail.mjs): the out point that keeps its
 * last syllable whole and where its sound goes quiet, put on its receipt. A line whose word times would have cut it
 * says so. Lines without word times (nothing to start from) have none.
 * @param {string} root @param {RunResult} result
 */
async function withTail(root, result) {
  const row = (result.index ?? [])[0];
  const words = Array.isArray(row?.words) ? /** @type {{ end?: number }[]} */ (row.words) : [];
  const lastEnd = Math.max(...words.map((w) => Number(w?.end)).filter(Number.isFinite));
  if (!row || typeof row.src !== 'string' || !Number.isFinite(lastEnd)) return;
  const tail = await speechTail(join(root, row.src), lastEnd, Number(row.dur)).catch(() => null);
  if (!tail) return;
  const receipt = /** @type {Record<string, unknown>} */ (result.receipt ?? (result.receipt = {}));
  Object.assign(receipt, { out: tail.out, speechEnd: tail.speechEnd });
  if (tail.cutEarly > 0.02) receipt.note = [receipt.note, `its last syllable runs ${Math.round(tail.cutEarly * 1000)} ms past the word timings: cut it at out (${tail.out} s), not at the last word`].filter(Boolean).join('; ');
}

/**
 * The receipt as the agent reads it. Voice-over and transcripts say the same few things whoever made them: what was
 * said comes from the transcript, when there is one. What the provider sent beyond that stays out of the agent's way.
 * @param {string} root @param {string} verb @param {Record<string, unknown>} args @param {Record<string, unknown> | unknown[]} receipt
 */
async function receiptFor(root, verb, args, receipt) {
  const facts = Array.isArray(receipt) ? { results: receipt } : receipt ?? {};
  if (verb !== 'tts' && verb !== 'asr') return facts;
  return speechReceipt(root, verb, String(verb === 'asr' ? args.src : facts.src ?? ''), facts);
}

/**
 * tts and asr receipts: the same fields, in the same order, every time. `transcript`: its path, or why there is none.
 * @param {string} root @param {'tts' | 'asr'} verb @param {string} src @param {Record<string, unknown>} r
 */
async function speechReceipt(root, verb, src, r) {
  const read = await readTranscript(root, src);
  const transcript = read ? transcriptPath(src) : 'none: the service does not time words; `get asr --src` makes one';
  /* ADuDir (EP41): `out`, where to cut it so its last syllable is whole; `speechEnd`, where its sound really goes quiet */
  if (verb === 'tts') return { src, dur: r.dur, ...(r.out != null ? { out: r.out, speechEnd: r.speechEnd } : {}), voiceId: r.voiceId ?? r.voice, skip: r.skip, note: r.note, transcript };
  const text = read ? read.lines.map((l) => l.text).join(' ') : typeof r.text === 'string' ? r.text : '';
  return { src, dur: r.dur, text: text.slice(0, 400), ...(text.length > 400 ? { textOmitted: text.length - 400 } : {}), skip: r.skip, note: r.note, transcript };
}

/** A receipt as text, without what it cost. @param {unknown} receipt */
function show(receipt) {
  /** @type {(v: unknown) => unknown} */
  const visible = (v) => Array.isArray(v) ? v.map(visible)
    : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => !BILLING.has(k)).map(([k, x]) => [k, visible(x)])) : v;
  return JSON.stringify(visible(receipt), null, 2);
}

/* ── what there is, and subtitle translation ─────────────────────────────── */

/**
 * What the agent can get here now: the verbs something connected makes, with their options, and `note`, what is not
 * connected (null: everything is). With nothing connected, no verbs and a note saying what to do instead. `only`: that
 * one verb, connected or not. `web`: with web search and reading web pages (WEB_VERBS), for an agent without its own.
 * @param {string} [only] @param {{ web?: boolean }} [options]
 * `services`: the services there are and where the person connects them (services()).
 * @returns {Promise<{ verbs: { verb: string, help: string, dir?: string, options: Record<string, Option> }[], note: string | null, services: string }>}
 */
export async function catalog(only, { web = false } = {}) {
  if (only !== undefined && !VERBS[only]) throw new HttpError(400, `there is no ${only}; there is ${Object.keys(VERBS).join(', ')}`);
  const settings = await providerSettings();
  /* the person's own services: `call`, listed with each of them, whenever there is one */
  const own = settings.custom;
  const listed = Object.entries(VERBS).filter(([verb]) => (only === undefined
    ? (verb === 'call' ? own.length > 0 : (web || !WEB_VERBS.includes(verb)) && offered(verb))
    : verb === only));
  const all = await Promise.all(listed.map(async ([verb, spec]) => ({
    verb, help: verb === 'call' && own.length ? `${spec.help} The person's services: ${servicesHelp(own).join('; ')}` : spec.help,
    ...(spec.dir ? { dir: spec.dir } : {}), options: spec.options,
    usable: verb === 'call' ? own.length > 0 : Boolean(await chooseProvider(/** @type {Verb} */ (verb), { settings })),
  })));
  const missing = all.filter((v) => !v.usable && v.verb !== 'call').map((v) => v.verb);
  if (only === undefined && !all.some((v) => v.usable)) return { verbs: [], note: nothing(), services: services() };
  const notes = [...(missing.length ? [notConnected(missing)] : []), ...(only === 'call' && !own.length ? [NO_OWN_SERVICES] : [])];
  return {
    verbs: all.filter((v) => only !== undefined || v.usable).map(({ usable: _, ...v }) => v),
    note: notes.length ? notes.join(' ') : null,
    services: services(),
  };
}

/**
 * Subtitle translation for captions.mjs, through the provider chosen for `translate`; null when none can.
 * @param {string} root @returns {Promise<TranslateLines | null>}
 */
export async function subtitleTranslator(root, /** @type {Ask | undefined} */ ask = undefined) {
  const settings = await providerSettings();
  const provider = await chooseProvider('translate', { settings });
  if (!provider) return null;
  const key = providerKey(provider, settings)?.key ?? '';
  const model = modelFor(settings, provider, 'translate'), policy = translationPolicy(provider, model, key);
  const checkConfiguration = async () => {
    const latest = await providerSettings(), selected = await chooseProvider('translate', { settings: latest });
    if (!selected || translationPolicy(selected, modelFor(latest, selected, 'translate'), providerKey(selected, latest)?.key ?? '') !== policy) {
      throw new Error('The translation account or model changed; the old result was not applied.');
    }
  };
  /** @type {TranslateLines} */
  const translate = async ({ signal = new AbortController().signal, ...job }) => {
    // A stale captured translator is refused before dispatch, even if the
    // producer persisted its submission boundary while settings changed.
    try {
      signal.throwIfAborted();
      await checkConfiguration();
      if (ask && provider.id === 'motiongit') {
        const maxCredits = translatePrice(job.lines).credits;
        if (maxCredits > 0 && await ask({ kind: 'translate', provider: 'MotionGit', maxCredits, estimated: true, externalCredits: true }) !== 'allow') {
          throw new Error('The person did not approve subtitle translation in ADu Director. Nothing was submitted.');
        }
        signal.throwIfAborted();
        await checkConfiguration();
      }
    }
    catch (error) { throw Object.assign(error instanceof Error ? error : new Error(String(error)), { requestRejected: true }); }
    const result = await provider.run('translate', job, {
      key, model, root, signal, say: () => {}, read: (path) => readInput(root, path, false, signal),
    }).catch((e) => {
      /* the person asked for it in Studio: said to them, with where to top it up */
      if (e?.code === 'balance') throw Object.assign(new Error(`${provider.name} doesn't have enough balance for this. Top it up at ${provider.billingUrl}, or switch to another service, then try again.`, { cause: e }), { requestRejected: e.requestRejected === true });
      throw e;
    });
    const lines = result.receipt?.lines;
    if (!Array.isArray(lines)) throw Object.assign(new Error(`${provider.name} answered without the translated lines.`), { translationResponseInvalid: true });
    return /** @type {string[]} */ (lines);
  };
  translate.translationPolicy = policy;
  translate.checkConfiguration = checkConfiguration;
  return translate;
}

/**
 * Transcription for Studio's "make subtitles" (captions.mjs): `get asr` for one source, through the provider chosen for
 * it. The person asked for it in Studio, so it asks nothing more. Throws `code: 'not-connected'` when nothing can.
 * @returns {Promise<import('./captions.mjs').Transcribe>}
 */
export async function subtitleTranscriber() {
  return async (root, src, signal) => {
    if (!(await chooseProvider('asr', { settings: await providerSettings() }).catch(() => null))) {
      throw Object.assign(new Error(notConnected(['asr'])), { code: 'not-connected' });
    }
    await runGet(root, 'asr', { src }, { yes: true, signal });
  };
}

/* ── asking the person ───────────────────────────────────────────────────── */

/**
 * Questions for the person in the Studio pages showing a project: an `{ type: 'ask', ask }` event on its stream, until
 * one page answers (or 15 minutes pass, or the run is called off); then `{ type: 'asked', id }` so every page drops it.
 * A Notice is told the same way, as `{ type: 'notice', notice }`, and wants no answer.
 * `roots`: the projects pages are watching now.
 * @typedef {{ type: 'ask', ask: Spend & { id: string } } | { type: 'asked', id: string } | { type: 'notice', notice: Notice & { id: string } }} AskEvent
 * @param {{ emit: (root: string, event: AskEvent) => void, roots: () => string[] }} pages
 */
export function createAsks(pages) {
  /** @type {Map<string, { root: string, event: { type: 'ask', ask: Spend & { id: string } }, settle: (answer: 'allow' | 'deny' | 'timeout') => void }>} */
  const waiting = new Map();
  const real = (/** @type {string} */ path) => { try { return realpathSync(path); } catch { return resolve(path); } };
  return {
    /** @param {string} root @param {Spend} spend @param {AbortSignal} [signal] @returns {Promise<'allow' | 'deny' | 'timeout' | null>} */
    ask(root, spend, signal) {
      const shown = pages.roots().find((r) => real(r) === real(root));
      if (!shown) return Promise.resolve(null);
      const id = randomUUID();
      const event = /** @type {const} */ ({ type: 'ask', ask: { id, ...spend } });
      return new Promise((done) => {
        const settle = (/** @type {'allow' | 'deny' | 'timeout'} */ answer) => {
          clearTimeout(timer);
          signal?.removeEventListener('abort', cancel);
          waiting.delete(id);
          pages.emit(shown, { type: 'asked', id });
          done(answer);
        };
        const cancel = () => settle('timeout');
        const timer = setTimeout(cancel, ASK_WAIT_MS);
        timer.unref();
        signal?.addEventListener('abort', cancel, { once: true });
        waiting.set(id, { root: shown, event, settle });
        pages.emit(shown, event);
      });
    },
    /** The person's answer from a page; false when nothing waits for it (answered elsewhere, or too late). @param {string} id @param {boolean} allow */
    answer(id, allow) {
      const one = waiting.get(id);
      one?.settle(allow ? 'allow' : 'deny');
      return Boolean(one);
    },
    /** Tell the pages showing the project (none showing it: nobody is told). @param {string} root @param {Notice} notice */
    tell(root, notice) {
      const shown = pages.roots().find((r) => real(r) === real(root));
      if (shown) pages.emit(shown, { type: 'notice', notice: { id: randomUUID(), ...notice } });
    },
    /** The questions waiting in a project, for a page that opens meanwhile. @param {string} root */
    pending(root) {
      return [...waiting.values()].filter((w) => w.root === root).map((w) => w.event);
    },
  };
}

/* ── the route ───────────────────────────────────────────────────────────── */

/**
 * Studio's `/api/get` (the CLI, with the launch key; a page answers asks with its cookie):
 *   GET  /api/get[?verb=][&web=1] → { verbs: [{ verb, help, dir?, options }], note, services }: what can be got here now
 *                           (see catalog; `web=1` for an agent without web tools of its own)
 *   POST /api/get           { folder, verb, args, via?, model?, yes? } → { ok: true, text } once it is done, or
 *                           { ok: false, code, text }: code 2, not a project or a wrong command; 1, it did not run
 *   POST /api/get/asks/:id  { allow } → { answered }: the person's answer to a question about spending
 * @param {Req} req @param {Res} res @param {string[]} parts the path after /api/get @param {ReturnType<typeof createAsks>} asks
 */
export async function getRoute(req, res, parts, asks) {
  if (!parts.length && req.method === 'GET') {
    const query = new URL(req.url ?? '', 'http://studio').searchParams;
    return json(res, 200, await catalog(query.get('verb') ?? undefined, { web: query.get('web') === '1' }));
  }
  /* ADuDir (C15): a question about spending asked by a command (audit --look), answered by the person in a page */
  if (parts[0] === 'ask' && parts.length === 1 && req.method === 'POST') {
    const { folder, spend } = /** @type {{ folder?: unknown, spend?: any }} */ (await readJson(req));
    const paid = spend && typeof spend === 'object' && ['tts', 'asr', 'translate'].includes(spend.kind) && typeof spend.title === 'string' && typeof spend.body === 'string'
      && Number.isFinite(spend.maxCredits) && spend.maxCredits >= 0;
    const ok = paid || spend && typeof spend === 'object' && spend.kind === 'look' && typeof spend.title === 'string' && typeof spend.body === 'string'
      && Number.isSafeInteger(spend.images) && spend.images > 0 && Number.isSafeInteger(spend.maxCredits) && spend.maxCredits >= 0;
    if (!ok || typeof folder !== 'string') return json(res, 400, { error: 'ask needs a folder and a spend: look (title, body, images, maxCredits) or tts/asr/translate (title, body, maxCredits)' });
    const controller = new AbortController();
    res.once('close', () => { if (!res.writableEnded) controller.abort(); });
    const pick = (/** @type {string} */ k, /** @type {number} */ n) => (typeof spend[k] === 'string' ? spend[k].slice(0, n) : undefined);
    const answer = await asks.ask(resolve(folder), /** @type {any} */ (paid ? { kind: spend.kind, provider: pick('provider', 40) ?? 'MotionGit', maxCredits: spend.maxCredits,
      ...(spend.externalCredits === true ? { externalCredits: true, estimated: spend.estimated === true } : {}),
      estimatedCredits: Number.isFinite(spend.estimatedCredits) ? spend.estimatedCredits : null, title: pick('title', 120), body: pick('body', 600), allowLabel: pick('allowLabel', 20), denyLabel: pick('denyLabel', 20),
      ...(Number.isSafeInteger(spend.lines) ? { lines: spend.lines } : {}), ...(Array.isArray(spend.ids) ? { ids: spend.ids.filter((/** @type {unknown} */ i) => typeof i === 'string').slice(0, 200) } : {}) } : { kind: 'look', provider: pick('provider', 40) ?? 'MotionGit', model: pick('model', 40), images: spend.images,
      estimatedCredits: Number.isFinite(spend.estimatedCredits) ? spend.estimatedCredits : null, maxCredits: spend.maxCredits,
      title: pick('title', 120), body: pick('body', 600), allowLabel: pick('allowLabel', 20), denyLabel: pick('denyLabel', 20) }), controller.signal);
    if (!controller.signal.aborted) json(res, 200, { answer });
    return;
  }
  if (parts[0] === 'asks' && parts[1] && req.method === 'POST') {
    const { allow } = /** @type {{ allow?: unknown }} */ (await readJson(req));
    return json(res, 200, { answered: asks.answer(parts[1], allow === true) });
  }
  if (parts.length || req.method !== 'POST') throw new HttpError(404, 'no such API');
  const body = /** @type {{ folder?: unknown, verb?: unknown, args?: unknown, via?: unknown, model?: unknown, yes?: unknown }} */ (await readJson(req));
  /* the CLI gone (Ctrl-C): the run stops with it */
  const controller = new AbortController();
  res.once('close', () => { if (!res.writableEnded) controller.abort(); });
  try {
    const root = resolve(String(body.folder ?? ''));
    if (!(await stat(join(root, FILM_FILE)).catch(() => null))?.isFile()) throw usage(`${root} is not a project; \`adu-motion open\` makes one`);
    const given = body.args && typeof body.args === 'object' && !Array.isArray(body.args) ? /** @type {Record<string, unknown>} */ (body.args) : {};
    /** @type {{ credits: number, estimated: boolean, charged?: number } | null} */
    let billing = null;
    const text = await runGet(root, String(body.verb ?? ''), given, {
      billed: (/** @type {{ credits: number, estimated: boolean, charged?: number }} */ b) => { billing = b; },
      ...(typeof body.via === 'string' && body.via ? { via: body.via } : {}),
      ...(typeof body.model === 'string' && body.model ? { model: body.model } : {}),
      yes: body.yes === true,
      ask: (spend) => asks.ask(root, spend, controller.signal),
      tell: (notice) => asks.tell(root, notice),
      signal: controller.signal,
    });
    json(res, 200, { ok: true, text, ...(billing ? { billing } : {}) });
  } catch (e) {
    if (controller.signal.aborted) return;
    json(res, 200, { ok: false, code: e instanceof GetError ? e.code : 1, text: e instanceof Error ? e.message : String(e) });
  }
}
