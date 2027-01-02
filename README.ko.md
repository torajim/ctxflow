<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/ctxflow-logo-dark.svg" />
    <img src="docs/assets/ctxflow-logo-light.svg" alt="ctxflow - shared context for parallel Claude Code sessions" width="560" />
  </picture>
</p>

<h3 align="center">옆 사람 Claude가 지금 뭘 고치고 있는지,<br>아직 commit 안 한 코드까지 내 Claude가 봅니다.</h3>

<p align="center">
  <a href="docs/getting-started.ko.md"><img alt="Claude Code plugin" src="https://img.shields.io/badge/Claude_Code-plugin-7c3aed" /></a>
  <img alt="Node.js 22.12+" src="https://img.shields.io/badge/node-%E2%89%A522.12-3c873a" />
  <a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/license-MIT-blue" /></a>
  <br />
  <a href="README.md">English</a> · <a href="docs/scenarios.ko.md">직접 돌려본 화면</a> · <a href="docs/getting-started.ko.md">시작하기</a>
</p>

---

여러 명이 각자 Claude를 켜 놓고 동시에 바이브 코딩을 하면, 내 Claude는 내가 받아 둔 코드밖에 모릅니다. 내가 "웹 클라이언트 만들어줘"라고 시킨 사이에 동료는 "로그인을 JWT로 바꿔줘"라고 시키고 있을 수 있습니다. 고친 파일이 서로 다르면 git은 conflict 없이 합쳐 줍니다. 그런데 막상 돌려 보면 로그인이 안 됩니다. (파일이 아니라 semantic 레벨에서 conflict이 난 것이라, git은 알 방법이 없습니다...)

**ctxflow**는 동료의 Claude가 뭘 하려는 건지, 지금 어디를 어떻게 고쳤는지를 commit 전 코드까지 내 Claude에게 보여줍니다. 그래서 내 Claude가 처음부터 동료 작업에 맞춰서 코드를 짭니다.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/hero-ko-dark.png" />
    <img src="docs/assets/hero-ko-light.png" alt="같은 프롬프트로 두 번 실행. git만 쓰면 conflict 없이 머지되는데 로그인은 401로 실패. ctxflow를 쓰면 Jimin의 Claude가 stefano의 commit 전 JWT 코드를 보고 ctxflow apply로 가져와서, 머지하고 나서도 로그인이 되고 테스트 8개 모두 통과" width="880" />
  </picture>
</p>

<p align="center"><sub><a href="docs/scenarios.ko.md">시나리오 1</a>을 실제로 돌리고 캡처한 화면입니다. 내용은 손대지 않았고, 머지 창 두 개만 오른쪽을 잘랐습니다.</sub></p>

## 같은 프롬프트로 직접 돌려봤습니다

Stefano와 Jimin이 작은 팀 앱([`demo/teamtodo`](demo/teamtodo))을 각자 clone 받아서 각자의 Claude Code로 개발하는 상황입니다. Stefano의 Claude가 먼저 시작하고, 아직 commit도 안 했는데 Jimin도 자기 Claude에게 일을 시킵니다. 리드가 두 브랜치를 머지할 때까지 commit도, pull도, 서로 메시지 한 줄도 없습니다. (바쁠 때는 보통 이렇게 됩니다...) 이 상태로 시나리오마다 git만 써서 한 번, ctxflow를 써서 한 번 돌렸습니다.

| 뭘 하고 있었나 | git만 쓰면 | ctxflow를 쓰면 |
|---|---|---|
| **1.** Stefano는 로그인을 쿠키에서 JWT로 바꾸고, Jimin은 웹 클라이언트를 만듭니다 | conflict 없이 머지되는데 **로그인이 안 됩니다**. 전부 `401` | Jimin의 Claude가 JWT에 맞춰 클라이언트를 만듭니다. 로그인 되고 **테스트 8/8 통과** |
| **2.** Stefano는 DB 컬럼 이름을 바꾸고, Jimin은 그 테이블로 리포트를 만듭니다 | 역시 conflict 없이 머지되는데 **리포트가 죽습니다**. `no such column` | 리포트가 바뀐 컬럼 이름을 씁니다. **테스트 5/5 통과** |
| **3.** 둘 다 같은 API에 rate limit을 넣습니다 | **파일 4개에서 conflict**. rate limit 모듈도 서로 다르게 짜 놨습니다 | 모듈을 나눠서 만듭니다. 둘 다 고친 한 줄은 `/ctxflow:resolve`가 해결. **테스트 19/19 통과** |

<details>
<summary><b>1. 실제로 넣은 프롬프트(영어 원문)와 conflict이 나는 이유</b></summary>

> **Stefano:** We're adding a mobile app, so cookie sessions have to go. Switch the API's auth from the `sid` session cookie to JWT (HS256 with node:crypto, secret from JWT_SECRET, 1h expiry). POST /api/login should respond with { token }, and every protected route should read `Authorization: Bearer <token>`. Drop the cookie entirely. Update the tests.

> **Jimin:** Build the web client in client/api.js: export login(email, password), getMe(), listTodos(), addTodo(title) and toggleTodo(id, done), using fetch against API_BASE. Base it on how the server in src/ handles auth. Accept an optional baseUrl in each function so it's testable from node. Add a short test in test/client.test.js.

Jimin은 서버의 인증 방식을 보고 맞추라고 시켰는데, Jimin이 받아 둔 서버 코드는 아직 `sid` 쿠키를 씁니다. (Stefano가 지금 열심히 지우고 있는 그 쿠키입니다) 한 명은 `src/`, 한 명은 `client/`를 고쳤으니 git은 아무 말도 안 합니다.

</details>

