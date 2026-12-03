// @ts-check
/**
 * 总负责 11-14 (第三方助手): who ran a command, for the steps it writes into the project's activity (剪辑动态). An assistant
 * that says so (ADUDIR_ASSISTANT_NAME: 阿杜 and the desktop's own tools set it) is that; otherwise the assistant whose
 * terminal the command runs in, by what each puts in its commands' environment (Claude Code: CLAUDECODE=1; Codex: its
 * CODEX_ variables; Cursor's terminal; Gemini CLI); none of these: null (the activity says 「外部助手」).
 */
/** @param {NodeJS.ProcessEnv} [env] @returns {string | null} */
export function outsideAssistant(env = process.env) {
  const named = env.ADUDIR_ASSISTANT_NAME?.trim();
  if (named) return named.slice(0, 40);
  if (env.CLAUDECODE === '1' || env.CLAUDE_CODE_ENTRYPOINT) return 'Claude Code';
  if (Object.keys(env).some((k) => /^CODEX_/.test(k) && k !== 'CODEX_HOME')) return 'Codex';
  if (env.CURSOR_TRACE_ID || env.CURSOR_AGENT) return 'Cursor';
  if (env.GEMINI_CLI === '1') return 'Gemini CLI';
  return null;
}
