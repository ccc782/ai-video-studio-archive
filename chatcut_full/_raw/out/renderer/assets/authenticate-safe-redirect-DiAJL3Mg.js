import { i as isSkillAppIdentifier } from "./links-oebO_N5l.js";
function safeRedirect(value) {
  if (!value) return null;
  if (value.includes("//") || value.includes("\\")) return null;
  return isSafeDesktopRedirect(value) ? value : null;
}
function isSafeDesktopRedirect(value) {
  try {
    const url = new URL(value, "https://chatcut.local");
    if (url.origin !== "https://chatcut.local") return false;
    if (url.pathname.startsWith("/skills/")) {
      return !url.search && !url.hash && isSkillAppIdentifier(decodeURIComponent(url.pathname.slice("/skills/".length)));
    }
    if (/^\/(?:home|projects)?$/i.test(url.pathname)) {
      return [...url.searchParams.keys()].every((key) => ["pricing", "pricing_source", "pricing_feature", "pricing_origin_id"].includes(key));
    }
    if (!/^\/editor\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(url.pathname)) {
      return false;
    }
    if (url.searchParams.has("editor-boot-token")) return false;
    const allowedParams = /* @__PURE__ */ new Set(["chatcutLaunchClient", "chatcutLaunchRuntimeSource", "chatcutLaunchSurface", "dockviewLayout", "payment", "pricing", "pricing_feature", "pricing_origin_id", "pricing_source", "session_id"]);
    for (const key of url.searchParams.keys()) {
      if (!allowedParams.has(key)) return false;
    }
    return true;
  } catch {
    return false;
  }
}
export {
  safeRedirect as s
};
