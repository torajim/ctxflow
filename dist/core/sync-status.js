import fs from "node:fs";
import path from "node:path";
import { ctxflowDir, safeWriteFile } from "./paths.js";
function syncStatusFile() {
    return path.join(ctxflowDir(), "sync-status.json");
}
export function readSyncStatus() {
    try {
        const raw = JSON.parse(fs.readFileSync(syncStatusFile(), "utf-8"));
        if (!raw || typeof raw.last_attempt !== "string")
            return null;
        return {
            last_attempt: raw.last_attempt,
            last_success: typeof raw.last_success === "string" ? raw.last_success : null,
            last_error: typeof raw.last_error === "string" ? raw.last_error : null,
        };
    }
    catch {
        return null;
    }
}
/** Record a sync attempt. An error is kept until the next successful sync clears it. */
export function recordSyncResult(error, now = new Date()) {
    const previous = readSyncStatus();
    const at = now.toISOString();
    const status = {
        last_attempt: at,
        last_success: error ? (previous?.last_success ?? null) : at,
        last_error: error ? error.slice(0, 500) : null,
    };
    try {
        safeWriteFile(syncStatusFile(), ctxflowDir(), JSON.stringify(status, null, 2));
    }
    catch {
        // Status reporting must never break syncing
    }
}
//# sourceMappingURL=sync-status.js.map