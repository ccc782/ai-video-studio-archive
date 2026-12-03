import { randomUUID, createHash } from "node:crypto";
import { e as extractErrorDetails, h as scrubSecrets } from "./telemetry-sink-CDZW6C-f.js";
import { readFile } from "node:fs/promises";
import * as acorn from "acorn";
import acornJsx from "acorn-jsx";
import * as walk from "acorn-walk";
import { transform } from "sucrase";
import { pixelCapabilityDeclarationsSchema, audioCapabilityDeclarationsSchema, motionGraphicCapabilityDeclarationsSchema } from "@chatcut/flux/schemas";
import { audioItemFromVideo } from "@chatcut/flux/media/video-source-audio";
import { convertNumberToFrame, divide, max, convertMicrosecondsToFrame, convertNumberToMicroseconds } from "@chatcut/flux/time";
const NATIVE_RUNTIME_RECOVERY_BUDGET_EXHAUSTED_CODE = "native-runtime-recovery-budget-exhausted";
function serializeTelemetryError(value) {
  const serialize = (error) => ({
    message: scrubSecrets(error.message),
    ...error.name === void 0 ? {} : { name: error.name },
    ...error.type === void 0 ? {} : { type: error.type },
    ...error.code === void 0 ? {} : { code: error.code },
    ...error.source === void 0 ? {} : { source: error.source },
    ...error.stack === void 0 ? {} : { stack: scrubSecrets(error.stack) },
    ...error.cause === void 0 ? {} : { cause: serialize(error.cause) },
    ...error.errors === void 0 ? {} : { errors: error.errors.map(serialize) }
  });
  return serialize(extractErrorDetails(value));
}
let reporter;
function observeCodeValidation(context, code, autoFix, validate) {
  const startedAt = Date.now();
  const validationAttemptId = randomUUID();
  const result = validate(autoFix);
  const codeChanged = (result.fixedCode ?? code) !== code;
  const passed = result.isValid && result.errors.length === 0;
  let originalStaticOutcome = codeChanged ? "unobserved" : passed ? "passed" : "failed";
  let originalErrors = codeChanged ? void 0 : result.errors;
  let baselineError;
  if (codeChanged && reporter) {
    try {
      const baseline = validate(false);
      if ((baseline.fixedCode ?? code) === code) {
        originalStaticOutcome = baseline.isValid && !baseline.errors.length ? "passed" : "failed";
        originalErrors = baseline.errors;
      }
    } catch (error) {
      baselineError = serializeTelemetryError(error);
    }
  }
  const fields = {
    ...context,
    autoFixRequested: autoFix,
    codeChanged,
    effectiveSourceSha256: sourceHash(result.fixedCode ?? code),
    fixCount: result.fixes?.length ?? 0,
    fixes: result.fixes ?? [],
    originalStaticOutcome,
    sourceSha256: sourceHash(code),
    validationAttemptId,
    ...originalErrors ? { originalErrors } : {},
    ...baselineError ? { baselineError } : {},
    effectiveErrors: result.errors,
    effectiveStaticOutcome: passed ? "passed" : "failed",
    staticRescued: originalStaticOutcome === "unobserved" ? null : originalStaticOutcome === "failed" && passed
  };
  const report = (stage, outcome, error) => {
    try {
      reporter?.({
        eventName: "desktop.code_validation",
        fields: {
          ...fields,
          durationMs: Date.now() - startedAt,
          outcome,
          validationPhase: stage,
          ...error === void 0 ? {} : errorFields(error)
        },
        level: "info"
      });
    } catch {
    }
  };
  report("static", passed ? "success" : "error");
  return { report, result };
}
async function observeNativeCodeValidation(context, code, autoFix, validate) {
  const startedAt = Date.now();
  const validationAttemptId = randomUUID();
  const report = (outcome, result, error) => {
    try {
      reporter?.({
        eventName: "desktop.code_validation",
        fields: {
          ...context,
          autoFixRequested: autoFix,
          validationAttemptId,
          ...code === void 0 ? {} : { sourceSha256: sourceHash(code) },
          durationMs: Date.now() - startedAt,
          outcome,
          validationPhase: "native",
          ...result ? {
            fixCount: result.fixes.length,
            fixes: result.fixes,
            validationStage: result.stage ?? "runtime",
            ...result.errors ? { effectiveErrors: result.errors } : {}
          } : {},
          ...error === void 0 ? {} : errorFields(error)
        },
        level: "info"
      });
    } catch {
    }
  };
  try {
    const result = await validate();
    report(result.ok ? "success" : "error", result, result.error);
    return result;
  } catch (error) {
    report("error", void 0, error);
    throw error;
  }
}
function setCodeValidationReporter(next) {
  reporter = next;
}
function errorFields(value) {
  const error = serializeTelemetryError(value);
  return {
    error,
    errorMessage: error.message,
    ...error.name === void 0 ? {} : { errorName: error.name },
    ...error.code === void 0 ? {} : { errorCode: error.code }
  };
}
function sourceHash(code) {
  return createHash("sha256").update(code).digest("hex");
}
const jsxWalkBase = {
  ...walk.base,
  JSXAttribute(node, state, callback) {
    const jsxNode = node;
    if (jsxNode.value) callback(jsxNode.value, state);
  },
  JSXClosingElement() {
  },
  JSXClosingFragment() {
  },
  JSXElement(node, state, callback) {
    const jsxNode = node;
    if (jsxNode.openingElement) callback(jsxNode.openingElement, state);
    for (const child of jsxNode.children || []) {
      callback(child, state);
    }
    if (jsxNode.closingElement) callback(jsxNode.closingElement, state);
  },
  JSXEmptyExpression() {
  },
  JSXExpressionContainer(node, state, callback) {
    const jsxNode = node;
    if (jsxNode.expression) callback(jsxNode.expression, state);
  },
  JSXFragment(node, state, callback) {
    const jsxNode = node;
    for (const child of jsxNode.children || []) {
      callback(child, state);
    }
  },
  JSXIdentifier() {
  },
  JSXMemberExpression(node, state, callback) {
    const jsxNode = node;
    if (jsxNode.object) callback(jsxNode.object, state);
    if (jsxNode.property) callback(jsxNode.property, state);
  },
  JSXNamespacedName() {
  },
  JSXOpeningElement(node, state, callback) {
    const jsxNode = node;
    for (const attr of jsxNode.attributes || []) {
      callback(attr, state);
    }
  },
  JSXOpeningFragment() {
  },
  JSXSpreadAttribute(node, state, callback) {
    const jsxNode = node;
    if (jsxNode.argument) callback(jsxNode.argument, state);
  },
  JSXText() {
  }
};
function validateFrameTiming(ast) {
  const hooks = /* @__PURE__ */ new Map([
    ["useCurrentFrame", "useCurrentFrame"],
    ["useVideoConfig", "useVideoConfig"]
  ]);
  walk.simple(
    ast,
    {
      ImportDeclaration(node) {
        if (node.source.value !== "remotion") return;
        for (const specifier of node.specifiers) {
          if (specifier.type === "ImportSpecifier" && specifier.imported.type === "Identifier" && hooks.has(specifier.imported.name)) {
            hooks.set(specifier.local.name, specifier.imported.name);
          }
        }
      }
    },
    jsxWalkBase
  );
  const callsHook = (node, hook) => node?.type === "CallExpression" && node.callee.type === "Identifier" && hooks.get(
    node.callee.name
  ) === hook;
  const configs = /* @__PURE__ */ new Set();
  let usesFrame = false;
  let readsFps = false;
  walk.simple(
    ast,
    {
      CallExpression(node) {
        if (callsHook(node, "useCurrentFrame")) usesFrame = true;
      },
      VariableDeclarator(node) {
        if (!callsHook(node.init, "useVideoConfig")) return;
        if (node.id.type === "Identifier") configs.add(node.id.name);
        if (node.id.type === "ObjectPattern") {
          readsFps ||= node.id.properties.some(
            (property) => property.type === "Property" && (property.key.type === "Identifier" ? property.key.name : property.key.value) === "fps"
          );
        }
      }
    },
    jsxWalkBase
  );
  walk.simple(
    ast,
    {
      MemberExpression(node) {
        const property = node.computed ? node.property.value : node.property.name;
        if (property !== "fps") return;
        if (callsHook(node.object, "useVideoConfig") || node.object.type === "Identifier" && configs.has(node.object.name))
          readsFps = true;
      },
      VariableDeclarator(node) {
        if (node.init?.type !== "Identifier" || !configs.has(node.init.name) || node.id.type !== "ObjectPattern")
          return;
        readsFps ||= node.id.properties.some(
          (property) => property.type === "Property" && (property.key.type === "Identifier" ? property.key.name : property.key.value) === "fps"
        );
      }
    },
    jsxWalkBase
  );
  return usesFrame && !readsFps ? [
    "Motion Graphic uses useCurrentFrame() without reading fps from useVideoConfig(). Rewrite it to read const { fps } = useVideoConfig() and express animation timing in seconds (frame / fps), or convert seconds to frames with seconds * fps. Do not assume 30 or 60 fps; timing must survive timeline/export frame-rate changes."
  ] : [];
}
function validateMotionGraphicFrameTiming(code) {
  try {
    const source = transform(code, {
      transforms: ["typescript", "jsx"],
      jsxRuntime: "preserve"
    }).code;
    const Parser = acorn.Parser.extend(
      acornJsx()
    );
    return validateFrameTiming(
      Parser.parse(source, { ecmaVersion: 2022, sourceType: "module" })
    );
  } catch {
    return [];
  }
}
function validateImportedCapabilities(type, capabilities) {
  const schema = type === "effect" ? pixelCapabilityDeclarationsSchema : type === "audio-effect" ? audioCapabilityDeclarationsSchema : type === "motion-graphic" ? motionGraphicCapabilityDeclarationsSchema : void 0;
  if (schema) schema.parse(capabilities ?? []);
  else if (capabilities?.length)
    throw new Error(`The ${type} asset does not support capabilities.`);
}
function classifyProcessingSource(type, filePath) {
  const extension = /\.[^./\\]+$/.exec(filePath)?.[0].toLowerCase();
  const audio = type === "audio-effect" || type === "audio-transition";
  if (extension === ".html" && !audio) return "html";
  if (extension === ".ts" || extension === ".js")
    return audio ? "audio" : "web";
  throw new Error(
    `${type} requires ${audio ? "a .ts or .js module" : "an .html entry or a .ts/.js module"}; received ${filePath}.`
  );
}
function classifyMotionGraphicSource(filePath) {
  const extension = /\.[^./\\]+$/.exec(filePath)?.[0].toLowerCase();
  if (extension === ".html") return "html";
  if ([".js", ".jsx", ".ts", ".tsx"].includes(extension ?? ""))
    return "remotion";
  throw new Error(
    `Motion Graphics require an .html entry or a JS/TS/JSX/TSX module; received ${filePath}.`
  );
}
const MAX_CONCURRENT_CODE_VALIDATIONS = 8;
let activeValidations = 0;
const waitingForValidation = /* @__PURE__ */ new Set();
async function acquireValidationSlot(signal) {
  signal?.throwIfAborted();
  if (activeValidations < MAX_CONCURRENT_CODE_VALIDATIONS) {
    activeValidations++;
    return;
  }
  await new Promise((resolve, reject) => {
    const ready = () => {
      signal?.removeEventListener("abort", cancel);
      activeValidations++;
      resolve();
    };
    const cancel = () => {
      waitingForValidation.delete(ready);
      reject(signal?.reason);
    };
    signal?.addEventListener("abort", cancel, { once: true });
    waitingForValidation.add(ready);
  });
}
function releaseValidationSlot() {
  activeValidations--;
  const next = waitingForValidation.values().next().value;
  if (next) {
    waitingForValidation.delete(next);
    next();
  }
}
async function validateImportedCode(body, validation, signal) {
  validateImportedCapabilities(body.type, body.capabilities);
  if (body.type !== "motion-graphic" && body.type !== "effect" && body.type !== "transition")
    return;
  if (!validation)
    throw new Error(
      "Native code validation is unavailable; asset was not imported. Retry when the Desktop Flux runtime is ready."
    );
  if (!body.path)
    throw new Error("Code asset import requires its source path.");
  const sourcePath = body.path;
  if (body.type === "motion-graphic" && classifyMotionGraphicSource(sourcePath) === "remotion") {
    const errors = validateMotionGraphicFrameTiming(
      await readFile(sourcePath, "utf8")
    );
    if (errors.length)
      throw new Error(
        `Motion Graphic validation failed (static): ${errors.join("\n")}
Asset was not imported.`
      );
  }
  await acquireValidationSlot(signal);
  try {
    signal?.throwIfAborted();
    const shared = {
      path: sourcePath,
      properties: body.properties,
      propertyOverrides: null
    };
    const source = await readFile(sourcePath, "utf8").catch(() => void 0);
    signal?.throwIfAborted();
    const result = await observeNativeCodeValidation(
      {
        assetId: body.id,
        kind: body.type === "motion-graphic" ? "motion-graphic" : body.type === "effect" ? "pixel-effect" : "pixel-transition",
        operation: "import_asset"
      },
      source,
      false,
      async () => body.type === "motion-graphic" ? await validation.validateMotionGraphicCode(
        {
          ...shared,
          kind: "motion-graphic",
          runtime: classifyMotionGraphicSource(sourcePath),
          capabilities: motionGraphicCapabilityDeclarationsSchema.parse(
            body.capabilities ?? []
          ),
          resources: [],
          width: body.width,
          height: body.height,
          durationInSeconds: body.durationInSeconds
        },
        { autoFix: false }
      ) : body.type === "effect" ? await validation.validatePixelEffectCode(
        {
          ...shared,
          kind: "pixel-effect",
          capabilities: pixelCapabilityDeclarationsSchema.parse(
            body.capabilities ?? []
          ),
          runtime: {
            kind: classifyProcessingSource("pixel-effect", sourcePath)
          }
        },
        { autoFix: false }
      ) : await validation.validatePixelTransitionCode(
        {
          ...shared,
          kind: "pixel-transition",
          runtime: {
            kind: classifyProcessingSource(
              "pixel-transition",
              sourcePath
            )
          }
        },
        { autoFix: false }
      )
    );
    signal?.throwIfAborted();
    if (!result.ok) {
      const detail = result.stage === "static" ? result.errors.join("\n") : `${result.error.code}: ${result.error.message}`;
      throw new Error(
        `Code validation failed (${result.stage}) for ${sourcePath}: ${detail}
Asset was not imported. Fix the source file and rerun validation before importing.`,
        { cause: result }
      );
    }
  } finally {
    releaseValidationSlot();
  }
}
const FRAME_PROCESSOR_HEIGHT = 288;
const FRAME_PROCESSOR_WIDTH = 512;
const PREVIEW_ID_PREFIX = "asset-preview";
function createAssetPreviewProject(project, asset) {
  const recipe = createPreviewRecipe(asset);
  if (!recipe) return null;
  const timelineId = `${PREVIEW_ID_PREFIX}:${asset.id}`;
  const timeline = recipe.createTimeline(timelineId, project.frameRate);
  return {
    ...project,
    assets: {
      ...project.assets,
      ...recipe.assets,
      [asset.id]: asset
    },
    readOnly: true,
    state: {
      ...project.state,
      activeCaptionCardId: null,
      activeCaptionTrackId: null,
      timelineId,
      selectedEffectIds: [],
      selectedGap: null,
      selectedItemIds: [],
      selectedTransitionId: null,
      zone: null
    },
    timelines: { ...project.timelines, [timelineId]: timeline }
  };
}
function createPreviewRecipe(asset) {
  if (asset.type === "pixel-effect") return createEffectRecipe(asset);
  if (asset.type === "pixel-transition") return createTransitionRecipe(asset);
  if (asset.type !== "audio" && asset.type !== "gif" && asset.type !== "image" && asset.type !== "motion-graphic" && asset.type !== "svg" && asset.type !== "video") {
    return null;
  }
  return {
    assets: {},
    createTimeline: (id, frameRate) => createMediaTimeline(asset, id, frameRate)
  };
}
function createMediaTimeline(asset, timelineId, frameRate) {
  const isAudio = asset.type === "audio";
  const width = isAudio ? 640 : Math.max(1, asset.width);
  const height = isAudio ? 360 : Math.max(1, asset.height);
  const durationFrames = asset.type === "image" || asset.type === "svg" ? convertNumberToFrame(5 * frameRate) : max(
    convertNumberToFrame(1),
    convertMicrosecondsToFrame(asset.duration, frameRate)
  );
  const itemId = `${timelineId}:item`;
  const item = createMediaItem(asset, itemId, durationFrames, width, height);
  const track = createTrack(
    `${timelineId}:track`,
    isAudio ? "audio" : "video",
    [itemId]
  );
  const items = { [itemId]: item };
  const audioTracks = isAudio ? [track] : [];
  if (item.type === "video" && asset.type === "video" && asset.hasAudio) {
    const audio = audioItemFromVideo(item, `${timelineId}:audio`);
    items[audio.id] = audio;
    audioTracks.push(
      createTrack(`${timelineId}:audio-track`, "audio", [audio.id])
    );
  }
  return createTimeline({
    audioTracks,
    height,
    id: timelineId,
    items,
    projectId: asset.projectId,
    videoTracks: isAudio ? [] : [track],
    width
  });
}
function createMediaItem(asset, id, durationFrames, width, height) {
  if (asset.type === "audio") {
    return {
      assetId: asset.id,
      audioPitchMode: "preservePitch",
      volume: { enabled: true, level: 0 },
      durationFrames,
      fadeInDurationFrames: convertNumberToFrame(0),
      fadeOutDurationFrames: convertNumberToFrame(0),
      id,
      sourceIn: convertNumberToMicroseconds(0),
      startFrame: convertNumberToFrame(0),
      type: "audio"
    };
  }
  const pixel = {
    assetId: asset.id,
    composite: {
      enabled: true,
      opacity: 1,
      blendingMode: "normal",
      borderRadius: 0
    },
    crop: { enabled: true, top: 0, right: 0, bottom: 0, left: 0 },
    durationFrames,
    fadeInDurationFrames: convertNumberToFrame(0),
    fadeOutDurationFrames: convertNumberToFrame(0),
    id,
    keepAspectRatio: true,
    startFrame: convertNumberToFrame(0),
    transform: {
      enabled: true,
      height,
      left: 0,
      rotation: 0,
      top: 0,
      width
    }
  };
  if (asset.type === "image" || asset.type === "svg") {
    return { ...pixel, type: asset.type };
  }
  if (asset.type === "motion-graphic") {
    return {
      ...pixel,
      attributeOverrides: null,
      playbackRate: 1,
      propertyOverrides: null,
      type: "motion-graphic"
    };
  }
  return {
    ...pixel,
    sourceIn: convertNumberToMicroseconds(0),
    type: asset.type
  };
}
function createEffectRecipe(asset) {
  const fixture = createFixtureImageAsset(asset, "effect", "talking-head.jpg");
  return {
    assets: { [fixture.id]: fixture },
    createTimeline: (id, frameRate) => {
      const frameProcessorDuration = convertNumberToFrame(2 * frameRate);
      const itemId = `${id}:input`;
      const track = createTrack(`${id}:track`, "video", [itemId]);
      return {
        ...createTimeline({
          audioTracks: [],
          height: FRAME_PROCESSOR_HEIGHT,
          id,
          items: {
            [itemId]: createFixtureItem(
              fixture.id,
              itemId,
              convertNumberToFrame(0),
              frameProcessorDuration
            )
          },
          projectId: asset.projectId,
          videoTracks: [track],
          width: FRAME_PROCESSOR_WIDTH
        }),
        pixelEffects: [
          {
            assetId: asset.id,
            durationFrames: frameProcessorDuration,
            enabled: true,
            id: `${id}:effect`,
            sortOrder: 0,
            startFrame: convertNumberToFrame(0),
            target: { kind: "item", itemId },
            trackId: track.id,
            type: "pixel-effect"
          }
        ]
      };
    }
  };
}
function createTransitionRecipe(asset) {
  const outgoing = createFixtureImageAsset(
    asset,
    "outgoing",
    "match-cut-before.jpg"
  );
  const incoming = createFixtureImageAsset(
    asset,
    "incoming",
    "match-cut-after.jpg"
  );
  return {
    assets: { [incoming.id]: incoming, [outgoing.id]: outgoing },
    createTimeline: (id, frameRate) => {
      const frameProcessorDuration = convertNumberToFrame(2 * frameRate);
      const outgoingId = `${id}:outgoing`;
      const incomingId = `${id}:incoming`;
      const seamFrame = divide(frameProcessorDuration, 2);
      const track = createTrack(`${id}:track`, "video", [
        outgoingId,
        incomingId
      ]);
      const transitionId = `${id}:transition`;
      return {
        ...createTimeline({
          audioTracks: [],
          height: FRAME_PROCESSOR_HEIGHT,
          id,
          items: {
            [incomingId]: createFixtureItem(
              incoming.id,
              incomingId,
              seamFrame,
              seamFrame
            ),
            [outgoingId]: createFixtureItem(
              outgoing.id,
              outgoingId,
              convertNumberToFrame(0),
              seamFrame
            )
          },
          projectId: asset.projectId,
          videoTracks: [track],
          width: FRAME_PROCESSOR_WIDTH
        }),
        pixelTransitions: [
          {
            assetId: asset.id,
            durationFrames: frameProcessorDuration,
            enabled: true,
            id: transitionId,
            incomingItemId: incomingId,
            outgoingItemId: outgoingId,
            propertyOverrides: {},
            trackId: track.id,
            type: "pixel-transition"
          }
        ]
      };
    }
  };
}
function createFixtureImageAsset(owner, name, filename) {
  const id = `${PREVIEW_ID_PREFIX}:fixture:${name}`;
  return {
    filename,
    folderId: null,
    hidden: false,
    height: FRAME_PROCESSOR_HEIGHT,
    id,
    name: `Preview ${name}`,
    mimeType: "image/jpeg",
    path: `flux-resource://asset-preview/${filename}`,
    projectId: owner.projectId,
    sizeBytes: void 0,
    sortOrder: 0,
    type: "image",
    width: FRAME_PROCESSOR_WIDTH
  };
}
function createFixtureItem(assetId, id, startFrame, durationFrames) {
  return {
    assetId,
    composite: {
      enabled: true,
      opacity: 1,
      blendingMode: "normal",
      borderRadius: 0
    },
    crop: { enabled: true, top: 0, right: 0, bottom: 0, left: 0 },
    durationFrames,
    fadeInDurationFrames: convertNumberToFrame(0),
    fadeOutDurationFrames: convertNumberToFrame(0),
    id,
    keepAspectRatio: true,
    startFrame,
    transform: {
      enabled: true,
      height: FRAME_PROCESSOR_HEIGHT,
      left: 0,
      rotation: 0,
      top: 0,
      width: FRAME_PROCESSOR_WIDTH
    },
    type: "image"
  };
}
function createTrack(id, trackType, items) {
  return {
    hidden: false,
    id,
    items,
    locked: false,
    muted: false,
    type: trackType
  };
}
function createTimeline({
  audioTracks,
  height,
  id,
  items,
  projectId,
  videoTracks,
  width
}) {
  return {
    audioEffects: [],
    audioTransitions: [],
    audioTracks,
    captions: null,
    compositionHeight: height,
    compositionWidth: width,
    hidden: true,
    id,
    items,
    markers: [],
    name: `Preview ${id.slice(PREVIEW_ID_PREFIX.length + 1)}`,
    order: 0,
    originalAspectRatio: width / height,
    pixelEffects: [],
    pixelTransitions: [],
    projectId,
    smoothAudioCuts: true,
    type: "timeline",
    videoTracks
  };
}
export {
  NATIVE_RUNTIME_RECOVERY_BUDGET_EXHAUSTED_CODE as N,
  setCodeValidationReporter as a,
  createAssetPreviewProject as b,
  classifyMotionGraphicSource as c,
  validateImportedCapabilities as d,
  classifyProcessingSource as e,
  validateMotionGraphicFrameTiming as f,
  observeCodeValidation as g,
  observeNativeCodeValidation as o,
  serializeTelemetryError as s,
  validateImportedCode as v
};
