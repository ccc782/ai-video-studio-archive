function readSourceManifest(metadata) {
  return metadata?.sourceManifest ?? null;
}
function mergeSourceManifest(metadata, patch) {
  const definedPatch = Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== void 0));
  return {
    ...{},
    sourceManifest: {
      ...{},
      ...definedPatch
    }
  };
}
export {
  mergeSourceManifest as m,
  readSourceManifest as r
};
