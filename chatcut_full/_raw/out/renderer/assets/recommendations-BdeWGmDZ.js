import { r as reactExports, j as jsxRuntimeExports, A as Trans } from "./index-B3mT3MQl.js";
import { e as ReferenceTile, n as nativeReferenceVersion, R as ReferencePreview, h as referenceVersion, i as AdReferenceRecommendationsSchema } from "./reference-preview-CHIaI3im.js";
import "./agent-onboarding-state-D13nu59t.js";
import "./payment-api-C__9OIQe.js";
import "./scheduled-tasks-page-B_ZEp2Xx.js";
import "./input-ChuHWlkp.js";
import "./agent-presentation-BcZdD8E3.js";
import "./app-layout-DcAoVnas.js";
import "./agent-onboarding-loading-Bj2qwwno.js";
import "./links-oebO_N5l.js";
import "./routing-BzS0upAP.js";
import "./source-version-CSYD67P1.js";
function AdReferenceRecommendations({
  results
}) {
  const result = reactExports.useMemo(() => {
    for (let i = results.length - 1; i >= 0; i--) {
      const parsed = readRecommendations(results[i]);
      if (parsed) return parsed;
    }
    return null;
  }, [results]);
  const [preview, setPreview] = reactExports.useState();
  if (!result) return null;
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("section", { className: "space-y-3", "data-ad-reference-recommendations": "", "data-library-version": result.version, children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-chat-sm font-medium", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Trans, { .../*i18n*/
    {
      id: "jdvcN1"
    } }) }),
    !result.recommendations.length ? /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary text-ui-body", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Trans, { .../*i18n*/
    {
      id: "L-pT3r"
    } }) }) : null,
    result.recommendations.map((card) => /* @__PURE__ */ jsxRuntimeExports.jsxs(ReferenceTile, { card, onPreview: (startSeconds) => setPreview({
      card,
      libraryVersion: nativeReferenceVersion("tvc", result.version),
      startSeconds
    }), children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-chat-sm", children: card.borrowingPoint }),
      card.unmetConditions.length ? /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "text-text-secondary text-chat-sm", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "font-medium", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Trans, { .../*i18n*/
        {
          id: "hmEH0l"
        } }) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("ul", { className: "list-disc pl-4", children: card.unmetConditions.map((condition, index) => /* @__PURE__ */ jsxRuntimeExports.jsx("li", { children: condition }, index)) })
      ] }) : null,
      /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "text-text-tertiary text-xs", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(Trans, { .../*i18n*/
        {
          id: "G-djIp"
        } }),
        ":",
        " ",
        card.sampledSourceSeconds.join(", "),
        "s"
      ] })
    ] }, card.assetId)),
    preview ? /* @__PURE__ */ jsxRuntimeExports.jsx(ReferencePreview, { card: preview.card, libraryVersion: preview.libraryVersion, onClose: () => setPreview(void 0), startSeconds: preview.startSeconds }) : null
  ] });
}
function readRecommendations(value, depth = 0) {
  if (depth > 5) return null;
  if (typeof value === "string") {
    if (value.length > 128e3) return null;
    try {
      return readRecommendations(JSON.parse(value), depth + 1);
    } catch {
      return null;
    }
  }
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const record = value;
    if (record.is_error === true || record.isError === true) return null;
    if (record.kind === "ad-reference-recommendations") {
      if (typeof record.libraryVersion !== "string") return null;
      try {
        value = {
          kind: "video-recommendations",
          libraryId: "tvc",
          recommendations: record.recommendations,
          version: referenceVersion("tvc", record.libraryVersion)
        };
      } catch {
        return null;
      }
    }
  }
  const parsed = AdReferenceRecommendationsSchema.safeParse(value);
  if (parsed.success) {
    try {
      nativeReferenceVersion("tvc", parsed.data.version);
    } catch {
      return null;
    }
    return parsed.data;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = readRecommendations(item, depth + 1);
      if (found) return found;
    }
    return null;
  }
  if (value && typeof value === "object") {
    const record = value;
    if (record.is_error === true || record.isError === true) return null;
    return readRecommendations(record.content ?? record.result ?? record.text, depth + 1);
  }
  return null;
}
export {
  AdReferenceRecommendations
};
