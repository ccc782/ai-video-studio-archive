import type { MemoryItemModel } from "./index.js";
export type ArrangedPiece = {
    item: MemoryItemModel;
    retained: boolean;
    trackId: string;
};
export type OccurrenceLineage = ReadonlyMap<string, readonly ArrangedPiece[]>;
