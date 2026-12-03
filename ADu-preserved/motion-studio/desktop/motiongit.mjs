/**
 * ADuDir: MotionGit 对话引擎(阿杜导演右侧窗口直接用 MotionGit 的大模型)。
 *
 * 按 MotionGit 草案合同(88)：OpenAI 兼容的 POST /api/v1/chat/completions(SSE、tools 透传)、GET /api/v1/chat/models、
 * GET /api/v1/usage。用一把 MotionGit Key（用户 11-14：Key 只有一种，模板里带的 Key 和账户 Key 能力相同，也能对话；
 * 服务端不再返回 template_key_not_allowed，旧服务端返回时给一句通用的话）。每个请求带 X-MotionGit-Client: adudir/<版本>。
 *
 * 跑起来就是 App 自己的 Pi 智能体(pi-agent.mjs)：agent-roster.mjs 的 motiongit 一格存 Key(直接存在应用里，0600 文件)
 * 和模型，harness('motiongit') 给 Pi 这家服务。本模块只管：地址、请求头、读模型目录、看图探测、把服务端的错误码说成中文。
 *
 * Reads no Electron module, so `node --test` can use it.
 */
import { probeRequest } from './agent-roster.mjs';

export const MOTIONGIT_BASE_URL = 'https://motiongit.com/api/v1';
export const MOTIONGIT_KEY_ENV = 'ADUDIR_MOTION_MOTIONGIT_KEY';
/** 模型目录没给价格(或单位不认识)时的说法；有价格时按目录说(motiongitPriceNote)。 */
export const MOTIONGIT_BILLING_NOTE = '按你的 MotionGit 账户计费，不扣阿杜积分';
/** 用户自己账户的 Key(Account Key)在这里拿。 */
export const MOTIONGIT_KEY_PAGE = 'https://motiongit.com/settings/support/keys';
/** MotionGit 单个请求的上限 8 MB(88)；图片(base64)在发出前按这个预算少带(pi-config fitImages)，给文字留 2 MB。 */
export const MOTIONGIT_REQUEST_LIMIT = 8 * 1024 * 1024;
export const MOTIONGIT_IMAGE_BUDGET = 6 * 1024 * 1024;
/** 每张图按 1500 token 预占(88 的计价口径)。 */
export const MOTIONGIT_IMAGE_TOKENS = 1500;
/** 看不了图的模型：写进系统提示，免得它说自己看过画面。 */
export const MOTIONGIT_TEXT_ONLY_NOTE = '你现在用的模型看不了图片：adudir_look 等工具返回的画面不会给你，不要说自己看过画面。需要核对画面时，请用户在阿杜里看，或换一个能看图的模型。';

/**
 * Pi 认不出 motiongit.com，会按 OpenAI 官方的写法组请求(store:false、max_completion_tokens、reasoning 时的 reasoning_effort 与
 * developer 角色)；MotionGit 只收 OpenAI chat 的标准参数(r57 真 Key 实测三轮都回 unsupported_parameter)。models.json 里给这家服务的 compat。
 * stream_options(include_usage)保留：用量靠它。
 */
export const MOTIONGIT_COMPAT = Object.freeze({ supportsStore: false, supportsDeveloperRole: false, supportsReasoningEffort: false, maxTokensField: 'max_tokens' });

export const clientHeaders = (version) => ({ 'X-MotionGit-Client': `adudir/${String(version || 'dev').replace(/[^\w.+-]/g, '')}` });

