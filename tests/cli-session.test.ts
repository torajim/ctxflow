/**
 * Runs `ctxflow start` and `ctxflow join` the way Claude does from its Bash tool: a
 * separate process, in whatever directory the shell is in, with CLAUDE_CODE_SESSION_ID set.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const repoRoot = path.resolve(__dirname, "..");
const buildDir = path.join(repoRoot, "node_modules", ".cache", "ctxflow-cli-session-test");
const entry = path.join(buildDir, "index.js");

let tmpDir: string;
let clone: string;

function git(args: string[], cwd: string): string {
  return execFileSync("git", args, { cwd, encoding: "utf-8", stdio: ["ignore", "pipe", "pipe"] });
}

function cleanEnv(): NodeJS.ProcessEnv {
  const env = { ...process.env };
  delete env.CLAUDE_PROJECT_DIR;
  delete env.CLAUDE_CODE_SESSION_ID;
  return env;
}

function cli(args: string[], cwd: string, claudeId: string): string {
  return execFileSync(process.execPath, [entry, ...args], {
    timeout: 60_000,
    cwd,
    env: { ...cleanEnv(), CLAUDE_CODE_SESSION_ID: claudeId },
    encoding: "utf-8",
  });
}

function hook(args: string[], claudeId: string): string {
  return execFileSync(process.execPath, [entry, ...args], {
    timeout: 30_000,
    cwd: clone,
    input: JSON.stringify({ session_id: claudeId, hook_event_name: "UserPromptSubmit" }),
    env: { ...cleanEnv(), CLAUDE_PROJECT_DIR: clone },
    encoding: "utf-8",
  });
}

function stopDaemon(): void {
  try {
    const pid = parseInt(fs.readFileSync(path.join(clone, ".ctxflow", "daemon.pid"), "utf-8"), 10);
    if (!isNaN(pid)) process.kill(pid, "SIGTERM");
  } catch {
    // Not running
  }
}

beforeAll(() => {
  fs.rmSync(buildDir, { recursive: true, force: true });
  execFileSync(
    path.join(repoRoot, "node_modules", ".bin", "tsc"),
    ["-p", repoRoot, "--outDir", buildDir, "--declaration", "false", "--sourceMap", "false"],
    { stdio: "pipe" },
  );
  tmpDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "ctxflow-cli-session-")));
  const remote = path.join(tmpDir, "remote.git");
  git(["init", "-q", "--bare", remote], tmpDir);
  clone = path.join(tmpDir, "clone");
  git(["init", "-q", clone], tmpDir);
  git(["config", "user.name", "stefano"], clone);
  git(["config", "user.email", "stefano@example.com"], clone);
  git(["remote", "add", "origin", remote], clone);
  fs.mkdirSync(path.join(clone, "src", "api"), { recursive: true });
  fs.writeFileSync(path.join(clone, "src", "api", "app.js"), "x\n");
  git(["add", "."], clone);
  git(["commit", "-q", "-m", "init"], clone);
});

afterAll(() => {
  stopDaemon();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe("start and join from Claude's Bash tool", () => {
  let taskId: string;
  let sessionId: string;

  it("keeps ctxflow state at the repository root when started from a subdirectory", () => {
    const out = cli(["start", "Add auth"], path.join(clone, "src", "api"), "claude-first");
    taskId = /Task ID: (\S+)/.exec(out)![1];
    sessionId = /Session: (\S+)/.exec(out)![1];
    expect(fs.existsSync(path.join(clone, ".ctxflow", "tasks", `${taskId}.json`))).toBe(true);
    expect(fs.existsSync(path.join(clone, "src", "api", ".ctxflow"))).toBe(false);
    expect(fs.existsSync(path.join(clone, "src", "api", ".gitignore"))).toBe(false);
    // The hooks, which start from the project directory, find the session
    expect(hook(["context", "--format", "hook"], "claude-first")).toBe("");
    expect(cli(["status"], clone, "claude-first")).toContain(sessionId);
  });

  it("attaches a new Claude session (after /clear) to the clone's running session on join", () => {
    // Before joining, the new Claude session is not bound: it would see itself as a teammate
    expect(hook(["context", "--format", "hook"], "claude-after-clear")).toContain("- stefano:");

    // The daemon died meanwhile; rejoining brings it back
    stopDaemon();
    const pidFile = path.join(clone, ".ctxflow", "daemon.pid");
    for (let i = 0; i < 50 && fs.existsSync(pidFile); i++) execFileSync("sleep", ["0.1"]);

    const out = cli(["join", taskId], path.join(clone, "src"), "claude-after-clear");
    expect(fs.existsSync(pidFile)).toBe(true);
    expect(out).toContain(`Continuing this clone's session ${sessionId}`);
    expect(fs.readFileSync(path.join(clone, ".ctxflow", "bindings", "claude-after-clear"), "utf-8").trim()).toBe(sessionId);
    expect(hook(["context", "--format", "hook"], "claude-after-clear")).toBe("");
  });

  it("points a second start at join instead of a dead end", () => {
    const out = cli(["start", "Something else"], clone, "claude-third");
    expect(out).toContain(`ctxflow join ${taskId}`);
  });
});
