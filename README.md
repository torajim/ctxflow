<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/ctxflow-logo-dark.svg" />
    <img src="docs/assets/ctxflow-logo-light.svg" alt="ctxflow - shared context for parallel Claude Code sessions" width="560" />
  </picture>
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

## Setup

You need Claude Code 2.1.292+, Node.js 22.12+ and git. Then, in this order:

1. **Remove an old ctxflow CLI**, if you installed one before ctxflow became a plugin (with `npm install -g` or `npm link`): run `npm uninstall -g ctxflow`, and check that `type -a ctxflow` prints nothing.
2. **Install the plugin** (once per machine), then restart any running Claude Code:
   ```bash
   claude plugin install ctxflow --marketplace torajim/ctxflow
   ```
3. **Use a git repository with a remote.** ctxflow syncs through the repository's remote, so the folder must be a git repo. Either clone the team repo, or for a new project create an empty repo on GitHub/GitLab and run `git init` and `git remote add origin <url>` in the folder. Set your name with `git config user.name "<your name>"`: teammates see you by it.
4. **Run `/ctxflow:init`** in Claude Code, started in the repository's folder (once per repository).
5. **Commit and push** the files it writes: `git add .claude/settings.json ctxflow.config.json .gitignore && git commit -m "Use ctxflow" && git push`

Each teammate then does steps 1 to 3 (clone the repo in step 3), runs `claude` in their clone and trusts the folder. Their Claude joins ctxflow by itself on their first request. Details and troubleshooting are in [Getting started](docs/getting-started.md).

## See it in action

Stefano and Jimin work in separate clones, each with their own Claude Code, on branches that are merged at the end. We ran three everyday situations twice with the same prompts, once with plain git and once with ctxflow:

| Situation | Plain git | With ctxflow |
|---|---|---|
| 1. Backend moves login from cookies to JWT while the web client is being written | Merges cleanly. **Login is broken**: every call after login gets `401` | Client was written for JWT on top of Stefano's code. Login works, 8 of 8 tests pass |
| 2. One person renames a DB column while another writes a report on that table | Merges cleanly. **The report crashes**: `no such column: t.user_id` | Report is built on the renamed column. No fallback code, 5 of 5 tests pass |
| 3. Both add rate limiting to the same API | **4 files in conflict**, including two competing rate limiter modules | Separate modules. The one line both had to change is settled by `/ctxflow:resolve`; 19 of 19 tests pass |


The difference: each Claude sees its teammate's **uncommitted code**, not just their notes, builds on it with `ctxflow apply`, and `/ctxflow:resolve` finishes merges where both sides changed the same line. Real, unedited captures of every run are in [See it in action](docs/scenarios.md).

## Documentation

- [Getting started](docs/getting-started.md): install, team setup, slash commands
- [See it in action](docs/scenarios.md): the three scenarios, step by step
- [How ctxflow works](docs/how-it-works.md): features, sync, offline recovery, security
- [Reference](docs/reference.md): CLI commands, identity, configuration
- [Development](docs/development.md): building, testing and the plugin layout

## License

[MIT](LICENSE). Copyright (c) 2025 Stefano Jang
