---
description: Join a teammate's active ctxflow task
argument-hint: "[task id or words from the task]"
allowed-tools: Bash(ctxflow:*)
---

Join an existing ctxflow task for this Claude session.

1. Run `ctxflow list` to see the active tasks.
2. Pick the task that matches `$ARGUMENTS` (an id or words from its description). If `$ARGUMENTS` is empty and there is exactly one active task, pick it. If it is still unclear, show the list and ask the user which one, then stop.
3. Run `ctxflow join <task-id>` and confirm in one line.

Task: $ARGUMENTS
