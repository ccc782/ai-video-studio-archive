import { t as getGifMetadataFromBytes, o as detectImageTypeFromBytes, u as detectFileType, v as getSvgDimensions, w as videoAssetDurationInSeconds, x as readImportMediaProbe, y as detectFileTypeWithoutHeader, z as getCanonicalImageType, s as startDesktopTranscription, A as retainLocalProjectFile, B as clearFileCopyProgress, C as persistFileAssetFieldsFromBlob } from "./file-copy-progress-BN-9STAb.js";
import { dx as createMemoryAssetPlacement, m3 as getMemoryAssetDefaultName, fk as readMediaFile, m4 as getResolutionCategory, ab as probeVideo, m5 as probeAudio, m6 as libraryKindOf, jz as sourceFromLibraryFile, jA as importManagedResources, d_ as isSensitiveFileSourceName, iY as removePendingAsset, m7 as inferCategoryFromMime, m8 as addPendingAssets, m9 as addPendingAsset, ma as getLocalProjectAsset, e1 as getPendingAsset, mb as setPendingAssetDuration, mc as getLocalProjectAssets, md as updateLocalProjectAsset, me as retainPendingThumbnailForPromotion, jB as insertLocalProjectAsset } from "./app-layout-DcAoVnas.js";
import { E as getDesktopBridge, g7 as AssetSourceSupersededError, n9 as isMemoryMediaFileAssetModel, gf as readMemoryAssetRemote, hw as convertSecondsToMicroseconds, eN as convertNumberToSeconds, g as convertNumberToMilliseconds, tA as setAssetPreviewBlob, s as subtract, e8 as captureOperationalError, em as toast, i as i18n, e7 as getCurrentLocalProjectSession, fA as logDesktopTelemetry, fO as clearAssetSourceUrl, g4 as isMemoryFileAssetModel, ft as convertMicrosecondsToSeconds, fL as ingest, fx as captureException, fw as getLocalProjectStore, ss as registerLocalProjectBackgroundWork } from "./index-B3mT3MQl.js";
import { g as getRemoteAssetSourceVersion } from "./source-version-CSYD67P1.js";
import { m as mergeSourceManifest } from "./source-manifest-CJklgJ_o.js";
const CONTENT_IDENTITY_SAMPLE_BYTES = 1024 * 1024;
function contentIdentitySampleRanges(size) {
  if (!Number.isSafeInteger(size) || size < 0) {
    throw new Error("Invalid content size");
  }
  if (size > CONTENT_IDENTITY_SAMPLE_BYTES * 2) {
    return [
      { length: CONTENT_IDENTITY_SAMPLE_BYTES, position: 0 },
      {
        length: CONTENT_IDENTITY_SAMPLE_BYTES,
        position: size - CONTENT_IDENTITY_SAMPLE_BYTES
      }
    ];
  }
  return size > 0 ? [{ length: size, position: 0 }] : [];
}
function contentIdentitySizeBytes(size) {
  if (!Number.isSafeInteger(size) || size < 0) {
    throw new Error("Invalid content size");
  }
  const bytes = new Uint8Array(8);
  new DataView(bytes.buffer).setBigUint64(0, BigInt(size), false);
  return bytes;
}
async function computeBlobContentIdentity(blob, mode = "sampled") {
  if (mode === "full") {
    return hexDigest(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer()));
  }
  const ranges = contentIdentitySampleRanges(blob.size);
  const total = 8 + ranges.reduce((size, range) => size + range.length, 0);
  const samples = new Uint8Array(total);
  samples.set(contentIdentitySizeBytes(blob.size));
  let offset = 8;
  for (const range of ranges) {
    const bytes = new Uint8Array(await blob.slice(range.position, range.position + range.length).arrayBuffer());
    samples.set(bytes, offset);
    offset += bytes.length;
  }
  return hexDigest(await crypto.subtle.digest("SHA-256", samples));
}
function hexDigest(digest) {
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
class AddFileToLibraryError extends Error {
  details;
  constructor(message, details) {
    super(message);
    this.name = "AddFileToLibraryError";
    this.details = details;
  }
}
function createAddFileToLibraryError({
  decodability,
  detected,
  file,
  filename,
  message,
  reason
}) {
  return new AddFileToLibraryError(`${filename}: ${message}`, {
    decodabilityCodec: decodability?.codec,
    decodabilitySupported: decodability?.supported,
    detectedCategory: detected.category,
    detectedType: detected.type,
    extension: getFileExtension(filename),
    fileSizeBytes: file.size,
    filename,
    mimeType: file.type || void 0,
    reason
  });
}
function getAddFileToLibraryErrorTrackingProperties(error) {
  if (!(error instanceof AddFileToLibraryError)) return {};
  return compactTrackingProperties({
    upload_decodability_codec: error.details.decodabilityCodec ?? void 0,
    upload_decodability_supported: error.details.decodabilitySupported,
    upload_detected_category: error.details.detectedCategory,
    upload_detected_type: error.details.detectedType,
    upload_failure_reason: error.details.reason,
    upload_file_extension: error.details.extension,
    upload_file_size_bytes: error.details.fileSizeBytes,
    upload_mime_type: error.details.mimeType
  });
}
function getFileExtension(filename) {
  const basename = filename.split(/[\\/]/).pop() ?? filename;
  const dotIndex = basename.lastIndexOf(".");
  if (dotIndex <= 0 || dotIndex === basename.length - 1) return void 0;
  return basename.slice(dotIndex + 1).toLowerCase();
}
function compactTrackingProperties(properties) {
  return Object.fromEntries(Object.entries(properties).filter((entry) => entry[1] !== void 0));
}
async function computeContentSha256(blob, localPath, signal, onLocalFileHash) {
  signal?.throwIfAborted();
  const path = localPath || (blob instanceof File ? getDesktopBridge().assets.getLocalPath(blob) : "");
  if (path) {
    const result = await getDesktopBridge().assets.hashLocalFile({
      localPath: path
    });
    signal?.throwIfAborted();
    if (!result.ok) throw Object.assign(new Error(result.message), {
      code: result.errorCode
    });
    onLocalFileHash?.(result);
    return result.contentSha256;
  }
  const contentSha256 = await computeBlobContentIdentity(blob);
  signal?.throwIfAborted();
  return contentSha256;
}
const defaultErrorConfig = {
  withStackTrace: false
};
const createNeverThrowError = (message, result, config = defaultErrorConfig) => {
  const data = result.isOk() ? { type: "Ok", value: result.value } : { type: "Err", value: result.error };
  const maybeStack = config.withStackTrace ? new Error().stack : void 0;
  return {
    data,
    message,
    stack: maybeStack
  };
};
function __awaiter(thisArg, _arguments, P, generator) {
  function adopt(value) {
    return value instanceof P ? value : new P(function(resolve) {
      resolve(value);
    });
  }
  return new (P || (P = Promise))(function(resolve, reject) {
    function fulfilled(value) {
      try {
        step(generator.next(value));
      } catch (e) {
        reject(e);
      }
    }
    function rejected(value) {
      try {
        step(generator["throw"](value));
      } catch (e) {
        reject(e);
      }
    }
    function step(result) {
      result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected);
    }
    step((generator = generator.apply(thisArg, [])).next());
  });
}
function __values(o) {
  var s = typeof Symbol === "function" && Symbol.iterator, m = s && o[s], i = 0;
  if (m) return m.call(o);
  if (o && typeof o.length === "number") return {
    next: function() {
      if (o && i >= o.length) o = void 0;
      return { value: o && o[i++], done: !o };
    }
  };
  throw new TypeError(s ? "Object is not iterable." : "Symbol.iterator is not defined.");
}
function __await(v) {
  return this instanceof __await ? (this.v = v, this) : new __await(v);
}
function __asyncGenerator(thisArg, _arguments, generator) {
  if (!Symbol.asyncIterator) throw new TypeError("Symbol.asyncIterator is not defined.");
  var g = generator.apply(thisArg, _arguments || []), i, q = [];
  return i = Object.create((typeof AsyncIterator === "function" ? AsyncIterator : Object).prototype), verb("next"), verb("throw"), verb("return", awaitReturn), i[Symbol.asyncIterator] = function() {
    return this;
  }, i;
  function awaitReturn(f) {
    return function(v) {
      return Promise.resolve(v).then(f, reject);
    };
  }
  function verb(n, f) {
    if (g[n]) {
      i[n] = function(v) {
        return new Promise(function(a, b) {
          q.push([n, v, a, b]) > 1 || resume(n, v);
        });
      };
      if (f) i[n] = f(i[n]);
    }
  }
  function resume(n, v) {
    try {
      step(g[n](v));
    } catch (e) {
      settle(q[0][3], e);
    }
  }
  function step(r) {
    r.value instanceof __await ? Promise.resolve(r.value.v).then(fulfill, reject) : settle(q[0][2], r);
  }
  function fulfill(value) {
    resume("next", value);
  }
  function reject(value) {
    resume("throw", value);
  }
  function settle(f, v) {
    if (f(v), q.shift(), q.length) resume(q[0][0], q[0][1]);
  }
}
function __asyncDelegator(o) {
  var i, p;
  return i = {}, verb("next"), verb("throw", function(e) {
    throw e;
  }), verb("return"), i[Symbol.iterator] = function() {
    return this;
  }, i;
  function verb(n, f) {
    i[n] = o[n] ? function(v) {
      return (p = !p) ? { value: __await(o[n](v)), done: false } : f ? f(v) : v;
    } : f;
  }
}
function __asyncValues(o) {
  if (!Symbol.asyncIterator) throw new TypeError("Symbol.asyncIterator is not defined.");
  var m = o[Symbol.asyncIterator], i;
  return m ? m.call(o) : (o = typeof __values === "function" ? __values(o) : o[Symbol.iterator](), i = {}, verb("next"), verb("throw"), verb("return"), i[Symbol.asyncIterator] = function() {
    return this;
  }, i);
  function verb(n) {
    i[n] = o[n] && function(v) {
      return new Promise(function(resolve, reject) {
        v = o[n](v), settle(resolve, reject, v.done, v.value);
      });
    };
  }
  function settle(resolve, reject, d, v) {
    Promise.resolve(v).then(function(v2) {
      resolve({ value: v2, done: d });
    }, reject);
  }
}
typeof SuppressedError === "function" ? SuppressedError : function(error, suppressed, message) {
  var e = new Error(message);
  return e.name = "SuppressedError", e.error = error, e.suppressed = suppressed, e;
};
class ResultAsync {
  constructor(res) {
    this._promise = res;
  }
  static fromSafePromise(promise) {
    const newPromise = promise.then((value) => new Ok(value));
    return new ResultAsync(newPromise);
  }
  static fromPromise(promise, errorFn) {
    const newPromise = promise.then((value) => new Ok(value)).catch((e) => new Err(errorFn(e)));
    return new ResultAsync(newPromise);
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  static fromThrowable(fn, errorFn) {
    return (...args) => {
      return new ResultAsync((() => __awaiter(this, void 0, void 0, function* () {
        try {
          return new Ok(yield fn(...args));
        } catch (error) {
          return new Err(errorFn ? errorFn(error) : error);
        }
      }))());
    };
  }
  static combine(asyncResultList) {
    return combineResultAsyncList(asyncResultList);
  }
  static combineWithAllErrors(asyncResultList) {
    return combineResultAsyncListWithAllErrors(asyncResultList);
  }
  map(f) {
    return new ResultAsync(this._promise.then((res) => __awaiter(this, void 0, void 0, function* () {
      if (res.isErr()) {
        return new Err(res.error);
      }
      return new Ok(yield f(res.value));
    })));
  }
  andThrough(f) {
    return new ResultAsync(this._promise.then((res) => __awaiter(this, void 0, void 0, function* () {
      if (res.isErr()) {
        return new Err(res.error);
      }
      const newRes = yield f(res.value);
      if (newRes.isErr()) {
        return new Err(newRes.error);
      }
      return new Ok(res.value);
    })));
  }
  andTee(f) {
    return new ResultAsync(this._promise.then((res) => __awaiter(this, void 0, void 0, function* () {
      if (res.isErr()) {
        return new Err(res.error);
      }
      try {
        yield f(res.value);
      } catch (e) {
      }
      return new Ok(res.value);
    })));
  }
  orTee(f) {
    return new ResultAsync(this._promise.then((res) => __awaiter(this, void 0, void 0, function* () {
      if (res.isOk()) {
        return new Ok(res.value);
      }
      try {
        yield f(res.error);
      } catch (e) {
      }
      return new Err(res.error);
    })));
  }
  mapErr(f) {
    return new ResultAsync(this._promise.then((res) => __awaiter(this, void 0, void 0, function* () {
      if (res.isOk()) {
        return new Ok(res.value);
      }
      return new Err(yield f(res.error));
    })));
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/explicit-module-boundary-types
  andThen(f) {
    return new ResultAsync(this._promise.then((res) => {
      if (res.isErr()) {
        return new Err(res.error);
      }
      const newValue = f(res.value);
      return newValue instanceof ResultAsync ? newValue._promise : newValue;
    }));
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/explicit-module-boundary-types
  orElse(f) {
    return new ResultAsync(this._promise.then((res) => __awaiter(this, void 0, void 0, function* () {
      if (res.isErr()) {
        return f(res.error);
      }
      return new Ok(res.value);
    })));
  }
  match(ok2, _err) {
    return this._promise.then((res) => res.match(ok2, _err));
  }
  unwrapOr(t) {
    return this._promise.then((res) => res.unwrapOr(t));
  }
  /**
   * @deprecated will be removed in 9.0.0.
   *
   * You can use `safeTry` without this method.
   * @example
   * ```typescript
   * safeTry(async function* () {
   *   const okValue = yield* yourResult
   * })
   * ```
   * Emulates Rust's `?` operator in `safeTry`'s body. See also `safeTry`.
   */
  safeUnwrap() {
    return __asyncGenerator(this, arguments, function* safeUnwrap_1() {
      return yield __await(yield __await(yield* __asyncDelegator(__asyncValues(yield __await(this._promise.then((res) => res.safeUnwrap()))))));
    });
  }
  // Makes ResultAsync implement PromiseLike<Result>
  then(successCallback, failureCallback) {
    return this._promise.then(successCallback, failureCallback);
  }
  [Symbol.asyncIterator]() {
    return __asyncGenerator(this, arguments, function* _a() {
      const result = yield __await(this._promise);
      if (result.isErr()) {
        yield yield __await(errAsync(result.error));
      }
      return yield __await(result.value);
    });
  }
}
function errAsync(err2) {
  return new ResultAsync(Promise.resolve(new Err(err2)));
}
const combineResultList = (resultList) => {
  let acc = ok([]);
  for (const result of resultList) {
    if (result.isErr()) {
      acc = err(result.error);
      break;
    } else {
      acc.map((list) => list.push(result.value));
    }
  }
  return acc;
};
const combineResultAsyncList = (asyncResultList) => ResultAsync.fromSafePromise(Promise.all(asyncResultList)).andThen(combineResultList);
const combineResultListWithAllErrors = (resultList) => {
  let acc = ok([]);
  for (const result of resultList) {
    if (result.isErr() && acc.isErr()) {
      acc.error.push(result.error);
    } else if (result.isErr() && acc.isOk()) {
      acc = err([result.error]);
    } else if (result.isOk() && acc.isOk()) {
      acc.value.push(result.value);
    }
  }
  return acc;
};
const combineResultAsyncListWithAllErrors = (asyncResultList) => ResultAsync.fromSafePromise(Promise.all(asyncResultList)).andThen(combineResultListWithAllErrors);
var Result;
(function(Result2) {
  function fromThrowable(fn, errorFn) {
    return (...args) => {
      try {
        const result = fn(...args);
        return ok(result);
      } catch (e) {
        return err(errorFn ? errorFn(e) : e);
      }
    };
  }
  Result2.fromThrowable = fromThrowable;
  function combine(resultList) {
    return combineResultList(resultList);
  }
  Result2.combine = combine;
  function combineWithAllErrors(resultList) {
    return combineResultListWithAllErrors(resultList);
  }
  Result2.combineWithAllErrors = combineWithAllErrors;
})(Result || (Result = {}));
function ok(value) {
  return new Ok(value);
}
function err(err2) {
  return new Err(err2);
}
class Ok {
  constructor(value) {
    this.value = value;
  }
  isOk() {
    return true;
  }
  isErr() {
    return !this.isOk();
  }
  map(f) {
    return ok(f(this.value));
  }
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  mapErr(_f) {
    return ok(this.value);
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/explicit-module-boundary-types
  andThen(f) {
    return f(this.value);
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/explicit-module-boundary-types
  andThrough(f) {
    return f(this.value).map((_value) => this.value);
  }
  andTee(f) {
    try {
      f(this.value);
    } catch (e) {
    }
    return ok(this.value);
  }
  orTee(_f) {
    return ok(this.value);
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/explicit-module-boundary-types
  orElse(_f) {
    return ok(this.value);
  }
  asyncAndThen(f) {
    return f(this.value);
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/explicit-module-boundary-types
  asyncAndThrough(f) {
    return f(this.value).map(() => this.value);
  }
  asyncMap(f) {
    return ResultAsync.fromSafePromise(f(this.value));
  }
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  unwrapOr(_v) {
    return this.value;
  }
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  match(ok2, _err) {
    return ok2(this.value);
  }
  safeUnwrap() {
    const value = this.value;
    return (function* () {
      return value;
    })();
  }
  _unsafeUnwrap(_) {
    return this.value;
  }
  _unsafeUnwrapErr(config) {
    throw createNeverThrowError("Called `_unsafeUnwrapErr` on an Ok", this, config);
  }
  // eslint-disable-next-line @typescript-eslint/no-this-alias, require-yield
  *[Symbol.iterator]() {
    return this.value;
  }
}
class Err {
  constructor(error) {
    this.error = error;
  }
  isOk() {
    return false;
  }
  isErr() {
    return !this.isOk();
  }
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  map(_f) {
    return err(this.error);
  }
  mapErr(f) {
    return err(f(this.error));
  }
  andThrough(_f) {
    return err(this.error);
  }
  andTee(_f) {
    return err(this.error);
  }
  orTee(f) {
    try {
      f(this.error);
    } catch (e) {
    }
    return err(this.error);
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/explicit-module-boundary-types
  andThen(_f) {
    return err(this.error);
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/explicit-module-boundary-types
  orElse(f) {
    return f(this.error);
  }
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  asyncAndThen(_f) {
    return errAsync(this.error);
  }
  asyncAndThrough(_f) {
    return errAsync(this.error);
  }
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  asyncMap(_f) {
    return errAsync(this.error);
  }
  unwrapOr(v) {
    return v;
  }
  match(_ok, err2) {
    return err2(this.error);
  }
  safeUnwrap() {
    const error = this.error;
    return (function* () {
      yield err(error);
      throw new Error("Do not use this generator out of `safeTry`");
    })();
  }
  _unsafeUnwrap(config) {
    throw createNeverThrowError("Called `_unsafeUnwrap` on an Err", this, config);
  }
  _unsafeUnwrapErr(_) {
    return this.error;
  }
  *[Symbol.iterator]() {
    const self = this;
    yield self;
    return self;
  }
}
Result.fromThrowable;
async function ensureAssetMaterialized(asset, projectId) {
  if (!isMemoryMediaFileAssetModel(asset)) return null;
  const remote = readMemoryAssetRemote(asset);
  const sourceVersion = getRemoteAssetSourceVersion({
    contentSha256: asset.contentSha256,
    remoteFileKey: remote?.fileKey,
    remoteUrl: remote?.url
  });
  const result = await getDesktopBridge().assets.ensureLocalSource({
    assetId: asset.id,
    filename: asset.filename,
    projectId,
    remoteUrl: remote?.url,
    ...sourceVersion ? {
      sourceVersion
    } : {}
  });
  if (result.ok) return result.url;
  if (!remote) return null;
  if (result.reason === "missing" || result.reason === "no_source" || result.reason === "not_recorded") {
    return null;
  }
  if (result.reason === "superseded") {
    throw new AssetSourceSupersededError(result.message);
  }
  throw new Error(result.message);
}
async function readAssetBlob(assetId, signal) {
  signal?.throwIfAborted();
  const source = await getDesktopBridge().assets.resolveLocalSource(assetId);
  signal?.throwIfAborted();
  if (!source.ok && source.reason === "superseded") throw new DOMException(source.message, "AbortError");
  const url = source.ok ? source.url : null;
  if (!url) return void 0;
  const response = await fetch(url, {
    signal
  });
  if (!response.ok) return void 0;
  return response.blob();
}
async function writeAssetBlob(input) {
  const electron = getDesktopBridge();
  const result = await electron.assets.persistBytes({
    assetId: input.assetId,
    bytes: new Uint8Array(await input.blob.arrayBuffer()),
    filename: input.filename,
    projectId: input.projectId
  });
  if (!result.ok) throw new Error(result.message);
  return result.url;
}
async function storeAssetBytes(input) {
  try {
    const existing = await getDesktopBridge().assets.resolveLocalSource(input.assetId);
    if (existing.ok) {
      return ok(existing.url);
    }
    if (existing.reason === "superseded") {
      return err({
        cause: new AssetSourceSupersededError(),
        kind: "superseded"
      });
    }
    const url = await writeAssetBlob(input);
    return ok(url);
  } catch (cause) {
    return err({
      cause,
      kind: "write_failed"
    });
  }
}
async function readAssetContentSha256(assetId) {
  return getDesktopBridge().assets.getLocalContentSha256(assetId);
}
function makeAudioAsset({
  assetId,
  durationInSeconds,
  file,
  filename,
  mediaInfo,
  projectId,
  sizeBytes
}) {
  const asset = {
    duration: convertSecondsToMicroseconds(durationInSeconds),
    filename,
    id: assetId,
    mediaInfo,
    mimeType: file.type,
    path: "",
    ...createMemoryAssetPlacement(getMemoryAssetDefaultName({
      filename,
      id: assetId
    })),
    projectId,
    sizeBytes,
    type: "audio"
  };
  return asset;
}
async function makeGifAsset({
  assetId,
  dimensions,
  file,
  filename,
  projectId
}) {
  const meta = await file.arrayBuffer().then((bytes) => getGifMetadataFromBytes(new Uint8Array(bytes))).catch(() => null);
  const durationInSeconds = convertNumberToSeconds(meta?.durationInSeconds ?? 3);
  const gifFps = meta?.fps ?? null;
  const asset = {
    duration: convertSecondsToMicroseconds(durationInSeconds),
    filename,
    height: dimensions.height,
    id: assetId,
    metadata: gifFps == null ? void 0 : mergeSourceManifest(void 0, {
      fps: gifFps
    }),
    mimeType: file.type,
    path: "",
    ...createMemoryAssetPlacement(getMemoryAssetDefaultName({
      filename,
      id: assetId
    })),
    projectId,
    sizeBytes: file.size,
    type: "gif",
    width: dimensions.width
  };
  return asset;
}
async function makeImageAsset({
  assetId,
  dimensions,
  file,
  filename,
  projectId
}) {
  const header = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const detectedImageType = detectImageTypeFromBytes(header);
  const asset = {
    filename,
    height: dimensions.height,
    id: assetId,
    mimeType: detectedImageType?.mimeType ?? file.type,
    path: "",
    ...createMemoryAssetPlacement(getMemoryAssetDefaultName({
      filename,
      id: assetId
    })),
    projectId,
    sizeBytes: file.size,
    type: "image",
    width: dimensions.width
  };
  return asset;
}
async function makeSvgAsset({
  assetId,
  dimensions,
  file,
  filename,
  projectId
}) {
  const asset = {
    filename,
    height: dimensions.height,
    id: assetId,
    mimeType: file.type || "image/svg+xml",
    path: "",
    ...createMemoryAssetPlacement(getMemoryAssetDefaultName({
      filename,
      id: assetId
    })),
    projectId,
    sizeBytes: file.size,
    type: "svg",
    width: dimensions.width
  };
  return asset;
}
function makeVideoAsset({
  assetId,
  dimensions,
  durationInSeconds,
  file,
  filename,
  mediaInfo,
  hasAudio,
  projectId,
  resolution,
  videoFps
}) {
  const asset = {
    duration: convertSecondsToMicroseconds(durationInSeconds),
    filename,
    fps: videoFps ?? null,
    hasAudio,
    height: dimensions.height,
    id: assetId,
    mediaInfo,
    mimeType: file.type,
    path: "",
    ...createMemoryAssetPlacement(getMemoryAssetDefaultName({
      filename,
      id: assetId
    })),
    projectId,
    sizeBytes: file.size,
    type: "video",
    width: dimensions.width
  };
  return asset;
}
const makeFileAsset = async ({
  assetId: assetIdFromCaller,
  localPath,
  file,
  filename,
  projectId,
  videoHasNoAudioTrack = false
}) => {
  const assetId = assetIdFromCaller ?? crypto.randomUUID();
  if (!localPath) {
    const stored = await storeAssetBytes({
      assetId,
      projectId,
      blob: file,
      filename
    });
    if (stored.isErr()) {
      throw stored.error.cause instanceof Error ? stored.error.cause : new Error("Failed to persist the asset source locally");
    }
  }
  const fileType = await detectFileType(file, filename);
  if (fileType.category === "image") {
    if (fileType.type === "svg") {
      const dimensions2 = fileType.dimensions ?? getSvgDimensions(await file.text());
      return {
        asset: await makeSvgAsset({
          assetId,
          dimensions: dimensions2,
          file,
          filename,
          projectId
        })
      };
    }
    const dimensions = fileType.dimensions ?? await readMediaFile(file, new Image(), {
      readyEvent: "load",
      timeoutMs: 15e3
    }, (image) => ({
      height: image.naturalHeight,
      width: image.naturalWidth
    }));
    if (fileType.type === "gif") {
      return {
        asset: await makeGifAsset({
          assetId,
          dimensions,
          file,
          filename,
          projectId
        })
      };
    }
    return {
      asset: await makeImageAsset({
        assetId,
        dimensions,
        file,
        filename,
        projectId
      })
    };
  }
  if (file.type === "image/svg+xml") {
    const svgText = await file.text();
    const dimensions = getSvgDimensions(svgText);
    return {
      asset: await makeSvgAsset({
        assetId,
        dimensions,
        file,
        filename,
        projectId
      })
    };
  }
  if (fileType.category === "video" || fileType.category === "audio" || fileType.category === "unknown") {
    const metadata = await probeDesktopMedia(assetId, file, fileType.category, localPath);
    const hasVideoTrack = metadata.video !== null;
    const hasAudio = !videoHasNoAudioTrack && metadata.audio !== null && (!hasVideoTrack || metadata.audio.codec !== void 0 || metadata.audio.channels !== null);
    if (!hasVideoTrack && hasAudio) {
      const audio = metadata.audio;
      if (!audio) throw new Error("No audio track found in media file");
      const meta = {
        audioStartOffsetInSeconds: audio.startTimeInSeconds,
        audioStreamDurationInSeconds: audio.durationInSeconds,
        channels: audio.channels ?? 2,
        mediaInfo: metadata.mediaInfo,
        durationInSeconds: convertNumberToSeconds(metadata.durationInSeconds),
        sampleRate: audio.sampleRate ?? 48e3
      };
      return {
        asset: makeAudioAsset({
          assetId,
          durationInSeconds: meta.durationInSeconds,
          file,
          filename,
          mediaInfo: meta.mediaInfo,
          projectId,
          sizeBytes: file.size
        })
      };
    }
    if (hasVideoTrack) {
      const video = metadata.video;
      if (!video) throw new Error("No video track found in media file");
      const meta = {
        audioChannels: metadata.audio?.channels ?? null,
        audioCodec: metadata.audio === null ? null : metadata.audio.codec,
        audioSampleRate: metadata.audio?.sampleRate ?? null,
        audioStartOffsetInSeconds: metadata.audio?.startTimeInSeconds ?? null,
        audioStreamDurationInSeconds: metadata.audio?.durationInSeconds ?? null,
        codec: video.codec,
        durationInSeconds: metadata.durationInSeconds,
        fps: video.fps,
        hasAudio,
        height: video.height,
        mimeType: file.type || "video/mp4",
        mediaInfo: metadata.mediaInfo,
        resolution: getResolutionCategory(video.height),
        timecodeStartInSeconds: video.timecodeStartInSeconds,
        videoStreamDurationInSeconds: video.durationInSeconds,
        width: video.width
      };
      const asset = makeVideoAsset({
        assetId,
        dimensions: {
          height: meta.height,
          width: meta.width
        },
        durationInSeconds: videoAssetDurationInSeconds(meta),
        file,
        filename,
        hasAudio: meta.hasAudio,
        mediaInfo: meta.mediaInfo,
        projectId,
        resolution: meta.resolution,
        videoFps: meta.fps ?? null
      });
      return {
        asset,
        videoFps: meta.fps ?? void 0
      };
    }
    throw new Error("No video or audio track found in media file");
  }
  throw new Error("Unknown asset type");
};
async function probeDesktopMedia(assetId, file, category, localPath) {
  const api = getDesktopBridge();
  const path = localPath || (file instanceof File ? api.assets.getLocalPath(file) : "");
  const nativeProbe = await readImportMediaProbe(assetId, path);
  const isAudio = nativeProbe?.ok ? nativeProbe.video === null && nativeProbe.audio !== null : category === "audio" || file.type.toLowerCase().startsWith("audio/");
  if (nativeProbe?.ok && nativeProbe.durationInSeconds > 0) {
    try {
      const fluxProbe = isAudio ? await probeAudioBlob(file, path) : videoMetadataToImportProbe(await probeVideo(file, path));
      return {
        ...fluxProbe,
        audio: nativeProbe.audio,
        durationInSeconds: nativeProbe.durationInSeconds,
        video: nativeProbe.video && fluxProbe.video ? {
          ...nativeProbe.video,
          width: fluxProbe.video.width,
          height: fluxProbe.video.height
        } : nativeProbe.video
      };
    } catch {
      return nativeProbe;
    }
  }
  if (path) {
    return isAudio ? probeAudioBlob(file, path) : videoMetadataToImportProbe(await probeVideo(file, path));
  }
  if (isAudio) {
    try {
      return await probeAudioBlob(file);
    } catch {
      if (nativeProbe?.ok) return nativeProbe;
    }
  }
  if (category !== "audio") {
    try {
      return videoMetadataToImportProbe(await probeVideo(file));
    } catch {
    }
  }
  if (nativeProbe?.ok) return nativeProbe;
  return probeInMemoryMedia(file, category);
}
function videoMetadataToImportProbe(metadata) {
  return {
    mediaInfo: metadata.mediaInfo,
    audio: metadata.hasAudio ? {
      channels: metadata.audioChannels,
      codec: metadata.audioCodec,
      durationInSeconds: metadata.audioStreamDurationInSeconds ?? metadata.durationInSeconds,
      sampleRate: metadata.audioSampleRate,
      startTimeInSeconds: metadata.audioStartOffsetInSeconds ?? 0
    } : null,
    durationInSeconds: metadata.durationInSeconds,
    video: {
      codec: metadata.codec,
      durationInSeconds: metadata.videoStreamDurationInSeconds,
      fps: metadata.fps,
      height: metadata.height,
      timecodeStartInSeconds: metadata.timecodeStartInSeconds,
      width: metadata.width
    }
  };
}
async function probeAudioBlob(file, localPath) {
  const metadata = await probeAudio(file, localPath);
  return {
    mediaInfo: metadata.mediaInfo,
    audio: {
      channels: metadata.channels,
      durationInSeconds: metadata.audioStreamDurationInSeconds,
      sampleRate: metadata.sampleRate,
      startTimeInSeconds: metadata.audioStartOffsetInSeconds
    },
    durationInSeconds: metadata.durationInSeconds,
    video: null
  };
}
async function probeInMemoryMedia(file, category) {
  const isDeclaredAudio = file.type.toLowerCase().startsWith("audio/");
  const useVideo = category !== "audio" && !isDeclaredAudio;
  const element = document.createElement(useVideo ? "video" : "audio");
  element.preload = "metadata";
  return readMediaFile(file, element, {
    readyEvent: "loadedmetadata",
    timeoutMs: 15e3
  }, () => {
    const mediaDurationSeconds = Number.isFinite(element.duration) ? element.duration : 0;
    if (useVideo) {
      const video = element;
      if (video.videoWidth > 0 && video.videoHeight > 0) {
        return {
          // Browser metadata cannot prove an audio stream. Keep its legacy
          // attached-sound intent without fabricating positive stream facts.
          audio: {
            channels: null,
            durationInSeconds: mediaDurationSeconds,
            sampleRate: null,
            startTimeInSeconds: 0
          },
          durationInSeconds: mediaDurationSeconds,
          video: {
            codec: null,
            durationInSeconds: mediaDurationSeconds,
            fps: null,
            height: video.videoHeight,
            timecodeStartInSeconds: null,
            width: video.videoWidth
          }
        };
      }
    }
    if (category === "video" && !isDeclaredAudio) {
      throw new Error("No video track found in media file");
    }
    return {
      audio: {
        channels: 2,
        durationInSeconds: mediaDurationSeconds,
        sampleRate: 48e3,
        startTimeInSeconds: 0
      },
      durationInSeconds: mediaDurationSeconds,
      video: null
    };
  });
}
const intents = /* @__PURE__ */ new Map();
let fulfiller = null;
function dropPendingTimelineIntent(pendingAssetId) {
  intents.delete(pendingAssetId);
}
function fulfillPendingTimelineIntent(pendingAssetId, asset) {
  const intent = intents.get(pendingAssetId);
  if (!intent) return;
  intents.delete(pendingAssetId);
  fulfiller?.(asset, intent);
}
function registerPendingTimelineIntent(pendingAssetId, intent) {
  intents.set(pendingAssetId, intent);
}
function setPendingTimelineIntentFulfiller(next) {
  fulfiller = next;
  if (!next) intents.clear();
}
const STORAGE_PREFIX = "chatcut.unfinished-asset-adds.";
function readUnfinishedAssetAdds(projectId) {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + projectId);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isUnfinishedAssetAdd) : [];
  } catch {
    return [];
  }
}
function writeUnfinishedAssetAdds(projectId, entries) {
  try {
    if (entries.length === 0) {
      localStorage.removeItem(STORAGE_PREFIX + projectId);
      return;
    }
    localStorage.setItem(STORAGE_PREFIX + projectId, JSON.stringify(entries));
  } catch {
  }
}
function clearUnfinishedAssetAdds(projectId) {
  writeUnfinishedAssetAdds(projectId, []);
}
function isUnfinishedAssetAdd(value) {
  if (!value || typeof value !== "object") return false;
  const entry = value;
  return typeof entry["assetId"] === "string" && typeof entry["filename"] === "string" && typeof entry["importedAt"] === "number" && typeof entry["localPath"] === "string";
}
const pendingLibraryAdds = /* @__PURE__ */ new Map();
const ADD_GATE_CONCURRENCY = 4;
const DEFAULT_ADD_QUIESCE_TIMEOUT_MS = 5e3;
const addGateQueue = [];
const runningAddJobs = /* @__PURE__ */ new Set();
const quiescedOwners = /* @__PURE__ */ new WeakSet();
let addGateActive = 0;
const parkedAdds = /* @__PURE__ */ new Map();
class AddSupersededError extends Error {
  name = "AddSupersededError";
  constructor() {
    super("The Project that requested this add is no longer open");
  }
}
function raceAbort(work, signal) {
  if (!signal) return work;
  work.catch(() => void 0);
  return Promise.race([work, new Promise((_resolve, reject) => {
    if (signal.aborted) {
      reject(new AddSupersededError());
      return;
    }
    signal.addEventListener("abort", () => reject(new AddSupersededError()), {
      once: true
    });
  })]);
}
function parkAdd(options, assetId) {
  const parked = parkedAdds.get(options.projectId) ?? [];
  if (parked.some((entry) => entry.assetId === assetId)) return;
  parked.push({
    assetId,
    options
  });
  parkedAdds.set(options.projectId, parked);
  persistUnfinishedAdds(options.projectId);
  logAddDiagnostic("add_parked", {
    assetId,
    parked: parked.length,
    projectId: options.projectId
  });
}
function persistUnfinishedAdds(projectId) {
  const parked = parkedAdds.get(projectId) ?? [];
  writeUnfinishedAssetAdds(projectId, parked.flatMap((entry) => {
    const localPath = entry.options.localPath;
    if (!localPath) return [];
    return [{
      assetId: entry.assetId,
      filename: entry.options.filename,
      importedAt: entry.options.importedAt ?? Date.now(),
      localPath
    }];
  }));
}
function resumeAssetImports(session) {
  quiescedOwners.delete(session);
  const parked = parkedAdds.get(session.projectId);
  if (!parked || parked.length === 0) return;
  parkedAdds.delete(session.projectId);
  clearUnfinishedAssetAdds(session.projectId);
  logAddDiagnostic("add_resume_started", {
    projectId: session.projectId,
    resumed: parked.length
  });
  for (const entry of parked) {
    void addFileToLibrary({
      ...entry.options,
      // The captured writer belongs to the session that was interrupted and no
      // longer accepts anything. Resuming means writing through the session
      // that is open now.
      insertAsset: (asset) => insertLocalProjectAsset(asset, session.persistence)
    }).catch(() => void 0);
  }
}
function discardParkedAssetImports(projectId) {
  const parked = parkedAdds.get(projectId) ?? [];
  parkedAdds.delete(projectId);
  clearUnfinishedAssetAdds(projectId);
  for (const entry of parked) removePendingAsset(entry.assetId);
}
function countParkedAssetImports(projectId) {
  return parkedAdds.get(projectId)?.length ?? 0;
}
const SUPERSEDED_ADD_CODES = /* @__PURE__ */ new Set(["project-closing", "project-superseded", "session-closed"]);
function isSupersededAdd(error) {
  if (error instanceof AddSupersededError) return true;
  if (!error || typeof error !== "object") return false;
  const code = Reflect.get(error, "code");
  if (typeof code === "string" && SUPERSEDED_ADD_CODES.has(code)) return true;
  const message = Reflect.get(error, "message");
  return typeof message === "string" && SUPERSEDED_ADD_CODES.has(message.split(":")[0].trim());
}
function isAddCurrent(owner) {
  return !owner || getCurrentLocalProjectSession() === owner;
}
function assertAddCurrent(owner, signal) {
  if (signal?.aborted) throw new AddSupersededError();
  if (!isAddCurrent(owner)) throw new AddSupersededError();
}
async function quiesceAssetImports(owner, options = {}) {
  quiescedOwners.add(owner);
  const dropped = [];
  for (let index = addGateQueue.length - 1; index >= 0; index -= 1) {
    const job = addGateQueue[index];
    if (job.owner !== owner) continue;
    addGateQueue.splice(index, 1);
    dropped.push(job);
  }
  const running = [...runningAddJobs].filter((job) => job.owner === owner);
  logAddDiagnostic("add_quiesce_started", {
    dropped: dropped.length,
    projectId: owner.projectId,
    running: running.length
  });
  for (const job of dropped) job.abandon(new AddSupersededError());
  for (const job of running) job.controller.abort(new AddSupersededError());
  const settled = await settleAddJobsWithin([...dropped, ...running].map((job) => job.settled), options.timeoutMs ?? DEFAULT_ADD_QUIESCE_TIMEOUT_MS);
  await Promise.resolve();
  logAddDiagnostic("add_quiesce_finished", {
    dropped: dropped.length,
    parked: countParkedAssetImports(owner.projectId),
    projectId: owner.projectId,
    running: running.length,
    settled
  });
  if (settled) return {
    ok: true
  };
  const message = `${running.length} add job(s) were still running when Project ${owner.projectId} was paused`;
  captureOperationalError(new Error(message), {
    extra: {
      dropped: dropped.length,
      projectId: owner.projectId,
      running: running.length
    },
    tags: {
      module: "asset-add-quiesce"
    }
  });
  return {
    message,
    ok: false,
    reason: "timeout"
  };
}
registerLocalProjectBackgroundWork({
  quiesce: (session, quiesceOptions) => quiesceAssetImports(session, quiesceOptions),
  resume: (session) => resumeAssetImports(session)
});
async function settleAddJobsWithin(jobs, timeoutMs) {
  if (jobs.length === 0) return true;
  let timer;
  try {
    return await Promise.race([Promise.all(jobs).then(() => true), new Promise((resolve) => {
      timer = setTimeout(() => resolve(false), timeoutMs);
    })]);
  } finally {
    clearTimeout(timer);
  }
}
const COMMIT_BATCH_MAX = 16;
const COMMIT_BATCH_MAX_WAIT_MS = 200;
let openCommitBatch = null;
function selectedLocalPath(source, localPath) {
  return localPath || (source instanceof File ? getDesktopBridge().assets.getLocalPath(source) : "");
}
function isSensitiveLocalSource(filename, localPath) {
  return isSensitiveFileSourceName(filename) || isSensitiveFileSourceName(localPath);
}
async function addFileToLibrary(options, stagedCard) {
  if (isSensitiveLocalSource(options.filename, selectedLocalPath(options.source, options.localPath))) return queueFileToLibrary(options, stagedCard, true);
  if (libraryKindOf(options.filename) === "lut") {
    return addManagedResourceToLibrary(options);
  }
  return queueFileToLibrary(options, stagedCard);
}
async function queueFileToLibrary(options, stagedCard, retainOnly = false) {
  options = {
    ...options,
    assetId: stagedCard?.assetId ?? options.assetId ?? crypto.randomUUID()
  };
  const owner = getCurrentLocalProjectSession();
  if (!owner) {
    logAddDiagnostic("add_without_session", {
      filename: options.filename,
      projectId: options.projectId
    });
  }
  const card = stagedCard ?? await prepareAddCard(options, retainOnly).catch(() => null);
  if (card?.detected.category === "lut" && !selectedLocalPath(options.source, options.localPath)) {
    return addManagedResourceToLibrary({
      ...options,
      filename: `${options.filename}.cube`
    });
  }
  try {
    const asset = await withAddGate((signal, releaseGate) => addFileToLibraryInner(options, card, owner, signal, releaseGate, retainOnly), card?.assetId ?? options.assetId ?? null, owner);
    if (card?.assetId) {
      if (asset) fulfillPendingTimelineIntent(card.assetId, asset);
      else dropPendingTimelineIntent(card.assetId);
    }
    return asset;
  } catch (error) {
    if (isSupersededAdd(error)) {
      if (card?.assetId) dropPendingTimelineIntent(card.assetId);
      const parkedAssetId = card?.assetId ?? options.assetId;
      if (parkedAssetId) {
        parkAdd({
          ...options,
          assetId: parkedAssetId
        }, parkedAssetId);
      }
      return null;
    }
    if (card?.pendingShown) removePendingAsset(card.assetId);
    throw error;
  }
}
async function addManagedResourceToLibrary(options) {
  const owner = getCurrentLocalProjectSession();
  const source = await sourceFromLibraryFile(options.source, options.filename, options.localPath);
  const [outcome] = await importManagedResources([source]);
  if (outcome) {
    if (outcome.status === "failed" && selectedLocalPath(options.source, options.localPath)) {
      if (!isAddCurrent(owner)) return null;
      return queueFileToLibrary(options, null, true);
    }
    reportManagedResourceImport(outcome, options, owner);
    if (options.onManagedResourcesImported && isAddCurrent(owner)) {
      containManagedFeedback(() => options.onManagedResourcesImported([outcome]));
    }
  }
  return null;
}
function containManagedFeedback(notify) {
  const report = (cause) => captureException(cause, {
    tags: {
      module: "managed-resource-import-feedback"
    }
  });
  try {
    void Promise.resolve(notify()).catch(report);
  } catch (cause) {
    report(cause);
  }
}
function reportManagedResourceImport(outcome, options, owner) {
  if (outcome.status === "failed") {
    const error = new Error(`${outcome.name}: ${outcome.message}`);
    captureOperationalError(error, {
      tags: {
        module: `${outcome.kind}-import`
      }
    });
    if (isAddCurrent(owner) && options.showErrorToast !== false && !options.onManagedResourcesImported) toast.error(error.message);
    if (options.throwOnFailure) throw error;
  } else if (isAddCurrent(owner)) {
    if (options.onManagedResourceImported) {
      containManagedFeedback(() => options.onManagedResourceImported(outcome));
    } else if (!options.onManagedResourcesImported && outcome.kind === "font") {
      const families = outcome.families.join(", ");
      toast.success(i18n._(
        /*i18n*/
        {
          id: "iftoTG",
          values: {
            families
          }
        }
      ));
    }
  }
}
async function addMultipleFilesToLibrary({
  compositionHeight,
  compositionWidth,
  dedupe,
  files,
  fps,
  insertAsset,
  onManagedResourceImported,
  onManagedResourcesImported,
  editorPlayback,
  projectId
}) {
  const batchImportedAt = Date.now();
  const stagedCards = stageAddCards(files, batchImportedAt, projectId);
  const managedFiles = files.filter((file) => libraryKindOf(file.filename) === "lut" && !isSensitiveLocalSource(file.filename, selectedLocalPath(file.source, file.localPath)));
  const owner = getCurrentLocalProjectSession();
  const managedImports = managedFiles.length > 0 ? Promise.all(managedFiles.map((file) => sourceFromLibraryFile(file.source, file.filename, file.localPath))).then((sources) => importManagedResources(sources, (outcome, index) => {
    const file = managedFiles[index];
    if (outcome.status === "failed" && selectedLocalPath(file.source, file.localPath)) return;
    reportManagedResourceImport(outcome, {
      onManagedResourceImported,
      onManagedResourcesImported
    }, owner);
  })).then((outcomes) => {
    if (onManagedResourcesImported && outcomes.length > 0 && isAddCurrent(owner)) {
      containManagedFeedback(() => onManagedResourcesImported(outcomes));
    }
    return outcomes;
  }) : Promise.resolve([]);
  const assets = await Promise.all(files.map(({
    assetId,
    filename,
    localPath,
    requireLinkedLocalPath,
    source
  }, index) => managedFiles.includes(files[index]) ? managedImports.then((outcomes) => {
    const outcome = outcomes[managedFiles.indexOf(files[index])];
    if (outcome?.status !== "failed" || !selectedLocalPath(source, localPath)) return null;
    assertAddCurrent(owner);
    return queueFileToLibrary({
      assetId,
      compositionHeight,
      compositionWidth,
      dedupe,
      filename,
      fps,
      importedAt: batchImportedAt - index,
      insertAsset,
      localPath,
      editorPlayback,
      projectId,
      requireLinkedLocalPath,
      source
    }, null, true);
  }).catch(() => null) : addFileToLibrary({
    assetId,
    compositionHeight,
    compositionWidth,
    dedupe,
    filename,
    fps,
    importedAt: batchImportedAt - index,
    insertAsset,
    localPath,
    onManagedResourceImported,
    editorPlayback,
    projectId,
    requireLinkedLocalPath,
    source
  }, stagedCards[index]).catch(() => null)));
  await managedImports;
  return assets.filter((asset) => asset !== null);
}
function stageAddCards(files, batchImportedAt, projectId) {
  const stagedAtMs = convertNumberToMilliseconds(Date.now());
  const cards = [];
  const pending = [];
  const fileBytes = [];
  for (const [index, file] of files.entries()) {
    const localPath = file.localPath || (file.source instanceof File ? getDesktopBridge().assets.getLocalPath(file.source) : "");
    if (isSensitiveLocalSource(file.filename, localPath)) {
      cards.push(null);
      continue;
    }
    if (libraryKindOf(file.filename) === "lut") {
      cards.push(null);
      continue;
    }
    if (localPath && willRetainAsFile(file.source, file.filename)) {
      const staged = stagePendingFile({
        assetId: file.assetId,
        filename: file.filename,
        importedAt: batchImportedAt - index,
        localPath,
        projectId,
        source: file.source
      });
      pending.push(staged.pending);
      fileBytes.push(file.source.size);
      cards.push(staged.card);
      continue;
    }
    const importedAt = batchImportedAt - index;
    const detected = detectFileTypeWithoutHeader(file.source, file.filename);
    if (detected.category === "lut") {
      cards.push(null);
      continue;
    }
    const category = inferCategoryFromMime(file.source) ?? getCategoryFromDetected(detected);
    if (!category || detected.category === "unknown") {
      cards.push(null);
      continue;
    }
    const assetId = file.assetId ?? crypto.randomUUID();
    const desktopLocal = captureDesktopLocalAssetPath(assetId, file.source, file.localPath, projectId);
    const desktopLocalPath = desktopLocal?.localPath ?? null;
    const thumbnailSource = localPath ? null : getPendingThumbnailSource(detected);
    pending.push({
      category,
      filename: file.filename,
      id: assetId,
      importedAt,
      ...desktopLocalPath ? {
        localPath: desktopLocalPath
      } : {},
      localUrl: localPath ? "" : desktopLocal?.url ?? setAssetPreviewBlob(assetId, file.source),
      projectId,
      ...thumbnailSource ? {
        thumbnailSource
      } : {}
    });
    fileBytes.push(file.source.size);
    cards.push({
      assetId,
      desktopLocalPath,
      desktopLocalUrl: desktopLocal?.url ?? null,
      detected,
      pendingShown: true
    });
  }
  addPendingAssets(pending);
  const stagingDurationMs = subtract(convertNumberToMilliseconds(Date.now()), stagedAtMs);
  for (const [index, card] of pending.entries()) {
    logAddDiagnostic("pending_card_staged", {
      assetId: card.id,
      batchSize: pending.length,
      category: card.category,
      durationFromDropMs: stagedAtMs - card.importedAt,
      durationMs: stagingDurationMs,
      fileBytes: fileBytes[index],
      hasLocalPath: Boolean(card.localPath)
    });
  }
  return cards;
}
function willRetainAsFile(source, filename) {
  return detectFileTypeWithoutHeader(source, filename).category === "unknown";
}
function stagePendingFile(input) {
  const assetId = input.assetId ?? crypto.randomUUID();
  return {
    card: {
      assetId,
      desktopLocalPath: input.localPath,
      desktopLocalUrl: null,
      detected: detectFileTypeWithoutHeader(input.source, input.filename),
      pendingShown: true
    },
    pending: {
      category: "file",
      filename: input.filename,
      ...input.folderId !== void 0 ? {
        folderId: input.folderId
      } : {},
      id: assetId,
      importedAt: input.importedAt,
      localPath: input.localPath,
      localUrl: "",
      projectId: input.projectId
    }
  };
}
async function addFileToLibraryInner({
  assetId: externalAssetId,
  compositionHeight,
  compositionWidth,
  dedupe = true,
  filename,
  folderId: destinationFolderId,
  fps,
  importedAt = Date.now(),
  insertAsset,
  localPath,
  mediaPoolVisibility,
  origin = "imported",
  editorPlayback,
  projectId,
  requireLinkedLocalPath = false,
  showErrorToast = true,
  source,
  throwOnFailure = false,
  videoHasNoAudioTrack = false
}, card, owner, signal, releaseGate, retainOnly) {
  const file = source;
  const assetId = card?.assetId ?? externalAssetId ?? crypto.randomUUID();
  const cardShown = card?.pendingShown === true;
  const selectedPath = selectedLocalPath(source, localPath);
  const retainFile = async () => {
    assertAddCurrent(owner, signal);
    const folderId = destinationFolderId && getLocalProjectStore().getState()?.folders[destinationFolderId] ? destinationFolderId : null;
    try {
      const retained = await retainLocalProjectFile({
        sourceKind: "user-selected",
        allowSensitiveName: true,
        owner,
        projectId,
        sourcePath: selectedPath,
        filename: getPendingAsset(assetId)?.filename ?? filename,
        assetId,
        folderId
      });
      if (cardShown) removePendingAsset(assetId);
      return retained;
    } finally {
      clearFileCopyProgress(assetId);
    }
  };
  if (retainOnly || selectedPath && willRetainAsFile(source, filename)) {
    return retainFile();
  }
  const detected = card?.detected ?? await detectFileType(file, filename);
  const fail = (error) => {
    if (showErrorToast) {
      toast.error(error.message);
    }
    return null;
  };
  const failBeforePending = (error) => {
    if (cardShown) removePendingAsset(assetId);
    fail(error);
    if (throwOnFailure) {
      throw error;
    }
    return null;
  };
  const decodability = {
    codec: null,
    supported: true
  };
  const unsupportedFileMessage = i18n._(
    /*i18n*/
    {
      id: "YFGUsh"
    }
  );
  const pendingCategory = inferCategoryFromMime(file) ?? getCategoryFromDetected(detected);
  if (!pendingCategory) {
    return failBeforePending(createAddFileToLibraryError({
      decodability,
      detected,
      file,
      filename,
      message: unsupportedFileMessage,
      reason: "unsupported_file_type"
    }));
  }
  const assetType = getAssetType(detected);
  if (!assetType) {
    return failBeforePending(createAddFileToLibraryError({
      decodability,
      detected,
      file,
      filename,
      message: unsupportedFileMessage,
      reason: "unsupported_asset_type"
    }));
  }
  const desktopLocal = card?.desktopLocalPath ? {
    localPath: card.desktopLocalPath,
    url: card.desktopLocalUrl
  } : captureDesktopLocalAssetPath(assetId, source, localPath, projectId);
  if (requireLinkedLocalPath && !desktopLocal) {
    return failBeforePending(createAddFileToLibraryError({
      decodability,
      detected,
      file,
      filename,
      message: i18n._(
        /*i18n*/
        {
          id: "LBG5EQ"
        }
      ),
      reason: "library_import_failed"
    }));
  }
  let contentSha256;
  let localSourceVersion;
  const hashStartedAtMs = convertNumberToMilliseconds(Date.now());
  logAddDiagnostic("content_hash_started", {
    assetId,
    fileBytes: file.size,
    hasLocalPath: Boolean(desktopLocal?.localPath ?? localPath)
  });
  try {
    contentSha256 = await raceAbort(assetType === "lut" && !(desktopLocal?.localPath ?? localPath) ? computeBlobContentIdentity(file, "full") : computeContentSha256(file, desktopLocal?.localPath ?? localPath, signal, (identity) => {
      localSourceVersion = identity.version;
    }), signal);
    logAddDiagnostic("content_hash_finished", {
      assetId,
      durationMs: subtract(convertNumberToMilliseconds(Date.now()), hashStartedAtMs),
      fileBytes: file.size
    });
  } catch (error) {
    logAddDiagnostic("content_hash_failed", {
      assetId,
      durationMs: subtract(convertNumberToMilliseconds(Date.now()), hashStartedAtMs),
      errorName: error instanceof Error ? error.name : typeof error,
      fileBytes: file.size
    });
    clearAssetSourceUrl(assetId);
    if (isSupersededAdd(error)) throw error;
    if (selectedPath) return retainFile();
    return failBeforePending(createAddFileToLibraryError({
      decodability,
      detected,
      file,
      filename,
      message: error instanceof Error ? error.message : i18n._(
        /*i18n*/
        {
          id: "b7yPI4"
        }
      ),
      reason: "library_import_failed"
    }));
  }
  const dedupeKey = getPendingLibraryAddKey({
    assetType,
    contentSha256,
    isolationKey: mediaPoolVisibility === "hidden" ? `hidden:${assetId}` : void 0,
    projectId
  });
  const pendingAdd = dedupe ? pendingLibraryAdds.get(dedupeKey) : void 0;
  if (pendingAdd) {
    if (cardShown) removePendingAsset(assetId);
    releaseGate();
    const result = await pendingAdd;
    if (result.failure) {
      if (showErrorToast) {
        toast.error(result.failure.message);
      }
      if (throwOnFailure) {
        throw result.failure;
      }
    }
    return result.asset;
  }
  const addPromise = (async () => {
    assertAddCurrent(owner, signal);
    const existingAsset = dedupe ? await findExistingAssetByContentSha256({
      assetType,
      contentSha256,
      projectId
    }) : null;
    if (existingAsset) {
      if (cardShown) removePendingAsset(assetId);
      if (isMemoryFileAssetModel(existingAsset)) {
        if (assetId !== existingAsset.id && desktopLocal) {
          clearAssetSourceUrl(assetId);
        }
        await reuseExistingAssetSource({
          assertCurrent: () => assertAddCurrent(owner, signal),
          asset: existingAsset,
          contentSha256,
          file,
          localPath: desktopLocal?.localPath,
          localSourceVersion,
          projectId,
          signal
        });
        assertAddCurrent(owner, signal);
        setAssetPreviewBlob(existingAsset.id, file);
      }
      return {
        asset: getLocalProjectAsset(existingAsset.id, existingAsset.type) ?? existingAsset,
        failure: null
      };
    }
    const desktopLocalUrl = desktopLocal?.url ?? null;
    if (!cardShown) {
      const previewUrl = desktopLocalUrl ?? setAssetPreviewBlob(assetId, file);
      if (mediaPoolVisibility !== "hidden") {
        addPendingAsset({
          category: pendingCategory,
          filename,
          id: assetId,
          importedAt,
          localUrl: previewUrl,
          projectId
        });
      }
    }
    try {
      const effectiveFilename = getPendingAsset(assetId)?.filename ?? filename;
      assertAddCurrent(owner, signal);
      const probeStartedAtMs = convertNumberToMilliseconds(Date.now());
      logAddDiagnostic("asset_model_started", {
        assetId
      });
      let createdAsset;
      try {
        ({
          asset: createdAsset
        } = await raceAbort(makeFileAsset({
          assetId,
          localPath: desktopLocal?.localPath,
          file,
          filename: effectiveFilename,
          projectId,
          videoHasNoAudioTrack
        }), signal));
      } catch (error) {
        if (isSupersededAdd(error)) throw error;
        if (!selectedPath) throw error;
        return {
          asset: await retainFile(),
          failure: null
        };
      }
      logAddDiagnostic("asset_model_finished", {
        assetId,
        durationMs: subtract(convertNumberToMilliseconds(Date.now()), probeStartedAtMs)
      });
      if ("duration" in createdAsset) {
        setPendingAssetDuration(assetId, convertMicrosecondsToSeconds(createdAsset.duration));
      }
      const canonicalImageType = createdAsset.type === "image" && detected.category === "image" ? getCanonicalImageType(detected.type) : null;
      const normalizedCreatedAsset = {
        ...createdAsset,
        ...canonicalImageType ? {
          mimeType: canonicalImageType.mimeType
        } : {}
      };
      let assetPath = desktopLocal?.localPath ?? normalizedCreatedAsset.path;
      if (!assetPath) {
        const localSource = await getDesktopBridge().assets.resolveLocalSource(assetId);
        if (!localSource.ok && localSource.reason === "superseded") throw new AddSupersededError();
        if (!localSource.ok) throw new Error(localSource.message);
        assetPath = localSource.locator.localPath;
      }
      const asset = {
        ...normalizedCreatedAsset,
        contentSha256,
        path: assetPath,
        // The row inherits its pending card's staging key. Left to default it
        // gets stamped when verification finishes, so under the newest-first
        // sort a card jumps to the top of the bin the moment it is promoted,
        // and a batch reorders itself into finish order as it lands.
        sortOrder: importedAt,
        hidden: mediaPoolVisibility === "hidden",
        origin
      };
      releaseGate();
      assertAddCurrent(owner, signal);
      await commitAsset({
        assertCurrent: () => assertAddCurrent(owner, signal),
        asset,
        cardShown,
        insert: insertAsset,
        projectId
      });
      logAddDiagnostic("asset_promoted", {
        assetId,
        durationFromDropMs: Date.now() - importedAt
      });
      if (asset.type === "audio" || asset.type === "video" && asset.hasAudio) {
        void startDesktopTranscription({
          asset,
          automatic: true,
          projectId
        }).catch((error) => {
          ingest({
            assetId: asset.id,
            assetType: asset.type,
            branch: "transcription",
            errorMessage: error instanceof Error ? error.message : String(error),
            eventName: "asset_pipeline.start_failed",
            level: "error",
            projectId
          });
        });
      }
      return {
        asset,
        failure: null
      };
    } catch (error) {
      if (isSupersededAdd(error)) throw error;
      removePendingAsset(assetId);
      const message = error instanceof Error ? error.message : i18n._(
        /*i18n*/
        {
          id: "b7yPI4"
        }
      );
      const failure = createAddFileToLibraryError({
        decodability,
        detected,
        file,
        filename,
        message,
        reason: "library_import_failed"
      });
      fail(failure);
      return {
        asset: null,
        failure
      };
    }
  })();
  if (dedupe) {
    pendingLibraryAdds.set(dedupeKey, addPromise);
  }
  try {
    const result = await addPromise;
    if (result.failure && throwOnFailure) {
      throw result.failure;
    }
    return result.asset;
  } finally {
    if (dedupe && pendingLibraryAdds.get(dedupeKey) === addPromise) {
      pendingLibraryAdds.delete(dedupeKey);
    }
  }
}
function captureDesktopLocalAssetPath(assetId, source, explicitLocalPath, projectId) {
  try {
    const api = getDesktopBridge();
    const localPath = explicitLocalPath || api.assets.getLocalPath(source);
    if (!localPath || !projectId) return null;
    return {
      localPath,
      url: setAssetPreviewBlob(assetId, source)
    };
  } catch {
    ingest({
      assetId,
      eventName: "asset.local_source_registration_failed",
      level: "warn",
      projectId,
      sourceLookupResult: "registration_failed"
    });
    return null;
  }
}
async function findExistingAssetByContentSha256({
  assetType,
  contentSha256,
  projectId
}) {
  const candidates = Object.values(getLocalProjectAssets()).filter((asset) => asset.type === assetType);
  return findMatchingAssetRow(candidates, contentSha256);
}
async function findMatchingAssetRow(rows, contentSha256, projectId) {
  const reusableRows = rows.filter((row) => {
    return !row.hidden;
  });
  const sha256Match = reusableRows.find((row) => row.contentSha256 === contentSha256) ?? null;
  if (sha256Match) {
    return sha256Match;
  }
  for (const row of reusableRows) {
    const cachedContentSha256 = await readAssetContentSha256(row.id);
    if (cachedContentSha256 === contentSha256) {
      return row;
    }
  }
  return null;
}
function getAssetType(detected) {
  switch (detected.category) {
    case "audio":
    case "video":
      return detected.category;
    case "image":
      if (detected.type === "svg") return "svg";
      if (detected.type === "gif") return "gif";
      return "image";
    default:
      return null;
  }
}
function getCategoryFromDetected(detected) {
  switch (detected.category) {
    case "audio":
    case "video":
      return detected.category;
    case "image":
      return detected.type === "svg" ? "svg" : "image";
    default:
      return null;
  }
}
function getPendingLibraryAddKey({
  assetType,
  contentSha256,
  isolationKey,
  projectId
}) {
  const base = `${projectId}:${assetType}:${contentSha256}`;
  return isolationKey ? `${base}:${isolationKey}` : base;
}
function isCubeFilename(filename) {
  return /\.(cube|3dl)$/i.test(filename);
}
function commitAsset(input) {
  return new Promise((resolve, reject) => {
    if (openCommitBatch && (openCommitBatch.projectId !== input.projectId || openCommitBatch.insert !== input.insert)) {
      void flushAssetCommits(openCommitBatch);
    }
    const batch = openCommitBatch ?? openAssetCommitBatch(input.insert, input.projectId);
    batch.requests.push({
      assertCurrent: input.assertCurrent,
      asset: input.asset,
      cardShown: input.cardShown,
      reject,
      resolve
    });
    const nothingUpstream = addGateQueue.length === 0 && addGateActive === 0;
    if (batch.requests.length >= COMMIT_BATCH_MAX || nothingUpstream) {
      void flushAssetCommits(batch);
    }
  });
}
function openAssetCommitBatch(insert, projectId) {
  const batch = {
    insert,
    projectId,
    requests: [],
    // Counted from the first row, not the latest: slow verification can keep
    // rows trickling in, and none of them may wait on all the rest.
    timer: setTimeout(() => void flushAssetCommits(batch), COMMIT_BATCH_MAX_WAIT_MS)
  };
  openCommitBatch = batch;
  return batch;
}
async function flushAssetCommits(batch) {
  if (openCommitBatch === batch) openCommitBatch = null;
  clearTimeout(batch.timer);
  const queued = batch.requests.splice(0);
  if (queued.length === 0) return;
  const requests = [];
  for (const request of queued) {
    try {
      request.assertCurrent();
      requests.push(request);
    } catch (error) {
      request.reject(error);
    }
  }
  if (requests.length === 0) return;
  for (const request of requests) {
    if (request.cardShown) retainPendingThumbnailForPromotion(request.asset.projectId, request.asset.id);
    removePendingAsset(request.asset.id);
  }
  try {
    await batch.insert(requests.map((request) => request.asset));
    for (const request of requests) request.resolve();
    return;
  } catch (error) {
    if (requests.length === 1) {
      requests[0].reject(error);
      return;
    }
    logAddDiagnostic("asset_commit_batch_failed", {
      batchSize: requests.length,
      errorName: error instanceof Error ? error.name : typeof error
    });
  }
  for (const request of requests) {
    try {
      await batch.insert([request.asset]);
      request.resolve();
    } catch (error) {
      request.reject(error);
    }
  }
}
function prioritizeAdd(assetId) {
  const idx = addGateQueue.findIndex((job2) => job2.assetId === assetId);
  if (idx <= 0) return;
  const [job] = addGateQueue.splice(idx, 1);
  addGateQueue.unshift(job);
}
async function prepareAddCard({
  assetId: externalAssetId,
  filename,
  folderId,
  importedAt = Date.now(),
  localPath,
  mediaPoolVisibility,
  projectId,
  source
}, retainOnly = false) {
  const selectedPath = selectedLocalPath(source, localPath);
  if (retainOnly && isSensitiveLocalSource(filename, selectedPath)) return null;
  if (selectedPath && (retainOnly || willRetainAsFile(source, filename))) {
    const staged = stagePendingFile({
      assetId: externalAssetId,
      filename,
      folderId,
      importedAt,
      localPath: selectedPath,
      projectId,
      source
    });
    if (mediaPoolVisibility !== "hidden") addPendingAsset(staged.pending);
    staged.card.pendingShown = mediaPoolVisibility !== "hidden";
    return staged.card;
  }
  if (selectedPath) {
    const [card] = stageAddCards([{
      assetId: externalAssetId,
      filename,
      localPath: selectedPath,
      source
    }], importedAt, projectId);
    if (mediaPoolVisibility === "hidden" && card?.pendingShown) {
      removePendingAsset(card.assetId);
      card.pendingShown = false;
    }
    return card ?? null;
  }
  const prepareStartedAtMs = convertNumberToMilliseconds(Date.now());
  const detected = await detectFileType(source, filename);
  const isCubeFile = detected.category === "lut" || isCubeFilename(filename);
  const category = (isCubeFile ? "lut" : inferCategoryFromMime(source)) ?? getCategoryFromDetected(detected);
  const assetId = externalAssetId ?? crypto.randomUUID();
  if (isCubeFile) {
    return {
      assetId,
      desktopLocalPath: null,
      desktopLocalUrl: null,
      detected,
      pendingShown: false
    };
  }
  if (!category || detected.category === "unknown") {
    return {
      assetId,
      desktopLocalPath: null,
      desktopLocalUrl: null,
      detected,
      pendingShown: false
    };
  }
  const desktopLocal = category === "lut" ? null : captureDesktopLocalAssetPath(assetId, source, localPath, projectId);
  const desktopLocalPath = desktopLocal?.localPath ?? null;
  const desktopLocalUrl = desktopLocal?.url ?? null;
  const previewUrl = desktopLocalUrl ?? setAssetPreviewBlob(assetId, source);
  const thumbnailSource = getPendingThumbnailSource(detected);
  if (mediaPoolVisibility !== "hidden") {
    addPendingAsset({
      category,
      filename,
      id: assetId,
      importedAt,
      ...desktopLocalPath ? {
        localPath: desktopLocalPath
      } : {},
      localUrl: previewUrl,
      projectId,
      ...thumbnailSource ? {
        thumbnailSource
      } : {}
    });
    logAddDiagnostic("pending_card_staged", {
      assetId,
      category,
      durationFromDropMs: Date.now() - importedAt,
      durationMs: subtract(convertNumberToMilliseconds(Date.now()), prepareStartedAtMs),
      fileBytes: source.size,
      hasLocalPath: Boolean(desktopLocalPath)
    });
  }
  return {
    assetId,
    desktopLocalPath,
    desktopLocalUrl,
    detected,
    pendingShown: mediaPoolVisibility !== "hidden"
  };
}
function getPendingThumbnailSource(detected) {
  if (detected.category === "video") return {
    kind: "video"
  };
  if (detected.category !== "image") return void 0;
  if (detected.type === "gif") return {
    kind: "gif"
  };
  if (detected.type !== "svg") return {
    kind: "image"
  };
  const dimensions = detected.dimensions;
  return dimensions && dimensions.width > 0 && dimensions.height > 0 ? {
    height: dimensions.height,
    kind: "svg",
    width: dimensions.width
  } : void 0;
}
function pumpAddGate() {
  while (addGateActive < ADD_GATE_CONCURRENCY && addGateQueue.length > 0) {
    const job = addGateQueue.shift();
    addGateActive += 1;
    job.start();
  }
}
async function reuseExistingAssetSource({
  assertCurrent,
  asset,
  contentSha256,
  file,
  localPath,
  localSourceVersion,
  projectId,
  signal
}) {
  if (localPath) {
    assertCurrent();
    await persistFileAssetFieldsFromBlob(asset, file, localPath, {
      assertCurrent,
      fields: {
        contentSha256,
        path: localPath
      },
      verifySource: async () => {
        let currentVersion;
        if (await computeContentSha256(file, localPath, signal, (identity) => {
          currentVersion = identity.version;
        }) !== contentSha256 || currentVersion !== localSourceVersion) throw new AssetSourceSupersededError();
      }
    });
    return;
  }
  const stored = await storeAssetBytes({
    assetId: asset.id,
    projectId,
    blob: file,
    filename: asset.filename
  });
  if (stored.isErr()) {
    if (stored.error.kind === "superseded") throw new AddSupersededError();
    throw stored.error.cause instanceof Error ? stored.error.cause : new Error("Failed to persist the asset source locally");
  }
  assertCurrent();
  updateLocalProjectAsset({
    contentSha256,
    id: asset.id,
    type: asset.type
  });
  assertCurrent();
  const current = getLocalProjectAsset(asset.id, asset.type);
  if (!current || !isMemoryFileAssetModel(current)) throw new AddSupersededError();
  await persistFileAssetFieldsFromBlob(current, file, localPath);
}
function withAddGate(run, assetId = null, owner = null) {
  if (owner && quiescedOwners.has(owner)) {
    return Promise.reject(new AddSupersededError());
  }
  return new Promise((resolve, reject) => {
    const enqueuedAtMs = convertNumberToMilliseconds(Date.now());
    let markSettled = () => {
    };
    const settled = new Promise((done) => {
      markSettled = done;
    });
    const job = {
      abandon: (reason) => {
        markSettled();
        reject(reason);
      },
      assetId,
      controller: new AbortController(),
      owner,
      settled,
      start: () => {
        runningAddJobs.add(job);
        if (assetId) {
          logAddDiagnostic("add_gate_started", {
            assetId,
            activeCount: addGateActive,
            queueWaitMs: subtract(convertNumberToMilliseconds(Date.now()), enqueuedAtMs)
          });
        }
        let released = false;
        const releaseGate = () => {
          if (released) return;
          released = true;
          addGateActive -= 1;
          pumpAddGate();
        };
        run(job.controller.signal, releaseGate).then(resolve, reject).finally(() => {
          runningAddJobs.delete(job);
          markSettled();
          releaseGate();
        });
      }
    };
    if (assetId) {
      logAddDiagnostic("add_gate_enqueued", {
        assetId,
        activeCount: addGateActive,
        queueDepth: addGateQueue.length + addGateActive + 1
      });
    }
    addGateQueue.push(job);
    pumpAddGate();
  });
}
function logAddDiagnostic(stage, fields) {
  logDesktopTelemetry({
    eventName: "asset.add_diagnostic",
    fields: {
      ...fields,
      stage
    },
    level: stage.endsWith("_failed") ? "warn" : "info"
  });
}
const addAsset = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  ADD_GATE_CONCURRENCY,
  addFileToLibrary,
  addMultipleFilesToLibrary,
  countParkedAssetImports,
  discardParkedAssetImports,
  prioritizeAdd,
  quiesceAssetImports,
  resumeAssetImports,
  stageAddCards
}, Symbol.toStringTag, { value: "Module" }));
export {
  addFileToLibrary as a,
  addMultipleFilesToLibrary as b,
  countParkedAssetImports as c,
  readUnfinishedAssetAdds as d,
  clearUnfinishedAssetAdds as e,
  discardParkedAssetImports as f,
  getAddFileToLibraryErrorTrackingProperties as g,
  ensureAssetMaterialized as h,
  dropPendingTimelineIntent as i,
  registerPendingTimelineIntent as j,
  setPendingTimelineIntentFulfiller as k,
  addAsset as l,
  prioritizeAdd as p,
  readAssetBlob as r,
  stageAddCards as s
};
