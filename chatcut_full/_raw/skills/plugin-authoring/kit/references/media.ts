import type {
  AssetLocatorChanged,
  DesktopLocalAssetSourcesResult,
} from "../asset-locator";

export type { AssetLocatorChanged, DesktopLocalAssetSourcesResult };

/** Native project source locators and runtime URLs from the existing media owner. */
export type ProjectPluginMedia = Readonly<{
  sources(assetIds: readonly string[]): Promise<DesktopLocalAssetSourcesResult>;
  subscribe(listener: (change: AssetLocatorChanged) => void): () => void;
}>;
