// @ts-check
/**
 * Which provider serves each verb of `adu-motion get`.
 *
 * ADuDir (11-09, the person's decision: no web version, no keys of other services): media comes through the person's
 * MotionGit account, linked in the desktop app; there is no page where keys are pasted, and Studio's
 * `/api/providers` is gone. A key set in the environment where the engine runs still connects its provider (a
 * development run's). What follows is the engine's rule, kept for that case.
 *
 * A person's own key for ElevenLabs, OpenAI, Google (the Gemini API), fal.ai, Groq, Azure Speech, Pexels, Pixabay,
 * Brave Search or Tavily pays that service directly for what it can do. Each makes a kind of media with the model the person chose for
 * it (the provider's first unless they did).
 * Who serves a verb: `--via <provider>` on the command, else the person's choice for that kind of media (`use` in providers.json),
 * while it can; else nothing does. Every provider is treated alike: a kind with no choice goes to the first provider,
 * by name, that is connected and makes it (when one is connected, and when the one it had goes), and a choice the
 * person made is never changed.
 * Listing voices is part of voice-over: the provider that speaks finds the voices, so they never differ. Reading a web
 * page is part of web search the same way.
 */
import { kindOf, modelFor, providerKey, readSettings } from '../keys.mjs';
import elevenlabs from './elevenlabs.mjs';
import openai from './openai.mjs';
import google from './google.mjs';
import fal from './fal.mjs';
import pexels from './pexels.mjs';
import pixabay from './pixabay.mjs';
import brave from './brave.mjs';
import tavily from './tavily.mjs';
import groq from './groq.mjs';
import azure from './azure.mjs';
import doubao from './doubao.mjs';
import motiongit from './motiongit.mjs';

/**
 * @typedef {import('./contract.mjs').Provider} Provider @typedef {import('./contract.mjs').Verb} Verb
 * @typedef {import('../keys.mjs').ProviderSettings} ProviderSettings
 */

/** The providers paid with the person's own key. */
const OWN = [elevenlabs, openai, google, fal, pexels, pixabay, brave, tavily, groq, azure, doubao, motiongit];

/** The kinds of media a provider and model are chosen for (`use` and `model` in providers.json). */
const USE_VERBS = /** @type {Verb[]} */ (['tts', 'music', 'sfx', 'asr', 'image', 'image-search', 'video', 'translate', 'web-search']);

export const listProviders = () => OWN;

/** Where the person links the account that makes media in ADu Director, said the same way everywhere. */
export const LINK_MOTIONGIT = 'In the ADu Director desktop app, the person links their MotionGit account (设置 → MotionGit 账户, or 关联 MotionGit Key under 积分 at the bottom left)';
export const NO_OTHER_KEYS = 'ADu Director takes no keys of other services';

/**
 * The provider `id` when it can serve `verb` now. `strict` (asked for by name on the command): a sentence saying why
 * not, instead of null.
 * @param {string} id @param {Verb} verb @param {ProviderSettings} settings @param {boolean} strict
 */
async function named(id, verb, settings, strict) {
  const provider = OWN.find((p) => p.id === id);
  const fail = (/** @type {string} */ why) => { if (strict) throw new Error(why); return null; };
  if (!provider) return fail(`There is no provider "${id}": use ${OWN.map((p) => p.id).join(', ')}.`);
  if (!provider.verbs.includes(verb)) return fail(`${provider.name} does not do ${verb}.`);
  if (!providerKey(provider, settings)) return fail(provider.accountKey ? `${provider.name} is not linked here. ${LINK_MOTIONGIT}.` : `${provider.name} is not connected here: ${NO_OTHER_KEYS}.`);
  return provider;
}

/** The saved choices. */
export const providerSettings = () => readSettings();

/**
 * Who serves `verb`: `via` (a provider id from `--via`), else the person's choice while it can. null:
 * nothing is chosen, or what is chosen cannot serve now.
 * @param {Verb} verb @param {{ via?: string | null, settings?: ProviderSettings }} [options]
 * @returns {Promise<Provider | null>}
 */
export async function chooseProvider(verb, { via, settings } = {}) {
  const saved = settings ?? await providerSettings();
  /* every provider that speaks also lists its voices; one that searches the web reads its pages */
  const kind = /** @type {Verb} */ (kindOf(verb));
  if (via) return named(via, kind, saved, true);
  /* ADuDir: no choice made yet: the linked MotionGit account serves what it makes */
  const chosen = saved.use[kind] ?? OWN.find((p) => p.accountKey && /** @type {readonly string[]} */ (p.verbs).includes(kind) && providerKey(p, saved))?.id;
  if (!chosen) return null;
  return named(chosen, kind, saved, false);
}

/**
 * What each kind of media is made with: the choice in providers.json while its provider has a key, else none. A choice whose key went away (an environment's key not set where the engine runs now) is kept in the
 * settings, and comes back with the key, but is not shown as if it could make anything.
 * @param {ProviderSettings} settings
 */
export function shownChoices(settings) {
  const live = (/** @type {string} */ verb) => {
    const provider = OWN.find((p) => p.id === settings.use[verb]);
    return provider && providerKey(provider, settings) ? provider : null;
  };
  return {
    use: Object.fromEntries(USE_VERBS.map((v) => [v, live(v)?.id ?? null])),
    /* the model each kind of media is made with, whoever makes it */
    model: Object.fromEntries(USE_VERBS.map((v) => {
      const provider = live(v);
      return [v, (provider && modelFor(settings, provider, v)) ?? null];
    })),
  };
}

