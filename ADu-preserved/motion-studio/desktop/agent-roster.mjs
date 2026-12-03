/**
 * The agents the chat can use, as Settings → Agents shows them, and the person's choices about them:
 *
 *   · codex, claude, gemini, copilot, cursor, opencode, codebuddy, qwen, kimi — the person's own agents (agents.mjs):
 *     Codex, Claude Code, Gemini CLI, GitHub Copilot, Cursor, OpenCode, CodeBuddy, Qwen Code and Kimi. Each uses the
 *     account signed in on the computer as it is: connecting opens Terminal for its own sign-in command only when it
 *     is signed out, disconnecting only stops ADu Director using it, and connecting again uses whichever account is signed
 *     in then (one switched in the agent or its maker's app). `account` says whose it is. Codex and Claude Code are
 *     shown in the chat's menu from the start; the others once the person connects one or switches it on. Codex is
 *     connected from the start, Claude Code once the person connects it.
 *   · byok — the app's own agent (Pi, pi-agent.mjs) on the person's own key, on a standard API in one of three formats: the OpenAI
 *     Responses API (…/v1/responses), the OpenAI Chat Completions API (…/v1/chat/completions) or the Anthropic Messages
 *     API (…/v1/messages); Pi speaks each. It may name several models (the chat's menu switches between them, the first
 *     one to begin with), each with the reasoning efforts the person says it takes and the one it starts on (`efforts`;
 *     `auto` alone, sending no reasoning setting, when they said nothing). Each has to read pictures (the agent looks at its own frames): setting it up sends one small
 *     request with a picture to each, and a model that cannot take it is refused.
 *
 * One of the person's own agents not found where it is looked for can be pointed at (`locate`): the program they choose
 * is tried (it has to answer `--version`) and used from then on, until they go back to finding it (`useAutomatic`).
 * `diagnose` says what was searched, for them to read or send with an issue.
 *
 * Each has a switch for whether the chat's menu shows it. Kept in the app's data folder: agents.json (the choices) and
 * byok.key / motiongit.key (the key itself, `adu-key:v1` and the key on the next line, readable only by this user: 0600).
 *
 * State per agent: ready · off (disconnected here) · sign-in (its own sign-in is needed) · waiting (signing in, in
 * Terminal) · missing (not installed; `install` says where from) · key (no key set up) · checking (not known yet).
 *
 * Reads no Electron module, so `node --test` can use it.
 */
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PI_APIS, modelContexts, modelEfforts } from './pi-config.mjs';
import { MOTIONGIT_BASE_URL, MOTIONGIT_COMPAT, MOTIONGIT_IMAGE_BUDGET, MOTIONGIT_KEY_ENV, clientHeaders, listMotiongitModels, motiongitModel, motiongitPriceNote, probeMotiongit } from './motiongit.mjs';

/** The person's own agents, as agents.mjs AGENTS has them. */
export const OWN_AGENT_IDS = Object.freeze(['codex', 'claude', 'gemini', 'copilot', 'cursor', 'opencode', 'codebuddy', 'qwen', 'kimi', 'minimax']);
// ADuDir: motiongit — the same Pi on the person's MotionGit account key (motiongit.mjs), a slot of its own beside byok.
export const AGENT_IDS = Object.freeze([...OWN_AGENT_IDS, 'byok', 'motiongit']);
export const AGENT_NAMES = Object.freeze({
  codex: 'Codex', claude: 'Claude Code', gemini: 'Gemini CLI', copilot: 'GitHub Copilot', cursor: 'Cursor', opencode: 'OpenCode',
  codebuddy: 'CodeBuddy', qwen: 'Qwen Code', kimi: 'Kimi', minimax: 'MiniMax Code', byok: 'Own key', motiongit: 'MotionGit',
});
const isOwn = (id) => OWN_AGENT_IDS.includes(id);

/** The API formats a key can be for, and the address each starts with. */
export const BYOK_FORMATS = Object.freeze({
  responses: { name: 'OpenAI Responses API', baseUrl: 'https://api.openai.com/v1' },
  chat: { name: 'OpenAI Chat Completions API', baseUrl: 'https://api.openai.com/v1' },
  anthropic: { name: 'Anthropic Messages API', baseUrl: 'https://api.anthropic.com' },
});

