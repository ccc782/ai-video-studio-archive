import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
const platformPackages = {
    "darwin-arm64": "@chatcut/flux-darwin-arm64",
    "darwin-x64": "@chatcut/flux-darwin-x64",
    "linux-x64": "@chatcut/flux-linux-x64",
    "win32-x64": "@chatcut/flux-win32-x64",
};
function resolveUnpackedAsarPath(artifactPath) {
    const unpackedPath = artifactPath.replace(/(\.asar)([\\/])/, "$1.unpacked$2");
    return unpackedPath !== artifactPath && existsSync(unpackedPath)
        ? unpackedPath
        : artifactPath;
}
export function currentFluxPlatform() {
    if (process.platform === "darwin" && process.arch === "arm64") {
        return "darwin-arm64";
    }
    if (process.platform === "darwin" && process.arch === "x64") {
        return "darwin-x64";
    }
    if (process.platform === "win32" && process.arch === "x64") {
        return "win32-x64";
    }
    if (process.platform === "linux" && process.arch === "x64") {
        return "linux-x64";
    }
    return "unsupported";
}
export function resolveFluxArtifactsDir() {
    const platform = currentFluxPlatform();
    if (platform === "unsupported") {
        throw new Error(`Unsupported Flux platform: ${process.platform}-${process.arch}`);
    }
    const require = createRequire(import.meta.url);
    const packageJson = require.resolve(`${platformPackages[platform]}/package.json`);
    return resolveUnpackedAsarPath(path.join(path.dirname(packageJson), "bin"));
}
