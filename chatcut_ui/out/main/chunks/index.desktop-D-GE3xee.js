import { mkdir, realpath, lstat } from "node:fs/promises";
import path__default from "node:path";
import { STORED_PROJECT_MODEL_SCHEMA_VERSION, TIMELINE_FRAME_RATE } from "@chatcut/flux/contracts";
import { o as object, aC as number, aB as _enum, aH as array, aD as string, aJ as literal, aI as union, aW as unknown } from "./desktop-tool-prerequisites-CxeLAA5a.js";
async function resolveWorkspaceInputPath(workspaceRoot, requestedPath) {
  const root = await canonicalRoot(workspaceRoot, false);
  const candidate = path__default.resolve(
    workspaceRoot,
    path__default.isAbsolute(requestedPath) ? requestedPath : requestedPath
  );
  assertContained(workspaceRoot, candidate);
  await assertNoSymlinkComponents(workspaceRoot, candidate);
  let resolved;
  try {
    resolved = await realpath(candidate);
  } catch {
    throw new Error(`Local input file does not exist: ${requestedPath}`);
  }
  assertContained(root, resolved);
  return resolved;
}
async function resolveWorkspaceOutputPath(workspaceRoot, requestedPath, options = {}) {
  const createDirectory = options.createDirectory ?? mkdir;
  const root = await canonicalRoot(
    workspaceRoot,
    options.createRoot === true,
    createDirectory
  );
  const candidate = path__default.resolve(
    workspaceRoot,
    path__default.isAbsolute(requestedPath) ? requestedPath : requestedPath
  );
  assertContained(path__default.resolve(workspaceRoot), candidate);
  await assertNoSymlinkComponents(path__default.resolve(workspaceRoot), candidate);
  const parent = path__default.dirname(candidate);
  await createDirectory(parent, { mode: 448, recursive: true });
  const resolvedParent = await realpath(parent);
  assertContained(root, resolvedParent);
  return path__default.join(resolvedParent, path__default.basename(candidate));
}
function isPathContained(root, candidate) {
  const relative = path__default.relative(root, candidate);
  return relative === "" || !relative.startsWith(`..${path__default.sep}`) && relative !== ".." && !path__default.isAbsolute(relative);
}
async function canonicalRoot(rootPath, create, createDirectory = mkdir) {
  const absolute = path__default.resolve(rootPath);
  if (create) await createDirectory(absolute, { mode: 448, recursive: true });
  let info;
  try {
    info = await lstat(absolute);
  } catch {
    throw new Error(`Authorized local workspace does not exist: ${absolute}`);
  }
  if (!info.isDirectory() || info.isSymbolicLink()) {
    throw new Error("Authorized local workspace must be a real directory.");
  }
  return realpath(absolute);
}
async function assertNoSymlinkComponents(root, candidate) {
  assertContained(root, candidate);
  const relative = path__default.relative(root, candidate);
  if (!relative) return;
  let cursor = root;
  for (const segment of relative.split(path__default.sep)) {
    cursor = path__default.join(cursor, segment);
    try {
      const info = await lstat(cursor);
      if (info.isSymbolicLink()) {
        throw new Error(
          "Local workspace paths cannot traverse symbolic links."
        );
      }
    } catch (err) {
      if (err instanceof Error && err.message === "Local workspace paths cannot traverse symbolic links.") {
        throw err;
      }
      return;
    }
  }
}
function assertContained(root, candidate) {
  if (!isPathContained(path__default.resolve(root), path__default.resolve(candidate))) {
    throw new Error("Local file path is outside the authorized workspace.");
  }
}
function createBlankMemoryProject({
  compositionHeight,
  compositionWidth,
  description: description2,
  name,
  originalAspectRatio = null,
  projectId,
  timelineId,
  trackId
}) {
  return {
    assets: {},
    description: description2,
    frameRate: TIMELINE_FRAME_RATE,
    folders: {},
    name,
    nextTranscriptionSpeakerId: 1,
    projectId,
    readOnly: false,
    schemaVersion: STORED_PROJECT_MODEL_SCHEMA_VERSION,
    state: {
      activeCaptionCardId: null,
      activeCaptionTrackId: null,
      timelineId,
      interactionMode: "selection",
      isSnappingEnabled: true,
      selectedEffectIds: [],
      selectedGap: null,
      selectedItemIds: [],
      selectedTransitionId: null,
      timelineHeight: 0,
      zone: null
    },
    timelines: {
      [timelineId]: {
        audioEffects: [],
        audioTracks: [],
        audioTransitions: [],
        captions: null,
        captionTracks: [],
        captionSettings: { enabled: false },
        compositionHeight,
        compositionWidth,
        hidden: false,
        id: timelineId,
        items: {},
        markers: [],
        name: "Timeline",
        order: 0,
        originalAspectRatio,
        pixelEffects: [],
        pixelTransitions: [],
        projectId,
        smoothAudioCuts: true,
        type: "timeline",
        videoTracks: [
          {
            hidden: false,
            id: trackId,
            items: [],
            locked: false,
            muted: false,
            name: null,
            type: "video"
          }
        ]
      }
    },
    transcriptionAssets: [],
    transcriptionSpeakers: []
  };
}
const MICROSECONDS_PER_SECOND = 1e6;
const MILLISECONDS_PER_SECOND = 1e3;
function convertNumberToMicroseconds(value) {
  if (!Number.isFinite(value)) throw new RangeError("Invalid timeline time");
  return value;
}
function convertNumberToSeconds(value) {
  if (!Number.isFinite(value)) throw new RangeError("Invalid seconds");
  return value;
}
function convertNumberToMilliseconds(value) {
  if (!Number.isFinite(value)) throw new RangeError("Invalid milliseconds");
  return value;
}
function convertNumberToFrame(value) {
  if (!Number.isFinite(value)) throw new RangeError("Invalid frame");
  return value;
}
function max(first, second) {
  return first > second ? first : second;
}
function min(first, second) {
  return first < second ? first : second;
}
function round(value) {
  return Math.round(value);
}
function floor(value) {
  return Math.floor(value);
}
function ceil(value) {
  return Math.ceil(value);
}
function add(first, second) {
  return first + second;
}
function subtract(first, second) {
  return first - second;
}
function multiply(value, factor) {
  return value * factor;
}
function divide(value, divisor) {
  return value / divisor;
}
function convertFramePositionToMicroseconds(value, frameRate) {
  if (!Number.isFinite(frameRate) || frameRate <= 0) {
    throw new RangeError("Invalid frame rate");
  }
  return convertNumberToMicroseconds(
    value * MICROSECONDS_PER_SECOND / frameRate
  );
}
function convertFrameToMicroseconds(value, frameRate) {
  return round(convertFramePositionToMicroseconds(value, frameRate));
}
function convertFrameRangeToMicroseconds(startFrame, durationFrames, frameRate) {
  return subtract(
    convertFrameToMicroseconds(add(startFrame, durationFrames), frameRate),
    convertFrameToMicroseconds(startFrame, frameRate)
  );
}
function convertMicrosecondsToFrame(value, frameRate) {
  return round(convertMicrosecondsToFramePosition(value, frameRate));
}
function convertMicrosecondsToFramePosition(value, frameRate) {
  if (!Number.isFinite(frameRate) || frameRate <= 0) {
    throw new RangeError("Invalid frame rate");
  }
  return convertNumberToFrame(value * frameRate / MICROSECONDS_PER_SECOND);
}
function convertSecondsToMicroseconds(value) {
  return convertNumberToMicroseconds(
    Math.round(value * MICROSECONDS_PER_SECOND)
  );
}
function convertMillisecondsToMicroseconds(value) {
  return round(convertMillisecondPositionToMicroseconds(value));
}
function convertMillisecondPositionToMicroseconds(value) {
  return convertNumberToMicroseconds(value * 1e3);
}
function convertMicrosecondsToMilliseconds(value) {
  return convertNumberToMilliseconds(value / 1e3);
}
function convertMicrosecondsToSeconds(value) {
  return convertNumberToSeconds(value / MICROSECONDS_PER_SECOND);
}
function convertSecondsToMilliseconds(value) {
  return convertNumberToMilliseconds(value * MILLISECONDS_PER_SECOND);
}
function convertMillisecondsToSeconds(value) {
  return convertNumberToSeconds(value / MILLISECONDS_PER_SECOND);
}
function convertFrameToSeconds(value, frameRate) {
  return convertNumberToSeconds(value / frameRate);
}
function convertFrameToMilliseconds(value, frameRate) {
  return convertNumberToMilliseconds(
    value * MILLISECONDS_PER_SECOND / frameRate
  );
}
function convertSecondsToFrame(value, frameRate) {
  return round(convertNumberToFrame(value * frameRate));
}
const description = `Import local media or code files into the current project's asset library and return asset IDs for timeline editing.
Pass filePath to an existing file; for code assets, the tool reads its source directly.
For Motion Graphics, filePath identifies the entry module, whose export selects the root component. Relative imports resolve from that file; keep the entry and supporting files available. Pass width, height, duration (integer microseconds), and editable properties when needed.
Code asset types are motion-graphic (JSX/TSX), pixel-effect, pixel-transition, audio-effect, and audio-transition.
For processors, explicitly declare pixel-effect, pixel-transition, audio-effect, or audio-transition. Desktop classifies the entry: .html selects HTML for pixel processing, .ts/.js selects Web shaders for pixel processing or Web Audio for audio processing. Audio processors cannot use HTML. Source files stay linked. Write the source directly, then import it here.
Pixel effects that consume native analysis or matte results must pass processingCapabilities. Supported values are color-descriptor, camera-motion, face-tracking, object-tracking, portrait-matte, and smart-object-matte. Do not pass this field for transitions, Motion Graphics, audio processors, or media.
Media files include video, audio, images, GIF, and SVG.
Motion Graphic and pixel processor imports must pass native Flux code validation before registration. If an import fails validation, correct the source using the returned diagnostics and retry push_asset; do not apply a failed asset.
Importing does not place assets on the timeline.
Pass mediaPoolVisibility:"hidden" only for reference-only media or Motion Graphics that should stay out of the user's media library. Agents can still discover and inspect them by ID. Omit it for user uploads, source footage, and generated deliverables. It applies to the whole batch; LUTs, processors, and fonts cannot be hidden this way.
Fonts are installed for all projects; .cube LUTs must be imported alone.`;
const schema = object({
  duration: number().int().max(Number.MAX_SAFE_INTEGER).min(
    1e3,
    "duration is integer microseconds and must be at least 1000 (1 ms); 5 seconds is 5000000."
  ).describe(
    "Asset duration in integer microseconds. Required for motion-graphic imports."
  ).optional(),
  filePath: union([string(), array(string())]).describe(
    "Absolute path to a readable local media or code file, or an array of such paths. For Motion Graphics, this is the entry file: export the root component there and use relative imports for supporting files. The entry path remains linked. Do not pass inline code, a directory, or a URL."
  ),
  height: number().gt(0).describe("Canvas height in pixels. Required for motion-graphic imports.").optional(),
  mediaPoolVisibility: literal("hidden").optional().describe(
    "Reference-only media or Motion Graphics, hidden from the user's media library but usable by agents. Omit for user source media and generated deliverables. Applies to every file in the batch; excludes LUTs, processors, and fonts."
  ),
  name: string().describe("Optional display name override for a single file.").optional(),
  properties: array(unknown()).describe(
    "Optional editable-property schema for Motion Graphics or pixel/audio processors."
  ).optional(),
  processingCapabilities: array(
    _enum([
      "camera-motion",
      "color-descriptor",
      "face-tracking",
      "object-tracking",
      "portrait-matte",
      "smart-object-matte"
    ])
  ).max(6).describe(
    "Optional processing capabilities consumed by a pixel-effect. Declare every capability before rendering; unavailable per-frame results require a deterministic fallback."
  ).optional(),
  type: _enum([
    "audio",
    "audio-effect",
    "audio-transition",
    "font",
    "gif",
    "image",
    "motion-graphic",
    "pixel-effect",
    "pixel-transition",
    "svg",
    "video"
  ]).describe(
    "Inferred from the extension for media, fonts, and JSX/TSX Motion Graphics. For effect and transition code files, specify pixel-effect, pixel-transition, audio-effect, or audio-transition."
  ).optional(),
  width: number().gt(0).describe("Canvas width in pixels. Required for motion-graphic imports.").optional()
}).strict();
const pushAsset = {
  surfaces: ["builtin", "acp", "external"],
  description,
  name: "push_asset",
  schema
};
export {
  ceil as A,
  convertSecondsToMicroseconds as B,
  convertSecondsToFrame as C,
  convertFrameToSeconds as D,
  convertMicrosecondsToFramePosition as E,
  convertMillisecondPositionToMicroseconds as F,
  convertMicrosecondsToSeconds as a,
  convertFrameToMilliseconds as b,
  createBlankMemoryProject as c,
  convertNumberToFrame as d,
  resolveWorkspaceOutputPath as e,
  convertNumberToMicroseconds as f,
  convertFrameToMicroseconds as g,
  add as h,
  divide as i,
  round as j,
  convertFramePositionToMicroseconds as k,
  max as l,
  multiply as m,
  min as n,
  convertNumberToSeconds as o,
  convertFrameRangeToMicroseconds as p,
  pushAsset as q,
  resolveWorkspaceInputPath as r,
  subtract as s,
  convertMicrosecondsToFrame as t,
  convertNumberToMilliseconds as u,
  convertSecondsToMilliseconds as v,
  convertMicrosecondsToMilliseconds as w,
  convertMillisecondsToSeconds as x,
  convertMillisecondsToMicroseconds as y,
  floor as z
};
