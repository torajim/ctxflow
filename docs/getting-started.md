[← Back to README](../README.md) · [한국어](getting-started.ko.md)

# Getting started

ctxflow ships as a **Claude Code plugin**. You install it once, and from then on Claude runs ctxflow for you: nobody on the team has to learn its commands.

## Prerequisites

- **Claude Code** 2.1.292+ (for the one-line install below)
- **Node.js** 22.12+ on your `PATH` (the plugin runs a bundled script with `node`)
- **Git**, and a **git repository with a remote** (GitHub, GitLab, a shared bare repo...) that every teammate can push to. ctxflow syncs through that remote, so it does not work in a plain folder
- **`git config user.name`** set in each clone: teammates see you by that name

The whole order, for the person setting up the repository:

1. Remove an old ctxflow CLI, if any ([step 0](#0-remove-an-old-ctxflow-cli))
2. Install the plugin and restart Claude Code ([step 1](#1-install-the-plugin-once-per-machine))
3. Make sure the folder is a git repository with a remote, and set `user.name` ([step 2](#2-prepare-the-git-repository))
4. Run `/ctxflow:init`, then commit and push what it writes ([step 3](#3-set-up-the-repository-once-per-team))

Teammates do steps 0 to 2 (cloning the team repository in step 2), then [just work](#4-just-work).

## 0. Remove an old ctxflow CLI

Before it became a plugin, ctxflow was a command you installed with `npm install -g` or `npm link` (for example into `/opt/homebrew/bin` or `/usr/local/bin`). Check whether you still have one:

```bash
type -a ctxflow
```

If that prints a path, remove it:

```bash
npm uninstall -g ctxflow
type -a ctxflow        # should print nothing ("not found")
```

If the path is still there (it was installed with another Node or copied by hand), delete the file it prints, for example `rm /opt/homebrew/bin/ctxflow`.

The plugin runs its own copy of ctxflow regardless: when a Claude session starts, it puts its own `ctxflow` first on Claude's `PATH`, and it warns you when it finds another one. Removing the old one keeps your own terminal from running it.

## 1. Install the plugin (once per machine)

```bash
claude plugin install ctxflow --marketplace torajim/ctxflow
```

Or inside Claude Code: `/plugin install ctxflow --marketplace torajim/ctxflow`. On older versions, run `/plugin marketplace add torajim/ctxflow` and then `/plugin install ctxflow@ctxflow`.

The plugin brings the hooks that share context, the `ctxflow` command (on Claude's `PATH`), `/ctxflow:*` slash commands, and a skill that tells Claude when to use them. It needs no `npm install`. In repositories that don't use ctxflow, its hooks do nothing.

If Claude Code was already running, quit it and start it again so the plugin loads.

## 2. Prepare the git repository

ctxflow keeps its shared state on a `ctxflow` branch of the repository's remote, so the folder has to be a git repository with a remote:

- **Joining an existing team repository**: clone it, and work in the clone.
- **Starting a new one**: create an empty repository on GitHub/GitLab first, then in your project folder:
  ```bash
  git init
  git remote add origin <url of the empty repository>
  ```

In either case set the name teammates will see you by, if git doesn't know it yet:

```bash
git config user.name "<your name>"
```

## 3. Set up the repository (once per team)

Start Claude Code in the repository's folder (`cd` there, then `claude`), trust the folder, and run `/ctxflow:init`. It writes three files. Commit and push them:

| File | What it does |
|------|--------------|
| `.claude/settings.json` | Declares the ctxflow marketplace, turns the plugin on for this repo, and lets Claude run `ctxflow` without asking each time |
| `ctxflow.config.json` | Marks the repo as a ctxflow team repo (also holds optional [settings](reference.md#configuration)) |
| `.gitignore` | Keeps local `.ctxflow/` state out of git |

```bash
git add .claude/settings.json ctxflow.config.json .gitignore
git commit -m "Use ctxflow"
git push -u origin HEAD
```

If the folder isn't a git repository, `/ctxflow:init` stops and writes nothing; do step 2 and run it again. If the repository has no remote or `user.name` isn't set, it still writes the files but warns you, because nobody can join until both are there.

## 4. Just work

Each teammate does steps 0 to 2 (cloning the repo), runs `claude` in their clone, and trusts the folder. That's it. When they give Claude their first request that changes code, Claude joins ctxflow on its own, under their `git config user.name`.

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
| `/ctxflow:init` | Set the repository up for the team (step 3) |

## Troubleshooting

| What you see | What to do |
|---|---|
| `ctxflow init` fails with `error: too many arguments`, or `ctxflow --help` has no `init` | An old ctxflow CLI is answering. Do [step 0](#0-remove-an-old-ctxflow-cli), update the plugin (below), and restart Claude Code |
| A message at session start: "another ctxflow is on your PATH" | Same: remove the old CLI ([step 0](#0-remove-an-old-ctxflow-cli)). Claude already uses the plugin's copy in the meantime |
| `/ctxflow:init` says "Not a git repository" | Do [step 2](#2-prepare-the-git-repository), then run it again |
| `ctxflow needs a git repository with a remote` when Claude joins | Add the remote: `git remote add origin <url>` |
| `git user.name is not set` | `git config user.name "<your name>"` |

## Updating and removing

```bash
claude plugin marketplace update ctxflow && claude plugin update ctxflow@ctxflow   # update
claude plugin uninstall ctxflow@ctxflow                                            # remove
```

Restart Claude Code after updating.
