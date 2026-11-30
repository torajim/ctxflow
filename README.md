<p align="center">
  <img src="docs/assets/ctxflow-hero.svg" alt="ctxflow - context flows, teams converge" width="720" />
</p>

<p align="center">
  <strong>Real-time LLM context synchronization for collaborative vibe coding</strong>
</p>

<p align="center">
  <a href="README.ko.md">한국어</a> · <a href="LICENSE">MIT License</a>
</p>

---

When multiple developers vibe-code on the same project with LLM assistants, each assistant's context inevitably **diverges** — leading to conflicting approaches, duplicated work, and unmergeable code.

**ctxflow** solves this by synchronizing context across all workers in real time through a git orphan branch. Every LLM assistant automatically sees what others are working on, what decisions they've made, and where potential conflicts lie.

## See It in Action

Three everyday situations on a small team app ([`demo/teamtodo`](demo/teamtodo): an HTTP API, SQLite and a web client). In each one, Stefano and Jimin work in **separate clones**, each with their own Claude Code session, on two branches that a lead merges at the end. Neither side commits, pushes or pulls while working.

We ran every scenario twice with the same prompts: once with plain git, once with ctxflow. Everything below is a real, unedited capture from those runs.

| Situation | Plain git | With ctxflow |
|---|---|---|
| 1. Backend moves login from cookies to JWT while the web client is being written | Merges cleanly. **Login is broken**: every call after login gets `401` | Client was written for JWT on top of Stefano's code. Login works, 6 of 6 tests pass |
| 2. One person renames a DB column while another writes a report on that table | Merges cleanly. **The report crashes**: `no such column: t.user_id` | Report is built on the renamed column. No fallback code, 6 of 6 tests pass |
| 3. Both add rate limiting to the same API | **4 files in conflict**, including two competing rate limiter modules | Separate modules. The one line both had to change is settled by `ctxflow resolve`; 16 of 16 tests pass |

What makes the difference is that each Claude sees its teammate's **uncommitted code**, not just their notes. ctxflow shares each worker's diff, tells Claude the branches will be merged, and gives it `ctxflow diff` and `ctxflow apply` to read that code and build on it unchanged. Identical changes merge cleanly in git, and where both sides had to edit the same line, ctxflow remembers which version was applied so `ctxflow resolve` can finish the merge.

### 1. Auth contract change: cookies → JWT

Stefano switches the API from a session cookie to JWT `Bearer` tokens for an upcoming mobile app. Then Jimin asks Claude to write the web client, "based on how the server in `src/` handles auth". Jimin's checkout still has the cookie server.

**Plain git.** Jimin's Claude reads the cookie code and builds a cookie client. Git sees two unrelated files and merges without a word. The bug shows up only when someone logs in:

<p align="center"><img src="docs/assets/screenshots/scenarios/s1-plain-lead.png" alt="After merging, git reports no conflicts but the web client gets 401 and tests fail" width="820" /></p>

**With ctxflow.** Jimin's Claude sees Stefano's uncommitted switch to JWT, applies it unchanged and writes the client against it:

<p align="center"><img src="docs/assets/screenshots/scenarios/s1-ctx-jimin.png" alt="Jimin's Claude explains it wrote the client for JWT because stefano's uncommitted changes switch to it, and applied them with ctxflow apply" width="820" /></p>

<p align="center"><img src="docs/assets/screenshots/scenarios/s1-ctx-lead.png" alt="After merging, the web client logs in and loads todos, and all tests pass" width="820" /></p>

### 2. Schema change: `user_id` → `owner_id`

Stefano renames `todos.user_id` to `owner_id` (with a migration). Then Jimin asks for a weekly completion report written as one SQL query over `users` and `todos`.

**Plain git.** The report is written against `user_id`, which no longer exists after the merge:

<p align="center"><img src="docs/assets/screenshots/scenarios/s2-plain-lead.png" alt="After merging, the weekly report fails with no such column: t.user_id" width="820" /></p>

**With ctxflow.** Jimin's Claude brings the rename into its checkout with `ctxflow apply`, so the report and its tests run against the real schema, with no code for the old column:

<p align="center"><img src="docs/assets/screenshots/scenarios/s2-ctx-jimin.png" alt="Jimin's Claude says it copied stefano's rename unchanged with ctxflow apply and added nothing for the old user_id name" width="820" /></p>

<p align="center"><img src="docs/assets/screenshots/scenarios/s2-ctx-lead.png" alt="After merging, the weekly report runs and all 6 tests pass" width="820" /></p>

### 3. Duplicate work: rate limiting

A security review asks Stefano to rate-limit failed logins. The same day, Jimin is asked to add API-wide rate limiting before opening the API to partners.

