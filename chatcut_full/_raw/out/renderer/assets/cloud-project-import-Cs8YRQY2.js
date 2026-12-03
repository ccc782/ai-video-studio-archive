import { hp as captionPlanStableHash, gT as getPresetConfigOrNull, ke as getCaptionFontSizeBasis, t4 as sanitizeCaptionPresetStyleSnapshot, fB as CAPTION_MAX_LINES_AUTO, hi as getCaptionDefaultGeometry, t5 as getCaptionDefaultFontSize, gH as object, gI as number, gF as _enum, hX as record, hY as json, gC as string, gE as array, gJ as union, h9 as boolean, t6 as tuple$1, dr as desktopCaptionOccurrences, bI as cloneModelState, cE as normalizeMemoryTimelineCaptions, k4 as captionPresetConfigToMemoryStyle, t7 as restoreCaptionPaginationText, aO as defaultComposite, cq as convertNumberToMicroseconds, l0 as captionStyleSchema, t8 as estimateCaptionTokenTimings, kt as getTextAwareWordSeparator, t9 as detectWordLanguage, kk as deriveCaptionSegmentationBudget, k0 as isCjkDominant, kg as breakAndPaginateWordsWithLines, kh as resolveCaptionPlanningMaxLines, ta as resolveTranslatedCaptionLineTokens, tb as createCaptionMediaProjector, kH as tokenizeEditedCaptionText, tc as segmentCaptionTextForTiming, td as getDisplaySegmentDurationWeight, te as isWordInSourceWindow, ko as isCaptionPunctuationOnly, kr as buildLineText, kl as detectWordLanguages, kM as captionPlanStableHash128, tf as convertCaptionChineseTokens, tg as convertCaptionChineseText, th as DEFAULT_CAPTION_AUTO_STACK_GAP_RATIO, o1 as getCaptionTextBoxHeight, ti as computeCaptionAutoStackBands, k1 as getAspectCharBudget, gS as DEFAULT_CAPTION_PRESET, tj as webCaptionMediaOccurrences, ix as assetPropertiesSchema, av as TIMELINE_FRAME_RATE, tk as validateMemoryProjectIntegrity, au as STORED_PROJECT_MODEL_SCHEMA_VERSION, hw as convertSecondsToMicroseconds, eN as convertNumberToSeconds, kQ as findBuiltinPixelEffectAsset, kX as findBuiltinPixelTransitionAsset, g2 as convertSecondsToFrame, kW as findBuiltinAudioTransitionAsset, df as min, de as max, tl as validateMemoryAssetProperties, fS as convertFrameToSeconds, cj as convertNumberToFrame, s as subtract, x as add, aZ as defaultCrop, li as jsonRecord, ok as isBuiltinAudioTransitionId$1, f$ as convertMillisecondsToMicroseconds, g as convertNumberToMilliseconds, c1 as defaultVolume, tm as optional$1, tn as ZodDefault, gG as literal, E as getDesktopBridge, fA as logDesktopTelemetry, fL as ingest, i as i18n, h as fetchApi, dt as multiply, fT as floor, r4 as abortableSleep } from "./index-B3mT3MQl.js";
import { _ as MAX_LUT_IMPORT_BYTES, i as isRecord$2, a3 as mergeLegacyCaptionConfig, a4 as cascadeCaptionStyleSheets, a5 as captionStyleSheetV1Schema, a6 as captionStaticCssPropertiesSchema, b as captionCssPropertiesSchema, a7 as captionPaginationV1Schema, a8 as captionPresentationV1Schema, X as normalizeCaptionStyleSheetV1, E as captionPresetTrackMatteSchema, s as captionTemplateCapabilitiesSchema, c as captionCatalogTemplateId, B as getUserCaptionPresetId, n as mergeCaptionConfig, f as getBuiltInCaptionMotionGraphic, e as bindCaptionTemplateComposition, w as withCaptionTemplateControls, a9 as resolveCaptionLayoutOverrideGeometry, aa as resolveCaptionCardWrapConstraints, r as resolveCaptionLayoutView, a0 as getBuiltInCaptionMotionGraphicContentHeight, g as getRemoteAssetSourceVersion } from "./source-version-CSYD67P1.js";
import { bY as UnsupportedCloudCaptionTrackError, bZ as CloudProjectConversionError } from "./scheduled-tasks-page-B_ZEp2Xx.js";
import { r as readSourceManifest } from "./source-manifest-CJklgJ_o.js";
function getSourceTimeRangeMs(startFromInSeconds, durationInFrames, playbackRate, fps) {
  const startMs = startFromInSeconds * 1e3;
  const endMs = (startFromInSeconds + durationInFrames * playbackRate / fps) * 1e3;
  return {
    endMs,
    startMs
  };
}
class CaptionPlanningError extends Error {
  code;
  context;
  stage;
  constructor(input) {
    super(input.message);
    this.name = "CaptionPlanningError";
    this.code = input.code;
    this.context = input.context ?? {};
    this.stage = input.stage;
  }
}
async function runBounded(tasks, concurrency, onCompleted, signal) {
  const results = [];
  let next = 0;
  let completed = 0;
  let failed = false;
  const workers = await Promise.allSettled(Array.from({
    length: Math.min(concurrency, tasks.length)
  }, async () => {
    while (!failed) {
      signal?.throwIfAborted();
      const index = next++;
      const task = tasks[index];
      if (!task) return;
      try {
        results[index] = await task();
        signal?.throwIfAborted();
        onCompleted?.(++completed, tasks.length);
      } catch (error) {
        failed = true;
        throw error;
      }
    }
  }));
  for (const worker of workers) if (worker.status === "rejected") throw worker.reason;
  signal?.throwIfAborted();
  return results;
}
const isRecord$1 = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
async function resolveCloudProjectLutSources(rows, signal) {
  signal?.throwIfAborted();
  const replacements = /* @__PURE__ */ new Map();
  const lutKeys = /* @__PURE__ */ new Map();
  const queue = (value, replace) => {
    if (typeof value !== "string" || !/^https?:\/\//i.test(value)) return;
    const existing = replacements.get(value) ?? [];
    existing.push(replace);
    replacements.set(value, existing);
  };
  const effects = rows.assets.effect.map((row) => {
    if (row.category !== "lut" || !Array.isArray(row.properties)) return row;
    const properties = row.properties.map((property) => isRecord$1(property) ? {
      ...property
    } : property);
    const lut = properties.find((property) => isRecord$1(property) && (property.type === "lut" || (property.key ?? property.name) === "lut"));
    if (isRecord$1(lut)) {
      const key = lut.key ?? lut.name;
      if (typeof key === "string") lutKeys.set(row.id, key);
      queue(lut.defaultValue, (value) => {
        lut.defaultValue = value;
      });
    }
    return {
      ...row,
      properties
    };
  });
  const items = rows.items.effect.map((row) => {
    const key = lutKeys.get(row.assetId);
    if (!key || !isRecord$1(row.propertyOverrides)) return row;
    const propertyOverrides = {
      ...row.propertyOverrides
    };
    queue(propertyOverrides[key], (value) => {
      propertyOverrides[key] = value;
    });
    return {
      ...row,
      propertyOverrides
    };
  });
  if (replacements.size === 0) return rows;
  let totalBytes = 0;
  await runBounded([...replacements].map(([url, setters]) => async () => {
    const timeout = AbortSignal.timeout(3e4);
    const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
    const response = await fetch(url, {
      credentials: "omit",
      signal: requestSignal
    });
    if (!response.ok) {
      await response.body?.cancel().catch(() => void 0);
      throw new Error(`Cloud LUT download failed: HTTP ${response.status} ${response.statusText}`);
    }
    if (Number(response.headers.get("content-length")) > MAX_LUT_IMPORT_BYTES) {
      await response.body?.cancel().catch(() => void 0);
      throw new Error("Cloud LUT exceeds the 32 MiB import limit");
    }
    if (!response.body) throw new Error("Cloud LUT download returned no body");
    const reader = response.body.getReader();
    const abort = () => {
      void reader.cancel(requestSignal.reason).catch(() => void 0);
    };
    requestSignal.addEventListener("abort", abort, {
      once: true
    });
    const decoder = new TextDecoder("utf-8", {
      fatal: true
    });
    const chunks = [];
    let bytes = 0;
    try {
      for (; ; ) {
        requestSignal.throwIfAborted();
        const {
          value,
          done
        } = await reader.read();
        requestSignal.throwIfAborted();
        if (done) break;
        bytes += value.byteLength;
        totalBytes += value.byteLength;
        if (bytes > MAX_LUT_IMPORT_BYTES || totalBytes > 2 * MAX_LUT_IMPORT_BYTES) throw new Error("Cloud LUT downloads exceed the import size limit");
        chunks.push(decoder.decode(value, {
          stream: true
        }));
      }
      chunks.push(decoder.decode());
    } finally {
      requestSignal.removeEventListener("abort", abort);
      await reader.cancel().catch(() => void 0);
      reader.releaseLock();
    }
    const text = chunks.join("");
    if (!text.trim()) throw new Error("Cloud LUT download is empty");
    const embedded = `data:text/plain,${encodeURIComponent(text)}`;
    for (const replace of setters) replace(embedded);
  }), 2, void 0, signal);
  return {
    ...rows,
    assets: {
      ...rows.assets,
      effect: effects
    },
    items: {
      ...rows.items,
      effect: items
    }
  };
}
const BUILTIN_TRANSITIONS = [{
  description: "Outgoing clip winds back then punches forward with a directional stretch blur as the incoming clip eases in from a zoomed-out scale.",
  id: "builtin:tr-anticipation-zoom",
  name: "Anticipation Zoom",
  useWhen: "Use for energetic cuts, reveals, beat hits, or moments that should feel like a camera punch-in rather than a gentle dissolve."
}, {
  description: "A clean directional wipe with a thin sweeping line dividing the outgoing and incoming clips.",
  id: "builtin:tr-clean-line-wipe",
  name: "Clean Line Wipe",
  useWhen: "Use for polished explainers, app demos, or section changes where a crisp graphic wipe fits the edit."
}, {
  description: "Smoothly blends the outgoing clip into the incoming clip with an adjustable easing curve.",
  id: "builtin:tr-cross-dissolve",
  name: "Cross Dissolve",
  useWhen: "Use for soft continuity, gentle time passage, or unobtrusive scene changes. Avoid when the cut should stay sharp."
}, {
  description: "Fades the outgoing clip to black, holds, then fades up the incoming clip.",
  id: "builtin:tr-dip-to-black",
  name: "Dip to Black",
  useWhen: "Use for chapter breaks, emotional pauses, endings, or clear resets between scenes."
}, {
  description: "Flashes to a solid color at the midpoint with an overexposure bloom, switching from the outgoing to incoming clip behind the flash.",
  id: "builtin:tr-flash",
  name: "Flash",
  useWhen: "Use for punchy social edits, quick reveals, camera-flash moments, or energetic beat transitions."
}, {
  description: "Punches in with a shake, RGB split and flash at the cut point, simulating a physical impact or beat hit.",
  id: "builtin:tr-impact-shake",
  name: "Impact Shake",
  useWhen: "Use on strong beats, jokes, impacts, emphasis points, or action moments that should feel forceful."
}, {
  description: "Luminance-based blend that crossfades clips while boosting bright areas, morphing between screen and additive blending.",
  id: "builtin:tr-luma-blend",
  name: "Luma Blend",
  useWhen: "Use when highlights, lights, screens, or bright shapes can drive a more organic blend than a normal dissolve."
}, {
  description: "Dissolves the outgoing clip through an organic fbm-noise blob edge with a glowing burn-up rim revealing the incoming clip.",
  id: "builtin:tr-organic-dissolve",
  name: "Organic Light Dissolve",
  useWhen: "Use for dreamy, natural, liquid, memory-like, or stylized montage transitions."
}, {
  description: "The outgoing clip peels and curls away like a turning page, revealing the incoming clip with paper grain, shadows and a glossy specular edge.",
  id: "builtin:tr-page-curl",
  name: "Page Curl",
  useWhen: "Use for document, scrapbook, chapter, retro, or intentionally playful page-turn moments."
}, {
  description: "Defocuses the outgoing clip into a soft bokeh blur, then refocuses to reveal the incoming clip with chromatic aberration and veiling glare.",
  id: "builtin:tr-rack-focus",
  name: "Rack Focus",
  useWhen: "Use when the edit should feel photographic, cinematic, or like attention is shifting focus."
}, {
  description: "Outgoing clip wipes off horizontally with a feathered, soft edge and a subtle parallax shift as the incoming clip slides in.",
  id: "builtin:tr-soft-wipe",
  name: "Soft Wipe",
  useWhen: "Use for clean but gentle movement between related shots or sequential ideas."
}, {
  description: "Simulates a fast camera whip pan: clip A smears out to one side with motion blur while clip B whips in from the other and settles with an elastic overshoot.",
  id: "builtin:tr-whip-pan",
  name: "Whip Pan",
  useWhen: "Use for fast pacing, travel between scenes, energetic talking-head edits, or transitions that should feel like camera motion."
}];
const BUILTIN_AUDIO_CROSS_FADE_TRANSITION_ID = "builtin:tr-audio-cross-fade";
const CANONICAL_BUILTIN_AUDIO_CROSS_FADE_TRANSITION_ID = "builtin:transition-audio-cross-fade";
new Set(BUILTIN_TRANSITIONS.map((transition) => transition.id));
function findBuiltinTransition(id) {
  return BUILTIN_TRANSITIONS.find((transition) => transition.id === id) ?? null;
}
function isBuiltinAudioTransitionId(id) {
  return id === BUILTIN_AUDIO_CROSS_FADE_TRANSITION_ID || id === CANONICAL_BUILTIN_AUDIO_CROSS_FADE_TRANSITION_ID;
}
function recoverInaudibleCloudTransitions(rows) {
  const transitions = rows.items.transition ?? [];
  if (transitions.length === 0) return {
    rows,
    removedTransitionIds: []
  };
  const videos = new Map((rows.items.video ?? []).map((item) => [item.id, item]));
  const videoTracks = new Set(rows.tracks.filter((track) => track.trackType === "video").map((track) => track.id));
  const removedTransitionIds = [];
  const retained = transitions.filter((transition) => {
    if (!isBuiltinAudioTransitionId(transition.assetId)) return true;
    const incoming = videos.get(transition.incomingItemId);
    const outgoing = videos.get(transition.outgoingItemId);
    if (incoming?.audioDetached !== true || outgoing?.audioDetached !== true || incoming.trackId !== transition.trackId || outgoing.trackId !== transition.trackId || !videoTracks.has(transition.trackId)) return true;
    removedTransitionIds.push(transition.id);
    return false;
  });
  return {
    rows: removedTransitionIds.length === 0 ? rows : {
      ...rows,
      items: {
        ...rows.items,
        transition: retained
      }
    },
    removedTransitionIds
  };
}
function normalizeCloudAssetProperties(value) {
  const properties = Array.isArray(value) ? value : null;
  if (!properties) return null;
  return properties.map((property) => {
    if (!isRecord$2(property)) return property;
    const {
      name,
      ...current
    } = property;
    if (current.type === "group" && typeof current.defaultValue === "boolean" && (typeof current.key === "string" || typeof name === "string")) {
      current.type = "toggle";
    }
    if ((current.type === "group" || current.type === "toggle") && Array.isArray(current.properties)) {
      current.properties = normalizeCloudAssetProperties(current.properties);
    }
    if (typeof current.key === "string" || typeof name !== "string") {
      return current;
    }
    return {
      ...current,
      key: name
    };
  });
}
const TRANSCRIPT_VARIANT_KIND_ORIGINAL = "original";
const TRANSCRIPT_VARIANT_KIND_TRANSLATION = "translation";
function isOriginalTranscriptVariant(row) {
  return row.variantKind == null || row.variantKind === TRANSCRIPT_VARIANT_KIND_ORIGINAL;
}
function explicitSingleSourceScope(trackId) {
  return {
    mode: "explicit",
    sources: [{
      trackId
    }]
  };
}
function inferCaptionSourceId({
  index,
  scopeVariant,
  source
}) {
  const base = source.trackId ? `track:${source.trackId}` : source.itemId ? `item:${source.itemId}` : source.assetId ? `asset:${source.assetId}` : source.speakerId ? `speaker:${source.speakerId}` : `source:${index}`;
  const variant = source.variant ?? scopeVariant;
  const variantKind = variant?.variantKind ?? TRANSCRIPT_VARIANT_KIND_ORIGINAL;
  const languageCode = variant?.languageCode?.trim() || "";
  return `${base}#${index}:${variantKind}:${languageCode}`;
}
function legacyCaptionSourceId(index) {
  return `source-${index}`;
}
function resolveCaptionSourceSlotId({
  index,
  layoutPolicy,
  sourceId,
  sourceSlotId
}) {
  const canonical = layoutPolicy?.perSource?.[sourceId];
  const legacy = layoutPolicy?.perSource?.[legacyCaptionSourceId(index)];
  const placementMode = canonical?.placementMode ?? legacy?.placementMode;
  if (placementMode === "auto" || placementMode === "position") {
    return null;
  }
  if (placementMode == null && [canonical?.left, canonical?.top, legacy?.left, legacy?.top].some((value) => typeof value === "number" && Number.isFinite(value) && value !== 0)) {
    return null;
  }
  return canonical?.slotId ?? legacy?.slotId ?? sourceSlotId ?? layoutPolicy?.slotId ?? null;
}
function resolveCaptionSourceMaxLines({
  index,
  layoutPolicy,
  sourceId
}) {
  const override = layoutPolicy?.perSource?.[sourceId]?.maxLines ?? layoutPolicy?.perSource?.[legacyCaptionSourceId(index)]?.maxLines ?? null;
  return typeof override === "number" && Number.isFinite(override) && override >= 1 ? Math.floor(override) : null;
}
function captionCssToInlineTextStyle(style) {
  if (!style) return {};
  return {
    ...style,
    ...cssUnitNumber(style.fontSize, "em") === void 0 ? {} : {
      fontSizeScale: cssUnitNumber(style.fontSize, "em")
    },
    ...style.WebkitTextStrokeColor === void 0 ? {} : {
      strokeColor: style.WebkitTextStrokeColor
    },
    ...cssUnitNumber(style.WebkitTextStrokeWidth, "px") === void 0 ? {} : {
      strokeWidth: cssUnitNumber(style.WebkitTextStrokeWidth, "px")
    }
  };
}
function captionInlineStyleSpanMatchesLine(span, line, lineIndex) {
  return span.lineIndex === lineIndex && captionStyleSpanMatchesLineScope(span, line);
}
function captionInlineStyleSpanToTokenStyleSpan(span, existing) {
  const style = mergeCaptionInlineTextStyleIntoCss(existing?.style, span.style, false);
  const activeStyle = span.activeStyle ? mergeCaptionInlineTextStyleIntoCss(existing?.activeStyle, span.activeStyle, true) : existing?.activeStyle;
  const emphasis = Object.hasOwn(span, "emphasis") ? span.emphasis : existing?.emphasis;
  return {
    ...emphasis !== void 0 ? {
      emphasis
    } : {},
    endOffset: span.endOffset,
    id: span.id,
    languageCode: span.languageCode,
    lineIndex: span.lineIndex,
    presentationSourceId: span.sourceId,
    selectedText: span.selectedText,
    sourceTokenIds: span.sourceTokenIds,
    startOffset: span.startOffset,
    style,
    ...activeStyle ? {
      activeStyle
    } : {},
    tokenIds: span.tokenIds,
    variantKind: span.variantKind === "original" || span.variantKind === "translation" ? span.variantKind : void 0
  };
}
function captionTokenStyleSpanToInlineStyleSpan(span) {
  return {
    activeStyle: captionCssToInlineTextStyle(span.activeStyle),
    ...span.emphasis !== void 0 ? {
      emphasis: span.emphasis
    } : {},
    endOffset: span.endOffset,
    id: span.id,
    languageCode: span.languageCode,
    lineIndex: span.lineIndex,
    selectedText: span.selectedText,
    sourceId: span.presentationSourceId,
    sourceTokenIds: span.sourceTokenIds,
    startOffset: span.startOffset,
    style: captionCssToInlineTextStyle(span.style),
    tokenIds: span.tokenIds,
    variantKind: span.variantKind
  };
}
function isCaptionInlineStyleSpanResolved(span, lines) {
  const line = lines[span.lineIndex];
  return line != null && captionInlineStyleSpanMatchesLine(span, line, span.lineIndex) && resolveCaptionLineInlineStyleSpans({
    line,
    lineIndex: span.lineIndex,
    spans: [span]
  }).length > 0;
}
function mergeCaptionTokenStyleSpansForCompatibility({
  legacySpans,
  tokenSpans
}) {
  const byId = /* @__PURE__ */ new Map();
  for (const span of legacySpans ?? []) {
    byId.set(span.id, captionInlineStyleSpanToTokenStyleSpan(span));
  }
  for (const span of tokenSpans ?? []) byId.set(span.id, span);
  return [...byId.values()];
}
function reanchorCaptionStyleSpansToLines(spans, lines) {
  if (spans.length === 0 || lines.length === 0) return spans;
  let changed = false;
  const next = spans.map((span) => {
    const reanchored = reanchorCaptionStyleSpanToLines(span, lines);
    if (reanchored !== span) changed = true;
    return reanchored;
  });
  return changed ? next : spans;
}
function resolveCaptionInlineStyleSpanOffsets(span, lineText) {
  if (span.startOffset >= 0 && span.endOffset > span.startOffset && lineText.slice(span.startOffset, span.endOffset) === span.selectedText) {
    return {
      endOffset: span.endOffset,
      startOffset: span.startOffset
    };
  }
  const matches = [];
  let cursor = 0;
  while (cursor <= lineText.length - span.selectedText.length) {
    const match = lineText.indexOf(span.selectedText, cursor);
    if (match < 0) break;
    matches.push(match);
    cursor = match + Math.max(1, span.selectedText.length);
  }
  if (matches.length !== 1) return null;
  return {
    endOffset: matches[0] + span.selectedText.length,
    startOffset: matches[0]
  };
}
function resolveCaptionLineTokenRanges(line) {
  const ranges = [];
  let cursor = 0;
  for (const token of line.tokens ?? []) {
    const start = line.text.indexOf(token.text, cursor);
    if (start < 0) {
      ranges.push(null);
      continue;
    }
    const end = start + token.text.length;
    ranges.push({
      end,
      start
    });
    cursor = end;
  }
  return ranges;
}
function resolveCaptionTextInlineStyleSegments({
  line,
  lineIndex,
  spans,
  textEndOffset,
  textStartOffset
}) {
  const applicable = resolveCaptionLineInlineStyleSpans({
    line,
    lineIndex,
    spans
  });
  if (applicable.length === 0 || textStartOffset >= textEndOffset) return [];
  const boundaries = /* @__PURE__ */ new Set([0, textEndOffset - textStartOffset]);
  for (const span of applicable) {
    const start = Math.max(textStartOffset, span.startOffset);
    const end = Math.min(textEndOffset, span.endOffset);
    if (start >= end) continue;
    boundaries.add(start - textStartOffset);
    boundaries.add(end - textStartOffset);
  }
  const sorted = [...boundaries].sort((left, right) => left - right);
  const segments = [];
  for (let index = 0; index < sorted.length - 1; index += 1) {
    const startOffset = sorted[index];
    const endOffset = sorted[index + 1];
    const absoluteStart = textStartOffset + startOffset;
    const style = applicable.reduce((merged, span) => span.startOffset <= absoluteStart && absoluteStart < span.endOffset ? {
      ...merged,
      ...span.style
    } : merged, {});
    const activeStyle = applicable.reduce((merged, span) => span.startOffset <= absoluteStart && absoluteStart < span.endOffset ? {
      ...merged,
      ...span.activeStyle
    } : merged, {});
    if (Object.keys(style).length > 0 || Object.keys(activeStyle).length > 0) {
      segments.push({
        ...Object.keys(activeStyle).length > 0 ? {
          activeStyle
        } : {},
        endOffset,
        startOffset,
        style
      });
    }
  }
  return segments;
}
function resolveCaptionTokenInlineStyleSegments({
  line,
  lineIndex,
  spans
}) {
  const tokens = line.tokens ?? [];
  if (tokens.length === 0 || spans.length === 0) {
    return tokens.map(() => []);
  }
  const applicable = resolveCaptionLineInlineStyleSpans({
    line,
    lineIndex,
    spans
  });
  if (applicable.length === 0) return tokens.map(() => []);
  const tokenRanges = resolveCaptionLineTokenRanges(line);
  return tokenRanges.map((tokenRange) => {
    if (!tokenRange) return [];
    const boundaries = /* @__PURE__ */ new Set([0, tokenRange.end - tokenRange.start]);
    for (const span of applicable) {
      const start = Math.max(tokenRange.start, span.startOffset);
      const end = Math.min(tokenRange.end, span.endOffset);
      if (start >= end) continue;
      boundaries.add(start - tokenRange.start);
      boundaries.add(end - tokenRange.start);
    }
    const sorted = [...boundaries].sort((left, right) => left - right);
    const segments = [];
    for (let index = 0; index < sorted.length - 1; index += 1) {
      const startOffset = sorted[index];
      const endOffset = sorted[index + 1];
      const absoluteStart = tokenRange.start + startOffset;
      const style = applicable.reduce((merged, span) => span.startOffset <= absoluteStart && absoluteStart < span.endOffset ? {
        ...merged,
        ...span.style
      } : merged, {});
      const activeStyle = applicable.reduce((merged, span) => span.startOffset <= absoluteStart && absoluteStart < span.endOffset ? {
        ...merged,
        ...span.activeStyle
      } : merged, {});
      if (Object.keys(style).length > 0 || Object.keys(activeStyle).length > 0) {
        segments.push({
          ...Object.keys(activeStyle).length > 0 ? {
            activeStyle
          } : {},
          endOffset,
          startOffset,
          style
        });
      }
    }
    return segments;
  });
}
function captionLineRangeCoversAnchors(line, range, anchors) {
  const ranges = resolveCaptionLineTokenRanges(line);
  return (line.tokens ?? []).some((token, index) => {
    const tokenRange = ranges[index];
    if (!tokenRange || tokenRange.start >= range.endOffset || range.startOffset >= tokenRange.end) {
      return false;
    }
    return [...token.sourceTokenIds ?? [], ...token.id ? [token.id] : []].some((id) => anchors.has(id));
  });
}
function captionStyleSpanMatchesLineScope(span, line) {
  const sourceId = span.sourceId ?? span.presentationSourceId;
  if (sourceId != null && sourceId !== line.sourceId) return false;
  const variantKind = line.variant?.variantKind ?? "original";
  if (span.variantKind != null && span.variantKind !== variantKind) return false;
  const languageCode = line.variant?.languageCode ?? line.languageCode ?? null;
  return span.languageCode == null || span.languageCode === languageCode;
}
function compactCaptionCssStyle(style) {
  return Object.fromEntries(Object.entries(style).filter(([, value]) => value !== void 0));
}
function cssUnitNumber(value, unit) {
  if (!value?.endsWith(unit)) return void 0;
  const parsed = Number(value.slice(0, -unit.length));
  return Number.isFinite(parsed) ? parsed : void 0;
}
function mergeCaptionInlineTextStyleIntoCss(existing, inline, allowAnimation = true) {
  const {
    fontSizeScale,
    strokeColor,
    strokeWidth,
    ...css
  } = inline;
  return compactCaptionCssStyle({
    ...existing ?? {},
    ...css,
    animation: allowAnimation ? css.animation : void 0,
    ...fontSizeScale === void 0 ? {} : {
      fontSize: `${fontSizeScale}em`
    },
    ...strokeColor === void 0 ? {} : {
      WebkitTextStrokeColor: strokeColor
    },
    ...strokeWidth === void 0 ? {} : {
      WebkitTextStrokeWidth: `${strokeWidth}px`
    }
  });
}
function reanchorCaptionStyleSpanToLines(span, lines) {
  const anchors = /* @__PURE__ */ new Set([...span.sourceTokenIds ?? [], ...span.tokenIds ?? []]);
  const authoredLine = lines[span.lineIndex];
  if (authoredLine && captionStyleSpanMatchesLineScope(span, authoredLine)) {
    const offsets = resolveCaptionInlineStyleSpanOffsets(span, authoredLine.text);
    if (offsets && (anchors.size === 0 || captionLineRangeCoversAnchors(authoredLine, offsets, anchors))) {
      return span;
    }
  }
  if (anchors.size === 0) return span;
  let best = null;
  for (const [lineIndex, line] of lines.entries()) {
    if (!captionStyleSpanMatchesLineScope(span, line)) continue;
    const ranges = resolveCaptionLineTokenRanges(line);
    let startOffset = Number.POSITIVE_INFINITY;
    let endOffset = Number.NEGATIVE_INFINITY;
    let matched = 0;
    const sourceTokenIds = [];
    const tokenIds = [];
    for (const [index, token] of (line.tokens ?? []).entries()) {
      const range = ranges[index];
      if (!range) continue;
      const ids = [...token.sourceTokenIds ?? [], ...token.id ? [token.id] : []];
      if (!ids.some((id) => anchors.has(id))) continue;
      matched += 1;
      startOffset = Math.min(startOffset, range.start);
      endOffset = Math.max(endOffset, range.end);
      sourceTokenIds.push(...token.sourceTokenIds ?? []);
      if (token.id) tokenIds.push(token.id);
    }
    if (matched === 0 || startOffset >= endOffset) continue;
    if (!best || matched > best.matched) {
      best = {
        endOffset,
        line,
        lineIndex,
        matched,
        sourceTokenIds,
        startOffset,
        tokenIds
      };
    }
  }
  if (!best) return span;
  const selectedText = best.line.text.slice(best.startOffset, best.endOffset);
  if (!selectedText) return span;
  return {
    ...span,
    endOffset: best.endOffset,
    lineIndex: best.lineIndex,
    selectedText,
    sourceTokenIds: [...new Set(best.sourceTokenIds)],
    startOffset: best.startOffset,
    tokenIds: [...new Set(best.tokenIds)]
  };
}
function resolveCaptionLineInlineStyleSpans({
  line,
  lineIndex,
  spans
}) {
  return spans.flatMap((span) => {
    if (!captionInlineStyleSpanMatchesLine(span, line, lineIndex)) return [];
    const offsets = resolveCaptionInlineStyleSpanOffsets(span, line.text);
    const anchors = /* @__PURE__ */ new Set([...span.sourceTokenIds ?? [], ...span.tokenIds ?? []]);
    if (!offsets || anchors.size > 0 && !captionLineRangeCoversAnchors(line, offsets, anchors)) return [];
    return [{
      ...span,
      ...offsets
    }];
  });
}
function resolveCaptionProgramPresentationOverrides({
  overrides,
  sourceScope
}) {
  const descriptors = describeCaptionSourceScope(sourceScope);
  if (descriptors.length === 0) return overrides;
  const sourceIds = new Set(descriptors.flatMap((descriptor) => [...descriptor.aliases, ...descriptor.source.cardGroup ? [descriptor.source.cardGroup.sourceId] : []]));
  if (overrides.every(({
    anchorScope
  }) => !anchorScope.presentationSourceId || sourceIds.has(anchorScope.presentationSourceId))) {
    return overrides;
  }
  return overrides.flatMap((override) => {
    const sourceId = override.anchorScope.presentationSourceId;
    if (!sourceId || sourceIds.has(sourceId)) return [override];
    return descriptors.flatMap((descriptor) => resolveCaptionPresentationOverrides({
      descriptor,
      descriptors,
      overrides: [override]
    }));
  });
}
function resolveCaptionPresentationOverrides({
  descriptor,
  descriptors,
  overrides
}) {
  return overrides.flatMap((override) => {
    const presentationSourceId = override.anchorScope.presentationSourceId;
    if (presentationSourceId) {
      if (descriptor.aliases.includes(presentationSourceId)) return [override];
      const authoredSource = descriptors.find((entry) => entry.sourceId === presentationSourceId);
      const authoredRootId = authoredSource?.source.cardGroup?.sourceId ?? presentationSourceId;
      const rootId = descriptor.source.cardGroup?.sourceId ?? descriptor.sourceId;
      if (rootId === authoredRootId) {
        return [{
          ...override,
          anchorScope: {
            ...override.anchorScope,
            presentationSourceId: descriptor.sourceId
          }
        }];
      }
      const recovered = recoverMismatchedPresentationSpanOverride({
        descriptor,
        override
      });
      return recovered ? [recovered] : [];
    }
    if (override.mask.layout === true) return [override];
    const sourceKey = override.anchorScope.sourceKey;
    if (!sourceKey || descriptor.aliases.includes(sourceKey)) return [override];
    const authoredDescriptor = descriptors.find(({
      aliases
    }) => aliases.includes(sourceKey));
    const sharesTarget = descriptor.targetIdentity !== "unscoped" && authoredDescriptor?.targetIdentity === descriptor.targetIdentity;
    if (!sharesTarget) {
      return [];
    }
    const translationLanguageCode = descriptor.variant.variantKind === TRANSCRIPT_VARIANT_KIND_TRANSLATION ? descriptor.variant.languageCode : null;
    if (override.mask.translation === true && translationLanguageCode && override.translations?.[translationLanguageCode]) {
      return [{
        ...override,
        anchorScope: {
          ...override.anchorScope,
          presentationSourceId: descriptor.sourceId
        }
      }];
    }
    if (override.mask.style !== true) return [];
    return [{
      ...override,
      anchorScope: {
        ...override.anchorScope,
        presentationSourceId: descriptor.sourceId
      },
      mask: {
        style: true
      }
    }];
  });
}
function recoverMismatchedPresentationSpanOverride({
  descriptor,
  override
}) {
  if (override.mask.style !== true) return null;
  const tokenStyleSpans = (override.tokenStyleSpans ?? []).filter((span) => captionPresentationSpanMatchesDescriptor({
    descriptor,
    span
  }));
  const inlineStyleSpans = (override.styleOverride?.inlineStyleSpans ?? []).filter((span) => captionPresentationSpanMatchesDescriptor({
    descriptor,
    span
  }));
  if (tokenStyleSpans.length === 0 && inlineStyleSpans.length === 0) {
    return null;
  }
  return {
    anchorScope: {
      ...override.anchorScope,
      presentationSourceId: descriptor.sourceId
    },
    id: override.id,
    mask: {
      style: true
    },
    programId: override.programId,
    ...inlineStyleSpans.length > 0 ? {
      styleOverride: {
        inlineStyleSpans
      }
    } : {},
    ...tokenStyleSpans.length > 0 ? {
      tokenStyleSpans
    } : {}
  };
}
function captionPresentationSpanMatchesDescriptor({
  descriptor,
  span
}) {
  const spanSourceId = span.presentationSourceId ?? span.sourceId ?? null;
  if (spanSourceId && !descriptor.aliases.includes(spanSourceId)) return false;
  const variantKind = span.variantKind ?? (span.languageCode ? TRANSCRIPT_VARIANT_KIND_TRANSLATION : null);
  if (variantKind && variantKind !== descriptor.variant.variantKind) {
    return false;
  }
  if (variantKind === TRANSCRIPT_VARIANT_KIND_TRANSLATION && span.languageCode && span.languageCode.toLowerCase() !== descriptor.variant.languageCode?.toLowerCase()) {
    return false;
  }
  if (variantKind) return true;
  return !!spanSourceId && descriptor.aliases.includes(spanSourceId);
}
function scopeCaptionPresentationLaneCue(input) {
  const {
    lane,
    storageCue
  } = "lane" in input ? input : {
    lane: input,
    storageCue: input.cue
  };
  if (lane.syntheticFallback) {
    return {
      ...lane.cue,
      lines: lane.cue.lines.map((line) => ({
        ...line
      })),
      sourceAnchors: lane.cue.sourceAnchors.map((anchor) => ({
        ...anchor
      }))
    };
  }
  const matchedSourceAnchors = lane.cue.sourceAnchors.filter((anchor) => {
    if (anchor.sourceId && lane.aliases.includes(anchor.sourceId)) return true;
    const fields = ["trackId", "itemId", "assetId", "speakerId"];
    const selected = fields.filter((field) => lane.source[field] != null);
    return selected.length > 0 && selected.every((field) => anchor[field] === lane.source[field]);
  });
  const sourceAnchors = matchedSourceAnchors.length > 0 ? matchedSourceAnchors : lane.cue.sourceAnchors;
  const styleOverride = remapCaptionPresentationInlineStyles({
    lane,
    storageCue
  });
  const tokenStyleSpans = remapCaptionPresentationTokenStyles({
    lane,
    storageCue
  });
  return {
    ...lane.cue,
    lines: lane.cue.lines.map((line) => ({
      ...line,
      sourceId: lane.sourceId
    })),
    sourceAnchors: sourceAnchors.map((anchor) => ({
      ...anchor,
      sourceId: lane.sourceId
    })),
    styleOverride,
    tokenStyleSpans
  };
}
function remapCaptionPresentationTokenStyles({
  lane,
  storageCue
}) {
  const spans = lane.cue.tokenStyleSpans;
  if (!spans) return spans;
  return spans.flatMap((span) => {
    const lineIndex = resolveCaptionPresentationSpanLineIndex({
      lane,
      span,
      storageCue
    });
    return lineIndex == null ? [] : [{
      ...span,
      lineIndex,
      ...span.presentationSourceId == null ? {} : {
        presentationSourceId: lane.sourceId
      }
    }];
  });
}
function remapCaptionPresentationInlineStyles({
  lane,
  storageCue
}) {
  const styleOverride = lane.cue.styleOverride;
  const spans = styleOverride?.inlineStyleSpans;
  if (!spans) return styleOverride;
  const inlineStyleSpans = spans.flatMap((span) => {
    const lineIndex = resolveCaptionPresentationSpanLineIndex({
      lane,
      span,
      storageCue
    });
    if (lineIndex == null) return [];
    return [{
      ...span,
      lineIndex,
      ...span.sourceId == null ? {} : {
        sourceId: lane.sourceId
      }
    }];
  });
  return {
    ...styleOverride,
    inlineStyleSpans
  };
}
function resolveCaptionPresentationSpanLineIndex({
  lane,
  span,
  storageCue
}) {
  const storageLineIndices = lane.cue.lines.map((line) => storageCue.lines.indexOf(line));
  const directIndex = storageLineIndices.indexOf(span.lineIndex);
  if (directIndex >= 0) return directIndex;
  const candidates = lane.cue.lines.flatMap((line, candidateIndex) => {
    const variantKind = line.variant?.variantKind ?? "original";
    const languageCode = line.variant?.languageCode ?? line.languageCode ?? null;
    return (span.variantKind == null || span.variantKind === variantKind) && (span.languageCode == null || span.languageCode === languageCode) && resolveCaptionInlineStyleSpanOffsets(span, line.text) ? [candidateIndex] : [];
  });
  return candidates.length === 1 ? candidates[0] : null;
}
function orderCaptionSourcesForAutoStack(descriptors, manualSourceIds = /* @__PURE__ */ new Set()) {
  const automatic = [];
  const manual = [];
  for (const descriptor of descriptors) {
    if (descriptor.source.slotId || manualSourceIds.has(descriptor.sourceId)) {
      manual.push(descriptor);
      continue;
    }
    automatic.push(descriptor);
  }
  automatic.sort((left, right) => left.sourceIndex - right.sourceIndex);
  return {
    automatic,
    manual
  };
}
function normalizeCaptionVariant(variant) {
  const variantKind = normalizeValue(variant?.variantKind) ?? TRANSCRIPT_VARIANT_KIND_ORIGINAL;
  return {
    languageCode: normalizeLanguage(variant?.languageCode),
    sourceLanguageCode: normalizeLanguage(variant?.sourceLanguageCode),
    variantGroupId: normalizeValue(variant?.variantGroupId),
    variantKind
  };
}
function captionSourceTargetIdentity(source) {
  const target = [["track", source.trackId], ["item", source.itemId], ["asset", source.assetId], ["speaker", source.speakerId]].flatMap(([kind, value]) => {
    const normalized = normalizeValue(value);
    return normalized ? [`${kind}:${normalized}`] : [];
  }).join("|");
  return target || "unscoped";
}
function captionSourcePresentationIdentity({
  source,
  scopeVariant
}) {
  const variant = normalizeCaptionVariant(source.variant ?? scopeVariant);
  return `${captionSourceTargetIdentity(source)}#${variant.variantKind}:${variant.languageCode ?? ""}:${variant.sourceLanguageCode ?? ""}:${variant.variantGroupId ?? ""}`;
}
function buildCaptionSourceDescriptorByAliasFromDescriptors(descriptors) {
  const canonicalIds = new Set(descriptors.map((descriptor) => descriptor.sourceId));
  const descriptorByAlias = new Map(descriptors.map((descriptor) => [descriptor.sourceId, descriptor]));
  const ambiguousAliases = /* @__PURE__ */ new Set();
  for (const descriptor of descriptors) {
    for (const alias of descriptor.aliases) {
      if (canonicalIds.has(alias) || ambiguousAliases.has(alias)) continue;
      const existing = descriptorByAlias.get(alias);
      if (existing && existing.sourceId !== descriptor.sourceId) {
        descriptorByAlias.delete(alias);
        ambiguousAliases.add(alias);
        continue;
      }
      descriptorByAlias.set(alias, descriptor);
    }
  }
  return descriptorByAlias;
}
function normalizeCaptionSourceScope(sourceScope) {
  const usedIds = /* @__PURE__ */ new Set();
  const duplicateCounts = /* @__PURE__ */ new Map();
  const sources = (sourceScope?.sources ?? []).map((source) => {
    const explicitId = normalizeValue(source.id);
    const identity2 = captionSourcePresentationIdentity({
      scopeVariant: sourceScope?.variant,
      source
    });
    const baseId = explicitId ?? identity2;
    let id = baseId;
    if (usedIds.has(id)) {
      let count = duplicateCounts.get(baseId) ?? 1;
      do {
        count += 1;
        id = `${baseId}~${count}`;
      } while (usedIds.has(id));
      duplicateCounts.set(baseId, count);
    }
    usedIds.add(id);
    return {
      ...source,
      id
    };
  });
  return {
    ...sourceScope,
    sources
  };
}
function describeCaptionSourceScope(sourceScope) {
  const normalizedScope = normalizeCaptionSourceScope(sourceScope);
  return (normalizedScope.sources ?? []).map((source, sourceIndex) => {
    const sourceId = source.id;
    const targetIdentity = captionSourceTargetIdentity(source);
    const variant = normalizeCaptionVariant(source.variant ?? normalizedScope.variant);
    const aliases = source.cardGroup ? [sourceId] : uniqueStrings$1([sourceId, ...normalizedScope.sources.map((_, historicalIndex) => inferCaptionSourceId({
      index: historicalIndex,
      scopeVariant: normalizedScope.variant,
      source
    })), legacyCaptionSourceId(sourceIndex)]);
    return {
      aliases,
      displayLabel: normalizeValue(source.label) ?? `${targetIdentity} (${formatVariant(variant)})`,
      source,
      sourceId,
      sourceIndex,
      targetIdentity,
      variant
    };
  });
}
function normalizeCaptionPresentationConfig({
  layoutPolicy,
  sourceScope
}) {
  if (!sourceScope) {
    return {
      layoutPolicy: layoutPolicy ?? null,
      sourceScope: null
    };
  }
  const descriptors = describeCaptionSourceScope(sourceScope);
  const normalizedScope = normalizeCaptionSourceScope(sourceScope);
  if (!layoutPolicy?.perSource) {
    return {
      layoutPolicy: layoutPolicy ?? null,
      sourceScope: normalizedScope
    };
  }
  const perSource = {
    ...layoutPolicy.perSource
  };
  descriptors.forEach((descriptor, index) => {
    const canonicalId = normalizedScope.sources[index]?.id;
    if (!canonicalId) return;
    const aliases = descriptor.aliases.filter((alias) => alias !== canonicalId);
    const mergedLegacy = aliases.reduce((merged, alias) => ({
      ...merged,
      ...perSource[alias]
    }), {});
    const canonical = perSource[canonicalId];
    if (Object.keys(mergedLegacy).length > 0 || canonical) {
      perSource[canonicalId] = {
        ...mergedLegacy,
        ...canonical
      };
    }
  });
  return {
    layoutPolicy: {
      ...layoutPolicy,
      perSource
    },
    sourceScope: normalizedScope
  };
}
function createCaptionPresentationContext(sourceScope) {
  const allDescriptors = describeCaptionSourceScope(sourceScope);
  const descriptors = allDescriptors.filter(({
    source
  }) => source.visible !== false);
  const assignmentsByToken = /* @__PURE__ */ new Map();
  const timedAssignments = /* @__PURE__ */ new Map();
  for (const descriptor of allDescriptors) {
    const group = descriptor.source.cardGroup;
    if (!group) continue;
    const byToken = assignmentsByToken.get(group.sourceId) ?? /* @__PURE__ */ new Map();
    assignmentsByToken.set(group.sourceId, byToken);
    for (const anchor of group.anchors) {
      const assignment = {
        anchor,
        descriptor
      };
      if (anchor.sourceTokenIds?.length) {
        for (const id of anchor.sourceTokenIds) {
          const entries = byToken.get(id) ?? [];
          entries.push(assignment);
          byToken.set(id, entries);
        }
      } else {
        const entries = timedAssignments.get(group.sourceId) ?? [];
        entries.push(assignment);
        timedAssignments.set(group.sourceId, entries);
      }
    }
  }
  const ownerByCue = /* @__PURE__ */ new WeakMap();
  const ownerFor = (cue, rootId) => {
    const byRoot = ownerByCue.get(cue) ?? /* @__PURE__ */ new Map();
    const cached = byRoot.get(rootId);
    if (cached) return cached;
    const lineTokens = cue.lines.flatMap((line) => (line.tokens ?? []).flatMap((token) => token.sourceTokenIds ?? []));
    const tokenIds = lineTokens.length ? lineTokens : cue.sourceAnchors.flatMap((anchor) => anchor.sourceTokenIds ?? []);
    const byToken = assignmentsByToken.get(rootId);
    const candidates = [.../* @__PURE__ */ new Set([...tokenIds.flatMap((id) => byToken?.get(id) ?? []), ...timedAssignments.get(rootId) ?? []])];
    const owner = candidates.sort((a, b) => a.descriptor.sourceIndex - b.descriptor.sourceIndex).find(({
      anchor
    }) => captionGroupAnchorMatchesCue(anchor, cue))?.descriptor.sourceId ?? rootId;
    byRoot.set(rootId, owner);
    ownerByCue.set(cue, byRoot);
    return owner;
  };
  let descriptorByAlias;
  const projectDescriptors = (cue, selectedDescriptors) => {
    const aliases = descriptorByAlias ??= buildCaptionSourceDescriptorByAliasFromDescriptors(allDescriptors);
    return selectedDescriptors.flatMap((descriptor) => {
      const root = descriptor.source.cardGroup ? allDescriptors.find((entry) => entry.sourceId === descriptor.source.cardGroup.sourceId) ?? {
        ...descriptor,
        aliases: [descriptor.source.cardGroup.sourceId],
        sourceId: descriptor.source.cardGroup.sourceId
      } : descriptor;
      if (ownerFor(cue, root.sourceId) !== descriptor.sourceId) return [];
      const lines = cue.lines.filter((line) => lineMatchesSource({
        cue,
        descriptor: root,
        descriptorByAlias: aliases,
        line
      }));
      return lines.length > 0 ? [{
        ...descriptor,
        cue: {
          ...cue,
          lines,
          layoutOverride: cue.sourceLayoutOverrides?.[descriptor.sourceId] ?? descriptor.aliases.filter((alias) => aliases.get(alias)?.sourceId === descriptor.sourceId).map((alias) => cue.sourceLayoutOverrides?.[alias]).find((layout) => layout !== void 0) ?? cue.layoutOverride
        }
      }] : [];
    });
  };
  return {
    allDescriptors,
    bindSource(sourceId) {
      const selectedDescriptors = descriptors.filter((descriptor) => descriptor.sourceId === sourceId);
      return (cue) => selectedDescriptors.length > 0 ? projectDescriptors(cue, selectedDescriptors) : [];
    },
    project(cue) {
      if (descriptors.length === 0) {
        return sourceScope?.sources?.length ? [] : [fallbackPresentationLane(cue)];
      }
      return projectDescriptors(cue, descriptors);
    },
    visibleDescriptors: descriptors
  };
}
function captionGroupAnchorMatchesCue(scope, cue) {
  if (scope.cueKey?.startsWith("manual:")) {
    return cue.key === scope.cueKey || cue.key.startsWith(`${scope.cueKey}:`);
  }
  const anchors = cue.sourceAnchors.filter((anchor) => !scope.sourceItemId || !anchor.itemId || anchor.itemId === scope.sourceItemId);
  if (anchors.length === 0) return false;
  const lineTokens = cue.lines.flatMap((line) => (line.tokens ?? []).flatMap((token) => token.sourceTokenIds ?? []));
  const tokens = new Set(lineTokens.length ? lineTokens : anchors.flatMap((anchor) => anchor.sourceTokenIds ?? []));
  if (scope.sourceTokenIds?.length && tokens.size) {
    return scope.sourceTokenIds.some((id) => tokens.has(id));
  }
  return anchors.some((anchor) => scope.sourceStartMs != null && scope.sourceEndMs != null && anchor.sourceStartMs != null && anchor.sourceEndMs != null && scope.sourceStartMs < anchor.sourceEndMs && anchor.sourceStartMs < scope.sourceEndMs);
}
function fallbackPresentationLane(cue) {
  const source = {
    id: "fallback"
  };
  return {
    aliases: ["fallback"],
    cue: {
      ...cue,
      lines: [...cue.lines]
    },
    displayLabel: "Captions",
    source,
    sourceId: "fallback",
    sourceIndex: 0,
    syntheticFallback: true,
    targetIdentity: "unscoped",
    variant: normalizeCaptionVariant(null)
  };
}
function lineMatchesSource({
  cue,
  descriptor,
  descriptorByAlias,
  line
}) {
  if (!variantMatches(descriptor.variant, line)) return false;
  const lineSourceId = normalizeValue(line.sourceId);
  const lineSource = lineSourceId ? descriptorByAlias.get(lineSourceId) : void 0;
  if (lineSource?.source.cardGroup?.sourceId === descriptor.sourceId) return true;
  if (lineSourceId && (lineSourceId === descriptor.sourceId || descriptorByAlias.get(lineSourceId)?.sourceId === descriptor.sourceId)) {
    return true;
  }
  return cue.sourceAnchors.some((anchor) => anchorMatchesSource(anchor, descriptor, descriptorByAlias));
}
function anchorMatchesSource(anchor, descriptor, descriptorByAlias) {
  const sourceId = normalizeValue(anchor.sourceId);
  if (sourceId && (sourceId === descriptor.sourceId || descriptorByAlias.get(sourceId)?.sourceId === descriptor.sourceId)) {
    return true;
  }
  const selectorFields = ["trackId", "itemId", "assetId", "speakerId"];
  const selected = selectorFields.filter((field) => descriptor.source[field] != null);
  return selected.length > 0 && selected.every((field) => normalizeValue(anchor[field]) === normalizeValue(descriptor.source[field]));
}
function variantMatches(sourceVariant, line) {
  const lineVariant = normalizeCaptionVariant({
    ...line.variant,
    languageCode: line.languageCode ?? line.variant?.languageCode
  });
  const hasLineVariant = line.variant != null || normalizeLanguage(line.languageCode) != null;
  if (!hasLineVariant) return sourceVariant.variantKind === TRANSCRIPT_VARIANT_KIND_ORIGINAL;
  if (line.variant?.variantKind != null && lineVariant.variantKind !== sourceVariant.variantKind) {
    return false;
  }
  if (lineVariant.languageCode != null && lineVariant.languageCode !== sourceVariant.languageCode) {
    return false;
  }
  if (lineVariant.sourceLanguageCode != null && lineVariant.sourceLanguageCode !== sourceVariant.sourceLanguageCode) {
    return false;
  }
  return lineVariant.variantGroupId == null || lineVariant.variantGroupId === sourceVariant.variantGroupId;
}
function formatVariant(variant) {
  return variant.variantKind === TRANSCRIPT_VARIANT_KIND_TRANSLATION ? `${variant.variantKind}${variant.languageCode ? ` ${variant.languageCode}` : ""}` : variant.languageCode ?? variant.variantKind;
}
function normalizeLanguage(value) {
  const normalized = normalizeValue(value);
  return normalized?.toLowerCase() ?? null;
}
function normalizeValue(value) {
  const normalized = value?.trim();
  return normalized || null;
}
function uniqueStrings$1(values) {
  return [...new Set(values)];
}
function captionSourceItemId(programId, sourceId) {
  const value = [0, 1, 2, 3].map((salt) => captionPlanStableHash(`${salt}:caption-source:${programId}:${sourceId}`).slice(6).padStart(8, "0")).join("");
  return `${value.slice(0, 8)}-${value.slice(8, 12)}-5${value.slice(13, 16)}-a${value.slice(17, 20)}-${value.slice(20, 32)}`;
}
function hydrateCaptionProgramSources(program, sourceRows, options = {}) {
  if (program.captionRole !== "program") return program;
  const scope = program.sourceScope;
  const rows = sourceRows.filter((row) => row.captionRole === "source" && row.parentCaptionItemId === program.id && row.deletedAt == null).sort((a, b) => sourceOrder(a) - sourceOrder(b) || a.id.localeCompare(b.id));
  if (rows.length === 0 || !options.preferSourceRows && scope?.sourceItemsVersion !== 1 && scope?.sources?.length) return program;
  const layout = program.layoutPolicy;
  const perSource = {};
  const sources = rows.flatMap((row) => {
    const descriptor = row.sourceScope?.sources?.[0];
    if (!descriptor) return [];
    const id = descriptor.id ?? inferCaptionSourceId({
      index: sourceOrder(row),
      source: descriptor
    });
    const source = {
      ...descriptor,
      id,
      sourceItemId: row.id
    };
    if (row.captionStyle != null) source.captionStyle = row.captionStyle;
    if (row.captionTemplateKey != null) source.captionTemplateKey = row.captionTemplateKey;
    if (row.fontFamilyOverride != null) source.fontFamily = row.fontFamilyOverride;
    if (row.fontFallbacks != null) source.fontFallbacks = row.fontFallbacks;
    if (row.paginationOverride != null) source.pagination = row.paginationOverride;
    if (row.presentationOverride != null) source.presentation = row.presentationOverride;
    if (row.code != null) source.code = row.code;
    if (row.motionGraphicProperties != null) source.motionGraphicProperties = row.motionGraphicProperties;
    if (row.motionGraphicPropertyOverrides != null) source.motionGraphicPropertyOverrides = row.motionGraphicPropertyOverrides;
    const opacity = row.layoutOverride?.opacity;
    if (opacity != null) source.opacity = opacity;
    const placement = row.layoutPolicy?.perSource?.[id];
    if (placement) perSource[id] = placement;
    return [source];
  });
  if (!sources.length) return program;
  return {
    ...program,
    sourceScope: {
      ...scope,
      sourceItemsVersion: 1,
      sources
    },
    layoutPolicy: Object.keys(perSource).length ? {
      ...layout,
      perSource
    } : layout && Object.hasOwn(layout, "perSource") ? {
      ...layout,
      perSource: null
    } : layout ?? null
  };
}
function sourceOrder(row) {
  const order = row.sourceScope?.sourceOrder;
  return typeof order === "number" && Number.isFinite(order) ? order : Number(row.materializedFromVersion ?? 0);
}
function captionSourceRendererOwnerId(programId, source) {
  return source.sourceItemId ?? captionSourceItemId(programId, source.id ?? inferCaptionSourceId({
    source,
    index: 0
  }));
}
function resolveCaptionMotionGraphic({
  program,
  source,
  cue
}) {
  const cueCode = cue?.code;
  const cueOwnerId = cue?.codeOwnerId ?? cue?.cueRef;
  if (cueCode?.trim() && cueOwnerId) return {
    kind: "code",
    code: cueCode,
    ownerId: cueOwnerId,
    properties: cue?.motionGraphicProperties
  };
  const localPreset = cue?.captionTemplateKey ?? cue?.stylePresetOverride?.preset;
  if (isCaptionPresetRenderer(localPreset)) return presetTarget(localPreset);
  if (source?.code?.trim()) return {
    kind: "code",
    code: source.code,
    ownerId: captionSourceRendererOwnerId(program.id, source),
    properties: source.motionGraphicProperties
  };
  const sourcePreset = source?.captionTemplateKey ?? source?.preset;
  if (isCaptionPresetRenderer(sourcePreset)) return presetTarget(sourcePreset);
  const programCode = program.code;
  if (programCode?.trim()) return {
    kind: "code",
    code: programCode,
    ownerId: program.codeOwnerId ?? program.id,
    properties: program.motionGraphicProperties
  };
  const preset = cue?.captionTemplateKey ?? cue?.stylePresetOverride?.preset ?? source?.captionTemplateKey ?? source?.preset ?? program.captionTemplateKey ?? program.preset;
  return presetTarget(preset);
}
function isCaptionPresetRenderer(preset) {
  return !!preset && preset !== "custom";
}
function presetTarget(preset) {
  const key = getPresetConfigOrNull(preset)?.motionGraphicPresetKey;
  return key ? {
    kind: "builtin",
    key
  } : null;
}
function mergeCaptionMotionGraphicPropertyOverrides(...layers) {
  const result = {};
  for (const layer of layers) {
    for (const [rendererId, properties] of Object.entries(layer ?? {})) {
      if (["__proto__", "prototype", "constructor"].includes(rendererId)) continue;
      result[rendererId] = {
        ...result[rendererId],
        ...properties
      };
    }
  }
  return Object.keys(result).length ? result : null;
}
function resolveCaptionMotionGraphicProperties({
  target,
  program,
  source,
  cue
}) {
  const rendererId = target.kind === "builtin" ? `builtin-caption:${target.key}` : `caption-code:${target.ownerId}`;
  return {
    ...program.motionGraphicPropertyOverrides?.[rendererId],
    ...source?.motionGraphicPropertyOverrides?.[rendererId],
    ...cue?.motionGraphicPropertyOverrides?.[rendererId]
  };
}
function canonicalizeCaptionProgramStyle(item, dimensions) {
  item = {
    ...item,
    paginationOverride: recoverCaptionPagination(item.paginationOverride),
    presentationOverride: recoverCaptionPresentation(item.presentationOverride)
  };
  const storedCaptionStyle = recoverCaptionStyleSheet(item.captionStyle);
  const itemWithValidCaptionStyle = storedCaptionStyle ? {
    ...item,
    captionStyle: storedCaptionStyle
  } : {
    ...item,
    captionStyle: null
  };
  const merged = mergeLegacyCaptionConfig(itemWithValidCaptionStyle, item.preset, {
    fontSizeBasis: getCaptionFontSizeBasis(dimensions.compositionWidth, dimensions.compositionHeight)
  });
  const basis = getCaptionFontSizeBasis(dimensions.compositionWidth, dimensions.compositionHeight);
  const stacked = merged.displayMode === "stacked";
  const presentation = {
    decorationSlot: merged.decorationSlot ?? null,
    direction: item.presentationOverride?.direction ?? item.direction,
    ...item.presentationOverride?.explicitDirection !== void 0 ? {
      explicitDirection: item.presentationOverride.explicitDirection
    } : {},
    displayMode: merged.displayMode,
    hidePunctuation: merged.hidePunctuation ?? false,
    highlightAnimation: item.presentationOverride?.highlightAnimation ?? item.highlightBackground?.animation ?? "none",
    highlightColors: merged.highlightColors ?? null,
    ...item.presentationOverride?.punctuationMode !== void 0 ? {
      punctuationMode: item.presentationOverride.punctuationMode
    } : {},
    ...item.presentationOverride?.highlightUnit !== void 0 ? {
      highlightUnit: item.presentationOverride.highlightUnit
    } : item.highlightUnit !== null && item.highlightUnit !== void 0 ? {
      highlightUnit: item.highlightUnit
    } : {},
    stackedActiveOnTop: merged.stackedActiveOnTop ?? false,
    stackedGap: merged.stackedGap,
    stackedLineTiltDeg: merged.stackedLineTiltDeg,
    wordGlow: merged.wordGlow,
    ...item.presentationOverride
  };
  const candidate = {
    activeCue: compact$1({
      ...stacked ? backgroundToCss$1(merged.highlightBackground) : {},
      color: merged.highlightColor
    }),
    activeToken: compact$1({
      ...!stacked ? backgroundToCss$1(merged.highlightBackground) : {},
      color: merged.highlightColor
    }),
    container: compact$1({
      fontSize: Number.isFinite(merged.fontSize) ? `${merged.fontSize * basis}px` : void 0,
      fontStyle: typeof merged.fontVariant === "string" ? merged.fontVariant.toLowerCase().includes("italic") ? "italic" : "normal" : void 0,
      fontWeight: merged.fontWeight,
      letterSpacing: Number.isFinite(merged.letterSpacing) ? `${merged.letterSpacing}px` : void 0,
      lineHeight: merged.lineHeight,
      textAlign: merged.align,
      textTransform: merged.textTransform
    }),
    cue: compact$1(backgroundToCss$1(merged.normalBackground)),
    token: compact$1({
      color: merged.color,
      textShadow: merged.textShadow,
      WebkitTextStrokeColor: merged.strokeColor,
      WebkitTextStrokeWidth: Number.isFinite(merged.strokeWidth) ? `${merged.strokeWidth}px` : void 0
    }),
    version: 1
  };
  return {
    captionStyle: cascadeCaptionStyleSheets(recoverCaptionStyleSheet(candidate), storedCaptionStyle),
    fontFallbacks: Array.isArray(item.fontFallbacks) ? item.fontFallbacks : merged.fontFallbacks?.length ? merged.fontFallbacks : null,
    fontFamily: merged.fontFamily,
    paginationOverride: {
      maxCharactersPerLine: merged.maxCharactersPerLine,
      maxLines: merged.maxLines,
      wordsPerPage: merged.wordsPerPage ?? null
    },
    presentationOverride: recoverCaptionPresentation(presentation) ?? {}
  };
}
function recoverCaptionPagination(value) {
  return recoverCaptionCssProperties(value, captionPaginationV1Schema);
}
function recoverCaptionPresentation(value) {
  return recoverCaptionCssProperties(value, captionPresentationV1Schema);
}
function recoverCaptionStyleSheet(value) {
  const parsed = captionStyleSheetV1Schema.safeParse(value);
  if (parsed.success) return parsed.data;
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record2 = value;
  if (record2.version !== 1) return null;
  const recovered = {
    version: 1
  };
  const slots = {
    activeCue: captionStaticCssPropertiesSchema,
    activeToken: captionCssPropertiesSchema,
    container: captionStaticCssPropertiesSchema.omit({
      opacity: true
    }),
    cue: captionStaticCssPropertiesSchema,
    decoration: captionStaticCssPropertiesSchema,
    token: captionCssPropertiesSchema
  };
  for (const [slot, schema] of Object.entries(slots)) {
    const properties = recoverCaptionCssProperties(record2[slot], schema);
    if (properties && Object.keys(properties).length > 0) {
      recovered[slot] = properties;
    }
  }
  return recovered;
}
function backgroundToCss$1(background) {
  if (!background) return void 0;
  return {
    backgroundColor: background.color,
    borderRadius: `${background.borderRadius}px`,
    ...background.shadow ? {
      boxShadow: background.shadow
    } : {},
    paddingBlock: `${background.paddingY}px`,
    paddingInline: `${background.paddingX}px`
  };
}
function compact$1(value) {
  if (!value) return void 0;
  const entries = Object.entries(value).filter(([, entry]) => entry !== void 0);
  return entries.length ? Object.fromEntries(entries) : void 0;
}
function recoverCaptionCssProperties(value, schema) {
  const parsed = schema.safeParse(value);
  if (parsed.success) return parsed.data;
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record2 = value;
  const recovered = {};
  for (const [property, propertySchema] of Object.entries(schema.shape)) {
    if (!Object.hasOwn(record2, property)) continue;
    const result = propertySchema.safeParse(record2[property]);
    if (result.success) recovered[property] = result.data;
  }
  return recovered;
}
const SOURCE_CAPTION_STYLE_FIELDS = ["align", "color", "fontSize", "fontStyle", "highlightBackground", "highlightColor", "letterSpacing", "lineHeight", "normalBackground", "strokeColor", "strokeWidth", "textShadow", "textTransform"];
const SOURCE_PAGINATION_FIELDS = ["maxCharactersPerLine", "maxLines", "wordsPerPage"];
const SOURCE_PRESENTATION_FIELDS = ["direction", "hidePunctuation", "highlightBackground", "highlightUnit", "wordGlow"];
function buildCanonicalCaptionSourceItem(input) {
  const root = input.baseItem;
  if (root.captionRole === "program" && root.sourceScope?.sources?.length === 1) return {
    ...input.baseItem
  };
  const next = buildEffectiveCaptionSourceItem({
    ...input,
    sourcePreset: void 0,
    sourceStyle: void 0
  });
  if (input.independentPagination) {
    next.paginationOverride = {
      maxCharactersPerLine: null,
      maxLines: 0,
      wordsPerPage: null,
      ...recordOrEmpty(input.sourcePagination)
    };
  }
  if (typeof input.maxLinesOverride === "number" && Number.isFinite(input.maxLinesOverride) && input.maxLinesOverride >= 1) {
    next.paginationOverride = {
      ...recordOrEmpty(next.paginationOverride),
      maxLines: Math.floor(input.maxLinesOverride)
    };
  }
  return next;
}
function buildEffectiveCaptionCardSourceItem(item) {
  return buildLegacyCaptionCardSourceItem(item, false);
}
function buildEffectiveCaptionSourceItem({
  baseItem,
  canonicalNullsAreAuthoritative = false,
  independentPagination = false,
  maxLinesOverride,
  sourceCaptionStyle,
  sourceCode,
  sourceFontFallbacks,
  sourceFontFamily,
  sourceMotionGraphicProperties,
  sourceMotionGraphicPropertyOverrides,
  sourceOpacity,
  sourcePagination,
  sourcePresentation,
  sourcePreset,
  sourceStyle,
  sourceTemplateKey
}) {
  sourcePagination = sourcePagination == null ? sourcePagination : recoverCaptionPagination(sourcePagination);
  sourcePresentation = sourcePresentation == null ? sourcePresentation : recoverCaptionPresentation(sourcePresentation);
  if (independentPagination) {
    baseItem = {
      ...baseItem,
      maxCharactersPerLine: null,
      maxLines: 0,
      // Drop only the Program's pagination authority. The translation's own
      // legacy, canonical and layout settings are applied below as usual.
      paginationOverride: void 0,
      wordsPerPage: null
    };
  }
  let next = applyCaptionSourcePreset(baseItem, sourcePreset);
  next = {
    ...next,
    // Virtual source items must expose the same renderer as the Canvas. Keep
    // the Program's code intact for other sources that still inherit it.
    ...baseItem.captionRole === "program" || !baseItem.code?.trim() ? sourceCode?.trim() ? {
      code: sourceCode,
      motionGraphicProperties: sourceMotionGraphicProperties ?? null
    } : isCaptionPresetRenderer(sourceTemplateKey ?? sourcePreset) ? {
      code: null,
      motionGraphicProperties: null
    } : {} : {},
    motionGraphicPropertyOverrides: mergeCaptionMotionGraphicPropertyOverrides(baseItem.motionGraphicPropertyOverrides, sourceMotionGraphicPropertyOverrides)
  };
  const legacyStyle = sourceStyle ? {
    ...sourceStyle
  } : null;
  const hasCaptionStyleAuthority = sourceCaptionStyle !== void 0 && (sourceCaptionStyle !== null || canonicalNullsAreAuthoritative);
  const hasFontFallbackAuthority = sourceFontFallbacks !== void 0 && (sourceFontFallbacks !== null || canonicalNullsAreAuthoritative);
  const hasFontFamilyAuthority = sourceFontFamily !== void 0 && (sourceFontFamily !== null || canonicalNullsAreAuthoritative);
  const hasOpacityAuthority = sourceOpacity !== void 0 && (sourceOpacity !== null || canonicalNullsAreAuthoritative);
  const hasPaginationAuthority = sourcePagination !== void 0 && (sourcePagination !== null || canonicalNullsAreAuthoritative);
  const hasPresentationAuthority = sourcePresentation !== void 0 && (sourcePresentation !== null || canonicalNullsAreAuthoritative);
  const inferredSourceTemplateKey = sourceTemplateKey === void 0 && (sourceCaptionStyle != null || sourceFontFallbacks != null || sourceFontFamily != null || sourceOpacity != null || sourcePresentation != null || sourceStyle != null) ? "custom" : sourceTemplateKey;
  if (legacyStyle && hasCaptionStyleAuthority && sourceCaptionStyle === null) {
    for (const field of SOURCE_CAPTION_STYLE_FIELDS) delete legacyStyle[field];
  }
  if (legacyStyle && hasFontFamilyAuthority) delete legacyStyle.fontFamily;
  if (legacyStyle && hasFontFallbackAuthority) delete legacyStyle.fontFallbacks;
  if (legacyStyle && hasOpacityAuthority) delete legacyStyle.opacity;
  if (legacyStyle && hasPaginationAuthority && sourcePagination === null) {
    for (const field of SOURCE_PAGINATION_FIELDS) delete legacyStyle[field];
  }
  if (legacyStyle && hasPresentationAuthority && sourcePresentation === null) {
    for (const field of SOURCE_PRESENTATION_FIELDS) delete legacyStyle[field];
  }
  if (legacyStyle) {
    next = {
      ...next,
      captionStyle: withoutInheritedLegacyDeclarations(next.captionStyle, legacyStyle),
      paginationOverride: withoutInheritedLegacyKeys(next.paginationOverride, legacyStyle, {
        maxCharactersPerLine: "maxCharactersPerLine",
        maxLines: "maxLines",
        wordsPerPage: "wordsPerPage"
      }),
      presentationOverride: withoutInheritedLegacyKeys(next.presentationOverride, legacyStyle, {
        direction: "direction",
        hidePunctuation: "hidePunctuation",
        highlightBackground: "highlightAnimation",
        highlightUnit: "highlightUnit",
        wordGlow: "wordGlow"
      }),
      ...legacyStyle.align !== void 0 ? {
        align: legacyStyle.align
      } : {},
      ...legacyStyle.color !== void 0 ? {
        color: legacyStyle.color
      } : {},
      ...legacyStyle.direction !== void 0 ? {
        direction: legacyStyle.direction
      } : {},
      ...legacyStyle.fontFamily !== void 0 ? {
        fontFamily: legacyStyle.fontFamily
      } : {},
      ...legacyStyle.fontFallbacks !== void 0 ? {
        fontFallbacks: legacyStyle.fontFallbacks
      } : {},
      ...legacyStyle.fontSize !== void 0 ? {
        fontSize: legacyStyle.fontSize
      } : {},
      ...legacyStyle.hidePunctuation !== void 0 ? {
        hidePunctuation: legacyStyle.hidePunctuation
      } : {},
      ...legacyStyle.highlightBackground !== void 0 ? {
        highlightBackground: legacyStyle.highlightBackground
      } : {},
      ...legacyStyle.highlightColor !== void 0 ? {
        highlightColor: legacyStyle.highlightColor
      } : {},
      ...legacyStyle.highlightUnit !== void 0 ? {
        highlightUnit: legacyStyle.highlightUnit
      } : {},
      ...legacyStyle.letterSpacing !== void 0 ? {
        letterSpacing: legacyStyle.letterSpacing
      } : {},
      ...legacyStyle.lineHeight !== void 0 ? {
        lineHeight: legacyStyle.lineHeight
      } : {},
      ...legacyStyle.maxCharactersPerLine !== void 0 ? {
        maxCharactersPerLine: legacyStyle.maxCharactersPerLine
      } : {},
      ...legacyStyle.maxLines !== void 0 ? {
        maxLines: legacyStyle.maxLines
      } : {},
      ...legacyStyle.normalBackground !== void 0 ? {
        normalBackground: legacyStyle.normalBackground
      } : {},
      ...legacyStyle.opacity !== void 0 ? {
        opacity: legacyStyle.opacity
      } : {},
      ...legacyStyle.strokeColor !== void 0 ? {
        strokeColor: legacyStyle.strokeColor
      } : {},
      ...legacyStyle.strokeWidth !== void 0 ? {
        strokeWidth: legacyStyle.strokeWidth
      } : {},
      ...legacyStyle.textShadow !== void 0 ? {
        textShadow: legacyStyle.textShadow
      } : {},
      ...legacyStyle.textTransform !== void 0 ? {
        textTransform: legacyStyle.textTransform
      } : {},
      ...legacyStyle.wordGlow !== void 0 ? {
        wordGlow: legacyStyle.wordGlow
      } : {},
      ...legacyStyle.wordsPerPage !== void 0 ? {
        wordsPerPage: legacyStyle.wordsPerPage
      } : {},
      ...fontStylePatch(next, legacyStyle.fontStyle),
      preset: sourcePreset ?? next.preset
    };
  }
  if (hasCaptionStyleAuthority || hasFontFallbackAuthority || hasFontFamilyAuthority || hasOpacityAuthority || hasPaginationAuthority || hasPresentationAuthority) {
    next = {
      ...next,
      ...hasCaptionStyleAuthority ? {
        captionStyle: sourceCaptionStyle ? cascadeCaptionStyleSheets(parseCaptionStyle(next.captionStyle), recoverCaptionStyleSheet(sourceCaptionStyle)) : baseItem.captionStyle
      } : {},
      ...hasFontFamilyAuthority ? {
        fontFamily: sourceFontFamily ?? baseItem.fontFamily
      } : {},
      ...hasFontFallbackAuthority ? {
        fontFallbacks: sourceFontFallbacks ?? baseItem.fontFallbacks
      } : {},
      ...hasOpacityAuthority ? {
        opacity: sourceOpacity ?? baseItem.opacity
      } : {},
      ...hasPaginationAuthority ? {
        paginationOverride: sourcePagination ? {
          ...recordOrEmpty(next.paginationOverride),
          ...sourcePagination
        } : baseItem.paginationOverride
      } : {},
      ...hasPresentationAuthority ? {
        presentationOverride: sourcePresentation ? {
          ...recordOrEmpty(next.presentationOverride),
          ...sourcePresentation
        } : baseItem.presentationOverride
      } : {}
    };
  }
  if (typeof maxLinesOverride === "number" && Number.isFinite(maxLinesOverride) && maxLinesOverride >= 1) {
    next = {
      ...next,
      maxLines: Math.floor(maxLinesOverride)
    };
  }
  if (inferredSourceTemplateKey !== void 0) {
    next = {
      ...next,
      captionTemplateKey: inferredSourceTemplateKey ?? baseItem.captionTemplateKey ?? null
    };
  }
  return next;
}
function buildLegacyCaptionCardSourceItem(item, readLegacyStyles = true) {
  const sources = item.sourceScope?.sources ?? [];
  const sourceKeys = [typeof item.anchorScope?.sourceKey === "string" ? item.anchorScope.sourceKey : null, ...(item.sourceAnchors ?? []).map((anchor) => anchor.sourceId ?? null), ...(item.lines ?? []).map((line) => line.sourceId ?? null)].filter((sourceKey) => sourceKey != null);
  const exactSourceIndex = sources.findIndex((source2, index) => sourceKeys.some((sourceKey) => captionSourceMatchesExactKey({
    index,
    scopeVariant: item.sourceScope?.variant,
    source: source2,
    sourceKey
  })));
  const sourceIndex = exactSourceIndex >= 0 ? exactSourceIndex : sources.findIndex((source2, index) => sourceKeys.some((sourceKey) => captionSourceMatchesKey({
    index,
    scopeVariant: item.sourceScope?.variant,
    source: source2,
    sourceKey
  })));
  const resolvedIndex = sourceIndex >= 0 ? sourceIndex : sources.length === 1 ? 0 : -1;
  const source = resolvedIndex >= 0 ? sources[resolvedIndex] : null;
  if (!source) return readLegacyStyles ? item : {
    ...item,
    styleOverride: null,
    stylePresetOverride: null
  };
  const sourceId = source.id ?? sourceKeys[0] ?? `source-${resolvedIndex}`;
  const sourceItem = !readLegacyStyles && sources.length === 1 && item.captionRole === "program" ? item : (readLegacyStyles ? buildEffectiveCaptionSourceItem : buildCanonicalCaptionSourceItem)({
    baseItem: item,
    canonicalNullsAreAuthoritative: true,
    independentPagination: (sources.length > 1 || item.sourceScope?.sourceItemsVersion !== 1) && (source.variant?.variantKind ?? item.sourceScope?.variant?.variantKind) === "translation",
    maxLinesOverride: resolveCaptionSourceMaxLines({
      index: resolvedIndex,
      layoutPolicy: item.layoutPolicy,
      sourceId
    }),
    sourceCaptionStyle: source.captionStyle,
    sourceCode: source.code,
    sourceFontFallbacks: source.fontFallbacks,
    sourceFontFamily: source.fontFamily,
    sourceMotionGraphicProperties: source.motionGraphicProperties,
    sourceMotionGraphicPropertyOverrides: source.motionGraphicPropertyOverrides,
    sourceOpacity: source.opacity,
    sourcePagination: source.pagination,
    sourcePresentation: source.presentation,
    sourcePreset: readLegacyStyles ? source.preset : void 0,
    sourceStyle: readLegacyStyles ? source.style : void 0,
    sourceTemplateKey: source.captionTemplateKey
  });
  const cardPreset = readLegacyStyles ? item.stylePresetOverride : null;
  const cardPresetStyle = sanitizeCaptionPresetStyleSnapshot(cardPreset?.styleSnapshot);
  return {
    ...sourceItem,
    ...!readLegacyStyles ? {
      styleOverride: null,
      stylePresetOverride: null
    } : {},
    ...cardPresetStyle,
    motionGraphicPropertyOverrides: mergeCaptionMotionGraphicPropertyOverrides(sourceItem.motionGraphicPropertyOverrides, item.captionRole === "program" ? null : item.motionGraphicPropertyOverrides),
    ...readLegacyStyles ? item.styleOverride ?? {} : {},
    ...item.captionRole !== "program" && item.captionStyle ? {
      captionStyle: cascadeCaptionStyleSheets(parseCaptionStyle(sourceItem.captionStyle), parseCaptionStyle(item.captionStyle))
    } : {},
    preset: cardPreset?.preset ?? sourceItem.preset
  };
}
function normalizeSingleSourceCaptionProgram(item, readSourceAppearance = true, promoteSourceAppearance = false) {
  const sources = item.sourceScope?.sources;
  if (item.captionRole !== "program" || sources?.length !== 1) return item;
  const source = sources[0];
  const isTranslation = (source.variant?.variantKind ?? item.sourceScope?.variant?.variantKind) === "translation";
  const visualFields = ["code", "motionGraphicProperties", "motionGraphicPropertyOverrides", "preset", "captionTemplateKey", "style", "captionStyle", "fontFallbacks", "fontFamily", "opacity", "pagination", "presentation"];
  const sourceId = source.id ?? inferCaptionSourceId({
    index: 0,
    scopeVariant: item.sourceScope?.variant,
    source
  });
  const binding = {
    ...item.layoutPolicy?.perSource?.["source-0"],
    ...item.layoutPolicy?.perSource?.[sourceId]
  };
  const sourceMaxLines = resolveCaptionSourceMaxLines({
    index: 0,
    layoutPolicy: item.layoutPolicy,
    sourceId
  });
  const hasSourceLayout = item.layoutPolicy?.perSource != null || source.slotId != null;
  const hasSourceStyle = visualFields.some((field) => source[field] != null);
  if (!hasSourceStyle && !hasSourceLayout && (!isTranslation || item.sourceScope?.sourceItemsVersion === 1)) return item;
  let canonical = isTranslation && readSourceAppearance || promoteSourceAppearance ? buildEffectiveCaptionSourceItem({
    baseItem: item,
    canonicalNullsAreAuthoritative: true,
    independentPagination: true,
    sourceCaptionStyle: source.captionStyle,
    sourceCode: source.code,
    sourceFontFallbacks: source.fontFallbacks,
    sourceFontFamily: source.fontFamily,
    sourceMotionGraphicProperties: source.motionGraphicProperties,
    sourceMotionGraphicPropertyOverrides: source.motionGraphicPropertyOverrides,
    sourceOpacity: source.opacity,
    sourcePagination: source.pagination,
    sourcePresentation: source.presentation,
    sourcePreset: source.preset ?? null,
    sourceStyle: source.style ?? null,
    sourceTemplateKey: source.captionTemplateKey
  }) : item;
  if (promoteSourceAppearance && source.code?.trim()) {
    const sourceKey = `caption-code:${captionSourceRendererOwnerId(item.id, source)}`;
    const values = canonical.motionGraphicPropertyOverrides?.[sourceKey];
    if (values) {
      const {
        [sourceKey]: _sourceValues,
        ...others
      } = canonical.motionGraphicPropertyOverrides;
      canonical = {
        ...canonical,
        motionGraphicPropertyOverrides: {
          ...others,
          [`caption-code:${item.id}`]: values
        }
      };
    }
  }
  const pagination = {
    ...source.style?.maxCharactersPerLine !== void 0 ? {
      maxCharactersPerLine: source.style.maxCharactersPerLine
    } : {},
    ...source.style?.maxLines !== void 0 ? {
      maxLines: source.style.maxLines
    } : {},
    ...source.style?.wordsPerPage !== void 0 ? {
      wordsPerPage: source.style.wordsPerPage
    } : {},
    ...source.pagination ?? {},
    ...sourceMaxLines != null ? {
      maxLines: sourceMaxLines
    } : {}
  };
  if (Object.keys(pagination).length > 0 || isTranslation && readSourceAppearance) {
    canonical = {
      ...canonical,
      paginationOverride: {
        ...canonical.paginationOverride ?? {},
        ...isTranslation && readSourceAppearance ? {
          maxCharactersPerLine: canonical.maxCharactersPerLine ?? null,
          maxLines: canonical.maxLines,
          wordsPerPage: canonical.wordsPerPage ?? null
        } : {},
        ...pagination
      }
    };
  }
  if (isTranslation && readSourceAppearance && source.fontFamily != null) {
    canonical = {
      ...canonical,
      fontFamilyOverride: source.fontFamily
    };
  }
  if (hasSourceLayout) {
    const explicitPosition = binding.placementMode === "position";
    const legacyPosition = binding.placementMode == null && [binding.left, binding.top].some((value) => typeof value === "number" && Number.isFinite(value) && value !== 0);
    const directPosition = explicitPosition || legacyPosition;
    const coordinate = (value, fallback) => typeof value === "number" && Number.isFinite(value) && (explicitPosition || value !== 0) ? value : fallback;
    const slotId = directPosition ? null : resolveCaptionSourceSlotId({
      index: 0,
      layoutPolicy: item.layoutPolicy,
      sourceId,
      sourceSlotId: source.slotId
    });
    canonical = {
      ...canonical,
      ...directPosition ? {
        left: coordinate(binding.left, item.left),
        top: coordinate(binding.top, item.top)
      } : {},
      layoutPolicy: {
        ...item.layoutPolicy,
        perSource: null,
        slotId
      }
    };
  }
  const cleanSource = {
    ...source
  };
  delete cleanSource.slotId;
  for (const field of visualFields) delete cleanSource[field];
  return {
    ...canonical,
    sourceScope: {
      ...item.sourceScope,
      sources: [cleanSource]
    }
  };
}
function applyCaptionSourcePreset(item, preset) {
  if (!preset) return {
    ...item
  };
  const presetConfig = getPresetConfigOrNull(preset);
  if (!presetConfig) return {
    ...item,
    preset
  };
  return {
    ...item,
    align: presetConfig.align,
    captionStyle: null,
    color: presetConfig.color,
    decorationSlot: presetConfig.decorationSlot ?? null,
    displayMode: presetConfig.displayMode ?? "single",
    fontFallbacks: presetConfig.fontFallbacks ?? null,
    fontFamily: presetConfig.fontFamily,
    fontSize: presetConfig.fontSize,
    ...fontStylePatch(item, {
      variant: presetConfig.fontVariant,
      weight: presetConfig.fontWeight
    }),
    highlightBackground: presetConfig.highlightBackground,
    highlightColor: presetConfig.highlightColor,
    highlightColors: presetConfig.highlightColors ?? null,
    // The preset remains available at render time, so null keeps per-source
    // language resolution live (CJK off, otherwise the preset default).
    highlightUnit: null,
    letterSpacing: presetConfig.letterSpacing,
    lineHeight: presetConfig.lineHeight,
    normalBackground: presetConfig.normalBackground,
    preset,
    stackedActiveOnTop: presetConfig.stackedActiveOnTop ?? false,
    stackedGap: presetConfig.stackedGap ?? null,
    stackedLineTiltDeg: presetConfig.stackedLineTiltDeg ?? null,
    strokeColor: presetConfig.strokeColor,
    strokeWidth: presetConfig.strokeWidth,
    textShadow: presetConfig.textShadow,
    textTransform: presetConfig.textTransform,
    wordGlow: presetConfig.wordGlow ?? null,
    wordsPerPage: presetConfig.wordsPerPage ?? null
  };
}
function captionSourceMatchesExactKey({
  index,
  scopeVariant,
  source,
  sourceKey
}) {
  if (source.id === sourceKey) return true;
  if (inferCaptionSourceId({
    index,
    scopeVariant,
    source
  }) === sourceKey) {
    return true;
  }
  const variantKind = source.variant?.variantKind ?? scopeVariant?.variantKind ?? "original";
  if (variantKind !== "original" || sourceKey.includes("#")) return false;
  return source.trackId != null && sourceKey === `track:${source.trackId}` || source.itemId != null && sourceKey === `item:${source.itemId}` || source.assetId != null && sourceKey === `asset:${source.assetId}` || source.speakerId != null && sourceKey === `speaker:${source.speakerId}`;
}
function captionSourceMatchesKey({
  index,
  scopeVariant,
  source,
  sourceKey
}) {
  if (!sourceKey) return false;
  if (source.id === sourceKey) return true;
  if (sourceKey.includes("#")) {
    return inferCaptionSourceId({
      index,
      scopeVariant,
      source
    }) === sourceKey;
  }
  const matchesBase = (base) => sourceKey === base || sourceKey.startsWith(`${base}#`);
  return source.trackId != null && matchesBase(`track:${source.trackId}`) || source.itemId != null && matchesBase(`item:${source.itemId}`) || source.assetId != null && matchesBase(`asset:${source.assetId}`) || source.speakerId != null && matchesBase(`speaker:${source.speakerId}`);
}
function fontStylePatch(item, fontStyle) {
  if (!fontStyle) return {};
  return {
    ..."fontStyle" in item ? {
      fontStyle: {
        ...item.fontStyle ?? {},
        ...fontStyle
      }
    } : {},
    ..."fontStyleVariant" in item && fontStyle.variant !== void 0 ? {
      fontStyleVariant: fontStyle.variant
    } : {},
    ..."fontStyleWeight" in item && fontStyle.weight !== void 0 ? {
      fontStyleWeight: fontStyle.weight
    } : {}
  };
}
function parseCaptionStyle(value) {
  return recoverCaptionStyleSheet(value) ?? void 0;
}
function recordOrEmpty(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}
function withoutInheritedLegacyDeclarations(value, legacy) {
  const sheet = recoverCaptionStyleSheet(value);
  if (!sheet) return value;
  const next = {
    ...sheet
  };
  const clear = (slot, ...properties) => {
    if (!next[slot]) return;
    const remaining = {
      ...next[slot]
    };
    for (const property of properties) delete remaining[property];
    Object.assign(next, {
      [slot]: remaining
    });
  };
  const fields = {
    align: ["container", "textAlign"],
    color: ["token", "color"],
    fontSize: ["container", "fontSize"],
    letterSpacing: ["container", "letterSpacing"],
    lineHeight: ["container", "lineHeight"],
    strokeColor: ["token", "WebkitTextStrokeColor"],
    strokeWidth: ["token", "WebkitTextStrokeWidth"],
    textShadow: ["token", "textShadow"],
    textTransform: ["container", "textTransform"]
  };
  for (const [field, [slot, property]] of Object.entries(fields)) {
    if (Object.hasOwn(legacy, field)) clear(slot, property);
  }
  if (legacy.fontStyle?.variant !== void 0) clear("container", "fontStyle");
  if (legacy.fontStyle?.weight !== void 0) clear("container", "fontWeight");
  if (legacy.highlightColor !== void 0) {
    clear("activeCue", "color");
    clear("activeToken", "color");
  }
  for (const [field, slots] of [["normalBackground", ["cue"]], ["highlightBackground", ["activeCue", "activeToken"]]]) {
    const background = legacy[field];
    if (background === void 0) continue;
    const properties = {
      borderRadius: "borderRadius",
      color: "backgroundColor",
      paddingX: "paddingInline",
      paddingY: "paddingBlock",
      shadow: "boxShadow"
    };
    for (const slot of slots) {
      for (const [key, property] of Object.entries(properties)) {
        if (background === null || Object.hasOwn(background, key)) clear(slot, property);
      }
    }
  }
  return next;
}
function withoutInheritedLegacyKeys(value, legacy, fields) {
  const next = {
    ...recordOrEmpty(value)
  };
  for (const [field, key] of Object.entries(fields)) {
    if (Object.hasOwn(legacy, field)) delete next[key];
  }
  return next;
}
const VISUAL_FIELDS = ["align", "color", "decorationSlot", "direction", "displayMode", "fontFallbacks", "fontFamily", "fontSize", "fontStyle", "hidePunctuation", "highlightBackground", "highlightColor", "highlightColors", "highlightUnit", "letterSpacing", "lineHeight", "maxCharactersPerLine", "maxLines", "normalBackground", "stackedActiveOnTop", "stackedGap", "stackedLineTiltDeg", "strokeColor", "strokeWidth", "styleOverride", "stylePresetOverride", "textShadow", "textTransform", "wordGlow", "wordsPerPage"];
const CAPTION_CANONICAL_AUTHORITY_FIELDS = ["motionGraphicPropertyOverrides", "motionGraphicProperties", "captionStyle", "captionTemplateKey", "code", "fontFallbacks", "fontFamilyOverride", "paginationOverride", "presentationOverride", "tokenStyleSpans"];
const CAPTION_SOURCE_CANONICAL_AUTHORITY_FIELDS = ["code", "captionTemplateKey", "motionGraphicPropertyOverrides", "motionGraphicProperties", "captionStyle", "fontFallbacks", "fontFamily", "pagination", "presentation"];
function captionVisualStyleChanged(before, after) {
  if (before === after) return false;
  return !before || VISUAL_FIELDS.some((field) => !same(before[field], after[field]));
}
function existingCaptionCanonicalAuthorities(value) {
  const authorities = {};
  for (const field of CAPTION_CANONICAL_AUTHORITY_FIELDS) {
    if (value[field] != null) authorities[field] = recoverCanonicalField(field, value[field]);
  }
  const sourceScope = value.sourceScope;
  if (sourceScope && typeof sourceScope === "object" && !Array.isArray(sourceScope) && Array.isArray(sourceScope.sources)) {
    let hasCanonicalSourceStyle = false;
    const sources = sourceScope.sources.map((source) => {
      if (!source || typeof source !== "object" || Array.isArray(source)) {
        return source;
      }
      const record2 = source;
      const authority = {};
      if (record2.id != null) authority.id = record2.id;
      for (const field of CAPTION_SOURCE_CANONICAL_AUTHORITY_FIELDS) {
        if (record2[field] == null) continue;
        authority[field] = recoverCanonicalField(field, record2[field]);
        hasCanonicalSourceStyle = true;
      }
      return authority;
    });
    if (hasCanonicalSourceStyle) authorities.sourceScope = {
      sources
    };
  }
  return authorities;
}
function getCanonicalCaptionCardStorageFields({
  after,
  authoritativeCanonicalFields,
  base,
  before,
  dimensions
}) {
  const beforeStyle = storedCaptionCardLegacyStyle(before, base);
  const afterStyle = storedCaptionCardLegacyStyle(after, base);
  const style = {
    ...afterStyle
  };
  const hasLegacyStyle = Object.keys(afterStyle).length > 0;
  applyStoredCardCanonicalField({
    after,
    afterStyle,
    authoritativeCanonicalFields,
    before,
    beforeStyle,
    canonicalField: "captionStyle",
    hasLegacyStyle,
    legacyFields: CARD_CAPTION_STYLE_FIELDS,
    style
  });
  applyStoredCardCanonicalField({
    after,
    afterStyle,
    authoritativeCanonicalFields,
    before,
    beforeStyle,
    canonicalField: "fontFamilyOverride",
    hasLegacyStyle,
    legacyFields: ["fontFamily"],
    style
  });
  applyStoredCardCanonicalField({
    after,
    afterStyle,
    authoritativeCanonicalFields,
    before,
    beforeStyle,
    canonicalField: "paginationOverride",
    hasLegacyStyle,
    legacyFields: CARD_PAGINATION_FIELDS,
    style
  });
  applyStoredCardCanonicalField({
    after,
    afterStyle,
    authoritativeCanonicalFields,
    before,
    beforeStyle,
    canonicalField: "presentationOverride",
    hasLegacyStyle,
    legacyFields: CARD_PRESENTATION_FIELDS,
    style
  });
  if (Object.hasOwn(authoritativeCanonicalFields ?? {}, "tokenStyleSpans")) {
    style.tokenStyleSpans = authoritativeCanonicalFields.tokenStyleSpans ?? null;
  } else if (Object.hasOwn(after, "tokenStyleSpans")) {
    style.tokenStyleSpans = after.tokenStyleSpans == null ? null : mergeCaptionTokenStyleSpansForCompatibility({
      legacySpans: after.styleOverride?.inlineStyleSpans,
      tokenSpans: after.tokenStyleSpans
    });
  } else if (after.styleOverride?.inlineStyleSpans != null) {
    style.tokenStyleSpans = after.styleOverride.inlineStyleSpans.map((span) => captionInlineStyleSpanToTokenStyleSpan(span, before?.tokenStyleSpans?.find((candidate) => candidate.id === span.id)));
  } else if (before?.tokenStyleSpans !== void 0) {
    style.tokenStyleSpans = before.tokenStyleSpans == null ? null : mergeCaptionTokenStyleSpansForCompatibility({
      legacySpans: before.styleOverride?.inlineStyleSpans,
      tokenSpans: before.tokenStyleSpans
    });
  } else if (before?.styleOverride?.inlineStyleSpans != null) {
    style.tokenStyleSpans = before.styleOverride.inlineStyleSpans.map((span) => captionInlineStyleSpanToTokenStyleSpan(span));
  }
  const canonical = getCaptionCardCanonicalFields({
    base,
    dimensions,
    existing: before,
    style: Object.keys(style).length > 0 ? style : null
  });
  const beforeAnimation = beforeStyle["wordHighlightAnimation"];
  const afterAnimation = afterStyle["wordHighlightAnimation"];
  const withAnimation = !Object.hasOwn(authoritativeCanonicalFields ?? {}, "captionStyle") && !same(beforeAnimation, afterAnimation) ? {
    ...canonical,
    captionStyle: withCaptionCardWordAnimation(canonical.captionStyle, afterAnimation)
  } : canonical;
  const legacyPresetKey = after.stylePresetOverride?.preset;
  return {
    ...withAnimation,
    captionTemplateKey: Object.hasOwn(authoritativeCanonicalFields ?? {}, "captionTemplateKey") ? authoritativeCanonicalFields.captionTemplateKey ?? null : Object.hasOwn(after, "captionTemplateKey") ? after.captionTemplateKey ?? null : legacyPresetKey !== void 0 ? legacyPresetKey : before?.captionTemplateKey ?? null,
    code: Object.hasOwn(authoritativeCanonicalFields ?? {}, "code") ? authoritativeCanonicalFields.code ?? null : Object.hasOwn(after, "code") ? after.code ?? null : before?.code ?? null,
    motionGraphicProperties: Object.hasOwn(authoritativeCanonicalFields ?? {}, "motionGraphicProperties") ? authoritativeCanonicalFields.motionGraphicProperties ?? null : Object.hasOwn(after.styleOverride ?? {}, "motionGraphicProperties") ? after.styleOverride.motionGraphicProperties ?? null : Object.hasOwn(after, "motionGraphicProperties") ? after.motionGraphicProperties ?? null : before?.motionGraphicProperties ?? null,
    motionGraphicPropertyOverrides: Object.hasOwn(authoritativeCanonicalFields ?? {}, "motionGraphicPropertyOverrides") ? authoritativeCanonicalFields.motionGraphicPropertyOverrides ?? null : Object.hasOwn(after.styleOverride ?? {}, "motionGraphicPropertyOverrides") ? after.styleOverride.motionGraphicPropertyOverrides ?? null : Object.hasOwn(after, "motionGraphicPropertyOverrides") ? after.motionGraphicPropertyOverrides ?? null : before?.motionGraphicPropertyOverrides ?? null
  };
}
function getCaptionCardCanonicalFields({
  base,
  dimensions,
  existing,
  style
}) {
  if (!style) {
    return {
      captionStyle: null,
      captionTemplateKey: existing?.captionTemplateKey ?? null,
      fontFamilyOverride: null,
      paginationOverride: null,
      presentationOverride: null
    };
  }
  const effective = {
    ...base,
    ...style
  };
  return {
    captionStyle: style.captionStyle !== void 0 ? style.captionStyle : cascadeCaptionStyleSheets(clearChangedCaptionStyleDeclarations(existing?.captionStyle, base, effective), captionStylePatch(base, effective, dimensions)),
    captionTemplateKey: existing?.captionTemplateKey ?? null,
    fontFamilyOverride: style.fontFamilyOverride !== void 0 ? style.fontFamilyOverride : style.fontFamily === void 0 ? null : effective.fontFamily,
    paginationOverride: style.paginationOverride !== void 0 ? style.paginationOverride : sparsePagination(base, effective),
    presentationOverride: style.presentationOverride !== void 0 ? style.presentationOverride : sparsePresentation(base, effective),
    tokenStyleSpans: style.tokenStyleSpans !== void 0 ? style.tokenStyleSpans : existing?.tokenStyleSpans ?? null
  };
}
function withCanonicalCaptionStyle(before, after, dimensions) {
  if (!captionVisualStyleChanged(before, after)) return after;
  const {
    highlightUnit: _highlightUnit,
    ...presentationOverride
  } = after.presentationOverride ?? {};
  return {
    ...after,
    captionStyle: cascadeCaptionStyleSheets(clearChangedCaptionStyleDeclarations(after.captionStyle, before, after), captionStylePatch(before, after, dimensions)),
    paginationOverride: {
      ...after.paginationOverride,
      maxCharactersPerLine: after.maxCharactersPerLine ?? null,
      maxLines: after.maxLines,
      wordsPerPage: after.wordsPerPage ?? null
    },
    presentationOverride: {
      ...presentationOverride,
      decorationSlot: after.decorationSlot ?? null,
      direction: after.direction,
      displayMode: after.displayMode ?? "single",
      hidePunctuation: after.hidePunctuation ?? false,
      highlightAnimation: after.highlightBackground?.animation ?? "none",
      highlightColors: after.highlightColors ?? null,
      ...after.highlightUnit == null ? {} : {
        highlightUnit: after.highlightUnit
      },
      stackedActiveOnTop: after.stackedActiveOnTop ?? false,
      stackedGap: after.stackedGap ?? null,
      stackedLineTiltDeg: after.stackedLineTiltDeg ?? null,
      wordGlow: after.wordGlow ?? null
    }
  };
}
function backgroundToCss(background, persistReset = false) {
  if (!background) {
    if (!persistReset) return void 0;
    return {
      backgroundColor: "transparent",
      borderRadius: "0px",
      boxShadow: "none",
      paddingBlock: "0px",
      paddingInline: "0px"
    };
  }
  return compact({
    backgroundColor: background.color,
    borderRadius: `${background.borderRadius}px`,
    ...background.shadow ? {
      boxShadow: background.shadow
    } : {},
    paddingBlock: `${background.paddingY}px`,
    paddingInline: `${background.paddingX}px`
  });
}
function captionStylePatch(before, item, {
  compositionHeight,
  compositionWidth
}) {
  const changed = (field) => !before || !same(before[field], item[field]);
  const stacked = item.displayMode === "stacked";
  const container = compact({
    ...changed("fontSize") && Number.isFinite(item.fontSize) ? {
      fontSize: `${item.fontSize * getCaptionFontSizeBasis(compositionWidth, compositionHeight)}px`
    } : {},
    ...changed("fontStyle") ? {
      fontStyle: item.fontStyle.variant.toLowerCase().includes("italic") ? "italic" : "normal",
      fontWeight: item.fontStyle.weight
    } : {},
    ...changed("letterSpacing") && Number.isFinite(item.letterSpacing) ? {
      letterSpacing: `${item.letterSpacing}px`
    } : {},
    ...changed("lineHeight") ? {
      lineHeight: item.lineHeight
    } : {},
    ...changed("align") ? {
      textAlign: item.align
    } : {},
    ...changed("textTransform") ? {
      textTransform: item.textTransform ?? "none"
    } : {}
  });
  const highlightChanged = changed("highlightBackground") || changed("highlightColor") || changed("displayMode");
  return normalizeCaptionStyleSheetV1({
    ...container ? {
      container
    } : {},
    ...changed("normalBackground") ? {
      cue: backgroundToCss(item.normalBackground, before !== void 0)
    } : {},
    ...highlightChanged ? {
      activeCue: compact({
        ...backgroundToCss(stacked ? item.highlightBackground : null, before !== void 0),
        color: item.highlightColor
      }),
      activeToken: compact({
        ...backgroundToCss(stacked ? null : item.highlightBackground, before !== void 0),
        color: item.highlightColor
      })
    } : {},
    ...changed("color") || changed("textShadow") || changed("strokeColor") || changed("strokeWidth") ? {
      token: compact({
        ...changed("color") ? {
          color: item.color
        } : {},
        ...changed("textShadow") ? {
          textShadow: item.textShadow ?? "none"
        } : {},
        ...changed("strokeColor") ? {
          WebkitTextStrokeColor: item.strokeColor
        } : {},
        ...changed("strokeWidth") && Number.isFinite(item.strokeWidth) ? {
          WebkitTextStrokeWidth: `${item.strokeWidth}px`
        } : {}
      })
    } : {},
    version: 1
  });
}
function clearChangedCaptionStyleDeclarations(sheet, before, after) {
  if (!sheet || !before) return sheet;
  const changed = (field) => !same(before[field], after[field]);
  const next = {
    ...sheet,
    activeCue: sheet.activeCue ? {
      ...sheet.activeCue
    } : void 0,
    activeToken: sheet.activeToken ? {
      ...sheet.activeToken
    } : void 0,
    container: sheet.container ? {
      ...sheet.container
    } : void 0,
    cue: sheet.cue ? {
      ...sheet.cue
    } : void 0,
    token: sheet.token ? {
      ...sheet.token
    } : void 0
  };
  const drop = (slot, keys) => {
    const target = next[slot];
    if (!target) return;
    const previous = before.captionStyle?.[slot];
    for (const key of keys) {
      if (Object.hasOwn(target, key) && same(previous?.[key], target[key])) {
        delete target[key];
      }
    }
  };
  if (changed("fontSize")) drop("container", ["fontSize"]);
  if (changed("fontStyle")) drop("container", ["fontStyle", "fontWeight"]);
  if (changed("letterSpacing")) drop("container", ["letterSpacing"]);
  if (changed("lineHeight")) drop("container", ["lineHeight"]);
  if (changed("align")) drop("container", ["textAlign"]);
  if (changed("textTransform")) drop("container", ["textTransform"]);
  if (changed("normalBackground")) drop("cue", BACKGROUND_CSS_KEYS);
  if (changed("highlightBackground") || changed("highlightColor") || changed("displayMode")) {
    drop("activeCue", [...BACKGROUND_CSS_KEYS, "color"]);
    drop("activeToken", [...BACKGROUND_CSS_KEYS, "color"]);
  }
  if (after.highlightBackground && (before.highlightBackground?.animation ?? "none") !== (after.highlightBackground.animation ?? "none")) {
    drop("activeToken", ["animation"]);
  }
  if (changed("color")) drop("token", ["color"]);
  if (changed("textShadow")) drop("token", ["textShadow"]);
  if (changed("strokeColor")) drop("token", ["WebkitTextStrokeColor"]);
  if (changed("strokeWidth")) drop("token", ["WebkitTextStrokeWidth"]);
  return normalizeCaptionStyleSheetV1(next);
}
function recoverCanonicalField(field, value) {
  if (field === "captionStyle") return recoverCaptionStyleSheet(value);
  if (field === "presentation" || field === "presentationOverride") return recoverCaptionPresentation(value);
  if (field === "pagination" || field === "paginationOverride") return recoverCaptionPagination(value);
  return value;
}
const BACKGROUND_CSS_KEYS = ["backgroundColor", "borderRadius", "boxShadow", "paddingBlock", "paddingInline"];
function compact(value) {
  const result = Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== void 0));
  return Object.keys(result).length ? result : void 0;
}
function same(a, b) {
  return a === b || JSON.stringify(a) === JSON.stringify(b);
}
const CARD_CAPTION_STYLE_FIELDS = ["align", "color", "displayMode", "fontSize", "fontStyle", "highlightBackground", "highlightColor", "letterSpacing", "lineHeight", "normalBackground", "strokeColor", "strokeWidth", "textShadow", "textTransform", "wordHighlightAnimation"];
const CARD_PAGINATION_FIELDS = ["maxCharactersPerLine", "maxLines", "wordsPerPage"];
const CARD_PRESENTATION_FIELDS = ["decorationSlot", "direction", "displayMode", "hidePunctuation", "highlightBackground", "highlightColors", "highlightUnit", "stackedActiveOnTop", "stackedGap", "stackedLineTiltDeg", "wordGlow"];
function applyStoredCardCanonicalField({
  after,
  afterStyle,
  authoritativeCanonicalFields,
  before,
  beforeStyle,
  canonicalField,
  hasLegacyStyle,
  legacyFields,
  style
}) {
  if (Object.hasOwn(authoritativeCanonicalFields ?? {}, canonicalField)) {
    style[canonicalField] = authoritativeCanonicalFields[canonicalField] ?? null;
    return;
  }
  const afterValue = after[canonicalField];
  const beforeValue = before?.[canonicalField];
  const canonicalChanged = !same(afterValue, beforeValue);
  const legacyChanged = legacyFields.some((field) => !same(afterStyle[field], beforeStyle[field]));
  if (canonicalChanged && (afterValue != null || beforeValue != null || !hasLegacyStyle)) {
    style[canonicalField] = afterValue ?? null;
  } else if (!legacyChanged && beforeValue !== void 0 && (beforeValue != null || !hasLegacyStyle)) {
    style[canonicalField] = beforeValue;
  }
}
function sparsePagination(base, item) {
  const result = {};
  if (base.maxCharactersPerLine !== item.maxCharactersPerLine) result.maxCharactersPerLine = item.maxCharactersPerLine ?? null;
  if (base.maxLines !== item.maxLines) result.maxLines = item.maxLines;
  if (base.wordsPerPage !== item.wordsPerPage) result.wordsPerPage = item.wordsPerPage ?? null;
  return Object.keys(result).length ? result : null;
}
function sparsePresentation(base, item) {
  const result = {};
  if (base.decorationSlot !== item.decorationSlot) result.decorationSlot = item.decorationSlot ?? null;
  if (base.direction !== item.direction) result.direction = item.direction;
  if (base.displayMode !== item.displayMode) result.displayMode = item.displayMode ?? "single";
  if (base.hidePunctuation !== item.hidePunctuation) result.hidePunctuation = item.hidePunctuation ?? false;
  if (base.highlightBackground?.animation !== item.highlightBackground?.animation) {
    result.highlightAnimation = item.highlightBackground?.animation ?? "none";
  }
  if (!same(base.highlightColors, item.highlightColors)) result.highlightColors = item.highlightColors ?? null;
  if (base.highlightUnit !== item.highlightUnit) result.highlightUnit = item.highlightUnit ?? void 0;
  if (base.stackedActiveOnTop !== item.stackedActiveOnTop) result.stackedActiveOnTop = item.stackedActiveOnTop ?? false;
  if (base.stackedGap !== item.stackedGap) result.stackedGap = item.stackedGap ?? null;
  if (!same(base.stackedLineTiltDeg, item.stackedLineTiltDeg)) result.stackedLineTiltDeg = item.stackedLineTiltDeg ?? null;
  if (!same(base.wordGlow, item.wordGlow)) result.wordGlow = item.wordGlow ?? null;
  return Object.keys(result).length ? result : null;
}
function storedCaptionCardLegacyStyle(item, base) {
  const snapshot = sanitizeCaptionPresetStyleSnapshot(item?.stylePresetOverride?.styleSnapshot);
  const {
    fontVariant,
    fontWeight,
    wordHighlightAnimation,
    ...legacySnapshot
  } = snapshot;
  const snapshotFontStyle = snapshot.fontStyle && typeof snapshot.fontStyle === "object" && !Array.isArray(snapshot.fontStyle) ? snapshot.fontStyle : void 0;
  const aliasedFontStyle = snapshotFontStyle || fontVariant !== void 0 || fontWeight !== void 0 ? {
    variant: fontVariant ?? snapshotFontStyle?.variant ?? base?.fontStyle.variant,
    weight: fontWeight ?? snapshotFontStyle?.weight ?? base?.fontStyle.weight
  } : void 0;
  return {
    ...legacySnapshot,
    ...aliasedFontStyle ? {
      fontStyle: aliasedFontStyle
    } : {},
    ...wordHighlightAnimation !== void 0 && (snapshot.highlightUnit ?? "word") === "word" ? {
      wordHighlightAnimation
    } : {},
    ...item?.styleOverride ?? {}
  };
}
function withCaptionCardWordAnimation(sheet, animation) {
  if (!sheet && animation === void 0) return null;
  const activeToken = {
    ...sheet?.activeToken ?? {}
  };
  if (animation === void 0) delete activeToken.animation;
  else activeToken.animation = animation;
  const {
    activeToken: _activeToken,
    ...rest
  } = sheet ?? {};
  return normalizeCaptionStyleSheetV1({
    ...rest,
    ...Object.keys(activeToken).length > 0 ? {
      activeToken
    } : {},
    version: 1
  });
}
function createDefaultCaptionsItem({
  compositionHeight,
  compositionWidth,
  durationInFrames,
  id = crypto.randomUUID(),
  trackId
}) {
  const fontSize = getCaptionDefaultFontSize(compositionWidth, compositionHeight);
  const geometry = getCaptionDefaultGeometry({
    compositionHeight,
    compositionWidth,
    fontSize,
    lineHeight: 1.2,
    maxLines: CAPTION_MAX_LINES_AUTO
  });
  const item = {
    align: "center",
    captionRole: "program",
    captionStartInSeconds: 0,
    color: "#ffffff",
    direction: "ltr",
    durationInFrames,
    fadeInDurationInSeconds: 0,
    fadeOutDurationInSeconds: 0,
    fontFamily: "Roboto",
    fontSize,
    fontStyle: {
      variant: "normal",
      weight: "700"
    },
    from: 0,
    height: geometry.height,
    hidePunctuation: true,
    highlightBackground: null,
    highlightColor: "#ffffff",
    id,
    isDraggingInTimeline: false,
    left: geometry.left,
    letterSpacing: 0,
    lineHeight: 1.2,
    // null = "auto": the language- + aspect-aware default is picked at render
    // (deriveCaptionSegmentationBudget), so a Chinese caption isn't stamped with
    // a Latin-sized budget at create time (no transcript is available yet here).
    maxCharactersPerLine: null,
    maxLines: CAPTION_MAX_LINES_AUTO,
    normalBackground: null,
    opacity: 1,
    preset: "none",
    rotation: 0,
    sourceScope: explicitSingleSourceScope(trackId),
    strokeColor: "#000000",
    strokeWidth: 0,
    textShadow: "none",
    textTransform: "none",
    top: geometry.top,
    trackId,
    type: "captions",
    width: geometry.width
  };
  return withCanonicalCaptionStyle(void 0, item, {
    compositionHeight,
    compositionWidth
  });
}
function resolveCaptionTrackAppearance(track, item) {
  if (item && item.trackId !== track.id) throw new Error("Caption appearance requires the item's owning track");
  const base = item?.data.appearanceMode === "snapshot" ? {} : item?.data.styleMode === "snapshot" ? {
    ...track.captionConfig.appearance.height == null ? {} : {
      height: track.captionConfig.appearance.height
    },
    ...track.captionConfig.appearance.left == null ? {} : {
      left: track.captionConfig.appearance.left
    },
    ...track.captionConfig.appearance.top == null ? {} : {
      top: track.captionConfig.appearance.top
    },
    ...track.captionConfig.appearance.width == null ? {} : {
      width: track.captionConfig.appearance.width
    }
  } : track.captionConfig.appearance;
  const override = item?.data.appearanceOverride ?? {};
  const spans = new Map([...base.tokenStyleSpans ?? [], ...override.tokenStyleSpans ?? []].map((span) => [span.id, span]));
  const ownsCode = Object.hasOwn(override, "code");
  const ownsTemplate = override.captionTemplateKey != null && override.captionTemplateKey !== "custom";
  return {
    ...base,
    ...override,
    captionStyle: cascadeCaptionStyleSheets(base.captionStyle, override.captionStyle),
    paginationOverride: {
      ...base.paginationOverride,
      ...override.paginationOverride
    },
    presentationOverride: {
      ...base.presentationOverride,
      ...override.presentationOverride
    },
    motionGraphicPropertyOverrides: mergeCaptionMotionGraphicPropertyOverrides(base.motionGraphicPropertyOverrides, override.motionGraphicPropertyOverrides),
    tokenStyleSpans: [...spans.values()],
    code: ownsCode ? override.code : ownsTemplate ? null : base.code,
    ...base.nativeTemplate !== void 0 || override.nativeTemplate !== void 0 ? {
      nativeTemplate: ownsCode || ownsTemplate ? override.nativeTemplate ?? null : override.nativeTemplate ?? base.nativeTemplate
    } : {},
    codeOwnerId: ownsCode ? override.codeOwnerId ?? item.id : ownsTemplate ? null : base.codeOwnerId ?? track.id,
    motionGraphicProperties: ownsCode ? override.motionGraphicProperties ?? null : override.motionGraphicProperties ?? base.motionGraphicProperties ?? null
  };
}
function resolveCaptionTrackItemView(track, item, settings = {
  enabled: true
}) {
  const appearance2 = resolveCaptionTrackAppearance(track, item);
  const code = appearance2.code;
  const builtinKey = getPresetConfigOrNull(appearance2.captionTemplateKey)?.motionGraphicPresetKey;
  const renderer = code?.trim() ? {
    kind: "code",
    code,
    ownerId: appearance2.codeOwnerId ?? track.id,
    properties: appearance2.motionGraphicProperties
  } : builtinKey ? {
    kind: "builtin",
    key: builtinKey
  } : null;
  const propertyKey = renderer?.kind === "code" ? `caption-code:${renderer.ownerId}` : renderer?.kind === "builtin" ? `builtin-caption:${renderer.key}` : null;
  return {
    appearance: appearance2,
    durationInFrames: item.durationInFrames,
    from: item.from,
    hidden: !settings.enabled || track.hidden || item.data.hidden,
    id: item.id,
    lines: item.data.lines,
    locked: track.locked || item.data.locked === true,
    renderer,
    rendererProperties: propertyKey ? appearance2.motionGraphicPropertyOverrides?.[propertyKey] ?? {} : {},
    trackId: track.id
  };
}
const renderedItems = /* @__PURE__ */ new WeakMap();
function captionTrackItemForRender(track, item, dimensions) {
  const key = `${dimensions.compositionWidth}:${dimensions.compositionHeight}`;
  const cached = renderedItems.get(item);
  if (cached?.track === track && cached.dimensions === key) return cached.item;
  const view = resolveCaptionTrackItemView(track, item);
  const base = createDefaultCaptionsItem({
    ...dimensions,
    durationInFrames: item.durationInFrames,
    id: item.id,
    trackId: track.id
  });
  const rendered = {
    ...base,
    ...view.appearance,
    captionRole: "materialized",
    captionStyle: view.appearance.captionStyle ?? base.captionStyle,
    presentationOverride: {
      ...base.presentationOverride,
      ...view.appearance.presentationOverride
    },
    codeOwnerId: view.renderer?.kind === "code" ? view.renderer.ownerId : null,
    durationInFrames: item.durationInFrames,
    editMode: "custom",
    fadeEnvelope: item.data.fadeEnvelope,
    from: item.from,
    id: item.id,
    lines: item.data.lines,
    preset: view.appearance.captionTemplateKey ?? "custom",
    sourceAnchors: item.data.binding?.anchors ?? item.data.referenceAnchors ?? null,
    sourceScope: null,
    isCaptionTrackItem: true,
    translations: item.data.translations ?? null,
    trackId: track.id
  };
  renderedItems.set(item, {
    dimensions: key,
    item: rendered,
    track
  });
  return rendered;
}
const renderedItemSets = [];
function getCaptionTrackRenderItems(state) {
  if (state.captionTopologyVersion !== 2 || state.captionSettings?.enabled === false) return [];
  const cachedIndex = renderedItemSets.findIndex((entry) => entry.items === state.captionItems && entry.tracks === state.captionTracks && entry.width === state.compositionWidth && entry.height === state.compositionHeight);
  if (cachedIndex !== -1) {
    const [cached] = renderedItemSets.splice(cachedIndex, 1);
    renderedItemSets.unshift(cached);
    return cached.result;
  }
  const tracks = new Map((state.captionTracks ?? []).map((track) => [track.id, track]));
  const result = [];
  for (const item of Object.values(state.captionItems ?? {})) {
    const track = tracks.get(item.trackId);
    if (track && !track.hidden && !item.data.hidden) result.push(captionTrackItemForRender(track, item, state));
  }
  result.sort((a, b) => {
    const order = (tracks.get(a.trackId)?.order ?? 0) - (tracks.get(b.trackId)?.order ?? 0);
    return order || a.from - b.from || a.id.localeCompare(b.id);
  });
  renderedItemSets.unshift({
    items: state.captionItems,
    tracks: state.captionTracks,
    width: state.compositionWidth,
    height: state.compositionHeight,
    result
  });
  if (renderedItemSets.length > 2) renderedItemSets.pop();
  return result;
}
const CAPTION_TOPOLOGY_VERSION = 2;
const captionTokenStyleSpanSchema = object({
  activeStyle: captionCssPropertiesSchema.optional(),
  emphasis: boolean().optional(),
  endOffset: number().int().nonnegative(),
  id: string().min(1),
  languageCode: string().nullable().optional(),
  lineIndex: number().int().nonnegative(),
  presentationSourceId: string().nullable().optional(),
  selectedText: string(),
  sourceTokenIds: array(string().min(1)).min(1).nullable().optional(),
  startOffset: number().int().nonnegative(),
  style: captionStaticCssPropertiesSchema,
  tokenIds: array(string().min(1)).min(1).nullable().optional(),
  variantKind: _enum(["original", "translation"]).nullable().optional()
}).strict().refine((span) => span.endOffset > span.startOffset, "Invalid text span").refine((span) => (span.sourceTokenIds?.length ?? 0) > 0 || (span.tokenIds?.length ?? 0) > 0, "Caption token style spans require a token anchor");
const captionTokenStyleSpansSchema = array(captionTokenStyleSpanSchema);
const rendererPropertyKeySchema = string().min(1).refine((key) => !["__proto__", "constructor", "prototype"].includes(key), "Unsafe renderer property key");
const rendererPropertyValueSchema = union([string(), number().finite(), boolean(), tuple$1([number().finite(), number().finite()])]);
const captionTrackAppearanceSchema = object({
  captionStyle: captionStyleSheetV1Schema.nullable().optional(),
  captionTemplateKey: string().nullable().optional(),
  code: string().nullable().optional(),
  codeOwnerId: string().min(1).nullable().optional(),
  fadeInDurationInSeconds: number().finite().nonnegative().optional(),
  fadeOutDurationInSeconds: number().finite().nonnegative().optional(),
  fontFallbacks: array(string().min(1)).nullable().optional(),
  fontFamily: string().min(1).optional(),
  fontFamilyOverride: string().min(1).nullable().optional(),
  height: number().finite().positive().optional(),
  left: number().finite().optional(),
  motionGraphicProperties: array(record(string(), json())).nullable().optional(),
  motionGraphicPropertyOverrides: record(string().regex(/^(?:caption-code|builtin-caption):.+$/), record(rendererPropertyKeySchema, rendererPropertyValueSchema)).nullable().optional(),
  nativeTemplate: object({
    code: string(),
    properties: record(string(), json()).optional(),
    capabilities: captionTemplateCapabilitiesSchema.optional(),
    runtime: _enum(["remotion", "html"])
  }).strict().nullable().optional(),
  opacity: number().finite().min(0).max(1).optional(),
  paginationOverride: captionPaginationV1Schema.nullable().optional(),
  presentationOverride: captionPresentationV1Schema.nullable().optional(),
  rotation: number().finite().optional(),
  tokenStyleSpans: captionTokenStyleSpansSchema.nullable().optional(),
  top: number().finite().optional(),
  trackMatte: captionPresetTrackMatteSchema.nullable().optional(),
  width: number().finite().positive().optional()
}).strict();
function assertCaptionTrackAppearance(value) {
  captionTrackAppearanceSchema.parse(value);
}
function assertCaptionTrackTopology(topology) {
  const tracks = /* @__PURE__ */ new Map();
  for (const track of topology.tracks) {
    if (!track.id || tracks.has(track.id)) throw new Error("Caption track identities must be nonempty and unique");
    if (!track.timelineId || track.trackType !== "caption") throw new Error("Caption tracks require timeline ownership");
    if (!Number.isInteger(track.order)) throw new Error("Caption track order must be an integer");
    if (typeof track.hidden !== "boolean" || typeof track.locked !== "boolean" || track.name !== null && typeof track.name !== "string") throw new Error("Caption track requires valid visibility, locking and naming state");
    const config = track.captionConfig;
    if (!config || !config.appearance || typeof config.appearance !== "object" || Array.isArray(config.appearance) || config.source !== null && (!config.source || typeof config.source !== "object" || Array.isArray(config.source)) || !Array.isArray(config.suppressedBindings)) throw new Error("Caption track requires source, appearance and suppression configuration");
    if (config.captionSourceId != null && (typeof config.captionSourceId !== "string" || !config.captionSourceId)) throw new Error("Invalid caption source identity");
    if (config.source) {
      for (const key of ["assetId", "itemId", "speakerId", "trackId"]) {
        const value = config.source[key];
        if (value != null && (typeof value !== "string" || !value || value.length > 1e3)) throw new Error("Invalid caption source reference");
      }
      for (const key of ["includeHiddenTracks", "includeMuted"]) {
        const value = config.source[key];
        if (value != null && typeof value !== "boolean") throw new Error("Invalid caption source visibility");
      }
    }
    assertCaptionTrackAppearance(config.appearance);
    if (config.generationFingerprint != null && typeof config.generationFingerprint !== "string") throw new Error("Invalid caption generation fingerprint");
    if (config.migrationBaseline != null) {
      const baseline = config.migrationBaseline;
      if (baseline.requiresRebase != null && typeof baseline.requiresRebase !== "boolean") throw new Error("Invalid caption migration baseline rebase flag");
      if (baseline.version !== 1 || typeof baseline.inputFingerprint !== "string" || !baseline.inputFingerprint || !Number.isSafeInteger(baseline.wordCount) || baseline.wordCount < 0 || !Array.isArray(baseline.assetIds) || baseline.assetIds.some((id) => typeof id !== "string" || !id)) throw new Error("Invalid caption migration generation baseline");
    }
    if (config.archivedPageOverrides != null && (!Array.isArray(config.archivedPageOverrides) || config.archivedPageOverrides.some((entry) => !entry || typeof entry.legacyOwnerId !== "string" || !entry.legacyOwnerId || typeof entry.pageKey !== "string" || !entry.pageKey || entry.reason !== "missing-source-occurrence" || !entry.appearance || typeof entry.appearance !== "object" || Array.isArray(entry.appearance)))) {
      throw new Error("Invalid archived caption page override");
    }
    for (const binding of config.suppressedBindings) assertCaptionSourceBinding(binding);
    if (config.generationScope != null && config.generationScope !== "source" && config.generationScope !== "bound-items") throw new Error("Caption track requires a supported generation scope");
    tracks.set(track.id, track);
  }
  const ids = /* @__PURE__ */ new Set();
  for (const item of topology.items) {
    if (!item.id || ids.has(item.id)) throw new Error("Caption item identities must be nonempty and unique");
    ids.add(item.id);
    const track = tracks.get(item.trackId);
    if (!track) throw new Error("Caption items require one existing parent track");
    if (!Number.isInteger(item.from) || item.from < 0 || item.from > 2147483647 || !Number.isInteger(item.durationInFrames) || item.durationInFrames <= 0 || item.durationInFrames > 2147483647) throw new Error("Caption items require a valid timeline frame range");
    if (!item.data || typeof item.data !== "object") throw new Error("Caption item data must be an object");
    if (item.data.locked != null && typeof item.data.locked !== "boolean") throw new Error("Caption item lock must be boolean");
    if (item.data.referenceAnchors != null && (!Array.isArray(item.data.referenceAnchors) || item.data.referenceAnchors.some((anchor) => !anchor || typeof anchor !== "object" || Array.isArray(anchor)))) throw new Error("Caption visual references must be an anchor array");
    const envelope = item.data.fadeEnvelope;
    if (envelope && (!Number.isFinite(envelope.from) || envelope.from < 0 || !Number.isFinite(envelope.durationInFrames) || envelope.durationInFrames <= 0 || !Number.isFinite(envelope.fadeInDurationInSeconds) || envelope.fadeInDurationInSeconds < 0 || !Number.isFinite(envelope.fadeOutDurationInSeconds) || envelope.fadeOutDurationInSeconds < 0)) throw new Error("Caption fade envelope must use finite nonnegative timing");
    const binding = item.data.binding;
    if (item.data.generationKey != null && typeof item.data.generationKey !== "string" || item.data.appearanceMode != null && !["inherit", "snapshot"].includes(item.data.appearanceMode) || item.data.styleMode != null && item.data.styleMode !== "snapshot" || typeof item.data.hidden !== "boolean" || !Array.isArray(item.data.lines) || !Array.isArray(item.data.authoredFields) || item.data.authoredFields.some((field) => !["segmentation", "text", "timing"].includes(field)) || !item.data.appearanceOverride || typeof item.data.appearanceOverride !== "object" || Array.isArray(item.data.appearanceOverride) || binding !== null && (!binding || typeof binding !== "object")) throw new Error("Caption item requires explicit content, authored fields, visibility and appearance");
    if (binding) assertCaptionSourceBinding(binding);
    assertCaptionTrackAppearance(item.data.appearanceOverride);
    if (binding && (!track.captionConfig.source || binding.sourceKey !== captionTrackSourceKey(track.captionConfig.source))) throw new Error("Caption binding must match its parent track source");
    for (const line of item.data.lines) {
      if (typeof line.text !== "string" || line.tokens != null && !Array.isArray(line.tokens)) throw new Error("Caption lines require text and optional word tokens");
      for (const token of line.tokens ?? []) {
        if (typeof token.text !== "string") throw new Error("Caption words require text");
        if (token.from != null && !Number.isFinite(token.from) || token.durationInFrames != null && (!Number.isFinite(token.durationInFrames) || token.durationInFrames < 0)) throw new Error("Caption word timing must be finite");
      }
    }
  }
}
function captionTrackSourceKey(source) {
  const variant = source.variant;
  return JSON.stringify([source.assetId ?? null, source.itemId ?? null, source.speakerId ?? null, source.trackId ?? null, variant?.variantKind ?? "original", variant?.languageCode ?? null, variant?.sourceLanguageCode ?? null, variant?.variantGroupId ?? null, variant?.fallback ?? "empty"]);
}
function assertCaptionSourceBinding(binding) {
  if (typeof binding.sourceKey !== "string" || !binding.sourceKey || !Array.isArray(binding.anchors) || !binding.anchors.length || binding.anchors.some((anchor) => {
    const occurrence = anchor.media?.id ?? anchor.itemId;
    return typeof occurrence !== "string" || !occurrence || anchor.sourceTokenIds != null && (!Array.isArray(anchor.sourceTokenIds) || anchor.sourceTokenIds.some((id) => typeof id !== "string" || !id)) || !anchor.sourceTokenIds?.length && !(anchor.sourceStartMs != null && anchor.sourceEndMs != null && Number.isFinite(anchor.sourceStartMs) && Number.isFinite(anchor.sourceEndMs) && anchor.sourceEndMs > anchor.sourceStartMs);
  })) throw new Error("Caption binding requires occurrence-scoped tokens or a finite source range");
}
function importCloudCaptionWordBindings(item, fps, context) {
  const anchors = item.data.binding?.anchors ?? [];
  const time = (frames) => Math.round(frames / fps * 1e6);
  const sources = /* @__PURE__ */ new Map();
  const currentById = new Map(context.sourceOccurrences.map((source) => [source.id, source]));
  for (const anchor of anchors) {
    const media = anchor.media;
    if (!media) continue;
    sources.set(media.id, {
      ...media,
      stream: currentById.get(media.id)?.stream ?? media.stream,
      start: time(media.start),
      end: time(media.end),
      sourceStart: media.sourceStart * 1e3,
      rate: media.rate * fps / 1e3
    });
  }
  const tokenBindings = /* @__PURE__ */ new Map();
  let detached = false;
  for (const [lineIndex, line] of item.data.lines.entries()) {
    const tokens = line.tokens?.length ? line.tokens : [{
      text: line.text
    }];
    for (const [tokenIndex, token] of tokens.entries()) {
      if (!item.data.binding) continue;
      const sourceIds = token.sourceTokenIds?.length ? token.sourceTokenIds : token.id && anchors.some((anchor) => anchor.sourceTokenIds?.includes(token.id)) ? [token.id] : [];
      if (!sourceIds.length && !token.text.trim()) continue;
      const start = time(item.from + (token.from ?? 0));
      const end = time(item.from + (token.from ?? 0) + (token.durationInFrames ?? item.durationInFrames));
      const overlaps = (source2) => end > start ? source2.start < end && source2.end > start : source2.start <= start && source2.end > start;
      const candidates = /* @__PURE__ */ new Map();
      for (const anchor of anchors) {
        const ids = sourceIds.filter((id) => anchor.sourceTokenIds?.includes(id));
        const occurrence = anchor.media?.id ?? anchor.itemId;
        if (occurrence && ids.length) candidates.set(occurrence, [.../* @__PURE__ */ new Set([...candidates.get(occurrence) ?? [], ...ids])]);
      }
      for (const id of sourceIds.filter((value) => ![...candidates.values()].some((ids) => ids.includes(value)))) {
        const assetId = context.sourceTokenAssetIds?.get(id);
        const current = context.sourceOccurrences.filter((source3) => assetId && source3.assetId === assetId && source3.trackId === context.sourceTrackId && overlaps(source3));
        if (current.length !== 1) throw new UnsupportedCloudCaptionTrackError("incomplete or ambiguous word occurrence");
        const source2 = current[0];
        sources.set(source2.id, source2);
        candidates.set(source2.id, [...candidates.get(source2.id) ?? [], id]);
      }
      if (!sourceIds.length && item.data.authoredFields.includes("text")) {
        for (const source2 of sources.values()) if (overlaps(source2)) candidates.set(source2.id, []);
      }
      let occurrences = [...candidates.keys()];
      if (occurrences.length > 1) {
        if (occurrences.some((id) => !sources.has(id))) throw new UnsupportedCloudCaptionTrackError("incomplete or ambiguous word occurrence");
        occurrences = occurrences.filter((id) => overlaps(sources.get(id)));
        const ordered = occurrences.map((id) => sources.get(id)).sort((a, b) => a.start - b.start);
        if (ordered.some((source2, index) => index > 0 && source2.start < ordered[index - 1].end)) throw new UnsupportedCloudCaptionTrackError("incomplete or ambiguous word occurrence");
      }
      if (!occurrences.length) {
        if (!sourceIds.length && context.sourceVariantKind === "translation" && item.data.authoredFields.includes("text") && sources.size) {
          detached = true;
          continue;
        }
        throw new UnsupportedCloudCaptionTrackError("incomplete or ambiguous word occurrence");
      }
      const source = occurrences.length === 1 ? sources.get(occurrences[0]) : void 0;
      const sourceRanges = occurrences.flatMap((id) => {
        const occurrence = sources.get(id);
        if (!occurrence) return [];
        return [{
          occurrenceId: id,
          start: occurrence.sourceStart + (Math.max(start, occurrence.start) - occurrence.start) * occurrence.rate,
          end: occurrence.sourceStart + (Math.min(end, occurrence.end) - occurrence.start) * occurrence.rate
        }];
      });
      tokenBindings.set(`${lineIndex}:${tokenIndex}`, {
        ...sourceIds.length ? {
          sourceTokenIds: sourceIds
        } : {},
        ...occurrences.length === 1 ? {
          sourceOccurrenceId: occurrences[0]
        } : {
          sourceBindings: occurrences.map((id) => ({
            occurrenceId: id,
            sourceTokenIds: candidates.get(id)
          })),
          sourceRanges
        },
        ...source ? {
          sourceRange: {
            occurrenceId: source.id,
            start: source.sourceStart + (start - source.start) * source.rate,
            end: source.sourceStart + (end - source.start) * source.rate
          }
        } : {}
      });
    }
  }
  return {
    detached,
    card: item.data.binding && sources.size && !detached ? {
      sourceClock: {
        version: 1,
        sources: [...sources.values()]
      }
    } : {},
    token: (lineIndex, tokenIndex) => detached ? {} : tokenBindings.get(`${lineIndex}:${tokenIndex}`) ?? {}
  };
}
function checkAppearance(appearance2, importCaptionTemplate) {
  if (appearance2.nativeTemplate && !importCaptionTemplate) throw new UnsupportedCloudCaptionTrackError("native template source requiring materialization");
  if (!importCaptionTemplate && (appearance2.code || appearance2.motionGraphicProperties?.length || Object.keys(appearance2.motionGraphicPropertyOverrides ?? {}).length || appearance2.codeOwnerId)) throw new UnsupportedCloudCaptionTrackError("custom renderer or property namespace");
  if (appearance2.rotation || appearance2.fadeInDurationInSeconds || appearance2.fadeOutDurationInSeconds) throw new UnsupportedCloudCaptionTrackError("rotation or fade clocks");
  const selfContained = !!appearance2.fontFamily && !!appearance2.captionStyle?.container?.fontSize;
  const renderer = !!(appearance2.code?.trim() || appearance2.nativeTemplate || getPresetConfigOrNull(appearance2.captionTemplateKey)?.motionGraphicPresetKey);
  if (appearance2.captionTemplateKey && appearance2.captionTemplateKey !== "custom" && appearance2.captionTemplateKey !== "none" && !getPresetConfigOrNull(appearance2.captionTemplateKey) && !captionCatalogTemplateId(appearance2.captionTemplateKey) && !getUserCaptionPresetId(appearance2.captionTemplateKey) && !selfContained && !renderer) throw new UnsupportedCloudCaptionTrackError("template");
  if ((captionCatalogTemplateId(appearance2.captionTemplateKey) || getUserCaptionPresetId(appearance2.captionTemplateKey)) && !selfContained && !renderer) throw new UnsupportedCloudCaptionTrackError("incomplete preset appearance");
  if (getPresetConfigOrNull(appearance2.captionTemplateKey)?.motionGraphicPresetKey && !importCaptionTemplate) throw new UnsupportedCloudCaptionTrackError("built-in code renderer");
}
function nativeAppearance(track, item, dimensions, importCaptionTemplate) {
  const rendered = captionTrackItemForRender(track, item, dimensions);
  const config = mergeCaptionConfig(rendered, rendered.captionTemplateKey, {
    fontSizeBasis: getCaptionFontSizeBasis(dimensions.compositionWidth, dimensions.compositionHeight)
  });
  const projected = captionPresetConfigToMemoryStyle(config);
  const active = {
    ...rendered.captionStyle?.activeCue,
    ...rendered.captionStyle?.activeToken
  };
  const highlightBackground = active.backgroundColor === "transparent" ? null : projected.activeToken.background;
  const style = {
    ...projected,
    activeToken: {
      ...projected.activeToken,
      background: highlightBackground,
      animation: rendered.captionStyle?.activeToken && Object.hasOwn(rendered.captionStyle.activeToken, "animation") ? rendered.captionStyle.activeToken.animation : config.wordHighlightAnimation ?? null
    },
    stackedActiveStyle: {
      ...projected.stackedActiveStyle,
      background: highlightBackground
    },
    normalBackground: rendered.captionStyle?.cue?.backgroundColor === "transparent" ? null : projected.normalBackground,
    token: {
      animation: rendered.captionStyle?.token && Object.hasOwn(rendered.captionStyle.token, "animation") ? rendered.captionStyle.token.animation : config.tokenAnimation ?? null
    },
    direction: config.direction,
    punctuationMode: config.punctuationMode,
    chineseScript: config.chineseScript,
    reveal: config.reveal ?? {
      mode: "all",
      unit: "word"
    },
    maxCharactersPerLine: config.maxCharactersPerLine,
    maxLines: config.maxLines,
    opacity: rendered.opacity,
    preset: rendered.captionTemplateKey ?? "custom"
  };
  const resolved = resolveCaptionTrackAppearance(track, item);
  const template = importCaptionTemplate?.(resolved, item.id, dimensions);
  style.template = template ?? null;
  if (!template && (resolved.motionGraphicProperties?.length || Object.keys(resolved.motionGraphicPropertyOverrides ?? {}).length)) throw new UnsupportedCloudCaptionTrackError("properties without a renderer");
  return {
    style,
    height: rendered.height,
    left: rendered.left,
    top: rendered.top,
    width: rendered.width
  };
}
function nativeItem(track, item, timeline, fps, importCaptionTemplate, sourceOccurrences = [], sourceTokenAssetIds, usedTokenIds = /* @__PURE__ */ new Set(), usedStyleRangeIds = /* @__PURE__ */ new Set(), detachedSource = false) {
  const importedCaptionData = cloneModelState(item.data);
  if (detachedSource) item = {
    ...item,
    data: {
      ...item.data,
      binding: null
    }
  };
  checkAppearance(item.data.appearanceOverride, importCaptionTemplate);
  const override = item.data.appearanceOverride;
  const itemSheet = override.captionStyle;
  const snapshot = item.data.appearanceMode === "snapshot";
  if (item.data.lines.some((line) => line.styleSlot && !["primary", "translation"].includes(line.styleSlot))) throw new UnsupportedCloudCaptionTrackError("line style slot");
  item = {
    ...item,
    data: {
      ...item.data,
      lines: item.data.lines.map((line) => {
        if (!line.tokens?.length || line.tokens.map((token) => token.text).join("") === line.text) return line;
        const text = restoreCaptionPaginationText(
          line.text,
          // Explicit separator tokens must not be counted again before the next word.
          line.tokens.map((token) => token.text.trim() ? token.text : "")
        );
        if (text.join("") !== line.text || text.some((value, index) => value.replace(/\s/gu, "") !== line.tokens[index].text.replace(/\s/gu, ""))) throw new UnsupportedCloudCaptionTrackError("divergent line and word text");
        return {
          ...line,
          tokens: line.tokens.map((token, index) => ({
            ...token,
            text: text[index]
          }))
        };
      })
    }
  };
  if (item.data.fadeEnvelope && (item.data.fadeEnvelope.fadeInDurationInSeconds || item.data.fadeEnvelope.fadeOutDurationInSeconds)) throw new UnsupportedCloudCaptionTrackError("item fade envelope");
  const appearance2 = nativeAppearance(track, item, timeline, importCaptionTemplate);
  const empty = {
    ...item,
    data: {
      ...item.data,
      appearanceMode: "inherit",
      appearanceOverride: {}
    }
  };
  const inherited = nativeAppearance(track, empty, timeline, importCaptionTemplate);
  const different = (left, right) => JSON.stringify(left) !== JSON.stringify(right);
  const style = item.data.appearanceMode === "snapshot" ? appearance2.style : Object.fromEntries(Object.entries(appearance2.style).flatMap(([key, value]) => {
    const parent = inherited.style[key];
    if (["token", "activeToken", "stackedActiveStyle"].includes(key) && value && typeof value === "object") {
      const sparse = Object.fromEntries(Object.entries(value).filter(([field, child]) => different(child, parent && typeof parent === "object" ? parent[field] : void 0)));
      return Object.keys(sparse).length ? [[key, sparse]] : [];
    }
    return different(value, parent) ? [[key, value]] : [];
  }));
  const geometry = Object.fromEntries(["height", "left", "top", "width"].flatMap((key) => snapshot || appearance2[key] !== inherited[key] || Object.hasOwn(item.data.appearanceOverride, key) ? [[key, appearance2[key]]] : []));
  const force = (key) => {
    const value = appearance2.style[key];
    if (value !== void 0) style[key] = value;
  };
  const forceSlot = (key, field) => {
    const value = appearance2.style[key];
    if (!value || !Object.hasOwn(value, field)) return;
    style[key] = {
      ...style[key],
      [field]: value[field]
    };
  };
  if (override.captionTemplateKey) Object.assign(style, appearance2.style);
  if (["code", "codeOwnerId", "nativeTemplate", "motionGraphicProperties", "motionGraphicPropertyOverrides"].some((key) => Object.hasOwn(override, key))) force("template");
  if (override.fontFamily || override.fontFamilyOverride) force("fontFamily");
  if (override.fontFallbacks !== void 0) force("fontFallbacks");
  if (override.opacity !== void 0) force("opacity");
  const containerMap = {
    fontSize: "fontSize",
    fontStyle: "fontStyle",
    fontWeight: "fontStyle",
    letterSpacing: "letterSpacing",
    lineHeight: "lineHeight",
    textAlign: "align",
    textTransform: "textTransform"
  };
  for (const key of Object.keys(itemSheet?.container ?? {})) force(containerMap[key]);
  const tokenMap = {
    color: "color",
    WebkitTextStrokeColor: "strokeColor",
    WebkitTextStrokeWidth: "strokeWidth",
    textShadow: "textShadow"
  };
  for (const key of Object.keys(itemSheet?.token ?? {})) {
    if (key === "animation") forceSlot("token", "animation");
    else force(tokenMap[key]);
  }
  if (itemSheet?.activeCue?.color || itemSheet?.activeToken?.color) {
    forceSlot("activeToken", "color");
    forceSlot("stackedActiveStyle", "color");
  }
  if (itemSheet?.cue?.backgroundColor !== void 0) force("normalBackground");
  if (itemSheet?.activeCue?.backgroundColor !== void 0 || itemSheet?.activeToken?.backgroundColor !== void 0) {
    forceSlot("activeToken", "background");
    forceSlot("stackedActiveStyle", "background");
  }
  if (itemSheet?.activeToken && Object.hasOwn(itemSheet.activeToken, "animation")) forceSlot("activeToken", "animation");
  for (const key of Object.keys(override.paginationOverride ?? {})) force(key);
  for (const key of Object.keys(override.presentationOverride ?? {})) {
    if (key === "highlightAnimation") {
      force("normalBackground");
      forceSlot("activeToken", "background");
      forceSlot("stackedActiveStyle", "background");
      continue;
    }
    force(key === "explicitDirection" ? "direction" : key === "hidePunctuation" ? "punctuationMode" : key);
  }
  const time = (frames) => convertNumberToMicroseconds(Math.round(frames / fps * 1e6));
  const authored = item.data.authoredFields.includes("text");
  const bindings = importCloudCaptionWordBindings(item, fps, {
    sourceOccurrences,
    sourceTrackId: track.captionConfig.source?.trackId,
    sourceVariantKind: track.captionConfig.source?.variant?.variantKind,
    sourceTokenAssetIds
  });
  return {
    ...bindings.card,
    ...geometry,
    style,
    detached: !item.data.binding || bindings.detached,
    hidden: item.data.hidden,
    id: item.id,
    importedCaptionData,
    locked: item.data.locked,
    start: time(item.from),
    end: time(item.from + item.durationInFrames),
    timingEdited: item.data.authoredFields.some((field) => field === "timing" || field === "segmentation"),
    tokens: item.data.lines.flatMap((line, lineIndex) => (line.tokens?.length ? line.tokens : [{
      text: line.text
    }]).map((token, index) => {
      const start = token.from ?? 0;
      const end = start + (token.durationInFrames ?? item.durationInFrames);
      let id = token.id ?? `${item.id}:line:${lineIndex}:word:${index}`;
      if (usedTokenIds.has(id)) {
        const qualified = `${item.id}:line:${lineIndex}:word:${index}`;
        id = qualified;
        let suffix = 1;
        while (usedTokenIds.has(id)) id = `${qualified}:${suffix++}`;
      }
      usedTokenIds.add(id);
      return {
        id,
        start: time(item.from + start),
        end: time(item.from + end),
        text: token.text,
        sourceTokenIds: token.sourceTokenIds,
        ...bindings.token(lineIndex, index),
        hidden: token.hidden,
        highlight: !!token.durationInFrames && end > start,
        languageCode: line.languageCode,
        lineIndex,
        timingSource: token.timingSource,
        ...authored ? {
          rawText: token.text
        } : {}
      };
    })),
    textStyleRanges: reanchorCaptionStyleSpansToLines((captionTrackItemForRender(track, item, timeline).tokenStyleSpans ?? []).map(captionTokenStyleSpanToInlineStyleSpan), item.data.lines).filter((span) => isCaptionInlineStyleSpanResolved(span, item.data.lines)).map((span, index) => {
      let id = span.id;
      if (usedStyleRangeIds.has(id)) {
        const qualified = `${item.id}:style:${index}`;
        id = qualified;
        let suffix = 1;
        while (usedStyleRangeIds.has(id)) id = `${qualified}:${suffix++}`;
      }
      usedStyleRangeIds.add(id);
      return {
        id,
        emphasis: span.emphasis,
        lineIndex: span.lineIndex,
        startOffset: span.startOffset,
        endOffset: span.endOffset,
        selectedText: span.selectedText,
        style: Object.fromEntries(Object.entries({
          ...span.style,
          strokeColor: span.style.strokeColor,
          strokeWidth: span.style.strokeWidth
        }).filter(([key, value]) => !["fontSize", "WebkitTextStrokeColor", "WebkitTextStrokeWidth"].includes(key) && value !== void 0))
      };
    })
  };
}
function importCloudCaptionTrackTopology({
  topology,
  timeline,
  enabled,
  fps,
  timelineFrameRate = fps,
  sourceRemap,
  importCaptionTemplate,
  sourceTokenAssetIds,
  usedTokenIds = /* @__PURE__ */ new Set(),
  usedStyleRangeIds = /* @__PURE__ */ new Set()
}) {
  if (sourceRemap) {
    const sourceKeyByTrack = /* @__PURE__ */ new Map();
    const remapBinding = (binding, trackId) => ({
      ...binding,
      sourceKey: sourceKeyByTrack.get(trackId) ?? binding.sourceKey,
      anchors: binding.anchors.map((anchor) => ({
        ...anchor,
        ...anchor.trackId ? {
          trackId: sourceRemap.trackIds.get(anchor.trackId) ?? anchor.trackId
        } : {},
        ...anchor.itemId ? {
          itemId: sourceRemap.itemIds.get(anchor.itemId) ?? anchor.itemId
        } : {},
        ...anchor.media ? {
          media: {
            ...anchor.media,
            id: sourceRemap.itemIds.get(anchor.media.id) ?? anchor.media.id,
            trackId: sourceRemap.trackIds.get(anchor.media.trackId) ?? anchor.media.trackId
          }
        } : {}
      }))
    });
    topology = {
      tracks: topology.tracks.map((track) => {
        const original = track.captionConfig.source;
        const source = original && {
          ...original,
          ...original.trackId ? {
            trackId: sourceRemap.trackIds.get(original.trackId) ?? original.trackId
          } : {}
        };
        if (source) sourceKeyByTrack.set(track.id, captionTrackSourceKey(source));
        return {
          ...track,
          captionConfig: {
            ...track.captionConfig,
            source
          }
        };
      }),
      items: topology.items
    };
    topology = {
      tracks: topology.tracks.map((track) => ({
        ...track,
        captionConfig: {
          ...track.captionConfig,
          suppressedBindings: track.captionConfig.suppressedBindings.map((binding) => remapBinding(binding, track.id))
        }
      })),
      items: topology.items.map((item) => ({
        ...item,
        data: {
          ...item.data,
          binding: item.data.binding && remapBinding(item.data.binding, item.trackId),
          ...item.data.referenceAnchors ? {
            referenceAnchors: remapBinding({
              sourceKey: "",
              anchors: item.data.referenceAnchors
            }, item.trackId).anchors
          } : {}
        }
      }))
    };
  }
  assertCaptionTrackTopology(topology);
  if (topology.tracks.length > 256 || topology.items.length > 2e4 || new TextEncoder().encode(JSON.stringify(topology)).length > 32 * 1024 * 1024) throw new UnsupportedCloudCaptionTrackError("topology size");
  if (!Number.isFinite(fps) || fps <= 0 || !Number.isFinite(timelineFrameRate) || timelineFrameRate <= 0) throw new UnsupportedCloudCaptionTrackError("frame rate");
  const sourceOccurrences = desktopCaptionOccurrences(timeline, timelineFrameRate);
  const sorted = [...topology.tracks].sort((left, right) => left.order - right.order || left.id.localeCompare(right.id));
  const tracks = sorted.map((track) => {
    if (track.timelineId !== timeline.id) throw new UnsupportedCloudCaptionTrackError("cross-timeline ownership");
    checkAppearance(track.captionConfig.appearance, importCaptionTemplate);
    const source = track.captionConfig.source;
    const detachedSource = !!(source && (!source.trackId || source.assetId || source.itemId || source.speakerId || source.variant && (source.variant.variantGroupId || source.variant.sourceLanguageCode || source.variant.fallback && source.variant.fallback !== "empty")));
    if (track.captionConfig.archivedPageOverrides?.length) throw new UnsupportedCloudCaptionTrackError("restricted generation or archived override");
    const empty = {
      id: `${track.id}:defaults`,
      trackId: track.id,
      from: 0,
      durationInFrames: 1,
      data: {
        appearanceOverride: {},
        authoredFields: [],
        binding: null,
        hidden: false,
        lines: []
      }
    };
    const appearance2 = nativeAppearance(track, empty, timeline, importCaptionTemplate);
    const baseline = track.captionConfig.migrationBaseline;
    const suppressedTokenIds = (detachedSource ? [] : track.captionConfig.suppressedBindings).flatMap((binding) => binding.anchors.flatMap((anchor) => {
      const occurrence = anchor.media?.id ?? anchor.itemId;
      if (!occurrence || !anchor.sourceTokenIds?.length) throw new UnsupportedCloudCaptionTrackError("range-only suppression");
      return anchor.sourceTokenIds.map((id2) => JSON.stringify([occurrence, id2]));
    }));
    return {
      ...appearance2,
      order: track.order,
      id: track.id,
      name: track.name ?? void 0,
      locked: track.locked,
      visible: !track.hidden,
      sourceTrackId: detachedSource ? null : source?.trackId ?? null,
      ...track.captionConfig.captionSourceId ? {
        captionSourceId: track.captionConfig.captionSourceId
      } : {},
      languageCode: source?.variant?.variantKind === "translation" ? source.variant.languageCode : null,
      suppressedTokenIds,
      ...source && !detachedSource ? {
        migrationBaseline: {
          version: 1,
          inputFingerprint: "",
          wordCount: 0,
          assetIds: [],
          ...baseline,
          requiresRebase: true
        }
      } : {},
      importedCaptionConfig: cloneModelState(track.captionConfig),
      items: topology.items.filter((item) => item.trackId === track.id).map((item) => ({
        ...nativeItem(track, item, timeline, fps, importCaptionTemplate, sourceOccurrences, sourceTokenAssetIds, usedTokenIds, usedStyleRangeIds, detachedSource),
        trackId: track.id
      }))
    };
  });
  if (!tracks.length) return {
    ...timeline,
    captionTracks: [],
    captionSettings: {
      enabled
    },
    captions: null
  };
  const first = tracks[0];
  const id = `${timeline.id}:caption-overlay`;
  const settings = {
    ...first.style,
    assetId: id,
    id,
    type: "captions",
    composite: {
      ...defaultComposite(),
      blendingMode: "normal",
      opacity: 1
    },
    opacity: 1,
    height: first.height,
    left: first.left,
    top: first.top,
    width: first.width,
    rotation: 0,
    preset: "custom",
    punctuationMode: "default"
  };
  return normalizeMemoryTimelineCaptions({
    ...timeline,
    captionTracks: tracks,
    captionSettings: {
      ...settings,
      enabled
    },
    captions: null
  });
}
function createCloudCaptionTemplateImporter(projectId, assets) {
  const paths = /* @__PURE__ */ new Map();
  return (appearance2, ownerId2, timeline) => {
    const builtin = getBuiltInCaptionMotionGraphic(getPresetConfigOrNull(appearance2.captionTemplateKey)?.motionGraphicPresetKey, timeline.compositionWidth, timeline.compositionHeight);
    const native = appearance2.nativeTemplate;
    const code = native?.code ?? appearance2.code ?? builtin?.code;
    if (!code?.trim()) return void 0;
    const runtime = native?.runtime ?? "remotion";
    const key = JSON.stringify([runtime, code]);
    let sourcePath = paths.get(key);
    if (!sourcePath) {
      const id = crypto.randomUUID();
      sourcePath = `assets/motion-graphic/${id}/index.jsx`;
      const asset = {
        code,
        description: "",
        duration: convertNumberToMicroseconds(0),
        folderId: null,
        height: timeline.compositionHeight,
        hidden: true,
        id,
        name: appearance2.captionTemplateKey ?? ownerId2,
        path: sourcePath,
        projectId,
        properties: null,
        runtime,
        sortOrder: 0,
        type: "motion-graphic",
        width: timeline.compositionWidth
      };
      assets.push(asset);
      paths.set(key, sourcePath);
    }
    const namespace = appearance2.code?.trim() ? `caption-code:${appearance2.codeOwnerId ?? ownerId2}` : builtin ? `builtin-caption:${getPresetConfigOrNull(appearance2.captionTemplateKey).motionGraphicPresetKey}` : void 0;
    return bindCaptionTemplateComposition(withCaptionTemplateControls(captionStyleSchema.shape.template.parse({
      path: sourcePath,
      runtime,
      ...native?.capabilities ? {
        capabilities: native.capabilities
      } : {},
      properties: {
        ...native?.properties ?? {},
        ...namespace ? appearance2.motionGraphicPropertyOverrides?.[namespace] : {},
        fontFallbacks: appearance2.fontFallbacks ?? []
      }
    }), appearance2.motionGraphicProperties ?? builtin?.properties), timeline.compositionWidth, timeline.compositionHeight);
  };
}
const CAPTION_CUE_WIRE_VERSION_V1 = 1;
const CAPTION_CUE_WIRE_VERSION_V2 = 2;
const ABSENT = /* @__PURE__ */ Symbol("caption-cue-absent");
function encodeCaptionCueWireV2(cues) {
  const strings = new StringTableEncoder();
  const encodedCues = cues.map((cue) => encodeCue(cue, strings));
  return JSON.stringify({
    v: CAPTION_CUE_WIRE_VERSION_V2,
    k: "c",
    s: strings.values,
    c: encodedCues
  });
}
function encodeCaptionCueTranslationWireV2(cues) {
  const strings = new StringTableEncoder();
  const encodedCues = cues.map((cue) => tuple(strings.ref(cue.cueKey), cue.lines.map((line) => encodeLine(line, strings)), strings.ref(cue.sourceHash)));
  return JSON.stringify({
    v: CAPTION_CUE_WIRE_VERSION_V2,
    k: "t",
    s: strings.values,
    c: encodedCues
  });
}
function decodeCaptionCueWireV2(value) {
  const root = decodeRoot(value, "c");
  const strings = new StringTableDecoder(root.s);
  return root.c.map((encoded) => decodeCue(encoded, strings));
}
function decodeCaptionCueTranslationWireV2(value) {
  const root = decodeRoot(value, "t");
  const strings = new StringTableDecoder(root.s);
  return root.c.map((encoded) => {
    const reader = new TupleReader(encoded, "translation cue");
    const cueKey = strings.get(reader.take("cue key"));
    const lines = decodeArray(reader.take("lines"), (line) => decodeLine(line, strings));
    const sourceHash = strings.get(reader.take("source hash"));
    reader.finish();
    return {
      cueKey,
      lines,
      sourceHash
    };
  });
}
function encodeCue(cue, strings) {
  const encodedOptional = encodeOptionals([optional(cue.breakReason, true, (value) => strings.ref(value)), optional(cue.splitGroupId, false, (value) => strings.ref(value)), optional(cue.structuralOriginIds, false, (value) => value.map((id) => strings.ref(id))), optional(cue.timingMode, false, (value) => strings.ref(value)), optional(cue.manualTimingReference, false, (value) => [value.from, value.endFrame])]);
  return tuple(encodedOptional.presentMask, encodedOptional.nullMask, cue.durationInFrames, cue.endFrame, cue.from, strings.ref(cue.key), cue.lines.map((line) => encodeLine(line, strings)), strings.ref(cue.segmentationHash), cue.sourceAnchors.map((anchor) => encodeAnchor(anchor, strings)), strings.ref(cue.sourceHash), ...encodedOptional.values);
}
function encodeLine(line, strings) {
  const encodedOptional = encodeOptionals([optional(line.languageCode, true, (value) => strings.ref(value)), optional(line.sourceId, true, (value) => strings.ref(value)), optional(line.styleSlot, true, (value) => strings.ref(value)), optional(line.tokens, true, (value) => value.map((token) => encodeToken(token, strings))), optional(line.variant, true, (value) => encodeVariant(value, strings))]);
  return tuple(encodedOptional.presentMask, encodedOptional.nullMask, strings.ref(line.text), ...encodedOptional.values);
}
function encodeToken(token, strings) {
  const encodedOptional = encodeOptionals([optional(token.durationInFrames, true, identity), optional(token.from, true, identity), optional(token.hidden, true, identity), optional(token.id, true, (value) => strings.ref(value)), optional(token.sourceTokenIds, true, (value) => value.map((id) => strings.ref(id))), optional(token.timingSource, false, (value) => strings.ref(value))]);
  return tuple(encodedOptional.presentMask, encodedOptional.nullMask, strings.ref(token.text), ...encodedOptional.values);
}
function encodeAnchor(anchor, strings) {
  const encodedOptional = encodeOptionals([optional(anchor.assetId, true, (value) => strings.ref(value)), optional(anchor.itemId, true, (value) => strings.ref(value)), optional(anchor.sourceId, true, (value) => strings.ref(value)), optional(anchor.sourceTokenIds, true, (value) => value.map((id) => strings.ref(id))), optional(anchor.sourceEndMs, true, identity), optional(anchor.sourceStartMs, true, identity), optional(anchor.speakerId, true, (value) => strings.ref(value)), optional(anchor.syncWindowId, true, (value) => strings.ref(value)), optional(anchor.trackId, true, (value) => strings.ref(value)), optional(anchor.media, false, (value) => [strings.ref(value.id), strings.ref(value.assetId), strings.ref(value.trackId), value.start, value.end, value.sourceStart, value.rate, value.stream === void 0 ? null : value.stream === null ? -1 : strings.ref(value.stream)])]);
  return tuple(encodedOptional.presentMask, encodedOptional.nullMask, ...encodedOptional.values);
}
function encodeVariant(variant, strings) {
  const encodedOptional = encodeOptionals([optional(variant.fallback, true, (value) => strings.ref(value)), optional(variant.languageCode, true, (value) => strings.ref(value)), optional(variant.sourceLanguageCode, true, (value) => strings.ref(value)), optional(variant.variantGroupId, true, (value) => strings.ref(value)), optional(variant.variantKind, true, (value) => strings.ref(value))]);
  return tuple(encodedOptional.presentMask, encodedOptional.nullMask, ...encodedOptional.values);
}
function decodeCue(value, strings) {
  const reader = new TupleReader(value, "cue");
  const optionalMasks = decodeOptionalMasks(reader, 5);
  const durationInFrames = decodeInteger(reader.take("duration"), "duration");
  const endFrame = decodeInteger(reader.take("end frame"), "end frame");
  const from = decodeInteger(reader.take("from frame"), "from frame");
  const key = strings.get(reader.take("key"));
  const lines = decodeArray(reader.take("lines"), (line) => decodeLine(line, strings));
  const segmentationHash = strings.get(reader.take("segmentation hash"));
  const sourceAnchors = decodeArray(reader.take("source anchors"), (anchor) => decodeAnchor(anchor, strings));
  const sourceHash = strings.get(reader.take("source hash"));
  const optional2 = decodeOptionalValues(reader, optionalMasks, [nullable((encoded) => decodeBreakReason(strings.get(encoded))), required$1((encoded) => strings.get(encoded)), required$1((encoded) => decodeStringRefs(encoded, strings)), required$1((encoded) => {
    const mode = strings.get(encoded);
    if (mode !== "manual" && mode !== "source") throw codecError("invalid cue timing mode");
    return mode;
  }), required$1((encoded) => {
    const reference = new TupleReader(encoded, "manual timing reference");
    const from2 = decodeInteger(reference.take("from"), "from");
    const endFrame2 = decodeInteger(reference.take("end"), "end");
    reference.finish();
    if (endFrame2 <= from2) throw codecError("invalid manual timing reference");
    return {
      from: from2,
      endFrame: endFrame2
    };
  })]);
  reader.finish();
  if (durationInFrames <= 0 || endFrame <= from || endFrame - from !== durationInFrames) {
    throw codecError("invalid cue timing");
  }
  const cue = {
    durationInFrames,
    endFrame,
    from,
    key,
    lines,
    segmentationHash,
    sourceAnchors,
    sourceHash
  };
  assignOptional(cue, "breakReason", optional2[0]);
  assignOptional(cue, "splitGroupId", optional2[1]);
  assignOptional(cue, "structuralOriginIds", optional2[2]);
  assignOptional(cue, "timingMode", optional2[3]);
  assignOptional(cue, "manualTimingReference", optional2[4]);
  return cue;
}
function decodeLine(value, strings) {
  const reader = new TupleReader(value, "line");
  const optionalMasks = decodeOptionalMasks(reader, 5);
  const text = strings.get(reader.take("text"));
  const optional2 = decodeOptionalValues(reader, optionalMasks, [nullable((encoded) => strings.get(encoded)), nullable((encoded) => strings.get(encoded)), nullable((encoded) => strings.get(encoded)), nullable((encoded) => decodeArray(encoded, (token) => decodeToken(token, strings))), nullable((encoded) => decodeVariant(encoded, strings))]);
  reader.finish();
  const line = {
    text
  };
  assignOptional(line, "languageCode", optional2[0]);
  assignOptional(line, "sourceId", optional2[1]);
  assignOptional(line, "styleSlot", optional2[2]);
  assignOptional(line, "tokens", optional2[3]);
  assignOptional(line, "variant", optional2[4]);
  return line;
}
function decodeToken(value, strings) {
  const reader = new TupleReader(value, "token");
  const optionalMasks = decodeOptionalMasks(reader, 6);
  const text = strings.get(reader.take("text"));
  const optional2 = decodeOptionalValues(reader, optionalMasks, [nullable((encoded) => decodeNonNegativeInteger(encoded, "token duration")), nullable((encoded) => decodeInteger(encoded, "token from")), nullable(decodeBoolean), nullable((encoded) => strings.get(encoded)), nullable((encoded) => decodeStringRefs(encoded, strings)), required$1((encoded) => decodeTimingSource(strings.get(encoded)))]);
  reader.finish();
  const token = {
    text
  };
  assignOptional(token, "durationInFrames", optional2[0]);
  assignOptional(token, "from", optional2[1]);
  assignOptional(token, "hidden", optional2[2]);
  assignOptional(token, "id", optional2[3]);
  assignOptional(token, "sourceTokenIds", optional2[4]);
  assignOptional(token, "timingSource", optional2[5]);
  return token;
}
function decodeAnchor(value, strings) {
  const reader = new TupleReader(value, "source anchor");
  const optionalMasks = decodeOptionalMasks(reader, 10);
  const optional2 = decodeOptionalValues(reader, optionalMasks, [nullable((encoded) => strings.get(encoded)), nullable((encoded) => strings.get(encoded)), nullable((encoded) => strings.get(encoded)), nullable((encoded) => decodeStringRefs(encoded, strings)), nullable((encoded) => decodeFiniteNumber(encoded, "source end")), nullable((encoded) => decodeFiniteNumber(encoded, "source start")), nullable((encoded) => strings.get(encoded)), nullable((encoded) => strings.get(encoded)), nullable((encoded) => strings.get(encoded)), required$1((encoded) => {
    const media = new TupleReader(encoded, "source media clock");
    const value2 = {
      id: strings.get(media.take("id")),
      assetId: strings.get(media.take("asset id")),
      trackId: strings.get(media.take("track id")),
      start: decodeFiniteNumber(media.take("start"), "media start"),
      end: decodeFiniteNumber(media.take("end"), "media end"),
      sourceStart: decodeFiniteNumber(media.take("source start"), "media source start"),
      rate: decodeFiniteNumber(media.take("rate"), "media rate")
    };
    const stream = media.take("stream");
    if (stream === -1) value2.stream = null;
    else if (stream != null) value2.stream = strings.get(stream);
    media.finish();
    if (value2.rate <= 0 || value2.end <= value2.start) throw new Error("Invalid caption media clock");
    return value2;
  })]);
  reader.finish();
  const anchor = {};
  assignOptional(anchor, "assetId", optional2[0]);
  assignOptional(anchor, "itemId", optional2[1]);
  assignOptional(anchor, "sourceId", optional2[2]);
  assignOptional(anchor, "sourceTokenIds", optional2[3]);
  assignOptional(anchor, "sourceEndMs", optional2[4]);
  assignOptional(anchor, "sourceStartMs", optional2[5]);
  assignOptional(anchor, "speakerId", optional2[6]);
  assignOptional(anchor, "syncWindowId", optional2[7]);
  assignOptional(anchor, "trackId", optional2[8]);
  assignOptional(anchor, "media", optional2[9]);
  return anchor;
}
function decodeVariant(value, strings) {
  const reader = new TupleReader(value, "variant");
  const optionalMasks = decodeOptionalMasks(reader, 5);
  const optional2 = decodeOptionalValues(reader, optionalMasks, [nullable((encoded) => decodeFallback(strings.get(encoded))), nullable((encoded) => strings.get(encoded)), nullable((encoded) => strings.get(encoded)), nullable((encoded) => strings.get(encoded)), nullable((encoded) => strings.get(encoded))]);
  reader.finish();
  const variant = {};
  assignOptional(variant, "fallback", optional2[0]);
  assignOptional(variant, "languageCode", optional2[1]);
  assignOptional(variant, "sourceLanguageCode", optional2[2]);
  assignOptional(variant, "variantGroupId", optional2[3]);
  assignOptional(variant, "variantKind", optional2[4]);
  return variant;
}
function decodeRoot(value, expectedKind) {
  if (!isRecord$2(value)) throw codecError("payload must be an object");
  if (value.v !== CAPTION_CUE_WIRE_VERSION_V2) {
    throw codecError("unsupported payload version");
  }
  if (value.k !== expectedKind) throw codecError("payload kind mismatch");
  if (!Array.isArray(value.s) || !value.s.every((entry) => typeof entry === "string")) {
    throw codecError("invalid string table");
  }
  if (new Set(value.s).size !== value.s.length) {
    throw codecError("duplicate string table entry");
  }
  if (!Array.isArray(value.c)) throw codecError("invalid cue array");
  return value;
}
function encodeOptionals(entries) {
  let presentMask = 0;
  let nullMask = 0;
  const values = [];
  entries.forEach((entry, index) => {
    if (entry.value === void 0) return;
    presentMask |= 1 << index;
    if (entry.value === null) {
      if (!entry.nullable) throw codecError("non-nullable field is null");
      nullMask |= 1 << index;
      return;
    }
    values.push(entry.encode(entry.value));
  });
  return {
    nullMask,
    presentMask,
    values
  };
}
function decodeOptionalMasks(reader, fieldCount) {
  const presentMask = decodeMask(reader.take("presence mask"), fieldCount);
  const nullMask = decodeMask(reader.take("null mask"), fieldCount);
  if ((nullMask & ~presentMask) !== 0) throw codecError("invalid null mask");
  return {
    fieldCount,
    nullMask,
    presentMask
  };
}
function decodeOptionalValues(reader, masks, decoders) {
  if (decoders.length !== masks.fieldCount) {
    throw codecError("invalid codec schema");
  }
  return decoders.map((decoder, index) => {
    const bit = 1 << index;
    if ((masks.presentMask & bit) === 0) return ABSENT;
    if ((masks.nullMask & bit) !== 0) {
      if (!decoder.nullable) throw codecError("non-nullable field is null");
      return null;
    }
    return decoder.decode(reader.take(`optional field ${index}`));
  });
}
function optional(value, nullable2, encode) {
  return {
    encode,
    nullable: nullable2,
    value
  };
}
function required$1(decode) {
  return {
    decode,
    nullable: false
  };
}
function nullable(decode) {
  return {
    decode,
    nullable: true
  };
}
function assignOptional(object2, key, value) {
  if (value !== ABSENT) object2[key] = value;
}
function decodeStringRefs(value, strings) {
  return decodeArray(value, (entry) => strings.get(entry));
}
function decodeArray(value, decode) {
  if (!Array.isArray(value)) throw codecError("expected array");
  return value.map(decode);
}
function decodeMask(value, fieldCount) {
  const mask = decodeNonNegativeInteger(value, "field mask");
  const allowedMask = (1 << fieldCount) - 1;
  if (mask > allowedMask) throw codecError("field mask is out of range");
  return mask;
}
function decodeInteger(value, name) {
  if (typeof value !== "number" || !Number.isSafeInteger(value)) {
    throw codecError(`${name} must be an integer`);
  }
  return value;
}
function decodeNonNegativeInteger(value, name) {
  const decoded = decodeInteger(value, name);
  if (decoded < 0) throw codecError(`${name} must be non-negative`);
  return decoded;
}
function decodeFiniteNumber(value, name) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw codecError(`${name} must be finite`);
  }
  return value;
}
function decodeBoolean(value) {
  if (typeof value !== "boolean") throw codecError("expected boolean");
  return value;
}
function decodeTimingSource(value) {
  if (value !== "aligned" && value !== "manual" && value !== "measured") {
    throw codecError("invalid timing source");
  }
  return value;
}
function decodeBreakReason(value) {
  if (value !== "clip-boundary" && value !== "gap" && value !== "length" && value !== "manual" && value !== "pacing" && value !== "sentence" && value !== "speaker") {
    throw codecError("invalid break reason");
  }
  return value;
}
function decodeFallback(value) {
  if (value !== "empty" && value !== "error" && value !== "original") {
    throw codecError("invalid variant fallback");
  }
  return value;
}
function identity(value) {
  return value;
}
function tuple(...values) {
  return values;
}
function codecError(message) {
  return new Error(`Invalid caption cue payload: ${message}`);
}
class StringTableEncoder {
  #index = /* @__PURE__ */ new Map();
  values = [];
  ref(value) {
    if (typeof value !== "string") throw codecError("expected string");
    const existing = this.#index.get(value);
    if (existing !== void 0) return existing;
    const index = this.values.length;
    this.values.push(value);
    this.#index.set(value, index);
    return index;
  }
}
class StringTableDecoder {
  #values;
  constructor(values) {
    this.#values = values;
  }
  get(value) {
    const index = decodeNonNegativeInteger(value, "string reference");
    const resolved = this.#values[index];
    if (resolved === void 0) throw codecError("string reference is out of range");
    return resolved;
  }
}
class TupleReader {
  #name;
  #values;
  #index = 0;
  constructor(value, name) {
    if (!Array.isArray(value)) throw codecError(`${name} must be a tuple`);
    this.#values = value;
    this.#name = name;
  }
  take(field) {
    if (this.#index >= this.#values.length) {
      throw codecError(`${this.#name} is missing ${field}`);
    }
    return this.#values[this.#index++];
  }
  finish() {
    if (this.#index !== this.#values.length) {
      throw codecError(`${this.#name} has unexpected values`);
    }
  }
}
function captionSourceScopeMode(sourceScope) {
  return sourceScope?.mode ?? ((sourceScope?.sources?.length ?? 0) > 0 ? "explicit" : "legacy-track");
}
function captionSourceHasManualSlot({
  layoutPolicy,
  sourceId,
  sourceIndex,
  sourceSlotId
}) {
  const resolvedSlotId = resolveCaptionSourceSlotId({
    index: sourceIndex,
    layoutPolicy,
    sourceId,
    sourceSlotId
  });
  return resolvedSlotId ? layoutPolicy?.slots?.some((slot) => slot.id === resolvedSlotId) ?? false : false;
}
function captionSourceHasDirectPosition({
  layoutPolicy,
  sourceId,
  sourceIndex
}) {
  const canonical = layoutPolicy?.perSource?.[sourceId];
  const legacy = layoutPolicy?.perSource?.[`source-${sourceIndex}`];
  const placementMode = canonical?.placementMode ?? legacy?.placementMode;
  if (placementMode === "position") return true;
  if (placementMode != null) return false;
  return [canonical?.left, canonical?.top, legacy?.left, legacy?.top].some((value) => typeof value === "number" && Number.isFinite(value) && value !== 0);
}
function captionSourceHasManualPlacement({
  layoutPolicy,
  sourceId,
  sourceIndex,
  sourceSlotId
}) {
  return captionSourceHasDirectPosition({
    layoutPolicy,
    sourceId,
    sourceIndex
  }) || captionSourceHasManualSlot({
    layoutPolicy,
    sourceId,
    sourceIndex,
    sourceSlotId
  });
}
function captionSourceVisibilityOrder(entry, layoutPolicy) {
  return layoutPolicy?.mode === "single-lane" ? entry.sourcePriority ?? entry.sourceIndex : entry.sourceIndex;
}
function getVisibleCaptionSourceIdsByLayoutPolicy({
  layoutPolicy,
  sources
}) {
  const seenSourceIds = /* @__PURE__ */ new Set();
  const ordered = [...sources].sort((left, right) => captionSourceVisibilityOrder(left, layoutPolicy) - captionSourceVisibilityOrder(right, layoutPolicy) || left.sourceIndex - right.sourceIndex || left.sourceId.localeCompare(right.sourceId));
  const manualIds = [];
  const automaticIds = [];
  for (const source of ordered) {
    if (seenSourceIds.has(source.sourceId)) continue;
    seenSourceIds.add(source.sourceId);
    const target = captionSourceHasManualPlacement({
      layoutPolicy,
      sourceId: source.sourceId,
      sourceIndex: source.sourceIndex,
      sourceSlotId: source.sourceSlotId
    }) ? manualIds : automaticIds;
    target.push(source.sourceId);
  }
  const maxVisibleAutomaticSources = layoutPolicy?.maxVisibleSources ?? (layoutPolicy?.mode === "single-lane" ? 1 : automaticIds.length);
  return /* @__PURE__ */ new Set([...manualIds, ...automaticIds.slice(0, maxVisibleAutomaticSources)]);
}
function captionSourceAnchorClock(anchor, cue) {
  const sourceTokenIds = new Set(anchor.sourceTokenIds ?? []);
  const tokens = cue.lines.flatMap((line) => (line.tokens ?? []).filter((token) => token.from != null && (token.sourceTokenIds?.some((id) => sourceTokenIds.has(id)) || anchor.sourceId != null && line.sourceId === anchor.sourceId && token.timingSource === "aligned" && !token.sourceTokenIds?.length)));
  const firstFrame = Math.min(...tokens.map((token) => token.from));
  const lastFrame = Math.max(...tokens.map((token) => token.from + (token.durationInFrames ?? 0)));
  const from = Number.isFinite(firstFrame) ? firstFrame : 0;
  return {
    from,
    durationInFrames: Number.isFinite(lastFrame) && lastFrame > from ? lastFrame - from : cue.durationInFrames
  };
}
function paginateTranslatedCaptionCues(cues, pagination, fps, dimensions = {}) {
  if (!Number.isFinite(fps) || fps <= 0) throw new Error("Caption pagination requires a positive FPS");
  const words = cues.flatMap((cue) => cue.lines.flatMap((line) => {
    const tokens = line.tokens?.length && line.tokens.every((token) => token.from != null && token.durationInFrames != null) ? line.tokens : estimateCaptionTokenTimings({
      cueDurationInFrames: cue.durationInFrames,
      cueKey: cue.key,
      languageCode: line.languageCode,
      lineIndex: 0,
      sourceTokens: line.tokens ?? [],
      text: line.text
    });
    return tokens.map((token) => ({
      cue,
      line,
      token,
      text: token.text,
      startMs: (cue.from + token.from) * 1e3 / fps,
      endMs: (cue.from + token.from + token.durationInFrames) * 1e3 / fps
    }));
  })).sort((a, b) => a.startMs - b.startMs);
  for (let index = 1; index < words.length; index++) {
    const current = words[index];
    const previous = words[index - 1];
    if (current.cue !== previous.cue && !/\s$/u.test(previous.text) && !/^\s/u.test(current.text)) {
      current.text = getTextAwareWordSeparator(previous, current, detectWordLanguage(previous.text), detectWordLanguage(current.text)) + current.text;
    }
  }
  if (!words.length) return [];
  const budget = deriveCaptionSegmentationBudget({
    baseMaxCharactersPerLine: pagination.maxCharactersPerLine ?? null,
    baseWordsPerPage: pagination.wordsPerPage ?? null,
    compositionWidth: dimensions.compositionWidth ?? 1920,
    compositionHeight: dimensions.compositionHeight ?? 1080,
    containerWidth: dimensions.compositionWidth ?? 1920,
    fontSizePx: 1,
    isCjk: isCjkDominant(words.map((word) => word.text).join("")),
    letterSpacingPx: 0,
    sourceScoped: true,
    strokeWidthPx: 0
  });
  const pages = breakAndPaginateWordsWithLines(words, {
    containerWidthPx: budget.segmentationWidthPx,
    fontSizePx: 1,
    maxCharactersPerLine: budget.maxCharactersPerLine,
    maxLinesPerPage: resolveCaptionPlanningMaxLines(pagination.maxLines ?? 0),
    wordsPerPage: budget.wordsPerPage ?? void 0
  });
  const restored = restoreCaptionPaginationText(words.map((word) => word.text).join(""), pages.flatMap((page) => page.lines.flatMap((line) => line.map((word) => word.text))));
  let textIndex = 0;
  return pages.map((page) => {
    for (const line of page.lines) for (const word of line) word.text = restored[textIndex++];
    const pageWords = page.lines.flat();
    const from = Math.round(pageWords[0].startMs * fps / 1e3);
    const endFrame = Math.round(Math.max(...pageWords.map((word) => word.endMs)) * fps / 1e3);
    const source = pageWords[0].cue;
    const sources = [...new Set(pageWords.map((word) => word.cue))];
    return {
      ...source,
      from,
      endFrame,
      durationInFrames: endFrame - from,
      key: `translation-page:${captionPlanStableHash([source.key, pagination, pageWords.map((word) => word.token.id)])}`,
      segmentationHash: captionPlanStableHash(pagination),
      sourceAnchors: sources.flatMap((cue) => cue.sourceAnchors.flatMap((anchor) => {
        const clock = captionSourceAnchorClock(anchor, cue);
        const clockFrom = cue.from + clock.from;
        const clockEnd = clockFrom + clock.durationInFrames;
        const start = Math.max(from, clockFrom);
        const end = Math.min(endFrame, clockEnd);
        if (end <= start) return [];
        const tokenIds = new Set(anchor.sourceTokenIds ?? []);
        const sourceTokenIds = pageWords.filter((word) => word.cue === cue).flatMap((word) => word.token.sourceTokenIds ?? []).filter((id) => !tokenIds.size || tokenIds.has(id));
        const sourceStart = anchor.sourceStartMs;
        const sourceEnd = anchor.sourceEndMs;
        const sourceAt = (frame) => sourceStart + (frame - clockFrom) / clock.durationInFrames * (sourceEnd - sourceStart);
        return [{
          ...anchor,
          ...sourceStart != null && sourceEnd != null ? {
            sourceStartMs: sourceAt(start),
            sourceEndMs: sourceAt(end)
          } : {},
          sourceTokenIds
        }];
      })),
      lines: page.lines.map((line) => ({
        ...pageWords[0].line,
        text: line.map((word) => word.text).join(""),
        tokens: line.map((word) => ({
          ...word.token,
          text: word.text,
          from: Math.round(word.startMs * fps / 1e3) - from,
          durationInFrames: Math.round(word.endMs * fps / 1e3) - Math.round(word.startMs * fps / 1e3)
        }))
      }))
    };
  });
}
function hasManualCaptionTiming(cue) {
  return cue.timingMode === "manual" || cue.lines.some((line) => line.tokens?.some((token) => token.timingSource === "manual"));
}
function projectTranslatedCaptionEdits(overrides, bases) {
  const timed = bases.flatMap((cue) => cue.lines.flatMap((line) => (line.tokens ?? []).flatMap((token) => token.from != null && token.durationInFrames != null ? [{
    cue,
    ids: token.sourceTokenIds ?? [],
    start: cue.from + token.from,
    end: cue.from + token.from + token.durationInFrames
  }] : [])));
  const byId = /* @__PURE__ */ new Map();
  for (const token of timed) for (const id of token.ids) {
    const entries = byId.get(id) ?? [];
    entries.push(token);
    byId.set(id, entries);
  }
  return overrides.map((override) => {
    if (!override.cuePlan?.length) return override;
    const cuePlan = override.cuePlan.flatMap((cue) => {
      if (hasManualCaptionTiming(cue)) return [cue];
      const authored = cue.lines.flatMap((line) => line.tokens ?? []);
      if (!authored.length || authored.some((token) => token.from == null || token.durationInFrames == null)) return [cue];
      const projected = cue.lines.map((line) => {
        const restored = restoreCaptionPaginationText(line.text, (line.tokens ?? []).map((token) => token.text));
        return {
          ...line,
          tokens: (line.tokens ?? []).map((token, index) => ({
            ...token,
            text: restored[index]
          })).flatMap((token) => {
            const ids2 = token.sourceTokenIds ?? [];
            if (!ids2.length) return [{
              ...token,
              from: cue.from + token.from
            }];
            const matches = [...new Set(ids2.flatMap((id) => byId.get(id) ?? []))];
            if (!matches.length) return [];
            const siblings = authored.filter((word) => word.sourceTokenIds?.some((id) => ids2.includes(id)));
            const oldStart = Math.min(...siblings.map((word) => word.from));
            const oldEnd = Math.max(...siblings.map((word) => word.from + word.durationInFrames));
            const start = Math.min(...matches.map((current) => current.start));
            const end = Math.max(...matches.map((current) => current.end));
            const scale = (end - start) / Math.max(1, oldEnd - oldStart);
            const from2 = Math.round(start + (token.from - oldStart) * scale);
            const to = Math.round(start + (token.from + token.durationInFrames - oldStart) * scale);
            return to > from2 ? [{
              ...token,
              from: from2,
              durationInFrames: to - from2
            }] : [];
          })
        };
      });
      const tokens = projected.flatMap((line) => line.tokens);
      if (!tokens.length) return [];
      const from = Math.min(...tokens.map((token) => token.from));
      const endFrame = Math.max(...tokens.map((token) => token.from + token.durationInFrames));
      const ids = new Set(tokens.flatMap((token) => token.sourceTokenIds ?? []));
      const owners = bases.filter((base) => base.sourceAnchors.some((anchor) => anchor.sourceTokenIds?.some((id) => ids.has(id))));
      return [{
        ...cue,
        from,
        endFrame,
        durationInFrames: endFrame - from,
        sourceAnchors: owners.flatMap((owner) => owner.sourceAnchors.map((anchor) => ({
          ...anchor,
          sourceTokenIds: anchor.sourceTokenIds?.filter((id) => ids.has(id))
        }))),
        lines: projected.filter((line) => line.tokens.length).map((line) => ({
          ...line,
          text: line.tokens.map((token) => token.text).join(""),
          tokens: line.tokens.map((token) => ({
            ...token,
            from: token.from - from
          }))
        }))
      }];
    });
    return {
      ...override,
      cuePlan,
      mask: {
        ...override.mask,
        translation: false
      }
    };
  });
}
const language = (line) => !line ? null : line.variant?.variantKind === "translation" ? line.variant.languageCode ?? line.languageCode : line.styleSlot === "translation" ? line.languageCode : null;
function belongsToLanguage(override, languageCode, sources = []) {
  if (!(override.mask.text || override.mask.segmentation || override.mask.visibility || override.mask.translation)) return true;
  if (languageCode && override.translations?.[languageCode]?.length) return true;
  const owner = override.anchorScope.presentationSourceId;
  const source = sources.find((source2) => source2.id === owner);
  if (source) return (source.variant?.languageCode ?? null) === languageCode;
  const lines = override.cuePlan?.flatMap((cue) => cue.lines) ?? [];
  if (lines.length) return lines.some((line) => (language(line) ?? null) === languageCode);
  if (override.translations) return languageCode !== null && languageCode in override.translations;
  return languageCode === null;
}
const EMPTY_TRANSLATIONS = [];
const translationOverrideContexts = /* @__PURE__ */ new WeakMap();
const MAX_TRANSLATION_MEMO_VARIANTS = 8;
const translatedEditProjections = /* @__PURE__ */ new WeakMap();
function projectTranslationEditsMemoized(overrides, chunks) {
  let memo = translatedEditProjections.get(chunks);
  if (!memo) {
    memo = {
      bases: chunks.flatMap((chunk) => chunk.cues),
      byOverride: /* @__PURE__ */ new WeakMap()
    };
    translatedEditProjections.set(chunks, memo);
  }
  const missing = overrides.filter((override) => !memo.byOverride.has(override));
  if (missing.length) {
    const projected = projectTranslatedCaptionEdits(missing, memo.bases);
    missing.forEach((override, index) => memo.byOverride.set(override, projected[index]));
  }
  return overrides.map((override) => memo.byOverride.get(override));
}
const translatedPlanChunks = /* @__PURE__ */ new WeakMap();
function translatedPlanChunksMemoized(sourceChunks, languageCode, cues) {
  let byLanguage = translatedPlanChunks.get(sourceChunks);
  if (!byLanguage) {
    byLanguage = /* @__PURE__ */ new Map();
    translatedPlanChunks.set(sourceChunks, byLanguage);
  }
  const variants = byLanguage.get(languageCode) ?? [];
  const cached = variants.find((entry) => entry.cues.length === cues.length && entry.cues.every((cue, index) => cue === cues[index]));
  if (cached) return cached.chunks;
  const chunks = [{
    version: 1,
    cues
  }];
  if (variants.length >= MAX_TRANSLATION_MEMO_VARIANTS) variants.shift();
  variants.push({
    cues,
    chunks
  });
  byLanguage.set(languageCode, variants);
  return chunks;
}
const releasedTranslationText = /* @__PURE__ */ new WeakMap();
function releaseTranslationTextMemoized(override) {
  const cached = releasedTranslationText.get(override);
  if (cached) return cached;
  const result = {
    ...override,
    mask: {
      ...override.mask,
      text: false,
      translation: false
    }
  };
  releasedTranslationText.set(override, result);
  return result;
}
const translatedCueProjection = /* @__PURE__ */ new WeakMap();
function projectLanguageCueMemoized(cue, languageCode) {
  let byLanguage = translatedCueProjection.get(cue);
  const cached = byLanguage?.get(languageCode);
  if (cached) return cached;
  const result = {
    ...cue,
    lines: cue.lines.filter((line) => language(line) === languageCode)
  };
  if (!byLanguage) {
    byLanguage = /* @__PURE__ */ new Map();
    translatedCueProjection.set(cue, byLanguage);
  }
  if (byLanguage.size >= MAX_TRANSLATION_MEMO_VARIANTS) byLanguage.delete(byLanguage.keys().next().value);
  byLanguage.set(languageCode, result);
  return result;
}
const translatedBases = /* @__PURE__ */ new WeakMap();
function translationBases(input) {
  const translations = input.translations?.length ? input.translations : EMPTY_TRANSLATIONS;
  const cached = translatedBases.get(input.cueChunks);
  if (cached?.translations === translations) return cached.byLanguage;
  const sourceByKey = new Map(input.cueChunks.flatMap((chunk) => chunk.cues.map((cue) => [cue.key, cue])));
  const byLanguage = /* @__PURE__ */ new Map();
  for (const translation of translations) {
    if (translation.status !== "complete") continue;
    const cues = translation.payload.cues.flatMap((entry) => {
      const source = entry.sourceCue ?? sourceByKey.get(entry.cueKey);
      if (!source || !entry.sourceCue && source.sourceHash !== entry.sourceHash) return [];
      const lines = entry.lines.map((line, lineIndex) => {
        const tokens = resolveTranslatedCaptionLineTokens({
          line,
          cueDurationInFrames: source.durationInFrames,
          cueKey: entry.cueKey,
          languageCode: translation.languageCode,
          lineIndex
        });
        return {
          ...line,
          languageCode: translation.languageCode,
          styleSlot: "translation",
          variant: {
            ...line.variant,
            languageCode: translation.languageCode,
            variantKind: "translation"
          },
          // Translation provenance belongs to the translated words, not the
          // ASR words. Otherwise several target-language pages may share one
          // original token and editing one page would replace all of them.
          tokens: tokens.map((token, tokenIndex) => ({
            ...token,
            sourceTokenIds: [`translation:${translation.languageCode}:${token.id ?? `${entry.cueKey}:${lineIndex}:${tokenIndex}`}`]
          }))
        };
      });
      return [{
        ...source,
        key: `translation:${translation.languageCode}:${entry.cueKey}`,
        segmentationHash: captionPlanStableHash([source.segmentationHash, translation.languageCode]),
        sourceHash: captionPlanStableHash([entry.sourceHash, translation.languageCode, entry.lines]),
        sourceAnchors: source.sourceAnchors.map((anchor) => ({
          ...anchor,
          ...entry.sourceMedia?.find((media) => media.id === anchor.itemId) ? {
            media: entry.sourceMedia.find((media) => media.id === anchor.itemId)
          } : {},
          sourceTokenIds: lines.flatMap((line) => line.tokens.flatMap((token) => token.sourceTokenIds))
        })),
        lines
      }];
    });
    const chunks = byLanguage.get(translation.languageCode) ?? [];
    chunks.push({
      cues,
      version: 1
    });
    byLanguage.set(translation.languageCode, chunks);
  }
  translatedBases.set(input.cueChunks, {
    translations,
    byLanguage
  });
  return byLanguage;
}
function translationOverrides(input, languageCode, overrides) {
  const translations = input.translations?.length ? input.translations : EMPTY_TRANSLATIONS;
  let byLanguage = translationOverrideContexts.get(translations);
  if (!byLanguage) {
    byLanguage = /* @__PURE__ */ new Map();
    translationOverrideContexts.set(translations, byLanguage);
  }
  let context = byLanguage.get(languageCode);
  if (!context) {
    const byId2 = /* @__PURE__ */ new Map();
    const bySource2 = /* @__PURE__ */ new Map();
    for (const row of translations) {
      if (row.languageCode !== languageCode || row.status !== "complete") continue;
      for (const entry of row.payload.cues) for (const [lineIndex, line] of entry.lines.entries()) {
        const normalized = resolveTranslatedCaptionLineTokens({
          line,
          cueKey: entry.cueKey,
          cueDurationInFrames: entry.sourceCue?.durationInFrames ?? 1,
          languageCode,
          lineIndex
        });
        for (const [index, token] of (line.tokens ?? []).entries()) {
          const identity2 = `translation:${languageCode}:${token.id ?? `${entry.cueKey}:${lineIndex}:${index}`}`;
          const identities = normalized.filter((word) => word.id === token.id || word.id?.startsWith(`${token.id}:estimated:`)).map((word) => `translation:${languageCode}:${word.id}`);
          if (!identities.length) identities.push(identity2);
          if (token.id) byId2.set(token.id, identities);
          for (const sourceId of token.sourceTokenIds ?? []) {
            const targets = bySource2.get(sourceId) ?? /* @__PURE__ */ new Set();
            for (const identity22 of identities) targets.add(identity22);
            bySource2.set(sourceId, targets);
          }
        }
      }
    }
    context = {
      adapted: /* @__PURE__ */ new WeakMap(),
      byId: byId2,
      bySource: bySource2
    };
    byLanguage.set(languageCode, context);
  }
  const {
    adapted,
    byId,
    bySource
  } = context;
  const mapIds = (ids) => [...new Set(ids.flatMap((id) => [...bySource.get(id) ?? [id]]))];
  return overrides.map((originalOverride) => {
    const cached = adapted.get(originalOverride);
    if (cached) return cached;
    const retain = (result) => {
      adapted.set(originalOverride, result);
      return result;
    };
    let override = originalOverride;
    const translatedLines = override.translations?.[languageCode];
    if (translatedLines?.length && override.cuePlan?.length && !override.cuePlan.some((cue) => cue.lines.some((line) => language(line) === languageCode))) {
      const from = Math.min(...override.cuePlan.map((cue) => cue.from));
      const endFrame = Math.max(...override.cuePlan.map((cue) => cue.endFrame));
      override = {
        ...override,
        hidden: false,
        mask: {
          text: true,
          segmentation: true
        },
        cuePlan: [{
          ...override.cuePlan[0],
          from,
          endFrame,
          durationInFrames: endFrame - from,
          sourceAnchors: override.cuePlan.flatMap((cue) => cue.sourceAnchors),
          lines: translatedLines.map((line) => ({
            ...line,
            languageCode,
            styleSlot: "translation",
            variant: {
              ...line.variant,
              variantKind: "translation",
              languageCode
            }
          }))
        }]
      };
    }
    if (!(override.mask.text || override.mask.segmentation || override.mask.visibility || override.mask.translation)) return retain(override);
    if (override.anchorScope.sourceTokenIds?.some((id) => id.startsWith(`translation:${languageCode}:`))) return retain(override);
    const cuePlan = override.cuePlan?.map((cue) => {
      const lines = cue.lines.filter((line) => language(line) === languageCode).map((line) => ({
        ...line,
        tokens: line.tokens?.map((token) => ({
          ...token,
          sourceTokenIds: token.id && byId.has(token.id) ? byId.get(token.id) : mapIds(token.sourceTokenIds ?? [])
        }))
      }));
      const ids2 = lines.flatMap((line) => line.tokens?.flatMap((token) => token.sourceTokenIds) ?? []);
      return {
        ...cue,
        lines,
        sourceAnchors: cue.sourceAnchors.map((anchor) => ({
          ...anchor,
          sourceTokenIds: ids2.length ? ids2 : mapIds(anchor.sourceTokenIds ?? [])
        }))
      };
    });
    const ids = cuePlan?.flatMap((cue) => cue.lines.flatMap((line) => line.tokens?.flatMap((token) => token.sourceTokenIds ?? []) ?? [])) ?? [];
    return retain({
      ...override,
      cuePlan,
      anchorScope: {
        ...override.anchorScope,
        sourceTokenIds: ids.length ? [...new Set(ids)] : mapIds(override.anchorScope.sourceTokenIds ?? [])
      }
    });
  });
}
const resolvedTranslations = /* @__PURE__ */ new WeakMap();
function resolveIndependentCaptionTranslations(input, resolve) {
  if (!input.languageProjection?.languageCodes.length) return resolveIndependentCaptionTranslationsUncached(input, resolve);
  const key = captionPlanStableHash([input.programId, input.languageProjection, input.fps, input.compositionWidth, input.compositionHeight]);
  const memo = resolvedTranslations.get(input.cueChunks) ?? /* @__PURE__ */ new Map();
  let cached = memo.get(key);
  const previousOverrides = cached?.overrides ?? [];
  const overrides = input.overrides ?? [];
  if (!cached || cached.translations !== input.translations || previousOverrides.length !== overrides.length || previousOverrides.some((override, index) => override !== overrides[index])) {
    cached = {
      overrides: input.overrides,
      translations: input.translations,
      cues: resolveIndependentCaptionTranslationsUncached({
        ...input,
        frameRange: void 0
      }, resolve)
    };
    if (memo.size >= 8) memo.delete(memo.keys().next().value);
    memo.set(key, cached);
    resolvedTranslations.set(input.cueChunks, memo);
  }
  const range = input.frameRange;
  return cached.cues.filter((cue) => !range || cue.from < range.to && range.from < cue.endFrame);
}
function resolveIndependentCaptionTranslationsUncached(input, resolve) {
  const projection = input.languageProjection;
  const sources = projection?.paginationSources;
  if (!projection?.languageCodes.length) return resolve({
    ...input,
    overrides: input.overrides?.filter((override) => belongsToLanguage(override, null, sources))
  });
  const overrides = input.overrides ?? [];
  const result = projection.showOriginal ? resolve({
    ...input,
    languageProjection: {
      languageCodes: [],
      primary: "original",
      showOriginal: true
    },
    overrides: overrides.filter((override) => belongsToLanguage(override, null, sources)),
    translations: []
  }) : [];
  const bases = translationBases(input);
  for (const languageCode of projection.languageCodes) {
    const chunks = bases.get(languageCode);
    const adaptedOverrides = translationOverrides(input, languageCode, overrides.filter((override) => belongsToLanguage(override, languageCode, sources)));
    const languageOverrides = chunks ? projectTranslationEditsMemoized(adaptedOverrides, chunks) : adaptedOverrides;
    if (!chunks && !languageOverrides.length) continue;
    const releasedText = languageOverrides.filter((override) => override.mask.text && override.mask.segmentation === false);
    const resolution = {
      ...input,
      cueChunks: chunks ?? input.cueChunks,
      // Base Cues already contain target-language lines; the original slot
      // passes those through. The language slot projects authored overrides.
      languageProjection: {
        languageCodes: [languageCode],
        primary: "translation",
        showOriginal: !!chunks
      },
      translations: []
    };
    const corrected = resolve({
      ...resolution,
      frameRange: void 0,
      overrides: releasedText
    });
    const pages = [];
    const planningGroups = /* @__PURE__ */ new Map();
    for (const cue of corrected) {
      const source = projection.paginationSources?.find((source2) => source2.variant?.languageCode === languageCode && cue.sourceAnchors.some((anchor) => (!source2.itemId || source2.itemId === anchor.itemId) && (!source2.trackId || source2.trackId === anchor.trackId) && (!source2.assetId || source2.assetId === anchor.assetId) && (!source2.speakerId || source2.speakerId === anchor.speakerId)));
      const pagination = source?.pagination ?? projection.paginationByLanguage?.[languageCode];
      if (!pagination) {
        pages.push(cue);
        continue;
      }
      const key = captionPlanStableHash([source?.id, pagination, cue.sourceAnchors.map((anchor) => [anchor.sourceId, anchor.trackId, anchor.speakerId])]);
      const group = planningGroups.get(key) ?? {
        cues: [],
        pagination
      };
      group.cues.push(cue);
      planningGroups.set(key, group);
    }
    for (const group of planningGroups.values()) pages.push(...paginateTranslatedCaptionCues(group.cues, group.pagination, input.fps ?? 30, input));
    result.push(...resolve({
      ...resolution,
      cueChunks: translatedPlanChunksMemoized(chunks ?? input.cueChunks, languageCode, pages),
      overrides: languageOverrides.map((override) => releasedText.includes(override) ? releaseTranslationTextMemoized(override) : override)
    }).map((cue) => projectLanguageCueMemoized(cue, languageCode)).filter((cue) => cue.lines.length));
  }
  const order = projection.lineOrder?.map((entry) => entry.kind === "original" ? null : entry.languageCode) ?? (projection.primary === "original" ? [null, ...projection.languageCodes] : [...projection.languageCodes, null]);
  return result.sort((a, b) => a.from - b.from || order.indexOf(language(a.lines[0]) ?? null) - order.indexOf(language(b.lines[0]) ?? null) || a.key.localeCompare(b.key));
}
function alignedPrefixIndex(tokens, index, wordStart, sourceStart) {
  if (wordStart <= sourceStart) return;
  let first = index;
  while (first > 0 && wordStart > sourceStart) {
    const preceding = tokens[first - 1];
    if (preceding.timingSource !== "aligned" || preceding.sourceTokenIds?.length || !preceding.text.trim() || preceding.from == null || preceding.durationInFrames == null || preceding.durationInFrames <= 0 || preceding.from + preceding.durationInFrames !== wordStart) return;
    wordStart = preceding.from;
    first--;
  }
  return wordStart === sourceStart ? first : void 0;
}
function mediaClocks(cues) {
  return [...new Map(cues.flatMap((cue) => cue.sourceAnchors.flatMap((anchor) => anchor.media ? [[anchor.media.id, anchor.media]] : []))).values()];
}
function projectAuthoredCaptionWords(authored, rebased, bases) {
  const before = mediaClocks([authored]);
  const after = mediaClocks(bases);
  const project = before.length && after.length ? createCaptionMediaProjector(before, after) : null;
  const itemIds = new Set(authored.sourceAnchors.flatMap((anchor) => anchor.itemId ? [anchor.itemId] : []));
  const projectRange = (ids, start, end) => {
    const ranges = project?.(ids, start, end);
    const original = ranges?.filter((range) => range.targets.some((target) => ids.has(target.id)) && range.end - range.start >= (end - start) * range.scale - 1e-6);
    return original?.length === 1 ? original : ranges;
  };
  const manualRange = authored.timingMode === "manual" ? projectRange(itemIds, authored.from, authored.endFrame) : null;
  const from = manualRange?.length === 1 ? Math.round(manualRange[0].start) : rebased.from;
  const endFrame = manualRange?.length === 1 ? Math.round(manualRange[0].end) : rebased.endFrame;
  const currentById = new Map(after.map((media) => [media.id, media]));
  const timed = bases.flatMap((cue) => cue.lines.flatMap((line) => (line.tokens ?? []).flatMap((token) => token.from != null && token.durationInFrames != null ? [{
    cue,
    token,
    from: cue.from + token.from,
    end: cue.from + token.from + token.durationInFrames
  }] : [])));
  const bySourceId = /* @__PURE__ */ new Map();
  for (const word of timed) for (const id of word.token.sourceTokenIds ?? []) {
    const entries = bySourceId.get(id) ?? [];
    entries.push(word);
    bySourceId.set(id, entries);
  }
  const authoredTokens = authored.lines.flatMap((line) => (line.tokens ?? []).map((token, index, tokens) => ({
    token,
    index,
    tokens
  })));
  const projected = /* @__PURE__ */ new Map();
  for (const {
    token,
    index,
    tokens
  } of authoredTokens) {
    if (token.from == null || token.durationInFrames == null) continue;
    const manual = token.timingSource === "manual" || authored.timingMode === "manual";
    const start = authored.from + token.from;
    const end = start + token.durationInFrames;
    if (manual) {
      const tokenItems = new Set(authored.sourceAnchors.filter((anchor) => token.sourceTokenIds?.some((id) => anchor.sourceTokenIds?.includes(id))).flatMap((anchor) => anchor.itemId ? [anchor.itemId] : []));
      const ranges = projectRange(tokenItems.size ? tokenItems : itemIds, start, end);
      if (ranges?.length === 1) projected.set(token, {
        ...token,
        from: Math.round(ranges[0].start) - from,
        durationInFrames: Math.round(ranges[0].end) - Math.round(ranges[0].start)
      });
      continue;
    }
    const ids = token.sourceTokenIds ?? [];
    const anchors = authored.sourceAnchors.filter((anchor) => ids.some((id) => anchor.sourceTokenIds?.includes(id)));
    const candidates = [...new Set(ids.flatMap((id) => bySourceId.get(id) ?? []))].filter((word) => !anchors.length || word.cue.sourceAnchors.some((target) => anchors.some((anchor) => anchor.assetId === target.assetId && (anchor.sourceStartMs == null || target.sourceEndMs == null || anchor.sourceStartMs < target.sourceEndMs) && (anchor.sourceEndMs == null || target.sourceStartMs == null || anchor.sourceEndMs > target.sourceStartMs))));
    const exactOccurrence = candidates.filter((word) => word.cue.sourceAnchors.some((target) => anchors.some((anchor) => anchor.itemId && anchor.itemId === target.itemId)));
    const matches = exactOccurrence.length ? exactOccurrence : candidates;
    if (!exactOccurrence.length && new Set(matches.flatMap((word) => word.cue.sourceAnchors.map((anchor) => anchor.itemId))).size > 1) continue;
    if (!matches.length) continue;
    const first = Math.min(...matches.map((word) => word.from));
    const last = Math.max(...matches.map((word) => word.end));
    const siblings = authoredTokens.flatMap(({
      token: word
    }) => word.from != null && word.durationInFrames != null && word.sourceTokenIds?.some((id) => ids.includes(id)) ? [word] : []);
    const partitionIndex = token.timingSource === "aligned" && token.durationInFrames > 0 && ids.length === 1 && exactOccurrence.length === 1 && siblings.length === 1 && from + token.from + token.durationInFrames === last ? alignedPrefixIndex(tokens, index, token.from, first - from) : void 0;
    if (partitionIndex !== void 0) {
      for (const word of tokens.slice(partitionIndex, index + 1)) projected.set(word, word);
      continue;
    }
    const oldStart = Math.min(...siblings.map((word) => word.from));
    const oldEnd = Math.max(...siblings.map((word) => word.from + word.durationInFrames));
    const scale = (last - first) / Math.max(1, oldEnd - oldStart);
    const mappedStart = Math.round(first + (token.from - oldStart) * scale);
    const mappedEnd = Math.round(first + (token.from + token.durationInFrames - oldStart) * scale);
    projected.set(token, {
      ...token,
      from: mappedStart - from,
      durationInFrames: mappedEnd - mappedStart
    });
  }
  return {
    ...rebased,
    from,
    endFrame,
    durationInFrames: endFrame - from,
    sourceAnchors: rebased.sourceAnchors.map((anchor) => {
      const media = anchor.itemId ? currentById.get(anchor.itemId) : void 0;
      return media ? {
        ...anchor,
        media
      } : anchor;
    }),
    lines: authored.lines.map((line) => ({
      ...line,
      tokens: line.tokens?.map((token, index, tokens) => {
        const mapped = projected.get(token);
        if (mapped) return mapped;
        if (!token.text.trim() && token.durationInFrames != null) {
          const previous = tokens.slice(0, index).reverse().map((word) => projected.get(word)).find((word) => word?.from != null);
          const next = tokens.slice(index + 1).map((word) => projected.get(word)).find((word) => word?.from != null);
          const start = previous?.from != null ? previous.from + (previous.durationInFrames ?? 0) : next?.from;
          if (start != null) {
            const previousIndex = previous ? tokens.findIndex((word) => projected.get(word) === previous) : -1;
            const nextIndex = next ? tokens.findIndex((word) => projected.get(word) === next) : -1;
            const gap = tokens.slice(previousIndex + 1, nextIndex < 0 ? void 0 : nextIndex);
            const length = (words) => words.reduce((total2, word) => total2 + (!word.text.trim() ? word.durationInFrames ?? 0 : 0), 0);
            const total = length(gap);
            const prefix = length(gap.slice(0, gap.indexOf(token)));
            const duration = Math.max(0, (next?.from ?? start) - start);
            const mappedStart = start + Math.round(duration * prefix / Math.max(1, total));
            const mappedEnd = start + Math.round(duration * (prefix + token.durationInFrames) / Math.max(1, total));
            return {
              ...token,
              from: mappedStart,
              durationInFrames: mappedEnd - mappedStart
            };
          }
        }
        return token;
      })
    }))
  };
}
const CAPTION_CUE_LEGACY_PLANNER_VERSION = 3;
const CAPTION_CUE_PREVIOUS_PLANNER_VERSION = 4;
const CAPTION_CUE_INCOMPLETE_CENTER_RULE_PLANNER_VERSION = 5;
const CAPTION_CUE_RENDER_PACING_PLANNER_VERSION = 6;
const CAPTION_CUE_STRUCTURAL_PACING_PLANNER_VERSION = 7;
const CAPTION_CUE_KOREAN_WORD_PLANNER_VERSION = 8;
const CAPTION_CUE_MEDIA_ANCHOR_PLANNER_VERSION = 9;
const CAPTION_CUE_AUTHORITATIVE_CLOCK_PLANNER_VERSION = 10;
const CAPTION_CUE_PLANNER_VERSION = 11;
const CAPTION_CUE_RENDERABLE_PLANNER_VERSIONS = [CAPTION_CUE_LEGACY_PLANNER_VERSION, CAPTION_CUE_PREVIOUS_PLANNER_VERSION, CAPTION_CUE_INCOMPLETE_CENTER_RULE_PLANNER_VERSION, CAPTION_CUE_RENDER_PACING_PLANNER_VERSION, CAPTION_CUE_STRUCTURAL_PACING_PLANNER_VERSION, CAPTION_CUE_KOREAN_WORD_PLANNER_VERSION, CAPTION_CUE_MEDIA_ANCHOR_PLANNER_VERSION, CAPTION_CUE_AUTHORITATIVE_CLOCK_PLANNER_VERSION, CAPTION_CUE_PLANNER_VERSION];
function captionCueChunkMatchesProgram(chunk, program) {
  return chunk.programId === program.id && CAPTION_CUE_RENDERABLE_PLANNER_VERSIONS.some((plannerVersion) => chunk.plannerVersion === plannerVersion) && chunk.planHash === getCaptionProgramGenerationHash(program) && chunk.policyHash === program.segmentationHash;
}
function getCaptionProgramGenerationHash(program) {
  return program.activeCueGenerationHash ?? program.sourceHash ?? null;
}
function getCaptionProgramExpectedChunkCount(program) {
  const cuePlan = program.cuePlan;
  if (!cuePlan || typeof cuePlan !== "object") return null;
  const value = cuePlan.expectedChunkCount;
  return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null;
}
function captionCueTranslationMatchesCue(translation, cue) {
  if (translation.sourceHash === cue.sourceHash) return true;
  const originalLines = cue.lines.filter((line) => !line.variant || line.variant.variantKind === "original");
  return translation.sourceHash === captionPlanStableHash({
    anchors: cue.sourceAnchors.map(({
      media: _media,
      ...anchor
    }) => anchor),
    sourceText: originalLines.map((line) => ({
      sourceId: line.sourceId,
      text: line.text
    }))
  });
}
function resolveCaptionCueOverrideMask(mask, translations) {
  const normalized = mask ?? {};
  if (normalized.translation === true || !translations || Object.keys(translations).length === 0) {
    return normalized;
  }
  return {
    ...normalized,
    translation: true
  };
}
function captionCueOverridesFromItems(items, programIds) {
  return items.flatMap((item) => captionCueOverrideFromItem(item, programIds));
}
function captionCueOverrideFromItem(item, programIds) {
  if (item.captionRole === "override" && item.parentCaptionItemId) {
    return [{
      anchorScope: item.anchorScope ?? {},
      captionStyle: item.captionStyle ?? null,
      captionTemplateKey: item.captionTemplateKey ?? null,
      code: item.code ?? null,
      motionGraphicPropertyOverrides: item.motionGraphicPropertyOverrides ?? null,
      motionGraphicProperties: item.motionGraphicProperties ?? null,
      conflictState: item.conflictState ?? null,
      cuePlan: captionCuePlanFromItem(item),
      fontFamilyOverride: item.fontFamilyOverride ?? null,
      hidden: item.preset === "none",
      id: item.id,
      layoutOverride: item.layoutOverride ?? null,
      mask: resolveCaptionCueOverrideMask(item.overrideMask, captionTranslationLinesFromItem(item)),
      paginationOverride: item.paginationOverride ?? null,
      presentationOverride: item.presentationOverride ?? null,
      programId: item.parentCaptionItemId,
      styleOverride: item.styleOverride ?? null,
      stylePresetOverride: item.stylePresetOverride ?? null,
      tokenStyleSpans: item.tokenStyleSpans ?? null,
      translations: captionTranslationLinesFromItem(item)
    }];
  }
  if (programIds.size === 0 || item.captionRole === "program" || item.editMode === "auto" || !item.sourceAnchors?.length) {
    return [];
  }
  return [{
    anchorScope: captionAnchorScopeFromMaterializedItem(item),
    captionStyle: item.captionStyle ?? null,
    captionTemplateKey: item.captionTemplateKey ?? null,
    code: item.code ?? null,
    motionGraphicPropertyOverrides: item.motionGraphicPropertyOverrides ?? null,
    motionGraphicProperties: item.motionGraphicProperties ?? null,
    cuePlan: captionCuePlanFromItem(item),
    fontFamilyOverride: item.fontFamilyOverride ?? null,
    hidden: item.preset === "none",
    id: item.id,
    layoutOverride: item.layoutOverride ?? null,
    mask: {
      layout: item.layoutOverride != null,
      segmentation: true,
      style: item.code != null || item.motionGraphicPropertyOverrides != null || item.motionGraphicProperties != null || item.styleOverride != null || item.stylePresetOverride != null,
      text: true,
      translation: item.translations != null,
      visibility: item.preset === "none"
    },
    paginationOverride: item.paginationOverride ?? null,
    presentationOverride: item.presentationOverride ?? null,
    programId: [...programIds][0],
    styleOverride: item.styleOverride ?? null,
    stylePresetOverride: item.stylePresetOverride ?? null,
    tokenStyleSpans: item.tokenStyleSpans ?? null,
    translations: captionTranslationLinesFromItem(item)
  }];
}
function captionAnchorScopeFromMaterializedItem(item) {
  const anchors = item.sourceAnchors ?? [];
  const sourceStartMs = anchors.map((anchor) => anchor.sourceStartMs).filter((value) => value != null);
  const sourceEndMs = anchors.map((anchor) => anchor.sourceEndMs).filter((value) => value != null);
  return {
    sourceEndMs: sourceEndMs.length ? Math.max(...sourceEndMs) : null,
    sourceItemId: anchors.find((anchor) => anchor.itemId)?.itemId ?? null,
    sourceKey: anchors.find((anchor) => anchor.sourceId)?.sourceId ?? null,
    sourceStartMs: sourceStartMs.length ? Math.min(...sourceStartMs) : null,
    sourceTokenIds: [...new Set(anchors.flatMap((anchor) => anchor.sourceTokenIds ?? []))]
  };
}
function captionCuePlanFromItem(item) {
  const stored = item.cuePlan;
  if (stored?.cues) return stored.cues;
  if (!item.lines) return null;
  return [{
    breakReason: item.breakReason ?? null,
    durationInFrames: item.durationInFrames,
    endFrame: item.from + item.durationInFrames,
    from: item.from,
    key: `override:${item.id}`,
    lines: item.lines,
    segmentationHash: item.segmentationHash ?? `override:${item.id}`,
    sourceAnchors: item.sourceAnchors ?? [],
    sourceHash: item.sourceHash ?? `override:${item.id}`
  }];
}
function captionTranslationLinesFromItem(item) {
  if (!item.translations) return null;
  return Object.fromEntries(Object.entries(item.translations).flatMap(([languageCode, translation]) => translation.lines ? [[languageCode, translation.lines]] : []));
}
function scopeCaptionOverrideToPresentationSource(override, sourceScope) {
  const sources = sourceScope?.sources ?? [];
  if (override.anchorScope.presentationSourceId || !override.anchorScope.sourceKey || sources.length === 0) {
    return override;
  }
  const sourceIndex = sources.findIndex((source2, index) => {
    const inferredId = inferCaptionSourceId({
      index,
      scopeVariant: sourceScope?.variant,
      source: source2
    });
    return source2.id === override.anchorScope.sourceKey || inferredId === override.anchorScope.sourceKey;
  });
  if (sourceIndex < 0) return override;
  const source = sources[sourceIndex];
  const variantKind = (source.variant ?? sourceScope?.variant)?.variantKind ?? "original";
  if (variantKind === "original") return override;
  const presentationSourceId = source.id ?? inferCaptionSourceId({
    index: sourceIndex,
    scopeVariant: sourceScope?.variant,
    source
  });
  return {
    ...override,
    anchorScope: {
      ...override.anchorScope,
      presentationSourceId
    }
  };
}
function decodeCaptionCueChunk(value) {
  const parsed = JSON.parse(value);
  if (isCaptionCueV1Payload(parsed)) {
    assertCaptionCueV1Cues(parsed.cues);
    return {
      cues: parsed.cues,
      version: 1
    };
  }
  return {
    cues: decodeCaptionCueWireV2(parsed),
    version: CAPTION_CUE_WIRE_VERSION_V2
  };
}
function isCaptionCueV1Payload(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value) && "version" in value && value.version === CAPTION_CUE_WIRE_VERSION_V1 && "cues" in value && Array.isArray(value.cues);
}
function assertCaptionCueV1Cues(cues) {
  decodeCaptionCueWireV2(JSON.parse(encodeCaptionCueWireV2(cues)));
}
function decodeCaptionCueTranslationChunk(value) {
  const parsed = JSON.parse(value);
  if (isCaptionCueV1Payload(parsed)) {
    if ("translationSnapshot" in parsed && "sourceCuesSnapshot" in parsed && "mediaSnapshot" in parsed) {
      const translated = decodeCaptionCueTranslationWireV2(parsed.translationSnapshot);
      const sources = decodeCaptionCueWireV2(parsed.sourceCuesSnapshot);
      const media = parsed.mediaSnapshot;
      if (!Array.isArray(media) || translated.length !== parsed.cues.length) throw new Error("Invalid translation snapshot tables");
      const cues2 = parsed.cues.map((value2, index) => {
        if (!value2 || typeof value2 !== "object") throw new Error("Invalid translation entry");
        const entry = value2;
        const translation = translated[index];
        if (entry.cueKey !== translation.cueKey || entry.sourceHash !== translation.sourceHash) throw new Error("Invalid translation snapshot identity");
        const sourceIndex = entry.sourceCueIndex;
        if (sourceIndex != null && (!Number.isInteger(sourceIndex) || !sources[sourceIndex])) throw new Error("Invalid translation source index");
        const indices = entry.sourceMediaIndices;
        if (indices != null && (!Array.isArray(indices) || indices.some((index2) => !Number.isInteger(index2) || !media[index2]))) throw new Error("Invalid translation media indices");
        return {
          ...translation,
          ...sourceIndex != null ? {
            sourceCue: sources[sourceIndex]
          } : {},
          ...Array.isArray(indices) ? {
            sourceMedia: indices.map((index2) => media[index2])
          } : {}
        };
      });
      assertCaptionCueTranslationV1Cues(cues2);
      return {
        cues: cues2,
        version: 1
      };
    }
    const cues = parsed.cues.map((value2) => {
      if (!value2 || typeof value2 !== "object" || !("sourceCueSnapshot" in value2)) return value2;
      const {
        sourceCueSnapshot,
        ...cue
      } = value2;
      const snapshot = decodeCaptionCueWireV2(sourceCueSnapshot);
      if (snapshot.length !== 1) throw new Error("Invalid translation source snapshot");
      return {
        ...cue,
        sourceCue: snapshot[0]
      };
    });
    assertCaptionCueTranslationV1Cues(cues);
    return {
      cues,
      version: 1
    };
  }
  return {
    cues: decodeCaptionCueTranslationWireV2(parsed),
    version: CAPTION_CUE_WIRE_VERSION_V2
  };
}
function assertCaptionCueTranslationV1Cues(cues) {
  decodeCaptionCueTranslationWireV2(JSON.parse(encodeCaptionCueTranslationWireV2(cues)));
  for (const cue of cues) {
    if (cue.sourceCue) decodeCaptionCueWireV2(JSON.parse(encodeCaptionCueWireV2([cue.sourceCue])));
    if (cue.sourceMedia != null && (!Array.isArray(cue.sourceMedia) || cue.sourceMedia.some((item) => !item || typeof item.id !== "string" || typeof item.assetId !== "string" || typeof item.trackId !== "string" || ![item.start, item.end, item.sourceStart, item.rate].every((value) => typeof value === "number" && Number.isFinite(value)) || item.end <= item.start || item.rate <= 0 || item.stream != null && typeof item.stream !== "string"))) throw new Error("Invalid translation media snapshot");
  }
}
const EMPTY_CUE_OVERRIDES = [];
const EMPTY_CUE_TRANSLATIONS = [];
const customCueMemo = /* @__PURE__ */ new WeakMap();
const MAX_CUE_MEMO_VARIANTS = 8;
function projectCustomCueMemoized({
  cue,
  cueCount,
  cueIndex,
  languageProjection,
  languageProjectionKey,
  matched,
  override
}) {
  let byCue = customCueMemo.get(override);
  const variants = byCue?.get(cue) ?? [];
  const cached = variants.find((entry) => entry.cueCount === cueCount && entry.cueIndex === cueIndex && entry.languageProjectionKey === languageProjectionKey && (entry.matched === matched || entry.matched.length === matched.length && entry.matched.every((candidate, index) => candidate === matched[index])));
  if (cached) return cached;
  const timingCues = resolveOverrideCueTimingCues({
    cue,
    cueCount,
    cueIndex,
    matched
  });
  const rebasedCue = projectAuthoredCaptionWords(cue, rebaseOverrideCue({
    cue,
    timingCues
  }), timingCues);
  const projectedCue = projectExistingCueLines(applyOverrideTranslation(rebasedCue, override), languageProjection);
  const result = {
    anchorScope: captionCueAnchorScopeFromCue(rebasedCue),
    cueCount,
    cueIndex,
    languageProjectionKey,
    matched,
    projectedCue
  };
  if (!byCue) {
    byCue = /* @__PURE__ */ new WeakMap();
    customCueMemo.set(override, byCue);
  }
  if (variants.length >= MAX_CUE_MEMO_VARIANTS) variants.shift();
  variants.push(result);
  byCue.set(cue, variants);
  return result;
}
const baseCueMemo = /* @__PURE__ */ new WeakMap();
const overrideMatchMemo = /* @__PURE__ */ new WeakMap();
function indexedAuthoredOverrideCandidates(override, cuesByAnchorTokenId) {
  const authoredAnchors = override.cuePlan?.flatMap((cue) => cue.sourceAnchors) ?? [];
  const assetIds = new Set(authoredAnchors.flatMap((anchor) => anchor.assetId ? [anchor.assetId] : []));
  const anchors = [{
    assetId: assetIds.size === 1 ? [...assetIds][0] : void 0,
    itemId: override.anchorScope.sourceItemId,
    sourceId: override.anchorScope.sourceKey,
    sourceTokenIds: override.anchorScope.sourceTokenIds ? [...override.anchorScope.sourceTokenIds] : void 0
  }, ...authoredAnchors];
  const candidates = /* @__PURE__ */ new Map();
  for (const anchor of anchors) {
    if (!anchor.sourceTokenIds?.length) continue;
    const matched = anchor.sourceTokenIds.flatMap((id) => cuesByAnchorTokenId.get(id) ?? []).filter((cue) => cue.sourceAnchors.some((candidate) => captionSourceAnchorMatchRank(anchor, candidate) === 2));
    if (!matched.length) return null;
    for (const cue of matched) candidates.set(cue.key, cue);
  }
  return candidates.size ? [...candidates.values()] : null;
}
const appliedCueMemo = /* @__PURE__ */ new WeakMap();
function sameOverrideList(left, right) {
  if (left === right) return true;
  if (left.length !== right.length) return false;
  return left.every((override, index) => override === right[index]);
}
function applyCueOverridesMemoized(cue, overrides, programId, virtual, baseCues) {
  const memoKey = `${virtual ? 1 : 0}:${programId}`;
  let byKey = appliedCueMemo.get(cue);
  const variants = byKey?.get(memoKey) ?? [];
  const needsBaseCues = overrides.some((override) => override.mask.text === true && override.mask.segmentation === false);
  const cached = variants.find((entry) => (entry.baseCues === baseCues || !needsBaseCues) && sameOverrideList(entry.overrides, overrides));
  if (cached) return cached.result;
  const result = applyCueOverrides(cue, overrides, programId, virtual, baseCues);
  if (!byKey) {
    byKey = /* @__PURE__ */ new Map();
    appliedCueMemo.set(cue, byKey);
  }
  if (variants.length >= MAX_CUE_MEMO_VARIANTS) variants.shift();
  variants.push({
    baseCues,
    overrides,
    result
  });
  byKey.set(memoKey, variants);
  return result;
}
function resolveEffectiveCaptionCues(input) {
  return resolveIndependentCaptionTranslations(input, resolveCaptionCues);
}
function resolveCaptionCues({
  cueChunks,
  frameRange = null,
  languageProjection = {
    languageCodes: [],
    primary: "original",
    showOriginal: true
  },
  overrides = EMPTY_CUE_OVERRIDES,
  programId,
  translations: suppliedTranslations = EMPTY_CUE_TRANSLATIONS
}) {
  const translations = suppliedTranslations.length ? suppliedTranslations : EMPTY_CUE_TRANSLATIONS;
  const languageProjectionKey = captionPlanStableHash(languageProjection);
  const baseVariants = baseCueMemo.get(cueChunks) ?? [];
  const reusableBase = baseVariants.find((entry) => entry.languageProjectionKey === languageProjectionKey && entry.translations === translations);
  let allBaseCues;
  let cuesByAnchorTokenId;
  let cuesBySourceTokenId;
  if (reusableBase) {
    allBaseCues = reusableBase.allBaseCues;
    cuesByAnchorTokenId = reusableBase.cuesByAnchorTokenId;
    cuesBySourceTokenId = reusableBase.cuesBySourceTokenId;
  } else {
    const translationLines = collectTranslationLines(translations);
    allBaseCues = cueChunks.flatMap((chunk) => chunk.cues).map((cue) => applyTranslations(cue, translationLines, languageProjection));
    cuesBySourceTokenId = /* @__PURE__ */ new Map();
    cuesByAnchorTokenId = /* @__PURE__ */ new Map();
    for (const cue of allBaseCues) {
      for (const sourceTokenId of new Set(cue.sourceAnchors.flatMap((anchor) => anchor.sourceTokenIds ?? []))) {
        const candidates = cuesByAnchorTokenId.get(sourceTokenId) ?? [];
        candidates.push(cue);
        cuesByAnchorTokenId.set(sourceTokenId, candidates);
      }
      for (const sourceTokenId of captionCueSourceTokenIds(cue)) {
        const candidates = cuesBySourceTokenId.get(sourceTokenId) ?? [];
        candidates.push(cue);
        cuesBySourceTokenId.set(sourceTokenId, candidates);
      }
    }
    if (baseVariants.length >= MAX_CUE_MEMO_VARIANTS) baseVariants.shift();
    baseVariants.push({
      allBaseCues,
      cuesByAnchorTokenId,
      cuesBySourceTokenId,
      languageProjectionKey,
      translations
    });
    baseCueMemo.set(cueChunks, baseVariants);
  }
  const baseCues = allBaseCues.filter((cue) => intersectsFrameRange(cue, frameRange));
  const suppressedKeys = /* @__PURE__ */ new Set();
  const matchedOverridesByCueKey = /* @__PURE__ */ new Map();
  const customCues = [];
  const resolvedOverrides = overrides.flatMap((override) => {
    if (override.conflictState) return [];
    let matchVariants = overrideMatchMemo.get(override);
    const reusable = matchVariants?.get(allBaseCues);
    const sourceTokenIds = override.anchorScope.sourceTokenIds ?? [];
    const indexedCandidates = reusable ? [] : override.cuePlan?.length ? indexedAuthoredOverrideCandidates(override, cuesByAnchorTokenId) ?? [] : !override.cuePlan && sourceTokenIds.length > 0 ? [...new Map(sourceTokenIds.flatMap((sourceTokenId) => (cuesBySourceTokenId.get(sourceTokenId) ?? []).map((cue) => [cue.key, cue]))).values()] : [];
    const matched = reusable?.matched ?? resolveCaptionOverrideMatchedCues(indexedCandidates.length > 0 ? indexedCandidates : allBaseCues, override);
    const matchedCueKeys = reusable?.matchedCueKeys ?? new Set(matched.map((cue) => cue.key));
    if (!reusable) {
      if (!matchVariants) {
        matchVariants = /* @__PURE__ */ new WeakMap();
        overrideMatchMemo.set(override, matchVariants);
      }
      matchVariants.set(allBaseCues, {
        baseCues: allBaseCues,
        matched,
        matchedCueKeys
      });
    }
    for (const cue of matched) {
      const cueOverrides = matchedOverridesByCueKey.get(cue.key) ?? [];
      cueOverrides.push(override);
      matchedOverridesByCueKey.set(cue.key, cueOverrides);
    }
    return [{
      matched,
      matchedCueKeys,
      override
    }];
  });
  for (const {
    matched,
    override
  } of resolvedOverrides) {
    if (override.mask.text && override.mask.segmentation !== false || override.mask.segmentation || override.mask.visibility) {
      for (const cue of matched) suppressedKeys.add(cue.key);
    }
    if ((matched.length > 0 || override.cuePlan?.some((cue) => cue.timingMode === "manual")) && !override.hidden && override.cuePlan && (override.mask.text && override.mask.segmentation !== false || override.mask.segmentation)) {
      for (const [index, cue] of override.cuePlan.entries()) {
        if (matched.length === 0 && (cue.timingMode !== "manual" || cue.manualTimingReference)) continue;
        const projected = projectCustomCueMemoized({
          cue,
          cueCount: override.cuePlan.length,
          cueIndex: index,
          languageProjection,
          languageProjectionKey,
          matched,
          override
        });
        if (intersectsFrameRange(projected.projectedCue, frameRange)) {
          customCues.push({
            anchorScope: projected.anchorScope,
            cue: projected.projectedCue,
            override
          });
        }
      }
    }
  }
  const effective = baseCues.filter((cue) => !suppressedKeys.has(cue.key)).map((cue) => applyCueOverridesMemoized(cue, matchedOverridesByCueKey.get(cue.key) ?? EMPTY_CUE_OVERRIDES, programId, true, allBaseCues));
  for (const {
    anchorScope,
    cue,
    override
  } of customCues) {
    effective.push(applyCueOverridesMemoized(cue, overrides.filter((candidate) => candidate.id === override.id || captionCueAnchorScopesOverlap(anchorScope, candidate.anchorScope)), programId, false, allBaseCues));
  }
  return effective.sort(compareCaptionCards);
}
const cueRefMemo = /* @__PURE__ */ new WeakMap();
function getCaptionCueRef(programId, cue) {
  const key = JSON.stringify([programId, cue.segmentationHash, cue.sourceHash]);
  let variants = cueRefMemo.get(cue.sourceAnchors);
  const cached = variants?.get(key);
  if (cached) return cached;
  const result = `cue:${programId}:${captionPlanStableHash({
    anchors: cue.sourceAnchors.map(({
      media: _media,
      ...anchor
    }) => anchor),
    segmentationHash: cue.segmentationHash,
    sourceHash: cue.sourceHash
  })}`;
  if (!variants) {
    variants = /* @__PURE__ */ new Map();
    cueRefMemo.set(cue.sourceAnchors, variants);
  }
  if (variants.size >= MAX_CUE_MEMO_VARIANTS) {
    variants.delete(variants.keys().next().value);
  }
  variants.set(key, result);
  return result;
}
function captionCueAnchorScopeFromCue(cue) {
  const sourceTokenIds = captionCueSourceTokenIds(cue);
  const sourceStartMs = minDefined(cue.sourceAnchors.map((anchor) => anchor.sourceStartMs));
  const sourceEndMs = maxDefined(cue.sourceAnchors.map((anchor) => anchor.sourceEndMs));
  const occurrenceKey = cue.lines.flatMap((line) => line.tokens ?? []).find((token) => token.id?.startsWith("fnv1a:"))?.id;
  return {
    ...occurrenceKey ? {
      occurrenceKey
    } : {},
    sourceEndMs,
    sourceItemId: cue.sourceAnchors.find((anchor) => anchor.itemId)?.itemId ?? null,
    sourceKey: cue.sourceAnchors.find((anchor) => anchor.sourceId)?.sourceId ?? null,
    sourceStartMs,
    sourceTokenIds
  };
}
function captionCueSourceTokenIds(cue) {
  const lineSourceTokenIds = uniqueStrings(cue.lines.flatMap((line) => (line.tokens ?? []).flatMap((token) => token.sourceTokenIds ?? [])));
  return lineSourceTokenIds.length > 0 ? lineSourceTokenIds : uniqueStrings(cue.sourceAnchors.flatMap((anchor) => anchor.sourceTokenIds ?? []));
}
function captionCueAnchorScopesOverlap(left, right) {
  if (left.presentationSourceId && right.presentationSourceId && left.presentationSourceId !== right.presentationSourceId) {
    return false;
  }
  if (left.occurrenceKey && right.occurrenceKey && left.occurrenceKey !== right.occurrenceKey) {
    return false;
  }
  if (left.sourceItemId && right.sourceItemId && !left.occurrenceKey && !right.occurrenceKey && left.sourceItemId !== right.sourceItemId) {
    return false;
  }
  if (left.sourceKey && right.sourceKey && left.sourceKey !== right.sourceKey) {
    return false;
  }
  const leftTokens = new Set(left.sourceTokenIds ?? []);
  const rightTokens = new Set(right.sourceTokenIds ?? []);
  if (leftTokens.size > 0 && rightTokens.size > 0) {
    return [...rightTokens].some((id) => leftTokens.has(id));
  }
  if (left.sourceStartMs == null || left.sourceEndMs == null || right.sourceStartMs == null || right.sourceEndMs == null) {
    return false;
  }
  return left.sourceStartMs < right.sourceEndMs && right.sourceStartMs < left.sourceEndMs;
}
function cueMatchesAnchorScope(cue, scope) {
  if (scope.sourceItemId && !scope.occurrenceKey && cue.sourceAnchors.every((anchor) => anchor.itemId && anchor.itemId !== scope.sourceItemId)) {
    return false;
  }
  if (scope.occurrenceKey && cue.lines.flatMap((line) => line.tokens ?? []).every((token) => token.id !== scope.occurrenceKey)) {
    return false;
  }
  if (scope.sourceKey && !scope.presentationSourceId) {
    const cueSourceKeys = /* @__PURE__ */ new Set([...cue.sourceAnchors.flatMap((anchor) => anchor.sourceId ? [anchor.sourceId] : []), ...cue.lines.flatMap((line) => line.sourceId ? [line.sourceId] : [])]);
    if (cueSourceKeys.size > 0 && !cueSourceKeys.has(scope.sourceKey)) {
      return false;
    }
  }
  const cueTokenIds = new Set(captionCueSourceTokenIds(cue));
  const scopeTokenIds = scope.sourceTokenIds ?? [];
  if (scopeTokenIds.length > 0 && cueTokenIds.size > 0) {
    return scopeTokenIds.some((id) => cueTokenIds.has(id));
  }
  return cue.sourceAnchors.some((anchor) => {
    if (scope.sourceItemId && !scope.occurrenceKey && anchor.itemId && scope.sourceItemId !== anchor.itemId) {
      return false;
    }
    if (scope.sourceKey && !scope.presentationSourceId && anchor.sourceId && scope.sourceKey !== anchor.sourceId) {
      return false;
    }
    if (scope.sourceStartMs == null || scope.sourceEndMs == null || anchor.sourceStartMs == null || anchor.sourceEndMs == null) {
      return false;
    }
    return scope.sourceStartMs < anchor.sourceEndMs && anchor.sourceStartMs < scope.sourceEndMs;
  });
}
function resolveCaptionOverrideAnchorScope(cues, scope) {
  const {
    occurrenceKey
  } = scope;
  if (!occurrenceKey) return scope;
  const resolvable = cues.some((cue) => cue.lines.some((line) => (line.tokens ?? []).some((token) => token.id === occurrenceKey)));
  if (resolvable) return scope;
  const {
    occurrenceKey: _stale,
    ...rest
  } = scope;
  return rest;
}
function resolveCaptionOverrideMatchedCues(cues, override) {
  const anchorScope = resolveCaptionOverrideAnchorScope(cues, override.anchorScope);
  const strictMatches = cues.filter((cue) => cueMatchesAnchorScope(cue, anchorScope));
  const authoredAnchors = override.cuePlan?.flatMap((cue) => cue.sourceAnchors) ?? [];
  const authoredAssetIds = new Set(authoredAnchors.flatMap((anchor) => anchor.assetId ? [anchor.assetId] : []));
  const scopeAnchor = {
    assetId: authoredAssetIds.size === 1 ? [...authoredAssetIds][0] : void 0,
    itemId: anchorScope.sourceItemId,
    sourceEndMs: anchorScope.sourceEndMs,
    sourceId: anchorScope.sourceKey,
    sourceStartMs: anchorScope.sourceStartMs,
    sourceTokenIds: anchorScope.sourceTokenIds ? [...anchorScope.sourceTokenIds] : anchorScope.sourceTokenIds
  };
  const scopeTokenIds = new Set(anchorScope.sourceTokenIds ?? []);
  const strictTokenMatches = strictMatches.filter((cue) => cue.sourceAnchors.some((anchor) => anchor.sourceTokenIds?.some((id) => scopeTokenIds.has(id))));
  const handoffMatches = override.cuePlan?.length ? resolveCaptionCueSourceMatches(cues, [scopeAnchor, ...authoredAnchors]) : strictTokenMatches.length > 0 ? resolveCaptionCueSourceMatches(strictTokenMatches, [scopeAnchor]) : resolveCaptionStyleOnlyHandoffMatches(cues, anchorScope) ?? resolveCaptionCueSourceMatches(strictMatches, [scopeAnchor]);
  const candidates = [...new Map((handoffMatches.length > 0 ? handoffMatches : strictMatches).map((cue) => [cue.key, cue])).values()].sort((left, right) => {
    const leftExact = cueUsesSourceItem(left, anchorScope.sourceItemId);
    const rightExact = cueUsesSourceItem(right, anchorScope.sourceItemId);
    return Number(rightExact) - Number(leftExact) || compareCaptionCards(left, right);
  });
  const selected = [];
  for (const candidate of candidates) {
    const duplicate = selected.find((existing) => !captionCuesShareSourceItem(existing, candidate) && captionCuesReferToSameSourceContent(existing, candidate));
    if (!duplicate) {
      selected.push(candidate);
      continue;
    }
    if (cueUsesSourceItem(duplicate, anchorScope.sourceItemId) || cueUsesSourceItem(candidate, anchorScope.sourceItemId)) {
      continue;
    }
    return [];
  }
  return selected;
}
function resolveCaptionStyleOnlyHandoffMatches(cues, scope) {
  if (!scope.sourceItemId || !scope.sourceTokenIds?.length) return null;
  const sourceTokens = new Set(scope.sourceTokenIds);
  const matches = cues.filter((cue) => {
    const movedToAnotherItem = cue.sourceAnchors.some((anchor) => anchor.itemId && anchor.itemId !== scope.sourceItemId);
    return movedToAnotherItem && cue.sourceAnchors.some((anchor) => anchor.sourceTokenIds?.some((id) => sourceTokens.has(id)));
  });
  if (matches.length === 0) return null;
  for (let leftIndex = 0; leftIndex < matches.length; leftIndex += 1) {
    const leftTokens = new Set(matches[leftIndex].sourceAnchors.flatMap((anchor) => anchor.sourceTokenIds ?? []));
    for (let rightIndex = leftIndex + 1; rightIndex < matches.length; rightIndex += 1) {
      if (matches[rightIndex].sourceAnchors.some((anchor) => anchor.sourceTokenIds?.some((id) => leftTokens.has(id)))) {
        return [];
      }
    }
  }
  return matches;
}
function captionSourceAnchorsReferToSameContent(left, right) {
  return captionSourceAnchorMatchRank(left, right) > 0;
}
function captionSourceAnchorMatchRank(left, right) {
  if (left.assetId && right.assetId && left.assetId !== right.assetId) {
    return 0;
  }
  const overlappingSourceWindow = captionAnchorHasSourceWindow(left) && captionAnchorHasSourceWindow(right) && left.sourceStartMs < right.sourceEndMs && right.sourceStartMs < left.sourceEndMs;
  const sameSourceId = !left.sourceId || !right.sourceId || left.sourceId === right.sourceId;
  const sameSourceItem = !left.itemId || !right.itemId || left.itemId === right.itemId;
  const leftTokens = new Set(left.sourceTokenIds ?? []);
  const tokenMatch = (right.sourceTokenIds ?? []).some((id) => leftTokens.has(id));
  if (tokenMatch && (sameSourceId || left.assetId && right.assetId)) {
    return 2;
  }
  if (leftTokens.size > 0 && !sameSourceItem) return 0;
  return sameSourceId && overlappingSourceWindow ? 1 : 0;
}
function resolveCaptionCueSourceMatches(cues, authoredAnchors) {
  const hasExactTokenMatch = authoredAnchors.some((authoredAnchor) => authoredAnchor.sourceTokenIds?.length && cues.some((cue) => cue.sourceAnchors.some((candidate) => captionSourceAnchorMatchRank(authoredAnchor, candidate) === 2)));
  const matched = /* @__PURE__ */ new Map();
  for (const authoredAnchor of authoredAnchors) {
    const ranked = cues.map((cue) => ({
      cue,
      rank: Math.max(0, ...cue.sourceAnchors.map((candidate) => captionSourceAnchorMatchRank(authoredAnchor, candidate)))
    }));
    const strongestRank = Math.max(0, ...ranked.map(({
      rank
    }) => rank));
    if (strongestRank === 0) continue;
    if (hasExactTokenMatch && !authoredAnchor.sourceTokenIds?.length && strongestRank === 1) {
      continue;
    }
    for (const {
      cue,
      rank
    } of ranked) {
      if (rank === strongestRank) matched.set(cue.key, cue);
    }
  }
  return [...matched.values()];
}
function captionCuesReferToSameSourceContent(left, right) {
  return left.sourceAnchors.some((leftAnchor) => right.sourceAnchors.some((rightAnchor) => captionSourceAnchorsReferToSameContent(leftAnchor, rightAnchor)));
}
function captionCuesShareSourceItem(left, right) {
  const leftItemIds = new Set(left.sourceAnchors.flatMap((anchor) => anchor.itemId ? [anchor.itemId] : []));
  return right.sourceAnchors.some((anchor) => anchor.itemId && leftItemIds.has(anchor.itemId));
}
function cueUsesSourceItem(cue, sourceItemId) {
  return !!sourceItemId && cue.sourceAnchors.some((anchor) => anchor.itemId === sourceItemId);
}
function applyCueOverrides(cue, overrides, programId, virtual, baseCues) {
  const contentCue = overrides.reduce((current, override) => override.mask.text === true && override.mask.segmentation === false ? applyResegmentedCaptionTextOverride(current, override, baseCues) : current, cue);
  const layoutOverride = resolveCaptionCueLayoutOverride(contentCue, overrides);
  const sourceLayoutOverrides = resolveCaptionCueSourceLayoutOverrides(contentCue, overrides);
  return overrides.reduce((effective, override) => ({
    ...effective,
    overrideIds: [...effective.overrideIds, override.id],
    motionGraphicPropertyOverrides: mergeCaptionMotionGraphicPropertyOverrides(effective.motionGraphicPropertyOverrides, override.motionGraphicPropertyOverrides),
    motionGraphicProperties: override.mask.style ? override.motionGraphicProperties : effective.motionGraphicProperties,
    captionStyle: override.mask.style ? override.captionStyle : effective.captionStyle,
    captionTemplateKey: override.mask.style ? override.captionTemplateKey : effective.captionTemplateKey,
    code: override.mask.style ? override.code : effective.code,
    codeOwnerId: override.mask.style ? override.code ? override.id : void 0 : effective.codeOwnerId,
    fontFamilyOverride: override.mask.style ? override.fontFamilyOverride : effective.fontFamilyOverride,
    paginationOverride: override.mask.style ? override.paginationOverride : effective.paginationOverride,
    presentationOverride: override.mask.style ? override.presentationOverride : effective.presentationOverride,
    styleOverride: override.mask.style ? reanchorCaptionStyleOverrideSpans(override.styleOverride, contentCue.lines) : effective.styleOverride,
    stylePresetOverride: override.mask.style ? override.stylePresetOverride : effective.stylePresetOverride,
    tokenStyleSpans: override.mask.style ? mergeEffectiveCaptionTokenStyleSpans(effective.tokenStyleSpans, override.tokenStyleSpans && reanchorCaptionStyleSpansToLines(override.tokenStyleSpans, contentCue.lines)) : effective.tokenStyleSpans
  }), {
    ...contentCue,
    cueRef: getCaptionCueRef(programId, contentCue),
    layoutOverride,
    overrideIds: [],
    ...sourceLayoutOverrides ? {
      sourceLayoutOverrides
    } : {},
    virtual
  });
}
function reanchorCaptionStyleOverrideSpans(styleOverride, lines) {
  const spans = styleOverride?.inlineStyleSpans;
  if (!styleOverride || !spans?.length) return styleOverride;
  const inlineStyleSpans = reanchorCaptionStyleSpansToLines(spans, lines);
  return inlineStyleSpans === spans ? styleOverride : {
    ...styleOverride,
    inlineStyleSpans: [...inlineStyleSpans]
  };
}
function mergeEffectiveCaptionTokenStyleSpans(current, incoming) {
  const merged = /* @__PURE__ */ new Map();
  for (const span of [...current ?? [], ...incoming ?? []]) {
    merged.set(span.id, span);
  }
  return merged.size > 0 ? [...merged.values()] : null;
}
const resegmentedTextMemo = /* @__PURE__ */ new WeakMap();
function captionTextProjectionTokenKey(cueKey, lineIndex, tokenIndex) {
  return JSON.stringify([cueKey, lineIndex, tokenIndex]);
}
function buildResegmentedCaptionTextReplacements(override, baseCues) {
  const cached = resegmentedTextMemo.get(override);
  if (cached?.baseCues === baseCues) return cached.replacements;
  const replacementsByLine = /* @__PURE__ */ new Map();
  for (const authoredLine of (override.cuePlan ?? []).flatMap((authoredCue) => authoredCue.lines)) {
    const lineKey = captionTextProjectionLineKey(authoredLine);
    const replacements = replacementsByLine.get(lineKey) ?? /* @__PURE__ */ new Map();
    let pendingText = "";
    let lastPrimarySourceId = null;
    for (const token of authoredLine.tokens ?? []) {
      const sourceIds = captionTextProjectionTokenSourceIds(token);
      if (sourceIds.length === 0) {
        pendingText += token.text;
        continue;
      }
      const [primarySourceId, ...consumedSourceIds] = sourceIds;
      replacements.set(primarySourceId, `${replacements.get(primarySourceId) ?? ""}${pendingText}${token.text}`);
      pendingText = "";
      lastPrimarySourceId = primarySourceId;
      for (const consumedSourceId of consumedSourceIds) {
        replacements.set(consumedSourceId, "");
      }
    }
    if (pendingText && lastPrimarySourceId) {
      replacements.set(lastPrimarySourceId, `${replacements.get(lastPrimarySourceId) ?? ""}${pendingText}`);
    }
    if (replacements.size > 0) replacementsByLine.set(lineKey, replacements);
  }
  const projected = /* @__PURE__ */ new Map();
  const matched = resolveCaptionOverrideMatchedCues(baseCues, override);
  for (const [lineKey, replacements] of replacementsByLine) {
    const targets = /* @__PURE__ */ new Map();
    for (const candidate of matched) {
      candidate.lines.forEach((line, lineIndex) => {
        if (captionTextProjectionLineKey(line) !== lineKey) return;
        line.tokens?.forEach((token, tokenIndex) => {
          for (const sourceId of captionTextProjectionTokenSourceIds(token)) {
            if (!replacements.has(sourceId)) continue;
            const key = captionTextProjectionTokenKey(candidate.key, lineIndex, tokenIndex);
            const occurrence = JSON.stringify([sourceId, candidate.sourceAnchors.map((anchor) => anchor.itemId ?? anchor.sourceId).sort()]);
            const target = targets.get(occurrence) ?? {
              sourceId,
              keys: []
            };
            target.keys.push(key);
            targets.set(occurrence, target);
          }
        });
      });
    }
    for (const {
      sourceId,
      keys
    } of targets.values()) {
      const text = replacements.get(sourceId);
      const parts = keys.length === 1 ? [text] : tokenizeEditedCaptionText(text);
      keys.forEach((key, index) => {
        const part = parts.slice(Math.ceil(index * parts.length / keys.length), Math.ceil((index + 1) * parts.length / keys.length)).join("");
        projected.set(key, `${projected.get(key) ?? ""}${part}`);
      });
    }
  }
  resegmentedTextMemo.set(override, {
    baseCues,
    replacements: projected
  });
  return projected;
}
function applyResegmentedCaptionTextOverride(cue, override, baseCues) {
  const replacements = buildResegmentedCaptionTextReplacements(override, baseCues);
  if (!replacements.size) return cue;
  let changed = false;
  const lines = cue.lines.map((line, lineIndex) => {
    if (!line.tokens?.length) return line;
    const tokens = line.tokens.map((token, tokenIndex) => {
      const text2 = replacements.get(captionTextProjectionTokenKey(cue.key, lineIndex, tokenIndex));
      if (text2 === void 0) return token;
      if (text2 === token.text) return token;
      changed = true;
      return {
        ...token,
        text: text2
      };
    });
    if (tokens === line.tokens) return line;
    const text = tokens.map((token) => token.text).join("").trim();
    return text === line.text && tokens.every((token, index) => token === line.tokens?.[index]) ? line : {
      ...line,
      text,
      tokens
    };
  });
  return changed ? {
    ...cue,
    lines
  } : cue;
}
function captionTextProjectionLineKey(line) {
  return JSON.stringify({
    languageCode: line.languageCode ?? line.variant?.languageCode ?? null,
    sourceId: line.sourceId ?? null,
    styleSlot: line.styleSlot ?? null,
    variantGroupId: line.variant?.variantGroupId ?? null,
    variantKind: line.variant?.variantKind ?? "original"
  });
}
function captionTextProjectionTokenSourceIds(token) {
  return token.sourceTokenIds?.length ? [...new Set(token.sourceTokenIds)] : token.id ? [token.id] : [];
}
function resolveCaptionCueLayoutOverride(cue, overrides) {
  const cueScope = captionCueAnchorScopeFromCue(cue);
  const layoutOverrides = overrides.filter((override) => override.mask.layout === true && !override.anchorScope.presentationSourceId);
  if (layoutOverrides.length === 0) return void 0;
  return [...layoutOverrides].sort((left, right) => {
    const specificity = captionLayoutOverrideSpecificity(cueScope, left.anchorScope) - captionLayoutOverrideSpecificity(cueScope, right.anchorScope);
    return specificity || left.id.localeCompare(right.id);
  })[layoutOverrides.length - 1]?.layoutOverride;
}
function resolveCaptionCueSourceLayoutOverrides(cue, overrides) {
  const bySource = /* @__PURE__ */ new Map();
  for (const override of overrides) {
    const sourceId = override.anchorScope.presentationSourceId;
    if (override.mask.layout !== true || !sourceId || !override.layoutOverride) {
      continue;
    }
    bySource.set(sourceId, [...bySource.get(sourceId) ?? [], override]);
  }
  if (bySource.size === 0) return void 0;
  return Object.fromEntries([...bySource].map(([sourceId, candidates]) => {
    const selected = [...candidates].sort((left, right) => {
      const specificity = captionLayoutOverrideSpecificity(captionCueAnchorScopeFromCue(cue), left.anchorScope) - captionLayoutOverrideSpecificity(captionCueAnchorScopeFromCue(cue), right.anchorScope);
      return specificity || left.id.localeCompare(right.id);
    })[candidates.length - 1];
    return [sourceId, selected.layoutOverride];
  }));
}
function captionLayoutOverrideSpecificity(cueScope, overrideScope) {
  if (captionAnchorScopesExactlyMatch(cueScope, overrideScope)) return 3;
  if ((overrideScope.sourceTokenIds?.length ?? 0) > 0) return 2;
  if (overrideScope.sourceStartMs != null && overrideScope.sourceEndMs != null) {
    return 1;
  }
  return 0;
}
function captionAnchorScopesExactlyMatch(left, right) {
  const tokenIds = (value) => [...value ?? []].sort();
  return left.sourceItemId === right.sourceItemId && left.sourceKey === right.sourceKey && left.sourceStartMs === right.sourceStartMs && left.sourceEndMs === right.sourceEndMs && JSON.stringify(tokenIds(left.sourceTokenIds)) === JSON.stringify(tokenIds(right.sourceTokenIds));
}
function collectTranslationLines(translations) {
  const result = /* @__PURE__ */ new Map();
  for (const translation of translations) {
    if (translation.status !== "complete") continue;
    for (const cue of translation.payload.cues) {
      result.set(`${cue.cueKey}:${translation.languageCode}`, {
        lines: cue.lines.map((line) => ({
          ...line,
          languageCode: line.languageCode ?? translation.languageCode
        })),
        sourceHash: cue.sourceHash
      });
    }
  }
  return result;
}
function applyTranslations(cue, translations, projection) {
  const lineOrder = captionCueLineOrder(projection);
  const lines = lineOrder.flatMap((entry) => {
    if (entry.kind === "original") return cue.lines;
    const translation = translations.get(`${cue.key}:${entry.languageCode}`);
    return translation && captionCueTranslationMatchesCue(translation, cue) ? translation.lines : [];
  });
  if (lines.length === cue.lines.length && lines.every((line, index) => line === cue.lines[index])) return cue;
  return {
    ...cue,
    lines
  };
}
function applyOverrideTranslation(cue, override) {
  if (!override.mask.translation || !override.translations) return cue;
  const languageCodes = new Set(Object.keys(override.translations));
  return {
    ...cue,
    lines: [...cue.lines.filter((line) => !line.languageCode || !languageCodes.has(line.languageCode)), ...Object.values(override.translations).flatMap((lines) => lines)]
  };
}
function projectExistingCueLines(cue, projection) {
  const originalLines = cue.lines.filter((line) => line.variant?.variantKind !== "translation");
  const translatedByLanguage = /* @__PURE__ */ new Map();
  for (const line of cue.lines) {
    const languageCode = line.variant?.variantKind === "translation" ? line.variant.languageCode ?? line.languageCode : null;
    if (!languageCode) continue;
    const lines = translatedByLanguage.get(languageCode) ?? [];
    lines.push(line);
    translatedByLanguage.set(languageCode, lines);
  }
  return {
    ...cue,
    lines: captionCueLineOrder(projection).flatMap((entry) => entry.kind === "original" ? originalLines : translatedByLanguage.get(entry.languageCode) ?? [])
  };
}
function captionCueLineOrder(projection) {
  if (projection.lineOrder) return projection.lineOrder;
  const translations = projection.languageCodes.map((languageCode) => ({
    kind: "translation",
    languageCode
  }));
  const original = projection.showOriginal ? [{
    kind: "original"
  }] : [];
  return projection.primary === "translation" ? [...translations, ...original] : [...original, ...translations];
}
function resolveOverrideCueTimingCues({
  cue,
  cueCount,
  cueIndex,
  matched
}) {
  const cueScope = captionCueAnchorScopeFromCue(cue);
  const semanticMatches = resolveCaptionCueSourceMatches(matched, cue.sourceAnchors);
  const strictMatches = matched.filter((candidate) => cueMatchesAnchorScope(candidate, cueScope));
  return semanticMatches.length > 0 ? semanticMatches : strictMatches.length > 0 ? strictMatches : cueCount === 1 ? matched : matched[cueIndex] ? [matched[cueIndex]] : [];
}
function rebaseOverrideCue({
  cue,
  timingCues
}) {
  if (cue.timingMode === "manual") {
    const reference = cue.manualTimingReference;
    if (!reference || timingCues.length === 0) return cue;
    const sourceCue = rebaseOverrideCue({
      cue: {
        ...cue,
        timingMode: "source",
        ...reference,
        durationInFrames: reference.endFrame - reference.from
      },
      timingCues
    });
    const from2 = Math.max(0, sourceCue.from + cue.from - reference.from);
    const endFrame2 = Math.max(from2 + 1, sourceCue.endFrame + cue.endFrame - reference.endFrame);
    return {
      ...cue,
      from: from2,
      endFrame: endFrame2,
      durationInFrames: endFrame2 - from2,
      manualTimingReference: {
        from: sourceCue.from,
        endFrame: sourceCue.endFrame
      },
      sourceAnchors: sourceCue.sourceAnchors
    };
  }
  if (timingCues.length === 0) return cue;
  if (cue.sourceAnchors.length > 1 || timingCues.length > 1) {
    const sourceRebased = rebaseCueFromMultipleSourceWindows(cue, timingCues);
    if (sourceRebased) return sourceRebased;
  }
  if (timingCues.length === 1) {
    const sourceRebased = rebaseCueFromSourceWindow(cue, timingCues[0]);
    if (sourceRebased) return sourceRebased;
  }
  const tokenRebased = rebaseCueFromSourceTokens(cue, timingCues);
  if (tokenRebased) return tokenRebased;
  const from = Math.min(...timingCues.map((candidate) => candidate.from));
  const endFrame = Math.max(...timingCues.map((candidate) => candidate.endFrame));
  return {
    ...cue,
    durationInFrames: endFrame - from,
    endFrame,
    from,
    sourceAnchors: timingCues.length === 1 ? rehomeCaptionCueSourceAnchors(cue, timingCues[0]) : cue.sourceAnchors
  };
}
function rehomeCaptionCueSourceAnchors(cue, placementCue) {
  return rehomeCaptionCueSourceAnchorsFromCandidates(cue, placementCue.sourceAnchors);
}
function rehomeCaptionCueSourceAnchorsFromCandidates(cue, placementAnchors) {
  return cue.sourceAnchors.map((anchor) => {
    const placement = [...placementAnchors].sort((left, right) => captionSourceAnchorMatchRank(anchor, right) - captionSourceAnchorMatchRank(anchor, left))[0];
    if (!placement || captionSourceAnchorMatchRank(anchor, placement) === 0) {
      return anchor;
    }
    const sourceWindowMoved = captionAnchorHasSourceWindow(anchor) && captionAnchorHasSourceWindow(placement) && (anchor.sourceStartMs >= placement.sourceEndMs || placement.sourceStartMs >= anchor.sourceEndMs);
    return {
      ...anchor,
      assetId: placement.assetId ?? anchor.assetId,
      itemId: placement.itemId ?? anchor.itemId,
      sourceEndMs: sourceWindowMoved ? placement.sourceEndMs : anchor.sourceEndMs,
      sourceId: placement.sourceId ?? anchor.sourceId,
      sourceStartMs: sourceWindowMoved ? placement.sourceStartMs : anchor.sourceStartMs,
      trackId: placement.trackId ?? anchor.trackId
    };
  });
}
function rebaseCueFromSourceTokens(cue, baseCues) {
  const sourceTokenIds = new Set(cue.sourceAnchors.flatMap((anchor) => anchor.sourceTokenIds ?? []));
  if (sourceTokenIds.size === 0) return null;
  const matchedTokenIds = /* @__PURE__ */ new Set();
  const frameRanges = [];
  for (const baseCue of baseCues) {
    for (const line of baseCue.lines) {
      const tokens = line.tokens ?? [];
      for (const [index, token] of tokens.entries()) {
        if (token.from == null) continue;
        const matchingIds = (token.sourceTokenIds ?? []).filter((id) => sourceTokenIds.has(id));
        if (matchingIds.length === 0) continue;
        matchingIds.forEach((id) => matchedTokenIds.add(id));
        const nextTokenFrom = tokens.slice(index + 1).map((candidate) => candidate.from).find((candidate) => candidate != null && candidate > token.from);
        const tokenEnd = token.durationInFrames != null && token.durationInFrames > 0 ? token.from + token.durationInFrames : nextTokenFrom ?? baseCue.durationInFrames;
        frameRanges.push({
          endFrame: Math.min(baseCue.endFrame, baseCue.from + tokenEnd),
          from: baseCue.from + token.from
        });
      }
    }
  }
  if (frameRanges.length === 0 || [...sourceTokenIds].some((id) => !matchedTokenIds.has(id))) {
    return null;
  }
  const from = Math.min(...frameRanges.map((range) => range.from));
  const endFrame = Math.max(...frameRanges.map((range) => range.endFrame));
  if (endFrame <= from) return null;
  return {
    ...cue,
    durationInFrames: endFrame - from,
    endFrame,
    from,
    sourceAnchors: rehomeCaptionCueSourceAnchorsFromCandidates(cue, baseCues.flatMap((baseCue) => baseCue.sourceAnchors))
  };
}
function rebaseCueFromMultipleSourceWindows(cue, baseCues) {
  const frameRanges = cue.sourceAnchors.flatMap((cueAnchor) => baseCues.flatMap((baseCue) => {
    const baseAnchor = bestCaptionSourceAnchorMatch(cueAnchor, baseCue.sourceAnchors);
    if (!baseAnchor) return [];
    const frameRange = rebaseSourceWindowToFrameRange(cueAnchor, baseAnchor, baseCue, cue);
    return frameRange ? [frameRange] : [];
  }));
  if (frameRanges.length === 0) return null;
  const from = Math.min(...frameRanges.map((range) => range.from));
  const endFrame = Math.max(...frameRanges.map((range) => range.endFrame));
  return {
    ...cue,
    durationInFrames: endFrame - from,
    endFrame,
    from
  };
}
function rebaseCueFromSourceWindow(cue, baseCue) {
  for (const cueAnchor of cue.sourceAnchors) {
    if (cueAnchor.sourceStartMs == null || cueAnchor.sourceEndMs == null) {
      continue;
    }
    const baseAnchor = bestCaptionSourceAnchorMatch(cueAnchor, baseCue.sourceAnchors);
    if (!baseAnchor || baseAnchor.sourceStartMs == null || baseAnchor.sourceEndMs == null || baseAnchor.sourceEndMs <= baseAnchor.sourceStartMs) {
      continue;
    }
    const frameRange = rebaseSourceWindowToFrameRange(cueAnchor, baseAnchor, baseCue, cue);
    if (!frameRange) continue;
    return {
      ...cue,
      durationInFrames: frameRange.endFrame - frameRange.from,
      endFrame: frameRange.endFrame,
      from: frameRange.from,
      sourceAnchors: cue.sourceAnchors.map((anchor) => anchor === cueAnchor ? {
        ...anchor,
        itemId: baseAnchor.itemId ?? anchor.itemId,
        sourceId: baseAnchor.sourceId ?? anchor.sourceId,
        trackId: baseAnchor.trackId ?? anchor.trackId
      } : anchor)
    };
  }
  return null;
}
function rebaseSourceWindowToFrameRange(sourceAnchor, baseAnchor, baseCue, authoredCue) {
  if (sourceAnchor.sourceStartMs == null || sourceAnchor.sourceEndMs == null || baseAnchor.sourceStartMs == null || baseAnchor.sourceEndMs == null || baseAnchor.sourceEndMs <= baseAnchor.sourceStartMs || sourceAnchor.sourceStartMs >= baseAnchor.sourceEndMs || baseAnchor.sourceStartMs >= sourceAnchor.sourceEndMs) {
    return null;
  }
  const sourceDuration = baseAnchor.sourceEndMs - baseAnchor.sourceStartMs;
  const clock = captionSourceAnchorClock(baseAnchor, baseCue);
  const frameAtSourceMs = (sourceMs) => baseCue.from + clock.from + Math.round((sourceMs - baseAnchor.sourceStartMs) * clock.durationInFrames / sourceDuration);
  const from = Math.max(baseCue.from, Math.min(baseCue.endFrame - 1, resolveAuthoredSplitTokenBoundary(authoredCue, sourceAnchor, baseCue, "from") ?? (sourceAnchor.sourceStartMs <= baseAnchor.sourceStartMs ? baseCue.from : frameAtSourceMs(sourceAnchor.sourceStartMs))));
  const endFrame = Math.max(baseCue.from, Math.min(baseCue.endFrame, resolveAuthoredSplitTokenBoundary(authoredCue, sourceAnchor, baseCue, "end") ?? (sourceAnchor.sourceEndMs >= baseAnchor.sourceEndMs ? baseCue.endFrame : frameAtSourceMs(sourceAnchor.sourceEndMs))));
  return endFrame > from ? {
    endFrame,
    from
  } : null;
}
function resolveAuthoredSplitTokenBoundary(cue, anchor, baseCue, edge) {
  if (!cue.splitGroupId) return null;
  const anchorIds = new Set(anchor.sourceTokenIds ?? []);
  const boundaryIds = new Set(cue.lines.flatMap((line) => (line.tokens ?? []).flatMap((token) => {
    if (token.from == null || token.timingSource === "manual") return [];
    const boundary = edge === "from" ? token.from : token.from + (token.durationInFrames ?? 0);
    if (boundary !== (edge === "from" ? 0 : cue.durationInFrames)) return [];
    return (token.sourceTokenIds ?? []).filter((id) => anchorIds.has(id));
  })));
  if (!boundaryIds.size) return null;
  const frames = new Set(baseCue.lines.flatMap((line) => (line.tokens ?? []).flatMap((token) => token.from != null && token.sourceTokenIds?.some((id) => boundaryIds.has(id)) ? [baseCue.from + token.from + (edge === "end" ? token.durationInFrames ?? 0 : 0)] : [])));
  return frames.size === 1 ? [...frames][0] : null;
}
function bestCaptionSourceAnchorMatch(anchor, candidates) {
  if (!captionAnchorHasSourceWindow(anchor)) return null;
  const matches = candidates.filter((candidate) => captionAnchorHasSourceWindow(candidate) && captionSourceAnchorsReferToSameContent(anchor, candidate)).sort((left, right) => captionSourceAnchorMatchRank(anchor, right) - captionSourceAnchorMatchRank(anchor, left) || Number(right.itemId === anchor.itemId) - Number(left.itemId === anchor.itemId) || captionSourceWindowOverlap(anchor, right) - captionSourceWindowOverlap(anchor, left));
  return matches[0] ?? null;
}
function captionAnchorHasSourceWindow(anchor) {
  return anchor.sourceStartMs != null && anchor.sourceEndMs != null && anchor.sourceStartMs < anchor.sourceEndMs;
}
function captionSourceWindowOverlap(left, right) {
  return Math.max(0, Math.min(left.sourceEndMs, right.sourceEndMs) - Math.max(left.sourceStartMs, right.sourceStartMs));
}
function intersectsFrameRange(cue, frameRange) {
  return !frameRange || cue.from < frameRange.to && frameRange.from < cue.endFrame;
}
function compareCaptionCards(left, right) {
  return left.from - right.from || left.endFrame - right.endFrame || left.key.localeCompare(right.key);
}
function uniqueStrings(values) {
  return [...new Set(values)];
}
function minDefined(values) {
  const defined = values.filter((value) => value != null);
  return defined.length === 0 ? null : Math.min(...defined);
}
function maxDefined(values) {
  const defined = values.filter((value) => value != null);
  return defined.length === 0 ? null : Math.max(...defined);
}
const SILENCE_MARKER_PATTERN = /^\[\d+\.\d+ seconds silent\]$/;
function isSilenceMarker(text) {
  return SILENCE_MARKER_PATTERN.test(text);
}
const CAPTION_SOURCE_TOKEN_NORMALIZATION_VERSION = 1;
function normalizeCaptionSourceTokens(rows) {
  let coarseRowCount = 0;
  let derivedTokenCount = 0;
  const tokens = [...rows].sort((left, right) => left.parentAssetId.localeCompare(right.parentAssetId) || left.start - right.start || left.end - right.end || left.id.localeCompare(right.id)).flatMap((row) => {
    if (isSilenceMarker(row.text)) return [];
    if (!Number.isFinite(row.start) || !Number.isFinite(row.end) || row.end <= row.start) {
      throw alignmentRequired(row, "Transcript row has no mappable source-time duration");
    }
    const text = row.text.trim();
    if (text.length === 0) return [];
    const segments = segmentCaptionTextForTiming(text);
    if (segments.length === 0) {
      throw alignmentRequired(row, "Transcript row text cannot be segmented safely");
    }
    const explicitlySegmentAligned = row.segmentAlignmentMode === "segment";
    const shouldDerive = !explicitlySegmentAligned && row.segmentAlignmentMode !== "word" && segments.length > 1;
    if (shouldDerive) coarseRowCount += 1;
    const alignmentQuality = explicitlySegmentAligned ? "segment" : shouldDerive ? "derived" : row.segmentAlignmentMode === "word" ? "word" : "coarse";
    const tokenTexts = explicitlySegmentAligned || shouldDerive ? segments : [text];
    if (shouldDerive) derivedTokenCount += tokenTexts.length;
    return buildRowTokens(row, tokenTexts, alignmentQuality);
  });
  return {
    coarseRowCount,
    derivedTokenCount,
    tokens,
    version: CAPTION_SOURCE_TOKEN_NORMALIZATION_VERSION
  };
}
function buildRowTokens(row, segments, alignmentQuality) {
  const weights = segments.map(getDisplaySegmentDurationWeight);
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  if (totalWeight <= 0) {
    throw alignmentRequired(row, "Transcript row has no weighted display content");
  }
  const durationMs = row.end - row.start;
  let elapsedWeight = 0;
  return segments.map((text, index) => {
    const startMs = index === 0 ? row.start : row.start + durationMs * elapsedWeight / totalWeight;
    elapsedWeight += weights[index];
    const endMs = index === segments.length - 1 ? row.end : row.start + durationMs * elapsedWeight / totalWeight;
    if (endMs <= startMs) {
      throw alignmentRequired(row, "Transcript row segments collapse in source time");
    }
    return {
      alignmentQuality,
      anchorUtteranceId: row.anchorUtteranceId ?? null,
      assetId: row.parentAssetId,
      languageCode: row.languageCode ?? null,
      metadata: row.metadata ?? null,
      semanticTokenId: segments.length === 1 ? row.id : `${row.id}:${alignmentQuality === "segment" ? "segment" : "derived"}-${index}`,
      sourceEndMs: endMs,
      sourceStartMs: startMs,
      speakerId: row.speakerId ?? null,
      text,
      transcriptRowId: row.id,
      utteranceId: row.utteranceId ?? null,
      variantKind: row.variantKind
    };
  });
}
function alignmentRequired(row, message) {
  return new CaptionPlanningError({
    code: "caption_alignment_required",
    context: {
      assetId: row.parentAssetId,
      endMs: row.end,
      startMs: row.start,
      transcriptRowId: row.id
    },
    message,
    stage: "transcript_normalization"
  });
}
function applyCaptionTimelineSourceOverrides(source, sourceScope) {
  const override = (sourceScope?.sources ?? []).find((candidate) => {
    if (candidate.id && source.id === candidate.id) return true;
    if (candidate.trackId && source.trackId === candidate.trackId) return true;
    if (candidate.assetId && source.assetId === candidate.assetId) return true;
    if (candidate.itemId && source.itemId === candidate.itemId) return true;
    if (candidate.speakerId && source.speakerId === candidate.speakerId) {
      return true;
    }
    return false;
  });
  if (!override) return source;
  return {
    ...source,
    ...override,
    id: source.id,
    trackId: source.trackId
  };
}
function trackOrder(track, index) {
  return Number.isFinite(track.order) ? track.order : index;
}
function sortCaptionSourceTracksByPriority(tracks) {
  return tracks.map((track, index) => ({
    index,
    track
  })).sort((left, right) => {
    if (left.track.trackType !== right.track.trackType) {
      return left.track.trackType === "video" ? -1 : 1;
    }
    const leftOrder = trackOrder(left.track, left.index);
    const rightOrder = trackOrder(right.track, right.index);
    if (left.track.trackType === "video") {
      return rightOrder - leftOrder;
    }
    return leftOrder - rightOrder;
  }).map(({
    track
  }) => track);
}
function resolveCaptionsSourceTrack(trackId, videoTracks, audioTracks, items) {
  const allTracks = [...videoTracks, ...audioTracks];
  if (trackId) {
    const found = allTracks.find((t) => t.id === trackId);
    if (found) return found;
  }
  return allTracks.find((track) => track.items.some((itemId) => {
    const item = items[itemId];
    return typeof item === "object" && item !== null && "type" in item && (item.type === "video" || item.type === "audio");
  })) ?? null;
}
const DEFAULT_VARIANT = {
  fallback: "original",
  variantKind: TRANSCRIPT_VARIANT_KIND_ORIGINAL
};
function resolveCaptionSourceStreamsForRender(input) {
  return resolveCaptionSourceStreams(input);
}
function resolveCaptionSourceStreams({
  assets,
  captionsItem,
  items,
  tracks
}) {
  const sourceScope = captionsItem.sourceScope ?? null;
  const sourceMode = captionSourceScopeMode(sourceScope);
  if (sourceMode === "timeline") {
    return resolveTimelineStreams({
      assets,
      captionsItem,
      items,
      tracks
    });
  }
  if (sourceMode === "explicit") {
    return resolveExplicitStreams({
      assets,
      captionsItem,
      items,
      tracks
    });
  }
  return resolveUndeclaredStreams({
    assets,
    captionsItem,
    items,
    tracks
  });
}
function resolveDefaultCaptionSourceTracks({
  audioTracks,
  items,
  videoTracks
}) {
  return [...videoTracks, ...audioTracks].filter((track) => trackIsEligible(track, {
    includeHiddenTracks: false,
    includeMuted: false
  }) && mediaItemsForTrack(track, items).length > 0);
}
function resolveUndeclaredStreams({
  assets,
  captionsItem,
  items,
  tracks
}) {
  const videoTracks = tracks.filter((track2) => track2.trackType === "video");
  const audioTracks = tracks.filter((track2) => track2.trackType === "audio");
  if (captionsItem.trackId == null) {
    const speechTracks = resolveDefaultCaptionSourceTracks({
      audioTracks,
      items,
      videoTracks
    });
    if (speechTracks.length > 1) {
      return resolveDefaultMultiTrackStreams({
        assets,
        captionsItem,
        items,
        speechTracks
      });
    }
  }
  const track = resolveCaptionsSourceTrack(captionsItem.trackId, videoTracks, audioTracks, items);
  if (!track) {
    return {
      diagnostics: [diagnostic({
        kind: "missing_track",
        message: "No audio or video track is available for captions.",
        severity: "warning",
        sourceId: "legacy:none"
      })],
      streams: []
    };
  }
  return resolveExplicitStreams({
    assets,
    captionsItem: {
      ...captionsItem,
      sourceScope: explicitSingleSourceScope(track.id)
    },
    items,
    tracks
  });
}
function resolveDefaultMultiTrackStreams({
  assets,
  captionsItem,
  items,
  speechTracks
}) {
  const streams = [];
  const diagnostics = [];
  sortCaptionSourceTracksByPriority(speechTracks).forEach((track, priority) => {
    const mediaItems = mediaItemsForTrack(track, items);
    const sourceId = `track:${track.id}`;
    const streamDiagnostics = diagnosticsForMediaItems({
      assets,
      mediaItems,
      sourceId,
      trackId: track.id
    });
    diagnostics.push(...streamDiagnostics);
    streams.push(buildStream({
      captionsItem,
      diagnostics: streamDiagnostics,
      id: sourceId,
      mediaItems,
      priority,
      selector: {
        trackId: track.id
      },
      trackIds: [track.id]
    }));
  });
  return {
    diagnostics,
    streams: dedupeIdenticalStreams(streams)
  };
}
function dedupeIdenticalStreams(streams) {
  const seen = /* @__PURE__ */ new Set();
  const result = [];
  for (const stream of streams) {
    const fingerprint = streamCaptionFingerprint(stream);
    if (seen.has(fingerprint)) continue;
    seen.add(fingerprint);
    result.push(stream);
  }
  return result;
}
function streamCaptionFingerprint(stream) {
  const assets = [...stream.assetIds].sort().join(",");
  const variantKind = stream.variant.variantKind ?? TRANSCRIPT_VARIANT_KIND_ORIGINAL;
  const languageCode = stream.variant.languageCode?.trim() || "";
  const speakerId = stream.speakerId ?? "";
  return `${assets}#${variantKind}:${languageCode}:${speakerId}`;
}
function resolveTimelineStreams({
  assets,
  captionsItem,
  items,
  tracks
}) {
  const filters = sourceFilters(captionsItem);
  const streams = [];
  const diagnostics = [];
  let priority = 0;
  for (const track of sortCaptionSourceTracksByPriority(tracks)) {
    if (!trackIsEligible(track, filters)) continue;
    const mediaItems = mediaItemsForTrack(track, items);
    if (mediaItems.length === 0) continue;
    const sourceId = `track:${track.id}`;
    const source = applyCaptionTimelineSourceOverrides({
      id: sourceId,
      trackId: track.id
    }, captionsItem.sourceScope);
    if (source.visible === false) continue;
    const streamDiagnostics = diagnosticsForMediaItems({
      assets,
      mediaItems,
      sourceId,
      trackId: track.id
    });
    diagnostics.push(...streamDiagnostics);
    streams.push(buildStream({
      captionsItem,
      diagnostics: streamDiagnostics,
      id: sourceId,
      label: source.label,
      mediaItems,
      priority: source.priority ?? priority,
      selector: source,
      slotId: source.slotId,
      speakerId: source.speakerId,
      trackIds: [track.id]
    }));
    priority += 1;
  }
  return {
    diagnostics,
    streams
  };
}
function resolveExplicitStreams({
  assets,
  captionsItem,
  items,
  tracks
}) {
  const sources = captionsItem.sourceScope?.sources ?? [];
  const streams = [];
  const diagnostics = [];
  sources.forEach((source, index) => {
    if (source.visible === false) return;
    const sourceId = source.id ?? inferCaptionSourceId({
      index,
      scopeVariant: captionsItem.sourceScope?.variant ?? null,
      source
    });
    const result = resolveSourceMediaItems({
      items,
      source,
      sourceId,
      tracks
    });
    const streamDiagnostics = [...result.diagnostics, ...diagnosticsForMediaItems({
      assets,
      mediaItems: result.mediaItems,
      sourceId,
      trackId: result.trackIds[0]
    })];
    diagnostics.push(...streamDiagnostics);
    streams.push(buildStream({
      captionsItem,
      diagnostics: streamDiagnostics,
      id: sourceId,
      label: source.label,
      mediaItems: result.mediaItems,
      priority: source.priority ?? index,
      selector: source,
      slotId: source.slotId,
      speakerId: source.speakerId,
      trackIds: result.trackIds
    }));
  });
  streams.sort((left, right) => left.priority - right.priority);
  return {
    diagnostics,
    streams
  };
}
function resolveSourceMediaItems({
  items,
  source,
  sourceId,
  tracks
}) {
  const diagnostics = [];
  if (source.itemId) {
    const item = items[source.itemId];
    if (!isMediaItem(item)) {
      diagnostics.push(diagnostic({
        itemId: source.itemId,
        kind: "missing_item",
        message: `Caption source item not found or is not audio/video: ${source.itemId}`,
        severity: "warning",
        sourceId
      }));
      return {
        diagnostics,
        mediaItems: [],
        trackIds: []
      };
    }
    return {
      diagnostics,
      mediaItems: [item],
      trackIds: tracksContainingItem(tracks, item.id).map((track) => track.id)
    };
  }
  if (source.trackId) {
    const track = tracks.find((candidate) => candidate.id === source.trackId);
    if (!track) {
      diagnostics.push(diagnostic({
        kind: "missing_track",
        message: `Caption source track not found: ${source.trackId}`,
        severity: "warning",
        sourceId,
        trackId: source.trackId
      }));
      return {
        diagnostics,
        mediaItems: [],
        trackIds: []
      };
    }
    return {
      diagnostics,
      mediaItems: mediaItemsForTrack(track, items),
      trackIds: [track.id]
    };
  }
  const allMedia = tracks.flatMap((track) => mediaItemsForTrack(track, items));
  if (source.assetId) {
    const mediaItems = allMedia.filter((item) => item.assetId === source.assetId);
    if (mediaItems.length === 0) {
      diagnostics.push(diagnostic({
        assetId: source.assetId,
        kind: "unavailable",
        message: `Caption source asset has no matching timeline media item: ${source.assetId}`,
        severity: "warning",
        sourceId
      }));
    }
    return {
      diagnostics,
      mediaItems,
      trackIds: tracksContainingAnyItem(tracks, mediaItems.map((item) => item.id)).map((track) => track.id)
    };
  }
  return {
    diagnostics,
    mediaItems: allMedia,
    trackIds: tracks.map((track) => track.id)
  };
}
function buildStream({
  captionsItem,
  diagnostics,
  id,
  label,
  mediaItems,
  priority,
  selector: selector2,
  slotId,
  speakerId,
  trackIds
}) {
  const variant = normalizeVariantSelector(selector2.variant ?? captionsItem.sourceScope?.variant ?? null);
  return {
    assetIds: [...new Set(mediaItems.map((item) => item.assetId))],
    diagnostics,
    id,
    label,
    mediaItems,
    priority,
    selector: selector2,
    slotId,
    speakerId,
    trackIds,
    variant
  };
}
function diagnosticsForMediaItems({
  assets,
  mediaItems,
  sourceId,
  trackId
}) {
  if (!assets) return [];
  const diagnostics = [];
  for (const item of mediaItems) {
    const asset = assets[item.assetId];
    if (!asset) {
      diagnostics.push(diagnostic({
        assetId: item.assetId,
        itemId: item.id,
        kind: "missing_asset",
        message: `Caption source asset not found: ${item.assetId}`,
        severity: "warning",
        sourceId,
        trackId
      }));
      continue;
    }
    if (asset.type !== "audio" && asset.type !== "video") {
      diagnostics.push(diagnostic({
        assetId: asset.id,
        itemId: item.id,
        kind: "unavailable",
        message: `Caption source asset is not transcribable: ${asset.id}`,
        severity: "warning",
        sourceId,
        trackId
      }));
      continue;
    }
    const state = asset.transcribingState ?? "idle";
    if (state === "complete") continue;
    if (state === "no_audio") {
      diagnostics.push(diagnostic({
        assetId: asset.id,
        itemId: item.id,
        kind: "no_audio",
        message: `Caption source has no audio: ${asset.id}`,
        severity: "info",
        sourceId,
        state,
        trackId
      }));
      continue;
    }
    if (state === "error") {
      diagnostics.push(diagnostic({
        assetId: asset.id,
        itemId: item.id,
        kind: "error",
        message: `Caption source transcript is in error state: ${asset.id}`,
        severity: "error",
        sourceId,
        state,
        trackId
      }));
      continue;
    }
    diagnostics.push(diagnostic({
      assetId: asset.id,
      itemId: item.id,
      kind: "transcribing",
      message: `Caption source transcript is not ready: ${asset.id}`,
      severity: "info",
      sourceId,
      state,
      trackId
    }));
  }
  return diagnostics;
}
function diagnostic(input) {
  return input;
}
function isMediaItem(item) {
  return item?.type === "audio" || item?.type === "video";
}
function mediaItemsForTrack(track, items) {
  return track.items.map((itemId) => items[itemId]).filter(isMediaItem).sort((a, b) => a.from - b.from);
}
function normalizeVariantSelector(variant) {
  return {
    ...DEFAULT_VARIANT,
    ...variant ?? {},
    variantKind: variant?.variantKind ?? DEFAULT_VARIANT.variantKind
  };
}
function sourceFilters(captionsItem) {
  return {
    includeHiddenTracks: captionsItem.sourceScope?.includeHiddenTracks === true,
    includeMuted: captionsItem.sourceScope?.includeMuted === true
  };
}
function trackIsEligible(track, filters) {
  if (!filters.includeHiddenTracks && track.hidden) return false;
  if (!filters.includeMuted && track.muted) return false;
  return true;
}
function tracksContainingAnyItem(tracks, itemIds) {
  const ids = new Set(itemIds);
  return tracks.filter((track) => track.items.some((itemId) => ids.has(itemId)));
}
function tracksContainingItem(tracks, itemId) {
  return tracks.filter((track) => track.items.includes(itemId));
}
const CAPTION_TIMELINE_MAPPING_VERSION = 1;
const SOURCE_CONTINUITY_EPSILON_MS = 1;
function buildCaptionTimelineSegments(input) {
  const {
    canonicalSourceId,
    fps
  } = input;
  if (!Number.isFinite(fps) || fps <= 0) {
    throw invalidSegmentError({
      canonicalSourceId
    }, "Caption mapping requires a finite, positive fps");
  }
  const seenAssetIds = /* @__PURE__ */ new Set();
  const segments = [];
  const sorted = [...input.occurrences].sort((left, right) => left.item.from - right.item.from || left.item.id.localeCompare(right.item.id) || left.trackId.localeCompare(right.trackId));
  for (const occurrence of sorted) {
    const {
      item,
      trackId
    } = occurrence;
    const playbackRate = item.playbackRate ?? 1;
    const startFromSeconds = item.type === "video" ? item.videoStartFromInSeconds : item.audioStartFromInSeconds;
    const {
      endMs: sourceEndMs,
      startMs: sourceStartMs
    } = getSourceTimeRangeMs(startFromSeconds, item.durationInFrames, playbackRate, fps);
    if (item.durationInFrames <= 0 || !Number.isFinite(item.from) || !Number.isFinite(sourceStartMs) || !Number.isFinite(sourceEndMs) || sourceEndMs <= sourceStartMs || !Number.isFinite(playbackRate) || playbackRate <= 0) {
      throw invalidSegmentError({
        canonicalSourceId,
        endFrame: item.from + item.durationInFrames,
        endMs: sourceEndMs,
        occurrenceId: item.id,
        startFrame: item.from,
        startMs: sourceStartMs
      }, "Caption timeline occurrence has an invalid source or timeline range");
    }
    const previous = segments[segments.length - 1];
    const timelineContinuous = previous?.timelineEndFrame === item.from;
    const sourceContinuous = previous?.assetId === item.assetId && Math.abs(sourceStartMs - previous.sourceEndMs) <= SOURCE_CONTINUITY_EPSILON_MS;
    const boundaryBefore = previous ? {
      assetChange: previous.assetId !== item.assetId,
      playbackRateChange: previous.playbackRate !== playbackRate,
      repeatedAssetOccurrence: seenAssetIds.has(item.assetId),
      sourceDiscontinuity: !sourceContinuous,
      timelineGap: !timelineContinuous,
      trackChange: previous.trackId !== trackId
    } : null;
    const hashInput = {
      assetId: item.assetId,
      boundaryBefore,
      canonicalSourceId,
      occurrenceId: item.id,
      playbackRate,
      sourceEndMs,
      sourceStartMs,
      timelineEndFrame: item.from + item.durationInFrames,
      timelineStartFrame: item.from,
      trackId
    };
    segments.push({
      ...hashInput,
      mappingHash: captionPlanStableHash(hashInput)
    });
    seenAssetIds.add(item.assetId);
  }
  return {
    hash: captionPlanStableHash({
      canonicalSourceId,
      segments: segments.map((segment) => segment.mappingHash),
      version: CAPTION_TIMELINE_MAPPING_VERSION
    }),
    segments,
    sourceDiscontinuityCount: segments.filter((segment) => segment.boundaryBefore?.sourceDiscontinuity).length,
    version: CAPTION_TIMELINE_MAPPING_VERSION
  };
}
function captionSourceTimeMsToTimelineFrame(sourceTimeMs, segment, fps) {
  return segment.timelineStartFrame + (sourceTimeMs - segment.sourceStartMs) / 1e3 / segment.playbackRate * fps;
}
function invalidSegmentError(context, message) {
  return new CaptionPlanningError({
    code: "invalid_timeline_segment",
    context,
    message,
    stage: "timeline_mapping"
  });
}
const SOURCE_INTERSECTION_EPSILON_MS = 0.5;
const SOFT_FORWARD_SOURCE_CUT_MAX_MS = 500;
function projectCaptionSourceTokens(input) {
  const runs = buildMappingRuns(input.segments);
  const runTokens = intersectingTokensByRun(input.tokens, runs);
  const intersectingRunCounts = /* @__PURE__ */ new Map();
  for (const tokens of runTokens.values()) {
    for (const token of new Set(tokens)) {
      intersectingRunCounts.set(token, (intersectingRunCounts.get(token) ?? 0) + 1);
    }
  }
  const mapped = [];
  for (const run of runs) {
    const firstSegment = run.segments[0];
    const lastSegment = run.segments[run.segments.length - 1];
    if (!firstSegment || !lastSegment) continue;
    const runStartMs = firstSegment.sourceStartMs;
    const runEndMs = lastSegment.sourceEndMs;
    let firstTokenInRun = true;
    const occurrenceIds = run.segments.map((segment) => segment.occurrenceId);
    const mappingRunId = captionMappingRunId(run, input.fps);
    for (const token of runTokens.get(run) ?? []) {
      const intersectingRunCount = intersectingRunCounts.get(token) ?? 0;
      if (intersectingRunCount <= 1 && !isWordInSourceWindow({
        endMs: token.sourceEndMs,
        startMs: token.sourceStartMs
      }, runStartMs, runEndMs)) {
        continue;
      }
      const sourceStartMs = Math.max(token.sourceStartMs, runStartMs);
      const sourceEndMs = Math.min(token.sourceEndMs, runEndMs);
      if (sourceEndMs - sourceStartMs <= SOURCE_INTERSECTION_EPSILON_MS) {
        continue;
      }
      const startSegment = findSegmentForSourceTime(run.segments, sourceStartMs, "start");
      const endSegment = findSegmentForSourceTime(run.segments, sourceEndMs, "end");
      if (!startSegment || !endSegment) continue;
      const timelineStartFrame = captionSourceTimeMsToTimelineFrame(sourceStartMs, startSegment, input.fps);
      const timelineEndFrame = captionSourceTimeMsToTimelineFrame(sourceEndMs, endSegment, input.fps);
      if (timelineEndFrame <= timelineStartFrame) continue;
      const text = projectTokenTextForSourceIntersection(token, intersectingRunCount, sourceStartMs, sourceEndMs);
      if (text.length === 0) continue;
      mapped.push({
        ...token,
        canonicalSourceId: input.canonicalSourceId,
        fragmentId: captionPlanStableHash({
          canonicalSourceId: input.canonicalSourceId,
          mappingRunId,
          semanticTokenId: token.semanticTokenId,
          sourceEndMs,
          sourceStartMs,
          timelineEndFrame,
          timelineStartFrame
        }),
        hardBoundaryBefore: firstTokenInRun && run.hardBoundaryBefore,
        mappingRunId,
        occurrenceId: startSegment.occurrenceId,
        occurrenceIds,
        sourceEndMs,
        sourceStartMs,
        sourceTimelineEndMs: (lastSegment.timelineEndFrame - input.captionsFrom) / input.fps * 1e3,
        sourceTimelineStartMs: (firstSegment.timelineStartFrame - input.captionsFrom) / input.fps * 1e3,
        timelineEndFrame,
        timelineStartFrame,
        trackId: startSegment.trackId,
        text
      });
      firstTokenInRun = false;
    }
  }
  return mapped.sort((left, right) => left.timelineStartFrame - right.timelineStartFrame || left.timelineEndFrame - right.timelineEndFrame || left.fragmentId.localeCompare(right.fragmentId));
}
function captionMappingRunId(run, fps) {
  const first = run.segments[0];
  if (!first) return captionPlanStableHash([]);
  return captionPlanStableHash({
    assetId: first.assetId,
    canonicalSourceId: first.canonicalSourceId,
    playbackRate: first.playbackRate,
    timelineOriginFrame: first.timelineStartFrame - first.sourceStartMs / 1e3 / first.playbackRate * fps,
    trackId: first.trackId
  });
}
function projectTokenTextForSourceIntersection(token, intersectionCount, sourceStartMs, sourceEndMs) {
  if (intersectionCount <= 1) return token.text;
  const graphemes = Array.from(token.text);
  const durationMs = token.sourceEndMs - token.sourceStartMs;
  if (durationMs <= 0 || graphemes.length === 0) return "";
  const startIndex = Math.max(0, Math.floor(graphemes.length * (sourceStartMs - token.sourceStartMs) / durationMs));
  const endIndex = Math.min(graphemes.length, Math.ceil(graphemes.length * (sourceEndMs - token.sourceStartMs) / durationMs));
  return graphemes.slice(startIndex, endIndex).join("");
}
function intersectingTokensByRun(tokens, runs) {
  const byAsset = /* @__PURE__ */ new Map();
  tokens.forEach((token, index) => {
    const entries = byAsset.get(token.assetId) ?? [];
    entries.push({
      index,
      token,
      maxEndMs: token.sourceEndMs
    });
    byAsset.set(token.assetId, entries);
  });
  for (const entries of byAsset.values()) {
    entries.sort((left, right) => left.token.sourceStartMs - right.token.sourceStartMs);
    let maxEndMs = -Infinity;
    for (const entry of entries) {
      maxEndMs = Math.max(maxEndMs, entry.token.sourceEndMs);
      entry.maxEndMs = maxEndMs;
    }
  }
  const result = /* @__PURE__ */ new Map();
  for (const run of runs) {
    const first = run.segments[0];
    const last = run.segments.at(-1);
    if (!first || !last) continue;
    const entries = byAsset.get(first.assetId) ?? [];
    let low = 0;
    let high = entries.length;
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      if (entries[middle].maxEndMs <= first.sourceStartMs) low = middle + 1;
      else high = middle;
    }
    const matches = [];
    for (let index = low; index < entries.length; index += 1) {
      const entry = entries[index];
      if (entry.token.sourceStartMs >= last.sourceEndMs) break;
      if (Math.min(entry.token.sourceEndMs, last.sourceEndMs) - Math.max(entry.token.sourceStartMs, first.sourceStartMs) > SOURCE_INTERSECTION_EPSILON_MS) matches.push(entry);
    }
    matches.sort((left, right) => left.index - right.index);
    result.set(run, matches.map(({
      token
    }) => token));
  }
  return result;
}
function buildMappingRuns(segments) {
  const runs = [];
  for (const [index, segment] of segments.entries()) {
    const previousSegment = segments[index - 1];
    const boundary = segment.boundaryBefore;
    const startsRun = runs.length === 0 || boundary == null || boundary.assetChange || boundary.playbackRateChange || boundary.sourceDiscontinuity || boundary.timelineGap || boundary.trackChange;
    if (startsRun) {
      runs.push({
        boundaryBefore: boundary,
        hardBoundaryBefore: isHardPresentationBoundary(previousSegment, segment),
        segments: [segment]
      });
    } else {
      runs[runs.length - 1].segments.push(segment);
    }
  }
  return runs;
}
function isHardPresentationBoundary(previous, current) {
  const boundary = current.boundaryBefore;
  if (!previous || !boundary) return false;
  if (boundary.assetChange || boundary.playbackRateChange || boundary.timelineGap || boundary.trackChange) {
    return true;
  }
  if (!boundary.sourceDiscontinuity) return false;
  const sourceGapMs = current.sourceStartMs - previous.sourceEndMs;
  return sourceGapMs < 0 || sourceGapMs > SOFT_FORWARD_SOURCE_CUT_MAX_MS;
}
function findSegmentForSourceTime(segments, sourceTimeMs, edge) {
  let low = 0;
  let high = segments.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    const segment2 = segments[middle];
    const includesEnd = edge === "end" && middle === segments.length - 1;
    if (segment2.sourceEndMs < sourceTimeMs || segment2.sourceEndMs === sourceTimeMs && !includesEnd) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  const segment = segments[low];
  return segment && sourceTimeMs >= segment.sourceStartMs ? segment : void 0;
}
function projectCaptionTimedTokensForMediaItems(input) {
  const normalized = normalizeCaptionSourceTokens(input.transcriptions);
  const mapping = buildCaptionTimelineSegments({
    canonicalSourceId: input.canonicalSourceId,
    fps: input.fps,
    occurrences: input.occurrences
  });
  return projectCaptionSourceTokens({
    canonicalSourceId: input.canonicalSourceId,
    captionsFrom: input.captionsFrom,
    fps: input.fps,
    segments: mapping.segments,
    tokens: normalized.tokens
  });
}
function transcriptionMatchesVariant(word, variant) {
  const variantKind = word.variantKind ?? TRANSCRIPT_VARIANT_KIND_ORIGINAL;
  const requestedKind = variant.variantKind ?? TRANSCRIPT_VARIANT_KIND_ORIGINAL;
  if (variantKind !== requestedKind) return false;
  if (variant.languageCode && word.languageCode && word.languageCode !== variant.languageCode) {
    return false;
  }
  if (variant.languageCode && requestedKind === TRANSCRIPT_VARIANT_KIND_TRANSLATION && !word.languageCode) {
    return false;
  }
  if (variant.variantGroupId && word.variantGroupId && word.variantGroupId !== variant.variantGroupId) {
    return false;
  }
  return !(variant.variantGroupId && requestedKind === TRANSCRIPT_VARIANT_KIND_TRANSLATION && !word.variantGroupId);
}
class CaptionFrameSplitUnavailableError extends Error {
  constructor() {
    super("Caption split requires at least one word on each side");
    this.name = "CaptionFrameSplitUnavailableError";
  }
}
function isVisibleWord(word) {
  return !word.hidden && !!word.text.trim() && !isCaptionPunctuationOnly(word.text);
}
function prepareCaptionFrameSplitWords(words, range) {
  const visibleCount = words.filter(isVisibleWord).length;
  let visibleIndex = 0;
  return words.flatMap((word) => {
    const estimatedStart = range.start + (range.end - range.start) * visibleIndex / Math.max(1, visibleCount);
    if (isVisibleWord(word)) visibleIndex++;
    const estimatedEnd = range.start + (range.end - range.start) * visibleIndex / Math.max(1, visibleCount);
    const start = Number.isFinite(word.start) ? word.start : estimatedStart;
    const end = Number.isFinite(word.end) ? Math.max(start, word.end) : Math.max(start, estimatedEnd);
    const fragments = word.hidden ? [word.text] : tokenizeEditedCaptionText(word.text);
    if (fragments.length < 2) return [{
      ...word,
      start,
      end
    }];
    const text = restoreCaptionPaginationText(word.text, fragments);
    const weights = text.map(getDisplaySegmentDurationWeight);
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    let elapsed = 0;
    return text.map((fragment, index) => {
      const fragmentStart = start + (end - start) * elapsed / total;
      elapsed += weights[index];
      return {
        ...word,
        ...word.id ? {
          id: `${word.id}:cut-word-${index}`
        } : {},
        sourceTokenIds: word.sourceTokenIds?.length ? word.sourceTokenIds : word.id ? [word.id] : void 0,
        start: fragmentStart,
        end: index === text.length - 1 ? end : start + (end - start) * elapsed / total,
        text: fragment,
        ..."rawText" in word ? {
          rawText: fragment
        } : {}
      };
    });
  });
}
function getCaptionFrameSplitIndex(words, cutTime, range) {
  const {
    start,
    end
  } = range;
  if (!Number.isFinite(cutTime) || cutTime <= start || cutTime >= end) return null;
  const visibleIndices = words.flatMap((word, index) => isVisibleWord(word) ? [index] : []);
  if (visibleIndices.length < 2) return null;
  const boundary = visibleIndices.findIndex((wordIndex, index) => {
    const word = words[wordIndex];
    const fallback = start + (end - start) * (index + 0.5) / visibleIndices.length;
    if (!Number.isFinite(word.start)) return !(fallback < cutTime);
    const center = Number.isFinite(word.end) ? (word.start + word.end) / 2 : word.start;
    return !(center < cutTime);
  });
  return visibleIndices[boundary < 0 ? visibleIndices.length - 1 : Math.max(1, boundary)];
}
function fitCaptionFrameSplitWords(words, range, options = {}) {
  return words.map((word, index) => {
    if (options.preserveOverlap && word.start < range.end && word.end > range.start) return word;
    const start = Math.max(range.start, Math.min(range.end, word.start));
    const end = Math.max(start, Math.min(range.end, word.end));
    if (end > start) return {
      ...word,
      start,
      end
    };
    return {
      ...word,
      start: range.start + (range.end - range.start) * index / words.length,
      end: range.start + (range.end - range.start) * (index + 1) / words.length
    };
  });
}
function splitCaptionItemAtFrame(item, frame, rightId, options = {}) {
  const offset = frame - item.from;
  if (!Number.isInteger(frame) || offset <= 0 || offset >= item.durationInFrames || rightId === item.id) throw new Error("Caption split requires an interior frame and a new item identity");
  const authoredFields = [.../* @__PURE__ */ new Set([...item.data.authoredFields, "segmentation", "timing"])];
  const lineSplits = item.data.lines.map((line, lineIndex) => {
    if (options.wordTiming === "preserve") {
      return [false, true].map((right) => {
        if (!line.tokens?.length) return line;
        const tokens = line.tokens.filter((token) => token.from == null || (right ? token.from + (token.durationInFrames ?? 0) > offset : token.from < offset)).map((token) => right && token.from != null ? {
          ...token,
          from: token.from - offset
        } : token);
        return {
          ...line,
          text: buildLineText(tokens, detectWordLanguages(tokens)),
          tokens
        };
      });
    }
    if (!line.text.trim() && !line.tokens?.some((token) => !token.hidden && token.text.trim())) return [line, line];
    const words = prepareCaptionFrameSplitWords((line.tokens?.length ? line.tokens : [{
      id: `${item.id}:line-${lineIndex}`,
      text: line.text
    }]).map((token) => ({
      ...token,
      start: token.from ?? void 0,
      end: token.from != null && token.durationInFrames != null ? token.from + token.durationInFrames : void 0
    })), {
      start: 0,
      end: item.durationInFrames
    });
    const splitIndex = getCaptionFrameSplitIndex(words, offset, {
      start: 0,
      end: item.durationInFrames
    });
    if (splitIndex === null) throw new CaptionFrameSplitUnavailableError();
    return [false, true].map((right) => {
      const start = right ? offset : 0;
      const end = right ? item.durationInFrames : offset;
      const tokens = fitCaptionFrameSplitWords(right ? words.slice(splitIndex) : words.slice(0, splitIndex), {
        start,
        end
      }).map(({
        start: wordStart,
        end: wordEnd,
        ...token
      }) => ({
        ...token,
        from: wordStart - start,
        durationInFrames: wordEnd - wordStart
      }));
      return {
        ...line,
        text: buildLineText(tokens, detectWordLanguages(tokens)),
        tokens
      };
    });
  });
  if (options.wordTiming !== "preserve" && !lineSplits.some(([left, right]) => left?.text.trim() && right?.text.trim())) throw new CaptionFrameSplitUnavailableError();
  const lines = (right) => lineSplits.map((parts) => parts[right ? 1 : 0]);
  const splitData = (right) => {
    const nextLines = lines(right);
    const spans = item.data.appearanceOverride.tokenStyleSpans;
    const reanchored = spans ? reanchorCaptionStyleSpansToLines(spans, nextLines).filter((span) => isCaptionInlineStyleSpanResolved(captionTokenStyleSpanToInlineStyleSpan(span), nextLines)) : void 0;
    return {
      ...item.data,
      appearanceOverride: {
        ...item.data.appearanceOverride,
        ...reanchored ? {
          tokenStyleSpans: [...reanchored]
        } : {}
      },
      authoredFields,
      lines: nextLines
    };
  };
  return [{
    ...item,
    data: splitData(false),
    durationInFrames: offset
  }, {
    ...item,
    data: splitData(true),
    durationInFrames: item.durationInFrames - offset,
    from: frame,
    id: rightId
  }];
}
const hasText = (lines) => lines?.some((line) => line.text?.trim() || line.tokens?.some((token) => token.text?.trim()));
const ownerId = (track) => {
  try {
    return JSON.parse(track.key)[0];
  } catch {
    return track.key;
  }
};
const newestFirst = (a, b) => {
  const revision = (row) => {
    const fields = row;
    const value = fields.updatedAt ?? fields.createdAt ?? 0;
    if (value instanceof Date) return value.getTime() || 0;
    return typeof value === "number" ? value : Date.parse(value) || 0;
  };
  return revision(b) - revision(a) || a.id.localeCompare(b.id);
};
function applyLegacyCaptionWordEdits(tracks, snapshot, options, index = createLegacyCaptionRecoveryIndex(snapshot)) {
  if (!snapshot.wordOverrides.length) return;
  const tracksByOwner = /* @__PURE__ */ new Map();
  const tracksByCardKey = /* @__PURE__ */ new Map();
  const cardKeysByTrack = /* @__PURE__ */ new Map();
  const trackOrder2 = /* @__PURE__ */ new Map();
  const indexCardOwners = (track) => {
    for (const key of cardKeysByTrack.get(track) ?? []) tracksByCardKey.get(key)?.delete(track);
    const keys = new Set(track.cards.map((card) => card.key));
    cardKeysByTrack.set(track, keys);
    for (const key of keys) {
      let owned = tracksByCardKey.get(key);
      if (!owned) tracksByCardKey.set(key, owned = /* @__PURE__ */ new Set());
      owned.add(track);
    }
  };
  const register = (track) => {
    trackOrder2.set(track, trackOrder2.size);
    const id = ownerId(track);
    let owned = tracksByOwner.get(id);
    if (!owned) tracksByOwner.set(id, owned = /* @__PURE__ */ new Set());
    owned.add(track);
    indexCardOwners(track);
  };
  tracks.forEach(register);
  const cardIndexes = /* @__PURE__ */ new Map();
  const edits = [...snapshot.wordOverrides].sort(newestFirst);
  const seen = /* @__PURE__ */ new Set();
  for (const word of edits) {
    const owner = index.liveItemsById.get(word.captionsItemId);
    if (!owner) continue;
    const dedupe = JSON.stringify([word.captionsItemId, word.sourceItemId, word.transcriptionSubAssetId ?? word.occurrenceKey]);
    if (seen.has(dedupe)) {
      options.onWarning?.({
        code: "conflicting-word-edit",
        legacyId: word.id
      });
      continue;
    }
    seen.add(dedupe);
    const tokenId = word.transcriptionSubAssetId;
    let found = false;
    const candidates = /* @__PURE__ */ new Set([...tracksByOwner.get(owner.parentCaptionItemId ?? owner.id) ?? [], ...tracksByCardKey.get(owner.id) ?? []]);
    for (const track of [...candidates].sort((a, b) => trackOrder2.get(a) - trackOrder2.get(b))) {
      if (track.captionConfig.source?.variant?.variantKind === "translation") continue;
      let cardIndex = cardIndexes.get(track);
      if (!cardIndex) cardIndexes.set(track, cardIndex = indexTrackWords(track));
      const matchingCards = tokenId ? [...cardIndex.get(JSON.stringify([word.sourceItemId, tokenId])) ?? []] : [];
      for (const card of matchingCards) {
        const anchors = card.data.binding?.anchors ?? card.data.referenceAnchors ?? [];
        if (!anchors.some((anchor) => (anchor.media?.id ?? anchor.itemId) === word.sourceItemId)) continue;
        const matches = card.data.lines.flatMap((line) => (line.tokens ?? []).filter((token) => tokenId && (token.id === tokenId || token.sourceTokenIds?.includes(tokenId))));
        if (!matches.length) continue;
        found = true;
        for (const line of card.data.lines) {
          if (!line.tokens) continue;
          line.tokens = line.tokens.map((token) => matches.includes(token) ? {
            ...token,
            ...word.displayText != null ? {
              text: word.displayText
            } : {},
            ...word.hidden ? {
              hidden: true
            } : {}
          } : token);
          line.text = buildLineText(line.tokens.filter((token) => !token.hidden), detectWordLanguages(line.tokens));
        }
        card.data.authoredFields = [.../* @__PURE__ */ new Set([...card.data.authoredFields, "text", ...word.forcePageBreak || word.keepWithPrevious ? ["segmentation"] : []])];
        if (word.hidden && tokenId && track.captionConfig.source && card.data.binding) track.captionConfig.suppressedBindings.push({
          anchors: [{
            itemId: word.sourceItemId,
            sourceTokenIds: [tokenId]
          }],
          sourceKey: card.data.binding.sourceKey
        });
        if (word.forcePageBreak && !word.keepWithPrevious && matches[0].from != null && matches[0].from > 0 && matches[0].from < card.durationInFrames) {
          const parts = splitCaptionItemAtFrame({
            ...card,
            id: card.key,
            trackId: track.key
          }, card.from + matches[0].from, `${card.key}:break:${word.id}`, {
            wordTiming: "preserve"
          });
          cardIndexes.delete(track);
          const at = track.cards.indexOf(card);
          track.cards.splice(at, 1, ...parts.map(({
            id,
            trackId: _track,
            ...part
          }) => ({
            ...part,
            key: id
          })));
          indexCardOwners(track);
        }
        if (word.keepWithPrevious) {
          const at = track.cards.indexOf(card);
          const previous = track.cards[at - 1];
          if (previous && JSON.stringify(previous.data.appearanceOverride) === JSON.stringify(card.data.appearanceOverride) && previous.data.binding?.anchors.some((anchor) => (anchor.media?.id ?? anchor.itemId) === word.sourceItemId)) {
            const offset = card.from - previous.from;
            previous.data.lines.push(...card.data.lines.map((line) => ({
              ...line,
              tokens: line.tokens?.map((token) => ({
                ...token,
                ...token.from != null ? {
                  from: token.from + offset
                } : {}
              }))
            })));
            previous.durationInFrames = Math.max(previous.durationInFrames, offset + card.durationInFrames);
            previous.data.authoredFields = [.../* @__PURE__ */ new Set([...previous.data.authoredFields, "segmentation", "text"])];
            if (previous.data.binding && card.data.binding) previous.data.binding.anchors.push(...card.data.binding.anchors);
            track.cards.splice(at, 1);
            cardIndexes.delete(track);
            indexCardOwners(track);
          } else options.onWarning?.({
            code: "unresolved-word-boundary",
            legacyId: word.id
          });
        }
      }
    }
    if (!found) {
      options.onWarning?.({
        code: "unresolved-word-edit",
        legacyId: word.id
      });
      if (word.displayText != null && word.displayText.trim()) {
        const savedWord = tokenId ? index.wordsById.get(tokenId) : void 0;
        const occurrence = index.mediaById.get(word.sourceItemId);
        const media = occurrence?.assetId === savedWord?.parentAssetId ? occurrence : void 0;
        const from = media && savedWord ? Math.max(0, Math.round(media.start + (savedWord.start - media.sourceStart) / media.rate)) : owner.from;
        const durationInFrames = media && savedWord ? Math.max(1, Math.round((savedWord.end - savedWord.start) / media.rate)) : owner.durationInFrames;
        const previousTrackCount = tracks.length;
        recoverAuthoredCaptionRow(tracks, {
          ...owner,
          cuePlan: null,
          durationInFrames,
          from,
          id: `word:${word.id}`,
          lines: [{
            text: word.displayText
          }],
          parentCaptionItemId: owner.parentCaptionItemId ?? owner.id,
          preset: word.hidden ? "none" : owner.preset,
          sourceAnchors: null
        }, snapshot, options);
        for (let at = previousTrackCount; at < tracks.length; at++) register(tracks[at]);
      }
    }
  }
}
function createLegacyCaptionRecoveryIndex(snapshot) {
  const dependencies = snapshot.dependencies;
  const words = dependencies?.sourceInputs?.words ?? dependencies?.words ?? [];
  const live = snapshot.captionItems.filter((item) => item.deletedAt == null);
  let wordsByAsset;
  return {
    cueChunksByProgram: groupBy$2(snapshot.cueChunks, (row) => row.programId),
    itemOrder: new Map(snapshot.captionItems.map((item, at) => [item.id, at])),
    itemsById: new Map(snapshot.captionItems.map((item) => [item.id, item])),
    itemsByParent: groupBy$2(live, (item) => item.parentCaptionItemId ?? ""),
    legacyOverrides: live.filter((item) => item.captionRole !== "override" && item.captionRole !== "program" && item.editMode !== "auto" && item.sourceAnchors?.length),
    liveItemsById: new Map(live.map((item) => [item.id, item])),
    mediaByAsset: groupBy$2(snapshot.media, (media) => media.assetId),
    mediaById: new Map(snapshot.media.map((media) => [media.id, media])),
    mediaByTrack: groupBy$2(snapshot.media, (media) => media.trackId),
    pageStylesByOwner: new Map(snapshot.captionItems.filter((item) => item.pageStyleOverrides != null).map((item) => [item.id, new Map(Object.entries(item.pageStyleOverrides ?? {}).map(([key, value], order) => [key, {
      order,
      value
    }]))])),
    translationChunksByProgram: groupBy$2(snapshot.translationChunks, (row) => row.programId),
    get wordsByAsset() {
      return wordsByAsset ??= groupBy$2(words, (word) => word.parentAssetId);
    },
    wordsById: new Map(snapshot.wordOverrides.length ? words.map((word) => [word.id, word]) : [])
  };
}
function recoverAuthoredCaptionRow(tracks, item, snapshot, options, detachedPages) {
  const saved = detachedPages ?? (Array.isArray(item.cuePlan) ? item.cuePlan : []);
  const pages = saved.filter(validCue);
  if (!pages.length && hasText(item.lines)) pages.push({
    durationInFrames: item.durationInFrames,
    endFrame: item.from + item.durationInFrames,
    from: item.from,
    key: item.id,
    lines: item.lines,
    segmentationHash: item.id,
    sourceAnchors: item.sourceAnchors ?? [],
    sourceHash: item.id
  });
  if (!pages.length) {
    options.onWarning?.({
      code: "unresolved-authored-reference",
      legacyId: item.id
    });
    return;
  }
  const effective = buildLegacyCaptionCardSourceItem(item);
  const canonical = canonicalizeCaptionProgramStyle(effective, snapshot.timeline);
  const key = JSON.stringify([item.parentCaptionItemId ?? item.id, "recovered", detachedPages ? "saved-pages" : item.id]);
  const existing = detachedPages ? tracks.find((track2) => track2.key === key) : void 0;
  const track = existing ?? {
    captionConfig: {
      appearance: {},
      source: null,
      suppressedBindings: []
    },
    cards: [],
    hidden: false,
    key,
    locked: !detachedPages && item.editMode === "locked",
    name: null
  };
  for (const page of pages) {
    track.cards.push({
      data: {
        appearanceMode: "snapshot",
        appearanceOverride: {
          ...canonical,
          ...resolveCaptionLayoutOverrideGeometry(effective),
          ...effective.code ? {
            code: effective.code,
            codeOwnerId: item.id,
            motionGraphicProperties: effective.motionGraphicProperties,
            motionGraphicPropertyOverrides: effective.motionGraphicPropertyOverrides
          } : {}
        },
        authoredFields: ["text", "timing", "segmentation"],
        binding: null,
        hidden: item.preset === "none",
        lines: structuredClone(page.lines),
        locked: item.editMode === "locked",
        referenceAnchors: page.sourceAnchors,
        translations: item.translations ?? null
      },
      durationInFrames: page.durationInFrames,
      from: page.from,
      key: JSON.stringify([item.id, page.key, page.from])
    });
  }
  if (!existing) tracks.push(track);
  options.onWarning?.({
    code: "detached-authored-content",
    legacyId: item.id
  });
}
function recoverLegacyCaptionInputs(snapshot, program, options, index = createLegacyCaptionRecoveryIndex(snapshot)) {
  const warn = (code, legacyId = program.id) => options.onWarning?.({
    code,
    legacyId
  });
  const all = [...index.cueChunksByProgram.get(program.id) ?? []].sort(newestFirst);
  const active = all.filter((row) => captionCueChunkMatchesProgram(row, program));
  const activeSet = new Set(active);
  const expected = getCaptionProgramExpectedChunkCount(program);
  const incomplete = expected == null || active.length !== expected || new Set(active.map((row) => row.chunkKey)).size !== active.length;
  if (incomplete) warn("incomplete-cue-cache");
  const cueChunks = [];
  const knownTokens = /* @__PURE__ */ new Set();
  const knownPages = /* @__PURE__ */ new Set();
  const add2 = (input, recovering = false) => {
    const accepted = [];
    for (const original of input) {
      if (!validCue(original)) {
        warn("invalid-saved-page");
        continue;
      }
      const keys = cueTokenKeys(original);
      const pageKey = JSON.stringify([original.from, original.durationInFrames, original.lines.map((line) => [line.sourceId, line.text])]);
      if (knownPages.has(pageKey) || recovering && keys.length && keys.every((key) => knownTokens.has(key))) continue;
      let cue = original;
      if (recovering && keys.some((key) => knownTokens.has(key))) {
        const occurrence = original.sourceAnchors.map((anchor) => anchor.media?.id ?? anchor.itemId ?? "").sort().join("|");
        const lines = original.lines.flatMap((line) => {
          const tokens = line.tokens?.filter((token) => !(token.sourceTokenIds?.length ? token.sourceTokenIds : token.id ? [token.id] : []).some((id) => knownTokens.has(JSON.stringify([occurrence, line.sourceId, line.variant ?? null, id]))));
          return tokens?.length ? [{
            ...line,
            text: buildLineText(tokens, detectWordLanguages(tokens)),
            tokens
          }] : [];
        });
        if (!lines.length) continue;
        cue = {
          ...original,
          lines
        };
      }
      knownPages.add(pageKey);
      cueTokenKeys(cue).forEach((key) => knownTokens.add(key));
      accepted.push(cue);
    }
    if (accepted.length) cueChunks.push({
      cues: accepted,
      version: 2
    });
    return accepted.length;
  };
  const chunkKeys = /* @__PURE__ */ new Set();
  for (const row of [...active, ...incomplete ? all.filter((candidate) => !activeSet.has(candidate)) : []]) {
    if (chunkKeys.has(row.chunkKey)) {
      warn("duplicate-cue-chunk", row.id);
      continue;
    }
    try {
      const count = add2(decodeSavedChunk(row.cues, decodeCaptionCueChunk, () => warn("partially-recovered-cue-chunk", row.id)).cues, !activeSet.has(row));
      chunkKeys.add(row.chunkKey);
      if (count && !activeSet.has(row)) warn("recovered-stale-pages", row.id);
    } catch {
      warn("unreadable-cue-chunk", row.id);
    }
  }
  if (Array.isArray(program.cuePlan)) add2(program.cuePlan, true);
  if (hasText(program.lines)) {
    add2([{
      durationInFrames: program.durationInFrames,
      endFrame: program.from + program.durationInFrames,
      from: program.from,
      key: `saved:${program.id}`,
      lines: program.lines,
      segmentationHash: program.id,
      sourceAnchors: program.sourceAnchors ?? [],
      sourceHash: program.id
    }], true);
  }
  if (incomplete || !cueChunks.length) {
    const count = add2(savedWordCues(snapshot, program, index), true);
    if (count) warn("reconstructed-pages");
    if (!cueChunks.length) warn("missing-saved-content");
  }
  const activeOverrides = [...(index.itemsByParent.get(program.id) ?? []).filter((item) => item.captionRole === "override"), ...index.legacyOverrides].sort(newestFirst);
  const overrideKeys = /* @__PURE__ */ new Set();
  const overrides = captionCueOverridesFromItems(activeOverrides, /* @__PURE__ */ new Set([program.id])).filter((row) => row.programId === program.id).flatMap((row) => {
    const scope = row.anchorScope;
    const anchored = !!scope.sourceTokenIds?.length || scope.sourceStartMs != null && scope.sourceEndMs != null;
    const replacesContent = row.mask.text || row.mask.segmentation || row.mask.visibility;
    const key = JSON.stringify([scope.sourceKey, scope.presentationSourceId, scope.sourceItemId, [...scope.sourceTokenIds ?? []].sort(), scope.sourceStartMs, scope.sourceEndMs, Object.entries(row.mask).filter(([, value]) => value).map(([name]) => name).sort(), anchored && replacesContent ? null : row.id]);
    if (overrideKeys.has(key)) {
      warn("conflicting-authored-edit", row.id);
      return [];
    }
    overrideKeys.add(key);
    if (row.conflictState) warn("conflicting-authored-edit", row.id);
    return [{
      ...row,
      conflictState: null
    }];
  });
  const translationKeys = /* @__PURE__ */ new Set();
  const generationHash = getCaptionProgramGenerationHash(program);
  const translations = [...index.translationChunksByProgram.get(program.id) ?? []].sort((a, b) => Number(b.generationHash === generationHash) - Number(a.generationHash === generationHash) || newestFirst(a, b)).flatMap((row) => {
    const key = JSON.stringify([row.chunkKey, row.languageCode]);
    if (translationKeys.has(key)) {
      warn("duplicate-translation-chunk", row.id);
      return [];
    }
    try {
      const payload = decodeSavedChunk(row.cues, decodeCaptionCueTranslationChunk, () => warn("partially-recovered-translation", row.id));
      translationKeys.add(key);
      if (row.status !== "complete") warn("incomplete-saved-translation", row.id);
      return [{
        languageCode: row.languageCode,
        payload,
        sourceHash: row.sourceHash,
        status: "complete"
      }];
    } catch {
      warn("unreadable-translation-chunk", row.id);
      return [];
    }
  });
  return {
    cueChunks,
    overrides,
    translations
  };
}
function sanitizeLegacyCaptionTracks(tracks, options) {
  const sanitize = (value, legacyId) => {
    if (captionTrackAppearanceSchema.safeParse(value).success) return value;
    const recovered = {
      ...value
    };
    if (value.captionStyle) recovered.captionStyle = recoverCaptionStyleSheet(value.captionStyle);
    if (value.presentationOverride) recovered.presentationOverride = recoverCaptionPresentation(value.presentationOverride);
    if (value.paginationOverride) recovered.paginationOverride = recoverCaptionPagination(value.paginationOverride);
    if (value.tokenStyleSpans) recovered.tokenStyleSpans = value.tokenStyleSpans.flatMap((span) => {
      const style = Object.fromEntries(Object.entries(span.style ?? {}).filter(([key, entry]) => captionStaticCssPropertiesSchema.safeParse({
        [key]: entry
      }).success));
      const activeStyle = span.activeStyle && Object.fromEntries(Object.entries(span.activeStyle).filter(([key, entry]) => captionCssPropertiesSchema.safeParse({
        [key]: entry
      }).success));
      const result2 = captionTokenStyleSpanSchema.safeParse({
        ...span,
        style,
        ...activeStyle ? {
          activeStyle
        } : {}
      });
      if (result2.success) return [result2.data];
      options.onWarning?.({
        code: "invalid-word-style",
        legacyId
      });
      return [];
    });
    const result = {};
    for (const [key, entry] of Object.entries(recovered)) {
      if (entry === void 0) continue;
      const parsed = captionTrackAppearanceSchema.safeParse({
        [key]: entry
      });
      if (parsed.success) Object.assign(result, parsed.data);
      else options.onWarning?.({
        code: "invalid-appearance-property",
        detail: key,
        legacyId
      });
    }
    return result;
  };
  for (const track of tracks) {
    const source = track.captionConfig.source;
    if (source && ([source.itemId, source.assetId, source.trackId, source.speakerId].some((value) => value != null && (typeof value !== "string" || !value || value.length > 1e3)) || [source.includeHiddenTracks, source.includeMuted].some((value) => value != null && typeof value !== "boolean"))) {
      track.captionConfig.source = null;
      track.captionConfig.suppressedBindings = [];
      options.onWarning?.({
        code: "detached-unsafe-source",
        legacyId: track.key
      });
    }
    track.captionConfig.appearance = sanitize(track.captionConfig.appearance, track.key);
    for (const card of track.cards) {
      card.data.appearanceOverride = sanitize(card.data.appearanceOverride, card.key);
      const binding = card.data.binding;
      if (binding && (!track.captionConfig.source || binding.anchors.some((anchor) => !(anchor.media?.id ?? anchor.itemId) || !anchor.sourceTokenIds?.length && !(Number.isFinite(anchor.sourceStartMs) && Number.isFinite(anchor.sourceEndMs) && anchor.sourceEndMs > anchor.sourceStartMs)))) {
        const capturedAppearance = resolveCaptionTrackAppearance({
          ...track,
          id: track.key
        }, {
          ...card,
          id: card.key,
          trackId: track.key
        });
        card.data.referenceAnchors = binding.anchors;
        card.data.binding = null;
        card.data.appearanceMode = "snapshot";
        card.data.appearanceOverride = sanitize(capturedAppearance, card.key);
        options.onWarning?.({
          code: "detached-unsafe-binding",
          legacyId: card.key
        });
      }
    }
    const counts = /* @__PURE__ */ new Map();
    for (const card of track.cards) counts.set(card.key, (counts.get(card.key) ?? 0) + 1);
    const reserved = new Set(counts.keys());
    const occurrences = /* @__PURE__ */ new Map();
    let recoveredKeys = false;
    for (const card of track.cards) {
      if ((counts.get(card.key) ?? 0) < 2) continue;
      const base = JSON.stringify([card.key, "saved-card-collision", captionPlanStableHash128({
        data: card.data,
        durationInFrames: card.durationInFrames,
        from: card.from
      })]);
      let occurrence = occurrences.get(base) ?? 0;
      let key;
      do {
        key = JSON.stringify([base, occurrence++]);
      } while (reserved.has(key));
      occurrences.set(base, occurrence);
      reserved.add(key);
      card.key = key;
      recoveredKeys = true;
    }
    if (recoveredKeys) options.onWarning?.({
      code: "recovered-duplicate-card-identity",
      legacyId: track.key
    });
  }
}
function cueTokenKeys(cue) {
  const occurrence = cue.sourceAnchors.map((anchor) => anchor.media?.id ?? anchor.itemId ?? "").sort().join("|");
  return cue.lines.flatMap((line) => (line.tokens ?? []).flatMap((token) => (token.sourceTokenIds?.length ? token.sourceTokenIds : token.id ? [token.id] : []).map((id) => JSON.stringify([occurrence, line.sourceId, line.variant ?? null, id]))));
}
function decodeSavedChunk(value, decode, warn) {
  try {
    return decode(value);
  } catch (originalError) {
    const root = JSON.parse(value);
    const key = Array.isArray(root.c) ? "c" : Array.isArray(root.cues) ? "cues" : null;
    if (!key) throw originalError;
    const cues = root[key].flatMap((cue) => {
      try {
        return decode(JSON.stringify({
          ...root,
          [key]: [cue]
        })).cues;
      } catch {
        return [];
      }
    });
    if (!cues.length) throw originalError;
    warn();
    return {
      ...root,
      cues,
      version: 2
    };
  }
}
function groupBy$2(values, key) {
  const grouped = /* @__PURE__ */ new Map();
  for (const value of values) {
    const id = key(value);
    const entries = grouped.get(id);
    if (entries) entries.push(value);
    else grouped.set(id, [value]);
  }
  return grouped;
}
function indexTrackWords(track) {
  const byWord = /* @__PURE__ */ new Map();
  for (const card of track.cards) {
    const anchors = card.data.binding?.anchors ?? card.data.referenceAnchors ?? [];
    const occurrences = new Set(anchors.map((anchor) => anchor.media?.id ?? anchor.itemId));
    const tokens = new Set(card.data.lines.flatMap((line) => (line.tokens ?? []).flatMap((token) => [token.id, ...token.sourceTokenIds ?? []]).filter(Boolean)));
    for (const occurrence of occurrences) {
      for (const token of tokens) {
        const key = JSON.stringify([occurrence, token]);
        let cards = byWord.get(key);
        if (!cards) byWord.set(key, cards = /* @__PURE__ */ new Set());
        cards.add(card);
      }
    }
  }
  return byWord;
}
function savedWordCues(snapshot, program, index) {
  const sources = program.sourceScope?.sources?.length ? program.sourceScope.sources : [{
    id: "timeline",
    trackId: program.trackId
  }];
  const cues = [];
  for (const source of sources) {
    const candidates = source.itemId ? [index.mediaById.get(source.itemId)].filter((media) => media != null) : source.trackId ? index.mediaByTrack.get(source.trackId) ?? [] : source.assetId ? index.mediaByAsset.get(source.assetId) ?? [] : snapshot.media;
    for (const media of candidates) {
      if (source.itemId && source.itemId !== media.id || source.trackId && source.trackId !== media.trackId || source.assetId && source.assetId !== media.assetId) continue;
      if (!Number.isFinite(media.rate) || media.rate <= 0) continue;
      const language2 = source.variant ?? program.sourceScope?.variant;
      const variant = language2 ?? {};
      const selected = (index.wordsByAsset.get(media.assetId) ?? []).filter((word) => word.parentAssetId === media.assetId && (!source.speakerId || source.speakerId === word.speakerId) && transcriptionMatchesVariant(word, variant) && Number.isFinite(word.start) && Number.isFinite(word.end) && word.end > word.start && word.end > media.sourceStart && word.start < media.sourceStart + (media.end - media.start) * media.rate).sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));
      let group = [];
      let groupTextLength = 0;
      const maxCharacters = program.paginationOverride?.maxCharactersPerLine ?? program.maxCharactersPerLine ?? 42;
      const wordsPerPage = program.paginationOverride?.wordsPerPage ?? program.wordsPerPage;
      const flush = () => {
        if (!group.length) return;
        const from = Math.max(Math.round(media.start), Math.round(media.start + (group[0].start - media.sourceStart) / media.rate));
        const end = Math.min(Math.round(media.end), Math.max(from + 1, Math.round(media.start + (group.at(-1).end - media.sourceStart) / media.rate)));
        if (end <= from) {
          group = [];
          groupTextLength = 0;
          return;
        }
        const languages = detectWordLanguages(group);
        const tokens = group.map((word, index2) => {
          const previous = group[index2 - 1];
          const separator = previous ? getTextAwareWordSeparator(previous, word, languages[index2 - 1], languages[index2]) : "";
          return {
            durationInFrames: Math.max(1, Math.round((word.end - word.start) / media.rate)),
            from: Math.round(media.start + (word.start - media.sourceStart) / media.rate) - from,
            id: word.id,
            sourceTokenIds: [word.id],
            text: separator + word.text
          };
        });
        const lines = [{
          sourceId: source.id,
          text: tokens.map((token) => token.text).join(""),
          tokens,
          ...language2 ? {
            variant: language2
          } : {}
        }];
        const key = `recovered:${source.id}:${media.id}:${group[0].id}:${group.at(-1).id}`;
        cues.push({
          durationInFrames: end - from,
          endFrame: end,
          from,
          key,
          lines,
          segmentationHash: key,
          sourceAnchors: [{
            assetId: media.assetId,
            itemId: media.id,
            media,
            sourceEndMs: group.at(-1).end,
            sourceId: source.id,
            sourceStartMs: group[0].start,
            sourceTokenIds: group.map((word) => word.id),
            trackId: media.trackId
          }],
          sourceHash: key
        });
        group = [];
        groupTextLength = 0;
      };
      for (const word of selected) {
        if (group.length && (wordsPerPage != null && wordsPerPage > 0 && group.length >= wordsPerPage || maxCharacters > 0 && groupTextLength + 1 + word.text.length > maxCharacters || word.start - group.at(-1).end > 1e3)) flush();
        groupTextLength += (group.length ? 1 : 0) + word.text.length;
        group.push(word);
      }
      flush();
    }
  }
  return cues;
}
function validCue(cue) {
  return Number.isFinite(cue.from) && Number.isFinite(cue.durationInFrames) && cue.durationInFrames > 0 && Array.isArray(cue.lines);
}
function resolveCaptionCardOriginalLines(rawLines) {
  const lines = Array.isArray(rawLines) ? rawLines : [];
  const originalLines = lines.filter((line) => line.variant?.variantKind !== TRANSCRIPT_VARIANT_KIND_TRANSLATION);
  return originalLines.length > 0 ? originalLines : lines;
}
function resolveCaptionCardDisplayLines(card, {
  convertChinese = true
} = {}) {
  const lines = resolveCaptionCardSelectedLines(card);
  const script = card.presentationOverride?.chineseScript;
  if (!convertChinese || !script || script === "original") return lines;
  return lines.map((line) => ({
    ...line,
    text: convertCaptionChineseText(line.text, script),
    ...line.tokens ? {
      tokens: [...convertCaptionChineseTokens(line.tokens, script)]
    } : {}
  }));
}
function resolveCaptionCardSelectedLines(card) {
  const lines = Array.isArray(card.lines) ? card.lines : [];
  if (card.isCaptionTrackItem) return lines;
  const displaySources = resolveCaptionDisplaySources(card.sourceScope);
  const hasTranslationSource = displaySources.some((source) => resolveSourceVariant(source, card.sourceScope)?.variantKind === TRANSCRIPT_VARIANT_KIND_TRANSLATION);
  if (!hasTranslationSource) {
    const originalLines2 = resolveCaptionCardOriginalLines(card.lines);
    return originalLines2;
  }
  const originalLines = lines.filter((line) => line.variant?.variantKind !== TRANSCRIPT_VARIANT_KIND_TRANSLATION);
  const output = [];
  const renderedProjections = /* @__PURE__ */ new Set();
  for (const source of displaySources) {
    const selector2 = resolveSourceVariant(source, card.sourceScope);
    if (selector2?.variantKind !== TRANSCRIPT_VARIANT_KIND_TRANSLATION) {
      if (renderedProjections.has("original")) continue;
      renderedProjections.add("original");
      output.push(...originalLines);
      continue;
    }
    const languageCode = selector2.languageCode?.trim();
    const projectionKey = `translation:${languageCode ?? ""}`;
    if (renderedProjections.has(projectionKey)) continue;
    renderedProjections.add(projectionKey);
    const embeddedLines = languageCode ? lines.filter((line) => line.variant?.variantKind === TRANSCRIPT_VARIANT_KIND_TRANSLATION && (line.variant.languageCode ?? line.languageCode) === languageCode) : [];
    const translation = languageCode ? card.translations?.[languageCode] : void 0;
    const translatedLines = embeddedLines.length > 0 ? embeddedLines : Array.isArray(translation?.lines) ? translation.lines : [];
    if (translatedLines.length > 0 && (embeddedLines.length > 0 || translation?.status !== "error")) {
      output.push(...translatedLines);
      continue;
    }
    if (selector2.fallback === "original") {
      output.push(...originalLines);
    }
  }
  return output;
}
function resolveCaptionDisplaySources(sourceScope) {
  const visibleSources = (sourceScope?.sources ?? []).filter((source) => source.visible !== false);
  if (visibleSources.length > 0) return visibleSources;
  if (sourceScope?.variant) return [{
    variant: sourceScope.variant
  }];
  return [{
    variant: null
  }];
}
function resolveSourceVariant(source, scope) {
  return source.variant ?? scope?.variant ?? null;
}
function assertCaptionTrackMigrationDocumentBounds(document) {
  const ancestors = /* @__PURE__ */ new Set();
  const visit = (value) => {
    if (!value || typeof value !== "object") return;
    if (ancestors.has(value)) throw new Error("Caption topology conversion requires acyclic input");
    ancestors.add(value);
    for (const child of Object.values(value)) visit(child);
    ancestors.delete(value);
  };
  visit(document);
}
function captionTrackMigrationFingerprint(snapshot) {
  if (snapshot == null) throw new Error("Caption migration requires a recoverable source snapshot");
  const ancestors = /* @__PURE__ */ new Set();
  function assertJson(value, depth = 0, path = "$") {
    if (value === null || typeof value === "string" || typeof value === "boolean") return;
    if (typeof value === "number" && Number.isFinite(value)) return;
    if (typeof value !== "object" || ancestors.has(value) || !Array.isArray(value) && Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null) throw new Error(`Caption migration snapshots must contain lossless JSON values at ${path}`);
    ancestors.add(value);
    if (Array.isArray(value)) {
      for (let index = 0; index < value.length; index += 1) assertJson(value[index], depth + 1, `${path}[${index}]`);
    } else {
      for (const [key, child] of Object.entries(value)) assertJson(child, depth + 1, `${path}.${key}`);
    }
    ancestors.delete(value);
  }
  assertJson(snapshot);
  const update = (initial, text) => {
    let hash = initial;
    for (let index = 0; index < text.length; index++) {
      hash = Math.imul(hash ^ text.charCodeAt(index), 16777619);
    }
    return hash;
  };
  const wrapper = JSON.stringify(JSON.stringify(""));
  const hashes = ["caption-v1:a", "caption-v1:b", "caption-v1:c", "caption-v1:d"].map((salt) => update(2166136261, `[${JSON.stringify(salt)},${wrapper.slice(0, 3)}`));
  const emit = (fragment) => {
    const escaped = JSON.stringify(JSON.stringify(fragment)).slice(3, -3);
    for (let lane = 0; lane < hashes.length; lane++) hashes[lane] = update(hashes[lane], escaped);
  };
  const visit = (value) => {
    if (Array.isArray(value)) {
      emit("[");
      value.forEach((child, index) => {
        if (index) emit(",");
        visit(child);
      });
      emit("]");
    } else if (value && typeof value === "object") {
      emit("{");
      const record2 = value;
      Object.keys(record2).sort().forEach((key, index) => {
        if (index) emit(",");
        emit(`${JSON.stringify(key)}:`);
        visit(record2[key]);
      });
      emit("}");
    } else emit(JSON.stringify(value));
  };
  visit(snapshot);
  return `fnv1a128:v1:${hashes.map((hash) => (update(hash, `${wrapper.slice(-3)}]`) >>> 0).toString(16).padStart(8, "0")).join("")}`;
}
function convertResolvedCaptionTrackTopology(input) {
  return buildCaptionTrackMigrationTarget(input).targetSnapshot;
}
function buildCaptionTrackMigrationTarget(input) {
  if (!input.complete) throw new Error("Caption migration requires complete, unambiguous legacy resolution");
  if (typeof input.captionSettings?.enabled !== "boolean") throw new Error("Caption migration requires an explicit global CC setting");
  if (!input.timelineId || !input.resolver.revision) throw new Error("Caption migration requires source identity and resolver revision");
  const trackKeys = /* @__PURE__ */ new Set();
  const mapping = [];
  const trackMapping = [];
  const items = [];
  const tracks = input.tracks.map((track, order) => {
    if (!track.key || trackKeys.has(track.key)) throw new Error("Caption migration requires unique legacy track identities");
    trackKeys.add(track.key);
    const trackId = migrationId([input.timelineId, "caption-track-v2", track.key]);
    trackMapping.push({
      legacyTrackKey: track.key,
      trackId
    });
    const cardKeys = /* @__PURE__ */ new Set();
    for (const card of track.cards) {
      if (!card.key || cardKeys.has(card.key)) throw new Error("Caption migration requires unique Card identities within each track");
      cardKeys.add(card.key);
      const itemId = migrationId([input.timelineId, "caption-item-v2", track.key, card.key]);
      mapping.push({
        itemId,
        legacyCardKey: card.key,
        legacyTrackKey: track.key,
        trackId
      });
      items.push({
        data: structuredClone(card.data),
        durationInFrames: card.durationInFrames,
        from: card.from,
        id: itemId,
        trackId
      });
    }
    return {
      captionConfig: structuredClone(track.captionConfig),
      hidden: track.hidden,
      id: trackId,
      locked: track.locked,
      name: track.name,
      order,
      timelineId: input.timelineId,
      trackType: "caption"
    };
  });
  const targetSnapshot = {
    captionSettings: {
      ...input.captionSettings
    },
    items,
    topologyVersion: CAPTION_TOPOLOGY_VERSION,
    tracks
  };
  assertCaptionTrackTopology(targetSnapshot);
  return {
    mapping,
    targetSnapshot,
    trackMapping
  };
}
function migrationId(parts) {
  const hex = captionPlanStableHash128(parts).split(":").at(-1);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
function createCaptionMigrationGenerationBaselineResolver(input) {
  const mediaById = groupBy$1(input.media, (item) => item.id);
  const mediaByTrack = groupBy$1(input.media, (item) => item.trackId);
  const mediaByAsset = groupBy$1(input.media, (item) => item.assetId);
  const wordsByAsset = groupBy$1(input.words, (word) => word.parentAssetId);
  const tracksById = groupBy$1(input.tracks, (track) => track.id);
  const cached = /* @__PURE__ */ new Map();
  return ({
    pagination,
    source
  }) => {
    const key = JSON.stringify([source, pagination ?? null]);
    const existing = cached.get(key);
    if (existing) return existing;
    const candidates = source.itemId ? mediaById.get(source.itemId) ?? [] : source.trackId ? mediaByTrack.get(source.trackId) ?? [] : source.assetId ? mediaByAsset.get(source.assetId) ?? [] : input.media;
    const media = candidates.filter((item) => (!source.itemId || source.itemId === item.id) && (!source.trackId || source.trackId === item.trackId) && (!source.assetId || source.assetId === item.assetId));
    const assetIds = [.../* @__PURE__ */ new Set([...media.map((item) => item.assetId), ...source.assetId ? [source.assetId] : []])].sort();
    const words = assetIds.flatMap((assetId) => (wordsByAsset.get(assetId) ?? []).filter((word) => (!source.speakerId || word.speakerId === source.speakerId) && (source.variant?.variantKind === "translation" ? word.variantKind === "translation" && word.languageCode === source.variant.languageCode : word.variantKind == null || word.variantKind === "original")));
    const trackIds = new Set(media.map((item) => item.trackId));
    const baseline = captureBaseline({
      ...input,
      media,
      pagination,
      source,
      tracks: [...trackIds].flatMap((id) => tracksById.get(id) ?? []),
      words
    }, assetIds);
    cached.set(key, baseline);
    return baseline;
  };
}
function captureBaseline(input, assetIds) {
  const {
    media,
    pagination,
    source,
    words
  } = input;
  const storedSource = Object.fromEntries(Object.entries(source).filter(([, value]) => value !== void 0));
  if (source.variant) storedSource.variant = Object.fromEntries(Object.entries(source.variant).filter(([, value]) => value !== void 0));
  const fingerprint = captionTrackMigrationFingerprint({
    compositionHeight: input.compositionHeight,
    compositionWidth: input.compositionWidth,
    fps: input.fps,
    media: [...media].sort((a, b) => a.id.localeCompare(b.id)).map((item) => ({
      ...item,
      stream: item.stream ?? null
    })),
    pagination: pagination ?? null,
    source: storedSource,
    tracks: input.tracks.map((track) => ({
      hidden: track.hidden ?? false,
      id: track.id,
      muted: track.muted ?? false,
      trackType: track.trackType ?? null
    })).sort((a, b) => a.id.localeCompare(b.id)),
    version: 1,
    words: words.map((word) => ({
      anchorUtteranceId: word.anchorUtteranceId ?? word.utteranceId ?? null,
      end: word.end,
      id: word.id,
      languageCode: word.languageCode ?? null,
      metadata: word.metadata ?? null,
      parentAssetId: word.parentAssetId,
      segmentAlignmentMode: word.segmentAlignmentMode ?? null,
      speakerId: word.speakerId ?? null,
      stale: word.stale ?? false,
      start: word.start,
      text: word.text,
      utteranceId: word.utteranceId ?? null,
      variantGroupId: word.variantGroupId ?? null,
      variantKind: word.variantKind ?? "original"
    })).sort((a, b) => a.id.localeCompare(b.id))
  });
  const baseline = {
    assetIds,
    inputFingerprint: fingerprint,
    version: 1,
    wordCount: words.length
  };
  return baseline;
}
function groupBy$1(values, key) {
  const grouped = /* @__PURE__ */ new Map();
  for (const value of values) {
    const id = key(value);
    const entries = grouped.get(id);
    if (entries) entries.push(value);
    else grouped.set(id, [value]);
  }
  return grouped;
}
const CAPTION_PROGRAM_PLACEMENT_FIELDS = /* @__PURE__ */ new Set(["durationInFrames", "from", "isDraggingInTimeline", "left", "top"]);
function captionProgramsEqualIgnoringPlacement(left, right) {
  if (left === right) return true;
  if (!left || !right) return false;
  const leftRecord = left;
  const rightRecord = right;
  const leftKeys = Object.keys(leftRecord);
  if (leftKeys.length !== Object.keys(rightRecord).length) return false;
  return leftKeys.every((key) => CAPTION_PROGRAM_PLACEMENT_FIELDS.has(key) || Object.hasOwn(rightRecord, key) && (leftRecord[key] === rightRecord[key] || key === "layoutPolicy" && sameLayoutPolicyIgnoringSlotOffsets(left.layoutPolicy, right.layoutPolicy)));
}
function sameLayoutPolicyIgnoringSlotOffsets(left, right) {
  if (!left || !right) return left === right;
  return JSON.stringify(withoutSlotOffsets(left)) === JSON.stringify(withoutSlotOffsets(right));
}
function withoutSlotOffsets(policy) {
  return {
    ...policy,
    slots: policy.slots?.map(({
      offsetXRatio: _x,
      offsetYRatio: _y,
      ...slot
    }) => slot)
  };
}
function applyCaptionCardRenderWrapConstraints(item, {
  autoMaxCharactersPerLine,
  cardWidth,
  hasWidthOverride,
  programWidth
}) {
  const wrapConstraints = resolveCaptionCardWrapConstraints({
    autoMaxCharactersPerLine,
    cardWidth,
    hasWidthOverride,
    maxCharactersPerLine: item.maxCharactersPerLine ?? void 0,
    maxLines: item.maxLines,
    programWidth
  });
  return {
    ...item,
    maxCharactersPerLine: wrapConstraints.maxCharactersPerLine ?? null,
    maxLines: wrapConstraints.maxLines,
    paginationOverride: {
      ...item.paginationOverride,
      maxCharactersPerLine: wrapConstraints.maxCharactersPerLine ?? null,
      maxLines: wrapConstraints.maxLines
    }
  };
}
const contentHeightByCue = /* @__PURE__ */ new WeakMap();
const contentHeightProgramTokens = /* @__PURE__ */ new WeakMap();
let lastContentHeightProgram = null;
function buildProgramCaptionPresentationItem(item, presentation) {
  const normalized = normalizeCaptionPresentationConfig({
    layoutPolicy: item.layoutPolicy,
    sourceScope: item.sourceScope
  });
  const effective = buildEffectiveCaptionCardSourceItem({
    ...item,
    anchorScope: {
      ...item.anchorScope,
      sourceKey: presentation.sourceId
    },
    captionStyle: null,
    layoutPolicy: normalized.layoutPolicy,
    lines: presentation.cue.lines,
    sourceAnchors: presentation.cue.sourceAnchors,
    sourceScope: normalized.sourceScope,
    styleOverride: null,
    stylePresetOverride: null
  });
  return {
    ...effective,
    captionStyle: cascadeCaptionStyleSheets(item.captionStyle, effective.captionStyle, presentation.cue.captionStyle),
    fontFamily: presentation.cue.fontFamilyOverride ?? effective.fontFamily,
    paginationOverride: {
      ...effective.paginationOverride,
      ...presentation.cue.paginationOverride
    },
    presentationOverride: {
      ...effective.presentationOverride,
      ...presentation.cue.presentationOverride
    },
    styleOverride: null,
    tokenStyleSpans: presentation.cue.tokenStyleSpans ?? null
  };
}
function captionManualSlotStyle(item, slot, contentHeight, compositionWidth, compositionHeight) {
  const anchor = slot.anchor ?? "bottom-center";
  const defaultWidthRatio = anchor.endsWith("left") || anchor.endsWith("right") ? 0.45 : 1;
  const width = Math.max(1, (slot.widthRatio ?? defaultWidthRatio) * item.width);
  const height = slot.heightRatio != null ? Math.max(1, slot.heightRatio * compositionHeight) : Math.max(1, contentHeight);
  const boxLeft = anchor.endsWith("right") ? item.width - width : anchor.endsWith("left") ? 0 : (item.width - width) / 2;
  const boxTop = anchor.startsWith("top") ? 0 : anchor.startsWith("bottom") ? item.height - height : (item.height - height) / 2;
  return {
    height,
    left: boxLeft + (slot.offsetXRatio ?? 0) * compositionWidth,
    position: "absolute",
    top: boxTop + (slot.offsetYRatio ?? 0) * compositionHeight,
    width
  };
}
function getCaptionDirectSourcePosition({
  index,
  item,
  sourceId
}) {
  const canonical = item.layoutPolicy?.perSource?.[sourceId];
  const legacy = item.layoutPolicy?.perSource?.[`source-${index}`];
  const placementMode = canonical?.placementMode ?? legacy?.placementMode;
  const left = canonical?.left ?? legacy?.left;
  const top = canonical?.top ?? legacy?.top;
  const hasLegacyDirectPosition = typeof left === "number" && Number.isFinite(left) && left !== 0 || typeof top === "number" && Number.isFinite(top) && top !== 0;
  if (placementMode !== "position" && (placementMode != null || !hasLegacyDirectPosition)) {
    return null;
  }
  return {
    left: typeof left === "number" && Number.isFinite(left) && (placementMode === "position" || left !== 0) ? left : item.left,
    top: typeof top === "number" && Number.isFinite(top) && (placementMode === "position" || top !== 0) ? top : item.top
  };
}
function getCaptionPresentationReadingFacts(item, presentation, {
  compositionHeight,
  compositionWidth
}) {
  const sourceLayoutOverride = presentation.cue.layoutOverride;
  const sourceItemWithoutAutoBudget = buildProgramCaptionPresentationItem(item, presentation);
  const autoMaxCharactersPerLine = getAspectCharBudget(compositionWidth, compositionHeight, isCjkDominant(presentation.cue.lines.map((line) => line.text).join("")));
  const sourceGeometry = resolveCaptionLayoutOverrideGeometry({
    height: sourceItemWithoutAutoBudget.height,
    layoutOverride: sourceLayoutOverride,
    left: sourceItemWithoutAutoBudget.left,
    top: sourceItemWithoutAutoBudget.top,
    width: sourceItemWithoutAutoBudget.width
  });
  const sourceItem = applyCaptionCardRenderWrapConstraints({
    ...sourceItemWithoutAutoBudget,
    maxCharactersPerLine: sourceItemWithoutAutoBudget.maxCharactersPerLine ?? autoMaxCharactersPerLine
  }, {
    autoMaxCharactersPerLine,
    cardWidth: sourceGeometry.width,
    hasWidthOverride: sourceLayoutOverride?.width != null,
    programWidth: item.width
  });
  const fontSizeBasis = getCaptionFontSizeBasis(compositionWidth, compositionHeight);
  const sourceConfig = mergeCaptionConfig(sourceItem, sourceItem.preset, {
    fontSizeBasis
  });
  const layoutView = resolveCaptionLayoutView({
    fontSizePx: sourceConfig.fontSize * fontSizeBasis,
    hidePunctuation: sourceConfig.hidePunctuation === true,
    letterSpacingPx: sourceConfig.letterSpacing,
    lines: presentation.cue.lines,
    maxCharactersPerLine: sourceConfig.maxCharactersPerLine ?? void 0,
    maxLines: sourceConfig.maxLines,
    punctuationMode: sourceConfig.punctuationMode,
    textTransform: sourceConfig.textTransform,
    widthPx: sourceGeometry.width
  });
  const captionContentHeight = () => {
    const target = resolveCaptionMotionGraphic({
      cue: presentation.cue,
      program: item,
      source: presentation.source
    });
    if (target?.kind === "code") return sourceGeometry.height;
    if (target?.kind === "builtin") {
      const properties = resolveCaptionMotionGraphicProperties({
        cue: presentation.cue,
        program: item,
        source: presentation.source,
        target
      });
      const fontSize = typeof properties.fontSize === "number" ? properties.fontSize : sourceConfig.fontSize * fontSizeBasis;
      const textScale = typeof properties.textScale === "number" ? Math.min(2, Math.max(0.5, properties.textScale)) : 1;
      return Math.max(sourceGeometry.height, getBuiltInCaptionMotionGraphicContentHeight({
        fontSize: fontSize * textScale,
        hidePunctuation: sourceConfig.hidePunctuation === true,
        key: target.key,
        lines: presentation.cue.lines,
        punctuationMode: sourceConfig.punctuationMode,
        textTransform: sourceConfig.textTransform,
        width: sourceGeometry.width
      }));
    }
    return Math.max(1, getCaptionTextBoxHeight({
      compositionHeight,
      compositionWidth,
      fontSize: sourceConfig.fontSize,
      lineHeight: sourceConfig.lineHeight,
      maxLines: Math.max(1, layoutView.visualLineCount)
    }) + Math.max(sourceConfig.normalBackground?.paddingY ?? 0, sourceConfig.highlightBackground?.paddingY ?? 0) * 2 + sourceConfig.strokeWidth * 2);
  };
  return {
    config: sourceConfig,
    contentHeight: captionContentHeight(),
    geometry: sourceGeometry,
    item: sourceItem,
    layoutView
  };
}
function getProgramCaptionPresentationLayouts({
  compositionHeight,
  compositionWidth,
  item,
  lanePresentations,
  presentations
}) {
  let laneCandidates = lanePresentations ?? presentations;
  presentations = latestCaptionPresentationBySource(presentations);
  const normalized = normalizeCaptionPresentationConfig({
    layoutPolicy: item.layoutPolicy,
    sourceScope: item.sourceScope
  });
  const layoutItem = {
    ...item,
    layoutPolicy: normalized.layoutPolicy
  };
  const laneSources = latestCaptionPresentationBySource(laneCandidates);
  const visibleLaneSourceIds = getVisibleCaptionSourceIdsByLayoutPolicy({
    layoutPolicy: normalized.layoutPolicy,
    sources: laneSources.map((presentation) => ({
      sourceId: presentation.sourceId,
      sourceIndex: presentation.sourceIndex,
      sourcePriority: presentation.source.priority,
      sourceSlotId: presentation.source.slotId
    }))
  });
  presentations = presentations.filter((presentation) => visibleLaneSourceIds.has(presentation.sourceId));
  laneCandidates = laneCandidates.filter((presentation) => visibleLaneSourceIds.has(presentation.sourceId));
  const visibleLaneSources = laneSources.filter((presentation) => visibleLaneSourceIds.has(presentation.sourceId));
  const layouts = /* @__PURE__ */ new Map();
  const contentHeightToken = getCaptionContentHeightProgramToken(item);
  const resolveContentHeight = (presentation) => {
    const cached = contentHeightByCue.get(presentation.cue);
    if (cached?.token === contentHeightToken && cached.compositionHeight === compositionHeight && cached.compositionWidth === compositionWidth && cached.sourceId === presentation.sourceId && cached.sourceIndex === presentation.sourceIndex) {
      return cached.contentHeight;
    }
    const contentHeight = computeContentHeight(presentation);
    contentHeightByCue.set(presentation.cue, {
      compositionHeight,
      compositionWidth,
      contentHeight,
      sourceId: presentation.sourceId,
      sourceIndex: presentation.sourceIndex,
      token: contentHeightToken
    });
    return contentHeight;
  };
  const computeContentHeight = (presentation) => getCaptionPresentationReadingFacts(item, presentation, {
    compositionHeight,
    compositionWidth
  }).contentHeight;
  const laneHeightBySourceId = /* @__PURE__ */ new Map();
  const getLaneHeight = (presentation) => {
    const {
      sourceId
    } = presentation;
    const cached = laneHeightBySourceId.get(sourceId);
    if (cached !== void 0) return cached;
    let height;
    for (const candidate of laneCandidates) {
      if (candidate.sourceId !== sourceId) continue;
      height = Math.max(height ?? 1, resolveContentHeight(candidate));
    }
    height ??= resolveContentHeight(presentation);
    laneHeightBySourceId.set(sourceId, height);
    return height;
  };
  const resolvePlacement = (presentation) => {
    const slotId = resolveCaptionSourceSlotId({
      index: presentation.sourceIndex,
      layoutPolicy: layoutItem.layoutPolicy,
      sourceId: presentation.sourceId,
      sourceSlotId: presentation.source.slotId
    });
    const slot = slotId ? layoutItem.layoutPolicy?.slots?.find((candidate) => candidate.id === slotId) ?? null : null;
    const directPosition = getCaptionDirectSourcePosition({
      index: presentation.sourceIndex,
      item: layoutItem,
      sourceId: presentation.sourceId
    });
    return {
      directPosition,
      presentation,
      slot
    };
  };
  const resolved = presentations.map(resolvePlacement);
  const resolvedLaneSources = visibleLaneSources.map(resolvePlacement);
  const manualSourceIds = new Set(resolvedLaneSources.flatMap(({
    directPosition,
    presentation,
    slot
  }) => slot || directPosition ? [presentation.sourceId] : []));
  const automaticOrder = orderCaptionSourcesForAutoStack(visibleLaneSources, manualSourceIds).automatic;
  const automaticOrderBySourceId = new Map(automaticOrder.map((presentation, index) => [presentation.sourceId, index]));
  const auto = resolvedLaneSources.filter(({
    directPosition,
    slot
  }) => slot == null && !directPosition).sort((left, right) => (automaticOrderBySourceId.get(left.presentation.sourceId) ?? Number.MAX_SAFE_INTEGER) - (automaticOrderBySourceId.get(right.presentation.sourceId) ?? Number.MAX_SAFE_INTEGER) || left.presentation.sourceIndex - right.presentation.sourceIndex);
  const stackGroups = groupNonOverlappingCaptionLanes(auto.map(({
    presentation
  }) => presentation), laneCandidates);
  const groupHeights = stackGroups.map((group) => Math.max(...group.map(getLaneHeight)));
  const fillsProgramBox = stackGroups.length === 1 && manualSourceIds.size === 0 && groupHeights[0] <= item.height;
  let bandBySourceId = null;
  const getBand = (sourceId) => {
    if (!bandBySourceId) {
      const gap = (layoutItem.layoutPolicy?.slotGapRatio ?? DEFAULT_CAPTION_AUTO_STACK_GAP_RATIO) * Math.max(1, getCaptionTextBoxHeight({
        compositionHeight,
        compositionWidth,
        fontSize: item.fontSize,
        lineHeight: item.lineHeight,
        maxLines: 1
      }));
      const bands = computeCaptionAutoStackBands({
        baseGap: gap,
        boundsBottom: compositionHeight,
        boundsTop: 0,
        containerAlignment: "bottom",
        containerHeight: item.height,
        containerTop: item.top,
        slotHeights: groupHeights
      });
      bandBySourceId = new Map(stackGroups.flatMap((group, index) => group.map((presentation) => [presentation.sourceId, bands[index]])));
    }
    return bandBySourceId.get(sourceId);
  };
  for (const entry of resolved) {
    const sourceId = entry.presentation.sourceId;
    if (entry.directPosition) {
      layouts.set(sourceId, {
        height: getLaneHeight(entry.presentation),
        left: entry.directPosition.left,
        top: entry.directPosition.top,
        width: item.width
      });
      continue;
    }
    if (entry.slot) {
      const contentHeight = getLaneHeight(entry.presentation);
      const style = captionManualSlotStyle(layoutItem, entry.slot, contentHeight, compositionWidth, compositionHeight);
      layouts.set(sourceId, {
        height: Number(style.height ?? contentHeight),
        left: item.left + Number(style.left ?? 0),
        top: item.top + Number(style.top ?? 0),
        width: Number(style.width ?? item.width)
      });
      continue;
    }
    if (fillsProgramBox) {
      layouts.set(sourceId, {
        height: item.height,
        left: item.left,
        top: item.top,
        width: item.width
      });
      continue;
    }
    const band = getBand(sourceId);
    if (band.hidden) continue;
    layouts.set(sourceId, {
      height: band.height,
      left: item.left,
      top: band.top,
      width: item.width
    });
  }
  return layouts;
}
function latestCaptionPresentationBySource(presentations) {
  const bySourceId = /* @__PURE__ */ new Map();
  for (const presentation of presentations) {
    bySourceId.set(presentation.sourceId, presentation);
  }
  return [...bySourceId.values()];
}
function getCaptionContentHeightProgramToken(item) {
  const known = contentHeightProgramTokens.get(item);
  if (known) return known;
  const previous = lastContentHeightProgram;
  const token = previous && captionProgramsEqualIgnoringPlacement(previous, item) ? contentHeightProgramTokens.get(previous) : {};
  contentHeightProgramTokens.set(item, token);
  lastContentHeightProgram = item;
  return token;
}
function groupNonOverlappingCaptionLanes(ordered, candidates) {
  const rangesBySource = /* @__PURE__ */ new Map();
  const unknownTiming = /* @__PURE__ */ new Set();
  for (const {
    cue,
    sourceId
  } of candidates) {
    const end = cue.from + cue.durationInFrames;
    if (!Number.isFinite(cue.from) || !Number.isFinite(end) || end <= cue.from) {
      unknownTiming.add(sourceId);
      continue;
    }
    const ranges = rangesBySource.get(sourceId) ?? [];
    ranges.push({
      end,
      from: cue.from
    });
    rangesBySource.set(sourceId, ranges);
  }
  for (const ranges of rangesBySource.values()) ranges.sort((a, b) => a.from - b.from);
  const overlaps = (leftId, rightId) => {
    if (unknownTiming.has(leftId) || unknownTiming.has(rightId)) return true;
    const left = rangesBySource.get(leftId);
    const right = rangesBySource.get(rightId);
    if (!left?.length || !right?.length) return true;
    let i = 0;
    let j = 0;
    while (i < left.length && j < right.length) {
      if (left[i].from < right[j].end && right[j].from < left[i].end) return true;
      if (left[i].end <= right[j].from) i += 1;
      else j += 1;
    }
    return false;
  };
  const groups = [];
  for (const lane of ordered) {
    const previous = groups.at(-1);
    if (previous?.every((other) => !overlaps(other.sourceId, lane.sourceId))) previous.push(lane);
    else groups.push([lane]);
  }
  return groups;
}
const CAPTION_TRACK_LEGACY_CONVERTER_REVISION = "stored-caption-tracks-v2:12";
function convertLegacyCaptionTrackDocument(snapshot, options = {}) {
  assertCaptionTrackMigrationDocumentBounds(snapshot);
  const input = attachGenerationBaselines(resolveLegacyCaptionTrackMigration(snapshot, {
    ...options,
    fingerprint: false
  }), snapshot, true);
  const topology = convertResolvedCaptionTrackTopology(input);
  assertCaptionTrackMigrationDocumentBounds(topology);
  return {
    captionSettings: input.captionSettings,
    topology
  };
}
function resolveLegacyCaptionTrackMigration(snapshot, options = {}) {
  const sourceFingerprint = options.fingerprint === false ? "" : captionTrackMigrationFingerprint(snapshot);
  if (![snapshot.timeline.compositionWidth, snapshot.timeline.compositionHeight, snapshot.timeline.fps].every((value) => Number.isFinite(value) && value > 0)) throw new Error("Caption migration requires valid timeline dimensions and frame rate");
  const index = createLegacyCaptionRecoveryIndex(snapshot);
  const live = snapshot.captionItems.filter((item) => item.deletedAt == null);
  if (live.some((item) => item.timelineId !== snapshot.timeline.id)) throw new Error("Caption migration snapshot crosses timeline ownership");
  if (snapshot.cueChunks.some((chunk) => chunk.timelineId !== snapshot.timeline.id) || snapshot.translationChunks.some((chunk) => chunk.timelineId !== snapshot.timeline.id)) throw new Error("Caption migration cache crosses timeline ownership");
  const programs = live.filter((item) => item.captionRole === "program");
  const standalone = live.filter((item) => ["legacy", "materialized"].includes(item.captionRole ?? "legacy"));
  if (programs.length && standalone.length) {
    const standaloneIds = new Set(standalone.map((item) => item.id));
    const programInput = resolveLegacyCaptionTrackMigration({
      ...snapshot,
      captionItems: snapshot.captionItems.filter((item) => !standaloneIds.has(item.id))
    }, options);
    const standaloneInput = resolveLegacyCaptionTrackMigration({
      ...snapshot,
      captionItems: standalone
    }, options);
    const tracks2 = [...programInput.tracks, ...standaloneInput.tracks];
    sanitizeLegacyCaptionTracks(tracks2, options);
    return {
      ...programInput,
      sourceFingerprint,
      sourceSnapshot: snapshot,
      tracks: tracks2
    };
  }
  if (options.legacyTopologyMode !== "program" && !programs.length && live.length && live.every((item) => ["legacy", "materialized"].includes(item.captionRole ?? "legacy") && Array.isArray(item.lines))) {
    const groups = /* @__PURE__ */ new Map();
    for (const item of live) {
      const effective = buildLegacyCaptionCardSourceItem(item);
      const storedSource = item.sourceScope?.sources?.length === 1 ? item.sourceScope.sources[0] : null;
      const source = storedSource ? selector(storedSource, item) : null;
      const key = JSON.stringify(["stored-cards", item.trackId ?? null, source]);
      let track = groups.get(key);
      if (!track) {
        track = {
          captionConfig: {
            appearance: {},
            source,
            suppressedBindings: []
          },
          cards: [],
          hidden: false,
          key,
          locked: false,
          name: storedSource?.label ?? null
        };
        groups.set(key, track);
      }
      const anchors = (item.sourceAnchors ?? []).map((anchor) => ({
        ...anchor,
        ...anchor.media ? {} : {
          media: index.mediaById.get(anchor.itemId ?? "")
        }
      }));
      track.cards.push({
        data: {
          appearanceMode: "snapshot",
          appearanceOverride: {
            ...appearance({
              ...effective,
              ...canonicalizeCaptionProgramStyle(effective, snapshot.timeline)
            }),
            ...resolveCaptionLayoutOverrideGeometry(effective),
            opacity: item.layoutOverride?.opacity ?? effective.opacity
          },
          authoredFields: ["text", "timing", "segmentation"],
          binding: source && anchors.length ? {
            anchors: jsonDocument(anchors),
            sourceKey: captionTrackSourceKey(source)
          } : null,
          hidden: item.preset === "none",
          lines: jsonDocument(resolveCaptionCardDisplayLines(item, {
            convertChinese: false
          })),
          locked: item.editMode === "locked",
          referenceAnchors: jsonDocument(anchors),
          translations: jsonDocument(item.translations ?? null)
        },
        durationInFrames: item.durationInFrames,
        from: item.from,
        key: item.id
      });
    }
    const standaloneTracks = [...groups.values()];
    applyLegacyCaptionWordEdits(standaloneTracks, snapshot, options, index);
    sanitizeLegacyCaptionTracks(standaloneTracks, options);
    return {
      captionSettings: {
        enabled: legacyCaptionEnabled(snapshot, true)
      },
      complete: true,
      issues: [],
      resolver: {
        kind: snapshot.format,
        revision: CAPTION_TRACK_LEGACY_CONVERTER_REVISION
      },
      sourceFingerprint,
      sourceSnapshot: snapshot,
      timelineId: snapshot.timeline.id,
      tracks: standaloneTracks
    };
  }
  const programIds = new Set(programs.map((program) => program.id));
  const orphans = live.filter((item) => item.captionRole !== "program" && !programIds.has(item.parentCaptionItemId ?? ""));
  const tracks = [];
  for (const orphan of orphans) {
    recoverAuthoredCaptionRow(tracks, orphan, snapshot, options, Array.isArray(orphan.cuePlan?.cues) ? captionCuePlanFromItem(orphan) ?? void 0 : void 0);
  }
  const coveredOverrides = /* @__PURE__ */ new Set();
  const coveredPageOverrides = /* @__PURE__ */ new Set();
  for (const row of programs) {
    const sourceRows = (index.itemsByParent.get(row.id) ?? []).filter((item) => item.captionRole === "source");
    let program = legacyProgram(snapshot, row, sourceRows);
    if (row.sourceScope?.sourceItemsVersion === 1 && !sourceRows.length) options.onWarning?.({
      code: "missing-source-row",
      legacyId: row.id
    });
    const stored = recoverLegacyCaptionInputs(snapshot, program, options, index);
    const overridesById = new Map(stored.overrides.map((override) => [override.id, override]));
    const languages = /* @__PURE__ */ new Set([...stored.translations.map((translation) => translation.languageCode), ...(program.sourceScope?.sources ?? []).flatMap((source) => source.variant?.languageCode ? [source.variant.languageCode] : []), ...stored.overrides.flatMap((override) => Object.keys(override.translations ?? {}))]);
    const languageProjection = {
      languageCodes: [...languages],
      primary: "original",
      showOriginal: true
    };
    const resolve = (overrides) => resolveEffectiveCaptionCues({
      ...snapshot.timeline,
      ...stored,
      languageProjection,
      overrides,
      programId: program.id
    });
    const restoredOverrides = stored.overrides.map((override) => ({
      ...override,
      hidden: false,
      mask: {
        ...override.mask,
        visibility: false
      }
    }));
    if (!program.sourceScope?.sources?.length) program = withStoredSources(program, resolve(restoredOverrides));
    const allSourceScope = {
      ...program.sourceScope,
      sources: program.sourceScope.sources.map((source) => ({
        ...source,
        visible: true
      }))
    };
    const presentation = createCaptionPresentationContext(allSourceScope);
    const programOverrides = (values) => resolveCaptionProgramPresentationOverrides({
      overrides: values.map((override) => override.cuePlan?.some((cue) => new Set(cue.lines.map((line) => line.sourceId).filter(Boolean)).size > 1) ? override : scopeCaptionOverrideToPresentationSource(override, program.sourceScope)),
      sourceScope: program.sourceScope
    });
    const restoredProgramOverrides = programOverrides(restoredOverrides);
    const hasVisibilityOverrides = stored.overrides.some((override) => override.hidden || override.mask.visibility);
    const visibleProgramOverrides = hasVisibilityOverrides ? programOverrides(stored.overrides) : restoredProgramOverrides;
    const descriptorOverrides = (descriptor, overrides) => resolveCaptionPresentationOverrides({
      descriptor,
      descriptors: presentation.allDescriptors,
      overrides
    });
    const lanes = [];
    for (const descriptor of presentation.allDescriptors) {
      const project = presentation.bindSource(descriptor.sourceId);
      for (const cue of resolve(descriptorOverrides(descriptor, restoredProgramOverrides))) {
        for (const lane of project(cue)) {
          lanes.push({
            ...lane,
            cue: scopeCaptionPresentationLaneCue({
              lane,
              storageCue: cue
            })
          });
        }
      }
    }
    const visibleKeys = new Set(hasVisibilityOverrides ? presentation.allDescriptors.flatMap((descriptor) => resolve(descriptorOverrides(descriptor, visibleProgramOverrides)).flatMap((cue) => presentation.bindSource(descriptor.sourceId)(cue).map((lane) => JSON.stringify([lane.sourceId, lane.cue.key, lane.cue.from, lane.cue.durationInFrames])))) : lanes.map((lane) => JSON.stringify([lane.sourceId, lane.cue.key, lane.cue.from, lane.cue.durationInFrames])));
    const sourcesById = new Map(program.sourceScope.sources.map((source) => [source.id, source]));
    const lanesBySource = /* @__PURE__ */ new Map();
    for (const lane of lanes) {
      const own = lanesBySource.get(lane.sourceId);
      if (own) own.push(lane);
      else lanesBySource.set(lane.sourceId, [lane]);
    }
    const visibleLanes = lanes.filter((lane) => sourcesById.get(lane.sourceId)?.visible !== false);
    const layouts = getProgramCaptionPresentationLayouts({
      ...snapshot.timeline,
      item: program,
      lanePresentations: visibleLanes,
      presentations: visibleLanes
    });
    const hiddenLayouts = getProgramCaptionPresentationLayouts({
      ...snapshot.timeline,
      item: {
        ...program,
        sourceScope: allSourceScope
      },
      lanePresentations: lanes,
      presentations: lanes
    });
    const tracksBySource = /* @__PURE__ */ new Map();
    for (const descriptor of presentation.allDescriptors) {
      const source = selector(descriptor.source, program);
      const sourceRow = index.liveItemsById.get(descriptor.source.sourceItemId ?? "");
      const ownLanes = lanesBySource.get(descriptor.sourceId) ?? [];
      const sample = ownLanes[0];
      const sourceItem = buildProgramCaptionPresentationItem(program, {
        ...descriptor,
        cue: {
          cueRef: "migration-defaults",
          durationInFrames: 1,
          endFrame: 1,
          from: 0,
          key: "migration-defaults",
          lines: [],
          overrideIds: [],
          segmentationHash: "migration-defaults",
          sourceAnchors: [],
          sourceHash: "migration-defaults",
          virtual: true
        }
      });
      const defaults = appearance({
        ...sourceItem,
        ...canonicalizeCaptionProgramStyle(sourceItem, snapshot.timeline)
      });
      const renderer = resolveCaptionMotionGraphic({
        program,
        source: descriptor.source
      });
      if (renderer?.kind === "code") Object.assign(defaults, {
        code: renderer.code,
        codeOwnerId: renderer.ownerId,
        motionGraphicProperties: renderer.properties ?? null
      });
      const layout = layouts.get(descriptor.sourceId) ?? hiddenLayouts.get(descriptor.sourceId);
      if (layout) Object.assign(defaults, layout);
      const track = {
        captionConfig: {
          appearance: defaults,
          generationScope: descriptor.source.cardGroup ? "bound-items" : "source",
          source,
          suppressedBindings: []
        },
        cards: ownLanes.map((lane) => convertLane(lane, program, source, defaults, overridesById, visibleKeys, coveredOverrides, snapshot, coveredPageOverrides, index)),
        hidden: sourcesById.get(descriptor.sourceId)?.visible === false || !!sample && !layouts.has(descriptor.sourceId),
        key: JSON.stringify([program.id, descriptor.sourceId]),
        locked: program.editMode === "locked" || sourceRow?.editMode === "locked",
        name: descriptor.source.label ?? null
      };
      for (const card of track.cards) {
        if (card.data.hidden && card.data.binding) track.captionConfig.suppressedBindings.push(card.data.binding);
      }
      tracks.push(track);
      tracksBySource.set(descriptor.sourceId, track);
    }
    for (const descriptor of presentation.allDescriptors) {
      const rootId = descriptor.source.cardGroup?.sourceId;
      if (!rootId) continue;
      const rootTrack = tracksBySource.get(rootId);
      const groupTrack = tracksBySource.get(descriptor.sourceId);
      if (!rootTrack || !groupTrack) {
        options.onWarning?.({
          code: "orphan-style-group",
          legacyId: descriptor.sourceId
        });
        continue;
      }
      rootTrack.captionConfig.suppressedBindings.push(...groupTrack.cards.flatMap((card) => card.data.binding ? [card.data.binding] : []));
    }
    for (const override of stored.overrides) {
      if (!coveredOverrides.has(override.id)) {
        const authoredRow = index.itemsById.get(override.id);
        if (authoredRow) recoverAuthoredCaptionRow(
          tracks,
          authoredRow,
          snapshot,
          options,
          // Unmatched saved plans can be superseded edits when presentation still resolves.
          !lanes.length && Array.isArray(authoredRow.cuePlan?.cues) ? captionCuePlanFromItem(authoredRow) ?? void 0 : void 0
        );
      }
    }
  }
  applyLegacyCaptionWordEdits(tracks, snapshot, options, index);
  for (const item of live) {
    for (const [key, value] of Object.entries(item.pageStyleOverrides ?? {})) {
      if (coveredPageOverrides.has(`${item.id}:${key}`)) continue;
      const occurrences = key.match(/^[^|]+\|([a-f0-9-]{36}):[^|]+\.\.([a-f0-9-]{36}):[^|]+$/i);
      const missingOccurrences = occurrences && !index.mediaById.has(occurrences[1]) && !index.mediaById.has(occurrences[2]);
      const owner = tracks.find((track) => JSON.parse(track.key)[0] === (item.parentCaptionItemId ?? item.id));
      if (!owner) {
        options.onWarning?.({
          code: "unmatched-page-style",
          legacyId: item.id
        });
        continue;
      }
      if (!missingOccurrences) {
        options.onWarning?.({
          code: "unmatched-page-style",
          legacyId: item.id
        });
        continue;
      }
      (owner.captionConfig.archivedPageOverrides ??= []).push({
        appearance: jsonDocument(value),
        legacyOwnerId: item.id,
        pageKey: key,
        reason: "missing-source-occurrence"
      });
    }
  }
  sanitizeLegacyCaptionTracks(tracks, options);
  detachUnavailableLegacySources(tracks, snapshot, options);
  return {
    captionSettings: {
      enabled: legacyCaptionEnabled(snapshot, !programs.length || programs[0].preset !== "none")
    },
    complete: true,
    issues: [],
    resolver: {
      kind: snapshot.format,
      revision: CAPTION_TRACK_LEGACY_CONVERTER_REVISION
    },
    sourceFingerprint,
    sourceSnapshot: snapshot,
    timelineId: snapshot.timeline.id,
    tracks
  };
}
function detachUnavailableLegacySources(tracks, snapshot, options) {
  const media = new Map(snapshot.media.map((item) => [item.id, item]));
  for (const track of tracks) {
    const source = track.captionConfig.source;
    if (!source) continue;
    const missingSelectedItem = !!source.itemId && !media.has(source.itemId);
    let detached = false;
    for (const card of track.cards) {
      const binding = card.data.binding;
      if (!binding) continue;
      const unavailable = missingSelectedItem || binding.anchors.some((anchor) => {
        const id = anchor.media?.id ?? anchor.itemId;
        if (!id) return false;
        const current = media.get(id);
        const assetId = anchor.media?.assetId ?? anchor.assetId;
        return !current || !!assetId && current.assetId !== assetId;
      });
      if (!unavailable) continue;
      card.data.referenceAnchors ??= binding.anchors;
      card.data.binding = null;
      detached = true;
    }
    if (missingSelectedItem || detached && track.cards.every((card) => !card.data.binding)) {
      track.captionConfig.source = null;
      track.captionConfig.suppressedBindings = [];
    } else if (detached) {
      track.captionConfig.suppressedBindings = track.cards.flatMap((card) => card.data.hidden && card.data.binding ? [card.data.binding] : []);
    }
    if (detached || track.captionConfig.source === null) options.onWarning?.({
      code: "detached-unavailable-source",
      legacyId: track.key
    });
  }
}
function appearance(item) {
  return jsonDocument({
    captionStyle: item.captionStyle,
    captionTemplateKey: item.captionTemplateKey,
    code: item.code,
    fadeInDurationInSeconds: item.fadeInDurationInSeconds,
    fadeOutDurationInSeconds: item.fadeOutDurationInSeconds,
    fontFallbacks: item.fontFallbacks,
    fontFamily: item.fontFamily,
    fontFamilyOverride: item.fontFamilyOverride,
    height: item.height,
    left: item.left,
    motionGraphicProperties: item.motionGraphicProperties,
    motionGraphicPropertyOverrides: item.motionGraphicPropertyOverrides,
    opacity: item.opacity,
    paginationOverride: item.paginationOverride,
    presentationOverride: item.presentationOverride,
    rotation: item.rotation,
    tokenStyleSpans: item.tokenStyleSpans,
    top: item.top,
    width: item.width
  });
}
function attachGenerationBaselines(input, snapshot, captureOnOpen = false) {
  const dependencies = snapshot.dependencies;
  const hasInputs = Array.isArray(dependencies?.sourceInputs?.tracks) && Array.isArray(dependencies?.sourceInputs?.words);
  if (hasInputs || captureOnOpen) {
    const baseline = createCaptionMigrationGenerationBaselineResolver({
      ...snapshot.timeline,
      media: snapshot.media,
      tracks: hasInputs ? dependencies.sourceInputs.tracks : [],
      words: hasInputs ? dependencies.sourceInputs.words : []
    });
    for (const track of input.tracks) {
      if (!track.captionConfig.source) continue;
      const resolved = baseline({
        pagination: track.captionConfig.appearance.paginationOverride,
        source: track.captionConfig.source
      });
      track.captionConfig.migrationBaseline = hasInputs ? resolved : {
        ...resolved,
        requiresRebase: true
      };
    }
  }
  return input;
}
function convertLane(lane, program, source, defaults, overridesById, visibleKeys, covered, snapshot, coveredPageOverrides, index) {
  const cue = lane.cue;
  cue.overrideIds.forEach((id) => covered.add(id));
  const authored = cue.overrideIds.flatMap((id) => {
    const override2 = overridesById.get(id);
    return override2 ? [override2] : [];
  });
  const effectiveSource = buildProgramCaptionPresentationItem(program, lane);
  const cardFields = getCanonicalCaptionCardStorageFields({
    after: cue,
    authoritativeCanonicalFields: existingCaptionCanonicalAuthorities(cue),
    base: effectiveSource,
    dimensions: snapshot.timeline
  });
  if (cardFields.tokenStyleSpans) {
    cardFields.tokenStyleSpans = cardFields.tokenStyleSpans.flatMap((span) => {
      if (span.sourceTokenIds?.length || span.tokenIds?.length) return [span];
      const line = cue.lines[span.lineIndex];
      if (!line || !captionInlineStyleSpanMatchesLine(captionTokenStyleSpanToInlineStyleSpan(span), line, span.lineIndex)) return [];
      const offsets = resolveCaptionInlineStyleSpanOffsets(span, line.text);
      if (!offsets) return [];
      const ranges = resolveCaptionLineTokenRanges(line);
      const tokens2 = (line.tokens ?? []).filter((_, index2) => {
        const range = ranges[index2];
        return range && range.end > offsets.startOffset && range.start < offsets.endOffset;
      });
      const sourceTokenIds = [...new Set(tokens2.flatMap((token) => token.sourceTokenIds ?? []))];
      const tokenIds = tokens2.flatMap((token) => token.id ? [token.id] : []);
      return sourceTokenIds.length || tokenIds.length ? [{
        ...span,
        ...offsets,
        sourceTokenIds: sourceTokenIds.length ? sourceTokenIds : void 0,
        tokenIds: tokenIds.length ? tokenIds : void 0
      }] : [];
    });
  }
  const override = jsonDocument(cardFields);
  for (const key of Object.keys(override)) {
    if (override[key] == null) delete override[key];
  }
  if (!cue.code?.trim()) delete override.code;
  const renderer = resolveCaptionMotionGraphic({
    cue,
    program,
    source: lane.source
  });
  if (renderer?.kind === "code" && (cue.code?.trim() || renderer.ownerId !== defaults.codeOwnerId)) Object.assign(override, {
    code: renderer.code,
    codeOwnerId: renderer.ownerId,
    motionGraphicProperties: renderer.properties ?? null
  });
  if (cue.layoutOverride) Object.assign(override, cue.layoutOverride);
  const geometry = resolveCaptionLayoutOverrideGeometry({
    height: defaults.height ?? program.height,
    layoutOverride: cue.layoutOverride,
    left: defaults.left ?? program.left,
    top: defaults.top ?? program.top,
    width: defaults.width ?? program.width
  });
  for (const key of ["height", "left", "top", "width"]) {
    if (geometry[key] !== defaults[key]) override[key] = geometry[key];
  }
  const tokens = cue.lines.flatMap((line) => line.tokens ?? []);
  const spans = /* @__PURE__ */ new Set([cue.key]);
  if (tokens.length) {
    for (const ids of [tokens.map((token) => token.id), tokens.flatMap((token) => token.sourceTokenIds ?? [])]) {
      if (ids[0] && ids.at(-1)) {
        spans.add(`${ids[0]}..${ids.at(-1)}`);
        spans.add(`${lane.sourceId}|${ids[0]}..${ids.at(-1)}`);
      }
    }
  }
  const owners = [.../* @__PURE__ */ new Set([program.id, ...cue.overrideIds])].map((id) => index.itemsById.get(id)).filter((item) => item != null).sort((a, b) => index.itemOrder.get(a.id) - index.itemOrder.get(b.id));
  for (const owner of owners) {
    const pageStyles = index.pageStylesByOwner.get(owner.id);
    const matchingStyles = [...spans].flatMap((key) => {
      const entry = pageStyles?.get(key);
      return entry ? [{
        key,
        ...entry
      }] : [];
    }).sort((a, b) => Number(a.key.includes("|")) - Number(b.key.includes("|")) || a.order - b.order);
    for (const {
      key,
      value
    } of matchingStyles) {
      coveredPageOverrides.add(`${owner.id}:${key}`);
      if (snapshot.format === "production-baseline") {
        Object.assign(override, appearance({
          ...effectiveSource,
          ...value,
          ...canonicalizeCaptionProgramStyle({
            ...effectiveSource,
            ...value,
            captionStyle: null
          }, snapshot.timeline)
        }));
      } else {
        for (const field of ["height", "width", "left", "top"]) if (value[field] != null) override[field] = value[field];
      }
    }
  }
  const autoMaxCharactersPerLine = getAspectCharBudget(snapshot.timeline.compositionWidth, snapshot.timeline.compositionHeight, isCjkDominant(cue.lines.map((line) => line.text).join("")));
  const wrapped = applyCaptionCardRenderWrapConstraints({
    ...effectiveSource,
    maxCharactersPerLine: effectiveSource.maxCharactersPerLine ?? autoMaxCharactersPerLine
  }, {
    autoMaxCharactersPerLine,
    cardWidth: override.width ?? defaults.width ?? effectiveSource.width,
    hasWidthOverride: cue.layoutOverride?.width != null,
    programWidth: program.width
  });
  override.paginationOverride = {
    ...override.paginationOverride,
    maxCharactersPerLine: wrapped.paginationOverride?.maxCharactersPerLine,
    maxLines: wrapped.paginationOverride?.maxLines
  };
  const anchors = cue.sourceAnchors.map((anchor) => {
    const media = anchor.media ?? index.mediaById.get(anchor.itemId ?? "");
    return media ? {
      ...anchor,
      media
    } : anchor;
  });
  const bindable = anchors.length > 0 && anchors.every((anchor) => !!(anchor.media?.id ?? anchor.itemId) && (!!anchor.sourceTokenIds?.length || Number.isFinite(anchor.sourceStartMs) && Number.isFinite(anchor.sourceEndMs) && anchor.sourceEndMs > anchor.sourceStartMs));
  return {
    data: {
      appearanceOverride: override,
      authoredFields: [...authored.some((entry) => entry.mask.segmentation || entry.mask.text && entry.mask.segmentation !== false) ? ["segmentation"] : [], ...authored.some((entry) => entry.mask.text || entry.mask.translation) ? ["text"] : [], ...cue.timingMode === "manual" || cue.overrideIds.some((id) => index.itemsById.get(id)?.dirtyFields?.timing) ? ["timing"] : []],
      fadeEnvelope: {
        durationInFrames: program.durationInFrames,
        fadeInDurationInSeconds: program.fadeInDurationInSeconds,
        fadeOutDurationInSeconds: program.fadeOutDurationInSeconds,
        from: program.from
      },
      ...anchors.length && !bindable ? {
        referenceAnchors: jsonDocument(anchors)
      } : {},
      binding: bindable ? {
        anchors: jsonDocument(anchors),
        sourceKey: captionTrackSourceKey(source)
      } : null,
      hidden: !visibleKeys.has(JSON.stringify([lane.sourceId, cue.key, cue.from, cue.durationInFrames])),
      lines: jsonDocument(cue.lines)
    },
    durationInFrames: cue.durationInFrames,
    from: cue.from,
    key: JSON.stringify([cue.key, cue.cueRef, cue.from, cue.durationInFrames])
  };
}
function jsonDocument(value) {
  return JSON.parse(JSON.stringify(value));
}
function legacyCaptionEnabled(snapshot, fallback) {
  const settings = snapshot.timeline.captionSettings;
  return typeof settings?.enabled === "boolean" ? settings.enabled : fallback;
}
function legacyProgram(snapshot, row, sourceRows) {
  const sourceRowInput = row.sourceScope?.sourceItemsVersion === 1 && !sourceRows.length ? {
    ...row,
    sourceScope: {
      ...row.sourceScope,
      sourceItemsVersion: void 0
    }
  } : row;
  let program = hydrateCaptionProgramSources(sourceRowInput, sourceRows);
  if (snapshot.format === "production-baseline") {
    program = normalizeSingleSourceCaptionProgram(program);
    const original = program;
    program = {
      ...program,
      ...canonicalizeCaptionProgramStyle(program, snapshot.timeline),
      sourceScope: program.sourceScope && {
        ...program.sourceScope,
        sources: program.sourceScope.sources?.map((source) => {
          const effective = buildLegacyCaptionCardSourceItem({
            ...original,
            anchorScope: {
              sourceKey: source.id
            }
          });
          const canonical = canonicalizeCaptionProgramStyle(effective, snapshot.timeline);
          return {
            ...source,
            captionStyle: canonical.captionStyle,
            fontFallbacks: canonical.fontFallbacks,
            fontFamily: canonical.fontFamily,
            pagination: canonical.paginationOverride,
            presentation: canonical.presentationOverride
          };
        })
      }
    };
  }
  return program;
}
function selector(source, program) {
  return jsonDocument({
    assetId: source.assetId,
    includeHiddenTracks: source.includeHiddenTracks ?? program.sourceScope?.includeHiddenTracks,
    includeMuted: source.includeMuted ?? program.sourceScope?.includeMuted,
    itemId: source.itemId,
    speakerId: source.speakerId,
    trackId: source.trackId,
    variant: source.variant ?? program.sourceScope?.variant
  });
}
function withStoredSources(program, cues) {
  if (program.sourceScope?.sources?.length) return program;
  const sources = /* @__PURE__ */ new Map();
  for (const cue of cues) {
    for (const line of cue.lines) {
      const sourceId = line.sourceId ?? cue.sourceAnchors[0]?.sourceId ?? "timeline";
      const anchor = cue.sourceAnchors.find((entry) => entry.sourceId === sourceId) ?? cue.sourceAnchors[0];
      sources.set(sourceId, {
        id: sourceId,
        trackId: program.trackId ?? anchor?.trackId ?? null,
        variant: line.variant ?? program.sourceScope?.variant
      });
    }
  }
  if (!sources.size) sources.set("timeline", {
    id: "timeline",
    trackId: program.trackId
  });
  return {
    ...program,
    sourceScope: {
      ...program.sourceScope,
      mode: "explicit",
      sources: [...sources.values()]
    }
  };
}
function detectCaptionLegacyFormat(rows) {
  return rows.some((row) => row.deletedAt == null && (row.captionRole === "source" || typeof row.sourceScope === "object" && row.sourceScope !== null && "sourceItemsVersion" in row.sourceScope && row.sourceScope.sourceItemsVersion === 1)) ? "source-restructure" : "production-baseline";
}
function isLegacyCaptionOverlay(row) {
  return row.deletedAt == null && (row.captionRole == null || row.captionRole === "legacy") && row.lines == null;
}
function recoverableLegacyOverlayId(row) {
  const scope = row.sourceScope;
  const sources = scope?.sources;
  if (isLegacyCaptionOverlay(row) && typeof row.id === "string" && row.parentCaptionItemId == null && row.cuePlan == null && row.preset !== "none" && Array.isArray(sources) && sources.length > 0 && captionSourceScopeMode(scope ?? null) === "explicit") return row.id;
  return null;
}
function selectLegacyOverlayProgramId(rows) {
  if (rows.some((row) => row.deletedAt == null && row.captionRole === "program")) return null;
  const overlay = rows.find(isLegacyCaptionOverlay);
  return overlay ? recoverableLegacyOverlayId(overlay) : null;
}
function legacyCaptionTopologyInput(rows, {
  overlayProgramId = selectLegacyOverlayProgramId(rows.captionItems)
} = {}) {
  const format = detectCaptionLegacyFormat(rows.captionItems);
  const timelineTrackIds = new Set(rows.tracks.filter((track) => track.timelineId === rows.timeline.id).map((track) => track.id));
  const captionItems = rows.captionItems.map((row) => {
    const baseline = format === "production-baseline" || row.captionRole == null || row.captionRole === "legacy" || row.captionRole === "materialized";
    const template = row.captionTemplateKey ?? (baseline && row.preset !== "none" ? row.preset : null) ?? DEFAULT_CAPTION_PRESET;
    const preset = getPresetConfigOrNull(typeof template === "string" ? template : null) ?? getPresetConfigOrNull(DEFAULT_CAPTION_PRESET);
    const view = {
      ...row,
      align: row.align ?? preset.align,
      captionRole: overlayProgramId !== null && row.id === overlayProgramId ? "program" : row.captionRole,
      captionTemplateKey: row.captionTemplateKey ?? (baseline && row.preset !== "none" ? row.preset : null),
      color: row.color ?? preset.color,
      decorationSlot: row.decorationSlot ?? preset.decorationSlot ?? null,
      direction: row.direction ?? "ltr",
      displayMode: row.displayMode ?? preset.displayMode ?? "single",
      fontFallbacks: row.fontFallbacks ?? preset.fontFallbacks ?? null,
      fontSize: row.fontSize ?? preset.fontSize,
      fontStyle: {
        variant: row.fontStyleVariant ?? preset.fontVariant,
        weight: row.fontStyleWeight ?? preset.fontWeight
      },
      hidePunctuation: row.hidePunctuation ?? false,
      highlightBackground: row.highlightBackground ?? preset.highlightBackground ?? null,
      highlightColor: row.highlightColor ?? preset.highlightColor,
      highlightColors: row.highlightColors ?? preset.highlightColors ?? null,
      highlightUnit: row.highlightUnit ?? null,
      letterSpacing: row.letterSpacing ?? preset.letterSpacing,
      lineHeight: row.lineHeight ?? preset.lineHeight,
      maxLines: row.maxLines ?? CAPTION_MAX_LINES_AUTO,
      normalBackground: row.normalBackground ?? preset.normalBackground ?? null,
      preset: row.preset === "none" ? "none" : template,
      stackedActiveOnTop: row.stackedActiveOnTop ?? preset.stackedActiveOnTop ?? false,
      stackedGap: row.stackedGap ?? preset.stackedGap ?? null,
      stackedLineTiltDeg: row.stackedLineTiltDeg ?? preset.stackedLineTiltDeg ?? null,
      strokeColor: row.strokeColor ?? preset.strokeColor,
      strokeWidth: row.strokeWidth ?? preset.strokeWidth,
      textShadow: row.textShadow ?? preset.textShadow,
      textTransform: row.textTransform ?? preset.textTransform,
      type: "captions",
      wordGlow: row.wordGlow ?? preset.wordGlow ?? null
    };
    return {
      ...view,
      deletedAt: row.deletedAt == null ? null : row.deletedAt,
      timelineId: row.timelineId ?? (timelineTrackIds.has(row.trackId) ? rows.timeline.id : null)
    };
  });
  return {
    captionItems,
    cueChunks: rows.cueChunks,
    dependencies: rows.dependencies ?? null,
    format,
    media: webCaptionMediaOccurrences([...rows.audioItems, ...rows.videoItems].map((item) => ({
      ...item,
      playbackRate: item.playbackRate ?? 1
    })), rows.timeline.fps),
    timeline: rows.timeline,
    translationChunks: rows.translationChunks,
    wordOverrides: rows.wordOverrides
  };
}
function migrateCloudLegacyCaptionRows(rows) {
  const tracks = [];
  const items = [];
  const data = rows.legacyCaptions;
  if (data && (data.version !== 1 || [data.captionItems, data.cueChunks, data.translationChunks, data.wordOverrides, data.translationWords].some((family) => !Array.isArray(family)))) throw new CloudProjectConversionError("Cloud legacy caption snapshot is incomplete; no local project was written");
  const timelines = rows.timelines.map((timeline) => {
    if (timeline.captionTopologyVersion === 2) return timeline;
    const timelineTracks = rows.tracks.filter((track) => track.timelineId === timeline.id);
    const trackIds = new Set(timelineTracks.map((track) => track.id));
    if (!data || data.version !== 1) {
      if (rows.items.captions.some((item) => item.timelineId === timeline.id || item.trackId && trackIds.has(item.trackId))) throw new CloudProjectConversionError("Cloud legacy caption snapshot is incomplete; no local project was written");
      return timeline;
    }
    const captionItems = data.captionItems.filter((item) => item.timelineId === timeline.id || typeof item.trackId === "string" && trackIds.has(item.trackId));
    const captionItemIds = new Set(captionItems.map((item) => item.id));
    if (!captionItems.length) return timeline;
    try {
      const migrated = convertLegacyCaptionTrackDocument(legacyCaptionTopologyInput({
        timeline,
        tracks: timelineTracks,
        captionItems,
        audioItems: rows.items.audio.filter((item) => trackIds.has(item.trackId)),
        videoItems: rows.items.video.filter((item) => trackIds.has(item.trackId)),
        cueChunks: data.cueChunks.filter((chunk) => chunk.timelineId === timeline.id),
        translationChunks: data.translationChunks.filter((chunk) => chunk.timelineId === timeline.id),
        wordOverrides: data.wordOverrides.filter((word) => captionItemIds.has(word.captionsItemId)),
        dependencies: {
          sourceInputs: {
            tracks: timelineTracks,
            words: [...rows.transcription.words, ...data.translationWords]
          }
        }
      }));
      if (!migrated.topology.items.length && captionItems.some((item) => {
        if (item.deletedAt != null || item.captionRole === "source") return false;
        const plan = item.cuePlan;
        return Array.isArray(item.lines) && item.lines.length > 0 || (plan?.cues?.length ?? 0) > 0 || (plan?.expectedChunkCount ?? 0) > 0 || plan?.expectedChunkCount !== 0 && !!(item.activeCueGenerationHash || item.sourceHash);
      })) throw new Error("No saved captions could be recovered from the legacy snapshot");
      tracks.push(...migrated.topology.tracks);
      items.push(...migrated.topology.items);
      return {
        ...timeline,
        captionTopologyVersion: 2,
        captionSettings: migrated.captionSettings
      };
    } catch (cause) {
      throw new CloudProjectConversionError(`Cloud legacy caption migration failed for timeline ${timeline.id}: ${cause instanceof Error ? cause.message : String(cause)}`, void 0, {
        cause
      });
    }
  });
  return {
    ...rows,
    timelines,
    tracks: [...rows.tracks, ...tracks],
    items: {
      ...rows.items,
      captionItems: [...rows.items.captionItems ?? [], ...items]
    }
  };
}
function deriveTimelineClipLinks(items) {
  const itemIds = /* @__PURE__ */ new Set();
  const links = /* @__PURE__ */ new Map();
  for (const item of items) {
    if (itemIds.has(item.id)) {
      throw new Error(`Duplicate timeline item ID: ${item.id}`);
    }
    itemIds.add(item.id);
    if (!item.mediaLinkId) continue;
    const members = links.get(item.mediaLinkId) ?? [];
    members.push(item.id);
    links.set(item.mediaLinkId, members);
  }
  return [...links].flatMap(([id, members]) => members.length > 1 ? [{
    id,
    itemIds: members
  }] : []);
}
const IDENTITY_CUBE = "LUT_1D_SIZE 2\n0 0 0\n1 1 1\n";
const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
function decodeEmbeddedLut(value) {
  if (value === null || value === "") return IDENTITY_CUBE;
  if (typeof value !== "string" || !value.startsWith("data:")) throw new Error("LUT import requires embedded LUT data.");
  const comma = value.indexOf(",");
  if (comma < 0) throw new Error("LUT data URL has no payload.");
  const payload = value.slice(comma + 1);
  const text = value.slice(0, comma).endsWith(";base64") ? new TextDecoder("utf-8", {
    fatal: true
  }).decode(Uint8Array.from(atob(payload), (character) => character.charCodeAt(0))) : decodeURIComponent(payload);
  if (!text.trim()) throw new Error("LUT data is empty.");
  return text;
}
function readLegacyLutProperties(value) {
  if (!Array.isArray(value)) throw new Error("LUT asset has no properties.");
  const properties = value.filter(isRecord).map(({
    name,
    ...property
  }) => ({
    ...property,
    key: property.key ?? name
  }));
  const lut = properties.find((property) => property.type === "lut" || property.key === "lut");
  if (!lut || typeof lut.key !== "string") throw new Error("LUT asset has no LUT source property.");
  return {
    key: lut.key,
    source: decodeEmbeddedLut(lut.defaultValue),
    properties: assetPropertiesSchema.parse(properties.filter((property) => property !== lut))
  };
}
function lutSourceFormat(asset) {
  return asset.type === "pixel-effect" && isRecord(asset.runtime) && asset.runtime.kind === "lut" ? "cube" : void 0;
}
function convertCloudProjectRowsToMemoryProjectModel(rows, convertedAssetIds) {
  if (rows.timelines.some((timeline) => timeline.captionTopologyVersion === 2) && !Array.isArray(rows.items.captionItems)) throw new CloudProjectConversionError("Cloud caption-track snapshot is incomplete; no local project was written");
  const rawTracks = new Map(rows.tracks.map((track) => [track.id, track]));
  const rawTimelines = new Map(rows.timelines.map((timeline) => [timeline.id, timeline]));
  if (rows.tracks.some((track) => track.trackType === "caption" && rawTimelines.get(track.timelineId)?.captionTopologyVersion !== 2) || rows.items.captionItems?.some((item) => rawTracks.get(item.trackId)?.trackType !== "caption")) throw new CloudProjectConversionError("Cloud caption-track snapshot has invalid ownership; no local project was written");
  rows = ensureImportableTimeline(rows);
  rows = migrateCloudLegacyCaptionRows(rows);
  rows = sanitizeCloudProjectRowsForPartialImport(rows);
  const memoryAssets = convertAssets(rows.project.id, rows.assets);
  const importCaptionTemplate = createCloudCaptionTemplateImporter(rows.project.id, memoryAssets);
  for (const row of Object.values(rows.assets).flat()) convertedAssetIds?.set(row.id, canonicalizeCloudBuiltinAssetId(row.id));
  const assetIds = new Set(memoryAssets.map((asset) => asset.id));
  const requireAsset = (assetId, owner) => {
    if (!assetIds.has(assetId)) {
      throw new CloudProjectConversionError(`${owner} references missing Asset ${assetId}`, {
        reason: "missing_asset",
        missingAssetId: assetId,
        reference: owner
      });
    }
    return assetId;
  };
  const frameRate = rows.timelines[0]?.fps ?? TIMELINE_FRAME_RATE;
  const sourceTokenAssetIds = new Map(rows.transcription.words.map((word) => [word.id, word.parentAssetId]));
  const usedCaptionTokenIds = /* @__PURE__ */ new Set();
  const usedCaptionStyleRangeIds = /* @__PURE__ */ new Set();
  const timelines = rows.timelines.map((timeline) => {
    const sourceRemap = {
      trackIds: /* @__PURE__ */ new Map(),
      itemIds: /* @__PURE__ */ new Map()
    };
    const converted = convertTimeline(rows, timeline, requireAsset, frameRate, sourceRemap);
    if (timeline.captionTopologyVersion !== 2) return converted;
    for (const track of rows.tracks.filter((track2) => track2.trackType === "caption" && track2.timelineId === timeline.id)) {
      const source = track.captionConfig?.source;
      if (source?.trackId && rows.tracks.find((candidate) => candidate.id === source.trackId)?.timelineId !== timeline.id) throw new CloudProjectConversionError("Cloud caption source ownership is invalid");
    }
    return importCloudCaptionTrackTopology({
      importCaptionTemplate,
      sourceTokenAssetIds,
      usedTokenIds: usedCaptionTokenIds,
      usedStyleRangeIds: usedCaptionStyleRangeIds,
      sourceRemap,
      enabled: timeline.captionSettings && typeof timeline.captionSettings === "object" && !Array.isArray(timeline.captionSettings) && typeof Reflect.get(timeline.captionSettings, "enabled") === "boolean" ? Reflect.get(timeline.captionSettings, "enabled") : true,
      fps: timeline.fps,
      timelineFrameRate: frameRate,
      timeline: converted,
      topology: {
        tracks: rows.tracks.filter((track) => track.timelineId === timeline.id && track.trackType === "caption"),
        items: (rows.items.captionItems ?? []).filter((item) => rows.tracks.some((track) => track.id === item.trackId && track.timelineId === timeline.id))
      }
    });
  }).sort((left, right) => left.order - right.order || left.id.localeCompare(right.id));
  if (timelines.length === 0) {
    throw new CloudProjectConversionError("Project has no Timeline");
  }
  for (const timeline of timelines) {
    const item = timeline.captions;
    if (!item || memoryAssets.some((asset) => asset.id === item.assetId)) continue;
    memoryAssets.push({
      id: item.assetId,
      type: "captions",
      duration: convertNumberToMicroseconds(0),
      filename: `${item.assetId}.json`,
      folderId: null,
      hidden: false,
      mimeType: "application/json",
      name: item.assetId,
      path: "",
      projectId: rows.project.id,
      sizeBytes: 0,
      sortOrder: 0
    });
  }
  installReferencedBuiltinAssets(memoryAssets, timelines);
  const folders = convertMediaPoolEntries(memoryAssets, rows.mediaPoolEntries);
  const timelineId = timelines[0].id;
  const transcriptionSpeakers = rows.transcription.speakers.map((speaker, index) => ({
    id: index + 1,
    name: speaker.name
  }));
  const transcriptionSpeakerIdByCloudId = new Map(rows.transcription.speakers.map((speaker, index) => [speaker.id, index + 1]));
  const project = {
    assets: Object.fromEntries(memoryAssets.map((asset) => [asset.id, asset])),
    description: rows.project.description ?? null,
    frameRate,
    folders,
    name: rows.project.name,
    nextTranscriptionSpeakerId: transcriptionSpeakers.length + 1,
    projectId: rows.project.id,
    readOnly: false,
    schemaVersion: STORED_PROJECT_MODEL_SCHEMA_VERSION,
    state: {
      activeCaptionCardId: null,
      activeCaptionTrackId: null,
      timelineId,
      interactionMode: "selection",
      isSnappingEnabled: true,
      selectedEffectIds: [],
      selectedGap: null,
      selectedItemIds: [],
      selectedTransitionId: null,
      timelineHeight: 0,
      zone: null
    },
    timelines: Object.fromEntries(timelines.map((timeline) => [timeline.id, timeline])),
    transcriptionAssets: convertTranscriptions(rows.transcription, assetIds, transcriptionSpeakerIdByCloudId),
    transcriptionSpeakers
  };
  materializeLutSelections(project, rows.assets.effect, convertedAssetIds);
  const integrityError = validateMemoryProjectIntegrity(project, void 0, {
    // Web projects can archive every Timeline. Preserve that author state on
    // import while keeping the stricter rule on Desktop editing operations.
    allowAllTimelinesHidden: true
  });
  if (integrityError) {
    throw new CloudProjectConversionError(`Cloud Project cannot be persisted locally: ${integrityError}`);
  }
  return project;
}
function convertMediaPoolEntries(assets, entries) {
  const sorted = [...entries].sort((left, right) => left.sortKey.localeCompare(right.sortKey) || left.id.localeCompare(right.id));
  const folderEntries = sorted.filter((entry) => entry.kind === "folder");
  const folderIds = new Set(folderEntries.map((entry) => entry.id));
  const folders = Object.fromEntries(folderEntries.map((entry, index) => [entry.id, {
    folderId: entry.parentId && folderIds.has(entry.parentId) ? entry.parentId : null,
    id: entry.id,
    name: entry.name,
    sortOrder: index
  }]));
  const assetEntries = new Map(sorted.flatMap((entry, index) => entry.kind === "asset" && entry.assetId ? [[entry.assetId, {
    entry,
    sortOrder: index
  }]] : []));
  for (const asset of assets) {
    const located = assetEntries.get(asset.id);
    if (!located) continue;
    asset.folderId = located.entry.parentId && folderIds.has(located.entry.parentId) ? located.entry.parentId : null;
    asset.name = located.entry.name;
    asset.sortOrder = located.sortOrder;
  }
  return folders;
}
function ensureImportableTimeline(rows) {
  if (rows.timelines.length > 0) return rows;
  return {
    ...rows,
    timelines: [{
      compositionHeight: 1080,
      compositionWidth: 1920,
      createdAt: rows.project.createdAt,
      fps: 30,
      hidden: false,
      id: `${rows.project.id}:recovered-timeline`,
      name: "Recovered Timeline",
      order: 0,
      originalAspectRatio: null,
      projectId: rows.project.id,
      updatedAt: rows.project.updatedAt
    }]
  };
}
function sanitizeCloudProjectRowsForPartialImport(rows) {
  const timelineIds = new Set(rows.timelines.map((timeline) => timeline.id));
  const tracks = rows.tracks.filter((track) => timelineIds.has(track.timelineId));
  const trackTypes = new Map(tracks.map((track) => [track.id, track.trackType]));
  const hasTrack = (trackId, type) => trackTypes.has(trackId) && (type == null || trackTypes.get(trackId) === type);
  const hasCaptionTrack = (item) => item.timelineId != null && timelineIds.has(item.timelineId) && item.trackId != null && hasTrack(item.trackId);
  const isCaptionProgram = (item) => item.captionRole === "program" && item.timelineId != null && timelineIds.has(item.timelineId) && (item.trackId == null || hasTrack(item.trackId));
  const captionProgramTimelines = new Map(rows.items.captions.filter(isCaptionProgram).map((item) => [item.id, item.timelineId]));
  const assetIds = {
    audio: new Set(rows.assets.audio.map((asset) => asset.id)),
    effect: new Set(rows.assets.effect.map((asset) => asset.id)),
    gif: new Set(rows.assets.gif.map((asset) => asset.id)),
    image: new Set(rows.assets.image.map((asset) => asset.id)),
    motionGraphic: new Set(rows.assets.motionGraphic.map((asset) => asset.id)),
    svg: new Set(rows.assets.svg.map((asset) => asset.id)),
    transition: new Set(rows.assets.transition.map((asset) => asset.id)),
    video: new Set(rows.assets.video.map((asset) => asset.id))
  };
  const allAssetIds = /* @__PURE__ */ new Set([...assetIds.audio, ...assetIds.gif, ...assetIds.image, ...assetIds.motionGraphic, ...assetIds.svg, ...assetIds.video]);
  const validEffectAsset = (id) => assetIds.effect.has(id) || isBuiltin(id) && id.slice("builtin:".length).trim().length > 0;
  const validTransitionAsset = (id) => {
    if (assetIds.transition.has(id)) return true;
    if (!isBuiltin(id)) return false;
    const canonical = canonicalizeCloudBuiltinAssetId(id);
    return findBuiltinAudioTransitionAsset(canonical) != null || findBuiltinPixelTransitionAsset(canonical) != null;
  };
  return {
    ...rows,
    items: {
      ...rows.items,
      audio: rows.items.audio.filter((item) => hasTrack(item.trackId, "audio") && (item.assetId != null && assetIds.audio.has(item.assetId) || item.videoAssetId != null && assetIds.video.has(item.videoAssetId))),
      captions: rows.items.captions.filter((item) => hasCaptionTrack(item) || isCaptionProgram(item) || item.captionRole === "override" && item.trackId == null && item.parentCaptionItemId != null && item.timelineId != null && captionProgramTimelines.get(item.parentCaptionItemId) === item.timelineId),
      effect: rows.items.effect.filter((item) => hasTrack(item.trackId, "video") && validEffectAsset(item.assetId)),
      gif: rows.items.gif.filter((item) => hasTrack(item.trackId, "video") && assetIds.gif.has(item.assetId)),
      image: rows.items.image.filter((item) => hasTrack(item.trackId, "video") && assetIds.image.has(item.assetId)),
      motionGraphic: rows.items.motionGraphic.filter((item) => hasTrack(item.trackId, "video") && assetIds.motionGraphic.has(item.assetId)),
      solid: rows.items.solid.filter((item) => hasTrack(item.trackId, "video")),
      svg: rows.items.svg.filter((item) => hasTrack(item.trackId, "video") && assetIds.svg.has(item.assetId)),
      text: rows.items.text.filter((item) => hasTrack(item.trackId, "video")),
      transition: rows.items.transition.filter((item) => hasTrack(item.trackId) && validTransitionAsset(item.assetId)),
      video: rows.items.video.filter((item) => hasTrack(item.trackId, "video") && assetIds.video.has(item.assetId))
    },
    markers: rows.markers.filter((marker) => timelineIds.has(marker.timelineId) && (marker.assetId == null || allAssetIds.has(marker.assetId))),
    tracks
  };
}
function convertAssets(projectId, rows) {
  const base = (id) => ({
    hidden: false,
    folderId: null,
    id,
    name: id,
    projectId,
    sortOrder: 0
  });
  const file = (row) => ({
    ...base(row.id),
    ...cloudAssetAttributes(row.metadata),
    filename: row.filename,
    mimeType: row.mimeType,
    name: stripFilenameExtension(row.filename),
    path: "",
    sizeBytes: row.size * 1024
  });
  return [...rows.audio.map((row) => ({
    ...file(row),
    duration: convertSecondsToMicroseconds(convertNumberToSeconds(row.durationInSeconds)),
    type: "audio"
  })), ...rows.video.map((row) => ({
    ...file(row),
    duration: convertSecondsToMicroseconds(convertNumberToSeconds(row.durationInSeconds)),
    fps: row.fps ?? null,
    hasAudio: row.hasAudioTrack,
    height: row.height,
    type: "video",
    width: row.width
  })), ...rows.image.map((row) => ({
    ...file(row),
    height: row.height,
    type: "image",
    width: row.width
  })), ...rows.gif.map((row) => ({
    ...file(row),
    duration: convertSecondsToMicroseconds(convertNumberToSeconds(row.durationInSeconds)),
    height: row.height,
    type: "gif",
    width: row.width
  })), ...rows.svg.map((row) => ({
    ...file(row),
    height: row.height,
    type: "svg",
    width: row.width
  })), ...rows.motionGraphic.map((row) => sanitizeConvertedAssetProperties({
    ...base(row.id),
    ...cloudAssetAttributes(row.metadata),
    code: row.code,
    description: row.description,
    duration: convertSecondsToMicroseconds(convertNumberToSeconds(row.durationInSeconds)),
    height: row.height,
    html: "",
    name: row.name,
    path: "",
    properties: normalizeCloudAssetProperties(row.properties),
    runtime: "remotion",
    type: "motion-graphic",
    width: row.width
  })), ...rows.effect.map((row) => {
    const id = canonicalizeCloudBuiltinAssetId(row.id);
    const builtin = findBuiltinPixelEffectAsset(id);
    const lut = row.category === "lut" ? readLegacyLutProperties(row.properties) : null;
    if (builtin && !lut) return builtin;
    if (lut) return {
      ...base(id),
      type: "lut",
      name: row.name,
      filename: `${row.name || id}.cube`,
      mimeType: "text/plain",
      sizeBytes: new TextEncoder().encode(lut.source).byteLength,
      path: "",
      code: lut.source
    };
    return sanitizeConvertedAssetProperties({
      ...base(id),
      code: row.code ?? null,
      description: row.description,
      name: row.name,
      path: "",
      properties: normalizeCloudAssetProperties(row.properties),
      type: "pixel-effect"
    });
  }), ...rows.transition.map((row) => {
    const id = canonicalizeCloudBuiltinAssetId(row.id);
    const builtin = findBuiltinPixelTransitionAsset(id);
    if (builtin) return builtin;
    return sanitizeConvertedAssetProperties({
      ...base(id),
      code: row.code ?? null,
      description: row.description,
      name: row.name,
      path: "",
      properties: normalizeCloudAssetProperties(row.properties),
      type: "pixel-transition"
    });
  })];
}
function materializeLutSelections(project, rows, convertedAssetIds) {
  for (const row of rows) {
    if (row.category !== "lut") continue;
    const asset = project.assets[canonicalizeCloudBuiltinAssetId(row.id)];
    if (!asset || asset.type !== "lut") continue;
    const lut = readLegacyLutProperties(row.properties);
    const sourceAssetId = asset.id;
    let resourceId = asset.id;
    if (asset.id.startsWith("builtin:")) {
      resourceId = crypto.randomUUID();
      delete project.assets[asset.id];
      project.assets[resourceId] = {
        ...asset,
        id: resourceId
      };
    }
    convertedAssetIds?.set(row.id, resourceId);
    const variants = /* @__PURE__ */ new Map([[lut.source, resourceId]]);
    const intensity = lut.properties.find((property) => property.key === "intensity");
    for (const timeline of Object.values(project.timelines)) {
      for (const effect of timeline.pixelEffects) {
        if (effect.assetId !== sourceAssetId) continue;
        const overrides = {
          ...effect.propertyOverrides
        };
        let selectedId = resourceId;
        if (Object.hasOwn(overrides, lut.key)) {
          const source = decodeEmbeddedLut(overrides[lut.key]);
          let id = variants.get(source);
          if (!id) {
            id = crypto.randomUUID();
            project.assets[id] = {
              ...asset,
              id,
              sizeBytes: new TextEncoder().encode(source).byteLength,
              code: source
            };
            variants.set(source, id);
          }
          selectedId = id;
          delete overrides[lut.key];
        }
        const amount = overrides.intensity ?? (intensity && "defaultValue" in intensity && typeof intensity.defaultValue === "number" ? intensity.defaultValue : 1);
        delete overrides.intensity;
        effect.assetId = "builtin:lut";
        effect.propertyOverrides = {
          ...overrides,
          lut: selectedId,
          intensity: amount
        };
      }
    }
  }
}
function sanitizeConvertedAssetProperties(asset) {
  if (asset.type !== "motion-graphic" && asset.type !== "pixel-effect" && asset.type !== "pixel-transition") {
    return asset;
  }
  if (!asset.properties) return asset;
  const properties = [];
  for (const property of asset.properties) {
    if (validateMemoryAssetProperties({
      ...asset,
      properties: [...properties, property]
    }) === null) properties.push(property);
  }
  return {
    ...asset,
    properties
  };
}
function cloudTrackAudioDucking(track) {
  if (track.role === "anchor") return {
    role: "anchor"
  };
  if (track.role !== "follower") return null;
  const routing = track.audioRouting;
  const finite = (value) => typeof value === "number" && Number.isFinite(value) ? value : void 0;
  const attackMs = finite(routing?.attackMs);
  const duckDepthDb = finite(routing?.duckDepthDb);
  const releaseMs = finite(routing?.releaseMs);
  return {
    role: "follower",
    ...attackMs === void 0 ? {} : {
      attackMs
    },
    ...duckDepthDb === void 0 ? {} : {
      duckDepthDb
    },
    ...releaseMs === void 0 ? {} : {
      releaseMs
    }
  };
}
function convertTimeline(rows, timeline, requireAsset, frameRate, sourceRemap) {
  const timelineTracks = rows.tracks.filter((track) => track.timelineId === timeline.id && track.trackType !== "caption").sort((left, right) => left.order - right.order);
  const tracks = new Map(timelineTracks.map((track) => [track.id, {
    audioDucking: cloudTrackAudioDucking(track),
    hidden: track.hidden,
    id: track.id,
    items: [],
    locked: track.locked ?? false,
    muted: track.muted,
    name: track.name ?? null,
    type: track.trackType === "audio" ? "audio" : "video"
  }]));
  const items = {};
  const extractedAudioLinks = [];
  const extractedAudioItemIds = /* @__PURE__ */ new Map();
  const soundTracks = /* @__PURE__ */ new Map();
  const addTracked = (row, item) => {
    const track = tracks.get(row.trackId);
    if (!track) {
      throw new CloudProjectConversionError(`Item ${row.id} references missing Track ${row.trackId}`);
    }
    items[row.id] = item;
    track.items.push(row.id);
  };
  const belongs = (row) => tracks.has(row.trackId);
  const timelineFrame = (frame) => convertSecondsToFrame(convertFrameToSeconds(convertNumberToFrame(frame), timeline.fps), frameRate);
  const timelineDurationFrames = (startFrame, durationFrames) => subtract(timelineFrame(add(convertNumberToFrame(startFrame), convertNumberToFrame(durationFrames))), timelineFrame(startFrame));
  const pixel = (row) => ({
    composite: {
      ...defaultComposite(),
      opacity: row.opacity
    },
    durationFrames: timelineDurationFrames(row.from, row.durationInFrames),
    fadeInDurationFrames: convertSecondsToFrame(convertNumberToSeconds(row.fadeInDurationInSeconds), frameRate),
    fadeOutDurationFrames: convertSecondsToFrame(convertNumberToSeconds(row.fadeOutDurationInSeconds), frameRate),
    id: row.id,
    startFrame: timelineFrame(row.from),
    transform: {
      enabled: true,
      height: row.height,
      left: row.left,
      rotation: row.rotation,
      top: row.top,
      width: row.width
    }
  });
  for (const row of rows.items.audio.filter(belongs)) {
    const assetId = required(row.assetId ?? row.videoAssetId, `Audio Item ${row.id} assetId`);
    addTracked(row, {
      assetId: requireAsset(assetId, `Audio Item ${row.id}`),
      audioPitchMode: "preservePitch",
      volume: {
        ...defaultVolume(),
        level: row.decibelAdjustment
      },
      durationFrames: timelineDurationFrames(row.from, row.durationInFrames),
      fadeInDurationFrames: convertSecondsToFrame(convertNumberToSeconds(row.audioFadeInDurationInSeconds), frameRate),
      fadeOutDurationFrames: convertSecondsToFrame(convertNumberToSeconds(row.audioFadeOutDurationInSeconds), frameRate),
      id: row.id,
      speed: {
        enabled: true,
        mode: "constant",
        rate: row.playbackRate
      },
      sourceIn: secondsToUs(row.audioStartFromInSeconds),
      startFrame: timelineFrame(row.from),
      type: "audio"
    });
  }
  for (const row of rows.items.video.filter(belongs)) {
    addTracked(row, {
      ...pixel(row),
      ...crop(row),
      assetId: requireAsset(row.assetId, `Video Item ${row.id}`),
      speed: {
        enabled: true,
        mode: "constant",
        rate: row.playbackRate
      },
      sourceIn: secondsToUs(row.videoStartFromInSeconds),
      type: "video"
    });
    const cloudSource = rows.assets.video.find((asset) => asset.id === row.assetId);
    const sourceFacts = readSourceManifest(cloudSource?.metadata);
    if (row.audioDetached || sourceFacts?.audioChannels === null && sourceFacts.audioCodec === null) continue;
    let soundTrack = soundTracks.get(row.trackId);
    if (!soundTrack) {
      const pictureTrack = tracks.get(row.trackId);
      soundTrack = {
        ...pictureTrack,
        id: crypto.randomUUID(),
        items: [],
        type: "audio",
        hidden: false,
        muted: pictureTrack.muted || pictureTrack.hidden
      };
      soundTracks.set(row.trackId, soundTrack);
      tracks.set(soundTrack.id, soundTrack);
      sourceRemap.trackIds.set(row.trackId, soundTrack.id);
    }
    const audioId = crypto.randomUUID();
    addTracked({
      id: audioId,
      trackId: soundTrack.id
    }, {
      id: audioId,
      type: "audio",
      assetId: requireAsset(row.assetId, `Video Item ${row.id}`),
      audioPitchMode: "preservePitch",
      volume: {
        ...defaultVolume(),
        level: row.decibelAdjustment ?? 0
      },
      startFrame: timelineFrame(row.from),
      durationFrames: timelineDurationFrames(row.from, row.durationInFrames),
      sourceIn: secondsToUs(row.videoStartFromInSeconds),
      speed: {
        enabled: true,
        mode: "constant",
        rate: row.playbackRate
      },
      fadeInDurationFrames: convertSecondsToFrame(convertNumberToSeconds(row.audioFadeInDurationInSeconds ?? 0), frameRate),
      fadeOutDurationFrames: convertSecondsToFrame(convertNumberToSeconds(row.audioFadeOutDurationInSeconds ?? 0), frameRate)
    });
    extractedAudioItemIds.set(row.id, audioId);
    sourceRemap.itemIds.set(row.id, audioId);
    extractedAudioLinks.push({
      id: crypto.randomUUID(),
      itemIds: [row.id, audioId]
    });
  }
  for (const row of rows.items.image.filter(belongs)) {
    addTracked(row, {
      ...pixel(row),
      ...crop(row),
      assetId: requireAsset(row.assetId, `Image Item ${row.id}`),
      type: "image"
    });
  }
  for (const row of rows.items.gif.filter(belongs)) {
    addTracked(row, {
      ...pixel(row),
      ...crop(row),
      assetId: requireAsset(row.assetId, `GIF Item ${row.id}`),
      speed: {
        enabled: true,
        mode: "constant",
        rate: row.playbackRate
      },
      sourceIn: secondsToUs(row.gifStartFromInSeconds),
      type: "gif"
    });
  }
  for (const row of rows.items.svg.filter(belongs)) {
    addTracked(row, {
      ...pixel(row),
      ...crop(row),
      assetId: requireAsset(row.assetId, `SVG Item ${row.id}`),
      type: "svg"
    });
  }
  for (const row of rows.items.motionGraphic.filter(belongs)) {
    addTracked(row, {
      ...pixel(row),
      assetId: requireAsset(row.assetId, `Motion Graphic Item ${row.id}`),
      attributeOverrides: null,
      crop: {
        ...defaultCrop(),
        bottom: 0,
        left: 0,
        right: 0,
        top: 0
      },
      keepAspectRatio: row.keepAspectRatio ?? true,
      playbackRate: 1,
      propertyOverrides: jsonObjectOrNull(row.propertyOverrides),
      type: "motion-graphic"
    });
  }
  for (const row of rows.items.solid.filter(belongs)) {
    addTracked(row, {
      ...pixel(row),
      composite: {
        ...defaultComposite(),
        opacity: row.opacity,
        borderRadius: row.borderRadius
      },
      color: row.color,
      keepAspectRatio: row.keepAspectRatio,
      type: "solid"
    });
  }
  for (const row of rows.items.text.filter(belongs)) {
    addTracked(row, {
      ...pixel(row),
      align: row.align,
      background: row.background,
      color: row.color,
      direction: row.direction,
      fontFamily: row.fontFamily,
      fontSize: row.fontSize,
      fontStyle: {
        variant: row.fontStyleVariant,
        weight: row.fontStyleWeight
      },
      letterSpacing: row.letterSpacing,
      lineHeight: row.lineHeight,
      resizeOnEdit: row.resizeOnEdit,
      strokeColor: row.strokeColor,
      strokeWidth: row.strokeWidth,
      text: row.text,
      type: "text"
    });
  }
  for (const track of tracks.values()) {
    track.items.sort((left, right) => (items[left]?.startFrame ?? 0) - (items[right]?.startFrame ?? 0) || left.localeCompare(right));
  }
  const effects = rows.items.effect.filter(belongs).map((row) => ({
    assetId: isBuiltin(row.assetId) ? canonicalizeCloudBuiltinAssetId(row.assetId) : requireAsset(row.assetId, `Effect ${row.id}`),
    durationFrames: timelineDurationFrames(row.trackBoundFrom, row.trackBoundDurationInFrames),
    enabled: row.enabled,
    id: row.id,
    propertyOverrides: jsonObject(row.propertyOverrides),
    sortOrder: row.sortOrder ?? 0,
    startFrame: timelineFrame(row.trackBoundFrom),
    target: row.targetItemId ? {
      itemId: row.targetItemId,
      kind: "item"
    } : {
      kind: "track",
      trackId: row.trackId
    },
    trackId: row.trackId,
    type: "pixel-effect"
  }));
  const transitions = rows.items.transition.filter(belongs).map((row) => {
    const assetId = isBuiltin(row.assetId) ? canonicalizeCloudBuiltinAssetId(row.assetId) : requireAsset(row.assetId, `Transition ${row.id}`);
    const isAudioTransition = isBuiltinAudioTransitionId$1(assetId);
    return {
      assetId,
      durationFrames: timelineDurationFrames(0, row.durationInFrames),
      enabled: row.enabled,
      id: row.id,
      incomingItemId: isAudioTransition ? extractedAudioItemIds.get(row.incomingItemId) ?? row.incomingItemId : row.incomingItemId,
      outgoingItemId: isAudioTransition ? extractedAudioItemIds.get(row.outgoingItemId) ?? row.outgoingItemId : row.outgoingItemId,
      propertyOverrides: jsonObject(row.propertyOverrides),
      trackId: isAudioTransition ? soundTracks.get(row.trackId)?.id ?? row.trackId : row.trackId,
      type: isAudioTransition ? "audio-transition" : "pixel-transition"
    };
  });
  const orderedTracks = [...tracks.values()];
  const clipLinks = deriveTimelineClipLinks([...rows.items.video.filter(belongs), ...rows.items.audio.filter(belongs)]);
  for (const link of extractedAudioLinks) {
    const existing = clipLinks.find((candidate) => candidate.itemIds.includes(link.itemIds[0]));
    if (existing) existing.itemIds.push(link.itemIds[1]);
    else clipLinks.push(link);
  }
  return {
    audioEffects: [],
    audioTransitions: transitions.filter((transition) => transition.type === "audio-transition"),
    audioTracks: orderedTracks.filter((track) => track.type === "audio"),
    captions: null,
    ...clipLinks.length ? {
      relations: clipLinks.map((link) => ({
        ...link,
        kind: "media-link"
      }))
    } : {},
    compositionHeight: timeline.compositionHeight,
    compositionWidth: timeline.compositionWidth,
    hidden: timeline.hidden ?? false,
    id: timeline.id,
    items,
    markers: rows.markers.filter((marker) => marker.timelineId === timeline.id && (marker.itemId == null || Object.hasOwn(items, marker.itemId))).map((marker) => ({
      color: marker.color,
      durationFrames: timelineDurationFrames(marker.fromFrame ?? 0, marker.durationFrames ?? 0),
      id: marker.id,
      name: marker.name ?? null,
      note: marker.note ?? null,
      startFrame: timelineFrame(marker.fromFrame ?? 0),
      target: marker.itemId ? {
        itemId: marker.itemId,
        kind: "item"
      } : marker.assetId ? {
        assetId: requireAsset(marker.assetId, `Marker ${marker.id}`),
        kind: "asset"
      } : {
        kind: "timeline"
      }
    })),
    name: timeline.name,
    order: required(timeline.order, `Timeline ${timeline.id} order`),
    originalAspectRatio: timeline.originalAspectRatio ?? null,
    pixelEffects: effects,
    pixelTransitions: transitions.filter((transition) => transition.type === "pixel-transition"),
    projectId: rows.project.id,
    smoothAudioCuts: true,
    type: "timeline",
    videoTracks: orderedTracks.filter((track) => track.type === "video")
  };
}
function crop(row) {
  return {
    composite: {
      ...defaultComposite(),
      opacity: row.opacity,
      borderRadius: row.borderRadius
    },
    crop: {
      ...defaultCrop(),
      bottom: row.cropBottom,
      left: row.cropLeft,
      right: row.cropRight,
      top: row.cropTop
    },
    keepAspectRatio: row.keepAspectRatio
  };
}
function convertTranscriptions(transcription, assetIds, speakerIdByCloudId) {
  const wordsByUtterance = groupBy(transcription.words.filter((word) => word.utteranceId), (word) => word.utteranceId);
  const utterancesByAsset = groupBy(transcription.utterances.filter((utterance) => assetIds.has(utterance.parentAssetId)), (utterance) => utterance.parentAssetId);
  const orphanWordsByAsset = groupBy(transcription.words.filter((word) => !word.utteranceId && assetIds.has(word.parentAssetId)), (word) => word.parentAssetId);
  return [.../* @__PURE__ */ new Set([...utterancesByAsset.keys(), ...orphanWordsByAsset.keys()])].map((assetId) => {
    const utterances = (utterancesByAsset.get(assetId) ?? []).map((utterance) => {
      const tokens = (wordsByUtterance.get(utterance.id) ?? []).map(transcriptionToken);
      const start = tokens.reduce((earliest, token) => earliest == null ? token.start : min(earliest, token.start), nonNegativeUs(utterance.start));
      const resolvedStart = start ?? convertNumberToMicroseconds(0);
      return {
        end: tokens.reduce((latest, token) => max(latest, token.end), max(resolvedStart, nonNegativeUs(utterance.end) ?? resolvedStart)),
        id: utterance.id,
        speakerId: utterance.speakerId ? speakerIdByCloudId.get(utterance.speakerId) ?? null : null,
        start: resolvedStart,
        text: utterance.text,
        tokens
      };
    });
    const orphanWords = orphanWordsByAsset.get(assetId) ?? [];
    if (orphanWords.length > 0) {
      const tokens = orphanWords.map(transcriptionToken);
      utterances.push({
        end: tokens.reduce((latest, token) => max(latest, token.end), tokens[0].end),
        id: `${assetId}:orphan-utterance`,
        speakerId: null,
        start: tokens.reduce((earliest, token) => min(earliest, token.start), tokens[0].start),
        text: orphanWords.map((word) => word.text).join(""),
        tokens
      });
    }
    const languageCodes = new Set(transcription.words.filter((word) => word.parentAssetId === assetId && word.languageCode).map((word) => word.languageCode));
    return {
      assetId,
      languageCode: languageCodes.size === 1 ? [...languageCodes][0] ?? null : null,
      utterances
    };
  });
}
function transcriptionToken(word) {
  const start = nonNegativeUs(word.start) ?? convertNumberToMicroseconds(0);
  return {
    end: max(start, nonNegativeUs(word.end) ?? start),
    id: word.id,
    start,
    text: word.text
  };
}
function nonNegativeUs(milliseconds) {
  return Number.isFinite(milliseconds) && milliseconds >= 0 ? convertMillisecondsToMicroseconds(convertNumberToMilliseconds(milliseconds)) : null;
}
function secondsToUs(seconds) {
  return convertSecondsToMicroseconds(convertNumberToSeconds(seconds));
}
function isBuiltin(assetId) {
  return assetId.startsWith("builtin:");
}
function canonicalizeCloudBuiltinAssetId(assetId) {
  if (assetId === "builtin:zoom") return "builtin:effect-zoom";
  if (assetId.startsWith("builtin:fx-")) {
    return assetId.replace(/^builtin:fx-/, "builtin:effect-");
  }
  if (assetId.startsWith("builtin:tr-")) {
    return assetId.replace(/^builtin:tr-/, "builtin:transition-");
  }
  return assetId;
}
function installReferencedBuiltinAssets(assets, timelines) {
  const installed = new Set(assets.map((asset) => asset.id));
  for (const timeline of timelines) {
    for (const effect of timeline.pixelEffects) {
      if (installed.has(effect.assetId)) continue;
      const asset = findBuiltinPixelEffectAsset(effect.assetId);
      if (!asset) {
        if (isBuiltin(effect.assetId) && effect.assetId.slice("builtin:".length).trim().length > 0) continue;
        throw new CloudProjectConversionError(`Effect ${effect.id} references unknown builtin Asset ${effect.assetId}`);
      }
      assets.push(asset);
      installed.add(asset.id);
    }
    for (const transition of timeline.audioTransitions) {
      if (installed.has(transition.assetId)) continue;
      const asset = findBuiltinAudioTransitionAsset(transition.assetId);
      if (!asset) {
        throw new CloudProjectConversionError(`Audio Transition ${transition.id} references unknown builtin Asset ${transition.assetId}`);
      }
      assets.push(asset);
      installed.add(asset.id);
    }
    for (const transition of timeline.pixelTransitions) {
      if (installed.has(transition.assetId)) continue;
      const asset = findBuiltinPixelTransitionAsset(transition.assetId);
      if (!asset) {
        throw new CloudProjectConversionError(`Transition ${transition.id} references unknown builtin Asset ${transition.assetId}`);
      }
      assets.push(asset);
      installed.add(asset.id);
    }
  }
}
function required(value, label) {
  if (value == null) throw new CloudProjectConversionError(`${label} is missing`);
  return value;
}
function stripFilenameExtension(filename) {
  const index = filename.lastIndexOf(".");
  return index > 0 ? filename.slice(0, index) : filename;
}
function jsonObject(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? jsonRecord.parse(value) : {};
}
function jsonObjectOrNull(value) {
  return value == null ? null : jsonObject(value);
}
function groupBy(values, keyOf) {
  const result = /* @__PURE__ */ new Map();
  for (const value of values) {
    const key = keyOf(value);
    const group = result.get(key) ?? [];
    group.push(value);
    result.set(key, group);
  }
  return result;
}
function cloudAssetAttributes(metadata) {
  const value = metadata;
  const origins = {
    uploaded: "imported",
    generated: "generated",
    derived: "derived",
    "screen-recording": "recorded",
    clipboard: "clipboard",
    "sound-library": "library",
    template: "template"
  };
  return {
    hidden: value?.mediaPool?.visibility === "hidden",
    origin: value?.assetOrigin ? origins[value.assetOrigin] : void 0
  };
}
function getEffectPlacement(effect) {
  if (effect.trackBoundFrom == null || effect.trackBoundDurationInFrames == null) {
    return null;
  }
  if (effect.targetItemId) {
    return {
      mode: "clip-anchored",
      targetItemId: effect.targetItemId,
      clipLocalFrom: effect.trackBoundFrom,
      durationInFrames: effect.trackBoundDurationInFrames
    };
  }
  return {
    mode: "adjustment-track",
    absoluteFrom: effect.trackBoundFrom,
    durationInFrames: effect.trackBoundDurationInFrames
  };
}
function getEffectAbsoluteFrom(effect, items) {
  const placement = getEffectPlacement(effect);
  if (!placement) return null;
  switch (placement.mode) {
    case "adjustment-track":
      return placement.absoluteFrom;
    case "clip-anchored": {
      const item = items[placement.targetItemId];
      if (!item) return null;
      return item.from + placement.clipLocalFrom;
    }
  }
}
const LEGACY_SPECIAL_EFFECT_KEYS = ["face_tracking_v1", "body_tracking_v1", "body_outline_v1"];
const SPECIAL_EFFECT_KEYS = [...LEGACY_SPECIAL_EFFECT_KEYS, "face_detection_v1", "hand_tracking_v1", "gesture_tracking_v1", "holistic_tracking_v1", "object_tracking_v1", "segmentation_v1", "interactive_segmentation_v1", "image_classification_v1", "image_embedding_v1", "planar_tracking_v1"];
const specialEffectKeySchema = _enum(SPECIAL_EFFECT_KEYS);
const SPECIAL_EFFECT_MODELS = {
  face_tracking_v1: ["face-landmarker"],
  body_tracking_v1: ["pose-lite", "pose-full", "pose-heavy"],
  body_outline_v1: ["pose-lite", "pose-full", "pose-heavy"],
  face_detection_v1: ["face-short-range"],
  hand_tracking_v1: ["hand-landmarker"],
  gesture_tracking_v1: ["gesture-recognizer"],
  holistic_tracking_v1: ["holistic-landmarker"],
  object_tracking_v1: ["efficientdet-lite0", "efficientdet-lite2", "ssd-mobilenet-v2"],
  segmentation_v1: ["selfie", "selfie-landscape", "selfie-multiclass", "hair", "deeplab-v3"],
  interactive_segmentation_v1: ["magic-touch"],
  image_classification_v1: ["efficientnet-lite0"],
  image_embedding_v1: ["mobilenet-v3"],
  planar_tracking_v1: ["lk-homography"]
};
const normalizedPoint = object({
  x: number().min(0).max(1),
  y: number().min(0).max(1)
}).strict();
const planarQuadSchema = tuple$1([normalizedPoint, normalizedPoint, normalizedPoint, normalizedPoint]).refine((quad) => {
  return quad.every((a, i) => {
    const b = quad[(i + 1) % 4], c = quad[(i + 2) % 4];
    return (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x) > 1e-5;
  });
}, "Select a nondegenerate convex quad in clockwise image order");
const normalizedBox = normalizedPoint.extend({
  width: number().positive().max(1),
  height: number().positive().max(1)
}).refine((v) => v.x + v.width <= 1 && v.y + v.height <= 1, "Box extends outside the source");
const specialEffectTargetSchema = object({
  category: string().min(1).max(100).optional(),
  seed: object({
    sourceTimeSeconds: number().finite().min(0).max(86400),
    point: normalizedPoint.optional(),
    box: normalizedBox.optional(),
    quad: planarQuadSchema.optional()
  }).strict().refine((v) => [v.point, v.box, v.quad].filter(Boolean).length === 1, "Select exactly one seed point, box or quad"),
  lostAfterSeconds: number().min(0).max(2).default(0.25)
}).strict();
const specialEffectProcessingSchema = object({
  model: string().min(1).max(64),
  sampleRate: union([literal("native"), number().positive().max(120)]).default(30),
  inputMax: number().int().min(128).max(1920).default(640),
  contourResolution: union([literal(64), literal(128), literal(256), literal(512)]).default(256),
  maskThreshold: number().min(0.01).max(0.99).default(0.5),
  scoreThreshold: number().min(0).max(1).default(0.5),
  detectionConfidence: number().min(0).max(1).default(0.5),
  presenceConfidence: number().min(0).max(1).default(0.5),
  trackingConfidence: number().min(0).max(1).default(0.5),
  maxSubjects: number().int().min(1).max(8).default(1),
  delegate: _enum(["auto", "GPU", "CPU"]).default("auto"),
  categories: array(string().min(1).max(100)).max(32).default([]),
  blendshapes: boolean().default(false),
  transformationMatrices: boolean().default(false),
  worldLandmarks: boolean().default(false),
  stabilization: object({
    enabled: boolean().default(false),
    window: number().int().min(1).max(21).refine((v) => v % 2 === 1, "Use an odd temporal window").default(11),
    strength: number().min(0).max(1).default(1),
    motionCompensation: boolean().default(true),
    region: _enum(["head", "subject"]).default("head"),
    spatialSmoothing: number().min(0).max(3).default(0.55)
  }).prefault({})
}).strict();
const specialEffectInputTrackIdSchema = string().trim().min(1).max(128).describe("Source track ID or unambiguous ID prefix from the active timeline. Prefer an explicit track; omitted or unavailable tracks use the nearest compatible neighbour.");
const specialEffectConfigurationSchema = object({
  processing: specialEffectProcessingSchema,
  target: specialEffectTargetSchema.optional()
}).strict();
function overrideShape(shape) {
  return Object.fromEntries(Object.entries(shape).map(([key, schema]) => [key, optional$1(schema instanceof ZodDefault ? schema.removeDefault() : schema)]));
}
const specialEffectRequestSchema = object({
  effect: specialEffectKeySchema,
  inputTrackId: specialEffectInputTrackIdSchema.optional(),
  preset: _enum(["fast", "balanced", "quality"]).default("quality"),
  processing: object(overrideShape(specialEffectProcessingSchema.shape)).extend({
    stabilization: object(overrideShape(specialEffectProcessingSchema.shape.stabilization.unwrap().shape)).strict().optional()
  }).strict().optional(),
  target: specialEffectTargetSchema.optional()
}).strict().superRefine((request, ctx) => {
  if (request.processing?.model && !SPECIAL_EFFECT_MODELS[request.effect].includes(request.processing.model)) ctx.addIssue({
    code: "custom",
    message: "Model is incompatible with the requested effect"
  });
  if ((request.effect === "object_tracking_v1" || request.effect === "interactive_segmentation_v1") && !request.target) ctx.addIssue({
    code: "custom",
    message: "Object tracking/selection requires a source-time seed point or box"
  });
  if (request.target && request.effect !== "object_tracking_v1" && request.effect !== "interactive_segmentation_v1" && request.effect !== "planar_tracking_v1") ctx.addIssue({
    code: "custom",
    message: "Explicit target selection is supported only for object tracking, interactive segmentation and planar tracking"
  });
  if (request.effect === "planar_tracking_v1" && (!request.target?.seed.quad || request.target.category || request.processing?.delegate === "GPU")) ctx.addIssue({
    code: "custom",
    message: "Planar tracking requires a source-time seed quad, no category, and auto or CPU processing"
  });
  if (request.target?.seed.quad && request.effect !== "planar_tracking_v1") ctx.addIssue({
    code: "custom",
    message: "Seed quads require planar tracking"
  });
  if ((request.effect === "body_outline_v1" || request.effect === "holistic_tracking_v1" || request.effect === "object_tracking_v1" || request.effect === "interactive_segmentation_v1" || request.effect === "planar_tracking_v1") && (request.processing?.maxSubjects ?? 1) !== 1) ctx.addIssue({
    code: "custom",
    message: "This capability processes one selected subject"
  });
  if (request.processing?.stabilization?.enabled && request.effect !== "body_outline_v1") ctx.addIssue({
    code: "custom",
    message: "Temporal mask stabilization is supported for body outlines only"
  });
  if (request.processing?.blendshapes && request.effect !== "face_tracking_v1" && request.effect !== "holistic_tracking_v1") ctx.addIssue({
    code: "custom",
    message: "Blendshapes require face or holistic landmarks"
  });
  if (request.processing?.transformationMatrices && request.effect !== "face_tracking_v1") ctx.addIssue({
    code: "custom",
    message: "Face transforms require face landmarks"
  });
  if (request.processing?.worldLandmarks && !["body_tracking_v1", "body_outline_v1", "hand_tracking_v1", "gesture_tracking_v1", "holistic_tracking_v1"].includes(request.effect)) ctx.addIssue({
    code: "custom",
    message: "World landmarks require pose, hand, gesture or holistic landmarks"
  });
  if (request.processing?.categories?.length && !["gesture_tracking_v1", "object_tracking_v1", "segmentation_v1", "image_classification_v1"].includes(request.effect)) ctx.addIssue({
    code: "custom",
    message: "Category filters are not supported by this capability"
  });
  if (request.target?.category && request.processing?.categories?.length && !request.processing.categories.includes(request.target.category)) ctx.addIssue({
    code: "custom",
    message: "The selected object's category is excluded by the category filter"
  });
});
function resolveSpecialEffectConfiguration(request) {
  const quality = request.preset === "quality";
  let model = SPECIAL_EFFECT_MODELS[request.effect][0];
  if (request.effect === "body_tracking_v1" || request.effect === "body_outline_v1") model = quality ? "pose-heavy" : request.preset === "fast" ? "pose-lite" : "pose-full";
  if (request.effect === "object_tracking_v1") model = quality ? "efficientdet-lite2" : request.preset === "fast" ? "ssd-mobilenet-v2" : "efficientdet-lite0";
  return specialEffectConfigurationSchema.parse({
    processing: {
      model,
      sampleRate: quality ? "native" : request.preset === "fast" ? 10 : 15,
      inputMax: request.preset === "fast" ? 320 : 640,
      contourResolution: quality ? 256 : request.preset === "fast" ? 64 : 128,
      ...request.processing,
      stabilization: {
        enabled: quality && request.effect === "body_outline_v1",
        ...request.processing?.stabilization
      }
    },
    ...request.target ? {
      target: request.target
    } : {}
  });
}
function isValidSpecialEffectConfiguration(effect, configuration) {
  return specialEffectRequestSchema.safeParse({
    effect,
    processing: configuration.processing,
    target: configuration.target
  }).success;
}
function specialEffectVariant(configuration) {
  return configuration ? JSON.stringify(specialEffectConfigurationSchema.parse(configuration)) : "legacy";
}
function configuredSpecialEffectModel(effect, configuration, delegate) {
  if (!SPECIAL_EFFECT_MODELS[effect].includes(configuration.processing.model)) throw new Error(`Incompatible model for ${effect}`);
  if (effect === "planar_tracking_v1") {
    if (delegate !== "CPU") throw new Error("Planar tracking uses CPU WASM");
    return "opencv-planar_tracking_v1-lk-homography-cpu-4.12.0-r1";
  }
  return `mediapipe-${effect}-${configuration.processing.model}-${delegate.toLowerCase()}-r2`;
}
function specialEffectSourceKey(asset) {
  const metadata = asset.metadata;
  const hash = metadata && typeof metadata === "object" && "contentHash" in metadata ? metadata.contentHash : void 0;
  if (metadata && typeof metadata === "object" && "specialEffectsSource" in metadata) {
    const binding = metadata.specialEffectsSource;
    if (binding && typeof binding === "object" && "contentHash" in binding && binding.contentHash === hash && typeof hash === "string" && "sourceKey" in binding && typeof binding.sourceKey === "string" && binding.sourceKey.length > 0 && binding.sourceKey.length <= 2048) return binding.sourceKey;
  }
  if (typeof hash === "string") {
    if (/^[a-f0-9]{64}$/i.test(hash)) return `content-sha256:${hash.toLowerCase()}`;
    if (/^local-v1-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(hash)) return `content-local:${hash}`;
  }
  return asset.remoteFileKey ?? null;
}
const SPECIAL_PROTOCOL_KEYS = [
  ...SPECIAL_EFFECT_KEYS,
  // Internal-only protocol injected into caption-owned renderer code.
  "caption_v1",
  // Raw saved source-range transcript protocol for ordinary consumers.
  "transcription_v1"
];
_enum(SPECIAL_PROTOCOL_KEYS);
const SPECIAL_EFFECT_USED_KEYS = [...SPECIAL_EFFECT_KEYS, "transcription_v1"];
const specialEffectUsedKeySchema = _enum(SPECIAL_EFFECT_USED_KEYS);
function isTrackingSpecialEffect(key) {
  return key !== "transcription_v1" && key !== "caption_v1";
}
const transcriptionEffectRequestSchema = object({
  effect: literal("transcription_v1"),
  inputTrackId: specialEffectInputTrackIdSchema.optional()
}).strict();
const specialEffectUsedSchema = array(union([specialEffectUsedKeySchema, specialEffectRequestSchema, transcriptionEffectRequestSchema])).max(SPECIAL_EFFECT_USED_KEYS.length).refine((v) => new Set(v.map(specialEffectDeclarationKey)).size === v.length, "Duplicate special effect").refine((v) => v.every((d) => d !== "object_tracking_v1" && d !== "interactive_segmentation_v1" && d !== "planar_tracking_v1"), "Object selection requires a structured declaration with a seed");
function specialEffectDeclarationKey(declaration) {
  return typeof declaration === "string" ? declaration : declaration.effect;
}
function isLegacySpecialEffect(effect) {
  return LEGACY_SPECIAL_EFFECT_KEYS.includes(effect);
}
function specialEffectDeclarationKeys(declarations) {
  return (declarations ?? []).map(specialEffectDeclarationKey);
}
const SPECIAL_EFFECT_HZ = 30;
const SPECIAL_EFFECT_CHUNK_TICKS = 60;
const SPECIAL_EFFECT_MAX_BYTES = 4 * 1024 * 1024;
const SPECIAL_EFFECT_MODEL = {
  face_tracking_v1: "mediapipe-face-float16-1-cpu-30hz-r1",
  body_tracking_v1: "mediapipe-pose-full-float16-1-cpu-30hz-r1",
  body_outline_v1: "mediapipe-pose-full-float16-1-cpu-30hz-contour128-r1"
};
const SPECIAL_EFFECT_GPU_MODEL = {
  face_tracking_v1: "mediapipe-face-float16-1-gpu-30hz-r1",
  body_tracking_v1: "mediapipe-pose-full-float16-1-gpu-30hz-r1",
  body_outline_v1: "mediapipe-pose-full-float16-1-gpu-30hz-contour128-r1"
};
function matchesSpecialEffectModel(effect, model, configuration) {
  if (configuration && (!isValidSpecialEffectConfiguration(effect, configuration) || !SPECIAL_EFFECT_MODELS[effect].includes(configuration.processing.model))) return false;
  if (configuration) return (effect === "planar_tracking_v1" ? ["CPU"] : ["CPU", "GPU"]).some((delegate) => configuredSpecialEffectModel(effect, configuration, delegate) === model);
  if (!isLegacySpecialEffect(effect)) return false;
  return model === SPECIAL_EFFECT_MODEL[effect] || model === SPECIAL_EFFECT_GPU_MODEL[effect];
}
const tick = number().int().min(0).max(30 * 60 * 60 * 24);
object({
  start: tick,
  end: tick
}).strict().refine((v) => v.end > v.start, "Empty range");
const specialEffectReferenceSchema = object({
  start: tick,
  end: tick,
  sourceKey: string().min(1).max(2048),
  model: string().min(1).max(100),
  configuration: specialEffectConfigurationSchema.optional(),
  key: string().regex(/^special-effects\/[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.json$/),
  url: string().url().max(4096).refine((value) => new URL(value).protocol === "https:", "HTTPS required"),
  sha256: string().regex(/^[a-f0-9]{64}$/),
  bytes: number().int().positive().max(SPECIAL_EFFECT_MAX_BYTES)
}).strict().refine((v) => v.end > v.start && v.end - v.start <= SPECIAL_EFFECT_CHUNK_TICKS, "Invalid chunk range");
const references = array(specialEffectReferenceSchema).max(1e4);
const specialEffectsManifestSchema = object({
  face_tracking_v1: references.optional(),
  body_tracking_v1: references.optional(),
  body_outline_v1: references.optional(),
  face_detection_v1: references.optional(),
  hand_tracking_v1: references.optional(),
  gesture_tracking_v1: references.optional(),
  holistic_tracking_v1: references.optional(),
  object_tracking_v1: references.optional(),
  segmentation_v1: references.optional(),
  interactive_segmentation_v1: references.optional(),
  image_classification_v1: references.optional(),
  image_embedding_v1: references.optional(),
  planar_tracking_v1: references.optional()
}).strict().superRefine((manifest, ctx) => {
  for (const key of SPECIAL_EFFECT_KEYS) {
    const ranges = [...manifest[key] ?? []].sort((a, b) => specialEffectVariant(a.configuration).localeCompare(specialEffectVariant(b.configuration)) || a.start - b.start);
    for (let i = 0; i < ranges.length; i++) {
      if (!matchesSpecialEffectModel(key, ranges[i].model, ranges[i].configuration)) ctx.addIssue({
        code: "custom",
        message: "Unexpected model version"
      });
      if (i && specialEffectVariant(ranges[i].configuration) === specialEffectVariant(ranges[i - 1].configuration) && ranges[i].start < ranges[i - 1].end) ctx.addIssue({
        code: "custom",
        message: "Overlapping artifact coverage"
      });
    }
  }
});
const point = object({
  x: number().finite(),
  y: number().finite(),
  z: number().finite(),
  visibility: number().min(0).max(1).optional()
}).strict();
const outlinePoint = tuple$1([number().min(0).max(1), number().min(0).max(1)]);
const planarPoint = object({
  x: number().min(-16).max(16),
  y: number().min(-16).max(16)
}).strict();
const homographySchema = array(number().finite()).length(9).refine((h) => {
  const determinant = h[0] * (h[4] * h[8] - h[5] * h[7]) - h[1] * (h[3] * h[8] - h[5] * h[6]) + h[2] * (h[3] * h[7] - h[4] * h[6]);
  return Math.abs(h[8] - 1) < 1e-6 && Math.abs(determinant) > 1e-10;
}, "Invalid normalized seed-to-current homography");
const trackedQuad = tuple$1([planarPoint, planarPoint, planarPoint, planarPoint]);
const planarCheckpoint = object({
  homography: homographySchema,
  features: array(tuple$1([number().min(0).max(1), number().min(0).max(1), number().min(0).max(1), number().min(0).max(1)])).min(8).max(96)
}).strict();
const specialEffectFrameSchema = object({
  tick,
  sampleTime: number().finite().min(0).max(86400).optional(),
  selection: object({
    id: string().max(100),
    status: _enum(["tracking", "missing", "lost"]),
    lastSeenTime: number().finite().min(0).max(86400),
    planar: planarCheckpoint.optional(),
    box: object({
      x: number().finite(),
      y: number().finite(),
      width: number().finite().nonnegative(),
      height: number().finite().nonnegative()
    }).strict().optional(),
    point: object({
      x: number().min(0).max(1),
      y: number().min(0).max(1)
    }).strict().optional()
  }).strict().optional(),
  // v1 tracks the primary subject; array ordering is NOT a persistent identity.
  subjects: array(object({
    landmarks: array(point).max(553),
    id: string().max(100).optional(),
    category: string().max(100).optional(),
    score: number().min(0).max(1).optional(),
    quad: trackedQuad.optional(),
    homography: homographySchema.optional(),
    box: object({
      x: number().finite(),
      y: number().finite(),
      width: number().finite().nonnegative(),
      height: number().finite().nonnegative()
    }).strict().optional(),
    handedness: _enum(["Left", "Right"]).optional(),
    worldLandmarks: array(point).max(75).optional(),
    gestures: array(object({
      category: string().max(100),
      score: number().min(0).max(1)
    }).strict()).max(32).optional(),
    blendshapes: array(object({
      category: string().max(100),
      score: number().min(0).max(1)
    }).strict()).max(64).optional(),
    transformationMatrix: array(number().finite()).length(16).optional(),
    embedding: array(number().finite()).max(4096).optional(),
    groups: object({
      face: array(point).max(478).optional(),
      body: array(point).max(33).optional(),
      leftHand: array(point).max(21).optional(),
      rightHand: array(point).max(21).optional()
    }).strict().optional(),
    outlines: array(array(outlinePoint).min(4).max(65536).refine((ring) => ring.length >= 4 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1], "Outline must be closed")).max(1024).optional()
  }).strict()).max(32)
}).strict();
object({
  version: union([literal(1), literal(2)]),
  effect: specialEffectKeySchema,
  model: string(),
  sourceKey: string().min(1).max(2048),
  hz: number().positive().max(120),
  configuration: specialEffectConfigurationSchema.optional(),
  start: tick,
  end: tick,
  frames: array(specialEffectFrameSchema).min(1).max(241)
}).strict().superRefine((artifact, ctx) => {
  if (artifact.end <= artifact.start || artifact.end - artifact.start > SPECIAL_EFFECT_CHUNK_TICKS) ctx.addIssue({
    code: "custom",
    message: "Invalid artifact range"
  });
  if (!matchesSpecialEffectModel(artifact.effect, artifact.model, artifact.configuration) || artifact.version === 1 && (artifact.configuration || artifact.hz !== 30 || artifact.end - artifact.start !== artifact.frames.length) || artifact.version === 2 && !artifact.configuration) ctx.addIssue({
    code: "custom",
    message: "Artifact header mismatch"
  });
  if (artifact.version === 2 && artifact.frames[0].sampleTime !== artifact.start / 30) ctx.addIssue({
    code: "custom",
    message: "Artifact must cover its range start"
  });
  artifact.frames.forEach((frame, index) => {
    if (artifact.version === 1 && (frame.tick !== artifact.start + index || frame.subjects.length > 1 || frame.sampleTime !== void 0)) ctx.addIssue({
      code: "custom",
      message: "Non-contiguous samples"
    });
    if (artifact.version === 2 && (frame.sampleTime === void 0 || frame.sampleTime < artifact.start / 30 || frame.sampleTime >= artifact.end / 30 || index > 0 && frame.sampleTime <= artifact.frames[index - 1].sampleTime || frame.tick !== Math.floor(frame.sampleTime * 30 + 1e-7))) ctx.addIssue({
      code: "custom",
      message: "Invalid sample timestamp"
    });
    for (const subject of frame.subjects) {
      if (artifact.version === 2) {
        if (artifact.effect === "planar_tracking_v1" && (!subject.quad || !subject.homography || !subject.id || subject.id !== frame.selection?.id || subject.score === void 0 || frame.selection?.status !== "tracking")) ctx.addIssue({
          code: "custom",
          message: "Missing planar geometry, confidence or tracking identity"
        });
        const counts = {
          face_tracking_v1: 478,
          body_tracking_v1: 33,
          body_outline_v1: 33,
          hand_tracking_v1: 21,
          gesture_tracking_v1: 21
        };
        if (counts[artifact.effect] !== void 0 && subject.landmarks.length !== counts[artifact.effect]) ctx.addIssue({
          code: "custom",
          message: "Invalid landmark count"
        });
        if (["body_outline_v1", "segmentation_v1", "interactive_segmentation_v1"].includes(artifact.effect) && !subject.outlines) ctx.addIssue({
          code: "custom",
          message: "Missing outline payload"
        });
        if (artifact.effect === "object_tracking_v1" && (!subject.box || !subject.id)) ctx.addIssue({
          code: "custom",
          message: "Missing object identity or box"
        });
        continue;
      }
      if (subject.landmarks.length !== (artifact.effect === "face_tracking_v1" ? 478 : 33)) ctx.addIssue({
        code: "custom",
        message: "Invalid landmark count"
      });
      if (artifact.effect === "body_outline_v1" !== (subject.outlines !== void 0)) ctx.addIssue({
        code: "custom",
        message: "Invalid outline payload"
      });
    }
    if (artifact.effect === "planar_tracking_v1") {
      const seedTime = artifact.configuration?.target?.seed.sourceTimeSeconds;
      if (frame.subjects.length > 1 || frame.selection && frame.selection.lastSeenTime > frame.sampleTime + 1e-7 || seedTime !== void 0 && frame.sampleTime < seedTime && (frame.selection || frame.subjects.length) || index > 0 && artifact.frames[index - 1].selection?.status === "lost" && frame.selection?.status !== "lost" || seedTime !== void 0 && frame.sampleTime >= seedTime && (!frame.selection || frame.selection.status !== "lost" && !frame.selection.planar || frame.selection.status === "tracking" && frame.subjects.length !== 1 || frame.selection.status !== "tracking" && frame.subjects.length !== 0)) ctx.addIssue({
        code: "custom",
        message: "Invalid planar tracking state"
      });
      const subject = frame.subjects[0], quad = artifact.configuration?.target?.seed.quad;
      if (subject?.homography && subject.quad && quad) {
        const h = subject.homography;
        const consistent = quad.every((p, i) => {
          const w = h[6] * p.x + h[7] * p.y + h[8];
          return Math.abs(w) > 1e-8 && Math.abs((h[0] * p.x + h[1] * p.y + h[2]) / w - subject.quad[i].x) < 1e-6 && Math.abs((h[3] * p.x + h[4] * p.y + h[5]) / w - subject.quad[i].y) < 1e-6;
        });
        if (!consistent || !frame.selection?.planar || h.some((v, i) => v !== frame.selection.planar.homography[i])) ctx.addIssue({
          code: "custom",
          message: "Planar geometry does not match its checkpoint or seed transform"
        });
      }
    }
  });
});
const PREFIX = "// @chatcut-special-effects ";
const cache = /* @__PURE__ */ new Map();
function inspectCaptionRendererSpecialEffects(code) {
  if (!code?.startsWith(PREFIX)) return {
    declared: false,
    declarations: []
  };
  const header = code.split("\n", 1)[0];
  const cached = cache.get(header);
  if (cached) return cached;
  let result;
  try {
    result = {
      declared: true,
      declarations: specialEffectUsedSchema.parse(JSON.parse(header.slice(PREFIX.length)))
    };
  } catch (error) {
    result = {
      declared: true,
      declarations: [],
      error: `Invalid caption special-effect declaration: ${error instanceof Error ? error.message : String(error)}`
    };
  }
  if (cache.size >= 128) cache.delete(cache.keys().next().value);
  cache.set(header, result);
  return result;
}
function captionSpecialEffectConsumerId(programId, sourceId, ownerId2) {
  return JSON.stringify(["caption-mg", programId, sourceId, ownerId2]);
}
function resolveCaptionSpecialProtocolScopes(state, assets) {
  const projectedItems = Object.values(state.items).filter((item) => item.type === "captions" && item.isCaptionTrackItem === true);
  if (state.captionTopologyVersion === 2 || projectedItems.length) {
    const items = state.captionTopologyVersion === 2 ? getCaptionTrackRenderItems({
      ...state,
      compositionWidth: state.compositionWidth ?? 1920,
      compositionHeight: state.compositionHeight ?? 1080
    }) : projectedItems;
    return items.flatMap((item) => {
      const target = resolveCaptionMotionGraphic({
        program: item
      });
      if (target?.kind !== "code") return [];
      const {
        declarations
      } = inspectCaptionRendererSpecialEffects(target.code);
      if (!declarations.length) return [];
      const track = state.captionTracks?.find((row) => row.id === item.trackId);
      const selector2 = track?.captionConfig.source;
      const anchors = item.sourceAnchors ?? [];
      const ids = new Set(anchors.flatMap((anchor) => anchor.media?.id ? [anchor.media.id] : anchor.itemId ? [anchor.itemId] : []));
      const media = Object.values(state.items).filter((candidate) => {
        if (candidate.type !== "video" && candidate.type !== "audio") return false;
        if (ids.size) return ids.has(candidate.id);
        if (!selector2) return false;
        return (!selector2.itemId || selector2.itemId === candidate.id) && (!selector2.assetId || selector2.assetId === candidate.assetId) && (!selector2.trackId || [...state.videoTracks, ...state.audioTracks].some((row) => row.id === selector2.trackId && row.items.includes(candidate.id)));
      });
      return media.flatMap((candidate) => {
        const from = Math.max(item.from, candidate.from);
        const to = Math.min(item.from + item.durationInFrames, candidate.from + candidate.durationInFrames);
        return to > from ? [{
          consumerId: captionSpecialEffectConsumerId(item.id, item.sourceAnchors?.[0]?.sourceId ?? item.id, target.ownerId),
          declarations,
          ids: [candidate.id],
          from,
          to
        }] : [];
      });
    });
  }
  const captionItems = Object.values(state.items).filter((item) => item.type === "captions");
  const program = state.captionsItem ?? captionItems.find((item) => item.captionRole === "program") ?? captionItems.find((item) => item.captionRole === "legacy");
  if (!program || program.preset === "none") return [];
  const rows = state.captionOverrides ? Object.values(state.captionOverrides) : captionItems;
  if (![program, ...program.sourceScope?.sources ?? [], ...rows].some((layer) => inspectCaptionRendererSpecialEffects(layer.code).declarations.length)) return [];
  const {
    streams
  } = resolveCaptionSourceStreamsForRender({
    captionsItem: program,
    assets,
    items: state.items,
    tracks: [...state.videoTracks, ...state.audioTracks]
  });
  const overrides = captionCueOverridesFromItems(rows, /* @__PURE__ */ new Set([program.id])).filter((override) => override.programId === program.id);
  return streams.flatMap((stream) => {
    const inherited = resolveCaptionMotionGraphic({
      program,
      source: stream.selector
    });
    const renderers = [...inherited?.kind === "code" ? [{
      target: inherited,
      from: program.from,
      to: program.from + program.durationInFrames,
      anchor: null
    }] : [], ...overrides.flatMap((raw) => {
      const override = scopeCaptionOverrideToPresentationSource(raw, program.sourceScope);
      if (!override.mask.style || !override.code?.trim() || override.hidden || override.conflictState || override.anchorScope.presentationSourceId && override.anchorScope.presentationSourceId !== stream.id) return [];
      return [{
        target: {
          kind: "code",
          code: override.code,
          ownerId: override.id
        },
        from: program.from,
        to: program.from + program.durationInFrames,
        anchor: override.anchorScope
      }];
    })];
    return renderers.flatMap(({
      target,
      from,
      to,
      anchor
    }) => {
      const {
        declarations
      } = inspectCaptionRendererSpecialEffects(target.code);
      if (!declarations.length) return [];
      return stream.mediaItems.flatMap((item) => {
        if (anchor?.sourceItemId && anchor.sourceItemId !== item.id) return [];
        const first = Math.max(from, program.from, item.from);
        const last = Math.min(to, program.from + program.durationInFrames, item.from + item.durationInFrames);
        if (last <= first) return [];
        return [{
          consumerId: captionSpecialEffectConsumerId(program.id, program.captionRole === "program" ? stream.id : program.sourceAnchors?.[0]?.sourceId ?? program.id, target.ownerId),
          declarations,
          ids: [item.id],
          from: first,
          to: last
        }];
      });
    });
  });
}
function resolveSpecialEffectBindings(state, assets) {
  const result = [];
  const bind = (consumerId, keys, ids, from, to, declarations) => {
    for (const id of ids) {
      const item = state.items[id];
      if (!item || item.type !== "video" && item.type !== "image") continue;
      const asset = assets[item.assetId];
      if (!asset || asset.type !== "video" && asset.type !== "image") continue;
      const first = Math.max(item.from, from), last = Math.min(item.from + item.durationInFrames, to);
      if (first >= last) continue;
      const max2 = asset.type === "image" ? 1 : Math.ceil(asset.durationInSeconds * SPECIAL_EFFECT_HZ);
      const source = (frame) => item.type === "video" ? item.videoStartFromInSeconds + (frame - item.from) / state.fps * item.playbackRate : 0;
      const start = Math.max(0, Math.floor(source(first) * SPECIAL_EFFECT_HZ));
      const end = item.type === "image" ? 1 : Math.min(max2, Math.ceil(source(last) * SPECIAL_EFFECT_HZ));
      if (end <= start) continue;
      for (const effect of keys) {
        const declaration = declarations.find((d) => specialEffectDeclarationKey(d) === effect);
        const configuration = typeof declaration === "object" && declaration.effect !== "transcription_v1" ? resolveSpecialEffectConfiguration(declaration) : !isLegacySpecialEffect(effect) ? resolveSpecialEffectConfiguration(specialEffectRequestSchema.parse({
          effect
        })) : void 0;
        result.push({
          consumerId,
          effect,
          item,
          assetId: asset.id,
          from: first,
          to: last,
          start: configuration?.target ? Math.min(start, Math.floor(configuration.target.seed.sourceTimeSeconds * 30)) : start,
          end,
          ...configuration ? {
            configuration
          } : {}
        });
      }
    }
  };
  for (const scope of resolveSpecialProtocolScopes(state, assets)) {
    bind(scope.consumerId, scope.keys.filter(isTrackingSpecialEffect), scope.ids, scope.from, scope.to, scope.declarations);
  }
  return result;
}
function resolveSpecialProtocolScopes(state, assets) {
  const result = [];
  const bind = (consumerId, declarations, ids, from, to) => {
    result.push({
      consumerId,
      keys: specialEffectDeclarationKeys(declarations),
      declarations,
      ids,
      from,
      to
    });
  };
  const selectInputs = (consumerId, declarations, index, from, to, attachedId) => {
    for (const declaration of declarations) {
      const key = specialEffectDeclarationKey(declaration);
      const compatible = (ids2) => ids2.filter((id) => {
        const item = state.items[id];
        if (!item || item.from >= to || item.from + item.durationInFrames <= from) return false;
        if (item.type !== "video" && item.type !== "image" && item.type !== "audio") return false;
        const asset = assets[item.assetId];
        return key === "transcription_v1" ? (item.type === "video" || item.type === "audio") && asset?.type === item.type : (item.type === "video" || item.type === "image") && asset?.type === item.type;
      });
      const tracks = [...state.videoTracks, ...state.audioTracks];
      const requested = typeof declaration === "object" ? declaration.inputTrackId : void 0;
      const exact = requested && tracks.find((track) => track.id === requested);
      const prefix = requested?.replaceAll("-", "");
      const matches = prefix && prefix.length >= 6 ? tracks.filter((track) => track.id.replaceAll("-", "").startsWith(prefix)) : [];
      const explicit = exact || (matches.length === 1 ? matches[0] : void 0);
      let ids = explicit && !explicit.hidden ? compatible(explicit.items) : [];
      if (!ids.length && attachedId) ids = compatible([attachedId]);
      if (!ids.length) {
        const neighbours = state.videoTracks.map((track, order) => ({
          track,
          order
        })).filter(({
          track,
          order
        }) => !track.hidden && order !== index).sort((a, b) => Math.abs(a.order - index) - Math.abs(b.order - index) || a.order - b.order);
        for (const {
          track
        } of neighbours) {
          ids = compatible(track.items);
          if (ids.length) break;
        }
      }
      if (!ids.length && key === "transcription_v1") {
        for (const track of state.audioTracks) {
          if (track.hidden) continue;
          ids = compatible(track.items);
          if (ids.length) break;
        }
      }
      bind(consumerId, [declaration], ids, from, to);
    }
  };
  for (const scope of resolveCaptionSpecialProtocolScopes(state, assets)) {
    bind(scope.consumerId, scope.declarations, scope.ids, scope.from, scope.to);
  }
  for (let i = 0; i < state.videoTracks.length; i++) {
    const track = state.videoTracks[i];
    if (track.hidden) continue;
    for (const id of track.items) {
      const item = state.items[id];
      if (item?.type !== "motion-graphic") continue;
      const asset = assets[item.assetId];
      if (asset?.type !== "motion-graphic") continue;
      selectInputs(id, asset.chatcutSpecialEffectUsed ?? [], i, item.from, item.from + item.durationInFrames);
    }
  }
  for (const effect of state.effects) {
    if (effect.enabled === false) continue;
    const asset = assets[effect.assetId];
    if (asset?.type !== "effect" || !asset.chatcutSpecialEffectUsed?.length) continue;
    const target = effect.targetItemId ? state.items[effect.targetItemId] : void 0;
    if (target) {
      const track = [...state.videoTracks, ...state.audioTracks].find((t) => t.items.includes(target.id));
      if (track?.hidden) continue;
      const from = getEffectAbsoluteFrom(effect, state.items) ?? target.from;
      const index = state.videoTracks.findIndex((row) => row.items.includes(target.id));
      selectInputs(effect.id, asset.chatcutSpecialEffectUsed, index, from, from + (effect.trackBoundDurationInFrames ?? target.durationInFrames), target.id);
    } else {
      const index = state.videoTracks.findIndex((t) => t.id === effect.trackId);
      if (index < 0 || state.videoTracks[index].hidden) continue;
      const from = effect.trackBoundFrom;
      if (from == null || effect.trackBoundDurationInFrames == null) continue;
      selectInputs(effect.id, asset.chatcutSpecialEffectUsed, index, from, from + effect.trackBoundDurationInFrames);
    }
  }
  return result;
}
function planCloudSpecialEffects(rows) {
  const consumers = rows.assets.motionGraphic.flatMap((asset) => {
    const declarations = specialEffectUsedSchema.parse(asset.chatcutSpecialEffectUsed ?? []);
    return declarations.length ? [{
      assetId: asset.id,
      declarations,
      bindings: [],
      issues: []
    }] : [];
  });
  if (!consumers.length) return {
    consumers,
    sources: []
  };
  const consumerAssets = new Map(consumers.map((consumer) => [consumer.assetId, consumer]));
  const assets = Object.fromEntries([...rows.assets.video.map((row) => [row.id, {
    ...row,
    type: "video"
  }]), ...rows.assets.image.map((row) => [row.id, {
    ...row,
    type: "image"
  }]), ...rows.assets.motionGraphic.map((row) => [row.id, {
    ...row,
    type: "motion-graphic"
  }])]);
  const sourceRows = new Map([...rows.assets.video, ...rows.assets.image].map((row) => [row.id, row]));
  const requirements = /* @__PURE__ */ new Map();
  const frameRate = rows.timelines[0]?.fps ?? 30;
  const visualAssetIds = {
    video: new Set(rows.assets.video.map((asset) => asset.id)),
    image: new Set(rows.assets.image.map((asset) => asset.id)),
    gif: new Set((rows.assets.gif ?? []).map((asset) => asset.id)),
    svg: new Set((rows.assets.svg ?? []).map((asset) => asset.id)),
    motionGraphic: new Set(rows.assets.motionGraphic.map((asset) => asset.id))
  };
  for (const timeline of rows.timelines) {
    const localFrame = (frame) => convertSecondsToFrame(convertFrameToSeconds(convertNumberToFrame(frame), timeline.fps), frameRate);
    const localDuration = (start, duration) => subtract(localFrame(add(convertNumberToFrame(start), convertNumberToFrame(duration))), localFrame(start));
    const tracks = rows.tracks.filter((track) => track.timelineId === timeline.id && track.trackType !== "caption").sort((a, b) => a.order - b.order);
    const trackIds = new Set(tracks.map((track) => track.id));
    const nativeVisualItems = [...rows.items.video.filter((item) => visualAssetIds.video.has(item.assetId)), ...rows.items.image.filter((item) => visualAssetIds.image.has(item.assetId)), ...(rows.items.gif ?? []).filter((item) => visualAssetIds.gif.has(item.assetId)), ...(rows.items.svg ?? []).filter((item) => visualAssetIds.svg.has(item.assetId)), ...rows.items.motionGraphic.filter((item) => visualAssetIds.motionGraphic.has(item.assetId)), ...rows.items.solid ?? [], ...rows.items.text ?? []];
    const inputTracks = tracks.filter((track) => track.trackType === "video").map((track) => ({
      id: track.id,
      hidden: track.hidden,
      items: nativeVisualItems.filter((item) => item.trackId === track.id).sort((left, right) => localFrame(left.from) - localFrame(right.from) || left.id.localeCompare(right.id)).map((item) => item.id)
    }));
    const items = [...rows.items.video.map((row) => ({
      ...row,
      type: "video"
    })), ...rows.items.image.map((row) => ({
      ...row,
      type: "image"
    })), ...rows.items.motionGraphic.map((row) => ({
      ...row,
      type: "motion-graphic"
    }))].filter((item) => trackIds.has(item.trackId));
    const projectedTracks = tracks.map((track) => ({
      ...track,
      locked: track.locked ?? false,
      trackType: track.trackType,
      items: items.filter((item) => item.trackId === track.id).map((item) => item.id)
    }));
    const state = {
      fps: timeline.fps,
      compositionWidth: timeline.compositionWidth,
      compositionHeight: timeline.compositionHeight,
      originalAspectRatio: null,
      items: Object.fromEntries(items.map((item) => [item.id, item])),
      videoTracks: projectedTracks.filter((track) => track.trackType === "video"),
      audioTracks: projectedTracks.filter((track) => track.trackType === "audio"),
      captionsItem: null,
      captionOverrides: {},
      effects: [],
      transitions: {}
    };
    for (const scope of resolveSpecialProtocolScopes(state, assets)) {
      const item = state.items[scope.consumerId];
      if (item?.type !== "motion-graphic" || scope.ids.length) continue;
      consumerAssets.get(item.assetId)?.issues.push(`Consumer ${scope.consumerId} has no compatible source for ${scope.keys.join(", ")}`);
    }
    for (const binding of resolveSpecialEffectBindings(state, assets)) {
      const item = state.items[binding.consumerId];
      if (item?.type !== "motion-graphic") continue;
      const consumer = consumerAssets.get(item.assetId);
      if (!consumer) continue;
      const planned = {
        inputTracks,
        frameRate,
        consumerStartFrame: localFrame(item.from),
        consumerDurationFrames: localDuration(item.from, item.durationInFrames),
        sourceStartFrame: localFrame(binding.item.from),
        sourceDurationFrames: localDuration(binding.item.from, binding.item.durationInFrames),
        sourceInSeconds: binding.item.type === "video" ? binding.item.videoStartFromInSeconds : 0,
        playbackRate: binding.item.type === "video" ? binding.item.playbackRate : 1,
        image: binding.item.type === "image",
        item: {
          left: binding.item.left,
          top: binding.item.top,
          width: binding.item.width,
          height: binding.item.height,
          rotation: binding.item.rotation,
          cropLeft: binding.item.cropLeft,
          cropRight: binding.item.cropRight,
          cropTop: binding.item.cropTop,
          cropBottom: binding.item.cropBottom
        },
        localSpace: {
          designWidth: assets[item.assetId].width,
          designHeight: assets[item.assetId].height,
          left: item.left,
          top: item.top,
          width: item.width,
          height: item.height,
          rotation: item.rotation
        },
        consumerId: binding.consumerId,
        timelineId: timeline.id,
        sourceItemId: binding.item.id,
        sourceAssetId: binding.assetId,
        effect: binding.effect,
        fromFrame: localFrame(binding.from),
        toFrame: localFrame(binding.to),
        startTick: binding.start,
        endTick: binding.end,
        ...binding.configuration ? {
          configuration: binding.configuration
        } : {}
      };
      if (!planned.image) {
        const first = Math.max(planned.consumerStartFrame, planned.sourceStartFrame);
        const last = Math.min(planned.consumerStartFrame + planned.consumerDurationFrames, planned.sourceStartFrame + planned.sourceDurationFrames);
        const tickAt = (frame) => (planned.sourceInSeconds + (frame - planned.sourceStartFrame) / frameRate * planned.playbackRate) * 30;
        planned.startTick = Math.max(0, Math.min(planned.startTick, Math.floor(tickAt(first))));
        planned.endTick = Math.max(planned.endTick, Math.ceil(tickAt(last)));
      }
      consumer.bindings.push(planned);
      const demands = requirements.get(binding.assetId) ?? [];
      demands.push(planned);
      requirements.set(binding.assetId, demands);
    }
  }
  const sources = [];
  for (const [sourceAssetId, demands] of requirements) {
    const row = sourceRows.get(sourceAssetId);
    const sourceKey = specialEffectSourceKey(row);
    if (!sourceKey) {
      for (const consumer of consumers.filter((entry) => entry.bindings.some((binding) => binding.sourceAssetId === sourceAssetId))) consumer.issues.push(`Source ${sourceAssetId} has no stable analysis identity`);
      continue;
    }
    const published = specialEffectsManifestSchema.parse(row.chatcutSpecialEffects ?? {});
    const manifest = {};
    for (const demand of demands) {
      const selected = (published[demand.effect] ?? []).filter((reference) => specialEffectVariant(reference.configuration) === specialEffectVariant(demand.configuration) && reference.start < demand.endTick && reference.end > demand.startTick);
      const prior = manifest[demand.effect] ?? [];
      manifest[demand.effect] = [...prior, ...selected.filter((reference) => !prior.some((entry) => entry.sha256 === reference.sha256))];
    }
    sources.push({
      sourceAssetId,
      sourceKey,
      manifest
    });
  }
  for (const consumer of consumers) {
    if (!consumer.bindings.length) consumer.issues.push("No compatible placed source is bound to this Motion Graphic");
    if (consumer.declarations.some((declaration) => specialEffectDeclarationKey(declaration) === "transcription_v1")) consumer.issues.push("Saved transcription protocol migration is not available for this asset");
  }
  return {
    consumers,
    sources
  };
}
const MAX_ROWS = 1e5;
const SNAPSHOT_SCHEMA_VERSION = 1;
const SNAPSHOT_BUSY_RETRY_BUDGET_MS = convertNumberToMilliseconds(12e4);
const MAX_SNAPSHOT_BUSY_RETRIES = 12;
const SNAPSHOT_READ_RETRY_DELAYS_MS = [300, 1200];
async function materializeCloudProject(projectId, onProgress, signal, options) {
  const bridge = getDesktopBridge().project;
  signal?.throwIfAborted();
  if (!options?.restoreDeleted) {
    const destination = await bridge.locatePath(projectId);
    if (!destination.ok) throw new Error(destination.message);
    if (destination.exists) return {
      missingAssetIds: [],
      projectPath: destination.projectPath
    };
  }
  const snapshotRows = await readCloudProjectRows(projectId, onProgress, signal);
  enforceReadLimits(snapshotRows);
  const {
    rows,
    removedTransitionIds
  } = recoverInaudibleCloudTransitions(snapshotRows);
  signal?.throwIfAborted();
  const project = convertCloudProjectRowsToMemoryProjectModel(await resolveCloudProjectLutSources(rows, signal));
  const sources = getCloudAssetSources(projectId, rows.assets);
  const unsubscribe = bridge.onCloudImportProgress((progress) => {
    if (progress.projectId === projectId) onProgress?.(progress);
  });
  const cancel = () => {
    void bridge.cancelCloudImport(projectId).catch(() => void 0);
  };
  signal?.addEventListener("abort", cancel, {
    once: true
  });
  try {
    signal?.throwIfAborted();
    const result = await bridge.materializeCloud({
      ...options?.restoreDeleted ? {
        restoreDeleted: true
      } : {},
      chatBlocks: rows.chatBlocks,
      cloudSource: {
        projectId,
        assetVersions: Object.fromEntries(sources.flatMap((source) => source.sourceVersion ? [[source.assetId, source.sourceVersion]] : []))
      },
      codeAssetSources: Object.fromEntries(Object.values(project.assets).flatMap((asset) => {
        if (asset.type !== "motion-graphic" && asset.type !== "pixel-effect" && asset.type !== "pixel-transition" && asset.type !== "lut" || asset.id.startsWith("builtin:")) return [];
        const code = "code" in asset ? asset.code : void 0;
        if (typeof code !== "string" || !code.trim()) throw new Error(`Cloud asset ${asset.id} has no source.`);
        return [[asset.id, {
          code,
          kind: asset.type
        }]];
      })),
      project,
      specialEffects: planCloudSpecialEffects(rows),
      sources,
      timestamps: {
        createdAt: Number(rows.project.createdAt),
        updatedAt: Number(rows.project.updatedAt)
      },
      thumbnailUrl: rows.project.thumbnailUrl
    });
    signal?.throwIfAborted();
    if (removedTransitionIds.length > 0) {
      const fields = {
        projectId,
        recoveryReason: "both_video_endpoints_audio_detached",
        recoveredTransitionCount: removedTransitionIds.length,
        recoveredTransitionIds: removedTransitionIds.slice(0, 20),
        recoveredTransitionIdsOmittedCount: Math.max(0, removedTransitionIds.length - 20)
      };
      logDesktopTelemetry({
        eventName: "desktop.project_cloud_import_recovered",
        level: "warn",
        fields
      });
      try {
        ingest({
          eventName: "desktop.project_cloud_import_recovered",
          level: "warn",
          ...fields
        });
      } catch {
      }
    }
    return result;
  } finally {
    signal?.removeEventListener("abort", cancel);
    unsubscribe();
  }
}
async function retryCloudProjectMedia(projectId, assetIds) {
  const requested = new Set(assetIds);
  if (requested.size === 0) return 0;
  const bridge = getDesktopBridge().project;
  const state = await bridge.listCloudMedia({
    projectId,
    assetIds: [...requested]
  });
  const rows = await readCloudProjectRows(state.cloudSource?.projectId ?? projectId);
  const sources = getCloudAssetSources(projectId, rows.assets).filter((source) => requested.has(source.assetId) && source.remoteUrl?.trim());
  if (sources.some((source) => {
    const expected = state.cloudSource?.assetVersions[source.assetId];
    return expected && expected !== source.sourceVersion;
  })) throw new Error(i18n._(
    /*i18n*/
    {
      id: "xGj0oC"
    }
  ));
  if (sources.length === 0) return 0;
  return bridge.retryCloudMedia({
    projectId,
    sources
  });
}
async function readCloudProjectRows(projectId, onProgress, signal) {
  signal?.throwIfAborted();
  onProgress?.({
    completed: 0,
    phase: "reading",
    projectId,
    total: 1
  });
  const snapshot = await readCloudProjectSnapshot(projectId, signal);
  if (snapshot.schemaVersion !== SNAPSHOT_SCHEMA_VERSION) {
    throw new Error(`Unsupported cloud Project snapshot version ${snapshot.schemaVersion}`);
  }
  if (snapshot.rows?.project?.id !== projectId) {
    throw new Error("Cloud Project snapshot does not match requested project");
  }
  if (!Array.isArray(snapshot.rows.chatBlocks)) {
    throw new Error("Cloud Project snapshot is missing chat history");
  }
  signal?.throwIfAborted();
  onProgress?.({
    completed: 1,
    phase: "reading",
    projectId,
    total: 1
  });
  return snapshot.rows;
}
async function readCloudProjectSnapshot(projectId, signal) {
  const startedAtMs = convertNumberToMilliseconds(Date.now());
  let busyRetries = 0;
  let transientRetries = 0;
  for (; ; ) {
    signal?.throwIfAborted();
    const timeout = AbortSignal.timeout(95e3);
    const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
    try {
      return await fetchApi(`api/projects/${projectId}/import-snapshot`, {
        signal: requestSignal
      }, {
        maxRetries: 0
      });
    } catch (error) {
      signal?.throwIfAborted();
      if (isSnapshotCapacityError(error)) {
        const suggestedMs = typeof error.retryAfterSeconds === "number" && Number.isFinite(error.retryAfterSeconds) && error.retryAfterSeconds > 0 ? multiply(convertNumberToMilliseconds(1e3), error.retryAfterSeconds) : convertNumberToMilliseconds(2e3);
        const delayMs = add(max(suggestedMs, min(multiply(convertNumberToMilliseconds(2e3), 2 ** busyRetries), convertNumberToMilliseconds(1e4))), floor(multiply(convertNumberToMilliseconds(500), Math.random())));
        if (busyRetries >= MAX_SNAPSHOT_BUSY_RETRIES || add(subtract(convertNumberToMilliseconds(Date.now()), startedAtMs), delayMs) >= SNAPSHOT_BUSY_RETRY_BUDGET_MS) {
          throw error;
        }
        busyRetries++;
        await abortableSleep(delayMs, signal);
        continue;
      }
      if (transientRetries >= SNAPSHOT_READ_RETRY_DELAYS_MS.length || !timeout.aborted && !isRetryableSnapshotRead(error)) {
        throw error;
      }
      await abortableSleep(SNAPSHOT_READ_RETRY_DELAYS_MS[transientRetries++], signal);
    }
  }
}
function isSnapshotCapacityError(error) {
  return typeof error === "object" && error !== null && "status" in error && error.status === 503 && "code" in error && typeof error.code === "string" && ["import_user_busy", "import_queue_full", "import_queue_timeout", "import_capacity_unavailable"].includes(error.code);
}
function isRetryableSnapshotRead(error) {
  if (!error || typeof error !== "object") return false;
  const status = "status" in error ? error.status : void 0;
  const name = "name" in error ? error.name : void 0;
  return name === "TimeoutError" || status === 0 || status === 404 || typeof status === "number" && status >= 500;
}
function getCloudAssetSources(projectId, assets) {
  return [...assets.audio, ...assets.video, ...assets.image, ...assets.gif, ...assets.svg].map((row) => {
    const remoteUrl = "remoteUrl" in row ? row.remoteUrl : null;
    const sourceVersion = getRemoteAssetSourceVersion({
      contentSha256: "contentSha256" in row && typeof row.contentSha256 === "string" ? row.contentSha256 : void 0,
      remoteFileKey: "remoteFileKey" in row && typeof row.remoteFileKey === "string" ? row.remoteFileKey : void 0,
      remoteUrl
    });
    return {
      assetId: row.id,
      filename: row.filename,
      projectId,
      remoteUrl,
      ...sourceVersion ? {
        sourceVersion
      } : {}
    };
  });
}
function enforceReadLimits(rows) {
  const rowCount = 1 + rows.timelines.length + rows.tracks.length + rows.markers.length + rows.mediaPoolEntries.length + rows.captionCueChunks.length + rows.captionCueTranslationChunks.length + rows.chatBlocks.length + (rows.legacyCaptions ? Object.values(rows.legacyCaptions).reduce((total, value) => total + (Array.isArray(value) ? value.length : 0), 0) : 0) + rows.transcription.speakers.length + rows.transcription.utterances.length + rows.transcription.words.length + Object.values(rows.assets).reduce((total, values) => total + values.length, 0) + Object.values(rows.items).reduce((total, values) => total + values.length, 0);
  if (rowCount > MAX_ROWS) throw new Error(`Project exceeds ${MAX_ROWS} rows`);
}
async function readCloudWorkflowAsset(projectId, assetId) {
  const rows = await readCloudProjectRows(projectId);
  enforceReadLimits(rows);
  const asset = convertCloudProjectRowsToMemoryProjectModel(await resolveCloudProjectLutSources(rows)).assets[assetId];
  const source = getCloudAssetSources(projectId, rows.assets).find((value) => value.assetId === assetId);
  if (!asset || !source?.remoteUrl || asset.type !== "image" && asset.type !== "video") throw new Error("The workflow output is unavailable in its project.");
  const local = await getDesktopBridge().assets.ensureLocalSource({
    ...source,
    projectAssetType: asset.type
  });
  if (!local.ok) throw new Error(local.message);
  return {
    ...asset,
    path: local.locator.localPath
  };
}
const cloudProjectImport = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  convertCloudProjectRowsToMemoryProjectModel,
  materializeCloudProject,
  readCloudWorkflowAsset,
  retryCloudProjectMedia
}, Symbol.toStringTag, { value: "Module" }));
export {
  BUILTIN_AUDIO_CROSS_FADE_TRANSITION_ID as B,
  CaptionPlanningError as C,
  resolveCaptionTokenInlineStyleSegments as a,
  resolveCaptionTextInlineStyleSegments as b,
  convertCloudProjectRowsToMemoryProjectModel as c,
  projectCaptionTimedTokensForMediaItems as d,
  isSilenceMarker as e,
  fitCaptionFrameSplitWords as f,
  getCaptionFrameSplitIndex as g,
  createDefaultCaptionsItem as h,
  isOriginalTranscriptVariant as i,
  findBuiltinTransition as j,
  isBuiltinAudioTransitionId as k,
  lutSourceFormat as l,
  cloudProjectImport as m,
  prepareCaptionFrameSplitWords as p,
  retryCloudProjectMedia as r,
  withCanonicalCaptionStyle as w
};
