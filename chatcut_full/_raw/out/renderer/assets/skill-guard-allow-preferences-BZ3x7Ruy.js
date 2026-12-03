import { c0 as migrateGenerationAutoAllowPreferences, c1 as subscribeGenerationPreferences, c2 as resolveGenerationAutoAllow, c3 as getGenerationPreferences, c4 as GUARDED_SKILL_NAMES, Z as updateGenerationPreferences, c5 as generationAutoAllowKey } from "./scheduled-tasks-page-B_ZEp2Xx.js";
import { tF as getInjectedConfig, jh as getDesktopAuthUserId } from "./index-B3mT3MQl.js";
const DESKTOP_GUARDED_SKILL_NAMES = GUARDED_SKILL_NAMES;
function prepareGenerationAutoAllow(projectId, skills, scope) {
  const accountId = getDesktopAuthUserId();
  const initial = getGenerationPreferences().autoAllow;
  const key = (skill) => generationAutoAllowKey(projectId, skill, scope);
  const pending = new Map(skills.map((skill) => [skill, initial?.[key(skill)] ?? null]));
  const unsubscribe = subscribeGenerationPreferences(() => {
    if (getDesktopAuthUserId() !== accountId) pending.clear();
    const current = getGenerationPreferences().autoAllow;
    for (const [skill, expected] of pending) {
      if ((current?.[key(skill)] ?? null) !== expected) pending.delete(skill);
    }
  });
  return async (accepted) => {
    unsubscribe();
    if (!accepted || !accountId || getDesktopAuthUserId() !== accountId) return;
    await Promise.all([...pending].map(([skill, expectedEnabled]) => updateGenerationPreferences({
      rule: {
        enabled: true,
        expectedEnabled,
        projectId,
        scope,
        skill
      }
    }, "popup")));
  };
}
function isSkillAllowedInProject(projectId, skill, injectedAgentConfig = getInjectedConfig().agent ?? {}, preferences = getGenerationPreferences()) {
  if (!isGuardedSkillName(skill) || skill === "lipsync") return false;
  return resolveGenerationAutoAllow({
    override: injectedAgentConfig.generationAutoAllow,
    preferences: preferences.autoAllow,
    projectId,
    skill
  });
}
const subscribeSkillAllowedInProject = subscribeGenerationPreferences;
function isGuardedSkillName(value) {
  return DESKTOP_GUARDED_SKILL_NAMES.includes(value);
}
function readLegacyGenerationPermissions() {
  const result = {};
  const prefix = "chatcut:skill-guard-allow:";
  for (let index = 0; index < localStorage.length; index++) {
    const key = localStorage.key(index);
    if (!key?.startsWith(prefix)) continue;
    const value = localStorage.getItem(key);
    const rule = key.slice(prefix.length);
    const skill = rule.slice(rule.lastIndexOf(":") + 1);
    if (isGuardedSkillName(skill) && skill !== "lipsync" && (value === "true" || value === "false")) result[rule] = value === "true";
  }
  return migrateGenerationAutoAllowPreferences(result);
}
export {
  isSkillAllowedInProject as a,
  isGuardedSkillName as i,
  prepareGenerationAutoAllow as p,
  readLegacyGenerationPermissions as r,
  subscribeSkillAllowedInProject as s
};
