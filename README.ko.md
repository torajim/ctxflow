<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/ctxflow-logo-dark.svg" />
    <img src="docs/assets/ctxflow-logo-light.svg" alt="ctxflow - shared context for parallel Claude Code sessions" width="560" />
  </picture>
</p>

<h3 align="center">팀원들의 Claude가 서로 무엇을 만들고 있는지,<br>커밋하지 않은 코드까지 함께 봅니다.</h3>

<p align="center">
  <a href="docs/getting-started.ko.md"><img alt="Claude Code plugin" src="https://img.shields.io/badge/Claude_Code-plugin-7c3aed" /></a>
  <img alt="Node.js 22.12+" src="https://img.shields.io/badge/node-%E2%89%A522.12-3c873a" />
  <a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/license-MIT-blue" /></a>
  <br />
  <a href="README.md">English</a> · <a href="docs/scenarios.ko.md">실제 동작 화면</a> · <a href="docs/getting-started.ko.md">시작하기</a>
</p>

---

팀이 병렬로 바이브 코딩을 하면 각 Claude는 자기 체크아웃만 압니다. 두 변경이 서로 다른 파일을 건드렸지만 더는 맞물리지 않을 때 git은 경고하지 못합니다. 머지는 깔끔한데 앱은 고장 나 있죠. **ctxflow**는 각 Claude가 팀원의 Claude가 지금 하고 있는 일, 즉 계획과 커밋하지 않은 코드를 보게 해서, 그 작업과 어긋나지 않고 그 위에서 작업하게 합니다.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/hero-ko-dark.png" />
    <img src="docs/assets/hero-ko-light.png" alt="같은 프롬프트로 두 번 실행. git만 쓰면 충돌 없이 머지되지만 로그인이 401로 실패. ctxflow를 쓰면 Jimin의 Claude가 stefano의 커밋하지 않은 JWT 전환을 보고 ctxflow apply로 가져오며, 머지 후 로그인이 되고 테스트 8개가 모두 통과" width="880" />
  </picture>
</p>

<p align="center"><sub><a href="docs/scenarios.ko.md">시나리오 1</a>을 실제로 실행한 화면을 그대로 캡처했습니다. 머지 창 두 개는 오른쪽을 잘랐습니다.</sub></p>

## 같은 프롬프트로 실제로 돌려 본 세 가지 상황

Stefano와 Jimin은 작은 팀 앱([`demo/teamtodo`](demo/teamtodo))을 각자 자기 클론에서 자기 Claude Code로 작업합니다. Stefano의 Claude가 먼저 시작하고, 그 작업이 아직 커밋되지 않은 상태에서 Jimin의 Claude가 자기 요청을 받습니다. 리드가 두 브랜치를 머지할 때까지 누구도 커밋, pull, 메시지 전송을 하지 않습니다. 각 시나리오를 git만으로 한 번, ctxflow와 함께 한 번 돌렸습니다.

| 하던 일 | git만 사용 | ctxflow 사용 |
|---|---|---|
| **1.** Stefano는 로그인을 쿠키에서 JWT로 변경, Jimin은 웹 클라이언트 작성 | 충돌 없이 머지되지만 **로그인 불가**: 모든 요청이 `401` | Jimin의 Claude가 JWT 기준으로 클라이언트 작성. 로그인 정상, **테스트 8/8 통과** |
| **2.** Stefano는 DB 컬럼 이름 변경, Jimin은 그 테이블로 리포트 작성 | 충돌 없이 머지되지만 **리포트 실행 실패**: `no such column` | 리포트가 새 컬럼 이름을 사용. **테스트 5/5 통과** |
| **3.** 두 사람이 같은 API에 각자 요청 제한 추가 | 경쟁하는 제한 모듈 두 개를 포함해 **파일 4개 충돌** | 모듈은 분리. 양쪽이 함께 고친 한 줄은 `/ctxflow:resolve`가 해결. **테스트 19/19 통과** |

<details>
<summary><b>1. 실제 프롬프트(영어 원문)와 어디서 부딪히는지</b></summary>

> **Stefano:** We're adding a mobile app, so cookie sessions have to go. Switch the API's auth from the `sid` session cookie to JWT (HS256 with node:crypto, secret from JWT_SECRET, 1h expiry). POST /api/login should respond with { token }, and every protected route should read `Authorization: Bearer <token>`. Drop the cookie entirely. Update the tests.

> **Jimin:** Build the web client in client/api.js: export login(email, password), getMe(), listTodos(), addTodo(title) and toggleTodo(id, done), using fetch against API_BASE. Base it on how the server in src/ handles auth. Accept an optional baseUrl in each function so it's testable from node. Add a short test in test/client.test.js.

**어디서 부딪히나.** Jimin의 프롬프트는 서버의 인증 방식을 따르라고 하는데, Jimin의 체크아웃에 있는 서버는 Stefano가 지우고 있는 `sid` 쿠키를 아직 쓰고 있습니다. 두 변경은 서로 다른 파일(`src/`와 `client/`)을 건드리므로 git은 아무것도 알려 주지 않습니다.

</details>

<details>
<summary><b>2. 실제 프롬프트(영어 원문)와 어디서 부딪히는지</b></summary>

