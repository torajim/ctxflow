import { execFile } from "node:child_process";
export class GitError extends Error {
    exitCode;
    stderr;
    constructor(message, exitCode, stderr) {
        super(message);
        this.exitCode = exitCode;
        this.stderr = stderr;
        this.name = "GitError";
    }
}
/**
 * Minimal async wrapper around the git CLI.
 *
 * Arguments are passed as an argv array (no shell), and the caller's environment is
 * kept as is, so the user's own git setup (SSH command, credential helpers, proxy and
 * CA settings) keeps working for the sync remote exactly as it does for `git push`.
 */
export class Git {
    cwd;
    extraEnv;
    config;
    constructor(cwd, extraEnv = {}, 
    /** `-c key=value` pairs applied to every command run through this instance. */
    config = {}) {
        this.cwd = cwd;
        this.extraEnv = extraEnv;
        this.config = config;
    }
    raw(args) {
        const configArgs = Object.entries(this.config).flatMap(([k, v]) => ["-c", `${k}=${v}`]);
        return new Promise((resolve, reject) => {
            execFile("git", [...configArgs, ...args], {
                cwd: this.cwd,
                env: { ...process.env, ...this.extraEnv },
                encoding: "utf-8",
                maxBuffer: 16 * 1024 * 1024,
                windowsHide: true,
            }, (err, stdout, stderr) => {
                if (err) {
                    const code = typeof err.code === "number" ? err.code : null;
                    const detail = (stderr || err.message).trim();
                    reject(new GitError(`git ${args[0]} failed: ${detail}`, code, stderr));
                    return;
                }
                resolve(stdout);
            });
        });
    }
    /** Run git and report only whether it exited 0. */
    async succeeds(args) {
        try {
            await this.raw(args);
            return true;
        }
        catch {
            return false;
        }
    }
    async remoteNames() {
        return (await this.raw(["remote"])).split("\n").map((r) => r.trim()).filter(Boolean);
    }
    /** True when the index differs from HEAD (or there is no HEAD yet and something is staged). */
    async hasStagedChanges() {
        const out = await this.raw(["status", "--porcelain"]);
        // Porcelain v1: first column is the index status; ' ' and '?' mean nothing staged.
        return out.split("\n").some((line) => line.length > 1 && line[0] !== " " && line[0] !== "?");
    }
}
//# sourceMappingURL=git.js.map