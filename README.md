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
  <a href="README.ko.md">한국어</a> · <a href="docs/scenarios.md">Real runs</a> · <a href="docs/getting-started.md">Getting started</a>
</p>

---

When several people vibe-code at the same time, each with their own Claude, your Claude only knows the code in your clone. While you ask yours to "build the web client", a teammate may be asking theirs to "switch login to JWT". If the two changes touch different files, git merges them without a conflict. Then you run the app and login is broken. (The conflict is semantic, not in the files, so git has no way to see it...)

**ctxflow** shows your Claude what your teammates' Claudes are trying to do and what they have changed so far, including code they haven't committed. Your Claude then writes code that fits their work from the start.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/hero-en-dark.png" />
    <img src="docs/assets/hero-en-light.png" alt="Same prompts, two runs. With git only, the branches merge without a conflict but login fails with 401. With ctxflow, Jimin's Claude sees stefano's uncommitted JWT code, brings it in with ctxflow apply, and login still works after the merge with all 8 tests passing" width="880" />
  </picture>
</p>

<p align="center"><sub>Captured from a real run of <a href="docs/scenarios.md">scenario 1</a>. Nothing is edited; only the two merge windows are cropped on the right.</sub></p>

## We ran the same prompts both ways

Stefano and Jimin each clone a small team app ([`demo/teamtodo`](demo/teamtodo)) and work on it with their own Claude Code. Stefano's Claude starts first, and before anything is committed Jimin gives their own Claude a task too. Until a lead merges both branches, nobody commits, pulls or sends a single message. (This is usually how it goes when everyone is busy...) We ran each scenario once with git only and once with ctxflow.

| What they were doing | Git only | With ctxflow |
|---|---|---|
| **1.** Stefano moves login from cookies to JWT, and Jimin builds the web client | Merges without a conflict, but **login doesn't work**. Every call gets `401` | Jimin's Claude builds the client for JWT. Login works and **8/8 tests pass** |
| **2.** Stefano renames a DB column, and Jimin builds a report on that table | Also merges without a conflict, but **the report crashes**. `no such column` | The report uses the new column name. **5/5 tests pass** |
| **3.** Both add rate limiting to the same API | **Conflicts in 4 files**. The two rate limit modules are written differently too | The modules are kept separate. `/ctxflow:resolve` settles the one line both changed. **19/19 tests pass** |

<details>
<summary><b>1. The exact prompts, and why they conflict</b></summary>

> **Stefano:** We're adding a mobile app, so cookie sessions have to go. Switch the API's auth from the `sid` session cookie to JWT (HS256 with node:crypto, secret from JWT_SECRET, 1h expiry). POST /api/login should respond with { token }, and every protected route should read `Authorization: Bearer <token>`. Drop the cookie entirely. Update the tests.

> **Jimin:** Build the web client in client/api.js: export login(email, password), getMe(), listTodos(), addTodo(title) and toggleTodo(id, done), using fetch against API_BASE. Base it on how the server in src/ handles auth. Accept an optional baseUrl in each function so it's testable from node. Add a short test in test/client.test.js.

Jimin asked Claude to follow the server's auth, but the server code in Jimin's clone still uses the `sid` cookie. (The same cookie Stefano is busy removing.) One of them changed `src/` and the other changed `client/`, so git says nothing.

</details>

<details>
<summary><b>2. The exact prompts, and why they conflict</b></summary>

> **Stefano:** Todos are going to be shareable across a team, so "user_id" is the wrong name. Rename the todos.user_id column to owner_id everywhere: the schema in src/db.js (with a migration for existing databases that still have user_id), src/todos.js, and anything else that uses it. Keep the tests green.

> **Jimin:** Add a weekly report: create src/report.js exporting completionByUser(db), which returns [{ email, total, done, rate }] for every user that has todos, using a single SQL query over the users and todos tables. Add tests in test/report.test.js.

The report has to join `todos` to `users`, and the join column happens to be the one Stefano is renaming. Stefano did ask for "anything else that uses it" to be updated, but Jimin's report doesn't exist in Stefano's clone yet, so it can't be fixed there. To git it is just a new file, and it merges quietly.

</details>

<details>
<summary><b>3. The exact prompts, and why they conflict</b></summary>

> **Stefano:** Security review flagged that POST /api/login can be brute-forced. Add rate limiting to login: at most 5 failed attempts per email per 15 minutes, then respond 429 with a Retry-After header. No new dependencies. Add tests.

> **Jimin:** We're about to open the API to other clients. Add request rate limiting to the API: 60 requests per minute per client IP, respond 429 with a Retry-After header when exceeded. No new dependencies. Add tests.

One limits failed logins per email and the other limits all requests per IP, so these are different features. Yet both Claudes create `src/rateLimit.js`, wire it into `createServer` in `src/server.js`, and add tests and a README note. (They are both Claude, so they seem to think alike.)

</details>

The captures from every run are [here](docs/scenarios.md). What you need to run them yourself is in [`demo/scenarios`](demo/scenarios).

## How it works

```mermaid
sequenceDiagram
    participant S as Stefano's Claude
    participant R as ctxflow branch<br/>(on your git remote)
    participant J as Jimin's Claude
    S->>S: edits src/auth.js (not committed yet)
    S-->>R: task, notes and uncommitted diff, synced in the background
    R-->>J: shown with every prompt and right before a file is edited
    J->>J: ctxflow apply brings in Stefano's code as is, and work continues from there
    Note over S,J: The lead merges both branches. /ctxflow:resolve settles lines both changed.
```

- **There is nothing extra to learn.** Set up the repository once, and each teammate's Claude joins ctxflow by itself on its first request. There is no command to memorize for joining.
- **You don't need a server.** State is kept on a separate `ctxflow` branch in the git remote you already use. It doesn't mix with your code, and there is no new service to sign up for.
- **It shares code too.** Claude reads what a teammate is changing with `ctxflow diff`, brings it into your clone with `ctxflow apply`, and writes code for how things will look after the merge.

The deeper details (orphan branch, syncing, three or more people) are [here](docs/how-it-works.md).

## Install

You need Claude Code 2.1.292+, Node.js 22.12+, and a git remote that everyone on the team can push to.

1. **Install the plugin** (once per machine). Then restart Claude Code.
   ```bash
   claude plugin install ctxflow --marketplace torajim/ctxflow
   ```
2. **Set up the repository** (one person, once per team). Open Claude Code in the repository folder, run `/ctxflow:init`, then commit and push the files it creates.
   ```bash
   git add .claude/settings.json ctxflow.config.json .gitignore && git commit -m "Use ctxflow" && git push
   ```
3. **Now develop as usual.** Everyone else installs the plugin, clones the repository, sets `git config user.name` (this is the name teammates see), runs `claude` and trusts the folder.

If you were using the old npm CLI, or something does not work, see [Getting started](docs/getting-started.md).

## Documentation

- [Getting started](docs/getting-started.md): install, team setup, slash commands, troubleshooting
- [Real runs](docs/scenarios.md): the three scenarios, step by step
- [How ctxflow works](docs/how-it-works.md): features, sync, offline recovery, security
- [Reference](docs/reference.md): CLI commands, identity, configuration
- [Development](docs/development.md): building, testing and the plugin layout

## License

[MIT](LICENSE). Copyright (c) 2025 Stefano Jang
