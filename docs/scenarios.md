[← Back to README](../README.md) · [한국어](scenarios.ko.md)

# See it in action

Three everyday situations on a small team app ([`demo/teamtodo`](../demo/teamtodo): an HTTP API, SQLite and a web client). In each one, Stefano and Jimin work in **separate clones**, each with their own Claude Code session, on two branches that a lead merges at the end. Neither side commits, pushes or pulls while working.

We ran every scenario twice with the same prompts: once in a plain git repository, once in a repository set up for ctxflow with `/ctxflow:init`. Both times, each of them just opened `claude` in their clone and typed the request. In the ctxflow runs, each Claude joined ctxflow by itself on that first request; nobody ran a ctxflow command. Everything below is a real, unedited capture from those runs.

| Situation | Plain git | With ctxflow |
|---|---|---|
| 1. Backend moves login from cookies to JWT while the web client is being written | Merges cleanly. **Login is broken**: every call after login gets `401` | Client was written for JWT on top of Stefano's code. Login works, 8 of 8 tests pass |
| 2. One person renames a DB column while another writes a report on that table | Merges cleanly. **The report crashes**: `no such column: t.user_id` | Report is built on the renamed column. No fallback code, 5 of 5 tests pass |
| 3. Both add rate limiting to the same API | **4 files in conflict**, including two competing rate limiter modules | Separate modules. The one line both had to change is settled by `/ctxflow:resolve`; 19 of 19 tests pass |

What makes the difference is that each Claude sees its teammate's **uncommitted code**, not just their notes. ctxflow shares each worker's diff, tells Claude the branches will be merged, and gives it `ctxflow diff` and `ctxflow apply` to read that code and build on it unchanged. Identical changes merge cleanly in git, and where both sides had to edit the same line, ctxflow remembers which version was applied so `/ctxflow:resolve` can finish the merge.

## 1. Auth contract change: cookies → JWT

Stefano switches the API from a session cookie to JWT `Bearer` tokens for an upcoming mobile app. Then Jimin asks Claude to write the web client, "based on how the server in `src/` handles auth". Jimin's checkout still has the cookie server.

The exact prompts:

> **Stefano:** We're adding a mobile app, so cookie sessions have to go. Switch the API's auth from the `sid` session cookie to JWT (HS256 with node:crypto, secret from JWT_SECRET, 1h expiry). POST /api/login should respond with { token }, and every protected route should read `Authorization: Bearer <token>`. Drop the cookie entirely. Update the tests.

> **Jimin:** Build the web client in client/api.js: export login(email, password), getMe(), listTodos(), addTodo(title) and toggleTodo(id, done), using fetch against API_BASE. Base it on how the server in src/ handles auth. Accept an optional baseUrl in each function so it's testable from node. Add a short test in test/client.test.js.

**Plain git.** Jimin's Claude reads the cookie code and builds a cookie client. Git sees two unrelated files and merges without a word. The bug shows up only when someone logs in:

<p align="center"><img src="assets/screenshots/scenarios/s1-plain-lead.png" alt="After merging, git reports no conflicts but the web client gets 401 and tests fail" width="820" /></p>

**With ctxflow.** Jimin's Claude joins ctxflow, sees Stefano's uncommitted switch to JWT, applies it unchanged and writes the client against it:

<p align="center"><img src="assets/screenshots/scenarios/s1-ctx-jimin.png" alt="Jimin's Claude explains it wrote the client for JWT because stefano's uncommitted work replaces the cookie, pulled that work in with ctxflow apply, and started a ctxflow task" width="820" /></p>

<p align="center"><img src="assets/screenshots/scenarios/s1-ctx-lead.png" alt="After merging, the web client logs in and loads todos, and all tests pass" width="820" /></p>

## 2. Schema change: `user_id` → `owner_id`

Stefano renames `todos.user_id` to `owner_id` (with a migration). Then Jimin asks for a weekly completion report written as one SQL query over `users` and `todos`.

The exact prompts:

> **Stefano:** Todos are going to be shareable across a team, so "user_id" is the wrong name. Rename the todos.user_id column to owner_id everywhere: the schema in src/db.js (with a migration for existing databases that still have user_id), src/todos.js, and anything else that uses it. Keep the tests green.

> **Jimin:** Add a weekly report: create src/report.js exporting completionByUser(db), which returns [{ email, total, done, rate }] for every user that has todos, using a single SQL query over the users and todos tables. Add tests in test/report.test.js.

**Plain git.** The report is written against `user_id`, which no longer exists after the merge:

<p align="center"><img src="assets/screenshots/scenarios/s2-plain-lead.png" alt="After merging, the weekly report fails with no such column: t.user_id" width="820" /></p>

**With ctxflow.** Jimin's Claude brings the rename into its checkout with `ctxflow apply`, so the report and its tests run against the real schema, with no code for the old column:

<p align="center"><img src="assets/screenshots/scenarios/s2-ctx-jimin.png" alt="Jimin's Claude says stefano is renaming user_id to owner_id, so it wrote the query against owner_id and copied his changes into the checkout without editing them" width="820" /></p>

<p align="center"><img src="assets/screenshots/scenarios/s2-ctx-lead.png" alt="After merging, the weekly report runs and all 5 tests pass" width="820" /></p>

## 3. Duplicate work: rate limiting

A security review asks Stefano to rate-limit failed logins. The same day, Jimin is asked to add API-wide rate limiting before opening the API to partners.

The exact prompts:

> **Stefano:** Security review flagged that POST /api/login can be brute-forced. Add rate limiting to login: at most 5 failed attempts per email per 15 minutes, then respond 429 with a Retry-After header. No new dependencies. Add tests.

> **Jimin:** We're about to open the API to other clients. Add request rate limiting to the API: 60 requests per minute per client IP, respond 429 with a Retry-After header when exceeded. No new dependencies. Add tests.

**Plain git.** Both Claudes create `src/rateLimit.js` with different designs and both rewire `src/server.js`:

<p align="center"><img src="assets/screenshots/scenarios/s3-plain-lead.png" alt="git merge reports conflicts in README.md, src/rateLimit.js, src/server.js and test/rateLimit.test.js" width="820" /></p>

**With ctxflow.** Jimin's Claude reads Stefano's limiter, keeps its own in a separate module and builds on Stefano's `createServer` options. Adding its option meant changing one line Stefano had changed too, and it said so:

<p align="center"><img src="assets/screenshots/scenarios/s3-ctx-jimin.png" alt="Jimin's Claude explains it applied stefano's files unchanged and built on them, that it added ipLimiter to his createServer signature, and that ctxflow resolve can settle that line" width="820" /></p>

Git still stops on that line, because it compares both branches with the old code:

<p align="center"><img src="assets/screenshots/scenarios/s3-ctx-lead.png" alt="git merge reports one conflict in src/server.js" width="820" /></p>

The lead opens Claude in the merge and types `/ctxflow:resolve`. It merges that file again against the version Jimin applied, where only Jimin's edit remains:

<p align="center"><img src="assets/screenshots/scenarios/s3-ctx-resolve.png" alt="In the lead's Claude, /ctxflow:resolve resolves src/server.js on stefano's version, leaves no conflicts, and all 19 tests pass" width="820" /></p>

Nobody sent a message in any of these runs. To reproduce them, see [`demo/scenarios`](../demo/scenarios).
