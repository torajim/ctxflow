<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/ctxflow-logo-dark.svg" />
    <img src="docs/assets/ctxflow-logo-light.svg" alt="ctxflow - shared context for parallel Claude Code sessions" width="560" />
  </picture>
</p>

<h3 align="center">Every teammate's Claude sees what the others are building,<br>uncommitted code included.</h3>

<p align="center">
  <a href="docs/getting-started.md"><img alt="Claude Code plugin" src="https://img.shields.io/badge/Claude_Code-plugin-7c3aed" /></a>
  <img alt="Node.js 22.12+" src="https://img.shields.io/badge/node-%E2%89%A522.12-3c873a" />
  <a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/license-MIT-blue" /></a>
  <br />
  <a href="README.ko.md">한국어</a> · <a href="docs/scenarios.md">See it in action</a> · <a href="docs/getting-started.md">Getting started</a>
</p>

---

When a team vibe-codes in parallel, each Claude only knows its own checkout. Git can't warn you when two changes touch different files but no longer fit together: the merge is clean and the app is broken. **ctxflow** lets every Claude see what its teammates' Claudes are doing right now, their plans and their uncommitted code, so it builds on that work instead of against it.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/hero-en-dark.png" />
    <img src="docs/assets/hero-en-light.png" alt="Same prompts, two runs. With plain git the branches merge with no conflicts but login fails with 401. With ctxflow, Jimin's Claude explains that stefano has uncommitted work replacing the cookie with JWT, pulls it in with ctxflow apply, and after the merge login works and all 8 tests pass" width="880" />
  </picture>
</p>

<p align="center"><sub>Real, unedited captures from <a href="docs/scenarios.md">scenario 1</a>. The two merge windows are cropped on the right.</sub></p>

## Three real runs, same prompts

Stefano and Jimin each work in their own clone of a small team app ([`demo/teamtodo`](demo/teamtodo)) with their own Claude Code. Stefano's Claude starts first, and while that work is still uncommitted Jimin's Claude gets its own request. Nobody commits, pulls or sends a message until a lead merges both branches. We ran each scenario once with plain git and once with ctxflow.

| What they were doing | Plain git | With ctxflow |
|---|---|---|
| **1.** Stefano moves login from cookies to JWT. Jimin writes the web client | Merges cleanly, then **login is broken**: every call gets `401` | Jimin's Claude writes the client for JWT. Login works, **8/8 tests pass** |
| **2.** Stefano renames a DB column. Jimin writes a report on that table | Merges cleanly, then **the report crashes**: `no such column` | The report uses the new column. **5/5 tests pass** |
| **3.** Both add rate limiting to the same API | **4 files in conflict**, with two competing limiter modules | Separate modules. The one shared line is settled by `/ctxflow:resolve`. **19/19 tests pass** |

<details>
<summary><b>1. The exact prompts, and how they collide</b></summary>

> **Stefano:** We're adding a mobile app, so cookie sessions have to go. Switch the API's auth from the `sid` session cookie to JWT (HS256 with node:crypto, secret from JWT_SECRET, 1h expiry). POST /api/login should respond with { token }, and every protected route should read `Authorization: Bearer <token>`. Drop the cookie entirely. Update the tests.

> **Jimin:** Build the web client in client/api.js: export login(email, password), getMe(), listTodos(), addTodo(title) and toggleTodo(id, done), using fetch against API_BASE. Base it on how the server in src/ handles auth. Accept an optional baseUrl in each function so it's testable from node. Add a short test in test/client.test.js.

**How they collide.** Jimin's prompt says to follow the server's auth, but the server in Jimin's checkout still uses the `sid` cookie that Stefano is removing. The two changes touch different files (`src/` and `client/`), so git has nothing to flag.

</details>

<details>
<summary><b>2. The exact prompts, and how they collide</b></summary>

> **Stefano:** Todos are going to be shareable across a team, so "user_id" is the wrong name. Rename the todos.user_id column to owner_id everywhere: the schema in src/db.js (with a migration for existing databases that still have user_id), src/todos.js, and anything else that uses it. Keep the tests green.

> **Jimin:** Add a weekly report: create src/report.js exporting completionByUser(db), which returns [{ email, total, done, rate }] for every user that has todos, using a single SQL query over the users and todos tables. Add tests in test/report.test.js.

**How they collide.** The report has to join `todos` to `users`, and the join column is the one Stefano is renaming. Stefano's "anything else that uses it" can't cover a file that doesn't exist yet in Stefano's clone, and the report is a new file, so git merges it without a word.

</details>

<details>
<summary><b>3. The exact prompts, and how they collide</b></summary>

> **Stefano:** Security review flagged that POST /api/login can be brute-forced. Add rate limiting to login: at most 5 failed attempts per email per 15 minutes, then respond 429 with a Retry-After header. No new dependencies. Add tests.

> **Jimin:** We're about to open the API to other clients. Add request rate limiting to the API: 60 requests per minute per client IP, respond 429 with a Retry-After header when exceeded. No new dependencies. Add tests.

**How they collide.** These are two different features (failed logins per email, all requests per IP), but both Claudes reach for the same place: a `src/rateLimit.js` module wired into `createServer` in `src/server.js`, plus tests and a README note.

</details>

Every capture from every run is in [See it in action](docs/scenarios.md), and [`demo/scenarios`](demo/scenarios) has what you need to run them yourself.

## How it works

```mermaid
sequenceDiagram
    participant S as Stefano's Claude
    participant R as ctxflow branch<br/>(on your git remote)
    participant J as Jimin's Claude
    S->>S: edits src/auth.js (not committed)
    S-->>R: task, notes and uncommitted diff, synced in the background
    R-->>J: shown to Jimin's Claude with every prompt and before it edits
    J->>J: ctxflow apply: builds on Stefano's code, unchanged
    Note over S,J: The lead merges both branches. /ctxflow:resolve settles lines both had to change.
```

- **Nothing to learn.** Once a repository is set up, each teammate's Claude joins ctxflow by itself on their first request. Nobody has to run a ctxflow command to join.
- **Your git remote is the server.** State lives on a separate `ctxflow` branch that never touches your code. No service, no account.
- **Code, not just notes.** Claude reads a teammate's in-progress diff with `ctxflow diff`, brings it into its checkout with `ctxflow apply`, and writes for the merged result.

More in [How ctxflow works](docs/how-it-works.md).

## Quick start

You need Claude Code 2.1.292+, Node.js 22.12+, and a git repository with a remote that everyone can push to.

1. **Install the plugin** (once per machine), then restart Claude Code:
   ```bash
   claude plugin install ctxflow --marketplace torajim/ctxflow
   ```
2. **Set up the repository** (once per team): in Claude Code, started in the repository, run `/ctxflow:init`. Then commit and push what it writes:
   ```bash
   git add .claude/settings.json ctxflow.config.json .gitignore && git commit -m "Use ctxflow" && git push
   ```
3. **Just work.** Each teammate installs the plugin, clones the repo, sets `git config user.name` (teammates see them by it), runs `claude` and trusts the folder.

Upgrading from the old npm CLI, or something not working? See [Getting started](docs/getting-started.md).

## Documentation

- [Getting started](docs/getting-started.md): install, team setup, slash commands, troubleshooting
- [See it in action](docs/scenarios.md): the three scenarios, step by step
- [How ctxflow works](docs/how-it-works.md): features, sync, offline recovery, security
- [Reference](docs/reference.md): CLI commands, identity, configuration
- [Development](docs/development.md): building, testing and the plugin layout

## License

[MIT](LICENSE). Copyright (c) 2025 Stefano Jang
