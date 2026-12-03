import { withAbortSignal } from "../../../abort.js";
import { createHash } from "node:crypto";
import { copyFile, mkdir, open, readFile, rename, stat, unlink, writeFile, } from "node:fs/promises";
import path from "node:path";
import { Agent, interceptors, request } from "undici";
const DOWNLOAD_RETRY_DELAYS_MS = [1_000, 2_000, 4_000, 8_000];
const RETRYABLE_NETWORK_ERRORS = new Set([
    "EAI_AGAIN",
    "ECONNRESET",
    "ETIMEDOUT",
    "UND_ERR_BODY_TIMEOUT",
    "UND_ERR_CONNECT_TIMEOUT",
    "UND_ERR_HEADERS_TIMEOUT",
    "UND_ERR_RES_CONTENT_LENGTH_MISMATCH",
    "UND_ERR_SOCKET",
]);
const modelDownloads = new Agent().compose(interceptors.redirect({ maxRedirections: 20 }));
export function notifyModelDownloadProgress(observer, progress) {
    try {
        observer?.(progress);
    }
    catch (error) {
        console.warn("[flux] Model download progress observer failed", error);
    }
}
const installations = new Map();
export class ManagedModelFile {
    #definition;
    #downloadUrls;
    #modelPath;
    #localPath;
    #partialPath;
    #receiptPath;
    #receiptPartialPath;
    #progressListeners = new Set();
    #ensurePromise = null;
    #latestProgress = null;
    constructor(options) {
        this.#definition = { ...options.definition };
        this.#localPath = options.localPath;
        this.#downloadUrls = [...options.downloadUrls];
        const fileName = this.#definition.name;
        if (!fileName ||
            fileName === "." ||
            fileName === ".." ||
            path.basename(fileName) !== fileName) {
            throw new Error(`Invalid model file name: ${fileName}`);
        }
        const versionRoot = path.join(options.root, this.#definition.id, this.#definition.version);
        this.#modelPath = path.join(versionRoot, fileName);
        this.#partialPath = path.join(versionRoot, `${fileName}.partial`);
        const receiptName = fileName === "model.onnx" ? "receipt.json" : `${fileName}.receipt.json`;
        this.#receiptPath = path.join(versionRoot, receiptName);
        this.#receiptPartialPath = `${this.#receiptPath}.partial`;
    }
    get bytes() {
        return this.#definition.bytes;
    }
    ensure(onProgress, signal) {
        if (signal?.aborted)
            return Promise.reject(signal.reason);
        const key = path.resolve(this.#modelPath);
        const owner = installations.get(key);
        if (owner && owner !== this) {
            if (owner.#definition.id !== this.#definition.id ||
                owner.#definition.version !== this.#definition.version ||
                owner.#definition.bytes !== this.#definition.bytes ||
                owner.#definition.sha256 !== this.#definition.sha256) {
                return Promise.reject(new Error(`Conflicting model definitions at ${this.#modelPath}`));
            }
            return owner.ensure(onProgress, signal).then(() => this.#modelPath);
        }
        const listener = onProgress
            ? (progress) => {
                if (!signal?.aborted)
                    notifyModelDownloadProgress(onProgress, progress);
            }
            : undefined;
        if (listener) {
            this.#progressListeners.add(listener);
            if (this.#latestProgress)
                listener(this.#latestProgress);
        }
        if (!this.#ensurePromise) {
            this.#ensurePromise = this.#ensure().finally(() => {
                this.#ensurePromise = null;
                this.#latestProgress = null;
                if (installations.get(key) === this)
                    installations.delete(key);
            });
            installations.set(key, this);
        }
        return withAbortSignal(this.#ensurePromise, signal).finally(() => {
            if (listener)
                this.#progressListeners.delete(listener);
        });
    }
    async #ensure() {
        if (await this.#isInstalled())
            return this.#modelPath;
        if (this.#localPath) {
            await mkdir(path.dirname(this.#modelPath), { recursive: true });
            await copyFile(this.#localPath, this.#partialPath);
            if (!(await this.#isValidSize(this.#partialPath)) ||
                (await sha256File(this.#partialPath)) !== this.#definition.sha256) {
                await unlink(this.#partialPath).catch(() => undefined);
                throw new Error(`Local model validation failed: ${this.#definition.id}`);
            }
            await this.#installPartial();
            await this.#writeReceipt();
            return this.#modelPath;
        }
        if (this.#downloadUrls.length === 0) {
            throw new Error(`${this.#definition.id} model download URL is not configured`);
        }
        await mkdir(path.dirname(this.#modelPath), { recursive: true });
        const failures = [];
        for (let round = 0;; round++) {
            let retryableFailure = false;
            for (const downloadUrl of this.#downloadUrls) {
                try {
                    await this.#download(downloadUrl);
                    await this.#writeReceipt();
                    return this.#modelPath;
                }
                catch (error) {
                    retryableFailure ||= isRetryableDownloadError(error);
                    failures.push(`${downloadUrl}: ${errorMessage(error)}`);
                }
            }
            const retryDelay = DOWNLOAD_RETRY_DELAYS_MS[round];
            if (!retryableFailure || retryDelay === undefined)
                break;
            await delay(retryDelay);
        }
        const partialBytes = await this.#partialSize();
        throw new Error(`${this.#definition.id} model download failed: ${failures.join("; ")}. ${partialBytes > 0 ? `${partialBytes} bytes are saved; the next call resumes from this partial download.` : "No partial download was saved."}`);
    }
    async #download(downloadUrl) {
        let downloadedBytes = await this.#partialSize();
        if (downloadedBytes > this.#definition.bytes) {
            await unlink(this.#partialPath).catch(() => undefined);
            downloadedBytes = 0;
        }
        if (downloadedBytes === this.#definition.bytes) {
            if ((await sha256File(this.#partialPath)) === this.#definition.sha256) {
                await this.#installPartial();
                return;
            }
            await unlink(this.#partialPath).catch(() => undefined);
            downloadedBytes = 0;
        }
        let response = await requestModel(downloadUrl, downloadedBytes);
        if (downloadedBytes > 0 && response.statusCode === 416) {
            await response.body.dump();
            await unlink(this.#partialPath).catch(() => undefined);
            downloadedBytes = 0;
            response = await requestModel(downloadUrl, 0);
        }
        if (response.statusCode < 200 || response.statusCode >= 300) {
            await response.body.dump();
            throw new Error(`model download failed: HTTP ${response.statusCode}`);
        }
        const contentRange = response.headers["content-range"];
        const resumed = downloadedBytes > 0 &&
            response.statusCode === 206 &&
            typeof contentRange === "string" &&
            contentRange.startsWith(`bytes ${downloadedBytes}-`);
        if (downloadedBytes > 0 && !resumed)
            downloadedBytes = 0;
        const output = await open(this.#partialPath, resumed ? "a" : "w").catch(async (error) => {
            await response.body.dump();
            throw error;
        });
        const hash = createHash("sha256");
        try {
            if (resumed) {
                const partial = await open(this.#partialPath, "r");
                const buffer = Buffer.allocUnsafe(1024 * 1024);
                try {
                    let remaining = downloadedBytes;
                    while (remaining > 0) {
                        const { bytesRead } = await partial.read(buffer, 0, Math.min(buffer.length, remaining), null);
                        if (bytesRead === 0) {
                            throw new Error("partial model changed while resuming");
                        }
                        hash.update(buffer.subarray(0, bytesRead));
                        remaining -= bytesRead;
                    }
                }
                finally {
                    await partial.close();
                }
                this.#emitProgress({
                    downloadedBytes,
                    totalBytes: this.#definition.bytes,
                });
            }
            for await (const bytes of response.body) {
                downloadedBytes += bytes.byteLength;
                if (downloadedBytes > this.#definition.bytes) {
                    throw new Error("model download exceeded expected size");
                }
                hash.update(bytes);
                await output.write(bytes);
                this.#emitProgress({
                    downloadedBytes,
                    totalBytes: this.#definition.bytes,
                });
            }
            await output.sync();
        }
        finally {
            await response.body.dump();
            await output.close();
        }
        const digest = hash.digest("hex");
        if (downloadedBytes !== this.#definition.bytes) {
            throw new Error(`model download incomplete: bytes=${downloadedBytes}`);
        }
        if (digest !== this.#definition.sha256) {
            await unlink(this.#partialPath).catch(() => undefined);
            throw new Error(`model validation failed: bytes=${downloadedBytes} sha256=${digest}`);
        }
        await this.#installPartial();
    }
    async #installPartial() {
        await unlink(this.#modelPath).catch(() => undefined);
        await rename(this.#partialPath, this.#modelPath);
    }
    async #partialSize() {
        try {
            return (await stat(this.#partialPath)).size;
        }
        catch {
            return 0;
        }
    }
    async #isInstalled() {
        if (!(await this.#isValidSize(this.#modelPath)))
            return false;
        try {
            const receipt = JSON.parse(await readFile(this.#receiptPath, "utf8"));
            if (receipt.bytes === this.#definition.bytes &&
                receipt.id === this.#definition.id &&
                receipt.sha256 === this.#definition.sha256 &&
                receipt.version === this.#definition.version) {
                return true;
            }
        }
        catch {
            // Verify and adopt a complete model left by an interrupted receipt write.
        }
        if ((await sha256File(this.#modelPath)) !== this.#definition.sha256) {
            return false;
        }
        await this.#writeReceipt();
        return true;
    }
    async #writeReceipt() {
        await writeFile(this.#receiptPartialPath, `${JSON.stringify(this.#definition)}\n`, "utf8");
        await unlink(this.#receiptPath).catch(() => undefined);
        await rename(this.#receiptPartialPath, this.#receiptPath);
    }
    async #isValidSize(modelPath) {
        try {
            return (await stat(modelPath)).size === this.#definition.bytes;
        }
        catch {
            return false;
        }
    }
    #emitProgress(progress) {
        this.#latestProgress = progress;
        for (const listener of this.#progressListeners)
            listener(progress);
    }
}
async function sha256File(filePath) {
    const file = await open(filePath, "r");
    const hash = createHash("sha256");
    const buffer = Buffer.allocUnsafe(1024 * 1024);
    try {
        for (;;) {
            const { bytesRead } = await file.read(buffer, 0, buffer.length, null);
            if (bytesRead === 0)
                break;
            hash.update(buffer.subarray(0, bytesRead));
        }
    }
    finally {
        await file.close();
    }
    return hash.digest("hex");
}
function errorMessage(error) {
    return error instanceof Error ? error.message : String(error);
}
function requestModel(url, offset) {
    return request(url, {
        dispatcher: modelDownloads,
        headers: {
            "accept-encoding": "identity",
            ...(offset > 0 ? { range: `bytes=${offset}-` } : {}),
        },
    });
}
function isRetryableDownloadError(error) {
    const code = error instanceof Error && "code" in error ? error.code : null;
    return ((typeof code === "string" && RETRYABLE_NETWORK_ERRORS.has(code)) ||
        /download incomplete|HTTP 5\d\d/i.test(errorMessage(error)));
}
function delay(milliseconds) {
    return new Promise((resolve) => setTimeout(resolve, milliseconds));
}
export function createManagedModelFile(definition, options) {
    return new ManagedModelFile({
        definition,
        localPath: options.localPath?.(definition),
        root: options.root,
        downloadUrls: options.downloadUrls?.(definition) ??
            ["auto", "global"].map((mirror) => new URL(`models/download/${mirror}/${definition.id}/${definition.version}/${definition.name}`, options.backendUrl ?? "https://api.chatcut.io/").toString()),
    });
}
