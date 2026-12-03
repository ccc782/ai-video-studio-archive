// @ts-check
/**
 * 总指挥 11-21（c7 走查：阿杜的工具服务已按功能读开放清单（adudir-mcp/tool-features.mjs），但渲染、音效 / 音乐库、拍点、
 * 字幕样式、反推等工具是调 adu-motion 命令完成的，命令入口自己还只认内测资格——对话里放行了，命令那一层又说「本功能暂未开放」）:
 * which feature of the signed policy opens each command that makes, changes, brings in, generates or exports, by the same
 * check (adudir-beta.mjs betaAllowedFor). No policy, a bad one, the feature not open, or a command not named here: 内测资格
 * only, as before. Run by anything but 阿杜's own deep production (no ADUDIR_DEEP_HOST: an outside assistant, or a person at
 * a terminal), the command is also the `assistant` switch, as 复制命令 and MCP 直连 are in the app.
 */

/** @param {readonly string[]} raw the command line after `adu-motion` @returns {readonly string[]} */
export function commandFeatures(raw) {
  const [command, sub] = raw;
  switch (command) {
    case 'render': return ['export'];
    case 'app': return raw.includes('--record') ? ['export'] : [];
    case 'edit': case 'cues': case 'captions': case 'duck': case 'beats': case 'project': return ['editing-timeline'];
    case 'reverse': return ['authoring'];
    case 'template': return sub === 'pack' || sub === 'publish' ? ['authoring'] : [];
    case 'get':
      if (raw.includes('--library')) return ['editing-media'];          // the sound effects that ship with the app
      if (sub === 'tts' || sub === 'voice') return ['ai-voice'];
      if (sub === 'asr') return ['ai-local'];
      if (sub === 'image') return ['ai-create'];
      return [];
    default: return [];
  }
}

/**
 * May this command run here now? `allowedFor` is adudir-beta.mjs betaAllowedFor (given, for tests). A command that names no
 * feature asks 内测资格 alone (`allowedFor([])` is 内测资格).
 * @param {readonly string[]} raw @param {(features: readonly string[]) => boolean} allowedFor @param {Record<string, string | undefined>} env
 */
export function commandAllowed(raw, allowedFor, env = process.env) {
  if (!allowedFor(commandFeatures(raw))) return false;
  return Boolean(env.ADUDIR_DEEP_HOST) || allowedFor(['assistant']);
}