> **Stefano:** Todos are going to be shareable across a team, so "user_id" is the wrong name. Rename the todos.user_id column to owner_id everywhere: the schema in src/db.js (with a migration for existing databases that still have user_id), src/todos.js, and anything else that uses it. Keep the tests green.

> **Jimin:** Add a weekly report: create src/report.js exporting completionByUser(db), which returns [{ email, total, done, rate }] for every user that has todos, using a single SQL query over the users and todos tables. Add tests in test/report.test.js.

**어디서 부딪히나.** 리포트는 `todos`와 `users`를 조인해야 하는데, 그 조인 컬럼이 바로 Stefano가 이름을 바꾸는 컬럼입니다. Stefano의 "그 컬럼을 쓰는 다른 모든 곳"은 Stefano의 클론에 아직 없는 파일까지 고칠 수 없고, 리포트는 새 파일이라 git은 아무 말 없이 머지합니다.

</details>

<details>
<summary><b>3. 실제 프롬프트(영어 원문)와 어디서 부딪히는지</b></summary>

> **Stefano:** Security review flagged that POST /api/login can be brute-forced. Add rate limiting to login: at most 5 failed attempts per email per 15 minutes, then respond 429 with a Retry-After header. No new dependencies. Add tests.

> **Jimin:** We're about to open the API to other clients. Add request rate limiting to the API: 60 requests per minute per client IP, respond 429 with a Retry-After header when exceeded. No new dependencies. Add tests.

**어디서 부딪히나.** 서로 다른 기능(이메일별 로그인 실패 제한, IP별 전체 요청 제한)이지만, 두 Claude 모두 같은 자리를 택합니다. `src/rateLimit.js` 모듈을 만들어 `src/server.js`의 `createServer`에 연결하고, 테스트와 README 설명을 추가합니다.

</details>

모든 실행의 캡처는 [실제 동작 화면](docs/scenarios.ko.md)에, 직접 재현하는 방법은 [`demo/scenarios`](demo/scenarios)에 있습니다.

## 동작 방식

```mermaid
sequenceDiagram
    participant S as Stefano의 Claude
    participant R as ctxflow 브랜치<br/>(git remote)
    participant J as Jimin의 Claude
    S->>S: src/auth.js 수정 (커밋 전)
    S-->>R: 태스크, 노트, 커밋하지 않은 diff를 백그라운드로 동기화
    R-->>J: 프롬프트마다, 그리고 파일을 고치기 직전에 Jimin의 Claude에게 전달
    J->>J: ctxflow apply: Stefano의 코드를 그대로 가져와 그 위에서 작업
    Note over S,J: 리드가 두 브랜치를 머지. 양쪽이 함께 고친 줄은 /ctxflow:resolve가 해결
```

- **배울 것이 없습니다.** 저장소를 한 번 설정하면 팀원의 Claude가 첫 요청 때 스스로 ctxflow에 참여합니다. 참여하려고 ctxflow 명령을 실행할 필요가 없습니다.
- **git remote가 곧 서버입니다.** 상태는 코드와 섞이지 않는 별도의 `ctxflow` 브랜치에 저장됩니다. 별도 서비스나 계정이 없습니다.
- **메모만이 아니라 코드까지.** Claude는 팀원의 진행 중인 diff를 `ctxflow diff`로 읽고, `ctxflow apply`로 자기 체크아웃에 가져와, 머지된 결과를 기준으로 코드를 씁니다.

자세한 내용은 [ctxflow 동작 원리](docs/how-it-works.ko.md)에 있습니다.

## 빠른 시작

Claude Code 2.1.292 이상, Node.js 22.12 이상, 그리고 모두가 push할 수 있는 remote가 있는 git 저장소가 필요합니다.

1. **플러그인 설치** (컴퓨터마다 한 번). 설치 후 Claude Code를 다시 시작합니다.
   ```bash
   claude plugin install ctxflow --marketplace torajim/ctxflow
   ```
2. **저장소 설정** (팀마다 한 번): 저장소 폴더에서 Claude Code를 실행하고 `/ctxflow:init`을 실행한 뒤, 생성된 파일을 커밋하고 push합니다.
   ```bash
   git add .claude/settings.json ctxflow.config.json .gitignore && git commit -m "Use ctxflow" && git push
   ```
3. **그냥 작업하기.** 팀원은 플러그인을 설치하고, 저장소를 clone하고, `git config user.name`을 설정한 뒤(팀원에게 이 이름으로 보입니다) `claude`를 실행해 폴더를 신뢰하면 됩니다.

예전 npm CLI에서 옮겨 오거나 잘 안 될 때는 [시작하기](docs/getting-started.ko.md)를 보세요.

## 문서

- [시작하기](docs/getting-started.ko.md): 설치, 팀 설정, 슬래시 명령, 문제 해결
- [실제 동작 화면](docs/scenarios.ko.md): 세 가지 시나리오를 단계별로
- [ctxflow 동작 원리](docs/how-it-works.ko.md): 특징, 동기화, 오프라인 복구, 보안
- [레퍼런스](docs/reference.ko.md): CLI 명령어, 작업자 이름, 설정
- [개발](docs/development.ko.md): 빌드, 테스트, 플러그인 구조

## 라이선스

[MIT](LICENSE). Copyright (c) 2025 Stefano Jang
