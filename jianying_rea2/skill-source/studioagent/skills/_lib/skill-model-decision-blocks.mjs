const number = id => /^u[1-9][0-9]{0,9}$/u.test(id) ? Number(id.slice(1)) : NaN;

// 块只表达同素材连续可编辑范围，不按主题、词面或模型答案决定删留。
export function decisionBlocks(units) {
  const blocks = [];
  for (const unit of units) {
    const previous = blocks.at(-1);
    if (previous && previous.assetId === unit.assetId && number(unit.id) === number(previous.units.at(-1)) + 1)
      previous.units.push(unit.id);
    else blocks.push({ assetId: unit.assetId, units: [unit.id] });
  }
  return blocks.map(block => block.units);
}

export function requireDecisionBlocks(blocks, expectedIds) {
  if (!Array.isArray(blocks) || blocks.length > 256 || blocks.some(block => !Array.isArray(block) || !block.length
    || block.length > 256 || block.some((id, index) => !Number.isFinite(number(id))
      || (index && number(id) !== number(block[index - 1]) + 1)))) throw new Error("decision_block_inventory_invalid");
  const ids = blocks.flat();
  if (ids.length !== expectedIds.length || ids.some((id, index) => id !== expectedIds[index]))
    throw new Error("decision_block_coverage_invalid");
  return blocks.map(block => Object.freeze([...block]));
}

export function requireTakeGroupBlocks(groups, blocks) {
  if (!Array.isArray(groups) || groups.length !== blocks.length) throw new Error("take_group_must_match_decision_blocks");
  for (const [index, group] of groups.entries()) {
    const ids = [...group.keeps, ...group.deletes].flatMap(take => take.units).sort((a, b) => number(a) - number(b));
    if (ids.length !== blocks[index].length || ids.some((id, i) => id !== blocks[index][i]))
      throw new Error("take_group_must_match_decision_blocks");
  }
}

export function describeTakeGroupBlockIssues(groups, blocks) {
  if (!Array.isArray(groups) || !Array.isArray(blocks)) return [];
  const issues = [];
  if (groups.length !== blocks.length) issues.push("survivor_binding: expected exactly " + blocks.length
    + " groups from decisionBlocks, received " + groups.length
    + ". Topic changes do not create groups. Re-express the explicit choices in the input blocks; never infer missing choices.");
  for (const [index, block] of blocks.entries()) {
    const group = groups[index];
    const ids = group && Array.isArray(group.keeps) && Array.isArray(group.deletes)
      ? [...group.keeps, ...group.deletes].flatMap(take => Array.isArray(take?.units) ? take.units : []) : [];
    const actual = new Set(ids), expected = new Set(block);
    if (ids.length === block.length && ids.every(id => expected.has(id)) && actual.size === expected.size) continue;
    issues.push("survivor_binding: /groups/" + index + " must cover decisionBlocks/" + index
      + " (" + block.length + " owned IDs, " + block[0] + " through " + block.at(-1)
      + ") exactly once. Missing: " + block.filter(id => !actual.has(id)).slice(0, 12).join(",")
      + "; outside block: " + ids.filter(id => !expected.has(id)).slice(0, 12).join(",")
      + ". Use the full original inventory; do not default keep/delete or change semantic choices merely to satisfy grouping.");
    if (issues.length >= 4) break;
  }
  return issues;
}
