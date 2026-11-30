/**
 * Teammates' work in progress, as real code.
 *
 * Notes tell a teammate's assistant what someone intends; they cannot tell it the exact
 * lines that changed. Without those, it hedges against code it cannot see (a fallback
 * for a column that is about to be renamed) or edits the same lines in its own way, and
 * the merge conflicts even when both sides agreed on the design. So each worker's diff
 * against the shared base is published next to its notes, where teammates can read it
 * and, when they build on it, apply it: git merges identical changes cleanly.
 */
/** Patches above this size are not shared (only the per-file summary is). */
export declare const MAX_PATCH_BYTES: number;
export interface FileStat {
    path: string;
    added: number;
    removed: number;
}
export interface ChangesMeta {
    /** Commit the diff is taken against: where this branch left the shared default branch. */
    base: string;
    updated_at: string;
    files: FileStat[];
    /** The patch was too large to share; only `files` is available. */
    truncated: boolean;
}
export interface WorkerChanges {
    meta: ChangesMeta;
    patch: string;
}
export declare function changesDir(): string;
export declare function changesPatchFile(sessionId: string): string;
export declare function changesMetaFile(sessionId: string): string;
/**
 * The commit this worker's branch started from: its merge-base with the remote's default
 * branch. Teammates have that commit, so a diff against it applies on their side.
 * Without a remote default branch, HEAD (uncommitted changes only).
 */
export declare function resolveBase(): string | null;
/**
 * Diff of the working tree (tracked changes, commits since the base, and new files that
 * are not ignored) against the base. A throwaway index is used so the user's staging
 * area is left alone.
 */
export declare function computeChanges(): WorkerChanges | null;
/**
 * Refresh this worker's published changes. Files are only rewritten when the diff
 * changed, so an idle worker doesn't produce a sync commit every few seconds.
 */
export declare function publishChanges(sessionId: string): boolean;
export declare function readChanges(sessionId: string): WorkerChanges | null;
/** Split a git patch into per-file sections, keyed by path. */
export declare function splitPatch(patch: string): Map<string, string>;
/** Keep only the sections for the given paths (all of them when none are given). */
export declare function filterPatch(patch: string, paths: string[]): string;
/** Project-relative path with forward slashes, for a path given relative to the cwd. */
export declare function normalizeRepoPath(p: string): string;
/**
 * Where a teammate's change stands relative to this checkout:
 * "present" (the checkout already has it), "pending" (it applies cleanly), or
 * "diverged" (neither, e.g. this checkout changed the same lines differently).
 */
export type ChangeState = "present" | "pending" | "diverged";
export declare function changeState(patch: string): ChangeState;
/**
 * Above this many files, a mixed patch is not checked file by file. Hooks run before
 * every tool call, so their cost has to stay bounded however much a teammate changed.
 */
export declare const MAX_FILE_CHECKS = 20;
/**
 * Per-file states. The whole patch is checked first (two git calls), which settles the
 * common cases: nothing of it here yet, or all of it here. Only a partly applied or
 * conflicting patch is checked file by file, up to MAX_FILE_CHECKS files; the rest is
 * reported as not here.
 */
export declare function fileStates(patch: string): Map<string, ChangeState>;
export interface ApplyResult {
    applied: string[];
    alreadyPresent: string[];
    failed: string[];
}
/**
 * Bring a teammate's changes into this checkout, file by file. Files that already match
 * are skipped; files that don't apply are left alone and reported.
 */
export declare function applyPatch(patch: string): ApplyResult;
/** Publish "no changes" (used when sharing is turned off, so stale code isn't left behind). */
export declare function clearChanges(sessionId: string): void;
