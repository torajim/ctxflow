# Reproducing the scenarios

The scenarios in [docs/scenarios.md](../../docs/scenarios.md) come from these runs. Each scenario was run twice with the same prompts: once in a plain git repository and once in a repository set up for ctxflow. Both runs use Claude Code the same way. The only difference is the ctxflow setup commit.

- `../teamtodo/`: the starting app (no dependencies, Node.js 22.12+)
- `prompts/s{1,2,3}-{stefano,jimin}.txt`: the exact prompts given to each Claude Code session
- `smoke/login.mjs`, `smoke/report.mjs`: the checks the lead runs after merging (scenarios 1 and 2)

You need the ctxflow plugin installed once on the machine:

```bash
claude plugin install ctxflow --marketplace torajim/ctxflow
```

## Steps (one scenario)

1. Create a shared remote holding the starting app.

   ```bash
   cp -r demo/teamtodo /tmp/teamtodo && cd /tmp/teamtodo
   git init -b main && git add -A && git commit -m "TeamTodo"
   ```

   For the ctxflow run, set the repository up for the team once. Run `claude` in `/tmp/teamtodo`, trust the folder, type `/ctxflow:init`, then commit what it wrote:

   ```bash
   git add -A && git commit -m "Use ctxflow"
   ```

   Skip this for the plain git run.

   ```bash
   git clone --bare /tmp/teamtodo /tmp/teamtodo-origin.git
   ```

2. Make two clones, one per teammate. Each has its own git name (that's how teammates see each other) and its own branch:

   ```bash
   for w in stefano jimin; do
     git clone /tmp/teamtodo-origin.git /tmp/tt-$w
     git -C /tmp/tt-$w config user.name $w
     git -C /tmp/tt-$w checkout -b $w
   done
   ```

3. Run `claude` in each clone and trust the folder. Give Stefano's prompt first and let it finish, then give Jimin's. Nothing else is typed: in the ctxflow run, each Claude joins ctxflow by itself on its first request.
4. Commit each clone's work on its branch and push it (`.ctxflow/` is ignored by git).
5. As the lead, merge both branches and run the check:

   ```bash
   git clone /tmp/teamtodo-origin.git /tmp/tt-lead && cd /tmp/tt-lead
   cp <ctxflow>/demo/scenarios/smoke/login.mjs smoke.mjs     # report.mjs for scenario 2
   git merge origin/stefano origin/jimin && JWT_SECRET=dev node smoke.mjs
   ```

   Then run the tests (`JWT_SECRET=dev npm test`).

For scenario 3, merge the branches one after the other (`git merge origin/stefano && git merge origin/jimin`) and look at the conflicts. In the ctxflow run, open `claude` in the lead's clone and type `/ctxflow:resolve`. It re-merges the conflicted files against the versions Jimin's Claude applied with `ctxflow apply`. The lead needs no ctxflow session for this, since those records come from the remote's `ctxflow` branch.

Results vary from run to run, since each Claude makes its own choices. The docs show one run of each, unedited.
