import { randomUUID, createHash } from "node:crypto";
import { promises, readFileSync, renameSync } from "node:fs";
const fileWriteStages = /* @__PURE__ */ new WeakMap();
function isFileWriteStage(value) {
  return value === "codex_policy_publish" || value === "workspace_skill_publish";
}
function readFileWriteStage(error) {
  const seen = /* @__PURE__ */ new Set();
  const visit = (value) => {
    if (!value || typeof value !== "object") return void 0;
    const object = value;
    if (seen.has(object)) return void 0;
    seen.add(object);
    const remembered = fileWriteStages.get(object);
    if (remembered) return remembered;
    let stage;
    try {
      stage = Reflect.get(object, "stage");
    } catch {
      stage = void 0;
    }
    if (isFileWriteStage(stage)) return stage;
    let nestedErrors;
    try {
      nestedErrors = Reflect.get(object, "errors");
    } catch {
      nestedErrors = void 0;
    }
    try {
      if (Array.isArray(nestedErrors)) {
        for (const nested of nestedErrors) {
          const nestedStage = visit(nested);
          if (nestedStage) return nestedStage;
        }
      }
    } catch {
    }
    let cause;
    try {
      cause = Reflect.get(object, "cause");
    } catch {
      cause = void 0;
    }
    return visit(cause);
  };
  return visit(error);
}
let reporter;
function setFileWriteErrorReporter(next) {
  reporter = next;
}
function reportFileWriteError(failure) {
  try {
    const safeFailure = isFileWriteStage(failure.stage) ? failure : {
      error: failure.error,
      sourcePath: failure.sourcePath,
      destinationPath: failure.destinationPath,
      operation: failure.operation
    };
    if (safeFailure.stage && safeFailure.error && typeof safeFailure.error === "object") {
      fileWriteStages.set(safeFailure.error, safeFailure.stage);
      try {
        Reflect.set(safeFailure.error, "stage", safeFailure.stage);
      } catch {
      }
    }
    reporter?.(safeFailure);
  } catch {
  }
}
function isErrorWithCode(error) {
  return error instanceof Error && "code" in error;
}
const { readFile, rename, unlink, writeFile } = promises;
const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
const ATOMIC_RENAME_RETRY_DELAYS_MS = [25, 100, 250];
function fileContentRevision(contents) {
  return createHash("sha256").update(contents).digest("hex");
}
class FileRevisionConflictError extends Error {
  constructor(path, expectedRevision, actualRevision) {
    super(
      `File changed since it was loaded: ${path}. Read the current file and reapply your edit.`
    );
    this.path = path;
    this.expectedRevision = expectedRevision;
    this.actualRevision = actualRevision;
    this.name = "FileRevisionConflictError";
  }
  code = "FILE_REVISION_CONFLICT";
}
async function writeAtomicFile(destination, contents, guard, diagnostics) {
  guard?.signal?.throwIfAborted();
  const bytes = Buffer.from(contents);
  let current = null;
  try {
    current = await readFile(destination);
  } catch (error) {
    if (!isErrorWithCode(error) || error.code !== "ENOENT") throw error;
  }
  guard?.signal?.throwIfAborted();
  if (guard) assertRevision(destination, current, guard.expectedRevision);
  if (current?.equals(bytes)) return;
  const temporary = `${destination}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, bytes, { mode: 384, signal: guard?.signal });
    for (const retryDelay of [0, ...ATOMIC_RENAME_RETRY_DELAYS_MS]) {
      if (retryDelay > 0) await delay(retryDelay);
      guard?.signal?.throwIfAborted();
      try {
        if (guard) {
          let latest = null;
          try {
            latest = readFileSync(destination);
          } catch (error) {
            if (!isErrorWithCode(error) || error.code !== "ENOENT") throw error;
          }
          assertRevision(destination, latest, guard.expectedRevision);
          renameSync(temporary, destination);
        } else await rename(temporary, destination);
        return;
      } catch (error) {
        if (!isErrorWithCode(error) || typeof error.code !== "string" || !["EACCES", "EBUSY", "EPERM"].includes(error.code) || retryDelay === ATOMIC_RENAME_RETRY_DELAYS_MS.at(-1)) {
          reportFileWriteError({
            error,
            operation: "rename",
            sourcePath: temporary,
            destinationPath: destination,
            stage: diagnostics?.stage
          });
          throw error;
        }
      }
    }
  } finally {
    await unlink(temporary).catch(() => void 0);
  }
}
function assertRevision(destination, contents, expectedRevision) {
  const actualRevision = contents === null ? null : fileContentRevision(contents);
  if (actualRevision !== expectedRevision)
    throw new FileRevisionConflictError(
      destination,
      expectedRevision,
      actualRevision
    );
}
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
export {
  FileRevisionConflictError as F,
  isErrorWithCode as a,
  isFileWriteStage as b,
  readFileWriteStage as c,
  fileContentRevision as f,
  isRecord as i,
  reportFileWriteError as r,
  setFileWriteErrorReporter as s,
  writeAtomicFile as w
};
