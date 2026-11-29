/** Outcome of the daemon's most recent sync, kept locally so `ctxflow status` can show it. */
export interface SyncStatus {
    last_attempt: string;
    last_success: string | null;
    last_error: string | null;
}
export declare function readSyncStatus(): SyncStatus | null;
/** Record a sync attempt. An error is kept until the next successful sync clears it. */
export declare function recordSyncResult(error: string | null, now?: Date): void;
