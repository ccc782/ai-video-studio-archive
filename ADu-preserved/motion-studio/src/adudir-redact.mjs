// ADuDir C16 AD-18 (adudir-78): secrets taken out of what the deep-production agent reads. The MCP server
// (src/adudir-mcp/server.mjs, adudir-83) passes every tool result through this before the model sees it: its text,
// error messages, the tail of a command's stderr. The agent itself never holds the MotionGit Key (the model proxy has
// it, electron/deep-agent/model-proxy.ts); this is the second line, for a command that prints a key it was given.

/** A secret value replaced, its quotes kept (so JSON and shell lines stay what they were). @param {string} value */
const quoted = (value) => (/^".*"$/s.test(value) ? '"[redacted]"' : /^'.*'$/s.test(value) ? "'[redacted]'" : '[redacted]');

/** Each kind of secret, and what it becomes. Order matters: the specific before the general. */
const PATTERNS = [
  /* MotionGit keys (account and user) */
  [/\b(?:mgk|mg)_[A-Za-z0-9_-]{8,}/g, '[MotionGit Key]'],
  /* model provider keys */
  /* (83, 11-09) not a name made of plain lowercase words: the sound library's ids are sk-whoosh-fast-hard; a key has digits or capitals */
  [/\bsk-(?:ant-)?(?![a-z]+(?:-[a-z]+)*(?![A-Za-z0-9_-]))[A-Za-z0-9_-]{16,}/g, '[key]'],
  /* bearer tokens in a header or a log line */
  [/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{12,}/gi, '$1 [token]'],
  /* credentials inside a URL: scheme://user:pass@host */
  [/\b([a-z][a-z0-9+.-]*:\/\/)[^\s/@:]+:[^\s/@]+@/gi, '$1[credentials]@'],
  /* NAME=value for variables that hold secrets (the agent's own serve password included) */
  [/\b([A-Z][A-Z0-9_]*(?:KEY|TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIALS?))=("[^"]*"|'[^']*'|\S+)/g, (_m, name, value) => `${name}=${quoted(value)}`],
  /* "api_key": "…", password: …, token=… */
  [/(["']?\b(?:api[-_]?key|access[-_]?token|refresh[-_]?token|secret|password|passwd|token)\b["']?\s*[:=]\s*)("[^"]{6,}"|'[^']{6,}'|[^\s,"'}]{6,})/gi, (_m, name, value) => `${name}${quoted(value)}`],
];

/** `text` with every secret it holds replaced by what kind it was. Anything else is left as it is. @param {string} text */
export function redactSecrets(text) {
  if (typeof text !== 'string' || !text) return text;
  let out = text;
  for (const [pattern, replacement] of PATTERNS) out = out.replace(pattern, /** @type {any} */ (replacement));
  return out;
}