const SAY = {
  invalid_key: 'MotionGit 不认这个 Key：请到 motiongit.com 的账户设置里，重新复制你自己账户的 Key。',
  template_key_not_allowed: 'MotionGit 暂时不接受这个 Key 用来对话：请到 motiongit.com 账户设置里检查这个 Key，或换一把 MotionGit Key 再试。',
  scope_missing: '这个 Key 没有对话权限（llm.chat）。请在 motiongit.com 账户设置里给它加上“对话”权限，或新建一个带对话权限的 Key。',
  insufficient_credits: 'MotionGit 账户余额不够了：到 motiongit.com 充值后再试，或者先换回别的引擎。',
  key_budget_exceeded: '已经用到你给这个 Key 设的预算上限：到 motiongit.com 调高预算或等下个周期，再试。',
  account_budget_exceeded: 'MotionGit 账户已达到预算上限：请到账户设置检查预算，调高预算或等下个周期后再试。',
  request_budget_exceeded: '这次请求超过了单次请求预算：请减少请求内容，或调高单次请求预算后再试。',
  budget_exceeded: '已经用到你给这个 Key 设的预算上限：到 motiongit.com 调高预算或等下个周期，再试。',
  payment_required: 'MotionGit 本次请求无法通过计费检查：请检查账户余额和预算设置后再试。',
  // 429 统一指 Aripu 额度用完、限流、故障或超时(88)，带 Retry-After(通常 60 秒)，不扣积分
  rate_limited: 'MotionGit 对话服务正忙，约 60 秒后再试（没有扣积分）。',
  preview_only: 'MotionGit 对话还没对你的账号开放，请先换回别的引擎。',
  key_disabled: '这个 Key 已经停用：到 motiongit.com/settings/support/keys 启用它，或新建一个 Key 再粘贴进来。',
  provider_failed: '对话服务暂时不可用，没有扣积分：请稍后再试，或先换回别的引擎。',
  provider_unavailable: '对话服务暂时不可用，没有扣积分：请稍后再试，或先换回别的引擎。',
  unsupported_model: 'MotionGit 不再提供这个模型：请重新打开 MotionGit 设置，点「检查并保存」换到可用的模型。',
  unsupported_parameter: 'MotionGit 不接受这次请求里的某个参数，阿杜这边需要更新：请先换别的引擎，并告诉我们。',
  invalid_image: '这张图片的格式 MotionGit 不支持（支持 JPEG / PNG / GIF / WebP）。',
  invalid_input: 'MotionGit 不接受这次请求的内容：请换个说法，或开一段新对话再试。',
  request_too_large: '这次请求超过了 MotionGit 的 8 MB 上限（图片太多或太大）：阿杜下一轮会少带几张图，请再试一次。',
  unreachable: '暂时连不上 MotionGit：请等几秒再试一次；如果开着代理或 VPN，可以先关掉再试。',
};
const CODES = Object.keys(SAY).filter((code) => code !== 'unreachable');

/** 服务端回答 → { code, message }(已知错误码的中文说法)；不是 MotionGit 的已知错误时 null。 */
export function motiongitProblem(status, body, retryAfter = null) {
  let parsed = body;
  if (typeof body === 'string') { try { parsed = JSON.parse(body); } catch { parsed = { text: body }; } }
  const error = parsed?.error && typeof parsed.error === 'object' ? parsed.error : parsed ?? {};
  const said = String(error.code ?? error.type ?? '');
  const code = said === 'invalid_input' && error.upstream_code === 'invalid_image' ? 'invalid_image'
    : CODES.includes(said) ? said
    : status === 413 ? 'request_too_large'
    : status === 401 ? 'invalid_key'
      : status === 402 ? 'payment_required'
        : status === 429 ? 'rate_limited'
          : status === 502 || status === 503 ? 'provider_unavailable'
            : null;
  if (!code) return null;
  const wait = Number(retryAfter);
  const param = code === 'unsupported_parameter' && typeof error.param === 'string' && /^[\w.[\]-]{1,80}$/.test(error.param) ? error.param : '';
  const message = code === 'rate_limited' && Number.isFinite(wait) && wait > 0 ? SAY.rate_limited.replace('约 60 秒', `约 ${Math.ceil(wait)} 秒`)
    : code === 'unsupported_parameter' && param ? SAY.unsupported_parameter.replace('这次请求里的某个参数', `参数 ${param}`) : SAY[code];
  return { code, message, ...(param ? { param } : {}) };
}

