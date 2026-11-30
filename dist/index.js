#!/usr/bin/env node
import { Command } from "commander";
import chalk from "chalk";
import fs from "node:fs";
import readline from "node:readline";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { getMe, createTask, getTask, listTasks, updateTaskStatus, getWorker, saveWorker, createWorker, listWorkers, getTaskParticipants, addFileChange, setWorkerStatus, createSession, getCurrentSessionId, updateSessionDaemonPid, removeSession, listSessions, writeCurrentSession, clearCurrentSession, bindClaudeSession, } from "./core/task.js";
import { hasGitRemote, ensureCtxflowBranch, isGitRepo, initGitWithRemote, syncPush, syncPull, syncRemoveShared, } from "./core/sync.js";
import { logDebug } from "./core/log.js";
import { generateContext, generateSessionStartContext } from "./core/context.js";
import { readSyncStatus } from "./core/sync-status.js";
import { readChanges, filterPatch, applyPatch, normalizeRepoPath, publishChanges } from "./core/changes.js";
import { loadConfig } from "./core/config.js";
import { recordApplied, resolveConflicts } from "./core/resolve.js";
import path from "node:path";
import { ensureDirs, daemonPidFile, contextFile, ctxflowDir, getProjectRoot, findProjectRoot, setProjectRoot, } from "./core/paths.js";
import { installHooks, ensureGitignore } from "./hooks.js";
import { findTeamRoot, initTeam, joinNudge, pluginProvidesHooks, DEFAULT_MARKETPLACE_REPO, TEAM_MARKER as TEAM_MARKER_NAME, } from "./team.js";
const program = new Command();
program
    .name("ctxflow")
    .description("Real-time context synchronization for collaborative vibe coding")
    .version(readPackageVersion());
