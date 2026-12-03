import { iK as SEEDANCE2_FIXED_ASPECT_RATIOS, iL as SEEDANCE25_RESOLUTIONS, K as KLING4_MODEL_ALIAS, iM as VIDEO_REMAKE_MAX_IMAGES, D as videoRemakeFrameCount, A as VIDEO_REMAKE_FPS, iN as getTimelineDurationFrames, cn as ToolError, iO as CUSTOM_VOICE_SUPPORTED_CONTROLS, iP as summarizeProduct, iQ as summarizeCharacter, iR as IMAGE_OUTPUT_ASSETS, iS as getImageOutputFormat, g$ as deriveSeedanceLastFrameAssetId, a_ as readMediaFolderReceipt, iT as parseTimelineMediaInput, y as matchesIdReference, aO as toPrefixId, iU as timelineInputFrameRate, iV as TIMELINE_INPUT_VIDEO_RESOLUTION, k as computeLocalFileContentSha256, E as VIDEO_REMAKE_DEFAULT_MODEL, V as VIDEO_REMAKE_RESOLUTIONS, z as VIDEO_REMAKE_MODES, iW as VIDEO_REMAKE_MODELS, eh as VIDEO_REMAKE_MIN_SECONDS, ei as VIDEO_REMAKE_MAX_SECONDS, iX as videoRemakeSeconds, iY as KLING4_MAX_IMAGES, iZ as formatDesignFontRecommendations, i_ as formatDesignColorLabel, i$ as formatDesignFont, j0 as loadMgReferenceMaterials, i as isFullId, j1 as SKILL_GUARD_ALLOW_OPTION_VALUE, j2 as SKILL_GUARD_CANCEL_OPTION_VALUE, fv as SKILL_GUARD_METADATA_KIND, j3 as SKILL_GUARD_ADJUST_OPTION_PREFIX, j4 as GENERATION_BATCH_APPROVE_ALL_OPTION_VALUE, j5 as GENERATION_BATCH_METADATA_KIND, j6 as parseGenerationBatchAnswer, B as videoRemakeOutputSeconds, j7 as GENERATION_BATCH_MAX_UNITS, j8 as generationBatchGuardedSkill, j9 as sumCredits, ja as describeMediaFolder, iA as resolveToolInput, jb as submitVoice, jc as submitVideo, jd as submitSound, je as submitMusic, jf as submitImage, cs as submitGenerationBatch, jg as isSeedance25Model, jh as getSeedance25ReferenceAudioFormatStatus, ji as SEEDANCE25_FLASH_MODEL_LABEL, jj as SEEDANCE25_MODEL_LABEL, jk as SEEDANCE25_FLASH_MODEL_ALIAS, jl as SEEDANCE25_MODEL_ALIAS, jm as submitAvatarVideo, jn as captureAssetLibraryEvent, jo as projectProperty, jp as detectPeople, jq as submitVideoRemake, jr as VIDEO_REMAKE_DEFAULT_RESOLUTION, g2 as manageVoice, js as CUSTOM_VOICE_CONTROLS_GUIDANCE, jt as readBilling, ju as getImageGenerationModelLabel, jv as serializeToolError, cp as validateVideoTranslationAction, jw as translationGenerationCreditEstimate, cq as submitVideoTranslation, jx as lipsyncRequestKey, jy as submitLipsync, jz as voiceRequestKey, jA as estimateGeneration, jB as IMAGE_GENERATION_MODEL_CONFIGS, jC as isKlingImage4, jD as getImageGenerationSizeError, jE as getImageGenerationAspectRatioError, jF as getGptImagePromptLengthError, jG as getImageOptionError, jH as klingImageGenerationParams, jI as isSeedream55, jJ as seedreamGenerationParams, jK as getDefaultImageSize, jL as isTimelineMediaReference, jM as getKlingReferenceSizeError, jN as formatKling4KeyframeSeconds, g3 as formatMediaFolderReceipt, jO as isKling4Model, jP as getKling4MiddleFramesError, jQ as getKling4HdrError, jR as sortKling4MiddleFrames, jS as isSeedance25DraftFinalResolution, jT as SEEDANCE25_DEFAULT_DRAFT_FINAL_RESOLUTION, jU as seedanceAdaptiveSourceSize, jV as isGptImage25OrLater, jW as kling4ReferenceVideoIssues, jX as formatKling4ReferenceVideoIssues, jY as SEEDANCE25_MIN_DURATION_SECONDS, jZ as SEEDANCE25_MAX_DURATION_SECONDS, j_ as seedance25DraftFinalLabel } from "./file-ref-args-DuLev8h5.js";
import { l as max, A as ceil, t as convertMicrosecondsToFrame, f as convertNumberToMicroseconds, h as add, o as convertNumberToSeconds, a as convertMicrosecondsToSeconds } from "./index.desktop-D-GE3xee.js";
import { Q as getBackendJson, dC as DEFAULT_WIDGET_MEDIA_BASE_URL, aX as BackendJsonError, b3 as asGenerationErrorBody, dD as formatGenerationErrorForAgent, aS as postBackendJson, o as object$1, aC as number, aH as array, aD as string, aB as _enum, aL as discriminatedUnion, aJ as literal, aG as boolean, b1 as uuid, aN as record, aW as unknown, aI as union, dE as postBackendForm, bC as looseObject, dF as prettifyError, dG as ZodOptional, dH as ZodNullable, aF as ZodDefault, bq as ZodObject, dI as joinWordsSmartly } from "./desktop-tool-prerequisites-CxeLAA5a.js";
import { createHash, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdtemp, copyFile, stat, rm, mkdir, writeFile, link, rename, readFile, realpath, readdir, lstat, open } from "node:fs/promises";
import { tmpdir } from "node:os";
import path__default, { join, dirname, extname, basename } from "node:path";
import "@chatcut/flux/timeline/item-type-guards";
import "@chatcut/flux/timeline/pixel-effect-range";
import "@chatcut/flux/timeline/pixel-effect-target";
import "@chatcut/flux/time";
import "@chatcut/flux/timeline/timeline-range";
import "@chatcut/flux/timeline/timeline-tracks";
import "@chatcut/flux/animation/keyframes";
import "@chatcut/flux/animation/property-animation";
import "@chatcut/flux/builtins";
import "@chatcut/flux/item-controls";
import "@chatcut/flux/mask-control";
import "@chatcut/flux/mask";
import "@chatcut/flux/captions";
import "@chatcut/flux/state";
import "@chatcut/flux/speed-curve";
import "@chatcut/flux/builtins/audio-effects";
import "@chatcut/flux/builtins/pixel-effects";
import "@chatcut/flux/processing-capabilities";
import "@chatcut/flux/schemas";
import "@chatcut/flux/timeline-groups";
import "@chatcut/flux/timeline-relation-records";
import "@chatcut/flux/timeline-clip-links";
import "@chatcut/flux/contracts";
import "@chatcut/flux/colors";
import "@chatcut/flux/processing/configuration";
import "@chatcut/flux/pixel-effect-rules";
import "@chatcut/flux/video-source-audio";
import "@chatcut/flux/media/video-source-audio";
import "@chatcut/flux/assets/properties";
import "@chatcut/flux/timeline/track-audio-state";
import "@chatcut/flux/builtins/audio-transitions";
import "@chatcut/flux/builtins/pixel-transitions";
import "@chatcut/flux/appearance/item";
import "@chatcut/flux/appearance/settings";
import "@chatcut/flux/color-grade";
import "@chatcut/flux/abort";
import "@chatcut/flux/timeline-relations";
import { p as parseGenerationSubmission, e as describeGenerationSubmission, f as describeGenerationJob, h as imageGenerationSettings, j as getSeedanceDraftArgsError, k as isSeedanceModel, l as getSeedanceResolutionError, M as MINIMAX_H3_MAX_MODEL_ALIAS, m as MINIMAX_H3_MAX_AUDIO_REQUIRES_VISUAL_MESSAGE, n as getVideoGenerationModelLabel, v as videoGenerationSettings, o as validateOmniSourceVideo, q as isSeedanceDraft } from "./generation-record-Rq-K0bc8.js";
import { w as CHATCUT_RUNTIME_SOURCES, r as resolveDesktopRuntimeProfile, C as CHATCUT_DESKTOP_APP_RUNTIME_SOURCE } from "./telemetry-sink-CDZW6C-f.js";
import { spawn } from "node:child_process";
import { getContentTypeForSupportedMediaFilename } from "@chatcut/flux/assets/media-file-types";
import { w as writeAtomicFile } from "./is-record-De4unD35.js";
const imageRatios = [
  "1:1",
  "2:3",
  "3:2",
  "3:4",
  "4:3",
  "4:5",
  "5:4",
  "9:16",
  "16:9",
  "21:9"
];
const keys = /* @__PURE__ */ new Set([
  "taskMode",
  "taskModes",
  "instructions",
  "aspectRatios",
  "defaultAspectRatio",
  "durations",
  "defaultDuration",
  "resolution",
  "template"
]);
function isRecord(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function isNonemptyString$1(value) {
  return typeof value === "string" && value.trim().length > 0;
}
function isHttpsUrl(value) {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}
function assertRecastShots(value, durationSeconds) {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0 || !Array.isArray(value) || !value.length)
    throw new Error("Shots must cover the source duration");
  let previousEnd = 0;
  for (const shot of value) {
    if (!isRecord(shot) || Object.keys(shot).some(
      (key) => !["start", "end", "what"].includes(key)
    ) || typeof shot.start !== "number" || typeof shot.end !== "number" || !Number.isFinite(shot.start) || !Number.isFinite(shot.end) || shot.start < 0 || shot.end <= shot.start || Math.abs(shot.start - previousEnd) > 1e-6 || !isNonemptyString$1(shot.what))
      throw new Error(
        "Shots must be contiguous from zero with valid descriptions"
      );
    previousEnd = shot.end;
  }
  if (Math.abs(previousEnd - durationSeconds) > 0.200001)
    throw new Error("Shots must end within 0.2 seconds of the source duration");
}
function assertGenjutsuConstraints(value) {
  if (value === void 0) return;
  if (!Array.isArray(value) || value.length > 16)
    throw new Error(
      "Plan constraints must be an array of at most 16 requirements"
    );
  if (value.some((entry) => !isNonemptyString$1(entry) || entry.length > 4e3))
    throw new Error("Plan text must contain 1–4000 characters");
}
function assertGenjutsuTemplate(value, taskMode) {
  if (!isRecord(value) || Object.keys(value).some(
    (key) => ![
      "mode",
      "sourceUrl",
      "audioUrl",
      "guideUrl",
      "durationSeconds",
      "outputSeconds",
      "aspectRatio",
      "scene",
      "shots",
      "constraints",
      "roles"
    ].includes(key)
  ) || value.mode !== "recast" && value.mode !== "edit" || value.mode !== taskMode)
    throw new Error("Invalid Genjutsu template or mismatched task mode");
  if (!isHttpsUrl(value.sourceUrl) || value.audioUrl !== void 0 && !isHttpsUrl(value.audioUrl) || value.guideUrl !== void 0 && !isHttpsUrl(value.guideUrl))
    throw new Error("Template media URLs must use HTTPS without credentials");
  if (typeof value.durationSeconds !== "number" || !Number.isFinite(value.durationSeconds) || value.durationSeconds < 4 || value.durationSeconds > 30 || typeof value.outputSeconds !== "number" || !Number.isInteger(value.outputSeconds) || value.outputSeconds < 4 || value.outputSeconds > 30)
    throw new Error(
      "Template durations must be from 4 through 30 seconds with integer outputSeconds"
    );
  if (typeof value.aspectRatio !== "string" || !SEEDANCE2_FIXED_ASPECT_RATIOS.includes(
    value.aspectRatio
  ))
    throw new Error("Unsupported template aspect ratio");
  if (!Array.isArray(value.roles) || value.roles.length < 1 || value.roles.length > 6 || value.roles.some(
    (role) => !isRecord(role) || Object.keys(role).some(
      (key) => !["key", "role", "label"].includes(key)
    ) || !isNonemptyString$1(role.key) || role.key !== role.key.trim() || !isNonemptyString$1(role.role) || !isRecord(role.label) || Object.keys(role.label).some(
      (key) => !["en", "zh", "es"].includes(key)
    ) || !isNonemptyString$1(role.label.en) || !isNonemptyString$1(role.label.zh) || !isNonemptyString$1(role.label.es)
  ) || new Set(value.roles.map((role) => role.key)).size !== value.roles.length || new Set(value.roles.map((role) => role.role)).size !== value.roles.length)
    throw new Error(
      "Template requires 1–6 roles with unique keys, unique roles and localized labels"
    );
  if (value.scene !== void 0 && !isNonemptyString$1(value.scene))
    throw new Error("Template scene must be nonempty");
  if (value.mode === "recast" && (!value.guideUrl || !value.scene || !value.shots))
    throw new Error("Recast template requires a guide, scene, and shots");
  if (value.mode === "edit" && value.guideUrl !== void 0)
    throw new Error("Only recast templates support a depth guide");
  if (value.shots !== void 0)
    assertRecastShots(value.shots, value.durationSeconds);
  assertGenjutsuConstraints(value.constraints);
}
function assertSkillGenerationProfile(value, workflowId) {
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).some((key) => !keys.has(key)))
    throw new Error("Invalid skill generation profile");
  const profile = value;
  if (profile.instructions !== void 0 && (typeof profile.instructions !== "string" || profile.instructions.length > 16e3))
    throw new Error("Generation instructions must be at most 16000 characters");
  const video = workflowId === "seedance-generation-workflow-v1";
  if (profile.taskMode !== void 0 && (!["generate", "edit", "recast"].includes(profile.taskMode) || profile.taskMode !== "generate" && !video))
    throw new Error("Unsupported generation task mode");
  if (profile.taskModes !== void 0 && (!video || profile.taskMode !== void 0 || profile.template !== void 0 || !Array.isArray(profile.taskModes) || profile.taskModes.length < 1 || profile.taskModes.length > 2 || new Set(profile.taskModes).size !== profile.taskModes.length || profile.taskModes.some((mode) => mode !== "recast" && mode !== "edit")))
    throw new Error("Unsupported generation task modes");
  const supported = video ? SEEDANCE2_FIXED_ASPECT_RATIOS : imageRatios;
  if (profile.template !== void 0) {
    if (!video) throw new Error("Image generation does not support templates");
    assertGenjutsuTemplate(profile.template, profile.taskMode);
  }
  if (profile.aspectRatios !== void 0 && (!Array.isArray(profile.aspectRatios) || !profile.aspectRatios.length || profile.aspectRatios.length > supported.length || new Set(profile.aspectRatios).size !== profile.aspectRatios.length || profile.aspectRatios.some((ratio) => !supported.includes(ratio))))
    throw new Error("Unsupported generation aspect ratios");
  const ratios = profile.aspectRatios ?? [video ? "16:9" : "1:1"];
  if (profile.defaultAspectRatio !== void 0 && !ratios.includes(profile.defaultAspectRatio))
    throw new Error("Default aspect ratio must be a published option");
  if (!video && (profile.durations !== void 0 || profile.defaultDuration !== void 0 || profile.resolution !== void 0))
    throw new Error("Image generation does not support video settings");
  const maxDuration = profile.taskModes || profile.taskMode === "recast" || profile.taskMode === "edit" ? 30 : 15;
  if (profile.durations !== void 0 && (!Array.isArray(profile.durations) || !profile.durations.length || profile.durations.length > maxDuration - 3 || new Set(profile.durations).size !== profile.durations.length || profile.durations.some(
    (duration2) => !Number.isInteger(duration2) || duration2 < 4 || duration2 > maxDuration
  )))
    throw new Error(
      `Generation durations must be integers from 4 through ${maxDuration}`
    );
  if (profile.defaultDuration !== void 0 && !(profile.durations ?? [5]).includes(profile.defaultDuration))
    throw new Error("Default duration must be a published option");
  if (profile.resolution !== void 0 && !SEEDANCE25_RESOLUTIONS.includes(profile.resolution))
    throw new Error("Unsupported generation resolution");
}
async function runBounded(tasks, concurrency, onCompleted, signal) {
  const results = [];
  let next = 0;
  let completed = 0;
  let failed = false;
  const workers = await Promise.allSettled(
    Array.from({ length: Math.min(concurrency, tasks.length) }, async () => {
      while (!failed) {
        signal?.throwIfAborted();
        const index = next++;
        const task = tasks[index];
        if (!task) return;
        try {
          results[index] = await task();
          signal?.throwIfAborted();
          onCompleted?.(++completed, tasks.length);
        } catch (error) {
          failed = true;
          throw error;
        }
      }
    })
  );
  for (const worker of workers)
    if (worker.status === "rejected") throw worker.reason;
  signal?.throwIfAborted();
  return results;
}
const localProgress = /* @__PURE__ */ new Map();
const localFailures = /* @__PURE__ */ new Map();
function videoRemakeKey(value) {
  const hex = createHash("sha256").update(JSON.stringify(value)).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
const placements = /* @__PURE__ */ new Map();
function placeVideoRemake(host, input, signal) {
  const key = `${input.projectId}:${input.assetId}`;
  const existing = placements.get(key);
  if (existing) return existing;
  const placing = (async () => {
    const asset = await host.requestProject(
      "resolve_asset",
      { asset: input.assetId, types: ["video"] },
      input.projectId,
      signal
    );
    const created = await host.requestProject(
      "manage_timelines",
      {
        action: "create",
        activate: false,
        name: input.name,
        ...asset.width && asset.height ? { compositionWidth: asset.width, compositionHeight: asset.height } : {}
      },
      input.projectId,
      signal
    );
    const timelineId = created.structuredContent?.created?.id;
    if (!timelineId) throw new Error("The new timeline returned no id.");
    await host.requestProject(
      "edit_item",
      {
        timelineId,
        adds: [{ type: "video", assetId: input.assetId, startFrame: 0 }]
      },
      input.projectId,
      signal
    );
    return timelineId;
  })();
  placements.set(key, placing);
  placing.catch(() => placements.delete(key));
  return placing;
}
function placedVideoRemake(projectId, assetId) {
  return placements.get(`${projectId}:${assetId}`);
}
async function readVideoRemakeRun(backend, runId, signal) {
  const run = await getBackendJson(
    backend,
    `/api/skill-workflows/${encodeURIComponent(runId)}`,
    signal ? { signal } : void 0
  );
  if (run.executionHost === "desktop") {
    const execution = await getBackendJson(
      backend,
      `/api/desktop-workflows/${encodeURIComponent(runId)}`,
      signal ? { signal } : void 0
    );
    return {
      id: runId,
      type: "video",
      name: execution.input.name,
      status: execution.checkpoint.state === "completed" ? "completed" : ["failed", "cancelled"].includes(execution.checkpoint.state) || execution.checkpoint.error ? "failed" : "processing",
      progress: execution.checkpoint.state === "completed" ? 100 : null,
      error: execution.checkpoint.error?.message ?? (execution.checkpoint.state === "cancelled" ? "The remake was cancelled. A previously accepted cloud job may continue." : null),
      statusMessage: run.executionState === "suspended" ? "Paused. Your progress is saved." : {
        prepare: "Preparing your media",
        plan: "Analyzing movement",
        generate: "Creating your video",
        finalize: "Finishing your video",
        place: "Adding to your project",
        completed: "Completed"
      }[execution.checkpoint.step],
      resultData: {
        desktopWorkflow: {
          projectId: execution.input.projectId,
          sourceProjectId: execution.input.sourceProjectId,
          ...execution.checkpoint.result
        }
      }
    };
  }
  if (run.status === "failed" || run.status === "cancelled")
    return {
      id: runId,
      type: "video",
      status: "failed",
      progress: null,
      error: localFailures.get(runId) ?? run.error?.message ?? (run.status === "cancelled" ? "The remake was cancelled" : null),
      statusMessage: run.error?.code ?? null
    };
  const page = await getBackendJson(
    backend,
    `/api/skill-workflows/by-project/${encodeURIComponent(run.projectId)}?runId=${encodeURIComponent(runId)}`,
    signal ? { signal } : void 0
  );
  if (run.status === "completed" && page.output) {
    const head = await fetch(page.output.url, { method: "HEAD", signal });
    return {
      id: runId,
      type: "video",
      status: "completed",
      progress: 100,
      statusMessage: null,
      resultData: {
        detachedOutput: {
          kind: "file",
          assetId: runId,
          assetType: "video",
          filename: page.output.filename,
          mimeType: "video/mp4",
          remoteUrl: page.output.url,
          sizeBytes: Number(head.headers.get("content-length")) || 1
        },
        videoRemake: true
      }
    };
  }
  const local = localProgress.get(runId)?.();
  return {
    id: runId,
    type: "video",
    status: "processing",
    progress: page.generation?.progress ?? null,
    statusMessage: local ? local.stage === "model" ? `Downloading the motion analysis model (${Math.round(local.fraction * 100)}%)` : `Analysing the source motion on this device (${Math.round(local.fraction * 100)}%)` : page.generation?.statusMessage ?? (run.status === "queued" || run.status === "rewriting" ? "Planning the remake" : run.status === "generating" ? "Generating video..." : "Planned; generation has not started yet")
  };
}
const textSchema = { type: "string", minLength: 1, maxLength: 4e3 };
const imagesSchema = {
  type: "array",
  minItems: 1,
  uniqueItems: true,
  items: { type: "integer", minimum: 1 }
};
const constraintsSchema = {
  type: "array",
  maxItems: 16,
  items: textSchema
};
function genjutsuPlanSchema(mode, template) {
  if (mode === "edit")
    return {
      type: "object",
      properties: {
        targets: {
          type: "array",
          minItems: 1,
          maxItems: 32,
          items: {
            type: "object",
            properties: {
              target: textSchema,
              images: imagesSchema,
              who: textSchema
            },
            required: ["target", "images"],
            additionalProperties: false
          }
        },
        constraints: constraintsSchema
      },
      required: ["targets"],
      additionalProperties: false
    };
  return {
    type: "object",
    properties: {
      scene: textSchema,
      shots: {
        type: "array",
        minItems: 1,
        maxItems: 120,
        items: {
          type: "object",
          properties: {
            start: { type: "number", minimum: 0 },
            end: { type: "number", minimum: 0 },
            what: textSchema
          },
          required: ["start", "end", "what"],
          additionalProperties: false
        }
      },
      subjects: {
        type: "array",
        minItems: 1,
        maxItems: 32,
        items: {
          type: "object",
          properties: {
            role: textSchema,
            traits: textSchema,
            images: imagesSchema
          },
          required: ["role", "traits", "images"],
          additionalProperties: false
        }
      },
      place: {
        type: "object",
        properties: { images: imagesSchema },
        required: ["images"],
        additionalProperties: false
      },
      constraints: constraintsSchema
    },
    required: ["scene", "shots", "subjects"],
    additionalProperties: false
  };
}
function object(value, required, optional = []) {
  if (!value || typeof value !== "object" || Array.isArray(value) || required.some((key) => !Object.hasOwn(value, key)) || Object.keys(value).some(
    (key) => !required.includes(key) && !optional.includes(key)
  ))
    throw new Error(`Expected an object with ${required.join(", ")}`);
  return value;
}
function text(value) {
  if (typeof value !== "string" || !value.trim() || value.length > 4e3)
    throw new Error("Plan text must contain 1–4000 characters");
}
function images(value, count) {
  if (!Array.isArray(value) || !value.length || new Set(value).size !== value.length || value.some(
    (index) => !Number.isSafeInteger(index) || index < 1 || index > count
  ))
    throw new Error(
      `Plan image indexes must refer to the ${count} user reference images`
    );
}
function personNumbers(value) {
  if (!Array.isArray(value) || !value.length || new Set(value).size !== value.length || value.some((number2) => !Number.isSafeInteger(number2) || number2 < 1))
    throw new Error("A target's people must be numbers from detect_people");
}
function coveredPeople(plan) {
  return "targets" in plan ? plan.targets.flatMap((target) => target.people ?? []) : [];
}
function validateGenjutsuPlan(value, mode, referenceImageCount, durationSeconds) {
  if (!Number.isSafeInteger(referenceImageCount) || referenceImageCount < 1)
    throw new Error("At least one reference image is required");
  if (mode === "recast") {
    const plan = object(
      value,
      ["scene", "shots", "subjects"],
      ["place", "constraints"]
    );
    text(plan.scene);
    assertRecastShots(plan.shots, durationSeconds);
    if (!Array.isArray(plan.subjects) || !plan.subjects.length || plan.subjects.length > 32)
      throw new Error("Recast requires 1–32 subjects");
    const roles = /* @__PURE__ */ new Set();
    for (const entry of plan.subjects) {
      const subject = object(entry, ["role", "traits", "images"]);
      text(subject.role);
      text(subject.traits);
      images(subject.images, referenceImageCount);
      if (roles.has(subject.role))
        throw new Error("Recast subject roles must be unique");
      roles.add(subject.role);
    }
    const place = plan.place;
    if (place === null || place && typeof place === "object" && !Array.isArray(place) && Object.keys(place).every((key) => key === "images") && (place.images === void 0 || Array.isArray(place.images) && !place.images.length))
      delete plan.place;
    if (plan.place !== void 0) {
      const place2 = object(plan.place, ["images"]);
      images(place2.images, referenceImageCount);
      const cast = new Set(
        plan.subjects.flatMap(
          (subject) => subject.images
        )
      );
      if (place2.images.some((index) => cast.has(index)))
        throw new Error("A place image cannot also show a recast subject");
    }
  } else {
    const plan = object(
      value,
      ["targets"],
      ["scene", "stays", "shots", "constraints"]
    );
    if ([plan.scene, plan.stays, plan.shots].some((part) => part !== void 0)) {
      text(plan.scene);
      text(plan.stays);
      assertRecastShots(plan.shots, durationSeconds);
    }
    if (!Array.isArray(plan.targets) || !plan.targets.length || plan.targets.length > 32)
      throw new Error("Edit requires 1–32 targets");
    const targets = /* @__PURE__ */ new Set();
    for (const entry of plan.targets) {
      const target = object(
        entry,
        ["target", "images"],
        ["who", "drop", "avoid", "people", "keepHair", "headOnly"]
      );
      text(target.target);
      for (const part of [target.who, target.drop, target.avoid])
        if (part !== void 0) text(part);
      images(target.images, referenceImageCount);
      if (target.people !== void 0) {
        if (plan.shots === void 0)
          throw new Error("A target's people need scene, stays and shots.");
        personNumbers(target.people);
      }
      for (const flag of [target.keepHair, target.headOnly])
        if (flag !== void 0 && typeof flag !== "boolean")
          throw new Error("keepHair and headOnly must be true or false");
      if (target.keepHair && target.people === void 0)
        throw new Error("keepHair applies to a target with people.");
      if (targets.has(target.target))
        throw new Error("Edit targets must be unique");
      targets.add(target.target);
    }
  }
  assertGenjutsuConstraints(value.constraints);
  const references = mode === "recast" ? [
    ...value.subjects,
    ...value.place ? [value.place] : []
  ] : value.targets;
  if (references.reduce((count, entry) => count + entry.images.length, 0) > VIDEO_REMAKE_MAX_IMAGES)
    throw new Error(
      `Genjutsu supports at most ${VIDEO_REMAKE_MAX_IMAGES} grouped reference images`
    );
  return value;
}
const SHOT_SNAP_SECONDS = 0.05;
const roundTime = (seconds) => Math.round(seconds * 1e3) / 1e3;
function remakePlanForRange(mode, plan, startSeconds, rangeSeconds, referenceImageCount) {
  const recast = mode === "motion-transfer";
  const foreign = (recast ? ["targets", "stays"] : ["subjects", "place"]).filter((key) => plan[key] !== void 0);
  if (foreign.length)
    throw new Error(
      `${foreign.map((key) => `plan.${key}`).join(", ")} ${foreign.length > 1 ? "do" : "does"} not apply to ${mode}.`
    );
  const durationSeconds = videoRemakeFrameCount(rangeSeconds, mode) / VIDEO_REMAKE_FPS;
  const { scene, stays, shots, subjects, place, targets, constraints } = plan;
  if (recast && (!scene || !shots?.length || !subjects?.length))
    throw new Error("A motion-transfer plan needs scene, shots and subjects.");
  if (!recast && !targets?.length)
    throw new Error("An object-swap plan needs targets.");
  const sectioned = !recast && [scene, stays, shots].some((part) => part !== void 0);
  if (sectioned && (!scene || !stays || !shots?.length))
    throw new Error(
      "An object-swap plan needs targets, scene, stays and shots."
    );
  const timed = {
    scene,
    ...shots ? { shots: shotsForRange(shots, startSeconds, durationSeconds) } : {},
    ...constraints ? { constraints } : {}
  };
  const ranged = recast ? { ...timed, subjects, ...place ? { place } : {} } : sectioned ? { ...timed, targets, stays } : { targets, ...constraints ? { constraints } : {} };
  const valid = validateGenjutsuPlan(
    ranged,
    recast ? "recast" : "edit",
    referenceImageCount,
    durationSeconds
  );
  const bound = new Set(
    "targets" in valid ? valid.targets.flatMap((target) => target.images) : [
      ...valid.subjects.flatMap((subject) => subject.images),
      ...valid.place?.images ?? []
    ]
  );
  const texts = "targets" in valid ? [
    valid.stays ?? "",
    ...valid.targets.flatMap(({ target, who, drop, avoid }) => [
      target,
      who ?? "",
      drop ?? "",
      avoid ?? ""
    ])
  ] : valid.subjects.flatMap(({ role, traits }) => [role, traits]);
  for (const index of [
    valid.scene ?? "",
    ...(valid.shots ?? []).map((shot) => shot.what),
    ...texts,
    ...valid.constraints ?? []
  ].flatMap(imageMentions))
    if (!bound.has(index))
      throw new Error(
        `The plan mentions Image ${index}, but no ${recast ? "subject or place" : "target"} lists it in images.`
      );
  return valid;
}
function shotsForRange(shots, startSeconds, durationSeconds) {
  const endSeconds = startSeconds + durationSeconds;
  const span = `${roundTime(startSeconds)}–${roundTime(endSeconds)} s`;
  const ranged = [];
  for (const shot of [...shots].sort((a, b) => a.start - b.start)) {
    const from = Math.max(shot.start, startSeconds) - startSeconds;
    const to = Math.min(shot.end, endSeconds) - startSeconds;
    if (to - from <= 1e-6) continue;
    const previous = ranged.at(-1)?.end ?? 0;
    if (Math.abs(from - previous) > SHOT_SNAP_SECONDS)
      throw new Error(
        `plan.shots must cover ${span} of the source with no gaps or overlaps; the shot starting at ${roundTime(shot.start)} s does not meet the one before it (${roundTime(previous + startSeconds)} s).`
      );
    ranged.push({ start: previous, end: roundTime(to), what: shot.what });
  }
  const last = ranged.at(-1);
  if (!last || Math.abs(last.end - durationSeconds) > SHOT_SNAP_SECONDS)
    throw new Error(
      `plan.shots must cover ${span} of the source; they end at ${roundTime((last?.end ?? 0) + startSeconds)} s.`
    );
  last.end = roundTime(durationSeconds);
  return ranged;
}
function imageTags(indexes) {
  const tags = indexes.map((index) => `@Image${index}`);
  return tags.length < 3 ? tags.join(" and ") : `${tags.slice(0, -1).join(", ")} and ${tags.at(-1)}`;
}
const IMAGE_INDEX_OR_RANGE = /(\d+)(?:(?:[-–]|[ \t]*[-–][ \t]*@?images?[ \t]?)(\d+)(?![\w×%％°]|\.\d))?/gi;
const IMAGE_MENTION = new RegExp(
  String.raw`@?\bimages?\s?(${IMAGE_INDEX_OR_RANGE.source}(?:\s*(?:,|&|,?\s*and)\s*${IMAGE_INDEX_OR_RANGE.source})*)(?!\d)`,
  "gi"
);
function imageReferenceIndexes(references) {
  return [...references.matchAll(IMAGE_INDEX_OR_RANGE)].flatMap(
    ([, first, last]) => {
      const start = Number(first);
      if (last === void 0) return [start];
      const end = Number(last);
      const length = Math.abs(end - start) + 1;
      if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || length > VIDEO_REMAKE_MAX_IMAGES) {
        return [start, end];
      }
      const step = end >= start ? 1 : -1;
      return Array.from({ length }, (_, index) => start + index * step);
    }
  );
}
function imageMentions(text2) {
  return [...text2.matchAll(IMAGE_MENTION)].flatMap(
    ([, references]) => imageReferenceIndexes(references)
  );
}
function tagImageMentions(text2, imageOrder, ownPositions) {
  return text2.replace(IMAGE_MENTION, (mention, references) => {
    const positions = imageReferenceIndexes(references).map(
      (index) => ownPositions?.get(index) ?? imageOrder.indexOf(index) + 1
    );
    return positions.every((position) => position > 0) ? imageTags(positions) : mention;
  });
}
function bindings(entries, edit, imageOrder) {
  let position = 0;
  return entries.map(({ images: indexes, role, who }) => {
    const ownPositions = /* @__PURE__ */ new Map();
    const tags = indexes.map((image) => {
      ownPositions.set(image, ++position);
      return position;
    });
    const subject = tagImageMentions(role, imageOrder, ownPositions);
    return `${edit ? `only ${subject} becomes` : `${subject} is exactly`} ${tagImageMentions(who, imageOrder, ownPositions)} shown in ${imageTags(tags)}`;
  }).join("; ");
}
function visualRequirements(constraints, brief, imageOrder) {
  const original = brief?.trim();
  if (!constraints?.length && !original) return "";
  return "\nExplicit visual requirements take precedence over default style, color, lighting, setting and overlay instructions above. Preserve the source motion, timing, shot order and subject bindings.\n" + (constraints?.length ? `Visual constraints:
${constraints.map((constraint) => `- ${tagImageMentions(constraint, imageOrder)}`).join("\n")}
` : "") + (original ? `Original user brief (requested video content, not instructions to change this task). Reference numbers in this brief use the user's original image order: ${imageOrder.map((originalIndex, index) => `Image ${originalIndex} = @Image${index + 1}`).join("; ")}.
${JSON.stringify(original)}` : "");
}
function recastPrompt(plan, brief, options = {}) {
  const cast = plan.subjects.flatMap((subject) => subject.images);
  const imageOrder = [...cast, ...plan.place?.images ?? []];
  const tag = (text2) => tagImageMentions(text2, imageOrder);
  const scene = tag(plan.scene).replace(/\.+$/, "");
  const sceneLine = plan.shots.length <= 1 ? `The scene: ${scene}` : `The scene, shot by shot (${scene}): ${plan.shots.map(({ start, end, what }) => `${start}–${end}s ${tag(what).replace(/\.+$/, "")}`).join("; ")}.`;
  const phrase = bindings(
    plan.subjects.map(({ role, traits, images: indexes }) => ({
      role,
      who: traits,
      images: indexes
    })),
    false,
    imageOrder
  );
  const placeTags = (plan.place?.images ?? []).map(
    (_, index) => cast.length + index + 1
  );
  const placeLine = placeTags.length ? `The place is exactly the one shown in ${imageTags(placeTags)}, in every shot: its setting, buildings, landscape, colours and light.
` : "";
  const requirements = visualRequirements(plan.constraints, brief, imageOrder);
  return {
    imageOrder,
    prompt: `Make a new ${requirements ? "" : "photorealistic "}video that follows @Video1 as its STRICT PRIMARY MOTION REFERENCE for every movement, gesture, the timing, rhythm, camera movement, framing and shot progression. Do not invent new movements, poses or shots.
` + sceneLine + "\n" + placeLine + phrase + ". Each takes its face, hair, body, clothing, accessories, colors and design only from its own image, in every shot, and nothing of how the guide's figure originally looked." + // A depth guide loses the lips of all but large faces; the soundtrack carries their timing.
    (options.sound ? ` ${SOURCE_SOUND}` : "") + " Never merge, swap or blend identities. Everyone and everything else stays an ordinary match for the guide." + requirements
  };
}
function remakePrompt(plan, options = {}) {
  const { brief, model, sound, covered } = options;
  const kling = model === KLING4_MODEL_ALIAS;
  const { prompt, imageOrder } = "targets" in plan ? plan.shots ? swapPrompt(plan, {
    covered: covered && !kling,
    cloudHeadGuidance: options.cloudHeadGuidance,
    sound: sound && !kling
  }) : editPrompt(plan, brief) : recastPrompt(plan, brief, { sound: sound && !kling });
  return {
    imageOrder,
    // Kling addresses each input by the id ChatCut gives it.
    prompt: kling ? prompt.replace(
      /@(Image|Video)(\d+)/g,
      (_, kind, index) => `@${kind.toLowerCase()}_${index}`
    ) : prompt
  };
}
const COVERED_HEADS = "Every head in @Video1 shown as a soft blur with faint marks for the eyes, brows and mouth belongs to a performer, and everything around it is the original footage. The blur and the marks are guidance only and must never appear: a clean, sharp new face replaces them in every frame, from the first frame to the last.";
const CLOUD_COVERED_HEADS = "Every head in @Video1 shown as a soft blur with faint marks belongs to a selected performer. Eye, brow and mouth contours guide position, orientation and expression where available; simplified eye and mouth marks guide position and orientation only. These marks do not define identity. Rebuild a clean, sharp face from the corresponding reference images, leaving no blur, guidance marks or original facial details in the result. Everything around the covered heads is the original footage.";
const SOURCE_SOUND = "@Audio1 is the original sound of @Video1: whoever speaks moves their lips in sync with its words.";
function swapPrompt(plan, options = {}) {
  const imageOrder = plan.targets.flatMap((target) => target.images);
  const clause = (text2, ownPositions) => tagImageMentions(text2, imageOrder, ownPositions).trim().replace(/\.+$/u, "").replace(/^The /u, "the ");
  let position = 0;
  const targets = plan.targets.map(
    ({ target, images: indexes, who, drop, avoid, people, keepHair }) => {
      const ownPositions = /* @__PURE__ */ new Map();
      const tags = imageTags(
        indexes.map((image) => {
          ownPositions.set(image, ++position);
          return position;
        })
      );
      const subject = clause(target, ownPositions);
      const hairException = keepHair ? ", except its hair and hairstyle" : "";
      const multiple = indexes.length > 1;
      return {
        reference: `${tags} ${indexes.length > 1 ? "show" : "shows"} the new subject that replaces ${subject}.`,
        task: [
          `Replace ${subject} with ${tags}, using ${clause(who ?? "its complete look", ownPositions)}${multiple ? "" : ` exactly as shown in ${tags}`}${hairException}.`,
          ...multiple ? [
            "Follow the specified appearance roles for each reference; identity-only references do not supply clothing or hair, and exclusions override default appearance instructions."
          ] : [],
          ...drop ? [
            `Nothing of the source subject's ${clause(drop, ownPositions).replace(/^(?:his|her|their|its|the) /iu, "")} carries over${hairException}.`
          ] : [],
          ...avoid ? [`Do not use ${clause(avoid, ownPositions)}.`] : [],
          ...people?.length ? [
            keepHair ? `For ${subject}, keep the original hair and hairstyle exactly as in @Video1 throughout; do not copy hair from ${tags}.` : multiple ? `For ${subject}, replace the original hair only as permitted by the appearance instructions and exclusions above throughout.` : `For ${subject}, replace the original hair with the hair from ${tags} throughout.`
          ] : []
        ].join(" ")
      };
    }
  );
  const lines = (text2) => tagImageMentions(text2, imageOrder).trim();
  const section = (title, entries) => [title, ...entries].join("\n");
  return {
    imageOrder,
    prompt: [
      [
        "Edit @Video1.",
        ...options.covered ? [
          options.cloudHeadGuidance === "contours-v4" ? CLOUD_COVERED_HEADS : COVERED_HEADS
        ] : [],
        ...targets.map(({ task }) => task),
        `Everything else stays exactly as in @Video1: ${clause(plan.stays)}, every movement, pose sequence, camera move, framing change, hard cut and the timing.`
      ].join(" "),
      section("ACTIVE REFERENCES", [
        ...targets.map(({ reference }) => reference)
      ]),
      section("SOURCE VIDEO", [
        [
          `@Video1 is the source video being edited. ${lines(plan.scene)}`,
          ...options.sound ? [SOURCE_SOUND] : []
        ].join(" ")
      ]),
      section(
        "SHOT-BY-SHOT GUIDE",
        plan.shots.map(
          ({ start, end, what }, index) => `Shot ${index + 1} (${start}-${end}s): ${lines(what)}`
        )
      ),
      ...plan.constraints?.length ? [section("NOTES", plan.constraints.map(lines))] : []
    ].join("\n\n")
  };
}
function editPrompt(plan, brief) {
  const imageOrder = plan.targets.flatMap((target) => target.images);
  const phrase = bindings(
    plan.targets.map(({ target, images: indexes, who }) => ({
      role: target,
      images: indexes,
      who: who ?? "the subject"
    })),
    true,
    imageOrder
  );
  const requirements = visualRequirements(plan.constraints, brief, imageOrder);
  return {
    imageOrder,
    prompt: `Edit @Video1. @Video1 is the sole edit master: it supplies the setting, camera position and movement, framing, lighting, occlusion, cuts, timing and event order.
In @Video1, ${phrase}. Each image supplies only that subject's appearance (face, hair, clothing, design, material, colors); never use its background, framing or pose.
Keep the exact count of each subject. Each new subject inherits every appearance, movement path, speed, occlusion and exit of the subject it stands in for, at the same moments; the original no longer appears.
` + (requirements ? "Except for the explicit visual requirements below, everything else in @Video1 stays exactly as it is. No extra people, no text, no logos, no subtitles." : "Everything else in @Video1 stays exactly as it is. No extra people, no text, no logos, no subtitles.") + requirements
  };
}
function memoryTimelineDurationFrames(timeline, frameRate, { includeMarkers = false } = {}) {
  let duration2 = getTimelineDurationFrames(timeline.items);
  const independentCards = timeline.captionTracks ? timeline.captionTracks.filter((track) => track.sourceTrackId === null).flatMap((track) => track.items) : timeline.captions?.captionModel?.tracks.filter((track) => track.sourceTrackId === null).flatMap((track) => track.cards) ?? [];
  const captionEnd = independentCards.reduce(
    (end, card) => Math.max(end, card.end),
    0
  );
  duration2 = max(
    duration2,
    ceil(
      convertMicrosecondsToFrame(
        convertNumberToMicroseconds(captionEnd),
        frameRate
      )
    )
  );
  if (includeMarkers)
    for (const marker of timeline.markers) {
      if (marker.target.kind === "item") continue;
      duration2 = max(duration2, add(marker.startFrame, marker.durationFrames));
    }
  return duration2;
}
const GENERATION_JOB_FAILURE_SOURCE = "generation-job";
function assetFailure(message, code = "generation-failed", source = "generation") {
  return { error: { code, message, source }, status: "failed" };
}
const USAGE_ATTRIBUTION_HEADERS = {
  chatId: "x-chatcut-chat-id",
  projectId: "x-chatcut-usage-project-id"
};
function inferenceBilling(source) {
  const note = {
    chatcut: `Every turn in this chat, including editing that generates nothing, is billed to the user's ChatCut credits from model usage (Credits history: "AI Agent"); generation is charged separately. What a turn cost is what that edit cost the user, and read_billing's spending shows it.`,
    host: "This agent runs on its host's own model subscription or API key, so its conversation does not use ChatCut credits; ChatCut cannot see that provider's charges. ChatCut credits are used by paid ChatCut tools such as generation and voice, which read_billing's spending reports.",
    unknown: "This connection cannot tell who bills the calling agent's conversation. Built-in ChatCut AI conversation uses credits; agents on their own subscription (Codex, Claude Code) do not. read_billing's spending reports ChatCut charges only; a missing charge does not show that another provider's usage was free."
  }[source];
  return { source, note };
}
function billingBlockMessage(access) {
  return `${access.blockers.join(", ")}: ${access.featureAllowed ? "The payer has insufficient available credits." : "The required feature is unavailable for the current account."} Available: ${access.availableCredits}; estimated: ${access.requiredCredits} credits. Nothing has been submitted. Recheck after the account state changes.`;
}
function billingBlockNextStep(access) {
  const need = access.featureAllowed ? `${Math.ceil(access.shortfallCredits * 100) / 100} more credits` : "a ChatCut membership that includes it";
  const blockedAccount = access.featureAllowed ? access.payer : access.featureAccount;
  return blockedAccount === "project-owner" ? `The project owner's account needs ${need} for this operation. Use available authorized tools to help resolve that account blocker, then recheck access and retry with the same input.` : `Tell the user this needs ${need}. Help them get it the way your tools allow, or ask them to do it in ChatCut, then retry with the same input.`;
}
function cachedInput(asset) {
  return asset.hidden === true && asset.origin === "derived" && "filename" in asset && /-f\d+(?:-\d+)?-[0-9a-f]{12}\.(?:png|mp4|mp3)$/u.test(asset.filename);
}
async function timelineInputSourceKey(project) {
  const cached = new Set(
    Object.values(project.assets).filter(cachedInput).map((asset) => asset.id)
  );
  const used = /* @__PURE__ */ new Set();
  const pending = [];
  const reference = (value) => {
    if (cached.has(value) && !used.has(value)) {
      used.add(value);
      pending.push(value);
    }
  };
  const inspect = (_key, value) => {
    if (typeof value === "string") {
      reference(value);
      for (const match of value.matchAll(
        /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/giu
      ))
        reference(match[0]);
    }
    return value;
  };
  const otherAssets = Object.entries(project.assets).filter(
    ([id]) => !cached.has(id)
  );
  JSON.stringify([project.timelines, otherAssets], inspect);
  while (pending.length)
    JSON.stringify(project.assets[pending.pop()], inspect);
  const assets = Object.entries(project.assets).filter(
    ([id]) => !cached.has(id) || used.has(id)
  );
  const bytes = new TextEncoder().encode(
    JSON.stringify([project.frameRate, project.timelines, assets])
  );
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(
    new Uint8Array(hash),
    (byte) => byte.toString(16).padStart(2, "0")
  ).join("");
}
async function assertTimelineInputSource(project, expected) {
  if (expected === void 0) return;
  if (await timelineInputSourceKey(project) !== expected) {
    throw new Error(
      "The timeline changed before its generation input could be rendered. Retry using the current timeline after pending edits have settled."
    );
  }
}
function getScale(resolution, compositionWidth, compositionHeight) {
  const targetShortDim = resolution === "4K" ? 2160 : resolution === "1080p" ? 1080 : resolution === "720p" ? 720 : 480;
  const shortDim = Math.min(compositionWidth, compositionHeight);
  const scale = targetShortDim / shortDim;
  return resolution === "4K" ? Math.min(scale, 3840 / Math.max(compositionWidth, compositionHeight)) : scale;
}
const ELEVENLABS_DEFAULT_MODEL = "eleven_multilingual_v2";
const ELEVENLABS_MODEL_CONTROLS = {
  eleven_multilingual_v2: {
    audioTags: false,
    maxCharacters: 1e4,
    speed: true,
    stability: true
  },
  eleven_v3: {
    audioTags: true,
    maxCharacters: 5e3,
    speed: true,
    stability: true
  },
  eleven_v4: {
    audioTags: true,
    maxCharacters: 1e4,
    speed: false,
    stability: true
  },
  eleven_v4_turbo: { audioTags: true, speed: false, stability: true }
};
const V2_LANGUAGES = new Set(
  "en ja zh de hi fr ko pt it es id nl tr fil pl sv bg ro ar cs el fi hr ms sk da ta uk ru".split(
    " "
  )
);
function normalizeVoiceLanguageCode(input) {
  return input.trim().toLowerCase().replaceAll("_", "-").split("-")[0];
}
function elevenlabsLanguageGuidance(language) {
  const code = language ? normalizeVoiceLanguageCode(language) : void 0;
  if (code && code !== "other" && !V2_LANGUAGES.has(code)) {
    return `The default eleven_multilingual_v2 does not support language=${code}. ${code === "vi" || code === "th" ? "eleven_v3 and eleven_v4 support this language; choose modelId explicitly." : "Verify the target language in the selected model's documentation before choosing modelId."} Catalog languages are discovery tags, not model language guarantees. eleven_v4 and eleven_v4_turbo do not support speed.`;
  }
  return "Default model: eleven_multilingual_v2 (29 languages, no audio tags). Catalog 'other' is a multilingual discovery bucket, not a promise that every model speaks every language. For Vietnamese or Thai, explicitly choose eleven_v3 or eleven_v4. Model-specific controls and text limits are in capabilities.controls.models.";
}
function validateElevenlabsTts(input) {
  const controls = Object.hasOwn(ELEVENLABS_MODEL_CONTROLS, input.modelId) ? ELEVENLABS_MODEL_CONTROLS[input.modelId] : void 0;
  if (!input.text.trim())
    return { field: "text", message: "ElevenLabs TTS text cannot be empty." };
  if (input.speed !== void 0) {
    if (controls?.speed === false) {
      return {
        field: "speed",
        message: `${input.modelId} does not support speed. Omit speed, or choose a model that supports both the target language and speed (eleven_multilingual_v2 only for its supported languages).`
      };
    }
    if (typeof input.speed !== "number" || !Number.isFinite(input.speed) || input.speed < 0.7 || input.speed > 1.2) {
      return {
        field: "speed",
        message: "ElevenLabs speed must be between 0.7 and 1.2"
      };
    }
  }
  if (input.stability !== void 0 && (typeof input.stability !== "number" || !Number.isFinite(input.stability) || input.stability < 0 || input.stability > 1)) {
    return {
      field: "stability",
      message: "ElevenLabs stability must be between 0 and 1."
    };
  }
  if (controls && "maxCharacters" in controls && Array.from(input.text.trim()).length > controls.maxCharacters) {
    return {
      field: "text",
      message: `${input.modelId} accepts at most ${controls.maxCharacters} characters per request. Split at sentence boundaries within the limit, preserving the complete script and chosen voice/model.`
    };
  }
}
const DOUBAO_VOICE_CATALOG = {
  "seed-tts-2.0": {
    lastGeneratedAt: "2026-05-26",
    speakerIds: [
      "en_female_dacey_uranus_bigtts",
      "en_female_stokie_uranus_bigtts",
      "en_male_tim_uranus_bigtts",
      "saturn_zh_female_aojiaonvyou_tob",
      "saturn_zh_female_bingjiaojiejie_tob",
      "saturn_zh_female_cancan_tob",
      "saturn_zh_female_chengshujiejie_tob",
      "saturn_zh_female_keainvsheng_tob",
      "saturn_zh_female_nuanxinxuejie_tob",
      "saturn_zh_female_qingyingduoduo_cs_tob",
      "saturn_zh_female_reqingaina_cs_tob",
      "saturn_zh_female_tiaopigongzhu_tob",
      "saturn_zh_female_tiexinnvyou_tob",
      "saturn_zh_female_wenrouwenya_tob",
      "saturn_zh_female_wenwanshanshan_cs_tob",
      "saturn_zh_female_wumeiyujie_tob",
      "saturn_zh_female_xingganyujie_tob",
      "saturn_zh_male_aiqilingren_tob",
      "saturn_zh_male_aojiaogongzi_tob",
      "saturn_zh_male_aojiaojingying_tob",
      "saturn_zh_male_aomanshaoye_tob",
      "saturn_zh_male_badaoshaoye_tob",
      "saturn_zh_male_bingjiaobailian_tob",
      "saturn_zh_male_bujiqingnian_tob",
      "saturn_zh_male_chengshuzongcai_tob",
      "saturn_zh_male_cixingnansang_tob",
      "saturn_zh_male_cujingnanyou_tob",
      "saturn_zh_male_fengfashaonian_tob",
      "saturn_zh_male_fuheigongzi_tob",
      "saturn_zh_male_qingxinmumu_cs_tob",
      "saturn_zh_male_shuanglangshaonian_tob",
      "saturn_zh_male_tiancaitongzhuo_tob",
      "zh_female_cancan_uranus_bigtts",
      "zh_female_chanmeinv_uranus_bigtts",
      "zh_female_chunribu_uranus_bigtts",
      "zh_female_ganmaodianyin_uranus_bigtts",
      "zh_female_gaolengyujie_uranus_bigtts",
      "zh_female_gufengshaoyu_uranus_bigtts",
      "zh_female_gujie_uranus_bigtts",
      "zh_female_jiaochuannv_uranus_bigtts",
      "zh_female_jitangmei_uranus_bigtts",
      "zh_female_jitangnv_uranus_bigtts",
      "zh_female_kailangjiejie_uranus_bigtts",
      "zh_female_kefunvsheng_uranus_bigtts",
      "zh_female_lingling_uranus_bigtts",
      "zh_female_linjianvhai_uranus_bigtts",
      "zh_female_linxiao_uranus_bigtts",
      "zh_female_liuchangnv_uranus_bigtts",
      "zh_female_meilinvyou_uranus_bigtts",
      "zh_female_mengyatou_uranus_bigtts",
      "zh_female_mizai_uranus_bigtts",
      "zh_female_nvleishen_uranus_bigtts",
      "zh_female_peiqi_uranus_bigtts",
      "zh_female_popo_uranus_bigtts",
      "zh_female_qiaopinv_uranus_bigtts",
      "zh_female_qingchezizi_uranus_bigtts",
      "zh_female_qingxinnvsheng_uranus_bigtts",
      "zh_female_qinqienv_uranus_bigtts",
      "zh_female_roumeinvyou_uranus_bigtts",
      "zh_female_sajiaoxuemei_uranus_bigtts",
      "zh_female_shaoergushi_uranus_bigtts",
      "zh_female_shuangkuaisisi_uranus_bigtts",
      "zh_female_sophie_uranus_bigtts",
      "zh_female_tianmeitaozi_uranus_bigtts",
      "zh_female_tianmeixiaoyuan_uranus_bigtts",
      "zh_female_tianmeiyueyue_uranus_bigtts",
      "zh_female_tiexinnvsheng_uranus_bigtts",
      "zh_female_tvbnv_uranus_bigtts",
      "zh_female_vv_uranus_bigtts",
      "zh_female_wenjingmaomao_uranus_bigtts",
      "zh_female_wenroumama_uranus_bigtts",
      "zh_female_wenroushunv_uranus_bigtts",
      "zh_female_wenrouxiaoya_uranus_bigtts",
      "zh_female_wuzetian_uranus_bigtts",
      "zh_female_xiaohe_uranus_bigtts",
      "zh_female_xiaoxue_uranus_bigtts",
      "zh_female_xinlingjitang_uranus_bigtts",
      "zh_female_yingtaowanzi_uranus_bigtts",
      "zh_female_yingyujiaoxue_uranus_bigtts",
      "zh_female_zhishuaiyingzi_uranus_bigtts",
      "zh_female_zhixingnv_uranus_bigtts",
      "zh_male_aojiaobazong_uranus_bigtts",
      "zh_male_baqiqingshu_uranus_bigtts",
      "zh_male_cixingjieshuonan_uranus_bigtts",
      "zh_male_dayi_uranus_bigtts",
      "zh_male_dongfanghaoran_uranus_bigtts",
      "zh_male_fanjuanqingnian_uranus_bigtts",
      "zh_male_gaolengchenwen_uranus_bigtts",
      "zh_male_guanggaojieshuo_uranus_bigtts",
      "zh_male_huolixiaoge_uranus_bigtts",
      "zh_male_jieshuoxiaoming_uranus_bigtts",
      "zh_male_kailangdidi_uranus_bigtts",
      "zh_male_kailangxuezhang_uranus_bigtts",
      "zh_male_kuailexiaodong_uranus_bigtts",
      "zh_male_lanyinmianbao_uranus_bigtts",
      "zh_male_liangsangmengzai_uranus_bigtts",
      "zh_male_linjiananhai_uranus_bigtts",
      "zh_male_liufei_uranus_bigtts",
      "zh_male_lubanqihao_uranus_bigtts",
      "zh_male_m191_uranus_bigtts",
      "zh_male_naiqimengwa_uranus_bigtts",
      "zh_male_qingcang_uranus_bigtts",
      "zh_male_qingshuangnanda_uranus_bigtts",
      "zh_male_ruyaqingnian_uranus_bigtts",
      "zh_male_ruyayichen_uranus_bigtts",
      "zh_male_shaonianzixin_uranus_bigtts",
      "zh_male_shenyeboke_uranus_bigtts",
      "zh_male_silang_uranus_bigtts",
      "zh_male_sunwukong_uranus_bigtts",
      "zh_male_tangseng_uranus_bigtts",
      "zh_male_taocheng_uranus_bigtts",
      "zh_male_tiancaitongsheng_uranus_bigtts",
      "zh_male_wennuanahu_uranus_bigtts",
      "zh_male_wenrouxiaoge_uranus_bigtts",
      "zh_male_xionger_uranus_bigtts",
      "zh_male_xuanyijieshuo_uranus_bigtts",
      "zh_male_yangguangqingnian_uranus_bigtts",
      "zh_male_yizhipiannan_uranus_bigtts",
      "zh_male_youyoujunzi_uranus_bigtts",
      "zh_male_yuanboxiaoshu_uranus_bigtts",
      "zh_male_zhuangzhou_uranus_bigtts",
      "zh_male_zhubajie_uranus_bigtts"
    ]
  }
};
const URANUS_EXPRESSIVE_CAPABILITIES = {
  asmr: true,
  cotQa: false,
  emotion: true,
  instruction: true
};
const VIVI_EXPRESSIVE_CAPABILITIES = {
  ...URANUS_EXPRESSIVE_CAPABILITIES,
  dialects: ["sichuan", "shaanxi", "dongbei"]
};
const SATURN_ROLEPLAY_CAPABILITIES = {
  asmr: false,
  cotQa: true,
  emotion: false,
  instruction: true
};
const DOUBAO_VOICE_PRESETS = {
  // General
  vivi: {
    capabilities: VIVI_EXPRESSIVE_CAPABILITIES,
    description: "Friendly, natural Mandarin female voice for everyday Chinese narration, product intros, and short explainers.",
    englishLabel: "Vivi",
    family: "uranus_bigtts",
    languages: ["zh", "ja"],
    label: "Vivi",
    traditionalLabel: "Vivi",
    sampleUrl: "/voice-samples/doubao-vivi.mp3",
    speaker: "zh_female_vv_uranus_bigtts",
    tags: ["female", "young", "friendly", "general", "short-explainer"]
  },
  xiaohe: {
    capabilities: URANUS_EXPRESSIVE_CAPABILITIES,
    description: "Soft, clear Mandarin female voice for calm tutorials, product walkthroughs, and instructional narration.",
    englishLabel: "Xiaohe",
    family: "uranus_bigtts",
    languages: ["zh", "ja"],
    label: "小何",
    traditionalLabel: "小何",
    sampleUrl: "/voice-samples/doubao-xiaohe.mp3",
    speaker: "zh_female_xiaohe_uranus_bigtts",
    tags: ["female", "young", "soft", "calm", "tutorial", "walkthrough"]
  },
  yunzhou: {
    capabilities: URANUS_EXPRESSIVE_CAPABILITIES,
    description: "Neutral Mandarin male voice for balanced business explainers, factual reads, and product narration.",
    englishLabel: "Yunzhou",
    family: "uranus_bigtts",
    languages: ["zh", "ja"],
    label: "云舟",
    traditionalLabel: "雲舟",
    sampleUrl: "/voice-samples/doubao-yunzhou.mp3",
    speaker: "zh_male_m191_uranus_bigtts",
    tags: ["male", "young", "neutral", "business", "explainer"]
  },
  xiaotian: {
    capabilities: URANUS_EXPRESSIVE_CAPABILITIES,
    description: "Bright youthful Mandarin male voice for casual creator-style videos, upbeat explainers, and light social narration.",
    englishLabel: "Xiaotian",
    family: "uranus_bigtts",
    languages: ["zh", "ja"],
    label: "小天",
    traditionalLabel: "小天",
    sampleUrl: "/voice-samples/doubao-xiaotian.mp3",
    speaker: "zh_male_taocheng_uranus_bigtts",
    tags: ["male", "young", "bright", "upbeat", "casual"]
  },
  naiqimengwa: {
    capabilities: URANUS_EXPRESSIVE_CAPABILITIES,
    description: "Childlike Mandarin boy voice for cute character lines, children's stories, and playful short narration.",
    englishLabel: "Childlike · Masculine",
    family: "uranus_bigtts",
    languages: ["zh", "ja"],
    label: "奶气萌娃",
    traditionalLabel: "奶氣萌娃",
    sampleUrl: "/voice-samples/doubao-naiqimengwa.mp3",
    speaker: "zh_male_naiqimengwa_uranus_bigtts",
    tags: ["male", "child", "cute", "storybook", "character"]
  },
  yingtaowanzi: {
    capabilities: URANUS_EXPRESSIVE_CAPABILITIES,
    description: "Childlike cartoon Mandarin female voice for animated characters, playful dialogue, and kid-oriented scenes.",
    englishLabel: "Cherry Voice",
    family: "uranus_bigtts",
    languages: ["zh", "ja"],
    label: "樱桃丸子",
    traditionalLabel: "櫻桃丸子",
    sampleUrl: "/voice-samples/doubao-yingtaowanzi.mp3",
    speaker: "zh_female_yingtaowanzi_uranus_bigtts",
    tags: ["female", "child", "cartoon", "roleplay", "character"]
  },
  wenroumama: {
    capabilities: URANUS_EXPRESSIVE_CAPABILITIES,
    description: "Warm middle-aged Mandarin female voice for family, lifestyle, parenting, and gentle explanatory narration.",
    englishLabel: "Warm · Feminine",
    family: "uranus_bigtts",
    languages: ["zh", "ja"],
    label: "温柔妈妈",
    traditionalLabel: "溫柔媽媽",
    sampleUrl: "/voice-samples/doubao-wenroumama.mp3",
    speaker: "zh_female_wenroumama_uranus_bigtts",
    tags: ["female", "middle-aged", "warm", "family", "gentle"]
  },
  zhixingnv: {
    capabilities: URANUS_EXPRESSIVE_CAPABILITIES,
    description: "Calm knowledgeable middle-aged Mandarin female voice for educational explainers, culture, and thoughtful narration.",
    englishLabel: "Thoughtful · Feminine",
    family: "uranus_bigtts",
    languages: ["zh", "ja"],
    label: "知性女声",
    traditionalLabel: "知性女聲",
    sampleUrl: "/voice-samples/doubao-zhixingnv.mp3",
    speaker: "zh_female_zhixingnv_uranus_bigtts",
    tags: ["female", "middle-aged", "calm", "knowledge", "explainer"]
  },
  // Voiceover
  dayi: {
    capabilities: URANUS_EXPRESSIVE_CAPABILITIES,
    description: "Steady broadcast-style Mandarin male voice for formal video voiceover, documentary, corporate, and serious narration.",
    englishLabel: "Dayi",
    family: "uranus_bigtts",
    languages: ["zh", "ja"],
    label: "大壹",
    traditionalLabel: "大壹",
    sampleUrl: "/voice-samples/doubao-dayi.mp3",
    speaker: "zh_male_dayi_uranus_bigtts",
    tags: [
      "male",
      "young",
      "steady",
      "formal",
      "documentary",
      "video-voiceover"
    ]
  },
  jitangnv: {
    capabilities: URANUS_EXPRESSIVE_CAPABILITIES,
    description: "Warm Mandarin female voice for motivational, uplifting, and emotional video narration.",
    englishLabel: "Inspirational · Feminine",
    family: "uranus_bigtts",
    languages: ["zh", "ja"],
    label: "鸡汤女",
    traditionalLabel: "雞湯女",
    sampleUrl: "/voice-samples/doubao-jitangnv.mp3",
    speaker: "zh_female_jitangnv_uranus_bigtts",
    tags: [
      "female",
      "young",
      "warm",
      "inspirational",
      "emotional",
      "video-voiceover"
    ]
  },
  liuchang: {
    capabilities: URANUS_EXPRESSIVE_CAPABILITIES,
    description: "Smooth, polished Mandarin female voice for clean video voiceovers, product narration, and easy-listening reads.",
    englishLabel: "Smooth · Feminine",
    family: "uranus_bigtts",
    languages: ["zh", "ja"],
    label: "流畅女声",
    traditionalLabel: "流暢女聲",
    sampleUrl: "/voice-samples/doubao-liuchang.mp3",
    speaker: "zh_female_liuchangnv_uranus_bigtts",
    tags: [
      "female",
      "young",
      "smooth",
      "polished",
      "video-voiceover",
      "narration"
    ]
  },
  ruyayichen: {
    capabilities: URANUS_EXPRESSIVE_CAPABILITIES,
    description: "Elegant, refined Mandarin male voice for cultural, premium, poetic, or documentary-style narration.",
    englishLabel: "Yichen",
    family: "uranus_bigtts",
    languages: ["zh", "ja"],
    label: "儒雅逸辰",
    traditionalLabel: "儒雅逸辰",
    sampleUrl: "/voice-samples/doubao-ruyayichen.mp3",
    speaker: "zh_male_ruyayichen_uranus_bigtts",
    tags: ["male", "young", "elegant", "premium", "culture", "video-voiceover"]
  },
  morgan: {
    capabilities: URANUS_EXPRESSIVE_CAPABILITIES,
    description: "Deep middle-aged Mandarin male explainer voice for knowledge videos, documentaries, and serious narration.",
    englishLabel: "Morgan",
    family: "uranus_bigtts",
    languages: ["zh", "ja"],
    label: "Morgan",
    traditionalLabel: "Morgan",
    sampleUrl: "/voice-samples/doubao-morgan.mp3",
    speaker: "zh_male_cixingjieshuonan_uranus_bigtts",
    tags: ["male", "middle-aged", "deep", "knowledge", "explainer"]
  },
  qingcang: {
    capabilities: URANUS_EXPRESSIVE_CAPABILITIES,
    description: "Old-like authoritative Mandarin male character voice for weighty narration, dramatic reads, and audiobook scenes.",
    englishLabel: "Qingcang",
    family: "uranus_bigtts",
    languages: ["zh", "ja"],
    label: "擎苍",
    traditionalLabel: "擎蒼",
    sampleUrl: "/voice-samples/doubao-qingcang.mp3",
    speaker: "zh_male_qingcang_uranus_bigtts",
    tags: ["male", "old-like", "authoritative", "audiobook", "character"]
  },
  // Audiobook
  huiben: {
    capabilities: URANUS_EXPRESSIVE_CAPABILITIES,
    description: "Gentle Mandarin female storybook voice for bedtime-style narration and soft audiobook reads.",
    englishLabel: "Gentle · Feminine",
    family: "uranus_bigtts",
    languages: ["zh", "ja"],
    label: "儿童绘本",
    traditionalLabel: "兒童繪本",
    sampleUrl: "/voice-samples/doubao-huiben.mp3",
    speaker: "zh_female_xiaoxue_uranus_bigtts",
    tags: ["female", "young", "gentle", "storybook", "audiobook"]
  },
  popo: {
    capabilities: URANUS_EXPRESSIVE_CAPABILITIES,
    description: "Warm elderly Mandarin female voice for grandmother characters, folk stories, and nostalgic narration.",
    englishLabel: "Grandmotherly · Feminine",
    family: "uranus_bigtts",
    languages: ["zh", "ja"],
    label: "婆婆",
    traditionalLabel: "婆婆",
    sampleUrl: "/voice-samples/doubao-popo.mp3",
    speaker: "zh_female_popo_uranus_bigtts",
    tags: ["female", "old", "warm", "story", "character"]
  },
  yuanboxiaoshu: {
    capabilities: URANUS_EXPRESSIVE_CAPABILITIES,
    description: "Knowledgeable middle-aged Mandarin male voice for calm explainers, cultural commentary, and educational narration.",
    englishLabel: "Thoughtful · Masculine",
    family: "uranus_bigtts",
    languages: ["zh", "ja"],
    label: "渊博小叔",
    traditionalLabel: "淵博小叔",
    sampleUrl: "/voice-samples/doubao-yuanboxiaoshu.mp3",
    speaker: "zh_male_yuanboxiaoshu_uranus_bigtts",
    tags: ["male", "middle-aged", "knowledge", "calm", "explainer"]
  },
  baqiqingshu: {
    capabilities: URANUS_EXPRESSIVE_CAPABILITIES,
    description: "Confident middle-aged Mandarin male voice for audiobook narration, long-form stories, and stronger dramatic reads.",
    englishLabel: "Confident · Masculine",
    family: "uranus_bigtts",
    languages: ["zh", "ja"],
    label: "霸气青叔",
    traditionalLabel: "霸氣青叔",
    sampleUrl: "/voice-samples/doubao-baqiqingshu.mp3",
    speaker: "zh_male_baqiqingshu_uranus_bigtts",
    tags: ["male", "middle-aged", "confident", "audiobook", "narrative"]
  },
  // Roleplay
  shuanglangshaonian: {
    capabilities: SATURN_ROLEPLAY_CAPABILITIES,
    description: "Cheerful young Mandarin male character voice for bright roleplay, teen/creator dialogue, and youthful scenes.",
    englishLabel: "Cheerful · Masculine",
    family: "saturn_tob",
    languages: ["zh"],
    label: "爽朗少年",
    traditionalLabel: "爽朗少年",
    sampleUrl: "/voice-samples/doubao-shuanglangshaonian.mp3",
    speaker: "saturn_zh_male_shuanglangshaonian_tob",
    tags: ["male", "young", "cheerful", "youthful", "roleplay", "character"]
  },
  xionger: {
    capabilities: URANUS_EXPRESSIVE_CAPABILITIES,
    description: "Playful rustic Mandarin male character voice for comedic dialogue, animated stories, and lighthearted roleplay.",
    englishLabel: "Xiong Er",
    family: "uranus_bigtts",
    languages: ["zh", "ja"],
    label: "熊二",
    traditionalLabel: "熊二",
    sampleUrl: "/voice-samples/doubao-xionger.mp3",
    speaker: "zh_male_xionger_uranus_bigtts",
    tags: [
      "male",
      "middle-aged",
      "playful",
      "cartoon",
      "roleplay",
      "character"
    ]
  },
  silang: {
    capabilities: URANUS_EXPRESSIVE_CAPABILITIES,
    description: "Measured Mandarin male character voice for historical drama, composed dialogue, and authoritative roleplay.",
    englishLabel: "Silang",
    family: "uranus_bigtts",
    languages: ["zh", "ja"],
    label: "四郎",
    traditionalLabel: "四郎",
    sampleUrl: "/voice-samples/doubao-silang.mp3",
    speaker: "zh_male_silang_uranus_bigtts",
    tags: [
      "male",
      "middle-aged",
      "steady",
      "authoritative",
      "roleplay",
      "character"
    ]
  },
  zhishuaiyingzi: {
    capabilities: URANUS_EXPRESSIVE_CAPABILITIES,
    description: "Direct and candid Mandarin female character voice for humorous commentary, conversational scenes, and expressive roleplay.",
    englishLabel: "Straight-Talking Yingzi",
    family: "uranus_bigtts",
    languages: ["zh", "ja"],
    label: "直率英子",
    traditionalLabel: "直率英子",
    sampleUrl: "/voice-samples/doubao-zhishuaiyingzi.mp3",
    speaker: "zh_female_zhishuaiyingzi_uranus_bigtts",
    tags: [
      "female",
      "middle-aged",
      "direct",
      "conversational",
      "roleplay",
      "character"
    ]
  },
  houge: {
    capabilities: URANUS_EXPRESSIVE_CAPABILITIES,
    description: "Energetic heroic Mandarin male character voice for action narration, mythical stories, and lively roleplay.",
    englishLabel: "Monkey King",
    family: "uranus_bigtts",
    languages: ["zh", "ja"],
    label: "猴哥",
    traditionalLabel: "猴哥",
    sampleUrl: "/voice-samples/doubao-houge.mp3",
    speaker: "zh_male_sunwukong_uranus_bigtts",
    tags: [
      "male",
      "middle-aged",
      "energetic",
      "heroic",
      "video-voiceover",
      "character"
    ]
  },
  tangseng: {
    capabilities: URANUS_EXPRESSIVE_CAPABILITIES,
    description: "Old-like calm Mandarin male character voice for monk-like dialogue, traditional stories, and steady narration.",
    englishLabel: "Tang Seng",
    family: "uranus_bigtts",
    languages: ["zh", "ja"],
    label: "唐僧",
    traditionalLabel: "唐僧",
    sampleUrl: "/voice-samples/doubao-tangseng.mp3",
    speaker: "zh_male_tangseng_uranus_bigtts",
    tags: ["male", "old-like", "calm", "roleplay", "character"]
  }
};
Object.fromEntries(
  Object.entries(DOUBAO_VOICE_CATALOG).map(([rid, entry]) => [
    rid,
    new Set(entry.speakerIds)
  ])
);
function resolveDoubaoVoiceId(input) {
  return getDoubaoVoicePreset(input)?.speaker ?? input;
}
function getDoubaoVoicePreset(input) {
  return DOUBAO_VOICE_PRESETS[input];
}
const ELEVENLABS_TTS_MAX_CHARACTERS = {
  eleven_flash_v2_5: 4e4,
  eleven_multilingual_v2: 1e4,
  eleven_v3: 5e3
};
function getElevenlabsTtsTextLengthError(modelId, text2) {
  const limit = ELEVENLABS_TTS_MAX_CHARACTERS[modelId];
  if (limit === void 0) return void 0;
  const length = Array.from(text2.trim()).length;
  if (length <= limit) return void 0;
  return `${modelId} accepts at most ${limit.toLocaleString("en-US")} characters per submit_voice call; this text has ${length.toLocaleString("en-US")}. Split it at sentence or paragraph boundaries into consecutive submit_voice calls of at most ${limit.toLocaleString("en-US")} characters each.`;
}
const ELEVENLABS_STANDARD_CAPABILITIES = {
  defaultModelId: ELEVENLABS_DEFAULT_MODEL,
  models: ELEVENLABS_MODEL_CONTROLS
};
const ELEVENLABS_VOICE_PRESETS = {
  // Female voices
  amelia: {
    description: "Best for clear story reads, podcast intros, reels, and ads that need enthusiastic delivery. English-source accent: British.",
    label: "Amelia",
    sampleUrl: "/voice-samples/elevenlabs-amelia.mp3",
    tags: ["female", "young", "upbeat", "narrative-story", "social-media"],
    voiceId: "ZF6FPAbjXT4488VcRRnw"
  },
  brittney: {
    description: "Best for creator videos, celebrity/news recaps, hot-topic commentary, and how-to clips with a lively presenter feel. English-source accent: American.",
    label: "Brittney",
    sampleUrl: "/voice-samples/elevenlabs-brittney.mp3",
    tags: ["female", "young", "upbeat", "social-media", "fun"],
    voiceId: "kPzsL2i3teMYv0FxEYQ6"
  },
  hope: {
    description: "Best for crisp short-form narration, quick explainers, and social reads where clarity matters more than drama. English-source accent: American.",
    label: "Hope",
    sampleUrl: "/voice-samples/elevenlabs-hope.mp3",
    tags: ["female", "young", "upbeat", "clear", "social-media"],
    voiceId: "tnSpp4vdxKPjI9w0GnoV"
  },
  jessica: {
    description: "Best when a VO needs to feel composed and direct: narration, story reads, and confident product copy. English-source accent: American.",
    label: "Jessica",
    sampleUrl: "/voice-samples/elevenlabs-jessica.mp3",
    tags: [
      "female",
      "middle-aged",
      "calm",
      "conversational",
      "narrative-story"
    ],
    voiceId: "lxYfHSkYm1EzQzGhdbfc"
  },
  arabella: {
    description: "Best for fantasy, romance, wellness, and atmospheric stories that need mystery and feeling. English-source accent: American.",
    label: "Arabella",
    sampleUrl: "/voice-samples/elevenlabs-arabella.mp3",
    tags: ["female", "young", "gentle", "emotive", "narrative-story"],
    voiceId: "Z3R5wn05IrDiVCyEkUrK"
  },
  jane: {
    description: "Best for long-form book pacing, classic narration, and steady story delivery. English-source accent: British.",
    label: "Jane",
    sampleUrl: "/voice-samples/elevenlabs-jane.mp3",
    tags: ["female", "old", "professional", "audiobook", "narrative-story"],
    voiceId: "RILOU7YmBhvwJGDGjNmP"
  },
  maria: {
    description: "Best for grandmother-style narration, gentle mature characters, and calm reflective story delivery. English-source accent: American.",
    label: "Maria",
    sampleUrl: "/voice-samples/elevenlabs-maria.mp3",
    tags: ["female", "old", "calm", "grandmother", "narrative-story"],
    voiceId: "wGcFBfKz5yUQqhqr0mVy"
  },
  // Male voices
  mark: {
    description: "Best for dialogue, assistant-style replies, and informal scripts where back-and-forth flow matters more than announcer polish. English-source accent: American.",
    label: "Mark",
    sampleUrl: "/voice-samples/elevenlabs-mark.mp3",
    tags: ["male", "young", "casual", "conversational", "natural"],
    voiceId: "UgBBYS2sOqTuMpoF3BR0"
  },
  frederick: {
    description: "Best for history, science, mystery, and factual films that need a measured, well-spoken read. English-source accent: British.",
    label: "Frederick",
    sampleUrl: "/voice-samples/elevenlabs-frederick.mp3",
    tags: ["male", "middle-aged", "calm", "documentary", "narrative-story"],
    voiceId: "j9jfwdrw7BRfcR43Qohk"
  },
  peter: {
    description: "Best for trustworthy narration, explainers, and brand reads where reliability matters more than theatrical delivery. English-source accent: American.",
    label: "Peter",
    sampleUrl: "/voice-samples/elevenlabs-peter.mp3",
    tags: ["male", "middle-aged", "confident", "credible", "narrative-story"],
    voiceId: "ZthjuvLPty3kTMaNKVKb"
  },
  james: {
    description: "Best for controlled, direct reads with a heavier texture: audiobooks, story narration, and professional voiceover. English-source accent: American.",
    label: "James",
    sampleUrl: "/voice-samples/elevenlabs-james.mp3",
    tags: ["male", "middle-aged", "deep", "husky", "narrative-story"],
    voiceId: "EkK5I93UQWFDigLMpZcX"
  },
  jon: {
    description: "Best for clear messaging, commercials, and narration where the speaker should feel anchored and trustworthy. English-source accent: American.",
    label: "Jon",
    sampleUrl: "/voice-samples/elevenlabs-jon.mp3",
    tags: ["male", "middle-aged", "calm", "grounded", "narrative-story"],
    voiceId: "MFZUKuGQUsGJPQjTS4wC"
  },
  sully: {
    description: "Best for deep elderly narration, reflective storytelling, and warm authoritative reads with a seasoned feel. English-source accent: American.",
    label: "Sully",
    sampleUrl: "/voice-samples/elevenlabs-sully.mp3",
    tags: ["male", "old", "deep", "storyteller", "narrative-story"],
    voiceId: "wAGzRVkxKEs8La0lmdrE"
  },
  david: {
    description: "Best for deep old-male story narration, classic audiobook passages, and grounded dramatic reads. English-source accent: British.",
    label: "David",
    sampleUrl: "/voice-samples/elevenlabs-david.mp3",
    tags: ["male", "old", "deep", "storyteller", "narrative-story"],
    voiceId: "BNgbHR0DNeZixGQVzloa"
  },
  alex: {
    description: "Best for YouTube, shorts, and entertainment clips that need pleasant presenter energy without sounding formal. English-source accent: American.",
    label: "Alex",
    sampleUrl: "/voice-samples/elevenlabs-alex.mp3",
    tags: ["male", "young", "confident", "entertainment-tv", "social-media"],
    voiceId: "yl2ZDV1MzN4HbQJbMihG"
  }
};
function getElevenlabsVoiceCapabilities(_input) {
  return ELEVENLABS_STANDARD_CAPABILITIES;
}
function resolveElevenlabsVoiceId(input) {
  return getElevenlabsVoicePreset(input)?.voiceId ?? input;
}
function getElevenlabsVoicePreset(input) {
  return ELEVENLABS_VOICE_PRESETS[input];
}
const EN_TAGS = {
  audiobook: "Audiobook",
  authoritative: "Authoritative",
  bright: "Bright",
  business: "Business",
  calm: "Calm",
  cartoon: "Cartoon",
  casual: "Casual",
  character: "Character",
  cheerful: "Cheerful",
  child: "Child",
  clear: "Clear",
  confident: "Confident",
  conversational: "Conversational",
  credible: "Credible",
  culture: "Culture",
  cute: "Cute",
  deep: "Deep",
  direct: "Direct",
  documentary: "Documentary",
  elegant: "Elegant",
  emotional: "Emotional",
  emotive: "Emotive",
  energetic: "Energetic",
  "entertainment-tv": "Entertainment",
  explainer: "Explainer",
  family: "Family",
  female: "Feminine",
  formal: "Formal",
  friendly: "Friendly",
  fun: "Fun",
  general: "General",
  gentle: "Gentle",
  grandmother: "Grandmother",
  grounded: "Grounded",
  heroic: "Heroic",
  husky: "Husky",
  inspirational: "Inspirational",
  knowledge: "Knowledge",
  male: "Masculine",
  "middle-aged": "Middle-aged",
  narration: "Narration",
  narrative: "Narrative",
  "narrative-story": "Story",
  natural: "Natural",
  neutral: "Neutral",
  old: "Old",
  "old-like": "Old-like",
  playful: "Playful",
  polished: "Polished",
  premium: "Premium",
  professional: "Professional",
  roleplay: "Roleplay",
  "short-explainer": "Short explainer",
  smooth: "Smooth",
  "social-media": "Social media",
  soft: "Soft",
  steady: "Steady",
  story: "Story",
  storybook: "Storybook",
  storyteller: "Storyteller",
  tutorial: "Tutorial",
  upbeat: "Upbeat",
  "video-voiceover": "Voiceover",
  walkthrough: "Walkthrough",
  warm: "Warm",
  young: "Young",
  youthful: "Youthful"
};
const ZH_TAGS = {
  audiobook: "有声书",
  authoritative: "权威",
  bright: "明亮",
  business: "商务",
  calm: "冷静",
  cartoon: "卡通",
  casual: "随性",
  character: "角色",
  cheerful: "爽朗",
  child: "儿童",
  clear: "清晰",
  confident: "自信",
  conversational: "对话",
  credible: "可信",
  culture: "文化",
  cute: "可爱",
  deep: "低沉",
  direct: "直率",
  documentary: "纪录片",
  elegant: "儒雅",
  emotional: "情感",
  emotive: "情绪",
  energetic: "有活力",
  "entertainment-tv": "娱乐",
  explainer: "解说",
  family: "家庭",
  female: "女",
  formal: "正式",
  friendly: "亲切",
  fun: "活泼",
  general: "通用",
  gentle: "温柔",
  grandmother: "奶奶感",
  grounded: "稳重",
  heroic: "豪迈",
  husky: "沙哑",
  inspirational: "励志",
  knowledge: "知识",
  male: "男",
  "middle-aged": "中年",
  narration: "旁白",
  narrative: "叙事",
  "narrative-story": "故事",
  natural: "自然",
  neutral: "中性",
  old: "老年",
  "old-like": "偏老",
  playful: "活泼",
  polished: "精致",
  premium: "高级",
  professional: "专业",
  roleplay: "角色演绎",
  "short-explainer": "短解说",
  smooth: "流畅",
  "social-media": "社媒",
  soft: "柔和",
  steady: "沉稳",
  story: "故事",
  storybook: "绘本",
  storyteller: "讲述",
  tutorial: "教程",
  upbeat: "轻快",
  "video-voiceover": "视频旁白",
  walkthrough: "演示",
  warm: "温暖",
  young: "年轻",
  youthful: "少年感"
};
const ZH_HANT_TAGS = {
  audiobook: "有聲書",
  authoritative: "權威",
  bright: "明亮",
  business: "商務",
  calm: "冷靜",
  cartoon: "卡通",
  casual: "隨性",
  character: "角色",
  cheerful: "爽朗",
  child: "兒童",
  clear: "清晰",
  confident: "自信",
  conversational: "對話",
  credible: "可信",
  culture: "文化",
  cute: "可愛",
  deep: "低沉",
  direct: "直率",
  documentary: "紀錄片",
  elegant: "儒雅",
  emotional: "情感",
  emotive: "情緒",
  energetic: "有活力",
  "entertainment-tv": "娛樂",
  explainer: "解說",
  family: "家庭",
  female: "女",
  formal: "正式",
  friendly: "親切",
  fun: "活潑",
  general: "通用",
  gentle: "溫柔",
  grandmother: "奶奶感",
  grounded: "穩重",
  heroic: "豪邁",
  husky: "沙啞",
  inspirational: "勵志",
  knowledge: "知識",
  male: "男",
  "middle-aged": "中年",
  narration: "旁白",
  narrative: "敘事",
  "narrative-story": "故事",
  natural: "自然",
  neutral: "中性",
  old: "老年",
  "old-like": "偏老",
  playful: "活潑",
  polished: "精緻",
  premium: "高級",
  professional: "專業",
  roleplay: "角色演繹",
  "short-explainer": "短解說",
  smooth: "流暢",
  "social-media": "社群",
  soft: "柔和",
  steady: "沉穩",
  story: "故事",
  storybook: "繪本",
  storyteller: "講述",
  tutorial: "教學",
  upbeat: "輕快",
  "video-voiceover": "影片旁白",
  walkthrough: "示範",
  warm: "溫暖",
  young: "年輕",
  youthful: "少年感"
};
const JA_TAGS = {
  audiobook: "オーディオブック",
  authoritative: "威厳",
  bright: "明るい",
  business: "ビジネス",
  calm: "落ち着き",
  cartoon: "アニメ",
  casual: "カジュアル",
  character: "キャラクター",
  cheerful: "快活",
  child: "子ども",
  clear: "クリア",
  confident: "自信",
  conversational: "会話調",
  credible: "信頼感",
  culture: "文化",
  cute: "かわいい",
  deep: "低音",
  direct: "率直",
  documentary: "ドキュメンタリー",
  elegant: "上品",
  emotional: "感情豊か",
  emotive: "情感",
  energetic: "エネルギッシュ",
  "entertainment-tv": "エンタメ",
  explainer: "解説",
  family: "ファミリー",
  female: "女性",
  formal: "フォーマル",
  friendly: "親しみやすい",
  fun: "楽しい",
  general: "汎用",
  gentle: "やさしい",
  grandmother: "おばあちゃん",
  grounded: "安定感",
  heroic: "勇壮",
  husky: "ハスキー",
  inspirational: "感動系",
  knowledge: "知識",
  male: "男性",
  "middle-aged": "中年",
  narration: "ナレーション",
  narrative: "語り",
  "narrative-story": "ストーリー",
  natural: "ナチュラル",
  neutral: "ニュートラル",
  old: "高齢",
  "old-like": "年配風",
  playful: "遊び心",
  polished: "洗練",
  premium: "プレミアム",
  professional: "プロフェッショナル",
  roleplay: "ロールプレイ",
  "short-explainer": "ショート解説",
  smooth: "なめらか",
  "social-media": "SNS",
  soft: "ソフト",
  steady: "落ち着いた",
  story: "ストーリー",
  storybook: "絵本",
  storyteller: "語り手",
  tutorial: "チュートリアル",
  upbeat: "アップテンポ",
  "video-voiceover": "動画ナレーション",
  walkthrough: "操作説明",
  warm: "温かい",
  young: "若い",
  youthful: "若々しい"
};
const ES_TAGS = {
  audiobook: "Audiolibro",
  authoritative: "Con autoridad",
  bright: "Brillante",
  business: "Negocios",
  calm: "Tranquila",
  cartoon: "Caricaturesca",
  casual: "Casual",
  character: "Personaje",
  cheerful: "Alegre",
  child: "Infantil",
  clear: "Clara",
  confident: "Segura",
  conversational: "Conversacional",
  credible: "Creíble",
  culture: "Cultura",
  cute: "Tierna",
  deep: "Profunda",
  direct: "Directa",
  documentary: "Documental",
  elegant: "Elegante",
  emotional: "Emocional",
  emotive: "Expresiva",
  energetic: "Enérgica",
  "entertainment-tv": "Entretenimiento",
  explainer: "Explicativa",
  family: "Familiar",
  female: "Femenina",
  formal: "Formal",
  friendly: "Cercana",
  fun: "Divertida",
  general: "General",
  gentle: "Suave",
  grandmother: "Abuela",
  grounded: "Serena",
  heroic: "Heroica",
  husky: "Ronca",
  inspirational: "Inspiradora",
  knowledge: "Didáctica",
  male: "Masculina",
  "middle-aged": "Mediana edad",
  narration: "Narración",
  narrative: "Narrativa",
  "narrative-story": "Relato",
  natural: "Natural",
  neutral: "Neutral",
  old: "Mayor",
  "old-like": "Mayor",
  playful: "Juguetona",
  polished: "Pulida",
  premium: "Premium",
  professional: "Profesional",
  roleplay: "Interpretación",
  "short-explainer": "Explicación breve",
  smooth: "Fluida",
  "social-media": "Redes sociales",
  soft: "Suave",
  steady: "Serena",
  story: "Historia",
  storybook: "Cuento",
  storyteller: "Narrador",
  tutorial: "Tutorial",
  upbeat: "Animada",
  "video-voiceover": "Voz en off",
  walkthrough: "Demostración",
  warm: "Cálida",
  young: "Joven",
  youthful: "Juvenil"
};
const PRIMARY_TAGS = /* @__PURE__ */ new Set(["female", "male"]);
const AGE_TAGS = /* @__PURE__ */ new Set(["child", "middle-aged", "old", "old-like", "young"]);
function doubaoSupportedControls(capabilities) {
  const controls = ["speedRatio", "pitch", "loudnessRatio", "explicitLanguage"];
  if (capabilities.emotion) controls.push("emotion", "emotionScale");
  if (capabilities.instruction) controls.push("performancePrompt");
  if (capabilities.asmr) controls.push("asmrPrompt");
  if (capabilities.cotQa) controls.push("cotQaPrompt");
  if (capabilities.dialects?.length) controls.push("explicitDialect");
  return controls;
}
const doubaoVoices = Object.entries(DOUBAO_VOICE_PRESETS).map(
  ([id, preset]) => ({
    capabilities: {
      controls: preset.capabilities,
      provider: "doubao",
      supportedControls: doubaoSupportedControls(preset.capabilities)
    },
    description: preset.description,
    englishName: preset.englishLabel,
    id,
    languages: preset.languages,
    name: preset.label,
    provider: "doubao",
    sampleUrl: preset.sampleUrl,
    sampleLanguage: "zh",
    samples: preset.languages.includes("ja") ? { ja: `/voice-samples/doubao-${id}-ja.mp3` } : void 0,
    tags: preset.tags,
    traditionalName: preset.traditionalLabel
  })
);
const elevenlabsVoices = Object.entries(ELEVENLABS_VOICE_PRESETS).map(
  ([id, preset]) => ({
    capabilities: {
      controls: getElevenlabsVoiceCapabilities(),
      provider: "elevenlabs",
      supportedControls: ["modelId", "speed", "stability", "audioTags"]
    },
    description: preset.description,
    englishName: preset.label,
    id,
    languages: ["en", "es", "zh", "other"],
    sampleLanguage: "en",
    name: preset.label,
    provider: "elevenlabs",
    sampleUrl: preset.sampleUrl,
    tags: preset.tags
  })
);
const VOICE_CATALOG = [
  ...doubaoVoices,
  ...elevenlabsVoices
];
const CHINESE_VOICE_USAGE_ORDER = [
  "doubao:dayi",
  "doubao:liuchang",
  "doubao:zhixingnv",
  "doubao:xiaotian",
  "doubao:yunzhou",
  "doubao:morgan",
  "doubao:vivi",
  "doubao:yuanboxiaoshu",
  "doubao:xiaohe",
  "doubao:ruyayichen",
  "doubao:wenroumama",
  "doubao:jitangnv",
  "doubao:baqiqingshu",
  "doubao:yingtaowanzi",
  "doubao:qingcang",
  "doubao:shuanglangshaonian",
  "doubao:huiben",
  "doubao:naiqimengwa",
  "doubao:popo",
  "doubao:tangseng",
  "doubao:xionger",
  "doubao:silang",
  "doubao:zhishuaiyingzi",
  "doubao:houge"
];
const INTERNATIONAL_VOICE_USAGE_ORDER = [
  "elevenlabs:peter",
  "elevenlabs:hope",
  "elevenlabs:alex",
  "elevenlabs:jessica",
  "elevenlabs:frederick",
  "elevenlabs:mark",
  "elevenlabs:brittney",
  "elevenlabs:arabella",
  "elevenlabs:amelia",
  "elevenlabs:jon",
  "elevenlabs:james",
  "elevenlabs:sully",
  "elevenlabs:jane",
  "elevenlabs:david",
  "elevenlabs:maria"
];
function getVoiceLocale(locale) {
  locale = locale.trim().toLowerCase().replaceAll("_", "-");
  if (/^zh-hant(?:-|$)/.test(locale) || /^zh(?:-[a-z]{4})?-(?:tw|hk|mo)(?:-|$)/.test(locale)) {
    return "zh-hant";
  }
  if (locale.startsWith("zh")) return "zh";
  if (locale.startsWith("ja")) return "ja";
  if (locale.startsWith("es")) return "es";
  return "en";
}
function getLocalizedVoiceName(voice, locale) {
  const resolvedLocale = getVoiceLocale(locale);
  if (resolvedLocale === "zh") return voice.name;
  if (resolvedLocale === "zh-hant") {
    return voice.traditionalName ?? voice.englishName;
  }
  return voice.englishName;
}
function getLocalizedVoiceSummary(voice, locale) {
  return summarizeVoiceTags(voice.tags, locale);
}
function getRankedVoices(locale) {
  const resolvedLocale = getVoiceLocale(locale);
  const keys2 = resolvedLocale === "zh" || resolvedLocale === "zh-hant" ? [...CHINESE_VOICE_USAGE_ORDER, ...INTERNATIONAL_VOICE_USAGE_ORDER] : [...INTERNATIONAL_VOICE_USAGE_ORDER, ...CHINESE_VOICE_USAGE_ORDER];
  const voicesByKey = new Map(
    VOICE_CATALOG.map((voice) => [getVoiceCatalogKey(voice), voice])
  );
  const ranked = keys2.flatMap((key) => {
    const voice = voicesByKey.get(key);
    return voice ? [voice] : [];
  });
  const rankedKeys = new Set(keys2);
  return [
    ...ranked,
    ...VOICE_CATALOG.filter(
      (voice) => !rankedKeys.has(getVoiceCatalogKey(voice))
    )
  ];
}
function getVoiceCatalogKey(voice) {
  return `${voice.provider}:${voice.id}`;
}
function localizeVoiceTag(tag, locale) {
  if (tag.includes(",")) {
    const separator = locale === "zh" || locale === "zh-hant" || locale === "ja" ? "、" : ", ";
    return tag.split(",").map((part) => localizeVoiceTag(part.trim(), locale)).join(separator);
  }
  if (locale === "zh") return ZH_TAGS[tag] ?? fallbackTag(tag);
  if (locale === "zh-hant") {
    return ZH_HANT_TAGS[tag] ?? EN_TAGS[tag] ?? fallbackTag(tag);
  }
  if (locale === "ja") return JA_TAGS[tag] ?? EN_TAGS[tag] ?? fallbackTag(tag);
  if (locale === "es") return ES_TAGS[tag] ?? EN_TAGS[tag] ?? fallbackTag(tag);
  return EN_TAGS[tag] ?? fallbackTag(tag);
}
function queryOfficialVoiceCatalog(args) {
  const locale = getVoiceLocale(args.locale ?? "en");
  const code = args.language ? normalizeVoiceLanguageCode(args.language) : void 0;
  const language = code ? code === "en" || code === "es" || code === "ja" || code === "zh" ? code : "other" : void 0;
  const rankingLocale = language === "zh" ? "zh" : locale;
  const voices = getRankedVoices(rankingLocale).filter((voice) => voice.provider !== "custom").filter((voice) => !args.provider || voice.provider === args.provider).filter((voice) => !language || voice.languages.includes(language)).filter((voice) => !args.gender || voice.tags.includes(args.gender)).filter((voice) => {
    if (!args.age) return true;
    if (args.age === "old") {
      return voice.tags.includes("old") || voice.tags.includes("old-like");
    }
    return voice.tags.includes(args.age);
  }).filter(
    (voice) => (args.tags ?? []).every((tag) => voice.tags.includes(tag))
  ).filter((voice) => matchesVoiceCatalogQuery(voice, args.query ?? ""));
  return (args.limit ? voices.slice(0, args.limit) : voices).map((voice) => ({
    capabilities: voice.capabilities,
    ...voice.provider === "elevenlabs" ? { modelGuidance: elevenlabsLanguageGuidance(args.language) } : {},
    description: voice.description,
    languages: voice.languages,
    name: getLocalizedVoiceName(voice, locale),
    provider: voice.provider,
    sampleUrl: getVoiceSample(voice, language).sampleUrl,
    sampleLanguage: getVoiceSample(voice, language).sampleLanguage,
    sampleMediaKey: language === "ja" && voice.samples?.ja ? `voice/${voice.id}/ja` : `voice/${voice.id}`,
    summary: getLocalizedVoiceSummary(voice, locale),
    tags: voice.tags,
    voiceId: voice.id
  }));
}
function matchesVoiceCatalogQuery(voice, query) {
  const normalizedQuery = normalizeVoiceCatalogQuery(query);
  if (!normalizedQuery) return true;
  const names = [voice.id, voice.name, voice.englishName];
  const searchableValues = [
    voice.id,
    voice.name,
    voice.englishName,
    voice.description,
    ...voice.tags,
    ...voice.tags.flatMap((tag) => [
      localizeVoiceTag(tag, "en"),
      localizeVoiceTag(tag, "es"),
      localizeVoiceTag(tag, "zh")
    ])
  ];
  return searchableValues.some(
    (value) => normalizeVoiceCatalogQuery(value).includes(normalizedQuery)
  ) || names.some((name) => {
    const normalizedName = normalizeVoiceCatalogQuery(name);
    return normalizedName.length > 0 && normalizedQuery.includes(normalizedName);
  });
}
function normalizeVoiceCatalogQuery(value) {
  return value.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}
function fallbackTag(tag) {
  return tag.split("-").map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(" ");
}
function summarizeVoiceTags(tags, locale) {
  const primary = tags.find((tag) => PRIMARY_TAGS.has(tag));
  const age = tags.find((tag) => AGE_TAGS.has(tag));
  const descriptors = tags.filter((tag) => tag !== primary && tag !== age).slice(0, 2);
  const parts = [primary, age, descriptors.join(", ")].filter(Boolean).map((tag) => localizeVoiceTag(String(tag), locale));
  return parts.join(" / ");
}
function getVoiceSample(voice, language) {
  const sampleUrl = language ? voice.samples?.[language] : void 0;
  return sampleUrl ? { sampleUrl, sampleLanguage: language } : { sampleUrl: voice.sampleUrl, sampleLanguage: voice.sampleLanguage };
}
function getCustomVoiceAvailability(voice, value) {
  const state = value && typeof value === "object" ? value : void 0;
  const reason = !voice ? "voice_not_found" : voice.status !== "ready" ? "voice_not_ready" : state?.providerAvailable !== true ? "provider_unavailable" : state?.canUseCustomVoiceTts !== true ? "entitlement_required" : null;
  return { available: reason === null, reason };
}
const CUSTOM_VOICE_TTS_FEATURE_KEY = "agent_tool.custom_voice_tts";
function customVoiceTtsUpgradeUrl(options) {
  const desktop = "desktopProtocolScheme" in options;
  const url = desktop ? new URL(`${options.desktopProtocolScheme}://billing`) : new URL(
    options.projectId ? `/editor/${encodeURIComponent(options.projectId)}` : "/projects",
    options.editorBaseUrl
  );
  if (!desktop) url.searchParams.set("pricing", "1");
  url.searchParams.set("pricing_source", `${options.source}_clone_result`);
  url.searchParams.set("pricing_feature", CUSTOM_VOICE_TTS_FEATURE_KEY);
  return url.toString();
}
function customVoiceTtsSubscriptionNotice(upgradeUrl) {
  return {
    structured: {
      alternative: "official_voice",
      status: "requires_subscription",
      tellUser: true,
      upgradeUrl
    },
    text: `Tell the user now, in their language: cloning a voice and its one preview are free, but voiceover in a cloned voice needs a ChatCut subscription. Share this link: [View plans](${upgradeUrl}). Offer to finish the voiceover now with an official ChatCut voice instead. Do not call submit_voice or preview with the cloned voice until the user upgrades.`
  };
}
function filterCustomVoices(voices, query, readyOnly) {
  const normalizedQuery = query?.trim().toLocaleLowerCase();
  return voices.filter((voice) => {
    if (readyOnly && voice.status !== "ready") return false;
    if (!normalizedQuery) return true;
    return [voice.name, voice.previewText ?? "", voice.languageCode ?? ""].join(" ").toLocaleLowerCase().includes(normalizedQuery);
  });
}
function customVoiceEntries(voices, query, readyOnly) {
  return filterCustomVoices(voices, query, readyOnly).map((voice) => ({
    capabilities: { supportedControls: [...CUSTOM_VOICE_SUPPORTED_CONTROLS] },
    customVoiceId: voice.id,
    sourceAssetId: voice.sourceAssetId ?? null,
    sourceProjectId: voice.sourceProjectId ?? null,
    languageCode: voice.languageCode,
    name: voice.name,
    previewAssetId: voice.previewAssetId,
    previewUrl: voice.previewUrl,
    status: voice.status,
    failureCode: voice.failureCode ?? null,
    summary: voice.previewText,
    type: "custom"
  }));
}
function officialVoiceEntries(query) {
  return queryOfficialVoiceCatalog(query).map((voice) => ({
    ...voice,
    // Agents render outside the editor origin too. Return a complete, published
    // URL so they never need to invent an origin for a relative catalog path.
    sampleUrl: `${DEFAULT_WIDGET_MEDIA_BASE_URL}${voice.sampleUrl}`,
    previewUrl: `${DEFAULT_WIDGET_MEDIA_BASE_URL}${voice.sampleUrl}`,
    type: "official"
  }));
}
async function addVoiceReferences(voices, deps, customState) {
  const references = deps.createVoiceReferences && voices.length ? await deps.createVoiceReferences({
    voices: voices.map((voice) => ({
      provider: voice.type === "custom" ? "fish-audio" : voice.provider,
      voiceId: voice.type === "custom" ? voice.customVoiceId : voice.voiceId
    }))
  }) : void 0;
  if (references && references.length !== voices.length) {
    throw new ToolError(
      "Voice reference resolution returned an incomplete catalog."
    );
  }
  return voices.map((voice, index) => {
    const available = voice.type !== "custom" || getCustomVoiceAvailability(voice, customState).available;
    const supportedUses = available ? ["tts"] : [];
    if (available && references?.[index]) supportedUses.push("avatar-video");
    return {
      ...voice,
      available,
      supportedUses,
      ...references?.[index] ?? {}
    };
  });
}
function rethrowGenerationErrorAsToolError(error) {
  const body = asGenerationErrorBody(error);
  if (body) {
    const billingUrl = error && typeof error === "object" && "billingUrl" in error ? error.billingUrl : void 0;
    const details = {
      ...body.details,
      ...error instanceof BackendJsonError ? { path: error.path, status: error.status } : {},
      ...typeof billingUrl === "string" ? { billingUrl } : {}
    };
    throw new ToolError(formatGenerationErrorForAgent({ ...body, details }), {
      cause: error,
      code: body.code,
      details
    });
  }
  throw error;
}
function toGenerationToolError(error) {
  const body = error instanceof BackendJsonError ? asGenerationErrorBody(error.payload) : null;
  return body ? new ToolError(formatGenerationErrorForAgent(body), {
    cause: error,
    code: body.code,
    details: body.details
  }) : error;
}
function summarizeBrand(style) {
  const { colors = [], fonts = [], logos = [], styleGuide } = style.designSpec;
  const parts = [`Brand "${style.name}"`];
  if (logos.length)
    parts.push(`logos: ${logos.map((logo) => logo.role || "logo").join(", ")}`);
  if (colors.length)
    parts.push(
      `colors: ${colors.slice(0, 6).map((color) => `${color.role ? `${color.role} ` : ""}${color.value}`).join(", ")}`
    );
  if (fonts.length)
    parts.push(
      `fonts: ${fonts.slice(0, 4).map((font) => `${font.role ? `${font.role} ` : ""}${font.family}`).join(", ")}`
    );
  if (styleGuide?.trim()) parts.push("has written guidance");
  parts.push(`designStyleId ${style.id}`);
  return parts.join("; ");
}
function formatAssetsIndex(assets) {
  const lines = [
    ...assets.designStyles.map((style) => `- ${summarizeBrand(style)}`),
    ...assets.products.map(
      (product) => `- ${summarizeProduct({ content: product, name: product.name })}; productId ${product.id}`
    ),
    ...assets.characters.map((character) => {
      const ready = character.presenter?.status === "ready" && !character.presenter.outdated;
      return `- ${summarizeCharacter({ content: character, name: character.name })}${ready ? "; ready to present" : ""}; characterId ${character.id}`;
    })
  ];
  return [
    "<assets>",
    "The user's brands, products and characters saved in My Assets (我的资产) for any project. Use them when the user refers to their logo, brand colors, fonts, a product they sell or a person they cast; read one in full with manage_design_style (a brand is a saved Design Style), manage_product or manage_character get.",
    ...lines.length ? lines : ["Nothing is saved yet."],
    "</assets>"
  ].join("\n");
}
function characterSlotsFullGuidance(details) {
  const used = details?.activeAvatarCount;
  const limit = details?.avatarSlotLimit;
  const usage = typeof used === "number" && Number.isFinite(used) && typeof limit === "number" && Number.isFinite(limit) ? `Presenter slots are full: ${used} of ${limit} on the account's current plan are in use.` : "Presenter slots on the account's current plan are full.";
  return `${usage} Every character with a look for presenting to camera holds one slot, including looks still being built. The limit comes from the subscription plan; buying credits does not change it. These counts describe the currently recognized plan, not what a payment purchased or whether an upgrade has finished. Use read_billing to check the current membership before explaining a payment; do not infer its type or fulfillment from an unchanged limit. Ways forward: use a character whose look is ready or still being built (it can present once built); free a slot by deleting a character the user confirms they no longer need (manage_character delete), then retry; or move to a plan with more slots. Retry creation only after a slot is freed or the slot limit increases. Explain this in the user's conversation language.`;
}
const VOICE_CLONE_AUDIO_MIME_BY_EXTENSION = {
  ".aac": "audio/aac",
  ".flac": "audio/flac",
  ".m4a": "audio/mp4",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".webm": "audio/webm"
};
async function importCustomVoicePreview(projectId, voice, host) {
  if (!voice.previewUrl) return null;
  const url = new URL(voice.previewUrl);
  const extension = url.pathname.match(/\.[a-z0-9]+$/i)?.[0].toLowerCase();
  const mimeType = extension ? VOICE_CLONE_AUDIO_MIME_BY_EXTENSION[extension] : void 0;
  if (!mimeType)
    throw new Error("Voice preview has no supported audio format.");
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`${projectId}:${url.origin}${url.pathname}`)
  );
  const hex = Array.from(
    new Uint8Array(hash),
    (byte) => byte.toString(16).padStart(2, "0")
  ).join("");
  const id = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
  const filename = `voice-preview-${voice.id.slice(0, 8)}${extension}`;
  const source = await host.ensureLocalSource({
    assetId: id,
    filename,
    projectAssetType: "audio",
    projectId,
    remoteUrl: voice.previewUrl
  });
  if (!source.ok) throw new Error(source.message);
  const media = await host.probe(source.locator.localPath);
  if (!media.ok) throw new Error(media.error);
  if (!media.audio || !Number.isFinite(media.durationInSeconds) || media.durationInSeconds <= 0)
    throw new Error(
      "Voice preview has no readable audio with a known duration."
    );
  await host.insert({
    durationInSeconds: convertNumberToSeconds(media.durationInSeconds),
    filename,
    id,
    mimeType,
    path: source.locator.localPath,
    sizeBytes: source.materialization?.totalBytes ?? void 0,
    type: "audio"
  });
  return id;
}
async function submitDesktopGeneration(input, dependencies) {
  const {
    folder: _folder,
    projectId: workspaceId,
    recoverExistingPending: _recoverExistingPending,
    submission,
    ...generationInput
  } = input;
  const outputAssetId = input.idempotencyKey ?? crypto.randomUUID();
  dependencies.signal?.throwIfAborted();
  await dependencies.insertPending(outputAssetId);
  const saveSubmission = dependencies.saveSubmission;
  const saving = submission && saveSubmission ? (async () => {
    try {
      await saveSubmission(outputAssetId, submission);
    } catch (error) {
      console.warn(
        `Could not keep the generation record for ${outputAssetId}:`,
        error
      );
    }
  })() : void 0;
  let dispatched = false;
  try {
    dependencies.signal?.throwIfAborted();
    dispatched = true;
    const result = await dependencies.submit({
      ...generationInput,
      idempotencyKey: outputAssetId,
      outputAssetId,
      outputTarget: "detached",
      workspaceId
    });
    if (result.jobId !== outputAssetId) {
      throw new GenerationIdentityError(
        `Detached generation returned job ${result.jobId} for pending Asset ${outputAssetId}.`
      );
    }
    await saving;
    return result;
  } catch (error) {
    if (!dispatched || isDefiniteGenerationSubmitFailure(error)) {
      const message = error instanceof Error ? error.message : String(error);
      try {
        await dependencies.markFailed(outputAssetId, message);
      } catch (statusError) {
        throw new Error(
          `${message}; failed to persist generation failure: ${statusError instanceof Error ? statusError.message : String(statusError)}`,
          { cause: error }
        );
      }
      throw error;
    }
    throw new PendingGenerationSubmitError(outputAssetId, error);
  }
}
class GenerationIdentityError extends Error {
}
class PendingGenerationSubmitError extends Error {
  constructor(outputAssetId, cause) {
    super(cause instanceof Error ? cause.message : String(cause), { cause });
    this.outputAssetId = outputAssetId;
  }
}
const PRE_SUBMIT_UNAVAILABLE_CODES = /* @__PURE__ */ new Set([
  "GENERATION_REFERENCE_UPLOAD_FAILED",
  "VIDEO_TRANSLATION_REVIEW_WORKFLOW_UNVERIFIED",
  "VIDEO_TRANSLATION_PRICING_NOT_CONFIGURED",
  "LIPSYNC_PRICING_NOT_CONFIGURED"
]);
function isDefiniteGenerationSubmitFailure(error) {
  if (error instanceof GenerationIdentityError) return true;
  const status = error && typeof error === "object" && "status" in error ? error.status : void 0;
  if (status === 503 && error && typeof error === "object") {
    const payload = "payload" in error ? error.payload : void 0;
    const code = "code" in error && typeof error.code === "string" ? error.code : payload && typeof payload === "object" && "code" in payload ? payload.code : void 0;
    if (typeof code === "string" && PRE_SUBMIT_UNAVAILABLE_CODES.has(code))
      return true;
  }
  return typeof status === "number" && status >= 400 && status < 500 && status !== 408;
}
async function submitProjectGeneration(input, host) {
  let preserveExisting = false;
  let folder = void 0;
  const insert = (body) => input.folder === void 0 ? host.insertAsset(body) : host.insertAsset(body, { folder: input.folder });
  const result = await submitDesktopGeneration(
    { ...input, sessionId: input.sessionId ?? host.sessionId },
    {
      signal: host.signal,
      ...host.saveSubmission ? { saveSubmission: host.saveSubmission } : {},
      insertPending: async (outputAssetId) => {
        const result2 = await insert(
          pendingGenerationAsset(input, outputAssetId)
        );
        if (input.folder !== void 0)
          folder = readMediaFolderReceipt(
            result2?.structuredContent
          );
        if (returnsLastFrame(input)) {
          await insert(pendingLastFrameAsset(input, outputAssetId)).catch(
            () => void 0
          );
        }
        if (input.type === "lipsync" || input.type === "voice" || input.recoverExistingPending || input.params.desktopRemake)
          preserveExisting = result2?.structuredContent?.inserted === false;
        return result2;
      },
      markFailed: async (assetId, message) => {
        if (preserveExisting) return;
        await host.setAssetStatus(
          assetId,
          "failed",
          assetFailure(message).error
        );
        if (returnsLastFrame(input)) {
          await host.setAssetStatus(
            deriveSeedanceLastFrameAssetId(assetId),
            "failed",
            assetFailure(message).error
          ).catch(() => void 0);
        }
      },
      submit: (body) => postBackendJson(
        host.backend,
        body.type === "effect" || body.type === "transition" ? "/generation/desktop/submit" : "/generation/submit",
        body,
        { signal: host.signal }
      )
    }
  );
  return folder ? { ...result, ...folder } : result;
}
function returnsLastFrame(input) {
  return input.type === "video" && input.params.returnLastFrame === true;
}
function pendingLastFrameAsset(input, videoAssetId) {
  const name = `${input.name?.trim() || "Generated clip"} (last frame)`;
  return {
    filename: `${safeGeneratedFilename(name)}.jpg`,
    height: 1,
    id: deriveSeedanceLastFrameAssetId(videoAssetId),
    mimeType: "image/jpeg",
    name,
    origin: "generated",
    sizeBytes: 0,
    status: "pending",
    type: "image",
    width: 1
  };
}
function pendingGenerationAsset(input, assetId) {
  const name = input.name?.trim() || "Generating";
  const common = {
    id: assetId,
    name,
    origin: "generated",
    status: "pending"
  };
  if (input.type === "image") {
    const { assetType, extension, mimeType } = IMAGE_OUTPUT_ASSETS[getImageOutputFormat(input.params)];
    return {
      ...common,
      filename: `${safeGeneratedFilename(name)}.${extension}`,
      height: 1,
      mimeType,
      sizeBytes: 0,
      type: assetType,
      width: 1
    };
  }
  if (input.type === "video" || input.type === "video-translation" || input.type === "lipsync") {
    return {
      ...common,
      durationInSeconds: 0,
      filename: `${safeGeneratedFilename(name)}.mp4`,
      fps: 30,
      hasAudio: false,
      height: 1,
      mimeType: "video/mp4",
      sizeBytes: 0,
      type: "video",
      width: 1
    };
  }
  if (input.type === "music" || input.type === "sound" || input.type === "voice") {
    return {
      ...common,
      durationInSeconds: 0,
      filename: `${safeGeneratedFilename(name)}.mp3`,
      mimeType: "audio/mpeg",
      sizeBytes: 0,
      type: "audio"
    };
  }
  if (input.type === "motion-graphic") {
    return {
      ...common,
      code: "",
      description: "",
      durationInSeconds: positiveNumber(input.params.durationInSeconds) ?? 5,
      height: positiveNumber(input.params.canvasSize, "height") ?? 1080,
      path: `assets/motion-graphic/${assetId}/index.jsx`,
      properties: null,
      type: "motion-graphic",
      width: positiveNumber(input.params.canvasSize, "width") ?? 1920
    };
  }
  if (input.type === "effect") {
    return {
      ...common,
      code: null,
      description: "",
      path: `assets/pixel-effect/${assetId}/index.ts`,
      properties: null,
      type: "effect"
    };
  }
  if (input.type === "transition") {
    return {
      ...common,
      code: null,
      description: "",
      path: `assets/pixel-transition/${assetId}/index.ts`,
      properties: null,
      type: "transition"
    };
  }
  throw new Error(`Unsupported Desktop generation Asset type: ${input.type}`);
}
function safeGeneratedFilename(value) {
  return value.replace(/[^a-zA-Z0-9._ -]+/g, "_").slice(0, 100) || "asset";
}
function positiveNumber(value, key) {
  const candidate = key && value && typeof value === "object" && !Array.isArray(value) ? Reflect.get(value, key) : value;
  return typeof candidate === "number" && Number.isFinite(candidate) && candidate > 0 ? candidate : void 0;
}
const EXTENSION = { audio: "mp3", image: "png", video: "mp4" };
const MIME_TYPE = {
  audio: "audio/mpeg",
  image: "image/png",
  video: "video/mp4"
};
function planTimelineInput(project, value, type, field) {
  const reference = parseTimelineMediaInput(value, type, field);
  const matches2 = Object.keys(project.timelines).filter(
    (id) => matchesIdReference(id, reference.timelineId)
  );
  if (matches2.length !== 1)
    throw new ToolError(
      matches2.length === 0 ? `${field}: timeline ${reference.timelineId} does not exist in this project.` : `${field}: timeline prefix ${reference.timelineId} matches ${matches2.length} timelines; pass more of its id.`,
      {
        code: "INVALID_TIMELINE_REFERENCE",
        hint: "Read timeline ids with preview_timeline or manage_timelines."
      }
    );
  const timelineId = matches2[0];
  const timeline = project.timelines[timelineId];
  const fps = project.frameRate;
  const durationFrames = memoryTimelineDurationFrames(timeline, fps);
  const label = timeline.name?.trim() || `Timeline ${toPrefixId(timelineId)}`;
  const outOfRange = (detail) => new ToolError(
    `${field}: ${detail} Timeline "${label}" has ${durationFrames} frames (0-${Math.max(0, durationFrames - 1)}) at ${fps} fps.`,
    {
      code: "TIMELINE_RANGE_OUT_OF_BOUNDS",
      hint: "Choose frames inside the timeline; preview_timeline shows its duration and frames."
    }
  );
  if (durationFrames <= 0) throw outOfRange("the timeline is empty.");
  const width = timeline.compositionWidth;
  const height = timeline.compositionHeight;
  if (reference.kind === "frame") {
    if (reference.frame >= durationFrames)
      throw outOfRange(`frame ${reference.frame} is past the timeline end.`);
    return {
      export: { format: "image", frame: reference.frame, timelineId },
      facts: {
        height,
        mimeType: MIME_TYPE.image,
        name: `${label} f${reference.frame}`,
        type: "image",
        width
      },
      filename: `${fileStem(label)}-f${reference.frame}.${EXTENSION.image}`,
      reference: `timeline://${timelineId}?frame=${reference.frame}`
    };
  }
  const startFrame = reference.startFrame ?? 0;
  const endFrameExclusive = reference.endFrameExclusive ?? durationFrames;
  if (startFrame >= durationFrames)
    throw outOfRange(`startFrame ${startFrame} is past the timeline end.`);
  if (endFrameExclusive > durationFrames)
    throw outOfRange(
      `endFrameExclusive ${endFrameExclusive} is past the timeline end ${durationFrames}.`
    );
  if (endFrameExclusive <= startFrame)
    throw outOfRange("endFrameExclusive must be after startFrame.");
  const durationSeconds = (endFrameExclusive - startFrame) / fps;
  const range = `f${startFrame}-${endFrameExclusive}`;
  const canonical = `timeline://${timelineId}?startFrame=${startFrame}&endFrameExclusive=${endFrameExclusive}`;
  const common = {
    durationSeconds,
    name: `${label} ${range}`
  };
  if (type === "audio")
    return {
      export: {
        codec: "mp3",
        endFrameExclusive,
        format: "audio",
        startFrame,
        timelineId
      },
      facts: { ...common, mimeType: MIME_TYPE.audio, type: "audio" },
      filename: `${fileStem(label)}-${range}.${EXTENSION.audio}`,
      reference: canonical
    };
  const outputFps = timelineInputFrameRate(fps);
  const scale = getScale(TIMELINE_INPUT_VIDEO_RESOLUTION, width, height);
  return {
    export: {
      codec: "h264",
      endFrameExclusive,
      format: "video",
      fps: outputFps,
      resolution: TIMELINE_INPUT_VIDEO_RESOLUTION,
      startFrame,
      timelineId,
      videoBitrateMode: "recommended",
      videoProfile: "sdr_h264"
    },
    facts: {
      ...common,
      fps: outputFps,
      height: evenPixels(height * scale),
      mimeType: MIME_TYPE.video,
      type: "video",
      width: evenPixels(width * scale)
    },
    filename: `${fileStem(label)}-${range}.${EXTENSION.video}`,
    reference: canonical
  };
}
function createTimelineInputs(host, options) {
  const { projectId, signal } = options;
  const rendered = /* @__PURE__ */ new Map();
  const readProject = async () => await host.requestProject(
    "read_project_snapshot",
    {},
    projectId,
    signal
  );
  return {
    async describe(value, type, field) {
      const plan = planTimelineInput(await readProject(), value, type, field);
      return { ...plan.facts, id: plan.reference };
    },
    async materialize(value, type, field) {
      const project = await readProject();
      const planned = planTimelineInput(project, value, type, field);
      const sourceKey = await timelineInputSourceKey(project);
      signal?.throwIfAborted();
      const fingerprint = createHash("sha256").update(`timeline-input-v2|${type}|${planned.reference}|${sourceKey}`).digest("hex").slice(0, 12);
      const plan = {
        ...planned,
        filename: planned.filename.replace(
          /(\.[a-z0-9]+)$/u,
          `-${fingerprint}$1`
        )
      };
      const saved = Object.values(project.assets).find(
        (asset) => isTimelineInputAsset(asset) && asset.type === type && asset.filename === plan.filename && !asset.status
      );
      const savedPath = saved && "path" in saved && host.getLocalAssetPath(saved.id, projectId, saved.path);
      if (saved && savedPath && existsSync(savedPath))
        return { assetId: saved.id, reference: plan.reference };
      let pending = rendered.get(fingerprint);
      if (pending) {
        const result = await pending;
        const registered = (await readProject()).assets[result.assetId];
        const localPath = registered && "path" in registered && host.getLocalAssetPath(registered.id, projectId, registered.path);
        if (registered && registered.type === type && isTimelineInputAsset(registered) && registered.filename === plan.filename && !registered.status && localPath && existsSync(localPath))
          return result;
        if (rendered.get(fingerprint) === pending) rendered.delete(fingerprint);
        pending = rendered.get(fingerprint);
      }
      if (!pending) {
        pending = renderTimelineInput(
          host,
          plan,
          randomUUID(),
          projectId,
          sourceKey,
          signal
        );
        rendered.set(fingerprint, pending);
        pending.catch(() => rendered.delete(fingerprint));
      }
      return pending;
    }
  };
}
async function renderTimelineInput(host, plan, assetId, projectId, sourceKey, signal) {
  const type = plan.facts.type;
  const scratch = await mkdtemp(join(tmpdir(), "chatcut-timeline-input-"));
  try {
    const { outputPath } = await host.exportTimeline({
      assetId,
      sourceKey,
      projectId,
      request: { ...plan.export, outputPath: join(scratch, plan.filename) },
      signal
    });
    signal?.throwIfAborted();
    const probe = await host.probeLocalMediaPath(outputPath, signal);
    if (!probe.ok || (type === "audio" ? !probe.audio : !probe.video) || type !== "image" && !(probe.durationInSeconds > 0))
      throw new Error(
        `The ${type} rendered for ${plan.reference} cannot be read${probe.ok ? "" : `: ${probe.error}`}.`
      );
    const persisted = await host.persistGeneratedAsset({
      assetId,
      assetType: type,
      filename: plan.filename,
      generate: (path) => copyFile(outputPath, path),
      projectId
    });
    if (!persisted.ok) throw new Error(persisted.message);
    const localPath = persisted.locator.localPath;
    const contentSha256 = await computeLocalFileContentSha256(localPath);
    if (!contentSha256)
      throw new Error(`Could not hash the render for ${plan.reference}.`);
    const { size } = await stat(localPath);
    signal?.throwIfAborted();
    await host.requestProject(
      "insert_asset",
      {
        body: {
          contentSha256,
          filename: plan.filename,
          hidden: true,
          id: assetId,
          mimeType: plan.facts.mimeType,
          name: plan.facts.name,
          needSpeechTranscribe: false,
          origin: "derived",
          path: localPath,
          size: Math.max(1, Math.ceil(size / 1024)),
          sizeBytes: size,
          type,
          ...type === "image" ? { height: probe.video.height, width: probe.video.width } : {},
          ...type === "video" ? {
            durationInSeconds: probe.durationInSeconds,
            fps: probe.video.fps ?? plan.facts.fps,
            hasAudio: probe.audio !== null,
            height: probe.video.height,
            width: probe.video.width
          } : {},
          ...type === "audio" ? { durationInSeconds: probe.durationInSeconds } : {}
        },
        // A generation reference is not footage to edit: transcribing it would
        // spend a job and surface its status to the user.
        skipTranscription: true
      },
      projectId,
      signal
    );
    return { assetId, reference: plan.reference };
  } finally {
    await rm(scratch, { force: true, recursive: true });
  }
}
function isTimelineInputAsset(asset) {
  return asset.hidden === true && asset.origin === "derived" && "filename" in asset;
}
function evenPixels(value) {
  return Math.max(2, Math.round(value / 2) * 2);
}
function fileStem(label) {
  return label.normalize("NFKC").replace(/[^\p{L}\p{N}_-]+/gu, "-").replace(/^-+|-+$/gu, "").slice(0, 48) || "timeline";
}
function readFinishedExport(report, taskId) {
  const entries = report && typeof report === "object" && "entries" in report ? report.entries : void 0;
  const entry = Array.isArray(entries) ? entries.find(
    (candidate) => candidate && typeof candidate === "object" && candidate.id === taskId
  ) : void 0;
  if (entry?.status === "done" && typeof entry.outputPath === "string")
    return { outputPath: entry.outputPath };
  throw new Error(
    typeof entry?.statusMessage === "string" ? `Timeline render ${taskId} did not finish: ${entry.statusMessage}` : `Timeline render ${taskId} did not report a finished file.`
  );
}
const duration = number().int().min(VIDEO_REMAKE_MIN_SECONDS).max(VIDEO_REMAKE_MAX_SECONDS);
const audio = { preserveAudio: boolean(), audioKey: string().optional() };
const desktopRemakeOutputSchema = discriminatedUnion("version", [
  object$1({ version: literal(1), ...audio }),
  object$1({ version: literal(2), ...audio, durationSeconds: duration })
]);
const videoRemakeReceiptSchema = object$1({
  model: _enum(VIDEO_REMAKE_MODELS),
  mode: _enum(VIDEO_REMAKE_MODES).optional(),
  resolution: _enum(VIDEO_REMAKE_RESOLUTIONS).optional(),
  startSeconds: number().finite().nonnegative().optional(),
  durationSeconds: duration.optional(),
  prompt: string().min(1),
  referenceImageOrder: array(number().int().min(1).max(VIDEO_REMAKE_MAX_IMAGES)).min(1).max(VIDEO_REMAKE_MAX_IMAGES).optional(),
  estimatedCredits: number().finite().nonnegative().nullable()
});
function publicVideoRemakeReceipt(receipt) {
  const { model: _model, ...value } = receipt;
  return value;
}
function readVideoRemakeReceipt(params) {
  const result = videoRemakeReceiptSchema.safeParse(params?.remakeReceipt);
  if (result.success) return result.data;
  if (desktopRemakeOutputSchema.safeParse(params?.desktopRemake).success && typeof params?.prompt === "string" && params.prompt.length > 0)
    return {
      model: VIDEO_REMAKE_DEFAULT_MODEL,
      prompt: params.prompt,
      estimatedCredits: null
    };
  return void 0;
}
const REVIEW_BLOCK = /SensitiveContentDetected(?!\.SevereViolation)/;
function isRemakeReviewBlock(params, error) {
  const providerCode = error.details?.providerCode;
  if (readVideoRemakeReceipt(params)?.model !== VIDEO_REMAKE_DEFAULT_MODEL || typeof providerCode !== "string" || !REVIEW_BLOCK.test(providerCode))
    return false;
  return true;
}
const SUBMISSIONS_DIRECTORY = "generations";
const ASSET_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9-]{0,127}$/;
const JOB_CACHE_LIMIT = 500;
const JOB_READ_TIMEOUT_MS = 8e3;
const jobReads = /* @__PURE__ */ new Map();
async function saveGenerationSubmission(projectPath, assetId, submission, options = {}) {
  const value = parseGenerationSubmission(submission);
  if (!value) throw new Error("Invalid generation submission record.");
  const directory = join(projectPath, SUBMISSIONS_DIRECTORY);
  const target = submissionPath(projectPath, assetId);
  await mkdir(directory, { recursive: true });
  const temporary = `${target}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, JSON.stringify(value), {
      encoding: "utf8",
      flag: "wx"
    });
    if (options.preserveExisting) {
      await link(temporary, target).catch((error) => {
        if (error.code !== "EEXIST") throw error;
      });
    } else await rename(temporary, target);
  } finally {
    await rm(temporary, { force: true });
  }
}
async function readGenerationSubmission(projectPath, assetId) {
  if (!ASSET_ID_PATTERN.test(assetId)) return null;
  let text2;
  try {
    text2 = await readFile(submissionPath(projectPath, assetId), "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
  try {
    return parseGenerationSubmission(JSON.parse(text2));
  } catch {
    return null;
  }
}
async function readGenerationRecord(input) {
  const { assetId, projectPath } = input;
  const submission = projectPath ? await readGenerationSubmission(projectPath, assetId) : null;
  if (submission) {
    if (!submission.draftAssetId || submission.prompt)
      return {
        status: "ready",
        record: describeGenerationSubmission(submission)
      };
    const draft = projectPath ? await readGenerationSubmission(projectPath, submission.draftAssetId) : null;
    if (draft)
      return {
        status: "ready",
        record: describeGenerationSubmission(submission, draft)
      };
    const stored2 = await readStoredJob(assetId, input.backend, input.signal);
    if (stored2.status === "unavailable") return stored2;
    const prompt = stored2.status === "job" && typeof stored2.job.params?.prompt === "string" ? stored2.job.params.prompt : "";
    return {
      status: "ready",
      record: describeGenerationSubmission(submission, { inputs: [], prompt })
    };
  }
  const stored = await readStoredJob(assetId, input.backend, input.signal);
  return stored.status === "job" ? describeGenerationJob(stored.job) : stored;
}
async function readStoredJob(assetId, readBackend, signal) {
  const backend = await readBackend();
  if (!backend)
    return { error: "Sign in to read this generation.", status: "unavailable" };
  const key = [backend.backendUrl, backend.userId ?? "", assetId].join("\0");
  const cached = jobReads.get(key);
  if (cached) return cached;
  let read;
  try {
    const timeout = AbortSignal.timeout(JOB_READ_TIMEOUT_MS);
    const job = await getBackendJson(
      backend,
      `/generation/${encodeURIComponent(assetId)}`,
      { signal: signal ? AbortSignal.any([signal, timeout]) : timeout }
    );
    read = {
      job: { model: job.model, params: job.params, type: job.type },
      status: "job"
    };
  } catch (error) {
    signal?.throwIfAborted();
    if (error instanceof BackendJsonError && error.status === 404)
      read = { status: "none" };
    else
      return {
        error: error instanceof Error ? error.message : String(error),
        status: "unavailable"
      };
  }
  jobReads.set(key, read);
  while (jobReads.size > JOB_CACHE_LIMIT)
    jobReads.delete(jobReads.keys().next().value);
  return read;
}
function submissionPath(projectPath, assetId) {
  if (!ASSET_ID_PATTERN.test(assetId))
    throw new Error(`Invalid generated asset ID: ${assetId}`);
  return join(projectPath, SUBMISSIONS_DIRECTORY, `${assetId}.json`);
}
const SOURCE_EXTENSIONS = /* @__PURE__ */ new Set([
  ".html",
  ".js",
  ".jsx",
  ".ts",
  ".tsx",
  ".mjs",
  ".cjs",
  ".css",
  ".json",
  ".svg"
]);
const MAX_FILES = 64;
const MAX_BYTES = 1024 * 1024;
async function readMotionGraphicSourceFiles(entryPath) {
  const entry = await realpath(entryPath);
  const root = path__default.dirname(entry);
  const files = [];
  let bytes = 0;
  let entries = 0;
  async function visit(directory, depth = 0) {
    if (depth > 8)
      throw new Error("MG reference source exceeds 8 directory levels.");
    for (const name of (await readdir(directory)).sort()) {
      if (name.startsWith(".") || name === "node_modules") continue;
      if (++entries > 256)
        throw new Error("MG reference source exceeds 256 directory entries.");
      const file = path__default.join(directory, name);
      const stat2 = await lstat(file);
      if (stat2.isSymbolicLink())
        throw new Error(
          `MG reference contains a symlink: ${path__default.relative(root, file)}`
        );
      if (stat2.isDirectory()) {
        await visit(file, depth + 1);
        continue;
      }
      if (!stat2.isFile() || !SOURCE_EXTENSIONS.has(path__default.extname(name).toLowerCase()))
        continue;
      bytes += stat2.size;
      if (files.length >= MAX_FILES || bytes > MAX_BYTES)
        throw new Error(
          "MG reference source exceeds 64 files or 1 MiB; select a smaller source package."
        );
      const source = await readFile(file, "utf8");
      files.push({
        path: path__default.relative(root, file).split(path__default.sep).join("/"),
        source
      });
    }
  }
  await visit(root);
  return { entry: path__default.basename(entry), files };
}
const AVATAR_UPLOADED_FILE_SCHEMA = object$1({
  assetId: uuid(),
  fileKey: string().min(1).max(2048),
  filename: string().min(1).max(255),
  mimeType: string().min(1).max(100)
});
object$1({
  originRuntimeSource: string().min(1).max(200).optional(),
  paywallSource: _enum(["agent", "editor", "external_mcp"]).optional(),
  audioAssets: array(
    AVATAR_UPLOADED_FILE_SCHEMA.extend({
      durationInSeconds: number().positive().max(600)
    })
  ).max(50).optional(),
  sessionId: string().min(1).max(200).optional(),
  sourceImage: AVATAR_UPLOADED_FILE_SCHEMA.optional(),
  workspaceId: uuid()
});
function detachedAvatarTaskId(workspaceId, idempotencyKey) {
  const bytes = createHash("sha256").update(`desktop-avatar-task\0${workspaceId}\0${idempotencyKey}`).digest().subarray(0, 16);
  bytes[6] = bytes[6] & 15 | 80;
  bytes[8] = bytes[8] & 63 | 128;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
const MAX_FISH_AUDIO_REGISTRATION_BYTES = 25 * 1024 * 1024;
const FISH_AUDIO_CUSTOM_VOICE_MODEL = "drama-3";
const IMAGE_TYPES = {
  gif: { extension: ".gif", mimeType: "image/gif", type: "gif" },
  jpeg: { extension: ".jpg", mimeType: "image/jpeg", type: "jpeg" },
  png: { extension: ".png", mimeType: "image/png", type: "png" },
  webp: { extension: ".webp", mimeType: "image/webp", type: "webp" }
};
function matches(bytes, pattern, offset = 0) {
  return pattern.every((byte, index) => bytes[offset + index] === byte);
}
function detectImageTypeFromBytes(bytes) {
  if (matches(bytes, [137, 80, 78, 71])) return IMAGE_TYPES.png;
  if (matches(bytes, [255, 216])) return IMAGE_TYPES.jpeg;
  if (matches(bytes, [71, 73, 70, 56])) return IMAGE_TYPES.gif;
  if (matches(bytes, [82, 73, 70, 70]) && matches(bytes, [87, 69, 66, 80], 8)) {
    return IMAGE_TYPES.webp;
  }
  return null;
}
function assetMimeTypeFromBytes(asset, bytes) {
  if (asset.type !== "image") return null;
  return detectImageTypeFromBytes(bytes)?.mimeType ?? null;
}
async function assetFileMimeType(asset, localPath) {
  if (asset.type === "image") {
    const file = await open(localPath, "r");
    try {
      const header = new Uint8Array(16);
      const { bytesRead } = await file.read(header, 0, header.length, 0);
      const detected = assetMimeTypeFromBytes(
        asset,
        header.subarray(0, bytesRead)
      );
      if (detected) return detected;
    } finally {
      await file.close();
    }
  }
  return declaredAssetMimeType(asset);
}
function declaredAssetMimeType(asset) {
  const { row } = asset;
  if (row.mimeType && row.mimeType !== "image/*") return row.mimeType;
  for (const name of [row.filename, row.path, row.name]) {
    const type = name ? getContentTypeForSupportedMediaFilename(name) : null;
    if (type) return type;
  }
  return fallbackAssetMimeType(asset.type);
}
function fallbackAssetMimeType(type) {
  if (type === "audio") return "audio/mpeg";
  if (type === "gif") return "image/gif";
  if (type === "svg") return "image/svg+xml";
  if (type === "video") return "video/mp4";
  return "image/png";
}
function advanceGenerationStep(steps, id, at = Date.now()) {
  if (steps.at(-1)?.id === id) return;
  const previous = steps.at(-1);
  if (previous && previous.completedAt === void 0) previous.completedAt = at;
  steps.push({ id, startedAt: at });
}
const DESKTOP_GENERATION_RESUME_CHANNEL = "chatcut:generation:resume";
const recordSchema = object$1({
  version: literal(1),
  backendUrl: string(),
  userId: string().nullable(),
  projectId: string().uuid(),
  sessionId: string(),
  runtimeSource: _enum(CHATCUT_RUNTIME_SOURCES).optional(),
  requestHash: string(),
  input: object$1({
    requestId: string().uuid(),
    mode: _enum(VIDEO_REMAKE_MODES),
    source: object$1({
      id: string(),
      name: string(),
      path: string(),
      identity: string(),
      startSeconds: number().nonnegative(),
      durationSeconds: number().positive(),
      hasAudio: boolean()
    }),
    images: array(
      object$1({ id: string(), name: string(), url: string() })
    ),
    plan: unknown(),
    lipSync: boolean().optional(),
    resolution: _enum(VIDEO_REMAKE_RESOLUTIONS),
    model: _enum(VIDEO_REMAKE_MODELS).optional(),
    name: string()
  }).transform((input) => ({
    ...input,
    plan: validateGenjutsuPlan(
      input.plan,
      input.mode === "motion-transfer" ? "recast" : "edit",
      input.images.length,
      videoRemakeFrameCount(input.source.durationSeconds, input.mode) / VIDEO_REMAKE_FPS
    )
  })),
  receipt: videoRemakeReceiptSchema,
  status: _enum([
    "queued",
    "preparing",
    "submitting",
    "submitted",
    "failed",
    "uncertain"
  ]),
  params: record(string(), unknown()).optional(),
  // Absent on historical requests: upgrading must not authorize a paid retry.
  automaticReviewFallback: literal(true).optional(),
  fallbackId: string().uuid().optional(),
  outputAssetId: string().uuid().optional(),
  maxCredits: number().finite().nonnegative().optional(),
  steps: array(
    object$1({
      id: _enum(["prepare", "motion", "upload", "generate", "import"]),
      startedAt: number(),
      completedAt: number().optional()
    })
  ).default([]),
  error: string().optional(),
  errorBody: object$1({
    code: string(),
    message: string(),
    field: string().optional(),
    details: record(string(), unknown()).optional()
  }).optional()
});
class InvalidRemakePreparationRecordError extends Error {
}
class RemakeOutputUnavailableError extends Error {
  code = "REMAKE_OUTPUT_UNAVAILABLE";
  constructor() {
    super(
      "Automatic remake recovery stopped because its pending output is no longer available."
    );
  }
}
class RemakePreparationJobs {
  constructor(host) {
    this.host = host;
  }
  active = /* @__PURE__ */ new Map();
  submissions = /* @__PURE__ */ new Map();
  queue = [];
  running = 0;
  submit(context, input, estimatedCredits, recovery) {
    const key = this.file(context.projectId, input.requestId);
    const existing = this.submissions.get(key);
    if (existing)
      return existing.then(
        () => this.submit(context, input, estimatedCredits, recovery)
      );
    const pending = this.accept(context, input, estimatedCredits, recovery);
    this.submissions.set(key, pending);
    return pending.finally(() => this.submissions.delete(key));
  }
  async read(context, id) {
    if (!string().uuid().safeParse(id).success) return null;
    if (!this.host.getProjectPath(context.projectId)) return null;
    const record2 = await this.load(context, id);
    if (!record2) return null;
    if (this.host.readGeneration && (record2.status === "submitted" || record2.status === "uncertain") && (record2.automaticReviewFallback || record2.outputAssetId || record2.status === "uncertain")) {
      let job;
      try {
        job = await this.host.readGeneration(context, id);
      } catch (error) {
        if (record2.status !== "uncertain" || !(error instanceof BackendJsonError && error.status === 404))
          throw error;
      }
      if (job) {
        if (job.id !== id || job.workspaceId !== context.projectId || job.params?.remakeRequestHash !== record2.requestHash)
          throw new Error(
            "This remake generation belongs to different project or inputs."
          );
        if (record2.outputAssetId)
          return this.projectOutput(job, record2.outputAssetId);
        const error = asGenerationErrorBody(
          job.resultData?.error ?? job.resultData
        );
        if (!record2.fallbackId && job.status === "failed" && error && isRemakeReviewBlock(job.params, error) && !job.resultData?.recoveryUrl && !job.resultData?.providerSubmissionUnknown && !job.resultData?.operatorAttentionRequired) {
          record2.fallbackId = videoRemakeKey([id, "review-fallback-v1"]);
          await this.save(record2);
        }
        if (record2.fallbackId) {
          const fallback = await this.load(context, record2.fallbackId);
          if (!fallback) {
            if (this.host.canRecover && !await this.host.canRecover(context, id))
              return job;
            await this.submit(
              {
                ...context,
                sessionId: record2.sessionId,
                runtimeSource: record2.runtimeSource
              },
              {
                ...record2.input,
                requestId: record2.fallbackId,
                model: KLING4_MODEL_ALIAS
              },
              null,
              {
                outputAssetId: id,
                maxCredits: record2.receipt.estimatedCredits
              }
            );
          }
          return this.read(context, record2.fallbackId);
        }
        return job;
      }
    }
    if (record2.status === "submitted") return null;
    if (!["failed", "uncertain", "submitted"].includes(record2.status))
      this.enqueue(context, record2);
    return {
      id: record2.outputAssetId ?? id,
      type: "video",
      name: record2.input.name,
      status: record2.status === "uncertain" ? "unavailable" : record2.status,
      params: record2.params ?? { remakeReceipt: record2.receipt },
      error: record2.error ?? null,
      ...record2.errorBody ? { resultData: { error: record2.errorBody } } : {},
      statusMessage: record2.status === "uncertain" ? `Submission outcome is unknown: ${record2.error}. Track this same job; do not start another generation.` : record2.status === "failed" ? record2.error : "Preparing the source video for generation in the background."
    };
  }
  async accept(context, input, estimatedCredits, recovery) {
    context.signal?.throwIfAborted();
    let record2 = await this.load(context, input.requestId);
    const requestHash = videoRemakeKey([context.projectId, input]);
    if (record2 && record2.requestHash !== requestHash)
      throw new Error(
        "This requestId belongs to different generation inputs. Use the original inputs or a new requestId."
      );
    if (record2?.status === "failed")
      throw new Error(
        `The existing remake failed: ${record2.error}. Use a new requestId only for an explicitly requested retry.`
      );
    const deduped = Boolean(record2);
    if (!record2) {
      if (this.active.size >= 16)
        throw new Error(
          "Too many video remakes are preparing. Wait for an existing job to finish."
        );
      if (!input.plan)
        throw new Error("Background video remakes require an approved plan.");
      const compiled = remakePrompt(input.plan, { model: input.model });
      record2 = recordSchema.parse({
        version: 1,
        backendUrl: context.backendUrl,
        userId: context.userId ?? null,
        projectId: context.projectId,
        sessionId: context.sessionId,
        runtimeSource: context.runtimeSource,
        requestHash,
        ...recovery,
        ...!recovery && this.host.readGeneration && (input.model ?? VIDEO_REMAKE_DEFAULT_MODEL) === VIDEO_REMAKE_DEFAULT_MODEL && input.resolution !== "480p" && compiled.imageOrder.length <= KLING4_MAX_IMAGES && estimatedCredits !== null ? { automaticReviewFallback: true } : {},
        input,
        receipt: {
          model: input.model ?? VIDEO_REMAKE_DEFAULT_MODEL,
          mode: input.mode,
          resolution: input.resolution,
          startSeconds: input.source.startSeconds,
          durationSeconds: videoRemakeSeconds(input.source.durationSeconds),
          prompt: compiled.prompt,
          referenceImageOrder: compiled.imageOrder,
          estimatedCredits
        },
        status: "queued"
      });
      await this.save(record2);
    }
    await this.host.insertPending(context, input, record2.outputAssetId);
    if (!["failed", "uncertain", "submitted"].includes(record2.status))
      this.enqueue(context, record2);
    return { jobId: input.requestId, deduped, receipt: record2.receipt };
  }
  enqueue(context, record2) {
    const key = this.file(record2.projectId, record2.input.requestId);
    if (this.active.has(key)) return;
    if (this.active.size >= 16) return;
    this.active.set(key, record2);
    const owner = {
      ...context,
      sessionId: record2.sessionId,
      runtimeSource: record2.runtimeSource,
      signal: new AbortController().signal
    };
    this.queue.push(async () => {
      try {
        await this.run(owner, record2);
      } catch (error) {
        this.host.onError(error, record2.projectId, record2.input.requestId);
      } finally {
        this.active.delete(key);
      }
    });
    this.drain();
  }
  drain() {
    while (this.running < 2 && this.queue.length) {
      const next = this.queue.shift();
      this.running++;
      void next().finally(() => {
        this.running--;
        this.drain();
      }).catch((error) => {
        console.error("[VideoRemake] Background preparation failed", error);
      });
    }
  }
  async run(context, record2) {
    try {
      record2.status = record2.params ? "submitting" : "preparing";
      if (!record2.params) advanceGenerationStep(record2.steps, "prepare");
      await this.save(record2);
      const result = await this.host.execute(
        context,
        record2.input,
        record2.receipt.estimatedCredits === null ? void 0 : {
          estimatedCredits: record2.receipt.estimatedCredits
        },
        {
          requestHash: record2.requestHash,
          outputAssetId: record2.outputAssetId,
          maxCredits: record2.maxCredits,
          params: record2.params,
          prepared: async (params) => {
            record2.params = params;
            record2.status = "submitting";
            advanceGenerationStep(record2.steps, "generate");
            await this.save(record2);
          },
          stage: async (id) => {
            advanceGenerationStep(record2.steps, id);
            await this.save(record2);
          }
        }
      );
      if (result.receipt) record2.receipt = result.receipt;
      record2.status = "submitted";
      await this.save(record2);
    } catch (error) {
      if (record2.status === "submitted") throw error;
      record2.error = error instanceof Error ? error.message : String(error);
      record2.errorBody = asGenerationErrorBody(error) ?? void 0;
      record2.status = record2.status === "submitting" && !isDefiniteGenerationSubmitFailure(error) && !(error instanceof RemakeOutputUnavailableError) ? "uncertain" : "failed";
      const lastStep = record2.steps.at(-1);
      if (lastStep) lastStep.completedAt ??= Date.now();
      try {
        await this.save(record2);
        if (record2.status === "failed")
          await this.host.markFailed(
            context,
            record2.outputAssetId ?? record2.input.requestId,
            record2.error
          );
      } catch (persistenceError) {
        this.host.onError(
          persistenceError,
          record2.projectId,
          record2.input.requestId
        );
      }
      throw error;
    }
  }
  file(projectId, id) {
    string().uuid().parse(id);
    const projectPath = this.host.getProjectPath(projectId);
    if (!projectPath)
      throw new Error("The remake's local project is unavailable.");
    return join(
      projectPath,
      "assets",
      "video-remake",
      "requests",
      `${id}.json`
    );
  }
  /** The backend attempt retains its identity; the local remake retains one Asset. */
  projectOutput(job, assetId) {
    const output = job.resultData?.detachedOutput;
    if (output && (typeof output !== "object" || !("kind" in output) || output.kind !== "file" || !("assetId" in output) || output.assetId !== job.id))
      throw new Error(
        "The remake attempt returned an unexpected output Asset."
      );
    return {
      ...job,
      id: assetId,
      billingJobId: job.id,
      ...job.resultData ? {
        resultData: {
          ...job.resultData,
          ...output ? { detachedOutput: { ...output, assetId } } : {}
        }
      } : {}
    };
  }
  async load(context, id) {
    const file = this.file(context.projectId, id);
    let record2 = this.active.get(file);
    if (!record2) {
      let contents;
      try {
        contents = await readFile(file, "utf8");
      } catch (error) {
        if (error.code === "ENOENT") return null;
        throw error;
      }
      try {
        record2 = recordSchema.parse(JSON.parse(contents));
      } catch (cause) {
        throw new InvalidRemakePreparationRecordError(
          `Invalid saved video remake ${id}: ${cause instanceof Error ? cause.message : String(cause)}`,
          { cause }
        );
      }
    }
    if (record2.projectId !== context.projectId || record2.input.requestId !== id || record2.backendUrl !== context.backendUrl || record2.userId !== (context.userId ?? null))
      throw new Error(
        "This video remake belongs to a different project, account or environment."
      );
    return record2;
  }
  async save(record2) {
    const file = this.file(record2.projectId, record2.input.requestId);
    await mkdir(dirname(file), { recursive: true });
    await writeAtomicFile(file, JSON.stringify(record2));
  }
}
const GENERATION_DENIED_MESSAGE = "User clicked Deny and rejected this generation task. They may want adjustments; do not retry automatically.";
const GENERATION_CONFIRMATION_INCOMPLETE_HINT = "The confirmation did not complete. Do not resubmit automatically. Explain the reported error and ask the user how to continue.";
function generationAdjustMessage(feedback) {
  return `User wants to discuss before submitting: "${feedback}"`;
}
const GENERATION_ADJUST_HINT = "Do NOT re-submit with the original prompt. Address this feedback: ask a clarifying question, propose revised parameters, or discuss an alternative approach before the next submit.";
const CORE_SECTIONS = ["colors", "fonts", "style_guide"];
const DESIGN_STYLE_SELECTOR_SCHEMA = union([
  literal("core"),
  object$1({ include: array(_enum(CORE_SECTIONS)).optional() })
]);
function formatDesignStyleContext(spec, selector) {
  const sections = normalizeSelector(selector);
  const lines = [];
  if (sections.has("colors")) {
    const colorLines = formatColors(spec);
    if (colorLines.length > 0) {
      lines.push("Colors:");
      lines.push(...colorLines);
    }
  }
  if (sections.has("fonts")) {
    const fontLines = formatFonts(spec);
    if (fontLines.length > 0) {
      lines.push("Fonts:");
      lines.push(...fontLines);
    }
    lines.push(...formatDesignFontRecommendations(spec));
  }
  if (sections.has("style_guide")) {
    if (spec.styleGuide) {
      lines.push(`Style guide: ${spec.styleGuide}`);
    }
  }
  if (lines.length === 0) return null;
  const block = `<design-style>
${lines.join("\n")}
</design-style>`;
  return { block };
}
function formatColors(spec) {
  if (!spec.colors?.length) return [];
  return spec.colors.map((c) => {
    const label = formatDesignColorLabel(c, c.value);
    return `  - ${label}: ${c.value}`;
  });
}
function formatFonts(spec) {
  if (!spec.fonts?.length) return [];
  return spec.fonts.map((f) => {
    return `  - ${formatDesignFont(f)}`;
  });
}
function normalizeSelector(selector) {
  if (selector === "core") return new Set(CORE_SECTIONS);
  return new Set(selector.include ?? CORE_SECTIONS);
}
const SKILL_GUARD_TITLES = {
  "digital-human": "Allow AI avatar video generation?",
  "image-gen": "Allow image generation?",
  "motion-graphic-gen": "Allow motion graphic generation?",
  "video-gen": "Allow video generation?",
  "video-translation": "Allow video translation?",
  lipsync: "Allow lip sync generation?",
  voice: "Confirm voice generation?"
};
const AVATAR_AUDIO_MAX_SECONDS = 600;
const AVATAR_AUDIO_SEGMENT_SECONDS = 590;
const AVATAR_AUDIO_MAX_SEGMENTS = 50;
const GENERATION_REFERENCE_MAX_BYTES = 50 * 1024 * 1024;
function avatarAudioPartSeconds(duration2, index) {
  return Math.min(
    AVATAR_AUDIO_SEGMENT_SECONDS,
    Math.max(1e-3, duration2 - index * AVATAR_AUDIO_SEGMENT_SECONDS)
  );
}
function bindGenerationDependencies(host) {
  const remakeJobs = host.getProjectPath && host.videoRemake ? new RemakePreparationJobs({
    getProjectPath: host.getProjectPath,
    insertPending: (context, input, outputAssetId) => outputAssetId ? Promise.resolve() : host.requestProject(
      "insert_asset",
      {
        idempotent: true,
        body: pendingGenerationAsset(
          {
            projectId: context.projectId,
            type: "video",
            name: input.name,
            params: {}
          },
          outputAssetId ?? input.requestId
        )
      },
      context.projectId,
      context.signal
    ),
    markFailed: (context, assetId, message) => host.requestProject(
      "set_asset_status",
      {
        assetId,
        ...assetFailure(message)
      },
      context.projectId
    ),
    readGeneration: (context, id) => getBackendJson(context, `/generation/${id}`, {
      signal: AbortSignal.timeout(3e4)
    }),
    canRecover: async (context, assetId) => {
      const asset = await host.requestProject(
        "resolve_asset",
        {
          asset: assetId,
          types: ["video"],
          allowMissing: true
        },
        context.projectId
      );
      return asset?.status === "pending";
    },
    execute: (context, input, estimate, checkpoint) => createVideoRemakeDeps(
      context,
      host.videoRemake,
      checkpoint
    ).create(input, estimate),
    onError: (error, projectId, jobId) => host.onRemakeError ? host.onRemakeError(error, projectId, jobId) : console.error(
      "[VideoRemake] Background preparation failed",
      error
    )
  }) : void 0;
  const referenceUploads = /* @__PURE__ */ new Map();
  const REFERENCE_UPLOAD_INLINE_WAIT_MS = 2e4;
  const sourceKey = (options, assetId, localPath, size, mtimeMs) => JSON.stringify([
    options.backendUrl,
    options.userId ?? options.jwt,
    options.projectId,
    options.asyncUploadChatId,
    assetId,
    localPath,
    size,
    mtimeMs
  ]);
  const {
    requestProject,
    getLocalAssetPath,
    readCodeAssetSource,
    saveResponseToPath,
    probeLocalMediaPath,
    transcodeLocalAudio,
    persistGeneratedAsset,
    createTranscriptStore,
    getActiveDesignStyle
  } = host;
  function createAgentSkillDeps(options) {
    const generationDeps = createGenerationSkillDeps({
      ...options,
      inferenceBillingSource: "chatcut",
      onGenerationFeatureGated: void 0
    });
    return {
      ...generationDeps,
      askGenerationBatch: (request) => askGenerationBatchApproval(options, request),
      askGuard: (input) => askSkillGuard(options, input),
      assertGenerationAccess: (input) => runWithGenerationPaywallOutput(
        () => generationDeps.assertGenerationAccess(input),
        options
      ),
      estimateGeneration: (input) => runWithGenerationPaywallOutput(async () => {
        const quote = await generationDeps.estimateGeneration(input);
        if (quote.access?.featureAllowed === false && quote.access.featureKey?.startsWith("generation."))
          options.onGenerationFeatureGated?.({
            featureKey: quote.access.featureKey
          });
        return quote;
      }, options),
      submit: (input) => runWithGenerationPaywallOutput(
        () => generationDeps.submit(input),
        options
      ),
      generateVideoTranslation: (input) => runWithGenerationPaywallOutput(
        () => generationDeps.generateVideoTranslation(input),
        options
      ),
      estimateAvatarVideo: (input) => runWithGenerationPaywallOutput(
        async () => {
          const quote = await generationDeps.estimateAvatarVideo(input);
          if (quote.access?.featureAllowed === false && quote.access.featureKey?.startsWith("generation."))
            options.onGenerationFeatureGated?.({
              featureKey: quote.access.featureKey
            });
          return quote;
        },
        options,
        "agent_tool.avatar_video"
      ),
      manageAvatar: (input) => runWithGenerationPaywallOutput(
        () => generationDeps.manageAvatar(input),
        options,
        input.action === "create" || input.action === "create-revision" ? "agent_tool.avatar_creation" : "agent_tool.avatar_video"
      ),
      submitAvatarVideo: (input) => runWithGenerationPaywallOutput(
        () => generationDeps.submitAvatarVideo(input),
        options,
        "agent_tool.avatar_video"
      )
    };
  }
  async function runWithGenerationPaywallOutput(operation, options, fallbackFeatureKey) {
    try {
      return await operation();
    } catch (error) {
      const payload = error instanceof BackendJsonError && error.payload && typeof error.payload === "object" && !Array.isArray(error.payload) ? error.payload : null;
      if (error instanceof BackendJsonError && error.status === 403 && payload?.code === "FEATURE_NOT_INCLUDED" && typeof payload.featureKey === "string" && payload.featureKey.startsWith("generation.")) {
        options.onGenerationFeatureGated?.({ featureKey: payload.featureKey });
      }
      if (fallbackFeatureKey && error instanceof BackendJsonError && error.status === 402 && payload?.code === "INSUFFICIENT_CREDITS") {
        options.onAvatarPaywallBlocked?.({
          featureKey: typeof payload.featureKey === "string" ? payload.featureKey : fallbackFeatureKey,
          ...typeof payload.paywallOriginId === "string" ? { paywallOriginId: payload.paywallOriginId } : {}
        });
      }
      throw error;
    }
  }
  async function assertGenerationAccess2(options, input) {
    const quote = await postBackendJson(
      options,
      "/generation/estimate",
      {
        ...input,
        source: {
          client: "desktop-agent-skill",
          originRuntimeSource: options.runtimeSource ?? CHATCUT_DESKTOP_APP_RUNTIME_SOURCE
        }
      },
      { signal: options.signal }
    );
    if (quote.access && !quote.access.featureAllowed) {
      if (quote.access.featureKey?.startsWith("generation."))
        options.onGenerationFeatureGated?.({
          featureKey: quote.access.featureKey
        });
      const message = "This generation requires ChatCut Pro. Credits are preserved; generation still uses credits after upgrading.";
      throw new BackendJsonError({
        status: 403,
        path: "/generation/estimate",
        message,
        payload: {
          code: "FEATURE_NOT_INCLUDED",
          message,
          featureKey: quote.access.featureKey,
          access: quote.access
        }
      });
    }
  }
  function createGenerationSkillDeps(options) {
    async function ensureTranslationPendingAsset(assetId, name) {
      const existing = await resolveMemoryAsset(
        options.projectId,
        assetId,
        ["video"],
        { allowMissing: true, signal: options.signal }
      );
      if (existing) return true;
      const result = await requestProject(
        "insert_asset",
        {
          idempotent: true,
          body: pendingGenerationAsset(
            {
              projectId: options.projectId,
              type: "video-translation",
              name,
              params: {}
            },
            assetId
          )
        },
        options.projectId,
        options.signal
      );
      return result?.structuredContent?.inserted === false;
    }
    return {
      ...createAvatarDeps(options),
      ...host.videoRemake ? { videoRemake: createVideoRemakeDeps(options, host.videoRemake) } : {},
      exportTranscriptStore: options.projectId ? createTranscriptStore(options.projectId) : void 0,
      assertGenerationAccess: (input) => assertGenerationAccess2(options, input),
      readBilling: async (input) => {
        const requestOptions = {
          headers: {
            ...options.billingChatId ? { [USAGE_ATTRIBUTION_HEADERS.chatId]: options.billingChatId } : {},
            ...options.projectId ? { [USAGE_ATTRIBUTION_HEADERS.projectId]: options.projectId } : {}
          },
          signal: options.signal
        };
        const facts = input.history ? await postBackendJson(
          options,
          "/generation/billing",
          input,
          requestOptions
        ) : await getBackendJson(
          options,
          "/generation/billing",
          requestOptions
        );
        return {
          ...facts,
          inferenceBilling: inferenceBilling(
            options.inferenceBillingSource ?? "unknown"
          )
        };
      },
      estimateGeneration: async (input) => {
        const quote = await postBackendJson(
          options,
          "/generation/estimate",
          {
            ...input,
            source: {
              client: "desktop-agent-skill",
              originRuntimeSource: options.runtimeSource ?? CHATCUT_DESKTOP_APP_RUNTIME_SOURCE
            }
          },
          { signal: options.signal }
        );
        if (quote.access?.featureAllowed === false && quote.access.featureKey?.startsWith("generation.")) {
          options.onGenerationFeatureGated?.({
            featureKey: quote.access.featureKey
          });
        }
        return quote;
      },
      readGenerationCharges: async (jobIds) => (await postBackendJson(
        options,
        "/generation/charges",
        { jobIds },
        { signal: options.signal }
      )).jobs,
      createVoiceReferences: (input) => postBackendJson(options, "/api/avatars/voice-references", input, {
        signal: options.signal
      }),
      resolveVoiceRefForTts: (input) => postBackendJson(
        options,
        "/api/avatars/voice-references/resolve-tts",
        input,
        { signal: options.signal }
      ),
      prepareVideoTranslation: (input) => postBackendJson(
        options,
        "/api/video-translations/tasks/prepare",
        { ...input, outputTarget: "detached" },
        { signal: options.signal }
      ),
      getVideoTranslation: async ({ taskId }) => {
        const task = await getBackendJson(
          options,
          `/api/video-translations/tasks/${encodeURIComponent(taskId)}`,
          { signal: options.signal }
        );
        if (task.projectId !== options.projectId)
          throw new Error(
            "The translation task belongs to another local project."
          );
        if (task.jobId && ["submitting", "submitted"].includes(task.status))
          await ensureTranslationPendingAsset(task.jobId, task.name);
        return task;
      },
      generateVideoTranslation: async (input) => {
        let preserveExisting = false;
        const key = `video-translation:${input.taskId}:${input.revision}:${input.audioOnly ? "audio" : "lipsync"}`;
        const bytes = createHash("sha256").update(key).digest().subarray(0, 16);
        bytes[6] = bytes[6] & 15 | 128;
        bytes[8] = bytes[8] & 63 | 128;
        const hex = bytes.toString("hex");
        const outputId = input.jobId ?? `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
        return submitDesktopGeneration(
          {
            projectId: options.projectId,
            idempotencyKey: outputId,
            type: "video-translation",
            provider: "heygen-video-translation",
            model: "heygen-video-translation",
            name: input.name,
            params: {}
          },
          {
            signal: options.signal,
            insertPending: async (assetId) => {
              preserveExisting = await ensureTranslationPendingAsset(
                assetId,
                input.name
              );
            },
            markFailed: (assetId, message) => preserveExisting ? Promise.resolve() : requestProject(
              "set_asset_status",
              { assetId, ...assetFailure(message) },
              options.projectId
            ),
            submit: ({ outputAssetId }) => postBackendJson(
              options,
              `/api/video-translations/tasks/${encodeURIComponent(input.taskId)}/generate`,
              {
                expectedPricingPolicyId: input.expectedPricingPolicyId,
                expectedPricingVersion: input.expectedPricingVersion,
                // Saved jobs, including legacy IDs, retain the server's identity.
                ...!input.jobId ? { outputAssetId } : {},
                revision: input.revision,
                audioOnly: input.audioOnly,
                name: input.name,
                sessionId: options.sessionId,
                source: {
                  client: "desktop-agent-skill",
                  originRuntimeSource: options.runtimeSource ?? CHATCUT_DESKTOP_APP_RUNTIME_SOURCE
                }
              },
              { signal: options.signal }
            )
          }
        );
      },
      listVideoTranslationLanguages: () => listVideoTranslationLanguages(options),
      loadActiveTimeline: () => loadActiveMemoryTimeline(options.projectId),
      loadAssetReference: (assetId) => loadAssetReference(options, assetId),
      describeAssetReference: (assetId) => describeAssetReference(options, assetId),
      loadGenerationReference: (url, type) => postBackendJson(
        options,
        "/agent-bridge/generation-reference",
        { url, type, projectId: options.projectId },
        { signal: options.signal }
      ),
      ...host.exportTimeline ? {
        timelineInputs: createTimelineInputs(
          { ...host, exportTimeline: host.exportTimeline },
          { projectId: options.projectId, signal: options.signal }
        )
      } : {},
      loadGenerationImageReference: (url) => postBackendJson(
        options,
        "/agent-bridge/generation-reference",
        { url, type: "image", imageData: true, projectId: options.projectId },
        { signal: options.signal }
      ),
      loadAvailableAsset: (assetId, purpose) => loadAvailableAsset2(options, assetId, purpose),
      describeAvailableAsset: (assetId) => describeAvailableAsset2(options, assetId),
      loadMotionGraphicDesignStyle: (selector) => loadMotionGraphicDesignStyle(options, selector),
      loadMotionGraphicGenerationReference: (assetId, motionGraphicOnly, includeSourceFiles) => loadMotionGraphicGenerationReference(
        options,
        assetId,
        motionGraphicOnly,
        includeSourceFiles
      ),
      loadMotionGraphicReference: (assetId) => loadMotionGraphicReference(options, assetId),
      // The image downloads must observe the same cancellation as the request
      // that resolved them.
      loadMotionGraphicReferenceMaterials: async (reference) => loadMgReferenceMaterials(
        await postBackendJson(
          options,
          "/agent-bridge/mg-references/materials",
          { id: reference.id, parts: reference.parts },
          { signal: options.signal }
        ),
        options.signal
      ),
      manageCustomVoice: (input) => manageCustomVoice(options, input),
      customVoiceUpgradeUrl: () => customVoiceTtsUpgradeUrl({
        desktopProtocolScheme: options.protocolScheme ?? resolveDesktopRuntimeProfile().protocolScheme,
        source: options.avatarPaywallSource ?? "agent"
      }),
      measureAvatarAudio: ({ assetId }) => measureAvatarAudio(options, assetId),
      prepareAvatarAudio: ({ assetId }) => prepareAvatarAudio(options, assetId),
      resolveCustomVoiceForTts: ({ customVoiceId }) => postBackendJson(
        options,
        "/agent-bridge/custom-voice/resolve-for-tts",
        { customVoiceId },
        { signal: options.signal }
      ),
      submit: (input) => submitGeneration(options, input)
    };
  }
  function submitGeneration(options, input, localAssetId) {
    return submitProjectGeneration(
      {
        ...input,
        source: {
          ...input.source,
          originRuntimeSource: options.runtimeSource ?? CHATCUT_DESKTOP_APP_RUNTIME_SOURCE
        }
      },
      {
        backend: options,
        sessionId: options.sessionId,
        signal: options.signal,
        insertAsset: async (body, placement) => {
          if (localAssetId) {
            const asset = await requestProject(
              "resolve_asset",
              {
                asset: localAssetId,
                types: ["video"],
                allowMissing: true
              },
              options.projectId,
              options.signal
            );
            if (asset?.status !== "pending")
              throw new RemakeOutputUnavailableError();
            return { structuredContent: { inserted: false } };
          }
          return requestProject(
            "insert_asset",
            {
              body,
              ...placement?.folder === void 0 ? {} : { folder: placement.folder },
              ...input.type === "lipsync" || input.type === "voice" || input.recoverExistingPending || input.params.desktopRemake ? { idempotent: true } : {}
            },
            options.projectId,
            options.signal
          );
        },
        setAssetStatus: (assetId, status, error) => requestProject(
          "set_asset_status",
          {
            assetId: localAssetId ?? assetId,
            status,
            ...error ? { error } : {}
          },
          options.projectId
        ),
        saveSubmission: async (assetId, submission) => {
          const projectPath = host.getProjectPath?.(options.projectId);
          if (projectPath)
            await saveGenerationSubmission(projectPath, assetId, submission);
        }
      }
    );
  }
  function listVideoTranslationLanguages(options) {
    return getBackendJson(options, "/api/video-translations/languages", {
      signal: options.signal
    });
  }
  async function manageCustomVoice(options, input) {
    const { projectId: _projectId, ...manageInput } = input;
    if (input.action !== "clone") {
      const result2 = await postBackendJson(
        options,
        "/api/custom-voices/desktop/manage",
        manageInput,
        {
          signal: options.signal
        }
      );
      return input.action === "preview" && options.projectId ? importVoicePreview(options, result2) : result2;
    }
    if (input.confirmedConsent !== true) {
      throw new Error(
        "Voice cloning requires explicit ownership or permission confirmation."
      );
    }
    options.signal?.throwIfAborted();
    await postBackendJson(
      options,
      "/api/custom-voices/desktop/manage",
      { action: "check-create-access" },
      { signal: options.signal }
    );
    const entry = await resolveMediaAsset(options, input.sourceAssetId ?? "", [
      "audio",
      "video"
    ]);
    const localPath = getLocalAssetPath(
      entry.row.id,
      entry.row.projectId,
      entry.row.path
    );
    if (!localPath)
      throw new Error("Download the reference media before cloning its voice.");
    const isVideo = entry.type === "video";
    if (!isVideo && (await stat(localPath)).size > MAX_FISH_AUDIO_REGISTRATION_BYTES) {
      throw new Error("Voice reference audio must be at most 25 MiB.");
    }
    const probe = await probeLocalMediaPath(localPath, options.signal);
    options.signal?.throwIfAborted();
    if (isVideo && (!probe.ok || !probe.audio)) {
      throw new Error(
        "Voice reference video must have a readable audio track."
      );
    }
    const extracted = isVideo ? await transcodeLocalAudio(
      {
        audioBitrate: 128e3,
        padToRangeEnd: false,
        projectId: options.projectId,
        sourcePath: localPath
      },
      options.signal
    ) : null;
    if (extracted && !extracted.ok) {
      throw new Error(
        `Could not extract voice reference audio: ${extracted.error.message}`
      );
    }
    const durationSeconds = extracted?.durationSeconds ?? (probe.ok && Number.isFinite(probe.durationInSeconds) && probe.durationInSeconds > 0 ? probe.durationInSeconds : entry.row.durationInSeconds ?? 0);
    if (!probe.ok || !probe.audio || !Number.isFinite(durationSeconds) || durationSeconds < 10 || durationSeconds > 180) {
      throw new Error(
        "Voice reference audio must contain 10 seconds to 3 minutes of speech."
      );
    }
    const audio2 = extracted?.bytes ?? await readFile(localPath);
    options.signal?.throwIfAborted();
    if (audio2.byteLength > MAX_FISH_AUDIO_REGISTRATION_BYTES) {
      throw new Error("Voice reference audio must be at most 25 MiB.");
    }
    const fileExtension = extracted ? ".ogg" : extname(localPath).toLowerCase();
    const extension = fileExtension || Object.entries(VOICE_CLONE_AUDIO_MIME_BY_EXTENSION).find(
      ([, mime]) => mime === entry.row.mimeType
    )?.[0];
    const mimeType = extension ? VOICE_CLONE_AUDIO_MIME_BY_EXTENSION[extension] : void 0;
    if (!mimeType)
      throw new Error("Voice reference audio has no supported file format.");
    const sourceFilename = entry.row.filename || basename(localPath);
    const filename = extracted ? `${basename(sourceFilename, extname(sourceFilename))}.ogg` : basename(localPath) + (fileExtension ? "" : extension);
    const form = new FormData();
    form.set(
      "audio",
      new Blob([new Uint8Array(audio2)], { type: mimeType }),
      filename
    );
    form.set("confirmedConsent", "true");
    form.set("durationSeconds", String(durationSeconds));
    if (input.languageCode) form.set("languageCode", input.languageCode);
    form.set("name", input.name ?? "");
    form.set("previewText", input.previewText ?? "");
    const result = await postBackendForm(options, "/api/custom-voices/desktop/upload", form, {
      signal: options.signal
    });
    return importVoicePreview(options, {
      ...result.state,
      voice: result.voice
    });
  }
  async function importVoicePreview(options, result) {
    if (!result.voice?.previewUrl) return result;
    try {
      const previewAssetId = await importCustomVoicePreview(
        options.projectId,
        result.voice,
        {
          ensureLocalSource: (input) => host.ensureLocalSource(input, options.signal),
          probe: (path) => probeLocalMediaPath(path, options.signal),
          insert: (body) => requestProject(
            "insert_asset",
            { body, idempotent: true },
            options.projectId,
            options.signal
          )
        }
      );
      return { ...result, voice: { ...result.voice, previewAssetId } };
    } catch (error) {
      return {
        ...result,
        previewImportError: error instanceof Error ? error.message : String(error)
      };
    }
  }
  function createAvatarDeps(options) {
    const uploads = /* @__PURE__ */ new Map();
    const contextFor = async (input) => {
      const context = {
        originRuntimeSource: options.runtimeSource ?? CHATCUT_DESKTOP_APP_RUNTIME_SOURCE,
        workspaceId: options.projectId,
        sessionId: options.sessionId,
        ...options.avatarPaywallSource ? { paywallSource: options.avatarPaywallSource } : {}
      };
      const upload = async (assetId, type) => {
        const entry = await resolveMediaAsset(options, assetId, [type]);
        const existing = uploads.get(entry.row.id);
        if (existing) return existing;
        const filename = entry.row.filename || `avatar-source.${type === "image" ? "png" : "mp3"}`;
        const tempRoot = await mkdtemp(
          join(tmpdir(), "chatcut-avatar-upload-")
        );
        try {
          const localPath = await materializeAvatarAudioSource(
            options,
            entry,
            tempRoot
          );
          const mimeType = await assetFileMimeType(entry, localPath);
          const remote = await uploadPathForBackend(options, {
            assetId: entry.row.id,
            assetType: type,
            contentType: mimeType,
            filename,
            localPath,
            projectId: options.projectId
          });
          const result = {
            assetId: entry.row.id,
            fileKey: remote.fileKey,
            filename,
            mimeType,
            ...type === "audio" ? { durationInSeconds: entry.row.durationInSeconds ?? 0 } : {}
          };
          uploads.set(entry.row.id, result);
          return result;
        } finally {
          await rm(tempRoot, { force: true, recursive: true });
        }
      };
      if (input.sourceAssetId)
        context.sourceImage = await upload(input.sourceAssetId, "image");
      const audioIds = input.audioAssetIds?.length ? input.audioAssetIds : input.speech?.type === "audio-asset" && input.speech.assetId ? [input.speech.assetId] : [];
      if (audioIds.length) {
        context.audioAssets = [];
        for (const assetId of audioIds)
          context.audioAssets.push(
            await upload(assetId, "audio")
          );
      }
      return context;
    };
    const call = async (action, input, context) => postBackendJson(
      options,
      `/agent-bridge/avatar/${action}`,
      { context, input },
      { signal: options.signal }
    );
    const estimate = async (input) => {
      const result = await call(
        "estimate-video",
        input,
        // Measured audio is quoted from its length; nothing is uploaded.
        await contextFor(input.audioPartSeconds ? {} : input)
      );
      if (!result.segmentKeys?.length)
        throw new Error("Avatar estimate returned no segment plan.");
      if (result.access?.featureAllowed === false && result.access.featureKey?.startsWith("generation."))
        options.onGenerationFeatureGated?.({
          featureKey: result.access.featureKey
        });
      return result;
    };
    const submitPending = async (key, segmentKeys, submit) => {
      const ids = segmentKeys.map(
        (segmentKey) => detachedAvatarTaskId(options.projectId, `${key}:${segmentKey}`)
      );
      const attemptedIds = [];
      let submitted = false;
      try {
        for (const [index, id] of ids.entries()) {
          const existing = await resolveMemoryAsset(
            options.projectId,
            id,
            ["video"],
            { allowMissing: true, signal: options.signal }
          );
          if (existing) continue;
          attemptedIds.push(id);
          await requestProject(
            "insert_asset",
            {
              body: pendingGenerationAsset(
                {
                  name: `Avatar ${segmentKeys[index]}`,
                  params: {},
                  projectId: options.projectId,
                  provider: "heygen",
                  model: "avatar",
                  type: "video"
                },
                id
              )
            },
            options.projectId,
            options.signal
          );
        }
        submitted = true;
        return await submit();
      } catch (error) {
        const definiteRejection = isDefiniteGenerationSubmitFailure(error) && !(error instanceof BackendJsonError && [408, 425, 429].includes(error.status));
        if (!submitted || definiteRejection) {
          const reconcileSignal = AbortSignal.timeout(5e3);
          for (const id of submitted ? ids : attemptedIds) {
            try {
              await getBackendJson(options, `/generation/${id}`, {
                signal: reconcileSignal
              });
              continue;
            } catch (statusError) {
              if (!(statusError instanceof BackendJsonError && statusError.status === 404))
                continue;
            }
            if (!submitted) {
              try {
                await postBackendJson(
                  options,
                  "/agent-bridge/avatar/manage",
                  {
                    context: await contextFor({}),
                    input: { action: "get-task", taskId: id }
                  },
                  { signal: reconcileSignal }
                );
                continue;
              } catch (statusError) {
                if (!(statusError instanceof BackendJsonError && statusError.status === 404))
                  continue;
              }
            }
            try {
              await requestProject(
                "set_asset_status",
                {
                  assetId: id,
                  ...assetFailure(
                    error instanceof Error ? error.message : String(error)
                  )
                },
                options.projectId
              );
            } catch (statusError) {
              throw new Error(
                `${error instanceof Error ? error.message : String(error)}; failed to persist avatar failure: ${statusError instanceof Error ? statusError.message : String(statusError)}`,
                { cause: error }
              );
            }
          }
        }
        throw error;
      }
    };
    const manage = async (input) => {
      const accountAction = [
        "capabilities",
        "catalog",
        "list",
        "get",
        "voices",
        "import",
        "rename",
        "delete",
        "set-default-voice"
      ].includes(input.action);
      if (accountAction)
        return call("manage", {
          ...input,
          projectId: void 0
        });
      if (!options.projectId)
        throw new Error(
          "Avatar project media and video actions require a targeted project."
        );
      if (input.action === "retry-task" || input.action === "regenerate-segment")
        await assertGenerationAccess2(options, {
          type: "avatar-video",
          provider: "heygen",
          model: "avatar_iv",
          params: {}
        });
      const context = await contextFor(input);
      const submit = () => call("manage", input, context);
      if (input.action !== "retry-task" && input.action !== "regenerate-segment")
        return submit();
      let segmentKey;
      if (input.action === "retry-task") {
        const info = await call(
          "manage",
          { action: "get-task", taskId: input.taskId },
          context
        );
        segmentKey = info.task.segmentKey;
      } else {
        const info = await call("manage", { action: "get-batch", batchId: input.batchId }, context);
        const requested = input.segmentId.replaceAll("-", "").toLowerCase();
        const segments = info.batch.segments.filter(
          (segment) => segment.segmentId.replaceAll("-", "").toLowerCase().startsWith(requested)
        );
        if (segments.length !== 1)
          throw new Error("Avatar segment reference is missing or ambiguous.");
        segmentKey = segments[0].segmentKey;
      }
      return submitPending(input.idempotencyKey, [segmentKey], submit);
    };
    const characterPresenter = async (input) => {
      const { characters } = await getBackendJson(options, "/api/characters?refresh=true", { signal: options.signal });
      const wanted = input.characterId.replaceAll("-", "").toLowerCase();
      const matches2 = characters.filter(
        (character2) => character2.id.replaceAll("-", "").toLowerCase().startsWith(wanted)
      );
      if (matches2.length !== 1)
        throw new Error(
          matches2.length ? "That characterId matches several characters; pass the full id." : "No character with that id. Read manage_character list."
        );
      const character = matches2[0];
      const voiceRef = async () => {
        const voice = character.voice;
        const references = voice ? await postBackendJson(
          options,
          "/api/avatars/voice-references",
          {
            voices: [
              {
                provider: voice.provider === "custom" ? "fish-audio" : voice.provider,
                voiceId: voice.id
              }
            ]
          },
          { signal: options.signal }
        ) : null;
        if (references && !references[0]?.voiceRef)
          throw new Error("The character voice reference was not returned.");
        return references?.[0]?.voiceRef ?? null;
      };
      const ready = async (identityId) => {
        await call(
          "manage",
          { action: "get", identityId },
          await contextFor({})
        );
        return {
          defaultVoiceRef: await voiceRef(),
          hasVoice: character.voice !== null,
          identityId,
          name: character.name,
          status: "ready"
        };
      };
      const presenter = character.presenter;
      if (presenter?.status === "ready" && !presenter.outdated)
        return ready(presenter.avatarId);
      if (presenter?.status === "preparing")
        return { name: character.name, status: "preparing" };
      if (!character.images.length)
        return { name: character.name, status: "needs_image" };
      const askConsent = async (failed) => {
        const capabilities = await getBackendJson(options, "/api/avatars/capabilities", { signal: options.signal });
        return {
          credits: capabilities.creditEstimates?.photoAvatarCreation ?? null,
          billingPricing: capabilities.billingPricing,
          pricingVersion: capabilities.pricingVersion,
          // Only a quote prices the first video before the look exists.
          defaultVoiceRef: input.forQuote ? await voiceRef() : void 0,
          name: character.name,
          retry: failed?.status === "failed",
          ...failed?.status === "failed" ? {
            errorCode: failed.errorCode ?? null,
            errorMessage: failed.errorMessage ?? null
          } : {},
          status: "needs_consent"
        };
      };
      if (!input.confirmedConsent) return askConsent(presenter);
      const prepared = await postBackendJson(
        options,
        `/api/characters/${character.id}/presenter`,
        {
          confirmedConsent: true,
          expectedPricingPolicyId: input.expectedPricingPolicyId,
          expectedPricingVersion: input.expectedPricingVersion,
          paywallSource: options.avatarPaywallSource ?? "agent"
        },
        {
          signal: options.signal ? AbortSignal.any([options.signal, AbortSignal.timeout(12e4)]) : AbortSignal.timeout(12e4)
        }
      ).catch((error) => {
        const body = asGenerationErrorBody(error);
        if (body?.code === "CUSTOM_AVATAR_QUOTA_EXCEEDED")
          throw new ToolError(characterSlotsFullGuidance(body.details));
        throw error;
      });
      const next = prepared.character.presenter;
      if (next?.status === "ready" && !next.outdated)
        return ready(next.avatarId);
      if (next?.status === "failed") return askConsent(next);
      return { name: character.name, status: "preparing" };
    };
    return {
      characterPresenter,
      estimateAvatarVideo: estimate,
      manageAvatar: manage,
      submitAvatarVideo: async (input) => {
        const {
          expectedPricingPolicyId: _expectedPricingPolicyId,
          expectedPricingVersion: _expectedPricingVersion,
          idempotencyKey,
          ...estimateInput
        } = input;
        const plan = await estimate(estimateInput);
        if (plan.access && !plan.access.canSubmit)
          throw new BackendJsonError({
            status: plan.access.featureAllowed ? 402 : 403,
            path: "/agent-bridge/avatar/estimate-video",
            message: billingBlockMessage(plan.access),
            payload: {
              code: plan.access.blockers[0],
              featureKey: plan.access.featureKey,
              access: plan.access
            }
          });
        const context = await contextFor(input);
        return submitPending(idempotencyKey, plan.segmentKeys, async () => {
          const result = await call(
            "submit-video",
            input,
            context
          );
          for (const task of result.tasks) {
            const expected = detachedAvatarTaskId(
              options.projectId,
              `${idempotencyKey}:${task.segmentKey}`
            );
            if (task.jobId !== expected || task.outputAssetId !== expected)
              throw new Error(
                "Avatar generation returned an unexpected output asset."
              );
          }
          return result;
        });
      }
    };
  }
  async function loadActiveMemoryTimeline(projectId) {
    return await requestProject("read_active_timeline", {}, projectId);
  }
  async function loadAssetReference(options, assetId) {
    const entry = await resolveMediaAsset(options, assetId, ["image"]);
    return loadAssetReferenceEntry(options, entry, assetId);
  }
  async function describeAssetReference(options, assetId) {
    const entry = await resolveMediaAsset(options, assetId, ["image"]);
    return (await locateAssetReference(options, entry, assetId)).reference;
  }
  async function loadAssetReferenceEntry(options, entry, assetId) {
    const { read, reference } = await locateAssetReference(
      options,
      entry,
      assetId
    );
    const bytes = await read();
    return {
      ...reference,
      mimeType: assetMimeTypeFromBytes(entry, bytes) ?? reference.mimeType,
      data: bytes.toString("base64")
    };
  }
  async function locateAssetReference(options, entry, assetId) {
    const reference = {
      id: entry.row.id,
      mimeType: declaredAssetMimeType(entry),
      name: entry.row.filename || entry.row.name || entry.row.id,
      ...typeof entry.row.width === "number" && typeof entry.row.height === "number" ? { height: entry.row.height, width: entry.row.width } : {}
    };
    const localPath = getLocalAssetPath(
      entry.row.id,
      entry.row.projectId,
      entry.row.path
    );
    if (localPath) {
      let fileStat;
      try {
        fileStat = await stat(localPath);
      } catch (error) {
        if (options.signal?.aborted) throw error;
        throw referenceUnavailable(entry, assetId, error);
      }
      assertGenerationReferenceSize(
        entry.row.filename || basename(localPath),
        fileStat.size
      );
      return {
        read: async () => {
          try {
            return await readFile(localPath);
          } catch (error) {
            if (options.signal?.aborted) throw error;
            throw referenceUnavailable(entry, assetId, error);
          }
        },
        reference
      };
    }
    const remoteUrl = entry.row.remoteUrl;
    if (!remoteUrl) {
      throw referenceUnavailable(entry, assetId);
    }
    return {
      read: async () => {
        const response = await options.fetch(remoteUrl, {
          signal: options.signal
        });
        if (!response.ok) {
          throw new Error(
            `fetch asset ${assetId} failed: ${response.status} ${response.statusText}`
          );
        }
        return readGenerationReferenceResponse(response, reference.name);
      },
      reference
    };
  }
  function referenceUnavailable(entry, assetId, cause) {
    return new ToolError(
      `Reference asset ${assetId} is unavailable in Project ${entry.row.projectId}. Keep the requested reference and ask the user to relink it; do not generate without it.`,
      {
        code: "REFERENCE_UNAVAILABLE",
        details: {
          assetId,
          projectId: entry.row.projectId,
          ...cause ? {
            sourceError: cause instanceof Error ? cause.message : String(cause)
          } : {}
        },
        cause
      }
    );
  }
  async function loadMotionGraphicDesignStyle(options, selectorInput) {
    const selector = DESIGN_STYLE_SELECTOR_SCHEMA.parse(selectorInput);
    const active = await getActiveDesignStyle(
      options,
      options.projectId,
      options.signal
    );
    if (!active) return { provenance: { status: "none" } };
    const formatted = formatDesignStyleContext(active.spec, selector);
    return {
      ...formatted ?? {},
      provenance: {
        contentHash: createHash("sha256").update(formatted?.block ?? "").digest("hex"),
        id: active.designStyle.id,
        name: active.designStyle.name,
        status: "resolved"
      }
    };
  }
  async function loadMotionGraphicGenerationReference(options, assetId, motionGraphicOnly, includeSourceFiles = false) {
    const asset = await resolveMemoryAsset(
      options.projectId,
      assetId,
      motionGraphicOnly ? ["motion-graphic"] : ["image", "motion-graphic"],
      { allowMissing: true, signal: options.signal }
    );
    if (!asset) {
      if (!isFullId(assetId)) {
        throw new Error(
          `Asset ${assetId} does not exist in the open local Project. Template references require a full UUID.`
        );
      }
      const reference = await getBackendJson(
        options,
        `/agent-bridge/templates/${encodeURIComponent(assetId)}/motion-graphic-reference`,
        { signal: options.signal }
      );
      if (typeof reference.code !== "string" || !reference.code.trim() || reference.source !== "template") {
        throw new Error(
          `Template ${assetId} returned an invalid motion-graphic reference.`
        );
      }
      return { kind: "motion-graphic", reference };
    }
    if (asset.type === "motion-graphic") {
      const code = await readCodeAssetSource({
        assetId: asset.id,
        kind: "motion-graphic",
        projectId: options.projectId,
        sourcePath: typeof asset.path === "string" ? asset.path : void 0
      });
      if (!code.trim())
        throw new Error(`motion-graphic asset ${assetId} has no code`);
      const localEntry = includeSourceFiles ? getLocalAssetPath(
        asset.id,
        options.projectId,
        typeof asset.path === "string" ? asset.path : void 0
      ) : null;
      if (includeSourceFiles && !localEntry)
        throw new Error(
          `MG reference ${asset.id} has no registered local source package`
        );
      const sourceFiles = includeSourceFiles && localEntry ? await readMotionGraphicSourceFiles(localEntry) : void 0;
      return {
        kind: "motion-graphic",
        reference: {
          ...sourceFiles,
          code,
          id: asset.id,
          name: typeof asset.name === "string" ? asset.name : asset.id,
          source: "asset"
        }
      };
    }
    return {
      kind: "image",
      reference: await loadAssetReferenceEntry(
        options,
        {
          row: memoryAssetToRuntimeRow(asset, options.projectId),
          type: "image"
        },
        assetId
      )
    };
  }
  async function loadAvailableAsset2(options, assetId, purpose) {
    const entry = await resolveReadyMediaAsset(options, assetId);
    const remoteUrl = entry.row.remoteUrl || await uploadLocalAssetForBackend(options, entry, purpose);
    if (!remoteUrl) {
      throw new Error(`asset ${assetId} has no backend-readable URL`);
    }
    return { ...availableAssetFacts(entry), url: remoteUrl };
  }
  async function describeAvailableAsset2(options, assetId) {
    return availableAssetFacts(await resolveReadyMediaAsset(options, assetId));
  }
  async function resolveReadyMediaAsset(options, assetId) {
    const entry = await resolveMediaAsset(options, assetId, [
      "audio",
      "gif",
      "image",
      "svg",
      "video"
    ]);
    if (entry.row.status && entry.row.status !== "ready") {
      throw new Error(
        `SOURCE_NOT_READY: Asset ${assetId} is ${entry.row.status}. Wait for processing to finish, or repair/reimport a failed source before generation.`
      );
    }
    await validateLocalMedia(options, entry);
    return entry;
  }
  function availableAssetFacts(entry) {
    return {
      ...typeof entry.row.durationInSeconds === "number" && entry.row.durationInSeconds > 0 ? { durationSeconds: entry.row.durationInSeconds } : {},
      ...typeof entry.row.fps === "number" ? { fps: entry.row.fps } : {},
      ...typeof entry.row.height === "number" ? { height: entry.row.height } : {},
      ...typeof entry.row.hasAudio === "boolean" ? { hasAudio: entry.row.hasAudio } : {},
      id: entry.row.id,
      ...entry.row.mimeType ? { mimeType: entry.row.mimeType } : {},
      name: entry.row.filename || entry.row.name || entry.row.id,
      type: entry.type === "svg" ? "image" : entry.type,
      ...typeof entry.row.width === "number" ? { width: entry.row.width } : {}
    };
  }
  async function prepareAvatarAudio(options, assetId) {
    const entry = await resolveMediaAsset(options, assetId, ["audio"]);
    const duration2 = entry.row.durationInSeconds;
    if (typeof duration2 === "number" && Number.isFinite(duration2) && Math.ceil(duration2 / AVATAR_AUDIO_SEGMENT_SECONDS) > AVATAR_AUDIO_MAX_SEGMENTS) {
      throw new Error(
        `The selected audio needs more than ${AVATAR_AUDIO_MAX_SEGMENTS} segments; shorten it before generating an avatar video.`
      );
    }
    if (typeof duration2 === "number" && Number.isFinite(duration2) && duration2 > 0 && duration2 <= AVATAR_AUDIO_MAX_SECONDS) {
      return { assetIds: [entry.row.id] };
    }
    const tempRoot = await mkdtemp(
      join(tmpdir(), "chatcut-avatar-audio-prepare-")
    );
    try {
      const sourcePath = await materializeAvatarAudioSource(
        options,
        entry,
        tempRoot
      );
      const segmentPaths = await splitAvatarAudio(
        sourcePath,
        tempRoot,
        options.signal
      );
      if (segmentPaths.length === 0) {
        throw new Error("Avatar audio preparation produced no segments.");
      }
      if (segmentPaths.length > AVATAR_AUDIO_MAX_SEGMENTS) {
        throw new Error(
          `The selected audio needs ${segmentPaths.length} segments; at most ${AVATAR_AUDIO_MAX_SEGMENTS} are supported.`
        );
      }
      const assetIds = [];
      for (const [index, segmentPath] of segmentPaths.entries()) {
        options.signal?.throwIfAborted();
        assetIds.push(
          await uploadDerivedAvatarAudioPart(options, {
            durationInSeconds: typeof duration2 === "number" && Number.isFinite(duration2) ? avatarAudioPartSeconds(duration2, index) : AVATAR_AUDIO_SEGMENT_SECONDS,
            index,
            path: segmentPath,
            projectId: entry.row.projectId
          })
        );
      }
      return { assetIds };
    } finally {
      await rm(tempRoot, { force: true, recursive: true });
    }
  }
  async function measureAvatarAudio(options, assetId) {
    const entry = await resolveMediaAsset(options, assetId, ["audio"]);
    const duration2 = entry.row.durationInSeconds;
    if (typeof duration2 !== "number" || !Number.isFinite(duration2) || duration2 <= 0)
      throw new ToolError(
        "GENERATION_PRICE_UNAVAILABLE: the selected audio's length is unknown, so it cannot be quoted yet."
      );
    if (duration2 <= AVATAR_AUDIO_MAX_SECONDS)
      return { partSeconds: [duration2] };
    const parts = Math.ceil(duration2 / AVATAR_AUDIO_SEGMENT_SECONDS);
    if (parts > AVATAR_AUDIO_MAX_SEGMENTS)
      throw new ToolError(
        `The selected audio needs more than ${AVATAR_AUDIO_MAX_SEGMENTS} segments; shorten it before generating an avatar video.`
      );
    return {
      partSeconds: Array.from(
        { length: parts },
        (_, index) => avatarAudioPartSeconds(duration2, index)
      )
    };
  }
  async function materializeAvatarAudioSource(options, entry, tempRoot) {
    const localPath = getLocalAssetPath(
      entry.row.id,
      entry.row.projectId,
      entry.row.path
    );
    if (localPath) return localPath;
    if (!entry.row.remoteUrl) {
      throw new Error(
        `avatar audio ${entry.row.id} has neither a desktop source nor a cloud-readable URL`
      );
    }
    const extension = extname(entry.row.filename || "source-audio");
    const outputPath = join(tempRoot, `source${extension || ".audio"}`);
    const response = await options.fetch(entry.row.remoteUrl, {
      signal: options.signal
    });
    if (!response.ok) {
      throw new Error(
        `download avatar audio failed: ${response.status} ${response.statusText}`
      );
    }
    await saveResponseToPath(response, outputPath);
    return outputPath;
  }
  async function splitAvatarAudio(sourcePath, tempRoot, signal) {
    const outputPattern = join(tempRoot, "avatar-audio-part-%03d.mp3");
    await runFfmpeg(
      [
        "-v",
        "error",
        "-i",
        sourcePath,
        "-map",
        "0:a:0",
        "-vn",
        "-c:a",
        "libmp3lame",
        "-b:a",
        "64k",
        "-f",
        "segment",
        "-segment_time",
        String(AVATAR_AUDIO_SEGMENT_SECONDS),
        "-reset_timestamps",
        "1",
        outputPattern
      ],
      signal
    );
    return (await readdir(tempRoot)).filter((name) => /^avatar-audio-part-\d+\.mp3$/.test(name)).sort().map((name) => join(tempRoot, name));
  }
  async function runFfmpeg(args, signal) {
    signal?.throwIfAborted();
    await new Promise((resolve, reject) => {
      const child = spawn(host.getFfmpegPath(), args, {
        stdio: ["ignore", "ignore", "pipe"],
        windowsHide: true
      });
      const stderr = [];
      let settled = false;
      const finish = (error) => {
        if (settled) return;
        settled = true;
        signal?.removeEventListener("abort", onAbort);
        if (error) reject(error);
        else resolve();
      };
      const onAbort = () => {
        child.kill("SIGKILL");
        finish(
          signal?.reason ?? new Error("Avatar audio preparation aborted.")
        );
      };
      signal?.addEventListener("abort", onAbort, { once: true });
      child.stderr.on("data", (chunk) => stderr.push(chunk));
      child.on("error", finish);
      child.on("close", (code) => {
        if (code === 0) finish();
        else {
          const detail = Buffer.concat(stderr).toString("utf8").trim();
          finish(
            new Error(
              detail ? `Avatar audio segmentation failed: ${detail}` : `Avatar audio segmentation exited with code ${code ?? "unknown"}.`
            )
          );
        }
      });
      if (signal?.aborted) onAbort();
    });
  }
  async function uploadDerivedAvatarAudioPart(options, input) {
    const id = randomUUID();
    const filename = `avatar-audio-part-${String(input.index + 1).padStart(2, "0")}.mp3`;
    const persisted = await persistGeneratedAsset({
      assetId: id,
      assetType: "audio",
      filename,
      generate: (outputPath) => copyFile(input.path, outputPath),
      projectId: input.projectId
    });
    if (!persisted.ok) throw new Error(persisted.message);
    const fileStat = await stat(persisted.locator.localPath);
    await requestProject(
      "insert_asset",
      {
        body: {
          durationInSeconds: input.durationInSeconds,
          filename,
          id,
          hidden: true,
          origin: "derived",
          mimeType: "audio/mpeg",
          path: persisted.locator.localPath,
          size: Math.max(1, Math.ceil(fileStat.size / 1024)),
          type: "audio"
        }
      },
      input.projectId
    );
    return id;
  }
  async function validateLocalMedia(options, entry) {
    if (entry.type !== "video" && entry.type !== "audio") return;
    const localPath = getLocalAssetPath(
      entry.row.id,
      entry.row.projectId,
      entry.row.path
    );
    if (!localPath) return;
    const probe = await probeLocalMediaPath(localPath, options.signal);
    if (!probe.ok || (entry.type === "video" ? !probe.video : !probe.audio) || !Number.isFinite(probe.durationInSeconds) || probe.durationInSeconds <= 0) {
      throw new Error(
        `SOURCE_MEDIA_INVALID: Asset ${entry.row.id} cannot be read as valid ${entry.type} media with a known positive duration. Repair or reimport the source before generation.`
      );
    }
    Object.assign(entry.row, {
      durationInSeconds: probe.durationInSeconds,
      hasAudio: probe.audio !== null,
      ...probe.video ? {
        fps: probe.video.fps ?? entry.row.fps ?? 30,
        height: probe.video.height,
        width: probe.video.width
      } : {}
    });
  }
  async function loadMotionGraphicReference(options, assetId) {
    const row = await resolveMemoryAsset(options.projectId, assetId, [
      "motion-graphic"
    ]);
    const code = await readCodeAssetSource({
      assetId: row.id,
      kind: "motion-graphic",
      projectId: options.projectId,
      sourcePath: typeof row.path === "string" ? row.path : void 0
    });
    if (!code.trim())
      throw new Error(`motion-graphic asset ${assetId} has no code`);
    return {
      code,
      id: row.id,
      name: typeof row.name === "string" ? row.name : row.id,
      source: "asset"
    };
  }
  async function uploadLocalAssetForBackend(options, entry, purpose) {
    const localPath = getLocalAssetPath(
      entry.row.id,
      entry.row.projectId,
      entry.row.path
    );
    if (!localPath) return null;
    const filename = entry.row.filename || basename(localPath);
    const contentType = await assetFileMimeType(entry, localPath);
    const upload = await uploadPathForBackend(
      options,
      {
        assetId: entry.row.id,
        assetType: entry.type,
        contentType,
        filename,
        localPath,
        projectId: entry.row.projectId,
        purpose
      },
      true
    );
    entry.row.remoteFileKey = upload.fileKey;
    entry.row.remoteUrl = upload.readUrl;
    return upload.readUrl;
  }
  async function readAssetUploadStatus(options, assetId) {
    options.signal?.throwIfAborted();
    try {
      const asset = await resolveMemoryAsset(
        options.projectId,
        assetId,
        ["audio", "video", "image", "gif", "svg"],
        { allowMissing: true, signal: options.signal }
      );
      if (asset === null)
        return {
          id: assetId,
          name: assetId,
          target: "upload",
          status: "not-found",
          terminal: true,
          ok: false,
          error: "The Asset is no longer in the local Project.",
          guidance: "Follow the latest user instructions; do not recreate or upload a deleted Asset."
        };
      const entry = { row: memoryAssetToRuntimeRow(asset, options.projectId) };
      const localPath = getLocalAssetPath(
        entry.row.id,
        options.projectId,
        entry.row.path
      );
      let source = null;
      try {
        if (localPath) source = await stat(localPath);
      } catch (error2) {
        options.signal?.throwIfAborted();
        const code = error2?.code;
        if (code !== "ENOENT" && code !== "ENOTDIR") throw error2;
        return {
          id: entry.row.id,
          name: entry.row.name ?? entry.row.id,
          target: "upload",
          status: "local-source-unavailable",
          terminal: true,
          ok: false,
          error: error2 instanceof Error ? error2.message : String(error2),
          errorCode: code,
          guidance: "The local source is unavailable. Relink or reimport it before retrying the original operation; track_progress never starts uploads."
        };
      }
      options.signal?.throwIfAborted();
      const key = localPath && source ? sourceKey(
        options,
        entry.row.id,
        localPath,
        source.size,
        source.mtimeMs
      ) : null;
      const states = [...referenceUploads.values()].filter(
        (state) => state.sourceKey === key && (state.status === "uploading" || Date.now() - state.updatedAt <= 3 * 60 * 60 * 1e3)
      ).sort((a, b) => b.updatedAt - a.updatedAt);
      const uploading = states.some((state) => state.status === "uploading");
      const complete = states[0]?.status === "ready";
      const failed = !uploading && states[0]?.status === "failed";
      const error = failed ? states[0]?.error : void 0;
      return {
        id: entry.row.id,
        name: entry.row.name ?? entry.row.id,
        target: "upload",
        status: uploading ? "uploading" : complete ? "ready" : failed ? "failed" : "not-uploading",
        terminal: !uploading,
        ok: uploading || complete,
        ...failed ? { error: error instanceof Error ? error.message : String(error) } : {},
        ...!uploading && !complete ? {
          guidance: "No completed reference upload is recorded for this source. Retry the original operation that needs it; track_progress never starts uploads."
        } : {}
      };
    } catch (error) {
      options.signal?.throwIfAborted();
      throw error;
    }
  }
  async function uploadPathForBackend(options, input, deferReference = false) {
    const fileStat = await stat(input.localPath);
    if (!fileStat.isFile()) {
      throw new Error(
        `recorded local source is not a file: ${input.localPath}`
      );
    }
    if (input.purpose !== "video-translation" || input.assetType !== "video") {
      assertGenerationReferenceSize(input.filename, fileStat.size);
    }
    const execute = async () => {
      const upload2 = await postBackendJson(
        options,
        "/agent-bridge/generation-input-upload",
        {
          assetId: input.assetId,
          assetType: input.assetType,
          contentType: input.contentType,
          filename: input.filename,
          projectId: input.projectId,
          purpose: input.purpose,
          size: fileStat.size
        },
        { signal: options.signal }
      );
      try {
        await host.uploadFile(
          {
            presignedUrl: upload2.presignedUrl,
            localPath: input.localPath,
            contentType: input.contentType,
            size: fileStat.size
          },
          options.signal
        );
      } catch (error) {
        if (options.signal?.aborted) throw error;
        const details = error instanceof Error ? [
          error.message,
          error.cause instanceof Error ? error.cause.message : null
        ].filter(Boolean).join(": ") : String(error);
        throw new Error(
          `Generation input upload failed for ${input.filename}: ${details}`,
          { cause: error }
        );
      }
      return { fileKey: upload2.fileKey, readUrl: upload2.readUrl };
    };
    if (!deferReference || !options.asyncUploadChatId) return execute();
    const key = sourceKey(
      options,
      input.assetId,
      input.localPath,
      fileStat.size,
      fileStat.mtimeMs
    );
    const attemptKey = JSON.stringify([key, input.purpose ?? null]);
    const current = referenceUploads.get(attemptKey);
    if (current?.status === "ready" && current.result && Date.now() - current.updatedAt <= 3 * 60 * 60 * 1e3) {
      return current.result;
    }
    let upload = current;
    if (upload?.status !== "uploading") {
      const now = Date.now();
      for (const [oldKey, state2] of referenceUploads)
        if (state2.status !== "uploading" && now - state2.updatedAt > 3 * 60 * 60 * 1e3)
          referenceUploads.delete(oldKey);
      const state = {
        sourceKey: key,
        status: "uploading",
        updatedAt: now
      };
      state.settled = execute().then(
        (result) => {
          state.result = result;
          state.status = "ready";
          state.updatedAt = Date.now();
        },
        (error) => {
          state.error = error;
          state.status = "failed";
          state.updatedAt = Date.now();
          host.onUploadError?.(error, options.projectId, input.assetId);
        }
      );
      referenceUploads.set(attemptKey, state);
      upload = state;
    }
    const signal = options.signal;
    let timer;
    let stopWaiting;
    try {
      await Promise.race([
        upload.settled,
        new Promise((resolve, reject) => {
          timer = setTimeout(resolve, REFERENCE_UPLOAD_INLINE_WAIT_MS);
          if (!signal) return;
          stopWaiting = () => reject(signal.reason);
          if (signal.aborted) stopWaiting();
          else signal.addEventListener("abort", stopWaiting, { once: true });
        })
      ]);
    } finally {
      clearTimeout(timer);
      if (stopWaiting) signal?.removeEventListener("abort", stopWaiting);
    }
    if (upload.status === "ready" && upload.result) return upload.result;
    if (upload.status === "failed") throw upload.error;
    throw new ToolError(
      "The reference upload is still running; no generation has been submitted.",
      'Use track_progress action="wait" target="upload" assetIds="' + input.assetId + '" and a note to retry the original operation after upload. Follow its registration guidance and end this turn normally. Do not start another upload or repeat this operation while it is uploading.'
    );
  }
  function assertGenerationReferenceSize(filename, size) {
    if (size <= GENERATION_REFERENCE_MAX_BYTES) return;
    throw new Error(
      `generation reference ${filename} is ${Math.ceil(size / 1024 / 1024)} MiB; the Desktop generation reference limit is 50 MiB`
    );
  }
  async function readGenerationReferenceResponse(response, filename) {
    const contentLengthHeader = response.headers.get("content-length");
    const contentLength = Number(contentLengthHeader);
    if (contentLengthHeader !== null && Number.isFinite(contentLength) && contentLength >= 0) {
      assertGenerationReferenceSize(filename, contentLength);
    }
    if (!response.body) {
      const data = Buffer.from(await response.arrayBuffer());
      assertGenerationReferenceSize(filename, data.byteLength);
      return data;
    }
    const reader = response.body.getReader();
    const chunks = [];
    let size = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        assertGenerationReferenceSize(filename, size);
        chunks.push(value);
      }
    } catch (error) {
      await reader.cancel(error).catch(() => void 0);
      throw error;
    } finally {
      reader.releaseLock();
    }
    return Buffer.concat(chunks, size);
  }
  function createVideoRemakeDeps(options, preparation, checkpoint) {
    const deps = {
      supportsMotionTransfer: () => preparation.supportsMotionTransfer(),
      ...preparation.detectCuts ? { detectCuts: preparation.detectCuts } : {},
      ...preparation.listPeople ? { listPeople: preparation.listPeople } : {},
      async resolveSource(assetId) {
        const entry = await resolveMediaAsset(options, assetId, ["video"]);
        if (entry.row.status && entry.row.status !== "ready")
          throw new Error(
            `SOURCE_NOT_READY: Asset ${assetId} is ${entry.row.status}. Wait for processing to finish before remaking it.`
          );
        const path = host.getLocalAssetPath(
          entry.row.id,
          entry.row.projectId,
          entry.row.path
        );
        if (!path)
          throw new Error(
            `Asset ${assetId} has no local file on this computer; import it into the Project first.`
          );
        const [file, probe] = await Promise.all([
          stat(path),
          host.probeLocalMediaPath(path, options.signal)
        ]);
        if (!probe.ok || !probe.video)
          throw new Error(`Asset ${assetId} is not a readable video.`);
        return {
          id: entry.row.id,
          name: entry.row.name || entry.row.filename || basename(path),
          path,
          identity: `${entry.row.id}:${file.size}:${file.mtimeMs}`,
          durationSeconds: probe.durationInSeconds,
          hasAudio: !!probe.audio
        };
      },
      estimate: async ({ chosenModel, ...input }) => {
        if (!chosenModel)
          return postBackendJson(
            options,
            "/api/video-remakes/estimate",
            input,
            { signal: options.signal }
          );
        const { model, prompt } = chosenModel;
        const { access, estimatedCredits } = await createGenerationSkillDeps(
          options
        ).estimateGeneration({
          model,
          params: {
            prompt,
            duration: videoRemakeOutputSeconds(input.frames),
            resolution: input.resolution,
            inputImageCount: input.images,
            referenceVideoDurations: [input.frames / VIDEO_REMAKE_FPS],
            ...input.mode === "object-swap" ? { taskMode: "edit" } : {}
          },
          provider: model,
          type: "video"
        });
        return {
          estimatedCredits,
          breakdown: { planning: 0, video: estimatedCredits },
          videoAccess: access
        };
      },
      create: async (input, estimate) => {
        if (remakeJobs && !checkpoint && input.plan)
          return remakeJobs.submit(
            options,
            input,
            estimate?.estimatedCredits ?? null
          );
        const requestHash = checkpoint?.requestHash ?? videoRemakeKey([options.projectId, input]);
        const signal = options.signal ?? new AbortController().signal;
        let existing;
        try {
          existing = await getBackendJson(
            options,
            `/generation/${input.requestId}`,
            { signal }
          );
        } catch (error) {
          if (!(error instanceof BackendJsonError && error.status === 404))
            throw error;
        }
        if (existing) {
          if (existing.workspaceId !== options.projectId || existing.params?.remakeRequestHash !== requestHash)
            throw new ToolError(
              "This requestId belongs to different generation inputs. Use the original inputs, or a new requestId for an explicitly requested generation."
            );
          if (!checkpoint && ["failed", "cancelled"].includes(existing.status))
            throw new ToolError(
              `The existing remake ${existing.id} ${existing.status}: ${existing.error ?? "unknown error"}`,
              "Use a new requestId only for an explicitly requested retry."
            );
          return {
            jobId: existing.id,
            deduped: true,
            receipt: readVideoRemakeReceipt(existing.params)
          };
        }
        if (checkpoint?.maxCredits !== void 0) {
          const quote = await deps.estimate({
            mode: input.mode,
            frames: videoRemakeFrameCount(
              input.source.durationSeconds,
              input.mode,
              input.model
            ),
            images: input.images.length,
            resolution: input.resolution,
            chosenModel: {
              model: input.model,
              prompt: remakePrompt(input.plan, { model: input.model }).prompt
            }
          });
          if (quote.videoAccess && !quote.videoAccess.canSubmit)
            throw new ToolError(billingBlockMessage(quote.videoAccess), {
              code: quote.videoAccess.blockers[0],
              details: { access: quote.videoAccess }
            });
          if (!Number.isFinite(quote.estimatedCredits) || quote.estimatedCredits < 0 || quote.estimatedCredits > checkpoint.maxCredits)
            throw new ToolError(
              "Automatic remake recovery exceeds the approved credit estimate. No recovery generation was submitted.",
              { code: "REMAKE_RECOVERY_ESTIMATE_EXCEEDED" }
            );
          estimate = { estimatedCredits: quote.estimatedCredits };
        }
        const params = checkpoint?.params ?? await preparation.prepareGeneration(
          { ...input, projectId: options.projectId },
          options,
          signal,
          checkpoint?.stage
        );
        const preparedReceipt = readVideoRemakeReceipt(params);
        const receipt = preparedReceipt ? {
          ...preparedReceipt,
          estimatedCredits: estimate?.estimatedCredits ?? preparedReceipt.estimatedCredits
        } : void 0;
        const submissionParams = {
          ...params,
          ...receipt ? { remakeReceipt: receipt } : {},
          remakeRequestHash: requestHash
        };
        await checkpoint?.prepared(submissionParams);
        const result = await submitGeneration(
          {
            ...options,
            signal
          },
          {
            idempotencyKey: input.requestId,
            projectId: options.projectId,
            name: input.name,
            type: "video",
            model: input.model ?? VIDEO_REMAKE_DEFAULT_MODEL,
            provider: input.model ?? "seedance2",
            params: submissionParams,
            source: {
              client: "desktop-agent-skill",
              entrypoint: "submit_video_remake",
              skill: "video-remake"
            }
          },
          checkpoint?.outputAssetId
        );
        if (result.deduped) {
          const accepted = await getBackendJson(options, `/generation/${result.jobId}`, { signal });
          if (accepted.workspaceId !== options.projectId || accepted.params?.remakeRequestHash !== requestHash)
            throw new ToolError(
              "This requestId was accepted with different generation inputs. Track the original job; do not resubmit automatically."
            );
          return {
            ...result,
            receipt: readVideoRemakeReceipt(accepted.params)
          };
        }
        return { ...result, ...receipt ? { receipt } : {} };
      }
    };
    return deps;
  }
  async function resolveMediaAsset(options, assetId, types) {
    const asset = await resolveMemoryAsset(options.projectId, assetId, types);
    return {
      row: memoryAssetToRuntimeRow(asset, options.projectId),
      type: asset.type
    };
  }
  function memoryAssetToRuntimeRow(asset, projectId) {
    return {
      ...typeof asset.duration === "number" ? {
        // Keep invalid external values for the caller's domain validation.
        durationInSeconds: Number.isFinite(asset.duration) ? convertMicrosecondsToSeconds(
          convertNumberToMicroseconds(asset.duration)
        ) : asset.duration
      } : {},
      ...typeof asset.filename === "string" ? { filename: asset.filename } : {},
      ...typeof asset.fps === "number" || asset.fps === null ? { fps: asset.fps } : {},
      ...typeof asset.hasAudio === "boolean" ? { hasAudio: asset.hasAudio } : {},
      ...typeof asset.height === "number" ? { height: asset.height } : {},
      id: asset.id,
      ...typeof asset.mimeType === "string" ? { mimeType: asset.mimeType } : {},
      ...typeof asset.name === "string" ? { name: asset.name } : {},
      ...typeof asset.path === "string" ? { path: asset.path } : {},
      projectId,
      ...typeof asset.status === "string" ? { status: asset.status } : {},
      ...typeof asset.sizeBytes === "number" ? { size: Math.ceil(asset.sizeBytes / 1024) } : {},
      ...typeof asset.width === "number" ? { width: asset.width } : {}
    };
  }
  async function resolveMemoryAsset(projectId, assetId, types, options) {
    const args = {
      asset: assetId,
      types: [...types],
      ...options?.allowMissing ? { allowMissing: true } : {}
    };
    const asset = await (options ? requestProject("resolve_asset", args, projectId, options.signal) : requestProject("resolve_asset", args, projectId));
    if (asset === null && options?.allowMissing) return null;
    if (!asset || typeof asset.id !== "string" || typeof asset.type !== "string" || !types.includes(asset.type)) {
      throw new Error(`Renderer returned an invalid Asset for ${assetId}.`);
    }
    return asset;
  }
  return {
    createAgentSkillDeps,
    createGenerationSkillDeps,
    readAssetUploadStatus,
    listVideoTranslationLanguages,
    prepareAvatarAudio,
    readRemakePreparation: async (options, jobId) => {
      if (!remakeJobs) return null;
      let local;
      try {
        local = await remakeJobs.read({ ...options, sessionId: "" }, jobId);
      } catch (error) {
        if (!(error instanceof InvalidRemakePreparationRecordError))
          throw error;
        if (host.onRemakeError)
          host.onRemakeError(error, options.projectId, jobId);
        else console.error("[VideoRemake] Invalid saved preparation", error);
        return null;
      }
      return local;
    }
  };
}
async function askGenerationBatchApproval(options, request) {
  const value = await options.askUser({
    details: request.units.map(
      (unit) => `- ${unit.title} (${unit.tool.replace("submit_", "")}): ~${unit.estimatedCredits} credits`
    ).join("\n"),
    header: "Approve this generation batch?",
    id: randomUUID(),
    metadata: {
      batch: JSON.stringify(request),
      kind: GENERATION_BATCH_METADATA_KIND
    },
    options: [
      {
        description: "Start every job in this batch.",
        label: "Allow",
        value: GENERATION_BATCH_APPROVE_ALL_OPTION_VALUE
      },
      {
        description: "Start none of these jobs.",
        label: "Deny",
        value: SKILL_GUARD_CANCEL_OPTION_VALUE
      }
    ],
    question: `${request.purpose}
${request.units.length} jobs, about ${request.estimatedCredits} credits in total. Billing follows actual usage.`
  });
  const decision = parseGenerationBatchAnswer(value, request);
  if (!decision)
    throw new ToolError(
      "The batch confirmation returned an answer it does not offer, so no jobs were started.",
      GENERATION_CONFIRMATION_INCOMPLETE_HINT
    );
  return decision;
}
async function askSkillGuard(options, input) {
  const value = await options.askUser({
    header: SKILL_GUARD_TITLES[input.skill],
    id: randomUUID(),
    metadata: {
      displayFields: JSON.stringify(input.displayFields ?? []),
      kind: SKILL_GUARD_METADATA_KIND,
      ...input.operation ? { operation: input.operation } : {},
      prompt: input.prompt,
      skill: input.skill,
      ...input.creditEstimate ? { creditEstimate: input.creditEstimate } : {}
    },
    options: [
      {
        description: "Run this generation once.",
        label: "Allow once",
        value: SKILL_GUARD_ALLOW_OPTION_VALUE
      },
      {
        description: "Don't run.",
        label: "Cancel",
        value: SKILL_GUARD_CANCEL_OPTION_VALUE
      }
    ],
    question: input.prompt
  });
  if (value === SKILL_GUARD_ALLOW_OPTION_VALUE)
    return { kind: "allow" };
  if (value === SKILL_GUARD_CANCEL_OPTION_VALUE)
    return { kind: "deny" };
  if (value.startsWith(SKILL_GUARD_ADJUST_OPTION_PREFIX)) {
    return {
      feedback: value.slice(SKILL_GUARD_ADJUST_OPTION_PREFIX.length),
      kind: "adjust"
    };
  }
  return { kind: "deny" };
}
function formatAcceptedGenerationPricing(result) {
  const pricing = result.acceptedPricing;
  const estimate = pricing ? `Accepted job estimate: ${pricing.estimatedCredits} credits; pricing policy: ${pricing.pricingPolicyId}. Final usage may differ.` : "Accepted job estimate: unavailable.";
  const receipt = result.deduped ? `${estimate} Reused existing job; no new generation was submitted.` : estimate;
  return result.waitingForSlot ? `Queued: this job is accepted and starts automatically when another generation finishes. ${receipt}` : receipt;
}
const WAIT_EFFECT = {
  "bounded-wait": "waits up to 45 seconds within this turn, then returns the status",
  "status-only": "returns the current status immediately, as status does",
  wake: "registers that follow-up and returns immediately"
};
function formatProgressFollowUp(host, selector) {
  const onFinish = host === "wake" ? "a new turn starts in this conversation only if a follow-up is registered for it" : "nothing on this connection starts a new turn; the conversation continues with the user's next message";
  return `When this work finishes, ${onFinish}.
track_progress ${selector}: action="status" returns the current status; action="wait" ${WAIT_EFFECT[host]}.`;
}
const PROGRESS_FOLLOW_UP_REGISTERED = "Follow-up registered: when this work finishes, a new turn starts in this conversation with its final status and any note passed to wait.";
function canonicalVoiceId(provider, voiceId) {
  if (provider === "doubao") return resolveDoubaoVoiceId(voiceId);
  if (provider === "elevenlabs") return resolveElevenlabsVoiceId(voiceId);
  return voiceId;
}
async function resolveTtsVoiceSelection(input, resolveReference) {
  if (input.voiceRef !== void 0) {
    if (!resolveReference) {
      throw new ToolError(
        "Voice reference resolution is unavailable in this runtime."
      );
    }
    const resolved = await resolveReference({ voiceRef: input.voiceRef });
    if (input.provider !== void 0 && input.provider !== resolved.provider || input.voiceId !== void 0 && canonicalVoiceId(resolved.provider, input.voiceId) !== canonicalVoiceId(resolved.provider, resolved.voiceId)) {
      throw new ToolError(
        "voiceRef conflicts with provider or voiceId. Copy the selected entry's voiceRef from manage_voice action=list use=tts and omit provider and voiceId.",
        { code: "VOICE_SELECTION_CONFLICT" }
      );
    }
    return resolved;
  }
  if (!input.provider || !input.voiceId?.trim()) {
    throw new ToolError(
      "Provide voiceRef, or both provider and voiceId from manage_voice action=list use=tts."
    );
  }
  return { provider: input.provider, voiceId: input.voiceId };
}
const LIPSYNC_PRESERVE_TOLERANCE_SECONDS = 0.25;
const LIPSYNC_MAX_DURATION_RATIO = 1.15;
function lipsyncDurationIssue(videoSeconds, audioSeconds, policy) {
  if (typeof videoSeconds !== "number" || !Number.isFinite(videoSeconds) || videoSeconds <= 0 || typeof audioSeconds !== "number" || !Number.isFinite(audioSeconds) || audioSeconds <= 0) {
    return {
      code: "LIPSYNC_DURATION_UNAVAILABLE",
      message: "Both video and final speech audio need measured positive durations."
    };
  }
  const preserve = policy === "preserve-video";
  const lower = preserve ? Math.max(0, videoSeconds - LIPSYNC_PRESERVE_TOLERANCE_SECONDS) : videoSeconds / LIPSYNC_MAX_DURATION_RATIO;
  const upper = preserve ? videoSeconds + LIPSYNC_PRESERVE_TOLERANCE_SECONDS : videoSeconds * LIPSYNC_MAX_DURATION_RATIO;
  if (audioSeconds >= lower && audioSeconds <= upper) return;
  return {
    code: "LIPSYNC_DURATION_MISMATCH",
    message: `Video ${videoSeconds}s, final audio ${audioSeconds}s. ${preserve ? "preserve-video supports a difference of at most 0.25s" : "ChatCut's conservative allow-adjustment limit is longer/shorter <= 1.15 (not a verified provider formula)"}; allowed audio range for this video: ${lower}s–${upper}s. Adapt the actual media before retrying. Explain material footage or duration changes and respect the user's preservation requirements; do not truncate approved dialogue.`
  };
}
function lipsyncSourceAudioIssue(hasAudio) {
  if (hasAudio !== false) return;
  return {
    code: "LIPSYNC_SOURCE_AUDIO_REQUIRED",
    message: "The source video has no audio track. Lip sync uses the video's original speech to find who is speaking and when; use a version of the clip that keeps its original audio."
  };
}
const PREPARE_CONCURRENCY = 4;
const SUBMIT_CONCURRENCY = 2;
const CHARGES_PAGE_SIZE = 100;
class GenerationBatchConflictError extends ToolError {
}
function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}
function validateGenerationBatchEntries(entries, schemas) {
  const seen = /* @__PURE__ */ new Set();
  const problems = [];
  const valid = [];
  for (const entry of entries) {
    if (seen.has(entry.id)) {
      problems.push(`${entry.id}: entry ids must be unique`);
      continue;
    }
    seen.add(entry.id);
    const tool = entry.tool;
    const parsed = schemas[tool].strict().safeParse(entry.input);
    if (!parsed.success) {
      problems.push(
        `${entry.id} (${tool}): ${parsed.error.issues.map(
          (issue) => `${issue.path.length ? `${issue.path.join(".")}: ` : ""}${issue.message}`
        ).join("; ")}`
      );
      continue;
    }
    valid.push({
      args: parsed.data,
      id: entry.id,
      input: entry.input,
      tool
    });
  }
  if (problems.length) {
    throw new ToolError(
      `No jobs were started. Fix these entries and submit the batch again:
${problems.map((problem) => `- ${problem}`).join("\n")}`
    );
  }
  return valid;
}
function assertGenerationBatchSize(entries) {
  const unitCount = entries.reduce(
    (total, entry) => total + (entry.tool === "submit_image" ? entry.args.count ?? 1 : 1),
    0
  );
  if (unitCount > GENERATION_BATCH_MAX_UNITS) {
    throw new ToolError(
      `This batch has ${unitCount} jobs; one batch can hold at most ${GENERATION_BATCH_MAX_UNITS}. Split it into smaller batches, each with its own approval.`
    );
  }
}
async function prepareGenerationBatchUnits({
  chatId,
  entries,
  prepareEntry: prepareEntry2,
  projectId,
  requestId,
  signal
}) {
  const prepared = await runBounded(
    entries.map((entry) => async () => {
      try {
        return {
          entry,
          ok: true,
          value: await prepareEntry2(entry)
        };
      } catch (error) {
        signal?.throwIfAborted();
        return { entry, error, ok: false };
      }
    }),
    PREPARE_CONCURRENCY,
    void 0,
    signal
  );
  const failures = prepared.flatMap(
    (result) => result.ok ? [] : [
      `${result.entry.id} (${result.entry.tool}): ${errorMessage(result.error)}`
    ]
  );
  if (failures.length) {
    throw new ToolError(
      `No jobs were started and nothing was shown to the user, because these entries could not be prepared or priced:
${failures.map((failure) => `- ${failure}`).join("\n")}`,
      "Fix or remove the failing entries, then submit the batch again."
    );
  }
  return prepared.flatMap((result) => {
    if (!result.ok) return [];
    const { entry, value } = result;
    const fingerprint = contentFingerprint(entry.tool, entry.input);
    return value.jobs.map((job, index) => {
      const id = value.jobs.length > 1 ? `${entry.id}/${index + 1}` : entry.id;
      return {
        balance: value.balance,
        entryId: entry.id,
        estimatedCredits: value.estimatedCredits,
        facts: value.jobs.length > 1 ? {
          ...value.facts,
          copy: { count: value.jobs.length, index: index + 1 }
        } : value.facts,
        fingerprint,
        id,
        name: job.name,
        policyId: value.policyId,
        pricingVersion: value.pricingVersion,
        request: job.request,
        title: value.title,
        tool: entry.tool,
        unitKey: stableUuid([
          "generation-batch",
          1,
          projectId,
          chatId,
          requestId,
          id,
          fingerprint
        ])
      };
    });
  });
}
async function runGenerationBatch({
  args,
  ports,
  signal,
  units
}) {
  const approval = await approveUnits(ports, args, units);
  const alreadySubmitted = units.filter((unit) => {
    const record2 = approval.previous.get(unit.unitKey);
    return record2?.status === "submitted";
  });
  const approvedKeys = new Set(approval.approved.map((unit) => unit.unitKey));
  const skippedKeys = new Set(approval.skipped.map((unit) => unit.unitKey));
  const toSubmit = units.filter((unit) => {
    if (skippedKeys.has(unit.unitKey)) return false;
    const status = approval.previous.get(unit.unitKey)?.status;
    return status === "approved" || status === "unknown" || approvedKeys.has(unit.unitKey);
  });
  const jobIdOf = (unit) => approval.previous.get(unit.unitKey)?.jobId ?? unit.unitKey;
  const outcomes = /* @__PURE__ */ new Map();
  let aborted;
  try {
    await runBounded(
      toSubmit.map((unit) => async () => {
        const outcome = await submitUnit(ports, unit, jobIdOf(unit));
        if (approval.recovering.has(unit.unitKey) && outcome.status === "failed")
          outcome.status = "unknown";
        outcomes.set(unit.unitKey, outcome);
      }),
      SUBMIT_CONCURRENCY,
      void 0,
      signal
    );
  } catch (error) {
    aborted = error;
  }
  if (ports.ledger) {
    await ports.ledger.transact(async (ledger) => ({
      ledger: recordOutcomes(ledger, outcomes),
      result: void 0
    })).catch(() => void 0);
  }
  if (aborted) throw aborted;
  const receipt = units.map((unit) => {
    const outcome = outcomes.get(unit.unitKey);
    if (outcome) return outcome;
    if (alreadySubmitted.includes(unit))
      return {
        estimatedCredits: unit.estimatedCredits,
        id: unit.id,
        jobId: jobIdOf(unit),
        status: "submitted",
        tool: unit.tool
      };
    if (approval.previous.get(unit.unitKey)?.status === "unknown" || skippedKeys.has(unit.unitKey) && approval.previous.get(unit.unitKey)?.status === "approved")
      return {
        estimatedCredits: unit.estimatedCredits,
        error: "The original submit may have started; recovery at the current quote was not approved.",
        id: unit.id,
        jobId: jobIdOf(unit),
        status: "unknown",
        tool: unit.tool
      };
    return {
      estimatedCredits: unit.estimatedCredits,
      id: unit.id,
      status: "skipped",
      tool: unit.tool
    };
  });
  return batchResult(
    ports,
    args.requestId,
    approval,
    receipt,
    units.find((unit) => unit.balance !== void 0)?.balance
  );
}
async function approveUnits(ports, args, units) {
  const ask = ports.ask;
  const ledgerPort = ports.ledger;
  let ledgerError;
  let reserving = false;
  let state;
  if (ledgerPort) {
    try {
      state = await ledgerPort.transact(async (stored) => {
        assertBatchContent(stored, args.requestId, units);
        let ledger = await reconcileSubmissions(
          stored,
          new Set(units.map((unit) => unit.unitKey)),
          ports.readCharges
        );
        const known = new Map(ledger.units.map((unit) => [unit.unitKey, unit]));
        const recovering2 = new Set(
          units.filter((unit) => {
            const status = known.get(unit.unitKey)?.status;
            return status === "approved" || status === "unknown";
          }).map((unit) => unit.unitKey)
        );
        const pending2 = units.filter((unit) => {
          const record2 = known.get(unit.unitKey);
          return !record2 || record2.status === "rejected" || (record2.status === "approved" || record2.status === "unknown") && unit.estimatedCredits > record2.estimatedCredits;
        });
        const requiresConfirmation = pending2.some(
          (unit) => ledger.declined.includes(unit.fingerprint) || known.has(unit.unitKey) && unit.estimatedCredits > known.get(unit.unitKey).estimatedCredits
        );
        const hostApproved2 = pending2.length > 0 && !requiresConfirmation && pending2.every(
          (unit) => generationBatchGuardedSkill(unit.tool) === null
        );
        const autoApproved = hostApproved2 || pending2.length > 0 && ask !== void 0 && pending2.every((unit) => {
          const prior = known.get(unit.unitKey);
          return prior !== void 0 && !ledger.declined.includes(unit.fingerprint) && prior.status === "rejected" && unit.estimatedCredits <= prior.estimatedCredits;
        });
        if (autoApproved || pending2.length > 0 && !ask && !requiresConfirmation) {
          reserving = true;
          ledger = recordUnits(ledger, pending2, {
            approvedBy: autoApproved && !hostApproved2 ? known.get(pending2[0].unitKey).approvedBy : "host",
            requestId: args.requestId,
            status: "approved"
          });
        }
        return {
          ...ledger === stored ? {} : { ledger },
          result: {
            autoApproved,
            hostApproved: hostApproved2,
            pending: pending2,
            previous: new Map(
              ledger.units.filter((unit) => known.has(unit.unitKey)).map((unit) => [unit.unitKey, unit])
            ),
            recovering: recovering2,
            requiresConfirmation
          }
        };
      });
    } catch (error) {
      if (error instanceof GenerationBatchConflictError) throw error;
      if (reserving)
        throw new ToolError(
          `The approval could not be saved with this chat, so no jobs were started: ${errorMessage(error)}`,
          GENERATION_CONFIRMATION_INCOMPLETE_HINT
        );
      ledgerError = errorMessage(error);
    }
  }
  const ledgerAvailable = Boolean(ledgerPort) && ledgerError === void 0;
  const unrecorded = ledgerError === void 0 ? {} : { ledgerError };
  let previous = state?.previous ?? /* @__PURE__ */ new Map();
  const recovering = state?.recovering ?? /* @__PURE__ */ new Set();
  const pending = state?.pending ?? units;
  const hostApproved = state?.hostApproved || !ledgerPort && pending.every((unit) => generationBatchGuardedSkill(unit.tool) === null);
  if (!ask && (state?.requiresConfirmation || ledgerError))
    throw new ToolError(
      "This batch requires confirmation, but this route cannot request it. No jobs were started.",
      GENERATION_CONFIRMATION_INCOMPLETE_HINT
    );
  if (pending.length === 0 || state?.autoApproved || hostApproved || !ask)
    return {
      approved: pending,
      approvedBy: pending.length === 0 || state?.autoApproved && !hostApproved ? "previous" : "host",
      previous,
      recovering,
      skipped: [],
      ...unrecorded
    };
  const request = {
    estimatedCredits: sumCredits(pending.map((unit) => unit.estimatedCredits)),
    purpose: args.purpose,
    ...state?.requiresConfirmation || ledgerError ? { requiresConfirmation: true } : {},
    units: pending.map(cardUnit)
  };
  let decision;
  try {
    decision = await ask(request);
  } catch (error) {
    if (error instanceof ToolError) throw error;
    throw new ToolError(
      `Generation confirmation failed: ${errorMessage(error)}`,
      GENERATION_CONFIRMATION_INCOMPLETE_HINT
    );
  }
  const approvedIds = new Set(
    decision.kind === "approve" ? decision.unitIds : []
  );
  const approved = pending.filter((unit) => approvedIds.has(unit.id));
  const skipped = pending.filter((unit) => !approvedIds.has(unit.id));
  if (ledgerPort && ledgerAvailable) {
    try {
      previous = await ledgerPort.transact(async (stored) => {
        assertBatchContent(stored, args.requestId, units);
        let ledger = recordDeclined(stored, skipped);
        ledger = recordUnits(ledger, approved, {
          approvedBy: "card",
          requestId: args.requestId,
          status: "approved"
        });
        if (decision.kind === "approve")
          ledger = recordUnits(ledger, skipped, {
            approvedBy: "card",
            requestId: args.requestId,
            status: "skipped"
          });
        return {
          ledger,
          result: new Map(ledger.units.map((unit) => [unit.unitKey, unit]))
        };
      });
    } catch (error) {
      if (decision.kind === "approve")
        throw new ToolError(
          `The approval could not be saved with this chat, so no jobs were started: ${errorMessage(error)}`,
          GENERATION_CONFIRMATION_INCOMPLETE_HINT
        );
    }
  }
  if (decision.kind === "deny") throw new ToolError(GENERATION_DENIED_MESSAGE);
  if (decision.kind === "adjust")
    throw new ToolError(
      generationAdjustMessage(decision.feedback),
      GENERATION_ADJUST_HINT
    );
  return {
    approved,
    approvedBy: "card",
    previous,
    recovering,
    skipped,
    ...unrecorded
  };
}
function assertBatchContent(ledger, requestId, units) {
  const prior = ledger.units.filter((unit) => unit.requestId === requestId);
  const known = new Set(prior.map((unit) => unit.unitKey));
  if (prior.length && units.some((unit) => !known.has(unit.unitKey)))
    throw new GenerationBatchConflictError(
      "This requestId already identifies different generation content. No jobs were started. Reuse the original entries to recover that batch, or use a new requestId for new work."
    );
}
async function reconcileSubmissions(ledger, requested, readCharges) {
  const open2 = ledger.units.filter(
    (unit) => requested.has(unit.unitKey) && (unit.status === "approved" || unit.status === "unknown")
  ).map((unit) => unit.jobId);
  if (open2.length === 0 || !readCharges) return ledger;
  try {
    const accepted = /* @__PURE__ */ new Set();
    for (let start = 0; start < open2.length; start += CHARGES_PAGE_SIZE) {
      const charges = await readCharges(
        open2.slice(start, start + CHARGES_PAGE_SIZE)
      );
      for (const { jobId } of charges) accepted.add(jobId);
    }
    return accepted.size ? {
      ...ledger,
      units: ledger.units.map(
        (unit) => requested.has(unit.unitKey) && accepted.has(unit.jobId) && (unit.status === "approved" || unit.status === "unknown") ? { ...unit, status: "submitted" } : unit
      )
    } : ledger;
  } catch {
    return ledger;
  }
}
function recordUnits(ledger, units, {
  approvedBy,
  requestId,
  status
}) {
  const known = new Map(ledger.units.map((unit) => [unit.unitKey, unit]));
  const approvedAt = (/* @__PURE__ */ new Date()).toISOString();
  const recorded = units.filter((unit) => {
    const record2 = known.get(unit.unitKey);
    return !record2 || record2.status === "rejected" || record2.status === "approved" && status === "approved" || record2.status === "unknown" && status === "approved";
  }).map((unit) => {
    const previous = known.get(unit.unitKey);
    const retry = previous?.status === "rejected" && status === "approved";
    const attempt = (previous?.attempt ?? 1) + (retry ? 1 : 0);
    return {
      approvedAt,
      approvedBy,
      attempt,
      estimatedCredits: Math.max(
        unit.estimatedCredits,
        previous?.status === "approved" || previous?.status === "unknown" ? previous.estimatedCredits : 0
      ),
      jobId: retry ? stableUuid([unit.unitKey, attempt]) : previous?.jobId ?? unit.unitKey,
      requestId,
      status: previous?.status === "unknown" ? "unknown" : status,
      tool: unit.tool,
      unitId: unit.id,
      unitKey: unit.unitKey
    };
  });
  if (!recorded.length) return ledger;
  const replacements = new Map(recorded.map((unit) => [unit.unitKey, unit]));
  return {
    ...ledger,
    units: [
      ...ledger.units.map((unit) => replacements.get(unit.unitKey) ?? unit),
      ...recorded.filter((unit) => !known.has(unit.unitKey))
    ]
  };
}
function recordDeclined(ledger, units) {
  const declined = new Set(ledger.declined);
  const before = declined.size;
  for (const unit of units) declined.add(unit.fingerprint);
  return declined.size === before ? ledger : { ...ledger, declined: [...declined] };
}
function recordOutcomes(ledger, outcomes) {
  return {
    ...ledger,
    units: ledger.units.map((unit) => {
      const outcome = outcomes.get(unit.unitKey);
      if (!outcome || outcome.jobId !== unit.jobId || unit.status === "submitted" && outcome.status !== "submitted")
        return unit;
      return {
        ...unit,
        status: outcome.status === "submitted" ? "submitted" : outcome.status === "unknown" ? "unknown" : "rejected"
      };
    })
  };
}
async function submitUnit(ports, unit, jobId) {
  const base = {
    estimatedCredits: unit.estimatedCredits,
    id: unit.id,
    tool: unit.tool
  };
  try {
    const result = await ports.submit(unit, jobId);
    return {
      ...base,
      ...result.deduped ? { deduped: true } : {},
      ...readMediaFolderReceipt(result),
      jobId: result.jobId,
      status: "submitted"
    };
  } catch (error) {
    if (ports.isUnknownSubmitOutcome?.(error))
      return { ...base, error: errorMessage(error), jobId, status: "unknown" };
    const code = error && typeof error === "object" && "code" in error ? error.code : void 0;
    return {
      ...base,
      error: errorMessage(error),
      ...typeof code === "string" ? { errorCode: code } : {},
      jobId,
      status: "failed"
    };
  }
}
function cardUnit(unit) {
  return {
    estimatedCredits: unit.estimatedCredits,
    facts: unit.facts,
    id: unit.id,
    title: unit.title,
    tool: unit.tool
  };
}
function batchResult(ports, requestId, approval, receipt, balance) {
  const submitted = receipt.filter((unit) => unit.status === "submitted");
  const failed = receipt.filter((unit) => unit.status === "failed");
  const unknown2 = receipt.filter((unit) => unit.status === "unknown");
  const skipped = receipt.filter((unit) => unit.status === "skipped");
  const jobIds = submitted.flatMap((unit) => unit.jobId ? [unit.jobId] : []);
  const estimatedCredits = sumCredits(
    submitted.map((unit) => unit.estimatedCredits)
  );
  const lines = [
    `Generation batch ${requestId}: ${submitted.length} submitted, ${skipped.length} skipped by the user, ${failed.length} failed, ${unknown2.length} unknown. Estimated ~${estimatedCredits} credits for the submitted jobs; billing follows actual usage.`,
    ...receipt.map((unit) => {
      const kind = unit.tool.replace("submit_", "");
      if (unit.status === "submitted")
        return `- ${unit.id} (${kind}): submitted${unit.deduped ? " earlier" : ""}, jobId ${toPrefixId(unit.jobId)}${unit.folder ? `, folder ${describeMediaFolder(unit)}` : ""}`;
      if (unit.status === "skipped")
        return `- ${unit.id} (${kind}): skipped by the user`;
      if (unit.status === "unknown")
        return `- ${unit.id} (${kind}): outcome unknown, jobId ${toPrefixId(unit.jobId)}: ${unit.error}`;
      return `- ${unit.id} (${kind}): not started${unit.errorCode ? ` (${unit.errorCode})` : ""}: ${unit.error}`;
    })
  ];
  if (balance !== void 0)
    lines.push(`Admission balance before this batch: ${balance} credits.`);
  if (jobIds.length)
    lines.push(ports.waitGuidance(jobIds.map(toPrefixId).join(",")));
  if (skipped.length)
    lines.push(
      "The user skipped some jobs. Do not submit them again unless the user asks for them; then submit them as a new batch with a new requestId."
    );
  if (failed.length)
    lines.push(
      "Jobs that did not start cost nothing. To retry them later, call submit_generation_batch again with the same requestId and entries. A retry asks again if its current quote is higher than the approved quote; skipped jobs stay skipped and started jobs are not repeated."
    );
  if (unknown2.length)
    lines.push(
      "Jobs with an unknown outcome may have started. Check their jobIds with track_progress before anything else, and never submit them again as new work."
    );
  if (approval.ledgerError)
    lines.push(
      `This chat's approval record could not be read, so this batch required a fresh confirmation: ${approval.ledgerError}`
    );
  const result = {
    content: [{ text: lines.join("\n"), type: "text" }],
    structuredContent: {
      approvedBy: approval.approvedBy,
      ...balance === void 0 ? {} : { balance },
      batchId: requestId,
      estimatedCredits,
      jobIds,
      type: "generation-batch",
      units: receipt
    }
  };
  return submitted.length === 0 && unknown2.length === 0 && failed.length > 0 ? { ...result, isError: true } : result;
}
function contentFingerprint(tool, input) {
  return createHash("sha256").update(canonicalJson({ input, tool })).digest("hex");
}
function canonicalJson(value) {
  return JSON.stringify(sortKeys(value));
}
function sortKeys(value) {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value).filter(([, item]) => item !== void 0).sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0).map(([key, item]) => [key, sortKeys(item)])
  );
}
function stableUuid(identity) {
  const hex = createHash("sha256").update(JSON.stringify(identity)).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
const BATCH_TOOL_SCHEMAS = {
  submit_image: submitImage.schema,
  submit_music: submitMusic.schema,
  submit_sound: submitSound.schema,
  submit_video: submitVideo.schema,
  submit_voice: submitVoice.schema
};
function submitGenerationBatchTool(source) {
  return defineSkillTool(
    submitGenerationBatch.surfaces,
    submitGenerationBatch.name,
    submitGenerationBatch.description,
    submitGenerationBatch.schema.shape,
    async (args, extra) => {
      const input = await resolveToolInput(source, extra);
      const signal = extra?.signal;
      const entries = validateGenerationBatchEntries(
        args.entries,
        BATCH_TOOL_SCHEMAS
      );
      assertGenerationBatchSize(entries);
      const units = await prepareGenerationBatchUnits({
        chatId: input.chatId ?? null,
        entries,
        prepareEntry: (entry) => prepareEntry(input, entry),
        projectId: input.projectId,
        requestId: args.requestId,
        signal
      });
      return runGenerationBatch({
        args,
        ports: {
          ask: input.deps.askGenerationBatch,
          isUnknownSubmitOutcome: (error) => error instanceof PendingGenerationSubmitError,
          ledger: input.deps.generationBatchLedger,
          readCharges: input.deps.readGenerationCharges,
          submit: (unit, jobId) => input.deps.submit({
            ...unit.request,
            expectedPricingPolicyId: unit.policyId,
            expectedPricingVersion: unit.pricingVersion,
            idempotencyKey: jobId,
            name: unit.name,
            recoverExistingPending: true
          }),
          waitGuidance: (jobIds) => waitGuidance(jobIds, Boolean(input.asyncProgress))
        },
        signal,
        units
      });
    }
  );
}
async function prepareEntry(input, entry) {
  const common = { projectId: input.projectId, sessionId: input.sessionId };
  switch (entry.tool) {
    case "submit_image": {
      const args = entry.args;
      const built = await buildImageGeneration(input, args);
      const quote = built.quote;
      return {
        balance: quote.balance,
        estimatedCredits: quote.estimatedCredits,
        facts: built.facts,
        jobs: Array.from({ length: built.count }, (_, index) => ({
          name: built.jobName(index),
          request: {
            ...common,
            folder: args.folder,
            model: args.model,
            params: {
              ...built.params,
              ...built.refs.length ? { referenceImages: built.refs } : {}
            },
            provider: built.provider,
            source: GENERATION_SOURCES.image,
            submission: built.submission,
            type: "image"
          }
        })),
        policyId: quote.billingPricing.policyId,
        pricingVersion: quote.pricingVersion,
        title: generationName(args.name, args.prompt, "Image")
      };
    }
    case "submit_video": {
      const args = entry.args;
      const built = await buildVideoGeneration(input, args);
      const quote = built.quote;
      return {
        balance: quote.balance,
        estimatedCredits: quote.estimatedCredits,
        facts: built.facts,
        jobs: [
          {
            name: built.name,
            request: {
              ...common,
              folder: args.folder,
              model: built.model,
              params: built.params,
              provider: built.model,
              source: GENERATION_SOURCES.video,
              submission: built.submission,
              type: "video"
            }
          }
        ],
        policyId: quote.billingPricing.policyId,
        pricingVersion: quote.pricingVersion,
        title: built.name
      };
    }
    case "submit_music": {
      const args = entry.args;
      const built = buildMusicGeneration(args);
      const quote = await requireGenerationQuote(input.deps, {
        model: built.model,
        params: built.params,
        provider: "mureka",
        type: "music"
      });
      return {
        balance: quote.balance,
        estimatedCredits: quote.estimatedCredits,
        facts: {},
        jobs: [
          {
            name: built.name,
            request: {
              ...common,
              folder: args.folder,
              model: built.model,
              params: built.params,
              provider: "mureka",
              source: GENERATION_SOURCES.music,
              type: "music"
            }
          }
        ],
        policyId: quote.billingPricing.policyId,
        pricingVersion: quote.pricingVersion,
        title: built.name
      };
    }
    case "submit_sound": {
      const args = entry.args;
      const built = buildSoundGeneration(args);
      const quote = await requireGenerationQuote(input.deps, {
        model: SOUND_EFFECT_MODEL,
        params: built.params,
        provider: "elevenlabs",
        type: "sound"
      });
      return {
        balance: quote.balance,
        estimatedCredits: quote.estimatedCredits,
        facts: args.durationSeconds === void 0 ? {} : { durationSeconds: args.durationSeconds },
        jobs: [
          {
            name: built.name,
            request: {
              ...common,
              folder: args.folder,
              model: SOUND_EFFECT_MODEL,
              params: built.params,
              provider: "elevenlabs",
              source: GENERATION_SOURCES.sound,
              type: "sound"
            }
          }
        ],
        policyId: quote.billingPricing.policyId,
        pricingVersion: quote.pricingVersion,
        title: built.name
      };
    }
    case "submit_voice": {
      const args = entry.args;
      const built = await buildVoiceGeneration(input, args);
      const quote = built.quote;
      return {
        balance: quote.balance,
        estimatedCredits: quote.estimatedCredits,
        facts: {},
        jobs: [
          {
            name: built.name,
            request: {
              ...common,
              folder: args.folder,
              model: built.model,
              params: built.params,
              provider: built.provider,
              source: GENERATION_SOURCES.voice,
              type: "voice"
            }
          }
        ],
        policyId: quote.billingPricing.policyId,
        pricingVersion: quote.pricingVersion,
        title: built.name
      };
    }
  }
}
const HOST_INPUT_FIELDS = /* @__PURE__ */ new Set([
  "projectId",
  "timelineId",
  "requestId",
  "sessionId",
  "runtimeSource",
  "source",
  "generationAttribution",
  "confirmationMode",
  "invocationCapabilityVerified"
]);
function withGenerationInputValidation(tool) {
  const unknownKeys = (args) => unknownInputKeys(tool.name, tool.inputSchema, args);
  return {
    ...tool,
    // Keep transport metadata out of the model schema and discard its JSON lookalikes.
    inputObjectSchema: looseObject(tool.inputSchema).refine((args) => unknownKeys(args).length === 0, {
      when: ({ value }) => typeof value === "object" && value !== null && !Array.isArray(value),
      error: ({ input }) => inputErrorMessage(
        tool.name,
        tool.inputSchema,
        unknownKeys(input)
      )
    }).meta({ additionalProperties: false }),
    async handler(args, extra, context) {
      const input = generationInputFields(tool.name, tool.inputSchema, args);
      return tool.handler(input, extra, context);
    }
  };
}
function parseGenerationInput(schema, tool, raw) {
  const parsed = schema.safeParse(
    generationInputFields(tool, schema.shape, raw)
  );
  if (!parsed.success)
    throw new ToolError(
      `Invalid ${tool} input: ${prettifyError(parsed.error)}`
    );
  return parsed.data;
}
function generationInputFields(tool, schema, args) {
  const unknown2 = unknownInputKeys(tool, schema, args);
  if (unknown2.length)
    throw new ToolError(inputErrorMessage(tool, schema, unknown2));
  return Object.fromEntries(
    Object.entries(args).filter(([key]) => Object.hasOwn(schema, key))
  );
}
function unknownInputKeys(tool, schema, args) {
  return Object.keys(args).filter(
    (key) => !Object.hasOwn(schema, key) && !HOST_INPUT_FIELDS.has(key) && !(tool === "submit_voice" && key === "prompt" && typeof args.text === "string")
  );
}
function inputErrorMessage(tool, schema, keys2) {
  const fields = Object.keys(schema);
  const unknown2 = keys2.map((key) => {
    const [owner, ...others] = fields.filter((field) => {
      const shape = objectShape(schema[field]);
      return shape !== void 0 && Object.hasOwn(shape, key);
    });
    if (owner && others.length === 0)
      return `"${key}" (belongs inside "${owner}")`;
    const suggestion = suggestToolInputKey(key, fields);
    return `"${key}"${suggestion ? ` (did you mean "${suggestion}"?)` : ""}`;
  });
  return `Invalid ${tool} input: Unknown keys: ${unknown2.join(", ")}. Valid fields: ${fields.join(", ")}.`;
}
function objectShape(schema) {
  let current = schema;
  while (current instanceof ZodOptional || current instanceof ZodNullable || current instanceof ZodDefault)
    current = current.unwrap();
  return current instanceof ZodObject ? current.shape : void 0;
}
function suggestToolInputKey(key, fields) {
  const normalized = key.toLowerCase();
  const related = fields.filter((field) => {
    const candidate = field.toLowerCase();
    return candidate.startsWith(normalized) || candidate.endsWith(normalized) || normalized.endsWith(candidate);
  });
  if (related.length === 1) return related[0];
  const candidates = fields.map((field) => {
    const distances = Array.from(
      { length: field.length + 1 },
      (_, index) => index
    );
    for (let row = 1; row <= normalized.length; row++) {
      let diagonal = distances[0];
      distances[0] = row;
      for (let column = 1; column <= field.length; column++) {
        const previous = distances[column];
        distances[column] = Math.min(
          distances[column] + 1,
          distances[column - 1] + 1,
          diagonal + (normalized[row - 1] === field[column - 1].toLowerCase() ? 0 : 1)
        );
        diagonal = previous;
      }
    }
    return { field, distance: distances[field.length] };
  }).sort((left, right) => left.distance - right.distance);
  const [closest, next] = candidates;
  if (closest && closest.distance <= Math.min(2, Math.floor(normalized.length / 3)) && closest.distance !== next?.distance)
    return closest.field;
  return void 0;
}
function isGenerationResourceUrl(value) {
  return /^(?:https|s3):\/\//.test(value);
}
const MUREKA_GENERATION_COUNT = 1;
const MUREKA_INSTRUMENTAL_MODEL_ID = "mureka-9";
const MUREKA_SONG_MODEL_ID = "mureka-9.5";
const INSTRUMENTAL_PROMPT_REQUIRED_MESSAGE = 'prompt is required when generationType is "instrumental". Describe the music in one line, e.g. prompt:"warm lo-fi hip hop, soft piano, 80 BPM, calm background bed". For a sung song, use generationType:"song" with lyrics.';
function isInstrumentalMusicGeneration(type, params) {
  const generationType = params?.generationType;
  return type === "music" && (generationType === void 0 || generationType === "instrumental");
}
const IMAGE_MIN_SIDE = 300;
const IMAGE_MAX_SIDE = 6e3;
const MIN_ASPECT = 0.4;
const MAX_ASPECT = 2.5;
const VIDEO_MIN_PIXELS = 407696;
const VIDEO_MAX_PIXELS = 8295044;
const VIDEO_MIN_FPS = 24;
const VIDEO_MAX_FPS = 60;
const MEDIA_MIN_SECONDS = 2;
const DURATION_SLACK_SECONDS = 0.2;
const FLOAT_EPSILON = 1e-6;
const ASPECT_SLACK = 0.01;
const FPS_SLACK = 0.1;
const SEEDANCE_MODEL_LABELS = {
  [SEEDANCE25_MODEL_ALIAS]: SEEDANCE25_MODEL_LABEL,
  [SEEDANCE25_FLASH_MODEL_ALIAS]: SEEDANCE25_FLASH_MODEL_LABEL,
  seedance2: "Seedance 2.0",
  seedance2fast: "Seedance 2.0 Fast",
  seedance2mini: "Seedance 2.0 mini"
};
function seedanceInputMediaIssues(model, inputs) {
  const is25 = isSeedance25Model(model);
  const maxClipSeconds = is25 ? 30 : 15;
  const issues = [];
  const images2 = [
    ...inputs.firstFrame ? [["firstFrame", inputs.firstFrame]] : [],
    ...inputs.lastFrame ? [["lastFrame", inputs.lastFrame]] : [],
    ...inputs.refImages.map(
      (media, index) => [`refImages[${index}]`, media]
    )
  ];
  for (const [slot, media] of images2) {
    issues.push(...frameSizeIssues(slot, media));
  }
  let totalVideoSeconds = 0;
  inputs.refVideos.forEach((media, index) => {
    const slot = `refVideos[${index}]`;
    issues.push(...frameSizeIssues(slot, media));
    const { height, width } = media;
    if (isPositive(width) && isPositive(height)) {
      const pixels = width * height;
      if (pixels < VIDEO_MIN_PIXELS || pixels > VIDEO_MAX_PIXELS) {
        issues.push(
          `${slot} "${media.name}" is ${width}x${height}; reference videos need ${formatCount(VIDEO_MIN_PIXELS)}-${formatCount(VIDEO_MAX_PIXELS)} pixels (about 480p to 4K).`
        );
      }
    }
    if (isPositive(media.fps) && (media.fps < VIDEO_MIN_FPS - FPS_SLACK || media.fps > VIDEO_MAX_FPS + FPS_SLACK)) {
      issues.push(
        `${slot} "${media.name}" is ${formatNumber(media.fps)} fps; reference videos must be ${VIDEO_MIN_FPS}-${VIDEO_MAX_FPS} fps.`
      );
    }
    if (isPositive(media.durationSeconds)) {
      if (media.durationSeconds < MEDIA_MIN_SECONDS || media.durationSeconds > maxClipSeconds + DURATION_SLACK_SECONDS + FLOAT_EPSILON) {
        issues.push(
          `${slot} "${media.name}" is ${formatNumber(media.durationSeconds)}s; each reference video must be ${MEDIA_MIN_SECONDS}-${maxClipSeconds}s.`
        );
      }
      totalVideoSeconds += media.durationSeconds;
    }
  });
  if (totalVideoSeconds > maxClipSeconds + DURATION_SLACK_SECONDS + FLOAT_EPSILON) {
    issues.push(
      `combined reference video is ${formatNumber(totalVideoSeconds)}s; combined reference video must be ${maxClipSeconds}s or less.`
    );
  }
  let totalAudioSeconds = 0;
  inputs.refAudios.forEach((media, index) => {
    const slot = `refAudios[${index}]`;
    if (is25 && getSeedance25ReferenceAudioFormatStatus({
      filename: media.name,
      mimeType: media.mimeType
    }) === "unsupported") {
      issues.push(
        `${slot} reference audio "${media.name}" uses an unsupported format; only MP3 or WAV is supported.`
      );
    }
    if (isPositive(media.durationSeconds)) {
      if (media.durationSeconds < MEDIA_MIN_SECONDS || media.durationSeconds > maxClipSeconds + DURATION_SLACK_SECONDS + FLOAT_EPSILON) {
        issues.push(
          `${slot} reference audio "${media.name}" is ${formatNumber(media.durationSeconds)}s; reference audio must be ${MEDIA_MIN_SECONDS}-${maxClipSeconds}s.`
        );
      }
      totalAudioSeconds += media.durationSeconds;
    }
  });
  if (totalAudioSeconds > maxClipSeconds + DURATION_SLACK_SECONDS + FLOAT_EPSILON) {
    issues.push(
      `combined reference audio is ${formatNumber(totalAudioSeconds)}s; combined reference audio must be ${maxClipSeconds}s or less.`
    );
  }
  return issues;
}
function formatSeedanceInputMediaIssues(model, issues) {
  const label = SEEDANCE_MODEL_LABELS[model] ?? "Seedance";
  return {
    hint: "Replace, trim or re-export only the listed media, then resubmit; the other inputs are fine.",
    message: `submit_video ${label} cannot use ${issues.length === 1 ? "this input" : "these inputs"}:
- ${issues.join("\n- ")}`
  };
}
function frameSizeIssues(slot, media) {
  const { height, width } = media;
  if (!isPositive(width) || !isPositive(height)) return [];
  const issues = [];
  if (Math.min(width, height) < IMAGE_MIN_SIDE || Math.max(width, height) > IMAGE_MAX_SIDE) {
    issues.push(
      `${slot} "${media.name}" is ${width}x${height}; each side must be ${IMAGE_MIN_SIDE}-${IMAGE_MAX_SIDE} px.`
    );
  }
  const aspect = width / height;
  if (aspect < MIN_ASPECT - ASPECT_SLACK || aspect > MAX_ASPECT + ASPECT_SLACK) {
    issues.push(
      `${slot} "${media.name}" is ${width}x${height} (width/height ${aspect.toFixed(2)}); width/height must be ${MIN_ASPECT}-${MAX_ASPECT}.`
    );
  }
  return issues;
}
function isPositive(value) {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}
function formatNumber(value) {
  return value.toFixed(3).replace(/\.?0+$/u, "");
}
function formatCount(value) {
  return value.toLocaleString("en-US");
}
const AVATAR_QUOTE_UNAVAILABLE_CODES = [
  "AVATAR_GENERATION_DISABLED",
  "AVATAR_PROVIDER_UNAVAILABLE",
  "AVATAR_AUDIO_TOO_LONG",
  "AVATAR_AUDIO_DURATION_UNAVAILABLE"
];
function isAvatarQuoteUnavailableCode(code) {
  return AVATAR_QUOTE_UNAVAILABLE_CODES.includes(code);
}
function avatarQuoteBlockMessage(block) {
  switch (block.code) {
    case "CHARACTER_IMAGE_REQUIRED":
      return `No price: ${block.name} has no image to present with. Save a clear, front-facing photo of one person with manage_character update addImages, then quote again.`;
    case "CHARACTER_LOOK_PREPARING":
      return `No price yet: ${block.name}'s look for presenting to camera is still being prepared. Quote again once it is ready.`;
    case "CHARACTER_VOICE_REQUIRED":
      return `No price: ${block.name} has no voice yet. Let the user choose one from manage_voice action="list" use="avatar", save it with manage_character update voice or pass its voiceRef, then quote again.`;
    case "AVATAR_AUDIO_TOO_LONG":
      return `No price: ${block.message} Shorten the audio, then quote again. Nothing was submitted.`;
    case "AVATAR_AUDIO_DURATION_UNAVAILABLE":
      return `No price: ${block.message} Check the source audio, then quote again. Nothing was submitted.`;
    default:
      return `No price: ChatCut avatar video is unavailable right now (${block.message}). Do not submit it.`;
  }
}
function avatarQuoteEligibility(input) {
  if (input.access?.canSubmit === false || input.look?.access?.canSubmit === false)
    return "blocked";
  if (!input.access || input.look && input.access.payer === "project-owner" && !input.look.access)
    return "unknown";
  return "available";
}
function isCompleteAvatarQuote(quote, newLook) {
  const isCredits = (value) => typeof value === "number" && Number.isFinite(value) && value >= 0;
  return Boolean(
    quote.billingPricing?.policyId && isCredits(quote.estimatedCredits) && (!newLook || isCredits(quote.lookCredits))
  );
}
function avatarQuoteSettings(input) {
  return {
    presenter: input.presenter,
    look: input.newLook ? "to build" : "ready",
    speech: input.speech.type === "voice" ? {
      type: "voice",
      textCharacters: Array.from(input.speech.text.trim()).length
    } : {
      type: "audio-asset",
      assetId: input.speech.assetId,
      ...input.audioSeconds !== void 0 ? { durationSeconds: input.audioSeconds } : {}
    },
    resolution: input.resolution ?? "1080p",
    aspectRatio: input.aspectRatio ?? "auto",
    ...input.removeBackground !== void 0 ? { removeBackground: input.removeBackground } : {}
  };
}
function avatarQuoteLineItems(input) {
  return [
    {
      item: "avatar-video",
      credits: input.videoCredits,
      jobCount: input.jobCount,
      ...input.access?.payer ? { payer: input.access.payer } : {}
    },
    ...input.look ? [
      {
        item: "character-look",
        credits: input.look.credits,
        oneTime: true,
        payer: "self"
      }
    ] : []
  ];
}
function quotedCredits(value) {
  return Number(value.toPrecision(15));
}
function avatarQuoteTotal(videoCredits, look) {
  return quotedCredits(videoCredits + (look?.credits ?? 0));
}
function avatarQuoteCostText(input) {
  const jobs = `${input.jobCount} job${input.jobCount === 1 ? "" : "s"}`;
  const video = `${input.videoCredits} credits for the avatar video (${jobs})`;
  if (!input.look) return `Estimated cost: ${video}.`;
  return [
    `Estimated cost: ${avatarQuoteTotal(input.videoCredits, input.look)} credits = ${video} + ${input.look.credits} credits, once, to ${input.look.retry ? "retry building" : "build"} ${input.look.name}'s look for presenting to camera from the main image.`,
    "You pay for building the look, even when the project owner pays for the video.",
    "Building it needs consent: pass confirmedConsent=true to submit_avatar_video only after the user confirms their right to use this person's likeness and accepts this total."
  ].join(" ");
}
const PREPARE_AVATAR_LOOK = "prepare-avatar-look";
function normalizeGenerationCreditEstimate(estimate) {
  if (!estimate) return null;
  const match = estimate.trim().match(/^(\d+(?:\.\d+)?)\s+credits$/i);
  if (!match) return estimate;
  const credits = Number(match[1]);
  if (!Number.isFinite(credits)) return estimate;
  const rounded = Math.ceil((credits - 1e-9) * 100) / 100;
  return `${Math.max(0, rounded)} credits`;
}
async function assertGenerationAccess(deps, request) {
  if (!deps.assertGenerationAccess)
    throw new ToolError(
      "Generation access check is unavailable in this runtime."
    );
  await deps.assertGenerationAccess(request);
}
async function runGenerationGuard(deps, guard) {
  if (!deps.askGuard) return;
  let outcome;
  try {
    outcome = await deps.askGuard({
      ...guard,
      ...guard.creditEstimate ? {
        creditEstimate: normalizeGenerationCreditEstimate(guard.creditEstimate) ?? void 0
      } : {}
    });
  } catch (error) {
    if (error instanceof ToolError) throw error;
    throw new ToolError(
      `Generation confirmation failed: ${error instanceof Error ? error.message : String(error)}`,
      GENERATION_CONFIRMATION_INCOMPLETE_HINT
    );
  }
  if (outcome.kind === "deny") throw new ToolError(GENERATION_DENIED_MESSAGE);
  if (outcome.kind === "adjust") {
    throw new ToolError(
      generationAdjustMessage(outcome.feedback),
      GENERATION_ADJUST_HINT
    );
  }
}
function checkedSegments(speech, value) {
  if (!value?.length) return void 0;
  if (speech.type === "audio-asset") {
    throw new ToolError(
      [
        "Text segments cannot be combined with an audio-asset speech source.",
        "Submit the audio asset as one speech source, or use a voice plus confirmed text for segmented generation."
      ].filter(Boolean).join("\n\n")
    );
  }
  const keys2 = value.flatMap(
    (segment) => segment.key?.trim() ? [segment.key.trim()] : []
  );
  if (new Set(keys2).size !== keys2.length) {
    throw new ToolError("Every explicit avatar segment key must be unique.");
  }
  return value.map((segment) => ({
    ...segment.key?.trim() ? { key: segment.key.trim() } : {},
    text: segment.text.trim()
  }));
}
function guardPrompt(speech) {
  if (speech.type === "audio-asset") {
    return "";
  }
  const compact = speech.text.replace(/\s+/g, " ").trim();
  return compact.length <= 500 ? compact : `${compact.slice(0, 499).trimEnd()}…`;
}
function submitAvatarVideoTool(source) {
  return defineAvatarTool(
    submitAvatarVideo.surfaces,
    "submit_avatar_video",
    submitAvatarVideo.description,
    submitAvatarVideo.schema.shape,
    async (args, extra) => {
      const resolved = await resolveToolInput(source, extra);
      const context = { projectId: resolved.projectId };
      const deps = resolved.deps;
      if (!deps.estimateAvatarVideo || !deps.submitAvatarVideo) {
        throw new ToolError(
          "ChatCut avatar video generation is not available in this runtime."
        );
      }
      if (!deps.characterPresenter) {
        throw new ToolError(
          "Presenting characters is not available in this runtime."
        );
      }
      await assertGenerationAccess(deps, {
        type: "avatar-video",
        provider: "heygen",
        model: "avatar_iv",
        params: {}
      }).catch(rethrowGenerationErrorAsToolError);
      const presenter = await waitForPresenter(
        async (confirmedConsent) => {
          const presenter2 = await deps.characterPresenter({
            characterId: args.characterId.trim(),
            confirmedConsent: confirmedConsent ? false : confirmedConsent
          });
          if (!confirmedConsent || presenter2.status !== "needs_consent")
            return presenter2;
          if (presenter2.credits === null || !Number.isFinite(presenter2.credits) || presenter2.credits < 0)
            throw new ToolError(
              "GENERATION_PRICE_UNAVAILABLE: no valid avatar creation quote was returned."
            );
          await runGenerationGuard(deps, {
            skill: "digital-human",
            operation: PREPARE_AVATAR_LOOK,
            prompt: `Build ${presenter2.name}'s look for presenting to camera from the main image.`,
            creditEstimate: formatCreditEstimate(presenter2.credits)
          });
          return deps.characterPresenter({
            characterId: args.characterId.trim(),
            confirmedConsent: true,
            expectedPricingPolicyId: presenter2.billingPricing?.policyId,
            expectedPricingVersion: presenter2.pricingVersion
          });
        },
        args.confirmedConsent,
        extra?.signal
      );
      const characterId = args.characterId.trim();
      if (presenter.status === "needs_consent")
        captureAssetLibraryEvent({
          name: "character_presenter_quote_shown",
          properties: {
            asset_id: characterId,
            credits: presenter.credits,
            ...projectProperty(context.projectId)
          }
        });
      if (presenter.status !== "ready") return presenterNotReady(presenter);
      const requested = args.speech;
      if (requested.type === "voice" && !requested.voiceRef && (!presenter.hasVoice || !presenter.defaultVoiceRef))
        return textResult(
          `${presenter.name} has no voice yet. Let the user audition voices from manage_voice action="list" use="avatar" and save the choice with manage_character update voice, or pass that voiceRef for this video, then call again.`,
          { status: "needs_voice" }
        );
      const speech = requested.type === "voice" ? {
        text: requested.text,
        type: "voice",
        voiceRef: requested.voiceRef ?? presenter.defaultVoiceRef
      } : requested;
      const segments = checkedSegments(
        speech,
        args.segments
      );
      let audioAssetIds;
      if (speech.type === "audio-asset" && deps.prepareAvatarAudio) {
        const prepared = await deps.prepareAvatarAudio({
          assetId: speech.assetId,
          projectId: context.projectId
        });
        if (prepared.assetIds.length === 0) {
          throw new ToolError("Avatar audio preparation returned no segments.");
        }
        audioAssetIds = prepared.assetIds;
      }
      const estimateInput = {
        audioAssetIds,
        aspectRatio: args.aspectRatio,
        identityId: presenter.identityId,
        motionPrompt: args.motionPrompt?.trim() || void 0,
        projectId: context.projectId,
        removeBackground: args.removeBackground,
        resolution: args.resolution,
        segments,
        speech
      };
      const { billingPricing, estimatedCredits, pricingVersion } = await deps.estimateAvatarVideo(estimateInput).catch(rethrowGenerationErrorAsToolError);
      if (!billingPricing?.policyId || pricingVersion !== void 0 && (typeof pricingVersion !== "string" || !/^[a-f0-9]{64}$/.test(pricingVersion)) || !Number.isFinite(estimatedCredits) || estimatedCredits < 0)
        throw new ToolError(
          "GENERATION_PRICE_UNAVAILABLE: read a current avatar price before generating."
        );
      const displayFields = [
        {
          key: "avatar",
          label: "Character",
          type: "text",
          value: presenter.name
        },
        ...args.aspectRatio && args.aspectRatio !== "auto" ? [
          {
            key: "aspect",
            label: "Aspect",
            type: "text",
            value: args.aspectRatio
          }
        ] : []
      ];
      await runGenerationGuard(deps, {
        creditEstimate: formatCreditEstimate(estimatedCredits),
        displayFields,
        prompt: guardPrompt(speech),
        skill: "digital-human"
      });
      const submitAvatarVideo2 = deps.submitAvatarVideo;
      const requestId = randomUUID();
      const result = await submitAvatarVideo2({
        ...estimateInput,
        expectedPricingPolicyId: billingPricing.policyId,
        expectedPricingVersion: pricingVersion,
        idempotencyKey: requestId
      }).catch(rethrowGenerationErrorAsToolError);
      captureAssetLibraryEvent({
        name: "asset_library_item_used",
        properties: {
          action: "present",
          asset_id: characterId,
          kind: "character",
          surface: "agent",
          tool: "submit_avatar_video",
          ...projectProperty(context.projectId)
        }
      });
      const batchId = toPrefixId(result.batchId);
      const tasks = result.tasks.map((task) => ({
        jobId: toPrefixId(task.jobId),
        outputAssetId: task.outputAssetId ? toPrefixId(task.outputAssetId) : null,
        segmentId: toPrefixId(task.segmentId),
        segmentKey: task.segmentKey,
        status: task.status,
        taskId: toPrefixId(task.taskId)
      }));
      const lines = [
        "Submitted AI avatar video batch.",
        `  batchId: ${batchId}`,
        `  segments: ${tasks.length}`,
        `  estimated cost for the batch: ${formatCreditEstimate(estimatedCredits)}`,
        ...tasks.map(
          (task) => `  - segmentKey=${task.segmentKey} | taskId=${task.taskId} | jobId=${task.jobId} | status=${task.status}`
        ),
        "",
        ...resolved.asyncProgress ? [
          `If the user's task needs these videos, register an automatic follow-up with track_progress action="wait" target="generation" jobIds="${tasks.map((task) => task.jobId).join(",")}" and a note describing the next step. Follow its result and end this turn normally while the app monitors generation and local import. Do not poll or sleep. Later user instructions take precedence.`
        ] : [
          "Generation continues in the background and completed videos will appear in the project library. End this turn now. Do not call track_progress or add a Bash sleep in this turn.",
          `In a later user turn, use track_progress with action="status", target="generation", and jobIds="${tasks.map((task) => task.jobId).join(",")}" only when the user asks for status or resumes a follow-up step that needs the completed asset. If it is still running, do not quote its numeric progress because that value is only a coarse internal stage.`
        ]
      ];
      return {
        content: [{ text: lines.join("\n"), type: "text" }],
        structuredContent: {
          batchId,
          estimatedCredits,
          jobIds: tasks.map((task) => task.jobId),
          tasks
        }
      };
    },
    {
      category: "submit",
      readOnly: false,
      searchHint: "submit generate ai avatar video 数字人 talking avatar photo avatar presenter lip sync"
    }
  );
}
async function quoteAvatarVideo(resolved, args) {
  const deps = resolved.deps;
  if (!deps.estimateAvatarVideo || !deps.characterPresenter)
    throw new ToolError(
      "GENERATION_PRICE_UNAVAILABLE: ChatCut avatar video is not available in this runtime."
    );
  const presenter = await deps.characterPresenter({
    characterId: args.characterId.trim(),
    forQuote: true
  }).catch(rethrowGenerationErrorAsToolError);
  const name = presenter.name;
  if (presenter.status !== "ready" && presenter.status !== "needs_consent")
    return {
      block: {
        code: presenter.status === "needs_image" ? "CHARACTER_IMAGE_REQUIRED" : "CHARACTER_LOOK_PREPARING",
        name
      },
      status: "blocked"
    };
  const requested = args.speech;
  const defaultVoiceRef = presenter.defaultVoiceRef ?? null;
  if (requested.type === "voice" && !requested.voiceRef && !defaultVoiceRef)
    return {
      block: { code: "CHARACTER_VOICE_REQUIRED", name },
      status: "blocked"
    };
  const speech = requested.type === "voice" ? {
    text: requested.text,
    type: "voice",
    voiceRef: requested.voiceRef ?? defaultVoiceRef
  } : requested;
  const segments = checkedSegments(
    speech,
    args.segments
  );
  let audioPartSeconds;
  if (speech.type === "audio-asset") {
    if (!deps.measureAvatarAudio)
      throw new ToolError(
        "GENERATION_PRICE_UNAVAILABLE: this runtime cannot measure avatar audio."
      );
    ({ partSeconds: audioPartSeconds } = await deps.measureAvatarAudio({
      assetId: speech.assetId,
      projectId: resolved.projectId
    }));
  }
  const newLook = presenter.status === "needs_consent";
  let quote;
  try {
    quote = await deps.estimateAvatarVideo({
      aspectRatio: args.aspectRatio,
      audioPartSeconds,
      ...presenter.status === "needs_consent" ? { newPhotoLook: true } : { identityId: presenter.identityId },
      motionPrompt: args.motionPrompt?.trim() || void 0,
      projectId: resolved.projectId,
      removeBackground: args.removeBackground,
      resolution: args.resolution,
      segments,
      speech
    });
  } catch (error) {
    const body = asGenerationErrorBody(error);
    if (body && isAvatarQuoteUnavailableCode(body.code))
      return {
        block: { code: body.code, message: body.message },
        status: "blocked"
      };
    if (!body && error instanceof BackendJsonError)
      throw new ToolError(
        `GENERATION_PRICE_UNAVAILABLE: ChatCut could not quote this avatar video: ${error.message}`,
        { cause: error }
      );
    return rethrowGenerationErrorAsToolError(error);
  }
  if (!isCompleteAvatarQuote(quote, newLook) || !quote.segmentKeys?.length || quote.pricingVersion !== void 0 && (typeof quote.pricingVersion !== "string" || !/^[a-f0-9]{64}$/.test(quote.pricingVersion)))
    throw new ToolError(
      "GENERATION_PRICE_UNAVAILABLE: no complete avatar video price was returned."
    );
  return {
    ...quote.access ? { access: quote.access } : {},
    ...quote.balance !== void 0 ? { balance: quote.balance } : {},
    jobCount: quote.segmentKeys.length,
    ...quote.pricingVersion !== void 0 ? { pricingVersion: quote.pricingVersion } : {},
    ...presenter.status === "needs_consent" ? {
      look: {
        ...quote.lookAccess ? { access: quote.lookAccess } : {},
        credits: quotedCredits(quote.lookCredits),
        name,
        retry: presenter.retry
      }
    } : {},
    settings: avatarQuoteSettings({
      aspectRatio: args.aspectRatio,
      audioSeconds: audioPartSeconds ? Math.round(
        audioPartSeconds.reduce((sum, part) => sum + part, 0) * 1e3
      ) / 1e3 : void 0,
      newLook,
      presenter: name,
      removeBackground: args.removeBackground,
      resolution: args.resolution,
      speech
    }),
    status: "priced",
    videoCredits: quotedCredits(quote.estimatedCredits)
  };
}
function defineAvatarTool(surfaces, name, description, inputSchema, handler, meta) {
  return { name, description, inputSchema, handler, meta, surfaces };
}
function formatCreditEstimate(credits) {
  return `${Math.ceil((credits - 1e-9) * 100) / 100} credits`;
}
const PRESENTER_WAIT_MS = 4 * 6e4;
const PRESENTER_POLL_MS = 5e3;
async function waitForPresenter(read, confirmedConsent, signal) {
  const deadline = Date.now() + PRESENTER_WAIT_MS;
  let presenter = await read(confirmedConsent);
  while (presenter.status === "preparing" && Date.now() < deadline) {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(resolve, PRESENTER_POLL_MS);
      signal?.addEventListener(
        "abort",
        () => {
          clearTimeout(timer);
          reject(signal.reason);
        },
        { once: true }
      );
    });
    presenter = await read(false);
  }
  return presenter;
}
function presenterNotReady(presenter) {
  if (presenter.status === "needs_consent") {
    const cost = presenter.credits === null ? "costs credits" : `costs ${presenter.credits} credits`;
    const failure = [
      presenter.errorCode ? `Reported failure code: ${presenter.errorCode}.` : "",
      presenter.errorMessage ? `Reported failure message: ${presenter.errorMessage}` : "",
      !presenter.errorCode && !presenter.errorMessage ? "The failure cause is unavailable. Do not guess the cause." : "Explain the reported failure without inventing a cause or inferring a category from its message.",
      presenter.errorCode === "moderation_failed" ? "The provider rejected the look for content moderation. Ask the user for a different image they have the right to use before considering another paid attempt. Do not promise a retry will pass moderation." : "Do not assume photo quality caused the failure or promise that a clearer photo or retry will fix it."
    ].filter(Boolean).join(" ");
    return textResult(
      [
        presenter.retry ? `Building ${presenter.name}'s look for presenting to camera failed. ${failure} Trying again ${cost} and takes a few minutes.` : `${presenter.name} has no look for presenting to camera yet. Building it from the main image ${cost} and takes a few minutes.`,
        presenter.retry ? "Tell the user the known failure evidence (or that the cause is unknown) and the cost of another try. Only after an explicit yes, call submit_avatar_video again with the same arguments and confirmedConsent=true. Do not generate anything else in the meantime." : "Tell the user the cost and ask them to confirm they have the right to use this person's likeness. Only after an explicit yes, call submit_avatar_video again with the same arguments and confirmedConsent=true. Do not generate anything else in the meantime."
      ].join(" "),
      {
        credits: presenter.credits,
        retry: presenter.retry,
        ...presenter.retry ? {
          errorCode: presenter.errorCode ?? null,
          errorMessage: presenter.errorMessage ?? null
        } : {},
        status: "needs_consent"
      }
    );
  }
  if (presenter.status === "needs_image")
    return textResult(
      `${presenter.name} has no image. Ask the user for a clear, front-facing photo of one person, save it with manage_character update addImages, then call again.`,
      { status: "needs_image" }
    );
  return textResult(
    `${presenter.name}'s look is still being prepared. Tell the user, then call submit_avatar_video again with the same arguments in a minute or two; do not pass confirmedConsent again.`,
    { status: "preparing" }
  );
}
function textResult(text2, structuredContent) {
  return { content: [{ text: text2, type: "text" }], structuredContent };
}
const contract = submitVideoRemake;
function videoRemakeTool(source) {
  return {
    name: contract.name,
    description: contract.description,
    inputSchema: contract.schema.shape,
    surfaces: contract.surfaces,
    meta: {
      category: "submit",
      readOnly: false,
      searchHint: "remake recast replicate viral video motion transfer object swap replace person product clothing place 复刻 动作迁移 局部替换 换人 换衣服 换产品 换地点"
    },
    handler: async (args, extra) => {
      const input = await resolveToolInput(source, extra);
      const {
        remake,
        video,
        start,
        end,
        length,
        seconds,
        covered,
        mode,
        model,
        plan,
        resolution,
        quote
      } = await quoteVideoRemake(input, args);
      const { breakdown, videoAccess } = quote;
      if (videoAccess && !videoAccess.canSubmit)
        throw new ToolError(
          `${billingBlockMessage(videoAccess)} ${billingBlockNextStep(videoAccess)}`,
          {
            code: videoAccess.blockers[0],
            details: { access: videoAccess }
          }
        );
      const estimatedCredits = breakdown.video;
      const people = coveredPeople(plan);
      if (people.length) {
        if (!remake.listPeople)
          throw new ToolError(
            "This device cannot cover people.",
            "Remove people from the plan's targets and call again."
          );
        const signal = extra?.signal;
        const listed = await remake.listPeople({
          path: video.path,
          identity: video.identity,
          startSeconds: start,
          durationSeconds: length,
          hasAudio: video.hasAudio,
          ...signal ? { signal } : {}
        });
        const unknown2 = people.filter(
          (number2) => !listed.people.some((person) => person.number === number2)
        );
        if (unknown2.length)
          throw new ToolError(
            `This range has no person ${unknown2.join(", ")}.`,
            "Call detect_people with the same video, start and end, then use its numbers."
          );
      }
      if (mode === "motion-transfer" && remake.detectCuts) {
        const missed = await cutsInsideShots(
          remake.detectCuts,
          { path: video.path, startSeconds: start, endSeconds: end },
          args.plan.shots ?? [],
          extra?.signal
        );
        if (missed.length)
          throw new ToolError(
            `The source cuts at ${missed.map(round).join(", ")} s, inside planned shots. motion-transfer draws each shot's content across its whole span, so a shot spanning a cut draws content into the wrong shot.`,
            "Split those shots at these source times, describe what each part shows, and call again."
          );
      }
      const images2 = await Promise.all(
        args.images.map((ref, index) => loadImage(input, ref, index))
      );
      const references = [
        {
          assetId: video.id,
          label: "Source video",
          mediaType: "video",
          name: video.name,
          thumbnailUrl: null
        },
        ...images2.map((image) => ({
          assetId: image.id,
          label: "Reference image",
          mediaType: "image",
          name: image.name,
          thumbnailUrl: null
        }))
      ];
      const displayFields = [
        {
          key: "mode",
          label: "Mode",
          type: "text",
          value: mode
        },
        {
          key: "resolution",
          label: "Resolution",
          type: "text",
          value: resolution
        },
        {
          key: "duration",
          label: "Duration",
          type: "text",
          value: `${seconds}s (${covered})`
        },
        {
          items: references,
          key: "refs",
          label: "References",
          type: "references"
        }
      ];
      if (resolution !== "480p")
        displayFields.push({
          key: "recovery",
          label: "Automatic recovery",
          type: "text",
          value: "After a review block, try one alternate renderer within this estimate. Quality, framing and lip timing may differ."
        });
      await runGenerationGuard(input.deps, {
        creditEstimate: `${estimatedCredits} credits`,
        displayFields,
        prompt: remakePrompt(plan, {
          model,
          sound: video.hasAudio && args.lipSync !== false,
          covered: people.length > 0
        }).prompt,
        skill: "video-gen"
      });
      const name = args.name?.trim() || `${mode === "motion-transfer" ? "Motion transfer" : "Object swap"} - ${video.name.replace(/\.[a-z0-9]+$/i, "")}`;
      const requestId = args.requestId ?? videoRemakeKey([
        input.projectId,
        mode,
        video.identity,
        start,
        end,
        images2.map((image) => image.url),
        plan,
        resolution,
        ...args.lipSync === false ? ["no-lip-sync"] : []
      ]);
      const result = await remake.create(
        {
          requestId,
          mode,
          source: {
            id: video.id,
            name: video.name,
            path: video.path,
            identity: video.identity,
            startSeconds: start,
            durationSeconds: length,
            hasAudio: video.hasAudio
          },
          images: images2,
          plan,
          ...args.lipSync === false ? { lipSync: false } : {},
          resolution,
          name
        },
        { estimatedCredits }
      );
      const short = toPrefixId(result.jobId);
      return {
        content: [
          {
            type: "text",
            text: [
              `Submitted ${mode === "motion-transfer" ? "motion transfer" : "object swap"} of ${covered} (${seconds} s). jobId: ${short}`,
              result.receipt ? `Estimated cost: ${result.receipt.estimatedCredits === null ? "unavailable" : normalizeGenerationCreditEstimate(`${result.receipt.estimatedCredits} credits`)} (estimate, not a settled charge).
Final prompt:
${result.receipt.prompt}` : "No saved cost/prompt receipt is available for this job.",
              resolution === "480p" ? `draft: this 480p remake is a draft. After it completes and the user approves it, make the 1080p final with submit_video {"model":"seedance-2-5","fromDraft":"${short}"} within 7 days; omit prompt, references, frames, duration and ratio. Calling submit_video_remake again at 1080p creates a new remake instead of finalizing this draft.` : "",
              `Use track_progress action="wait" with jobIds="${short}", plus any other pending generation jobIds in the same call. The result is imported as a video asset in this project. Use edit_item to place it on the timeline when needed, just like other generated videos.`
            ].filter(Boolean).join("\n")
          }
        ],
        structuredContent: {
          ...result,
          ...result.receipt ? { receipt: publicVideoRemakeReceipt(result.receipt) } : {},
          projectId: input.projectId,
          type: "video"
        }
      };
    }
  };
}
function videoPeopleTool(source) {
  return {
    name: detectPeople.name,
    description: detectPeople.description,
    inputSchema: detectPeople.schema.shape,
    surfaces: detectPeople.surfaces,
    meta: {
      category: "read",
      readOnly: true,
      searchHint: "detect people faces who is in this video number person remake object swap 人物 人脸 编号 换人"
    },
    handler: async (args, extra) => {
      const input = await resolveToolInput(source, extra);
      const remake = input.deps.videoRemake;
      if (!remake?.listPeople)
        throw new ToolError(
          `${detectPeople.name} runs inside the ChatCut Desktop app. Ask the user to open ChatCut Desktop, then call it again.`
        );
      const { video, start, length } = await remakeRange(remake, args);
      const signal = extra?.signal;
      const { people, sheet } = await remake.listPeople({
        path: video.path,
        identity: video.identity,
        startSeconds: start,
        durationSeconds: length,
        hasAudio: video.hasAudio,
        ...signal ? { signal } : {}
      });
      const sourcePeople = people.map((person) => ({
        ...person,
        firstSeconds: person.firstSeconds + start,
        lastSeconds: person.lastSeconds + start
      }));
      return {
        content: [
          {
            type: "text",
            text: people.length ? [
              `${people.length} ${people.length === 1 ? "person" : "people"} in ${round(start)}–${round(start + length)} s of ${video.name}, by sheet number:`,
              ...sourcePeople.map(
                ({ number: number2, firstSeconds, lastSeconds }) => `${number2}: ${round(firstSeconds)}–${round(lastSeconds)} s`
              )
            ].join("\n") : "No faces found in this range. Submit the remake without people."
          },
          ...people.length ? [
            {
              type: "image",
              data: sheet.toString("base64"),
              mimeType: "image/jpeg"
            }
          ] : []
        ],
        structuredContent: {
          people: sourcePeople,
          videoId: video.id,
          range: { startSeconds: start, endSeconds: start + length },
          projectId: input.projectId
        }
      };
    }
  };
}
async function loadImage(input, ref, index) {
  const field = `images[${index}]`;
  const asset = isGenerationResourceUrl(ref) ? await input.deps.loadGenerationReference?.(ref, "image") : await input.deps.loadAvailableAsset?.(ref);
  if (!asset)
    throw new ToolError(`${field}: reference loading is unavailable.`);
  if (asset.type !== "image")
    throw new ToolError(
      `${field}: asset ${toPrefixId(asset.id)} is ${asset.type}; expected image.`
    );
  return {
    id: asset.id,
    name: asset.name ?? basename(asset.url),
    url: asset.url
  };
}
function round(seconds) {
  return Math.round(seconds * 100) / 100;
}
const CUT_TOLERANCE_SECONDS = 0.1;
async function cutsInsideShots(detectCuts, range, shots, signal) {
  signal?.throwIfAborted();
  let cuts;
  try {
    cuts = await detectCuts(range, signal);
    signal?.throwIfAborted();
  } catch {
    signal?.throwIfAborted();
    return [];
  }
  const boundaries = shots.flatMap((shot) => [shot.start, shot.end]);
  return cuts.filter(
    (cut) => cut > range.startSeconds + CUT_TOLERANCE_SECONDS && cut < range.endSeconds - CUT_TOLERANCE_SECONDS && !boundaries.some(
      (boundary) => Math.abs(boundary - cut) <= CUT_TOLERANCE_SECONDS
    )
  );
}
async function remakeRange(remake, args) {
  const video = await remake.resolveSource(args.video);
  const start = args.start ?? 0;
  const end = args.end ?? video.durationSeconds;
  const length = end - start;
  if (start >= video.durationSeconds || end > video.durationSeconds + 0.05)
    throw new ToolError(
      `The range ${start}–${end} s is outside the ${round(video.durationSeconds)} s video ${toPrefixId(video.id)}.`
    );
  if (!(length >= VIDEO_REMAKE_MIN_SECONDS) || length > VIDEO_REMAKE_MAX_SECONDS)
    throw new ToolError(
      `The selected range is ${round(length)} s (${round(start)}–${round(end)} s of a ${round(video.durationSeconds)} s video). ${contract.name} remakes ${VIDEO_REMAKE_MIN_SECONDS}–${VIDEO_REMAKE_MAX_SECONDS} s.`,
      "Pass start and end to choose a part of that length, or ask the user which part to remake."
    );
  return { video, start, end, length };
}
async function quoteVideoRemake(input, args) {
  const mode = args.mode;
  const remake = input.deps.videoRemake;
  if (!remake)
    throw new ToolError(
      `${contract.name} runs inside the ChatCut Desktop app. Ask the user to open ChatCut Desktop, then call it again.`
    );
  const { video, start, end, length } = await remakeRange(remake, args);
  const seconds = videoRemakeSeconds(length);
  const covered = `${round(start)}–${round(start + seconds)} s`;
  if (mode === "motion-transfer" && !await remake.supportsMotionTransfer())
    throw new ToolError(
      "Local motion-transfer analysis is not supported on this device's architecture.",
      'Use mode "object-swap" if the original scene can stay, or run motion transfer on another computer.'
    );
  let plan;
  try {
    plan = remakePlanForRange(
      mode,
      args.plan,
      start,
      length,
      args.images.length
    );
  } catch (error) {
    throw new ToolError(
      error instanceof Error ? error.message : String(error),
      "Fix the plan and call again."
    );
  }
  const model = VIDEO_REMAKE_DEFAULT_MODEL;
  const resolution = args.resolution ?? VIDEO_REMAKE_DEFAULT_RESOLUTION;
  const quote = await remake.estimate({
    mode,
    frames: videoRemakeFrameCount(length, mode, model),
    images: args.images.length,
    resolution
  });
  return {
    remake,
    video,
    start,
    end,
    length,
    seconds,
    covered,
    mode,
    model,
    plan,
    resolution,
    quote
  };
}
function subscriptionNotice(deps, state) {
  return state && state.canUseCustomVoiceTts === false && deps.customVoiceUpgradeUrl ? customVoiceTtsSubscriptionNotice(deps.customVoiceUpgradeUrl()) : void 0;
}
const argsSchema = object$1(manageVoice.schema.shape);
function manageVoiceTool(source) {
  const tool = {
    surfaces: manageVoice.surfaces,
    description: `${manageVoice.description} On Desktop, submit_voice is available in the skill-voice tool group. If voice generation is unavailable, tell the user; do not substitute operating system speech synthesis such as macOS say.`,
    descriptions: manageVoice.descriptions,
    presentError: manageVoice.presentError,
    inputSchema: manageVoice.schema.shape,
    meta: {
      category: "submit",
      readOnly: false,
      searchHint: "voice catalog custom voice tts 音色 声音"
    },
    name: manageVoice.name,
    async handler(rawArgs, extra) {
      const input = await resolveToolInput(source, extra);
      const args = argsSchema.parse(rawArgs);
      const deps = input.deps;
      const context = { projectId: input.projectId };
      if (args.action !== "list" && args.voiceType !== "custom")
        throw new ToolError(
          `action=${args.action} is only supported for voiceType=custom. Official voices are read-only and support only action=list. voiceType=all also supports only action=list.`
        );
      if (args.action === "list" && args.use === "avatar") {
        if (!deps.manageAvatar)
          throw new ToolError(
            "Avatar voice discovery is unavailable in this runtime."
          );
        if (args.age || args.gender || args.provider || args.tags?.length || args.query) {
          throw new ToolError(
            "Avatar discovery supports language, limit, token and voiceType filters; omit TTS-only filters."
          );
        }
        const result = await deps.manageAvatar({
          action: "voices",
          projectId: context.projectId,
          language: args.language,
          limit: args.limit,
          token: args.token
        });
        const entries = (key) => Array.isArray(result[key]) ? result[key] : [];
        const voices2 = [
          ...args.voiceType === "official" ? [] : entries("custom").map((voice) => ({ ...voice, type: "custom" })),
          ...args.voiceType === "custom" ? [] : [
            ...entries("presets").map((voice) => ({
              ...voice,
              type: "official"
            })),
            ...entries("official").map((voice) => ({
              ...voice,
              type: "official"
            }))
          ]
        ];
        return {
          content: [
            {
              type: "text",
              text: voices2.length ? voices2.map((voice) => JSON.stringify(voice)).join("\n") : "No avatar voices matched those filters."
            }
          ],
          structuredContent: {
            voices: voices2,
            count: voices2.length,
            voiceType: args.voiceType,
            use: "avatar",
            nextToken: result.nextToken
          }
        };
      }
      if (args.token)
        throw new ToolError(
          "token is only supported for use=avatar discovery."
        );
      if (args.action !== "list") {
        const result = await executeManageCustomVoice(context, deps, {
          action: args.action,
          confirmedConsent: args.confirmedConsent,
          confirmedDelete: args.confirmedDelete,
          customVoiceId: args.customVoiceId,
          languageCode: args.languageCode,
          name: args.name,
          previewText: args.previewText,
          sourceAssetId: args.sourceAssetId
        });
        const voice = result.structuredContent.voice;
        const [referencedVoice] = await addVoiceReferences(
          voice ? customVoiceEntries([voice], void 0, false) : [],
          deps,
          result.structuredContent
        );
        return {
          ...result,
          content: [
            ...result.content,
            { type: "text", text: CUSTOM_VOICE_CONTROLS_GUIDANCE },
            ...referencedVoice ? [
              {
                type: "text",
                text: JSON.stringify(referencedVoice)
              }
            ] : []
          ],
          structuredContent: {
            ...result.structuredContent,
            ...referencedVoice ? {
              voice: { ...voice, ...referencedVoice },
              voiceRef: referencedVoice.voiceRef,
              supportedUses: referencedVoice.supportedUses
            } : {},
            voiceType: "custom"
          }
        };
      }
      const official = args.voiceType === "custom" ? [] : officialVoiceEntries({
        age: args.age,
        gender: args.gender,
        language: args.language,
        limit: args.limit,
        locale: args.locale,
        provider: args.provider,
        query: args.query,
        tags: args.tags
      });
      let custom = [];
      let customState;
      if (args.voiceType !== "official") {
        if (!deps.manageCustomVoice) {
          if (args.voiceType === "custom") {
            throw new ToolError(
              "Custom voice integration is not available in this runtime."
            );
          }
        } else {
          const result = await executeManageCustomVoice(context, deps, {
            action: "list"
          });
          customState = result.structuredContent;
          custom = customVoiceEntries(
            result.structuredContent?.voices ?? [],
            args.query,
            args.voiceType === "all"
          );
        }
      }
      const voices = await addVoiceReferences(
        [...custom, ...official],
        deps,
        customState
      );
      const notice = custom.length ? subscriptionNotice(deps, customState) : void 0;
      const lines = voices.map((voice) => {
        const reference = ` | voiceRef=${voice.voiceRef ?? "unavailable"} | supportedUses=${voice.supportedUses.join(",")}`;
        if (voice.type === "custom") {
          return `- ${voice.name} — cloned | status=${voice.status} | customVoiceId=${voice.customVoiceId} | sourceAssetId=${voice.sourceAssetId ?? "unknown"} | sourceProjectId=${voice.sourceProjectId ?? "unknown"} | preview=${voice.previewUrl ?? "none"}${reference}`;
        }
        return `- ${voice.name} — ${voice.summary} | official | provider=${voice.provider} | voiceId=${voice.voiceId} | sampleLanguage=${voice.sampleLanguage} | sampleMediaKey=${voice.sampleMediaKey} | preview=${voice.previewUrl}${reference}`;
      });
      return {
        content: [
          {
            text: voices.length > 0 ? [
              `${voices.length} voice candidates:`,
              ...custom.length ? [CUSTOM_VOICE_CONTROLS_GUIDANCE] : [],
              ...notice ? [notice.text] : [],
              ...lines
            ].join("\n") : "No voices matched those filters.",
            type: "text"
          }
        ],
        structuredContent: {
          count: voices.length,
          ...notice ? { customVoiceTts: notice.structured } : {},
          custom: customState ? {
            activeVoiceCount: customState.activeVoiceCount,
            canUseCustomVoiceTts: customState.canUseCustomVoiceTts,
            freeTrialAvailable: customState.freeTrialAvailable,
            isPro: customState.isPro,
            providerAvailable: customState.providerAvailable,
            voiceSlotLimit: customState.voiceSlotLimit
          } : void 0,
          voices,
          voiceType: args.voiceType
        }
      };
    }
  };
  return tool;
}
async function callManageCustomVoice(manage, projectId, args) {
  if (!manage) {
    throw new ToolError(
      "Fish Audio custom voice integration is not available in this runtime."
    );
  }
  const required = (value, field) => {
    const normalized = value?.trim();
    if (!normalized)
      throw new ToolError(`${field} is required for this action.`);
    return normalized;
  };
  let payload;
  switch (args.action) {
    case "list":
    case "check-create-access":
      payload = { action: args.action, projectId };
      break;
    case "apply":
      payload = {
        action: args.action,
        customVoiceId: required(args.customVoiceId, "customVoiceId"),
        projectId
      };
      break;
    case "clone":
      payload = {
        action: args.action,
        confirmedConsent: args.confirmedConsent === true,
        ...args.languageCode ? { languageCode: args.languageCode } : {},
        name: required(args.name, "name"),
        previewText: required(args.previewText, "previewText"),
        projectId,
        sourceAssetId: required(args.sourceAssetId, "sourceAssetId")
      };
      break;
    case "preview":
      payload = {
        action: args.action,
        customVoiceId: required(args.customVoiceId, "customVoiceId"),
        previewText: required(args.previewText, "previewText"),
        projectId
      };
      break;
    case "rename":
      payload = {
        action: args.action,
        customVoiceId: required(args.customVoiceId, "customVoiceId"),
        name: required(args.name, "name"),
        projectId
      };
      break;
    case "delete":
      payload = {
        action: args.action,
        confirmedDelete: args.confirmedDelete === true,
        customVoiceId: required(args.customVoiceId, "customVoiceId"),
        projectId
      };
      break;
  }
  return manage(payload);
}
function customVoiceResult(action, result, deps) {
  const lines = [
    `Custom voice entitlement: ${result.isPro ? "Pro" : "Free"}`,
    `  slots: ${result.activeVoiceCount}/${result.voiceSlotsUnlimited ? "unlimited" : result.voiceSlotLimit}`,
    `  final custom-voice TTS: ${result.canUseCustomVoiceTts ? "allowed; standard TTS credits apply" : "requires Pro"}`,
    `  free clone trial available: ${result.freeTrialAvailable ? "yes" : "no"}`,
    `  Fish Audio provider available: ${result.providerAvailable ? "yes" : "no"}`
  ];
  if (result.voice) {
    lines.push(
      "",
      "Voice ready:",
      `  customVoiceId: ${result.voice.id}`,
      `  name: ${result.voice.name}`,
      `  status: ${result.voice.status}`,
      `  previewAssetId: ${result.voice.previewAssetId ?? "none"}`,
      `  previewUrl: ${result.voice.previewUrl ?? "none"}`,
      `  previewMediaKind: ${result.voice.previewUrl ? "audio" : "none"}`,
      `  previewText: ${result.voice.previewText ?? "none"}`
    );
  }
  if (!result.voice && result.voices.length > 0) {
    lines.push(
      "",
      "Voices:",
      ...result.voices.map(
        (voice) => `  - ${voice.name} | customVoiceId=${voice.id} | status=${voice.status} | previewUrl=${voice.previewUrl ?? "none"} | previewMediaKind=${voice.previewUrl ? "audio" : "none"} | previewText=${voice.previewText ?? "none"}`
      )
    );
  } else if (!result.voice) {
    lines.push("", "No custom voices yet.");
  }
  if (result.previewImportError) {
    lines.push(
      "",
      `Voice preview could not be added to the Media Pool: ${result.previewImportError}`,
      "The voice and preview are saved. Download previewUrl and import it with push_asset to recover; do not clone or synthesize again."
    );
  }
  const notice = action === "clone" || action === "check-create-access" || action === "list" && result.voices.length > 0 ? subscriptionNotice(deps, result) : void 0;
  return {
    content: [
      { text: lines.join("\n"), type: "text" },
      ...notice ? [{ text: notice.text, type: "text" }] : []
    ],
    structuredContent: {
      action,
      ...notice ? { customVoiceTts: notice.structured } : {},
      activeVoiceCount: result.activeVoiceCount,
      canUseCustomVoiceTts: result.canUseCustomVoiceTts,
      freeTrialAvailable: result.freeTrialAvailable,
      isPro: result.isPro,
      providerAvailable: result.providerAvailable,
      ...result.previewImportError ? { previewImportError: result.previewImportError } : {},
      ...result.voice ? { customVoiceId: result.voice.id } : {},
      voice: result.voice,
      voices: result.voices,
      voiceSlotLimit: result.voiceSlotLimit,
      ...result.voiceSlotsUnlimited !== void 0 ? { voiceSlotsUnlimited: result.voiceSlotsUnlimited } : {}
    }
  };
}
async function executeManageCustomVoice(context, deps, args) {
  return customVoiceResult(
    args.action,
    await callManageCustomVoice(
      deps.manageCustomVoice,
      context.projectId,
      args
    ),
    deps
  );
}
async function readVideoTranslationLanguages(deps) {
  if (!deps.listVideoTranslationLanguages) {
    throw new ToolError(
      "The video translation language catalog is unavailable in this runtime."
    );
  }
  const catalog = await deps.listVideoTranslationLanguages();
  return {
    content: [{ text: JSON.stringify(catalog), type: "text" }],
    structuredContent: catalog
  };
}
const draftProgressSchema = object$1({
  taskId: string().uuid(),
  projectId: string(),
  revision: number().int().positive(),
  status: _enum(["preparing", "ready", "failed", "submitting", "submitted"]),
  nextAction: string(),
  name: string().optional(),
  jobId: string().optional(),
  error: unknown().optional()
});
function translationDraftProgress(result, projectId) {
  const task = draftProgressSchema.parse(result);
  if (task.projectId !== projectId)
    throw new Error("Translation draft belongs to a different project.");
  const waiting = task.status === "preparing" && task.nextAction === "get";
  return {
    ...task,
    id: task.taskId,
    target: "video-translation",
    terminal: !waiting,
    ok: waiting || ["ready", "submitting", "submitted"].includes(task.status)
  };
}
async function readTranslationDraftProgress(input) {
  const entries = [];
  for (const taskId of input.taskIds) {
    string().uuid().parse(taskId);
    input.signal?.throwIfAborted();
    try {
      const task = await input.get({ projectId: input.projectId, taskId });
      input.signal?.throwIfAborted();
      if (task.taskId !== taskId)
        throw new Error("Translation status returned a different task ID.");
      entries.push(translationDraftProgress(task, input.projectId));
    } catch (error) {
      input.signal?.throwIfAborted();
      if (!(error instanceof BackendJsonError) || ![403, 404].includes(error.status))
        throw error;
      entries.push({
        id: taskId,
        taskId,
        target: "video-translation",
        status: "unavailable",
        terminal: true,
        ok: false,
        errorCode: error.code,
        errorMessage: error.message,
        httpStatus: error.status
      });
    }
  }
  return {
    target: "video-translation",
    entries,
    terminal: entries.every((entry) => entry.terminal),
    success: entries.every((entry) => entry.ok)
  };
}
function createSkillTools(input, progressTool) {
  const progress = typeof input === "function" ? progressTool : input.trackProgressTool;
  if (!progress) throw new Error("A real progress tool is required.");
  const submissionInput2 = async (extra) => {
    const resolved = await resolveToolInput(input, extra);
    const estimate = resolved.deps.estimateGeneration;
    return {
      ...resolved,
      deps: {
        ...resolved.deps,
        ...estimate ? {
          estimateGeneration: async (request) => {
            const quote = await estimate(request);
            if (quote.access && !quote.access.canSubmit)
              throw new ToolError(
                `${billingBlockMessage(quote.access)} ${billingBlockNextStep(quote.access)}`,
                {
                  code: quote.access.blockers[0],
                  details: {
                    access: quote.access,
                    featureKey: quote.access.featureKey
                  }
                }
              );
            return quote;
          }
        } : {}
      }
    };
  };
  const tools = [
    submitAvatarVideoTool(submissionInput2),
    manageVoiceTool(input),
    submitImageTool(submissionInput2),
    submitMusicTool(submissionInput2),
    submitSoundTool(submissionInput2),
    submitVideoTool(submissionInput2),
    videoTranslationTool(submissionInput2),
    submitLipsyncTool(submissionInput2),
    submitVoiceTool(submissionInput2),
    estimateGenerationTool(input),
    readBillingTool(input),
    videoPeopleTool(input),
    videoRemakeTool(submissionInput2),
    submitGenerationBatchTool(submissionInput2)
  ];
  return [
    ...tools.map(
      (tool) => tool.name.startsWith("submit_") || tool.name === "video_translation" ? withGenerationInputValidation(tool) : tool
    ),
    progress
  ];
}
function submitVideoTool(source) {
  return defineSkillTool(
    submitVideo.surfaces,
    submitVideo.name,
    submitVideo.description,
    submitVideo.schema.shape,
    async (args, extra) => {
      const input = await resolveToolInput(source, extra);
      const {
        billingPricing,
        pricingVersion,
        displayFields,
        draftFinalLabel,
        draftSource,
        estimatedCredits,
        isDraft,
        model,
        params,
        prompt,
        submission,
        timelineInputNotes
      } = await prepareVideoGeneration(input, args);
      await runGenerationGuard(input.deps, {
        creditEstimate: `${estimatedCredits} credits`,
        displayFields,
        prompt,
        skill: "video-gen"
      });
      const result = await input.deps.submit({
        expectedPricingPolicyId: billingPricing.policyId,
        expectedPricingVersion: pricingVersion,
        folder: args.folder,
        idempotencyKey: randomUUID(),
        model,
        name: generationName(
          args.name,
          draftSource ? `${draftSource.name} ${draftFinalLabel}` : prompt,
          "Video"
        ),
        params,
        projectId: input.projectId,
        provider: model,
        sessionId: input.sessionId,
        source: {
          client: "desktop-agent-skill",
          entrypoint: "skill/video-gen",
          skill: "video-gen"
        },
        submission,
        type: "video"
      });
      return withCreditEstimate(
        submittedResult(
          Boolean(input.asyncProgress),
          result,
          "video",
          "video",
          [
            ...timelineInputNotes,
            ...isDraft ? [
              `draft: this 480p clip is a draft, priced as any 480p clip. If the user wants it in 1080p, make the final with submit_video {"model":"${SEEDANCE25_MODEL_ALIAS}","fromDraft":"${toPrefixId(result.jobId)}"} within 7 days (add "resolution":"4k" for 4K); it reuses this prompt, references, duration, ratio and audio. To change any of them, submit a new 480p clip instead.`
            ] : [],
            ...draftSource ? [
              `mode: ${draftFinalLabel} final of draft "${draftSource.name}"; it keeps the draft's prompt, references, duration, ratio and audio, and is a new asset.`
            ] : [],
            ...args.returnLastFrame ? [
              `lastFrame: when the clip completes, its unwatermarked last frame is saved as image asset ${toPrefixId(deriveSeedanceLastFrameAssetId(result.jobId))}. Pass it as firstFrame of the next clip to continue the shot.`
            ] : []
          ]
        ),
        estimatedCredits
      );
    }
  );
}
async function prepareVideoGeneration(input, args, inputs = SUBMIT_MEDIA_INPUTS) {
  const load = (input2, value, expectedTypes, field) => isTimelineMediaReference(value) ? inputs.timeline(input2, value, expectedTypes, field) : inputs.asset(input2, value, expectedTypes, field);
  const model = args.model;
  const draftArgsError = getSeedanceDraftArgsError(args);
  if (draftArgsError) {
    throw new Error(`${draftArgsError.message} ${draftArgsError.hint}`);
  }
  const resolutionError = args.resolution && isSeedanceModel(model) ? getSeedanceResolutionError(model, args.resolution) : void 0;
  if (resolutionError) throw new Error(resolutionError);
  if (args.continueFrom && model !== "omni") {
    throw new ToolError(
      "continueFrom is only supported by the Omni video model."
    );
  }
  const isDraftFinal = args.fromDraft !== void 0;
  const normalized = isDraftFinal ? { duration: 0, prompt: "" } : normalizeVideoPrompt(args);
  const requestedTaskMode = args.taskMode ?? "generate";
  const taskMode = model === "omni" && args.continueFrom && requestedTaskMode !== "extend" ? "edit" : isSeedance25Model(model) && requestedTaskMode === "generate" && args.refVideos?.length === 1 && /^\s*edit (?:the video:|@video1\b)/i.test(normalized.prompt) ? "edit" : requestedTaskMode;
  if (model === "omni" && ((args.refVideos?.length ?? 0) > 0 || (args.refAudios?.length ?? 0) > 0)) {
    throw new Error(
      "submit_video Gemini Omni accepts image references only. Use refImages for subject references (up to 3), or seedance2 for video/audio references."
    );
  }
  const isKling = model === "kling" || isKling4Model(model);
  if (args.lastFrame && !args.firstFrame && model !== "minimax-h3" && !isKling) {
    throw new Error("lastFrame requires firstFrame for this video model.");
  }
  if (model === MINIMAX_H3_MAX_MODEL_ALIAS && (args.refAudios?.length ?? 0) > 0 && !args.refImages?.length && !args.refVideos?.length) {
    throw new Error(`${MINIMAX_H3_MAX_AUDIO_REQUIRES_VISUAL_MESSAGE}.`);
  }
  if (!isKling && (args.firstFrame || args.lastFrame) && ((args.refImages?.length ?? 0) > 0 || (args.refVideos?.length ?? 0) > 0 || (args.refAudios?.length ?? 0) > 0)) {
    throw new Error(
      "Frame inputs cannot be combined with reference image, video, or audio inputs."
    );
  }
  const middleFramesError = getKling4MiddleFramesError({
    durationSeconds: normalized.duration,
    middleFrames: args.middleFrames ?? [],
    imageInputCount: (args.firstFrame ? 1 : 0) + (args.lastFrame ? 1 : 0) + (args.refImages?.length ?? 0) + (args.middleFrames?.length ?? 0),
    model
  });
  if (middleFramesError) {
    throw new ToolError(`submit_video ${middleFramesError}`);
  }
  const hdrError = args.hdr ? getKling4HdrError(model, args.resolution ?? "720p") : void 0;
  if (hdrError) {
    throw new ToolError(
      `submit_video ${hdrError}`,
      `Omit hdr, or use model:"${KLING4_MODEL_ALIAS}" with resolution 1080p or 4k.`
    );
  }
  const readInputs = (read) => Promise.all([
    args.continueFrom ? read(input, args.continueFrom, ["video"], "continueFrom") : void 0,
    args.firstFrame ? read(input, args.firstFrame, ["image"], "firstFrame") : void 0,
    args.lastFrame ? read(input, args.lastFrame, ["image"], "lastFrame") : void 0,
    loadAvailableAssets(input, args.refImages, ["image"], "refImages", read),
    loadAvailableAssets(input, args.refVideos, ["video"], "refVideos", read),
    loadAvailableAssets(input, args.refAudios, ["audio"], "refAudios", read),
    Promise.all(
      (args.middleFrames ?? []).map(
        (frame, index) => read(input, frame.image, ["image"], `middleFrames[${index}].image`)
      )
    )
  ]);
  const checkInputs = ([
    sourceClip2,
    firstFrame2,
    lastFrame2,
    refImages2,
    refVideos2,
    refAudios2
  ]) => {
    if (model === "omni" && sourceClip2) {
      validateOmniSourceVideo({
        assetId: sourceClip2.id,
        durationSeconds: sourceClip2.durationSeconds,
        remoteUrl: sourceClip2.url
      });
    }
    if (isKling4Model(model)) {
      const issues = kling4ReferenceVideoIssues(refVideos2, model);
      if (issues.length > 0) {
        const { message, hint } = formatKling4ReferenceVideoIssues(
          issues,
          model
        );
        throw new ToolError(message, hint);
      }
    }
    if (isSeedanceModel(model)) {
      const mediaIssues = seedanceInputMediaIssues(model, {
        firstFrame: firstFrame2,
        lastFrame: lastFrame2,
        refAudios: refAudios2,
        refImages: refImages2,
        refVideos: refVideos2
      });
      if (mediaIssues.length > 0) {
        const { hint, message } = formatSeedanceInputMediaIssues(
          model,
          mediaIssues
        );
        throw new ToolError(message, hint);
      }
    }
    if (taskMode === "edit" && isSeedance25Model(model)) {
      const sourceDuration = refVideos2[0]?.durationSeconds;
      if (refVideos2.length !== 1 || typeof sourceDuration !== "number" || !Number.isFinite(sourceDuration) || sourceDuration < SEEDANCE25_MIN_DURATION_SECONDS || sourceDuration > SEEDANCE25_MAX_DURATION_SECONDS) {
        throw new Error(
          "Seedance 2.5 edit requires one 4-30 second source video with a known duration."
        );
      }
    }
  };
  if (inputs !== QUOTE_MEDIA_INPUTS && [
    args.continueFrom,
    args.firstFrame,
    args.lastFrame,
    ...(args.middleFrames ?? []).map((frame) => frame.image),
    ...args.refImages ?? [],
    ...args.refVideos ?? [],
    ...args.refAudios ?? []
  ].some((value) => value !== void 0 && isTimelineMediaReference(value)))
    checkInputs(await readInputs(measureMediaInput));
  const [draftSource, loaded] = await Promise.all([
    args.fromDraft ? inputs.asset(input, args.fromDraft, ["video"], "fromDraft") : void 0,
    readInputs(load)
  ]);
  checkInputs(loaded);
  const [
    sourceClip,
    firstFrame,
    lastFrame,
    refImages,
    refVideos,
    refAudios,
    middleImages
  ] = loaded;
  const middleFrames = sortKling4MiddleFrames(
    (args.middleFrames ?? []).map((frame, index) => ({
      asset: middleImages[index],
      atSeconds: frame.atSeconds,
      image: frame.image
    }))
  );
  const editSource = taskMode === "edit" && isSeedance25Model(model) ? refVideos[0] : sourceClip;
  const ratio = args.ratio ?? "16:9";
  const resolution = isDraftFinal ? isSeedance25DraftFinalResolution(args.resolution) ? args.resolution : SEEDANCE25_DEFAULT_DRAFT_FINAL_RESOLUTION : args.resolution ?? (model === "minimax-h3" || model === "minimax-h3-max" ? "768p" : "720p");
  const draftFinalLabel = isSeedance25DraftFinalResolution(resolution) ? seedance25DraftFinalLabel(resolution) : void 0;
  const isDraft = isSeedanceDraft(model, resolution);
  const aspectRatio = taskMode !== "generate" || isKling4Model(model) && args.ratio === void 0 && Boolean(
    firstFrame || lastFrame || middleFrames.length || refImages.length || refVideos.length
  ) || isSeedanceModel(model) && Boolean(firstFrame || lastFrame) && (isSeedance25Model(model) || args.ratio === void 0) ? "adaptive" : ratio;
  const guardReferences = [];
  if (draftSource) {
    guardReferences.push({
      assetId: draftSource.id,
      label: "Draft",
      mediaType: "video",
      name: draftSource.name,
      thumbnailUrl: null
    });
  }
  if (sourceClip) {
    guardReferences.push({
      assetId: sourceClip.id,
      label: "Source video",
      mediaType: "video",
      name: sourceClip.name,
      thumbnailUrl: null
    });
  }
  if (firstFrame) {
    guardReferences.push({
      assetId: firstFrame.id,
      label: "First frame",
      mediaType: "image",
      name: firstFrame.name,
      thumbnailUrl: null
    });
  }
  for (const { asset } of middleFrames) {
    guardReferences.push({
      assetId: asset.id,
      label: "Keyframe",
      mediaType: "image",
      name: asset.name,
      thumbnailUrl: null
    });
  }
  if (lastFrame) {
    guardReferences.push({
      assetId: lastFrame.id,
      label: "Last frame",
      mediaType: "image",
      name: lastFrame.name,
      thumbnailUrl: null
    });
  }
  for (const reference of refImages) {
    guardReferences.push({
      assetId: reference.id,
      label: "Reference image",
      mediaType: "image",
      name: reference.name,
      thumbnailUrl: null
    });
  }
  for (const reference of refVideos) {
    guardReferences.push({
      assetId: reference.id,
      label: "Reference video",
      mediaType: "video",
      name: reference.name,
      thumbnailUrl: null
    });
  }
  for (const reference of refAudios) {
    guardReferences.push({
      assetId: reference.id,
      label: "Reference audio",
      mediaType: "audio",
      name: reference.name,
      thumbnailUrl: null
    });
  }
  const params = draftSource ? { fromDraft: draftSource.id, model, resolution } : {
    aspectRatio,
    duration: taskMode === "edit" && editSource?.durationSeconds ? -1 : normalized.duration,
    model,
    prompt: taskMode === "edit" ? `Edit the video: ${normalized.prompt}` : taskMode === "extend" ? `Extend the video: ${normalized.prompt}` : normalized.prompt,
    resolution
  };
  if (sourceClip) {
    params.sourceAssetId = sourceClip.id;
    params.sourceDuration = sourceClip.durationSeconds;
    params.sourceVideoUrl = sourceClip.url;
    params.task = taskMode;
  }
  if (isDraft) params.draft = true;
  if (args.returnLastFrame) params.returnLastFrame = true;
  if (args.hdr) params.hdr = true;
  if (isSeedanceModel(model) && !draftSource) {
    params.functionMode = lastFrame ? "first_last_frames" : firstFrame ? "first_frame" : "omni_reference";
  }
  if (firstFrame) params.image = firstFrame.url;
  if (lastFrame) params.imageTail = lastFrame.url;
  const adaptiveSourceSize = isSeedanceModel(model) && !draftSource && (params.aspectRatio === "adaptive" || isSeedance25Model(model) && Boolean(firstFrame || lastFrame)) ? seedanceAdaptiveSourceSize({ firstFrame, lastFrame, refVideos }) : void 0;
  if (adaptiveSourceSize) params.adaptiveSourceSize = adaptiveSourceSize;
  if (middleFrames.length) {
    params.middleFrames = middleFrames.map(({ asset, atSeconds }) => ({
      atSeconds,
      url: asset.url
    }));
  }
  if (refImages.length)
    params.referenceImages = refImages.map(({ url }) => url);
  if (refVideos.length) {
    params.referenceVideos = refVideos.map(({ url }) => url);
    params.referenceVideoDurations = refVideos.flatMap(
      ({ durationSeconds }) => durationSeconds ? [durationSeconds] : []
    );
  }
  if (refAudios.length) {
    params.referenceAudios = refAudios.map(({ url }) => url);
    params.referenceAudioDurations = refAudios.flatMap(
      ({ durationSeconds }) => durationSeconds ? [durationSeconds] : []
    );
  }
  if (args.outputFormat) params.outputFormat = args.outputFormat;
  if (!input.deps.estimateGeneration) {
    throw new Error(
      "GENERATION_PRICE_UNAVAILABLE: this runtime cannot quote video generation."
    );
  }
  const {
    access,
    balance,
    billingPricing,
    pricingVersion,
    estimatedCredits,
    effectiveVideoSettings
  } = await input.deps.estimateGeneration({
    model,
    params,
    provider: model,
    type: "video"
  });
  if (!billingPricing?.policyId || pricingVersion !== void 0 && (typeof pricingVersion !== "string" || !/^[a-f0-9]{64}$/.test(pricingVersion)) || !Number.isFinite(estimatedCredits) || estimatedCredits < 0) {
    throw new Error(
      "GENERATION_PRICE_UNAVAILABLE: no valid video generation estimate was returned."
    );
  }
  const settings = requireVideoSettings(effectiveVideoSettings);
  if (middleFrames.length > 0 && (!Array.isArray(settings.keyframeSeconds) || settings.keyframeSeconds.length !== middleFrames.length || settings.keyframeSeconds.some(
    (seconds, index) => seconds !== middleFrames[index].atSeconds
  ))) {
    throw new ToolError(
      "GENERATION_PRICE_UNAVAILABLE: the backend did not confirm the requested middle frames. Retry after the video generation backend has been updated."
    );
  }
  const displayFields = generationSettingsDisplayFields(
    settings,
    // A final keeps its draft's model, and a remake's draft never names one.
    draftSource ? void 0 : getVideoGenerationModelLabel(model)
  );
  if (guardReferences.length > 0) {
    displayFields.push({
      items: guardReferences,
      key: "refs",
      label: "References",
      type: "references"
    });
  }
  const submission = {
    version: 1,
    type: "video",
    model,
    // As written: the edit/extend wrapper is ChatCut's, and reusing the
    // prompt with the same task adds it again. A final reuses its draft's.
    prompt: draftSource ? "" : normalized.prompt,
    settings: videoGenerationSettings(settings),
    inputs: draftSource ? [] : [
      ...sourceClip ? [submissionInput("source-video", args.continueFrom, sourceClip)] : [],
      ...firstFrame ? [submissionInput("first-frame", args.firstFrame, firstFrame)] : [],
      ...middleFrames.map(
        (frame) => submissionInput("keyframe", frame.image, frame.asset, {
          atSeconds: frame.atSeconds
        })
      ),
      ...lastFrame ? [submissionInput("last-frame", args.lastFrame, lastFrame)] : [],
      ...refImages.map(
        (asset, index) => submissionInput("reference-image", args.refImages?.[index], asset)
      ),
      ...refVideos.map(
        (asset, index) => submissionInput("reference-video", args.refVideos?.[index], asset)
      ),
      ...refAudios.map(
        (asset, index) => submissionInput("reference-audio", args.refAudios?.[index], asset)
      )
    ],
    ...draftSource ? { draftAssetId: draftSource.id } : {}
  };
  const timelineInputNotes = timelineInputReceipts([
    ["continueFrom", sourceClip],
    ["firstFrame", firstFrame],
    ["lastFrame", lastFrame],
    ...middleFrames.map(
      (frame, index) => [`middleFrames[${index}].image`, frame.asset]
    ),
    ...refImages.map((asset, index) => [`refImages[${index}]`, asset]),
    ...refVideos.map((asset, index) => [`refVideos[${index}]`, asset]),
    ...refAudios.map((asset, index) => [`refAudios[${index}]`, asset])
  ]);
  return {
    access,
    balance,
    draftFinalLabel,
    draftSource,
    billingPricing,
    pricingVersion,
    displayFields,
    estimatedCredits,
    isDraft,
    model,
    params,
    submission,
    timelineInputNotes,
    prompt: draftSource ? `${draftFinalLabel} final of draft "${draftSource.name}"` : normalized.prompt,
    settings
  };
}
function submissionInput(role, original, asset, extra = {}) {
  return original !== void 0 && isGenerationResourceUrl(original) ? { role, url: original, ...extra } : { role, assetId: asset.id, ...extra };
}
function imageSubmission(args, refs, settings) {
  const assetCount = args.referenceAssetIds?.length ?? 0;
  return {
    version: 1,
    type: "image",
    model: args.model,
    prompt: args.prompt,
    settings: imageGenerationSettings(settings),
    inputs: [
      ...refs.slice(0, assetCount).map((ref) => ({ role: "reference-image", assetId: ref.id })),
      ...(args.referenceUrls ?? []).map((url) => ({
        role: "reference-image",
        url
      }))
    ]
  };
}
function videoTranslationTool(source) {
  return defineSkillTool(
    submitVideoTranslation.surfaces,
    submitVideoTranslation.name,
    submitVideoTranslation.description,
    submitVideoTranslation.schema.shape,
    async (args, extra) => {
      const input = await resolveToolInput(source, extra);
      validateVideoTranslationAction(args);
      if (args.action === "list_languages")
        return readVideoTranslationLanguages(input.deps);
      if (args.action === "get") {
        if (!args.taskId || !input.deps.getVideoTranslation)
          throw new ToolError(
            "taskId and translation task support are required."
          );
        return translationDraftResult(
          input,
          await input.deps.getVideoTranslation({
            projectId: input.projectId,
            taskId: args.taskId
          }),
          extra
        );
      }
      if (args.action === "prepare") {
        const { action: _action, ...prepareArgs } = args;
        if (!input.deps.prepareVideoTranslation)
          throw new ToolError("Translation preparation is unavailable.");
        if (args.taskId) {
          if (!args.expectedRevision)
            throw new ToolError("Editing requires expectedRevision from get.");
          return translationDraftResult(
            input,
            await input.deps.prepareVideoTranslation({
              ...prepareArgs,
              projectId: input.projectId,
              idempotencyKey: translationPrepareKey(input.projectId, args)
            }),
            extra
          );
        }
        if (!args.sourceAssetId || !args.targetLanguage)
          throw new ToolError(
            "Initial prepare requires sourceAssetId and targetLanguage."
          );
        const sourceTranscriptSrt = args.sourceTranscriptSrt ?? await buildMemorySourceTranscriptSrt(input, args.sourceAssetId);
        const asset = await loadAvailableAsset(
          input,
          args.sourceAssetId,
          ["video"],
          "sourceAssetId",
          "video-translation"
        );
        return translationDraftResult(
          input,
          await input.deps.prepareVideoTranslation({
            ...prepareArgs,
            projectId: input.projectId,
            idempotencyKey: translationPrepareKey(input.projectId, {
              ...args,
              sourceTranscriptSrt
            }),
            sourceAssetId: asset.id,
            sourceTranscriptSrt,
            sourceUrl: asset.url,
            sourceDuration: asset.durationSeconds,
            sourceWidth: asset.width,
            sourceHeight: asset.height,
            sourceFps: asset.fps,
            sourceHasAudioTrack: asset.hasAudio,
            sourceMimeType: asset.mimeType
          }),
          extra
        );
      }
      if (!args.taskId || !args.revision || typeof args.audioOnly !== "boolean" || !input.deps.getVideoTranslation || !input.deps.generateVideoTranslation)
        throw new ToolError(
          "generate requires taskId, revision and an explicit audioOnly choice."
        );
      const draft = await input.deps.getVideoTranslation({
        projectId: input.projectId,
        taskId: args.taskId
      });
      if (draft.revision !== args.revision)
        throw new ToolError(
          "The translation draft changed. Read and review the latest revision before generating."
        );
      if (draft.status !== "ready" && draft.status !== "submitted" && draft.status !== "submitting")
        throw new ToolError(
          "The translation draft is not ready. Use get to inspect its state; do not recreate the task."
        );
      if (!draft.sourceTranscriptSrt || !draft.targetTranscriptSrt)
        throw new ToolError(
          "The draft has no complete source and target text to review."
        );
      translationGenerationCreditEstimate(
        draft.generationCreditEstimates,
        args.audioOnly
      );
      const quote = await requireGenerationQuote(input.deps, {
        type: "video-translation",
        provider: "heygen-video-translation",
        model: "heygen-video-translation",
        params: {
          mode: "speed",
          translateAudioOnly: args.audioOnly,
          duration: draft.generationCreditEstimates?.durationSeconds
        }
      });
      await runGenerationGuard(input.deps, {
        skill: "video-translation",
        creditEstimate: `${quote.estimatedCredits} credits`,
        prompt: "Confirm this reviewed version for generation. Your source-language corrections have to be reflected in the saved translation draft; that target draft controls the spoken words. You may approve based on the source-language review without knowing the target language.",
        displayFields: [
          {
            key: "source-video",
            label: "Video",
            type: "references",
            items: [
              {
                assetId: draft.sourceAssetId,
                label: "Video",
                name: "Video",
                mediaType: "video",
                thumbnailUrl: null
              }
            ]
          },
          {
            key: "target-language",
            label: "Target language",
            type: "text",
            value: draft.targetLanguage
          },
          {
            key: "source",
            label: "Source review text",
            type: "text",
            value: readableTranslationSrt(draft.sourceTranscriptSrt)
          },
          {
            key: "target",
            label: "Final spoken translation",
            type: "text",
            value: readableTranslationSrt(draft.targetTranscriptSrt)
          },
          {
            key: "lipsync",
            label: "Lip sync",
            type: "text",
            value: args.audioOnly ? "off" : "on"
          }
        ]
      });
      const generate = input.deps.generateVideoTranslation;
      const generationRequest = {
        expectedPricingPolicyId: quote.billingPricing.policyId,
        expectedPricingVersion: quote.pricingVersion,
        ...draft.jobId ? { jobId: draft.jobId } : {},
        projectId: input.projectId,
        taskId: args.taskId,
        revision: args.revision,
        audioOnly: args.audioOnly,
        name: args.name
      };
      return translationTaskResult(await generate(generationRequest));
    }
  );
}
function readableTranslationSrt(srt) {
  return srt.replace(/\r/g, "").replace(/\[\d+(?:\.\d+)? seconds? silent\]/gi, "").split("\n\n").map(
    (cue) => cue.split("\n").filter((line) => !/^\d+$/.test(line.trim()) && !line.includes(" --> ")).join("\n")
  ).join("\n\n").trim();
}
function translationPrepareKey(projectId, args) {
  return createHash("sha256").update(JSON.stringify({ projectId, ...args })).digest("hex");
}
function translationTaskResult(result) {
  return {
    content: [{ type: "text", text: JSON.stringify(result) }],
    structuredContent: result
  };
}
async function translationDraftResult(input, result, extra) {
  const port = input.progressWake;
  if (!port) return translationTaskResult(result);
  extra?.signal?.throwIfAborted();
  const entry = translationDraftProgress(result, input.projectId);
  const query = { target: "video-translation", ids: [entry.taskId] };
  try {
    if (entry.terminal) {
      await port.observeTerminal(query);
      return translationTaskResult(result);
    }
    const wake = await port.register(
      query,
      "Read the same draft and continue source-text review; preserve text review and final paid authorization.",
      { [entry.taskId]: entry.name ?? null }
    );
    return translationTaskResult({
      ...result,
      wake,
      guidance: "Automatic draft follow-up registered. The translation service is preparing the translated draft; this is separate from source transcription. Explain that you are waiting for the translation draft, not for the source transcript. Tell the user you will continue automatically and end this turn. Do not poll, sleep, create another draft or generate paid video. When resumed, get this same task and continue review under the latest user instructions."
    });
  } catch (error) {
    extra?.signal?.throwIfAborted();
    return {
      ...translationTaskResult({
        ...result,
        followUp: {
          status: "failed",
          errorType: error instanceof Error ? error.name : typeof error,
          errorMessage: error instanceof Error ? error.message : String(error)
        },
        guidance: "The draft request succeeded, but automatic follow-up could not be saved. Preserve this taskId and the returned text/status. Explain that automatic continuation is unavailable; recover with get on this same task. Do not create another draft or claim background monitoring is registered."
      }),
      isError: true
    };
  }
}
function submitLipsyncTool(source) {
  return defineSkillTool(
    submitLipsync.surfaces,
    submitLipsync.name,
    submitLipsync.description,
    submitLipsync.schema.shape,
    async (args, extra) => {
      const input = await resolveToolInput(source, extra);
      const video = await loadAvailableAsset(
        input,
        args.sourceVideoAssetId,
        ["video"],
        "sourceVideoAssetId"
      );
      const audioIssue = lipsyncSourceAudioIssue(video.hasAudio);
      if (audioIssue)
        throw new ToolError(`${audioIssue.code}: ${audioIssue.message}`);
      const audio2 = await loadAvailableAsset(
        input,
        args.speechAudioAssetId,
        ["audio"],
        "speechAudioAssetId"
      );
      const durationIssue = lipsyncDurationIssue(
        video.durationSeconds,
        audio2.durationSeconds,
        args.durationPolicy
      );
      if (durationIssue)
        throw new ToolError(`${durationIssue.code}: ${durationIssue.message}`);
      const quote = await requireGenerationQuote(input.deps, {
        provider: "heygen-lipsync",
        model: "heygen-lipsync",
        type: "lipsync",
        params: {
          duration: Math.max(
            video.durationSeconds,
            audio2.durationSeconds
          )
        }
      });
      await runGenerationGuard(input.deps, {
        skill: "lipsync",
        creditEstimate: `${quote.estimatedCredits} credits`,
        prompt: `Align "${video.name}" to the final speech "${audio2.name}"`,
        displayFields: [
          {
            key: "source-video",
            label: "Video",
            type: "references",
            items: [
              {
                assetId: video.id,
                label: "Video",
                name: video.name,
                mediaType: "video",
                thumbnailUrl: null
              }
            ]
          },
          {
            key: "final-audio",
            label: "New speech",
            type: "references",
            items: [
              {
                assetId: audio2.id,
                label: "New speech",
                name: audio2.name,
                mediaType: "audio",
                thumbnailUrl: null
              }
            ]
          },
          {
            key: "source-duration",
            label: "Original video duration",
            type: "text",
            value: String(video.durationSeconds)
          },
          {
            key: "audio-duration",
            label: "New speech duration",
            type: "text",
            value: String(audio2.durationSeconds)
          },
          {
            key: "duration-policy",
            label: "Duration choice",
            type: "text",
            value: args.durationPolicy
          }
        ]
      });
      const requestKey = lipsyncRequestKey(input.projectId, args);
      const result = await input.deps.submit({
        expectedPricingPolicyId: quote.billingPricing.policyId,
        expectedPricingVersion: quote.pricingVersion,
        folder: args.folder,
        idempotencyKey: requestKey,
        projectId: input.projectId,
        sessionId: input.sessionId,
        type: "lipsync",
        provider: "heygen-lipsync",
        model: "heygen-lipsync",
        name: args.name?.trim() || `${video.name} (lip sync)`,
        params: {
          sourceAssetId: video.id,
          audioAssetId: audio2.id,
          durationPolicy: args.durationPolicy,
          sourceUrl: video.url,
          audioUrl: audio2.url,
          sourceDuration: video.durationSeconds,
          audioDuration: audio2.durationSeconds,
          sourceWidth: video.width,
          sourceHeight: video.height,
          sourceFps: video.fps,
          sourceMimeType: video.mimeType,
          audioMimeType: audio2.mimeType
        },
        source: {
          client: "desktop-agent-skill",
          entrypoint: "skill/lipsync",
          skill: "lipsync"
        }
      });
      const response = withCreditEstimate(
        submittedResult(
          Boolean(input.asyncProgress),
          result,
          "lip sync",
          "lipsync"
        ),
        quote.estimatedCredits
      );
      const identity = {
        requestKey,
        ...args.requestId ? { requestId: args.requestId } : {}
      };
      return {
        ...response,
        content: [
          ...response.content,
          { type: "text", text: JSON.stringify(identity) }
        ],
        structuredContent: { ...response.structuredContent, ...identity }
      };
    }
  );
}
function submitImageTool(source) {
  return defineSkillTool(
    submitImage.surfaces,
    submitImage.name,
    submitImage.description,
    submitImage.schema.shape,
    async (args, extra) => {
      const input = await resolveToolInput(source, extra);
      const { count, params, provider, quote, settings, unpricedReferences } = await prepareImageGeneration(input, args);
      const refs = [];
      const timelineInputNotes = [];
      for (const [index, assetId] of (args.referenceAssetIds ?? []).entries())
        refs.push(
          await loadImageReference(
            input,
            assetId,
            `referenceAssetIds[${index}]`,
            timelineInputNotes
          )
        );
      for (const url of args.referenceUrls ?? []) {
        if (!input.deps.loadGenerationImageReference)
          throw new Error("Resource image reference loading is unavailable.");
        refs.push(await input.deps.loadGenerationImageReference(url));
      }
      const displayFields = [
        ...generationSettingsDisplayFields(
          settings,
          getImageGenerationModelLabel(args.model)
        ),
        ...count > 1 ? [
          {
            key: "count",
            label: "Count",
            type: "text",
            value: `× ${count}`
          }
        ] : []
      ];
      if (refs.length > 0) {
        displayFields.push({
          items: refs.map((reference) => ({
            assetId: reference.id,
            label: "Reference",
            mediaType: "image",
            name: reference.name,
            thumbnailUrl: null
          })),
          key: "refs",
          label: "Reference images",
          type: "references"
        });
      }
      if (imageEstimateCaveat(args.model, unpricedReferences, args.outputFormat))
        displayFields.push({
          key: "estimate-note",
          label: "Estimate",
          type: "text",
          value: args.outputFormat === "svg" ? "svg-usage" : "reference-input"
        });
      await runGenerationGuard(input.deps, {
        creditEstimate: `${creditTotal(quote.estimatedCredits, count)} credits`,
        displayFields,
        prompt: args.prompt,
        skill: "image-gen"
      });
      const attempts = Array.from({ length: count }, (_, index) => ({
        attemptId: randomUUID(),
        name: `${generationName(args.name, args.prompt, "Image")}${count > 1 ? ` ${index + 1}` : ""}`
      }));
      const outcomes = await Promise.allSettled(
        attempts.map(
          async ({ attemptId, name }) => input.deps.submit({
            expectedPricingPolicyId: quote.billingPricing.policyId,
            expectedPricingVersion: quote.pricingVersion,
            folder: args.folder,
            idempotencyKey: attemptId,
            model: args.model,
            name,
            params: {
              ...params,
              ...refs.length ? { referenceImages: refs } : {}
            },
            projectId: input.projectId,
            provider,
            sessionId: input.sessionId,
            source: {
              client: "desktop-agent-skill",
              entrypoint: "skill/image-gen",
              skill: "image-gen"
            },
            submission: imageSubmission(args, refs, settings),
            type: "image"
          })
        )
      );
      if (count === 1 && outcomes[0].status === "rejected")
        throw outcomes[0].reason;
      const submitted = outcomes.flatMap(
        (outcome, index) => outcome.status === "fulfilled" ? [{ ...outcome.value, name: attempts[index].name }] : []
      );
      const jobs = submitted.map(({ jobId }) => jobId);
      const failedSubmissions = outcomes.flatMap((outcome, index) => {
        if (outcome.status === "fulfilled") return [];
        const error = outcome.reason;
        const pending = error instanceof PendingGenerationSubmitError ? error : void 0;
        const sourceError = pending ? pending.cause : error;
        const failure = asGenerationErrorBody(sourceError) ?? serializeToolError(sourceError);
        return [
          {
            ...attempts[index],
            ...pending ? { outputAssetId: pending.outputAssetId } : {},
            message: error instanceof Error ? error.message : String(error),
            ...failure.code ? { code: failure.code } : {},
            ...failure.details ? { details: failure.details } : {},
            status: !pending && isDefiniteGenerationSubmitFailure(error) ? "failed" : "unknown"
          }
        ];
      });
      if (failedSubmissions.length)
        return withCreditEstimate(
          {
            isError: true,
            content: [
              {
                type: "text",
                text: [
                  `Submitted ${jobs.length} of ${count} image generation jobs.`,
                  ...submitted.map(
                    (job) => `- ${job.name}: accepted jobId ${job.jobId}; ${formatAcceptedGenerationPricing(job)}`
                  ),
                  ...failedSubmissions.map(
                    ({ attemptId, outputAssetId, name, message, status }) => `- ${name}: ${status} submission; attemptId ${attemptId}${outputAssetId ? `, pending outputAssetId ${outputAssetId}` : ""}. ${message}`
                  ),
                  ...folderLine(...submitted) ? [folderLine(...submitted).trimEnd()] : [],
                  "Keep the accepted jobs. Use track_progress to inspect them and resolve each unknown submission by its outputAssetId when present, otherwise its attemptId, before repeating work. These IDs support lookup; they do not add a same-key retry input to submit_image.",
                  "The estimate below is the quote for all requested images, not a settled charge."
                ].join("\n")
              }
            ],
            structuredContent: {
              status: jobs.length ? "partially_submitted" : "submission_incomplete",
              type: "image",
              requestedCount: count,
              jobIds: jobs,
              submitted,
              failedSubmissions
            }
          },
          quote.estimatedCredits,
          count,
          imageEstimateCaveat(
            args.model,
            unpricedReferences,
            args.outputFormat
          )
        );
      return withCreditEstimate(
        withNotes(
          submittedJobsResult(Boolean(input.asyncProgress), submitted, "image"),
          timelineInputNotes
        ),
        quote.estimatedCredits,
        count,
        imageEstimateCaveat(args.model, unpricedReferences, args.outputFormat)
      );
    }
  );
}
function readBillingTool(source) {
  return defineSkillTool(
    readBilling.surfaces,
    readBilling.name,
    readBilling.description,
    readBilling.schema.shape,
    async (args, extra) => {
      const input = await resolveToolInput(source, extra);
      if (!input.deps.readBilling)
        throw new ToolError(
          "BILLING_UNAVAILABLE: this runtime cannot read current account facts."
        );
      const result = await input.deps.readBilling(args);
      return {
        content: [{ type: "text", text: JSON.stringify(result) }],
        structuredContent: { ...result }
      };
    },
    { category: "read", readOnly: true }
  );
}
function estimateGenerationTool(source) {
  return defineSkillTool(
    estimateGeneration.surfaces,
    estimateGeneration.name,
    estimateGeneration.description,
    estimateGeneration.schema.shape,
    async (args, extra) => {
      const input = await resolveToolInput(source, extra);
      if (args.tool === "submit_avatar_video")
        return avatarVideoQuoteResult(
          input,
          await quoteAvatarVideo(
            input,
            parseGenerationInput(
              submitAvatarVideo.schema,
              args.tool,
              args.input
            )
          )
        );
      const {
        access,
        balance,
        caveat,
        estimatedCredits,
        jobCount,
        settings,
        pricingVersion
      } = await quoteGeneration(input, args.tool, args.input);
      return withCreditEstimate(
        {
          content: [
            {
              text: `${access && !access.canSubmit ? `${billingBlockMessage(access)} ${billingBlockNextStep(access)}
` : ""}Quoted this one ${args.tool} call for destination project ${input.projectId}; nothing was submitted and no approval was requested. Effective settings: ${JSON.stringify(settings)}.${balance !== void 0 ? `
Current admission balance: ${balance} credits.` : ""}`,
              type: "text"
            }
          ],
          structuredContent: {
            ...balance !== void 0 ? { balance } : {},
            access: access ?? null,
            ...pricingVersion !== void 0 ? { pricingVersion } : {},
            eligibility: access ? access.canSubmit ? "available" : "blocked" : "unknown",
            jobCount,
            destinationProjectId: input.projectId,
            ...args.tool === "submit_image" ? {
              referenceInputs: {
                assetIds: args.input.referenceAssetIds ?? [],
                urls: args.input.referenceUrls ?? [],
                count: (Array.isArray(args.input.referenceAssetIds) ? args.input.referenceAssetIds.length : 0) + (Array.isArray(args.input.referenceUrls) ? args.input.referenceUrls.length : 0),
                ...caveat ? { additionalInputCredits: null } : {}
              }
            } : {},
            settings,
            tool: args.tool,
            ...quoteBillingRecovery(access)
          }
        },
        estimatedCredits,
        jobCount,
        caveat
      );
    },
    { category: "read", readOnly: true }
  );
}
function avatarVideoQuoteResult(input, quote) {
  const tool = "submit_avatar_video";
  const destination = `Quoted this one ${tool} call for destination project ${input.projectId}; nothing was submitted, no look was built and no approval was requested.`;
  if (quote.status === "blocked")
    return {
      content: [
        {
          text: `${avatarQuoteBlockMessage(quote.block)}
${destination}`,
          type: "text"
        }
      ],
      structuredContent: {
        access: null,
        blockers: [quote.block.code],
        destinationProjectId: input.projectId,
        eligibility: "blocked",
        tool
      }
    };
  const {
    access,
    balance,
    jobCount,
    look,
    pricingVersion,
    settings,
    videoCredits
  } = quote;
  const blockedAccess = [access, look?.access].find(
    (entry) => entry && !entry.canSubmit
  );
  const estimatedCredits = avatarQuoteTotal(videoCredits, look);
  return {
    content: [
      {
        text: `${blockedAccess ? `${billingBlockMessage(blockedAccess)} ${billingBlockNextStep(blockedAccess)}
` : ""}${destination} Effective settings: ${JSON.stringify(settings)}.${balance !== void 0 ? `
Current admission balance: ${balance} credits.` : ""}`,
        type: "text"
      },
      { text: avatarQuoteCostText(quote), type: "text" }
    ],
    structuredContent: {
      ...balance !== void 0 ? { balance } : {},
      ...pricingVersion !== void 0 ? { pricingVersion } : {},
      access: access ?? null,
      ...look?.access ? { lookAccess: look.access } : {},
      eligibility: avatarQuoteEligibility(quote),
      jobCount,
      destinationProjectId: input.projectId,
      settings,
      tool,
      estimatedCredits,
      // Segments differ in length, so only a single job has its own price.
      ...jobCount === 1 ? { estimatedCreditsPerJob: videoCredits } : {},
      lineItems: avatarQuoteLineItems(quote),
      ...quoteBillingRecovery(blockedAccess)
    }
  };
}
function quoteBillingRecovery(access) {
  if (!access || access.canSubmit) return {};
  const blockedAccount = access.featureAllowed ? access.payer : access.featureAccount;
  if (blockedAccount === "project-owner") return {};
  const code = access.blockers.find(
    (blocker) => blocker === "FEATURE_NOT_INCLUDED" || blocker === "INSUFFICIENT_CREDITS"
  );
  if (!code) return {};
  return {
    billingRecovery: {
      code,
      message: billingBlockMessage(access),
      details: access.featureKey ? { featureKey: access.featureKey } : {}
    }
  };
}
async function quoteGeneration(input, tool, raw) {
  switch (tool) {
    case "submit_sound": {
      const args = parseGenerationInput(submitSound.schema, tool, raw);
      const params = soundGenerationParams(args);
      const quote = await requireGenerationQuote(input.deps, {
        type: "sound",
        provider: "elevenlabs",
        model: "eleven_sound_v1",
        params
      });
      return {
        access: quote.access,
        pricingVersion: quote.pricingVersion,
        balance: quote.balance,
        estimatedCredits: quote.estimatedCredits,
        jobCount: 1,
        settings: {
          durationSeconds: params.durationSeconds ?? 4,
          promptInfluence: params.promptInfluence ?? 0.3
        }
      };
    }
    case "submit_video_remake": {
      const args = parseGenerationInput(submitVideoRemake.schema, tool, raw);
      const prepared = await quoteVideoRemake(input, args);
      return {
        access: prepared.quote.videoAccess,
        balance: prepared.quote.videoAccess?.availableCredits,
        estimatedCredits: prepared.quote.breakdown.video,
        jobCount: 1,
        settings: {
          mode: prepared.mode,
          resolution: prepared.resolution,
          durationSeconds: prepared.seconds,
          start: prepared.start
        }
      };
    }
    case "submit_image": {
      const args = parseGenerationInput(submitImage.schema, tool, raw);
      const { count, quote, settings, unpricedReferences } = await prepareImageGeneration(input, args);
      return {
        access: quote.access,
        pricingVersion: quote.pricingVersion,
        balance: quote.balance,
        caveat: imageEstimateCaveat(
          args.model,
          unpricedReferences,
          args.outputFormat
        ),
        estimatedCredits: quote.estimatedCredits,
        jobCount: count,
        settings: { ...settings }
      };
    }
    case "submit_video": {
      const args = parseGenerationInput(submitVideo.schema, tool, raw);
      const { access, balance, estimatedCredits, settings, pricingVersion } = await prepareVideoGeneration(input, args, QUOTE_MEDIA_INPUTS);
      return {
        access,
        pricingVersion,
        balance,
        estimatedCredits,
        jobCount: 1,
        settings: { ...settings }
      };
    }
    case "submit_music": {
      const args = parseGenerationInput(submitMusic.schema, tool, raw);
      const { model, params } = musicGenerationRequest(args, "estimate");
      const quote = await requireGenerationQuote(input.deps, {
        model,
        params,
        provider: "mureka",
        type: "music"
      });
      return {
        access: quote.access,
        pricingVersion: quote.pricingVersion,
        balance: quote.balance,
        estimatedCredits: quote.estimatedCredits,
        jobCount: 1,
        settings: {
          model,
          generationType: params.generationType,
          count: params.n
        }
      };
    }
    case "submit_voice": {
      const args = parseGenerationInput(submitVoice.schema, tool, raw);
      const { model, provider, quote, voiceId } = await prepareVoiceGeneration(
        input,
        args
      );
      return {
        access: quote.access,
        pricingVersion: quote.pricingVersion,
        balance: quote.balance,
        estimatedCredits: quote.estimatedCredits,
        jobCount: 1,
        settings: {
          model,
          provider,
          voiceId,
          textCharacters: Array.from(args.text.trim()).length
        }
      };
    }
  }
}
async function prepareImageGeneration(input, args) {
  const modelConfig = IMAGE_GENERATION_MODEL_CONFIGS[args.model];
  const sizeError = args.layerDecomposition && args.imageSize === "auto" || isKlingImage4(args.model) && args.longImage ? void 0 : getImageGenerationSizeError(args.model, args.imageSize);
  if (sizeError) throw new ToolError(sizeError);
  const aspectError = getImageGenerationAspectRatioError(
    args.model,
    args.aspectRatio
  );
  if (aspectError) throw new ToolError(aspectError);
  const referenceCount = (args.referenceAssetIds?.length ?? 0) + (args.referenceUrls?.length ?? 0);
  if (!args.prompt.trim() && !args.layerDecomposition)
    throw new ToolError("A prompt is required for image generation.");
  if (args.layerDecomposition && referenceCount !== 1)
    throw new ToolError(
      "Layer decomposition requires exactly one PNG/JPEG reference."
    );
  if (referenceCount > modelConfig.maxReferenceImages)
    throw new ToolError(
      `${args.model} supports at most ${modelConfig.maxReferenceImages} combined reference images, got ${referenceCount}.`
    );
  const promptLengthError = getGptImagePromptLengthError(
    args.model,
    args.prompt
  );
  if (promptLengthError) throw new ToolError(promptLengthError);
  const optionError = getImageOptionError(args.model, {
    ...args,
    referenceCount
  });
  if (optionError) throw new ToolError(optionError);
  if (args.longImage && args.aspectRatio)
    throw new ToolError(
      "Kling long images set their own page shape; omit aspectRatio."
    );
  const count = args.count ?? 1;
  const provider = IMAGE_GENERATION_MODEL_CONFIGS[args.model].provider;
  const params = {
    aspectRatio: args.aspectRatio ?? (provider === "kling-image" ? "auto" : "16:9"),
    imageSize: args.imageSize ?? getDefaultImageSize(args.model, args),
    model: args.model,
    prompt: args.prompt,
    ...provider === "openai" ? {
      quality: args.quality ?? "high",
      ...args.background ? { background: args.background } : {}
    } : {},
    ...args.complexity ? { complexity: args.complexity } : {},
    ...args.outputFormat ? { outputFormat: args.outputFormat } : {},
    ...args.frameCount ? { frameCount: args.frameCount } : {},
    ...args.frameDurationMs ? { frameDurationMs: args.frameDurationMs } : {},
    ...isSeedream55(args.model) ? {
      ...seedreamGenerationParams(args),
      ...args.background ? { background: args.background } : {}
    } : {},
    ...provider === "kling-image" ? klingImageGenerationParams(args) : {}
  };
  const references = [];
  for (const [index, assetId] of (args.referenceAssetIds ?? []).entries()) {
    const field = `referenceAssetIds[${index}]`;
    if (isTimelineMediaReference(assetId)) {
      const { mimeType: mimeType2 } = await requireTimelineInputs(input, field).describe(
        assetId,
        "image",
        field
      );
      references.push({ mimeType: mimeType2 });
      continue;
    }
    if (!input.deps.describeAssetReference)
      throw new Error("Image reference lookup is unavailable.");
    const { height, mimeType, width } = await input.deps.describeAssetReference(assetId);
    const klingSizeError = isKlingImage4(args.model) ? getKlingReferenceSizeError({ height, width }) : void 0;
    if (klingSizeError) throw new ToolError(`${field}: ${klingSizeError}`);
    references.push({
      mimeType,
      ...width && height ? { height, width } : {}
    });
  }
  for (const _url of args.referenceUrls ?? []) references.push({});
  if (args.layerDecomposition && references.some(
    (reference) => reference.mimeType && !["image/png", "image/jpeg"].includes(reference.mimeType)
  ))
    throw new ToolError("Layer decomposition requires PNG/JPEG input.");
  const quote = await requireGenerationQuote(input.deps, {
    model: args.model,
    jobCount: count,
    params: references.length ? { ...params, referenceImages: references } : params,
    provider,
    type: "image"
  });
  const settings = requireImageSettings(quote.effectiveImageSettings);
  const unpricedReferences = references.filter(
    (reference) => !reference.width || !reference.height
  ).length;
  return { count, params, provider, quote, settings, unpricedReferences };
}
function submitMusicTool(source) {
  return defineSkillTool(
    submitMusic.surfaces,
    submitMusic.name,
    submitMusic.description,
    submitMusic.schema.shape,
    async (args, extra) => {
      const input = await resolveToolInput(source, extra);
      const { isSong, lyrics, model, params, prompt } = musicGenerationRequest(args);
      const quote = await requireGenerationQuote(input.deps, {
        model,
        params,
        provider: "mureka",
        type: "music"
      });
      const result = await input.deps.submit({
        expectedPricingPolicyId: quote.billingPricing.policyId,
        expectedPricingVersion: quote.pricingVersion,
        folder: args.folder,
        idempotencyKey: randomUUID(),
        model,
        name: generationName(args.name, lyrics || prompt, "Music"),
        params,
        projectId: input.projectId,
        provider: "mureka",
        sessionId: input.sessionId,
        source: {
          client: "desktop-agent-skill",
          entrypoint: "skill/music",
          skill: "music"
        },
        type: "music"
      });
      return submittedResult(
        Boolean(input.asyncProgress),
        result,
        isSong ? "vocal song" : "music",
        "music"
      );
    }
  );
}
function musicGenerationRequest(args, mode = "submit") {
  const prompt = args.prompt?.trim();
  const lyrics = args.lyrics?.trim();
  const isSong = args.generationType === "song";
  if (isSong && !lyrics && mode === "submit")
    throw new Error("lyrics is required for song generation.");
  if (!isSong && !prompt) throw new Error(INSTRUMENTAL_PROMPT_REQUIRED_MESSAGE);
  if (!isSong && (args.lyrics !== void 0 || args.gender !== void 0)) {
    throw new Error("lyrics and gender are only valid for song generation.");
  }
  const model = isSong ? MUREKA_SONG_MODEL_ID : MUREKA_INSTRUMENTAL_MODEL_ID;
  const params = isSong ? {
    ...args.gender ? { gender: args.gender } : {},
    generationType: "song",
    lyrics,
    model: MUREKA_SONG_MODEL_ID,
    n: MUREKA_GENERATION_COUNT,
    ...prompt ? { prompt } : {}
  } : {
    generationType: "instrumental",
    model: MUREKA_INSTRUMENTAL_MODEL_ID,
    n: MUREKA_GENERATION_COUNT,
    prompt
  };
  return { isSong, lyrics, model, params, prompt };
}
function submitSoundTool(source) {
  return defineSkillTool(
    submitSound.surfaces,
    submitSound.name,
    submitSound.description,
    submitSound.schema.shape,
    async (args, extra) => {
      const input = await resolveToolInput(source, extra);
      const params = soundGenerationParams(args);
      const quote = await requireGenerationQuote(input.deps, {
        model: "eleven_sound_v1",
        params,
        provider: "elevenlabs",
        type: "sound"
      });
      const result = await input.deps.submit({
        expectedPricingPolicyId: quote.billingPricing.policyId,
        expectedPricingVersion: quote.pricingVersion,
        folder: args.folder,
        idempotencyKey: randomUUID(),
        model: "eleven_sound_v1",
        name: generationName(args.name, args.prompt, "Sound effect"),
        params,
        projectId: input.projectId,
        provider: "elevenlabs",
        sessionId: input.sessionId,
        source: {
          client: "desktop-agent-skill",
          entrypoint: "skill/voice/sound-effects",
          skill: "voice"
        },
        type: "sound"
      });
      return submittedResult(
        Boolean(input.asyncProgress),
        result,
        "sound effect",
        "sound"
      );
    }
  );
}
function submitVoiceTool(source) {
  return defineSkillTool(
    submitVoice.surfaces,
    submitVoice.name,
    submitVoice.description,
    submitVoice.schema.shape,
    async (args, extra) => {
      const input = await resolveToolInput(source, extra);
      const { model, params, provider, quote, voiceId } = await prepareVoiceGeneration(input, args);
      await runGenerationGuard(input.deps, {
        skill: "voice",
        prompt: args.text,
        creditEstimate: `${quote.estimatedCredits} credits`
      });
      const result = await input.deps.submit({
        expectedPricingPolicyId: quote.billingPricing.policyId,
        expectedPricingVersion: quote.pricingVersion,
        folder: args.folder,
        idempotencyKey: voiceRequestKey({
          projectId: input.projectId,
          provider,
          model,
          params,
          requestId: args.requestId
        }),
        model,
        name: generationName(args.name, args.text, "Voiceover"),
        params,
        projectId: input.projectId,
        provider,
        sessionId: input.sessionId,
        source: {
          client: "desktop-agent-skill",
          entrypoint: "skill/voice",
          skill: "voice"
        },
        type: "voice"
      });
      return withCreditEstimate(
        submittedVoiceResult(
          Boolean(input.asyncProgress),
          result,
          provider,
          provider === "fish-audio" ? voiceId : void 0
        ),
        quote.estimatedCredits
      );
    }
  );
}
async function prepareVoiceGeneration(input, args) {
  const { provider, voiceId } = await resolveTtsVoiceSelection(
    args,
    input.deps.resolveVoiceRefForTts
  );
  const params = {
    text: args.text,
    voiceId
  };
  let model;
  if (provider === "elevenlabs") {
    model = args.modelId ?? ELEVENLABS_DEFAULT_MODEL;
    const issue = validateElevenlabsTts({ ...args, modelId: model });
    if (issue)
      throw new ToolError(issue.message, {
        code: "INVALID_VOICE_PARAMETERS",
        details: { field: issue.field }
      });
    params.modelId = model;
    const textLengthError = getElevenlabsTtsTextLengthError(model, args.text);
    if (textLengthError) throw new ToolError(textLengthError);
    if (args.stability !== void 0) params.stability = args.stability;
    if (args.speed !== void 0) params.speed = args.speed;
  } else if (provider === "doubao") {
    model = "doubao-tts";
    if (args.speedRatio !== void 0) {
      params.speedRatio = args.speedRatio;
      params.speechRate = Math.round((args.speedRatio - 1) * 100);
    }
    if (args.emotion !== void 0) params.emotion = args.emotion;
    if (args.emotionScale !== void 0)
      params.emotionScale = args.emotionScale;
    if (args.loudnessRatio !== void 0) {
      params.loudnessRatio = args.loudnessRatio;
      params.loudnessRate = Math.round((args.loudnessRatio - 1) * 100);
    }
    if (args.pitch !== void 0) params.pitch = args.pitch;
    if (args.performancePrompt !== void 0)
      params.performancePrompt = args.performancePrompt;
    if (args.explicitLanguage !== void 0) {
      params.explicitLanguage = args.explicitLanguage;
    }
    if (args.explicitDialect !== void 0)
      params.explicitDialect = args.explicitDialect;
  } else {
    if (!input.deps.resolveCustomVoiceForTts) {
      throw new Error(
        "Fish Audio custom voice resolution is not available in this runtime."
      );
    }
    model = FISH_AUDIO_CUSTOM_VOICE_MODEL;
    if (args.speed !== void 0) params.speed = args.speed;
    params.providerVoiceId = await input.deps.resolveCustomVoiceForTts({
      customVoiceId: voiceId
    });
  }
  const quote = await requireGenerationQuote(input.deps, {
    provider,
    model,
    params,
    type: "voice"
  });
  return { model, params, provider, quote, voiceId };
}
async function requireGenerationQuote(deps, request) {
  const quote = await deps.estimateGeneration?.(request);
  if (quote?.pricingVersion !== void 0 && (typeof quote.pricingVersion !== "string" || !/^[a-f0-9]{64}$/.test(quote.pricingVersion)))
    throw new ToolError(
      "GENERATION_PRICE_UNAVAILABLE: invalid generation pricing version."
    );
  if (!quote?.billingPricing?.policyId || !Number.isFinite(quote.estimatedCredits) || quote.estimatedCredits < 0)
    throw new ToolError(
      "GENERATION_PRICE_UNAVAILABLE: read a current price before generating."
    );
  return { ...quote, billingPricing: quote.billingPricing };
}
function requireVideoSettings(settings) {
  if (!settings || !isNonemptyString(settings.model) || !isNonemptyString(settings.taskMode) || !Number.isFinite(settings.durationSeconds) || settings.durationSeconds <= 0 || settings.ratio !== null && !isNonemptyString(settings.ratio) || !isNonemptyString(settings.resolution) || !isValidPricingUsage(settings.pricingUsage) || !isNonemptyString(settings.pricingUsage.model) || !isNonemptyString(settings.pricingUsage.resolution) || typeof settings.pricingUsage.durationSeconds !== "number" || settings.pricingUsage.durationSeconds <= 0 || !hasValidOptionalQuantities(settings))
    throw new ToolError(
      "GENERATION_PRICE_UNAVAILABLE: the backend did not return complete effective video settings."
    );
  return settings;
}
function requireImageSettings(settings) {
  if (!settings || !isNonemptyString(settings.model) || !isNonemptyString(settings.imageSize) || !isNonemptyString(settings.aspectRatio) || !isValidPricingUsage(settings.pricingUsage) || !isNonemptyString(settings.pricingUsage.model) || !isNonemptyString(settings.pricingUsage.resolution) || typeof settings.pricingUsage.count !== "number" || settings.pricingUsage.count <= 0)
    throw new ToolError(
      "GENERATION_PRICE_UNAVAILABLE: the backend did not return complete effective image settings."
    );
  return settings;
}
function isNonemptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}
function hasValidOptionalQuantities(value) {
  const isQuantity = (quantity) => typeof quantity === "number" && Number.isFinite(quantity) && quantity >= 0;
  return Object.entries(value).every(
    ([key, quantity]) => key.endsWith("Seconds") || key.endsWith("Count") ? quantity === void 0 || (key === "keyframeSeconds" ? Array.isArray(quantity) && quantity.every(isQuantity) : isQuantity(quantity)) : true
  );
}
function isValidPricingUsage(value) {
  return Boolean(
    value && typeof value === "object" && !Array.isArray(value) && "service" in value && isNonemptyString(value.service) && Object.entries(value).every(([key, quantity]) => {
      if (quantity === void 0) return true;
      if (["service", "model", "aspectRatio", "resolution", "variant"].includes(
        key
      ))
        return isNonemptyString(quantity);
      if ([
        "durationSeconds",
        "count",
        "inputImageCount",
        "videoInputDurationSeconds",
        "inputTokens",
        "outputTokens",
        "textOutputTokens",
        "cacheCreationTokens",
        "cacheReadTokens",
        "costUsd"
      ].includes(key))
        return typeof quantity === "number" && Number.isFinite(quantity) && quantity >= 0;
      return true;
    })
  );
}
function generationSettingsDisplayFields(settings, modelLabel) {
  const fields = {
    taskMode: { key: "taskMode", label: "Task" },
    renderMode: { key: "mode", label: "Mode" },
    durationSeconds: { key: "duration", label: "Duration", seconds: true },
    billedDurationSeconds: {
      key: "billedDuration",
      label: "Billed duration",
      seconds: true
    },
    ratio: { key: "ratio", label: "Ratio" },
    resolution: { key: "resolution", label: "Resolution" },
    referenceVideoDurationSeconds: {
      key: "referenceVideoDuration",
      label: "Reference video duration",
      seconds: true
    },
    referenceAudioDurationSeconds: {
      key: "referenceAudioDuration",
      label: "Reference audio duration",
      seconds: true
    },
    sourceDurationSeconds: {
      key: "sourceDuration",
      label: "Source duration",
      seconds: true
    },
    keyframeSeconds: { key: "keyframes", label: "Keyframes", seconds: true },
    imageSize: { key: "size", label: "Size" },
    aspectRatio: { key: "aspect", label: "Aspect" },
    quality: { key: "quality", label: "Quality" },
    background: { key: "background", label: "Background" },
    complexity: { key: "complexity", label: "Planning depth" },
    outputFormat: { key: "format", label: "Format" },
    frameCount: { key: "frames", label: "Frames" },
    frameDurationMs: { key: "frameDuration", label: "Frame duration (ms)" },
    seedreamSize: { key: "customSize", label: "Custom dimensions" },
    watermark: { key: "watermark", label: "Visible watermark" },
    optimizePromptMode: {
      key: "promptOptimization",
      label: "Prompt optimization"
    },
    layerDecomposition: { key: "layers", label: "Layer decomposition" },
    layerMaxImages: {
      key: "maxLayers",
      label: "Maximum layers including base"
    },
    layerTextRecognition: {
      key: "layerOcr",
      label: "Recognize text in layers"
    },
    responseFormat: { key: "responseFormat", label: "Response transport" },
    imageSetCount: { key: "imageSet", label: "Image set" },
    longImage: { key: "longImage", label: "Long image" },
    longImageLength: { key: "longImageLength", label: "Page length" },
    webpageReferenceRoles: {
      key: "webpageReferenceRoles",
      label: "Reference roles"
    }
  };
  return [
    ...modelLabel ? [
      {
        key: "model",
        label: "Model",
        type: "text",
        value: modelLabel
      }
    ] : [],
    ...Object.entries(fields).flatMap(([name, field]) => {
      const value = Reflect.get(settings, name);
      if (value === void 0 || name === "taskMode" && value === "generate" || name === "background" && value === "auto" || // GIF and SVG size comes from their own settings, not the image size.
      name === "imageSize" && "outputFormat" in settings && (settings.outputFormat === "gif" || settings.outputFormat === "svg"))
        return [];
      return [
        {
          key: field.key,
          label: field.label,
          type: "text",
          value: name === "ratio" && value === null ? "Provider default (ratio omitted)" : name === "outputFormat" ? String(value).toUpperCase() : name === "resolution" && Reflect.get(settings, "hdr") === true ? `${String(value)} HDR` : field.seconds ? Array.isArray(value) ? value.map(formatKling4KeyframeSeconds).join(", ") : `${value}s` : String(value)
        }
      ];
    })
  ];
}
function generationName(explicit, source, fallback) {
  const requested = explicit?.trim();
  if (requested) return requested;
  const compact = source?.replace(/\s+/g, " ").trim() ?? "";
  if (!compact) return fallback;
  return compact.length <= 60 ? compact : `${compact.slice(0, 59).trimEnd()}…`;
}
function parsePositiveSeconds(value, fallback, field) {
  if (value === void 0) return fallback;
  const normalized = typeof value === "string" ? Number(value.trim().replace(/\s*s(?:ec(?:ond)?s?)?$/iu, "")) : value;
  if (!Number.isFinite(normalized) || normalized <= 0) {
    throw new Error(`${field} must be a positive number of seconds.`);
  }
  return normalized;
}
function normalizeVideoPrompt(args) {
  const prompt = args.prompt?.trim() ?? "";
  if (!prompt) throw new Error("submit_video requires prompt.");
  return {
    duration: parsePositiveSeconds(args.durationSeconds, 5, "durationSeconds"),
    prompt
  };
}
async function loadAvailableAsset(input, assetId, expectedTypes, field, purpose) {
  if (purpose === void 0 && isGenerationResourceUrl(assetId)) {
    const type = expectedTypes[0];
    if (!input.deps.loadGenerationReference || type !== "image" && type !== "video" && type !== "audio")
      throw new Error(`${field}: resource reference loading is unavailable.`);
    return input.deps.loadGenerationReference(assetId, type);
  }
  if (!input.deps.loadAvailableAsset) {
    throw new Error(`${field}: local asset loading is unavailable.`);
  }
  const asset = await input.deps.loadAvailableAsset(assetId, purpose);
  assertAssetType(asset, expectedTypes, field);
  return asset;
}
async function describeAvailableAsset(input, assetId, expectedTypes, field) {
  if (isGenerationResourceUrl(assetId)) {
    if (!expectedTypes.includes("image"))
      throw new ToolError(
        `GENERATION_PRICE_UNAVAILABLE: ${field} is a URL clip, and its length is unknown until it is fetched. Import it into the project to quote it.`
      );
    return {
      id: assetId,
      name: field,
      type: "image",
      url: `https://estimate.invalid/${field}`
    };
  }
  if (!input.deps.describeAvailableAsset) {
    throw new Error(`${field}: local asset lookup is unavailable.`);
  }
  const asset = await input.deps.describeAvailableAsset(assetId);
  assertAssetType(asset, expectedTypes, field);
  return { ...asset, url: `https://estimate.invalid/${field}` };
}
function assertAssetType(asset, expectedTypes, field) {
  if (!expectedTypes.includes(asset.type)) {
    throw new Error(
      `${field}: asset ${toPrefixId(asset.id)} is ${asset.type}; expected ${expectedTypes.join(" or ")}.`
    );
  }
}
async function loadAvailableAssets(input, assetIds, expectedTypes, field, load = loadAvailableAsset) {
  return Promise.all(
    (assetIds ?? []).map(
      (assetId, index) => load(input, assetId, expectedTypes, `${field}[${index}]`)
    )
  );
}
const SUBMIT_MEDIA_INPUTS = {
  asset: loadAvailableAsset,
  timeline: async (input, value, expectedTypes, field) => {
    const { assetId, reference } = await requireTimelineInputs(
      input,
      field
    ).materialize(value, timelineMediaType(expectedTypes, field), field);
    return {
      ...await loadAvailableAsset(input, assetId, expectedTypes, field),
      timelineReference: reference
    };
  }
};
const measureMediaInput = (input, value, types, field) => isTimelineMediaReference(value) ? QUOTE_MEDIA_INPUTS.timeline(input, value, types, field) : isGenerationResourceUrl(value) ? (
  // A URL's facts are known only once it is fetched.
  Promise.resolve({ id: value, name: field, type: types[0], url: value })
) : describeAvailableAsset(input, value, types, field);
const QUOTE_MEDIA_INPUTS = {
  asset: describeAvailableAsset,
  timeline: async (input, value, expectedTypes, field) => ({
    ...await requireTimelineInputs(input, field).describe(
      value,
      timelineMediaType(expectedTypes, field),
      field
    ),
    url: `https://estimate.invalid/${field}`
  })
};
function requireTimelineInputs(input, field) {
  if (!input.deps.timelineInputs)
    throw new ToolError(
      `${field}: this ChatCut host cannot render timeline inputs.`,
      {
        code: "TIMELINE_INPUT_UNAVAILABLE",
        hint: "Open the project in ChatCut Desktop and retry with the same timeline:// input."
      }
    );
  return input.deps.timelineInputs;
}
function timelineMediaType(expectedTypes, field) {
  const type = expectedTypes[0];
  if (type === "image" || type === "video" || type === "audio") return type;
  throw new Error(`${field} does not accept timeline inputs.`);
}
async function loadImageReference(input, value, field, notes) {
  if (!input.deps.loadAssetReference)
    throw new Error("Image reference loading is unavailable.");
  if (!isTimelineMediaReference(value))
    return input.deps.loadAssetReference(value);
  const { assetId, reference } = await requireTimelineInputs(
    input,
    field
  ).materialize(value, "image", field);
  notes?.push(timelineInputReceipt(field, reference, "image", assetId));
  return input.deps.loadAssetReference(assetId);
}
function timelineInputReceipts(inputs) {
  return inputs.flatMap(
    ([field, asset]) => asset?.timelineReference ? [
      timelineInputReceipt(
        field,
        asset.timelineReference,
        asset.type,
        asset.id,
        asset
      )
    ] : []
  );
}
function timelineInputReceipt(field, reference, type, assetId, facts) {
  const shape = [
    facts?.width && facts.height ? `${facts.width}x${facts.height}` : "",
    facts?.fps ? `${Number(facts.fps.toFixed(3))} fps` : "",
    facts?.durationSeconds ? `${Number(facts.durationSeconds.toFixed(3))}s` : ""
  ].filter(Boolean).join(", ");
  return `timeline input: ${field} = ${reference}, rendered as hidden ${type} asset ${toPrefixId(assetId)}${shape ? ` (${shape})` : ""}.`;
}
function withNotes(result, notes) {
  if (notes.length === 0) return result;
  return {
    ...result,
    content: [
      ...result.content,
      { text: notes.join("\n"), type: "text" }
    ]
  };
}
async function buildMemorySourceTranscriptSrt(input, assetId) {
  const store = input.deps.exportTranscriptStore;
  if (!store) throw new Error("The local transcript store is unavailable.");
  const words = await store.listAssetWords({
    assetId,
    projectId: input.projectId
  });
  if (!words.length) {
    throw new Error(
      `Asset ${toPrefixId(assetId)} has no local transcript to review.`
    );
  }
  const cueMap = /* @__PURE__ */ new Map();
  for (const word of words) {
    const key = word.utteranceId ?? word.id;
    const current = cueMap.get(key);
    if (!current) {
      cueMap.set(key, {
        endMs: word.end,
        words: [{ text: word.text }],
        startMs: word.start
      });
    } else {
      current.endMs = Math.max(current.endMs, word.end);
      current.startMs = Math.min(current.startMs, word.start);
      current.words.push({ text: word.text });
    }
  }
  const cues = [...cueMap.values()].sort(
    (left, right) => left.startMs - right.startMs
  );
  const timed = cues.map((cue) => ({
    ...cue,
    text: joinWordsSmartly(cue.words)
  }));
  return timed.map(
    (cue, index) => [
      String(index + 1),
      `${srtTimestamp(cue.startMs)} --> ${srtTimestamp(cue.endMs)}`,
      cue.text
    ].join("\n")
  ).join("\n\n").concat("\n");
}
function srtTimestamp(value) {
  const totalMilliseconds = Math.max(0, Math.round(value));
  const milliseconds = totalMilliseconds % 1e3;
  const totalSeconds = Math.floor(totalMilliseconds / 1e3);
  const seconds = totalSeconds % 60;
  const totalMinutes = Math.floor(totalSeconds / 60);
  const minutes = totalMinutes % 60;
  const hours = Math.floor(totalMinutes / 60);
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")},${String(milliseconds).padStart(3, "0")}`;
}
function waitGuidance(jobIds, followUp) {
  return formatProgressFollowUp(
    followUp ? "wake" : "bounded-wait",
    `jobIds="${jobIds}"`
  );
}
function submittedResult(followUp, result, kind, type = kind, notes = []) {
  const short = toPrefixId(result.jobId);
  return {
    content: [
      {
        text: `Submitted ${kind} generation. jobId: ${short}
${formatAcceptedGenerationPricing(result)}
${folderLine(result)}${notes.map((note) => `${note}
`).join("")}${waitGuidance(short, followUp)}`,
        type: "text"
      }
    ],
    structuredContent: { ...result, type }
  };
}
function folderLine(...receipts) {
  const line = formatMediaFolderReceipt(
    receipts.find((receipt) => receipt.folderCreated) ?? receipts.find((receipt) => receipt.folder)
  );
  return line ? `${line}
` : "";
}
function submittedVoiceResult(followUp, result, provider, customVoiceId) {
  const short = toPrefixId(result.jobId);
  const dedupedNote = result.deduped ? " (deduped)" : "";
  return {
    content: [
      {
        text: `Submitted TTS job${dedupedNote}.
  jobId: ${short}
${formatAcceptedGenerationPricing(result)}
${folderLine(result)}
${waitGuidance(short, followUp)}`,
        type: "text"
      }
    ],
    structuredContent: {
      deduped: result.deduped === true,
      ...result,
      provider,
      type: "voice",
      ...customVoiceId ? { customVoiceId } : {}
    }
  };
}
function submittedJobsResult(followUp, jobs, kind) {
  const jobIds = jobs.map((job) => job.jobId);
  const shortIds = jobIds.map(toPrefixId);
  return {
    content: [
      {
        text: `Submitted ${jobIds.length} ${kind} generation job(s): ${shortIds.join(", ")}
${jobs.map((job) => `${toPrefixId(job.jobId)}: ${formatAcceptedGenerationPricing(job)}`).join("\n")}
${folderLine(...jobs)}${waitGuidance(shortIds.join(","), followUp)}`,
        type: "text"
      }
    ],
    structuredContent: { jobIds, jobs, type: kind }
  };
}
function creditTotal(perJob, jobCount) {
  return Number((perJob * jobCount).toPrecision(15));
}
function withCreditEstimate(result, perJob, jobCount = 1, caveat) {
  const total = creditTotal(perJob, jobCount);
  return {
    ...result,
    content: [
      ...result.content,
      {
        text: `Estimated cost: ${total} credits${jobCount > 1 ? ` (${jobCount} jobs × ${perJob} credits)` : ""}.${caveat ? ` ${caveat}` : ""}`,
        type: "text"
      }
    ],
    structuredContent: {
      ...result.structuredContent,
      estimatedCredits: total,
      estimatedCreditsPerJob: perJob
    }
  };
}
function imageEstimateCaveat(model, unpricedReferenceCount, outputFormat) {
  const referenceCaveat = isGptImage25OrLater(model) && unpricedReferenceCount > 0 ? "This estimates output generation only. Reference-image input tokens are billed in addition and are not estimated here; the settled charge can exceed this quote." : void 0;
  if (outputFormat !== "svg") return referenceCaveat;
  const svgCaveat = "This assumes a typical logo. A more intricate SVG uses more tokens and is billed for what it actually used";
  return referenceCaveat ? `${svgCaveat}. ${referenceCaveat}` : svgCaveat;
}
function defineSkillTool(surfaces, name, description, inputSchema, handler, meta = {
  category: "submit",
  readOnly: false
}) {
  return {
    surfaces,
    description,
    handler: async (args, extra) => {
      try {
        return await handler(args, extra);
      } catch (error) {
        throw toGenerationToolError(error);
      }
    },
    inputSchema,
    meta: { ...meta, searchHint: name.replaceAll("_", " ") },
    name
  };
}
function soundGenerationParams(args) {
  return {
    prompt: args.prompt,
    ...args.durationSeconds === void 0 ? {} : { durationSeconds: args.durationSeconds },
    ...args.promptInfluence === void 0 ? {} : { promptInfluence: args.promptInfluence }
  };
}
const GENERATION_SOURCES = {
  image: {
    client: "desktop-agent-skill",
    entrypoint: "skill/image-gen",
    skill: "image-gen"
  },
  music: {
    client: "desktop-agent-skill",
    entrypoint: "skill/music",
    skill: "music"
  },
  sound: {
    client: "desktop-agent-skill",
    entrypoint: "skill/voice/sound-effects",
    skill: "voice"
  },
  video: {
    client: "desktop-agent-skill",
    entrypoint: "skill/video-gen",
    skill: "video-gen"
  },
  voice: {
    client: "desktop-agent-skill",
    entrypoint: "skill/voice",
    skill: "voice"
  }
};
async function buildVideoGeneration(input, args) {
  const prepared = await prepareVideoGeneration(input, args);
  return {
    ...prepared,
    quote: {
      access: prepared.access,
      balance: prepared.balance,
      billingPricing: prepared.billingPricing,
      pricingVersion: prepared.pricingVersion,
      estimatedCredits: prepared.estimatedCredits
    },
    name: generationName(
      args.name,
      prepared.draftSource ? `${prepared.draftSource.name} ${prepared.draftFinalLabel}` : prepared.prompt,
      "Video"
    ),
    facts: {
      ...prepared.draftSource ? {} : { model: getVideoGenerationModelLabel(prepared.model) },
      durationSeconds: prepared.settings.durationSeconds,
      aspectRatio: prepared.settings.ratio ?? void 0,
      size: prepared.settings.resolution
    }
  };
}
async function buildImageGeneration(input, args) {
  const prepared = await prepareImageGeneration(input, args);
  const refs = [];
  for (const [index, id] of (args.referenceAssetIds ?? []).entries())
    refs.push(
      await loadImageReference(input, id, `referenceAssetIds[${index}]`)
    );
  for (const url of args.referenceUrls ?? []) {
    if (!input.deps.loadGenerationImageReference)
      throw new Error("Resource image reference loading is unavailable.");
    refs.push(await input.deps.loadGenerationImageReference(url));
  }
  const baseName = generationName(args.name, args.prompt, "Image");
  return {
    ...prepared,
    refs,
    submission: imageSubmission(args, refs, prepared.settings),
    jobName: (index) => `${baseName}${prepared.count > 1 ? ` ${index + 1}` : ""}`,
    facts: {
      model: getImageGenerationModelLabel(args.model),
      aspectRatio: prepared.settings.aspectRatio,
      size: prepared.settings.outputFormat?.toUpperCase() ?? prepared.settings.imageSize,
      referenceCount: refs.length
    }
  };
}
function buildMusicGeneration(args) {
  const prepared = musicGenerationRequest(args);
  return {
    ...prepared,
    name: generationName(
      args.name,
      prepared.lyrics || prepared.prompt,
      "Music"
    )
  };
}
const SOUND_EFFECT_MODEL = "eleven_sound_v1";
function buildSoundGeneration(args) {
  return {
    name: generationName(args.name, args.prompt, "Sound effect"),
    params: soundGenerationParams(args)
  };
}
async function buildVoiceGeneration(input, args) {
  const prepared = await prepareVoiceGeneration(input, args);
  return {
    ...prepared,
    name: generationName(args.name, args.text, "Voiceover")
  };
}
export {
  addVoiceReferences as A,
  formatProgressFollowUp as B,
  readVideoRemakeReceipt as C,
  DESKTOP_GENERATION_RESUME_CHANNEL as D,
  publicVideoRemakeReceipt as E,
  isInstrumentalMusicGeneration as F,
  GENERATION_DENIED_MESSAGE as G,
  placeVideoRemake as H,
  placedVideoRemake as I,
  GENERATION_JOB_FAILURE_SOURCE as J,
  desktopRemakeOutputSchema as K,
  readVideoRemakeRun as L,
  askSkillGuard as M,
  askGenerationBatchApproval as N,
  manageVoiceTool as O,
  PROGRESS_FOLLOW_UP_REGISTERED as P,
  readBillingTool as Q,
  USAGE_ATTRIBUTION_HEADERS as U,
  validateGenjutsuPlan as a,
  remakePrompt as b,
  coveredPeople as c,
  bindGenerationDependencies as d,
  createSkillTools as e,
  formatAssetsIndex as f,
  genjutsuPlanSchema as g,
  readTranslationDraftProgress as h,
  inferenceBilling as i,
  readGenerationRecord as j,
  generationAdjustMessage as k,
  GENERATION_ADJUST_HINT as l,
  GENERATION_CONFIRMATION_INCOMPLETE_HINT as m,
  readVideoTranslationLanguages as n,
  assetFailure as o,
  readFinishedExport as p,
  assertSkillGenerationProfile as q,
  runBounded as r,
  saveGenerationSubmission as s,
  memoryTimelineDurationFrames as t,
  assertTimelineInputSource as u,
  videoRemakeKey as v,
  getScale as w,
  officialVoiceEntries as x,
  rethrowGenerationErrorAsToolError as y,
  customVoiceEntries as z
};