/**
 * 对话里一轮失败时(Pi 把服务端的回答写进错误)：认得出是 MotionGit 的错误码就换成中文说法，`code: 'motiongit'`。
 * @param {{ id: string }} provider @param {unknown} error
 */
export function motiongitError(provider, error) {
  if (provider?.id !== 'motiongit') return null;
  const e = /** @type {any} */ (error);
  const said = [e?.message, typeof e?.data === 'string' ? e.data : JSON.stringify(e?.data ?? '')].filter(Boolean).join(' ');
  // Pi embeds the JSON error body in its message. Prefer its declared code over words
  // in an upstream message (which may mention a different budget or balance error).
  const declared = /"code"\s*:\s*"([^"\\]*)"/.exec(said)?.[1];
  const declaredCode = declared === 'invalid_input' && /"upstream_code"\s*:\s*"invalid_image"/.test(said) ? 'invalid_image' : declared;
  const code = (declaredCode !== undefined ? CODES.includes(declaredCode) ? declaredCode : null : CODES.find((c) => new RegExp(`\\b${c}\\b`).test(said)))
    ?? (/\b413\b/.test(said) ? 'request_too_large' : /\b401\b/.test(said) ? 'invalid_key' : /\b402\b/.test(said) ? 'payment_required' : /\b429\b/.test(said) ? 'rate_limited'
      : /\b50[23]\b/.test(said) ? 'provider_unavailable' : null);
  if (!code) return null;
  const param = code === 'unsupported_parameter' ? /"param"\s*:\s*"([\w.[\]-]{1,80})"/.exec(said)?.[1] : undefined;
  const message = param ? SAY.unsupported_parameter.replace('这次请求里的某个参数', `参数 ${param}`) : SAY[code];
  return Object.assign(new Error(message), { code: 'motiongit', motiongit: code, ...(param ? { param } : {}) });
}

async function ask(fetchImpl, url, init) {
  try { return { res: await fetchImpl(url, { ...init, signal: AbortSignal.timeout(60_000) }) }; }
  catch { return { error: { ok: false, code: 'unreachable', error: SAY.unreachable } }; }
}

const finite = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const flag = (model, name) => typeof model[name] === 'boolean' ? model[name] : typeof model.capabilities?.[name] === 'boolean' ? model.capabilities[name] : null;

/**
 * 模型目录的一项 → 只留阿杜用得上的字段(以接口返回为准，不写死)：
 * { id, vision, tools, contextWindow?, maxOutputTokens?, pricing?: { unit, input, output, minPerRequest? } }。
 * vision/tools 读 `vision`/`tools`，也认 `capabilities.vision`/`capabilities.tools`。
 */
export function motiongitModel(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || !raw.id) return null;
  const p = raw.pricing && typeof raw.pricing === 'object' ? raw.pricing : null;
  const pricing = p && typeof p.unit === 'string' && finite(p.input) && finite(p.output)
    ? { unit: p.unit, input: p.input, output: p.output, ...(finite(p.min_credits_per_request) ? { minPerRequest: p.min_credits_per_request } : finite(p.minPerRequest) ? { minPerRequest: p.minPerRequest } : {}) }
    : null;
  const context = raw.context_window ?? raw.contextWindow, output = raw.max_output_tokens ?? raw.maxOutputTokens;
  return {
    id: raw.id, vision: flag(raw, 'vision') !== false, tools: flag(raw, 'tools') === true,
    ...(Number.isSafeInteger(context) && context > 0 ? { contextWindow: context } : {}),
    ...(Number.isSafeInteger(output) && output > 0 ? { maxOutputTokens: output } : {}),
    ...(pricing ? { pricing } : {}),
  };
}

