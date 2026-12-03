const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
const address = value => typeof value === "string" && /^u[1-9][0-9]{0,9}$/u.test(value);
const exact = (value, keys) => {
  if (!object(value) || Object.keys(value).length !== keys.length || keys.some(key => !Object.hasOwn(value, key)))
    throw new Error("take_group_fields_invalid");
};
const text = value => typeof value === "string" && value.trim() && [...value].length <= 48;
function orderedUnits(ids, maximum = 256) {
  if (!Array.isArray(ids) || !ids.length || ids.length > maximum
    || ids.some((id, index) => !address(id) || (index && Number(id.slice(1)) <= Number(ids[index - 1].slice(1)))))
    throw new Error("take_group_unit_order_invalid");
}

// 仅展开模型明确给出的取舍；不按词面推断组、默认保留、补证或修复替代链。
export function projectTakeGroups(groups, expectedIds, speechField) {
  if (!Array.isArray(groups) || groups.length > 256 || !Array.isArray(expectedIds))
    throw new Error("take_group_inventory_invalid");
  const keeps = [], deletes = [], seen = new Set();
  let cursor = 0;
  for (const group of groups) {
    exact(group, ["purpose", "keeps", "deletes", ...(speechField ? [speechField] : [])]);
    if (speechField && (typeof group[speechField] !== "string" || group[speechField].length > 131072))
      throw new Error("take_group_kept_speech_invalid");
    if (!text(group.purpose) || !Array.isArray(group.keeps) || !Array.isArray(group.deletes)
      || group.keeps.length + group.deletes.length > 256) throw new Error("take_group_shape_invalid");
    const members = [], retained = new Set();
    const cover = units => {
      orderedUnits(units);
      for (const id of units) {
        if (seen.has(id)) throw new Error("take_group_duplicate_decision");
        seen.add(id); members.push(id);
      }
    };
    for (const take of group.keeps) {
      exact(take, ["units", "reason", "reasonDetail"]);
      if (!["meaningful", "uncertain", "unsafe_boundary", "query_scope"].includes(take.reason)
        || !text(take.reasonDetail)) throw new Error("take_group_keep_reason_invalid");
      cover(take.units);
      for (const unit of take.units) {
        retained.add(unit);
        keeps.push({ unit, reason: take.reason, reasonDetail: take.reasonDetail });
      }
    }
    for (const take of group.deletes) {
      const replacement = ["repeat", "retake", "misspeak"].includes(take?.kind);
      exact(take, ["units", "kind", ...(replacement ? ["replacementUnits"] : [])]);
      if (!replacement && !["abandoned", "filler"].includes(take.kind)) throw new Error("take_group_delete_kind_invalid");
      cover(take.units);
      if (replacement) {
        orderedUnits(take.replacementUnits, 16);
        if (take.replacementUnits.some(id => !retained.has(id))) throw new Error("take_group_replacement_not_retained");
      }
      for (const unit of take.units) deletes.push({ from: unit, to: unit, kind: take.kind,
        ...(replacement ? { replacementUnits: [...take.replacementUnits] } : {}) });
    }
    members.sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
    if (!members.length || members.some((id, index) => expectedIds[cursor + index] !== id))
      throw new Error("take_group_scope_not_contiguous");
    cursor += members.length;
  }
  if (cursor !== expectedIds.length) throw new Error("take_group_coverage_incomplete");
  const order = (a, b) => Number((a.unit ?? a.from).slice(1)) - Number((b.unit ?? b.from).slice(1));
  return { keeps: keeps.sort(order), deletes: deletes.sort(order) };
}
