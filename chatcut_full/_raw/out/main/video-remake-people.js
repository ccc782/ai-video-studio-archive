import { spawn } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import * as ort from "onnxruntime-web";
import { s as serializePeopleError, a as serializeAnalysis, b as shotStarts } from "./chunks/job-runner-uGd_VSTr.js";
import "node:crypto";
const TILE = 640;
const TILE_OVERLAP = 128;
const STRIDES = [8, 16, 32];
const SCORE_THRESHOLD = 0.55;
const NMS_THRESHOLD = 0.3;
const MAX_FACES = 50;
const MIN_FACE_SIDE = 14;
const TILE_EDGE = 4;
const FACE_SIZE = 112;
const FACE_TEMPLATE = [
  38.2946,
  51.6963,
  73.5318,
  51.5014,
  56.0252,
  71.7366,
  41.5493,
  92.3655,
  70.7299,
  92.2041
];
function analysisSize(width, height) {
  const scale = Math.min(1, TILE / Math.min(width, height));
  const even = (value) => Math.max(2, Math.round(value * scale / 2) * 2);
  return { width: even(width), height: even(height) };
}
function tileOrigins(length) {
  if (length <= TILE) return [0];
  const count = Math.ceil((length - TILE_OVERLAP) / (TILE - TILE_OVERLAP));
  return Array.from(
    { length: count },
    (_, index) => Math.round((length - TILE) * index / (count - 1))
  );
}
function fillTile(frame, left, top, scale, planes) {
  planes.fill(0);
  const plane = TILE * TILE;
  const columns = Math.min(TILE, Math.floor((frame.width - left) * scale));
  const rows = Math.min(TILE, Math.floor((frame.height - top) * scale));
  for (let y = 0; y < rows; y++) {
    const sourceY = top + Math.floor(y / scale);
    for (let x = 0; x < columns; x++) {
      const offset = (sourceY * frame.width + left + Math.floor(x / scale)) * 3;
      const at = y * TILE + x;
      planes[at] = frame.data[offset + 2];
      planes[plane + at] = frame.data[offset + 1];
      planes[plane * 2 + at] = frame.data[offset];
    }
  }
}
function decode(outputs, place, scale, keep) {
  const found = [];
  for (const stride of STRIDES) {
    const cells = TILE / stride;
    const cls = outputs[`cls_${stride}`].data;
    const obj = outputs[`obj_${stride}`].data;
    const bbox = outputs[`bbox_${stride}`].data;
    const kps = outputs[`kps_${stride}`].data;
    for (let row = 0; row < cells; row++) {
      for (let column = 0; column < cells; column++) {
        const index = row * cells + column;
        const score = Math.sqrt(
          Math.min(1, Math.max(0, cls[index])) * Math.min(1, Math.max(0, obj[index]))
        );
        if (score < SCORE_THRESHOLD) continue;
        const centerX = (column + bbox[index * 4]) * stride;
        const centerY = (row + bbox[index * 4 + 1]) * stride;
        const width = Math.exp(bbox[index * 4 + 2]) * stride;
        const height = Math.exp(bbox[index * 4 + 3]) * stride;
        const [x, y] = place(centerX - width / 2, centerY - height / 2);
        const box = [x, y, width / scale, height / scale];
        if (!keep(box)) continue;
        const keypoints = [];
        for (let point = 0; point < 5; point++)
          keypoints.push(
            ...place(
              (column + kps[index * 10 + point * 2]) * stride,
              (row + kps[index * 10 + point * 2 + 1]) * stride
            )
          );
        found.push({ box, keypoints, score });
      }
    }
  }
  return found;
}
function overlap(a, b) {
  const width = Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]);
  const height = Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]);
  if (width <= 0 || height <= 0) return 0;
  const shared = width * height;
  return shared / (a[2] * a[3] + b[2] * b[3] - shared);
}
function suppress(candidates) {
  const kept = [];
  for (const candidate of [...candidates].sort((a, b) => b.score - a.score)) {
    if (kept.length === MAX_FACES) break;
    if (kept.every(({ box }) => overlap(box, candidate.box) <= NMS_THRESHOLD))
      kept.push(candidate);
  }
  return kept;
}
function alignFace(frame, keypoints, planes) {
  let sourceX = 0;
  let sourceY = 0;
  let targetX = 0;
  let targetY = 0;
  for (let point = 0; point < 5; point++) {
    sourceX += keypoints[point * 2] / 5;
    sourceY += keypoints[point * 2 + 1] / 5;
    targetX += FACE_TEMPLATE[point * 2] / 5;
    targetY += FACE_TEMPLATE[point * 2 + 1] / 5;
  }
  let dot = 0;
  let cross = 0;
  let energy = 0;
  for (let point = 0; point < 5; point++) {
    const x = keypoints[point * 2] - sourceX;
    const y = keypoints[point * 2 + 1] - sourceY;
    const u = FACE_TEMPLATE[point * 2] - targetX;
    const v = FACE_TEMPLATE[point * 2 + 1] - targetY;
    dot += x * u + y * v;
    cross += x * v - y * u;
    energy += x * x + y * y;
  }
  const a = dot / energy;
  const b = cross / energy;
  const scale = a * a + b * b;
  const plane = FACE_SIZE * FACE_SIZE;
  for (let y = 0; y < FACE_SIZE; y++) {
    for (let x = 0; x < FACE_SIZE; x++) {
      const u = x - targetX;
      const v = y - targetY;
      const px = (a * u + b * v) / scale + sourceX;
      const py = (-b * u + a * v) / scale + sourceY;
      const left = Math.floor(px);
      const top = Math.floor(py);
      const at = y * FACE_SIZE + x;
      if (left < 0 || top < 0 || left + 1 >= frame.width || top + 1 >= frame.height) {
        planes[at] = planes[plane + at] = planes[plane * 2 + at] = 0;
        continue;
      }
      const dx = px - left;
      const dy = py - top;
      const offset = (top * frame.width + left) * 3;
      const below = offset + frame.width * 3;
      for (let channel = 0; channel < 3; channel++)
        planes[plane * channel + at] = (frame.data[offset + channel] * (1 - dx) + frame.data[offset + 3 + channel] * dx) * (1 - dy) + (frame.data[below + channel] * (1 - dx) + frame.data[below + 3 + channel] * dx) * dy;
    }
  }
}
class FaceModels {
  constructor(detector, embedding) {
    this.detector = detector;
    this.embedding = embedding;
  }
  tile = new Float32Array(3 * TILE * TILE);
  face = new Float32Array(3 * FACE_SIZE * FACE_SIZE);
  static async load(paths) {
    ort.env.wasm.numThreads = 1;
    ort.env.logLevel = "error";
    const [detector, embedding] = await Promise.all(
      [paths.detector, paths.embedding].map(
        async (path) => ort.InferenceSession.create(await readFile(path), {
          logSeverityLevel: 3
        })
      )
    );
    return new FaceModels(detector, embedding);
  }
  async detect(frame) {
    const tensor = new ort.Tensor("float32", this.tile, [1, 3, TILE, TILE]);
    const candidates = [];
    const lefts = tileOrigins(frame.width);
    const tops = tileOrigins(frame.height);
    for (const top of tops) {
      for (const left of lefts) {
        fillTile(frame, left, top, 1, this.tile);
        const outputs = await this.detector.run({ input: tensor });
        const edge = (start, size, offset, limit) => offset > 0 && start < offset + TILE_EDGE || offset + TILE < limit && start + size > offset + TILE - TILE_EDGE;
        candidates.push(
          ...decode(
            outputs,
            (x, y) => [x + left, y + top],
            1,
            ([x, y, width, height]) => !edge(x, width, left, frame.width) && !edge(y, height, top, frame.height)
          )
        );
      }
    }
    if (lefts.length * tops.length > 1) {
      const scale = TILE / Math.max(frame.width, frame.height);
      fillTile(frame, 0, 0, scale, this.tile);
      candidates.push(
        ...decode(
          await this.detector.run({ input: tensor }),
          (x, y) => [x / scale, y / scale],
          scale,
          () => true
        )
      );
    }
    return suppress(candidates);
  }
  async embed(frame, keypoints) {
    alignFace(frame, keypoints, this.face);
    const { fc1 } = await this.embedding.run({
      data: new ort.Tensor("float32", this.face, [1, 3, FACE_SIZE, FACE_SIZE])
    });
    return Float32Array.from(fc1.data);
  }
  /** `scale` converts analysis pixels to source pixels in the returned boxes. */
  async faces(frame, scale = 1) {
    const faces = [];
    for (const { box, keypoints } of await this.detect(frame)) {
      if (Math.min(box[2], box[3]) * scale < MIN_FACE_SIDE) continue;
      faces.push({
        box: box.map((value) => value * scale),
        keypoints: keypoints.map((value) => value * scale),
        embedding: await this.embed(frame, keypoints)
      });
    }
    return faces;
  }
}
const GREY_SIZE = 96;
function greyThumbnail(data, width, height) {
  const grey = new Uint8Array(GREY_SIZE * GREY_SIZE);
  for (let y = 0; y < GREY_SIZE; y++) {
    const row = Math.floor((y + 0.5) * height / GREY_SIZE) * width;
    for (let x = 0; x < GREY_SIZE; x++) {
      const offset = (row + Math.floor((x + 0.5) * width / GREY_SIZE)) * 3;
      grey[y * GREY_SIZE + x] = data[offset] * 0.299 + data[offset + 1] * 0.587 + data[offset + 2] * 0.114;
    }
  }
  return grey;
}
async function analyzeVideo(job, signal) {
  const models = await FaceModels.load(job.models);
  signal.throwIfAborted();
  const size = analysisSize(job.width, job.height);
  const scale = job.width / size.width;
  const child = spawn(
    job.ffmpeg,
    [
      "-v",
      "error",
      "-i",
      job.source,
      "-vf",
      `scale=${size.width}:${size.height}`,
      "-f",
      "rawvideo",
      "-pix_fmt",
      "rgb24",
      "-"
    ],
    { stdio: ["ignore", "pipe", "pipe"], windowsHide: true }
  );
  let stderr = "";
  child.stderr.on("data", (data) => {
    stderr += data.toString();
  });
  let spawnError;
  child.once("error", (error) => {
    spawnError = error;
  });
  let didClose = false;
  const closed = new Promise(
    (resolve) => {
      child.once("close", (code, terminationSignal) => {
        didClose = true;
        resolve({ code, signal: terminationSignal });
      });
    }
  );
  const stop = () => child.kill("SIGKILL");
  signal.addEventListener("abort", stop, { once: true });
  if (signal.aborted) stop();
  const frameBytes = size.width * size.height * 3;
  const frames = [];
  const grey = [];
  let pending = Buffer.alloc(0);
  try {
    for await (const chunk of child.stdout) {
      pending = Buffer.concat([pending, chunk]);
      while (pending.length >= frameBytes) {
        signal.throwIfAborted();
        const data = new Uint8Array(pending.subarray(0, frameBytes));
        frames.push(await models.faces({ data, ...size }, scale));
        grey.push(greyThumbnail(data, size.width, size.height));
        pending = pending.subarray(frameBytes);
      }
    }
    const status = await closed;
    signal.throwIfAborted();
    if (spawnError) throw spawnError;
    if (status.code !== 0)
      throw Object.assign(
        new Error(
          `ffmpeg exited ${status.code}: ${stderr.trim() || "no output"}`
        ),
        { exitCode: status.code, signal: status.signal, stderr }
      );
    return serializeAnalysis({
      width: job.width,
      height: job.height,
      frames,
      shots: shotStarts(grey)
    });
  } catch (error) {
    throw spawnError ?? error;
  } finally {
    signal.removeEventListener("abort", stop);
    if (!didClose) stop();
    await closed;
  }
}
async function analyzeImage(job, signal) {
  const models = await FaceModels.load(job.models);
  signal.throwIfAborted();
  const faces = await models.detect({
    data: new Uint8Array(await readFile(job.pixels)),
    width: job.width,
    height: job.height
  });
  return JSON.stringify(faces.map(({ box }) => box));
}
async function runPeopleWorker(job, signal) {
  signal.throwIfAborted();
  if (job.kind === "image-processing")
    throw new Error("Image processing requires the standalone Node worker");
  const text = job.kind === "video" ? await analyzeVideo(job, signal) : await analyzeImage(job, signal);
  signal.throwIfAborted();
  await writeFile(job.output, text, { flag: "wx", signal });
}
const controller = new AbortController();
let started = false;
process.parentPort?.on("message", ({ data }) => {
  if (data.kind === "cancel") {
    controller.abort();
    return;
  }
  if (started) return;
  started = true;
  void runPeopleWorker(data, controller.signal).then(
    () => finish({ ok: true }),
    (error) => finish({
      ok: false,
      error: serializePeopleError(error)
    })
  );
});
function finish(result) {
  let exitCode = 0;
  try {
    process.parentPort.postMessage(result);
  } catch (error) {
    console.error(error);
    exitCode = 1;
  }
  setImmediate(() => process.exit(exitCode));
}
export {
  runPeopleWorker
};
