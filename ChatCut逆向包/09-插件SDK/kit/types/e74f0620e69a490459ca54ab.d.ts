import type { Microseconds, SmartObjectMatteBox, SmartObjectMattePoint, SmartObjectMatteRefinement, SmartObjectMatteSelection } from "./index.js";
import type { MatteSampleResult } from "./processing-results.js";
export type SmartObjectMattePreviewRequest = {
    capabilityId?: string;
    consumerItemId: string;
    contentSha256: string;
    mediaKind: "image" | "video" | "gif";
    /** Selects the object inside the box; promptPoints then refine it. */
    promptBox?: SmartObjectMatteBox;
    promptPoints?: readonly SmartObjectMattePoint[];
    promptX: number;
    promptY: number;
    /**
     * Refines the confirmed selection at a later source time instead of
     * selecting at `timestamp`, which stays the source's selectable frame.
     */
    refine?: {
        selection: SmartObjectMatteSelection;
        timestamp: Microseconds;
    };
    requestId?: string;
    /**
     * Selects a video on this source time instead of at `timestamp`, which
     * stays the source's selectable frame; tracking runs both ways from it.
     */
    selectAt?: Microseconds;
    sourcePath: string;
    timestamp: Microseconds;
    toolId?: string;
};
export type SmartObjectMattePreviewResult = MatteSampleResult & {
    objectCount?: number;
    selectionId: string;
};
export type SmartObjectMattePreviewReference = {
    capabilityId?: string;
    consumerItemId: string;
    contentSha256: string;
    promptBox?: SmartObjectMatteBox;
    promptPoints?: readonly SmartObjectMattePoint[];
    promptX: number;
    promptY: number;
    refinements?: readonly SmartObjectMatteRefinement[];
    selectionId: string;
    timestamp: Microseconds;
    toolId?: string;
};
