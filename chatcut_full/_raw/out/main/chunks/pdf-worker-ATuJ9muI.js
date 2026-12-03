import { app } from "electron";
import { writeFile, stat, readFile } from "node:fs/promises";
import path__default from "node:path";
import { S as SCREENPLAY_PDF_TIMEOUT_MS } from "./screenplay-pdf-U1rtoYAW.js";
import { M as MAX_SCREENPLAY_PDF_REQUEST_BYTES, a as MAX_DOCUMENT_PDF_REQUEST_BYTES } from "./print-pdf-worker-DrQC_b1g.js";
import { p as printDocumentPdf } from "./pdf-ByiLa6u1.js";
import "react/jsx-runtime";
import "lucide-react";
import "react";
import "sonner";
import "./_commonjsHelpers-DWwsNxpa.js";
import "../application-Ba_S_iUr.js";
import "node:process";
import "node:url";
import "react-dom";
import "node:os";
import "react-dom/server";
async function runDocumentPdfWorker(directory) {
  app.on("window-all-closed", () => {
  });
  let timeout = setTimeout(() => app.exit(1), 4e4);
  const extendForScreenplay = () => {
    clearTimeout(timeout);
    timeout = setTimeout(() => app.exit(1), SCREENPLAY_PDF_TIMEOUT_MS + 1e4);
  };
  try {
    await printToFile(directory, extendForScreenplay);
    app.exit(0);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await writeFile(
      path__default.join(directory, "error.json"),
      JSON.stringify(message)
    );
    app.exit(1);
  } finally {
    clearTimeout(timeout);
  }
}
async function printToFile(directory, extendForScreenplay) {
  const requestFile = path__default.join(directory, "request.json");
  const info = await stat(requestFile);
  if (!info.isFile() || info.size > MAX_SCREENPLAY_PDF_REQUEST_BYTES)
    throw new Error("The document PDF worker received too much input.");
  let request;
  try {
    request = JSON.parse(await readFile(requestFile, "utf8"));
  } catch {
    throw new Error("The document PDF worker received an invalid document.");
  }
  if (!request || typeof request !== "object")
    throw new Error("The Desktop PDF worker received an invalid request.");
  let pdf;
  if ("screenplay" in request) {
    extendForScreenplay();
    pdf = await printScreenplay(request.screenplay);
  } else {
    pdf = await printDocument(request, info.size, directory);
  }
  await writeFile(path__default.join(directory, "document.pdf"), pdf, { flag: "wx" });
}
async function printDocument(request, bytes, directory) {
  if (bytes > MAX_DOCUMENT_PDF_REQUEST_BYTES || !("markdown" in request) || typeof request.markdown !== "string" || !("title" in request) || typeof request.title !== "string")
    throw new Error("The document PDF worker received an invalid document.");
  await app.whenReady();
  return printDocumentPdf(
    request.markdown,
    request.title,
    void 0,
    directory
  );
}
async function printScreenplay(request) {
  const { renderScreenplayPdf } = await import("./pdf-BQsxQR1J.js").then((n) => n.m);
  await app.whenReady();
  return renderScreenplayPdf(request);
}
export {
  runDocumentPdfWorker
};
