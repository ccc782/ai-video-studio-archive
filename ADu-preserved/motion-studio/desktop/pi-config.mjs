/**
 * What the app's own agent (Pi, src/pi-agent.mjs) runs with, and how what it does reads in the chat (ACP).
 *
 * The service is one provider in Pi's `models.json`: the person's own key on one of three APIs, with the models they
 * named; the chat's menu switches between them (`modelOption`).
 *
 * Reads no Electron module, so `node --test` can use it.
 */

// ADuDir: one timeout policy for transport, Pi clients and the useful failure text (#89/#92).
import { WAIT_MINUTES } from './pi-request-policy.mjs';

/** The person's own key's API, as Pi names it. */
export const PI_APIS = Object.freeze({ chat: 'openai-completions', responses: 'openai-responses', anthropic: 'anthropic-messages' });

/**
 * The reasoning efforts a model of the person's own can offer, in order: `auto` sends no reasoning setting (the
 * service decides, as it always did), the others are Pi's thinking levels. Which of them a model offers is the
 * person's to say in Settings (the engine cannot know what a service's model takes); a model they said nothing of offers
 * `auto` alone.
 */
export const EFFORTS = Object.freeze(['auto', 'off', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max']);

/** The efforts a model offers, as kept: known ones, each once, in EFFORTS' order; `auto` alone when none. */
export function effortLevels(value) {
  const asked = new Set(Array.isArray(value) ? value.map(String) : []);
  const levels = EFFORTS.filter((e) => asked.has(e));
  return levels.length ? levels : ['auto'];
}

/**
 * Each model's efforts, for the models named: the ones it offers (`levels`) and the one a conversation starts on
 * (`effort`, one of them; the first when the one asked is not).
 * @param {unknown} raw @param {string[]} models
 * @returns {Record<string, { levels: string[], effort: string }>}
 */
export function modelEfforts(raw, models) {
  const all = raw && typeof raw === 'object' ? /** @type {Record<string, any>} */ (raw) : {};
  return Object.fromEntries(models.map((model) => {
    const levels = effortLevels(all[model]?.levels);
    const effort = levels.includes(String(all[model]?.effort)) ? String(all[model].effort) : levels[0];
    return [model, { levels, effort }];
  }));
}

/** The provider that thinks: the same service, its models told which levels they take. */
export const THINKING = (/** @type {string} */ id) => `${id}-thinking`;

/* what a level is called on the wire: Pi's own names, but "none" for off on OpenAI's APIs */
const wire = (/** @type {string} */ api, /** @type {string} */ level) => (level === 'off' && api !== 'anthropic-messages' ? 'none' : level);

/**
 * The pictures one request carries at most (their base64, bytes): 32 MB, the request size Anthropic's API documents
 * as its limit. Pi makes each picture at most 2000 px and 4.5 MB as it reads it (its defaults), so
 * a frame keeps its full quality; but every picture goes again with each request after it, and the context's token
 * count hardly sees a picture's bytes, so nothing else keeps a conversation that looks at many frames under a service's
 * size limit. Past this, the oldest are left out of the request (never out of the conversation).
 */
export const IMAGE_BUDGET = 32 * 1024 * 1024;
/** A model service refusing a request as too large: HTTP 413, as services and the proxies before them say it. */
export const TOO_LARGE = /^\s*413\b|request entity too large|payload too large|request_too_large|request too large/i;

/**
 * The tool results whose pictures a request carries: the latest few that hold one. An older one's pictures are left out
 * of the request; the agent reads a file again when it needs to look back.
 */
export const KEEP_PICTURE_RESULTS = 5;

/**
 * The conversation as one request sends it: pictures only in the latest KEEP_PICTURE_RESULTS tool results that hold
 * one, and all of them within `budget` (bytes of base64), the newest kept. Each picture left out is a line saying so
 * and which file it was, so the agent can read it again. `messages` the same when nothing is left out; `kept`, the
 * bytes of the pictures that go.
 * @param {any[]} messages @param {number} budget
 * @returns {{ messages: any[], kept: number }}
 */
export function fitImages(messages, budget) {
  /* which file each tool call read, to name a picture left out */
  const paths = new Map();
  for (const m of messages) {
    if (m?.role !== 'assistant' || !Array.isArray(m.content)) continue;
    for (const c of m.content) if (c?.type === 'toolCall' && typeof c.arguments?.path === 'string') paths.set(c.id, c.arguments.path);
  }
  let used = 0;
  let cut = false;
  let results = 0;
  const out = [...messages];
  for (let i = out.length - 1; i >= 0; i--) {
    const m = out[i];
    if (!Array.isArray(m?.content) || !m.content.some((c) => c?.type === 'image')) continue;
    const old = m.role === 'toolResult' && ++results > KEEP_PICTURE_RESULTS;
    const content = [...m.content];
    // A single result may hold a chronological frame sequence: budget its last frames first, preserving wire order.
    for (let j = content.length - 1; j >= 0; j--) {
      const c = content[j];
      if (c?.type !== 'image') continue;
      const size = String(c.data ?? '').length;
      if (!old && used + size <= budget) { used += size; continue; }
      cut = true;
      const path = m.role === 'toolResult' ? paths.get(m.toolCallId) : undefined;
      content[j] = { type: 'text', text: `[A picture${path ? ` (${path})` : ''} was left out of this request to keep it small. Read it again to see it.]` };
    }
    out[i] = { ...m, content };
  }
  return { messages: cut ? out : messages, kept: used };
}

/** A context length for a model the service does not describe. */
const CONTEXT = 128_000;
// ADuDir: adapt #88 to the fork's existing per-service model list; no guessed model catalogue.
export function contextLength(value) {
  return typeof value === 'number' && Number.isInteger(value) && value >= 32_000 && value <= 10_000_000 ? value : null;
}
export function modelContexts(raw, models) {
  const values = raw && typeof raw === 'object' ? raw : {};
  return Object.fromEntries(models.flatMap(model => contextLength(values[model]) ? [[model, values[model]]] : []));
}

/**
 * Pi's `models.json` for the service and its models. The service twice: as itself, where no model is told to reason
 * (`auto`: no reasoning setting is sent), and as THINKING(id) with the models that offer levels, each told exactly
 * which (Pi sends the one picked; the others are not there).
 * @param {{ id: string, api: string, baseUrl: string, apiKeyEnv: string }} provider @param {string[] | string} models
 * @param {Record<string, { levels: string[] }>} [efforts]
 * @param {Record<string, number>} [contexts]
 * @param {{ textOnly?: string[], maxTokens?: Record<string, number> }} [limits] ADuDir: 服务目录说看不了图的模型只收文字；
 *   目录给了输出上限的按它(否则按上下文的四分之一、最多 32k)。
 */
export function modelsJson(provider, models, efforts = {}, contexts = {}, limits = {}) {
  const names = [models].flat();
  const capped = (/** @type {string} */ model) => {
    const own = Math.min(Math.floor((contextLength(contexts[model]) ?? CONTEXT) / 4), 32_000), said = limits.maxTokens?.[model];
    return Number.isSafeInteger(said) && said > 0 ? Math.min(own, said) : own;
  };
  const entry = (/** @type {string} */ model, /** @type {string[] | null} */ levels) => ({
    id: model,
    name: model,
    input: limits.textOnly?.includes(model) ? ['text'] : ['text', 'image'],
    contextWindow: contextLength(contexts[model]) ?? CONTEXT,
    maxTokens: capped(model),
    reasoning: Boolean(levels),
    ...(levels ? { thinkingLevelMap: Object.fromEntries(EFFORTS.slice(1).map((l) => [l, levels.includes(l) ? wire(provider.api, l) : null])) } : {}),
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
  });
  // ADuDir: a service may name headers of its own (MotionGit: X-MotionGit-Client); never the key, which stays in apiKey.
  // ADuDir: a service that is not OpenAI itself may name its request compat (MotionGit: max_tokens, no store/developer/reasoning_effort)
  const service = { baseUrl: provider.baseUrl, api: provider.api, apiKey: `$${provider.apiKeyEnv}`, ...(provider.headers ? { headers: { ...provider.headers } } : {}),
    ...(provider.compat ? { compat: { ...provider.compat } } : {}) };
  const thinking = names.map((m) => [m, (efforts[m]?.levels ?? []).filter((l) => l !== 'auto')]).filter(([, levels]) => levels.length);
  return {
    providers: {
      [provider.id]: { ...service, models: names.map((m) => entry(m, null)) },
      ...(thinking.length ? { [THINKING(provider.id)]: { ...service, models: thinking.map(([m, levels]) => entry(/** @type {string} */ (m), /** @type {string[]} */ (levels))) } } : {}),
    },
  };
}

/** The model as a config option the chat's menu reads (ACP): the models named, and the one a session runs. */
export function modelOption(models, current) {
  return { id: 'model', name: 'Model', category: 'model', type: 'select', currentValue: current, options: models.map((m) => ({ value: m, name: m })) };
}

const EFFORT_NAMES = { auto: 'Auto', off: 'Off', minimal: 'Minimal', low: 'Low', medium: 'Medium', high: 'High', xhigh: 'Extra high', max: 'Max' };

/** The reasoning effort as a config option (ACP), for a model offering more than one; null otherwise. */
export function effortOption(/** @type {string[]} */ levels, /** @type {string} */ current) {
  if (levels.length < 2) return null;
  return { id: 'effort', name: 'Effort', category: 'thought_level', type: 'select', currentValue: current,
    options: levels.map((l) => ({ value: l, name: EFFORT_NAMES[/** @type {keyof typeof EFFORT_NAMES} */ (l)] ?? l })) };
}

/** A tool call as the chat reads it (ACP): its kind, its title, and what it was run with. */
export function toolCall(name, args) {
  const a = args && typeof args === 'object' ? args : {};
  const path = typeof a.path === 'string' ? a.path : typeof a.file_path === 'string' ? a.file_path : '';
  switch (name) {
    case 'bash': return { kind: 'execute', title: String(a.command ?? 'bash'), rawInput: { command: String(a.command ?? '') } };
    case 'read': return { kind: 'read', title: `Read ${path}`, rawInput: { path } };
    case 'edit': return { kind: 'edit', title: `Edit ${path}`, rawInput: { path } };
    case 'write': return { kind: 'edit', title: `Write ${path}`, rawInput: { path } };
    case 'ask': return { kind: 'other', title: String(a.questions?.[0]?.question ?? 'Ask'), rawInput: a };
    case 'grep': case 'find': case 'ls': return { kind: 'search', title: `${name} ${String(a.pattern ?? a.path ?? '')}`.trim(), rawInput: a };
    default: return { kind: 'other', title: name, rawInput: a };
  }
}

/** A tool's result as ACP content: its text, and its pictures (a frame it read). */
export function toolContent(result) {
  const blocks = Array.isArray(result?.content) ? result.content : [];
  return blocks.flatMap((b) => (b?.type === 'text' && typeof b.text === 'string' ? [{ type: 'content', content: { type: 'text', text: b.text } }]
    : b?.type === 'image' && typeof b.data === 'string' ? [{ type: 'content', content: { type: 'image', data: b.data, mimeType: String(b.mimeType ?? 'image/png') } }]
      : []));
}

/** How a run ended, as ACP says it, from Pi's last answer; an error is thrown (the chat shows it). */
export function stopReason(message) {
  switch (message?.stopReason) {
    case 'length': return 'max_tokens';
    case 'aborted': return 'cancelled';
    case 'error': {
      const said = String(message.errorMessage || 'The model did not answer.');
      throw Object.assign(new Error(failureText(said)), { details: said });
    }
    default: return 'end_turn';
  }
}

// ADuDir: do not turn rate limits, user cancellation or arbitrary provider failures into timeouts.
export function failureText(said) {
  const text = String(said ?? '').trim();
  if (/request timed out|headers timeout|body timeout/i.test(text)) {
    return `模型服务连续 ${WAIT_MINUTES} 分钟未返回数据，重试后仍未响应。请检查服务连接后重试。`;
  }
  if (/^context overflow recovery failed/i.test(text) || /context[_ ](?:length|window)|maximum context|too many tokens/i.test(text)) {
    return `${text} 请新建对话，或检查所选模型的上下文长度设置。`;
  }
  if (TOO_LARGE.test(text)) return '请求内容超过模型服务的大小限制。请减少附件或缩短对话后重试，必要时新建对话。';
  return text;
}

/** How full the context is after an answer (ACP usage_update): what the conversation takes, of the model's window. */
export function contextUsed(message, model) {
  const u = message?.usage;
  if (!u || !model?.contextWindow) return null;
  const counts = [u.input ?? 0, u.cacheRead ?? 0, u.cacheWrite ?? 0, u.output ?? 0];
  if (!counts.every(n => typeof n === 'number' && Number.isFinite(n) && n >= 0)) return null;
  const used = counts.reduce((sum, n) => sum + n, 0);
  // ADuDir: Pi's failure placeholders are zeroed; they are not a provider's report of zero consumption.
  if (!used && (message.stopReason === 'error' || message.stopReason === 'aborted')) return null;
  return { used, size: model.contextWindow };
}

/** Where each service the person's own key may be for is topped up, by its address. */
const BILLING = [
  { host: /(^|\.)openai\.com$/, name: 'OpenAI', url: 'https://platform.openai.com/settings/organization/billing' },
  { host: /(^|\.)anthropic\.com$/, name: 'Anthropic', url: 'https://console.anthropic.com/settings/billing' },
  { host: /(^|\.)openrouter\.ai$/, name: 'OpenRouter', url: 'https://openrouter.ai/settings/credits' },
  { host: /(^|\.)deepseek\.com$/, name: 'DeepSeek', url: 'https://platform.deepseek.com/top_up' },
  { host: /(^|\.)googleapis\.com$/, name: 'Google Gemini', url: 'https://aistudio.google.com/apikey' },
];

/**
 * When the model's service has no balance left for an answer, as each says it (not a plain rate limit): others' 402
 * (OpenRouter, DeepSeek), OpenAI's `insufficient_quota`, Anthropic's "credit balance is too low". Pi's error is the
 * API's status and its words ("402 …").
 */
const NO_BALANCE = /(?:^|[\s"':])402\s|payment required|insufficient_quota|insufficient[ _]balance|credit balance is too low|exhausted balance|credits are depleted/i;

/**
 * The service an answer failed on for want of balance, and where it is topped up, the same for every service: an
 * Error with `code: 'balance'` and `balance: { provider, url }` (url null for a service not known here), else null.
 * @param {{ id: string, baseUrl: string }} provider Pi's provider (`harness(id).provider`) @param {unknown} error
 */
export function outOfBalance(provider, error) {
  const e = /** @type {any} */ (error);
  const said = [e?.message, typeof e?.data === 'string' ? e.data : JSON.stringify(e?.data ?? '')].filter(Boolean).join(' ').replace(/^Internal error:\s*/i, '');
  if (!NO_BALANCE.test(said)) return null;
  let host = '';
  try { ({ host } = new URL(provider.baseUrl)); } catch { /* no address: named by its id */ }
  const known = BILLING.find((b) => b.host.test(host.replace(/:\d+$/, '')));
  const balance = { provider: known?.name ?? (host || provider.id), url: known?.url ?? null };
  return Object.assign(new Error(`${balance.provider} doesn't have enough balance for this. Top it up there, or switch to another service, then try again.`), { code: 'balance', balance });
}
