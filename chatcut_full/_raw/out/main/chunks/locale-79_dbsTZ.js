const SUPPORTED_LOCALES = ["en", "zh", "es", "ja", "zh-hant"];
const DEFAULT_LOCALE = "en";
function isSupportedLocale(value) {
  return typeof value === "string" && SUPPORTED_LOCALES.includes(value);
}
function resolvePreferredLocale(preferredLanguages) {
  for (const language of preferredLanguages ?? []) {
    const normalizedLanguage = language.trim().toLowerCase().replaceAll("_", "-");
    if (/^zh-hans(?:-|$)/.test(normalizedLanguage)) return "zh";
    if (/^zh-hant(?:-|$)/.test(normalizedLanguage) || /^zh(?:-[a-z]{4})?-(?:tw|hk|mo)(?:-|$)/.test(normalizedLanguage)) {
      return "zh-hant";
    }
    const primaryLanguage = normalizedLanguage.split("-", 1)[0];
    if (isSupportedLocale(primaryLanguage)) {
      return primaryLanguage;
    }
  }
  return DEFAULT_LOCALE;
}
export {
  isSupportedLocale as i,
  resolvePreferredLocale as r
};
