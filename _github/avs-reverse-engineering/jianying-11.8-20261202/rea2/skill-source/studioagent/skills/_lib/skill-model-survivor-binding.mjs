import { createHash } from "node:crypto";
import { projectTakeGroups } from "./skill-model-take-groups.mjs";
import { describeTakeGroupIssues } from "./skill-model-take-group-issues.mjs";
import { inputUnitSpeech, validateKeptSpeech } from "./skill-model-kept-speech.mjs";
import { requireDecisionBlocks, requireTakeGroupBlocks, describeTakeGroupBlockIssues } from "./skill-model-decision-blocks.mjs";

const version = "custom-agent.skill-model-survivor-binding.v1";
const field = value => typeof value === "string" && /^[A-Za-z][A-Za-z0-9_]{0,63}$/u.test(value)
  && !["constructor", "prototype", "__proto__"].includes(value);
const address = value => typeof value === "string" && /^u[1-9][0-9]{0,9}$/u.test(value);
const hash = value => createHash("sha256").update(JSON.stringify(value)).digest("hex");

// Only declared output integrity: no semantic decision, inferred survivor,
// replacement-chain traversal, evidence mutation or automatic cut repair.
export function compileSkillModelSurvivorBinding(declaration, input) {
  if (declaration === undefined) return undefined;
  const speechBinding = declaration?.inputSpeech !== undefined || declaration?.groupSpeech !== undefined;
  const whitespacePolicy = declaration?.speechWhitespacePolicy;
  const blockField = declaration?.inputGroups;
  const keys = declaration?.outputGroups === undefined
    ? ["inputUnits", "outputKeeps", "outputDeletes"]
    : ["inputUnits", "outputGroups", ...(speechBinding ? ["inputSpeech", "groupSpeech"] : [])];
  if (whitespacePolicy !== undefined && (!speechBinding || declaration?.outputGroups === undefined
    || whitespacePolicy !== "ascii_display_v1")) throw new Error("skill_model_survivor_binding_invalid");
  if (blockField !== undefined && (!declaration?.outputGroups || !field(blockField)))
    throw new Error("skill_model_survivor_binding_invalid");
  if (!declaration || Array.isArray(declaration)
    || Object.keys(declaration).length !== keys.length + (whitespacePolicy === undefined ? 0 : 1) + (blockField === undefined ? 0 : 1)
    || Object.keys(declaration).some(key => !keys.includes(key) && !["speechWhitespacePolicy", "inputGroups"].includes(key))
    || keys.some(key => !field(declaration[key]))) throw new Error("skill_model_survivor_binding_invalid");
  const ids = input?.[declaration.inputUnits];
  if (!Array.isArray(ids) || ids.length > 256 || ids.some((id, index) => !address(id)
    || (index > 0 && Number(id.slice(1)) <= Number(ids[index - 1].slice(1)))))
    throw new Error("skill_model_survivor_binding_input_invalid");
  const unitSpeech = speechBinding ? inputUnitSpeech(input, declaration.inputSpeech, ids) : undefined;
  const expectedGroups = blockField ? Object.freeze(requireDecisionBlocks(input?.[blockField], ids)) : undefined;
  return Object.freeze({ declaration: Object.freeze({ ...declaration }), expectedIds: Object.freeze([...ids]),
    ...(unitSpeech ? { unitSpeech } : {}),
    ...(expectedGroups ? { expectedGroups } : {}),
    contract: Object.freeze({ survivorBindingVersion: version,
      survivorBindingContractHash: hash({ version, ...declaration }),
      expectedSurvivorUnitsHash: hash({ version, ids, ...(unitSpeech ? { unitSpeech } : {}), ...(expectedGroups ? { expectedGroups } : {}) }) }) });
}