/* the person's other agents: not shown until connected or switched on */
const DEFAULT_SHOWN = { codex: true, claude: true, byok: false, motiongit: false };
/* Codex is used as it is signed in on the computer from the start; Claude Code only once the person connects it, which
   signs in to their Claude subscription the first time */
const DEFAULT_DISCONNECTED = Object.freeze(['claude']);
/** How long a sign-in in Terminal is waited for, asked about every few seconds. */
const SIGN_IN_WAIT_MS = 5 * 60_000;
const SIGN_IN_POLL_MS = 3000;

/** A red 16 × 16 picture, for asking a model whether it reads pictures. */
const PROBE_PNG = 'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAFklEQVR4nGN4pqFBEmIY1TCqYfhqAACM5TYQULtblwAAAABJRU5ErkJggg==';
const PROBE_TEXT = 'What color is this picture? One word.';

function readJson(path, fallback) {
  try { return JSON.parse(readFileSync(path, 'utf8')); } catch { return fallback; }
}

/** The person's choices, as kept. */
export function readChoices(dataDir) {
  const raw = readJson(join(dataDir, 'agents.json'), {});
  const shown = { ...DEFAULT_SHOWN };
  for (const id of AGENT_IDS) if (typeof raw.shown?.[id] === 'boolean') shown[id] = raw.shown[id];
  const byok = raw.byok && typeof raw.byok === 'object' && Object.hasOwn(BYOK_FORMATS, raw.byok.format)
    ? byokChoice(raw.byok)
    : null;
  const paths = {};
  for (const id of OWN_AGENT_IDS) if (typeof raw.paths?.[id] === 'string' && raw.paths[id]) paths[id] = raw.paths[id];
  const motiongit = raw.motiongit && typeof raw.motiongit === 'object' && modelList(raw.motiongit.models).length ? {
    baseUrl: String(raw.motiongit.baseUrl ?? MOTIONGIT_BASE_URL), models: modelList(raw.motiongit.models),
    model: modelList(raw.motiongit.models)[0], last4: String(raw.motiongit.last4 ?? ''), version: String(raw.motiongit.version ?? ''),
    catalog: (Array.isArray(raw.motiongit.catalog) ? raw.motiongit.catalog : []).map(motiongitModel).filter((m) => m && modelList(raw.motiongit.models).includes(m.id)),
  } : null;
  return {
    shown,
    disconnected: Array.isArray(raw.disconnected) ? raw.disconnected.filter((id) => AGENT_IDS.includes(id)) : [...DEFAULT_DISCONNECTED],
    byok,
    motiongit,
    paths,
  };
}

/** The own key's choice as kept: its models (one kept before there could be several is the one), the first the default. */
function byokChoice(raw) {
  const models = modelList(Array.isArray(raw.models) && raw.models.length ? raw.models : [raw.model]);
  return { format: raw.format, baseUrl: String(raw.baseUrl ?? ''), model: models[0] ?? '', models, efforts: modelEfforts(raw.efforts, models), contexts: modelContexts(raw.contexts, models), last4: String(raw.last4 ?? '') };
}

/** Model names, from a list or text (separated by commas or new lines): trimmed, each once, in order. */
export function modelList(value) {
  const names = (Array.isArray(value) ? value : String(value ?? '').split(/[,\n]/)).map((m) => String(m ?? '').trim()).filter(Boolean);
  return [...new Set(names)];
}

function writeChoices(dataDir, choices) {
  mkdirSync(dataDir, { recursive: true });
  writeFileSync(join(dataDir, 'agents.json'), `${JSON.stringify(choices, null, 2)}\n`);
}

