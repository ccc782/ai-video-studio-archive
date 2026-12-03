import { ra as getDefaultExportFromCjs, tJ as ThemeSnapshot, tK as Button, tL as Lingui, tM as JsxRuntime, tN as ReactDOM, o9 as React } from "./index-B3mT3MQl.js";
import { a as Input } from "./input-ChuHWlkp.js";
import { ca as Select, cb as Textarea } from "./scheduled-tasks-page-B_ZEp2Xx.js";
import { W as WorkspacePage } from "./editor-B6cWT3tK.js";
import { nR as Checkbox } from "./app-layout-DcAoVnas.js";
import "./agent-onboarding-state-D13nu59t.js";
import "./payment-api-C__9OIQe.js";
import "./agent-presentation-BcZdD8E3.js";
import "./agent-onboarding-loading-Bj2qwwno.js";
import "./links-oebO_N5l.js";
import "./initial-composer-storage-DVFAyAMx.js";
import "./routing-BzS0upAP.js";
import "./asset-fullscreen-viewer-CggUQjD2.js";
import "./file-copy-progress-BN-9STAb.js";
import "./on-demand-transcription-flag-BDhJ4dZ2.js";
import "./source-version-CSYD67P1.js";
import "./cloud-project-import-Cs8YRQY2.js";
import "./source-manifest-CJklgJ_o.js";
import "./user-library-data-BN0JO3Jm.js";
import "./add-asset-B6RuAua3.js";
import "./edit-page-flag-B0T4ZM72.js";
import "./shortcut-denylist-DU62wi6V.js";
import "./use-project-chats-j_i90bnG.js";
import "./skill-guard-allow-preferences-BZ3x7Ruy.js";
import "./circle-check-jBe9Kk7y.js";
function _mergeNamespaces(n, m) {
  for (var i = 0; i < m.length; i++) {
    const e = m[i];
    if (typeof e !== "string" && !Array.isArray(e)) {
      for (const k in e) {
        if (k !== "default" && !(k in n)) {
          const d = Object.getOwnPropertyDescriptor(e, k);
          if (d) {
            Object.defineProperty(n, k, d.get ? d : {
              enumerable: true,
              get: () => e[k]
            });
          }
        }
      }
    }
  }
  return Object.freeze(Object.defineProperty(n, Symbol.toStringTag, { value: "Module" }));
}
var jsxDevRuntime$1 = { exports: {} };
var reactJsxDevRuntime_production = {};
var hasRequiredReactJsxDevRuntime_production;
function requireReactJsxDevRuntime_production() {
  if (hasRequiredReactJsxDevRuntime_production) return reactJsxDevRuntime_production;
  hasRequiredReactJsxDevRuntime_production = 1;
  var REACT_FRAGMENT_TYPE = /* @__PURE__ */ Symbol.for("react.fragment");
  reactJsxDevRuntime_production.Fragment = REACT_FRAGMENT_TYPE;
  reactJsxDevRuntime_production.jsxDEV = void 0;
  return reactJsxDevRuntime_production;
}
var hasRequiredJsxDevRuntime;
function requireJsxDevRuntime() {
  if (hasRequiredJsxDevRuntime) return jsxDevRuntime$1.exports;
  hasRequiredJsxDevRuntime = 1;
  {
    jsxDevRuntime$1.exports = requireReactJsxDevRuntime_production();
  }
  return jsxDevRuntime$1.exports;
}
var jsxDevRuntimeExports = requireJsxDevRuntime();
const jsxDevRuntime = /* @__PURE__ */ getDefaultExportFromCjs(jsxDevRuntimeExports);
const JsxDevRuntime = /* @__PURE__ */ _mergeNamespaces({
  __proto__: null,
  default: jsxDevRuntime
}, [jsxDevRuntimeExports]);
const PROJECT_PLUGIN_MODULES = Object.freeze({
  react: React,
  "react-dom/client": ReactDOM,
  "react/jsx-runtime": JsxRuntime,
  "react/jsx-dev-runtime": JsxDevRuntime,
  "@lingui/core": Lingui,
  "@chatcut/ui/button": Button,
  "@chatcut/ui/input": Input,
  "@chatcut/ui/textarea": Textarea,
  "@chatcut/ui/workspace-page": WorkspacePage,
  "@chatcut/ui/theme-snapshot": ThemeSnapshot,
  "@chatcut/ui/checkbox": Checkbox,
  "@chatcut/ui/select": Select
});
export {
  PROJECT_PLUGIN_MODULES
};
