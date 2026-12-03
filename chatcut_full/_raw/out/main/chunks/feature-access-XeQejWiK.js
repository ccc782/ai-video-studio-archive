const INTERNAL_DOMAIN = "@chatcut.io";
const INTERNAL_EXTRA_EMAILS = /* @__PURE__ */ new Set([
  "276707964@qq.com",
  "xjie67366@gmail.com",
  "kaiwen.cinema.li@gmail.com"
]);
function isChatcutEmail(email) {
  if (!email) return false;
  return email.trim().toLowerCase().endsWith(INTERNAL_DOMAIN);
}
function isInternalEmail(email) {
  if (!email) return false;
  if (INTERNAL_EXTRA_EMAILS.has(email.trim().toLowerCase())) return true;
  return isChatcutEmail(email);
}
const featurePolicies = {
  experimental: "experimental",
  timelineFamiliarity: "experimental",
  writing: "experimental",
  projectPackages: "experimental",
  generationPreferences: "experimental",
  agentModelPicker: "experimental",
  motionGraphicModelPicker: "experimental",
  debugTools: "debug",
  adReferences: "internal-beta",
  referenceLibrary: "internal-beta"
};
function isAdReferenceReleaseStage(stage) {
  return stage === "beta" || /^pr-\d+$/.test(stage ?? "");
}
function resolveFeatureAccess(feature, context) {
  const internal = isInternalEmail(context.email);
  const local = context.developmentBuild && (!context.stage || context.stage === "local" || context.stage === "dev" || context.stage === "development");
  if (featurePolicies[feature] === "internal-beta") {
    const accountAllowed = internal && context.emailVerified === true && isAdReferenceReleaseStage(context.stage);
    const available2 = local || accountAllowed;
    return {
      available: available2,
      enabled: available2,
      reason: accountAllowed ? "internal-account" : local ? "local-development" : "restricted"
    };
  }
  const testEnvironment = context.stage === "beta" || context.stage === "dev" || context.stage === "development";
  const experimental = featurePolicies[feature] === "experimental";
  const available = internal || local || experimental && testEnvironment;
  const reason = internal ? "internal-account" : local ? "local-development" : available ? "test-environment" : "restricted";
  return {
    available,
    enabled: available && (featurePolicies[feature] !== "debug" || (context.localToggle ?? true)),
    reason
  };
}
function canUseDevOnlyFeature({
  email,
  stage,
  developmentBuild
}) {
  return resolveFeatureAccess("experimental", {
    email,
    stage,
    developmentBuild
  }).available;
}
export {
  canUseDevOnlyFeature as c,
  resolveFeatureAccess as r
};
