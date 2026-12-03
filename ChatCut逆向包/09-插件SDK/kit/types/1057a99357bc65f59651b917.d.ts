import type { MemoryAssetModel, MemoryProjectModel } from "@chatcut/writing/model/contracts";
import { z } from "zod/v4";
/** A field allowlist over the real model, not a second asset representation. */
export declare const assetLabelSchema: z.ZodObject<{
    id: z.ZodString;
    name: z.ZodString;
    projectId: z.ZodString;
}, z.core.$strict>;
export type AssetLabel = Readonly<Pick<MemoryAssetModel, "id" | "projectId" | "name">>;
export type AssetLabelsSnapshot = Readonly<{
    projectId: MemoryProjectModel["projectId"];
    assets: Readonly<Record<string, AssetLabel>>;
}>;
/** Expected values prevent a delayed workflow from overwriting a newer label. */
export declare const assetLabelChangeSchema: z.ZodObject<{
    id: z.ZodString;
    before: z.ZodObject<{
        name: z.ZodString;
    }, z.core.$strict>;
    after: z.ZodObject<{
        name: z.ZodString;
    }, z.core.$strict>;
}, z.core.$strict>;
export declare const assetLabelChangesSchema: z.ZodArray<z.ZodObject<{
    id: z.ZodString;
    before: z.ZodObject<{
        name: z.ZodString;
    }, z.core.$strict>;
    after: z.ZodObject<{
        name: z.ZodString;
    }, z.core.$strict>;
}, z.core.$strict>>;
export type AssetLabelChange = z.infer<typeof assetLabelChangeSchema>;
export declare const ASSET_LABELS_SCHEMA: "asset-labels/v1";
