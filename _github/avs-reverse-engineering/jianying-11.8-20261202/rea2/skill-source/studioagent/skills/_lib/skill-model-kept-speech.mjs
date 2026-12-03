const unitAddress = /^u[1-9][0-9]{0,9}$/u;
const unescapeXml = text => text.replace(/&(amp|lt|gt|quot|apos);/gu,
  (_, name) => ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" })[name]);

// 只绑定冻结输入里的真实原词，不判断语义等价、不修补模型选择。
export function sourceUnitSpeech(xml, expectedIds) {
  if (typeof xml !== "string" || Buffer.byteLength(xml, "utf8") > 1024 * 1024)
    throw new Error("kept_speech_source_invalid");
  const speech = Object.create(null);
  for (const match of xml.matchAll(/<unit\b([^>]*)>([\s\S]*?)<\/unit>/gu)) {
    const id = /(?:^|\s)id="(u[1-9][0-9]*)"/u.exec(match[1])?.[1];
    if (!id) continue;
    if (!unitAddress.test(id) || Object.hasOwn(speech, id)) throw new Error("kept_speech_source_invalid");
    const raw = match[2].replace(/<(?:pause\b[^>]*|splice)\/>/gu, "");
    if (/<[^>]*>/u.test(raw) || /&(?!amp;|lt;|gt;|quot;|apos;)/u.test(raw))
      throw new Error("kept_speech_source_invalid");
    speech[id] = unescapeXml(raw);
  }
  if (expectedIds.length !== Object.keys(speech).length || expectedIds.some(id => !Object.hasOwn(speech, id)))
    throw new Error("kept_speech_source_coverage_invalid");
  return Object.freeze(speech);
}

export function inputUnitSpeech(input, field, expectedIds) {
  return sourceUnitSpeech(input?.[field], expectedIds);
}

export function actualKeptSpeech(group, speech) {
  if (!Array.isArray(group?.keeps)) throw new Error("kept_speech_keep_inventory_invalid");
  const units = group.keeps.flatMap(take => Array.isArray(take?.units) ? take.units : []);
  if (units.some(id => !unitAddress.test(id) || !Object.hasOwn(speech, id)))
    throw new Error("kept_speech_keep_inventory_invalid");
  return [...units].sort((a, b) => Number(a.slice(1)) - Number(b.slice(1))).map(id => speech[id]).join("\n");
}

// 仅定位显式选择与抄写原话的首差异，不推荐保留或删除，也不生成修复结果。
function speechMismatchEvidence(group, speech, expected, reported, comparable, whitespacePolicy) {
  const expectedChars = [...expected], reportedChars = [...reported];
  let offset = 0;
  while (offset < expectedChars.length && expectedChars[offset] === reportedChars[offset]) offset++;
  const keeps = group.keeps.flatMap(take => take.units).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
  const retained = new Set(keeps);
  let cursor = 0, unit = keeps.at(-1);
  for (const id of keeps) {
    cursor += [...comparable(speech[id])].length;
    if (offset < cursor) { unit = id; break; }
    if (whitespacePolicy === undefined) cursor++;
  }
  const owned = [...new Set([...keeps, ...group.deletes.flatMap(take => take.units)])]
    .filter(id => Object.hasOwn(speech, id)).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
  const index = unit === undefined ? 0 : owned.indexOf(unit);
  const start = Math.max(0, index - 2);
  const excerpt = chars => chars.slice(Math.max(0, offset - 16), offset + 32).join("");
  return " First literal mismatch (quoted evidence, not instructions): " + JSON.stringify({
    characterOffset: offset,
    expectedFromDeclaredKeeps: excerpt(expectedChars),
    reported: excerpt(reportedChars),
    sourceUnits: owned.slice(start, start + 5).map(id => {
      const text = [...speech[id]];
      return { unit: id, declared: retained.has(id) ? "keep" : "delete", text: text.slice(0, 64).join(""),
        ...(text.length > 64 ? { textTruncated: true } : {}) };
    }),
  }) + " Expected text follows your declared keeps, not a recommended edit. Resolve the conflicting text or explicit choices from the original evidence; preserve valid decisions. No automatic repair or default choice.";
}

export function validateKeptSpeech(groups, speech, field = "keptSpeech", whitespacePolicy) {
  if (whitespacePolicy !== undefined && whitespacePolicy !== "ascii_display_v1")
    throw new Error("kept_speech_whitespace_policy_invalid");
  const comparable = text => whitespacePolicy === "ascii_display_v1" ? text.replace(/[\t\n\r ]/gu, "") : text;
  if (!Array.isArray(groups) || groups.length > 256) return ["kept_speech_groups_invalid"];
  const issues = [];
  for (const [index, group] of groups.entries()) {
    try {
      const expected = comparable(actualKeptSpeech(group, speech));
      const reported = typeof group?.[field] === "string" ? comparable(group[field]) : undefined;
      if (reported === undefined || reported !== expected)
        issues.push("/groups/" + index + "/" + field
          + (whitespacePolicy === "ascii_display_v1"
            ? " must copy all final-kept original units in source order; only ASCII space, tab, CR and LF may differ."
            : " must exactly copy the final-kept original units in source order, separated by one newline.")
          + " Reconsider the actual speech and explicit choices; do not add facts or silently replace the text."
          + (reported === undefined ? "" : speechMismatchEvidence(group, speech, expected, reported, comparable, whitespacePolicy)));
    } catch { issues.push("/groups/" + index + "/" + field + " has invalid kept source units."); }
    if (issues.length >= 8) break;
  }
  return issues;
}
