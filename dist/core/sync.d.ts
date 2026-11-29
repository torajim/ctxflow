export declare function isGitRepo(): Promise<boolean>;
export declare function initGitWithRemote(remoteUrl: string): Promise<void>;
export declare function hasGitRemote(): Promise<boolean>;
export declare function getRemoteUrl(): Promise<string | null>;
export declare function ensureCtxflowBranch(): Promise<void>;
export declare function syncPush(sessionIds: string[]): Promise<void>;
/**
 * Record the removal of shared files (e.g. by `ctxflow cleanup`) on the ctxflow branch.
 * Deleting them only from the working tree is not enough: they are never staged as
 * deletions, so teammates and fresh clones would keep receiving them.
 */
export declare function syncRemoveShared(relPaths: string[], sessionIds: string[]): Promise<void>;
export declare function syncPull(sessionIds?: string[]): Promise<void>;
/** Commit local state, integrate teammates' changes, and push. */
export declare function fullSync(sessionIds: string[]): Promise<void>;
