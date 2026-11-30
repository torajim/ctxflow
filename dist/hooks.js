import fs from "node:fs";
import path from "node:path";
import { getProjectRoot } from "./core/paths.js";
import { pluginProvidesHooks } from "./team.js";
// Claude Code hook timeouts are in seconds.
const HOOK_TIMEOUT_SECONDS = 10;
const CTXFLOW_HOOKS = {
    SessionStart: [
        {
            matcher: "",
            hooks: [
                {
                    type: "command",
                    command: "ctxflow on-session-start",
                    timeout: HOOK_TIMEOUT_SECONDS,
                },
            ],
        },
    ],
    PreToolUse: [
        {
            matcher: "",
            hooks: [
                {
                    type: "command",
                    command: "ctxflow context --format hook",
                    timeout: HOOK_TIMEOUT_SECONDS,
                },
            ],
        },
    ],
    UserPromptSubmit: [
        {
            matcher: "",
            hooks: [
                {
                    type: "command",
                    command: "ctxflow context --format hook",
                    timeout: HOOK_TIMEOUT_SECONDS,
                },
            ],
        },
    ],
    PostToolUse: [
        {
            matcher: "Edit|Write|NotebookEdit",
            hooks: [
                {
                    type: "command",
                    command: "ctxflow on-edit",
                    timeout: HOOK_TIMEOUT_SECONDS,
                },
            ],
        },
    ],
    Stop: [
        {
            matcher: "",
            hooks: [
                {
                    type: "command",
                    command: "ctxflow on-session-end",
                    timeout: HOOK_TIMEOUT_SECONDS,
                },
            ],
        },
    ],
};
/** Commands ctxflow writes into settings.local.json; used to find them again. */
const CTXFLOW_COMMANDS = new Set(Object.values(CTXFLOW_HOOKS).flatMap((ms) => (ms ?? []).flatMap((m) => m.hooks.map((h) => h.command))));
/**
 * Make sure Claude Code runs ctxflow's hooks in this project. When the ctxflow plugin is
 * enabled it already provides them, so local copies (from an earlier npm install) are
 * removed instead; otherwise every hook would run twice.
 */
export function installHooks() {
    if (pluginProvidesHooks(getProjectRoot())) {
        removeLocalHooks();
        return;
    }
    writeLocalHooks();
}
/** Remove the hooks ctxflow wrote into .claude/settings.local.json, leaving others intact. */
export function removeLocalHooks() {
    const settingsFile = path.join(getProjectRoot(), ".claude", "settings.local.json");
    let config;
    try {
        config = JSON.parse(fs.readFileSync(settingsFile, "utf-8"));
    }
    catch {
        return false;
    }
    if (!config.hooks)
        return false;
    let changed = false;
    for (const [event, matchers] of Object.entries(config.hooks)) {
        if (!Array.isArray(matchers))
            continue;
        const kept = [];
        for (const m of matchers) {
            const hooks = (m.hooks ?? []).filter((h) => !CTXFLOW_COMMANDS.has(h.command));
            if (hooks.length !== (m.hooks ?? []).length)
                changed = true;
            if (hooks.length > 0)
                kept.push({ ...m, hooks });
        }
        if (kept.length > 0)
            config.hooks[event] = kept;
        else
            delete config.hooks[event];
    }
    if (!changed)
        return false;
    if (Object.keys(config.hooks).length === 0)
        delete config.hooks;
    const tmpFile = settingsFile + ".tmp." + process.pid;
    fs.writeFileSync(tmpFile, JSON.stringify(config, null, 2) + "\n");
    fs.renameSync(tmpFile, settingsFile);
    return true;
}
function writeLocalHooks() {
    const settingsDir = path.join(getProjectRoot(), ".claude");
    const settingsFile = path.join(settingsDir, "settings.local.json");
    fs.mkdirSync(settingsDir, { recursive: true });
    let config = {};
    if (fs.existsSync(settingsFile)) {
        const raw = fs.readFileSync(settingsFile, "utf-8");
        try {
            config = JSON.parse(raw);
        }
        catch {
            // Backup corrupted file before overwriting
            try {
                const backupFile = settingsFile + ".backup." + Date.now();
                fs.copyFileSync(settingsFile, backupFile);
            }
            catch {
                // If backup fails, log but continue — user still has the original on disk
            }
            config = {};
        }
    }
    if (!config.hooks) {
        config.hooks = {};
    }
    for (const [event, matchers] of Object.entries(CTXFLOW_HOOKS)) {
        if (!config.hooks[event]) {
            config.hooks[event] = [];
        }
        for (const matcher of matchers) {
            const existing = config.hooks[event].find((e) => e.matcher === matcher.matcher &&
                e.hooks.some((h) => matcher.hooks.some((mh) => mh.command === h.command)));
            if (!existing) {
                config.hooks[event].push(matcher);
                continue;
            }
            // Older versions wrote timeouts in milliseconds (5000s in practice); fix them up.
            for (const h of existing.hooks) {
                const ours = matcher.hooks.find((mh) => mh.command === h.command);
                if (ours)
                    h.timeout = ours.timeout;
            }
        }
    }
    // Atomic write to prevent corruption
    const tmpFile = settingsFile + ".tmp." + process.pid;
    fs.writeFileSync(tmpFile, JSON.stringify(config, null, 2) + "\n");
    fs.renameSync(tmpFile, settingsFile);
}
export function ensureGitignore() {
    const gitignorePath = path.join(getProjectRoot(), ".gitignore");
    const entry = ".ctxflow/";
    if (fs.existsSync(gitignorePath)) {
        const content = fs.readFileSync(gitignorePath, "utf-8");
        if (content.includes(entry))
            return;
        fs.appendFileSync(gitignorePath, `\n${entry}\n`);
    }
    else {
        fs.writeFileSync(gitignorePath, `${entry}\n`);
    }
}
//# sourceMappingURL=hooks.js.map