export function renderSkillModelSurvivorBinding(binding) {
  if (binding.declaration.outputGroups) return "SkillModel survivor binding:\n"
    + JSON.stringify({ version, ...binding.declaration, count: binding.expectedIds.length })
    + (binding.expectedGroups ? "\nOutput the fixed input decisionBlocks in playback order, not new semantic/topic groups."
      : "\nOutput disjoint semantic groups in playback order.")
    + " Every owned unit must appear exactly once in an explicit kept or discarded take."
    + " Each group covers a contiguous portion of the owned inventory. Each replacementUnits ID must be a final keep in that group."
    + " Never infer decisions for omitted units or chase discarded replacements."
    + " Delete shapes are exclusive: abandoned/filler have only units and kind (NO replacementUnits); repeat/retake/misspeak require units, kind and replacementUnits. Do not change semantic kind just to fit fields."
    + (binding.expectedGroups ? " Output exactly one group for each input decisionBlocks entry, in that order. Do not split blocks by topic or merge across blocks. Fixed output inventory: "
      + JSON.stringify(binding.expectedGroups.map((ids, index) => ({ index, count: ids.length, from: ids[0], to: ids.at(-1) }))) : "")
    + (binding.unitSpeech ? " Each group's " + binding.declaration.groupSpeech
      + (binding.declaration.speechWhitespacePolicy === "ascii_display_v1"
        ? " must copy all kept input units in source order; only ASCII space, tab, CR and LF display differences are allowed."
          + " Original words, punctuation and case must remain unchanged; no paraphrase or inferred words."
        : " must exactly copy its kept input units in source order with one newline between units; no paraphrase or inferred words.") : "")
    + " This checks declared choices and literal binding, not semantic quality.";
  return "SkillModel survivor binding:\n" + JSON.stringify({ version, ...binding.declaration, count: binding.expectedIds.length })
    + "\nThe explicit keeps and inclusive deletes must cover input units exactly once."
    + " Each replacementUnits ID must be an actual final keep, not a deleted intermediate attempt."
    + " This validates the declared partition only, not whether the semantic choice is correct.";
}

export function validateSkillModelSurvivorBinding(result, binding) {
  if (!binding) return [];
  if (binding.declaration.outputGroups) {
    try {
      const groups = result?.[binding.declaration.outputGroups];
      projectTakeGroups(groups, binding.expectedIds, binding.declaration.groupSpeech);
      if (binding.expectedGroups) requireTakeGroupBlocks(groups, binding.expectedGroups);
      return binding.unitSpeech ? validateKeptSpeech(groups, binding.unitSpeech,
        binding.declaration.groupSpeech, binding.declaration.speechWhitespacePolicy) : [];
    }
    catch (error) { return ["survivor_binding: " + (error instanceof Error ? error.message : String(error)),
      ...(binding.expectedGroups ? describeTakeGroupBlockIssues(result?.[binding.declaration.outputGroups], binding.expectedGroups) : []),
      ...describeTakeGroupIssues(result?.[binding.declaration.outputGroups], binding.expectedIds)].slice(0, 16); }
  }
  const keeps = result?.[binding.declaration.outputKeeps], deletes = result?.[binding.declaration.outputDeletes];
  if (!Array.isArray(keeps) || !Array.isArray(deletes)) return ["survivor_binding: explicit keeps/deletes arrays are required"];
  const owned = new Set(binding.expectedIds), retained = new Set(), counts = new Map(), issues = [];
  const issue = value => { if (issues.length < 16) issues.push("survivor_binding: " + value); };
  const cover = id => counts.set(id, (counts.get(id) ?? 0) + 1);
  let previous = 0;
  for (const item of keeps) {
    const id = item?.unit, number = address(id) ? Number(id.slice(1)) : 0;
    if (!owned.has(id)) issue("keep " + String(id).slice(0, 16) + " is not an owned input unit");
    else { cover(id); retained.add(id); }
    if (number <= previous) issue("keeps must follow source order without duplicates");
    previous = number;
  }
  previous = 0;
  for (const item of deletes) {
    const from = address(item?.from) ? Number(item.from.slice(1)) : 0;
    const to = address(item?.to) ? Number(item.to.slice(1)) : 0;
    if (!from || !to || to < from) { issue("deletion endpoints are invalid"); continue; }
    if (from <= previous) issue("deletes must follow source order without overlap");
    previous = to;
    // Mirror the compiler's audit-only filtering of out-of-scope deletes.
    // Do not shorten them or implicitly keep owned units they failed to cover.
    if (to - from + 1 <= owned.size && Array.from({ length: to - from + 1 }, (_, i) => "u" + (from + i)).every(id => owned.has(id)))
      for (let number = from; number <= to; number++) cover("u" + number);
    for (const id of item.replacementUnits ?? []) {
      if (!retained.has(id)) issue("replacement " + String(id).slice(0, 16) + " for " + item.from + " must reference a final keep; do not chase a deleted version");
    }
  }
  const missing = binding.expectedIds.filter(id => !counts.has(id));
  const overlaps = binding.expectedIds.filter(id => counts.get(id) > 1);
  if (missing.length) issue("missing decisions for " + missing.slice(0, 12).join(",") + "; judge them from original evidence, never default keep/delete");
  if (overlaps.length) issue("keep/delete overlap at " + overlaps.slice(0, 12).join(",") + "; output only the final explicit choice");
  return issues;
}
