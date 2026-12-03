import { g0 as isApplePlatform, j as jsxRuntimeExports, n as cn, r as reactExports } from "./index-B3mT3MQl.js";
import { nS as normalizeShortcutBindingForPlatform } from "./app-layout-DcAoVnas.js";
const IS_MAC = isApplePlatform();
const MODIFIER_ORDER = IS_MAC ? ["ctrl", "alt", "shift", "meta"] : ["ctrl", "meta", "alt", "shift"];
const MODIFIER_LEGENDS = IS_MAC ? {
  alt: {
    glyph: "⌥",
    name: "Option"
  },
  ctrl: {
    glyph: "⌃",
    name: "Control"
  },
  meta: {
    glyph: "⌘",
    name: "Command"
  },
  shift: {
    glyph: "⇧",
    name: "Shift"
  }
} : {
  alt: {
    glyph: "Alt",
    name: "Alt"
  },
  ctrl: {
    glyph: "Ctrl",
    name: "Control"
  },
  meta: {
    glyph: "Win",
    name: "Windows"
  },
  shift: {
    glyph: "Shift",
    name: "Shift"
  }
};
const MODIFIER_SEARCH_TERMS = IS_MAC ? {
  alt: "opt option alt",
  ctrl: "ctrl control",
  meta: "cmd command",
  shift: "shift"
} : {
  alt: "alt",
  ctrl: "ctrl control",
  meta: "win windows",
  shift: "shift"
};
const KEY_LEGENDS = {
  ArrowDown: {
    glyph: "↓",
    name: "Down Arrow"
  },
  ArrowLeft: {
    glyph: "←",
    name: "Left Arrow"
  },
  ArrowRight: {
    glyph: "→",
    name: "Right Arrow"
  },
  ArrowUp: {
    glyph: "↑",
    name: "Up Arrow"
  },
  Backspace: IS_MAC ? {
    glyph: "⌫",
    name: "Delete"
  } : {
    glyph: "Backspace",
    name: "Backspace"
  },
  CapsLock: {
    glyph: IS_MAC ? "⇪" : "Caps",
    name: "Caps Lock"
  },
  Clear: {
    glyph: "⌧",
    name: "Clear"
  },
  Delete: IS_MAC ? {
    glyph: "⌦",
    name: "Forward Delete"
  } : {
    glyph: "Del",
    name: "Delete"
  },
  End: {
    glyph: "End",
    name: "End"
  },
  Enter: IS_MAC ? {
    glyph: "↩",
    name: "Return"
  } : {
    glyph: "Enter",
    name: "Enter"
  },
  Escape: {
    glyph: IS_MAC ? "esc" : "Esc",
    name: "Escape"
  },
  Home: {
    glyph: "Home",
    name: "Home"
  },
  Insert: {
    glyph: "Ins",
    name: "Insert"
  },
  NumLock: {
    glyph: "Num",
    name: "Num Lock"
  },
  NumpadAdd: {
    glyph: "Num +",
    name: "Numpad Plus"
  },
  NumpadSubtract: {
    glyph: "Num −",
    name: "Numpad Minus"
  },
  PageDown: {
    glyph: "PgDn",
    name: "Page Down"
  },
  PageUp: {
    glyph: "PgUp",
    name: "Page Up"
  },
  Space: {
    glyph: "Space",
    name: "Space"
  },
  Tab: {
    glyph: IS_MAC ? "⇥" : "Tab",
    name: "Tab"
  }
};
const SHIFTED_SYMBOL_BASE = {
  "!": "1",
  '"': "'",
  "#": "3",
  $: "4",
  "%": "5",
  "&": "7",
  "(": "9",
  ")": "0",
  "*": "8",
  "+": "=",
  ":": ";",
  "<": ",",
  ">": ".",
  "?": "/",
  "@": "2",
  "^": "6",
  _: "-",
  "{": "[",
  "|": "\\",
  "}": "]",
  "~": "`"
};
function bindingKeyTargets(binding) {
  const steps = stepsOf(binding);
  const step = steps[steps.length - 1];
  if (!step || step.key.trim() === "") return [];
  const targets = [{
    key: step.key,
    modifiers: physicalModifiers(step.modifiers)
  }];
  const base = SHIFTED_SYMBOL_BASE[step.key];
  if (base !== void 0) {
    targets.push({
      key: base,
      modifiers: physicalModifiers([...step.modifiers, "Shift"])
    });
  }
  return targets;
}
function bindingSearchText(binding) {
  return stepsOf(binding).flatMap((step) => {
    const legend = keyLegend(step.key);
    return [...physicalModifiers(step.modifiers).flatMap((modifier) => [MODIFIER_LEGENDS[modifier].glyph, MODIFIER_SEARCH_TERMS[modifier]]), legend.glyph, legend.name, step.key];
  }).join(" ").toLocaleLowerCase();
}
function keyLegend(key) {
  return KEY_LEGENDS[key] ?? {
    glyph: key,
    name: key
  };
}
function layerSignature(modifiers) {
  return [...modifiers].sort().join("+");
}
function modifierLegend(modifier) {
  return MODIFIER_LEGENDS[modifier];
}
function orderModifiers(modifiers) {
  return MODIFIER_ORDER.filter((modifier) => modifiers.includes(modifier));
}
function physicalModifiers(modifiers) {
  const normalized = normalizeShortcutBindingForPlatform({
    key: "",
    modifiers: [...modifiers],
    type: "key"
  }, {
    mac: IS_MAC
  });
  return orderModifiers(normalized.type === "key" ? normalized.modifiers.map(toPhysicalModifier) : []);
}
function spokenBinding(binding) {
  return stepsOf(binding).map((step) => [...physicalModifiers(step.modifiers).map((modifier) => MODIFIER_LEGENDS[modifier].name), keyLegend(step.key).name].join(" ")).join(", ");
}
function stepsOf(binding) {
  return binding.type === "key" ? [binding] : binding.sequence;
}
function toPhysicalModifier(modifier) {
  switch (modifier) {
    case "Alt":
      return "alt";
    case "Ctrl":
      return "ctrl";
    case "Meta":
      return "meta";
    case "Mod":
      return IS_MAC ? "meta" : "ctrl";
    case "Shift":
      return "shift";
  }
}
const FOCUS_RING = "outline-none focus-visible:ring-2 focus-visible:ring-primary/70";
const KEYCAP_TONE = {
  conflict: "border-warning/80 bg-warning/15",
  default: "border-divider-strong bg-surface-raised",
  denied: "border-destructive/70 bg-destructive/10",
  listening: "border-primary/70 bg-primary/10"
};
function BindingKeys({
  binding,
  className,
  tone
}) {
  const steps = binding.type === "key" ? [binding] : binding.sequence;
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: cn("inline-flex items-center", className), children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "sr-only", children: spokenBinding(binding) }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("span", { "aria-hidden": "true", className: "inline-flex items-center gap-1", children: steps.map((step, stepIndex) => /* @__PURE__ */ jsxRuntimeExports.jsxs(reactExports.Fragment, { children: [
      stepIndex > 0 && /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-text-tertiary text-ui-label px-0.5", children: "+" }),
      physicalModifiers(step.modifiers).map((modifier) => /* @__PURE__ */ jsxRuntimeExports.jsx(Keycap, { tone, children: modifierLegend(modifier).glyph }, modifier)),
      /* @__PURE__ */ jsxRuntimeExports.jsx(Keycap, { tone, children: keyLegend(step.key).glyph })
    ] }, stepIndex)) })
  ] });
}
function Keycap({
  children,
  className,
  tone = "default"
}) {
  return /* @__PURE__ */ jsxRuntimeExports.jsx("kbd", { className: cn("text-text-primary inline-flex h-[22px] min-w-[22px] shrink-0 items-center justify-center rounded-control border border-b-2 px-1.5 font-sans tabular-nums text-ui-label leading-none font-medium whitespace-nowrap", KEYCAP_TONE[tone], className), children });
}
export {
  BindingKeys as B,
  FOCUS_RING as F,
  Keycap as K,
  bindingSearchText as a,
  bindingKeyTargets as b,
  keyLegend as k,
  layerSignature as l,
  modifierLegend as m,
  orderModifiers as o,
  physicalModifiers as p,
  spokenBinding as s
};
