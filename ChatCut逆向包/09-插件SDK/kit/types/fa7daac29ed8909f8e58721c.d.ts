import type { SPEECH_DATA_SCHEMA, SpeechArrangement, SpeechSnapshot } from "./speech-data";
/** Public speech API; the runtime binding implements this contract. */
export type SpeechPluginData = Readonly<{
    schema: typeof SPEECH_DATA_SCHEMA;
    getSnapshot(): SpeechSnapshot;
    subscribe(listener: () => void): () => void;
    arrange(input: SpeechArrangement): Promise<void>;
    /** A full native timeline copy; revisions remain ordinary editable host data. */
    fork(input: {
        readVersion: number;
        timelineId: string;
        name: string;
        activate?: boolean;
    }): Promise<string>;
    openTimeline(timelineId: string): void;
}>;