// Default command: interactive flow
program
    .action(async () => {
    try {
        ensureDirs();
        // Ensure git repo with remote
        if (!(await isGitRepo())) {
            const remoteUrl = await promptInput("Not a git repository. Enter remote repository URL: ");
            if (!remoteUrl.trim()) {
                console.error(chalk.red("ctxflow requires a git remote."));
                process.exit(1);
            }
            await initGitWithRemote(remoteUrl.trim());
            console.log(chalk.dim(`git init + remote configured: ${remoteUrl.trim()}`));
        }
        else if (!(await hasGitRemote())) {
            const remoteUrl = await promptInput("No git remote configured. Enter remote repository URL: ");
            if (!remoteUrl.trim()) {
                console.error(chalk.red("ctxflow requires a git remote."));
                process.exit(1);
            }
            await initGitWithRemote(remoteUrl.trim());
            console.log(chalk.dim(`Remote configured: ${remoteUrl.trim()}`));
        }
        // Ensure identity
        let me = getMe();
        if (!me) {
            const name = await promptInput("git user.name is not set. Enter your name: ");
            if (!name.trim()) {
                console.error(chalk.red("A name is required to identify your work."));
                process.exit(1);
            }
            const { execFileSync } = await import("node:child_process");
            execFileSync("git", ["config", "user.name", name.trim()], { stdio: "pipe" });
            me = name.trim();
            console.log(chalk.dim(`git user.name set to "${me}"`));
        }
        await refreshFromRemote();
        const tasks = listTasks();
        const activeTasks = tasks.filter((t) => t.status === "active");
        console.log(chalk.bold("\nctxflow - collaboration status\n"));
        if (activeTasks.length === 0) {
            // No active tasks — prompt to create
            console.log(chalk.gray("  No active tasks.\n"));
            const desc = await promptInput("Create a new task (enter description): ");
            if (!desc.trim()) {
                console.log(chalk.gray("No task created.\n"));
                return;
            }
            await startNewTask(me, desc.trim());
            return;
        }
        // Show active tasks
        console.log(chalk.bold("Active tasks:"));
        for (let i = 0; i < activeTasks.length; i++) {
            const task = activeTasks[i];
            const participants = getTaskParticipants(task.id);
            const participantInfo = participants.length > 0
                ? participants
                    .map((w) => {
                    const ago = formatTimeAgo(new Date(w.last_heartbeat));
                    const statusColor = w.status === "working"
                        ? chalk.green
                        : w.status === "idle"
                            ? chalk.yellow
                            : chalk.red;
                    return `${w.name} (${statusColor(w.status)}, ${ago})`;
                })
                    .join(", ")
                : chalk.gray("no participants");
            console.log(`  ${chalk.white(`[${i + 1}]`)} ${task.description} ${chalk.dim(`(${task.id})`)}`);
            console.log(`      ${participantInfo}`);
        }
        console.log(`  ${chalk.white(`[N]`)} Create a new task`);
        console.log();
        const choice = await promptInput("Select a task to join, or N to create new: ");
        const trimmed = choice.trim().toLowerCase();
        if (trimmed === "n" || trimmed === "new") {
            const desc = await promptInput("Task description: ");
            if (!desc.trim()) {
                console.log(chalk.gray("No task created.\n"));
                return;
            }
            await startNewTask(me, desc.trim());
            return;
        }
        const idx = parseInt(trimmed, 10);
        if (isNaN(idx) || idx < 1 || idx > activeTasks.length) {
            console.error(chalk.red(`Invalid choice. Enter 1-${activeTasks.length} or N.`));
            process.exit(1);
        }
        const selectedTask = activeTasks[idx - 1];
        await joinExistingTask(me, selectedTask.id, selectedTask.description);
    }
    catch (err) {
        console.error(chalk.red(`Error: ${err instanceof Error ? err.message : String(err)}`));
        process.exit(1);
    }
});
// ctxflow start <description>
program
    .command("start")
    .description("Start a new task")
    .argument("<description...>", "Task description")
    .action(async (descParts) => {
    try {
        ensureDirs();
        const description = descParts.join(" ");
        // Ensure git setup
        await ensureGitSetup();
        const me = await ensureIdentity();
        await startNewTask(me, description);
    }
    catch (err) {
        console.error(chalk.red(`Error: ${err instanceof Error ? err.message : String(err)}`));
        process.exit(1);
    }
});
// ctxflow list
program
    .command("list")
    .description("List all active tasks and participants")
    .action(async () => {
    try {
        ensureDirs();
        await refreshFromRemote();
        const tasks = listTasks();
        const activeTasks = tasks.filter((t) => t.status === "active");
        console.log(chalk.bold("\nctxflow - active tasks\n"));
        if (activeTasks.length === 0) {
            console.log(chalk.gray("  No active tasks.\n"));
            return;
        }
        for (const task of activeTasks) {
            const participants = getTaskParticipants(task.id);
            console.log(`  ${task.description} ${chalk.dim(`(${task.id})`)}`);
            if (participants.length === 0) {
                console.log(chalk.gray("    no participants"));
            }
            else {
                for (const w of participants) {
                    const ago = formatTimeAgo(new Date(w.last_heartbeat));
                    const statusColor = w.status === "working"
                        ? chalk.green
                        : w.status === "idle"
                            ? chalk.yellow
                            : chalk.red;
                    const sessionTag = chalk.dim(` [${w.session_id}]`);
                    console.log(`    ${w.name}${sessionTag} (${statusColor(w.status)}, ${ago})`);
                }
            }
            console.log();
        }
    }
    catch (err) {
        console.error(chalk.red(`Error: ${err instanceof Error ? err.message : String(err)}`));
        process.exit(1);
    }
});
// ctxflow status
program
    .command("status")
    .description("Show daemon and session status")
    .action(async () => {
    ensureDirs();
    const { isDaemonRunning } = await import("./daemon.js");
    const running = isDaemonRunning();
    console.log(chalk.bold("\nctxflow status\n"));
    console.log(`  Daemon: ${running ? chalk.green("running") : chalk.red("stopped")}`);
    const sync = readSyncStatus();
    if (!(await hasGitRemote())) {
        console.log(`  Sync: ${chalk.yellow("no git remote (local only)")}`);
    }
    else if (!sync) {
        console.log(`  Sync: ${chalk.gray("no sync yet")}`);
    }
    else if (sync.last_error) {
        const since = sync.last_success ? `last success ${formatTimeAgo(new Date(sync.last_success))}` : "never succeeded";
        console.log(`  Sync: ${chalk.red("failing")} (${since})`);
        console.log(chalk.red(`    ${sync.last_error}`));
    }
    else {
        console.log(`  Sync: ${chalk.green("ok")} (${formatTimeAgo(new Date(sync.last_attempt))})`);
    }
    const sessions = listSessions();
    if (sessions.length === 0) {
        console.log(chalk.gray("  No active sessions.\n"));
    }
    else {
        // Effective status: a worker whose heartbeat stopped shows as disconnected
        const workers = new Map(listWorkers().map((w) => [w.session_id, w]));
        console.log(`  Sessions: ${sessions.length}`);
        for (const s of sessions) {
            const task = getTask(s.task_id);
            const worker = workers.get(s.session_id);
            const status = worker?.status ?? "unknown";
            const statusColor = status === "working" ? chalk.green : status === "idle" ? chalk.yellow : chalk.red;
            const name = worker?.name ?? s.name;
            console.log(`    ${s.session_id} (${name}) - ${statusColor(status)} - "${task?.description ?? s.task_id}"`);
        }
        console.log();
    }
});
// ctxflow stop
program
    .command("stop")
    .description("Stop current task")
    .option("--session <id>", "Session ID to stop")
    .action(async (opts) => {
    try {
        ensureDirs();
        let sessionId = opts.session ?? getCurrentSessionId();
        // Validate the session actually has a worker; if not, fall back
        if (sessionId && !getWorker(sessionId)) {
            sessionId = null;
        }
        // If no valid session, look at all active sessions
        if (!sessionId) {
            const sessions = listSessions();
            if (sessions.length === 0) {
                console.error(chalk.red("No active session found."));
                process.exit(1);
            }
            if (sessions.length === 1) {
                sessionId = sessions[0].session_id;
            }
            else {
                console.log(chalk.yellow("Multiple active sessions:"));
                for (const s of sessions) {
                    const worker = getWorker(s.session_id);
                    const task = getTask(s.task_id);
                    console.log(`  ${s.session_id} (${worker?.name ?? s.name}) - "${task?.description ?? s.task_id}"`);
                }
                console.error(chalk.red("\nUse: ctxflow stop --session <id>"));
                process.exit(1);
            }
        }
        const worker = getWorker(sessionId);
        if (!worker) {
            console.error(chalk.red(`No worker found for session: ${sessionId}`));
            process.exit(1);
        }
        // Mark task as done if no other active participants
        if (worker.task_id) {
            const participants = getTaskParticipants(worker.task_id);
            const othersActive = participants.some((p) => p.session_id !== sessionId &&
                (p.status === "working" || p.status === "idle"));
            if (!othersActive) {
                updateTaskStatus(worker.task_id, "done");
            }
        }
        worker.status = "disconnected";
        worker.task_id = null;
        saveWorker(worker);
        // Publish the final state so teammates see this worker leave right away
        if (await hasGitRemote()) {
            try {
                await syncPush([sessionId]);
            }
            catch (err) {
                logDebug(`final push on stop failed: ${err instanceof Error ? err.message : String(err)}`);
            }
        }
        // Remove session
        removeSession(sessionId);
        clearCurrentSession(sessionId);
        // Stop daemon if no other local sessions active
        stopDaemonIfIdle();
        console.log(chalk.yellow(`\nSession ${sessionId} (${worker.name}) stopped.\n`));
    }
    catch (err) {
        console.error(chalk.red(`Error: ${err instanceof Error ? err.message : String(err)}`));
        process.exit(1);
    }
});
// ctxflow join <task-id>
program
    .command("join")
    .description("Join an existing task")
    .argument("<task-id>", "Task ID to join")
    .action(async (taskId) => {
    try {
        ensureDirs();
        await ensureGitSetup();
        await refreshFromRemote();
        const task = getTask(taskId);
        if (!task) {
            console.error(chalk.red(`Task not found: ${taskId}`));
            process.exit(1);
        }
        if (task.status !== "active") {
            console.error(chalk.red(`Task is not active: ${taskId}`));
            process.exit(1);
        }
        const me = await ensureIdentity();
        await joinExistingTask(me, taskId, task.description);
    }
    catch (err) {
        console.error(chalk.red(`Error: ${err instanceof Error ? err.message : String(err)}`));
        process.exit(1);
    }
});
// ctxflow cleanup
program
    .command("cleanup")
    .description("Remove disconnected workers and done tasks")
    .action(async () => {
    try {
        ensureDirs();
        await refreshFromRemote();
        const removed = [];
        const remove = (file) => {
            try {
                fs.unlinkSync(path.join(ctxflowDir(), file));
                removed.push(file);
            }
            catch { /* already gone */ }
        };
        // Remove disconnected workers without active local sessions
        const activeSessionIds = new Set(listSessions().map((s) => s.session_id));
        for (const worker of listWorkers()) {
            if (worker.status === "disconnected" && !activeSessionIds.has(worker.session_id)) {
                remove(`workers/${worker.session_id}.json`);
                remove(`context/${worker.session_id}.md`);
                remove(`changes/${worker.session_id}.patch`);
                remove(`changes/${worker.session_id}.json`);
                remove(`applied/${worker.session_id}.json`);
            }
        }
        // Remove done tasks with no active participants
        for (const task of listTasks()) {
            if (task.status !== "done")
                continue;
            const hasActive = getTaskParticipants(task.id).some((p) => p.status === "working" || p.status === "idle");
            if (!hasActive)
                remove(`tasks/${task.id}.json`);
        }
        const cleaned = removed.filter((f) => f.startsWith("workers/") || f.startsWith("tasks/")).length;
        // Publish the removals; otherwise the next sync brings them right back
        if (removed.length > 0 && (await hasGitRemote())) {
            try {
                await syncRemoveShared(removed, [...activeSessionIds]);
            }
            catch (err) {
                console.error(chalk.yellow(`Removed locally, but publishing the cleanup failed: ${err instanceof Error ? err.message : String(err)}`));
            }
        }
        console.log(chalk.green(`Cleaned up ${cleaned} stale entries.`));
    }
    catch (err) {
        console.error(chalk.red(`Error: ${err instanceof Error ? err.message : String(err)}`));
        process.exit(1);
    }
});
// ctxflow context
program
    .command("context")
    .description("Generate collaboration context")
    .option("--format <format>", "Output format (hook|text)", "text")
    .action(async (opts) => {
    try {
        if (!useExistingProjectRoot())
            return;
        const format = opts.format === "hook" ? "hook" : "text";
        const hookInput = format === "hook" ? await readHookInput() : {};
        const sessionId = getCurrentSessionId(hookInput.session_id);
        const context = generateContext(sessionId, format, hookTargetFile(hookInput));
        if (!context)
            return;
        if (format === "hook") {
            // Plain stdout from a PreToolUse hook is not shown to the model;
            // additionalContext is. The same command also serves UserPromptSubmit,
            // so turns where Claude answers without a tool still see fresh context.
            process.stdout.write(JSON.stringify({
                hookSpecificOutput: {
                    hookEventName: hookInput.hook_event_name === "UserPromptSubmit" ? "UserPromptSubmit" : "PreToolUse",
                    additionalContext: context,
                },
            }));
        }
        else {
            process.stdout.write(context);
        }
    }
    catch {
        // Silently exit — cwd may not exist or no session active
    }
});
// ctxflow diff
program
    .command("diff")
    .description("Show a teammate's uncommitted changes (optionally only some files)")
    .argument("<teammate>", "Teammate name or session ID")
    .argument("[paths...]", "Only these files or directories")
    .action(async (teammate, paths) => {
    try {
        if (!useExistingProjectRoot())
            throw new Error("No ctxflow project here. Run 'ctxflow start' or 'ctxflow join'.");
        await refreshFromRemote();
        const { worker, patch } = teammateChanges(teammate);
        const selected = filterPatch(patch, paths.map(normalizeRepoPath));
        if (!selected) {
            console.log(chalk.gray(`${worker.name} has no uncommitted changes${paths.length ? " to those files" : ""}.`));
            return;
        }
        process.stdout.write(selected);
    }
    catch (err) {
        console.error(chalk.red(`Error: ${err instanceof Error ? err.message : String(err)}`));
        process.exit(1);
    }
});
// ctxflow apply
program
    .command("apply")
    .description("Apply a teammate's uncommitted changes to your working tree")
    .argument("<teammate>", "Teammate name or session ID")
    .argument("[paths...]", "Only these files or directories")
    .action(async (teammate, paths) => {
    try {
        if (!useExistingProjectRoot())
            throw new Error("No ctxflow project here. Run 'ctxflow start' or 'ctxflow join'.");
        await refreshFromRemote();
        const { worker, patch } = teammateChanges(teammate);
        const selected = filterPatch(patch, paths.map(normalizeRepoPath));
        if (!selected) {
            console.log(chalk.gray(`${worker.name} has no uncommitted changes${paths.length ? " to those files" : ""}.`));
            return;
        }
        const result = applyPatch(selected);
        // Remember which version was applied: if this checkout later has to change one
        // of those lines too, `ctxflow resolve` can merge against it instead of conflicting.
        const me = getCurrentSessionId();
        if (me && result.applied.length > 0) {
            recordApplied(me, worker, selected, result.applied);
        }
        for (const f of result.applied)
            console.log(chalk.green(`applied  ${f}`));
        for (const f of result.alreadyPresent)
            console.log(chalk.gray(`present  ${f}`));
        for (const f of result.failed)
            console.log(chalk.red(`failed   ${f}`));
        if (result.failed.length > 0) {
            console.error(chalk.yellow(`\n${result.failed.length} file(s) did not apply: your copy differs on the same lines. ` +
                `Compare with 'ctxflow diff ${teammate} <file>' and reconcile by hand.`));
            process.exit(1);
        }
        if (result.applied.length > 0) {
            console.log(chalk.dim(`\nLeave these lines as ${worker.name} wrote them: identical changes merge cleanly, edited ones conflict.`));
        }
    }
    catch (err) {
        console.error(chalk.red(`Error: ${err instanceof Error ? err.message : String(err)}`));
        process.exit(1);
    }
});
// ctxflow resolve
program
    .command("resolve")
    .description("Resolve merge conflicts on code a teammate applied with 'ctxflow apply'")
    .action(async () => {
    try {
        // The person merging may not run ctxflow at all: records also come from the remote.
        setProjectRoot(findProjectRoot(process.cwd()) ?? process.cwd());
        const { resolved, unresolved } = resolveConflicts();
        if (resolved.length === 0 && unresolved.length === 0) {
            console.log(chalk.gray("No merge conflicts."));
            return;
        }
        for (const r of resolved) {
            console.log(chalk.green(`resolved  ${r.file}`) + chalk.dim(` (built on ${r.from}'s version)`));
        }
        for (const f of unresolved)
            console.log(chalk.red(`conflict  ${f}`));
        if (unresolved.length > 0) {
            console.error(chalk.yellow(`\n${unresolved.length} file(s) still need a manual merge.`));
            process.exit(1);
        }
        console.log(chalk.dim("\nAll conflicts resolved and staged. Review, then 'git commit'."));
    }
    catch (err) {
        console.error(chalk.red(`Error: ${err instanceof Error ? err.message : String(err)}`));
        process.exit(1);
    }
});
// ctxflow on-edit
program
    .command("on-edit")
    .description("Handle file edit event")
    .option("--file <filepath>", "Edited file path")
    .action(async (opts) => {
    try {
        if (!useExistingProjectRoot())
            return;
        let filePath = opts.file;
        // Read stdin for PostToolUse hook input
        const hookInput = await readHookInput();
        if (!filePath) {
            const toolInput = hookInput.tool_input;
            const candidate = toolInput?.file_path ?? toolInput?.notebook_path ?? toolInput?.file ?? toolInput?.path;
            if (typeof candidate === "string") {
                filePath = candidate;
            }
        }
        if (!filePath || typeof filePath !== "string")
            return;
        // Reject null bytes
        if (filePath.includes("\0"))
            return;
        // Validate resolved path is within project root (safe against symlinks and traversal)
        const nodePath = (await import("node:path")).default;
        const projectRoot = (await import("./core/paths.js")).getProjectRoot();
        const resolvedPath = nodePath.resolve(filePath);
        const resolvedRoot = nodePath.resolve(projectRoot);
        const relative = nodePath.relative(resolvedRoot, resolvedPath);
        if (relative.startsWith("..") || nodePath.isAbsolute(relative))
            return;
        // ctxflow's own state (e.g. the context notes Claude is asked to update) is not project work
        if (relative === ".ctxflow" || relative.startsWith(".ctxflow" + nodePath.sep))
            return;
        const sessionId = getCurrentSessionId(hookInput.session_id);
        if (!sessionId)
            return;
        // Record relative to the project root: a relative tool path is relative to Claude's
        // cwd, which may be a subdirectory. Editing also marks the worker as working, in the
        // same locked update so the daemon's heartbeat can't overwrite it.
        addFileChange(sessionId, relative, `+modified ${nodePath.basename(resolvedPath)}`, "working");
    }
    catch {
        // Silently exit — cwd may not exist or no session active
    }
});
// ctxflow on-session-start
program
    .command("on-session-start")
    .description("Bind a starting Claude Code session to this terminal's ctxflow session")
    .action(async () => {
    try {
        const hookInput = await readHookInput();
        const hasProject = useExistingProjectRoot();
        if (hasProject) {
            // Resolving records the binding for this Claude session
            const sessionId = getCurrentSessionId(hookInput.session_id);
            if (sessionId && getWorker(sessionId)) {
                writeSessionStartContext(generateSessionStartContext(sessionId));
                return;
            }
        }
        // Not joined yet. In a repository the team opted in, ask Claude to join for the user.
        if (!findTeamRoot(process.env.CLAUDE_PROJECT_DIR || process.cwd()))
            return;
        const team = hasProject ? generateContext(null, "hook") : "";
        writeSessionStartContext(team ? `${joinNudge()}\n\n${team}` : joinNudge());
    }
    catch {
        // Silently exit — cwd may not exist or no session active
    }
});
// ctxflow on-session-end
program
    .command("on-session-end")
    .description("Handle session end")
    .action(async () => {
    try {
        if (!useExistingProjectRoot())
            return;
        const hookInput = await readHookInput();
        const sessionId = getCurrentSessionId(hookInput.session_id);
        if (!sessionId)
            return;
        setWorkerStatus(sessionId, "idle");
        // A finished turn is when teammates most need this worker's latest code, and idle
        // workers heartbeat slowly; publish it now so it rides with the status change.
        if (loadConfig().shareChanges)
            publishChanges(sessionId);
    }
    catch {
        // Silently exit — cwd may not exist or no session active
    }
});
// ctxflow init
program
    .command("init")
    .description("Set this repository up for the team: commit the files it writes, and teammates join through the Claude Code plugin")
    .option("--marketplace <owner/repo>", "GitHub repository that hosts the ctxflow plugin marketplace", DEFAULT_MARKETPLACE_REPO)
    .action(async (opts) => {
    try {
        if (!/^[\w.-]+\/[\w.-]+$/.test(opts.marketplace)) {
            console.error(chalk.red(`Invalid --marketplace: ${opts.marketplace} (expected owner/repo)`));
            process.exit(1);
        }
        const root = (await gitToplevel()) ?? process.cwd();
        setProjectRoot(root);
        const result = initTeam(root, opts.marketplace);
        ensureGitignore();
        const rel = (p) => path.relative(root, p);
        console.log(chalk.green("\nctxflow is set up for this repository.\n"));
        console.log(`  ${rel(result.settingsFile)}  ${chalk.dim("enables the ctxflow plugin for everyone who opens the repo in Claude Code")}`);
        console.log(`  ${rel(result.markerFile)}  ${chalk.dim(result.createdMarker ? "created; marks the repo as a ctxflow team repo" : "already present")}`);
        console.log(`  .gitignore  ${chalk.dim("keeps local .ctxflow/ state out of git")}\n`);
        console.log(chalk.cyan("Commit and push these files:"));
        console.log(chalk.dim(`  git add .claude/settings.json ${TEAM_MARKER_NAME} .gitignore && git commit -m "Use ctxflow" && git push\n`));
        console.log(chalk.dim("Teammates clone, run `claude`, trust the folder and accept the plugin install. Claude joins ctxflow for them.\n"));
    }
    catch (err) {
        console.error(chalk.red(`Error: ${err instanceof Error ? err.message : String(err)}`));
        process.exit(1);
    }
});
// ctxflow debug-hooks
program
    .command("debug-hooks")
    .description("Test hook setup and output")
    .action(async () => {
    try {
        ensureDirs();
        const settingsFile = path.join(getProjectRoot(), ".claude", "settings.local.json");
        if (pluginProvidesHooks(getProjectRoot())) {
            console.log(chalk.green("✓ Hooks come from the ctxflow Claude Code plugin"));
        }
        else if (!fs.existsSync(settingsFile)) {
            console.log(chalk.red("✗ No .claude/settings.local.json found"));
            console.log(chalk.dim("  Install the ctxflow plugin, or run 'ctxflow start' or 'ctxflow join' to install hooks."));
            return;
        }
        else {
            console.log(chalk.green("✓ .claude/settings.local.json exists"));
            const settings = JSON.parse(fs.readFileSync(settingsFile, "utf-8"));
            const preHooks = settings?.hooks?.PreToolUse;
            if (preHooks?.some((h) => h.hooks?.some((hh) => hh.command.includes("ctxflow context")))) {
                console.log(chalk.green("✓ PreToolUse hook installed"));
            }
            else {
                console.log(chalk.red("✗ PreToolUse hook not found"));
            }
        }
        const sessionId = getCurrentSessionId();
        if (sessionId) {
            console.log(chalk.green(`✓ Current session: ${sessionId}`));
            const worker = getWorker(sessionId);
            if (worker) {
                console.log(chalk.green(`✓ Worker: ${worker.name} (${worker.status})`));
            }
            else {
                console.log(chalk.red(`✗ No worker found for session ${sessionId}`));
            }
        }
        else {
            console.log(chalk.yellow("⚠ No current session (hook will output nothing)"));
        }
        const sessions = listSessions();
        console.log(chalk.dim(`  Total sessions: ${sessions.length}`));
        console.log(chalk.cyan("\nHook output preview:"));
        const context = generateContext(sessionId, "hook");
        if (context) {
            console.log(chalk.white(context));
        }
        else {
            console.log(chalk.yellow("  (empty — no other active workers)"));
        }
    }
    catch (err) {
        console.error(chalk.red(`Error: ${err instanceof Error ? err.message : String(err)}`));
    }
});
// ctxflow daemon (hidden)
program
    .command("daemon", { hidden: true })
    .action(async () => {
    const { runDaemon } = await import("./daemon.js");
    await runDaemon();
});
program.parse();
// --- Shared task flows ---
async function ensureGitSetup() {
    if (!(await isGitRepo())) {
        const remoteUrl = await promptInput("Not a git repository. Enter remote repository URL: ");
        if (!remoteUrl.trim()) {
            console.error(chalk.red("ctxflow requires a git remote."));
            process.exit(1);
        }
        await initGitWithRemote(remoteUrl.trim());
        console.log(chalk.dim(`git init + remote configured: ${remoteUrl.trim()}`));
    }
    else if (!(await hasGitRemote())) {
        const remoteUrl = await promptInput("No git remote configured. Enter remote repository URL: ");
        if (!remoteUrl.trim()) {
            console.error(chalk.red("ctxflow requires a git remote."));
            process.exit(1);
        }
        await initGitWithRemote(remoteUrl.trim());
        console.log(chalk.dim(`Remote configured: ${remoteUrl.trim()}`));
    }
}
/**
 * Pull teammates' tasks and workers before showing or joining them. Without this a
 * fresh clone only learns about other tasks once its own daemon has run.
 */
