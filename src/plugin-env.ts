import fs from "node:fs";
import path from "node:path";

/**
 * Make sure Claude's Bash tool runs the plugin's own ctxflow.
 *
 * Claude Code appends a plugin's bin/ directory to the end of PATH, so an older
 * ctxflow installed globally (npm install -g, npm link, Homebrew's Node prefix) wins
 * over the plugin's copy. The SessionStart hook fixes that by prepending the plugin's
 * bin/ through CLAUDE_ENV_FILE, which Claude Code sources before every Bash command,
 * and tells the user about the other copy so they can remove it.
 */

export interface PluginEnvResult {
  /** Other `ctxflow` executables on PATH, outside the plugin. */
  shadowing: string[];
  /** Whether the plugin's bin/ was put first on the Bash tool's PATH. */
  exposed: boolean;
}

export function preparePluginEnv(env: NodeJS.ProcessEnv = process.env): PluginEnvResult | null {
  const root = env.CLAUDE_PLUGIN_ROOT;
  if (!root) return null;
  const binDir = path.join(root, "bin");
  const shadowing = findOtherCtxflows(env.PATH ?? "", binDir);
  let exposed = false;
  if (env.CLAUDE_ENV_FILE) {
    try {
      fs.appendFileSync(env.CLAUDE_ENV_FILE, `export PATH=${shellQuote(binDir)}:"$PATH"\n`);
      exposed = true;
    } catch {
      // Not fatal: without it, Claude falls back to the full path (see staleCliContext).
    }
  }
  return { shadowing, exposed };
}

/** Every executable named ctxflow on pathEnv, except the plugin's own launcher. */
export function findOtherCtxflows(pathEnv: string, pluginBinDir: string): string[] {
  const own = realpath(path.join(pluginBinDir, "ctxflow"));
  const found: string[] = [];
  const seen = new Set<string>();
  for (const dir of pathEnv.split(path.delimiter)) {
    if (!dir) continue;
    const candidate = path.join(dir, "ctxflow");
    const real = realpath(candidate);
    if (!real || real === own || seen.has(real)) continue;
    if (!isExecutableFile(real)) continue;
    seen.add(real);
    found.push(candidate);
  }
  return found;
}

/** A message for the user about older ctxflow installs, or "" when there are none. */
export function staleCliMessage(shadowing: string[]): string {
  if (shadowing.length === 0) return "";
  const list = shadowing.map((p) => {
    const real = realpath(p);
    return real && real !== p ? `${p} -> ${real}` : p;
  });
  return [
    `ctxflow: another ctxflow is on your PATH (${list.join(", ")}). It is an older install from before ctxflow became a Claude Code plugin.`,
    "Claude uses the plugin's own copy, but remove the old one so your terminal doesn't run it:",
    "  npm uninstall -g ctxflow",
    `If it is still there (check with \`type -a ctxflow\`), delete it: rm ${shadowing.join(" ")}`,
  ].join("\n");
}

/** Context for Claude when the plugin's bin/ could not be put first on PATH. */
export function staleCliContext(pluginRoot: string): string {
  const cli = path.join(pluginRoot, "bin", "ctxflow");
  return [
    "[ctxflow] An older ctxflow is earlier on PATH than this plugin's copy, so a plain `ctxflow` runs the old one.",
    `In this session run ctxflow by its full path instead: ${shellQuote(cli)} <command>.`,
  ].join("\n");
}

function realpath(p: string): string | null {
  try {
    return fs.realpathSync(p);
  } catch {
    return null;
  }
}

function isExecutableFile(p: string): boolean {
  try {
    if (!fs.statSync(p).isFile()) return false;
    fs.accessSync(p, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function shellQuote(s: string): string {
  return `'${s.replace(/'/g, `'\\''`)}'`;
}
