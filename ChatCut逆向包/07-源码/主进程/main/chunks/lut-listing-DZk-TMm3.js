import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHeadlessNativeClients } from "../native-client.js";
import { a as availableFilmLuts, f as filmLutResourceDirectory } from "./available-film-luts-D5hevXCT.js";
import { R as resolveHeadlessProfile } from "./file-ref-args-DuLev8h5.js";
import "@chatcut/flux";
import "./renderer-native-client-N3H_2Dii.js";
import "@chatcut/flux/project";
import "@chatcut/flux/converters/memory-to-render-converter";
import "node:crypto";
import "node:fs/promises";
import "@chatcut/flux/converters/memory-to-stored-converter";
import "./index.desktop-D-GE3xee.js";
import "@chatcut/flux/contracts";
import "./desktop-tool-prerequisites-CxeLAA5a.js";
import "./telemetry-sink-CDZW6C-f.js";
import "fs";
import "node:buffer";
import "node:fs";
import "node:module";
import "node:os";
import "./is-record-De4unD35.js";
import "node:timers/promises";
import "@chatcut/flux/project/model-integrity";
import "node:child_process";
import "node:readline";
import "node:stream";
import "http";
import "crypto";
import "@chatcut/flux/assets/source-file";
import "@chatcut/flux/assets/content-identity/file";
import "@chatcut/flux/assets/media-file-types";
import "./feature-access-XeQejWiK.js";
import "sharp";
import "node:async_hooks";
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
import "exifr";
import "yaml";
import "@chatcut/flux/animation/property-animation";
import "@chatcut/flux/lower-bound";
import "./_commonjsHelpers-DWwsNxpa.js";
import "@chatcut/flux/project/files";
import "@chatcut/flux/builtins/index";
import "@chatcut/flux/builtins/pixel-effect-rules";
async function createHeadlessLutListing(options) {
  const { userDataPath } = resolveHeadlessProfile(options);
  const clients = createHeadlessNativeClients({
    artifactsDir: options.nativeHost?.artifactsDir ?? process.env.CHATCUT_FLUX_ARTIFACTS_DIR,
    storageRoot: join(userDataPath, "flux")
  });
  try {
    return await availableFilmLuts((await clients[3].luts.list()).files, {
      bundled: options.filmLutsDirectory ?? filmLutResourceDirectory(
        fileURLToPath(new URL("../../../", import.meta.url))
      ),
      downloaded: join(userDataPath, "film-luts")
    });
  } finally {
    await Promise.all(clients.map((client) => client.dispose()));
  }
}
export {
  createHeadlessLutListing
};
