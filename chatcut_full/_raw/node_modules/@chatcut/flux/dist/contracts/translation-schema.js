import { z } from "zod/v4";
import { storedCaptionTokenSchema } from "./captions-schema.js";
import { microsecondsSchema } from "./primitives-schema.js";
export const storedTranslationSegmentSchema = z
    .object({
    id: z.string().min(1),
    start: microsecondsSchema,
    end: microsecondsSchema,
    sourceTokenIds: z.array(z.string().min(1)),
    sourceText: z.string(),
    sourceFingerprint: z.string().min(1),
    text: z.string(),
    tokens: z.array(storedCaptionTokenSchema),
})
    .refine((segment) => segment.end > segment.start, "Translation segment must have positive duration");
export const storedTranslationAssetSchema = z
    .object({
    id: z.string().min(1),
    assetId: z.string().min(1),
    languageCode: z.string().trim().min(1),
    segments: z.array(storedTranslationSegmentSchema),
})
    .refine((asset) => new Set(asset.segments.map((segment) => segment.id)).size ===
    asset.segments.length, "Duplicate translation segment identity");
