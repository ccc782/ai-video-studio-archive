import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";

const executionSchemas = new Set([
  "custom-agent.processor-script-execution.v1",
  "custom-agent.processor-script-execution.v2",
]);
const resultSchema = "custom-agent.processor-script-result.v1";

export function createProcessorScriptRuntime(executionPath = process.argv[2] ?? process.env.CUSTOM_AGENT_PROCESSOR_EXECUTION_PATH) {
  if (!executionPath || !existsSync(executionPath)) {
    throw new Error("PROCESSOR_SCRIPT_EXECUTION_MISSING: expected execution.json path as argv[2]");
  }
  const execution = readJson(executionPath);
  if (!executionSchemas.has(execution.schema)) {
    throw new Error(`PROCESSOR_SCRIPT_EXECUTION_SCHEMA_INVALID: ${String(execution.schema)}`);
  }
  const inputRoot = dirname(resolve(executionPath));
  const runRoot = dirname(inputRoot);
  const outputRoot = resolve(runRoot, "output");
  mkdirSync(outputRoot, { recursive: true });

  return Object.freeze({
    execution,
    arguments: Object.freeze(execution.arguments ?? {}),
    readSnapshot() {
      return readJson(resolveRef(execution.snapshot_ref, { inputRoot, outputRoot }));
    },
    readJsonRef(ref) {
      return readJson(resolveRef(ref, { inputRoot, outputRoot }));
    },
    readTextRef(ref) {
      return readFileSync(resolveRef(ref, { inputRoot, outputRoot }), "utf8");
    },
    writeText(relativePath, text) {
      const path = outputPath(relativePath, outputRoot);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, text, "utf8");
      return outputRef(relativePath);
    },
    writeJson(relativePath, value) {
      const path = outputPath(relativePath, outputRoot);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, "utf8");
      return outputRef(relativePath);
    },
    finish(result) {
      const normalized = { schema: resultSchema, ...result };
      const temporary = join(outputRoot, ".result.json.tmp");
      writeFileSync(temporary, `${JSON.stringify(normalized, null, 2)}\n`, "utf8");
      renameSync(temporary, join(outputRoot, "result.json"));
    },
  });
}

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function resolveRef(ref, roots) {
  if (typeof ref !== "string") {
    throw new Error("PROCESSOR_SCRIPT_REF_INVALID: ref must be a string");
  }
  if (ref.startsWith("input://")) {
    return containedPath(roots.inputRoot, ref.slice("input://".length));
  }
  if (ref.startsWith("output://")) {
    return containedPath(roots.outputRoot, ref.slice("output://".length));
  }
  throw new Error(`PROCESSOR_SCRIPT_REF_INVALID: unsupported ref ${ref}`);
}

function outputPath(relativePath, outputRoot) {
  if (typeof relativePath !== "string" || !relativePath.trim()) {
    throw new Error("PROCESSOR_SCRIPT_OUTPUT_PATH_INVALID");
  }
  return containedPath(outputRoot, relativePath);
}

function containedPath(root, childPath) {
  const normalized = String(childPath).replace(/^\/+/, "");
  if (!normalized || isAbsolute(normalized)) {
    throw new Error("PROCESSOR_SCRIPT_PATH_FORBIDDEN");
  }
  const target = resolve(root, normalized);
  const child = relative(resolve(root), target);
  if (!child || child === ".." || child.startsWith(`..${process.platform === "win32" ? "\\" : "/"}`) || isAbsolute(child)) {
    throw new Error("PROCESSOR_SCRIPT_PATH_FORBIDDEN");
  }
  return target;
}

function outputRef(relativePath) {
  return `output://${String(relativePath).replace(/^\/+/, "")}`;
}