/** One request, in the format's own shape, carrying a picture. */
export function probeRequest(format, baseUrl, key, model) {
  const base = baseUrl.replace(/\/+$/, '');
  const picture = `data:image/png;base64,${PROBE_PNG}`;
  if (format === 'anthropic') {
    return {
      url: `${base}/v1/messages`,
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: { model, max_tokens: 16, messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: PROBE_PNG } }, { type: 'text', text: PROBE_TEXT }] }] },
    };
  }
  if (format === 'chat') {
    return {
      url: `${base}/chat/completions`,
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: { model, max_tokens: 16, messages: [{ role: 'user', content: [{ type: 'text', text: PROBE_TEXT }, { type: 'image_url', image_url: { url: picture } }] }] },
    };
  }
  return {
    url: `${base}/responses`,
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: { model, max_output_tokens: 16, input: [{ role: 'user', content: [{ type: 'input_text', text: PROBE_TEXT }, { type: 'input_image', image_url: picture }] }] },
  };
}

/**
 * Whether a model reads pictures: one request with a picture in it, in the format's own shape. Resolves `{ ok }` or the
 * service's own words for what went wrong (a model that cannot take pictures is said so).
 * @param {{ format: string, baseUrl: string, key: string, model: string, fetch?: typeof fetch }} o
 */
export async function probeModel({ format, baseUrl, key, model, fetch: fetchImpl = fetch }) {
  const req = probeRequest(format, baseUrl, key, model);
  let res;
  try {
    res = await fetchImpl(req.url, { method: 'POST', headers: req.headers, body: JSON.stringify(req.body), signal: AbortSignal.timeout(60_000) });
  } catch (e) {
    return { ok: false, error: `The service could not be reached: ${e instanceof Error ? e.message : String(e)}` };
  }
  if (res.ok) return { ok: true };
  const body = await res.text().catch(() => '');
  let message = body;
  try { message = JSON.parse(body)?.error?.message ?? body; } catch { /* not JSON */ }
  message = String(message).slice(0, 300);
  if (res.status === 401 || res.status === 403) return { ok: false, error: 'The service did not accept this key.' };
  if (/image|vision|multimodal|modalit/i.test(message)) return { ok: false, error: 'This model cannot read pictures, and the agent has to look at its frames: choose one that does.', code: 'no-images' };
  if (res.status === 404 && !/model/i.test(message)) return { ok: false, error: `Nothing answers at ${req.url}: check the address and the API format.` };
  return { ok: false, error: message || `The service answered ${res.status}.` };
}

/**
 * The roster: the agents' state, the person's choices, and the actions Settings and the chat take on them.
 * `onChange(list)` hears every change (Settings and the chat both redraw from it).
 *
 * @param {{
 *   dataDir: string,
 *   localAgents: () => Promise<Array<{ id: string, cli: { path: string } | null, signedIn: boolean | null, account?: object | null, install: string | null, setupRequired: string | null }>>,
 *   openSignIn: (id: string) => Promise<{ ok: boolean, error?: string }>,
 *   usePaths?: (paths: Record<string, string>) => void,
 *   pickProgram?: (id: string, words?: { title?: string, button?: string }) => Promise<string | null>,
 *   checkProgram?: (id: string, path: string) => Promise<{ ok: boolean, error?: string, code?: string }>,
 *   diagnose?: (id: string) => Promise<{ found: string | null, hint: string | null, text: string } | null>,
 *   closeSessions: (id: string) => void,
 *   onChange: (list: any[]) => void,
 *   fetch?: typeof fetch,
 *   isCurrent?: () => boolean,
 * }} deps
 */
/** Key 文件的格式标记(r59：用户定不再用系统钥匙串，Key 直接存在应用里)。 */
export const KEY_FILE_MARK = 'adu-key:v1\n';
/** 旧版钥匙串加密的 Key 文件(没有格式标记)：不解密、当作未配置时的说法。 */
export const KEY_SAY = {
  legacy: '请重新粘贴 Key（保存方式已改为直接存在应用里）',
};

