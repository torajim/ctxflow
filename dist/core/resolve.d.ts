/**
 * Merge conflicts on lines both sides had to change.
 *
 * When Jimin applies Stefano's uncommitted code and then extends one of Stefano's lines
 * (say, adds an option to a signature Stefano just changed), git still conflicts at
 * merge time: it compares both branches with the old common ancestor, where the line was
 * different on both sides. But ctxflow knows Jimin's line was written on top of
 * Stefano's version. Using that version as the merge base, the same merge is clean:
 * relative to it, Stefano changed nothing more on that line and Jimin made one edit.
 *
 * So `ctxflow apply` records exactly what it applied, on the shared ctxflow branch, and
 * `ctxflow resolve` re-merges conflicted files against those recorded versions.
 */
export interface AppliedEntry {
    file: string;
    /** Teammate the code came from. */
    from: string;
    from_session: string;
    /** Blob IDs before and after their change (from the patch's index line). */
    pre: string | null;
    post: string | null;
    /** The patch section that was applied, to rebuild `post` where that blob is missing. */
    section: string;
    applied_at: string;
}
export interface AppliedRecord {
    entries: AppliedEntry[];
}
export declare function appliedDir(): string;
export declare function appliedFile(sessionId: string): string;
/** Pre- and post-image blob IDs from a section's `index <pre>..<post>` line. */
export declare function sectionBlobs(section: string): {
    pre: string | null;
    post: string | null;
};
export declare function readApplied(sessionId: string): AppliedRecord;
/** Remember which teammate versions this worker applied (latest per file and teammate). */
export declare function recordApplied(sessionId: string, from: {
    name: string;
    session_id: string;
}, patch: string, files: string[]): void;
/**
 * Every applied record available here: the local .ctxflow state if this checkout runs
 * ctxflow, plus the shared ctxflow branch on the remote (so the person merging needs
 * nothing but this command).
 */
export declare function loadAllApplied(): AppliedEntry[];
export interface ResolveResult {
    resolved: {
        file: string;
        from: string;
    }[];
    unresolved: string[];
}
/**
 * Re-merge each conflicted file against the teammate versions recorded by `ctxflow apply`.
 * A file is resolved only when one of those merges is entirely clean; anything else is
 * left exactly as git left it.
 */
export declare function resolveConflicts(): ResolveResult;
