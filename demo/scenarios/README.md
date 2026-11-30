# Reproducing the README scenarios

The scenarios in [docs/scenarios.md](../../docs/scenarios.md) come from these runs. Each scenario was run twice with the same prompts: once with plain git and once with ctxflow.

- `../teamtodo/` — the starting app (copy it into a fresh repo; it has no dependencies, Node.js 22.12+)
- `prompts/s{1,2,3}-{stefano,jimin}.txt` — the exact prompts given to each Claude Code session
- `smoke/login.mjs`, `smoke/report.mjs` — the checks the lead runs after merging (scenarios 1 and 2)

## Steps (one scenario)

```bash
# 1. A shared remote holding the starting app
cp -r demo/teamtodo /tmp/teamtodo && cd /tmp/teamtodo
git init -b main && git add -A && git commit -m "TeamTodo"
git clone --bare /tmp/teamtodo /tmp/teamtodo-origin.git

# 2. Two clones, one branch each
for w in stefano jimin; do
  git clone /tmp/teamtodo-origin.git /tmp/tt-$w
  git -C /tmp/tt-$w checkout -b $w
done
```

With ctxflow, start a session in each clone before launching Claude (skip this for the plain-git run):

```bash
cd /tmp/tt-stefano && CTXFLOW_WORKER=stefano ctxflow start "Switch API auth from session cookies to JWT"
cd /tmp/tt-jimin   && CTXFLOW_WORKER=jimin   ctxflow start "Build the web API client"
```

3. Run `claude` in each clone. Give Stefano's prompt first and let it finish, then Jimin's.
4. Commit each clone's work on its branch (without `.ctxflow/` and `.claude/`) and push it.
5. As the lead, merge both branches and run the check:

```bash
git clone /tmp/teamtodo-origin.git /tmp/tt-lead && cd /tmp/tt-lead
cp <ctxflow>/demo/scenarios/smoke/login.mjs smoke.mjs     # report.mjs for scenario 2
git merge origin/stefano origin/jimin && JWT_SECRET=dev node smoke.mjs
```

Then run the tests (`JWT_SECRET=dev npm test`).

For scenario 3, merge the branches one after the other (`git merge origin/stefano && git merge origin/jimin`) and look at the conflicts. In the ctxflow run, `ctxflow resolve` then re-merges the conflicted files against the versions Jimin's Claude applied with `ctxflow apply`; it needs nothing but this clone, since it reads those records from the remote's `ctxflow` branch.

Results vary from run to run, since each Claude makes its own choices. The docs show one run of each, unedited.
