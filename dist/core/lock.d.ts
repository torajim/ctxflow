/**
 * Acquire an exclusive lock using mkdir (atomic on all platforms).
 * Returns a release function.
 */
export declare function acquireLock(name: string): () => void;
/**
 * Execute a function while holding a lock.
 */
export declare function withLock<T>(name: string, fn: () => T): T;
/**
 * Async variant: the lock is held until the returned promise settles. Not reentrant,
 * so a locked function must not call another function that takes the same lock.
 */
export declare function withLockAsync<T>(name: string, fn: () => Promise<T>): Promise<T>;
