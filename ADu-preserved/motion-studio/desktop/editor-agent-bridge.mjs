// ADuDir: one pure Node controller per Motion window. Electron owns sender trust;
// this executor owns the workspace boundary and has no renderer UI dependency.
import { resolve } from 'node:path';
import { realpathSync } from 'node:fs';
import { registerLocalAgentIpc } from './local-agents-ipc.mjs';
import { snapshot, changes } from './file-changes.mjs';
import { createRoster } from './agent-roster.mjs';
import { checkAgentProgram, diagnoseAgent, listAgents, openAgentSignIn, setChosenPaths } from './agents.mjs';
import { agentUsage, forgetAgentUsage } from './agent-usage.mjs';

export function createEditorAgentBridge({ workspace, dataDir, binDir, fallbackDir, env = {}, mcpServers = [],
  tell = () => {}, log = () => {}, pickProgram,
  appVersion = '', onWorking = () => {}, only, onProcess, beforeStart }) {
  // macOS may report /tmp as /private/tmp; bind to the actual folder identity.
  const root = realpathSync(resolve(workspace));
  const owns = (path) => {
    try { return typeof path === 'string' && realpathSync(resolve(path)) === root; }
    catch { return false; }
  };
  const handlers = new Map();
  const ipc = { handle: (channel, fn) => handlers.set(channel, fn) };
  let roster;
  let disposed = false;
  const local = registerLocalAgentIpc(ipc, {
    trusted: () => !disposed, binDir, fallbackDir, env, mcpServers, probeCwd: root, log, onWorking, only, onProcess, beforeStart,
    harness: async (id) => roster?.harness(id) ?? null,
  });
  // ADuDir: file snapshots are executor operations, independent of chat history.
  const snapshots = new Map();
  const turnId = (opts) => {
    if (typeof opts?.turnId !== 'string' || !opts.turnId || opts.turnId.length > 200) throw new Error('Missing execution turn id');
    return opts.turnId;
  };
  ipc.handle('desktop:local-agents:files:snapshot', async (_event, opts) => {
    const id = turnId(opts);
    const taken = await snapshot(root);
    if (disposed) throw new Error('Motion editor session is closed');
    snapshots.delete(id);
    snapshots.set(id, taken);
    while (snapshots.size > 8) snapshots.delete(snapshots.keys().next().value);
    return { ok: true, cut: taken.cut };
  });
  ipc.handle('desktop:local-agents:files:changes', async (_event, opts) => {
    const id = turnId(opts);
    const taken = snapshots.get(id);
    snapshots.delete(id);
    return taken ? changes(root, taken) : null;
  });
  // ADuDir: filter both the roster's initial entries and refreshed events, not just its UI picker.
  const allowed = list => only ? list.filter(agent => only.includes(agent.id)) : list;
  roster = createRoster({
    dataDir, localAgents: () => listAgents({ only, probeSessions: false, onProcess }), openSignIn: id => openAgentSignIn(id, { onProcess }),
    closeSessions: (id) => { forgetAgentUsage(id); local.closeAgent(id); },
    usePaths: setChosenPaths, pickProgram, appVersion,
    checkProgram: checkAgentProgram, diagnose: (id) => diagnoseAgent(id, { appVersion, onProcess }),
    onChange: (list) => { if (!disposed) tell('desktop:agents', allowed(list)); },
    isCurrent: () => !disposed,
  });
  const agent = (name, fn) => ipc.handle(`desktop:agents:${name}`, (_event, opts = {}) => fn(opts));
  agent('list', () => { void roster.refresh(); return roster.list(); });
  agent('connect', ({ id }) => roster.connect(String(id)));
  agent('disconnect', ({ id }) => { roster.disconnect(String(id)); return { ok: true }; });
  agent('usage', ({ id, fresh }) => agentUsage(String(id), { fresh: fresh === true }));
  agent('shown', ({ id, shown }) => { roster.setShown(String(id), shown === true); return { ok: true }; });
  agent('locate', ({ id, words }) => roster.locate(String(id), words));
  agent('automatic', ({ id }) => roster.useAutomatic(String(id)));
  agent('diagnose', ({ id }) => roster.diagnose(String(id)));
  agent('byok', ({ config }) => roster.configureByok(config));
  agent('motiongit', ({ config }) => roster.configureMotiongit(config));
  agent('motiongitClear', () => roster.clearMotiongit());

  return {
    async invoke(channel, event, request) {
      if (disposed) throw new Error('Motion editor session is closed');
      const fn = handlers.get(channel);
      if (!fn) throw new Error('Unknown Motion agent operation');
      const opts = request && typeof request === 'object' ? { ...request } : {};
      // Never trust a renderer-provided working folder, even on Studio's origin.
      if (opts.project !== undefined && !owns(opts.project)) throw new Error('Not this Motion workspace');
      if (channel === 'desktop:local-agents:start') {
        if (opts.cwd !== undefined && !owns(opts.cwd)) throw new Error('Not this Motion workspace');
        opts.cwd = root;
      }
      // ADuDir: a restricted host cannot connect/probe other agents by guessing an id.
      const agentId = opts.agent ?? opts.id;
      if (only && agentId !== undefined && !only.includes(agentId)) throw new Error('Agent is not enabled in this host');
      const result = await fn(event, opts);
      return Array.isArray(result) && channel.endsWith(':list') ? allowed(result) : result;
    },
    working: local.working,
    isBusy: local.isBusy,
    dispose() { disposed = true; snapshots.clear(); local.dispose(); },
  };
}
