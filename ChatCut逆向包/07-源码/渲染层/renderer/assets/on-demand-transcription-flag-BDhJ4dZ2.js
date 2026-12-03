import { r as reactExports, mV as subscribeDesktopAuth, tI as canUseDevOnlyFeature, sT as getDesktopAuthUser } from "./index-B3mT3MQl.js";
const STORAGE_KEY = "chatcut-devtools-on-demand-transcription-enabled";
const listeners = /* @__PURE__ */ new Set();
function isOnDemandTranscriptionEnabled() {
  return canUseDevOnlyFeature({
    email: getDesktopAuthUser()?.email,
    stage: "production",
    developmentBuild: false
  }) && readFlag();
}
function setOnDemandTranscriptionFlag(enabled) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, enabled ? "1" : "0");
  } catch {
  }
  for (const listener of listeners) listener();
}
function useOnDemandTranscriptionFlag() {
  return reactExports.useSyncExternalStore(subscribe, isOnDemandTranscriptionEnabled, () => false);
}
function readFlag() {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}
function subscribe(onStoreChange) {
  listeners.add(onStoreChange);
  const unsubscribeAuth = subscribeDesktopAuth(onStoreChange);
  const handleStorage = (event) => {
    if (event.key === STORAGE_KEY || event.key === null) onStoreChange();
  };
  window.addEventListener("storage", handleStorage);
  return () => {
    listeners.delete(onStoreChange);
    unsubscribeAuth();
    window.removeEventListener("storage", handleStorage);
  };
}
export {
  isOnDemandTranscriptionEnabled as i,
  setOnDemandTranscriptionFlag as s,
  useOnDemandTranscriptionFlag as u
};
