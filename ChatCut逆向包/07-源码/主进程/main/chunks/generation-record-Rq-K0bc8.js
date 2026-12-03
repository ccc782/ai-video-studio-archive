import { jl as SEEDANCE25_MODEL_ALIAS, jS as isSeedance25DraftFinalResolution, jg as isSeedance25Model, iL as SEEDANCE25_RESOLUTIONS, K as KLING4_MODEL_ALIAS, k1 as KLING4_RESOLUTIONS, k2 as KLING4_FLASH_MODEL_ALIAS, k3 as KLING4_FLASH_RESOLUTIONS, jk as SEEDANCE25_FLASH_MODEL_ALIAS, k4 as SEEDANCE25_FLASH_RESOLUTIONS, ji as SEEDANCE25_FLASH_MODEL_LABEL, jj as SEEDANCE25_MODEL_LABEL, k5 as KLING4_FLASH_MODEL_LABEL, k6 as KLING4_MODEL_LABEL, k7 as KLING_MODEL_LABEL, ju as getImageGenerationModelLabel, k8 as SEEDANCE25_FLASH_MODEL_ID, k9 as SEEDANCE25_MODEL_ID, ka as SEEDANCE2_MINI_MODEL_ID, kb as SEEDANCE2_FAST_MODEL_ID, kc as SEEDANCE2_MODEL_ID, kd as KLING4_FLASH_MODEL_ID, ke as KLING4_MODEL_ID, kf as KLING3_MODEL_ID, kg as KLING3_OMNI_MODEL_ID, I as IMAGE_GENERATION_MODELS, jB as IMAGE_GENERATION_MODEL_CONFIGS, aO as toPrefixId, jO as isKling4Model } from "./file-ref-args-DuLev8h5.js";
import { o as object, aD as string, aH as array, aB as _enum, aJ as literal, aG as boolean, aC as number } from "./desktop-tool-prerequisites-CxeLAA5a.js";
const MINIMAX_H3_MODEL_ALIAS = "minimax-h3";
const MINIMAX_H3_MODEL_ID = "MiniMax-H3";
const MINIMAX_H3_MAX_MODEL_ALIAS = "minimax-h3-max";
const MINIMAX_H3_MAX_MODEL_ID = "MiniMax-H3-Max";
const MINIMAX_H3_RESOLUTIONS = ["768p", "2k"];
const MINIMAX_H3_MAX_RESOLUTIONS = ["480p", "768p"];
const MINIMAX_H3_MAX_AUDIO_REQUIRES_VISUAL_MESSAGE = "MiniMax H3 Max audio references need at least one image or video reference";
const OMNI_MODEL_ID = "gemini-omni-1.1-flash-preview";
const LEGACY_OMNI_MODEL_ID = "gemini-omni-flash-preview";
const OMNI_MODEL_LABEL = "Gemini Omni 1.1 Flash";
const OMNI_RESOLUTIONS = ["360p", "720p", "1080p", "4k"];
const OMNI_MAX_SOURCE_DURATION_SECONDS = 10.6;
const SEEDANCE2_RESOLUTIONS = ["480p", "720p", "1080p", "4k"];
const SEEDANCE2_MINI_RESOLUTIONS = ["480p", "720p"];
const DEFAULT_VIDEO_RESOLUTION = "720p";
function getResolutionsForModel(model) {
  if (model === "omni") return OMNI_RESOLUTIONS;
  if (model === KLING4_MODEL_ALIAS) return KLING4_RESOLUTIONS;
  if (model === KLING4_FLASH_MODEL_ALIAS) return KLING4_FLASH_RESOLUTIONS;
  if (model === MINIMAX_H3_MODEL_ALIAS) return MINIMAX_H3_RESOLUTIONS;
  if (model === MINIMAX_H3_MAX_MODEL_ALIAS) return MINIMAX_H3_MAX_RESOLUTIONS;
  if (model === "seedance2") return SEEDANCE2_RESOLUTIONS;
  if (model === SEEDANCE25_MODEL_ALIAS) return SEEDANCE25_RESOLUTIONS;
  if (model === SEEDANCE25_FLASH_MODEL_ALIAS) {
    return SEEDANCE25_FLASH_RESOLUTIONS;
  }
  if (model === "seedance2mini" || model === "seedance2fast") {
    return SEEDANCE2_MINI_RESOLUTIONS;
  }
  return [DEFAULT_VIDEO_RESOLUTION];
}
function getSeedanceResolutionError(model, resolution) {
  if (!isSeedanceModel(model)) return void 0;
  const allowed = getResolutionsForModel(model);
  if (allowed.includes(resolution)) return void 0;
  const requested = /^(4k|2160p)$/i.test(resolution) ? "4k" : resolution.toLowerCase();
  if (!allowed.includes(requested) && SEEDANCE25_RESOLUTIONS.includes(requested)) {
    const size = requested === "4k" ? "4K" : requested;
    return `ChatCut offers ${model} up to ${allowed.at(-1)}; for ${size} use model:"${SEEDANCE25_MODEL_ALIAS}".`;
  }
  return `${model} supports ${allowed.join(", ")}; received ${resolution}.`;
}
function isSeedanceDraft(model, resolution) {
  return model === SEEDANCE25_MODEL_ALIAS && resolution === "480p";
}
function getSeedanceDraftArgsError(args) {
  const seedanceOnly = [
    args.fromDraft !== void 0 ? "fromDraft" : void 0,
    args.returnLastFrame === true ? "returnLastFrame" : void 0
  ].filter((field) => field !== void 0);
  if (!isSeedanceModel(args.model) && seedanceOnly.length > 0) {
    return {
      hint: "Remove it, or use a Seedance model.",
      message: `submit_video ${seedanceOnly.join(", ")} is only supported with Seedance models.`
    };
  }
  if (args.fromDraft !== void 0 && args.model !== SEEDANCE25_MODEL_ALIAS) {
    return {
      hint: `Use model:"${SEEDANCE25_MODEL_ALIAS}". Other models have no draft; a cheap low-resolution run of them will not match a later high-resolution run.`,
      message: `Draft finals are only available on model:"${SEEDANCE25_MODEL_ALIAS}".`
    };
  }
  if (args.fromDraft === void 0) return void 0;
  const repeated = [
    args.prompt?.trim() ? "prompt" : void 0,
    args.durationSeconds !== void 0 ? "durationSeconds" : void 0,
    args.ratio !== void 0 ? "ratio" : void 0,
    args.firstFrame !== void 0 ? "firstFrame" : void 0,
    args.lastFrame !== void 0 ? "lastFrame" : void 0,
    args.refImages?.length ? "refImages" : void 0,
    args.refVideos?.length ? "refVideos" : void 0,
    args.refAudios?.length ? "refAudios" : void 0,
    args.continueFrom !== void 0 ? "continueFrom" : void 0,
    args.taskMode && args.taskMode !== "generate" ? "taskMode" : void 0
  ].filter((field) => field !== void 0);
  if (repeated.length > 0) {
    return {
      hint: `To change any of them, make a new 480p ${SEEDANCE25_MODEL_ALIAS} clip; it is a new draft.`,
      message: `fromDraft reuses the draft's prompt, references, duration, ratio and audio; remove ${repeated.join(", ")}.`
    };
  }
  if (args.resolution && !isSeedance25DraftFinalResolution(args.resolution)) {
    return {
      hint: "Omit resolution for 1080p, or pass 4k. For a 720p clip, generate normally instead; it will not match the draft exactly.",
      message: `A Seedance 2.5 final made from a draft is 1080p or 4k; received ${args.resolution}.`
    };
  }
  return void 0;
}
const SUPPORTED_VIDEO_GENERATION_MODELS = [
  SEEDANCE25_MODEL_ALIAS,
  SEEDANCE25_FLASH_MODEL_ALIAS,
  "seedance2",
  "seedance2fast",
  "seedance2mini",
  "kling",
  KLING4_MODEL_ALIAS,
  KLING4_FLASH_MODEL_ALIAS,
  MINIMAX_H3_MODEL_ALIAS,
  MINIMAX_H3_MAX_MODEL_ALIAS,
  "omni"
];
const VIDEO_GENERATION_MODELS = SUPPORTED_VIDEO_GENERATION_MODELS;
function isSeedanceModel(model) {
  return isSeedance25Model(model) || model === "seedance2" || model === "seedance2fast" || model === "seedance2mini";
}
class VideoGenerationRequestPlanError extends Error {
  constructor(code, middleFramesIssue) {
    super(code);
    this.code = code;
    this.middleFramesIssue = middleFramesIssue;
    this.name = "VideoGenerationRequestPlanError";
  }
}
function validateOmniSourceVideo(source) {
  if (source == null) return void 0;
  if (typeof source.remoteUrl !== "string" || !/^https?:\/\//.test(source.remoteUrl)) {
    throw new VideoGenerationRequestPlanError("OMNI_INVALID_SOURCE");
  }
  if (source.durationSeconds === void 0 || !Number.isFinite(source.durationSeconds) || source.durationSeconds <= 0 || source.durationSeconds > OMNI_MAX_SOURCE_DURATION_SECONDS) {
    throw new VideoGenerationRequestPlanError("OMNI_SOURCE_TOO_LONG");
  }
  return source;
}
function getVideoGenerationModelLabel(model) {
  switch (model) {
    case "kling":
      return KLING_MODEL_LABEL;
    case "kling-4":
      return KLING4_MODEL_LABEL;
    case "kling-4-flash":
      return KLING4_FLASH_MODEL_LABEL;
    case "minimax-h3":
      return "MiniMax H3";
    case "minimax-h3-max":
      return "MiniMax H3 Max";
    case "omni":
      return OMNI_MODEL_LABEL;
    case "seedance2":
      return "Seedance 2.0";
    case "seedance2fast":
      return "Seedance 2.0 Fast";
    case "seedance2mini":
      return "Seedance 2.0 mini";
    case "seedance-2-5":
      return SEEDANCE25_MODEL_LABEL;
    case "seedance-2-5-flash":
      return SEEDANCE25_FLASH_MODEL_LABEL;
  }
}
const VIDEO_PROVIDER_MODEL_IDS = {
  kling: [KLING3_MODEL_ID, KLING3_OMNI_MODEL_ID],
  "kling-4": [KLING4_MODEL_ID],
  "kling-4-flash": [KLING4_FLASH_MODEL_ID],
  "minimax-h3": [MINIMAX_H3_MODEL_ID],
  "minimax-h3-max": [MINIMAX_H3_MAX_MODEL_ID],
  omni: [OMNI_MODEL_ID, LEGACY_OMNI_MODEL_ID],
  seedance2: [SEEDANCE2_MODEL_ID],
  seedance2fast: [SEEDANCE2_FAST_MODEL_ID],
  seedance2mini: [SEEDANCE2_MINI_MODEL_ID],
  "seedance-2-5": [SEEDANCE25_MODEL_ID],
  "seedance-2-5-flash": [SEEDANCE25_FLASH_MODEL_ID]
};
function resolveVideoGenerationModel(model) {
  const normalized = model.trim().toLowerCase();
  return SUPPORTED_VIDEO_GENERATION_MODELS.find(
    (alias) => alias === normalized || VIDEO_PROVIDER_MODEL_IDS[alias].some(
      (id) => id.toLowerCase() === normalized
    )
  );
}
function resolveImageGenerationModel(model) {
  const normalized = model.trim().toLowerCase();
  return IMAGE_GENERATION_MODELS.find(
    (alias) => alias === normalized || IMAGE_GENERATION_MODEL_CONFIGS[alias].resolvedModel.toLowerCase() === normalized
  );
}
function getGenerationModelLabel(type, model) {
  if (type === "video") {
    const alias2 = resolveVideoGenerationModel(model);
    return alias2 ? getVideoGenerationModelLabel(alias2) : void 0;
  }
  const alias = resolveImageGenerationModel(model);
  return alias ? getImageGenerationModelLabel(alias) : void 0;
}
const GENERATION_INPUT_ROLES = [
  "source-video",
  "first-frame",
  "keyframe",
  "last-frame",
  "reference-image",
  "reference-video",
  "reference-audio"
];
const DESKTOP_GENERATION_READ_CHANNEL = "chatcut:generation:read";
const DESKTOP_GENERATION_SAVE_CHANNEL = "chatcut:generation:save";
const GENERATION_SUBMISSION_DIRECTORY = "generations";
const GENERATION_SUBMISSION_FILE_LIMIT = 4 * 1024 * 1024;
const GENERATION_ASSET_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9-]{0,127}$/;
function generationSubmissionPath(assetId) {
  if (!GENERATION_ASSET_ID_PATTERN.test(assetId))
    throw new Error(`Invalid generated asset ID: ${assetId}`);
  return `${GENERATION_SUBMISSION_DIRECTORY}/${assetId}.json`;
}
function generationSubmissionAssetId(relative) {
  const match = /^generations\/([A-Za-z0-9][A-Za-z0-9-]{0,127})\.json$/.exec(
    relative
  );
  return match?.[1] ?? null;
}
function remapGenerationSubmission(submission, assetIdMap) {
  return {
    ...submission,
    inputs: submission.inputs.map((input) => ({
      ...input,
      ...input.assetId && assetIdMap[input.assetId] ? { assetId: assetIdMap[input.assetId] } : {}
    })),
    ...submission.draftAssetId && assetIdMap[submission.draftAssetId] ? { draftAssetId: assetIdMap[submission.draftAssetId] } : {}
  };
}
function isGenerationRecordAssetType(type) {
  return type === "image" || type === "gif" || type === "svg" || type === "video";
}
function videoGenerationSettings(settings) {
  return compact({
    taskMode: settings.taskMode === "generate" ? void 0 : settings.taskMode,
    renderMode: settings.renderMode,
    durationSeconds: settings.durationSeconds,
    aspectRatio: settings.ratio,
    resolution: settings.resolution,
    hdr: settings.hdr
  });
}
function imageGenerationSettings(settings) {
  const ownSize = settings.outputFormat === "gif" || settings.outputFormat === "svg";
  return compact({
    imageSize: ownSize ? void 0 : settings.imageSize,
    aspectRatio: settings.aspectRatio,
    quality: settings.quality,
    background: settings.background === "auto" ? void 0 : settings.background,
    complexity: settings.complexity,
    outputFormat: settings.outputFormat,
    frameCount: settings.frameCount,
    frameDurationMs: settings.frameDurationMs,
    customSize: settings.seedreamSize,
    layerDecomposition: settings.layerDecomposition === true || void 0
  });
}
function describeGenerationSubmission(submission, draft) {
  const inputs = submission.draftAssetId && draft ? draft.inputs : submission.inputs;
  return {
    type: submission.type,
    ...withModel(submission.type, submission.model),
    prompt: submission.prompt || draft?.prompt || "",
    settings: submission.settings,
    inputs: withInputTokens(submission.type, submission.model, inputs)
  };
}
function isVideoRemakeJob(job) {
  const params = job.params;
  return Boolean(
    params && (params.remakeReceipt !== void 0 || params.desktopRemake !== void 0)
  );
}
function describeGenerationJob(job) {
  if (isVideoRemakeJob(job)) return { status: "remake" };
  const type = job.type;
  if (type !== "image" && type !== "video") return { status: "none" };
  const params = job.params ?? {};
  const prompt = typeof params.prompt === "string" ? params.prompt : "";
  const model = typeof job.model === "string" && job.model || (typeof params.model === "string" ? params.model : "");
  return {
    status: "ready",
    record: {
      type,
      ...withModel(type, model),
      prompt,
      settings: type === "video" ? storedVideoSettings(params) : storedImageSettings(params),
      inputs: []
    }
  };
}
function storedVideoSettings(params) {
  const task = params.task ?? params.taskMode;
  const duration = numberValue(params.duration ?? params.durationSeconds);
  return compact({
    taskMode: task === "edit" || task === "extend" ? task : void 0,
    renderMode: params.draft === true ? "draft" : typeof params.fromDraft === "string" || typeof params.draftJobId === "string" ? "final" : void 0,
    durationSeconds: duration !== void 0 && duration > 0 ? duration : void 0,
    aspectRatio: stringValue(params.aspectRatio ?? params.ratio),
    resolution: stringValue(params.resolution),
    hdr: params.hdr === true ? true : void 0
  });
}
function storedImageSettings(params) {
  const outputFormat = stringValue(params.outputFormat);
  const ownSize = outputFormat === "gif" || outputFormat === "svg";
  const background = stringValue(params.background);
  return compact({
    imageSize: ownSize ? void 0 : stringValue(params.imageSize),
    aspectRatio: stringValue(params.aspectRatio),
    quality: stringValue(params.quality),
    background: background === "auto" ? void 0 : background,
    complexity: stringValue(params.complexity),
    outputFormat,
    frameCount: numberValue(params.frameCount),
    frameDurationMs: numberValue(params.frameDurationMs)
  });
}
function withModel(type, model) {
  const label = model ? getGenerationModelLabel(type, model) : void 0;
  return label ? { model: label } : {};
}
function withInputTokens(type, model, inputs) {
  const convention = tokenConvention(type, model);
  const counts = /* @__PURE__ */ new Map();
  const next = (kind) => {
    const count = (counts.get(kind) ?? 0) + 1;
    counts.set(kind, count);
    return count;
  };
  return inputs.map((input) => {
    const token = inputToken(convention, input.role, next);
    return token ? { ...input, token } : { ...input };
  });
}
function tokenConvention(type, model) {
  if (type === "image") return "numbered";
  const alias = resolveVideoGenerationModel(model);
  if (!alias) return null;
  if (isKling4Model(alias)) return "kling-4";
  if (alias === "kling" || alias === "omni") return null;
  return "numbered";
}
function inputToken(convention, role, next) {
  if (convention === "kling-4") {
    switch (role) {
      case "first-frame":
        return "@first_frame";
      case "last-frame":
        return "@last_frame";
      case "keyframe":
        return `@keyframe_${next("keyframe")}`;
      case "reference-image":
        return `@image_${next("image")}`;
      case "reference-video":
        return `@video_${next("video")}`;
      default:
        return void 0;
    }
  }
  if (convention === "numbered") {
    switch (role) {
      case "first-frame":
      case "last-frame":
      case "reference-image":
        return `@Image${next("image")}`;
      case "reference-video":
        return `@Video${next("video")}`;
      case "reference-audio":
        return `@Audio${next("audio")}`;
      default:
        return void 0;
    }
  }
  return void 0;
}
const settingsSchema = object({
  taskMode: _enum(["edit", "extend"]).optional(),
  renderMode: _enum(["draft", "final"]).optional(),
  durationSeconds: number().finite().positive().optional(),
  aspectRatio: string().max(40).nullable().optional(),
  resolution: string().max(40).optional(),
  hdr: literal(true).optional(),
  imageSize: string().max(40).optional(),
  quality: string().max(40).optional(),
  background: string().max(40).optional(),
  complexity: string().max(40).optional(),
  outputFormat: string().max(40).optional(),
  frameCount: number().int().positive().optional(),
  frameDurationMs: number().int().positive().optional(),
  customSize: string().max(40).optional(),
  layerDecomposition: boolean().optional()
}).strip();
const inputSchema = object({
  role: _enum(GENERATION_INPUT_ROLES),
  assetId: string().min(1).max(200).optional(),
  url: string().min(1).max(4096).optional(),
  atSeconds: number().finite().nonnegative().optional()
}).strip();
const generationSubmissionSchema = object({
  version: literal(1),
  type: _enum(["image", "video"]),
  model: string().min(1).max(200),
  prompt: string().max(1e5),
  settings: settingsSchema,
  inputs: array(inputSchema).max(64),
  draftAssetId: string().min(1).max(200).optional()
}).strip();
function parseGenerationSubmission(value) {
  const parsed = generationSubmissionSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
function compact(value) {
  return Object.fromEntries(
    Object.entries(value).filter(([, entry]) => entry !== void 0)
  );
}
function stringValue(value) {
  return typeof value === "string" && value.trim() ? value : void 0;
}
function numberValue(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : void 0;
}
function generationForAgent(read) {
  switch (read.status) {
    case "none":
      return void 0;
    case "remake":
      return { workflow: "video_remake" };
    case "unavailable":
      return { error: read.error };
    case "ready": {
      const { record } = read;
      return {
        type: record.type,
        ...record.model ? { model: record.model } : {},
        prompt: record.prompt,
        settings: record.settings,
        inputs: record.inputs.map((input) => ({
          role: input.role,
          ...input.token ? { token: input.token } : {},
          ...input.assetId ? { assetId: toPrefixId(input.assetId) } : {},
          ...input.url ? { url: input.url } : {},
          ...input.atSeconds !== void 0 ? { atSeconds: input.atSeconds } : {}
        }))
      };
    }
  }
}
export {
  DESKTOP_GENERATION_READ_CHANNEL as D,
  GENERATION_SUBMISSION_DIRECTORY as G,
  MINIMAX_H3_MAX_MODEL_ALIAS as M,
  VIDEO_GENERATION_MODELS as V,
  DESKTOP_GENERATION_SAVE_CHANNEL as a,
  generationForAgent as b,
  generationSubmissionPath as c,
  GENERATION_SUBMISSION_FILE_LIMIT as d,
  describeGenerationSubmission as e,
  describeGenerationJob as f,
  generationSubmissionAssetId as g,
  imageGenerationSettings as h,
  isGenerationRecordAssetType as i,
  getSeedanceDraftArgsError as j,
  isSeedanceModel as k,
  getSeedanceResolutionError as l,
  MINIMAX_H3_MAX_AUDIO_REQUIRES_VISUAL_MESSAGE as m,
  getVideoGenerationModelLabel as n,
  validateOmniSourceVideo as o,
  parseGenerationSubmission as p,
  isSeedanceDraft as q,
  remapGenerationSubmission as r,
  videoGenerationSettings as v
};
