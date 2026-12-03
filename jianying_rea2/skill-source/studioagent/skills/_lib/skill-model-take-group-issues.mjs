const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
const address = value => typeof value === "string" && /^u[1-9][0-9]{0,9}$/u.test(value);
const label = (ids, maximum = 12) => ids.slice(0, maximum).join(",") + (ids.length > maximum ? ",…" : "");

export function describeTakeGroupIssues(groups, expectedIds) {
  if (!Array.isArray(groups) || groups.length > 256) return [];
  const owned = new Set(expectedIds), counts = new Map(), issues = [];
  const add = issue => { if (issues.length < 12) issues.push("survivor_binding: " + issue); };
  let previousEnd = -1;
  for (const [index, group] of groups.entries()) {
    if (!object(group) || !Array.isArray(group.keeps) || !Array.isArray(group.deletes)) continue;
    const path = "/groups/" + index, retained = new Set(), local = new Set();
    for (const [kind, takes] of [["keeps", group.keeps], ["deletes", group.deletes]]) {
      for (const [takeIndex, take] of takes.slice(0, 256).entries()) {
        if (!object(take) || !Array.isArray(take.units)) continue;
        for (const id of take.units.slice(0, 256)) {
          if (!address(id)) continue;
          local.add(id); counts.set(id, (counts.get(id) ?? 0) + 1);
          if (kind === "keeps") retained.add(id);
        }
        if (kind === "keeps" && typeof take.reasonDetail === "string" && [...take.reasonDetail].length > 48)
          add(path + "/keeps/" + takeIndex + "/reasonDetail has " + [...take.reasonDetail].length
            + " characters; maximum 48, including English letters and IDs. Summarize the actual reason concisely.");
      }
    }
    const positions = [...local].map(id => expectedIds.indexOf(id)).filter(pos => pos >= 0).sort((a, b) => a - b);
    if (positions.length) {
      const first = positions[0], last = positions.at(-1);
      const holes = expectedIds.slice(first, last + 1).filter(id => !local.has(id));
      if (holes.length) add(path + " skips owned units " + label(holes)
        + " inside its scope. Judge them from the evidence or regroup explicit decisions; do not default keep/delete.");
      if (first <= previousEnd) add(path + " interleaves or reverses a previous group; groups must follow owned playback order.");
      previousEnd = Math.max(previousEnd, last);
    }
    for (const [takeIndex, take] of group.deletes.slice(0, 256).entries()) {
      if (!Array.isArray(take?.replacementUnits)) continue;
      const invalid = take.replacementUnits.filter(address).filter(id => !retained.has(id));
      if (invalid.length) add(path + "/deletes/" + takeIndex + "/replacementUnits " + label(invalid)
        + " are not final keeps in this group. Reconsider the original evidence and grouping; never chase a deleted replacement.");
    }
  }
  const missing = expectedIds.filter(id => !counts.has(id)), duplicates = expectedIds.filter(id => counts.get(id) > 1);
  const foreign = [...counts.keys()].filter(id => !owned.has(id));
  const inventory = [];
  if (missing.length) inventory.push("survivor_binding: missing decisions for " + label(missing, 256)
    + "; explicitly judge every missing ID from original evidence, never fill defaults.");
  if (duplicates.length) inventory.push("survivor_binding: duplicate decisions for " + label(duplicates) + "; make one final explicit choice.");
  if (foreign.length) inventory.push("survivor_binding: units outside owned inventory: " + label(foreign));
  return [...inventory, ...issues].slice(0, 12);
}
