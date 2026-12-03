import { z } from "zod";
import type { ProjectWorker, ProjectWorkerStore, ProjectWorkerExecutionResult } from "./state";
export declare const MAX_CONCURRENT_SUBAGENTS = 10;
export declare const requestSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    action: z.ZodLiteral<"create">;
    name: z.ZodString;
    role: z.ZodEnum<{
        research: "research";
        author: "author";
    }>;
    modelProfile: z.ZodOptional<z.ZodString>;
    taskProfile: z.ZodOptional<z.ZodString>;
    taskConfig: z.ZodOptional<z.ZodString>;
}, z.core.$strip>, z.ZodObject<{
    action: z.ZodLiteral<"wake">;
    workerId: z.ZodString;
    task: z.ZodString;
}, z.core.$strip>, z.ZodObject<{
    action: z.ZodLiteral<"wake_batch">;
    tasks: z.ZodArray<z.ZodObject<{
        workerId: z.ZodString;
        task: z.ZodString;
    }, z.core.$strip>>;
}, z.core.$strip>, z.ZodObject<{
    action: z.ZodLiteral<"list">;
}, z.core.$strip>, z.ZodObject<{
    action: z.ZodLiteral<"status">;
    workerId: z.ZodString;
}, z.core.$strip>, z.ZodObject<{
    action: z.ZodLiteral<"stop">;
    workerId: z.ZodString;
}, z.core.$strip>], "action">;
type DispatchResult = (ProjectWorker & {
    result?: string;
}) | {
    status: "superseded";
    workerId: string;
    runId: string | null;
    current: ProjectWorker;
} | {
    status: "failed";
    workerId: string;
    error: string;
} | DispatchResult[];
export declare function createSubagentSupervisor(context: {
    model: string;
    signal?: AbortSignal;
    resolveModel?: (profile: string | undefined) => string;
    defaultModelProfile?: string;
    taskProfileBinding?: (profile: string | undefined) => string | undefined;
    validateTaskProfile?: (profile: string | undefined, role: ProjectWorker["role"], config: unknown) => void;
}, host: {
    scope: string;
    store: ProjectWorkerStore;
    execute: (worker: ProjectWorker, task: string, signal: AbortSignal) => Promise<ProjectWorkerExecutionResult>;
}): {
    dispatch: (raw: unknown) => Promise<DispatchResult>;
};
export {};
