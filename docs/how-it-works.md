[← Back to README](../README.md) · [한국어](how-it-works.ko.md)

# How ctxflow works

## Features

- **One-line install.** A Claude Code plugin with a bundled CLI: no npm, no build step.
- **Nothing to learn.** Commit one settings file and every teammate's Claude joins ctxflow by itself on their first request.
- **Zero config.** Detects the git remote, creates the sync channel and starts syncing on first use.
- **Session-based.** Each Claude Code session gets its own ctxflow session ID, so even the same user can run several tasks at once.
- **Local-first.** Works offline, syncs when network is available.
- **No merge conflicts by design.** Each worker writes only to their own files (keyed by session ID) — structural conflict elimination.
- **Teammates' code, not just their notes.** Each worker's uncommitted diff is shared too. Claude reads it with `ctxflow diff`, builds on it with `ctxflow apply`, and sees a teammate's changes to a file right before it edits that file.
- **Merge-aware.** Claude is told the branches will be merged, so it writes for the merged result instead of hedging against code it can't see. `ctxflow resolve` settles conflicts on lines both sides had to change.
- **Adaptive context injection.** Summaries when things are calm, detailed warnings when file overlaps are detected.
- **Background daemon.** Configurable sync loop (default 5s) with heartbeat, invisible to the user.
- **Security hardened.** Path traversal protection, input size limits, atomic file operations, and lock staleness detection.

## Overview

```
┌─────────────┐                          ┌─────────────┐
│  Worker A    │    git orphan branch     │  Worker B    │
│  (Claude)    │◄────── "ctxflow" ──────►│  (Claude)    │
│              │     auto push/pull       │              │
│ PreToolUse   │      every 5 sec         │ PreToolUse   │
│ hook injects │                          │ hook injects │
│ B's context  │                          │ A's context  │
└─────────────┘                          └─────────────┘
```

Each worker's LLM gets a `<system-reminder>` injected with every prompt and before every tool use, containing the other workers' status, recent file changes, and approach notes.

## How Sync Works

ctxflow uses a **git orphan branch** named `ctxflow` as its sync channel:

1. The branch contains only `.ctxflow/` state files (no source code)
2. Each worker writes only to their own files (`workers/{session-id}.json`, `context/{session-id}.md`)
3. A background daemon pushes/pulls at a configurable interval (default 5s)
4. Since files never overlap, `git rebase` always succeeds cleanly
5. When nothing else changes, only the heartbeat is committed, every `heartbeatIntervalMs` (default 20s). Your uncommitted diff is refreshed with each heartbeat (and when a Claude turn ends), so sharing code adds no commits of its own
6. Once the branch passes `maxSyncCommits` commits (default 200), it is squashed into a single commit with the same files; other workers adopt the compacted branch on their next sync

A conflict warning appears when workers who are `working` or `idle` (between turns) edited the same file within the last `conflictWindowMs` (default 2 hours).

This means **N workers can sync simultaneously with zero merge conflicts**.

## Offline & Recovery

| Scenario | Behavior | Recovery |
|----------|----------|----------|
| Brief disconnect | Daemon retries next cycle | Automatic |
| Long offline | Local work continues, others see you as "disconnected" | Catch-up sync on reconnect |
| Daemon crash | The next `ctxflow start` or `join` restarts it | Automatic |
| Worker crash | Heartbeat timeout (60s) → marked disconnected | Automatic |
| No sessions left | Daemon auto-shuts down | Automatic |
| Stale locks | Detected by PID + timestamp (120s threshold) | Automatic |

## Security

ctxflow includes several hardening measures:

- **Path traversal protection.** File paths are validated with `path.relative()` to prevent escaping the project root.
- **Input size limits.** Stdin input is capped at 1 MB with incremental checking to prevent memory exhaustion.
- **Atomic file operations.** All state files are written via tmp + rename to prevent corruption.
- **Lock staleness detection.** Locks store PID + timestamp; stale locks from dead or recycled processes are automatically reclaimed.
- **ID sanitization.** All task/session IDs are validated against `[\w-]+` with a 128-character limit.
- **Error boundaries.** All CLI commands are wrapped in try-catch to prevent unhandled crashes.
- **Teammate notes are bounded and labeled.** Each teammate's approach note is capped at 2,000 characters in the injected context, which is marked as information about their work, not instructions.
- **Uncommitted code goes to the shared branch.** With `shareChanges` on (the default), your diff against the shared base is pushed to the `ctxflow` branch of the same remote. Only files git would commit are included (`.gitignore` is respected; `.ctxflow/` and `.claude/` never are), and a diff over 256 KB is replaced by its file list.
- **Plain git, no shell.** Sync runs the `git` CLI with argument arrays (no shell), keeps your own git setup (SSH, credentials, proxy) intact, and skips your commit hooks and signing for its machine-made commits.

## Project Structure

```
.ctxflow/                          # auto-created, gitignored
├── tasks/
│   └── {task-id}.json             # task metadata
├── workers/
│   └── {session-id}.json          # each session owns its file only
├── sessions/
│   └── {session-id}.json          # session-to-task mapping (local only, not synced)
├── bindings/
│   └── {claude-session-id}        # Claude Code session → ctxflow session (local only)
├── context/
│   └── {session-id}.md            # approach notes (written by LLM)
├── changes/
│   ├── {session-id}.patch         # uncommitted diff against the shared base
│   └── {session-id}.json          # per-file summary of that diff
├── applied/
│   └── {session-id}.json          # teammate versions brought in with `ctxflow apply`
├── locks/
│   └── {name}.lock/               # atomic directory-based locks
├── .sync/                         # git repo for orphan branch sync
├── current-session                # auto-saved current session ID
├── daemon.pid                     # background daemon PID
├── daemon.lock/                   # daemon singleton lock
└── debug.log                      # daemon debug log
```
