---
description: Set this repository up so every teammate's Claude joins ctxflow automatically
allowed-tools: Bash(ctxflow:*), Bash(git status:*), Bash(git diff:*)
---

Run `ctxflow init` in the repository. It writes `.claude/settings.json` (turns the ctxflow plugin on for everyone who opens the repo), `ctxflow.config.json` (marks this as a team repo) and a `.gitignore` entry.

Show the user `git status --short` and the diff of `.claude/settings.json`, then tell them to commit and push those files. Don't commit or push unless the user asks.

After that, a teammate only needs to clone the repo and run `claude`, trust the folder, and install the plugin when asked. Their Claude joins ctxflow by itself on their first request.