**Plain git.** Both Claudes create `src/rateLimit.js` with different designs and both rewire `src/server.js`:

<p align="center"><img src="docs/assets/screenshots/scenarios/s3-plain-lead.png" alt="git merge reports conflicts in README.md, src/rateLimit.js, src/server.js and test/rateLimit.test.js" width="820" /></p>

**With ctxflow.** Jimin's Claude reads Stefano's limiter, keeps its own in a separate module and builds on Stefano's `createServer` options. Adding its option meant changing one line Stefano had changed too, and it said so:

<p align="center"><img src="docs/assets/screenshots/scenarios/s3-ctx-jimin.png" alt="Jimin's Claude explains it applied stefano's work, left his lines alone except the createServer signature, and that ctxflow resolve should settle that line" width="820" /></p>

Git still stops on that line, because it compares both branches with the old code. `ctxflow resolve` merges it again against the version Jimin applied, where only Jimin's edit remains:

<p align="center"><img src="docs/assets/screenshots/scenarios/s3-ctx-lead.png" alt="git merge reports one conflict in src/server.js, ctxflow resolve resolves it, and all 16 tests pass" width="820" /></p>

Nobody sent a message in any of these runs. To reproduce them, see [`demo/scenarios`](demo/scenarios). The [Demo Walkthrough](#demo-walkthrough) below is a shorter single-folder version.

## Features

- **One-line install.** A Claude Code plugin with a bundled CLI: no npm, no build step.
- **Nothing to learn.** Commit one settings file and every teammate's Claude joins ctxflow by itself on their first request.
- **Zero config.** Detects the git remote, creates the sync channel and starts syncing on first use.
- **Session-based.** Each terminal session gets its own session ID — even the same user can run multiple tasks simultaneously.
- **Local-first.** Works offline, syncs when network is available.
- **No merge conflicts by design.** Each worker writes only to their own files (keyed by session ID) — structural conflict elimination.
- **Teammates' code, not just their notes.** Each worker's uncommitted diff is shared too. Claude reads it with `ctxflow diff`, builds on it with `ctxflow apply`, and sees a teammate's changes to a file right before it edits that file.
- **Merge-aware.** Claude is told the branches will be merged, so it writes for the merged result instead of hedging against code it can't see. `ctxflow resolve` settles conflicts on lines both sides had to change.
- **Adaptive context injection.** Summaries when things are calm, detailed warnings when file overlaps are detected.
- **Background daemon.** Configurable sync loop (default 5s) with heartbeat, invisible to the user.
- **Security hardened.** Path traversal protection, input size limits, atomic file operations, and lock staleness detection.

## How It Works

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

## Getting Started

ctxflow ships as a **Claude Code plugin**. You install it once, and from then on Claude runs ctxflow for you: nobody on the team has to learn its commands.

### Prerequisites

- **Claude Code** 2.1.292+ (for the one-line install below)
- **Node.js** 22.12+ on your `PATH` (the plugin runs a bundled script with `node`)
- **Git** with a configured remote (GitHub, GitLab, etc.)

### 1. Install the plugin (once per machine)

```bash
claude plugin install ctxflow --marketplace torajim/ctxflow
```

Or inside Claude Code: `/plugin install ctxflow --marketplace torajim/ctxflow`. On older versions, run `/plugin marketplace add torajim/ctxflow` and then `/plugin install ctxflow@ctxflow`.

The plugin brings the hooks that share context, the `ctxflow` command (on Claude's `PATH`), `/ctxflow:*` slash commands, and a skill that tells Claude when to use them. It needs no `npm install`. In repositories that don't use ctxflow, its hooks do nothing.

### 2. Set up the repository (once per team)

In Claude Code, run `/ctxflow:init` (or `ctxflow init` in a terminal). It writes three files. Commit and push them:

| File | What it does |
|------|--------------|
| `.claude/settings.json` | Declares the ctxflow marketplace, turns the plugin on for this repo, and lets Claude run `ctxflow` without asking each time |
| `ctxflow.config.json` | Marks the repo as a ctxflow team repo (also holds optional [settings](#configuration)) |
| `.gitignore` | Keeps local `.ctxflow/` state out of git |

### 3. Just work

Each teammate clones the repo, installs the plugin (step 1) if they haven't, runs `claude`, and trusts the folder. That's it. When they give Claude their first request that changes code, Claude joins ctxflow on its own.

From a real run (abridged), where Jimin asks for a web client while Stefano's Claude is switching the API to JWT in another clone:

```
❯ Build the web client in client/api.js ... Base it on how the server in src/ handles auth.

● Joining ctxflow first, as the repository requires.
● Bash(ctxflow list ...)
● A teammate (stefano) is actively replacing the `sid` cookie with JWT bearer tokens, which is
  exactly what this client depends on. Let me check their notes for the new interface.
● Bash(ctxflow start "Build web client client/api.js (login/getMe/listTodos/addTodo/toggleTodo) + test" ...)
  ...
● I didn't base it on how src/ handles auth today. When I joined ctxflow (task _Dus5DiuYC), I saw
  that stefano is in the middle of replacing the sid session cookie with JWT tokens. ...
```

Claude joins a teammate's task when the request continues it, and starts a new one otherwise. It writes a short note on its approach to `.ctxflow/context/<session-id>.md`, and from then on it sees every teammate's task, notes and recently edited files with each prompt and before each tool call:

```
[ctxflow] collaboration status:
- jimin: "User profile API" | Using Drizzle ORM, building REST endpoints
  recent: src/api/users.ts (+CRUD endpoints), src/db/schema.ts (+users table)
```

When two people edit the same file, the summary turns into a detailed warning:

```
  ⚠ conflict: src/types/index.ts (stefano, jimin)
```

### Slash commands

You rarely need these, since Claude runs ctxflow itself. They're there when you want to steer it:

| Command | What it does |
|---------|--------------|
| `/ctxflow:start <what you're doing>` | Start a task for this session |
| `/ctxflow:join [task]` | Join a teammate's active task |
| `/ctxflow:status` | Who is working on what, and whether sync works |
| `/ctxflow:stop` | Leave the current task |
| `/ctxflow:resolve` | After a conflicted `git merge`, run `ctxflow resolve` and report what is left |
| `/ctxflow:init` | Set the repository up for the team (step 2) |

### Updating and removing

```bash
claude plugin marketplace update ctxflow && claude plugin update ctxflow@ctxflow   # update
claude plugin uninstall ctxflow@ctxflow                                            # remove
```

### Without the plugin

Use the npm CLI if you run another agent, or want ctxflow in a terminal outside Claude Code:

```bash
git clone https://github.com/torajim/ctxflow.git
cd ctxflow && npm install && npm run build && npm link
```

Then start a session before launching Claude in each terminal:

```bash
cd my-project
ctxflow start "Implement JWT auth middleware"   # or `ctxflow` to pick a task interactively
claude
```

Without the plugin, `ctxflow start` and `ctxflow join` install the hooks into `.claude/settings.local.json`. If the plugin is enabled, they leave that file alone (and remove hooks an earlier npm install wrote there), so hooks never run twice. Each new Claude session claims the most recently started ctxflow session that no other Claude session has claimed yet; to pin one, `export CTXFLOW_SESSION=<session-id>` before launching `claude`. Remove the CLI with `npm unlink -g ctxflow`.

## Demo Walkthrough

A fully reproducible demo you can run locally with two terminals. No external server needed — we use a local bare git repo as the remote.

### Setup

```bash
# Create a bare repo to act as the remote
git init --bare /tmp/ctxflow-demo-remote.git

# Create the project
mkdir /tmp/ctxflow-demo && cd /tmp/ctxflow-demo
git init
git remote add origin /tmp/ctxflow-demo-remote.git
echo '# ctxflow demo' > README.md
git add README.md && git commit -m "init"
git push -u origin main
```

Turn ctxflow on for the repo: open `claude` in `/tmp/ctxflow-demo`, run `/ctxflow:init`, exit, and commit what it wrote (with the npm CLI, `ctxflow init` does the same):

```bash
git add -A && git commit -m "Use ctxflow" && git push
```

Both terminals below work in this one folder. `CTXFLOW_WORKER` gives each a different name; in a real team, everyone has their own clone and `git config user.name`.

### Terminal 1 — Stefano

```bash
cd /tmp/ctxflow-demo
CTXFLOW_WORKER="stefano" claude
```

Trust the folder, then give Claude this exact prompt. Claude starts a ctxflow task for it before writing any code:

```
Create a simple Todo utility in TypeScript (plain .ts files, no dependencies):
1. src/types.ts — export a Todo interface with fields: id (string), title (string), completed (boolean)
2. src/store.ts — export a TodoStore class with methods: add(title: string): Todo, list(): Todo[], toggle(id: string): void. Use an array as in-memory storage and Math.random().toString(36).slice(2) for IDs.
```

Wait for Claude to finish creating both files.

### Terminal 2 — Jimin

Open a **new terminal**:

```bash
cd /tmp/ctxflow-demo
CTXFLOW_WORKER="jimin" claude
```

Now give Claude this prompt. Claude lists the active tasks, sees Stefano's, and joins or starts its own:

```
Create a Todo formatter in TypeScript:
1. src/types.ts — ensure a Todo interface exists with id, title, completed fields
2. src/formatter.ts — export formatTodo(todo: Todo): string that returns "[ ] title" or "[x] title", and formatList(todos: Todo[]): string that formats all todos with line numbering.
```

### What you'll see

These messages are injected into **Claude's context** via hooks — Claude (the LLM) sees them automatically with every prompt and before every tool use, but they are **not displayed in the terminal**. To verify:

- **Preview what's being injected:** run `ctxflow debug-hooks` in any terminal
- **Confirm Claude received it:** ask Claude "Do you see any ctxflow collaboration context?"

<p align="center"><img src="docs/assets/screenshots/4-injected-context.png" alt="ctxflow debug-hooks output showing jimin's approach notes, recent files, and a conflict warning on src/types.ts" width="820" /></p>

To see exactly what your Claude is being told, run `ctxflow debug-hooks`. Above is Stefano's view after Jimin also created a placeholder `src/types.ts`: Jimin's approach notes, recent files, and the overlap warning.

**Context sharing** — When Worker B's Claude uses any tool, it receives:

```
[ctxflow] collaboration status:
- stefano: "Build a shared Todo utility library"
  recent: src/types.ts (+modified types.ts), src/store.ts (+modified store.ts)

[ctxflow] When making key architectural decisions or changing your approach,
please update .ctxflow/context/<session-id>.md with a brief summary.
```

Worker B's Claude knows that `src/types.ts` already exists with a `Todo` interface, and can reuse it instead of redefining it.

**Conflict detection** — When both workers touch `src/types.ts`, ctxflow warns:

```
[ctxflow] collaboration status:
- jimin: "Build a shared Todo utility library"
  recent: src/types.ts (+modified types.ts), src/formatter.ts (+modified formatter.ts)
  ⚠ conflict: src/types.ts (stefano, jimin)
```

This is the core value: without ctxflow, Worker B's Claude would blindly overwrite or duplicate the interface. With ctxflow, it sees the overlap and coordinates.

### Check status

You can run this from any terminal, or ask Claude to run it via the Bash tool:

```bash
ctxflow status
```

```
ctxflow status

  Daemon: running
  Sync: ok (just now)
  Sessions: 2
    <session-A> (stefano) - working - "Build a shared Todo utility library"
    <session-B> (jimin) - working - "Build a shared Todo utility library"
```

### Cleanup

```bash
# Stop sessions (in each terminal, or specify --session)
ctxflow stop --session <session-id>

# Remove stale data
ctxflow cleanup

# Delete demo files
rm -rf /tmp/ctxflow-demo /tmp/ctxflow-demo-remote.git
```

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

## CLI Reference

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

### Internal commands (used by hooks)

| Command | Description |
|---------|-------------|
| `ctxflow context --format <hook\|text>` | Generate context output |
| `ctxflow on-edit --file <path>` | Record a file change |
| `ctxflow on-session-start` | Bind a new Claude session to its ctxflow session, or ask Claude to join in a team repo |
| `ctxflow on-session-end` | Mark worker as idle |

### Environment Variables

| Variable | Description |
|----------|-------------|
| `CTXFLOW_WORKER` | Override worker name (defaults to `git config user.name`). Useful when running multiple terminals in the same repo. |
| `CTXFLOW_SESSION` | Current session ID. Auto-detected per Claude Code session (see `.ctxflow/bindings/`), falling back to `.ctxflow/current-session`. Set manually only if you need to override. |

### Configuration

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
| Daemon crash | `ctxflow start` auto-restarts it | Automatic |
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

## Development

```bash
npm install          # install dependencies
npm run build        # compile TypeScript to dist/ and bundle the plugin CLI
npm test             # run tests (vitest)
npm run dev          # watch mode
```

The repository is also the plugin marketplace:

```
.claude-plugin/marketplace.json    # marketplace "ctxflow", lists ./plugin
plugin/
├── .claude-plugin/plugin.json
├── bin/ctxflow                    # launcher, on the Bash tool's PATH
├── lib/ctxflow.mjs                # src/ bundled with its dependencies (generated)
├── hooks/hooks.json               # SessionStart, UserPromptSubmit, PreToolUse, PostToolUse, Stop
├── commands/                      # /ctxflow:start, join, status, stop, resolve, init
└── skills/team-context/SKILL.md   # when Claude should join, read and write shared context
```

`plugin/lib/ctxflow.mjs` and `dist/` are committed, because the plugin installs straight from git. Run `npm run build` after changing `src/`; a test fails if the bundle is out of date. To try a local checkout, `claude plugin marketplace add ./` from the repository root and install `ctxflow@ctxflow`.

## License

This project is licensed under the [MIT License](LICENSE).

Copyright (c) 2025 Stefano Jang
