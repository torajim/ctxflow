import fs from "node:fs";
import path from "node:path";
import { getProjectRoot } from "./core/paths.js";

interface HookEntry {
  type: string;
  command: string;
  timeout: number;
}

interface HookMatcher {
  matcher: string;
  hooks: HookEntry[];
}

interface HooksConfig {
  hooks?: {
    PreToolUse?: HookMatcher[];
    PostToolUse?: HookMatcher[];
    Stop?: HookMatcher[];
    SessionStart?: HookMatcher[];
    UserPromptSubmit?: HookMatcher[];
    [key: string]: HookMatcher[] | undefined;
  };
  [key: string]: unknown;
}

/**
 * Hook commands that pre-plugin versions of ctxflow wrote into .claude/settings.local.json.
 * The plugin brings its own hooks, so these are only ever removed (otherwise every hook
 * would run twice, or fail once the old global `ctxflow` command is gone).
 */
const CTXFLOW_COMMANDS = new Set([
  "ctxflow on-session-start",
  "ctxflow context --format hook",
  "ctxflow on-edit",
  "ctxflow on-session-end",
]);

/** Remove the hooks ctxflow wrote into .claude/settings.local.json, leaving others intact. */
export function removeLocalHooks(): boolean {
  const settingsFile = path.join(getProjectRoot(), ".claude", "settings.local.json");
  let config: HooksConfig;
  try {
    config = JSON.parse(fs.readFileSync(settingsFile, "utf-8")) as HooksConfig;
  } catch {
    return false;
  }
  if (!config.hooks) return false;
  let changed = false;
  for (const [event, matchers] of Object.entries(config.hooks)) {
    if (!Array.isArray(matchers)) continue;
    const kept: HookMatcher[] = [];
    for (const m of matchers) {
      const hooks = (m.hooks ?? []).filter((h) => !CTXFLOW_COMMANDS.has(h.command));
      if (hooks.length !== (m.hooks ?? []).length) changed = true;
      if (hooks.length > 0) kept.push({ ...m, hooks });
    }
    if (kept.length > 0) config.hooks[event] = kept;
    else delete config.hooks[event];
  }
  if (!changed) return false;
  if (Object.keys(config.hooks).length === 0) delete config.hooks;
  const tmpFile = settingsFile + ".tmp." + process.pid;
  fs.writeFileSync(tmpFile, JSON.stringify(config, null, 2) + "\n");
  fs.renameSync(tmpFile, settingsFile);
  return true;
}

export function ensureGitignore(): void {
  const gitignorePath = path.join(getProjectRoot(), ".gitignore");
  const entry = ".ctxflow/";

  if (fs.existsSync(gitignorePath)) {
    const content = fs.readFileSync(gitignorePath, "utf-8");
    if (content.includes(entry)) return;
    fs.appendFileSync(gitignorePath, `\n${entry}\n`);
  } else {
    fs.writeFileSync(gitignorePath, `${entry}\n`);
  }
}
