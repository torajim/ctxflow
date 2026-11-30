import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { setProjectRoot } from "../src/core/paths.js";
import { installHooks } from "../src/hooks.js";
import { findTeamRoot, initTeam, pluginProvidesHooks } from "../src/team.js";

let tmpDir: string;
let configDir: string;
const savedConfigDir = process.env.CLAUDE_CONFIG_DIR;

const readJson = (p: string) => JSON.parse(fs.readFileSync(p, "utf-8"));
const writeJson = (p: string, v: unknown) => {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(v));
};

beforeEach(() => {
  tmpDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "ctxflow-team-test-")));
  configDir = path.join(tmpDir, "claude-config");
  process.env.CLAUDE_CONFIG_DIR = configDir;
  setProjectRoot(tmpDir);
});

afterEach(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
  if (savedConfigDir === undefined) delete process.env.CLAUDE_CONFIG_DIR;
  else process.env.CLAUDE_CONFIG_DIR = savedConfigDir;
});

describe("initTeam", () => {
  it("enables the plugin and its marketplace in the committed settings", () => {
    const result = initTeam(tmpDir);
    const settings = readJson(path.join(tmpDir, ".claude", "settings.json"));
    expect(settings.extraKnownMarketplaces.ctxflow).toEqual({
      source: { source: "github", repo: "torajim/ctxflow" },
    });
    expect(settings.enabledPlugins["ctxflow@ctxflow"]).toBe(true);
    expect(settings.permissions.allow).toEqual(["Bash(ctxflow:*)"]);
    expect(result.createdMarker).toBe(true);
    expect(fs.existsSync(path.join(tmpDir, "ctxflow.config.json"))).toBe(true);
  });

  it("keeps existing settings and an existing config file", () => {
    writeJson(path.join(tmpDir, ".claude", "settings.json"), {
      permissions: { allow: ["Bash(npm test)"] },
      enabledPlugins: { "other@market": true },
    });
    writeJson(path.join(tmpDir, "ctxflow.config.json"), { heartbeatIntervalMs: 30000 });

    const result = initTeam(tmpDir, "acme/ctxflow-fork");

    const settings = readJson(path.join(tmpDir, ".claude", "settings.json"));
    expect(settings.permissions.allow).toEqual(["Bash(npm test)", "Bash(ctxflow:*)"]);
    expect(settings.enabledPlugins).toEqual({ "other@market": true, "ctxflow@ctxflow": true });
    expect(settings.extraKnownMarketplaces.ctxflow.source.repo).toBe("acme/ctxflow-fork");
    expect(result.createdMarker).toBe(false);
    expect(readJson(path.join(tmpDir, "ctxflow.config.json"))).toEqual({ heartbeatIntervalMs: 30000 });
  });

  it("refuses to overwrite settings it cannot parse", () => {
    fs.mkdirSync(path.join(tmpDir, ".claude"));
    fs.writeFileSync(path.join(tmpDir, ".claude", "settings.json"), "{ not json");
    expect(() => initTeam(tmpDir)).toThrow(/not valid JSON/);
    expect(fs.readFileSync(path.join(tmpDir, ".claude", "settings.json"), "utf-8")).toBe("{ not json");
  });
});

describe("findTeamRoot", () => {
  it("finds the marker from a subdirectory", () => {
    fs.writeFileSync(path.join(tmpDir, "ctxflow.config.json"), "{}");
    fs.mkdirSync(path.join(tmpDir, "src", "deep"), { recursive: true });
    expect(findTeamRoot(path.join(tmpDir, "src", "deep"))).toBe(tmpDir);
  });

  it("does not look above the git root", () => {
    fs.writeFileSync(path.join(tmpDir, "ctxflow.config.json"), "{}");
    const repo = path.join(tmpDir, "repo");
    fs.mkdirSync(path.join(repo, ".git"), { recursive: true });
    expect(findTeamRoot(repo)).toBeNull();
  });
});

