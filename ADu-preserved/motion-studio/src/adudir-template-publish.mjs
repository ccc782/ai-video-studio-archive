// @ts-check
/**
 * ADuDir C17 §2 / §4 (motiongit-com-c5, 11-11): MotionGit's Creator API for a template made here, with the person's
 * linked account Key (`mgk_…`, scope templates.publish; the guide: llm.deep). Used by the desktop's main process
 * (「上传到 MotionGit」, the deep production's template_guide) and by `adu-motion template publish`; the deep agent's own
 * tool service never holds the Key (it asks the app).
 *
 *   upload    POST /api/v1/templates/uploads {filename, bytes, sha256} → {upload_id, part_size, parts}
 *             PUT  /api/v1/templates/uploads/:id/parts/:n   (n = 1 … parts, part_size bytes each, the last the rest)
 *             POST /api/v1/templates/uploads/:id/complete → {template_id, release_id, status, inspect: {ok, problems}}
 *   cover     POST /api/v1/assets/uploads {mime, max_bytes, purpose} → {asset_id, upload_url}; PUT upload_url
 *   metadata  PATCH /api/v1/templates/:id {title, description, category, tags, cover_asset_id?}
 *   submit    POST /api/v1/templates/:id/releases/:rid/submit {pricing} → {status: review | published, url}
 *   me        GET /api/v1/me → features.paid_templates.available (whether 「设置价格」 is offered)
 *   guide     GET /api/v1/template-guide[/:section] (header x-motiongit-client: adudir/<version>)
 *
 * Every error is `{error: {code, message}}`, its message already for the person (C17 §2); a code without one gets
 * words here. No Key ever leaves for an address other than MotionGit's own (or a loopback test server).
 */
import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { basename } from 'node:path';
import { plainWords } from './adudir-template-author.mjs';

/** MotionGit's template categories (its catalog's), as the person reads them. */
export const TEMPLATE_CATEGORIES = Object.freeze([
  { id: 'talk', name: '口播视频' }, { id: 'explainer', name: '知识讲解' }, { id: 'product', name: '产品视频' },
  { id: 'industry', name: '行业广告' }, { id: 'music', name: '音乐视频' }, { id: 'art', name: '视觉艺术' }, { id: 'life', name: '生活 Vlog' },
]);
const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]']);
const ID = /^[\w.:-]{1,200}$/;
export const COVER_MAX_BYTES = 10 * 1024 * 1024;
export const PRICE_MAX_CNY = 9999;
export const TITLE_MAX = 60, DESCRIPTION_MAX = 140, TAGS_MAX = 6;

/** Words for codes that come without a message (or when the service could not be reached). */
const WORDS = {
  network: '连不上 MotionGit，请检查网络后再试',
  unlinked: '还没有关联 MotionGit 账户：在阿杜导演「设置 → MotionGit」里关联后再试',
  invalid_key: 'MotionGit 不认这个账户 Key：请在「设置 → MotionGit」里重新关联',
  scope_missing: '这个账户 Key 没有发布模板的权限：请在「设置 → MotionGit」里重新关联账户',
  scope_denied: '这个账户不能发布模板',
  paid_templates_unavailable: '这个账户现在不能设置价格，请选「免费分享」',
  rate_limited: '操作太频繁了，请稍后再试',
  upload_limit: '今天上传得太多了，请明天再试',
  input_too_large: '模板太大，超过了 MotionGit 的上传上限',
  invalid_upload: '上传的内容不完整，请重新上传',
  upload_conflict: '这次上传已经变了，请重新上传',
  release_exists: '这个版本号已经上传过：把模板的版本号改大一点（如 1.0.1）再上传',
  version_not_increased: '版本号要比已经发布或提交过的版本大：请让阿杜把模板的版本号改大一点（如 1.0.1）再上传',
  release_incomplete: '模板还缺发布需要的内容（参数、使用指南、许可或演示视频）：请让阿杜检查模板，补齐后再上传',
  cover_invalid: '封面要是 PNG、JPEG 或 WebP 图片',
  client_not_allowed: '模板制作手册只在阿杜导演的深度制作里提供',
  template_guide_unavailable: '模板制作手册暂时还没上线，请稍后再试',
  template_guide_section_not_found: '手册里没有这一章：先看目录',
  inspect_failed: '模板没有通过 MotionGit 的检查',
  not_found: 'MotionGit 上找不到这个模板',
  invalid: '填写的内容不符合要求，请检查后再试',
  free_to_paid: '这个模板以前免费分享过，不能改成付费',
  guide_unavailable: '模板制作手册暂时打不开，请稍后再试',
  response_invalid: 'MotionGit 的回复读不懂，请稍后再试',
};

