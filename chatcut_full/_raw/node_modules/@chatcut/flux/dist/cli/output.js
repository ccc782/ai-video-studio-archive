import { link, lstat, mkdtemp, rm } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
export class RenderOutputError extends Error {
    code;
    constructor(code, message, cause) {
        super(message, { cause });
        this.code = code;
        this.name = "RenderOutputError";
    }
}
export async function withRenderOutput(outputFile, signal, render) {
    signal.throwIfAborted();
    const destination = resolve(outputFile);
    const existing = await lstat(destination).catch((cause) => {
        if (cause?.code === "ENOENT")
            return;
        throw new RenderOutputError("output-unwritable", `Cannot inspect render output path ${destination}`, cause);
    });
    if (existing) {
        throw new RenderOutputError("output-exists", `Render output already exists at ${destination}`);
    }
    const directory = await mkdtemp(join(dirname(destination), ".flux-render-")).catch((cause) => {
        throw new RenderOutputError("output-unwritable", `Cannot create a temporary render directory next to ${destination}`, cause);
    });
    try {
        signal.throwIfAborted();
        const tempFile = join(directory, basename(destination));
        const result = await render(tempFile);
        signal.throwIfAborted();
        const file = await lstat(tempFile).catch((cause) => {
            throw new RenderOutputError("output-unwritable", `Cannot inspect the rendered file for ${destination}`, cause);
        });
        if (!file.isFile() || file.size === 0) {
            throw new RenderOutputError("output-unwritable", `Expected a nonempty regular render output for ${destination}`);
        }
        signal.throwIfAborted();
        try {
            // Linking publishes the completed file without replacing a competing output.
            await link(tempFile, destination);
        }
        catch (cause) {
            if (cause?.code === "EEXIST") {
                throw new RenderOutputError("output-exists", `Render output already exists at ${destination}`, cause);
            }
            throw new RenderOutputError("output-unwritable", `Cannot publish render output at ${destination}`, cause);
        }
        return { result, bytes: file.size };
    }
    finally {
        await rm(directory, { recursive: true, force: true }).catch((error) => {
            console.warn("[flux] Render temporary directory cleanup failed", error);
        });
    }
}
