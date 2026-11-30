import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * Team setup and Claude Code plugin integration.
 *
 * A team opts a repository in by committing `ctxflow.config.json` (the marker) and a
 * `.claude/settings.json` that points Claude Code at the ctxflow plugin. Teammates then
 * only clone, trust the folder and install the plugin once; Claude joins for them.
 */

export const PLUGIN_NAME = "ctxflow";
export const MARKETPLACE_NAME = "ctxflow";
export const DEFAULT_MARKETPLACE_REPO = "torajim/ctxflow";
export const TEAM_MARKER = "ctxflow.config.json";
export const CTXFLOW_PERMISSION = "Bash(ctxflow:*)";

/** Set at bundle time for the copy of the CLI that ships inside the plugin. */
export function isPluginBuild(): boolean {
  return process.env.CTXFLOW_BUNDLE === "plugin";
}

/**
 * Walk up from startDir to the nearest directory holding the team marker, stopping at
 * the git root so a stray marker above the repository never opts it in.
 */
export function findTeamRoot(startDir: string): string | null {
  let dir = path.resolve(startDir);
  for (;;) {
    if (exists(path.join(dir, TEAM_MARKER))) return dir;
    if (exists(path.join(dir, ".git"))) return null;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

/**
 * Whether Claude Code loads ctxflow's hooks from the plugin in this project, in which
 * case ctxflow must not also write them into .claude/settings.local.json (every hook
 * would then run twice and inject the team context twice).
 */
export function pluginProvidesHooks(projectRoot: string): boolean {
  if (isPluginBuild()) return true;
  const configDir = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude");
  const files = [
    path.join(configDir, "settings.json"),
    path.join(projectRoot, ".claude", "settings.json"),
    path.join(projectRoot, ".claude", "settings.local.json"),
  ];
  // Later files override earlier ones, like Claude Code's own settings precedence.
  let enabled = false;
  for (const file of files) {
    const plugins = readJson(file)?.enabledPlugins;
    if (!plugins || typeof plugins !== "object") continue;
    for (const [id, on] of Object.entries(plugins as Record<string, unknown>)) {
      if (id.split("@")[0] === PLUGIN_NAME && typeof on === "boolean") enabled = on;
    }
  }
  return enabled;
}

export interface InitResult {
  settingsFile: string;
  markerFile: string;
  createdMarker: boolean;
}

/**
 * Write the files a team commits so every clone picks ctxflow up: the plugin's
 * marketplace and enablement in .claude/settings.json, the ctxflow.config.json marker,
 * and a .gitignore entry for local state. Existing settings are merged, not replaced.
 */
export function initTeam(projectRoot: string, marketplaceRepo = DEFAULT_MARKETPLACE_REPO): InitResult {
  const settingsDir = path.join(projectRoot, ".claude");
  const settingsFile = path.join(settingsDir, "settings.json");
  fs.mkdirSync(settingsDir, { recursive: true });

  let settings: Record<string, unknown> = {};
  if (exists(settingsFile)) {
    const parsed = readJson(settingsFile);
    if (!parsed) {
      throw new Error(`${settingsFile} is not valid JSON; fix it and run init again.`);
    }
    settings = parsed;
  }

  const marketplaces = asObject(settings.extraKnownMarketplaces);
  marketplaces[MARKETPLACE_NAME] = {
    source: { source: "github", repo: marketplaceRepo },
  };
  settings.extraKnownMarketplaces = marketplaces;

  const plugins = asObject(settings.enabledPlugins);
  plugins[`${PLUGIN_NAME}@${MARKETPLACE_NAME}`] = true;
  settings.enabledPlugins = plugins;

  // Claude runs ctxflow itself (to join, list or stop); don't make every teammate approve it.
  const permissions = asObject(settings.permissions);
  const allow = Array.isArray(permissions.allow) ? [...(permissions.allow as unknown[])] : [];
  if (!allow.includes(CTXFLOW_PERMISSION)) allow.push(CTXFLOW_PERMISSION);
  permissions.allow = allow;
  settings.permissions = permissions;

  writeJsonAtomic(settingsFile, settings);

  const markerFile = path.join(projectRoot, TEAM_MARKER);
  const createdMarker = !exists(markerFile);
  if (createdMarker) writeJsonAtomic(markerFile, {});

  return { settingsFile, markerFile, createdMarker };
}

/** SessionStart context for a Claude session in a team repository that has not joined yet. */
export function joinNudge(): string {
  return [
    "[ctxflow] This repository uses ctxflow: teammates' Claude sessions share what they are working on, and yours should too.",
    "This session has not joined yet. Before you change any files for the user's first request:",
    "1. Run `ctxflow list` to see the team's active tasks.",
    "2. If the request continues one of those tasks, run `ctxflow join <task-id>`. Otherwise run `ctxflow start \"<one-line summary of the request>\"`.",
    "Do this yourself without asking the user, and mention it in one short line. Skip it for questions that change nothing.",
  ].join("\n");
}

function exists(p: string): boolean {
  try {
    fs.statSync(p);
    return true;
  } catch {
    return false;
  }
}

function readJson(file: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(fs.readFileSync(file, "utf-8"));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function asObject(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v) ? { ...(v as Record<string, unknown>) } : {};
}

function writeJsonAtomic(file: string, data: unknown): void {
  const tmp = `${file}.tmp.${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + "\n");
  fs.renameSync(tmp, file);
}
