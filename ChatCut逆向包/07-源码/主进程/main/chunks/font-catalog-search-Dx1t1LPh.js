import { b_ as getCustomFonts } from "./desktop-tool-prerequisites-CxeLAA5a.js";
import { G as GOOGLE_FONTS_FULL } from "./google-fonts-full-BBrooqwy.js";
import "node:crypto";
import "./telemetry-sink-CDZW6C-f.js";
import "fs";
import "node:buffer";
import "node:fs/promises";
import "node:path";
import "node:fs";
import "node:module";
import "node:os";
import "./is-record-De4unD35.js";
import "@chatcut/flux/contracts";
import "node:timers/promises";
const MAX_RESULTS = 30;
function normalize(value) {
  return value.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}
const REGISTRY = [
  ...getCustomFonts().map(
    (font) => ({
      family: font.fontFamily,
      source: "custom",
      searchKeys: [font.fontFamily, ...font.aliases ?? []].map(normalize)
    })
  ),
  ...GOOGLE_FONTS_FULL.map(
    (font) => ({
      family: font.fontFamily,
      source: "google",
      searchKeys: [normalize(font.fontFamily)]
    })
  )
];
function rankMatches(query) {
  const normalizedQuery = normalize(query);
  if (normalizedQuery.length === 0) return [];
  const prefixMatches = [];
  const substringMatches = [];
  for (const entry of REGISTRY) {
    if (entry.searchKeys.some((key) => key.startsWith(normalizedQuery))) {
      prefixMatches.push(entry);
    } else if (entry.searchKeys.some((key) => key.includes(normalizedQuery))) {
      substringMatches.push(entry);
    }
  }
  return [...prefixMatches, ...substringMatches];
}
function searchFontCatalog(query) {
  const matches = rankMatches(query);
  if (matches.length === 0) {
    return {
      content: [
        {
          text: `No fonts matched "${query}". Try a shorter fragment, a different spelling, or a generic descriptor that often appears in family names (e.g. "sans", "serif", "mono", "display", "noto").`,
          type: "text"
        }
      ]
    };
  }
  const truncated = matches.slice(0, MAX_RESULTS);
  const lines = truncated.map(
    (entry) => entry.source === "custom" ? `${entry.family} (custom)` : entry.family
  );
  const header = matches.length > MAX_RESULTS ? `${matches.length} matches (showing first ${MAX_RESULTS}; refine the query for fewer):` : `${matches.length} match${matches.length === 1 ? "" : "es"}:`;
  return {
    content: [
      {
        text: [header, ...lines].join("\n"),
        type: "text"
      }
    ]
  };
}
export {
  searchFontCatalog
};
