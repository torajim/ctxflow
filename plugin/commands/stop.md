---
description: Leave the current ctxflow task
allowed-tools: Bash(ctxflow:*)
---

Before leaving, if this session made decisions teammates should know about, make sure its notes file under `.ctxflow/context/` has a brief summary.

Then run `ctxflow stop`. If it lists several sessions, run `ctxflow status`, pick the one bound to this Claude session (ask the user if unclear), and run `ctxflow stop --session <id>`. Confirm in one line.
