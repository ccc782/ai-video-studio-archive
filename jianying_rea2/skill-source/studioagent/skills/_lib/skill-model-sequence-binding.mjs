import { createHash } from "node:crypto";

// Shared by the model boundary and Artifact consumers. No skill-specific IDs,
// dynamic paths, input-provided schemas, or mutation of model results.
const version = "custom-agent.skill-model-sequence-binding.v1";
const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
const own = (value, key) => object(value) && Object.hasOwn(value, key);
const hash = value => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const field = value => typeof value === "string" && /^[A-Za-z][A-Za-z0-9_]{0,63}$/u.test(value)
  && !["constructor", "prototype", "__proto__"].includes(value);

export function compileSkillModelSequenceBinding(value, input) {
  if (value === undefined) return undefined;
  const keys = ["inputArray", "outputArray", "key", "mode"];
  if (!object(value) || Object.keys(value).length !== keys.length || keys.some(key => !own(value, key))
    || !field(value.inputArray) || !field(value.outputArray) || !field(value.key) || value.mode !== "exact_order") {
    throw new Error("skill_model_sequence_binding_invalid");
  }
  const declaration = Object.freeze({ inputArray: value.inputArray, outputArray: value.outputArray, key: value.key, mode: value.mode });
  const ids = own(input, declaration.inputArray) ? input[declaration.inputArray] : undefined;
  if (!Array.isArray(ids) || ids.length > 4096
    || ids.some(id => typeof id !== "string" || !id.trim() || Buffer.byteLength(id, "utf8") > 256)
    || new Set(ids).size !== ids.length || Buffer.byteLength(JSON.stringify(ids), "utf8") > 256 * 1024) {
    throw new Error("skill_model_sequence_binding_input_invalid");
  }
  const expectedIds = Object.freeze([...ids]);
  const contract = Object.freeze({ bindingVersion: version,
    bindingContractHash: hash({ version, ...declaration }), expectedSequenceHash: hash({ version, ids: expectedIds }) });
  return Object.freeze({ declaration, expectedIds, contract });
}

export function renderSkillModelSequenceBinding(binding) {
  const { inputArray, outputArray, key, mode } = binding.declaration;
  return "SkillModel sequence binding:\n" + JSON.stringify({ version, inputArray, outputArray, key, mode, count: binding.expectedIds.length })
    + "\nThe top-level output array must contain exactly one object per ID in evidence.input.value[inputArray], in that exact order."
    + " Copy each ID into its object's key field; do not omit, duplicate, invent, or reorder IDs."
    + " Determine every object's other required fields from the original evidence and task contract; never default-fill missing judgments.";
}

// AJV validates the base schema first. Issues are bounded in both count and
// bytes, contain positions rather than arbitrary model text, and never edit it.
export function validateSkillModelSequenceBinding(result, binding) {
  if (!binding) return [];
  const { outputArray, key } = binding.declaration;
  const rows = own(result, outputArray) ? result[outputArray] : undefined;
  if (!Array.isArray(rows)) return ["sequence_binding exact_order: output array is missing"];
  const issues = [];
  if (rows.length !== binding.expectedIds.length) {
    issues.push(`sequence_binding exact_order: expected ${binding.expectedIds.length} rows, received ${rows.length}`);
  }
  for (let i = 0; i < binding.expectedIds.length && issues.length < 16; i++) {
    if (!own(rows[i], key) || rows[i][key] !== binding.expectedIds[i]) {
      issues.push(`sequence_binding exact_order: output row ${i} must use input ID at index ${i}`);
    }
  }
  return issues;
}
