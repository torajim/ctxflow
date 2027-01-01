[← Back to README](../README.md) · [한국어](how-it-works.ko.md)

# How ctxflow works

## Features

- **One-line install.** A Claude Code plugin with a bundled CLI: no npm, no build step.
- **Nothing to learn.** Commit one settings file and every teammate's Claude joins ctxflow by itself on their first request.
- **Zero config.** Detects the git remote, creates the sync channel and starts syncing on first use.
- **One session per person per clone.** A clone has one ctxflow session, under your `git config user.name`. Every Claude session in that clone (after `/clear`, or in a second window) attaches to it with `ctxflow join`. To work on two tasks at once, use a second clone or a git worktree.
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

## Sharing Code and Resolving Conflicts

ctxflow keeps code conflicts small in three steps:

1. **Share.** Each worker's uncommitted diff against the shared base (where their branch left the default branch) is published as `changes/{session-id}.patch`. Teammates read it with `ctxflow diff <teammate>`, and before Claude edits a file it is shown the teammates' changes to that file.
2. **Apply.** `ctxflow apply <teammate>` puts that teammate's lines into your working tree unchanged, file by file, and records exactly which version it applied (`applied/{session-id}.json`, synced on the `ctxflow` branch). Identical lines on two branches merge cleanly in git.
3. **Resolve.** If you then had to change one of those lines too (say, add a parameter to a signature the teammate just changed), git still conflicts at merge time, because it compares both branches with the old common ancestor. After a conflicted `git merge`, `ctxflow resolve` re-merges each conflicted file using the recorded teammate version as the merge base (`git merge-file`). A file is resolved only if that merge is completely clean; otherwise it is left exactly as git left it.

### With three or more workers

Nothing in the design is limited to two people. Every worker publishes their own diff, every `apply` adds a record, and `resolve` looks at the records of every worker whose branch is part of the merge. This is the behavior, checked with three workers (Stefano, Jimin, Minsu) on the same line of one file:

| Situation | What happens |
|---|---|
| Conflict warning | One warning per file, listing every live worker who edited it within `conflictWindowMs`. |
| **Chain:** Jimin applies Stefano's code and extends it, Minsu applies Jimin's and extends it further | Works. Jimin's diff is taken against the shared base, so it already contains Stefano's lines: Minsu applies **only Jimin's**. Merging the three branches in order, `resolve` settles the conflict on the second merge and again on the third. |
| **Fan-out:** Jimin and Minsu both apply Stefano's code, then each change the same line differently | `resolve` leaves the conflict to you, as it should: relative to Stefano's version, Jimin and Minsu really did change the same line in different ways. |
| Applying two teammates who each changed the file, on nearby lines | The second `apply` fails for that file (each diff is against the shared base, not against the other teammate's version) and nothing is changed. Merge those two by hand, or ask one teammate to apply the other's code first and then apply theirs only. |
| Applying Stefano's code, then Jimin's code that already includes it | The second `apply` fails for that file. Apply only the most recent link in the chain (Jimin's): it already contains Stefano's lines. |
| Several records for one file | Only records from the two branches being merged count. They are tried newest first; the first one that gives a completely clean merge is used. |

**Only records from the branches being merged are used.** Each record names the branch its applier was on, and `resolve` uses a record only when that branch is one side of the merge: the branch checked out, the branch being merged in (`origin/b` matches a record made on `b`), or the branch named in the merge message for `git pull <url> <branch>`. During a rebase, the branch being replayed counts. Without this, a record could be used for a branch that never applied that code: if Jimin applied Stefano's code but Minsu never did and rewrote the same line, merging Stefano and then Minsu would "cleanly" take Minsu's file and drop Stefano's lines. Now that conflict is left for you to merge. Records made on a detached HEAD, or by ctxflow before this change, have no branch and are not used: apply again to record one.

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
