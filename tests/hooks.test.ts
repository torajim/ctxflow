import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { setProjectRoot } from "../src/core/paths.js";
import { removeLocalHooks, ensureGitignore } from "../src/hooks.js";

let tmpDir: string;

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ctxflow-hooks-test-"));
  setProjectRoot(tmpDir);
});

afterEach(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe("removeLocalHooks", () => {
  const local = () => path.join(tmpDir, ".claude", "settings.local.json");
  const write = (v: unknown) => {
    fs.mkdirSync(path.dirname(local()), { recursive: true });
    fs.writeFileSync(local(), JSON.stringify(v));
  };
  const hook = (command: string) => ({ type: "command", command, timeout: 10 });

  it("removes hooks a pre-plugin install wrote, keeping everything else", () => {
    write({
      permissions: { allow: ["Bash(ls)"] },
      hooks: {
        SessionStart: [{ matcher: "", hooks: [hook("ctxflow on-session-start")] }],
        PreToolUse: [
          { matcher: "", hooks: [hook("ctxflow context --format hook")] },
          { matcher: "Bash", hooks: [hook("my-linter")] },
        ],
        PostToolUse: [{ matcher: "Edit|Write|NotebookEdit", hooks: [hook("ctxflow on-edit"), hook("prettier")] }],
        Stop: [{ matcher: "", hooks: [hook("ctxflow on-session-end")] }],
      },
    });

    expect(removeLocalHooks()).toBe(true);

    expect(JSON.parse(fs.readFileSync(local(), "utf-8"))).toEqual({
      permissions: { allow: ["Bash(ls)"] },
      hooks: {
        PreToolUse: [{ matcher: "Bash", hooks: [hook("my-linter")] }],
        PostToolUse: [{ matcher: "Edit|Write|NotebookEdit", hooks: [hook("prettier")] }],
      },
    });
  });

  it("leaves a settings file without ctxflow hooks untouched", () => {
    write({ hooks: { PreToolUse: [{ matcher: "Bash", hooks: [hook("my-linter")] }] } });
    const before = fs.readFileSync(local(), "utf-8");
    expect(removeLocalHooks()).toBe(false);
    expect(fs.readFileSync(local(), "utf-8")).toBe(before);
  });

  it("does nothing when there is no settings file", () => {
    expect(removeLocalHooks()).toBe(false);
    expect(fs.existsSync(local())).toBe(false);
  });
});

describe("ensureGitignore", () => {
  it("creates .gitignore with .ctxflow/ if none exists", () => {
    ensureGitignore();

    const gitignorePath = path.join(tmpDir, ".gitignore");
    expect(fs.existsSync(gitignorePath)).toBe(true);
    expect(fs.readFileSync(gitignorePath, "utf-8")).toContain(".ctxflow/");
  });

  it("appends .ctxflow/ to existing .gitignore", () => {
    const gitignorePath = path.join(tmpDir, ".gitignore");
    fs.writeFileSync(gitignorePath, "node_modules/\ndist/\n");

    ensureGitignore();

    const content = fs.readFileSync(gitignorePath, "utf-8");
    expect(content).toContain("node_modules/");
    expect(content).toContain(".ctxflow/");
  });

  it("does not duplicate .ctxflow/ entry", () => {
    const gitignorePath = path.join(tmpDir, ".gitignore");
    fs.writeFileSync(gitignorePath, ".ctxflow/\n");

    ensureGitignore();

    const content = fs.readFileSync(gitignorePath, "utf-8");
    const matches = content.match(/\.ctxflow\//g);
    expect(matches).toHaveLength(1);
  });
});
