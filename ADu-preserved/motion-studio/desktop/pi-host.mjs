// ADuDir: in-memory host MCP configuration and permission gates for the existing Copilot.
import { toolCall } from './pi-config.mjs';

export function hostMcpConfig(servers = []) {
  return { errors: [], autoEnableCodemode: false, servers: servers.filter(s => s?.name === 'adudir' && typeof s.command === 'string').map(s => ({
    name: 'adudir', source: 'adudir-host', scope: 'extension',
    config: { command: s.command, args: s.args ?? [], exposure: 'direct',
      env: Object.fromEntries((s.env ?? []).map(({ name, value }) => [name, value])) },
  })) };
}

export function hostTools(mode, { mcpOnly = false } = {}) {
  // Ordinary projects can only be changed by the existing MCP executor (undo, preview and lint included).
  // ADuDir: a cloud service (MotionGit) never gets this computer's files or shell, in any project: only the MCP executor.
  return mode === 'timeline' || mcpOnly ? ['ask', 'mcp__adudir__*'] : ['read', 'bash', 'edit', 'write', 'ask', 'mcp__adudir__*'];
}

export function hostPermissions(client, sessionOf) {
  return pi => pi.on('tool_call', async event => {
    if (!['bash', 'edit', 'write'].includes(event.toolName) && !event.toolName.startsWith('mcp__')) return;
    const reply = await client.requestPermission({ sessionId: sessionOf(), toolCall: {
      toolCallId: event.toolCallId, status: 'pending', ...toolCall(event.toolName, event.input),
    }, options: [
      { optionId: 'allow-once', name: '允许这次操作', kind: 'allow_once' },
      { optionId: 'reject-once', name: '拒绝', kind: 'reject_once' },
    ] }).catch(() => null);
    if (reply?.outcome?.outcome !== 'selected' || reply.outcome.optionId !== 'allow-once') return { block: true, reason: '用户未允许这次操作。' };
  });
}
