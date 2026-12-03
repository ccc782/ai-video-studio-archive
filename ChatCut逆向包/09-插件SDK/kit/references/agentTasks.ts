import { z } from "zod";

export const PROJECT_WORKER_SESSION = "chatcut-project-workers";
export const projectWorkerSchema = z.object({
  type: z.literal("chatcut-project-worker"),
  id: z.string().uuid(),
  sessionId: z.string().uuid(),
  name: z.string().min(1).max(80),
  role: z.enum(["research", "author"]),
  status: z.enum([
    "idle",
    "running",
    "completed",
    "interrupted",
    "failed",
    "cancelled",
  ]),
  runId: z.string().uuid().nullable(),
  leaseUntil: z.number().int().nonnegative(),
  sequence: z.number().int().nonnegative(),
  summary: z.string(),
  structuredResult: z.record(z.string(), z.json()).optional(),
  error: z.string().nullable(),
  model: z.string(),
  modelProfile: z.string().min(1).max(80).optional(),
  taskProfile: z.string().min(1).max(80).optional(),
  taskProfileBinding: z.string().max(200).optional(),
  taskConfig: z
    .record(z.string(), z.unknown())
    .refine(
      (value) => JSON.stringify(value).length <= 16000,
      "Worker task config is too large",
    )
    .optional(),
  updatedAt: z.number().int().nonnegative(),
});
export type ProjectWorker = z.infer<typeof projectWorkerSchema>;
export type ProjectWorkerExecutionResult =
  | string
  | {
      text: string;
      structuredResult?: ProjectWorker["structuredResult"];
    };
export interface ProjectWorkerStore {
  /** The callback is synchronous; hosts commit its writes atomically under a project lock. */
  transact<T>(
    update: (workers: ProjectWorker[]) => { result: T; save?: ProjectWorker[] },
  ): Promise<T>;
}
