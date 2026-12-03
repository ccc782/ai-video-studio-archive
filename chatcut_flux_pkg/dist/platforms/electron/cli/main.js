#!/usr/bin/env node
import { mkdir, readFile, stat } from "node:fs/promises";
import { dirname, extname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { resolveFluxArtifactsDir } from "../artifacts.js";
import { MemoryToRenderConverter } from "../../../converters/memory-to-render-converter.js";
import { StoredToMemoryConverter } from "../converters/stored-to-memory-converter.js";
import { createExportSession } from "../../../export/session.js";
import { ProcessingClient } from "../../../processing/client.js";
import { ModelFiles } from "../models/model-files.js";
import { localModelSources } from "../models/local-model-sources.js";
import { HostClientError } from "../../../bindings/client-error.js";
import { validateMemoryProjectIntegrity } from "../../../project/model-integrity.js";
import { convertMicrosecondsToFrame } from "../../../time.js";
import { RenderOutputError, withRenderOutput } from "./output.js";
import { createHeadlessRenderer, } from "./headless-renderer.js";
import { launchHeadlessCli, prepareHeadlessApplication } from "./launcher.js";
const help = `Usage:
  flux check PROJECT [--timeline ID]
  flux render PROJECT --out FILE [--timeline ID] [--frames START:END]
                      [--format mp4_h264|mp4_rec2100_hlg|mov_prores_4444]
                      [--progress]
  flux --version
  flux --help

PROJECT is a Flux project JSON file or a directory containing project.json.
Frames are zero-based at the project's frame rate, with an exclusive end.
The output directory must exist. Completed renders never replace a file.
Results are JSON on stdout. Optional progress and diagnostics go to stderr.`;
class CliError extends Error {
    code;
    exitCode;
    engineError;
    constructor(code, message, exitCode = 2, engineError) {
        super(message);
        this.code = code;
        this.exitCode = exitCode;
        this.engineError = engineError;
    }
}
const formats = {
    mov_prores_4444: ".mov",
    mp4_h264: ".mp4",
    mp4_rec2100_hlg: ".mp4",
};
function usage(message) {
    throw new CliError("usage", message);
}
function parseCommand(args) {
    const [command, ...rest] = args;
    if (command !== "check" && command !== "render")
        usage("Expected flux check or flux render. See flux --help.");
    const { positionals, values } = parseArgs({
        allowPositionals: true,
        args: rest,
        options: {
            timeline: { type: "string" },
            format: { type: "string" },
            frames: { type: "string" },
            out: { type: "string" },
            progress: { type: "boolean" },
        },
    });
    if (positionals.length !== 1 || !positionals[0])
        usage("Provide exactly one project path.");
    const project = resolve(positionals[0]);
    const timelineId = values.timeline;
    if (timelineId === "")
        usage("Timeline ID must be nonempty.");
    if (command === "check") {
        if (Object.keys(values).some((key) => key !== "timeline"))
            usage("Check accepts only the --timeline option.");
        return { command, project, timelineId };
    }
    if (!values.out)
        usage("Render requires --out FILE.");
    const output = resolve(values.out);
    const extension = extname(output).toLowerCase();
    const format = values.format ?? (extension === ".mov" ? "mov_prores_4444" : "mp4_h264");
    if (!Object.hasOwn(formats, format))
        usage(`Unknown export format: ${format}`);
    const videoFormat = format;
    if (extension !== formats[videoFormat])
        usage(`${videoFormat} requires a ${formats[videoFormat]} output file.`);
    const range = values.frames?.match(/^(\d+):(\d+)$/);
    const startFrame = range ? Number(range[1]) : 0;
    const endFrameExclusive = range ? Number(range[2]) : undefined;
    if (values.frames !== undefined &&
        (!Number.isSafeInteger(startFrame) ||
            endFrameExclusive === undefined ||
            !Number.isSafeInteger(endFrameExclusive) ||
            endFrameExclusive <= startFrame))
        usage("--frames requires nonnegative integer START:END with END greater than START.");
    return {
        command,
        endFrameExclusive,
        output,
        progress: values.progress ?? false,
        project,
        startFrame,
        timelineId,
        videoFormat,
    };
}
async function resolveRuntime() {
    try {
        const sdk = JSON.parse(await readFile(new URL("../../../../package.json", import.meta.url), "utf8"));
        const artifactsDir = process.env.FLUX_ARTIFACTS_DIR ?? resolveFluxArtifactsDir();
        const engine = JSON.parse(await readFile(join(dirname(artifactsDir), "flux.manifest.json"), "utf8"));
        if (typeof engine.version !== "string" || typeof engine.gitSha !== "string")
            throw new Error("The Flux engine package is missing its build identity.");
        if ((sdk.version && sdk.version !== engine.version) ||
            (sdk.gitSha && sdk.gitSha !== engine.gitSha))
            throw new CliError("runtime-mismatch", `Flux SDK ${sdk.version} (${sdk.gitSha}) and engine runtime ${engine.version} (${engine.gitSha}) must come from the same release.`, 4);
        return {
            artifactsDir,
            versions: {
                sdk: sdk.version ?? null,
                engine: engine.version,
                engineCommit: engine.gitSha,
            },
        };
    }
    catch (error) {
        if (error instanceof CliError)
            throw error;
        throw new CliError("runtime-unavailable", `Install the engine package for this Flux SDK and platform. ${errorMessage(error)}`, 4);
    }
}
function errorMessage(error) {
    return error instanceof Error ? error.message : String(error);
}
function roundMs(since) {
    return Math.round(performance.now() - since);
}
async function loadProject(project, timelineId, renderer, signal) {
    const input = await stat(project).catch(() => {
        throw new CliError("project-unavailable", `Cannot read project: ${project}`);
    });
    const projectFile = input.isDirectory()
        ? join(project, "project.json")
        : project;
    const loaded = await new StoredToMemoryConverter().convert(projectFile, (source) => {
        signal.throwIfAborted();
        return renderer.media.readInfo(source);
    }, undefined, { deferMigration: true, recoverInterruptedSave: false });
    signal.throwIfAborted();
    if (!loaded.ok)
        throw new CliError(loaded.code, loaded.message);
    const integrityError = validateMemoryProjectIntegrity(loaded.model);
    if (integrityError)
        throw new CliError("invalid-project", integrityError);
    await loaded.migration?.assertUnchanged();
    const model = loaded.model;
    if (timelineId !== undefined && !Object.hasOwn(model.timelines, timelineId))
        throw new CliError("timeline-not-found", `Unknown timeline: ${timelineId}`);
    try {
        return new MemoryToRenderConverter().convert(timelineId === undefined
            ? model
            : { ...model, state: { ...model.state, timelineId } });
    }
    catch (error) {
        throw new CliError("invalid-project", errorMessage(error));
    }
}
async function checkMedia(model) {
    const paths = new Map([
        ...model.audioAssets,
        ...model.gifAssets,
        ...model.imageAssets,
        ...model.svgAssets,
        ...model.videoAssets,
        ...model.motionGraphicAssets,
    ].map((asset) => [asset.id, asset.path]));
    const seen = new Set();
    for (const timeline of model.timelines) {
        for (const item of [
            ...timeline.audioItems,
            ...timeline.gifItems,
            ...timeline.imageItems,
            ...timeline.svgItems,
            ...timeline.videoItems,
            ...timeline.motionGraphicItems,
        ]) {
            const path = paths.get(item.assetId);
            if (!path)
                throw new CliError("asset-missing", `No source file for item ${item.id} (asset ${item.assetId}).`);
            if (seen.has(path))
                continue;
            const info = await stat(path).catch(() => null);
            if (!info?.isFile())
                throw new CliError("asset-missing", `Cannot read source file for item ${item.id}: ${path}`);
            seen.add(path);
        }
    }
}
async function render(command, outputFile, model, endFrameExclusive, renderer, storageRoot, signal) {
    const processing = new ProcessingClient({
        binding: renderer.processing,
        files: new ModelFiles({
            root: join(storageRoot, "models"),
            localPath: localModelSources(process.env.FLUX_APPEARANCE_MODELS_MANIFEST),
        }),
    });
    const session = createExportSession({ binding: renderer.export, processing });
    try {
        const exportStarted = performance.now();
        let firstProgressMs;
        let lastProgress = -Infinity;
        const task = session.startVideo({
            signal,
            exportOptions: {
                startFrame: command.startFrame,
                endFrameExclusive,
                format: command.videoFormat,
                outputFile,
                writeAudioTrack: model.timelines.some((timeline) => timeline.audioItems.length > 0),
            },
            model,
            onProgress(progress) {
                const now = performance.now();
                if (progress.exportedFrames > 0)
                    firstProgressMs ??= Math.round(now - exportStarted);
                if (command.progress && now - lastProgress >= 1000) {
                    lastProgress = now;
                    process.stderr.write(`${JSON.stringify({
                        type: "progress",
                        stage: progress.status,
                        frames: progress.exportedFrames,
                        totalFrames: progress.totalFrames,
                    })}\n`);
                }
            },
        });
        const result = await task.result;
        if (!result.ok)
            throw new CliError("render-failed", result.error.message, 1, result.error);
        if (result.status !== "completed" ||
            result.timedOut ||
            result.exportedFrames !== endFrameExclusive - command.startFrame)
            throw new CliError("incomplete-render", "Flux did not complete the requested frame range.", 1);
        return {
            video: {
                width: result.width,
                height: result.height,
                frameRate: result.frameRate,
                frames: result.exportedFrames,
                codec: result.videoCodec,
                colorSpace: result.colorSpace,
            },
            audio: { codec: result.audioCodec },
            format: result.format,
            timings: {
                exportMs: roundMs(exportStarted),
                firstProgressMs,
            },
        };
    }
    finally {
        await session.dispose();
        await processing.dispose();
    }
}
async function execute(command, artifactsDir, signal) {
    signal.throwIfAborted();
    const { app } = await import("electron");
    const storageRoot = join(app.getPath("userData"), "flux");
    await mkdir(storageRoot, { recursive: true });
    const setup = new AbortController();
    const cancelSetup = () => setup.abort();
    signal.addEventListener("abort", cancelSetup, { once: true });
    if (signal.aborted)
        cancelSetup();
    let renderer;
    try {
        renderer = await createHeadlessRenderer({
            artifactsDir,
            storageRoot,
            signal: setup.signal,
        });
        const readyRenderer = renderer;
        const prepare = async () => {
            signal.throwIfAborted();
            const started = performance.now();
            const model = await loadProject(command.project, command.timelineId, readyRenderer, signal);
            signal.throwIfAborted();
            const timeline = model.timelines.find(({ id }) => id === model.timelineId);
            if (!timeline)
                throw new CliError("invalid-project", "Project has no active timeline.");
            await checkMedia(model);
            signal.throwIfAborted();
            return {
                durationFrames: convertMicrosecondsToFrame(timeline.duration, model.frameRate),
                model,
                timeline,
                modelMs: roundMs(started),
            };
        };
        if (command.command === "check") {
            const { durationFrames, model, timeline, modelMs } = await prepare();
            return {
                timeline: {
                    id: timeline.id,
                    frameRate: model.frameRate,
                    frames: durationFrames,
                },
                timings: { modelMs },
            };
        }
        const { bytes, result } = await withRenderOutput(command.output, signal, async (outputFile) => {
            const { durationFrames, model, modelMs } = await prepare();
            const endFrameExclusive = command.endFrameExclusive ?? durationFrames;
            if (endFrameExclusive > durationFrames ||
                endFrameExclusive <= command.startFrame)
                throw new CliError("invalid-range", `Frame range must fit within the timeline's ${durationFrames} frames.`);
            const graphicsStarted = performance.now();
            const graphics = await readyRenderer.runtime.probeGraphicsSupport();
            signal.throwIfAborted();
            if (!graphics.supported)
                throw new CliError("graphics-unavailable", graphics.error.message, 4, graphics.error);
            const graphicsMs = roundMs(graphicsStarted);
            // Once the writer can start, cancellation waits for native settlement.
            signal.removeEventListener("abort", cancelSetup);
            const rendered = await render(command, outputFile, model, endFrameExclusive, readyRenderer, storageRoot, signal);
            return {
                ...rendered,
                timelineId: model.timelineId,
                range: { start: command.startFrame, endExclusive: endFrameExclusive },
                timings: { ...rendered.timings, graphicsMs, modelMs },
            };
        });
        return { ...result, output: { path: command.output, bytes } };
    }
    finally {
        signal.removeEventListener("abort", cancelSetup);
        await renderer?.dispose();
    }
}
function failure(error, signal) {
    if (signal.aborted)
        return new CliError("cancelled", "Render cancelled.", 130);
    if (error instanceof CliError)
        return error;
    if (error instanceof RenderOutputError)
        return new CliError(error.code, error.message, 3);
    if (error instanceof HostClientError)
        return new CliError("host-failed", error.message, 4, error.toFluxError());
    if (error instanceof Error &&
        "code" in error &&
        String(error.code).startsWith("ERR_PARSE_ARGS"))
        return new CliError("usage", error.message);
    return new CliError("render-failed", errorMessage(error), 1);
}
async function main(args) {
    if (args.length === 1 && (args[0] === "--help" || args[0] === "-h")) {
        console.log(help);
        return;
    }
    const started = performance.now();
    const controller = new AbortController();
    const abort = () => controller.abort();
    process.on("SIGINT", abort);
    process.on("SIGTERM", abort);
    if (process.versions.electron) {
        process.stdin.on("data", abort);
        process.stdin.on("end", abort);
        process.stdin.resume();
    }
    let command;
    try {
        if (args.length === 1 && args[0] === "--version") {
            command = "version";
            const { versions } = await resolveRuntime();
            console.log(JSON.stringify({ ok: true, command, versions }));
            return;
        }
        const request = parseCommand(args);
        command = request.command;
        const { artifactsDir, versions } = await resolveRuntime();
        if (!process.versions.electron) {
            process.exitCode = await launchHeadlessCli(args, artifactsDir, controller.signal);
            return;
        }
        const result = await execute(request, artifactsDir, controller.signal);
        console.log(JSON.stringify({
            ...result,
            ok: true,
            command,
            versions,
            timings: { ...result.timings, wallMs: roundMs(started) },
        }));
    }
    catch (error) {
        const problem = failure(error, controller.signal);
        process.exitCode = problem.exitCode;
        console.log(JSON.stringify({
            ok: false,
            command,
            error: {
                code: problem.code,
                message: problem.message,
                ...(problem.engineError && {
                    engineError: {
                        code: problem.engineError.code,
                        source: problem.engineError.source,
                    },
                }),
            },
        }));
    }
    finally {
        process.removeListener("SIGINT", abort);
        process.removeListener("SIGTERM", abort);
        if (process.versions.electron) {
            process.stdin.removeListener("data", abort);
            process.stdin.removeListener("end", abort);
            process.stdin.pause();
        }
    }
}
if (process.versions.electron) {
    await prepareHeadlessApplication();
    const { app } = await import("electron");
    void main(process.argv.slice(2)).finally(() => {
        process.stdout.write("", () => app.exit(Number(process.exitCode ?? 0)));
    });
}
else {
    await main(process.argv.slice(2));
}
