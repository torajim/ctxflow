[← Back to README](../README.md) · [한국어](reference.ko.md)

# Reference

## CLI commands

| Command | Description |
|---------|-------------|
| `ctxflow` | Interactive flow: show active tasks, join or create |
| `ctxflow start <description>` | Create a new task and begin working |
| `ctxflow join <task-id>` | Join an existing active task |
| `ctxflow list` | List all active tasks and participants |
| `ctxflow status` | Show daemon and session status |
| `ctxflow stop` | Stop your current task |
| `ctxflow stop --session <id>` | Stop a specific session |
| `ctxflow cleanup` | Remove disconnected workers and done tasks |
| `ctxflow diff <teammate> [paths...]` | Show a teammate's uncommitted changes |
| `ctxflow apply <teammate> [paths...]` | Apply a teammate's uncommitted changes to your working tree, unchanged |
| `ctxflow resolve` | After a conflicted `git merge`, re-merge files against the teammate versions applied with `ctxflow apply`. Works in any clone of the repository, with or without a ctxflow session |
| `ctxflow init [--marketplace <owner/repo>]` | Set the repository up for the team: writes `.claude/settings.json`, `ctxflow.config.json` and a `.gitignore` entry |
| `ctxflow debug-hooks` | Verify hook setup and preview injected context |

With the plugin, Claude runs these through its Bash tool (the plugin puts `ctxflow` on that tool's `PATH`). In your own terminal they are available only with the npm CLI.

## Internal commands (used by hooks)

| Command | Description |
|---------|-------------|
| `ctxflow context --format <hook\|text>` | Generate context output |
| `ctxflow on-edit --file <path>` | Record a file change |
| `ctxflow on-session-start` | Bind a new Claude session to its ctxflow session, or ask Claude to join in a team repo |
| `ctxflow on-session-end` | Mark worker as idle |

## Environment Variables

| Variable | Description |
|----------|-------------|
| `CTXFLOW_WORKER` | Override worker name (defaults to `git config user.name`). Useful when running multiple terminals in the same repo. |
| `CTXFLOW_SESSION` | Current session ID. Auto-detected per Claude Code session (see `.ctxflow/bindings/`), falling back to `.ctxflow/current-session`. Set manually only if you need to override. |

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
