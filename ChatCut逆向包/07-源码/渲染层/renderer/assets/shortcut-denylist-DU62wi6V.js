import { r as reactExports, g0 as isApplePlatform, i as i18n } from "./index-B3mT3MQl.js";
import { cC as getShortcutPreferencesState, mI as getCachedShortcutBindings, lx as matchesBinding, mt as formatBindingForPersistence, ca as formatShortcutBinding, mJ as subscribeShortcutPreferences } from "./app-layout-DcAoVnas.js";
function getShortcutKeys(actionId, presetId) {
  return (getCachedShortcutBindings(presetId).get(actionId) ?? []).map((binding) => formatShortcutBinding(binding)).join(" / ");
}
function getShortcutPresetId() {
  return getShortcutPreferencesState().effectivePresetId;
}
function useShortcutPresetId() {
  return reactExports.useSyncExternalStore(subscribeShortcutPreferences, getShortcutPresetId);
}
function matchesShortcutEvent(event, actionId, presetId) {
  const bindings = getCachedShortcutBindings(presetId).get(actionId) ?? [];
  for (const binding of bindings) {
    if (binding.type !== "key") continue;
    if (!matchesBinding(event, binding).matched) continue;
    return {
      combo: formatBindingForPersistence(binding),
      hasShift: binding.modifiers.includes("Shift") || binding.key === "+" && event.code !== "NumpadAdd"
    };
  }
  return null;
}
const KEY_ALIASES = {
  arrowdown: "↓",
  arrowleft: "←",
  arrowright: "→",
  arrowup: "↑",
  esc: "escape"
};
function normalizeKey(key) {
  const lower = key.trim().toLowerCase();
  return KEY_ALIASES[lower] ?? lower;
}
function normalizeModifier(modifier, mac) {
  switch (modifier) {
    case "Alt":
      return "alt";
    case "Ctrl":
      return "ctrl";
    case "Meta":
      return "meta";
    case "Mod":
      return mac ? "meta" : "ctrl";
    case "Shift":
      return "shift";
  }
}
function signatureOf(key, modifiers, mac) {
  const normKey = normalizeKey(key);
  const normMods = /* @__PURE__ */ new Set();
  for (const m of modifiers) {
    normMods.add(normalizeModifier(m, mac));
  }
  const sortedMods = [...normMods].sort().join("+");
  return `${sortedMods}|${normKey}`;
}
const DENYLIST = [{
  key: "R",
  modifiers: ["Mod"],
  platforms: "both",
  reason: () => i18n._(
    /*i18n*/
    {
      id: "Wmghh1"
    }
  )
}, {
  key: "W",
  modifiers: ["Mod"],
  platforms: "both",
  reason: () => i18n._(
    /*i18n*/
    {
      id: "p_Xxj1"
    }
  )
}, {
  key: "I",
  modifiers: ["Mod", "Shift"],
  platforms: "non-mac",
  reason: () => i18n._(
    /*i18n*/
    {
      id: "soSN1x"
    }
  )
}, {
  key: "I",
  modifiers: ["Mod", "Alt"],
  platforms: "mac",
  reason: () => i18n._(
    /*i18n*/
    {
      id: "soSN1x"
    }
  )
}, {
  key: "F5",
  modifiers: [],
  platforms: "both",
  reason: () => i18n._(
    /*i18n*/
    {
      id: "Wmghh1"
    }
  )
}, {
  key: "Q",
  modifiers: ["Mod"],
  platforms: "mac",
  reason: () => i18n._(
    /*i18n*/
    {
      id: "nyBCrY"
    }
  )
}];
function compileForPlatform(mac) {
  const map = /* @__PURE__ */ new Map();
  for (const entry of DENYLIST) {
    if (entry.platforms === "mac" && !mac) continue;
    if (entry.platforms === "non-mac" && mac) continue;
    const signature = signatureOf(entry.key, entry.modifiers, mac);
    if (map.has(signature)) continue;
    map.set(signature, {
      reason: entry.reason,
      signature
    });
  }
  return map;
}
const COMPILED_MAC = compileForPlatform(true);
const COMPILED_NON_MAC = compileForPlatform(false);
function checkDenylist(binding, opts) {
  const mac = opts?.mac ?? isApplePlatform();
  const compiled = mac ? COMPILED_MAC : COMPILED_NON_MAC;
  let key;
  let modifiers;
  if (binding.type === "key") {
    if (binding.key.trim() === "") return null;
    key = binding.key;
    modifiers = binding.modifiers;
  } else {
    const first = binding.sequence[0];
    if (!first || first.key.trim() === "") return null;
    key = first.key;
    modifiers = first.modifiers;
  }
  const signature = signatureOf(key, modifiers, mac);
  const hit = compiled.get(signature);
  if (!hit) return null;
  return {
    reason: hit.reason()
  };
}
export {
  getShortcutKeys as a,
  checkDenylist as c,
  getShortcutPresetId as g,
  matchesShortcutEvent as m,
  useShortcutPresetId as u
};