export class TemplateApiError extends Error {
  /** @param {string} code @param {string} message @param {number} [status] @param {{ problems?: any[] }} [extra] */
  constructor(code, message, status = 0, extra = {}) { super(message); this.name = 'TemplateApiError'; this.code = code; this.status = status; this.problems = extra.problems ?? []; }
}
/** Codes said in our own words even when MotionGit says them too (what to do next, here). */
const OWN_WORDS = new Set(['unlinked', 'network', 'version_not_increased', 'paid_templates_unavailable', 'release_incomplete', 'client_not_allowed']);
/** @param {string} code @param {number} [status] @param {string} [said] */
const apiError = (code, status, said) => new TemplateApiError(code, (!OWN_WORDS.has(code) && said && said.trim()) || WORDS[/** @type {keyof typeof WORDS} */ (code)] || (said && said.trim()) || `MotionGit 没有完成这一步（${code}）`, status);

/**
 * MotionGit's address: https://motiongit.com, or a loopback test server. Takes it with or without /api/v1.
 * @param {string | undefined} given
 */
export function motionGitOrigin(given) {
  const value = given?.trim();
  if (!value) return 'https://motiongit.com';
  const u = new URL(value);
  const loopback = u.protocol === 'http:' && LOOPBACK.has(u.hostname);
  if (u.username || u.password || u.search || u.hash || !(loopback || (u.protocol === 'https:' && u.hostname === 'motiongit.com' && !u.port))) throw new Error('MotionGit 地址无效');
  return `${u.origin}${u.pathname.replace(/\/+$/, '').replace(/\/api\/v1$/, '')}`;
}

/**
 * The client. `key()`: the linked account's Key, read at each call (linking or switching the account takes effect at
 * once). `client`: `adudir/<version>`.
 * @param {{ key: () => string | null, base?: string, client: string, fetch?: typeof fetch }} o
 */