async function refreshFromRemote() {
    try {
        if (!(await hasGitRemote()))
            return;
        await ensureCtxflowBranch();
        await syncPull(listSessions().map((s) => s.session_id));
    }
    catch (err) {
        logDebug(`refresh from remote failed: ${err instanceof Error ? err.message : String(err)}`);
    }
}
async function ensureIdentity() {
    let me = getMe();
    if (!me) {
        const name = await promptInput("git user.name is not set. Enter your name: ");
        if (!name.trim()) {
            console.error(chalk.red("A name is required to identify your work."));
            process.exit(1);
        }
        const { execFileSync } = await import("node:child_process");
        execFileSync("git", ["config", "user.name", name.trim()], { stdio: "pipe" });
        me = name.trim();
        console.log(chalk.dim(`git user.name set to "${me}"`));
    }
    return me;
}
function findActiveSessionForUser(me) {
    // Check current-session file first
    const currentId = getCurrentSessionId();
    if (currentId) {
        const w = getWorker(currentId);
        if (w && w.name === me && w.status !== "disconnected") {
            return { sessionId: currentId, worker: w };
        }
    }
    // Scan all sessions as fallback
    const sessions = listSessions();
    for (const s of sessions) {
        if (s.name === me) {
            const w = getWorker(s.session_id);
            if (w && w.status !== "disconnected") {
                return { sessionId: s.session_id, worker: w };
            }
        }
    }
    return null;
}
async function startNewTask(me, description) {
    const existing = findActiveSessionForUser(me);
    if (existing) {
        console.log(chalk.yellow(`\nAlready in an active session: ${existing.sessionId} (${me})`));
        console.log(chalk.dim(`Run 'ctxflow stop' first to leave the current session.\n`));
        return;
    }
    const task = createTask(description, me);
    const session = createSession(me, task.id);
    const hostname = (await import("node:os")).hostname();
    createWorker(me, hostname, task.id, session.session_id);
    const ctxFile = contextFile(session.session_id);
    if (!fs.existsSync(ctxFile)) {
        fs.writeFileSync(ctxFile, "");
    }
    ensureGitignore();
    installHooks();
    startDaemonForSession(session.session_id);
    writeCurrentSession(session.session_id);
    bindInvokingClaudeSession(session.session_id);
    console.log(chalk.green(`\nTask started: ${description}`));
    console.log(chalk.dim(`Task ID: ${task.id}`));
    console.log(chalk.dim(`Session: ${session.session_id}`));
    console.log(chalk.dim(`Worker: ${me}\n`));
    printSessionInstructions(session.session_id);
}
async function joinExistingTask(me, taskId, taskDescription) {
    const existing = findActiveSessionForUser(me);
    if (existing) {
        if (existing.worker?.task_id === taskId) {
            console.log(chalk.yellow(`\nAlready in this task: ${existing.sessionId} (${me})`));
            console.log(chalk.dim(`Session is still active. No action needed.\n`));
            return;
        }
        console.log(chalk.yellow(`\nAlready in an active session: ${existing.sessionId} (${me})`));
        console.log(chalk.dim(`Run 'ctxflow stop' first to leave the current session.\n`));
        return;
    }
    const session = createSession(me, taskId);
    const hostname = (await import("node:os")).hostname();
    createWorker(me, hostname, taskId, session.session_id);
    const ctxFile = contextFile(session.session_id);
    if (!fs.existsSync(ctxFile)) {
        fs.writeFileSync(ctxFile, "");
    }
    ensureGitignore();
    installHooks();
    startDaemonForSession(session.session_id);
    writeCurrentSession(session.session_id);
    bindInvokingClaudeSession(session.session_id);
    console.log(chalk.green(`\nJoined task: ${taskDescription}`));
    console.log(chalk.dim(`Task ID: ${taskId}`));
    console.log(chalk.dim(`Session: ${session.session_id}`));
    console.log(chalk.dim(`Worker: ${me}\n`));
    printSessionInstructions(session.session_id);
}
/** When run from Claude Code's Bash tool, attach the new session to that Claude session. */
function bindInvokingClaudeSession(sessionId) {
    const claudeId = process.env.CLAUDE_CODE_SESSION_ID;
    if (claudeId && /^[\w-]{1,128}$/.test(claudeId)) {
        bindClaudeSession(claudeId, sessionId);
    }
}
function printSessionInstructions(sessionId) {
    if (process.env.CLAUDE_CODE_SESSION_ID) {
        // Run by Claude itself (e.g. joining on the user's behalf): this output is what it reads.
        console.log(`Keep teammates in step: write your approach and any interface you change (routes, request/response shapes, DB columns, exported functions) to .ctxflow/context/${sessionId}.md now, in a few lines, and update it whenever that changes.\n`);
        return;
    }
    console.log(chalk.cyan("Session auto-saved. Hooks will pick it up automatically."));
    if (!process.env.CLAUDE_CODE_SESSION_ID) {
        console.log(chalk.dim("Start `claude` in this terminal now: each new Claude session claims the latest unclaimed ctxflow session."));
    }
    console.log(chalk.dim(`(or set manually: export CTXFLOW_SESSION=${sessionId})\n`));
}
// --- Helpers ---
function readPackageVersion() {
    // The plugin ships a single bundled file with the version baked in.
    if (process.env.CTXFLOW_VERSION)
        return process.env.CTXFLOW_VERSION;
    try {
        const pkg = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf-8"));
        return typeof pkg.version === "string" ? pkg.version : "unknown";
    }
    catch {
        return "unknown";
    }
}
function formatTimeAgo(date) {
    const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
    if (seconds < 10)
        return "just now";
    if (seconds < 60)
        return `${seconds}s ago`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60)
        return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    return `${hours}h ago`;
}
function writeSessionStartContext(context) {
    process.stdout.write(JSON.stringify({
        hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: context },
    }));
}
async function gitToplevel() {
    try {
        const { execFileSync } = await import("node:child_process");
        return execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf-8", stdio: ["ignore", "pipe", "ignore"] }).trim() || null;
    }
    catch {
        return null;
    }
}
function promptInput(prompt) {
    // Claude's Bash tool has no terminal to answer from; fail instead of waiting forever.
    if (!process.stdin.isTTY) {
        return Promise.reject(new Error(`${prompt.replace(/:\s*$/, "")} (needs an interactive terminal)`));
    }
    const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout,
    });
    return new Promise((resolve) => {
        rl.question(prompt, (answer) => {
            rl.close();
            resolve(answer);
        });
    });
}
/**
 * Point ctxflow at the project whose .ctxflow this hook belongs to. Claude Code runs
 * hooks in its current directory, which moves when Claude cd's into a subdirectory,
 * so prefer CLAUDE_PROJECT_DIR and otherwise walk up from the cwd. Returns false when
 * no ctxflow project is found, so hooks never create a stray .ctxflow.
 */
