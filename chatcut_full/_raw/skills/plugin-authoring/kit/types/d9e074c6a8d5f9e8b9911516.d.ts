export interface HostProcess {
    architecture: string;
    executableName?: string;
    exitedAt: string;
    platform: string;
    processId: number;
    startedAt: string;
}
export type CrashModuleIdentity = {
    kind: "macho-uuid";
    value: string;
} | {
    age: number;
    kind: "pdb";
    value: string;
};
export interface CrashFrame {
    imageOffset: string;
    moduleIdentity?: CrashModuleIdentity;
    moduleName: string;
}
export interface HostCrashReport {
    exception?: {
        access?: {
            address: string;
            operation: "read" | "write" | "execute" | "unknown";
        };
        address?: string;
        code?: string;
        message?: string;
        outOfMemory?: {
            allocationBytes: string;
            availableCommitBytes?: string;
            commitLimitBytes?: string;
        };
        signal?: string;
    };
    failure?: {
        code?: string;
        collector?: {
            exitCode?: number | null;
            processId?: number;
            signal?: string | null;
            stderrTail?: string;
            stderrTailTruncated?: boolean;
        };
        message: string;
        name: string;
        stage: string;
    };
    frames?: CrashFrame[];
    process: HostProcess;
    status: "captured" | "unavailable" | "failed";
}
