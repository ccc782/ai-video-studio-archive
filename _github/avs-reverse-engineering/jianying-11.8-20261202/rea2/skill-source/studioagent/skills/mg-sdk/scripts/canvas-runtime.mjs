import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { isAbsolute, join, resolve } from "node:path";

// Package dependencies live beside the runtime, not beside the generated scene.
// Keep native-addon lookup independent of cwd; never install packages at runtime.
export function loadCanvas(env = process.env) {
  const configured = env.CUSTOM_AGENT_RUNTIME_NODE_MODULES_DIR?.trim();
  const runtimeRoot = env.CUSTOM_AGENT_RUNTIME_ENV_ROOT?.trim();
  const modules = configured || (runtimeRoot && join(runtimeRoot, "cli", "runtime-node-modules", "node_modules"));
  try {
    if (modules) {
      if (!isAbsolute(modules)) throw new Error("runtime module directory must be absolute");
      const packageJson = join(modules, "@napi-rs", "canvas", "package.json");
      if (!existsSync(packageJson)) throw new Error(`missing bundled @napi-rs/canvas under ${modules}`);
      return createRequire(resolve(packageJson))("@napi-rs/canvas");
    }
    return createRequire(import.meta.url)("@napi-rs/canvas");
  } catch (error) {
    throw new Error(`Canvas runtime unavailable (${process.platform}/${process.arch}): ${error.message}. Check the installed runtime package; do not install a replacement in the task workspace.`, { cause: error });
  }
}

export function renderConfig(config = {}, overrides = {}) {
  const value = { width: 1920, height: 1080, fps: 24, ...config };
  for (const key of ["width", "height", "fps", "duration"]) {
    if (overrides[key] !== undefined) value[key] = Number(overrides[key]);
  }
  for (const key of ["width", "height"]) {
    if (!Number.isInteger(value[key]) || value[key] < 2 || value[key] > 4096 || value[key] % 2) {
      throw new Error(`${key} must be an even integer between 2 and 4096`);
    }
  }
  if (!Number.isFinite(value.fps) || value.fps < 1 || value.fps > 60) throw new Error("fps must be between 1 and 60");
  if (!Number.isFinite(value.duration) || value.duration <= 0) throw new Error("duration must be finite and greater than 0");
  const frames = value.duration * value.fps;
  const nearest = Math.round(frames);
  return { ...value, frames: Math.ceil(Math.abs(frames - nearest) <= Number.EPSILON * frames ? nearest : frames) };
}
