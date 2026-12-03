import { f as fileSourcePath, dS as isProjectFileSourcePath, e9 as sourceFs, e8 as withPinnedDirectory, ea as syncPinnedSourceDirectory, eu as isEqual$1 } from "./file-ref-args-DuLev8h5.js";
import { createHash } from "node:crypto";
import { createWriteStream, constants, watch } from "node:fs";
import { lstat, mkdir, readdir, chmod, statfs, realpath, open, link, readFile } from "node:fs/promises";
import path__default from "node:path";
import archiver from "archiver";
import { pipeline } from "node:stream/promises";
import { Writable, Transform } from "node:stream";
import { crc32 } from "node:zlib";
import * as yauzl from "yauzl";
import { b0 as strictObject, bT as preprocess, aH as array, aL as discriminatedUnion, aD as string, aJ as literal, aB as _enum, aC as number, aG as boolean, aI as union, dJ as codec, aM as custom, aW as unknown, aN as record$1 } from "./desktop-tool-prerequisites-CxeLAA5a.js";
import { c as commonjsGlobal, g as getDefaultExportFromCjs } from "./_commonjsHelpers-DWwsNxpa.js";
import { cloneModelState } from "@chatcut/flux/state";
import { w as writeAtomicFile, f as fileContentRevision } from "./is-record-De4unD35.js";
import { mapMaskTools } from "@chatcut/flux/mask";
import "@chatcut/flux/assets/properties";
import { findBuiltinPixelEffect } from "@chatcut/flux/builtins/pixel-effects";
import { findBuiltinPixelTransition } from "@chatcut/flux/builtins/pixel-transitions";
import __cjs_mod__ from "node:module";
const __filename = import.meta.filename;
const __dirname = import.meta.dirname;
const require2 = __cjs_mod__.createRequire(import.meta.url);
function assertPackageRelativePath(value) {
  if (!value || value.includes("\\") || /[<>:"|?*\x00-\x1f]/.test(value) || value.split("/").some(
    (part) => !part || part === "." || part === ".." || /[. ]$/.test(part) || /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part) || Buffer.byteLength(part) > 255
  ))
    throw new Error(`Invalid project package path: ${value}`);
}
async function writeProjectPackageArchive(destination, files) {
  const archive = archiver("zip", { zlib: { level: 1 } });
  const output = createWriteStream(destination, { flags: "wx", mode: 384 });
  const completed = pipeline(archive, output);
  void completed.catch(() => void 0);
  archive.on("warning", (error) => archive.destroy(error));
  const names = /* @__PURE__ */ new Map();
  const check = (name, isDirectory) => registerPortablePath(names, name, isDirectory);
  try {
    for (const file of files) {
      check(file.path, !!file.directory);
      if (file.directory)
        archive.append(Buffer.alloc(0), { name: `${file.path}/`, mode: 448 });
      else {
        if (!(await lstat(file.source)).isFile())
          throw new Error(
            `Project package source is not a regular file: ${file.path}`
          );
        const options = {
          name: file.path,
          store: file.store,
          mode: 384
        };
        archive.file(file.source, options);
      }
    }
    await archive.finalize();
    await completed;
  } catch (error) {
    archive.destroy(error instanceof Error ? error : new Error(String(error)));
    await completed.catch(() => void 0);
    throw error;
  }
}
function registerPortablePath(names, name, directory) {
  assertPackageRelativePath(name);
  const segments = name.split("/");
  for (let index = 1; index <= segments.length; index++) {
    const prefix = segments.slice(0, index).join("/");
    const key = prefix.normalize("NFC").toLowerCase();
    const previous = names.get(key);
    const isDirectory = index < segments.length || directory;
    if (previous && (previous.name !== prefix || !previous.directory || !isDirectory))
      throw new Error(`Duplicate or colliding project package entry: ${name}`);
    names.set(key, { name: prefix, directory: isDirectory });
  }
}
async function extractProjectPackageArchive(source, destination, limits = {}) {
  const maximum = {
    fileCount: limits.fileCount ?? 1e5,
    fileBytes: limits.fileBytes ?? 16 * 1024 * 1024 * 1024,
    totalBytes: limits.totalBytes ?? 32 * 1024 * 1024 * 1024,
    depth: limits.depth ?? 32,
    timeoutMs: limits.timeoutMs ?? 10 * 60 * 1e3,
    minimumFreeBytes: limits.minimumFreeBytes ?? 256 * 1024 * 1024
  };
  for (const value of Object.values(maximum))
    if (!Number.isSafeInteger(value) || value < 0)
      throw new Error("Invalid project package extraction budget");
  limits.signal?.throwIfAborted();
  if (maximum.timeoutMs === 0)
    throw new Error("Project package extraction time budget exceeded");
  await mkdir(destination, { recursive: true, mode: 448 });
  if ((await lstat(destination)).isSymbolicLink() || (await readdir(destination)).length)
    throw new Error(
      "Project package extraction requires an empty real staging directory"
    );
  return withPackageDirectory(await realpath(destination), async (anchored) => {
    destination = anchored;
    const controller = new AbortController();
    const abort = () => controller.abort(limits.signal?.reason);
    limits.signal?.addEventListener("abort", abort, { once: true });
    const timer = setTimeout(
      () => controller.abort(
        new Error("Project package extraction time budget exceeded")
      ),
      maximum.timeoutMs
    );
    let zip;
    try {
      zip = await new Promise((resolve, reject) => {
        yauzl.open(
          source,
          {
            lazyEntries: true,
            strictFileNames: true,
            validateEntrySizes: true
          },
          (error, value) => {
            if (error) reject(error);
            else if (value) resolve(value);
            else reject(new Error("Project package could not be opened"));
          }
        );
      });
      const opened = zip;
      await new Promise((resolve, reject) => {
        const names = /* @__PURE__ */ new Map();
        const entries = /* @__PURE__ */ new Set();
        let totalBytes = 0;
        let entryCount = 0;
        let settled = false;
        const fail = (error) => {
          if (settled) return;
          settled = true;
          controller.abort(error);
          opened.close();
          reject(error);
        };
        const onAbort = () => fail(
          controller.signal.reason ?? new Error("Project package extraction canceled")
        );
        controller.signal.addEventListener("abort", onAbort, { once: true });
        opened.on("error", fail);
        opened.on("end", () => {
          if (settled) return;
          settled = true;
          controller.signal.removeEventListener("abort", onAbort);
          resolve();
        });
        opened.on("entry", (entry) => {
          const extract = async () => {
            controller.signal.throwIfAborted();
            if (++entryCount > maximum.fileCount)
              throw new Error("Project package exceeds the entry count budget");
            const directory = entry.fileName.endsWith("/");
            const name = directory ? entry.fileName.slice(0, -1) : entry.fileName;
            assertPackageRelativePath(name);
            if (name.split("/").length > maximum.depth)
              throw new Error("Project package exceeds the depth budget");
            if (name !== "manifest.json" && name !== "project" && !name.startsWith("project/"))
              throw new Error(`Unexpected project package entry: ${name}`);
            const mode = entry.externalFileAttributes >>> 16 & 61440;
            if (mode && mode !== (directory ? 16384 : 32768))
              throw new Error(
                `Project package contains a link or special file: ${name}`
              );
            const key = name.normalize("NFC").toLowerCase();
            if (entries.has(key))
              throw new Error(`Duplicate project package entry: ${name}`);
            entries.add(key);
            registerPortablePath(names, name, directory);
            if (directory) {
              await mkdir(path__default.join(destination, name), {
                recursive: true,
                mode: 448
              });
              await chmod(path__default.join(destination, name), 448);
            } else {
              if (entry.uncompressedSize > maximum.fileBytes || entry.uncompressedSize > maximum.totalBytes - totalBytes)
                throw new Error(
                  "Project package exceeds the decoded byte budget"
                );
              const space = await statfs(destination);
              const freeBytes = space.bavail * space.bsize;
              if (freeBytes < maximum.minimumFreeBytes + entry.uncompressedSize)
                throw new Error("Project package has insufficient free space");
              const target = path__default.join(destination, name);
              await mkdir(path__default.dirname(target), {
                recursive: true,
                mode: 448
              });
              const stream = await new Promise((accept, decline) => {
                opened.openReadStream(entry, (error, value) => {
                  if (error) decline(error);
                  else if (value) accept(value);
                  else
                    decline(
                      new Error(
                        `Project package entry could not be read: ${name}`
                      )
                    );
                });
              });
              let checksum = 0;
              let decodedBytes = 0;
              let uncheckedBytes = 0;
              const verify = new Transform({
                transform(chunk, _encoding, callback) {
                  checksum = crc32(chunk, checksum);
                  decodedBytes += chunk.length;
                  totalBytes += chunk.length;
                  uncheckedBytes += chunk.length;
                  if (decodedBytes > maximum.fileBytes || totalBytes > maximum.totalBytes) {
                    callback(
                      new Error(
                        "Project package exceeds the decoded byte budget"
                      )
                    );
                    return;
                  }
                  if (uncheckedBytes >= 8 * 1024 * 1024) {
                    uncheckedBytes = 0;
                    void statfs(destination).then((available) => {
                      if (available.bavail * available.bsize < maximum.minimumFreeBytes + chunk.length)
                        callback(
                          new Error(
                            "Project package has insufficient free space"
                          )
                        );
                      else callback(null, chunk);
                    }, callback);
                  } else callback(null, chunk);
                }
              });
              await withPackageDirectory(
                path__default.dirname(target),
                (parent) => pipeline(
                  stream,
                  verify,
                  createWriteStream(path__default.join(parent, path__default.basename(target)), {
                    flags: "wx",
                    mode: 384
                  }),
                  { signal: controller.signal }
                )
              );
              if (checksum !== entry.crc32 || decodedBytes !== entry.uncompressedSize)
                throw new Error(`Project package checksum mismatch: ${name}`);
            }
            if (!settled) opened.readEntry();
          };
          void extract().catch(fail);
        });
        if (controller.signal.aborted) onAbort();
        else opened.readEntry();
      });
    } finally {
      clearTimeout(timer);
      limits.signal?.removeEventListener("abort", abort);
      zip?.close();
    }
  });
}
async function verifyProjectPackageArchive(source, files, signal) {
  const expected = new Map(files.map((file) => [file.path, file]));
  if (expected.size !== files.length)
    throw new Error("Duplicate archive verification paths");
  const zip = await new Promise((resolve, reject) => {
    yauzl.open(
      source,
      { lazyEntries: true, strictFileNames: true, validateEntrySizes: true },
      (error, value) => {
        if (error) reject(error);
        else if (value) resolve(value);
        else reject(new Error("Project package could not be verified"));
      }
    );
  });
  try {
    await new Promise((resolve, reject) => {
      let settled = false;
      let stream;
      const fail = (error) => {
        if (settled) return;
        settled = true;
        stream?.destroy(
          error instanceof Error ? error : new Error(String(error))
        );
        zip.close();
        reject(error);
      };
      const abort = () => fail(
        signal?.reason ?? new Error("Project package verification canceled")
      );
      signal?.addEventListener("abort", abort, { once: true });
      zip.on("error", fail);
      zip.on("end", () => {
        signal?.removeEventListener("abort", abort);
        if (settled) return;
        settled = true;
        if (expected.size)
          reject(new Error("Project package is missing inventoried bytes"));
        else resolve();
      });
      zip.on("entry", (entry) => {
        const verify = async () => {
          signal?.throwIfAborted();
          const file = expected.get(entry.fileName);
          if (!file || entry.uncompressedSize !== file.sizeBytes)
            throw new Error(
              `Project package has unexpected encoded bytes: ${entry.fileName}`
            );
          expected.delete(entry.fileName);
          stream = await new Promise(
            (accept, decline) => zip.openReadStream(entry, (error, value) => {
              if (error) decline(error);
              else if (value) accept(value);
              else
                decline(
                  new Error("Archive verification stream is unavailable")
                );
            })
          );
          const digest = createHash("sha256");
          let sizeBytes = 0;
          let checksum = 0;
          await pipeline(
            stream,
            new Writable({
              write(chunk, _encoding, callback) {
                sizeBytes += chunk.length;
                if (sizeBytes > file.sizeBytes) {
                  callback(
                    new Error("Project package exceeds its inventoried bytes")
                  );
                  return;
                }
                digest.update(chunk);
                checksum = crc32(chunk, checksum);
                callback();
              }
            }),
            { signal }
          );
          stream = void 0;
          if (sizeBytes !== file.sizeBytes || digest.digest("hex") !== file.sha256 || checksum !== entry.crc32)
            throw new Error(
              `Project package checksum mismatch: ${entry.fileName}`
            );
          if (!settled) zip.readEntry();
        };
        void verify().catch(fail);
      });
      if (signal?.aborted) abort();
      else zip.readEntry();
    });
  } finally {
    zip.close();
  }
}
const PACKAGE_METADATA_LIMITS = {
  fileBytes: 128 * 1024 * 1024,
  totalBytes: 256 * 1024 * 1024,
  fileCount: 5e4
};
const AUTHORED_FIELDS = /* @__PURE__ */ new Set([
  "code",
  "metadata",
  "properties",
  "propertyOverrides",
  "editableProperties",
  "capabilities",
  "animation",
  "processing",
  "appearance"
]);
function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}
function version(info) {
  return [info.dev, info.ino, info.size, info.mtimeNs, info.ctimeNs].join(":");
}
async function systemDirectory(directory) {
  const absolute = path__default.resolve(directory);
  if (process.platform === "darwin")
    for (const alias of ["/var", "/tmp", "/etc"]) {
      if (absolute === alias || absolute.startsWith(`${alias}/`))
        return path__default.join(await realpath(alias), absolute.slice(alias.length));
    }
  return absolute;
}
async function withPackageDirectory(directory, task, create = false, requireAnchoring = false, writable = create) {
  const normalized = await systemDirectory(directory);
  if (sourceFs.platform === "win32" && !requireAnchoring) {
    await assertLegacyDirectory(normalized, create);
    return task(normalized);
  }
  let entered = false;
  try {
    return await withPinnedDirectory(
      normalized,
      (anchored, handle) => {
        entered = true;
        return task(anchored, handle);
      },
      { writable }
    );
  } catch (error) {
    if (!entered && !requireAnchoring && error.code === "unsupported-source-anchoring") {
      await assertLegacyDirectory(normalized, create);
      return task(normalized);
    }
    if (entered || !create || error.code !== "ENOENT")
      throw error;
  }
  return withPackageDirectory(
    path__default.dirname(normalized),
    async (parent) => {
      const child = path__default.join(parent, path__default.basename(normalized));
      await (requireAnchoring ? sourceFs.mkdir : mkdir)(child, {
        mode: 448
      }).catch((error) => {
        if (error.code !== "EEXIST") throw error;
      });
      return withPackageDirectory(
        child,
        task,
        false,
        requireAnchoring,
        writable
      );
    },
    true,
    requireAnchoring
  );
}
async function assertLegacyDirectory(directory, create) {
  if (create) {
    const existing = await lstat(directory).catch(
      (error) => {
        if (error.code === "ENOENT") return null;
        throw error;
      }
    );
    if (!existing) {
      await assertLegacyDirectory(path__default.dirname(directory), true);
      await mkdir(directory, { mode: 448 }).catch(
        (error) => {
          if (error.code !== "EEXIST") throw error;
        }
      );
    }
  }
  let current = path__default.parse(directory).root;
  for (const segment of directory.slice(current.length).split(path__default.sep).filter(Boolean)) {
    current = path__default.join(current, segment);
    const info = await lstat(current);
    if (!info.isDirectory() || info.isSymbolicLink())
      throw new Error(
        "Project package directories must not traverse links or special files"
      );
  }
}
async function syncPackageParent(directory, required = false) {
  if (process.platform === "win32") {
    if (required) await syncPinnedSourceDirectory(directory);
    return;
  }
  const handle = await open(directory, "r");
  try {
    await handle.sync();
  } catch (error) {
    if (required || !["EINVAL", "ENOTSUP"].includes(
      error.code ?? ""
    ))
      throw error;
  } finally {
    await handle.close();
  }
}
async function withSourceParent(source, task, requireAnchoring = false, writable = false) {
  return withPackageDirectory(
    path__default.dirname(source),
    (parent, handle) => task(path__default.join(parent, path__default.basename(source)), handle),
    false,
    requireAnchoring,
    writable
  );
}
function assertSavedRetainedFile(asset) {
  if (!asset.sourceRevision || !/^[a-f0-9]{64}$/i.test(asset.fullContentSha256 ?? "") || !Number.isSafeInteger(asset.sizeBytes) || asset.sizeBytes < 0)
    throw new Error(
      `Retained file ${asset.id} has no verified saved source revision; relink or replace its source before copying`
    );
}
async function resolveSavedRetainedSource(projectDirectory, asset) {
  assertSavedRetainedFile(asset);
  return withPackageDirectory(
    projectDirectory,
    async () => {
      const source = path__default.resolve(projectDirectory, asset.path);
      const snapshot = fileSourcePath(
        projectDirectory,
        asset.id,
        asset.sourceRevision
      );
      if (!isProjectFileSourcePath(source, projectDirectory) || source !== snapshot)
        throw new Error(
          `Retained file source does not match its saved identity: ${asset.id}`
        );
      return snapshot;
    },
    false,
    true
  );
}
async function assertRegularSource(source, options = {}) {
  const absolute = path__default.resolve(source);
  let parent = path__default.parse(absolute).root;
  const parts = absolute.slice(parent.length).split(path__default.sep);
  const anchored = /^\/\.vol\/\d+\/\d+\/[^/]+$/.test(absolute) || /^\/proc\/self\/fd\/\d+\/[^/]+$/.test(absolute);
  for (const part of anchored ? [] : parts) {
    parent = path__default.join(parent, part);
    const info2 = await lstat(parent);
    if (info2.isSymbolicLink() && !(process.platform === "darwin" && ["/var", "/tmp", "/etc"].includes(parent)))
      throw new Error(
        `Project source contains a directory or file link: ${source}`
      );
  }
  const info = await lstat(absolute);
  if (!info.isFile() || !options.allowHardlinks && info.nlink !== 1)
    throw new Error(
      `Project source is not an unlinked regular file: ${source}`
    );
}
async function readRegularSource(sourcePath, maximumBytes) {
  return withSourceParent(sourcePath, async (source) => {
    await assertRegularSource(source);
    const before = await lstat(source, { bigint: true });
    const handle = await open(
      source,
      constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK
    );
    try {
      const opened = await handle.stat({ bigint: true });
      if (!opened.isFile() || opened.nlink !== 1n || version(before) !== version(opened))
        throw new Error(`Project source changed while opening: ${source}`);
      if (opened.size > BigInt(maximumBytes))
        throw new Error(`Project source exceeds the byte budget: ${source}`);
      const chunks = [];
      let sizeBytes = 0;
      const buffer = Buffer.alloc(Math.min(256 * 1024, maximumBytes + 1));
      for (; ; ) {
        const { bytesRead } = await handle.read(
          buffer,
          0,
          Math.min(buffer.length, maximumBytes + 1 - sizeBytes),
          sizeBytes
        );
        if (!bytesRead) break;
        sizeBytes += bytesRead;
        if (sizeBytes > maximumBytes)
          throw new Error(`Project source exceeds the byte budget: ${source}`);
        chunks.push(Buffer.from(buffer.subarray(0, bytesRead)));
      }
      const bytes = Buffer.concat(chunks, sizeBytes);
      await assertRegularSource(source);
      if (bytes.length > maximumBytes || version(opened) !== version(await handle.stat({ bigint: true })) || version(opened) !== version(await lstat(source, { bigint: true })))
        throw new Error(`Project source changed while reading: ${source}`);
      return bytes;
    } finally {
      await handle.close();
    }
  });
}
async function captureProjectInventory(projectDirectory, signal, records) {
  const pending = /* @__PURE__ */ new Map([
    ["project.json", "metadata"]
  ]);
  const files = [];
  let totalBytes = 0;
  let manifest;
  const root = await realpath(projectDirectory);
  if (root !== path__default.resolve(projectDirectory))
    await assertNoDirectoryLinks(projectDirectory);
  const add = (relative, kind) => {
    assertPackageRelativePath(relative);
    if (relative.split("/").length > 32)
      throw new Error("Project resource nesting exceeds the depth budget");
    const previous = pending.get(relative);
    if (previous && previous !== kind)
      throw new Error(`Project resource has conflicting roles: ${relative}`);
    pending.set(relative, kind);
  };
  const visit = (value, captions = false, referencesAllowed = false) => {
    if (Array.isArray(value)) {
      for (const node of value) visit(node, captions, referencesAllowed);
      return;
    }
    if (!value || typeof value !== "object") return;
    const record2 = value;
    const caption = captions || record2.type === "captions" || record2.kind === "captions";
    for (const [key, child] of Object.entries(record2)) {
      if (AUTHORED_FIELDS.has(key)) continue;
      if ((key === "resourcePath" && referencesAllowed || key === "captionModelPath") && typeof child === "string")
        add(child, /\.json$/i.test(child) ? "metadata" : "resource");
      else if (key === "path" && typeof child === "string" && child && (record2.type === "lut" || caption))
        add(child, "resource");
      else if (key === "analysis" && record2.type === "motion-graphic" && child && typeof child === "object") {
        const analysis = child;
        for (const resource of [
          analysis.originalCode,
          analysis.override,
          ...Array.isArray(analysis.resources) ? analysis.resources : []
        ]) {
          if (resource && typeof resource === "object" && typeof resource.path === "string")
            add(resource.path, "resource");
        }
      } else visit(child, key === "captionsAssets");
    }
  };
  for (const [relative, kind] of pending) {
    signal?.throwIfAborted();
    if (files.length >= PACKAGE_METADATA_LIMITS.fileCount)
      throw new Error("Project inventory exceeds the file budget");
    const filename = path__default.join(root, relative);
    const record2 = records?.[path__default.join(projectDirectory, relative)] ?? records?.[filename];
    if (records && !record2)
      throw new Error(
        `Committed snapshot is missing a project resource: ${relative}`
      );
    const bytes = record2 ? Buffer.from(record2.bytes ?? record2.text) : await readRegularSource(filename, PACKAGE_METADATA_LIMITS.fileBytes);
    if (bytes.length > PACKAGE_METADATA_LIMITS.fileBytes)
      throw new Error(`Project source exceeds the byte budget: ${relative}`);
    totalBytes += bytes.length;
    if (totalBytes > PACKAGE_METADATA_LIMITS.totalBytes)
      throw new Error("Project metadata exceeds the byte budget");
    const file = { path: relative, bytes, sha256: sha256(bytes), kind };
    files.push(file);
    if (kind !== "metadata") continue;
    let value;
    try {
      value = JSON.parse(
        new TextDecoder("utf-8", { fatal: true }).decode(bytes)
      );
    } catch (error) {
      if (relative === "project.json") throw error;
      else continue;
    }
    if (relative === "project.json") {
      if (!value || typeof value !== "object" || Array.isArray(value))
        throw new Error("Invalid project manifest");
      manifest = value;
    }
    if (relative === "project.json") {
      const manifestRoot = value;
      const fields = [
        "audioAssets",
        "audioEffectAssets",
        "audioTransitionAssets",
        "captionsAssets",
        "fileAssets",
        "gifAssets",
        "imageAssets",
        "lutAssets",
        "motionGraphicAssets",
        "pixelEffectAssets",
        "pixelTransitionAssets",
        "svgAssets",
        "videoAssets",
        "timelines",
        "transcriptionAssets",
        "translationAssets"
      ];
      for (const field of fields)
        visit(manifestRoot[field], field === "captionsAssets", true);
      if (manifestRoot.assets && typeof manifestRoot.assets === "object" && !Array.isArray(manifestRoot.assets))
        for (const asset of Object.values(manifestRoot.assets))
          visit(asset, false, true);
    } else visit(value);
  }
  if (!manifest) throw new Error("Project manifest is missing");
  return { files, manifest, manifestRevision: files[0].sha256 };
}
async function assertNoDirectoryLinks(directory) {
  let current = path__default.parse(path__default.resolve(directory)).root;
  for (const part of path__default.resolve(directory).slice(current.length).split(path__default.sep)) {
    current = path__default.join(current, part);
    if ((await lstat(current)).isSymbolicLink() && !(process.platform === "darwin" && ["/var", "/tmp", "/etc"].includes(current)))
      throw new Error(`Project directory is a link: ${directory}`);
  }
}
async function verifyCapturedInventory(projectDirectory, files, signal) {
  for (const file of files) {
    signal?.throwIfAborted();
    if (sha256(
      await readRegularSource(
        path__default.join(projectDirectory, file.path),
        PACKAGE_METADATA_LIMITS.fileBytes
      )
    ) !== file.sha256)
      throw new Error(
        `Saved project revision changed during collection: ${file.path}`
      );
  }
}
async function assertPackageSource(source, options) {
  if (options.requireAnchoring && sourceFs.platform === "win32") {
    const stat = await sourceFs.lstat(source, { bigint: true });
    if (!stat.isFile())
      throw new Error(`Project source is not a regular file: ${source}`);
  } else await assertRegularSource(source, options);
}
async function openRegularPackageSource(source, options = {}) {
  const io = options.requireAnchoring ? sourceFs : { open, lstat };
  let handle;
  try {
    await assertPackageSource(source, options);
    const before = await io.lstat(source, { bigint: true });
    handle = await io.open(
      source,
      constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK
    );
    const stat = await handle.stat({ bigint: true });
    if (!stat.isFile() || !options.allowHardlinks && stat.nlink !== 1n || version(before) !== version(stat))
      throw new Error(`Project source changed while opening: ${source}`);
    return { handle, stat };
  } catch (error) {
    await handle?.close();
    throw error;
  }
}
async function copyVerifiedSource(sourcePath, destination, options = {}) {
  return withSourceParent(
    sourcePath,
    async (source) => withPackageDirectory(
      path__default.dirname(destination),
      async (parent) => {
        const destinationPath = path__default.join(parent, path__default.basename(destination));
        destination = destinationPath;
        options.signal?.throwIfAborted();
        const { handle: input, stat: opened } = await openRegularPackageSource(source, options);
        let output;
        try {
          const maximum = options.maximumBytes ?? 16 * 1024 * 1024 * 1024;
          if (opened.size > BigInt(maximum))
            throw new Error(
              `Project source exceeds the byte budget: ${source}`
            );
          output = await (options.requireAnchoring ? sourceFs.open : open)(
            destination,
            "wx",
            384
          );
          const digest = createHash("sha256");
          let sizeBytes = 0;
          const buffer = Buffer.alloc(256 * 1024);
          for (; ; ) {
            options.signal?.throwIfAborted();
            let bytesRead;
            try {
              ({ bytesRead } = await input.read(
                buffer,
                0,
                buffer.length,
                sizeBytes
              ));
            } catch (error) {
              try {
                options.onSourceReadError?.(error, {
                  sourcePath,
                  readOffsetBytes: sizeBytes
                });
              } catch {
              }
              throw error;
            }
            if (!bytesRead) break;
            sizeBytes += bytesRead;
            if (sizeBytes > maximum)
              throw new Error("Project source exceeds the byte budget");
            const chunk = buffer.subarray(0, bytesRead);
            digest.update(chunk);
            for (let offset = 0; offset < bytesRead; ) {
              const { bytesWritten } = await output.write(
                chunk,
                offset,
                bytesRead - offset,
                sizeBytes - bytesRead + offset
              );
              if (!bytesWritten)
                throw new Error("Project source copy made no progress");
              offset += bytesWritten;
            }
          }
          await output.sync();
          await syncPackageParent(parent, options.requireAnchoring);
          await assertPackageSource(source, options);
          if (version(opened) !== version(await input.stat({ bigint: true })) || version(opened) !== version(
            await (options.requireAnchoring ? sourceFs.lstat : lstat)(
              source,
              { bigint: true }
            )
          ))
            throw new Error(
              `Project source changed during collection: ${source}`
            );
          const checksum = digest.digest("hex");
          if (options.expectedSha256 && options.expectedSha256.toLowerCase() !== checksum)
            throw new Error(`Project source checksum mismatch: ${source}`);
          return { sha256: checksum, sizeBytes };
        } finally {
          await output?.close();
          await input.close();
        }
      },
      true,
      options.requireAnchoring
    ),
    options.requireAnchoring
  );
}
async function publishPackageWithoutClobber(sourcePath, destinationPath) {
  const required = sourceFs.platform === "win32";
  return withSourceParent(
    sourcePath,
    async (source) => withSourceParent(
      destinationPath,
      async (destination) => {
        if (required) {
          await sourceFs.chmod(source, 384);
          await sourceFs.link(source, destination);
          await syncPinnedSourceDirectory(path__default.dirname(destination));
        } else {
          await chmod(source, 384);
          await link(source, destination);
          await syncPackageParent(path__default.dirname(destination));
        }
      },
      required,
      required
    ),
    required
  );
}
async function hashRegularSource(sourcePath, maximumBytes = 16 * 1024 * 1024 * 1024, signal, options = {}) {
  return withSourceParent(
    sourcePath,
    async (source) => {
      const { handle, stat: opened } = await openRegularPackageSource(
        source,
        options
      );
      try {
        const digest = createHash("sha256");
        let sizeBytes = 0;
        const buffer = Buffer.alloc(256 * 1024);
        for (; ; ) {
          signal?.throwIfAborted();
          const { bytesRead } = await handle.read(
            buffer,
            0,
            buffer.length,
            sizeBytes
          );
          if (!bytesRead) break;
          sizeBytes += bytesRead;
          if (sizeBytes > maximumBytes)
            throw new Error(
              `Project source exceeds the byte budget: ${source}`
            );
          digest.update(buffer.subarray(0, bytesRead));
        }
        await assertPackageSource(source, options);
        if (version(opened) !== version(await handle.stat({ bigint: true })) || version(opened) !== version(
          await (options.requireAnchoring ? sourceFs.lstat : lstat)(
            source,
            {
              bigint: true
            }
          )
        ))
          throw new Error(`Project source changed while hashing: ${source}`);
        return { sha256: digest.digest("hex"), sizeBytes };
      } finally {
        await handle.close();
      }
    },
    options.requireAnchoring
  );
}
async function syncPackageDirectory(directory, signal) {
  await withPackageDirectory(directory, async (anchored) => {
    signal?.throwIfAborted();
    for (const entry of await readdir(anchored, { withFileTypes: true })) {
      signal?.throwIfAborted();
      const target = path__default.join(anchored, entry.name);
      if (entry.isDirectory()) await syncPackageDirectory(target, signal);
      else if (entry.isFile()) {
        const file = await open(
          target,
          constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK
        );
        try {
          if (!(await file.stat()).isFile())
            throw new Error(
              "Project package file changed during synchronization"
            );
          await file.chmod(384);
          if (process.platform === "win32") {
            const before = await file.stat({ bigint: true });
            const writable = await open(
              target,
              constants.O_RDWR | constants.O_NOFOLLOW | constants.O_NONBLOCK
            );
            try {
              const after = await writable.stat({ bigint: true });
              if (!after.isFile() || version(before) !== version(after))
                throw new Error(
                  "Project package file changed during synchronization"
                );
              await writable.sync();
            } finally {
              await writable.close();
            }
          } else await file.sync();
        } finally {
          await file.close();
        }
      } else throw new Error("Project package contains a link or special file");
    }
    await chmod(anchored, 448);
    await syncPackageParent(anchored);
  });
}
const screenplayTextMarkSchema = strictObject({
  from: number().int().nonnegative(),
  to: number().int().nonnegative(),
  type: _enum(["bold", "italic", "underline", "caps"])
});
const screenplayMarkSchema = union([
  screenplayTextMarkSchema,
  strictObject({
    from: number().int().nonnegative(),
    to: number().int().nonnegative(),
    type: literal("style"),
    fontFamily: string().optional(),
    fontSize: number().finite().positive().optional(),
    color: string().optional(),
    backgroundColor: string().optional()
  }),
  strictObject({
    tag: string().min(1),
    from: number().int().nonnegative(),
    to: number().int().nonnegative(),
    type: literal("tag")
  }),
  strictObject({
    element: string().min(1),
    from: number().int().nonnegative(),
    to: number().int().nonnegative(),
    type: literal("element")
  }),
  strictObject({
    noteId: string().min(1),
    from: number().int().nonnegative(),
    to: number().int().nonnegative(),
    type: literal("note")
  }),
  strictObject({
    set: string().min(1),
    from: number().int().nonnegative(),
    to: number().int().nonnegative(),
    type: literal("revision")
  })
]);
const screenplayRevisionsSchema = strictObject({
  sets: array(
    strictObject({
      id: string().min(1),
      name: string(),
      mark: string().optional(),
      color: string().optional(),
      pageColor: string().optional(),
      style: string().optional(),
      fullRevision: boolean().optional()
    })
  ),
  activeSet: string().min(1).optional(),
  revisionMode: boolean().optional(),
  revisionsShown: string().optional(),
  showPageColor: boolean().optional(),
  location: number().finite().optional()
}).superRefine((value, context) => {
  const ids = /* @__PURE__ */ new Set();
  value.sets.forEach((set, index) => {
    if (ids.has(set.id))
      context.addIssue({
        code: "custom",
        path: ["sets", index, "id"],
        message: "Revision set IDs must be unique"
      });
    ids.add(set.id);
  });
  if (value.activeSet !== void 0 && !ids.has(value.activeSet))
    context.addIssue({
      code: "custom",
      path: ["activeSet"],
      message: "Active revision set must reference a defined set"
    });
  if (value.revisionMode && value.activeSet === void 0)
    context.addIssue({
      code: "custom",
      path: ["activeSet"],
      message: "Revision mode requires an active set"
    });
});
const screenplayFontShape = {
  fontFamily: string().optional(),
  fontSize: number().finite().positive().optional(),
  color: string().optional(),
  backgroundColor: string().optional()
};
const screenplayRichTextMarkSchema = union([
  screenplayTextMarkSchema,
  strictObject({
    from: number().int().nonnegative(),
    to: number().int().nonnegative(),
    type: literal("style"),
    ...screenplayFontShape
  })
]);
const screenplayParagraphFormatSchema = strictObject({
  alignment: _enum(["left", "center", "right", "justify"]).optional(),
  firstLineIndent: number().finite().optional(),
  leftIndent: number().finite().optional(),
  rightIndent: number().finite().optional(),
  spaceBefore: number().finite().optional(),
  lineSpacing: number().finite().positive().optional(),
  leading: string().optional(),
  startsNewPage: boolean().optional()
});
const printableParagraphTypes = [
  "general",
  "general-centered",
  "shot",
  "scene-heading",
  "action",
  "character",
  "parenthetical",
  "dialogue",
  "transition"
];
const screenplayPrintRoleSchema = strictObject({
  format: screenplayParagraphFormatSchema.optional(),
  font: strictObject(screenplayFontShape).optional(),
  caps: boolean().optional(),
  bold: boolean().optional(),
  italic: boolean().optional(),
  underline: boolean().optional(),
  paginateAs: _enum(printableParagraphTypes).optional()
});
const screenplayPrintTextStyleSchema = strictObject({
  ...screenplayFontShape,
  bold: boolean().optional(),
  italic: boolean().optional(),
  underline: boolean().optional(),
  caps: boolean().optional()
});
const screenplaySceneNumberSideSchema = strictObject({
  visible: boolean().optional(),
  location: number().finite().optional()
});
const screenplayPrintProfileSchema = strictObject({
  page: strictObject({
    width: number().finite().positive().optional(),
    height: number().finite().positive().optional(),
    marginTop: number().finite().nonnegative().optional(),
    marginBottom: number().finite().nonnegative().optional(),
    headerMargin: number().finite().nonnegative().optional(),
    footerMargin: number().finite().nonnegative().optional(),
    leading: string().optional(),
    breakAtSentences: boolean().optional()
  }).optional(),
  roles: strictObject({
    general: screenplayPrintRoleSchema.optional(),
    "general-centered": screenplayPrintRoleSchema.optional(),
    shot: screenplayPrintRoleSchema.optional(),
    "scene-heading": screenplayPrintRoleSchema.optional(),
    action: screenplayPrintRoleSchema.optional(),
    character: screenplayPrintRoleSchema.optional(),
    parenthetical: screenplayPrintRoleSchema.optional(),
    dialogue: screenplayPrintRoleSchema.optional(),
    transition: screenplayPrintRoleSchema.optional()
  }).optional(),
  continueds: strictObject({
    dialogueBottom: string().optional(),
    dialogueBottomOn: boolean().optional(),
    dialogueTop: string().optional(),
    dialogueTopOn: boolean().optional(),
    characterContinueds: boolean().optional(),
    sceneBottom: string().optional(),
    sceneBottomOn: boolean().optional(),
    sceneTop: string().optional(),
    sceneTopOn: boolean().optional(),
    sceneNumbered: boolean().optional(),
    textStyle: screenplayPrintTextStyleSchema.optional()
  }).optional(),
  sceneNumbers: strictObject({
    left: screenplaySceneNumberSideSchema.optional(),
    right: screenplaySceneNumberSideSchema.optional(),
    scheme: string().optional(),
    textStyle: screenplayPrintTextStyleSchema.optional()
  }).optional(),
  pageNumbers: strictObject({
    visible: boolean().optional(),
    firstPage: boolean().optional(),
    startingPage: number().int().positive().optional(),
    suffix: string().optional()
  }).optional()
});
const screenplayRichTextParagraphSchema = strictObject({
  field: string().min(1).optional(),
  text: string(),
  marks: array(screenplayRichTextMarkSchema).optional(),
  format: screenplayParagraphFormatSchema.optional()
}).superRefine(refineMarks);
const screenplayRichTextDocumentSchema = strictObject({
  paragraphs: array(screenplayRichTextParagraphSchema)
});
const SCREENPLAY_TITLE_PAGE_STYLES = [
  "drama",
  "thriller",
  "romance",
  "sci-fi",
  "comedy"
];
const screenplayTitlePageSchema = strictObject({
  paragraphs: array(screenplayRichTextParagraphSchema),
  style: _enum(SCREENPLAY_TITLE_PAGE_STYLES).optional()
});
const screenplayNoteSchema = strictObject({
  id: string().min(1),
  body: screenplayRichTextDocumentSchema,
  production: strictObject({
    sceneId: string().min(1),
    elementId: string().min(1)
  }).optional(),
  title: string().optional(),
  category: string().optional(),
  color: string().optional(),
  author: string().optional(),
  createdAt: string().optional(),
  modifiedAt: string().optional()
});
const screenplayElementSchema = strictObject({
  id: string().min(1),
  kind: string().min(1),
  name: string(),
  description: string().optional(),
  referenceAssetIds: array(string().min(1)).optional(),
  number: string().optional(),
  linkedTo: array(string().min(1)).optional()
});
const screenplayElementCategorySchema = strictObject({
  id: string().min(1),
  name: string(),
  number: string().optional(),
  color: string().optional(),
  style: string().optional()
});
const screenplayElementBindingSchema = strictObject({
  id: string().min(1),
  catalogElementId: string().min(1)
});
const screenplayTagSchema = strictObject({
  id: string().min(1),
  elementIds: array(string().min(1)).optional()
});
const screenplaySourcePointSchema = strictObject({
  paragraph: string().min(1).nullable(),
  offset: number().int().nonnegative()
}).superRefine((point, context) => {
  if (point.paragraph === null && point.offset !== 0)
    context.addIssue({
      code: "custom",
      path: ["offset"],
      message: "Document end must have offset zero"
    });
});
const sourceMicrosecondsSchema = number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const screenplayShotSchema = strictObject({
  id: string().min(1),
  from: screenplaySourcePointSchema,
  to: screenplaySourcePointSchema,
  description: string(),
  number: string().optional(),
  referenceAssetIds: array(string().min(1)).optional(),
  wording: string().optional()
});
const screenplayFootageSchema = strictObject({
  id: string().min(1),
  from: screenplaySourcePointSchema,
  to: screenplaySourcePointSchema,
  assetId: string().min(1),
  shotId: string().min(1).optional(),
  sourceIn: sourceMicrosecondsSchema.optional(),
  sourceOut: sourceMicrosecondsSchema.optional(),
  wording: string().optional()
}).superRefine((footage, context) => {
  if (footage.sourceIn === void 0 !== (footage.sourceOut === void 0))
    context.addIssue({
      code: "custom",
      path: [footage.sourceIn === void 0 ? "sourceIn" : "sourceOut"],
      message: "Footage source bounds must be supplied together"
    });
  else if (footage.sourceIn !== void 0 && footage.sourceOut !== void 0 && footage.sourceIn >= footage.sourceOut)
    context.addIssue({
      code: "custom",
      path: ["sourceOut"],
      message: "Footage source bounds must be a nonempty half-open range"
    });
});
function parseOmittedParagraphs(values, payload) {
  const paragraphs = [];
  values.forEach((value, index) => {
    const parsed = screenplayParagraphSchema.safeParse(value);
    if (parsed.success) paragraphs.push(parsed.data);
    else
      for (const issue of parsed.error.issues)
        payload.issues.push({
          ...issue,
          input: value,
          path: [index, ...issue.path]
        });
  });
  return paragraphs;
}
const omittedParagraphsSchema = codec(
  array(unknown()),
  array(custom()),
  { decode: parseOmittedParagraphs, encode: parseOmittedParagraphs }
);
const screenplayParagraphSchema = strictObject({
  field: string().min(1).optional(),
  dualDialogue: boolean().optional(),
  format: screenplayParagraphFormatSchema.optional(),
  id: string().min(1),
  level: union([literal(1), literal(2)]).optional(),
  marks: array(screenplayMarkSchema).optional(),
  noteIds: array(string().min(1)).optional(),
  requirements: array(string().min(1)).optional(),
  omitted: omittedParagraphsSchema.optional(),
  sceneNumber: string().optional(),
  sceneTitle: string().optional(),
  synopsis: string().optional(),
  text: string(),
  type: _enum([
    "general",
    "general-centered",
    "section",
    "shot",
    "scene-heading",
    "action",
    "character",
    "parenthetical",
    "dialogue",
    "transition"
  ])
}).superRefine((paragraph, context) => {
  if (paragraph.requirements !== void 0) {
    if (paragraph.type !== "scene-heading")
      context.addIssue({
        code: "custom",
        path: ["requirements"],
        message: "Only a scene heading has scene requirements"
      });
    if (new Set(paragraph.requirements).size !== paragraph.requirements.length)
      context.addIssue({
        code: "custom",
        path: ["requirements"],
        message: "Scene requirement IDs must be unique"
      });
  }
  if (paragraph.omitted !== void 0 && paragraph.type !== "scene-heading")
    context.addIssue({
      code: "custom",
      path: ["omitted"],
      message: "Only a scene heading can retain omitted source"
    });
  if (paragraph.dualDialogue !== void 0 && paragraph.type !== "character")
    context.addIssue({
      code: "custom",
      path: ["dualDialogue"],
      message: "Only a character cue has a dual dialogue flag"
    });
  for (const field of ["sceneNumber", "sceneTitle"])
    if (paragraph[field] !== void 0 && paragraph.type !== "scene-heading")
      context.addIssue({
        code: "custom",
        path: [field],
        message: `Only a scene heading has an authored ${field === "sceneNumber" ? "scene number" : "scene title"}`
      });
  if (paragraph.synopsis !== void 0 && paragraph.type !== "scene-heading" && paragraph.type !== "section")
    context.addIssue({
      code: "custom",
      path: ["synopsis"],
      message: "Only a scene heading or section has a synopsis; paragraph notes belong in the notes registry"
    });
  if (paragraph.level !== void 0 && paragraph.type !== "section")
    context.addIssue({
      code: "custom",
      path: ["level"],
      message: "Only a section has an outline level"
    });
  const noteIds = /* @__PURE__ */ new Set();
  for (const [index, id] of (paragraph.noteIds ?? []).entries()) {
    if (noteIds.has(id))
      context.addIssue({
        code: "custom",
        path: ["noteIds", index],
        message: "Paragraph note references must be unique"
      });
    noteIds.add(id);
  }
  refineMarks(paragraph, context);
});
function markIdentity(mark) {
  if (mark.type === "tag") return mark.tag;
  if (mark.type === "revision") return mark.set;
  if (mark.type === "element") return mark.element;
  if (mark.type === "note") return mark.noteId;
  if (mark.type === "style")
    return JSON.stringify([
      mark.fontFamily,
      mark.fontSize,
      mark.color,
      mark.backgroundColor
    ]);
  return "";
}
function compareScreenplayMarks(left, right) {
  return left.from - right.from || left.to - right.to || compareStrings(left.type, right.type) || compareStrings(markIdentity(left), markIdentity(right));
}
function compareStrings(left, right) {
  return left < right ? -1 : left === right ? 0 : 1;
}
function splitsSurrogatePair(text, offset) {
  const before = text.charCodeAt(offset - 1);
  const after = text.charCodeAt(offset);
  return before >= 55296 && before <= 56319 && after >= 56320 && after <= 57343;
}
function refineMarks(paragraph, context) {
  const previousEnd = /* @__PURE__ */ new Map();
  let previousStyle;
  let previousRevision;
  for (const [index, mark] of (paragraph.marks ?? []).entries()) {
    const path = ["marks", index];
    if (mark.from >= mark.to || mark.to > paragraph.text.length)
      context.addIssue({
        code: "custom",
        path,
        message: "Mark range must be nonempty and within the paragraph text"
      });
    if (splitsSurrogatePair(paragraph.text, mark.from) || splitsSurrogatePair(paragraph.text, mark.to))
      context.addIssue({
        code: "custom",
        path,
        message: "Mark range must not split a UTF-16 surrogate pair"
      });
    const previous = paragraph.marks?.[index - 1];
    if (previous && compareScreenplayMarks(previous, mark) > 0)
      context.addIssue({
        code: "custom",
        path,
        message: "Marks must be sorted by from, then to, then type, then reference or style"
      });
    const key = `${mark.type}:${markIdentity(mark)}`;
    const end = previousEnd.get(key);
    if (end !== void 0 && mark.from <= end)
      context.addIssue({
        code: "custom",
        path,
        message: "Marks of the same type and reference or style must not overlap or be adjacent"
      });
    if (mark.type === "style") {
      if (previousStyle && mark.from < previousStyle.to)
        context.addIssue({
          code: "custom",
          path,
          message: "Rich text style bags must not overlap"
        });
      previousStyle = mark;
    }
    if (mark.type === "revision") {
      if (previousRevision && mark.from < previousRevision.to)
        context.addIssue({
          code: "custom",
          path,
          message: "A source character cannot belong to overlapping revision sets"
        });
      previousRevision = mark;
    }
    previousEnd.set(key, mark.to);
  }
}
const screenplayVocabularySchema = strictObject({
  characters: array(string()).optional(),
  extensions: array(string()).optional(),
  sceneIntros: array(string()).optional(),
  sceneIntroSeparator: string().optional(),
  locations: array(string()).optional(),
  timesOfDay: array(string()).optional(),
  timeOfDaySeparator: string().optional(),
  transitions: array(string()).optional()
});
const screenplayMacroSchema = strictObject({
  name: string(),
  text: string(),
  shortcut: string().optional(),
  element: string().nullable().optional(),
  transition: string().nullable().optional(),
  alias: strictObject({
    text: string(),
    activeIn: array(string()).optional(),
    confirm: boolean().optional(),
    matchCase: boolean().optional(),
    smartReplace: boolean().optional(),
    wordOnly: boolean().optional()
  }).optional()
});
const canvasPlacement = {
  id: string().min(1),
  anchor: strictObject({ paragraphId: string().min(1) }),
  x: number().finite().optional(),
  side: _enum(["left", "right"]).optional(),
  y: number().finite().optional(),
  width: number().finite().positive(),
  height: number().finite().positive()
};
const screenplayCanvasSchema = strictObject({
  items: preprocess(
    // Older development projects may still contain retired canvas arrows.
    (value) => Array.isArray(value) ? value.filter((item) => item?.type !== "arrow") : value,
    array(
      discriminatedUnion("type", [
        strictObject({
          ...canvasPlacement,
          type: literal("html"),
          source: string()
        }),
        strictObject({
          ...canvasPlacement,
          type: literal("asset"),
          assetId: string().min(1)
        }),
        strictObject({
          ...canvasPlacement,
          type: literal("note"),
          text: string(),
          color: _enum(["yellow", "pink", "blue", "green", "gray"]).optional()
        }),
        strictObject({
          ...canvasPlacement,
          type: literal("shape"),
          shape: _enum(["rectangle", "ellipse"]),
          label: string().optional(),
          color: string().optional()
        })
      ])
    )
  )
}).superRefine(({ items }, context) => {
  const ids = /* @__PURE__ */ new Set();
  items.forEach((item, index) => {
    if (item.x === void 0 === (item.side === void 0))
      context.addIssue({
        code: "custom",
        path: ["items", index, "x"],
        message: "Canvas placement requires exactly one of x or side"
      });
    if (ids.has(item.id))
      context.addIssue({
        code: "custom",
        path: ["items", index, "id"],
        message: "Canvas item IDs must be unique within the document"
      });
    ids.add(item.id);
  });
});
const screenplayDocumentSchema = strictObject({
  writingMode: _enum(["prose", "script"]).optional(),
  pageLocks: array(
    strictObject({
      id: string().min(1),
      label: string().min(1),
      level: number().int().nonnegative(),
      points: array(
        strictObject({
          paragraph: string().min(1).nullable(),
          offset: number().int().nonnegative(),
          column: _enum(["left", "right"]).optional()
        })
      ).min(1),
      deleted: boolean().optional()
    })
  ).optional(),
  deletions: array(
    strictObject({
      set: string().min(1),
      paragraph: string().min(1),
      offset: number().int().nonnegative()
    })
  ).optional(),
  elementCategories: array(screenplayElementCategorySchema).optional(),
  elementBindings: array(screenplayElementBindingSchema).optional(),
  elements: array(screenplayElementSchema).optional(),
  footage: array(screenplayFootageSchema).optional(),
  shots: array(screenplayShotSchema).optional(),
  canvas: screenplayCanvasSchema.optional(),
  notes: array(screenplayNoteSchema).optional(),
  paragraphs: array(screenplayParagraphSchema),
  printProfile: screenplayPrintProfileSchema.optional(),
  revisions: screenplayRevisionsSchema.optional(),
  titlePage: screenplayTitlePageSchema.optional(),
  tags: array(screenplayTagSchema).optional(),
  vocabulary: screenplayVocabularySchema.optional(),
  macros: array(screenplayMacroSchema).optional(),
  targetPages: number().finite().positive().optional()
}).overwrite((document) => {
  if (document.canvas?.items.length === 0) delete document.canvas;
  return document;
}).superRefine((document, context) => {
  const ids = /* @__PURE__ */ new Set();
  for (const [index, element] of (document.elements ?? []).entries()) {
    if (ids.has(element.id))
      context.addIssue({
        code: "custom",
        path: ["elements", index, "id"],
        message: "Element IDs must be unique within the document"
      });
    ids.add(element.id);
  }
  const categoryIds = /* @__PURE__ */ new Set();
  for (const [index, category] of (document.elementCategories ?? []).entries()) {
    if (categoryIds.has(category.id))
      context.addIssue({
        code: "custom",
        path: ["elementCategories", index, "id"],
        message: "Category IDs must be unique within the document"
      });
    categoryIds.add(category.id);
  }
  for (const [index, binding] of (document.elementBindings ?? []).entries()) {
    if (ids.has(binding.id))
      context.addIssue({
        code: "custom",
        path: ["elementBindings", index, "id"],
        message: "Binding IDs must be unique and distinct from private document element IDs"
      });
    ids.add(binding.id);
  }
  for (const [index, element] of (document.elements ?? []).entries())
    for (const [linkIndex, id] of (element.linkedTo ?? []).entries())
      if (!ids.has(id))
        context.addIssue({
          code: "custom",
          path: ["elements", index, "linkedTo", linkIndex],
          message: "Element links must reference a document element or binding"
        });
  const noteIds = /* @__PURE__ */ new Set();
  const tagIds = /* @__PURE__ */ new Set();
  for (const [index, tag] of (document.tags ?? []).entries()) {
    if (tagIds.has(tag.id))
      context.addIssue({
        code: "custom",
        path: ["tags", index, "id"],
        message: "Tag occurrence IDs must be unique within the document"
      });
    tagIds.add(tag.id);
    for (const [memberIndex, id] of (tag.elementIds ?? []).entries())
      if (!ids.has(id))
        context.addIssue({
          code: "custom",
          path: ["tags", index, "elementIds", memberIndex],
          message: "Tag memberships must reference a document element"
        });
  }
  for (const [index, note] of (document.notes ?? []).entries()) {
    if (noteIds.has(note.id))
      context.addIssue({
        code: "custom",
        path: ["notes", index, "id"],
        message: "Note IDs must be unique within the document"
      });
    noteIds.add(note.id);
  }
  const paragraphIds = /* @__PURE__ */ new Set();
  const paragraphs = /* @__PURE__ */ new Map();
  const paragraphOrder = /* @__PURE__ */ new Map();
  const sets = new Set(document.revisions?.sets.map((set) => set.id));
  const visit = (paragraph, path) => {
    if (paragraphIds.has(paragraph.id))
      context.addIssue({
        code: "custom",
        path: [...path, "id"],
        message: "Paragraph IDs must be unique within the document, including omitted source"
      });
    paragraphIds.add(paragraph.id);
    paragraphOrder.set(paragraph.id, paragraphOrder.size);
    paragraphs.set(paragraph.id, paragraph);
    for (const [index, id] of (paragraph.requirements ?? []).entries())
      if (!ids.has(id))
        context.addIssue({
          code: "custom",
          path: [...path, "requirements", index],
          message: "Scene requirements must reference a document element"
        });
    for (const [index, id] of (paragraph.noteIds ?? []).entries())
      if (!noteIds.has(id))
        context.addIssue({
          code: "custom",
          path: [...path, "noteIds", index],
          message: "Paragraph note references must reference a document note"
        });
    for (const [index, mark] of (paragraph.marks ?? []).entries()) {
      if (mark.type === "tag" && !tagIds.has(mark.tag))
        context.addIssue({
          code: "custom",
          path: [...path, "marks", index, "tag"],
          message: "Tag mark must reference a document tagging occurrence"
        });
      if (mark.type === "element" && !ids.has(mark.element))
        context.addIssue({
          code: "custom",
          path: [...path, "marks", index, "element"],
          message: "Element mark must reference a document element"
        });
      if (mark.type === "note" && !noteIds.has(mark.noteId))
        context.addIssue({
          code: "custom",
          path: [...path, "marks", index, "noteId"],
          message: "Note mark must reference a document note"
        });
      if (mark.type === "revision" && !sets.has(mark.set))
        context.addIssue({
          code: "custom",
          path: [...path, "marks", index, "set"],
          message: "Revision mark must reference a defined revision set"
        });
    }
    paragraph.omitted?.forEach(
      (child, index) => visit(child, [...path, "omitted", index])
    );
  };
  document.paragraphs.forEach(
    (paragraph, index) => visit(paragraph, ["paragraphs", index])
  );
  const refineSourceRange = (range, path, label) => {
    const order = (point, field) => {
      const pointPath = [...path, field];
      if (point.paragraph === null) return paragraphOrder.size;
      const paragraph = paragraphs.get(point.paragraph);
      if (!paragraph) {
        context.addIssue({
          code: "custom",
          path: [...pointPath, "paragraph"],
          message: `${label} point must reference a source paragraph`
        });
        return void 0;
      }
      if (point.offset > paragraph.text.length || splitsSurrogatePair(paragraph.text, point.offset))
        context.addIssue({
          code: "custom",
          path: [...pointPath, "offset"],
          message: `${label} point must lie on a source UTF-16 boundary`
        });
      return paragraphOrder.get(point.paragraph);
    };
    const from = order(range.from, "from");
    const to = order(range.to, "to");
    if (from !== void 0 && to !== void 0 && (from > to || from === to && range.from.offset > range.to.offset))
      context.addIssue({
        code: "custom",
        path: [...path, "to"],
        message: `${label} range must follow complete source order`
      });
  };
  const shotIds = /* @__PURE__ */ new Set();
  document.shots?.forEach((shot, index) => {
    if (shotIds.has(shot.id))
      context.addIssue({
        code: "custom",
        path: ["shots", index, "id"],
        message: "Shot IDs must be unique within the document"
      });
    shotIds.add(shot.id);
    refineSourceRange(shot, ["shots", index], "Shot");
  });
  const footageIds = /* @__PURE__ */ new Set();
  document.footage?.forEach((footage, index) => {
    if (footageIds.has(footage.id))
      context.addIssue({
        code: "custom",
        path: ["footage", index, "id"],
        message: "Footage link IDs must be unique within the document"
      });
    footageIds.add(footage.id);
    if (footage.shotId !== void 0 && !shotIds.has(footage.shotId))
      context.addIssue({
        code: "custom",
        path: ["footage", index, "shotId"],
        message: "Footage shot must reference a planned shot in the document"
      });
    refineSourceRange(footage, ["footage", index], "Footage");
  });
  document.deletions?.forEach((deletion, index) => {
    if (!sets.has(deletion.set))
      context.addIssue({
        code: "custom",
        path: ["deletions", index, "set"],
        message: "Deletion must reference a defined revision set"
      });
    const paragraph = paragraphs.get(deletion.paragraph);
    if (!paragraph)
      context.addIssue({
        code: "custom",
        path: ["deletions", index, "paragraph"],
        message: "Deletion point must reference a source paragraph"
      });
    else if (deletion.offset > paragraph.text.length || splitsSurrogatePair(paragraph.text, deletion.offset))
      context.addIssue({
        code: "custom",
        path: ["deletions", index, "offset"],
        message: "Deletion point must lie on a UTF-16 boundary in its source paragraph"
      });
  });
  const pageIds = /* @__PURE__ */ new Set();
  document.pageLocks?.forEach((page, index) => {
    if (pageIds.has(page.id))
      context.addIssue({
        code: "custom",
        path: ["pageLocks", index, "id"],
        message: "Issued page IDs must be unique"
      });
    pageIds.add(page.id);
    const columns = /* @__PURE__ */ new Set();
    page.points.forEach((point, at) => {
      if (point.column && columns.has(point.column))
        context.addIssue({
          code: "custom",
          path: ["pageLocks", index, "points", at, "column"],
          message: "Each column has one issued frontier"
        });
      if (point.column) columns.add(point.column);
      const paragraph = point.paragraph === null ? void 0 : paragraphs.get(point.paragraph);
      if (point.paragraph !== null && !paragraph)
        context.addIssue({
          code: "custom",
          path: ["pageLocks", index, "points", at, "paragraph"],
          message: "Issued frontier must reference a source paragraph"
        });
      else if (point.paragraph === null ? point.offset !== 0 : paragraph && (point.offset > paragraph.text.length || splitsSurrogatePair(paragraph.text, point.offset)))
        context.addIssue({
          code: "custom",
          path: ["pageLocks", index, "points", at, "offset"],
          message: "Issued frontier must lie on a source UTF-16 boundary; document end has offset zero"
        });
    });
  });
});
var _listCacheClear;
var hasRequired_listCacheClear;
function require_listCacheClear() {
  if (hasRequired_listCacheClear) return _listCacheClear;
  hasRequired_listCacheClear = 1;
  function listCacheClear() {
    this.__data__ = [];
    this.size = 0;
  }
  _listCacheClear = listCacheClear;
  return _listCacheClear;
}
var eq_1;
var hasRequiredEq;
function requireEq() {
  if (hasRequiredEq) return eq_1;
  hasRequiredEq = 1;
  function eq(value, other) {
    return value === other || value !== value && other !== other;
  }
  eq_1 = eq;
  return eq_1;
}
var _assocIndexOf;
var hasRequired_assocIndexOf;
function require_assocIndexOf() {
  if (hasRequired_assocIndexOf) return _assocIndexOf;
  hasRequired_assocIndexOf = 1;
  var eq = requireEq();
  function assocIndexOf(array2, key) {
    var length = array2.length;
    while (length--) {
      if (eq(array2[length][0], key)) {
        return length;
      }
    }
    return -1;
  }
  _assocIndexOf = assocIndexOf;
  return _assocIndexOf;
}
var _listCacheDelete;
var hasRequired_listCacheDelete;
function require_listCacheDelete() {
  if (hasRequired_listCacheDelete) return _listCacheDelete;
  hasRequired_listCacheDelete = 1;
  var assocIndexOf = require_assocIndexOf();
  var arrayProto = Array.prototype;
  var splice = arrayProto.splice;
  function listCacheDelete(key) {
    var data = this.__data__, index = assocIndexOf(data, key);
    if (index < 0) {
      return false;
    }
    var lastIndex = data.length - 1;
    if (index == lastIndex) {
      data.pop();
    } else {
      splice.call(data, index, 1);
    }
    --this.size;
    return true;
  }
  _listCacheDelete = listCacheDelete;
  return _listCacheDelete;
}
var _listCacheGet;
var hasRequired_listCacheGet;
function require_listCacheGet() {
  if (hasRequired_listCacheGet) return _listCacheGet;
  hasRequired_listCacheGet = 1;
  var assocIndexOf = require_assocIndexOf();
  function listCacheGet(key) {
    var data = this.__data__, index = assocIndexOf(data, key);
    return index < 0 ? void 0 : data[index][1];
  }
  _listCacheGet = listCacheGet;
  return _listCacheGet;
}
var _listCacheHas;
var hasRequired_listCacheHas;
function require_listCacheHas() {
  if (hasRequired_listCacheHas) return _listCacheHas;
  hasRequired_listCacheHas = 1;
  var assocIndexOf = require_assocIndexOf();
  function listCacheHas(key) {
    return assocIndexOf(this.__data__, key) > -1;
  }
  _listCacheHas = listCacheHas;
  return _listCacheHas;
}
var _listCacheSet;
var hasRequired_listCacheSet;
function require_listCacheSet() {
  if (hasRequired_listCacheSet) return _listCacheSet;
  hasRequired_listCacheSet = 1;
  var assocIndexOf = require_assocIndexOf();
  function listCacheSet(key, value) {
    var data = this.__data__, index = assocIndexOf(data, key);
    if (index < 0) {
      ++this.size;
      data.push([key, value]);
    } else {
      data[index][1] = value;
    }
    return this;
  }
  _listCacheSet = listCacheSet;
  return _listCacheSet;
}
var _ListCache;
var hasRequired_ListCache;
function require_ListCache() {
  if (hasRequired_ListCache) return _ListCache;
  hasRequired_ListCache = 1;
  var listCacheClear = require_listCacheClear(), listCacheDelete = require_listCacheDelete(), listCacheGet = require_listCacheGet(), listCacheHas = require_listCacheHas(), listCacheSet = require_listCacheSet();
  function ListCache(entries) {
    var index = -1, length = entries == null ? 0 : entries.length;
    this.clear();
    while (++index < length) {
      var entry = entries[index];
      this.set(entry[0], entry[1]);
    }
  }
  ListCache.prototype.clear = listCacheClear;
  ListCache.prototype["delete"] = listCacheDelete;
  ListCache.prototype.get = listCacheGet;
  ListCache.prototype.has = listCacheHas;
  ListCache.prototype.set = listCacheSet;
  _ListCache = ListCache;
  return _ListCache;
}
var _stackClear;
var hasRequired_stackClear;
function require_stackClear() {
  if (hasRequired_stackClear) return _stackClear;
  hasRequired_stackClear = 1;
  var ListCache = require_ListCache();
  function stackClear() {
    this.__data__ = new ListCache();
    this.size = 0;
  }
  _stackClear = stackClear;
  return _stackClear;
}
var _stackDelete;
var hasRequired_stackDelete;
function require_stackDelete() {
  if (hasRequired_stackDelete) return _stackDelete;
  hasRequired_stackDelete = 1;
  function stackDelete(key) {
    var data = this.__data__, result = data["delete"](key);
    this.size = data.size;
    return result;
  }
  _stackDelete = stackDelete;
  return _stackDelete;
}
var _stackGet;
var hasRequired_stackGet;
function require_stackGet() {
  if (hasRequired_stackGet) return _stackGet;
  hasRequired_stackGet = 1;
  function stackGet(key) {
    return this.__data__.get(key);
  }
  _stackGet = stackGet;
  return _stackGet;
}
var _stackHas;
var hasRequired_stackHas;
function require_stackHas() {
  if (hasRequired_stackHas) return _stackHas;
  hasRequired_stackHas = 1;
  function stackHas(key) {
    return this.__data__.has(key);
  }
  _stackHas = stackHas;
  return _stackHas;
}
var _freeGlobal;
var hasRequired_freeGlobal;
function require_freeGlobal() {
  if (hasRequired_freeGlobal) return _freeGlobal;
  hasRequired_freeGlobal = 1;
  var freeGlobal = typeof commonjsGlobal == "object" && commonjsGlobal && commonjsGlobal.Object === Object && commonjsGlobal;
  _freeGlobal = freeGlobal;
  return _freeGlobal;
}
var _root;
var hasRequired_root;
function require_root() {
  if (hasRequired_root) return _root;
  hasRequired_root = 1;
  var freeGlobal = require_freeGlobal();
  var freeSelf = typeof self == "object" && self && self.Object === Object && self;
  var root = freeGlobal || freeSelf || Function("return this")();
  _root = root;
  return _root;
}
var _Symbol;
var hasRequired_Symbol;
function require_Symbol() {
  if (hasRequired_Symbol) return _Symbol;
  hasRequired_Symbol = 1;
  var root = require_root();
  var Symbol = root.Symbol;
  _Symbol = Symbol;
  return _Symbol;
}
var _getRawTag;
var hasRequired_getRawTag;
function require_getRawTag() {
  if (hasRequired_getRawTag) return _getRawTag;
  hasRequired_getRawTag = 1;
  var Symbol = require_Symbol();
  var objectProto = Object.prototype;
  var hasOwnProperty = objectProto.hasOwnProperty;
  var nativeObjectToString = objectProto.toString;
  var symToStringTag = Symbol ? Symbol.toStringTag : void 0;
  function getRawTag(value) {
    var isOwn = hasOwnProperty.call(value, symToStringTag), tag = value[symToStringTag];
    try {
      value[symToStringTag] = void 0;
      var unmasked = true;
    } catch (e) {
    }
    var result = nativeObjectToString.call(value);
    if (unmasked) {
      if (isOwn) {
        value[symToStringTag] = tag;
      } else {
        delete value[symToStringTag];
      }
    }
    return result;
  }
  _getRawTag = getRawTag;
  return _getRawTag;
}
var _objectToString;
var hasRequired_objectToString;
function require_objectToString() {
  if (hasRequired_objectToString) return _objectToString;
  hasRequired_objectToString = 1;
  var objectProto = Object.prototype;
  var nativeObjectToString = objectProto.toString;
  function objectToString(value) {
    return nativeObjectToString.call(value);
  }
  _objectToString = objectToString;
  return _objectToString;
}
var _baseGetTag;
var hasRequired_baseGetTag;
function require_baseGetTag() {
  if (hasRequired_baseGetTag) return _baseGetTag;
  hasRequired_baseGetTag = 1;
  var Symbol = require_Symbol(), getRawTag = require_getRawTag(), objectToString = require_objectToString();
  var nullTag = "[object Null]", undefinedTag = "[object Undefined]";
  var symToStringTag = Symbol ? Symbol.toStringTag : void 0;
  function baseGetTag(value) {
    if (value == null) {
      return value === void 0 ? undefinedTag : nullTag;
    }
    return symToStringTag && symToStringTag in Object(value) ? getRawTag(value) : objectToString(value);
  }
  _baseGetTag = baseGetTag;
  return _baseGetTag;
}
var isObject_1;
var hasRequiredIsObject;
function requireIsObject() {
  if (hasRequiredIsObject) return isObject_1;
  hasRequiredIsObject = 1;
  function isObject(value) {
    var type = typeof value;
    return value != null && (type == "object" || type == "function");
  }
  isObject_1 = isObject;
  return isObject_1;
}
var isFunction_1;
var hasRequiredIsFunction;
function requireIsFunction() {
  if (hasRequiredIsFunction) return isFunction_1;
  hasRequiredIsFunction = 1;
  var baseGetTag = require_baseGetTag(), isObject = requireIsObject();
  var asyncTag = "[object AsyncFunction]", funcTag = "[object Function]", genTag = "[object GeneratorFunction]", proxyTag = "[object Proxy]";
  function isFunction(value) {
    if (!isObject(value)) {
      return false;
    }
    var tag = baseGetTag(value);
    return tag == funcTag || tag == genTag || tag == asyncTag || tag == proxyTag;
  }
  isFunction_1 = isFunction;
  return isFunction_1;
}
var _coreJsData;
var hasRequired_coreJsData;
function require_coreJsData() {
  if (hasRequired_coreJsData) return _coreJsData;
  hasRequired_coreJsData = 1;
  var root = require_root();
  var coreJsData = root["__core-js_shared__"];
  _coreJsData = coreJsData;
  return _coreJsData;
}
var _isMasked;
var hasRequired_isMasked;
function require_isMasked() {
  if (hasRequired_isMasked) return _isMasked;
  hasRequired_isMasked = 1;
  var coreJsData = require_coreJsData();
  var maskSrcKey = (function() {
    var uid = /[^.]+$/.exec(coreJsData && coreJsData.keys && coreJsData.keys.IE_PROTO || "");
    return uid ? "Symbol(src)_1." + uid : "";
  })();
  function isMasked(func) {
    return !!maskSrcKey && maskSrcKey in func;
  }
  _isMasked = isMasked;
  return _isMasked;
}
var _toSource;
var hasRequired_toSource;
function require_toSource() {
  if (hasRequired_toSource) return _toSource;
  hasRequired_toSource = 1;
  var funcProto = Function.prototype;
  var funcToString = funcProto.toString;
  function toSource(func) {
    if (func != null) {
      try {
        return funcToString.call(func);
      } catch (e) {
      }
      try {
        return func + "";
      } catch (e) {
      }
    }
    return "";
  }
  _toSource = toSource;
  return _toSource;
}
var _baseIsNative;
var hasRequired_baseIsNative;
function require_baseIsNative() {
  if (hasRequired_baseIsNative) return _baseIsNative;
  hasRequired_baseIsNative = 1;
  var isFunction = requireIsFunction(), isMasked = require_isMasked(), isObject = requireIsObject(), toSource = require_toSource();
  var reRegExpChar = /[\\^$.*+?()[\]{}|]/g;
  var reIsHostCtor = /^\[object .+?Constructor\]$/;
  var funcProto = Function.prototype, objectProto = Object.prototype;
  var funcToString = funcProto.toString;
  var hasOwnProperty = objectProto.hasOwnProperty;
  var reIsNative = RegExp(
    "^" + funcToString.call(hasOwnProperty).replace(reRegExpChar, "\\$&").replace(/hasOwnProperty|(function).*?(?=\\\()| for .+?(?=\\\])/g, "$1.*?") + "$"
  );
  function baseIsNative(value) {
    if (!isObject(value) || isMasked(value)) {
      return false;
    }
    var pattern = isFunction(value) ? reIsNative : reIsHostCtor;
    return pattern.test(toSource(value));
  }
  _baseIsNative = baseIsNative;
  return _baseIsNative;
}
var _getValue;
var hasRequired_getValue;
function require_getValue() {
  if (hasRequired_getValue) return _getValue;
  hasRequired_getValue = 1;
  function getValue(object, key) {
    return object == null ? void 0 : object[key];
  }
  _getValue = getValue;
  return _getValue;
}
var _getNative;
var hasRequired_getNative;
function require_getNative() {
  if (hasRequired_getNative) return _getNative;
  hasRequired_getNative = 1;
  var baseIsNative = require_baseIsNative(), getValue = require_getValue();
  function getNative(object, key) {
    var value = getValue(object, key);
    return baseIsNative(value) ? value : void 0;
  }
  _getNative = getNative;
  return _getNative;
}
var _Map;
var hasRequired_Map;
function require_Map() {
  if (hasRequired_Map) return _Map;
  hasRequired_Map = 1;
  var getNative = require_getNative(), root = require_root();
  var Map2 = getNative(root, "Map");
  _Map = Map2;
  return _Map;
}
var _nativeCreate;
var hasRequired_nativeCreate;
function require_nativeCreate() {
  if (hasRequired_nativeCreate) return _nativeCreate;
  hasRequired_nativeCreate = 1;
  var getNative = require_getNative();
  var nativeCreate = getNative(Object, "create");
  _nativeCreate = nativeCreate;
  return _nativeCreate;
}
var _hashClear;
var hasRequired_hashClear;
function require_hashClear() {
  if (hasRequired_hashClear) return _hashClear;
  hasRequired_hashClear = 1;
  var nativeCreate = require_nativeCreate();
  function hashClear() {
    this.__data__ = nativeCreate ? nativeCreate(null) : {};
    this.size = 0;
  }
  _hashClear = hashClear;
  return _hashClear;
}
var _hashDelete;
var hasRequired_hashDelete;
function require_hashDelete() {
  if (hasRequired_hashDelete) return _hashDelete;
  hasRequired_hashDelete = 1;
  function hashDelete(key) {
    var result = this.has(key) && delete this.__data__[key];
    this.size -= result ? 1 : 0;
    return result;
  }
  _hashDelete = hashDelete;
  return _hashDelete;
}
var _hashGet;
var hasRequired_hashGet;
function require_hashGet() {
  if (hasRequired_hashGet) return _hashGet;
  hasRequired_hashGet = 1;
  var nativeCreate = require_nativeCreate();
  var HASH_UNDEFINED = "__lodash_hash_undefined__";
  var objectProto = Object.prototype;
  var hasOwnProperty = objectProto.hasOwnProperty;
  function hashGet(key) {
    var data = this.__data__;
    if (nativeCreate) {
      var result = data[key];
      return result === HASH_UNDEFINED ? void 0 : result;
    }
    return hasOwnProperty.call(data, key) ? data[key] : void 0;
  }
  _hashGet = hashGet;
  return _hashGet;
}
var _hashHas;
var hasRequired_hashHas;
function require_hashHas() {
  if (hasRequired_hashHas) return _hashHas;
  hasRequired_hashHas = 1;
  var nativeCreate = require_nativeCreate();
  var objectProto = Object.prototype;
  var hasOwnProperty = objectProto.hasOwnProperty;
  function hashHas(key) {
    var data = this.__data__;
    return nativeCreate ? data[key] !== void 0 : hasOwnProperty.call(data, key);
  }
  _hashHas = hashHas;
  return _hashHas;
}
var _hashSet;
var hasRequired_hashSet;
function require_hashSet() {
  if (hasRequired_hashSet) return _hashSet;
  hasRequired_hashSet = 1;
  var nativeCreate = require_nativeCreate();
  var HASH_UNDEFINED = "__lodash_hash_undefined__";
  function hashSet(key, value) {
    var data = this.__data__;
    this.size += this.has(key) ? 0 : 1;
    data[key] = nativeCreate && value === void 0 ? HASH_UNDEFINED : value;
    return this;
  }
  _hashSet = hashSet;
  return _hashSet;
}
var _Hash;
var hasRequired_Hash;
function require_Hash() {
  if (hasRequired_Hash) return _Hash;
  hasRequired_Hash = 1;
  var hashClear = require_hashClear(), hashDelete = require_hashDelete(), hashGet = require_hashGet(), hashHas = require_hashHas(), hashSet = require_hashSet();
  function Hash(entries) {
    var index = -1, length = entries == null ? 0 : entries.length;
    this.clear();
    while (++index < length) {
      var entry = entries[index];
      this.set(entry[0], entry[1]);
    }
  }
  Hash.prototype.clear = hashClear;
  Hash.prototype["delete"] = hashDelete;
  Hash.prototype.get = hashGet;
  Hash.prototype.has = hashHas;
  Hash.prototype.set = hashSet;
  _Hash = Hash;
  return _Hash;
}
var _mapCacheClear;
var hasRequired_mapCacheClear;
function require_mapCacheClear() {
  if (hasRequired_mapCacheClear) return _mapCacheClear;
  hasRequired_mapCacheClear = 1;
  var Hash = require_Hash(), ListCache = require_ListCache(), Map2 = require_Map();
  function mapCacheClear() {
    this.size = 0;
    this.__data__ = {
      "hash": new Hash(),
      "map": new (Map2 || ListCache)(),
      "string": new Hash()
    };
  }
  _mapCacheClear = mapCacheClear;
  return _mapCacheClear;
}
var _isKeyable;
var hasRequired_isKeyable;
function require_isKeyable() {
  if (hasRequired_isKeyable) return _isKeyable;
  hasRequired_isKeyable = 1;
  function isKeyable(value) {
    var type = typeof value;
    return type == "string" || type == "number" || type == "symbol" || type == "boolean" ? value !== "__proto__" : value === null;
  }
  _isKeyable = isKeyable;
  return _isKeyable;
}
var _getMapData;
var hasRequired_getMapData;
function require_getMapData() {
  if (hasRequired_getMapData) return _getMapData;
  hasRequired_getMapData = 1;
  var isKeyable = require_isKeyable();
  function getMapData(map, key) {
    var data = map.__data__;
    return isKeyable(key) ? data[typeof key == "string" ? "string" : "hash"] : data.map;
  }
  _getMapData = getMapData;
  return _getMapData;
}
var _mapCacheDelete;
var hasRequired_mapCacheDelete;
function require_mapCacheDelete() {
  if (hasRequired_mapCacheDelete) return _mapCacheDelete;
  hasRequired_mapCacheDelete = 1;
  var getMapData = require_getMapData();
  function mapCacheDelete(key) {
    var result = getMapData(this, key)["delete"](key);
    this.size -= result ? 1 : 0;
    return result;
  }
  _mapCacheDelete = mapCacheDelete;
  return _mapCacheDelete;
}
var _mapCacheGet;
var hasRequired_mapCacheGet;
function require_mapCacheGet() {
  if (hasRequired_mapCacheGet) return _mapCacheGet;
  hasRequired_mapCacheGet = 1;
  var getMapData = require_getMapData();
  function mapCacheGet(key) {
    return getMapData(this, key).get(key);
  }
  _mapCacheGet = mapCacheGet;
  return _mapCacheGet;
}
var _mapCacheHas;
var hasRequired_mapCacheHas;
function require_mapCacheHas() {
  if (hasRequired_mapCacheHas) return _mapCacheHas;
  hasRequired_mapCacheHas = 1;
  var getMapData = require_getMapData();
  function mapCacheHas(key) {
    return getMapData(this, key).has(key);
  }
  _mapCacheHas = mapCacheHas;
  return _mapCacheHas;
}
var _mapCacheSet;
var hasRequired_mapCacheSet;
function require_mapCacheSet() {
  if (hasRequired_mapCacheSet) return _mapCacheSet;
  hasRequired_mapCacheSet = 1;
  var getMapData = require_getMapData();
  function mapCacheSet(key, value) {
    var data = getMapData(this, key), size = data.size;
    data.set(key, value);
    this.size += data.size == size ? 0 : 1;
    return this;
  }
  _mapCacheSet = mapCacheSet;
  return _mapCacheSet;
}
var _MapCache;
var hasRequired_MapCache;
function require_MapCache() {
  if (hasRequired_MapCache) return _MapCache;
  hasRequired_MapCache = 1;
  var mapCacheClear = require_mapCacheClear(), mapCacheDelete = require_mapCacheDelete(), mapCacheGet = require_mapCacheGet(), mapCacheHas = require_mapCacheHas(), mapCacheSet = require_mapCacheSet();
  function MapCache(entries) {
    var index = -1, length = entries == null ? 0 : entries.length;
    this.clear();
    while (++index < length) {
      var entry = entries[index];
      this.set(entry[0], entry[1]);
    }
  }
  MapCache.prototype.clear = mapCacheClear;
  MapCache.prototype["delete"] = mapCacheDelete;
  MapCache.prototype.get = mapCacheGet;
  MapCache.prototype.has = mapCacheHas;
  MapCache.prototype.set = mapCacheSet;
  _MapCache = MapCache;
  return _MapCache;
}
var _stackSet;
var hasRequired_stackSet;
function require_stackSet() {
  if (hasRequired_stackSet) return _stackSet;
  hasRequired_stackSet = 1;
  var ListCache = require_ListCache(), Map2 = require_Map(), MapCache = require_MapCache();
  var LARGE_ARRAY_SIZE = 200;
  function stackSet(key, value) {
    var data = this.__data__;
    if (data instanceof ListCache) {
      var pairs = data.__data__;
      if (!Map2 || pairs.length < LARGE_ARRAY_SIZE - 1) {
        pairs.push([key, value]);
        this.size = ++data.size;
        return this;
      }
      data = this.__data__ = new MapCache(pairs);
    }
    data.set(key, value);
    this.size = data.size;
    return this;
  }
  _stackSet = stackSet;
  return _stackSet;
}
var _Stack;
var hasRequired_Stack;
function require_Stack() {
  if (hasRequired_Stack) return _Stack;
  hasRequired_Stack = 1;
  var ListCache = require_ListCache(), stackClear = require_stackClear(), stackDelete = require_stackDelete(), stackGet = require_stackGet(), stackHas = require_stackHas(), stackSet = require_stackSet();
  function Stack(entries) {
    var data = this.__data__ = new ListCache(entries);
    this.size = data.size;
  }
  Stack.prototype.clear = stackClear;
  Stack.prototype["delete"] = stackDelete;
  Stack.prototype.get = stackGet;
  Stack.prototype.has = stackHas;
  Stack.prototype.set = stackSet;
  _Stack = Stack;
  return _Stack;
}
var _setCacheAdd;
var hasRequired_setCacheAdd;
function require_setCacheAdd() {
  if (hasRequired_setCacheAdd) return _setCacheAdd;
  hasRequired_setCacheAdd = 1;
  var HASH_UNDEFINED = "__lodash_hash_undefined__";
  function setCacheAdd(value) {
    this.__data__.set(value, HASH_UNDEFINED);
    return this;
  }
  _setCacheAdd = setCacheAdd;
  return _setCacheAdd;
}
var _setCacheHas;
var hasRequired_setCacheHas;
function require_setCacheHas() {
  if (hasRequired_setCacheHas) return _setCacheHas;
  hasRequired_setCacheHas = 1;
  function setCacheHas(value) {
    return this.__data__.has(value);
  }
  _setCacheHas = setCacheHas;
  return _setCacheHas;
}
var _SetCache;
var hasRequired_SetCache;
function require_SetCache() {
  if (hasRequired_SetCache) return _SetCache;
  hasRequired_SetCache = 1;
  var MapCache = require_MapCache(), setCacheAdd = require_setCacheAdd(), setCacheHas = require_setCacheHas();
  function SetCache(values) {
    var index = -1, length = values == null ? 0 : values.length;
    this.__data__ = new MapCache();
    while (++index < length) {
      this.add(values[index]);
    }
  }
  SetCache.prototype.add = SetCache.prototype.push = setCacheAdd;
  SetCache.prototype.has = setCacheHas;
  _SetCache = SetCache;
  return _SetCache;
}
var _arraySome;
var hasRequired_arraySome;
function require_arraySome() {
  if (hasRequired_arraySome) return _arraySome;
  hasRequired_arraySome = 1;
  function arraySome(array2, predicate) {
    var index = -1, length = array2 == null ? 0 : array2.length;
    while (++index < length) {
      if (predicate(array2[index], index, array2)) {
        return true;
      }
    }
    return false;
  }
  _arraySome = arraySome;
  return _arraySome;
}
var _cacheHas;
var hasRequired_cacheHas;
function require_cacheHas() {
  if (hasRequired_cacheHas) return _cacheHas;
  hasRequired_cacheHas = 1;
  function cacheHas(cache, key) {
    return cache.has(key);
  }
  _cacheHas = cacheHas;
  return _cacheHas;
}
var _equalArrays;
var hasRequired_equalArrays;
function require_equalArrays() {
  if (hasRequired_equalArrays) return _equalArrays;
  hasRequired_equalArrays = 1;
  var SetCache = require_SetCache(), arraySome = require_arraySome(), cacheHas = require_cacheHas();
  var COMPARE_PARTIAL_FLAG = 1, COMPARE_UNORDERED_FLAG = 2;
  function equalArrays(array2, other, bitmask, customizer, equalFunc, stack) {
    var isPartial = bitmask & COMPARE_PARTIAL_FLAG, arrLength = array2.length, othLength = other.length;
    if (arrLength != othLength && !(isPartial && othLength > arrLength)) {
      return false;
    }
    var arrStacked = stack.get(array2);
    var othStacked = stack.get(other);
    if (arrStacked && othStacked) {
      return arrStacked == other && othStacked == array2;
    }
    var index = -1, result = true, seen = bitmask & COMPARE_UNORDERED_FLAG ? new SetCache() : void 0;
    stack.set(array2, other);
    stack.set(other, array2);
    while (++index < arrLength) {
      var arrValue = array2[index], othValue = other[index];
      if (customizer) {
        var compared = isPartial ? customizer(othValue, arrValue, index, other, array2, stack) : customizer(arrValue, othValue, index, array2, other, stack);
      }
      if (compared !== void 0) {
        if (compared) {
          continue;
        }
        result = false;
        break;
      }
      if (seen) {
        if (!arraySome(other, function(othValue2, othIndex) {
          if (!cacheHas(seen, othIndex) && (arrValue === othValue2 || equalFunc(arrValue, othValue2, bitmask, customizer, stack))) {
            return seen.push(othIndex);
          }
        })) {
          result = false;
          break;
        }
      } else if (!(arrValue === othValue || equalFunc(arrValue, othValue, bitmask, customizer, stack))) {
        result = false;
        break;
      }
    }
    stack["delete"](array2);
    stack["delete"](other);
    return result;
  }
  _equalArrays = equalArrays;
  return _equalArrays;
}
var _Uint8Array;
var hasRequired_Uint8Array;
function require_Uint8Array() {
  if (hasRequired_Uint8Array) return _Uint8Array;
  hasRequired_Uint8Array = 1;
  var root = require_root();
  var Uint8Array = root.Uint8Array;
  _Uint8Array = Uint8Array;
  return _Uint8Array;
}
var _mapToArray;
var hasRequired_mapToArray;
function require_mapToArray() {
  if (hasRequired_mapToArray) return _mapToArray;
  hasRequired_mapToArray = 1;
  function mapToArray(map) {
    var index = -1, result = Array(map.size);
    map.forEach(function(value, key) {
      result[++index] = [key, value];
    });
    return result;
  }
  _mapToArray = mapToArray;
  return _mapToArray;
}
var _setToArray;
var hasRequired_setToArray;
function require_setToArray() {
  if (hasRequired_setToArray) return _setToArray;
  hasRequired_setToArray = 1;
  function setToArray(set) {
    var index = -1, result = Array(set.size);
    set.forEach(function(value) {
      result[++index] = value;
    });
    return result;
  }
  _setToArray = setToArray;
  return _setToArray;
}
var _equalByTag;
var hasRequired_equalByTag;
function require_equalByTag() {
  if (hasRequired_equalByTag) return _equalByTag;
  hasRequired_equalByTag = 1;
  var Symbol = require_Symbol(), Uint8Array = require_Uint8Array(), eq = requireEq(), equalArrays = require_equalArrays(), mapToArray = require_mapToArray(), setToArray = require_setToArray();
  var COMPARE_PARTIAL_FLAG = 1, COMPARE_UNORDERED_FLAG = 2;
  var boolTag = "[object Boolean]", dateTag = "[object Date]", errorTag = "[object Error]", mapTag = "[object Map]", numberTag = "[object Number]", regexpTag = "[object RegExp]", setTag = "[object Set]", stringTag = "[object String]", symbolTag = "[object Symbol]";
  var arrayBufferTag = "[object ArrayBuffer]", dataViewTag = "[object DataView]";
  var symbolProto = Symbol ? Symbol.prototype : void 0, symbolValueOf = symbolProto ? symbolProto.valueOf : void 0;
  function equalByTag(object, other, tag, bitmask, customizer, equalFunc, stack) {
    switch (tag) {
      case dataViewTag:
        if (object.byteLength != other.byteLength || object.byteOffset != other.byteOffset) {
          return false;
        }
        object = object.buffer;
        other = other.buffer;
      case arrayBufferTag:
        if (object.byteLength != other.byteLength || !equalFunc(new Uint8Array(object), new Uint8Array(other))) {
          return false;
        }
        return true;
      case boolTag:
      case dateTag:
      case numberTag:
        return eq(+object, +other);
      case errorTag:
        return object.name == other.name && object.message == other.message;
      case regexpTag:
      case stringTag:
        return object == other + "";
      case mapTag:
        var convert = mapToArray;
      case setTag:
        var isPartial = bitmask & COMPARE_PARTIAL_FLAG;
        convert || (convert = setToArray);
        if (object.size != other.size && !isPartial) {
          return false;
        }
        var stacked = stack.get(object);
        if (stacked) {
          return stacked == other;
        }
        bitmask |= COMPARE_UNORDERED_FLAG;
        stack.set(object, other);
        var result = equalArrays(convert(object), convert(other), bitmask, customizer, equalFunc, stack);
        stack["delete"](object);
        return result;
      case symbolTag:
        if (symbolValueOf) {
          return symbolValueOf.call(object) == symbolValueOf.call(other);
        }
    }
    return false;
  }
  _equalByTag = equalByTag;
  return _equalByTag;
}
var _arrayPush;
var hasRequired_arrayPush;
function require_arrayPush() {
  if (hasRequired_arrayPush) return _arrayPush;
  hasRequired_arrayPush = 1;
  function arrayPush(array2, values) {
    var index = -1, length = values.length, offset = array2.length;
    while (++index < length) {
      array2[offset + index] = values[index];
    }
    return array2;
  }
  _arrayPush = arrayPush;
  return _arrayPush;
}
var isArray_1;
var hasRequiredIsArray;
function requireIsArray() {
  if (hasRequiredIsArray) return isArray_1;
  hasRequiredIsArray = 1;
  var isArray = Array.isArray;
  isArray_1 = isArray;
  return isArray_1;
}
var _baseGetAllKeys;
var hasRequired_baseGetAllKeys;
function require_baseGetAllKeys() {
  if (hasRequired_baseGetAllKeys) return _baseGetAllKeys;
  hasRequired_baseGetAllKeys = 1;
  var arrayPush = require_arrayPush(), isArray = requireIsArray();
  function baseGetAllKeys(object, keysFunc, symbolsFunc) {
    var result = keysFunc(object);
    return isArray(object) ? result : arrayPush(result, symbolsFunc(object));
  }
  _baseGetAllKeys = baseGetAllKeys;
  return _baseGetAllKeys;
}
var _arrayFilter;
var hasRequired_arrayFilter;
function require_arrayFilter() {
  if (hasRequired_arrayFilter) return _arrayFilter;
  hasRequired_arrayFilter = 1;
  function arrayFilter(array2, predicate) {
    var index = -1, length = array2 == null ? 0 : array2.length, resIndex = 0, result = [];
    while (++index < length) {
      var value = array2[index];
      if (predicate(value, index, array2)) {
        result[resIndex++] = value;
      }
    }
    return result;
  }
  _arrayFilter = arrayFilter;
  return _arrayFilter;
}
var stubArray_1;
var hasRequiredStubArray;
function requireStubArray() {
  if (hasRequiredStubArray) return stubArray_1;
  hasRequiredStubArray = 1;
  function stubArray() {
    return [];
  }
  stubArray_1 = stubArray;
  return stubArray_1;
}
var _getSymbols;
var hasRequired_getSymbols;
function require_getSymbols() {
  if (hasRequired_getSymbols) return _getSymbols;
  hasRequired_getSymbols = 1;
  var arrayFilter = require_arrayFilter(), stubArray = requireStubArray();
  var objectProto = Object.prototype;
  var propertyIsEnumerable = objectProto.propertyIsEnumerable;
  var nativeGetSymbols = Object.getOwnPropertySymbols;
  var getSymbols = !nativeGetSymbols ? stubArray : function(object) {
    if (object == null) {
      return [];
    }
    object = Object(object);
    return arrayFilter(nativeGetSymbols(object), function(symbol) {
      return propertyIsEnumerable.call(object, symbol);
    });
  };
  _getSymbols = getSymbols;
  return _getSymbols;
}
var _baseTimes;
var hasRequired_baseTimes;
function require_baseTimes() {
  if (hasRequired_baseTimes) return _baseTimes;
  hasRequired_baseTimes = 1;
  function baseTimes(n, iteratee) {
    var index = -1, result = Array(n);
    while (++index < n) {
      result[index] = iteratee(index);
    }
    return result;
  }
  _baseTimes = baseTimes;
  return _baseTimes;
}
var isObjectLike_1;
var hasRequiredIsObjectLike;
function requireIsObjectLike() {
  if (hasRequiredIsObjectLike) return isObjectLike_1;
  hasRequiredIsObjectLike = 1;
  function isObjectLike(value) {
    return value != null && typeof value == "object";
  }
  isObjectLike_1 = isObjectLike;
  return isObjectLike_1;
}
var _baseIsArguments;
var hasRequired_baseIsArguments;
function require_baseIsArguments() {
  if (hasRequired_baseIsArguments) return _baseIsArguments;
  hasRequired_baseIsArguments = 1;
  var baseGetTag = require_baseGetTag(), isObjectLike = requireIsObjectLike();
  var argsTag = "[object Arguments]";
  function baseIsArguments(value) {
    return isObjectLike(value) && baseGetTag(value) == argsTag;
  }
  _baseIsArguments = baseIsArguments;
  return _baseIsArguments;
}
var isArguments_1;
var hasRequiredIsArguments;
function requireIsArguments() {
  if (hasRequiredIsArguments) return isArguments_1;
  hasRequiredIsArguments = 1;
  var baseIsArguments = require_baseIsArguments(), isObjectLike = requireIsObjectLike();
  var objectProto = Object.prototype;
  var hasOwnProperty = objectProto.hasOwnProperty;
  var propertyIsEnumerable = objectProto.propertyIsEnumerable;
  var isArguments = baseIsArguments(/* @__PURE__ */ (function() {
    return arguments;
  })()) ? baseIsArguments : function(value) {
    return isObjectLike(value) && hasOwnProperty.call(value, "callee") && !propertyIsEnumerable.call(value, "callee");
  };
  isArguments_1 = isArguments;
  return isArguments_1;
}
var isBuffer = { exports: {} };
var stubFalse_1;
var hasRequiredStubFalse;
function requireStubFalse() {
  if (hasRequiredStubFalse) return stubFalse_1;
  hasRequiredStubFalse = 1;
  function stubFalse() {
    return false;
  }
  stubFalse_1 = stubFalse;
  return stubFalse_1;
}
isBuffer.exports;
var hasRequiredIsBuffer;
function requireIsBuffer() {
  if (hasRequiredIsBuffer) return isBuffer.exports;
  hasRequiredIsBuffer = 1;
  (function(module, exports$1) {
    var root = require_root(), stubFalse = requireStubFalse();
    var freeExports = exports$1 && !exports$1.nodeType && exports$1;
    var freeModule = freeExports && true && module && !module.nodeType && module;
    var moduleExports = freeModule && freeModule.exports === freeExports;
    var Buffer2 = moduleExports ? root.Buffer : void 0;
    var nativeIsBuffer = Buffer2 ? Buffer2.isBuffer : void 0;
    var isBuffer2 = nativeIsBuffer || stubFalse;
    module.exports = isBuffer2;
  })(isBuffer, isBuffer.exports);
  return isBuffer.exports;
}
var _isIndex;
var hasRequired_isIndex;
function require_isIndex() {
  if (hasRequired_isIndex) return _isIndex;
  hasRequired_isIndex = 1;
  var MAX_SAFE_INTEGER = 9007199254740991;
  var reIsUint = /^(?:0|[1-9]\d*)$/;
  function isIndex(value, length) {
    var type = typeof value;
    length = length == null ? MAX_SAFE_INTEGER : length;
    return !!length && (type == "number" || type != "symbol" && reIsUint.test(value)) && (value > -1 && value % 1 == 0 && value < length);
  }
  _isIndex = isIndex;
  return _isIndex;
}
var isLength_1;
var hasRequiredIsLength;
function requireIsLength() {
  if (hasRequiredIsLength) return isLength_1;
  hasRequiredIsLength = 1;
  var MAX_SAFE_INTEGER = 9007199254740991;
  function isLength(value) {
    return typeof value == "number" && value > -1 && value % 1 == 0 && value <= MAX_SAFE_INTEGER;
  }
  isLength_1 = isLength;
  return isLength_1;
}
var _baseIsTypedArray;
var hasRequired_baseIsTypedArray;
function require_baseIsTypedArray() {
  if (hasRequired_baseIsTypedArray) return _baseIsTypedArray;
  hasRequired_baseIsTypedArray = 1;
  var baseGetTag = require_baseGetTag(), isLength = requireIsLength(), isObjectLike = requireIsObjectLike();
  var argsTag = "[object Arguments]", arrayTag = "[object Array]", boolTag = "[object Boolean]", dateTag = "[object Date]", errorTag = "[object Error]", funcTag = "[object Function]", mapTag = "[object Map]", numberTag = "[object Number]", objectTag = "[object Object]", regexpTag = "[object RegExp]", setTag = "[object Set]", stringTag = "[object String]", weakMapTag = "[object WeakMap]";
  var arrayBufferTag = "[object ArrayBuffer]", dataViewTag = "[object DataView]", float32Tag = "[object Float32Array]", float64Tag = "[object Float64Array]", int8Tag = "[object Int8Array]", int16Tag = "[object Int16Array]", int32Tag = "[object Int32Array]", uint8Tag = "[object Uint8Array]", uint8ClampedTag = "[object Uint8ClampedArray]", uint16Tag = "[object Uint16Array]", uint32Tag = "[object Uint32Array]";
  var typedArrayTags = {};
  typedArrayTags[float32Tag] = typedArrayTags[float64Tag] = typedArrayTags[int8Tag] = typedArrayTags[int16Tag] = typedArrayTags[int32Tag] = typedArrayTags[uint8Tag] = typedArrayTags[uint8ClampedTag] = typedArrayTags[uint16Tag] = typedArrayTags[uint32Tag] = true;
  typedArrayTags[argsTag] = typedArrayTags[arrayTag] = typedArrayTags[arrayBufferTag] = typedArrayTags[boolTag] = typedArrayTags[dataViewTag] = typedArrayTags[dateTag] = typedArrayTags[errorTag] = typedArrayTags[funcTag] = typedArrayTags[mapTag] = typedArrayTags[numberTag] = typedArrayTags[objectTag] = typedArrayTags[regexpTag] = typedArrayTags[setTag] = typedArrayTags[stringTag] = typedArrayTags[weakMapTag] = false;
  function baseIsTypedArray(value) {
    return isObjectLike(value) && isLength(value.length) && !!typedArrayTags[baseGetTag(value)];
  }
  _baseIsTypedArray = baseIsTypedArray;
  return _baseIsTypedArray;
}
var _baseUnary;
var hasRequired_baseUnary;
function require_baseUnary() {
  if (hasRequired_baseUnary) return _baseUnary;
  hasRequired_baseUnary = 1;
  function baseUnary(func) {
    return function(value) {
      return func(value);
    };
  }
  _baseUnary = baseUnary;
  return _baseUnary;
}
var _nodeUtil = { exports: {} };
_nodeUtil.exports;
var hasRequired_nodeUtil;
function require_nodeUtil() {
  if (hasRequired_nodeUtil) return _nodeUtil.exports;
  hasRequired_nodeUtil = 1;
  (function(module, exports$1) {
    var freeGlobal = require_freeGlobal();
    var freeExports = exports$1 && !exports$1.nodeType && exports$1;
    var freeModule = freeExports && true && module && !module.nodeType && module;
    var moduleExports = freeModule && freeModule.exports === freeExports;
    var freeProcess = moduleExports && freeGlobal.process;
    var nodeUtil = (function() {
      try {
        var types = freeModule && freeModule.require && freeModule.require("util").types;
        if (types) {
          return types;
        }
        return freeProcess && freeProcess.binding && freeProcess.binding("util");
      } catch (e) {
      }
    })();
    module.exports = nodeUtil;
  })(_nodeUtil, _nodeUtil.exports);
  return _nodeUtil.exports;
}
var isTypedArray_1;
var hasRequiredIsTypedArray;
function requireIsTypedArray() {
  if (hasRequiredIsTypedArray) return isTypedArray_1;
  hasRequiredIsTypedArray = 1;
  var baseIsTypedArray = require_baseIsTypedArray(), baseUnary = require_baseUnary(), nodeUtil = require_nodeUtil();
  var nodeIsTypedArray = nodeUtil && nodeUtil.isTypedArray;
  var isTypedArray = nodeIsTypedArray ? baseUnary(nodeIsTypedArray) : baseIsTypedArray;
  isTypedArray_1 = isTypedArray;
  return isTypedArray_1;
}
var _arrayLikeKeys;
var hasRequired_arrayLikeKeys;
function require_arrayLikeKeys() {
  if (hasRequired_arrayLikeKeys) return _arrayLikeKeys;
  hasRequired_arrayLikeKeys = 1;
  var baseTimes = require_baseTimes(), isArguments = requireIsArguments(), isArray = requireIsArray(), isBuffer2 = requireIsBuffer(), isIndex = require_isIndex(), isTypedArray = requireIsTypedArray();
  var objectProto = Object.prototype;
  var hasOwnProperty = objectProto.hasOwnProperty;
  function arrayLikeKeys(value, inherited) {
    var isArr = isArray(value), isArg = !isArr && isArguments(value), isBuff = !isArr && !isArg && isBuffer2(value), isType = !isArr && !isArg && !isBuff && isTypedArray(value), skipIndexes = isArr || isArg || isBuff || isType, result = skipIndexes ? baseTimes(value.length, String) : [], length = result.length;
    for (var key in value) {
      if ((inherited || hasOwnProperty.call(value, key)) && !(skipIndexes && // Safari 9 has enumerable `arguments.length` in strict mode.
      (key == "length" || // Node.js 0.10 has enumerable non-index properties on buffers.
      isBuff && (key == "offset" || key == "parent") || // PhantomJS 2 has enumerable non-index properties on typed arrays.
      isType && (key == "buffer" || key == "byteLength" || key == "byteOffset") || // Skip index properties.
      isIndex(key, length)))) {
        result.push(key);
      }
    }
    return result;
  }
  _arrayLikeKeys = arrayLikeKeys;
  return _arrayLikeKeys;
}
var _isPrototype;
var hasRequired_isPrototype;
function require_isPrototype() {
  if (hasRequired_isPrototype) return _isPrototype;
  hasRequired_isPrototype = 1;
  var objectProto = Object.prototype;
  function isPrototype(value) {
    var Ctor = value && value.constructor, proto = typeof Ctor == "function" && Ctor.prototype || objectProto;
    return value === proto;
  }
  _isPrototype = isPrototype;
  return _isPrototype;
}
var _overArg;
var hasRequired_overArg;
function require_overArg() {
  if (hasRequired_overArg) return _overArg;
  hasRequired_overArg = 1;
  function overArg(func, transform) {
    return function(arg) {
      return func(transform(arg));
    };
  }
  _overArg = overArg;
  return _overArg;
}
var _nativeKeys;
var hasRequired_nativeKeys;
function require_nativeKeys() {
  if (hasRequired_nativeKeys) return _nativeKeys;
  hasRequired_nativeKeys = 1;
  var overArg = require_overArg();
  var nativeKeys = overArg(Object.keys, Object);
  _nativeKeys = nativeKeys;
  return _nativeKeys;
}
var _baseKeys;
var hasRequired_baseKeys;
function require_baseKeys() {
  if (hasRequired_baseKeys) return _baseKeys;
  hasRequired_baseKeys = 1;
  var isPrototype = require_isPrototype(), nativeKeys = require_nativeKeys();
  var objectProto = Object.prototype;
  var hasOwnProperty = objectProto.hasOwnProperty;
  function baseKeys(object) {
    if (!isPrototype(object)) {
      return nativeKeys(object);
    }
    var result = [];
    for (var key in Object(object)) {
      if (hasOwnProperty.call(object, key) && key != "constructor") {
        result.push(key);
      }
    }
    return result;
  }
  _baseKeys = baseKeys;
  return _baseKeys;
}
var isArrayLike_1;
var hasRequiredIsArrayLike;
function requireIsArrayLike() {
  if (hasRequiredIsArrayLike) return isArrayLike_1;
  hasRequiredIsArrayLike = 1;
  var isFunction = requireIsFunction(), isLength = requireIsLength();
  function isArrayLike(value) {
    return value != null && isLength(value.length) && !isFunction(value);
  }
  isArrayLike_1 = isArrayLike;
  return isArrayLike_1;
}
var keys_1;
var hasRequiredKeys;
function requireKeys() {
  if (hasRequiredKeys) return keys_1;
  hasRequiredKeys = 1;
  var arrayLikeKeys = require_arrayLikeKeys(), baseKeys = require_baseKeys(), isArrayLike = requireIsArrayLike();
  function keys(object) {
    return isArrayLike(object) ? arrayLikeKeys(object) : baseKeys(object);
  }
  keys_1 = keys;
  return keys_1;
}
var _getAllKeys;
var hasRequired_getAllKeys;
function require_getAllKeys() {
  if (hasRequired_getAllKeys) return _getAllKeys;
  hasRequired_getAllKeys = 1;
  var baseGetAllKeys = require_baseGetAllKeys(), getSymbols = require_getSymbols(), keys = requireKeys();
  function getAllKeys(object) {
    return baseGetAllKeys(object, keys, getSymbols);
  }
  _getAllKeys = getAllKeys;
  return _getAllKeys;
}
var _equalObjects;
var hasRequired_equalObjects;
function require_equalObjects() {
  if (hasRequired_equalObjects) return _equalObjects;
  hasRequired_equalObjects = 1;
  var getAllKeys = require_getAllKeys();
  var COMPARE_PARTIAL_FLAG = 1;
  var objectProto = Object.prototype;
  var hasOwnProperty = objectProto.hasOwnProperty;
  function equalObjects(object, other, bitmask, customizer, equalFunc, stack) {
    var isPartial = bitmask & COMPARE_PARTIAL_FLAG, objProps = getAllKeys(object), objLength = objProps.length, othProps = getAllKeys(other), othLength = othProps.length;
    if (objLength != othLength && !isPartial) {
      return false;
    }
    var index = objLength;
    while (index--) {
      var key = objProps[index];
      if (!(isPartial ? key in other : hasOwnProperty.call(other, key))) {
        return false;
      }
    }
    var objStacked = stack.get(object);
    var othStacked = stack.get(other);
    if (objStacked && othStacked) {
      return objStacked == other && othStacked == object;
    }
    var result = true;
    stack.set(object, other);
    stack.set(other, object);
    var skipCtor = isPartial;
    while (++index < objLength) {
      key = objProps[index];
      var objValue = object[key], othValue = other[key];
      if (customizer) {
        var compared = isPartial ? customizer(othValue, objValue, key, other, object, stack) : customizer(objValue, othValue, key, object, other, stack);
      }
      if (!(compared === void 0 ? objValue === othValue || equalFunc(objValue, othValue, bitmask, customizer, stack) : compared)) {
        result = false;
        break;
      }
      skipCtor || (skipCtor = key == "constructor");
    }
    if (result && !skipCtor) {
      var objCtor = object.constructor, othCtor = other.constructor;
      if (objCtor != othCtor && ("constructor" in object && "constructor" in other) && !(typeof objCtor == "function" && objCtor instanceof objCtor && typeof othCtor == "function" && othCtor instanceof othCtor)) {
        result = false;
      }
    }
    stack["delete"](object);
    stack["delete"](other);
    return result;
  }
  _equalObjects = equalObjects;
  return _equalObjects;
}
var _DataView;
var hasRequired_DataView;
function require_DataView() {
  if (hasRequired_DataView) return _DataView;
  hasRequired_DataView = 1;
  var getNative = require_getNative(), root = require_root();
  var DataView = getNative(root, "DataView");
  _DataView = DataView;
  return _DataView;
}
var _Promise;
var hasRequired_Promise;
function require_Promise() {
  if (hasRequired_Promise) return _Promise;
  hasRequired_Promise = 1;
  var getNative = require_getNative(), root = require_root();
  var Promise2 = getNative(root, "Promise");
  _Promise = Promise2;
  return _Promise;
}
var _Set;
var hasRequired_Set;
function require_Set() {
  if (hasRequired_Set) return _Set;
  hasRequired_Set = 1;
  var getNative = require_getNative(), root = require_root();
  var Set2 = getNative(root, "Set");
  _Set = Set2;
  return _Set;
}
var _WeakMap;
var hasRequired_WeakMap;
function require_WeakMap() {
  if (hasRequired_WeakMap) return _WeakMap;
  hasRequired_WeakMap = 1;
  var getNative = require_getNative(), root = require_root();
  var WeakMap = getNative(root, "WeakMap");
  _WeakMap = WeakMap;
  return _WeakMap;
}
var _getTag;
var hasRequired_getTag;
function require_getTag() {
  if (hasRequired_getTag) return _getTag;
  hasRequired_getTag = 1;
  var DataView = require_DataView(), Map2 = require_Map(), Promise2 = require_Promise(), Set2 = require_Set(), WeakMap = require_WeakMap(), baseGetTag = require_baseGetTag(), toSource = require_toSource();
  var mapTag = "[object Map]", objectTag = "[object Object]", promiseTag = "[object Promise]", setTag = "[object Set]", weakMapTag = "[object WeakMap]";
  var dataViewTag = "[object DataView]";
  var dataViewCtorString = toSource(DataView), mapCtorString = toSource(Map2), promiseCtorString = toSource(Promise2), setCtorString = toSource(Set2), weakMapCtorString = toSource(WeakMap);
  var getTag = baseGetTag;
  if (DataView && getTag(new DataView(new ArrayBuffer(1))) != dataViewTag || Map2 && getTag(new Map2()) != mapTag || Promise2 && getTag(Promise2.resolve()) != promiseTag || Set2 && getTag(new Set2()) != setTag || WeakMap && getTag(new WeakMap()) != weakMapTag) {
    getTag = function(value) {
      var result = baseGetTag(value), Ctor = result == objectTag ? value.constructor : void 0, ctorString = Ctor ? toSource(Ctor) : "";
      if (ctorString) {
        switch (ctorString) {
          case dataViewCtorString:
            return dataViewTag;
          case mapCtorString:
            return mapTag;
          case promiseCtorString:
            return promiseTag;
          case setCtorString:
            return setTag;
          case weakMapCtorString:
            return weakMapTag;
        }
      }
      return result;
    };
  }
  _getTag = getTag;
  return _getTag;
}
var _baseIsEqualDeep;
var hasRequired_baseIsEqualDeep;
function require_baseIsEqualDeep() {
  if (hasRequired_baseIsEqualDeep) return _baseIsEqualDeep;
  hasRequired_baseIsEqualDeep = 1;
  var Stack = require_Stack(), equalArrays = require_equalArrays(), equalByTag = require_equalByTag(), equalObjects = require_equalObjects(), getTag = require_getTag(), isArray = requireIsArray(), isBuffer2 = requireIsBuffer(), isTypedArray = requireIsTypedArray();
  var COMPARE_PARTIAL_FLAG = 1;
  var argsTag = "[object Arguments]", arrayTag = "[object Array]", objectTag = "[object Object]";
  var objectProto = Object.prototype;
  var hasOwnProperty = objectProto.hasOwnProperty;
  function baseIsEqualDeep(object, other, bitmask, customizer, equalFunc, stack) {
    var objIsArr = isArray(object), othIsArr = isArray(other), objTag = objIsArr ? arrayTag : getTag(object), othTag = othIsArr ? arrayTag : getTag(other);
    objTag = objTag == argsTag ? objectTag : objTag;
    othTag = othTag == argsTag ? objectTag : othTag;
    var objIsObj = objTag == objectTag, othIsObj = othTag == objectTag, isSameTag = objTag == othTag;
    if (isSameTag && isBuffer2(object)) {
      if (!isBuffer2(other)) {
        return false;
      }
      objIsArr = true;
      objIsObj = false;
    }
    if (isSameTag && !objIsObj) {
      stack || (stack = new Stack());
      return objIsArr || isTypedArray(object) ? equalArrays(object, other, bitmask, customizer, equalFunc, stack) : equalByTag(object, other, objTag, bitmask, customizer, equalFunc, stack);
    }
    if (!(bitmask & COMPARE_PARTIAL_FLAG)) {
      var objIsWrapped = objIsObj && hasOwnProperty.call(object, "__wrapped__"), othIsWrapped = othIsObj && hasOwnProperty.call(other, "__wrapped__");
      if (objIsWrapped || othIsWrapped) {
        var objUnwrapped = objIsWrapped ? object.value() : object, othUnwrapped = othIsWrapped ? other.value() : other;
        stack || (stack = new Stack());
        return equalFunc(objUnwrapped, othUnwrapped, bitmask, customizer, stack);
      }
    }
    if (!isSameTag) {
      return false;
    }
    stack || (stack = new Stack());
    return equalObjects(object, other, bitmask, customizer, equalFunc, stack);
  }
  _baseIsEqualDeep = baseIsEqualDeep;
  return _baseIsEqualDeep;
}
var _baseIsEqual;
var hasRequired_baseIsEqual;
function require_baseIsEqual() {
  if (hasRequired_baseIsEqual) return _baseIsEqual;
  hasRequired_baseIsEqual = 1;
  var baseIsEqualDeep = require_baseIsEqualDeep(), isObjectLike = requireIsObjectLike();
  function baseIsEqual(value, other, bitmask, customizer, stack) {
    if (value === other) {
      return true;
    }
    if (value == null || other == null || !isObjectLike(value) && !isObjectLike(other)) {
      return value !== value && other !== other;
    }
    return baseIsEqualDeep(value, other, bitmask, customizer, baseIsEqual, stack);
  }
  _baseIsEqual = baseIsEqual;
  return _baseIsEqual;
}
var isEqual_1;
var hasRequiredIsEqual;
function requireIsEqual() {
  if (hasRequiredIsEqual) return isEqual_1;
  hasRequiredIsEqual = 1;
  var baseIsEqual = require_baseIsEqual();
  function isEqual2(value, other) {
    return baseIsEqual(value, other);
  }
  isEqual_1 = isEqual2;
  return isEqual_1;
}
var isEqualExports = requireIsEqual();
const isEqual = /* @__PURE__ */ getDefaultExportFromCjs(isEqualExports);
class WritingSourceConflictError extends Error {
  constructor(paths) {
    super(
      `Writing changed in both the file and the editor: ${paths.join(", ")}`
    );
    this.paths = paths;
  }
  code = "WRITING_SOURCE_CONFLICT";
}
function mergeWritingSource(base, local, incoming, resolve) {
  const conflicts = [];
  const merge = (before, ours, theirs, path) => {
    if (isEqual(ours, theirs) || isEqual(before, theirs)) return ours;
    if (isEqual(before, ours)) return theirs;
    if (Array.isArray(before) && Array.isArray(ours) && Array.isArray(theirs)) {
      const identified = (values) => values.every(
        (value) => record(value) && typeof value.id === "string"
      ) && new Set(values.map((value) => value.id)).size === values.length;
      if (identified(before) && identified(ours) && identified(theirs)) {
        const priorIds = before.map(({ id }) => id);
        const localIds = ours.map(({ id }) => id);
        const incomingIds = theirs.map(({ id }) => id);
        let ids;
        if (path === "/entries")
          ids = [.../* @__PURE__ */ new Set([...incomingIds, ...localIds])];
        else if (isEqual(localIds, incomingIds) || isEqual(priorIds, incomingIds))
          ids = localIds;
        else if (isEqual(priorIds, localIds)) ids = incomingIds;
        else {
          conflicts.push(`${path}/order`);
          ids = resolve === "incoming" ? incomingIds : localIds;
        }
        const prior = new Map(before.map((value) => [value.id, value]));
        const left = new Map(ours.map((value) => [value.id, value]));
        const right = new Map(theirs.map((value) => [value.id, value]));
        const merged = new Map(
          [.../* @__PURE__ */ new Set([...priorIds, ...localIds, ...incomingIds])].map((id) => [
            id,
            merge(prior.get(id), left.get(id), right.get(id), `${path}/${id}`)
          ])
        );
        return ids.map((id) => merged.get(id)).filter((value) => value !== void 0);
      }
    } else if (record(before) && record(ours) && record(theirs) && // Placement and stacking order form one authored field.
    !path.endsWith("/canvas")) {
      if (typeof before.text !== "string" || before.text === ours.text && before.text === theirs.text) {
        const result2 = {};
        for (const key of /* @__PURE__ */ new Set([
          ...Object.keys(before),
          ...Object.keys(ours),
          ...Object.keys(theirs)
        ])) {
          const value = merge(
            before[key],
            ours[key],
            theirs[key],
            `${path}/${key}`
          );
          if (value !== void 0) result2[key] = value;
        }
        return result2;
      }
    }
    conflicts.push(path || "/");
    return resolve === "incoming" ? theirs : ours;
  };
  const result = merge(base, local, incoming, "");
  if (conflicts.length && !resolve)
    throw new WritingSourceConflictError(conflicts);
  return result;
}
function record(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function isProjectTextDocument(document) {
  return document?.kind === "screenplay" || document?.kind === "note";
}
const projectProductionCatalogSchema = strictObject({
  elements: array(screenplayElementSchema),
  elementCategories: array(screenplayElementCategorySchema).optional()
}).superRefine((catalog, context) => {
  const ids = /* @__PURE__ */ new Set();
  catalog.elements.forEach((element, index) => {
    if (ids.has(element.id))
      context.addIssue({
        code: "custom",
        path: ["elements", index, "id"],
        message: "Catalog element IDs must be unique within the project"
      });
    ids.add(element.id);
  });
  catalog.elements.forEach((element, index) => {
    element.linkedTo?.forEach((id, linkIndex) => {
      if (!ids.has(id))
        context.addIssue({
          code: "custom",
          path: ["elements", index, "linkedTo", linkIndex],
          message: "Catalog links must reference a project catalog element"
        });
    });
  });
  const categoryIds = /* @__PURE__ */ new Set();
  catalog.elementCategories?.forEach((category, index) => {
    if (categoryIds.has(category.id))
      context.addIssue({
        code: "custom",
        path: ["elementCategories", index, "id"],
        message: "Catalog category IDs must be unique within the project"
      });
    categoryIds.add(category.id);
  });
});
const productionPlanRowIdentity = {
  id: string().min(1),
  notes: string().optional()
};
const productionPlanSourceReference = {
  documentId: string().min(1),
  plannedMinutes: number().finite().nonnegative().optional()
};
const projectProductionPlanRowSchema = discriminatedUnion("kind", [
  strictObject({
    ...productionPlanRowIdentity,
    kind: literal("divider"),
    name: string()
  }),
  strictObject({
    ...productionPlanRowIdentity,
    ...productionPlanSourceReference,
    kind: literal("scene"),
    sceneId: string().min(1)
  }),
  strictObject({
    ...productionPlanRowIdentity,
    ...productionPlanSourceReference,
    kind: literal("shot"),
    shotId: string().min(1)
  })
]);
const projectProductionPlanSchema = strictObject({
  rows: array(projectProductionPlanRowSchema),
  description: string().optional()
}).superRefine((plan, context) => {
  const ids = /* @__PURE__ */ new Set();
  plan.rows.forEach((row, index) => {
    if (ids.has(row.id))
      context.addIssue({
        code: "custom",
        path: ["rows", index, "id"],
        message: "Production plan row IDs must be unique within the document"
      });
    ids.add(row.id);
  });
});
const projectCallSheetSchema = strictObject({
  sources: array(
    strictObject({
      id: string().min(1),
      documentId: string().min(1),
      dividerIds: array(string().min(1).nullable()).optional()
    })
  ),
  date: string().optional(),
  callTime: string().optional(),
  notes: string().optional(),
  people: array(
    strictObject({
      id: string().min(1),
      catalogElementId: string().min(1),
      department: string().optional(),
      callTime: string().optional(),
      notes: string().optional()
    })
  ).optional(),
  locations: array(
    strictObject({
      id: string().min(1),
      catalogElementId: string().min(1),
      notes: string().optional()
    })
  ).optional()
}).superRefine((sheet, context) => {
  for (const field of ["sources", "people", "locations"]) {
    const ids = /* @__PURE__ */ new Set();
    sheet[field]?.forEach((entry, index) => {
      if (ids.has(entry.id))
        context.addIssue({
          code: "custom",
          path: [field, index, "id"],
          message: `Call sheet ${field} entry IDs must be unique within the document`
        });
      ids.add(entry.id);
    });
  }
  sheet.sources.forEach((source, index) => {
    const ids = /* @__PURE__ */ new Set();
    source.dividerIds?.forEach((id, dividerIndex) => {
      if (ids.has(id))
        context.addIssue({
          code: "custom",
          path: ["sources", index, "dividerIds", dividerIndex],
          message: "Call sheet source divider identities must be unique"
        });
      ids.add(id);
    });
  });
});
const metadata = {
  id: string().min(1),
  name: string(),
  folderId: string().min(1).nullable(),
  sortOrder: number().finite(),
  notes: screenplayRichTextDocumentSchema.optional()
};
const projectDocumentSchema = discriminatedUnion("kind", [
  strictObject({
    ...metadata,
    kind: literal("screenplay"),
    body: screenplayDocumentSchema,
    synopsis: string().optional()
  }),
  strictObject({
    ...metadata,
    kind: literal("production-plan"),
    body: projectProductionPlanSchema
  }),
  strictObject({
    ...metadata,
    kind: literal("call-sheet"),
    body: projectCallSheetSchema
  }),
  strictObject({
    ...metadata,
    kind: literal("note"),
    body: screenplayDocumentSchema,
    synopsis: string().optional()
  }),
  strictObject({
    ...metadata,
    kind: literal("reference"),
    uri: string().min(1)
  })
]);
const projectDocumentsSchema = array(projectDocumentSchema).superRefine((documents, context) => {
  const ids = /* @__PURE__ */ new Set();
  documents.forEach((document, index) => {
    if (ids.has(document.id))
      context.addIssue({
        code: "custom",
        path: [index, "id"],
        message: "Document identities must be unique"
      });
    ids.add(document.id);
  });
});
function refineProjectProductionReferences(project, context) {
  const ids = new Set(
    project.productionCatalog?.elements.map((element) => element.id)
  );
  project.documents?.forEach((document, index) => {
    if (!isProjectTextDocument(document)) return;
    document.body.elementBindings?.forEach((binding, bindingIndex) => {
      if (!ids.has(binding.catalogElementId))
        context.addIssue({
          code: "custom",
          path: [
            "documents",
            index,
            "body",
            "elementBindings",
            bindingIndex,
            "catalogElementId"
          ],
          message: "Element binding must reference a project catalog element"
        });
    });
  });
}
const projectWritingStateSchema = strictObject({
  documents: projectDocumentsSchema.optional(),
  productionCatalog: projectProductionCatalogSchema.optional()
}).superRefine(refineProjectProductionReferences);
const projectDocumentRegistrySchema = record$1(
  string(),
  projectDocumentSchema
);
function validateProjectDocuments(documents, productionCatalog) {
  if (documents !== void 0) projectDocumentRegistrySchema.parse(documents);
  projectWritingStateSchema.parse({
    documents: documents === void 0 ? void 0 : Object.values(documents),
    productionCatalog
  });
  if (documents === void 0) return;
  for (const [id, document] of Object.entries(documents))
    if (id !== document.id)
      throw new RangeError(
        `Document registry key ${id} differs from its identity`
      );
}
const folder = strictObject({
  id: string().min(1),
  name: string(),
  folderId: string().nullable(),
  sortOrder: number().finite()
});
const writingEntrySchema$1 = discriminatedUnion("kind", [
  strictObject({
    id: string().uuid(),
    kind: literal("folder"),
    content: folder
  }),
  strictObject({
    id: string().uuid(),
    kind: literal("document"),
    content: projectDocumentSchema
  })
]).refine(
  (entry) => entry.id === entry.content.id,
  "Writing entry identity must match its content"
);
strictObject({
  projectId: string().uuid(),
  patches: array(
    strictObject({
      expected: writingEntrySchema$1.nullable(),
      next: writingEntrySchema$1.nullable()
    })
  ),
  catalog: strictObject({
    expected: projectProductionCatalogSchema.nullable(),
    next: projectProductionCatalogSchema.nullable()
  }).optional()
});
function applyWritingPatch(entries, catalog, input) {
  const map = new Map(entries.map((entry) => [entry.id, entry]));
  const touched = /* @__PURE__ */ new Set();
  for (const patch of input.patches) {
    const target = patch.next ?? patch.expected;
    if (!target || touched.has(target.id) || patch.expected && patch.next && patch.expected.id !== patch.next.id)
      throw new Error("Invalid writing patch identity");
    touched.add(target.id);
    if (!isEqual(map.get(target.id) ?? null, patch.expected))
      throw Object.assign(
        new Error(
          "Writing changed before it could be saved. Read the current document before retrying."
        ),
        { code: "writing-source-changed" }
      );
    if (patch.next) map.set(target.id, cloneModelState(patch.next));
    else map.delete(target.id);
  }
  if (input.catalog && !isEqual(catalog, input.catalog.expected))
    throw Object.assign(
      new Error("Production references changed before this edit."),
      { code: "writing-source-changed" }
    );
  const nextCatalog = input.catalog ? input.catalog.next : catalog;
  const documents = {};
  const folders = {};
  for (const entry of map.values()) {
    if (entry.kind === "folder") folders[entry.id] = entry.content;
    else documents[entry.id] = entry.content;
  }
  for (const folder2 of Object.values(folders)) {
    let parent = folder2.folderId;
    const ancestors = /* @__PURE__ */ new Set([folder2.id]);
    while (parent !== null) {
      if (ancestors.has(parent) || !folders[parent])
        throw new Error("Writing folder is missing or contains a cycle");
      ancestors.add(parent);
      parent = folders[parent].folderId;
    }
  }
  validateProjectDocuments(documents, nextCatalog ?? void 0);
  return { entries: [...map.values()], catalog: nextCatalog };
}
const WRITING_FORMAT = "chatcut.writing";
const WRITING_VERSION = 1;
const writingEntrySchema = discriminatedUnion("kind", [
  strictObject({
    id: string().min(1),
    kind: literal("folder"),
    content: strictObject({
      id: string().min(1),
      name: string(),
      folderId: string().nullable(),
      sortOrder: number().finite()
    })
  }),
  strictObject({
    id: string().min(1),
    kind: literal("document"),
    content: projectDocumentSchema
  })
]).refine(
  (entry) => entry.id === entry.content.id,
  "Writing identity must match content"
);
const writingFileSchema = strictObject({
  format: literal(WRITING_FORMAT),
  version: literal(WRITING_VERSION),
  projectId: string().min(1),
  entries: array(writingEntrySchema),
  productionCatalog: projectProductionCatalogSchema.nullable()
}).superRefine((file, context) => {
  const ids = /* @__PURE__ */ new Set();
  for (const [index, entry] of file.entries.entries()) {
    if (ids.has(entry.id))
      context.addIssue({
        code: "custom",
        path: ["entries", index, "id"],
        message: "Duplicate writing identity"
      });
    ids.add(entry.id);
  }
  try {
    applyWritingPatch(
      file.entries,
      file.productionCatalog,
      { projectId: file.projectId, patches: [] }
    );
  } catch (error) {
    context.addIssue({
      code: "custom",
      message: error instanceof Error ? error.message : String(error)
    });
  }
});
function emptyWritingFile(projectId) {
  return {
    format: WRITING_FORMAT,
    version: WRITING_VERSION,
    projectId,
    entries: [],
    productionCatalog: null
  };
}
function projectWritingFile(project) {
  return writingFileSchema.parse({
    format: WRITING_FORMAT,
    version: WRITING_VERSION,
    projectId: project.projectId,
    entries: [
      ...Object.values(project.writingFolders ?? {}).map((content) => ({
        id: content.id,
        kind: "folder",
        content
      })),
      ...Object.values(project.documents ?? {}).map((content) => ({
        id: content.id,
        kind: "document",
        content
      }))
    ],
    productionCatalog: project.productionCatalog ?? null
  });
}
function attachWritingFile(project, file) {
  if (project.projectId !== file.projectId)
    throw new Error("Writing companion belongs to another Project");
  const documents = {}, writingFolders = {};
  for (const entry of file.entries) {
    if (entry.kind === "folder") writingFolders[entry.id] = entry.content;
    else documents[entry.id] = entry.content;
  }
  const { productionCatalog: _previous, ...native } = project;
  return {
    ...native,
    documents,
    writingFolders,
    ...file.productionCatalog ? { productionCatalog: file.productionCatalog } : {}
  };
}
function nativeProjectView(project) {
  if (project.documents === void 0 && project.writingFolders === void 0 && project.productionCatalog === void 0)
    return project;
  const {
    documents: _documents,
    writingFolders: _folders,
    productionCatalog: _catalog,
    ...native
  } = project;
  return native;
}
function sameWritingFile(a, b) {
  if (a.format !== b.format || a.version !== b.version || a.projectId !== b.projectId || a.entries.length !== b.entries.length || !isEqual(a.productionCatalog, b.productionCatalog))
    return false;
  const entries = new Map(b.entries.map((entry) => [entry.id, entry]));
  return a.entries.every((entry) => isEqual(entry, entries.get(entry.id)));
}
const WRITING_COMPANION_PATH = "writing/writing.json";
const WRITING_CANVAS_PATH = "writing/canvas.json";
const writingCanvasFileSchema = strictObject({
  format: literal("chatcut.writing-canvas"),
  version: literal(1),
  documents: record$1(string().min(1), screenplayCanvasSchema)
});
class WritingCompanionError extends Error {
  code = "WRITING_COMPANION_INVALID";
}
class WritingCompanion {
  projectId;
  projectPath;
  #access;
  #canUseWriting;
  #snapshot;
  #incompleteSave = false;
  #durable;
  #latest;
  #tail = Promise.resolve();
  #error;
  #closed = false;
  #lifetime = new AbortController();
  #writeEpoch = 0;
  #acceptedEpoch = -1;
  #pendingSaves = 0;
  #reportFailure;
  #unsubscribe;
  #store;
  #owner;
  #applying = false;
  #watchers = /* @__PURE__ */ new Map();
  #pollTimer;
  #reloadTimer;
  #reportedError;
  #conflict;
  #onRecovered;
  constructor(projectPath, snapshot, access, canUseWriting) {
    this.#access = access;
    this.#canUseWriting = canUseWriting;
    this.projectPath = projectPath;
    this.projectId = snapshot.file.projectId;
    this.#snapshot = snapshot;
    this.#durable = snapshot.file;
    this.#latest = normalizeTextSynopses(snapshot.file);
  }
  static async open(projectPath, projectId, access, canUseWriting = () => true) {
    const snapshot = canUseWriting() ? await readWritingSource(projectPath, projectId) : writingSourceSnapshot(projectId, null, null);
    return new WritingCompanion(projectPath, snapshot, access, canUseWriting);
  }
  get hasWriting() {
    return this.#latest.entries.length > 0 || this.#latest.productionCatalog !== null || Object.values(this.#snapshot.canvasFile.documents).some(
      (canvas) => canvas.items.length > 0
    );
  }
  get hasUnsettledWrites() {
    return this.#incompleteSave || !sameWritingFile(this.#latest, this.#durable) || !!this.#error;
  }
  attach(project) {
    return attachWritingFile(project, this.#latest);
  }
  get canRetry() {
    const code = this.#error && typeof this.#error === "object" ? Reflect.get(this.#error, "code") : void 0;
    return code !== "FILE_REVISION_CONFLICT" && code !== "WRITING_SOURCE_CONFLICT" && code !== "WRITING_COMPANION_INVALID";
  }
  get conflictRevision() {
    return this.#conflict?.revision;
  }
  source() {
    return {
      path: path__default.join(this.projectPath, WRITING_COMPANION_PATH),
      format: "chatcut.writing",
      version: 1,
      revision: this.#snapshot.revision,
      pending: this.hasUnsettledWrites,
      ...this.#error ? {
        error: this.#error instanceof Error ? this.#error.message : String(this.#error)
      } : {}
    };
  }
  bind(store, onError = () => {
  }, onRecovered) {
    if (this.#unsubscribe)
      throw new Error("Writing companion is already bound");
    const owner = store.getState();
    if (!owner || owner.projectId !== this.projectId)
      throw new Error("Writing companion has no Project owner");
    this.#store = store;
    this.#owner = owner;
    this.#onRecovered = onRecovered;
    let rollingBack = false;
    let reportedEpoch = -1;
    const report = (project, error) => {
      if (this.#closed || !store.isSessionModel(owner) || reportedEpoch === this.#writeEpoch)
        return;
      reportedEpoch = this.#writeEpoch;
      if (this.canRetry) {
        rollingBack = true;
        try {
          const restored = store.restoreDurableWriting(
            this.#durable,
            project,
            owner
          );
          if (!restored.ok) throw new Error(restored.message, { cause: error });
          this.#latest = this.#durable;
          this.#acceptedEpoch = -1;
        } finally {
          rollingBack = false;
        }
      }
      this.#reportedError = error;
      onError(error);
    };
    this.#reportFailure = report;
    this.#unsubscribe = store.subscribe((project, previous) => {
      if (!store.isSessionModel(owner)) {
        this.#unsubscribe?.();
        this.#stopWatching();
        return;
      }
      if (rollingBack || this.#applying && project && sameWritingFile(projectWritingFile(project), this.#latest) || !project || project.projectId !== this.projectId || project === previous)
        return;
      if (previous && sameWritingFile(
        projectWritingFile(project),
        projectWritingFile(previous)
      ))
        return;
      this.accept(project).catch((error) => report(project, error)).catch(onError);
    });
    const observe = () => {
      void this.refresh().catch((error) => {
        if (this.#closed || !store.isSessionModel(owner)) return;
        if (this.#reportedError instanceof Error && error instanceof Error && this.#reportedError.message === error.message)
          return;
        this.#reportedError = error;
        onError(error);
      });
    };
    const schedule = () => {
      clearTimeout(this.#reloadTimer);
      this.#reloadTimer = setTimeout(observe, 75);
      this.#reloadTimer.unref?.();
    };
    const poll = () => {
      if (this.#closed || !store.isSessionModel(owner)) return;
      if (!this.#canUseWriting()) {
        this.#pollTimer = setTimeout(poll, 2e3);
        this.#pollTimer.unref?.();
        return;
      }
      for (const directory of [
        this.projectPath,
        path__default.join(this.projectPath, "writing")
      ]) {
        if (this.#watchers.has(directory)) continue;
        try {
          const watcher = watch(directory, { persistent: false }, schedule);
          watcher.on("error", (error) => {
            watcher.close();
            this.#watchers.delete(directory);
            if (!this.#reportedError) {
              this.#reportedError = error;
              onError(error);
            }
            schedule();
          });
          this.#watchers.set(directory, watcher);
        } catch (error) {
          if (error.code !== "ENOENT" && !this.#reportedError) {
            this.#reportedError = error;
            onError(error);
          }
        }
      }
      observe();
      this.#pollTimer = setTimeout(poll, 2e3);
      this.#pollTimer.unref?.();
    };
    poll();
  }
  retry(project) {
    const run = this.accept(project);
    void run.catch((error) => this.#reportFailure?.(project, error));
    return run;
  }
  accept(project) {
    if (!this.#canUseWriting())
      return Promise.reject(
        new Error(
          "Writing is available to development environments and internal accounts only."
        )
      );
    if (this.#closed)
      return Promise.reject(new Error("Writing session is closed"));
    const file = projectWritingFile(project);
    if (sameWritingFile(file, this.#latest) && !this.#snapshot.needsRewrite && !this.#incompleteSave && (this.#pendingSaves > 0 || sameWritingFile(file, this.#durable)) && (!this.#error || this.#acceptedEpoch === this.#writeEpoch))
      return this.#tail;
    this.#latest = file;
    const epoch = this.#writeEpoch;
    this.#acceptedEpoch = epoch;
    this.#pendingSaves += 1;
    const run = this.#tail.catch(() => {
    }).then(async () => {
      if (epoch !== this.#writeEpoch) throw this.#error;
      await this.#synchronize(true);
    });
    this.#tail = run.catch((error) => {
      if (epoch === this.#writeEpoch) this.#writeEpoch += 1;
      this.#error = error;
      throw error;
    }).finally(() => {
      this.#pendingSaves -= 1;
    });
    void this.#tail.catch(() => {
    });
    return this.#tail;
  }
  refresh() {
    if (this.#closed || !this.#canUseWriting()) return Promise.resolve();
    const run = this.#tail.catch(() => {
    }).then(() => this.#synchronize(false));
    this.#tail = run.catch((error) => {
      this.#error = error;
      throw error;
    });
    void this.#tail.catch(() => {
    });
    return run.then(() => {
      if (!this.#error && !sameWritingFile(this.#latest, this.#durable)) {
        const project = this.#store?.getState();
        if (project) return this.retry(project);
      }
    });
  }
  resolveConflict(choice, revision) {
    if (!this.#canUseWriting())
      return Promise.reject(
        new Error(
          "Writing is available to development environments and internal accounts only."
        )
      );
    const run = this.#tail.catch(() => {
    }).then(async () => {
      if (!this.#conflict || this.#conflict.revision !== revision)
        throw new Error(
          "Writing conflict changed. Inspect the current source before resolving it."
        );
      const snapshot = await readWritingSource(
        this.projectPath,
        this.projectId
      );
      if (snapshot.revision !== revision) {
        await this.#synchronize(false);
        throw new Error(
          "Writing source changed again. Inspect the current source before resolving it."
        );
      }
      const incoming = snapshot.file;
      const merged = writingFileSchema.parse(
        mergeWritingSource(this.#durable, this.#latest, incoming, choice)
      );
      this.#publish(merged);
      this.#snapshot = snapshot;
      this.#durable = incoming;
      await this.#synchronize(true);
    });
    this.#tail = run.catch((error) => {
      this.#error = error;
      throw error;
    });
    void this.#tail.catch(() => {
    });
    return run;
  }
  #publish(file) {
    this.#lifetime.signal.throwIfAborted();
    if (!this.#canUseWriting())
      throw new Error(
        "Writing is available to development environments and internal accounts only."
      );
    file = normalizeTextSynopses(file);
    const previous = this.#latest;
    this.#latest = file;
    if (!this.#store || !this.#owner) return;
    this.#applying = true;
    try {
      const result = this.#store.replaceWritingFromDisk(file, this.#owner);
      if (!result.ok) throw new Error(result.message);
    } catch (error) {
      this.#latest = previous;
      throw error;
    } finally {
      this.#applying = false;
    }
  }
  async #synchronize(write) {
    if (this.#closed) return;
    if (!this.#canUseWriting()) {
      if (write)
        throw new Error(
          "Writing is available to development environments and internal accounts only."
        );
      return;
    }
    if (this.#owner && !this.#store?.isSessionModel(this.#owner)) {
      this.#stopWatching();
      return;
    }
    await this.#access.withProjectFileAccess(
      path__default.join(this.projectPath, "project.json"),
      async () => {
        if (this.#closed || this.#owner && !this.#store?.isSessionModel(this.#owner))
          return;
        if (!this.#canUseWriting()) {
          if (write)
            throw new Error(
              "Writing is available to development environments and internal accounts only."
            );
          return;
        }
        const target = path__default.join(this.projectPath, WRITING_COMPANION_PATH);
        const snapshot = await readWritingSource(
          this.projectPath,
          this.projectId
        );
        if (!this.#canUseWriting()) {
          if (write)
            throw new Error(
              "Writing is available to development environments and internal accounts only."
            );
          return;
        }
        if (snapshot.writingRevision === null && this.#snapshot.writingRevision !== null)
          throw new WritingCompanionError(
            `Writing source is missing: ${target}. The open writing was preserved.`
          );
        if (snapshot.canvasRevision === null && this.#snapshot.canvasRevision !== null)
          throw new WritingCompanionError(
            `Writing canvas is missing: ${path__default.join(this.projectPath, WRITING_CANVAS_PATH)}. The open canvas was preserved.`
          );
        const revision = snapshot.revision;
        if (this.#closed || this.#owner && !this.#store?.isSessionModel(this.#owner))
          return;
        if (!write && revision === this.#snapshot.revision) {
          if (this.#error && !this.canRetry) this.#recovered();
          return;
        }
        if (revision !== this.#snapshot.revision) {
          const incoming = snapshot.file;
          let merged;
          try {
            merged = writingFileSchema.parse(
              mergeWritingSource(this.#durable, this.#latest, incoming)
            );
          } catch (error) {
            if (error instanceof WritingSourceConflictError)
              this.#conflict = { revision };
            throw error;
          }
          this.#publish(merged);
          this.#snapshot = snapshot;
          this.#durable = incoming;
        }
        if (write && (this.#incompleteSave || this.#snapshot.needsRewrite || !sameWritingFile(this.#latest, this.#durable))) {
          const native = JSON.parse(
            await readFile(path__default.join(this.projectPath, "project.json"), "utf8")
          );
          if (!native || typeof native !== "object" || Reflect.get(native, "id") !== this.projectId && Reflect.get(native, "projectId") !== this.projectId)
            throw new WritingCompanionError(
              "Native Project identity changed before writing could be saved."
            );
          const file = this.#latest;
          await mkdir(path__default.join(this.projectPath, "writing"), {
            recursive: true
          });
          const split = splitWritingFile(file, this.#snapshot.canvasFile);
          const text = JSON.stringify(split.writing, null, 2) + "\n";
          const publishingWriting = this.#snapshot.hasInlineCanvas ? file : split.writing;
          const publishingText = JSON.stringify(publishingWriting, null, 2) + "\n";
          const publishingRevision = contentRevision(publishingText);
          const canvasText = this.#snapshot.canvasRevision !== null || Object.keys(split.canvas.documents).length ? JSON.stringify(split.canvas, null, 2) + "\n" : null;
          const writingRevision = contentRevision(text);
          const canvasRevision = contentRevision(canvasText);
          if (!this.#canUseWriting())
            throw new Error(
              "Writing is available to development environments and internal accounts only."
            );
          this.#incompleteSave = true;
          await writeAtomicFile(target, publishingText, {
            expectedRevision: this.#snapshot.writingRevision,
            signal: this.#lifetime.signal
          });
          this.#durable = joinWritingCanvas(
            publishingWriting,
            this.#snapshot.canvasFile
          );
          this.#snapshot = {
            ...this.#snapshot,
            file: this.#durable,
            writingRevision: publishingRevision,
            revision: sourceRevision(
              publishingRevision,
              this.#snapshot.canvasRevision
            )
          };
          if (canvasText !== null) {
            await writeAtomicFile(
              path__default.join(this.projectPath, WRITING_CANVAS_PATH),
              canvasText,
              {
                expectedRevision: this.#snapshot.canvasRevision,
                signal: this.#lifetime.signal
              }
            );
            this.#snapshot = {
              ...this.#snapshot,
              canvasRevision,
              canvasFile: split.canvas,
              revision: sourceRevision(
                this.#snapshot.writingRevision,
                canvasRevision
              )
            };
          }
          this.#durable = file;
          if (publishingRevision !== writingRevision)
            await writeAtomicFile(target, text, {
              expectedRevision: this.#snapshot.writingRevision,
              signal: this.#lifetime.signal
            });
          this.#snapshot = {
            file,
            writingRevision,
            canvasRevision,
            canvasFile: split.canvas,
            revision: sourceRevision(writingRevision, canvasRevision),
            needsRewrite: false,
            hasInlineCanvas: false
          };
          this.#durable = file;
          this.#incompleteSave = false;
        }
        this.#recovered();
      }
    );
  }
  #recovered() {
    const recovered = this.#error !== void 0;
    this.#error = void 0;
    this.#conflict = void 0;
    this.#reportedError = void 0;
    if (recovered) this.#onRecovered?.();
  }
  #stopWatching() {
    clearTimeout(this.#reloadTimer);
    clearTimeout(this.#pollTimer);
    for (const watcher of this.#watchers.values()) watcher.close();
    this.#watchers.clear();
  }
  async waitForSettled() {
    await this.#tail;
    if (this.#error) throw this.#error;
  }
  async drain(timeoutMs = 1e4) {
    let timer;
    try {
      await Promise.race([
        this.waitForSettled(),
        new Promise((_, reject) => {
          timer = setTimeout(
            () => reject(
              new Error(
                "Writing could not be saved before the Project handover. Your text remains open."
              )
            ),
            Math.max(0, timeoutMs)
          );
        })
      ]);
    } finally {
      clearTimeout(timer);
    }
  }
  close() {
    if (this.#closed) return;
    if (this.hasUnsettledWrites)
      throw new Error("Cannot close unsaved writing");
    this.#closed = true;
    this.#stopWatching();
    this.#unsubscribe?.();
  }
  discard() {
    this.#closed = true;
    this.#lifetime.abort(
      new Error("Writing was discarded for Project deletion")
    );
    this.#stopWatching();
    this.#unsubscribe?.();
  }
}
function normalizeTextSynopses(file) {
  return {
    ...file,
    entries: file.entries.map((entry) => {
      if (entry.kind !== "document" || !isProjectTextDocument(entry.content) || entry.content.synopsis !== "")
        return entry;
      const { synopsis: _synopsis, ...content } = entry.content;
      return { ...entry, content };
    })
  };
}
function parseWritingFile(text, target, projectId) {
  let file;
  try {
    file = writingFileSchema.parse(JSON.parse(text));
  } catch (cause) {
    throw new WritingCompanionError(
      `Invalid writing source ${target}: ${cause instanceof Error ? cause.message : String(cause)}`,
      { cause }
    );
  }
  if (file.projectId !== projectId)
    throw new WritingCompanionError(
      `Writing source belongs to another Project: ${target}`
    );
  return file;
}
function contentRevision(text) {
  return text === null ? null : fileContentRevision(text);
}
function sourceRevision(writingRevision, canvasRevision) {
  return writingRevision === null && canvasRevision === null ? null : fileContentRevision(JSON.stringify([writingRevision, canvasRevision]));
}
function writingSourceSnapshot(projectId, writingText, canvasText, projectPath = "") {
  const writing = writingText === null ? emptyWritingFile(projectId) : parseWritingFile(
    writingText,
    path__default.join(projectPath, WRITING_COMPANION_PATH),
    projectId
  );
  let canvasFile;
  let canvasNormalized = false;
  try {
    const source = canvasText === null ? { format: "chatcut.writing-canvas", version: 1, documents: {} } : JSON.parse(canvasText);
    canvasFile = writingCanvasFileSchema.parse(source);
    canvasNormalized = !isEqual$1(source, canvasFile);
  } catch (cause) {
    throw new WritingCompanionError(
      `Invalid writing canvas ${path__default.join(projectPath, WRITING_CANVAS_PATH)}: ${cause instanceof Error ? cause.message : String(cause)}`,
      { cause }
    );
  }
  const hasInlineCanvas = writing.entries.some(
    (entry) => entry.kind === "document" && isProjectTextDocument(entry.content) && entry.content.body.canvas !== void 0
  );
  const needsRewrite = canvasNormalized || hasInlineCanvas || Object.values(canvasFile.documents).some(
    (canvas) => canvas.items.length === 0
  );
  const file = joinWritingCanvas(writing, canvasFile);
  const writingRevision = contentRevision(writingText);
  const canvasRevision = contentRevision(canvasText);
  return {
    file,
    canvasFile,
    writingRevision,
    canvasRevision,
    revision: sourceRevision(writingRevision, canvasRevision),
    needsRewrite,
    hasInlineCanvas
  };
}
function joinWritingCanvas(writing, canvasFile) {
  return {
    ...writing,
    entries: writing.entries.map((entry) => {
      if (entry.kind !== "document" || !isProjectTextDocument(entry.content) || !Object.hasOwn(canvasFile.documents, entry.id))
        return entry;
      const { canvas: _inlineCanvas, ...body } = entry.content.body;
      const canvas = canvasFile.documents[entry.id];
      return {
        ...entry,
        content: {
          ...entry.content,
          body: {
            ...body,
            ...canvas.items.length ? { canvas } : {}
          }
        }
      };
    })
  };
}
async function readWritingSource(projectPath, projectId) {
  await assertCompanionPath(projectPath);
  const [writingText, canvasText] = await Promise.all(
    [WRITING_COMPANION_PATH, WRITING_CANVAS_PATH].map(async (relative) => {
      const target = path__default.join(projectPath, relative);
      try {
        return await readFile(target, "utf8");
      } catch (cause) {
        if (cause.code === "ENOENT") return null;
        throw new WritingCompanionError(
          `Could not read writing source ${target}: ${cause instanceof Error ? cause.message : String(cause)}`,
          { cause }
        );
      }
    })
  );
  return writingSourceSnapshot(projectId, writingText, canvasText, projectPath);
}
function splitWritingFile(file, previousCanvas) {
  const documents = new Map(
    Object.entries(previousCanvas.documents).filter(
      ([, canvas]) => canvas.items.length
    )
  );
  const writing = {
    ...file,
    entries: file.entries.map((entry) => {
      if (entry.kind !== "document" || !isProjectTextDocument(entry.content))
        return entry;
      const { canvas, ...body } = entry.content.body;
      if (canvas?.items.length) documents.set(entry.id, canvas);
      else documents.delete(entry.id);
      return { ...entry, content: { ...entry.content, body } };
    })
  };
  return {
    writing,
    canvas: {
      format: "chatcut.writing-canvas",
      version: 1,
      documents: Object.fromEntries(documents)
    }
  };
}
async function assertCompanionPath(projectPath) {
  for (const part of [
    path__default.join(projectPath, "writing"),
    path__default.join(projectPath, WRITING_COMPANION_PATH),
    path__default.join(projectPath, WRITING_CANVAS_PATH)
  ]) {
    try {
      if ((await lstat(part)).isSymbolicLink())
        throw new WritingCompanionError(
          "Writing companion paths cannot be symbolic links."
        );
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
}
function remapPixelCapabilityItems(capabilities, references) {
  return capabilities?.map((capability) => {
    const mapped = { ...capability };
    if (capability.trackId !== void 0) {
      const trackId = references.trackId(capability.trackId);
      if (trackId === null) delete mapped.trackId;
      else mapped.trackId = trackId;
    }
    const selection = capability.selection;
    if (selection && "itemId" in selection) {
      mapped.selection = {
        ...selection,
        itemId: references.itemId?.(selection.itemId) ?? selection.itemId,
        assetId: references.assetId?.(selection.assetId) ?? selection.assetId
      };
    }
    return mapped;
  });
}
function remapMaskCapabilityItems(mask, references) {
  if (!mask) return void 0;
  return {
    ...mask,
    ...mapMaskTools(mask, (tool) => {
      if (tool.kind === "reference")
        return {
          ...tool,
          parameters: {
            itemId: references.itemId?.(tool.parameters.itemId) ?? tool.parameters.itemId
          }
        };
      if (tool.kind !== "smart" && tool.kind !== "portrait" && tool.kind !== "depth" || !tool.capability)
        return tool;
      return {
        ...tool,
        capability: remapPixelCapabilityItems(
          [tool.capability],
          references
        )[0]
      };
    })
  };
}
function remapAudioCapabilityItems(capabilities, references) {
  return capabilities?.map((capability) => {
    const mapped = { ...capability };
    if (capability.trackId !== void 0) {
      const trackId = references.trackId(capability.trackId);
      if (trackId === null) delete mapped.trackId;
      else mapped.trackId = trackId;
    }
    return mapped;
  });
}
function withRemappedAudioCapabilities(effect, references) {
  const capabilities = remapAudioCapabilityItems(
    effect.capabilities,
    references
  );
  if (capabilities !== void 0) return { ...effect, capabilities };
  const copy = { ...effect };
  delete copy.capabilities;
  return copy;
}
function remapAssetProperties(properties, assetIdMap) {
  return properties.map((property) => {
    if (isRecord(property) && (property.type === "group" || property.type === "toggle") && Array.isArray(property.properties)) {
      return {
        ...property,
        properties: remapAssetProperties(property.properties, assetIdMap)
      };
    }
    if (!isRecord(property) || !isAssetReferenceProperty(property) || typeof property.defaultValue !== "string")
      return property;
    return {
      ...property,
      defaultValue: assetIdMap.get(property.defaultValue) ?? property.defaultValue
    };
  });
}
function remapPropertyOverrides(overrides, properties, assetIdMap) {
  if (!isRecord(overrides) || !Array.isArray(properties)) return overrides;
  const assetKeys = new Set(
    flattenProperties(properties).flatMap(
      (property) => isRecord(property) && isAssetReferenceProperty(property) && typeof property.key === "string" ? [property.key] : []
    )
  );
  return Object.fromEntries(
    Object.entries(overrides).map(([key, value]) => [
      key,
      assetKeys.has(key) && typeof value === "string" ? assetIdMap.get(value) ?? value : value
    ])
  );
}
function remapAssetReferenceAnimation(animation, properties, assetIdMap) {
  if (!animation || !Array.isArray(properties)) return animation;
  const paths = new Set(
    flattenProperties(properties).flatMap(
      (property) => isRecord(property) && isAssetReferenceProperty(property) ? [`properties.${String(property.key)}`] : []
    )
  );
  return {
    ...animation,
    tracks: Object.fromEntries(
      Object.entries(animation.tracks).map(([path, track]) => [
        path,
        !paths.has(path) ? track : {
          ...track,
          points: track.points.map(
            (point) => typeof point.value === "string" && assetIdMap.has(point.value) ? { ...point, value: assetIdMap.get(point.value) } : point
          )
        }
      ])
    )
  };
}
function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function isAssetReferenceProperty(property) {
  return ["image", "video", "gif", "svg", "timeline", "lut"].includes(
    String(property.type)
  );
}
function flattenProperties(properties) {
  return properties.flatMap(
    (property) => isRecord(property) && (property.type === "group" || property.type === "toggle") && Array.isArray(property.properties) ? flattenProperties(property.properties) : [property]
  );
}
function assetPropertyDefinitions(assetId, assets) {
  const asset = assets[assetId];
  return findBuiltinPixelEffect(assetId)?.properties ?? findBuiltinPixelTransition(assetId)?.properties ?? (asset && "properties" in asset ? asset.properties ?? [] : []);
}
function createProjectFileSession(requireNode, projectFilePath, onChange) {
  const { ProjectFileSession } = requireNode(
    "@chatcut/flux/project/file-session"
  );
  return new ProjectFileSession(projectFilePath, onChange);
}
function createProjectFileAccess(requireNode) {
  const { withProjectFileAccess } = requireNode(
    "@chatcut/flux/project/file-transaction"
  );
  return { withProjectFileAccess };
}
function getProjectFileSaveError(requireNode, error) {
  const { StoredProjectFileTransactionError } = requireNode("@chatcut/flux/project/file-transaction");
  return error instanceof StoredProjectFileTransactionError ? error.saveError : void 0;
}
export {
  getProjectFileSaveError as $,
  readWritingSource as A,
  screenplayRichTextDocumentSchema as B,
  screenplayDocumentSchema as C,
  screenplayElementSchema as D,
  screenplayMacroSchema as E,
  screenplayVocabularySchema as F,
  screenplayPrintProfileSchema as G,
  screenplayTitlePageSchema as H,
  screenplayCanvasSchema as I,
  screenplayParagraphFormatSchema as J,
  compareScreenplayMarks as K,
  isEqual as L,
  projectProductionPlanSchema as M,
  projectCallSheetSchema as N,
  validateProjectDocuments as O,
  projectWritingFile as P,
  sameWritingFile as Q,
  writingFileSchema as R,
  SCREENPLAY_TITLE_PAGE_STYLES as S,
  mergeWritingSource as T,
  attachWritingFile as U,
  WritingSourceConflictError as V,
  WRITING_COMPANION_PATH as W,
  nativeProjectView as X,
  WritingCompanion as Y,
  createProjectFileAccess as Z,
  createProjectFileSession as _,
  syncPackageDirectory as a,
  assertSavedRetainedFile as b,
  captureProjectInventory as c,
  resolveSavedRetainedSource as d,
  copyVerifiedSource as e,
  sha256 as f,
  WRITING_CANVAS_PATH as g,
  hashRegularSource as h,
  assertPackageRelativePath as i,
  writeProjectPackageArchive as j,
  verifyProjectPackageArchive as k,
  extractProjectPackageArchive as l,
  syncPackageParent as m,
  isProjectTextDocument as n,
  remapPixelCapabilityItems as o,
  publishPackageWithoutClobber as p,
  remapMaskCapabilityItems as q,
  readRegularSource as r,
  systemDirectory as s,
  withRemappedAudioCapabilities as t,
  remapAssetProperties as u,
  verifyCapturedInventory as v,
  withPackageDirectory as w,
  remapPropertyOverrides as x,
  remapAssetReferenceAnimation as y,
  assetPropertyDefinitions as z
};