describe("plugin and local hooks", () => {
  const local = () => path.join(tmpDir, ".claude", "settings.local.json");

  it("detects the plugin enabled for the project or the user", () => {
    expect(pluginProvidesHooks(tmpDir)).toBe(false);
    writeJson(path.join(configDir, "settings.json"), { enabledPlugins: { "ctxflow@ctxflow": true } });
    expect(pluginProvidesHooks(tmpDir)).toBe(true);
    // A project can turn it off again
    writeJson(path.join(tmpDir, ".claude", "settings.local.json"), { enabledPlugins: { "ctxflow@ctxflow": false } });
    expect(pluginProvidesHooks(tmpDir)).toBe(false);
  });

  it("does not write local hooks when the plugin provides them, and removes old ones", () => {
    installHooks(); // as before the plugin was installed
    const before = readJson(local());
    before.hooks.PreToolUse.push({ matcher: "Bash", hooks: [{ type: "command", command: "my-linter", timeout: 5 }] });
    before.permissions = { allow: ["Bash(ls)"] };
    writeJson(local(), before);

    initTeam(tmpDir);
    installHooks();

    const after = readJson(local());
    expect(after.permissions).toEqual({ allow: ["Bash(ls)"] });
    expect(after.hooks).toEqual({
      PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "my-linter", timeout: 5 }] }],
    });
  });
});

describe("plugin bundle", () => {
  const repoRoot = path.resolve(__dirname, "..");

  it("has hooks that point at the bundled CLI", () => {
    const hooks = readJson(path.join(repoRoot, "plugin", "hooks", "hooks.json")).hooks;
    for (const event of ["SessionStart", "UserPromptSubmit", "PreToolUse", "PostToolUse", "Stop"]) {
      const cmd: string = hooks[event][0].hooks[0].command;
      expect(cmd.startsWith('node "${CLAUDE_PLUGIN_ROOT}/lib/ctxflow.mjs" ')).toBe(true);
    }
  });

  it("is up to date with src/ (run `npm run build` after changing src)", () => {
    const out = path.join(tmpDir, "ctxflow.mjs");
    execFileSync("node", [path.join(repoRoot, "scripts", "build-plugin.mjs")], {
      env: { ...process.env, CTXFLOW_PLUGIN_OUT: out },
      stdio: "pipe",
    });
    const committed = fs.readFileSync(path.join(repoRoot, "plugin", "lib", "ctxflow.mjs"), "utf-8");
    expect(fs.readFileSync(out, "utf-8") === committed).toBe(true);
  });

  it("runs from a directory without node_modules", () => {
    const copy = path.join(tmpDir, "plugin");
    fs.cpSync(path.join(repoRoot, "plugin"), copy, { recursive: true });
    const out = execFileSync(path.join(copy, "bin", "ctxflow"), ["--version"], { cwd: tmpDir, encoding: "utf-8" });
    const pkg = readJson(path.join(repoRoot, "package.json"));
    expect(out.trim()).toBe(pkg.version);
  });

  it("tells Claude to join in a team repo it hasn't joined yet", () => {
    fs.writeFileSync(path.join(tmpDir, "ctxflow.config.json"), "{}");
    const env = { ...process.env, CLAUDE_PROJECT_DIR: tmpDir };
    delete env.CTXFLOW_SESSION;
    delete env.CLAUDE_CODE_SESSION_ID;
    const out = execFileSync("node", [path.join(repoRoot, "plugin", "lib", "ctxflow.mjs"), "on-session-start"], {
      cwd: tmpDir,
      env,
      input: JSON.stringify({ hook_event_name: "SessionStart", session_id: "claude-1" }),
      encoding: "utf-8",
    });
    const ctx: string = JSON.parse(out).hookSpecificOutput.additionalContext;
    expect(ctx).toContain("has not joined yet");
    expect(ctx).toContain("ctxflow start");
    expect(fs.existsSync(path.join(tmpDir, ".ctxflow"))).toBe(false);
  });
});
