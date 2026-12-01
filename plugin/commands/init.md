---
description: Set this repository up so every teammate's Claude joins ctxflow automatically
allowed-tools: Bash(ctxflow:*), Bash(${CLAUDE_PLUGIN_ROOT}/bin/ctxflow:*), Bash(git status:*), Bash(git diff:*)
---

Run `${CLAUDE_PLUGIN_ROOT}/bin/ctxflow init` in the repository, by that full path, as its own Bash call. The full path makes sure the plugin's own ctxflow runs even if an older `ctxflow` is installed elsewhere on PATH. It writes `.claude/settings.json` (turns the ctxflow plugin on for everyone who opens the repo), `ctxflow.config.json` (marks this as a team repo) and a `.gitignore` entry.

If it fails, don't write those files by hand. Tell the user what it printed and what to do:
- "Not a git repository": ctxflow syncs through the repository's git remote, so it only works inside one. The user should run `/ctxflow:init` in their clone of the team repository, or, for a new repository, run `git init` and add the team's remote (`git remote add origin <url>`) first. Offer to run `git init` for them; do it only if they say yes.
- Anything else: show the error.

If it succeeded, show the user `git status --short` and the diff of `.claude/settings.json`, and pass on any warning it printed (no git remote yet, `git config user.name` not set). Then tell them to commit and push those files. Don't commit or push unless the user asks.

After that, a teammate only needs to clone the repo and run `claude`, trust the folder, and install the plugin when asked. Their Claude joins ctxflow by itself on their first request.
