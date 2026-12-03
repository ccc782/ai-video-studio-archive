import { by as desktopWindowRequired, o as object, aN as record, aW as unknown, aD as string, aH as array, bC as looseObject, Q as getBackendJson } from "./desktop-tool-prerequisites-CxeLAA5a.js";
import { ar as discoverSchema, az as connectorProviderSchema, aD as connectorToolsFor, dT as listConnectorsResult, aF as connectorToolPlatform } from "./file-ref-args-DuLev8h5.js";
import "node:crypto";
import "./telemetry-sink-CDZW6C-f.js";
import "fs";
import "node:buffer";
import "node:fs/promises";
import "node:path";
import "node:fs";
import "node:module";
import "node:os";
import "./is-record-De4unD35.js";
import "@chatcut/flux/contracts";
import "node:timers/promises";
import "@chatcut/flux/converters/memory-to-stored-converter";
import "./index.desktop-D-GE3xee.js";
import "@chatcut/flux/project/model-integrity";
import "node:child_process";
import "node:readline";
import "node:stream";
import "http";
import "crypto";
import "@chatcut/flux/assets/source-file";
import "@chatcut/flux/assets/content-identity/file";
import "node:url";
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
async function readStoppedConnectors(name, args, canUse, backend, signal, assertIdentity) {
  if (args.question !== void 0 || args.userNamedAccount !== void 0)
    return desktopWindowRequired(name);
  const input = discoverSchema.parse({
    ...args,
    connectorId: args.platform ?? args.connectorId
  });
  const openPlatforms = connectorProviderSchema.options.filter(canUse);
  if (input.connectorId && !openPlatforms.includes(connectorProviderSchema.parse(input.connectorId)))
    throw new Error(
      "This connector is available to development environments and internal accounts only."
    );
  const schema = object({
    connectors: array(
      looseObject({ connectorId: connectorProviderSchema })
    ),
    desktopAvailability: record(string(), unknown()).optional()
  });
  const { connectors, desktopAvailability } = schema.parse(
    await getBackendJson(backend, "/api/connectors/discovery?surface=desktop", {
      signal
    })
  );
  signal.throwIfAborted();
  assertIdentity();
  const query = input.query?.trim().toLowerCase();
  const value = {
    connectors: connectors.filter(
      (entry) => openPlatforms.includes(entry.connectorId) && (!input.connectorId || entry.connectorId === input.connectorId) && (!query || entry.connectorId.includes(query))
    ).map((entry) => ({
      ...entry,
      agentEnabled: null,
      tools: []
    })),
    ...desktopAvailability ? {
      desktopAvailability: Object.fromEntries(
        Object.entries(desktopAvailability).filter(
          ([provider]) => canUse(provider)
        )
      )
    } : {},
    operationStarted: false,
    nextStep: "Use the target project's Desktop window to verify tool access and invoke its connectors."
  };
  const offered = connectorToolsFor({
    host: "desktop-external",
    openPlatforms
  });
  const result = name === "list_connectors" ? listConnectorsResult(
    value,
    (platform) => offered.filter((tool) => connectorToolPlatform(tool) === platform)
  ) : value;
  return {
    content: [{ type: "text", text: JSON.stringify(result) }],
    structuredContent: result
  };
}
export {
  readStoppedConnectors
};
