[← README로 돌아가기](../README.ko.md) · [English](scenarios.md)

# 실제 동작 화면

작은 팀 앱([`demo/teamtodo`](../demo/teamtodo): HTTP API, SQLite, 웹 클라이언트)에서 흔히 겪는 세 가지 상황입니다. 각 상황에서 Stefano와 Jimin은 **서로 다른 클론**에서 각자 Claude Code로 작업하고, 마지막에 리드가 두 브랜치를 머지합니다. 작업 중에는 둘 다 커밋, push, pull을 하지 않습니다.

모든 시나리오를 같은 프롬프트로 두 번씩 돌렸습니다. 한 번은 일반 git 저장소에서, 한 번은 `/ctxflow:init`으로 ctxflow를 설정한 저장소에서입니다. 두 경우 모두 각자 자기 클론에서 `claude`를 열고 요청을 입력했을 뿐입니다. ctxflow 실행에서는 첫 요청 때 각 Claude가 스스로 ctxflow에 참여했고, 누구도 ctxflow 명령을 실행하지 않았습니다. 아래 화면은 모두 그 실행에서 그대로 캡처한 것입니다.

| 상황 | git만 사용 | ctxflow 사용 |
|---|---|---|
| 1. 웹 클라이언트를 만드는 동안 백엔드가 로그인을 쿠키에서 JWT로 변경 | 충돌 없이 머지됨. **로그인 불가**: 로그인 후 모든 요청이 `401` | Stefano의 코드 위에서 JWT 기준으로 클라이언트 작성. 로그인 정상, 테스트 8개 모두 통과 |
| 2. 한 명이 DB 컬럼 이름을 바꾸는 동안 다른 사람이 그 테이블로 리포트 작성 | 충돌 없이 머지됨. **리포트 실행 실패**: `no such column: t.user_id` | 바뀐 컬럼 위에서 리포트 작성. 대체 코드 없음, 테스트 5개 모두 통과 |
| 3. 두 사람이 같은 API에 각자 요청 제한(rate limit) 추가 | 경쟁하는 제한 모듈 두 개를 포함해 **파일 4개 충돌** | 모듈은 분리. 양쪽이 모두 고쳐야 했던 한 줄은 `/ctxflow:resolve`가 해결, 테스트 19개 모두 통과 |

차이를 만드는 건 각 Claude가 팀원의 메모뿐 아니라 **커밋하지 않은 코드**까지 본다는 점입니다. ctxflow는 작업자마다 diff를 공유하고, 브랜치가 결국 머지된다는 사실을 알려 주며, 그 코드를 읽고(`ctxflow diff`) 그대로 가져와 그 위에서 작업할(`ctxflow apply`) 수 있게 합니다. git은 똑같은 변경을 깔끔하게 머지하고, 양쪽이 같은 줄을 고쳐야 했던 경우에는 어떤 버전을 가져왔는지 ctxflow가 기억해 두었다가 `/ctxflow:resolve`로 머지를 마무리합니다.

## 1. 인증 계약 변경: 쿠키 → JWT

Stefano는 곧 나올 모바일 앱 때문에 API 인증을 세션 쿠키에서 JWT `Bearer` 토큰으로 바꿉니다. 이어서 Jimin은 Claude에게 웹 클라이언트를 만들어 달라고 하면서 "`src/` 서버의 인증 방식을 참고하라"고 합니다. Jimin의 체크아웃에는 아직 쿠키 서버가 있습니다.

실제로 입력한 프롬프트(영어 원문):

> **Stefano:** We're adding a mobile app, so cookie sessions have to go. Switch the API's auth from the `sid` session cookie to JWT (HS256 with node:crypto, secret from JWT_SECRET, 1h expiry). POST /api/login should respond with { token }, and every protected route should read `Authorization: Bearer <token>`. Drop the cookie entirely. Update the tests.

> **Jimin:** Build the web client in client/api.js: export login(email, password), getMe(), listTodos(), addTodo(title) and toggleTodo(id, done), using fetch against API_BASE. Base it on how the server in src/ handles auth. Accept an optional baseUrl in each function so it's testable from node. Add a short test in test/client.test.js.

**git만 사용.** Jimin의 Claude는 쿠키 코드를 읽고 쿠키 기반 클라이언트를 만듭니다. git 입장에서는 서로 다른 파일이라 아무 말 없이 머지됩니다. 문제는 누군가 로그인할 때 드러납니다.

<p align="center"><img src="assets/screenshots/scenarios/s1-plain-lead.png" alt="머지 후 git은 충돌이 없다고 하지만 웹 클라이언트가 401을 받고 테스트가 실패하는 화면" width="820" /></p>

**ctxflow 사용.** Jimin의 Claude는 ctxflow에 참여해 Stefano가 아직 커밋하지 않은 JWT 전환 코드를 보고, 그대로 가져와 그 위에서 클라이언트를 작성합니다.

<p align="center"><img src="assets/screenshots/scenarios/s1-ctx-jimin.png" alt="Jimin의 Claude가 stefano의 커밋 전 작업이 쿠키를 JWT로 바꾸므로 JWT 기준으로 작성했고, ctxflow apply로 그 작업을 가져왔으며 ctxflow 작업을 시작했다고 설명하는 화면" width="820" /></p>

