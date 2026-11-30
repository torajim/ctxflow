/**
 * Make sure Claude Code runs ctxflow's hooks in this project. When the ctxflow plugin is
 * enabled it already provides them, so local copies (from an earlier npm install) are
 * removed instead; otherwise every hook would run twice.
 */
export declare function installHooks(): void;
/** Remove the hooks ctxflow wrote into .claude/settings.local.json, leaving others intact. */
export declare function removeLocalHooks(): boolean;
export declare function ensureGitignore(): void;
