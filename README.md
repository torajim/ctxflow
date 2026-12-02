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

Stefano and Jimin work on a small team app ([`demo/teamtodo`](demo/teamtodo): an HTTP API, SQLite and a web client) in separate clones, each with their own Claude Code, on branches that a lead merges at the end. In every scenario Stefano's Claude gets its request first. While that work is still uncommitted, Jimin's Claude gets a request of its own. Nobody commits, pulls or sends a message in between, so Jimin's checkout still has the old code.

We ran each scenario twice with the same prompts, once with plain git and once with ctxflow. These are the exact prompts that were typed.

### 1. The backend moves login to JWT while the web client is being written

> **Stefano:** We're adding a mobile app, so cookie sessions have to go. Switch the API's auth from the `sid` session cookie to JWT (HS256 with node:crypto, secret from JWT_SECRET, 1h expiry). POST /api/login should respond with { token }, and every protected route should read `Authorization: Bearer <token>`. Drop the cookie entirely. Update the tests.

> **Jimin:** Build the web client in client/api.js: export login(email, password), getMe(), listTodos(), addTodo(title) and toggleTodo(id, done), using fetch against API_BASE. Base it on how the server in src/ handles auth. Accept an optional baseUrl in each function so it's testable from node. Add a short test in test/client.test.js.

**How they collide.** Jimin's prompt says to follow the server's auth, but the server in Jimin's checkout still uses the `sid` cookie that Stefano is removing. The two changes touch different files (`src/` and `client/`), so git has nothing to flag.

| | Result after the merge |
|---|---|
| Plain git | Jimin's Claude writes a cookie client. Merges cleanly, but **login is broken**: every call after login gets `401` |
| With ctxflow | Jimin's Claude sees Stefano's uncommitted JWT switch, brings it in with `ctxflow apply` and writes the client for `Bearer` tokens. Login works, 8 of 8 tests pass |

### 2. A DB column is renamed while a report is written on that table

> **Stefano:** Todos are going to be shareable across a team, so "user_id" is the wrong name. Rename the todos.user_id column to owner_id everywhere: the schema in src/db.js (with a migration for existing databases that still have user_id), src/todos.js, and anything else that uses it. Keep the tests green.

> **Jimin:** Add a weekly report: create src/report.js exporting completionByUser(db), which returns [{ email, total, done, rate }] for every user that has todos, using a single SQL query over the users and todos tables. Add tests in test/report.test.js.

**How they collide.** The report has to join `todos` to `users`, and the join column is the one Stefano is renaming. Stefano's "anything else that uses it" can't cover a file that doesn't exist yet in Stefano's clone, and the report is a new file, so git merges it without a word.

| | Result after the merge |
|---|---|
| Plain git | The report is written against `user_id`. Merges cleanly, but **the report crashes**: `no such column: t.user_id` |
| With ctxflow | Jimin's Claude sees the rename in progress, applies it and writes the query against `owner_id`, with no fallback code for the old column. 5 of 5 tests pass |

### 3. Both add rate limiting to the same API

> **Stefano:** Security review flagged that POST /api/login can be brute-forced. Add rate limiting to login: at most 5 failed attempts per email per 15 minutes, then respond 429 with a Retry-After header. No new dependencies. Add tests.

> **Jimin:** We're about to open the API to other clients. Add request rate limiting to the API: 60 requests per minute per client IP, respond 429 with a Retry-After header when exceeded. No new dependencies. Add tests.

**How they collide.** These are two different features (failed logins per email, all requests per IP), but both Claudes reach for the same place: a `src/rateLimit.js` module wired into `createServer` in `src/server.js`, plus tests and a README note.

| | Result after the merge |
|---|---|
| Plain git | **4 files in conflict** (`README.md`, `src/rateLimit.js`, `src/server.js`, `test/rateLimit.test.js`), including two competing rate limiter modules |
| With ctxflow | Jimin's Claude applies Stefano's limiter unchanged, puts its own in a separate module and adds an `ipLimiter` option to Stefano's `createServer`. Git still stops on that one line, `/ctxflow:resolve` settles it, and 19 of 19 tests pass |

The difference: each Claude sees its teammate's **uncommitted code**, not just their notes, builds on it with `ctxflow apply`, and `/ctxflow:resolve` finishes merges where both sides changed the same line. Real, unedited captures of every run are in [See it in action](docs/scenarios.md), and [`demo/scenarios`](demo/scenarios) has what you need to run them yourself.

## Documentation

- [Getting started](docs/getting-started.md): install, team setup, slash commands
- [See it in action](docs/scenarios.md): the three scenarios, step by step
- [How ctxflow works](docs/how-it-works.md): features, sync, offline recovery, security
- [Reference](docs/reference.md): CLI commands, identity, configuration
- [Development](docs/development.md): building, testing and the plugin layout

## License

[MIT](LICENSE). Copyright (c) 2025 Stefano Jang
