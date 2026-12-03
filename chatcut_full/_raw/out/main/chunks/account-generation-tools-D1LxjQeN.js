import { O as manageVoiceTool, Q as readBillingTool, d as bindGenerationDependencies } from "./skill-DDj7cNYA.js";
import { o as object } from "./desktop-tool-prerequisites-CxeLAA5a.js";
import "./file-ref-args-DuLev8h5.js";
import "@chatcut/flux/converters/memory-to-stored-converter";
import "node:crypto";
import "node:fs/promises";
import "node:path";
import "./index.desktop-D-GE3xee.js";
import "@chatcut/flux/contracts";
import "@chatcut/flux/project/model-integrity";
import "node:fs";
import "node:child_process";
import "node:readline";
import "node:stream";
import "fs";
import "http";
import "crypto";
import "@chatcut/flux/assets/source-file";
import "@chatcut/flux/assets/content-identity/file";
import "node:os";
import "node:url";
import "@chatcut/flux/assets/media-file-types";
import "./telemetry-sink-CDZW6C-f.js";
import "node:buffer";
import "./is-record-De4unD35.js";
import "./feature-access-XeQejWiK.js";
import "sharp";
import "node:async_hooks";
import "node:timers/promises";
import "./acp-agent-ClvGTpNx.js";
import "archiver";
import "acorn";
import "acorn-walk";
import "parse5";
import "sucrase";
import "@chatcut/flux/animation/keyframes";
import "@chatcut/flux/mask-control";
import "@chatcut/flux/color-grade";
import "@chatcut/flux/builtins/pixel-effects";
import "@chatcut/flux/schemas";
import "@chatcut/flux/appearance/settings";
import "@chatcut/flux/appearance/catalog";
import "@chatcut/flux/state";
import "@chatcut/flux/appearance/item";
import "@chatcut/flux/speed-curve";
import "@chatcut/flux/time";
import "@chatcut/flux/item-controls";
import "@chatcut/flux/timeline/item-type-guards";
import "@chatcut/flux/timeline/pixel-effect-range";
import "@chatcut/flux/timeline/pixel-effect-target";
import "@chatcut/flux/timeline/timeline-range";
import "@chatcut/flux/timeline/timeline-tracks";
import "@chatcut/flux/captions";
import "@chatcut/flux/builtins/audio-effects";
import "@chatcut/flux/processing-capabilities";
import "@chatcut/flux/timeline-groups";
import "@chatcut/flux/timeline-relation-records";
import "@chatcut/flux/timeline-clip-links";
import "@chatcut/flux/mask";
import "@chatcut/flux/colors";
import "@chatcut/flux/processing/configuration";
import "@chatcut/flux/builtins";
import "@chatcut/flux/pixel-effect-rules";
import "@chatcut/flux/video-source-audio";
import "@chatcut/flux/media/video-source-audio";
import "@chatcut/flux/assets/properties";
import "@chatcut/flux/timeline/track-audio-state";
import "@chatcut/flux/builtins/audio-transitions";
import "@chatcut/flux/builtins/pixel-transitions";
import "@chatcut/flux/abort";
import "@chatcut/flux/timeline-relations";
import "node:module";
import "exifr";
import "yaml";
import "@chatcut/flux/animation/property-animation";
import "@chatcut/flux/lower-bound";
import "./_commonjsHelpers-DWwsNxpa.js";
import "@chatcut/flux/project/files";
import "@chatcut/flux/builtins/index";
import "@chatcut/flux/builtins/pixel-effect-rules";
import "./generation-record-Rq-K0bc8.js";
const unavailable = () => {
  throw new Error("This operation needs an explicit projectId.");
};
const accountHost = {
  ensureLocalSource: unavailable,
  uploadFile: unavailable,
  requestProject: unavailable,
  getLocalAssetPath: unavailable,
  getFfmpegPath: unavailable,
  readCodeAssetSource: unavailable,
  saveResponseToPath: unavailable,
  probeLocalMediaPath: unavailable,
  transcodeLocalAudio: unavailable,
  persistGeneratedAsset: unavailable,
  createTranscriptStore: unavailable,
  getActiveDesignStyle: unavailable
};
const { createGenerationSkillDeps } = bindGenerationDependencies(accountHost);
async function callAccountGenerationTool(name, args, options) {
  const deps = createGenerationSkillDeps({
    ...options,
    avatarPaywallSource: "external_mcp",
    projectId: ""
  });
  const tool = name === "manage_voice" ? manageVoiceTool({ deps, projectId: "" }) : readBillingTool({ deps });
  return tool.handler(
    (tool.inputObjectSchema ?? object(tool.inputSchema)).parse(
      args ?? {}
    ),
    { signal: options.signal }
  );
}
export {
  callAccountGenerationTool
};
