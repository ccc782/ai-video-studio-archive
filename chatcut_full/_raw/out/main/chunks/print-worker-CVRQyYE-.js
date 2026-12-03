import { app } from "electron";
import { readFile, writeFile } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { p as printScreenplayDocument } from "./pdf-BQsxQR1J.js";
import "node:crypto";
import "./telemetry-sink-CDZW6C-f.js";
import "fs";
import "node:buffer";
import "./screenplay-pdf-U1rtoYAW.js";
import "./feature-access-XeQejWiK.js";
import "./main-telemetry-logger-BcFjHpl0.js";
function startScreenplayPrintWorker(workspace) {
  if (!isAbsolute(workspace)) {
    throw new Error("Screenplay PDF printer needs an absolute workspace path");
  }
  app.setPath("userData", workspace);
  if (process.platform === "darwin") app.setActivationPolicy("prohibited");
  app.on("window-all-closed", () => {
  });
  void app.whenReady().then(async () => {
    const request = JSON.parse(
      await readFile(join(workspace, "request.json"), "utf8")
    );
    const pdf = await printScreenplayDocument(request);
    await writeFile(join(workspace, "output.pdf"), pdf, {
      flag: "wx",
      mode: 384
    });
    app.exit(0);
  }).catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    app.exit(1);
  });
}
export {
  startScreenplayPrintWorker
};
