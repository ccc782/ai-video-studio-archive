// @ts-check
/**
 * 总指挥 11-21（c7 走查：线上策略对所有人开放了 ai 整组、editing、export、assistant、trial，主进程按开放清单放行了「和阿杜对话」，
 * 但这里的工具服务对每个工具只认内测资格——没资格的人进了对话也用不了任何工具，和 11-20 的导出缺口是同一类）:
 * which feature of the signed policy opens each tool that makes, changes, brings in, generates or exports. The answer is
 * the same check as the engine's exports (adudir-beta.mjs betaAllowedFor → betaOpens → evaluateBeta): 内测资格, or a feature
 * (or its group) the kept, signed, unexpired policy opens to everyone. No policy, a bad one, or the feature not open:
 * 内测资格 only, as before. A tool not named here opens with 内测资格 only.
 *
 * The names are the app's own (electron/motion-editor/beta-gate.ts BETA_FEATURES):
 *  - editing-timeline / editing-media: the project's own film and its media, as the app's editing channels;
 *  - export: a film or a recording out of the app;
 *  - templates / ai-expert: a template made, run or changed — the wider of the two (用户 11-21: 专家访谈 and template_make
 *    are 阿杜's, the template library's steps are a template's);
 *  - ai-roughcut / ai-voice / ai-create / ai-local: 阿杜's cutting, voice, generated media and translation, captions heard;
 *  - authoring: making a template (as 制作模板 in the app).
 * An outside assistant (路线 2: no ADUDIR_DEEP_HOST) is also the `assistant` switch, as 复制命令 and MCP 直连 are in the app.
 */

/** @type {Readonly<Record<string, readonly string[]>>} */
export const TOOL_FEATURES = Object.freeze({
  // the project's own film
  project_kind: ['editing-timeline'], set_film_motion: ['editing-timeline'], edit: ['editing-timeline'], undo: ['editing-timeline'], write_file: ['editing-timeline'], edit_file: ['editing-timeline'],
  cues: ['editing-timeline'], beats: ['editing-timeline'], caption_text: ['editing-timeline'], captions: ['editing-timeline'],
  // media into the project
  ffmpeg: ['editing-media'], extract_frames: ['editing-media'], contact_sheet: ['editing-media'], trim: ['editing-media'], crop_cover: ['editing-media'],
  sfx_library: ['editing-media'], music_library: ['editing-media'], voices: ['editing-media'],
  // out of the app
  render: ['export'], app_record: ['export'],
  // a template made, run or changed
  template_start: ['templates', 'ai-expert'], template_new: ['templates', 'ai-expert'], template_run: ['templates', 'ai-expert'],
  template_retime: ['templates', 'ai-expert'], template_page: ['templates', 'ai-expert'],
  template_make: ['templates', 'ai-expert'], template_regenerate: ['templates', 'ai-expert'],
  // 阿杜's AI
  roughcut: ['ai-roughcut'], voiceover: ['ai-voice'], transcribe: ['ai-local'], translate_captions: ['ai-create'], make_image: ['ai-create'],
  compose: ['ai-expert'], custom_effect: ['ai-expert'], vlog_plan: ['ai-expert'], request_upgrade: ['ai-expert'],
  // making a template
  template_author_init: ['authoring'], template_author_check: ['authoring'], template_author_pack: ['authoring'],
  reverse_analyze: ['authoring'], reverse_describe: ['authoring'], reverse_build: ['authoring'], video_reverse: ['authoring'], reverse_template: ['authoring'],
});

/** the features that open `tool` (none: 内测资格 only) @param {string} tool @returns {readonly string[]} */
export function toolFeatures(tool) {
  return Object.prototype.hasOwnProperty.call(TOOL_FEATURES, tool) ? TOOL_FEATURES[tool] : [];
}

/**
 * May this tool run here now? `allowedFor` is adudir-beta.mjs betaAllowedFor (given, for tests).
 * @param {string} tool @param {(features: readonly string[]) => boolean} allowedFor @param {Record<string, string | undefined>} env
 */
export function toolAllowed(tool, allowedFor, env = process.env) {
  if (!allowedFor(toolFeatures(tool))) return false;
  return Boolean(env.ADUDIR_DEEP_HOST) || allowedFor(['assistant']);
}
