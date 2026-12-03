import { MemoryToRenderConverter } from "@chatcut/flux/converters/memory-to-render-converter";
import { c as classifyMotionGraphicSource, b as createAssetPreviewProject, v as validateImportedCode } from "./asset-preview-project-DRKKq5Pr.js";
import { storedMotionGraphicAssetSchema } from "@chatcut/flux/schemas";
import { validateMotionGraphicProperties } from "@chatcut/flux/validator/motion-graphic/static";
import { q as pushAsset, r as resolveWorkspaceInputPath, f as convertNumberToMicroseconds, c as createBlankMemoryProject, a as convertMicrosecondsToSeconds, t as convertMicrosecondsToFrame } from "./index.desktop-D-GE3xee.js";
import { randomUUID } from "node:crypto";
import { lstat, mkdir } from "node:fs/promises";
import path__default from "node:path";
import { t as toJSONSchema, b0 as strictObject, aH as array, aC as number, aD as string, aN as record, aO as serializeMcpError, aW as unknown } from "./desktop-tool-prerequisites-CxeLAA5a.js";
import "./telemetry-sink-CDZW6C-f.js";
import "fs";
import "node:buffer";
import "acorn";
import "acorn-jsx";
import "acorn-walk";
import "sucrase";
import "@chatcut/flux/media/video-source-audio";
import "@chatcut/flux/time";
import "@chatcut/flux/contracts";
import "node:fs";
import "node:module";
import "node:os";
import "./is-record-De4unD35.js";
import "node:timers/promises";
const localMotionGraphicPreviewInputSchema = strictObject({
  filePath: string().min(1).max(4096).describe(
    "Motion Graphic entry inside the current working directory. Relative paths are resolved there."
  ),
  width: number().int().min(1).max(4096).describe("Source width in pixels."),
  height: number().int().min(1).max(4096).describe(
    "Source height in pixels. Preview supports up to 4096 × 2160 pixels of area."
  ),
  duration: number().int().min(1).max(12e7).describe("Source duration in microseconds, up to 120 seconds."),
  properties: pushAsset.schema.shape.properties,
  sourceTimes: array(number().int().nonnegative()).min(1).max(3).optional().describe(
    "Up to three source timestamps in microseconds. Defaults to the midpoint."
  )
});
const localMotionGraphicPreviewResultSchema = strictObject({
  frameRate: number().positive(),
  frames: array(
    strictObject({
      frame: number().int().nonnegative(),
      requestedTime: number().nonnegative(),
      timestamp: number().nonnegative(),
      filePath: string().min(1)
    })
  ).min(1).max(3),
  pushAsset: record(string(), unknown())
});
const localMotionGraphicPreviewTool = {
  name: "preview_motion_graphic_source",
  description: "Run trusted local HTML or Remotion Motion Graphic source through ChatCut's native validator and render sampled PNG frames. Runs under the invoking shell's permissions and creates no project. Keep the original source and use push_asset followed by edit_item to place it as editable graphics.",
  inputSchema: toJSONSchema(localMotionGraphicPreviewInputSchema, {
    io: "input"
  })
};
async function previewLocalMotionGraphic(rawArgs, options) {
  let clients;
  try {
    const { filePath, width, height, duration, properties, sourceTimes } = localMotionGraphicPreviewInputSchema.parse(rawArgs);
    if (width * height > 4096 * 2160)
      throw new Error("Preview supports up to 4096 × 2160 pixels of area.");
    const times = sourceTimes ?? [Math.floor(duration / 2)];
    if (times.some((time) => time >= duration))
      throw new Error(
        "Source timestamps must be before the end of the Motion Graphic."
      );
    const entry = await resolveWorkspaceInputPath(options.workspace, filePath);
    const runtime = classifyMotionGraphicSource(entry);
    const definitions = validateMotionGraphicProperties(properties).normalized;
    const before = await lstat(entry, { bigint: true });
    if (!before.isFile() || before.size > 16n * 1024n * 1024n)
      throw new Error(
        "Select a regular Motion Graphic entry file up to 16 MiB."
      );
    options.signal.throwIfAborted();
    let sourceRuntime = options.runtime;
    if (!sourceRuntime) {
      const { createHeadlessNativeClients } = await import("../native-client.js");
      clients = createHeadlessNativeClients({
        artifactsDir: options.artifactsDir,
        storageRoot: path__default.join(options.scratchDirectory, "runtime")
      });
      const native = clients[3];
      sourceRuntime = {
        validation: native.validation,
        capture: (request) => native.capture.capture({ ...request, signal: options.signal })
      };
    }
    const projectId = randomUUID();
    const sourceDuration = convertNumberToMicroseconds(duration);
    const project = createBlankMemoryProject({
      compositionHeight: height,
      compositionWidth: width,
      description: null,
      name: "Motion Graphic Preview",
      projectId,
      timelineId: "empty",
      trackId: "empty"
    });
    const asset = storedMotionGraphicAssetSchema.parse({
      id: "source",
      name: path__default.basename(entry),
      description: "",
      type: "motion-graphic",
      path: entry,
      fileName: path__default.basename(entry),
      runtime,
      width,
      height,
      duration: sourceDuration,
      properties: definitions
    });
    const preview = createAssetPreviewProject(project, {
      ...asset,
      projectId,
      hidden: false,
      folderId: null,
      sortOrder: 0
    });
    if (!preview) throw new Error("Cannot create a Motion Graphic preview.");
    await validateImportedCode(
      {
        id: asset.id,
        name: asset.name,
        type: asset.type,
        path: entry,
        needSpeechTranscribe: false,
        width,
        height,
        durationInSeconds: convertMicrosecondsToSeconds(sourceDuration),
        properties: definitions
      },
      sourceRuntime.validation,
      options.signal
    );
    const frameRate = preview.frameRate;
    const lastFrame = Math.max(
      0,
      convertMicrosecondsToFrame(sourceDuration, frameRate) - 1
    );
    const samples = times.map(
      (time) => Math.min(
        lastFrame,
        convertMicrosecondsToFrame(
          convertNumberToMicroseconds(time),
          frameRate
        )
      )
    );
    const frames = [...new Set(samples)].sort((left, right) => left - right);
    const outputDir = path__default.join(options.scratchDirectory, "frames");
    await mkdir(outputDir);
    options.signal.throwIfAborted();
    const renderModel = new MemoryToRenderConverter().convert(preview);
    const captured = await sourceRuntime.capture({
      model: JSON.parse(JSON.stringify(renderModel)),
      frames,
      outputDir,
      signal: options.signal
    });
    options.signal.throwIfAborted();
    if (!captured.ok)
      throw new Error(`${captured.error.code}: ${captured.error.message}`, {
        cause: captured.error
      });
    const byFrame = new Map(
      captured.frames.map((frame) => [frame.frame, frame])
    );
    if (captured.timedOut || frames.some((frame) => !byFrame.has(frame)))
      throw new Error(
        "Native preview did not finish capturing the requested frames."
      );
    const after = await lstat(entry, { bigint: true });
    if (before.dev !== after.dev || before.ino !== after.ino || before.size !== after.size || before.mtimeNs !== after.mtimeNs || before.ctimeNs !== after.ctimeNs)
      throw new Error(
        "The Motion Graphic entry changed during preview. Retry with the latest saved source."
      );
    const result = localMotionGraphicPreviewResultSchema.parse({
      frameRate,
      frames: samples.map((frame, index) => ({
        frame,
        requestedTime: times[index],
        timestamp: byFrame.get(frame).timestamp,
        filePath: byFrame.get(frame).path
      })),
      pushAsset: {
        filePath: entry,
        type: asset.type,
        width,
        height,
        duration,
        ...definitions ? { properties: definitions } : {}
      }
    });
    return {
      structuredContent: result,
      content: [{ type: "text", text: JSON.stringify(result) }]
    };
  } catch (error) {
    return {
      isError: true,
      _meta: { error: serializeMcpError(error) },
      content: [
        {
          type: "text",
          text: error instanceof Error ? error.message : String(error)
        }
      ]
    };
  } finally {
    const results = await Promise.allSettled(
      clients?.map((client) => client.dispose()) ?? []
    );
    for (const result of results) {
      if (result.status === "rejected")
        console.error(
          "Local Motion Graphic preview cleanup failed",
          result.reason
        );
    }
  }
}
export {
  localMotionGraphicPreviewInputSchema,
  localMotionGraphicPreviewResultSchema,
  localMotionGraphicPreviewTool,
  previewLocalMotionGraphic
};
