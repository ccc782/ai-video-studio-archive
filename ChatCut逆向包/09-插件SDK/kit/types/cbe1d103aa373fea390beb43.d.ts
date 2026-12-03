import { z } from "zod";
export declare const PROJECT_WORKER_SESSION = "chatcut-project-workers";
export declare const projectWorkerSchema: z.ZodObject<{
    type: z.ZodLiteral<"chatcut-project-worker">;
    id: z.ZodString;
    sessionId: z.ZodString;
    name: z.ZodString;
    role: z.ZodEnum<{
        research: "research";
        author: "author";
    }>;
    status: z.ZodEnum<{
        idle: "idle";
        running: "running";
        completed: "completed";
        interrupted: "interrupted";
        failed: "failed";
        cancelled: "cancelled";
    }>;
    runId: z.ZodNullable<z.ZodString>;
    leaseUntil: z.ZodNumber;
    sequence: z.ZodNumber;
    summary: z.ZodString;
    structuredResult: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodJSONSchema>>;
    error: z.ZodNullable<z.ZodString>;
    model: z.ZodString;
    modelProfile: z.ZodOptional<z.ZodString>;
    taskProfile: z.ZodOptional<z.ZodString>;
    taskProfileBinding: z.ZodOptional<z.ZodString>;
    taskConfig: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
    updatedAt: z.ZodNumber;
}, z.core.$strip>;
export type ProjectWorker = z.infer<typeof projectWorkerSchema>;
export type ProjectWorkerExecutionResult = string | {
    text: string;
    structuredResult?: ProjectWorker["structuredResult"];
};
export interface ProjectWorkerStore {
    /** The callback is synchronous; hosts commit its writes atomically under a project lock. */
    transact<T>(update: (workers: ProjectWorker[]) => {
        result: T;
        save?: ProjectWorker[];
    }): Promise<T>;
}