<details>
<summary><b>2. 실제로 넣은 프롬프트(영어 원문)와 conflict이 나는 이유</b></summary>

> **Stefano:** Todos are going to be shareable across a team, so "user_id" is the wrong name. Rename the todos.user_id column to owner_id everywhere: the schema in src/db.js (with a migration for existing databases that still have user_id), src/todos.js, and anything else that uses it. Keep the tests green.

> **Jimin:** Add a weekly report: create src/report.js exporting completionByUser(db), which returns [{ email, total, done, rate }] for every user that has todos, using a single SQL query over the users and todos tables. Add tests in test/report.test.js.

리포트를 만들려면 `todos`와 `users`를 join 해야 하는데, 하필 그 컬럼 이름을 Stefano가 바꾸고 있습니다. Stefano가 "anything else that uses it"까지 고치라고 시키긴 했지만, Jimin의 리포트는 Stefano 쪽에 아직 없는 파일이라 고칠 수가 없습니다. git 입장에서는 그냥 새 파일이라 조용히 머지됩니다.

</details>

<details>
<summary><b>3. 실제로 넣은 프롬프트(영어 원문)와 conflict이 나는 이유</b></summary>

> **Stefano:** Security review flagged that POST /api/login can be brute-forced. Add rate limiting to login: at most 5 failed attempts per email per 15 minutes, then respond 429 with a Retry-After header. No new dependencies. Add tests.

> **Jimin:** We're about to open the API to other clients. Add request rate limiting to the API: 60 requests per minute per client IP, respond 429 with a Retry-After header when exceeded. No new dependencies. Add tests.

하나는 이메일별 로그인 실패 제한, 하나는 IP별 전체 요청 제한이라 서로 다른 기능입니다. 그런데 두 Claude가 똑같이 `src/rateLimit.js`를 만들고, `src/server.js`의 `createServer`에 붙이고, 테스트와 README 설명까지 추가합니다. (같은 Claude라 그런지 생각하는 것도 비슷합니다)

</details>

돌릴 때마다 캡처한 화면은 [여기](docs/scenarios.ko.md)에 다 있습니다. 직접 돌려 볼 때 필요한 것은 [`demo/scenarios`](demo/scenarios)에 넣어 뒀습니다.

## 어떻게 동작하나

```mermaid
sequenceDiagram
    participant S as Stefano의 Claude
    participant R as ctxflow 브랜치<br/>(git remote)
    participant J as Jimin의 Claude
    S->>S: src/auth.js 수정 (아직 commit 전)
    S-->>R: 하는 일, 메모, commit 전 diff를 백그라운드로 동기화
    R-->>J: 프롬프트를 넣을 때마다, 파일을 고치기 직전에 보여줌
    J->>J: ctxflow apply로 Stefano 코드를 그대로 가져와서 이어서 작업
    Note over S,J: 리드가 두 브랜치를 머지. 둘 다 고친 줄은 /ctxflow:resolve가 해결
```

- **따로 배울 것이 없습니다.** 저장소에 한 번만 설정해 두면, 팀원의 Claude가 첫 요청을 받을 때 알아서 ctxflow에 참여합니다. 참여하려고 외워야 할 명령어는 없습니다.
- **서버도 필요 없습니다.** 지금 쓰는 git remote에 `ctxflow` 브랜치를 따로 두고 거기에 상태를 저장합니다. 코드와 섞이지 않고, 새로 가입할 서비스도 없습니다.
- **코드까지 공유합니다.** Claude가 `ctxflow diff`로 동료가 고치고 있는 코드를 읽고, `ctxflow apply`로 내 쪽에 가져온 다음, 머지된 뒤의 모습에 맞춰서 코드를 짭니다.

더 깊은 내용(orphan branch, 동기화, 세 명 이상일 때)은 [여기](docs/how-it-works.ko.md)에 적어 뒀습니다.

## 설치

Claude Code 2.1.292 이상, Node.js 22.12 이상, 그리고 팀원 모두 push 할 수 있는 git remote가 있어야 합니다.

1. **플러그인을 설치합니다** (컴퓨터마다 한 번). 설치한 다음 Claude Code를 껐다 켭니다.
   ```bash
   claude plugin install ctxflow --marketplace torajim/ctxflow
   ```
2. **저장소를 설정합니다** (팀에서 한 명만, 한 번). 저장소 폴더에서 Claude Code를 켜고 `/ctxflow:init`을 실행한 다음, 생긴 파일을 commit 하고 push 합니다.
   ```bash
   git add .claude/settings.json ctxflow.config.json .gitignore && git commit -m "Use ctxflow" && git push
   ```
3. **이제 평소처럼 개발하면 됩니다.** 다른 팀원은 플러그인을 설치하고, 저장소를 clone 받고, `git config user.name`을 설정하고(동료에게 이 이름으로 보입니다), `claude`를 켜서 이 폴더를 신뢰한다고 해 주면 끝입니다.

예전 npm CLI를 쓰고 있었거나 잘 안 되는 부분이 있으면 [시작하기](docs/getting-started.ko.md)에 정리해 뒀습니다.

## 문서

- [시작하기](docs/getting-started.ko.md): 설치, 팀 설정, 슬래시 명령, 문제 해결
- [직접 돌려본 화면](docs/scenarios.ko.md): 시나리오 세 개를 단계별로
- [동작 원리](docs/how-it-works.ko.md): 특징, 동기화, 오프라인 복구, 보안
- [레퍼런스](docs/reference.ko.md): CLI 명령어, 작업자 이름, 설정
- [개발](docs/development.ko.md): 빌드, 테스트, 플러그인 구조

## 라이선스

[MIT](LICENSE). Copyright (c) 2025 Stefano Jang