export function createRoster(deps) {
  const { dataDir } = deps;
  let choices = readChoices(dataDir);
  deps.usePaths?.(choices.paths);
  /** what is happening now, beyond what is kept: a sign-in waited for, an error to show */
  const live = { waiting: {}, errors: {} };
  let local = null;

  // ADuDir: one key per slot (byok, motiongit), read once into memory and kept there after each save; every reader is
  // synchronous. r59：用户定不再用系统钥匙串——文件里就是「adu-key:v1」加 Key，只有本用户可读(0600)，读取不等任何系统授权。
  // 旧版钥匙串加密的文件(没有格式标记)不解密、不碰钥匙串，当作未配置；重新保存时覆盖，点「清除 Key」才删。
  const keySlot = (name) => {
    const file = join(dataDir, `${name}.key`);
    let opened = null, legacy = false;
    try {
      if (existsSync(file)) {
        const text = readFileSync(file, 'utf8');
        if (text.startsWith(KEY_FILE_MARK)) opened = text.slice(KEY_FILE_MARK.length).trim() || null;
        else legacy = true;
      }
    } catch { opened = null; }
    return {
      get: () => opened,
      legacy: () => legacy && !opened,
      saved: () => existsSync(file),
      save(key) {
        mkdirSync(dataDir, { recursive: true });
        // 先写同目录临时文件(0600)再换名：中途失败不留下半个 Key，旧文件(含旧格式)被整份覆盖
        const temp = `${file}.${process.pid}.tmp`;
        try {
          writeFileSync(temp, KEY_FILE_MARK + key, { mode: 0o600 });
          chmodSync(temp, 0o600);
          renameSync(temp, file);
        } catch (error) { rmSync(temp, { force: true }); throw error; }
        opened = key; legacy = false;
      },
      // 只删文件(旧格式也一样)
      clear() { rmSync(file, { force: true }); opened = null; legacy = false; },
    };
  };
  const slots = { byok: keySlot('byok'), motiongit: keySlot('motiongit') };
  const byokKey = () => slots.byok.get();

  function stateOf(id) {
    if (isOwn(id)) {
      const found = local?.find((a) => a.id === id);
      if (!found) return { status: 'checking' };
      const where = { path: found.cli?.path ?? null, chosen: choices.paths[id] ?? null };
      if (!found.cli) return { status: 'missing', install: found.install ?? null, setupRequired: found.setupRequired ?? null, ...where };
      if (choices.disconnected.includes(id)) return { status: 'off', ...where };
      if (found.signedIn === false) return { status: live.waiting[id] ? 'waiting' : 'sign-in', ...where };
      return { status: 'ready', ...where, ...(found.account ? { account: { ...found.account } } : {}) };
    }
    if (choices.disconnected.includes(id)) return { status: 'off' };
    const slot = slots[id];
    // rekey：文件还在(能清除)，但要重新粘贴，界面不说「已保存、留空沿用」
    if (choices[id] && slot.legacy()) return { status: 'key', error: KEY_SAY.legacy, rekey: true };
    if (!choices[id] || !slot.get()) return { status: 'key' };
    return { status: 'ready' };
  }

  function list() {
    return AGENT_IDS.map((id) => ({
      id,
      name: AGENT_NAMES[id],
      shown: choices.shown[id] ?? false,
      ...stateOf(id),
      ...(live.errors[id] ? { error: live.errors[id] } : {}),
      ...(id === 'motiongit' && choices.motiongit ? { motiongit: { ...choices.motiongit, models: [...choices.motiongit.models], catalog: structuredClone(choices.motiongit.catalog ?? []),
        priceNote: (({ pricing, vision } = {}) => motiongitPriceNote(pricing, { vision: vision !== false }))(choices.motiongit.catalog?.find((m) => m.id === choices.motiongit.model)) } } : {}),
      ...(id === 'byok' && choices.byok ? { byok: { ...choices.byok, models: [...choices.byok.models], efforts: modelEfforts(choices.byok.efforts, choices.byok.models), contexts: modelContexts(choices.byok.contexts, choices.byok.models) } } : {}),
    }));
  }

  const changed = () => deps.onChange(list());
  // c5 11-12 (the person's key went with no trace): the account's record is never written away by another setting's save
  // while its key is kept — only 「清除 Key」 (clearMotiongit) takes both. A record this version cannot read is kept as it was.
  const keptMotiongit = (() => { const raw = readJson(join(dataDir, 'agents.json'), {}); return raw.motiongit && typeof raw.motiongit === 'object' ? raw.motiongit : null; })();
  const save = (next, { clearingMotiongit = false } = {}) => {
    choices = next;
    const keep = !clearingMotiongit && next.motiongit === null && keptMotiongit && slots.motiongit.saved();
    writeChoices(dataDir, keep ? { ...next, motiongit: keptMotiongit } : next); changed();
  };

  async function refresh() {
    const found = await deps.localAgents().catch(() => null);
    local = found ?? local ?? [];
    changed();
    return list();
  }

  async function waitForSignIn(id) {
    live.waiting[id] = true;
    changed();
    const until = Date.now() + SIGN_IN_WAIT_MS;
    while (Date.now() < until && live.waiting[id]) {
      await new Promise((done) => setTimeout(done, SIGN_IN_POLL_MS));
      await refresh();
      if (local?.find((a) => a.id === id)?.signedIn !== false) break;
    }
    delete live.waiting[id];
    changed();
  }

  return {
    list,
    refresh,

    /** Connect: back on here; its own sign-in when it needs one. */
    async connect(id) {
      if (!AGENT_IDS.includes(id)) return { ok: false, error: `No agent ${id}` };
      delete live.errors[id];
      /* connecting one is choosing it: it is shown in the chat (and among the person's agents in Settings) */
      save({ ...choices, shown: { ...choices.shown, [id]: true }, disconnected: choices.disconnected.filter((a) => a !== id) });
      try {
        if (isOwn(id)) {
          deps.closeSessions(id);
          const [now] = (await refresh()).filter((a) => a.id === id);
          if (now?.status !== 'sign-in') return { ok: true };
          const opened = await deps.openSignIn(id);
          if (!opened.ok) { live.errors[id] = opened.error ?? 'Terminal did not open.'; changed(); return { ok: false, error: live.errors[id] }; }
          void waitForSignIn(id);
          return { ok: true };
        }
        await refresh();
        return { ok: true };
      } catch (e) {
        live.errors[id] = e instanceof Error ? e.message : String(e);
        changed();
        return { ok: false, error: live.errors[id] };
      }
    },

    /** Disconnect here only: its sessions close; its own sign-in stays as it is (connecting again uses it as it is then). */
    disconnect(id) {
      if (!AGENT_IDS.includes(id)) return;
      delete live.waiting[id];
      deps.closeSessions(id);
      save({ ...choices, disconnected: [...new Set([...choices.disconnected, id])] });
    },

    /**
     * Point at the program for one of the person's own agents: they choose it, it is tried (`--version`), and it is
     * used from then on. `words`: the dialog's title and button, in Studio's language. `{ ok: false }` without an
     * error when they cancelled.
     */
    async locate(id, words) {
      if (!isOwn(id) || !deps.pickProgram || !deps.checkProgram) return { ok: false, error: `No agent ${id}` };
      const path = await deps.pickProgram(id, words);
      if (!path) return { ok: false };
      const checked = await deps.checkProgram(id, path);
      if (!checked.ok) return { ok: false, error: checked.error ?? '', ...(checked.code ? { code: checked.code } : {}) };
      delete live.errors[id];
      deps.closeSessions(id);
      choices = { ...choices, paths: { ...choices.paths, [id]: path }, shown: { ...choices.shown, [id]: true } };
      deps.usePaths?.(choices.paths);
      save(choices);
      await refresh();
      return { ok: true };
    },

    /** Back to finding the program where it is installed. */
    async useAutomatic(id) {
      if (!Object.hasOwn(choices.paths, id)) return { ok: true };
      const { [id]: _gone, ...paths } = choices.paths;
      deps.closeSessions(id);
      choices = { ...choices, paths };
      deps.usePaths?.(choices.paths);
      save(choices);
      await refresh();
      return { ok: true };
    },

    /** What was searched for one of the person's own agents, and why it is not found (see agents.mjs diagnoseAgent). */
    async diagnose(id) {
      if (!isOwn(id) || !deps.diagnose) return null;
      const report = await deps.diagnose(id);
      void refresh();
      return report;
    },

    setShown(id, shown) {
      if (!AGENT_IDS.includes(id)) return;
      save({ ...choices, shown: { ...choices.shown, [id]: shown === true } });
    },

    /**
     * The person's own key: checked (key accepted, each model reads pictures) before it is kept. A key left empty keeps
     * the one kept already (the models or the address changed). `models`: a list, or text with the names separated by
     * commas or new lines (`model`, one name, as before). `efforts`: per model, the efforts it takes and the one it
     * starts on (pi-config.mjs EFFORTS; `auto` alone for a model not named there).
     * @param {{ format: string, baseUrl?: string, models?: string[] | string, model?: string, efforts?: Record<string, { levels?: string[], effort?: string }>, contexts?: Record<string, number>, key?: string }} config
     */
    async configureByok(config) {
      // ADuDir: a delayed probe cannot overwrite a newer configuration or revive a closed host.
      const baseline = choices;
      const format = BYOK_FORMATS[config?.format];
      if (!format) return { ok: false, error: 'Choose the API format.' };
      const baseUrl = String(config.baseUrl || format.baseUrl).trim().replace(/\/+$/, '');
      if (!/^https?:\/\/[^\s]+$/.test(baseUrl)) return { ok: false, error: 'The address has to start with https:// (or http:// for one on this computer).' };
      const models = modelList(config.models ?? config.model);
      if (!models.length) return { ok: false, error: 'Name the model.' };
      const key = String(config.key ?? '').trim() || byokKey();
      if (!key) return { ok: false, error: 'Paste the key.' };
      const probes = await Promise.all(models.map((model) => probeModel({ format: config.format, baseUrl, key, model, fetch: deps.fetch })));
      const failed = probes.findIndex((p) => !p.ok);
      if (failed >= 0) return models.length > 1 ? { ...probes[failed], error: `${models[failed]}: ${probes[failed].error}` } : probes[failed];
      if (choices !== baseline || deps.isCurrent?.() === false) return { ok: false, error: 'Agent settings changed while checking. Please reopen the settings and try again.' };
      slots.byok.save(key);
      delete live.errors.byok;
      save({
        ...choices,
        shown: { ...choices.shown, byok: true },
        disconnected: choices.disconnected.filter((a) => a !== 'byok'),
        byok: { format: config.format, baseUrl, model: models[0], models, efforts: modelEfforts(config.efforts, models), contexts: modelContexts(config.contexts, models), last4: key.slice(-4) },
      });
      deps.closeSessions('byok');
      changed();
      return { ok: true };
    },

    /**
     * What a session of the app's own agent runs with (pi-agent.mjs): Pi's own folder, the service (Pi's provider:
     * its API, address and the variable its key is in), the models (`model` the one it starts on), and the key itself
     * (`env`).
     */
    /**
     * ADuDir: the person's MotionGit account key (motiongit.mjs). The key is checked by reading the models it may use
     * (GET /chat/models: a template's built-in key, a key without llm.chat, an account out of credits are each said in
     * Chinese) and by one request with a picture to the first; only then is it kept (the key file, 0600). `version`: the app's,
     * for X-MotionGit-Client. `baseUrl`: the host's (a development fake), else motiongit.com.
     * @param {{ key?: string, baseUrl?: string, version?: string }} config
     */
    async configureMotiongit(config) {
      const baseline = choices;
      const baseUrl = String(config?.baseUrl || MOTIONGIT_BASE_URL).trim().replace(/\/+$/, '');
      if (!/^https:\/\/[^\s]+$/.test(baseUrl) && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(`${baseUrl}/`)) return { ok: false, error: 'MotionGit 地址无效。' };
      const key = String(config?.key ?? '').trim() || slots.motiongit.get();
      if (!key) return { ok: false, error: '请粘贴你 MotionGit 账户的 Key。' };
      const version = String(config?.version || deps.appVersion || '');
      const listed = await listMotiongitModels({ baseUrl, key, version, fetch: deps.fetch });
      if (!listed.ok) return listed;
      const first = listed.catalog?.find((m) => m.id === listed.models[0]);
      const probed = await probeMotiongit({ baseUrl, key, model: listed.models[0], version, vision: first?.vision !== false, fetch: deps.fetch });
      if (!probed.ok) return probed;
      const stale = () => choices !== baseline || deps.isCurrent?.() === false;
      if (stale()) return { ok: false, error: '设置在检查期间变了，请重新打开再试。' };
      slots.motiongit.save(key);
      delete live.errors.motiongit;
      save({
        ...choices,
        shown: { ...choices.shown, motiongit: true },
        disconnected: choices.disconnected.filter((a) => a !== 'motiongit'),
        motiongit: { baseUrl, models: listed.models, model: listed.models[0], last4: key.slice(-4), version, catalog: listed.catalog ?? [] },
      });
      deps.closeSessions('motiongit');
      changed();
      return { ok: true, models: listed.models, priceNote: motiongitPriceNote(first?.pricing, { vision: first?.vision !== false }) };
    },

    /** ADuDir: 清除 MotionGit Key(r57：实测时没法清，只能去 Finder 删文件)：删掉 motiongit.key，回到未配置。 */
    clearMotiongit() {
      slots.motiongit.clear();
      delete live.errors.motiongit;
      save({ ...choices, motiongit: null }, { clearingMotiongit: true });
      deps.closeSessions('motiongit');
      changed();
      return { ok: true };
    },

    harness(id) {
      if (id === 'motiongit') {
        const key = slots.motiongit.get();
        if (!choices.motiongit || !key) return null;
        const { baseUrl, models, catalog = [] } = choices.motiongit;
        // the app's version now (the host's), not the one kept when the key was checked
        const provider = { id: 'motiongit', api: PI_APIS.chat, baseUrl, apiKeyEnv: MOTIONGIT_KEY_ENV, headers: clientHeaders(deps.appVersion || choices.motiongit.version), compat: { ...MOTIONGIT_COMPAT } };
        // 目录里的上下文、输出上限与能否看图(以接口返回为准)
        const contexts = Object.fromEntries(catalog.flatMap((m) => m.contextWindow ? [[m.id, m.contextWindow]] : []));
        const maxTokens = Object.fromEntries(catalog.flatMap((m) => m.maxOutputTokens ? [[m.id, m.maxOutputTokens]] : []));
        const textOnly = catalog.filter((m) => m.vision === false).map((m) => m.id);
        // 云端模型只拿阿杜的 MCP 执行器，不给本机文件与 shell(r54)
        // 单个请求上限 8 MB：图片在发出前按 MOTIONGIT_IMAGE_BUDGET 少带(老的先换成文字说明)
        return { home: join(dataDir, 'agents', 'motiongit', 'pi'), provider, model: models[0], models: [...models], efforts: modelEfforts(undefined, models), contexts: modelContexts(contexts, models), env: { [MOTIONGIT_KEY_ENV]: key }, mcpOnly: true,
          imageBudget: MOTIONGIT_IMAGE_BUDGET,
          ...(Object.keys(maxTokens).length ? { maxTokens } : {}), ...(textOnly.length ? { textOnly } : {}) };
      }
      if (id !== 'byok') return null;
      const key = byokKey();
      if (!choices.byok || !key) return null;
      const { format, baseUrl, model, models, efforts, contexts } = choices.byok;
      const provider = { id: 'byok', api: PI_APIS[format], baseUrl, apiKeyEnv: 'ADUDIR_MOTION_BYOK_KEY' };
      // ADuDir: 自备 Key 的云端模型(我的豆包)同 MotionGit：只拿阿杜的 MCP 执行器，不给本机文件与 shell(r54，安全优先)
      return { home: join(dataDir, 'agents', 'byok', 'pi'), provider, model, models: [...models], efforts: modelEfforts(efforts, models), contexts: modelContexts(contexts, models), env: { ADUDIR_MOTION_BYOK_KEY: key }, mcpOnly: true };
    },
  };
}
