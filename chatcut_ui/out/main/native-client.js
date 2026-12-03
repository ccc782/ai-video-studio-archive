import { resolveFluxArtifactsDir } from "@chatcut/flux";
import { join } from "node:path";
import { c as createRendererServiceClients } from "./chunks/renderer-native-client-N3H_2Dii.js";
import "@chatcut/flux/project";
import "@chatcut/flux/converters/memory-to-render-converter";
import "node:crypto";
function createHeadlessNativeClients(options) {
  return createRendererServiceClients({
    clientCount: 6,
    connect: async (...args) => {
      let artifactsDir = options.artifactsDir?.trim() || process.env.CHATCUT_FLUX_ARTIFACTS_DIR?.trim() || process.env.CHATCUT_MCP_FLUX_ARTIFACTS_DIR?.trim();
      if (!artifactsDir && process.type === "browser") {
        const { app } = await import("electron");
        if (app.isPackaged) artifactsDir = join(process.resourcesPath, "flux");
      }
      const configuration = {
        ...options,
        artifactsDir: artifactsDir || resolveFluxArtifactsDir()
      };
      if (process.type === "browser") {
        const { connectHeadlessNativeRenderer } = await import("./chunks/headless-native-renderer-CMBOj8D7.js");
        return connectHeadlessNativeRenderer(configuration, ...args);
      }
      const { connectHeadlessNativeBrowser } = await import("./chunks/headless-native-browser-B7Z--zN9.js");
      return connectHeadlessNativeBrowser(configuration, ...args);
    }
  });
}
export {
  createHeadlessNativeClients
};
