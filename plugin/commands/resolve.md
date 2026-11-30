---
description: After a conflicted git merge, settle conflicts on code teammates shared through ctxflow
allowed-tools: Bash(ctxflow:*), Bash(git status:*), Bash(git diff:*)
---

Run `ctxflow resolve` in the repository after a `git merge` that stopped with conflicts. It re-merges each conflicted file against the teammate versions that were brought in with `ctxflow apply`, and it needs no ctxflow session.

Then run `git status --short` and tell the user which files it resolved and which still need a hand merge. For the ones left, show the conflict and suggest a resolution, but don't commit unless the user asks.
