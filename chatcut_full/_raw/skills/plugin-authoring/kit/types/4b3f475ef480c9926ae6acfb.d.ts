import type { AppearanceSettings, AppearanceFeature } from "./settings.js";
export declare function defaultAppearanceSettings(): AppearanceSettings;
export declare function appearanceFeatureValue(settings: AppearanceSettings, feature: AppearanceFeature, faceId?: string, includeDisabled?: boolean): number;
export declare function currentMakeup(settings: AppearanceSettings, faceId?: string): AppearanceSettings["makeup"][string];
