import { z } from "zod/v4";
import { DEFAULT_ITEM_STABILIZATION } from "./stabilization.js";
export const itemStabilizationSchema = z.strictObject({
    cropPolicy: z
        .enum(["auto", "transparent"])
        .default(DEFAULT_ITEM_STABILIZATION.cropPolicy),
    enabled: z.boolean(),
    smoothingDurationSeconds: z
        .number()
        .finite()
        .min(0.05)
        .max(2)
        .default(DEFAULT_ITEM_STABILIZATION.smoothingDurationSeconds),
    strength: z
        .number()
        .finite()
        .min(0)
        .max(1)
        .default(DEFAULT_ITEM_STABILIZATION.strength),
});
