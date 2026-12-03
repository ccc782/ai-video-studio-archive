import { randomUUID } from "node:crypto";
import { rename, rm } from "node:fs/promises";
function serializeAnalysis(analysis) {
  return JSON.stringify({
    ...analysis,
    frames: analysis.frames.map(
      (faces) => faces.map(
        (face) => ({
          b: face.box,
          k: face.keypoints,
          e: Buffer.from(
            face.embedding.buffer,
            face.embedding.byteOffset,
            face.embedding.byteLength
          ).toString("base64")
        })
      )
    )
  });
}
function parseAnalysis(text) {
  const stored = JSON.parse(text);
  return {
    ...stored,
    frames: stored.frames.map(
      (faces) => faces.map(
        (face) => ({
          box: face.b,
          keypoints: face.k,
          embedding: embedding(face.e)
        })
      )
    )
  };
}
function embedding(base64) {
  const bytes = Buffer.from(base64, "base64");
  return new Float32Array(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
  );
}
const SAME_PERSON = 0.35;
const MIN_SHARE = 0.04;
const MIN_SAMPLES = 4;
const SAMPLE_STEP = 2;
const MIN_COVER_SIMILARITY = 0.45;
function cosine(a, b) {
  let dot = 0;
  let left = 0;
  let right = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    left += a[i] * a[i];
    right += b[i] * b[i];
  }
  return left && right ? dot / Math.sqrt(left * right) : 0;
}
function groupPeople(frames) {
  const groups = [];
  for (let frame = 0; frame < frames.length; frame += SAMPLE_STEP) {
    for (const face of frames[frame]) {
      const area = face.box[2] * face.box[3];
      let group = groups[0];
      let score = group ? cosine(group.sum, face.embedding) : -1;
      for (const candidate of groups.slice(1)) {
        const value = cosine(candidate.sum, face.embedding);
        if (value > score) {
          group = candidate;
          score = value;
        }
      }
      if (!group || score < SAME_PERSON) {
        groups.push({
          sum: Float32Array.from(face.embedding),
          samples: 1,
          area,
          first: frame,
          last: frame,
          best: { frame, box: face.box }
        });
        continue;
      }
      for (let i = 0; i < group.sum.length; i++)
        group.sum[i] += face.embedding[i];
      group.samples++;
      group.last = frame;
      if (area > group.area) {
        group.area = area;
        group.best = { frame, box: face.box };
      }
    }
  }
  const sampled = Math.ceil(frames.length / SAMPLE_STEP);
  return groups.filter(
    (group) => group.samples >= Math.max(MIN_SAMPLES, MIN_SHARE * sampled)
  ).sort((a, b) => b.samples - a.samples).map((group, index) => ({
    number: index + 1,
    embedding: unit(group.sum),
    samples: group.samples,
    frames: { first: group.first, last: group.last },
    best: group.best
  }));
}
function unit(vector) {
  const length = Math.hypot(...vector) || 1;
  return vector.map((value) => value / length);
}
function headTrack(frames, person, shotStarts2) {
  const heads = frames.map((faces) => {
    let found;
    let score = -1;
    for (const face of faces) {
      const value = cosine(face.embedding, person);
      if (value > score) {
        found = face;
        score = value;
      }
    }
    return found && score >= MIN_COVER_SIMILARITY ? { box: found.box, keypoints: found.keypoints } : null;
  });
  const edges = [.../* @__PURE__ */ new Set([0, ...shotStarts2, frames.length])].filter((frame) => frame >= 0 && frame <= frames.length).sort((a, b) => a - b);
  for (let shot = 0; shot + 1 < edges.length; shot++) {
    smooth(heads, edges[shot], edges[shot + 1]);
  }
  return heads;
}
const SMOOTHING = [-4, -3, -2, -1, 0, 1, 2, 3, 4].map(
  (offset) => Math.exp(-(offset * offset) / 8)
);
const SMOOTHING_TOTAL = SMOOTHING.reduce((sum, value) => sum + value, 0);
function smooth(heads, start, end) {
  for (let first = start; first < end; ) {
    while (first < end && !heads[first]) first++;
    let last = first;
    while (last < end && heads[last]) last++;
    if (last - first >= 5) smoothSegment(heads, first, last);
    first = last;
  }
}
function smoothSegment(heads, start, end) {
  const originals = heads.slice(start, end).map((head) => head);
  const settled = (pick, at) => pick(originals[at]).map(
    (_, component) => SMOOTHING.reduce((sum, weight, tap) => {
      const source = Math.min(
        originals.length - 1,
        Math.max(0, at + tap - 4)
      );
      return sum + pick(originals[source])[component] * weight;
    }, 0) / SMOOTHING_TOTAL
  );
  originals.forEach((_, at) => {
    heads[start + at] = {
      box: settled((head) => head.box, at),
      keypoints: settled((head) => head.keypoints, at)
    };
  });
}
const CUT_THRESHOLD = 26;
const MIN_SHOT_FRAMES = 3;
function shotStarts(grey) {
  const starts = [];
  let previousStart = 0;
  for (let index = 1; index < grey.length; index++) {
    const a = grey[index - 1];
    const b = grey[index];
    let total = 0;
    for (let i = 0; i < a.length; i++) total += Math.abs(a[i] - b[i]);
    if (total / a.length > CUT_THRESHOLD && index - previousStart >= MIN_SHOT_FRAMES) {
      starts.push(index);
      previousStart = index;
    }
  }
  return starts;
}
function serializePeopleError(error, seen = /* @__PURE__ */ new Set()) {
  if (error === null || typeof error !== "object")
    return { message: String(error) };
  seen.add(error);
  const source = error;
  const result = {
    message: typeof source.message === "string" ? source.message : String(error)
  };
  for (const key of [
    "name",
    "stack",
    "path",
    "syscall",
    "signal",
    "stderr"
  ])
    if (typeof source[key] === "string") result[key] = source[key];
  for (const key of ["code", "errorCode"])
    if (typeof source[key] === "string" || typeof source[key] === "number")
      result[key] = source[key];
  for (const key of ["errno", "exitCode"])
    if (typeof source[key] === "number") result[key] = source[key];
  if (source.cause !== void 0 && !seen.has(source.cause))
    result.cause = serializePeopleError(source.cause, seen);
  return result;
}
function restorePeopleError(source) {
  if (typeof source === "string") return new Error(source);
  const { cause, ...fields } = source;
  return Object.assign(
    new Error(
      source.message,
      cause ? { cause: restorePeopleError(cause) } : void 0
    ),
    fields
  );
}
const CONCURRENCY = 2;
const MAX_QUEUED = 64;
const TIMEOUT_MS = 5 * 6e4;
const CANCEL_GRACE_MS = 5e3;
function createPeopleJobRunner(fork) {
  let active = 0;
  const pending = [];
  function drain() {
    while (active < CONCURRENCY && pending.length) {
      const entry = pending.shift();
      entry.signal?.removeEventListener("abort", entry.cancel);
      active++;
      void execute(fork, entry.job, entry.signal).then(entry.resolve, entry.reject).finally(() => {
        active--;
        drain();
      });
    }
  }
  return (job, signal) => {
    if (signal?.aborted) return Promise.reject(signal.reason);
    if (active >= CONCURRENCY && pending.length >= MAX_QUEUED)
      return Promise.reject(
        Object.assign(new Error("People detection queue is full"), {
          code: "people_queue_full"
        })
      );
    return new Promise((resolve, reject) => {
      const entry = {
        job,
        signal,
        resolve,
        reject,
        cancel: () => {
          const index = pending.indexOf(entry);
          if (index < 0) return;
          pending.splice(index, 1);
          signal?.removeEventListener("abort", entry.cancel);
          reject(signal?.reason);
        }
      };
      pending.push(entry);
      signal?.addEventListener("abort", entry.cancel, { once: true });
      drain();
    });
  };
}
async function execute(fork, job, signal) {
  signal?.throwIfAborted();
  const partial = `${job.output}.${randomUUID()}.part`;
  let failed = false;
  try {
    await runWorker(fork, { ...job, output: partial }, signal);
    signal?.throwIfAborted();
    await rename(partial, job.output);
  } catch (error) {
    failed = true;
    throw error;
  } finally {
    await rm(partial, { force: true }).catch((error) => {
      if (!failed) throw error;
    });
  }
}
function runWorker(fork, job, signal) {
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted();
    const child = fork(job);
    let started = false;
    let result;
    let failure;
    let killTimer;
    const kill = () => {
      try {
        child.kill();
      } catch (error2) {
        failure ??= { error: error2 };
      }
    };
    const stop = (error2) => {
      if (failure) return;
      failure = { error: error2 };
      if (!started) {
        kill();
        return;
      }
      killTimer = setTimeout(kill, CANCEL_GRACE_MS);
      try {
        child.postMessage({ kind: "cancel" });
      } catch {
        kill();
      }
    };
    const abort = () => stop(signal?.reason);
    const spawn = () => {
      if (failure) {
        kill();
        return;
      }
      try {
        started = true;
        child.postMessage(job);
      } catch (error2) {
        stop(error2);
      }
    };
    const message = (value) => {
      try {
        if (!value || typeof value.ok !== "boolean")
          throw Object.assign(new Error("Invalid people worker result"), {
            code: "people_worker_protocol"
          });
        result = value;
        if (!value.ok) stop(restorePeopleError(value.error));
      } catch (error2) {
        stop(error2);
      }
    };
    const error = (source, location, report) => stop(
      source instanceof Error ? source : Object.assign(new Error(String(source)), { location, report })
    );
    const exit = (code, terminationSignal) => {
      clearTimeout(deadline);
      clearTimeout(killTimer);
      signal?.removeEventListener("abort", abort);
      child.removeListener("spawn", spawn);
      child.removeListener("message", message);
      child.removeListener("error", error);
      if (failure) reject(failure.error);
      else if (!result?.ok || code !== 0)
        reject(
          Object.assign(
            new Error(
              `People detection exited early (${terminationSignal ?? code})`
            ),
            {
              code: "people_worker_exit",
              exitCode: code,
              ...terminationSignal ? { signal: terminationSignal } : {}
            }
          )
        );
      else resolve();
    };
    const deadline = setTimeout(
      () => stop(
        Object.assign(new Error("People detection timed out"), {
          code: "people_worker_timeout"
        })
      ),
      TIMEOUT_MS
    );
    child.once("spawn", spawn);
    child.once("message", message);
    child.on("error", error);
    child.once("exit", exit);
    signal?.addEventListener("abort", abort, { once: true });
    if (signal?.aborted) abort();
  });
}
export {
  serializeAnalysis as a,
  shotStarts as b,
  createPeopleJobRunner as c,
  groupPeople as g,
  headTrack as h,
  parseAnalysis as p,
  serializePeopleError as s
};
