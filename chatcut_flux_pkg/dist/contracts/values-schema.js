import { z } from "zod/v4";
import { PIXEL_BLENDING_MODES } from "./values.js";
export const pixelBlendingModeSchema = z.enum(PIXEL_BLENDING_MODES);
