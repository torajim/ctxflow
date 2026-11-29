export declare class GitError extends Error {
    readonly exitCode: number | null;
    readonly stderr: string;
    constructor(message: string, exitCode: number | null, stderr: string);
}
/**
 * Minimal async wrapper around the git CLI.
 *
 * Arguments are passed as an argv array (no shell), and the caller's environment is
 * kept as is, so the user's own git setup (SSH command, credential helpers, proxy and
 * CA settings) keeps working for the sync remote exactly as it does for `git push`.
 */
export declare class Git {
    private readonly cwd;
    private readonly extraEnv;
    /** `-c key=value` pairs applied to every command run through this instance. */
    private readonly config;
    constructor(cwd: string, extraEnv?: Record<string, string>, 
    /** `-c key=value` pairs applied to every command run through this instance. */
    config?: Record<string, string>);
    raw(args: string[]): Promise<string>;
    /** Run git and report only whether it exited 0. */
    succeeds(args: string[]): Promise<boolean>;
    remoteNames(): Promise<string[]>;
    /** True when the index differs from HEAD (or there is no HEAD yet and something is staged). */
    hasStagedChanges(): Promise<boolean>;
}
