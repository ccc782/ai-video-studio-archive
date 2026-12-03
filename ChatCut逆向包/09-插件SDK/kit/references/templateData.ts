import type {
  MemoryItemModel,
  MemoryTimelineAssetModel,
  MemoryTextItemModel,
} from "@chatcut/writing/model/contracts";
import { frameSchema } from "@chatcut/flux/schemas";
import { z } from "zod/v4";

type Item = Pick<
  MemoryItemModel,
  | "id"
  | "type"
  | "startFrame"
  | "durationFrames"
  | "fadeInDurationFrames"
  | "fadeOutDurationFrames"
> &
  Partial<
    Pick<MemoryTextItemModel, "text" | "fontFamily" | "fontSize" | "color">
  > & { assetId?: string };
export type NativeTemplateTimeline = Readonly<
  Pick<
    MemoryTimelineAssetModel,
    "id" | "name" | "compositionWidth" | "compositionHeight"
  > & {
    items: Readonly<Record<string, Readonly<Item>>>;
    pixelEffects: readonly Readonly<
      Pick<
        MemoryTimelineAssetModel["pixelEffects"][number],
        "id" | "assetId" | "startFrame" | "durationFrames"
      >
    >[];
    audioEffects: readonly Readonly<
      Pick<MemoryTimelineAssetModel["audioEffects"][number], "id" | "assetId">
    >[];
  }
>;
export type NativeTemplateSnapshot = Readonly<{
  readVersion: number;
  projectId: string;
  frameRate: number;
  timelines: Readonly<Record<string, NativeTemplateTimeline>>;
}>;
const placementSchema = z
  .strictObject({
    templateTimelineId: z.string().min(1),
    startFrame: frameSchema,
    durationFrames: frameSchema,
    /** Keys are real source Text item IDs; replacement strings are literal text. */
    text: z.record(z.string(), z.string().max(6000)).optional(),
  })
  .refine(
    (placement) => placement.startFrame >= 0 && placement.durationFrames > 0,
    "Template placement must have a positive range",
  );
export const templateInstantiationSchema = z.strictObject({
  readVersion: z.number().int().nonnegative(),
  speechReadVersion: z.number().int().nonnegative().optional(),
  timelineId: z.string().min(1),
  requestId: z.string().uuid(),
  name: z.string().trim().min(1).max(100),
  placements: z.array(placementSchema).min(1).max(100),
});
export type TemplateInstantiation = z.infer<typeof templateInstantiationSchema>;
