export interface ItemStabilization {
    cropPolicy: "auto" | "transparent";
    enabled: boolean;
    smoothingDurationSeconds: number;
    strength: number;
}
export declare const DEFAULT_ITEM_STABILIZATION: Readonly<ItemStabilization>;
