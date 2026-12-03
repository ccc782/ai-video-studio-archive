import { to as curvePropertyPointsSchema, iE as jsonValue, tp as pathPropertyPointsSchema, tq as rasterValueSchema, tr as listPropertyValuesSchema, gE as array, gH as object, ts as instantiateAssetProperties, gI as number, ke as getCaptionFontSizeBasis, d3 as assetPropertySchema, aQ as findCaptionCardTarget, hz as mergeCaptionStyles, aJ as rejectedEdit, l2 as setCaptionCardStyle, pu as materializeCaptionStyleOverrides, ho as snapshotCaptionCardPreset, kB as applyCaptionStyle, aL as acceptedEdit, gG as literal, gF as _enum, gJ as union, gC as string, h9 as boolean, hY as json, kc as getCaptionTokenDisplayText, kn as computeCaptionTextWidth, fB as CAPTION_MAX_LINES_AUTO, tt as breakWordsIntoLines, kr as buildLineText, kl as detectWordLanguages, o6 as isCaptionMaxLinesAuto, kh as resolveCaptionPlanningMaxLines, tu as attachCaptionPunctuationTokens, tv as getCaptionCharacterBudgetWidth, gT as getPresetConfigOrNull, gS as DEFAULT_CAPTION_PRESET, tw as resolveCaptionPunctuationMode, t4 as sanitizeCaptionPresetStyleSnapshot, k2 as getPresetConfig, tx as isCjkCaptionLanguageCode, ty as getAugmentedNamespace, tz as acorn, ra as getDefaultExportFromCjs, h8 as Parser } from "./index-B3mT3MQl.js";
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
const unit = number().finite().min(0).max(1);
const linearMaskStopsSchema = array(object({
  position: unit,
  opacity: unit
})).min(2).max(8);
function sortLinearMaskStops(stops) {
  return stops.map((stop) => ({
    ...stop
  })).sort((a, b) => a.position - b.position);
}
function resolveAssetPropertyValue(property, value) {
  switch (property.type) {
    case "group":
      throw new TypeError("Group properties have no value");
    case "list":
      return listPropertyValuesSchema(property).parse(value === void 0 ? property.defaultValue : value);
    case "raster":
      return rasterValueSchema.nullable().parse(value === void 0 ? property.defaultValue : value);
    case "path":
      return pathPropertyPointsSchema(property).parse(value === void 0 ? property.defaultValue : value);
    case "data":
      return jsonValue.parse(value === void 0 ? property.defaultValue : value);
    case "toggle":
    case "boolean":
      if (value === true || value === "true") return true;
      if (value === false || value === "false") return false;
      return property.defaultValue ?? true;
    case "seconds":
    case "hz":
    case "db":
    case "percent":
    case "color-slider":
    case "number": {
      if (value === null && "nullable" in property && property.nullable) return null;
      let number2 = Number.NaN;
      if (typeof value === "number") number2 = value;
      else if (typeof value === "string" && value.trim()) number2 = Number(value);
      return Number.isFinite(number2) ? number2 : property.defaultValue;
    }
    case "select":
      return typeof value === "string" && property.options.some((option) => option.value === value) ? value : property.defaultValue;
    case "vec2":
    case "vec3":
    case "vec4": {
      const size = property.type === "vec2" ? 2 : property.type === "vec3" ? 3 : 4;
      return Array.isArray(value) && value.length === size && value.every((component) => Number.isFinite(component)) ? value.slice(0, size) : property.defaultValue;
    }
    case "opacity-stops": {
      const parsed = linearMaskStopsSchema.safeParse(value);
      return parsed.success ? sortLinearMaskStops(parsed.data) : property.defaultValue;
    }
    case "curve": {
      const parsed = curvePropertyPointsSchema(property).safeParse(value);
      return parsed.success ? parsed.data : property.defaultValue;
    }
    default:
      return typeof value === "string" ? value : property.defaultValue;
  }
}
function packAssetPropertyOverrides(schema, overrides) {
  if (!overrides) return null;
  const schemaByKey = new Map(instantiateAssetProperties(schema, overrides).map((property) => [property.key, property]));
  const visit = (properties) => {
    for (const property of properties) {
      if (property.key !== void 0) schemaByKey.set(property.key, property);
      if (property.type === "group" || property.type === "toggle") visit(property.properties);
    }
  };
  visit(schema ?? []);
  const result = {};
  for (const [key, value] of Object.entries(overrides)) {
    const property = schemaByKey.get(key);
    if (!property) {
      if (value !== null && value !== void 0 && value !== "") {
        result[key] = jsonValue.parse(value);
      }
      continue;
    }
    let resolved;
    let equalsDefault;
    if (property.type === "raster" || property.type === "path" || property.type === "list" || property.type === "data") {
      resolved = resolveAssetPropertyValue(property, value);
      equalsDefault = JSON.stringify(resolved) === JSON.stringify(property.defaultValue);
    } else if (property.type === "curve") {
      resolved = curvePropertyPointsSchema(property).parse(value);
      equalsDefault = JSON.stringify(resolved) === JSON.stringify(property.defaultValue);
    } else if (property.type === "opacity-stops") {
      resolved = sortLinearMaskStops(linearMaskStopsSchema.parse(value));
      equalsDefault = JSON.stringify(resolved) === JSON.stringify(sortLinearMaskStops(property.defaultValue));
    } else {
      if (property.type === "group") continue;
      resolved = resolveAssetPropertyValue(property, value);
      if (Array.isArray(resolved) && Array.isArray(property.defaultValue)) {
        equalsDefault = resolved[0] === property.defaultValue[0] && resolved[1] === property.defaultValue[1];
      } else {
        equalsDefault = resolved === property.defaultValue;
      }
    }
    if (!equalsDefault) result[key] = resolved;
  }
  return Object.keys(result).length > 0 ? result : null;
}
const themes = /* @__PURE__ */ new Set(["auto", "blue", "magenta", "ochre", "paper", "red"]);
function captionThemeColorPropertyChange(declaredProperties, key, value) {
  const mode = key === "heroColor" || key === "smallColor" ? getCaptionThemeColorMode(declaredProperties) : void 0;
  return {
    [key]: value,
    ...mode ? {
      [mode]: false
    } : {}
  };
}
function getCaptionThemeColorMode(declaredProperties) {
  const properties = [];
  const collect = (entries) => {
    for (const property of entries) {
      properties.push(property);
      if (property.type === "group" || property.type === "toggle") collect(property.properties ?? []);
    }
  };
  collect(declaredProperties ?? []);
  const definition = (key, type) => {
    const matches = properties.filter((property) => property.key === key);
    return matches.length === 1 && matches[0].type === type ? matches[0] : void 0;
  };
  const mode = definition("useThemeColors", "boolean");
  const theme = definition("theme", "select");
  const options = theme?.options?.map((option) => option.value);
  return mode && definition("heroColor", "color") && definition("smallColor", "color") && options?.length === themes.size && new Set(options).size === themes.size && options.every((value) => typeof value === "string" && themes.has(value)) ? mode.key : void 0;
}
const fontBindings = /* @__PURE__ */ new WeakMap();
const genericFamilies = /* @__PURE__ */ new Set(["serif", "sans-serif", "monospace", "cursive", "fantasy", "system-ui", "inherit", "initial"]);
function bindCaptionTemplateFonts(template) {
  const cached = fontBindings.get(template);
  if (cached) return cached;
  const properties = template.properties;
  const existing = Array.isArray(properties?.fontFallbacks) ? properties.fontFallbacks.filter((family) => typeof family === "string") : [];
  const families = new Set(existing);
  for (const [key, value] of Object.entries(properties ?? {})) {
    if (!/(?:font|family)(?:cjk|latin|\d+)?$/i.test(key) || typeof value !== "string") continue;
    for (const part of value.match(/(?:[^,"']|"[^"]*"|'[^']*')+/g) ?? []) {
      const family = part.trim().replace(/^["']|["']$/g, "");
      if (family && !genericFamilies.has(family.toLowerCase())) families.add(family);
    }
  }
  const result = families.size === existing.length ? template : {
    ...template,
    properties: {
      ...properties,
      fontFallbacks: [...families]
    }
  };
  fontBindings.set(template, result);
  return result;
}
function bindCaptionTemplateComposition(template, compositionWidth, compositionHeight) {
  const captionFontSizeBasis = getCaptionFontSizeBasis(compositionWidth, compositionHeight);
  if (template.properties?.captionCompositionWidth === compositionWidth && template.properties?.captionCompositionHeight === compositionHeight && template.properties?.captionFontSizeBasis === captionFontSizeBasis) return template;
  return {
    ...template,
    properties: {
      ...template.properties,
      captionCompositionWidth: compositionWidth,
      captionCompositionHeight: compositionHeight,
      captionFontSizeBasis
    }
  };
}
const CAPTION_TEMPLATE_CONTROLS = "__chatcutCaptionControls";
function normalizeCaptionTemplateControls(value) {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    const parsed = assetPropertySchema.safeParse(entry);
    return parsed.success ? [parsed.data] : [];
  });
}
function withCaptionTemplateControls(template, definitions) {
  const properties = normalizeCaptionTemplateControls(definitions);
  if (!properties.length) return template;
  const defaults = {};
  const collect = (entries) => {
    for (const property of entries) {
      if (property.type !== "group") defaults[property.key] = property.defaultValue;
      if (property.type === "group" || property.type === "toggle") collect(property.properties);
    }
  };
  collect(properties);
  return {
    ...template,
    properties: {
      ...defaults,
      ...template.properties,
      [CAPTION_TEMPLATE_CONTROLS]: properties
    }
  };
}
function resolveCaptionTemplate(item, scope) {
  const target = scope.kind === "card" ? findCaptionCardTarget(item, scope.target) : null;
  if (target?.status === "rejected") return null;
  const trackId = scope.kind === "track" ? scope.trackId : target?.value.trackId;
  const track = item.captionModel?.tracks.find((entry) => entry.id === trackId);
  if (!track) return null;
  const card = target?.status === "accepted" ? track?.cards.find((entry) => entry.id === target.value.cardId) : null;
  return mergeCaptionStyles(item, track?.style ?? {}, card?.style ?? {}).template ?? null;
}
function inferCaptionTemplateControls(template) {
  return Object.entries(template.properties ?? {}).flatMap(([key, value]) => {
    if (key.startsWith("__") || ["caption", "captionPresetKey", "captionCompositionWidth", "captionCompositionHeight", "captionFontSizeBasis", "fontFallbacks"].includes(key)) return [];
    const label = key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]/g, " ").replace(/^./, (letter) => letter.toUpperCase());
    if (typeof value === "number") return [{
      key,
      label,
      type: "number",
      defaultValue: value
    }];
    if (typeof value === "boolean") return [{
      key,
      label,
      type: "boolean",
      defaultValue: value
    }];
    if (typeof value !== "string") return [];
    const type = /color|colour|fill|stroke/i.test(key) && /^(#|rgba?\(|hsla?\()/i.test(value) ? "color" : /font|family/i.test(key) ? "font" : "text";
    return [{
      key,
      label,
      type,
      defaultValue: value
    }];
  });
}
function changeCaptionTemplateProperty(options) {
  return changeCaptionTemplate({
    ...options,
    update: (template) => {
      const value = resolveAssetPropertyValue(options.property, options.value);
      const declared = template.properties?.[CAPTION_TEMPLATE_CONTROLS];
      const properties = declared !== void 0 ? normalizeCaptionTemplateControls(declared) : options.properties;
      const declaredProperties = declared !== void 0 ? properties : options.declaredProperties;
      return bindCaptionTemplateFonts(withCaptionTemplateControls({
        ...template,
        properties: {
          ...template.properties,
          ...captionThemeColorPropertyChange(declaredProperties, options.property.key, value)
        }
      }, properties));
    }
  });
}
function changeCaptionTemplate(options) {
  return (executor) => {
    let item = executor.timeline.captions;
    if (!item || item.id !== options.itemId || !options.scopes.length) return rejectedEdit("missing-caption-item", "desktop.caption-template-property", "The caption editing target is unavailable");
    for (const scope of options.scopes) {
      const template = resolveCaptionTemplate(item, scope);
      if (!template || template.path !== options.template.path || template.runtime !== options.template.runtime) return rejectedEdit("edit-scope-changed", "desktop.caption-template-property", "The caption renderer changed during the edit");
      const next = options.update(template);
      if (scope.kind === "card") {
        const target = findCaptionCardTarget(item, scope.target);
        if (target.status === "rejected") return target;
        const card = item.captionModel.tracks.find((entry) => entry.id === target.value.trackId).cards.find((entry) => entry.id === target.value.cardId);
        item = setCaptionCardStyle(item, target.value, {
          ...card.style,
          template: next
        });
      } else {
        item = materializeCaptionStyleOverrides(item, scope.trackId);
        const lockedBaseline = item;
        item = {
          ...item,
          captionModel: {
            ...item.captionModel,
            tracks: item.captionModel.tracks.map((track2) => track2.id === scope.trackId && track2.cards.some((card) => card.locked) ? {
              ...track2,
              cards: track2.cards.map((card) => card.locked ? snapshotCaptionCardPreset(lockedBaseline, {
                trackId: track2.id,
                cardId: card.id
              }) : card)
            } : track2)
          }
        };
        const track = item.captionModel.tracks.find((entry) => entry.id === scope.trackId);
        item = applyCaptionStyle(item, scope, {
          ...track.style,
          template: next
        });
      }
    }
    executor.updateCaptions(item);
    return acceptedEdit();
  };
}
const CSS_LENGTH_PATTERN = /^([+-]?(?:\d+(?:\.\d+)?|\.\d+))(em|px)?$/i;
const FUNCTION_COLOR_PATTERN = /^(hsla?|rgba?)\((.*)\)$/i;
const HEX_COLOR_PATTERN = /^#[\da-f]+$/i;
function formatNumber(value) {
  const rounded = Math.round(value * 1e6) / 1e6;
  return String(Object.is(rounded, -0) ? 0 : rounded);
}
function parseCssLength(value, {
  allowNegative
}) {
  const match = CSS_LENGTH_PATTERN.exec(value);
  if (!match) return null;
  const number2 = Number(match[1]);
  if (!Number.isFinite(number2) || !allowNegative && number2 < 0) return null;
  if (match[2] == null && number2 !== 0) return null;
  return `${formatNumber(number2)}${match[2]?.toLowerCase() ?? "px"}`;
}
function cssLengthSchema({
  allowNegative
}) {
  return string().trim().refine((value) => parseCssLength(value, {
    allowNegative
  }) != null, "Expected a CSS length using px or em").transform((value) => parseCssLength(value, {
    allowNegative
  }));
}
function normalizeCssColor(value) {
  const trimmed = value.trim();
  const lower = trimmed.toLowerCase();
  if (lower === "transparent") return "transparent";
  if (lower === "currentcolor") return "currentColor";
  if (HEX_COLOR_PATTERN.test(trimmed)) {
    if (![4, 5, 7, 9].includes(trimmed.length)) return null;
    if (trimmed.length === 4 || trimmed.length === 5) {
      return `#${lower.slice(1).split("").map((character) => character.repeat(2)).join("")}`;
    }
    return lower;
  }
  const match = FUNCTION_COLOR_PATTERN.exec(trimmed);
  if (!match) return null;
  const functionName = match[1].toLowerCase();
  const parts = match[2].split(",").map((part) => part.trim());
  const expectedParts = functionName.endsWith("a") ? 4 : 3;
  if (parts.length !== expectedParts) return null;
  const alpha = functionName.endsWith("a") ? normalizeAlpha(parts[3]) : null;
  if (functionName.endsWith("a") && alpha == null) return null;
  if (functionName.startsWith("rgb")) {
    const usesPercent = parts.slice(0, 3).every((part) => part.endsWith("%"));
    const usesNumber = parts.slice(0, 3).every((part) => !part.endsWith("%"));
    if (!usesPercent && !usesNumber) return null;
    const channels = parts.slice(0, 3).map((part) => normalizeNumericComponent(part, {
      maximum: usesPercent ? 100 : 255,
      requirePercent: usesPercent
    }));
    if (channels.some((channel) => channel == null)) return null;
    return `${functionName}(${[...channels, ...alpha ? [alpha] : []].join(", ")})`;
  }
  const hue = normalizeNumericComponent(parts[0], {
    maximum: null,
    minimum: null,
    requirePercent: false
  });
  const saturation = normalizeNumericComponent(parts[1], {
    maximum: 100,
    requirePercent: true
  });
  const lightness = normalizeNumericComponent(parts[2], {
    maximum: 100,
    requirePercent: true
  });
  if (hue == null || saturation == null || lightness == null) return null;
  return `${functionName}(${[hue, saturation, lightness, ...alpha ? [alpha] : []].join(", ")})`;
}
function normalizeAlpha(value) {
  return normalizeNumericComponent(value, {
    maximum: value.endsWith("%") ? 100 : 1,
    requirePercent: value.endsWith("%")
  });
}
function normalizeNumericComponent(value, {
  maximum,
  minimum = 0,
  requirePercent
}) {
  const hasPercent = value.endsWith("%");
  if (hasPercent !== requirePercent) return null;
  const numericText = hasPercent ? value.slice(0, -1) : value;
  if (!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(numericText)) return null;
  const number2 = Number(numericText);
  if (!Number.isFinite(number2) || minimum != null && number2 < minimum || maximum != null && number2 > maximum) {
    return null;
  }
  return `${formatNumber(number2)}${hasPercent ? "%" : ""}`;
}
const captionCssColorSchema = string().trim().refine((value) => normalizeCssColor(value) != null, "Invalid CSS color").transform((value) => normalizeCssColor(value));
function splitOutsideParentheses(value, separator) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < value.length; index += 1) {
    const character = value[index];
    if (character === "(") depth += 1;
    if (character === ")") depth -= 1;
    const isSeparator = depth === 0 && (separator === "," ? character === "," : character != null && /\s/.test(character));
    if (!isSeparator) continue;
    const part = value.slice(start, index).trim();
    if (part) parts.push(part);
    start = index + 1;
  }
  const finalPart = value.slice(start).trim();
  if (finalPart) parts.push(finalPart);
  return parts;
}
function normalizeCssShadow(value, {
  allowInset,
  maximumLengths
}) {
  const trimmed = value.trim();
  if (trimmed.toLowerCase() === "none") return "none";
  const layers = splitOutsideParentheses(trimmed, ",");
  if (layers.length === 0) return null;
  const normalizedLayers = [];
  for (const layer of layers) {
    const tokens = splitOutsideParentheses(layer, " ");
    let colorCount = 0;
    let insetCount = 0;
    let lengthCount = 0;
    const lengths = [];
    const normalizedTokens = [];
    for (const token of tokens) {
      if (token.toLowerCase() === "inset") {
        insetCount += 1;
        normalizedTokens.push("inset");
        continue;
      }
      const color = normalizeCssColor(token);
      if (color != null) {
        colorCount += 1;
        normalizedTokens.push(color);
        continue;
      }
      const length = parseCssLength(token, {
        allowNegative: true
      });
      if (length == null) return null;
      lengthCount += 1;
      lengths.push(length);
      normalizedTokens.push(length);
    }
    if (colorCount > 1 || insetCount > (allowInset ? 1 : 0) || lengthCount < 2 || lengthCount > maximumLengths || lengths[2] != null && Number.parseFloat(lengths[2]) < 0) {
      return null;
    }
    normalizedLayers.push(normalizedTokens.join(" "));
  }
  return normalizedLayers.join(", ");
}
function cssShadowSchema(options) {
  return string().trim().max(512).refine((value) => normalizeCssShadow(value, options) != null, "Invalid CSS shadow").transform((value) => normalizeCssShadow(value, options));
}
const nonNegativeCssLengthSchema = cssLengthSchema({
  allowNegative: false
});
const positiveCssLengthSchema = nonNegativeCssLengthSchema.refine((value) => Number.parseFloat(value) > 0, "Expected a positive CSS length");
const signedCssLengthSchema = cssLengthSchema({
  allowNegative: true
});
const CUBIC_BEZIER_PATTERN = /^cubic-bezier\(\s*([^,]+),\s*([^,]+),\s*([^,]+),\s*([^\)]+)\s*\)$/i;
function normalizeCaptionCssEasing(value) {
  const normalized = value.trim().toLowerCase();
  if (["linear", "ease", "ease-in", "ease-out", "ease-in-out"].includes(normalized)) {
    return normalized;
  }
  const match = CUBIC_BEZIER_PATTERN.exec(normalized);
  if (!match) return null;
  const values = match.slice(1).map((part) => Number(part.trim()));
  if (values.length !== 4 || values.some((part) => !Number.isFinite(part)) || values[0] < 0 || values[0] > 1 || values[2] < 0 || values[2] > 1) {
    return null;
  }
  return `cubic-bezier(${values.map(formatNumber).join(", ")})`;
}
const captionCssEasingSchema = string().trim().refine((value) => normalizeCaptionCssEasing(value) != null, "Invalid CSS easing").transform((value) => normalizeCaptionCssEasing(value));
function normalizeCaptionCssClipPath(value) {
  const match = /^inset\(([^()]*)\)$/i.exec(value.trim());
  if (!match) return null;
  const parts = match[1].trim().split(/\s+/);
  if (parts.length < 1 || parts.length > 4) return null;
  const normalized = parts.map((part) => {
    const length = /^((?:\d+(?:\.\d+)?|\.\d+))(em|px|%)?$/i.exec(part);
    if (!length) return null;
    const number2 = Number(length[1]);
    const unit2 = length[2]?.toLowerCase();
    if (!Number.isFinite(number2) || unit2 === "%" && number2 > 100 || unit2 !== "%" && number2 > 1e4 || !unit2 && number2 !== 0) {
      return null;
    }
    return `${formatNumber(number2)}${unit2 ?? "px"}`;
  });
  if (normalized.some((part) => part == null)) return null;
  const [top, right = top, bottom = top, left = right] = normalized;
  if (parts.length === 3) return `inset(${top} ${right} ${bottom} ${right})`;
  return `inset(${top} ${right} ${bottom} ${left})`;
}
const captionCssClipPathSchema = string().trim().refine((value) => normalizeCaptionCssClipPath(value) != null, "Expected inset() with 1-4 values bounded to 0-100% or 0-10000px/em").transform((value) => normalizeCaptionCssClipPath(value));
const captionCssAnimationTransformSchema = object({
  rotate: number().finite().min(-3600).max(3600).optional(),
  scale: number().finite().min(0.01).max(10).optional(),
  translateX: signedCssLengthSchema.refine((value) => /(?:em|px)$/.test(value), "Expected px or em unit").optional(),
  translateY: signedCssLengthSchema.refine((value) => /(?:em|px)$/.test(value), "Expected px or em unit").optional()
}).strict().refine((value) => Object.keys(value).length > 0, "Expected a transform property");
const captionCssAnimationKeyframeSchema = object({
  clipPath: captionCssClipPathSchema.optional(),
  offset: number().finite().min(0).max(1),
  opacity: number().finite().min(0).max(1).optional(),
  transform: captionCssAnimationTransformSchema.optional()
}).strict().refine((value) => value.clipPath !== void 0 || value.opacity !== void 0 || value.transform !== void 0, "Expected clipPath, opacity, or transform");
const captionCssAnimationPhaseSchema = object({
  durationMs: number().finite().int().min(1).max(2e3),
  easing: captionCssEasingSchema.optional(),
  keyframes: array(captionCssAnimationKeyframeSchema).min(2).max(8)
}).strict().superRefine((value, context) => {
  if (value.keyframes[0]?.offset !== 0) {
    context.addIssue({
      code: "custom",
      message: "First keyframe offset must be 0"
    });
  }
  if (value.keyframes.at(-1)?.offset !== 1) {
    context.addIssue({
      code: "custom",
      message: "Last keyframe offset must be 1"
    });
  }
  for (let index = 1; index < value.keyframes.length; index += 1) {
    if (value.keyframes[index - 1].offset >= value.keyframes[index].offset) {
      context.addIssue({
        code: "custom",
        message: "Keyframe offsets must increase"
      });
    }
  }
});
const captionCssAnimationSchema = object({
  enter: captionCssAnimationPhaseSchema.optional(),
  exit: captionCssAnimationPhaseSchema.optional()
}).strict().refine((value) => value.enter !== void 0 || value.exit !== void 0, "Expected enter or exit animation");
const captionCssPropertiesSchema = object({
  backgroundColor: captionCssColorSchema.optional(),
  animation: captionCssAnimationSchema.optional(),
  borderRadius: nonNegativeCssLengthSchema.optional(),
  boxShadow: cssShadowSchema({
    allowInset: true,
    maximumLengths: 4
  }).optional(),
  color: captionCssColorSchema.optional(),
  fontFamily: string().trim().min(1).max(200).optional(),
  fontSize: positiveCssLengthSchema.optional(),
  fontStyle: _enum(["italic", "normal"]).optional(),
  fontWeight: union([string().trim(), number().int().min(1).max(1e3)]).transform(String).pipe(string().regex(/^(?:[1-9]\d{0,2}|1000|bold|normal)$/)).optional(),
  letterSpacing: signedCssLengthSchema.optional(),
  lineHeight: union([number().finite().positive(), string().trim().regex(/^(?:\d+(?:\.\d+)?|\.\d+)$/).transform(Number).pipe(number().finite().positive()), positiveCssLengthSchema]).optional(),
  opacity: number().finite().min(0).max(1).optional(),
  paddingBlock: nonNegativeCssLengthSchema.optional(),
  paddingInline: nonNegativeCssLengthSchema.optional(),
  textAlign: _enum(["center", "left", "right"]).optional(),
  textDecoration: _enum(["none", "underline"]).optional(),
  textShadow: cssShadowSchema({
    allowInset: false,
    maximumLengths: 3
  }).optional(),
  textTransform: _enum(["none", "uppercase"]).optional(),
  WebkitTextStrokeColor: captionCssColorSchema.optional(),
  WebkitTextStrokeWidth: nonNegativeCssLengthSchema.optional()
}).strict();
const captionStaticCssPropertiesSchema = captionCssPropertiesSchema.omit({
  animation: true
});
const captionStyleSheetV1Schema = object({
  activeCue: captionStaticCssPropertiesSchema.optional(),
  activeToken: captionCssPropertiesSchema.optional(),
  container: captionStaticCssPropertiesSchema.omit({
    opacity: true
  }).optional(),
  cue: captionStaticCssPropertiesSchema.optional(),
  decoration: captionStaticCssPropertiesSchema.optional(),
  token: captionCssPropertiesSchema.optional(),
  version: literal(1)
}).strict();
const CAPTION_STYLE_SLOTS = ["container", "cue", "activeCue", "token", "activeToken", "decoration"];
function normalizeLegacyCaptionAnimation(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  const animation = value;
  if (!Object.hasOwn(animation, "carryOver")) return value;
  const timing = animation.carryOver;
  if (!timing || typeof timing !== "object" || Array.isArray(timing)) return value;
  const legacy = timing;
  if (Object.keys(legacy).some((key) => key !== "durationMs" && key !== "easing") || typeof legacy.durationMs !== "number" || !Number.isInteger(legacy.durationMs) || legacy.durationMs < 1 || legacy.durationMs > 2e3 || legacy.easing !== void 0 && (typeof legacy.easing !== "string" || normalizeCaptionCssEasing(legacy.easing) === null)) return value;
  const {
    carryOver: _,
    ...canonical
  } = animation;
  if (canonical.enter !== void 0 || canonical.exit !== void 0) return canonical;
  return {
    ...canonical,
    enter: {
      durationMs: 140,
      easing: "ease-out",
      keyframes: [{
        offset: 0,
        clipPath: "inset(0px 100% 0px 0px)"
      }, {
        offset: 1,
        clipPath: "inset(0px 0px 0px 0px)"
      }]
    },
    exit: {
      durationMs: 100,
      easing: "ease-in",
      keyframes: [{
        offset: 0,
        clipPath: "inset(0px 0px 0px 0px)"
      }, {
        offset: 1,
        clipPath: "inset(0px 0px 0px 100%)"
      }]
    }
  };
}
function normalizeLegacyCaptionStyleAnimations(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  const sheet = value;
  const normalized = {
    ...sheet
  };
  for (const slot of ["token", "activeToken"]) {
    const properties = sheet[slot];
    if (!properties || typeof properties !== "object" || Array.isArray(properties)) continue;
    const css = properties;
    if (css.animation !== void 0) normalized[slot] = {
      ...css,
      animation: normalizeLegacyCaptionAnimation(css.animation)
    };
  }
  return normalized;
}
function normalizeCaptionStyleSheetV1(value) {
  const parsed = captionStyleSheetV1Schema.parse(normalizeLegacyCaptionStyleAnimations(value));
  const normalized = {
    version: 1
  };
  for (const slot of CAPTION_STYLE_SLOTS) {
    const properties = parsed[slot];
    if (properties && Object.keys(properties).length > 0) {
      normalized[slot] = properties;
    }
  }
  return normalized;
}
function cascadeCaptionStyleSheets(...layers) {
  const result = {
    version: 1
  };
  for (const layer of layers) {
    if (!layer) continue;
    const normalizedLayer = normalizeCaptionStyleSheetV1(layer);
    for (const slot of CAPTION_STYLE_SLOTS) {
      const patch = normalizedLayer[slot];
      if (!patch) continue;
      result[slot] = {
        ...result[slot],
        ...patch
      };
    }
  }
  return normalizeCaptionStyleSheetV1(result);
}
const captionRevealSchema = object({
  mode: _enum(["all", "progressive"]),
  unit: literal("word")
}).strict();
const captionPresentationV1Schema = object({
  chineseScript: _enum(["original", "simplified", "traditional"]).optional(),
  decorationSlot: object({
    defaultPosition: _enum(["above", "below"]),
    defaultSizeRatio: number().finite().nonnegative(),
    enabled: boolean(),
    tintWithHighlightColor: boolean()
  }).strict().nullable().optional(),
  direction: _enum(["ltr", "rtl"]).optional(),
  displayMode: _enum(["single", "stacked"]).optional(),
  explicitDirection: _enum(["ltr", "rtl"]).optional(),
  hidePunctuation: boolean().optional(),
  highlightAnimation: _enum(["bounce", "fade", "none", "slide"]).nullable().optional(),
  highlightColors: array(string()).nullable().optional(),
  highlightUnit: _enum(["line", "off", "word"]).optional(),
  punctuationMode: _enum(["all", "default", "none"]).optional(),
  reveal: captionRevealSchema.optional(),
  stackedActiveOnTop: boolean().optional(),
  stackedGap: number().finite().nullable().optional(),
  stackedLineTiltDeg: object({
    active: number().finite(),
    normal: number().finite()
  }).strict().nullable().optional(),
  wordGlow: object({
    blurInner: number().finite().nonnegative(),
    blurOuter: number().finite().nonnegative(),
    enabled: boolean(),
    outerAlpha: number().finite().min(0).max(1)
  }).strict().nullable().optional()
}).strict();
const captionPaginationV1Schema = object({
  maxCharactersPerLine: number().int().positive().nullable().optional(),
  maxLines: number().int().nonnegative().optional(),
  wordsPerPage: number().int().positive().nullable().optional()
}).strict();
const CAPTION_PRESENTATION_FIELDS_NOT_OWNED_BY_PRESETS = ["chineseScript", "reveal", "direction", "explicitDirection", "hidePunctuation", "punctuationMode"];
function captionPresetConfigToTemplateV1(id, config) {
  const cue = backgroundToCss(config.normalBackground);
  const activeBackground = backgroundToCss(config.highlightBackground);
  const stacked = config.displayMode === "stacked";
  const activeTokenAnimation = (config.highlightUnit ?? "word") === "word" ? config.wordHighlightAnimation : void 0;
  return {
    captionStyle: normalizeCaptionStyleSheetV1({
      activeCue: compactCss({
        ...stacked ? activeBackground : void 0,
        color: config.highlightColor
      }),
      activeToken: compactAnimatedCss({
        ...!stacked ? activeBackground : void 0,
        animation: activeTokenAnimation,
        color: config.highlightColor
      }),
      container: compactCss({
        fontStyle: captionFontStyle(config.fontVariant),
        fontWeight: config.fontWeight,
        letterSpacing: `${config.letterSpacing}px`,
        lineHeight: config.lineHeight,
        textAlign: config.align,
        textTransform: config.textTransform
      }),
      cue,
      token: compactAnimatedCss({
        animation: config.tokenAnimation,
        color: config.color,
        textShadow: canonicalLegacyShadow(config.textShadow),
        WebkitTextStrokeColor: config.strokeColor,
        WebkitTextStrokeWidth: `${config.strokeWidth}px`
      }),
      version: 1
    }),
    fontFallbacks: config.fontFallbacks,
    fontFamily: config.fontFamily,
    fontSizeRatio: config.fontSize,
    id,
    label: config.label,
    pagination: {
      wordsPerPage: config.wordsPerPage ?? null
    },
    presentation: {
      ...config.reveal ? {
        reveal: config.reveal
      } : {},
      decorationSlot: config.decorationSlot ?? null,
      displayMode: config.displayMode ?? "single",
      highlightAnimation: config.highlightBackground?.animation ?? "none",
      highlightColors: config.highlightColors ?? null,
      highlightUnit: config.highlightUnit ?? "word",
      stackedActiveOnTop: config.stackedActiveOnTop ?? false,
      stackedGap: config.stackedGap ?? null,
      stackedLineTiltDeg: config.stackedLineTiltDeg ?? null,
      wordGlow: config.wordGlow ?? null
    }
  };
}
function captionTemplateToStyleContractV1(template, fontSizeBasis) {
  return {
    captionStyle: normalizeCaptionStyleSheetV1({
      ...template.captionStyle,
      container: {
        ...template.captionStyle.container,
        fontSize: `${template.fontSizeRatio * fontSizeBasis}px`
      }
    }),
    fontFallbacks: template.fontFallbacks,
    fontFamily: template.fontFamily,
    pagination: template.pagination,
    presentation: template.presentation
  };
}
function mergeCaptionPresetPresentation(current, preset) {
  const merged = {
    ...preset ?? {}
  };
  for (const field of CAPTION_PRESENTATION_FIELDS_NOT_OWNED_BY_PRESETS) {
    if (current && Object.hasOwn(current, field)) {
      Object.assign(merged, {
        [field]: current[field]
      });
    }
  }
  return Object.keys(merged).length > 0 ? merged : void 0;
}
function backgroundToCss(background) {
  if (!background) return void 0;
  return compactCss({
    backgroundColor: background.color,
    borderRadius: `${background.borderRadius}px`,
    boxShadow: background.shadow ? canonicalLegacyShadow(background.shadow) : void 0,
    paddingBlock: `${background.paddingY}px`,
    paddingInline: `${background.paddingX}px`
  });
}
function canonicalLegacyShadow(value) {
  if (value === "none") return value;
  return value.replace(/(^|,\s*|\s)0(?=\s)/g, (_match, prefix) => `${prefix}0px`);
}
function captionFontStyle(value) {
  return value.toLowerCase().includes("italic") ? "italic" : "normal";
}
function compactAnimatedCss(properties) {
  if (!properties) return void 0;
  return Object.fromEntries(Object.entries(properties).filter(([, value]) => value !== void 0));
}
function compactCss(properties) {
  if (!properties) return void 0;
  return Object.fromEntries(Object.entries(properties).filter(([, value]) => value !== void 0));
}
const captionTemplateCapabilitiesSchema = array(object({
  id: string().min(1).max(128).regex(/^[A-Za-z_$][A-Za-z0-9_$]*$/),
  type: _enum(["beat-tracking", "body-analysis", "beauty-analysis", "camera-motion", "camera-tracking", "depth-matte", "face-analysis", "face-tracking", "hair-segmentation", "hand-analysis", "object-tracking", "person-segmentation", "planar-tracking", "portrait-matte", "pose-analysis", "smart-object-matte"]),
  trackId: string().min(1).nullable().optional(),
  enabled: boolean().optional(),
  selection: json().optional()
}).strict()).max(64).refine((entries) => new Set(entries.map(({
  id
}) => id)).size === entries.length, "Caption template capability IDs must be unique");
const captionPresetTrackMatteSchema = object({
  invert: boolean(),
  feather: number().finite().min(0).max(1e4),
  matteOffset: number().finite().min(-50).max(50)
}).strict();
const CAPTION_AUTO_LAYOUT_MAX_LINES = 1e3;
function resolveCaptionLayoutOverrideGeometry({
  height,
  layoutOverride,
  left,
  top,
  width
}) {
  if (!layoutOverride) return {
    height,
    left,
    top,
    width
  };
  const effectiveWidth = layoutOverride.width ?? width;
  return {
    height: layoutOverride.height ?? height,
    left: layoutOverride.left ?? (layoutOverride.width == null ? left : left + (width - effectiveWidth) / 2),
    top: layoutOverride.top ?? top,
    width: effectiveWidth
  };
}
function resolveCaptionCardWrapConstraints({
  autoMaxCharactersPerLine,
  cardWidth,
  hasWidthOverride,
  maxCharactersPerLine,
  maxLines,
  programWidth
}) {
  const resolveCapacity = (characters) => characters == null || isCaptionMaxLinesAuto(maxLines) ? null : Math.max(1, Math.floor(maxLines)) * characters;
  if (hasWidthOverride) {
    const widthDerivedMaxCharacters = autoMaxCharactersPerLine != null && cardWidth != null && programWidth != null && Number.isFinite(cardWidth) && Number.isFinite(programWidth) && programWidth > 0 ? Math.max(1, Math.round(autoMaxCharactersPerLine * (cardWidth / programWidth))) : maxCharactersPerLine;
    return {
      capacity: null,
      maxCharactersPerLine: widthDerivedMaxCharacters,
      maxLines: CAPTION_MAX_LINES_AUTO,
      mode: "card-width"
    };
  }
  return {
    capacity: resolveCapacity(maxCharactersPerLine),
    maxCharactersPerLine,
    maxLines,
    mode: "program"
  };
}
function resolveCaptionLayoutView({
  fontSizePx,
  hidePunctuation,
  letterSpacingPx,
  lines,
  maxCharactersPerLine,
  maxLines,
  measureTextWidth,
  punctuationMode,
  textTransform,
  widthPx
}) {
  const normalizedWidth = Math.max(1, widthPx);
  const autoMaxLines = isCaptionMaxLinesAuto(maxLines);
  const normalizedMaxLines = autoMaxLines ? CAPTION_AUTO_LAYOUT_MAX_LINES : resolveCaptionPlanningMaxLines(maxLines);
  const semanticLineIndices = lines.map((_, index) => index);
  const semanticTokens = lines.map((line) => ({
    text: line.text
  }));
  let overflow = false;
  const contents = lines.map((line, lineIndex) => {
    const text = getCaptionTokenDisplayText({
      hidePunctuation,
      index: lineIndex,
      punctuationMode,
      tokenLineIndices: semanticLineIndices,
      tokens: semanticTokens
    });
    const rows = resolveTextRows({
      fontSizePx,
      letterSpacingPx,
      maxCharactersPerLine,
      maxLines: normalizedMaxLines,
      measureTextWidth,
      text,
      textTransform,
      widthPx: normalizedWidth
    });
    const measureConfig = createLayoutLineBreakConfig({
      fontSizePx,
      letterSpacingPx,
      maxCharactersPerLine,
      maxLines: normalizedMaxLines,
      measureTextWidth,
      textTransform,
      widthPx: normalizedWidth
    });
    if (!autoMaxLines && rows.length > normalizedMaxLines || rows.some((row) => computeCaptionTextWidth(row, measureConfig) > normalizedWidth)) {
      overflow = true;
    }
    return {
      languageCode: line.variant?.languageCode ?? line.languageCode ?? null,
      rows,
      sourceId: line.sourceId ?? null,
      text,
      variantKind: line.variant?.variantKind ?? "original"
    };
  });
  const visualLineCount = contents.reduce((count, content) => count + content.rows.length, 0);
  return {
    contents,
    effectiveMaxLines: autoMaxLines ? Math.max(1, visualLineCount) : normalizedMaxLines,
    maxLinesMode: autoMaxLines ? "auto" : "custom",
    overflow,
    visualLineCount
  };
}
function resolveTextRows({
  fontSizePx,
  letterSpacingPx,
  maxCharactersPerLine,
  maxLines,
  measureTextWidth,
  text,
  textTransform,
  widthPx
}) {
  const hardLines = text.replace(/\r\n?/gu, "\n").split("\n");
  const config = createLayoutLineBreakConfig({
    fontSizePx,
    letterSpacingPx,
    maxCharactersPerLine,
    maxLines,
    measureTextWidth,
    textTransform,
    widthPx
  });
  return hardLines.flatMap((hardLine) => {
    const words = tokenizeLayoutText(hardLine);
    if (words.length === 0) return [hardLine];
    const breakConfig = maxCharactersPerLine == null ? config : {
      ...config,
      containerWidthPx: config.segmentationWidthPx ?? config.containerWidthPx,
      measureTextWidth: void 0
    };
    return breakWordsIntoLines(words, breakConfig).map((row) => buildLineText(row, detectWordLanguages(row)));
  });
}
function createLayoutLineBreakConfig({
  fontSizePx,
  letterSpacingPx,
  maxCharactersPerLine,
  maxLines,
  measureTextWidth,
  textTransform,
  widthPx
}) {
  return {
    containerWidthPx: widthPx,
    fontSizePx,
    letterSpacingPx,
    maxCharactersPerLine,
    maxLinesPerPage: maxLines,
    measureTextWidth,
    segmentationWidthPx: maxCharactersPerLine == null ? widthPx : getCaptionCharacterBudgetWidth({
      fontSizePx,
      letterSpacingPx,
      maxCharactersPerLine
    }),
    textTransform
  };
}
const wordSegmenter = typeof Intl.Segmenter === "function" ? new Intl.Segmenter(void 0, {
  granularity: "word"
}) : null;
function tokenizeLayoutText(text) {
  const segments = wordSegmenter ? Array.from(wordSegmenter.segment(text), (segment) => segment.segment) : text.match(/[\p{L}\p{M}\p{N}]+|[^\s]/gu) ?? [];
  const tokens = attachCaptionPunctuationTokens(segments.filter((segment) => segment.trim().length > 0));
  let cursor = 0;
  return tokens.map((segment) => {
    const startMs = cursor;
    cursor += 1;
    return {
      endMs: cursor,
      startMs,
      text: segment
    };
  });
}
const CAPTION_MOTION_GRAPHIC_PRESET_KEYS = ["mg-kinetic-focus", "mg-editorial-reveal", "mg-neon-pulse"];
const shared = String.raw`
  const props = item.props;
  const caption = useSpecialEffects().caption_v1;
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const seconds = frame / fps;
  const durationInSeconds = item.durationInFrames / fps;
  if (caption?.status !== "ready" || !caption.content.text) return null;
  const source = caption.content;
  const active = new Set(caption.active.words.map(word => word.id));
  const enter = interpolate(seconds, [0, 0.3], [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"});
  const exit = interpolate(seconds, [Math.max(0,durationInSeconds-1/6), durationInSeconds], [1,0], {extrapolateLeft:"clamp",extrapolateRight:"clamp"});
  const words = [];
  let cursor = 0;
  for (const word of source.words) {
    const index = source.text.indexOf(word.text, cursor);
    if (index < 0 || !word.text) continue;
    if (index > cursor) words.push({id:"gap-"+cursor,text:source.text.slice(cursor,index),untimed:true});
    words.push(word);
    cursor = index + word.text.length;
  }
  if (cursor < source.text.length) words.push({id:"gap-"+cursor,text:source.text.slice(cursor),untimed:true});
  // Typography is style-owned, never fitted independently to each sentence.
  const size = props.fontSize * Math.min(2, Math.max(0.5, props.textScale));
  const unit = size * 2;
`;
const code = {
  "mg-kinetic-focus": `const KineticFocus = ({item}) => {
    ${shared}
    return <div style={{width:item.width,height:item.height,display:"flex",justifyContent:"center",alignItems:"center",fontFamily:props.fontFamily,opacity:enter*exit,pointerEvents:"none"}}>
      <div style={{width:"90%",textAlign:"center",fontSize:size,fontWeight:900,lineHeight:1.22,letterSpacing:"-0.045em",whiteSpace:"pre-wrap",overflowWrap:"anywhere",color:props.textColor,transform:"translateY("+((1-enter)*unit*0.12)+"px) scale("+(0.92+enter*0.08)+")",WebkitTextStroke:size*0.018+"px #10121b",paintOrder:"stroke fill",textShadow:"0 "+size*0.04+"px "+size*0.12+"px rgba(0,0,0,0.55)"}}>
        {words.length ? words.map((word,i)=><span key={word.id+":"+i} style={{display:word.untimed?"inline":"inline-block",maxWidth:"100%",whiteSpace:"pre-wrap",position:"relative",color:active.has(word.id)?props.accentColor:props.textColor,transform:active.has(word.id)?"translateY(-0.06em)":"none"}}>{word.text}<span style={{position:"absolute",height:"0.075em",borderRadius:9,background:props.accentColor,left:0,right:0,bottom:"-0.07em",opacity:active.has(word.id)?1:0}}/></span>):source.text}
      </div>
    </div>;
  };`,
  "mg-editorial-reveal": `const EditorialReveal = ({item}) => {
    ${shared}
    const progress = Math.min(1,seconds/Math.max(1/fps,durationInSeconds));
    return <div style={{width:item.width,height:item.height,display:"flex",flexDirection:"column",justifyContent:"center",padding:unit*0.08,boxSizing:"border-box",opacity:exit,pointerEvents:"none"}}>
      <div style={{borderLeft:unit*0.035+"px solid "+props.accentColor,paddingLeft:unit*0.085,clipPath:"inset(0 "+((1-enter)*100)+"% 0 0)",transform:"translateX("+((1-enter)*unit*-0.12)+"px)"}}>
        <div style={{fontFamily:props.fontFamily,fontSize:size,fontWeight:700,letterSpacing:"-0.035em",lineHeight:1.2,color:props.textColor,whiteSpace:"pre-wrap",overflowWrap:"anywhere",textShadow:"0 "+size*0.025+"px "+size*0.12+"px rgba(0,0,0,0.5)"}}>{source.text}</div>
        <div style={{height:unit*0.018,marginTop:unit*0.045,background:props.accentColor,width:(progress*100)+"%",borderRadius:20}}/>
      </div>
    </div>;
  };`,
  "mg-neon-pulse": `const NeonPulse = ({item}) => {
    ${shared}
    const pulse = 1 + Math.sin(seconds*5.4)*0.012;
    return <div style={{width:item.width,height:item.height,display:"flex",justifyContent:"center",alignItems:"center",boxSizing:"border-box",opacity:enter*exit,pointerEvents:"none"}}>
      <div style={{maxWidth:"90%",boxSizing:"border-box",background:props.backgroundColor,border:unit*0.012+"px solid "+props.accentColor,borderRadius:unit*0.16,padding:unit*0.07+"px "+unit*0.1+"px",boxShadow:"0 0 "+unit*0.1+"px "+props.accentColor,transform:"translateY("+((1-enter)*unit*0.14)+"px) scale("+pulse+")",fontFamily:props.fontFamily,fontWeight:800,fontSize:size,lineHeight:1.25,textAlign:"center",whiteSpace:"pre-wrap",overflowWrap:"anywhere",color:props.textColor}}>
        {words.length ? words.map((word,i)=><span key={word.id+":"+i} style={{display:word.untimed?"inline":"inline-block",maxWidth:"100%",whiteSpace:"pre-wrap",color:active.has(word.id)?props.accentColor:props.textColor,textShadow:active.has(word.id)?"0 0 0.35em "+props.accentColor:"none",transform:active.has(word.id)?"scale(1.05)":"none"}}>{word.text}</span>):source.text}
      </div>
    </div>;
  };`
};
const labels = {
  "mg-kinetic-focus": "Kinetic Focus · MG",
  "mg-editorial-reveal": "Editorial Reveal · MG",
  "mg-neon-pulse": "Neon Pulse · MG"
};
function getBuiltInCaptionMotionGraphicContentHeight({
  key,
  lines,
  width,
  fontSize,
  hidePunctuation = false,
  punctuationMode,
  textTransform
}) {
  const editorial = key === "mg-editorial-reveal";
  const neon = key === "mg-neon-pulse";
  const contentWidth = editorial ? width - fontSize * 0.56 : width * 0.9 - (neon ? fontSize * 0.448 : 0);
  const rows = resolveCaptionLayoutView({
    lines,
    widthPx: Math.max(1, contentWidth),
    // Reserve a little room for the bold font and animated word emphasis.
    fontSizePx: fontSize * 1.1,
    maxLines: 0,
    letterSpacingPx: 0,
    hidePunctuation,
    punctuationMode,
    textTransform
  }).visualLineCount;
  return Math.ceil(fontSize * (Math.max(1, rows) * (editorial ? 1.2 : neon ? 1.25 : 1.22) + (neon ? 0.9 : 0.6)));
}
function getCaptionMotionGraphicPresetKeyForCode(value) {
  return CAPTION_MOTION_GRAPHIC_PRESET_KEYS.find((key) => code[key] === value);
}
function getBuiltInCaptionMotionGraphic(key, width, height, fontSize = 64) {
  if (!key || !Object.hasOwn(code, key)) return null;
  const preset = key;
  return {
    id: "builtin-caption:" + preset,
    projectId: "builtin",
    type: "motion-graphic",
    name: labels[preset],
    description: "Caption-driven motion graphic",
    code: code[preset],
    properties: [{
      key: "fontSize",
      type: "number",
      label: "Font size",
      defaultValue: fontSize,
      min: 8,
      max: 240,
      step: 1
    }, {
      key: "fontFamily",
      type: "font",
      label: "Font family",
      defaultValue: "Inter"
    }, {
      key: "textColor",
      type: "color",
      label: "Text color",
      defaultValue: preset === "mg-editorial-reveal" ? "#fffaf0" : "#ffffff"
    }, {
      key: "accentColor",
      type: "color",
      label: "Accent color",
      defaultValue: preset === "mg-kinetic-focus" ? "#d9ff53" : preset === "mg-editorial-reveal" ? "#ff805b" : "#ff8fdf"
    }, {
      key: "textScale",
      type: "number",
      label: "Text size",
      defaultValue: 1,
      min: 0.5,
      max: 2,
      step: 0.05
    }, ...preset === "mg-neon-pulse" ? [{
      key: "backgroundColor",
      type: "color",
      label: "Background color",
      defaultValue: "rgba(13,15,24,0.92)"
    }] : []],
    width,
    height,
    durationInSeconds: 1,
    createdAt: /* @__PURE__ */ new Date(0),
    updatedAt: /* @__PURE__ */ new Date(0)
  };
}
function mergeCaptionConfig(item, _preset, options) {
  const defaults = getPresetConfigOrNull(item.captionTemplateKey) ?? getPresetConfigOrNull(DEFAULT_CAPTION_PRESET);
  const {
    label: _label,
    ...template
  } = defaults;
  return applyCanonicalCaptionStyle({
    ...template,
    captionStyle: item.captionStyle ?? null,
    direction: "ltr",
    displayMode: defaults.displayMode ?? "single",
    fontFamily: item.fontFamily ?? defaults.fontFamily,
    fontFallbacks: item.fontFallbacks ?? defaults.fontFallbacks ?? [],
    hidePunctuation: false,
    maxCharactersPerLine: null,
    maxLines: CAPTION_MAX_LINES_AUTO,
    decorationSlot: defaults.decorationSlot ?? null,
    highlightColors: defaults.highlightColors ?? null,
    highlightUnit: defaults.highlightUnit ?? "word",
    stackedActiveOnTop: defaults.stackedActiveOnTop ?? false,
    stackedGap: defaults.stackedGap ?? null,
    stackedLineTiltDeg: defaults.stackedLineTiltDeg ?? null,
    wordGlow: defaults.wordGlow ?? null,
    wordsPerPage: defaults.wordsPerPage ?? null
  }, item, options?.fontSizeBasis);
}
function mergeLegacyCaptionConfig(item, preset, options) {
  const presetConfig = getPresetConfigOrNull(item.captionTemplateKey ?? preset);
  const merged = {
    align: item.align,
    color: item.color,
    decorationSlot: item.decorationSlot !== void 0 ? item.decorationSlot : presetConfig?.decorationSlot ?? null,
    direction: item.direction,
    displayMode: item.displayMode !== void 0 ? item.displayMode ?? "single" : presetConfig?.displayMode ?? "single",
    // Legacy caption rows often store null because font fallbacks were not
    // stamped as style atoms. Treat null as "use the preset's CJK fallback"
    // rather than as an explicit request to collapse every CJK preset to the
    // global fallback.
    fontFallbacks: item.fontFallbacks ?? presetConfig?.fontFallbacks ?? [],
    fontFamily: item.fontFamily,
    fontSize: item.fontSize,
    fontVariant: item.fontStyle.variant,
    fontWeight: item.fontStyle.weight,
    hidePunctuation: item.hidePunctuation ?? false,
    punctuationMode: resolveCaptionPunctuationMode({
      hidePunctuation: item.presentationOverride?.hidePunctuation ?? item.hidePunctuation,
      punctuationMode: item.presentationOverride?.punctuationMode
    }),
    highlightBackground: item.highlightBackground !== void 0 ? item.highlightBackground : presetConfig?.highlightBackground ?? null,
    highlightColor: item.highlightColor,
    highlightColors: item.highlightColors !== void 0 ? item.highlightColors : presetConfig?.highlightColors ?? null,
    highlightUnit: item.highlightUnit === null ? presetConfig?.highlightUnit ?? "word" : item.highlightUnit !== void 0 ? item.highlightUnit : presetConfig?.highlightUnit ?? "word",
    letterSpacing: item.letterSpacing,
    lineHeight: item.lineHeight,
    maxCharactersPerLine: item.maxCharactersPerLine ?? null,
    maxLines: item.maxLines,
    normalBackground: item.normalBackground !== void 0 ? item.normalBackground : presetConfig?.normalBackground ?? null,
    stackedActiveOnTop: item.stackedActiveOnTop !== void 0 ? item.stackedActiveOnTop ?? false : presetConfig?.stackedActiveOnTop ?? false,
    stackedGap: item.stackedGap !== void 0 ? item.stackedGap : presetConfig?.stackedGap ?? null,
    stackedLineTiltDeg: item.stackedLineTiltDeg !== void 0 ? item.stackedLineTiltDeg : presetConfig?.stackedLineTiltDeg ?? null,
    strokeColor: item.strokeColor,
    strokeWidth: item.strokeWidth,
    textShadow: item.textShadow !== void 0 ? item.textShadow : presetConfig?.textShadow ?? "none",
    textTransform: item.textTransform !== void 0 ? item.textTransform : presetConfig?.textTransform ?? "none",
    wordGlow: item.wordGlow !== void 0 ? item.wordGlow : presetConfig?.wordGlow ?? null,
    wordsPerPage: item.wordsPerPage !== void 0 ? item.wordsPerPage : presetConfig?.wordsPerPage ?? null,
    captionStyle: item.captionStyle ?? null
  };
  return applyCanonicalCaptionStyle(merged, item, options?.fontSizeBasis);
}
function applyCanonicalCaptionStyle(merged, item, fontSizeBasis) {
  const sheet = item.captionStyle ?? {};
  const container = sheet.container ?? {};
  const token = sheet.token ?? {};
  const activeToken = sheet.activeToken ?? {};
  const activeCue = sheet.activeCue ?? {};
  const active = {
    ...activeCue,
    ...activeToken
  };
  const inheritedFontSizePx = fontSizeBasis && fontSizeBasis > 0 ? merged.fontSize * fontSizeBasis : void 0;
  const fontSizePx = cssLengthToPixels(container.fontSize, inheritedFontSizePx);
  const effectiveFontSizePx = fontSizePx ?? inheritedFontSizePx;
  const presentation = item.presentationOverride;
  const pagination = item.paginationOverride;
  return {
    ...merged,
    chineseScript: presentation?.chineseScript ?? "original",
    reveal: presentation?.reveal ?? merged.reveal,
    align: container.textAlign ?? merged.align,
    color: token.color ?? merged.color,
    decorationSlot: presentation && Object.hasOwn(presentation, "decorationSlot") ? presentation.decorationSlot ?? null : merged.decorationSlot,
    direction: presentation?.explicitDirection ?? presentation?.direction ?? merged.direction,
    displayMode: presentation?.displayMode ?? merged.displayMode,
    fontFamily: item.captionRole === "program" ? merged.fontFamily : item.fontFamilyOverride ?? merged.fontFamily,
    fontSize: fontSizePx != null && fontSizeBasis && fontSizeBasis > 0 ? fontSizePx / fontSizeBasis : merged.fontSize,
    fontVariant: container.fontStyle ?? merged.fontVariant,
    fontWeight: container.fontWeight ?? merged.fontWeight,
    hidePunctuation: presentation?.hidePunctuation ?? merged.hidePunctuation,
    punctuationMode: resolveCaptionPunctuationMode({
      hidePunctuation: presentation?.hidePunctuation ?? merged.hidePunctuation,
      punctuationMode: presentation?.punctuationMode
    }),
    highlightBackground: cssToBackground(active, merged.highlightBackground, presentation?.highlightAnimation, effectiveFontSizePx),
    highlightColor: active.color ?? merged.highlightColor,
    highlightColors: presentation && Object.hasOwn(presentation, "highlightColors") ? presentation.highlightColors ?? null : merged.highlightColors,
    highlightUnit: presentation && Object.hasOwn(presentation, "highlightUnit") ? presentation.highlightUnit ?? void 0 : merged.highlightUnit,
    letterSpacing: cssLengthToPixels(container.letterSpacing, effectiveFontSizePx) ?? merged.letterSpacing,
    lineHeight: typeof container.lineHeight === "number" ? container.lineHeight : cssLineHeightRatio(container.lineHeight, effectiveFontSizePx) ?? merged.lineHeight,
    maxCharactersPerLine: pagination && Object.hasOwn(pagination, "maxCharactersPerLine") ? pagination.maxCharactersPerLine ?? null : merged.maxCharactersPerLine,
    maxLines: pagination?.maxLines ?? merged.maxLines,
    normalBackground: cssToBackground(sheet.cue, merged.normalBackground, void 0, effectiveFontSizePx),
    stackedActiveOnTop: presentation?.stackedActiveOnTop ?? merged.stackedActiveOnTop,
    stackedGap: presentation && Object.hasOwn(presentation, "stackedGap") ? presentation.stackedGap ?? null : merged.stackedGap,
    stackedLineTiltDeg: presentation && Object.hasOwn(presentation, "stackedLineTiltDeg") ? presentation.stackedLineTiltDeg ?? null : merged.stackedLineTiltDeg,
    strokeColor: token.WebkitTextStrokeColor ?? merged.strokeColor,
    strokeWidth: cssLengthToPixels(token.WebkitTextStrokeWidth, effectiveFontSizePx) ?? merged.strokeWidth,
    textShadow: token.textShadow ?? merged.textShadow,
    textDecoration: token.textDecoration,
    textTransform: container.textTransform ?? merged.textTransform,
    tokenOpacity: token.opacity,
    tokenFontSizeScale: cssEmNumber(token.fontSize),
    wordGlow: presentation && Object.hasOwn(presentation, "wordGlow") ? presentation.wordGlow ?? null : merged.wordGlow,
    wordsPerPage: pagination && Object.hasOwn(pagination, "wordsPerPage") ? pagination.wordsPerPage ?? null : merged.wordsPerPage
  };
}
function cssToBackground(css, fallback, animation, emBasis) {
  if (!css) return fallback;
  const hasBackground = [css.backgroundColor, css.borderRadius, css.boxShadow, css.paddingBlock, css.paddingInline].some((value) => value !== void 0);
  if (!hasBackground) return fallback;
  return {
    animation: animation ?? fallback?.animation ?? "none",
    borderRadius: cssLengthToPixels(css.borderRadius, emBasis) ?? fallback?.borderRadius ?? 0,
    color: css.backgroundColor === "transparent" && fallback ? fallback.color : css.backgroundColor ?? fallback?.color ?? "transparent",
    paddingX: cssLengthToPixels(css.paddingInline, emBasis) ?? fallback?.paddingX ?? 0,
    paddingY: cssLengthToPixels(css.paddingBlock, emBasis) ?? fallback?.paddingY ?? 0,
    shadow: css.boxShadow ?? fallback?.shadow ?? null
  };
}
function cssLengthToPixels(value, emBasis) {
  if (!value) return void 0;
  const parsed = Number(value.slice(0, -2));
  if (!Number.isFinite(parsed)) return void 0;
  if (value.endsWith("px")) return parsed;
  if (value.endsWith("em") && emBasis !== void 0) return parsed * emBasis;
  return void 0;
}
function cssLineHeightRatio(value, fontSizePx) {
  if (!value) return void 0;
  if (value.endsWith("em")) {
    const parsed = Number(value.slice(0, -2));
    return Number.isFinite(parsed) ? parsed : void 0;
  }
  const pixels = cssLengthToPixels(value, fontSizePx);
  return pixels !== void 0 && fontSizePx && fontSizePx > 0 ? pixels / fontSizePx : void 0;
}
function cssEmNumber(value) {
  if (!value?.endsWith("em")) return void 0;
  const parsed = Number(value.slice(0, -2));
  return Number.isFinite(parsed) ? parsed : void 0;
}
function normalizeCaptionStylePresetSnapshotAnimations(snapshot) {
  return {
    ...snapshot,
    ...snapshot.tokenAnimation !== void 0 ? {
      tokenAnimation: normalizeLegacyCaptionAnimation(snapshot.tokenAnimation)
    } : {},
    ...snapshot.wordHighlightAnimation !== void 0 ? {
      wordHighlightAnimation: normalizeLegacyCaptionAnimation(snapshot.wordHighlightAnimation)
    } : {}
  };
}
const STYLE_NUMBER_PRECISION = 4;
const STYLE_FIELDS = ["renderer", "reveal", "tokenAnimation", "align", "color", "decorationSlot", "displayMode", "fontFallbacks", "fontFamily", "fontSize", "fontVariant", "fontWeight", "highlightBackground", "highlightColor", "highlightColors", "highlightUnit", "letterSpacing", "lineHeight", "normalBackground", "stackedActiveOnTop", "stackedGap", "stackedLineTiltDeg", "strokeColor", "strokeWidth", "textShadow", "textTransform", "wordGlow", "wordHighlightAnimation", "wordsPerPage"];
function captionStylePresetSnapshotsEqual(a, b) {
  return stableStringifySnapshot(a) === stableStringifySnapshot(b);
}
function captionStylePresetStorageToSnapshot(storage) {
  const legacy = parseLegacySnapshot(storage.styleSnapshot);
  const hasCanonical = storage.captionStyle != null || storage.fontFallbacks !== void 0 || storage.fontFamily != null || storage.fontSizeRatio != null || storage.pagination != null || storage.presentation != null;
  if (!hasCanonical) return legacy;
  return materializeCaptionStylePresetSnapshot(storage, legacy ?? builtinFallbackSnapshot(), mergeLegacyCaptionConfig);
}
function canonicalCaptionStylePresetStorageToSnapshot(storage) {
  if (storage.desktop?.nativeTemplate && !storage.renderer) return null;
  const hasCanonical = storage.captionStyle != null || storage.fontFallbacks != null || storage.fontFamily != null || storage.fontSizeRatio != null || storage.pagination != null || storage.presentation != null;
  if (!hasCanonical) return null;
  return materializeCaptionStylePresetSnapshot(storage, builtinFallbackSnapshot(), mergeCaptionConfig);
}
function materializeCaptionStylePresetSnapshot(storage, fallback, merge) {
  const parsedStyle = captionStyleSheetV1Schema.safeParse(normalizeLegacyCaptionStyleAnimations(storage.captionStyle));
  const item = {
    align: fallback.align,
    captionStyle: parsedStyle.success ? parsedStyle.data : null,
    color: fallback.color,
    decorationSlot: fallback.decorationSlot ?? null,
    displayMode: fallback.displayMode ?? "single",
    fontFallbacks: storage.fontFallbacks === void 0 ? fallback.fontFallbacks ?? null : storage.fontFallbacks,
    fontFamily: storage.fontFamily ?? fallback.fontFamily,
    fontSize: storage.fontSizeRatio ?? fallback.fontSize,
    fontStyle: {
      variant: fallback.fontVariant,
      weight: fallback.fontWeight
    },
    hidePunctuation: false,
    highlightBackground: fallback.highlightBackground,
    highlightColor: fallback.highlightColor,
    highlightColors: fallback.highlightColors ?? null,
    highlightUnit: fallback.highlightUnit ?? "word",
    letterSpacing: fallback.letterSpacing,
    lineHeight: fallback.lineHeight,
    maxCharactersPerLine: null,
    maxLines: 2,
    normalBackground: fallback.normalBackground,
    paginationOverride: asPagination(storage.pagination),
    presentationOverride: asPresentation(storage.presentation),
    preset: "custom",
    stackedActiveOnTop: fallback.stackedActiveOnTop ?? false,
    stackedGap: fallback.stackedGap ?? null,
    stackedLineTiltDeg: fallback.stackedLineTiltDeg ?? null,
    strokeColor: fallback.strokeColor,
    strokeWidth: fallback.strokeWidth,
    textShadow: fallback.textShadow,
    textTransform: fallback.textTransform,
    wordGlow: fallback.wordGlow ?? null,
    wordsPerPage: fallback.wordsPerPage ?? null
  };
  const merged = merge(item, null, {
    fontSizeBasis: 1
  });
  return {
    renderer: storage.renderer,
    ...merged.reveal ? {
      reveal: merged.reveal
    } : {},
    align: merged.align,
    color: merged.color,
    decorationSlot: merged.decorationSlot ?? null,
    displayMode: merged.displayMode ?? "single",
    fontFallbacks: merged.fontFallbacks,
    fontFamily: merged.fontFamily,
    fontSize: storage.fontSizeRatio ?? fallback.fontSize,
    fontVariant: merged.fontVariant,
    fontWeight: merged.fontWeight,
    highlightBackground: merged.highlightBackground,
    highlightColor: merged.highlightColor,
    highlightColors: merged.highlightColors ?? null,
    highlightUnit: merged.highlightUnit ?? "word",
    letterSpacing: merged.letterSpacing,
    lineHeight: merged.lineHeight,
    normalBackground: merged.normalBackground,
    stackedActiveOnTop: merged.stackedActiveOnTop ?? false,
    stackedGap: merged.stackedGap ?? null,
    stackedLineTiltDeg: merged.stackedLineTiltDeg ?? null,
    strokeColor: merged.strokeColor,
    strokeWidth: merged.strokeWidth,
    textShadow: merged.textShadow,
    textTransform: merged.textTransform,
    wordGlow: merged.wordGlow ?? null,
    tokenAnimation: item.captionStyle?.token?.animation,
    wordHighlightAnimation: item.captionStyle?.activeToken?.animation,
    wordsPerPage: merged.wordsPerPage ?? null
  };
}
function parseLegacySnapshot(value) {
  const snapshot = sanitizeCaptionPresetStyleSnapshot(value);
  const required = ["align", "color", "fontFamily", "fontSize", "fontVariant", "fontWeight", "highlightBackground", "highlightColor", "letterSpacing", "lineHeight", "normalBackground", "strokeColor", "strokeWidth", "textShadow", "textTransform"];
  return required.every((field) => Object.hasOwn(snapshot, field)) ? normalizeCaptionStylePresetSnapshotAnimations(snapshot) : null;
}
function stableStringifySnapshot(snapshot) {
  const normalized = {};
  for (const field of STYLE_FIELDS) {
    if (field === "renderer") {
      const key = getCaptionMotionGraphicPresetKeyForCode(snapshot.renderer?.code) ?? snapshot.motionGraphicPresetKey;
      normalized[field] = normalizeValue(key ? {
        key,
        values: snapshot.renderer?.values ?? {}
      } : snapshot.renderer ?? null);
      continue;
    }
    normalized[field] = normalizeSnapshotField(field, snapshot[field]);
  }
  return JSON.stringify(normalized);
}
function normalizeSnapshotField(field, value) {
  if (field === "fontFallbacks") {
    return Array.isArray(value) && value.length === 0 ? null : normalizeValue(value ?? null);
  }
  if (field === "color" || field === "highlightColor") {
    return normalizeCssProperty("color", value);
  }
  if (field === "strokeColor") {
    return normalizeCssProperty("WebkitTextStrokeColor", value);
  }
  if (field === "textShadow") {
    return normalizeCssProperty("textShadow", value);
  }
  if (field === "highlightColors" && Array.isArray(value)) {
    return value.map((color) => normalizeCssProperty("color", color));
  }
  if (field === "highlightBackground" || field === "normalBackground") {
    return normalizeBackground(value);
  }
  return normalizeValue(value);
}
function normalizeBackground(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return normalizeValue(value);
  }
  const background = {
    ...value
  };
  background.animation ??= "none";
  background.color = normalizeCssProperty("backgroundColor", background.color);
  if (background.color === "transparent" && (background.shadow == null || background.shadow === "none") && background.animation === "none" && !(background.paddingX || background.paddingY || background.borderRadius)) return null;
  if (background.shadow == null) {
    background.shadow = null;
  } else {
    background.shadow = normalizeCssProperty("boxShadow", background.shadow);
  }
  return normalizeValue(background);
}
function normalizeCssProperty(property, value) {
  if (typeof value !== "string") return normalizeValue(value);
  const parsed = captionCssPropertiesSchema.safeParse({
    [property]: value
  });
  if (!parsed.success) return value;
  return parsed.data[property];
}
function normalizeValue(value) {
  if (typeof value === "number") {
    return Number(value.toFixed(STYLE_NUMBER_PRECISION));
  }
  if (Array.isArray(value)) {
    return value.map(normalizeValue);
  }
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, nested]) => [key, normalizeValue(nested)]));
  }
  return value;
}
function builtinFallbackSnapshot() {
  const {
    label: _label,
    ...snapshot
  } = getPresetConfig(DEFAULT_CAPTION_PRESET);
  return snapshot;
}
function asPagination(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : null;
}
function asPresentation(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : null;
}
const CAPTION_SAMPLE_LANGUAGES = ["en", "zh-Hans", "es", "ja", "zh-Hant"];
function normalizeCaptionLanguageCode(language) {
  const normalized = language.trim().toLowerCase().replaceAll("_", "-");
  if (/^((zh|zho|cmn|yue)-(hant|tw|hk|mo|cht)(?:-|$)|traditional chinese)/.test(normalized)) return "zh-Hant";
  if (/^(zh|zho|cmn|yue)(?:-|$)/.test(normalized) || normalized === "chinese") return "zh-Hans";
  return normalized;
}
function resolveCaptionTemplateLanguage$1(language) {
  const normalized = normalizeCaptionLanguageCode(language);
  const base = normalized.split("-")[0];
  return normalized === "zh-Hans" || normalized === "zh-Hant" ? normalized : base === "es" || base === "spa" || normalized === "spanish" ? "es" : base === "ja" || base === "jpn" || normalized === "japanese" ? "ja" : base === "en" || base === "eng" || normalized === "english" ? "en" : null;
}
function captionLanguagesMatch(actual, target) {
  if (!actual) return false;
  const normalizedActual = normalizeCaptionLanguageCode(actual);
  const normalizedTarget = normalizeCaptionLanguageCode(target);
  return normalizedActual === normalizedTarget || !normalizedTarget.includes("-") && normalizedActual.split("-")[0] === normalizedTarget;
}
function captionTemplateKey(id, language) {
  return `catalog:${id}:${language}`;
}
function captionCatalogTemplateId(key) {
  return key?.match(/^catalog:([^:]+):[^:]+$/)?.[1] ?? null;
}
function isCaptionTemplateSelected(template, preset) {
  return !!preset && (captionCatalogTemplateId(preset) === template.id || template.legacyPresetId === preset);
}
function resolveCaptionTemplateLanguage(language) {
  const supported = resolveCaptionTemplateLanguage$1(language);
  if (supported) return supported;
  const normalized = language.trim().toLowerCase().replaceAll("_", "-");
  return isCjkCaptionLanguageCode(normalized) || normalized === "korean" || normalized === "cjk" ? "zh-Hans" : "en";
}
function captionTemplateVariantLanguages(language) {
  const preferred = resolveCaptionTemplateLanguage(language);
  if (preferred === "en") return ["en", "es"];
  if (preferred === "es") return ["es", "en"];
  return [preferred, ...["zh-Hans", "zh-Hant", "ja"].filter((key) => key !== preferred)];
}
function resolveCaptionTemplateVariant(template, language) {
  const key = captionTemplateVariantLanguages(language).find((candidate) => template.definition.variants[candidate]);
  if (!key) return null;
  const variant = template.definition.variants[key];
  return variant ? {
    variant,
    language: key,
    key: captionTemplateKey(template.id, key)
  } : null;
}
function captionTemplatePreviewLanguage(context, fallback) {
  const lines = context?.cards.flatMap((card) => card.lines) ?? [];
  const codes = [...new Set(lines.flatMap((line) => [line.languageCode]).filter((code2) => !!code2 && !["und", "unknown"].includes(code2.trim().toLowerCase())))];
  if (codes.length) {
    const normalized = [...new Set(codes.map((code2) => resolveCaptionTemplateLanguage(code2)))];
    return normalized.length === 1 ? normalized[0] : normalized.some((language) => language === "en" || language === "es") ? "en" : "zh-Hans";
  }
  const text = lines.map((line) => line.text).join(" ");
  return /[\u3040-\u30ff]/.test(text) ? "ja" : /[\p{Script=Han}\p{Script=Hangul}]/u.test(text) ? "zh-Hans" : text.trim() ? "en" : resolveCaptionTemplateLanguage(fallback) ?? "en";
}
function captionTemplateSupportsSurface(template, surface) {
  return (template.supportedSurfaces ?? ["web", "desktop"]).includes(surface);
}
function captionTemplateDesktopSnapshot(variant) {
  const snapshot = canonicalCaptionStylePresetStorageToSnapshot(variant);
  if (!snapshot) throw new Error("Caption template has no canonical styling");
  return {
    ...snapshot,
    renderer: void 0,
    nativeTemplate: variant.nativeTemplate ?? captionRendererDesktopTemplate(variant.renderer),
    layout: variant.renderer?.layout,
    maxLines: variant.pagination.maxLines,
    maxCharactersPerLine: variant.pagination.maxCharactersPerLine,
    ...variant.trackMatte ? {
      trackMatte: variant.trackMatte
    } : {}
  };
}
function captionRendererDesktopTemplate(renderer) {
  if (!renderer) return void 0;
  return {
    code: renderer.code,
    runtime: "remotion",
    properties: {
      ...Object.fromEntries(renderer.properties.map(({
        key,
        defaultValue
      }) => [key, defaultValue])),
      ...renderer.values
    }
  };
}
function captionTemplateAgentCatalog(page, surface, requestedLanguage) {
  return {
    selectionGuidance: "Choose only from publishedTemplates available on this surface. Include motion-graphic templates when the user wants animated or distinctive captions. Copy the returned previewOptions into widgets; previews do not apply a template. Do not invent catalog IDs or substitute a built-in preset when a template is unavailable.",
    publishedTemplates: page.templates.map(({
      id,
      name,
      description,
      kind,
      languages,
      applicableLanguages,
      supportedSurfaces,
      revision
    }) => {
      const available = captionTemplateSupportsSurface({
        supportedSurfaces
      }, surface);
      const previewLanguages = available ? requestedLanguage ? captionTemplateVariantLanguages(requestedLanguage).filter((language) => languages.includes(language)).slice(0, 1) : languages : [];
      return {
        id,
        name,
        description,
        kind,
        languages,
        applicableLanguages,
        supportedSurfaces,
        revision,
        available,
        previewOptions: previewLanguages.map((languageCode) => ({
          presetId: captionTemplateKey(id, languageCode),
          languageCode,
          revision,
          captionPreview: {
            kind: "catalog",
            templateId: id,
            revision,
            languageCode
          }
        })),
        applyActions: previewLanguages.map((languageCode) => ({
          action: "template",
          json: JSON.stringify({
            catalogTemplateId: id,
            languageCode
          })
        }))
      };
    }),
    publishedNextOffset: page.nextOffset
  };
}
var acornJsx$1 = { exports: {} };
var xhtml;
var hasRequiredXhtml;
function requireXhtml() {
  if (hasRequiredXhtml) return xhtml;
  hasRequiredXhtml = 1;
  xhtml = {
    quot: '"',
    amp: "&",
    apos: "'",
    lt: "<",
    gt: ">",
    nbsp: " ",
    iexcl: "¡",
    cent: "¢",
    pound: "£",
    curren: "¤",
    yen: "¥",
    brvbar: "¦",
    sect: "§",
    uml: "¨",
    copy: "©",
    ordf: "ª",
    laquo: "«",
    not: "¬",
    shy: "­",
    reg: "®",
    macr: "¯",
    deg: "°",
    plusmn: "±",
    sup2: "²",
    sup3: "³",
    acute: "´",
    micro: "µ",
    para: "¶",
    middot: "·",
    cedil: "¸",
    sup1: "¹",
    ordm: "º",
    raquo: "»",
    frac14: "¼",
    frac12: "½",
    frac34: "¾",
    iquest: "¿",
    Agrave: "À",
    Aacute: "Á",
    Acirc: "Â",
    Atilde: "Ã",
    Auml: "Ä",
    Aring: "Å",
    AElig: "Æ",
    Ccedil: "Ç",
    Egrave: "È",
    Eacute: "É",
    Ecirc: "Ê",
    Euml: "Ë",
    Igrave: "Ì",
    Iacute: "Í",
    Icirc: "Î",
    Iuml: "Ï",
    ETH: "Ð",
    Ntilde: "Ñ",
    Ograve: "Ò",
    Oacute: "Ó",
    Ocirc: "Ô",
    Otilde: "Õ",
    Ouml: "Ö",
    times: "×",
    Oslash: "Ø",
    Ugrave: "Ù",
    Uacute: "Ú",
    Ucirc: "Û",
    Uuml: "Ü",
    Yacute: "Ý",
    THORN: "Þ",
    szlig: "ß",
    agrave: "à",
    aacute: "á",
    acirc: "â",
    atilde: "ã",
    auml: "ä",
    aring: "å",
    aelig: "æ",
    ccedil: "ç",
    egrave: "è",
    eacute: "é",
    ecirc: "ê",
    euml: "ë",
    igrave: "ì",
    iacute: "í",
    icirc: "î",
    iuml: "ï",
    eth: "ð",
    ntilde: "ñ",
    ograve: "ò",
    oacute: "ó",
    ocirc: "ô",
    otilde: "õ",
    ouml: "ö",
    divide: "÷",
    oslash: "ø",
    ugrave: "ù",
    uacute: "ú",
    ucirc: "û",
    uuml: "ü",
    yacute: "ý",
    thorn: "þ",
    yuml: "ÿ",
    OElig: "Œ",
    oelig: "œ",
    Scaron: "Š",
    scaron: "š",
    Yuml: "Ÿ",
    fnof: "ƒ",
    circ: "ˆ",
    tilde: "˜",
    Alpha: "Α",
    Beta: "Β",
    Gamma: "Γ",
    Delta: "Δ",
    Epsilon: "Ε",
    Zeta: "Ζ",
    Eta: "Η",
    Theta: "Θ",
    Iota: "Ι",
    Kappa: "Κ",
    Lambda: "Λ",
    Mu: "Μ",
    Nu: "Ν",
    Xi: "Ξ",
    Omicron: "Ο",
    Pi: "Π",
    Rho: "Ρ",
    Sigma: "Σ",
    Tau: "Τ",
    Upsilon: "Υ",
    Phi: "Φ",
    Chi: "Χ",
    Psi: "Ψ",
    Omega: "Ω",
    alpha: "α",
    beta: "β",
    gamma: "γ",
    delta: "δ",
    epsilon: "ε",
    zeta: "ζ",
    eta: "η",
    theta: "θ",
    iota: "ι",
    kappa: "κ",
    lambda: "λ",
    mu: "μ",
    nu: "ν",
    xi: "ξ",
    omicron: "ο",
    pi: "π",
    rho: "ρ",
    sigmaf: "ς",
    sigma: "σ",
    tau: "τ",
    upsilon: "υ",
    phi: "φ",
    chi: "χ",
    psi: "ψ",
    omega: "ω",
    thetasym: "ϑ",
    upsih: "ϒ",
    piv: "ϖ",
    ensp: " ",
    emsp: " ",
    thinsp: " ",
    zwnj: "‌",
    zwj: "‍",
    lrm: "‎",
    rlm: "‏",
    ndash: "–",
    mdash: "—",
    lsquo: "‘",
    rsquo: "’",
    sbquo: "‚",
    ldquo: "“",
    rdquo: "”",
    bdquo: "„",
    dagger: "†",
    Dagger: "‡",
    bull: "•",
    hellip: "…",
    permil: "‰",
    prime: "′",
    Prime: "″",
    lsaquo: "‹",
    rsaquo: "›",
    oline: "‾",
    frasl: "⁄",
    euro: "€",
    image: "ℑ",
    weierp: "℘",
    real: "ℜ",
    trade: "™",
    alefsym: "ℵ",
    larr: "←",
    uarr: "↑",
    rarr: "→",
    darr: "↓",
    harr: "↔",
    crarr: "↵",
    lArr: "⇐",
    uArr: "⇑",
    rArr: "⇒",
    dArr: "⇓",
    hArr: "⇔",
    forall: "∀",
    part: "∂",
    exist: "∃",
    empty: "∅",
    nabla: "∇",
    isin: "∈",
    notin: "∉",
    ni: "∋",
    prod: "∏",
    sum: "∑",
    minus: "−",
    lowast: "∗",
    radic: "√",
    prop: "∝",
    infin: "∞",
    ang: "∠",
    and: "∧",
    or: "∨",
    cap: "∩",
    cup: "∪",
    "int": "∫",
    there4: "∴",
    sim: "∼",
    cong: "≅",
    asymp: "≈",
    ne: "≠",
    equiv: "≡",
    le: "≤",
    ge: "≥",
    sub: "⊂",
    sup: "⊃",
    nsub: "⊄",
    sube: "⊆",
    supe: "⊇",
    oplus: "⊕",
    otimes: "⊗",
    perp: "⊥",
    sdot: "⋅",
    lceil: "⌈",
    rceil: "⌉",
    lfloor: "⌊",
    rfloor: "⌋",
    lang: "〈",
    rang: "〉",
    loz: "◊",
    spades: "♠",
    clubs: "♣",
    hearts: "♥",
    diams: "♦"
  };
  return xhtml;
}
const require$$1 = /* @__PURE__ */ getAugmentedNamespace(acorn);
var hasRequiredAcornJsx;
function requireAcornJsx() {
  if (hasRequiredAcornJsx) return acornJsx$1.exports;
  hasRequiredAcornJsx = 1;
  (function(module) {
    const XHTMLEntities = requireXhtml();
    const hexNumber = /^[\da-fA-F]+$/;
    const decimalNumber = /^\d+$/;
    const acornJsxMap = /* @__PURE__ */ new WeakMap();
    function getJsxTokens(acorn2) {
      acorn2 = acorn2.Parser.acorn || acorn2;
      let acornJsx2 = acornJsxMap.get(acorn2);
      if (!acornJsx2) {
        const tt = acorn2.tokTypes;
        const TokContext = acorn2.TokContext;
        const TokenType = acorn2.TokenType;
        const tc_oTag = new TokContext("<tag", false);
        const tc_cTag = new TokContext("</tag", false);
        const tc_expr = new TokContext("<tag>...</tag>", true, true);
        const tokContexts = {
          tc_oTag,
          tc_cTag,
          tc_expr
        };
        const tokTypes = {
          jsxName: new TokenType("jsxName"),
          jsxText: new TokenType("jsxText", { beforeExpr: true }),
          jsxTagStart: new TokenType("jsxTagStart", { startsExpr: true }),
          jsxTagEnd: new TokenType("jsxTagEnd")
        };
        tokTypes.jsxTagStart.updateContext = function() {
          this.context.push(tc_expr);
          this.context.push(tc_oTag);
          this.exprAllowed = false;
        };
        tokTypes.jsxTagEnd.updateContext = function(prevType) {
          let out = this.context.pop();
          if (out === tc_oTag && prevType === tt.slash || out === tc_cTag) {
            this.context.pop();
            this.exprAllowed = this.curContext() === tc_expr;
          } else {
            this.exprAllowed = true;
          }
        };
        acornJsx2 = { tokContexts, tokTypes };
        acornJsxMap.set(acorn2, acornJsx2);
      }
      return acornJsx2;
    }
    function getQualifiedJSXName(object2) {
      if (!object2)
        return object2;
      if (object2.type === "JSXIdentifier")
        return object2.name;
      if (object2.type === "JSXNamespacedName")
        return object2.namespace.name + ":" + object2.name.name;
      if (object2.type === "JSXMemberExpression")
        return getQualifiedJSXName(object2.object) + "." + getQualifiedJSXName(object2.property);
    }
    module.exports = function(options) {
      options = options || {};
      return function(Parser2) {
        return plugin({
          allowNamespaces: options.allowNamespaces !== false,
          allowNamespacedObjects: !!options.allowNamespacedObjects
        }, Parser2);
      };
    };
    Object.defineProperty(module.exports, "tokTypes", {
      get: function get_tokTypes() {
        return getJsxTokens(require$$1).tokTypes;
      },
      configurable: true,
      enumerable: true
    });
    function plugin(options, Parser2) {
      const acorn2 = Parser2.acorn || require$$1;
      const acornJsx2 = getJsxTokens(acorn2);
      const tt = acorn2.tokTypes;
      const tok = acornJsx2.tokTypes;
      const tokContexts = acorn2.tokContexts;
      const tc_oTag = acornJsx2.tokContexts.tc_oTag;
      const tc_cTag = acornJsx2.tokContexts.tc_cTag;
      const tc_expr = acornJsx2.tokContexts.tc_expr;
      const isNewLine = acorn2.isNewLine;
      const isIdentifierStart = acorn2.isIdentifierStart;
      const isIdentifierChar = acorn2.isIdentifierChar;
      return class extends Parser2 {
        // Expose actual `tokTypes` and `tokContexts` to other plugins.
        static get acornJsx() {
          return acornJsx2;
        }
        // Reads inline JSX contents token.
        jsx_readToken() {
          let out = "", chunkStart = this.pos;
          for (; ; ) {
            if (this.pos >= this.input.length)
              this.raise(this.start, "Unterminated JSX contents");
            let ch = this.input.charCodeAt(this.pos);
            switch (ch) {
              case 60:
              // '<'
              case 123:
                if (this.pos === this.start) {
                  if (ch === 60 && this.exprAllowed) {
                    ++this.pos;
                    return this.finishToken(tok.jsxTagStart);
                  }
                  return this.getTokenFromCode(ch);
                }
                out += this.input.slice(chunkStart, this.pos);
                return this.finishToken(tok.jsxText, out);
              case 38:
                out += this.input.slice(chunkStart, this.pos);
                out += this.jsx_readEntity();
                chunkStart = this.pos;
                break;
              case 62:
              // '>'
              case 125:
                this.raise(
                  this.pos,
                  "Unexpected token `" + this.input[this.pos] + "`. Did you mean `" + (ch === 62 ? "&gt;" : "&rbrace;") + '` or `{"' + this.input[this.pos] + '"}`?'
                );
              default:
                if (isNewLine(ch)) {
                  out += this.input.slice(chunkStart, this.pos);
                  out += this.jsx_readNewLine(true);
                  chunkStart = this.pos;
                } else {
                  ++this.pos;
                }
            }
          }
        }
        jsx_readNewLine(normalizeCRLF) {
          let ch = this.input.charCodeAt(this.pos);
          let out;
          ++this.pos;
          if (ch === 13 && this.input.charCodeAt(this.pos) === 10) {
            ++this.pos;
            out = normalizeCRLF ? "\n" : "\r\n";
          } else {
            out = String.fromCharCode(ch);
          }
          if (this.options.locations) {
            ++this.curLine;
            this.lineStart = this.pos;
          }
          return out;
        }
        jsx_readString(quote) {
          let out = "", chunkStart = ++this.pos;
          for (; ; ) {
            if (this.pos >= this.input.length)
              this.raise(this.start, "Unterminated string constant");
            let ch = this.input.charCodeAt(this.pos);
            if (ch === quote) break;
            if (ch === 38) {
              out += this.input.slice(chunkStart, this.pos);
              out += this.jsx_readEntity();
              chunkStart = this.pos;
            } else if (isNewLine(ch)) {
              out += this.input.slice(chunkStart, this.pos);
              out += this.jsx_readNewLine(false);
              chunkStart = this.pos;
            } else {
              ++this.pos;
            }
          }
          out += this.input.slice(chunkStart, this.pos++);
          return this.finishToken(tt.string, out);
        }
        jsx_readEntity() {
          let str = "", count = 0, entity;
          let ch = this.input[this.pos];
          if (ch !== "&")
            this.raise(this.pos, "Entity must start with an ampersand");
          let startPos = ++this.pos;
          while (this.pos < this.input.length && count++ < 10) {
            ch = this.input[this.pos++];
            if (ch === ";") {
              if (str[0] === "#") {
                if (str[1] === "x") {
                  str = str.substr(2);
                  if (hexNumber.test(str))
                    entity = String.fromCharCode(parseInt(str, 16));
                } else {
                  str = str.substr(1);
                  if (decimalNumber.test(str))
                    entity = String.fromCharCode(parseInt(str, 10));
                }
              } else {
                entity = XHTMLEntities[str];
              }
              break;
            }
            str += ch;
          }
          if (!entity) {
            this.pos = startPos;
            return "&";
          }
          return entity;
        }
        // Read a JSX identifier (valid tag or attribute name).
        //
        // Optimized version since JSX identifiers can't contain
        // escape characters and so can be read as single slice.
        // Also assumes that first character was already checked
        // by isIdentifierStart in readToken.
        jsx_readWord() {
          let ch, start = this.pos;
          do {
            ch = this.input.charCodeAt(++this.pos);
          } while (isIdentifierChar(ch) || ch === 45);
          return this.finishToken(tok.jsxName, this.input.slice(start, this.pos));
        }
        // Parse next token as JSX identifier
        jsx_parseIdentifier() {
          let node = this.startNode();
          if (this.type === tok.jsxName)
            node.name = this.value;
          else if (this.type.keyword)
            node.name = this.type.keyword;
          else
            this.unexpected();
          this.next();
          return this.finishNode(node, "JSXIdentifier");
        }
        // Parse namespaced identifier.
        jsx_parseNamespacedName() {
          let startPos = this.start, startLoc = this.startLoc;
          let name = this.jsx_parseIdentifier();
          if (!options.allowNamespaces || !this.eat(tt.colon)) return name;
          var node = this.startNodeAt(startPos, startLoc);
          node.namespace = name;
          node.name = this.jsx_parseIdentifier();
          return this.finishNode(node, "JSXNamespacedName");
        }
        // Parses element name in any form - namespaced, member
        // or single identifier.
        jsx_parseElementName() {
          if (this.type === tok.jsxTagEnd) return "";
          let startPos = this.start, startLoc = this.startLoc;
          let node = this.jsx_parseNamespacedName();
          if (this.type === tt.dot && node.type === "JSXNamespacedName" && !options.allowNamespacedObjects) {
            this.unexpected();
          }
          while (this.eat(tt.dot)) {
            let newNode = this.startNodeAt(startPos, startLoc);
            newNode.object = node;
            newNode.property = this.jsx_parseIdentifier();
            node = this.finishNode(newNode, "JSXMemberExpression");
          }
          return node;
        }
        // Parses any type of JSX attribute value.
        jsx_parseAttributeValue() {
          switch (this.type) {
            case tt.braceL:
              let node = this.jsx_parseExpressionContainer();
              if (node.expression.type === "JSXEmptyExpression")
                this.raise(node.start, "JSX attributes must only be assigned a non-empty expression");
              return node;
            case tok.jsxTagStart:
            case tt.string:
              return this.parseExprAtom();
            default:
              this.raise(this.start, "JSX value should be either an expression or a quoted JSX text");
          }
        }
        // JSXEmptyExpression is unique type since it doesn't actually parse anything,
        // and so it should start at the end of last read token (left brace) and finish
        // at the beginning of the next one (right brace).
        jsx_parseEmptyExpression() {
          let node = this.startNodeAt(this.lastTokEnd, this.lastTokEndLoc);
          return this.finishNodeAt(node, "JSXEmptyExpression", this.start, this.startLoc);
        }
        // Parses JSX expression enclosed into curly brackets.
        jsx_parseExpressionContainer() {
          let node = this.startNode();
          this.next();
          node.expression = this.type === tt.braceR ? this.jsx_parseEmptyExpression() : this.parseExpression();
          this.expect(tt.braceR);
          return this.finishNode(node, "JSXExpressionContainer");
        }
        // Parses following JSX attribute name-value pair.
        jsx_parseAttribute() {
          let node = this.startNode();
          if (this.eat(tt.braceL)) {
            this.expect(tt.ellipsis);
            node.argument = this.parseMaybeAssign();
            this.expect(tt.braceR);
            return this.finishNode(node, "JSXSpreadAttribute");
          }
          node.name = this.jsx_parseNamespacedName();
          node.value = this.eat(tt.eq) ? this.jsx_parseAttributeValue() : null;
          return this.finishNode(node, "JSXAttribute");
        }
        // Parses JSX opening tag starting after '<'.
        jsx_parseOpeningElementAt(startPos, startLoc) {
          let node = this.startNodeAt(startPos, startLoc);
          node.attributes = [];
          let nodeName = this.jsx_parseElementName();
          if (nodeName) node.name = nodeName;
          while (this.type !== tt.slash && this.type !== tok.jsxTagEnd)
            node.attributes.push(this.jsx_parseAttribute());
          node.selfClosing = this.eat(tt.slash);
          this.expect(tok.jsxTagEnd);
          return this.finishNode(node, nodeName ? "JSXOpeningElement" : "JSXOpeningFragment");
        }
        // Parses JSX closing tag starting after '</'.
        jsx_parseClosingElementAt(startPos, startLoc) {
          let node = this.startNodeAt(startPos, startLoc);
          let nodeName = this.jsx_parseElementName();
          if (nodeName) node.name = nodeName;
          this.expect(tok.jsxTagEnd);
          return this.finishNode(node, nodeName ? "JSXClosingElement" : "JSXClosingFragment");
        }
        // Parses entire JSX element, including it's opening tag
        // (starting after '<'), attributes, contents and closing tag.
        jsx_parseElementAt(startPos, startLoc) {
          let node = this.startNodeAt(startPos, startLoc);
          let children = [];
          let openingElement = this.jsx_parseOpeningElementAt(startPos, startLoc);
          let closingElement = null;
          if (!openingElement.selfClosing) {
            contents: for (; ; ) {
              switch (this.type) {
                case tok.jsxTagStart:
                  startPos = this.start;
                  startLoc = this.startLoc;
                  this.next();
                  if (this.eat(tt.slash)) {
                    closingElement = this.jsx_parseClosingElementAt(startPos, startLoc);
                    break contents;
                  }
                  children.push(this.jsx_parseElementAt(startPos, startLoc));
                  break;
                case tok.jsxText:
                  children.push(this.parseExprAtom());
                  break;
                case tt.braceL:
                  children.push(this.jsx_parseExpressionContainer());
                  break;
                default:
                  this.unexpected();
              }
            }
            if (getQualifiedJSXName(closingElement.name) !== getQualifiedJSXName(openingElement.name)) {
              this.raise(
                closingElement.start,
                "Expected corresponding JSX closing tag for <" + getQualifiedJSXName(openingElement.name) + ">"
              );
            }
          }
          let fragmentOrElement = openingElement.name ? "Element" : "Fragment";
          node["opening" + fragmentOrElement] = openingElement;
          node["closing" + fragmentOrElement] = closingElement;
          node.children = children;
          if (this.type === tt.relational && this.value === "<") {
            this.raise(this.start, "Adjacent JSX elements must be wrapped in an enclosing tag");
          }
          return this.finishNode(node, "JSX" + fragmentOrElement);
        }
        // Parse JSX text
        jsx_parseText() {
          let node = this.parseLiteral(this.value);
          node.type = "JSXText";
          return node;
        }
        // Parses entire JSX element from current position.
        jsx_parseElement() {
          let startPos = this.start, startLoc = this.startLoc;
          this.next();
          return this.jsx_parseElementAt(startPos, startLoc);
        }
        parseExprAtom(refShortHandDefaultPos) {
          if (this.type === tok.jsxText)
            return this.jsx_parseText();
          else if (this.type === tok.jsxTagStart)
            return this.jsx_parseElement();
          else
            return super.parseExprAtom(refShortHandDefaultPos);
        }
        readToken(code2) {
          let context = this.curContext();
          if (context === tc_expr) return this.jsx_readToken();
          if (context === tc_oTag || context === tc_cTag) {
            if (isIdentifierStart(code2)) return this.jsx_readWord();
            if (code2 == 62) {
              ++this.pos;
              return this.finishToken(tok.jsxTagEnd);
            }
            if ((code2 === 34 || code2 === 39) && context == tc_oTag)
              return this.jsx_readString(code2);
          }
          if (code2 === 60 && this.exprAllowed && this.input.charCodeAt(this.pos + 1) !== 33) {
            ++this.pos;
            return this.finishToken(tok.jsxTagStart);
          }
          return super.readToken(code2);
        }
        updateContext(prevType) {
          if (this.type == tt.braceL) {
            var curContext = this.curContext();
            if (curContext == tc_oTag) this.context.push(tokContexts.b_expr);
            else if (curContext == tc_expr) this.context.push(tokContexts.b_tmpl);
            else super.updateContext(prevType);
            this.exprAllowed = true;
          } else if (this.type === tt.slash && prevType === tok.jsxTagStart) {
            this.context.length -= 2;
            this.context.push(tc_cTag);
            this.exprAllowed = false;
          } else {
            return super.updateContext(prevType);
          }
        }
      };
    }
  })(acornJsx$1);
  return acornJsx$1.exports;
}
var acornJsxExports = requireAcornJsx();
const acornJsx = /* @__PURE__ */ getDefaultExportFromCjs(acornJsxExports);
function extractComponentName(code2) {
  try {
    const jsxPlugin = acornJsx();
    const JsxParser = Parser.extend(jsxPlugin);
    const ast = JsxParser.parse(code2, {
      allowReturnOutsideFunction: true,
      ecmaVersion: 2022,
      sourceType: "module"
    });
    const componentNames = [];
    for (const node of ast.body) {
      if (node.type === "FunctionDeclaration" && node.id?.type === "Identifier" && /^[A-Z]/.test(node.id.name)) {
        componentNames.push(node.id.name);
      }
      if (node.type === "VariableDeclaration") {
        for (const decl of node.declarations) {
          if (decl.id.type === "Identifier" && /^[A-Z]/.test(decl.id.name) && decl.init && (decl.init.type === "ArrowFunctionExpression" || decl.init.type === "FunctionExpression")) {
            componentNames.push(decl.id.name);
          }
        }
      }
    }
    return componentNames.length === 1 ? componentNames[0] ?? null : null;
  } catch {
  }
  const matches = [...code2.matchAll(/(?:function\s+|const\s+|let\s+|var\s+)([A-Z][a-zA-Z0-9]*)\s*(?:=\s*(?:\(|function)|[\s(])/g)].map((match) => match[1]);
  return matches.length === 1 ? matches[0] ?? null : null;
}
const jsxParser = Parser.extend(acornJsx());
function isCommonJsExport(node) {
  if (node.type === "Identifier") return node.name === "exports";
  if (node.type !== "MemberExpression") return false;
  const member = node;
  return isCommonJsExport(member.object) || member.object.type === "Identifier" && member.object.name === "module" && (member.property.type === "Identifier" ? member.property.name === "exports" : member.property.type === "Literal" && member.property.value === "exports");
}
function captionTemplateModuleCode(code2) {
  try {
    const program = jsxParser.parse(code2, {
      ecmaVersion: "latest",
      sourceType: "module"
    });
    if (program.body.some((node) => node.type.startsWith("Export") || node.type === "ExpressionStatement" && node.expression.type === "AssignmentExpression" && isCommonJsExport(node.expression.left))) return code2;
    const component = extractComponentName(code2);
    return component ? `${code2}
export default ${component};` : code2;
  } catch {
    return code2;
  }
}
function getCaptionPresetTemplate(snapshot) {
  const template = snapshot?.nativeTemplate ?? captionRendererDesktopTemplate(snapshot?.renderer);
  const configured = template && snapshot?.renderer && template.code === snapshot.renderer.code ? withCaptionTemplateControls(template, snapshot.renderer.properties) : template;
  return configured?.runtime === "remotion" ? {
    ...configured,
    code: captionTemplateModuleCode(configured.code)
  } : configured;
}
const USER_CAPTION_PRESET_PREFIX = "user:";
const REQUIRED_STYLE_FIELDS = ["align", "color", "decorationSlot", "displayMode", "fontFamily", "fontSize", "fontVariant", "fontWeight", "highlightBackground", "highlightColor", "highlightColors", "highlightUnit", "letterSpacing", "lineHeight", "normalBackground", "strokeColor", "strokeWidth", "textShadow", "textTransform", "wordGlow", "wordsPerPage"];
function getUserCaptionPresetKey(id) {
  return `${USER_CAPTION_PRESET_PREFIX}${id}`;
}
function getUserCaptionPresetId(preset) {
  if (!preset?.startsWith(USER_CAPTION_PRESET_PREFIX)) return null;
  const id = preset.slice(USER_CAPTION_PRESET_PREFIX.length);
  return id.length > 0 ? id : null;
}
function presetConfigToSnapshot(preset) {
  return {
    ...preset.reveal ? {
      reveal: preset.reveal
    } : {},
    tokenAnimation: preset.tokenAnimation,
    align: preset.align,
    color: preset.color,
    decorationSlot: preset.decorationSlot ?? null,
    displayMode: preset.displayMode ?? "single",
    fontFallbacks: preset.fontFallbacks,
    fontFamily: preset.fontFamily,
    fontSize: preset.fontSize,
    fontVariant: preset.fontVariant,
    fontWeight: preset.fontWeight,
    highlightBackground: preset.highlightBackground,
    highlightColor: preset.highlightColor,
    highlightColors: preset.highlightColors ?? null,
    highlightUnit: preset.highlightUnit ?? "word",
    letterSpacing: preset.letterSpacing,
    lineHeight: preset.lineHeight,
    normalBackground: preset.normalBackground,
    stackedActiveOnTop: preset.stackedActiveOnTop ?? false,
    stackedGap: preset.stackedGap ?? null,
    stackedLineTiltDeg: preset.stackedLineTiltDeg ?? null,
    strokeColor: preset.strokeColor,
    strokeWidth: preset.strokeWidth,
    textShadow: preset.textShadow,
    textTransform: preset.textTransform,
    wordGlow: preset.wordGlow ?? null,
    wordHighlightAnimation: preset.wordHighlightAnimation,
    wordsPerPage: preset.wordsPerPage ?? null
  };
}
function snapshotToPresetConfig({
  label,
  snapshot
}) {
  return {
    ...snapshot,
    label
  };
}
function isCaptionStylePresetSnapshot(value) {
  if (typeof value !== "object" || value === null) return false;
  const record = value;
  return REQUIRED_STYLE_FIELDS.every((field) => field in record);
}
function captionStyleSnapshotsEqual(a, b, {
  appearanceOnly = false
} = {}) {
  return captionStylePresetSnapshotsEqual(a, appearanceOnly ? {
    ...b,
    wordsPerPage: a.wordsPerPage
  } : b);
}
const MAX_LUT_IMPORT_BYTES = 32 * 1024 * 1024;
function lutLibraryAssetId(lut) {
  if (!/^[a-f0-9]{64}$/i.test(lut.id)) throw new Error("Invalid native LUT ID");
  const hash = lut.id.toLowerCase();
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-5${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}
function lutLibraryAsset(lut, projectId, facts = {}) {
  const {
    filename,
    size
  } = facts;
  return {
    id: lutLibraryAssetId(lut),
    projectId,
    type: "lut",
    origin: "library",
    name: lut.name,
    hidden: false,
    folderId: null,
    sortOrder: 0,
    filename: filename ?? lut.path.split(/[\\/]/u).at(-1) ?? `${lut.name}.cube`,
    mimeType: "text/plain",
    sizeBytes: size,
    path: lut.path,
    contentSha256: lut.id.toLowerCase()
  };
}
function hashUtf16String64(value) {
  let hash = 0xcbf29ce484222325n;
  for (let index = 0; index < value.length; index++) {
    hash ^= BigInt(value.charCodeAt(index));
    hash = BigInt.asUintN(64, hash * 0x100000001b3n);
  }
  return hash.toString(16).padStart(16, "0");
}
function getRemoteAssetSourceVersion(source) {
  if (!source.remoteUrl) return void 0;
  const identity = source.contentSha256 ? `content:${source.contentSha256}` : source.remoteFileKey ? `object:${source.remoteFileKey}` : `url:${source.remoteUrl}`;
  return `source-v1-${hashUtf16String64(identity)}`;
}
export {
  CAPTION_MOTION_GRAPHIC_PRESET_KEYS as $,
  snapshotToPresetConfig as A,
  getUserCaptionPresetId as B,
  CAPTION_SAMPLE_LANGUAGES as C,
  isCaptionStylePresetSnapshot as D,
  captionPresetTrackMatteSchema as E,
  captionRevealSchema as F,
  canonicalCaptionStylePresetStorageToSnapshot as G,
  lutLibraryAsset as H,
  changeCaptionTemplate as I,
  resolveCaptionTemplate as J,
  getCaptionThemeColorMode as K,
  CAPTION_TEMPLATE_CONTROLS as L,
  normalizeCaptionTemplateControls as M,
  inferCaptionTemplateControls as N,
  changeCaptionTemplateProperty as O,
  getCaptionMotionGraphicPresetKeyForCode as P,
  resolveCaptionTemplateLanguage as Q,
  captionTemplateVariantLanguages as R,
  isCaptionTemplateSelected as S,
  presetConfigToSnapshot as T,
  captionStyleSnapshotsEqual as U,
  getUserCaptionPresetKey as V,
  lutLibraryAssetId as W,
  normalizeCaptionStyleSheetV1 as X,
  normalizeCaptionStylePresetSnapshotAnimations as Y,
  captionStylePresetStorageToSnapshot as Z,
  MAX_LUT_IMPORT_BYTES as _,
  acornJsx as a,
  getBuiltInCaptionMotionGraphicContentHeight as a0,
  bindCaptionTemplateFonts as a1,
  hashUtf16String64 as a2,
  mergeLegacyCaptionConfig as a3,
  cascadeCaptionStyleSheets as a4,
  captionStyleSheetV1Schema as a5,
  captionStaticCssPropertiesSchema as a6,
  captionPaginationV1Schema as a7,
  captionPresentationV1Schema as a8,
  resolveCaptionLayoutOverrideGeometry as a9,
  resolveCaptionCardWrapConstraints as aa,
  captionCssPropertiesSchema as b,
  captionCatalogTemplateId as c,
  getCaptionPresetTemplate as d,
  bindCaptionTemplateComposition as e,
  getBuiltInCaptionMotionGraphic as f,
  getRemoteAssetSourceVersion as g,
  captionLanguagesMatch as h,
  isRecord as i,
  captionPresetConfigToTemplateV1 as j,
  captionTemplateToStyleContractV1 as k,
  resolveCaptionTemplateLanguage$1 as l,
  mergeCaptionPresetPresentation as m,
  mergeCaptionConfig as n,
  normalizeCaptionLanguageCode as o,
  packAssetPropertyOverrides as p,
  captionTemplateKey as q,
  resolveCaptionLayoutView as r,
  captionTemplateCapabilitiesSchema as s,
  resolveAssetPropertyValue as t,
  resolveCaptionTemplateVariant as u,
  captionTemplateSupportsSurface as v,
  withCaptionTemplateControls as w,
  captionTemplateDesktopSnapshot as x,
  captionTemplatePreviewLanguage as y,
  captionTemplateAgentCatalog as z
};