/** 按目录里的价格说：「输入每 1 万 token 5 积分、输出 25 积分，每次至少 1 积分，每张图按 1500 token 预占（10 积分 = 1 元）」；没有或不认识时用 MOTIONGIT_BILLING_NOTE。 */
export function motiongitPriceNote(pricing, { vision = false, locale = 'zh' } = {}) {
  if (!pricing || pricing.unit !== 'credits_per_10k_tokens' || !finite(pricing.input) || !finite(pricing.output)) return locale === 'zh' ? MOTIONGIT_BILLING_NOTE : 'Billed to your MotionGit account, not ADu credits';
  if (locale !== 'zh') {
    const minimum = finite(pricing.minPerRequest) && pricing.minPerRequest > 0 ? `; minimum ${pricing.minPerRequest} credits per request` : '';
    return `Input: ${pricing.input} credits per 10,000 tokens; output: ${pricing.output} credits per 10,000 tokens${minimum}${vision ? `; each image reserves ${MOTIONGIT_IMAGE_TOKENS} tokens` : ''}. Charged to your MotionGit account, not ADu credits`;
  }
  const min = finite(pricing.minPerRequest) && pricing.minPerRequest > 0 ? `，每次至少 ${pricing.minPerRequest} 积分` : '';
  return `输入每 1 万 token ${pricing.input} 积分、输出 ${pricing.output} 积分${min}${vision ? `，每张图按 ${MOTIONGIT_IMAGE_TOKENS} token 预占` : ''}（10 积分 = 1 元），从你的 MotionGit 账户扣，不扣阿杜积分`;
}

/** 读模型目录(也就是验 Key)：{ ok, models, catalog } 或 { ok: false, code, error }。只留声明了能调用工具的(tools: true)。 */
export async function listMotiongitModels({ baseUrl, key, version, fetch: fetchImpl = fetch }) {
  const { res, error } = await ask(fetchImpl, `${baseUrl}/chat/models`, { headers: { authorization: `Bearer ${key}`, ...clientHeaders(version) } });
  if (error) return error;
  const text = await res.text().catch(() => '');
  if (!res.ok) {
    const problem = motiongitProblem(res.status, text, res.headers?.get?.('retry-after'));
    return { ok: false, code: problem?.code ?? 'http', error: problem?.message ?? `MotionGit 回答了 ${res.status}，请稍后再试。` };
  }
  let body;
  try { body = JSON.parse(text); } catch { return { ok: false, code: 'http', error: 'MotionGit 的模型目录读不懂，请稍后再试。' }; }
  const seen = new Set();
  const catalog = (Array.isArray(body?.data) ? body.data : []).map(motiongitModel)
    .filter((m) => m && m.tools && !seen.has(m.id) && seen.add(m.id));
  if (!catalog.length) return { ok: false, code: 'no-models', error: '这个 Key 下没有能调用工具的对话模型（阿杜要靠工具干活）。' };
  return { ok: true, models: catalog.map((m) => m.id), catalog };
}

/** 问一次：能看图的模型带一张小图，看不了图的(vision: false)只发一句文字；Key、额度、模型都过了才保存。 */
export async function probeMotiongit({ baseUrl, key, model, version, vision = true, fetch: fetchImpl = fetch }) {
  const req = probeRequest('chat', baseUrl, key, model);
  if (!vision) req.body = { model, max_tokens: 16, messages: [{ role: 'user', content: '回答 ok' }] };
  const { res, error } = await ask(fetchImpl, req.url, { method: 'POST', headers: { ...req.headers, ...clientHeaders(version) }, body: JSON.stringify(req.body) });
  if (error) return error;
  if (res.ok) return { ok: true };
  const text = await res.text().catch(() => '');
  const problem = motiongitProblem(res.status, text, res.headers?.get?.('retry-after'));
  if (problem) return { ok: false, code: problem.code, error: problem.message };
  if (/image|vision|multimodal|modalit/i.test(text)) return { ok: false, code: 'no-images', error: `${model} 不能看图，阿杜要看画面：请换一个能看图的模型。` };
  return { ok: false, code: 'http', error: `MotionGit 回答了 ${res.status}，请稍后再试。` };
}