export function templateApi(o) {
  const origin = motionGitOrigin(o.base);
  const api = `${origin}/api/v1`;
  const fetcher = o.fetch ?? fetch;
  const client = o.client.replace(/[^\w./+-]/g, '');
  /**
   * @param {string} method @param {string} route
   * @param {{ json?: unknown, body?: Buffer | Uint8Array, type?: string, signal?: AbortSignal }} [r]
   */
  const call = async (method, route, r = {}) => {
    const key = o.key();
    if (!key) throw apiError('unlinked');
    const body = r.json !== undefined ? JSON.stringify(r.json) : r.body;
    /** @type {Response} */ let res;
    try {
      res = await fetcher(`${api}/${route}`, { method, redirect: 'error', signal: r.signal, body: /** @type {any} */ (body),
        headers: { Authorization: `Bearer ${key}`, 'X-MotionGit-Client': client, 'Accept-Language': 'zh-CN', ...(body !== undefined ? { 'Content-Type': r.json !== undefined ? 'application/json' : r.type ?? 'application/octet-stream' } : {}) } });
    } catch (e) {
      if (r.signal?.aborted) throw new TemplateApiError('cancelled', '已停止');
      throw apiError('network');
    }
    const text = await res.text().catch(() => '');
    /** @type {any} */ let value = null;
    try { value = text ? JSON.parse(text) : {}; } catch { if (res.ok) throw apiError('response_invalid', res.status); }
    if (!res.ok) {
      const code = typeof value?.error?.code === 'string' && /^[\w.-]{1,80}$/.test(value.error.code) ? value.error.code
        : res.status === 401 ? 'invalid_key' : res.status === 403 ? 'scope_denied' : res.status === 404 ? 'not_found' : res.status === 413 ? 'input_too_large' : res.status === 429 ? 'rate_limited' : 'response_invalid';
      const said = typeof value?.error?.message === 'string' ? value.error.message.replace(/\bmgk?_[A-Za-z0-9_-]+/g, '').slice(0, 300) : '';
      const error = apiError(code, res.status, said);
      if (Array.isArray(value?.error?.problems)) error.problems = value.error.problems;
      throw error;
    }
    return value;
  };
  const id = (/** @type {unknown} */ v) => { const s = String(v ?? ''); if (!ID.test(s)) throw apiError('response_invalid'); return encodeURIComponent(s); };
  return {
    origin,
    /** @param {AbortSignal} [signal] */
    me: (signal) => call('GET', 'me', { signal }),
    /** Whether this account may set a price (C17 §2): only `features.paid_templates.available === true`. @param {AbortSignal} [signal] */
    async paidTemplatesAvailable(signal) { return paidTemplatesAvailable(await call('GET', 'me', { signal })); },
    /** The template guide: its contents, or one section. @param {string | undefined} section @param {AbortSignal} [signal] */
    guide(section, signal) {
      if (section !== undefined && !/^[a-z0-9][a-z0-9-]{0,63}$/.test(section)) throw new TemplateApiError('invalid', '章节 id 只用小写字母、数字和中划线');
      return call('GET', section ? `template-guide/${section}` : 'template-guide', { signal });
    },
    /** @param {{ filename: string, bytes: number, sha256: string }} file @param {AbortSignal} [signal] */
    async createUpload(file, signal) {
      const v = await call('POST', 'templates/uploads', { json: file, signal });
      if (typeof v?.upload_id !== 'string' || !ID.test(v.upload_id) || !Number.isSafeInteger(v.part_size) || v.part_size < 1 || !Number.isSafeInteger(v.parts) || v.parts < 1) throw apiError('response_invalid');
      return /** @type {{ upload_id: string, part_size: number, parts: number }} */ (v);
    },
    /** @param {string} upload @param {number} n @param {Buffer} part @param {AbortSignal} [signal] */
    putPart: (upload, n, part, signal) => call('PUT', `templates/uploads/${id(upload)}/parts/${n}`, { body: part, signal }),
    /** @param {string} upload @param {AbortSignal} [signal] */
    complete: (upload, signal) => call('POST', `templates/uploads/${id(upload)}/complete`, { signal }),
    /** An upload given up (the person stopped it, or a part failed): MotionGit drops its parts. @param {string} upload */
    abort: (upload) => call('POST', `templates/uploads/${id(upload)}/abort`, {}),
    /** A cover picture as a private asset: its id. @param {{ mime: string, bytes: Buffer }} cover @param {AbortSignal} [signal] */
    async uploadCover(cover, signal) {
      if (!/^image\/(png|jpeg|webp)$/.test(cover.mime) || cover.bytes.length < 12 || cover.bytes.length > COVER_MAX_BYTES) throw new TemplateApiError('invalid', '封面要是 PNG、JPEG 或 WebP 图片，不超过 10 MB');
      // C17 §2 names the upload, not its purpose: `reference` is the image purpose MotionGit takes now (assets.ts)
      const made = await call('POST', 'assets/uploads', { json: { mime: cover.mime, max_bytes: cover.bytes.length, purpose: 'reference' }, signal });
      if (typeof made?.asset_id !== 'string' || !ID.test(made.asset_id) || typeof made.upload_url !== 'string') throw apiError('response_invalid');
      const target = new URL(made.upload_url, `${api}/`);
      if (target.origin !== new URL(origin).origin) throw apiError('response_invalid');
      await call('PUT', target.pathname.replace(/^\/api\/v1\//, ''), { body: cover.bytes, type: cover.mime, signal });
      return /** @type {string} */ (made.asset_id);
    },
    /** @param {string | number} template @param {{ title: string, description: string, category: string, tags: string[], cover_asset_id?: string }} meta @param {AbortSignal} [signal] */
    patch: (template, meta, signal) => call('PATCH', `templates/${id(template)}`, { json: meta, signal }),
    /** @param {string | number} template @param {string | number} release @param {Pricing} pricing @param {AbortSignal} [signal] */
    submit: (template, release, pricing, signal) => call('POST', `templates/${id(template)}/releases/${id(release)}/submit`, { json: { pricing }, signal }),
    /** @param {string | number} template @param {AbortSignal} [signal] */
    get: (template, signal) => call('GET', `templates/${id(template)}`, { signal }),
    /** @param {AbortSignal} [signal] */
    mine: (signal) => call('GET', 'templates/mine', { signal }),
  };
}

/** @typedef {{ mode: 'free' } | { mode: 'paid', amount_cny: number }} Pricing */
/** @typedef {ReturnType<typeof templateApi>} TemplateApi */

/** `GET /me`'s answer: whether 「设置价格」 is offered. Anything but an explicit true is no. @param {any} me */
export function paidTemplatesAvailable(me) { return me?.features?.paid_templates?.available === true; }

/**
 * The pricing the person chose, checked: free, or a price in yuan (two decimals, 0.01 – 9999) only when the account may.
 * @param {{ mode?: unknown, amount?: unknown }} chosen @param {boolean} paidAllowed
 * @returns {Pricing}
 */
export function pricingOf(chosen, paidAllowed) {
  if (chosen?.mode !== 'paid') return { mode: 'free' };
  if (!paidAllowed) throw new TemplateApiError('paid_templates_unavailable', WORDS.paid_templates_unavailable);
  const amount = typeof chosen.amount === 'string' ? Number(chosen.amount.trim()) : Number(chosen.amount);
  if (!Number.isFinite(amount) || amount < 0.01 || amount > PRICE_MAX_CNY || Math.round(amount * 100) !== Number((amount * 100).toFixed(6))) throw new TemplateApiError('invalid', `价格要在 0.01–${PRICE_MAX_CNY} 元之间，最多两位小数`);
  return { mode: 'paid', amount_cny: Math.round(amount * 100) / 100 };
}

/**
 * What the person filled in, checked as MotionGit checks it (PATCH): a title (1–60), a short description (≤ 140), a
 * category of MotionGit's, up to 6 tags of 20 characters.
 * @param {{ title?: unknown, description?: unknown, category?: unknown, tags?: unknown }} m
 */
export function metadataOf(m) {
  const title = String(m?.title ?? '').trim(), description = String(m?.description ?? '').trim(), category = String(m?.category ?? '');
  if (!title || [...title].length > TITLE_MAX) throw new TemplateApiError('invalid', `名称要写，最多 ${TITLE_MAX} 个字`);
  if ([...description].length > DESCRIPTION_MAX) throw new TemplateApiError('invalid', `简介最多 ${DESCRIPTION_MAX} 个字`);
  if (!TEMPLATE_CATEGORIES.some((c) => c.id === category)) throw new TemplateApiError('invalid', '请选一个分类');
  const tags = (Array.isArray(m?.tags) ? m.tags : typeof m?.tags === 'string' ? m.tags.split(/[,，、\s]+/) : []).map((t) => String(t).trim()).filter(Boolean).slice(0, TAGS_MAX).map((t) => [...t].slice(0, 20).join(''));
  return { title, description, category, tags };
}

/**
 * Upload, complete, describe, submit (C17 §2): the package at `file`, its metadata and cover, its pricing. Progress is
 * said as it goes (`stage`: upload | check | cover | details | submit; `done`/`total` bytes while uploading).
 * @param {TemplateApi} api
 * @param {{ file: string, meta: { title: string, description: string, category: string, tags: string[] }, cover?: { mime: string, bytes: Buffer } | null, pricing: Pricing,
 *   onProgress?: (p: { stage: 'upload' | 'check' | 'cover' | 'details' | 'submit', done?: number, total?: number }) => void, signal?: AbortSignal }} o
 * @returns {Promise<{ templateId: string, releaseId: string, status: string, url: string | null }>}
 */
export async function publishTemplate(api, o) {
  const size = statSync(o.file).size, bytes = readFileSync(o.file);
  if (bytes.length !== size) throw new TemplateApiError('invalid_upload', '模板文件在读取时变了，请重新保存后再上传');
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const say = o.onProgress ?? (() => {});
  const upload = await api.createUpload({ filename: basename(o.file), bytes: size, sha256 }, o.signal);
  /** @type {any} */ let done;
  try {
    say({ stage: 'upload', done: 0, total: size });
    for (let n = 1; n <= upload.parts; n++) {
      const start = (n - 1) * upload.part_size, end = Math.min(size, start + upload.part_size);
      if (start >= size) throw new TemplateApiError('response_invalid', WORDS.response_invalid);
      await api.putPart(upload.upload_id, n, bytes.subarray(start, end), o.signal);
      say({ stage: 'upload', done: end, total: size });
    }
    say({ stage: 'check' });
    done = await api.complete(upload.upload_id, o.signal);
  } catch (error) {
    /* stopped or failed before MotionGit took the package: its parts are dropped (an upload complete already ended is not
       there any more: that answer is ignored) */
    await api.abort(upload.upload_id).catch(() => {});
    throw error;
  }
  if (done?.status === 'rejected' || done?.inspect?.ok === false) {
    const problems = Array.isArray(done?.inspect?.problems) ? done.inspect.problems : [];
    throw new TemplateApiError('inspect_failed', WORDS.inspect_failed, 422, { problems });
  }
  if (done?.template_id == null || done?.release_id == null) throw new TemplateApiError('response_invalid', WORDS.response_invalid);
  let cover;
  if (o.cover) { say({ stage: 'cover' }); cover = await api.uploadCover(o.cover, o.signal); }
  say({ stage: 'details' });
  await api.patch(done.template_id, { ...o.meta, ...(cover ? { cover_asset_id: cover } : {}) }, o.signal);
  say({ stage: 'submit' });
  const submitted = await api.submit(done.template_id, done.release_id, o.pricing, o.signal);
  const status = typeof submitted?.status === 'string' ? submitted.status : 'review';
  let url = typeof submitted?.url === 'string' ? submitted.url : null;
  if (url) { try { const u = new URL(url, api.origin); url = u.protocol === 'https:' || LOOPBACK.has(u.hostname) ? u.href : null; } catch { url = null; } }
  return { templateId: String(done.template_id), releaseId: String(done.release_id), status, url };
}

/** A status as the person reads it. @param {string} status */
export const statusText = (status) => ({ published: '已发布', review: '审核中', draft: '草稿', rejected: '没有通过审核' })[status] ?? status;

/** A problem MotionGit's check gave back, as a line. @param {any} p */
export const remoteProblemLine = (p) => (typeof p === 'string' ? `✗ ${plainWords(p)}` : `${p?.level === 'warn' ? '!' : '✗'} ${plainWords(String(p?.message ?? p?.code ?? ''))}${p?.path ? `（${p.path}）` : ''}`);

/**
 * The template guide as the agent reads it (C17 §4, MotionGit af7c0b45): the contents
 * `{profile, version, title, sections: [{id, title, summary, bytes}]}`, or one section `{version, id, title, summary, body}`.
 * @param {any} value @param {string | undefined} section
 */
export function guideText(value, section) {
  if (section) {
    if (typeof value?.body !== 'string') throw new TemplateApiError('response_invalid', WORDS.guide_unavailable);
    return [`# ${value.title ?? section}（手册 ${value.version ?? ''}，章节 ${value.id ?? section}）`, ...(value.summary ? [value.summary] : []), '', value.body].join('\n');
  }
  if (!Array.isArray(value?.sections)) throw new TemplateApiError('response_invalid', WORDS.guide_unavailable);
  return [`${value.title ?? '模板制作手册'}（版本 ${value.version ?? ''}）的目录：`,
    ...value.sections.map((/** @type {any} */ s) => `- ${s?.id}：${s?.title ?? ''}${s?.summary ? ` —— ${s.summary}` : ''}`),
    '', '读一章：template_guide 带上 section（章节 id）。'].join('\n');
}
