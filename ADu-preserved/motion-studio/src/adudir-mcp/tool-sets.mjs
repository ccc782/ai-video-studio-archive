// @ts-check
// ADuDir C16 §5 (c5 11-10; 38 measured each turn's request: the 45 tool definitions, 30 KB, are the largest part of the
// billed prefix): which tools each tier offers. A small change gets a fixed core; the rest (templates, one-click
// capabilities, recordings) only in a stretch or a whole film, reached by request_upgrade. Each tier's set is fixed and
// in this order, so the same tier sends the same bytes in every conversation (the prompt cache holds). The app's agent
// configuration (38: one opencode agent per tier) takes its permissions from here; nothing else lists them.

/** The small tier's tools (everything else is a stretch's or a whole film's). */
export const SMALL_TOOLS = Object.freeze(['status', 'locate', 'look', 'render', 'edit', 'edit_file', 'write_file', 'undo', 'probe',
  'captions', 'caption_text', 'cues', 'voices', 'sfx_library', 'request_upgrade',
  /* 阿杜-模板制作 11-12 F2: reading the assistant skills and settling the kind (text only, nothing spent) in every tier,
     so a plan made before any upgrade already follows them */
  'assistant_skill', 'project_kind', 'manual',
  /* 总指挥 11-22: the person asks 「动效多一点」 in any tier — set_film_motion only keeps their choice */
  'set_film_motion']);

/** C19 phase 2: what a closed template's project adds to the small tier (its pages are read with the server's read: the
 *  built-in one cannot open them). Allowed by name in every configuration; a project without it has no such tool. */
export const SMALL_TOOLS_CLOSED = Object.freeze(['read',
  /* 总负责 11-13: a 专业版模板's interview and its one making, from the home page's start, in whatever size it is asked */
  'template_brief', 'template_make']);

/** The tiers and the opencode agent each runs as (one agent per set of tools: segment and episode share the whole set). */
/* Aripu-运维 11-13 (A1: an upgrade from the small tier changed the tools offered 18 → 57 and rewrote the whole cached
   context; the round after it was spent saying 「下一轮」): every tier runs as the same agent with the same tools; the
   small tier's limit is checked when a tool is called (tierGate) — a tool it has not got answers 「升档后可用」 */
export const TIER_AGENTS = Object.freeze({ small: 'aripu', segment: 'aripu', episode: 'aripu' });
/** whether a tool may run in a task of this tier (small: its core and the closed template's read); null tier: no task, any */
export function tierAllows(tier, tool) {
  return tier !== 'small' || SMALL_TOOLS.includes(tool) || SMALL_TOOLS_CLOSED.includes(tool);
}

/**
 * A tier's tool permissions for its opencode agent: the small tier denies every tool of the server and then allows its
 * core by name (opencode takes the last matching rule; a tool whose last rule is a whole deny is not offered, its
 * definition not sent: 38 measured). Nothing to list but the core, so a tool added later is a stretch's until put here.
 * The other tiers add nothing (the whole set). Same tier, same keys in the same order: the same bytes every time.
 * @param {'small' | 'segment' | 'episode'} tier @param {string} [server] the MCP server's name in the config
 * @returns {Record<string, 'allow' | 'deny'>}
 */
export function tierPermission(tier, server = 'adu-motion') {
  if (tier !== 'small') return {};
  return { [`${server}_*`]: 'deny', ...Object.fromEntries([...SMALL_TOOLS, ...SMALL_TOOLS_CLOSED].map((name) => [`${server}_${name}`, 'allow'])) };
}

/** What a tier's agent is offered of `all` (the server's tool names), by the rules above: last match wins. */
export function offered(tier, all, server = 'adu-motion') {
  const rules = Object.entries(tierPermission(tier, server));
  const match = (/** @type {string} */ pattern, /** @type {string} */ name) => pattern.endsWith('*') ? name.startsWith(pattern.slice(0, -1)) : name === pattern;
  return all.filter((name) => rules.findLast(([pattern]) => match(pattern, `${server}_${name}`))?.[1] !== 'deny');
}