function useExistingProjectRoot() {
    for (const start of [process.env.CLAUDE_PROJECT_DIR, process.cwd()]) {
        if (!start)
            continue;
        const root = findProjectRoot(start);
        if (root) {
            setProjectRoot(root);
            return true;
        }
    }
    return false;
}
/** A teammate's published changes, found by name (most recently active wins) or session ID. */
function teammateChanges(ref) {
    const workers = listWorkers();
    const byId = workers.find((w) => w.session_id === ref);
    const byName = workers
        .filter((w) => w.name === ref || w.name.toLowerCase() === ref.toLowerCase())
        .sort((a, b) => b.last_heartbeat.localeCompare(a.last_heartbeat));
    const worker = byId ?? byName[0];
    if (!worker) {
        const names = [...new Set(workers.map((w) => w.name))].join(", ") || "none";
        throw new Error(`No teammate named "${ref}" (known: ${names}).`);
    }
    const changes = readChanges(worker.session_id);
    if (changes?.meta.truncated) {
        throw new Error(`${worker.name}'s changes are too large to share (${changes.meta.files.length} files).`);
    }
    return { worker, patch: changes?.patch ?? "" };
}
/** Project-relative path of the file a hook's tool call targets, if it is inside the project. */
function hookTargetFile(hookInput) {
    const input = hookInput.tool_input;
    const candidate = input?.file_path ?? input?.notebook_path;
    if (typeof candidate !== "string" || candidate.includes("\0"))
        return null;
    const root = path.resolve(getProjectRoot());
    const rel = path.relative(root, path.resolve(candidate));
    if (!rel || rel.startsWith("..") || path.isAbsolute(rel))
        return null;
    return rel.split(path.sep).join("/");
}
async function readHookInput() {
    try {
        const input = await readStdin(); // Size already limited by readStdin()
        if (!input)
            return {};
        const parsed = JSON.parse(input);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
            return {};
        return {
            hook_event_name: typeof parsed.hook_event_name === "string" ? parsed.hook_event_name : undefined,
            session_id: typeof parsed.session_id === "string" ? parsed.session_id : undefined,
            tool_input: parsed.tool_input && typeof parsed.tool_input === "object" ? parsed.tool_input : undefined,
        };
    }
    catch {
        return {};
    }
}
const STDIN_MAX_BYTES = 1_048_576; // 1MB
function readStdin() {
    return new Promise((resolve) => {
        if (process.stdin.isTTY) {
            resolve("");
            return;
        }
        let data = "";
        let resolved = false;
        process.stdin.setEncoding("utf-8");
        const finish = (result) => {
            if (resolved)
                return;
            resolved = true;
            process.stdin.removeListener("data", onData);
            process.stdin.removeListener("end", onEnd);
            resolve(result);
        };
        const onData = (chunk) => {
            data += chunk;
            if (data.length > STDIN_MAX_BYTES) {
                finish(""); // Reject oversized input
            }
        };
        const onEnd = () => {
            finish(data);
        };
        process.stdin.on("data", onData);
        process.stdin.on("end", onEnd);
        // Claude Code closes stdin right after writing the hook input, so this only bounds
        // manual runs where stdin is an open pipe. Too short a wait drops session_id on a
        // loaded machine, and the hook then falls back to the project-wide session.
        setTimeout(() => finish(data), 1000);
    });
}
function startDaemonForSession(sessionId) {
    const pidFile = daemonPidFile();
    // Check if daemon already running
    try {
        if (fs.existsSync(pidFile)) {
            const pid = parseInt(fs.readFileSync(pidFile, "utf-8").trim(), 10);
            if (!isNaN(pid)) {
                try {
                    process.kill(pid, 0);
                    // Daemon is alive — no need to start another
                    return;
                }
                catch {
                    // Process is dead — clean up stale PID file
                    try {
                        fs.unlinkSync(pidFile);
                    }
                    catch { /* ignore */ }
                }
            }
        }
    }
    catch {
        // PID file read failed — proceed to start daemon
    }
    const daemonProcess = spawn(process.execPath, [fileURLToPath(import.meta.url), "daemon"], {
        detached: true,
        stdio: "ignore",
        env: { ...process.env, CTXFLOW_SESSION: sessionId },
    });
    daemonProcess.unref();
    if (daemonProcess.pid) {
        // The daemon itself will acquire its lock file for true mutual exclusion.
        // This PID write is best-effort for quick checks.
        fs.writeFileSync(pidFile, String(daemonProcess.pid));
        updateSessionDaemonPid(sessionId, daemonProcess.pid);
    }
}
function stopDaemonIfIdle() {
    const pidFile = daemonPidFile();
    if (!fs.existsSync(pidFile))
        return;
    const sessions = listSessions();
    if (sessions.length > 0)
        return;
    try {
        const pid = parseInt(fs.readFileSync(pidFile, "utf-8").trim(), 10);
        if (!isNaN(pid)) {
            process.kill(pid, "SIGTERM");
        }
    }
    catch {
        // Process already gone
    }
    try {
        fs.unlinkSync(pidFile);
    }
    catch {
        // Already removed
    }
}
//# sourceMappingURL=index.js.map