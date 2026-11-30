[← Back to README](../README.md) · [한국어](getting-started.ko.md)

# Getting started

ctxflow ships as a **Claude Code plugin**. You install it once, and from then on Claude runs ctxflow for you: nobody on the team has to learn its commands.

## Prerequisites

- **Claude Code** 2.1.292+ (for the one-line install below)
- **Node.js** 22.12+ on your `PATH` (the plugin runs a bundled script with `node`)
- **Git** with a configured remote (GitHub, GitLab, etc.)

## 1. Install the plugin (once per machine)

```bash
claude plugin install ctxflow --marketplace torajim/ctxflow
```

Or inside Claude Code: `/plugin install ctxflow --marketplace torajim/ctxflow`. On older versions, run `/plugin marketplace add torajim/ctxflow` and then `/plugin install ctxflow@ctxflow`.

The plugin brings the hooks that share context, the `ctxflow` command (on Claude's `PATH`), `/ctxflow:*` slash commands, and a skill that tells Claude when to use them. It needs no `npm install`. In repositories that don't use ctxflow, its hooks do nothing.

## 2. Set up the repository (once per team)

In Claude Code, run `/ctxflow:init` (or `ctxflow init` in a terminal). It writes three files. Commit and push them:

| File | What it does |
|------|--------------|
| `.claude/settings.json` | Declares the ctxflow marketplace, turns the plugin on for this repo, and lets Claude run `ctxflow` without asking each time |
| `ctxflow.config.json` | Marks the repo as a ctxflow team repo (also holds optional [settings](reference.md#configuration)) |
| `.gitignore` | Keeps local `.ctxflow/` state out of git |

## 3. Just work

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

This context goes to Claude, not to your terminal. To see exactly what your Claude is being told, ask Claude to run `ctxflow debug-hooks`.

## Slash commands

You rarely need these, since Claude runs ctxflow itself. They're there when you want to steer it:

| Command | What it does |
|---------|--------------|
| `/ctxflow:start <what you're doing>` | Start a task for this session |
| `/ctxflow:join [task]` | Join a teammate's active task |
| `/ctxflow:status` | Who is working on what, and whether sync works |
| `/ctxflow:stop` | Leave the current task |
| `/ctxflow:resolve` | After a conflicted `git merge`, run `ctxflow resolve` and report what is left |
| `/ctxflow:init` | Set the repository up for the team (step 2) |

## Updating and removing

```bash
claude plugin marketplace update ctxflow && claude plugin update ctxflow@ctxflow   # update
claude plugin uninstall ctxflow@ctxflow                                            # remove
```

## Without the plugin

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
