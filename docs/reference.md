[← Back to README](../README.md) · [한국어](reference.ko.md)

# Reference

## CLI commands

| Command | Description |
|---------|-------------|
| `ctxflow start <description>` | Create a new task and begin working |
| `ctxflow join <task-id>` | Join an existing active task |
| `ctxflow list` | List all active tasks and participants |
| `ctxflow status` | Show daemon and session status |
| `ctxflow stop` | Stop your current task |
| `ctxflow stop --session <id>` | Stop a specific session |
| `ctxflow cleanup` | Remove disconnected workers and done tasks |
| `ctxflow diff <teammate> [paths...]` | Show a teammate's uncommitted changes |
| `ctxflow apply <teammate> [paths...]` | Apply a teammate's uncommitted changes to your working tree, unchanged |
| `ctxflow resolve` | After a conflicted `git merge`, re-merge files against the teammate versions applied with `ctxflow apply` on either branch being merged. Works in any clone of the repository, with or without a ctxflow session |
| `ctxflow init [--marketplace <owner/repo>]` | Set the repository up for the team: writes `.claude/settings.json`, `ctxflow.config.json` and a `.gitignore` entry. Must run inside a git repository; warns if it has no remote or `user.name` is unset |
| `ctxflow debug-hooks` | Verify hook setup and preview injected context |

Claude runs these through its Bash tool: the plugin puts `ctxflow` first on that tool's `PATH` when a session starts, ahead of any older global install. To run one yourself, type it after `!` in Claude Code, or use the `/ctxflow:*` slash commands. Run from a subdirectory, the commands still work on the git repository root.

## Internal commands (used by hooks)

| Command | Description |
|---------|-------------|
| `ctxflow context --format <hook\|text>` | Generate context output |
| `ctxflow on-edit --file <path>` | Record a file change |
| `ctxflow on-session-start` | Give a joined Claude session its context, or ask Claude to join in a team repo. It binds nothing: `start` and `join` do that |
| `ctxflow on-session-end` | Mark worker as idle |

## Identity

Teammates see each worker by `git config user.name` in their clone. Set it before Claude joins; ctxflow stops with a message if it is empty.

A clone has one ctxflow session per person. `ctxflow start` refuses a second one and points at `ctxflow join <task-id>`. A new Claude session in the same clone (after `/clear`, or in another window) runs that to attach to the running session; its ID is bound to it in `.ctxflow/bindings/`. To work on two tasks at once, use a second clone or a git worktree.

## Configuration

`ctxflow.config.json` in the project root marks a team repository: when it exists, a Claude session that hasn't joined is asked to join on its first request. `ctxflow init` creates it empty (`{}`). It can also override these defaults:

```json
{
  "syncIntervalMs": 5000,
  "inactiveThresholdMs": 60000,
  "maxFilesTouched": 50,
  "pushMaxRetries": 3,
  "pushRetryBaseMs": 500,
  "conflictWindowMs": 7200000,
  "heartbeatIntervalMs": 20000,
  "maxSyncCommits": 200,
  "shareChanges": true
}
```

`shareChanges: false` stops publishing your uncommitted diff; teammates then only see your notes and file list.

Changes are picked up automatically without restarting the daemon.
