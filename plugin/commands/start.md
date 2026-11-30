---
description: Start a ctxflow task so teammates' Claude sessions see what you're working on
argument-hint: "<what you're working on>"
allowed-tools: Bash(ctxflow:*)
---

Start a ctxflow session for this Claude session.

1. If `$ARGUMENTS` is empty, write a one-line summary of what the user is working on from the conversation so far. If there is nothing to go on, ask the user for one line and stop.
2. Run `ctxflow start "<description>"` with that description (quote it for the shell).
3. If it says the user is already in an active session, show that and suggest `/ctxflow:stop` first. Otherwise confirm in one line which task was started.

Description: $ARGUMENTS