<p align="center"><img src="assets/screenshots/scenarios/s1-ctx-lead.png" alt="머지 후 웹 클라이언트가 로그인하고 할 일을 불러오며 테스트가 모두 통과하는 화면" width="820" /></p>

## 2. 스키마 변경: `user_id` → `owner_id`

Stefano는 `todos.user_id`를 `owner_id`로 바꿉니다(마이그레이션 포함). 이어서 Jimin은 `users`와 `todos`를 SQL 한 번으로 묶는 주간 완료율 리포트를 요청합니다.

실제로 입력한 프롬프트(영어 원문):

> **Stefano:** Todos are going to be shareable across a team, so "user_id" is the wrong name. Rename the todos.user_id column to owner_id everywhere: the schema in src/db.js (with a migration for existing databases that still have user_id), src/todos.js, and anything else that uses it. Keep the tests green.

> **Jimin:** Add a weekly report: create src/report.js exporting completionByUser(db), which returns [{ email, total, done, rate }] for every user that has todos, using a single SQL query over the users and todos tables. Add tests in test/report.test.js.

**git만 사용.** 리포트가 `user_id` 기준으로 작성되어, 머지 후에는 없는 컬럼을 찾습니다.

<p align="center"><img src="assets/screenshots/scenarios/s2-plain-lead.png" alt="머지 후 주간 리포트가 no such column: t.user_id로 실패하는 화면" width="820" /></p>

**ctxflow 사용.** Jimin의 Claude가 `ctxflow apply`로 이름 변경을 체크아웃에 가져와서, 리포트와 테스트가 실제 스키마 위에서 돌아갑니다. 옛 컬럼을 위한 코드는 넣지 않습니다.

<p align="center"><img src="assets/screenshots/scenarios/s2-ctx-jimin.png" alt="Jimin의 Claude가 stefano가 user_id를 owner_id로 바꾸는 중이라 owner_id 기준으로 쿼리를 작성했고 그의 변경을 수정 없이 체크아웃에 가져왔다고 설명하는 화면" width="820" /></p>

<p align="center"><img src="assets/screenshots/scenarios/s2-ctx-lead.png" alt="머지 후 주간 리포트가 정상 실행되고 테스트 5개가 모두 통과하는 화면" width="820" /></p>

## 3. 중복 작업: 요청 제한

보안 검토 결과 Stefano는 로그인 실패 횟수 제한을 맡습니다. 같은 날 Jimin은 파트너에게 API를 열기 전에 API 전체 요청 제한을 넣으라는 요청을 받습니다.

실제로 입력한 프롬프트(영어 원문):

> **Stefano:** Security review flagged that POST /api/login can be brute-forced. Add rate limiting to login: at most 5 failed attempts per email per 15 minutes, then respond 429 with a Retry-After header. No new dependencies. Add tests.

> **Jimin:** We're about to open the API to other clients. Add request rate limiting to the API: 60 requests per minute per client IP, respond 429 with a Retry-After header when exceeded. No new dependencies. Add tests.

**git만 사용.** 두 Claude가 각자 다른 설계로 `src/rateLimit.js`를 만들고, 둘 다 `src/server.js`를 고칩니다.

<p align="center"><img src="assets/screenshots/scenarios/s3-plain-lead.png" alt="git merge가 README.md, src/rateLimit.js, src/server.js, test/rateLimit.test.js에서 충돌을 보고하는 화면" width="820" /></p>

**ctxflow 사용.** Jimin의 Claude는 Stefano의 제한 모듈을 읽고, 자기 모듈은 따로 두면서 Stefano의 `createServer` 옵션 위에 옵션을 추가합니다. 그러려면 Stefano도 고친 줄 하나를 바꿔야 했고, Claude는 그 사실을 미리 알렸습니다.

<p align="center"><img src="assets/screenshots/scenarios/s3-ctx-jimin.png" alt="Jimin의 Claude가 stefano의 파일을 그대로 가져와 그 위에서 작업했고, createServer 시그니처에 ipLimiter를 추가했으며 그 줄은 ctxflow resolve로 해결할 수 있다고 설명하는 화면" width="820" /></p>

git은 두 브랜치를 옛 코드와 비교하기 때문에 그 줄에서 여전히 멈춥니다.

<p align="center"><img src="assets/screenshots/scenarios/s3-ctx-lead.png" alt="git merge가 src/server.js 한 곳에서 충돌을 보고하는 화면" width="820" /></p>

리드가 머지 중인 클론에서 Claude를 열고 `/ctxflow:resolve`를 입력합니다. Jimin이 가져온 버전을 기준으로 그 파일을 다시 머지하고, 그러면 Jimin의 수정만 남습니다.

<p align="center"><img src="assets/screenshots/scenarios/s3-ctx-resolve.png" alt="리드의 Claude에서 /ctxflow:resolve가 src/server.js를 stefano 버전 기준으로 해결하고 충돌이 남지 않으며 테스트 19개가 모두 통과하는 화면" width="820" /></p>

어느 실행에서도 두 사람은 메시지를 주고받지 않았습니다. 직접 재현하려면 [`demo/scenarios`](../demo/scenarios)를 보세요.
