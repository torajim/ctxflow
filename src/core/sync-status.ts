import fs from "node:fs";
import path from "node:path";
import { ctxflowDir, safeWriteFile } from "./paths.js";

/** Outcome of the daemon's most recent sync, kept locally so `ctxflow status` can show it. */
export interface SyncStatus {
  last_attempt: string;
  last_success: string | null;
  last_error: string | null;
}

function syncStatusFile(): string {
  return path.join(ctxflowDir(), "sync-status.json");
}

export function readSyncStatus(): SyncStatus | null {
  try {
    const raw = JSON.parse(fs.readFileSync(syncStatusFile(), "utf-8"));
    if (!raw || typeof raw.last_attempt !== "string") return null;
    return {
      last_attempt: raw.last_attempt,
      last_success: typeof raw.last_success === "string" ? raw.last_success : null,
      last_error: typeof raw.last_error === "string" ? raw.last_error : null,
    };
  } catch {
    return null;
  }
}

/** Record a sync attempt. An error is kept until the next successful sync clears it. */
export function recordSyncResult(error: string | null, now: Date = new Date()): void {
  const previous = readSyncStatus();
  const at = now.toISOString();
  const status: SyncStatus = {
    last_attempt: at,
    last_success: error ? (previous?.last_success ?? null) : at,
    last_error: error ? error.slice(0, 500) : null,
  };
  try {
    safeWriteFile(syncStatusFile(), ctxflowDir(), JSON.stringify(status, null, 2));
  } catch {
    // Status reporting must never break syncing
  }
}
