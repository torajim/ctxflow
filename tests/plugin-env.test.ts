import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { findOtherCtxflows, preparePluginEnv, staleCliMessage } from "../src/plugin-env.js";

const repoRoot = path.resolve(__dirname, "..");
const bundle = path.join(repoRoot, "plugin", "lib", "ctxflow.mjs");

let tmpDir: string;
let pluginRoot: string;
let staleDir: string;

function executable(file: string, body = "#!/bin/sh\necho old\n"): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, body);
  fs.chmodSync(file, 0o755);
}

function cleanEnv(extra: Record<string, string>): NodeJS.ProcessEnv {
  const env = { ...process.env, ...extra };
  delete env.CLAUDE_PROJECT_DIR;
  delete env.CLAUDE_CODE_SESSION_ID;
  return env;
}

beforeEach(() => {
  tmpDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "ctxflow-plugin-env-")));
  pluginRoot = path.join(tmpDir, "plugin");
  fs.cpSync(path.join(repoRoot, "plugin"), pluginRoot, { recursive: true });
  staleDir = path.join(tmpDir, "old-global", "bin");
  executable(path.join(staleDir, "ctxflow"));
});

afterEach(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe("findOtherCtxflows", () => {
  it("finds an older ctxflow on PATH but not the plugin's own", () => {
    const pathEnv = [staleDir, "/usr/bin", path.join(pluginRoot, "bin")].join(path.delimiter);
    expect(findOtherCtxflows(pathEnv, path.join(pluginRoot, "bin"))).toEqual([path.join(staleDir, "ctxflow")]);
  });

  it("ignores a symlink to the plugin's launcher and non-executable files", () => {
    const linkDir = path.join(tmpDir, "links");
    fs.mkdirSync(linkDir);
    fs.symlinkSync(path.join(pluginRoot, "bin", "ctxflow"), path.join(linkDir, "ctxflow"));
    const plainDir = path.join(tmpDir, "plain");
    fs.mkdirSync(plainDir);
    fs.writeFileSync(path.join(plainDir, "ctxflow"), "not a program");
    const pathEnv = [linkDir, plainDir].join(path.delimiter);
    expect(findOtherCtxflows(pathEnv, path.join(pluginRoot, "bin"))).toEqual([]);
  });

  it("tells the user how to remove it", () => {
    const msg = staleCliMessage([path.join(staleDir, "ctxflow")]);
    expect(msg).toContain("npm uninstall -g ctxflow");
    expect(msg).toContain(path.join(staleDir, "ctxflow"));
    expect(staleCliMessage([])).toBe("");
  });
});

describe("preparePluginEnv", () => {
  it("puts the plugin's bin first on the Bash tool's PATH", () => {
    const envFile = path.join(tmpDir, "env.sh");
    const result = preparePluginEnv({
      CLAUDE_PLUGIN_ROOT: pluginRoot,
      CLAUDE_ENV_FILE: envFile,
      PATH: [staleDir, process.env.PATH].join(path.delimiter),
    });
    expect(result).toEqual({ shadowing: [path.join(staleDir, "ctxflow")], exposed: true });
    // What Claude Code does with the env file before each Bash command.
    const out = execFileSync("sh", ["-c", `. "${envFile}"; command -v ctxflow`], {
      env: { ...process.env, PATH: [staleDir, process.env.PATH].join(path.delimiter) },
      encoding: "utf-8",
    });
    expect(out.trim()).toBe(path.join(pluginRoot, "bin", "ctxflow"));
  });

  it("does nothing outside a plugin", () => {
    expect(preparePluginEnv({ PATH: staleDir })).toBeNull();
  });
});

describe("on-session-start with an older ctxflow on PATH", () => {
  it("warns the user and fixes PATH, even outside a team repository", () => {
    const envFile = path.join(tmpDir, "env.sh");
    const project = path.join(tmpDir, "project");
    fs.mkdirSync(project);
    const out = execFileSync(process.execPath, [path.join(pluginRoot, "lib", "ctxflow.mjs"), "on-session-start"], {
      cwd: project,
      env: cleanEnv({
        CLAUDE_PLUGIN_ROOT: pluginRoot,
        CLAUDE_ENV_FILE: envFile,
        PATH: [staleDir, process.env.PATH].join(path.delimiter),
      }),
      input: JSON.stringify({ hook_event_name: "SessionStart", session_id: "claude-x" }),
      encoding: "utf-8",
    });
    const parsed = JSON.parse(out);
    expect(parsed.systemMessage).toContain(path.join(staleDir, "ctxflow"));
    expect(parsed.hookSpecificOutput).toBeUndefined();
    expect(fs.readFileSync(envFile, "utf-8")).toContain(path.join(pluginRoot, "bin"));
  });

  it("tells Claude to use the full path when PATH can't be fixed", () => {
    const out = execFileSync(process.execPath, [path.join(pluginRoot, "lib", "ctxflow.mjs"), "on-session-start"], {
      cwd: tmpDir,
      env: cleanEnv({ CLAUDE_PLUGIN_ROOT: pluginRoot, PATH: [staleDir, process.env.PATH].join(path.delimiter) }),
      input: JSON.stringify({ hook_event_name: "SessionStart", session_id: "claude-x" }),
      encoding: "utf-8",
    });
    const ctx: string = JSON.parse(out).hookSpecificOutput.additionalContext;
    expect(ctx).toContain(path.join(pluginRoot, "bin", "ctxflow"));
  });

  it("stays silent when there is no other ctxflow", () => {
    const out = execFileSync(process.execPath, [path.join(pluginRoot, "lib", "ctxflow.mjs"), "on-session-start"], {
      cwd: tmpDir,
      env: cleanEnv({ CLAUDE_PLUGIN_ROOT: pluginRoot, CLAUDE_ENV_FILE: path.join(tmpDir, "env.sh"), PATH: process.env.PATH ?? "" }),
      input: JSON.stringify({ hook_event_name: "SessionStart", session_id: "claude-x" }),
      encoding: "utf-8",
    });
    expect(out).toBe("");
  });
});

describe("ctxflow init", () => {
  it("refuses a folder that is not a git repository, and says how to fix it", () => {
    const folder = path.join(tmpDir, "not-a-repo");
    fs.mkdirSync(folder);
    const res = spawnSync(process.execPath, [bundle, "init"], {
      cwd: folder,
      env: cleanEnv({ GIT_CEILING_DIRECTORIES: tmpDir }),
      encoding: "utf-8",
    });
    expect(res.status).toBe(1);
    expect(res.stderr).toContain("Not a git repository");
    expect(res.stderr).toContain("git init");
    expect(fs.existsSync(path.join(folder, ".claude"))).toBe(false);
    expect(fs.existsSync(path.join(folder, "ctxflow.config.json"))).toBe(false);
  });

  it("warns about a missing remote but still writes the team files", () => {
    const repo = path.join(tmpDir, "repo");
    fs.mkdirSync(repo);
    execFileSync("git", ["init", "-q"], { cwd: repo });
    execFileSync("git", ["config", "user.name", "stefano"], { cwd: repo });
    const out = execFileSync(process.execPath, [bundle, "init"], { cwd: repo, env: cleanEnv({}), encoding: "utf-8" });
    expect(out).toContain("no git remote yet");
    expect(out).not.toContain("user.name is not set");
    expect(fs.existsSync(path.join(repo, "ctxflow.config.json"))).toBe(true);
  });
});
