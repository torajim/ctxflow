<p align="center">
  <img src="docs/assets/ctxflow-hero.svg" alt="ctxflow - context flows, teams converge" width="720" />
</p>

<p align="center">
  <strong>협업 바이브 코딩을 위한 실시간 LLM 컨텍스트 동기화</strong>
</p>

<p align="center">
  <a href="README.md">English</a> · <a href="LICENSE">MIT License</a>
</p>

---

여러 개발자가 LLM 어시스턴트와 함께 같은 프로젝트를 바이브 코딩하면, 각 어시스턴트의 컨텍스트가 필연적으로 **발산**합니다 — 서로 다른 접근 방식, 중복 작업, 머지 불가능한 코드로 이어지죠.

**ctxflow**는 git orphan branch를 통해 모든 작업자의 컨텍스트를 실시간 동기화하여 이 문제를 해결합니다. 모든 LLM 어시스턴트가 자동으로 다른 사람이 무엇을 하고 있는지, 어떤 결정을 내렸는지, 어디서 충돌 가능성이 있는지를 파악합니다.

## 실제 동작 화면

작은 팀 앱([`demo/teamtodo`](demo/teamtodo): HTTP API, SQLite, 웹 클라이언트)에서 흔히 겪는 세 가지 상황입니다. 각 상황에서 Stefano와 Jimin은 **서로 다른 클론**에서 각자 Claude Code로 작업하고, 마지막에 리드가 두 브랜치를 머지합니다. 작업 중에는 둘 다 커밋, push, pull을 하지 않습니다.

모든 시나리오를 같은 프롬프트로 두 번씩 돌렸습니다. 한 번은 git만으로, 한 번은 ctxflow와 함께입니다. 아래 화면은 모두 그 실행에서 그대로 캡처한 것입니다.

| 상황 | git만 사용 | ctxflow 사용 |
|---|---|---|
| 1. 웹 클라이언트를 만드는 동안 백엔드가 로그인을 쿠키에서 JWT로 변경 | 충돌 없이 머지됨. **로그인 불가**: 로그인 후 모든 요청이 `401` | Stefano의 코드 위에서 JWT 기준으로 클라이언트 작성. 로그인 정상, 테스트 6개 모두 통과 |
| 2. 한 명이 DB 컬럼 이름을 바꾸는 동안 다른 사람이 그 테이블로 리포트 작성 | 충돌 없이 머지됨. **리포트 실행 실패**: `no such column: t.user_id` | 바뀐 컬럼 위에서 리포트 작성. 대체 코드 없음, 테스트 6개 모두 통과 |
| 3. 두 사람이 같은 API에 각자 요청 제한(rate limit) 추가 | 경쟁하는 제한 모듈 두 개를 포함해 **파일 4개 충돌** | 모듈은 분리. 양쪽이 모두 고쳐야 했던 한 줄은 `ctxflow resolve`가 해결, 테스트 16개 모두 통과 |

차이를 만드는 건 각 Claude가 팀원의 메모뿐 아니라 **커밋하지 않은 코드**까지 본다는 점입니다. ctxflow는 작업자마다 diff를 공유하고, 브랜치가 결국 머지된다는 사실을 알려 주며, 그 코드를 읽고(`ctxflow diff`) 그대로 가져와 그 위에서 작업할(`ctxflow apply`) 수 있게 합니다. git은 똑같은 변경을 깔끔하게 머지하고, 양쪽이 같은 줄을 고쳐야 했던 경우에는 어떤 버전을 가져왔는지 ctxflow가 기억해 두었다가 `ctxflow resolve`로 머지를 마무리합니다.

### 1. 인증 계약 변경: 쿠키 → JWT

Stefano는 곧 나올 모바일 앱 때문에 API 인증을 세션 쿠키에서 JWT `Bearer` 토큰으로 바꿉니다. 이어서 Jimin은 Claude에게 웹 클라이언트를 만들어 달라고 하면서 "`src/` 서버의 인증 방식을 참고하라"고 합니다. Jimin의 체크아웃에는 아직 쿠키 서버가 있습니다.

**git만 사용.** Jimin의 Claude는 쿠키 코드를 읽고 쿠키 기반 클라이언트를 만듭니다. git 입장에서는 서로 다른 파일이라 아무 말 없이 머지됩니다. 문제는 누군가 로그인할 때 드러납니다.

<p align="center"><img src="docs/assets/screenshots/scenarios/s1-plain-lead.png" alt="머지 후 git은 충돌이 없다고 하지만 웹 클라이언트가 401을 받고 테스트가 실패하는 화면" width="820" /></p>

**ctxflow 사용.** Jimin의 Claude는 Stefano가 아직 커밋하지 않은 JWT 전환 코드를 보고, 그대로 가져와 그 위에서 클라이언트를 작성합니다.

<p align="center"><img src="docs/assets/screenshots/scenarios/s1-ctx-jimin.png" alt="Jimin의 Claude가 stefano의 커밋 전 변경이 JWT로 바뀌므로 JWT 기준으로 작성했고 ctxflow apply로 그 변경을 가져왔다고 설명하는 화면" width="820" /></p>

<p align="center"><img src="docs/assets/screenshots/scenarios/s1-ctx-lead.png" alt="머지 후 웹 클라이언트가 로그인하고 할 일을 불러오며 테스트가 모두 통과하는 화면" width="820" /></p>

### 2. 스키마 변경: `user_id` → `owner_id`

Stefano는 `todos.user_id`를 `owner_id`로 바꿉니다(마이그레이션 포함). 이어서 Jimin은 `users`와 `todos`를 SQL 한 번으로 묶는 주간 완료율 리포트를 요청합니다.

**git만 사용.** 리포트가 `user_id` 기준으로 작성되어, 머지 후에는 없는 컬럼을 찾습니다.

<p align="center"><img src="docs/assets/screenshots/scenarios/s2-plain-lead.png" alt="머지 후 주간 리포트가 no such column: t.user_id로 실패하는 화면" width="820" /></p>

**ctxflow 사용.** Jimin의 Claude가 `ctxflow apply`로 이름 변경을 체크아웃에 가져와서, 리포트와 테스트가 실제 스키마 위에서 돌아갑니다. 옛 컬럼을 위한 코드는 넣지 않습니다.

<p align="center"><img src="docs/assets/screenshots/scenarios/s2-ctx-jimin.png" alt="Jimin의 Claude가 stefano의 이름 변경을 ctxflow apply로 그대로 가져왔고 옛 user_id를 위한 코드는 넣지 않았다고 설명하는 화면" width="820" /></p>

<p align="center"><img src="docs/assets/screenshots/scenarios/s2-ctx-lead.png" alt="머지 후 주간 리포트가 정상 실행되고 테스트 6개가 모두 통과하는 화면" width="820" /></p>

### 3. 중복 작업: 요청 제한

보안 검토 결과 Stefano는 로그인 실패 횟수 제한을 맡습니다. 같은 날 Jimin은 파트너에게 API를 열기 전에 API 전체 요청 제한을 넣으라는 요청을 받습니다.

**git만 사용.** 두 Claude가 각자 다른 설계로 `src/rateLimit.js`를 만들고, 둘 다 `src/server.js`를 고칩니다.

<p align="center"><img src="docs/assets/screenshots/scenarios/s3-plain-lead.png" alt="git merge가 README.md, src/rateLimit.js, src/server.js, test/rateLimit.test.js에서 충돌을 보고하는 화면" width="820" /></p>

**ctxflow 사용.** Jimin의 Claude는 Stefano의 제한 모듈을 읽고, 자기 모듈은 따로 두면서 Stefano의 `createServer` 옵션 위에 옵션을 추가합니다. 그러려면 Stefano도 고친 줄 하나를 바꿔야 했고, Claude는 그 사실을 미리 알렸습니다.

<p align="center"><img src="docs/assets/screenshots/scenarios/s3-ctx-jimin.png" alt="Jimin의 Claude가 stefano의 작업을 가져와 createServer 시그니처 한 줄 외에는 그대로 두었고 그 줄은 ctxflow resolve로 해결된다고 설명하는 화면" width="820" /></p>

git은 두 브랜치를 옛 코드와 비교하기 때문에 그 줄에서 여전히 멈춥니다. `ctxflow resolve`는 Jimin이 가져온 버전을 기준으로 다시 머지하고, 그러면 Jimin의 수정만 남습니다.

<p align="center"><img src="docs/assets/screenshots/scenarios/s3-ctx-lead.png" alt="git merge가 src/server.js 한 곳에서 충돌을 보고하고 ctxflow resolve가 해결한 뒤 테스트 16개가 모두 통과하는 화면" width="820" /></p>

어느 실행에서도 두 사람은 메시지를 주고받지 않았습니다. 직접 재현하려면 [`demo/scenarios`](demo/scenarios)를 보세요. 아래 [데모 실행 가이드](#데모-실행-가이드)는 폴더 하나로 줄인 간단한 버전입니다.

## 특징

- **한 줄 설치.** CLI까지 번들된 Claude Code 플러그인: npm도 빌드도 필요 없음.
- **배울 것 없음.** 설정 파일 하나를 커밋하면 팀원의 Claude가 첫 요청 때 스스로 ctxflow에 참여.
- **설정 불필요.** git remote 감지, 동기화 채널 생성, 동기화 시작까지 첫 사용 때 자동 처리.
- **세션 기반.** 각 터미널 세션이 고유 세션 ID를 부여받아, 같은 사용자도 여러 작업을 동시에 수행 가능.
- **로컬 우선.** 오프라인에서도 작동, 네트워크 가능 시 동기화.
- **설계상 머지 충돌 없음.** 각 워커가 자기 파일만 수정 (세션 ID 기반) — 구조적으로 충돌 불가능.
- **메모뿐 아니라 팀원의 코드까지.** 각 작업자의 커밋 전 diff도 공유합니다. Claude는 `ctxflow diff`로 읽고, `ctxflow apply`로 그 위에서 작업하며, 팀원이 바꾼 파일을 수정하기 직전에 그 변경을 바로 봅니다.
- **머지를 전제로 동작.** 브랜치가 결국 머지된다는 걸 Claude에게 알려 주므로, 보이지 않는 코드에 대비한 우회 코드 대신 머지 후 상태를 기준으로 작성합니다. 양쪽이 같은 줄을 고쳐야 했던 충돌은 `ctxflow resolve`가 해결합니다.
- **적응적 컨텍스트 주입.** 평소엔 요약, 파일 겹침 감지 시 상세 경고.
- **백그라운드 데몬.** 설정 가능한 동기화 주기 (기본 5초), 사용자에게 투명하게 동작.
- **보안 강화.** 경로 탐색 방지, 입력 크기 제한, 원자적 파일 연산, lock 만료 감지.

## 동작 원리

```
┌─────────────┐                          ┌─────────────┐
│  Worker A    │    git orphan branch     │  Worker B    │
│  (Claude)    │◄────── "ctxflow" ──────►│  (Claude)    │
│              │      자동 push/pull       │              │
│ PreToolUse   │       5초 간격            │ PreToolUse   │
│ 훅이 B의     │                          │ 훅이 A의     │
│ 컨텍스트 주입│                          │ 컨텍스트 주입│
└─────────────┘                          └─────────────┘
```

각 워커의 LLM은 매 도구 사용 전 `<system-reminder>`를 주입받아, 다른 워커의 상태, 최근 파일 변경, 접근 방식 메모를 확인합니다.

## 시작하기

ctxflow는 **Claude Code 플러그인**으로 배포됩니다. 한 번 설치하면 그 뒤로는 Claude가 ctxflow를 알아서 실행하기 때문에, 팀원 누구도 명령어를 배울 필요가 없습니다.

### 사전 요구사항

- **Claude Code** 2.1.292 이상 (아래 한 줄 설치에 필요)
- **Node.js** 22.12 이상, `PATH`에 있어야 함 (플러그인이 번들된 스크립트를 `node`로 실행)
- **Git** (원격 리포지토리 설정 필요 — GitHub, GitLab 등)

### 1. 플러그인 설치 (컴퓨터마다 한 번)

```bash
claude plugin install ctxflow --marketplace torajim/ctxflow
```

Claude Code 안에서는 `/plugin install ctxflow --marketplace torajim/ctxflow`를 입력해도 됩니다. 이전 버전이라면 `/plugin marketplace add torajim/ctxflow` 다음에 `/plugin install ctxflow@ctxflow`를 실행합니다.

플러그인에는 컨텍스트를 공유하는 훅, Claude의 `PATH`에 올라가는 `ctxflow` 명령, `/ctxflow:*` 슬래시 명령, 그리고 언제 무엇을 쓸지 Claude에게 알려 주는 스킬이 들어 있습니다. `npm install`은 필요 없습니다. ctxflow를 쓰지 않는 저장소에서는 훅이 아무 일도 하지 않습니다.

### 2. 저장소 설정 (팀마다 한 번)

Claude Code에서 `/ctxflow:init`을 실행합니다(터미널에서는 `ctxflow init`). 파일 세 개를 만들어 주니 커밋하고 push하세요.

| 파일 | 역할 |
|------|------|
| `.claude/settings.json` | ctxflow 마켓플레이스를 등록하고, 이 저장소에서 플러그인을 켜고, Claude가 매번 묻지 않고 `ctxflow`를 실행하도록 허용 |
| `ctxflow.config.json` | 이 저장소가 ctxflow를 쓰는 팀 저장소임을 표시 ([설정](#설정-파일)도 여기에 둘 수 있음) |
| `.gitignore` | 로컬 `.ctxflow/` 상태가 git에 들어가지 않게 함 |

### 3. 그냥 일하기

팀원은 저장소를 clone하고, 플러그인이 없다면 1단계로 설치하고, `claude`를 실행해 폴더를 신뢰하면 끝입니다. 코드를 바꾸는 첫 요청을 받으면 Claude가 스스로 ctxflow에 참여합니다.

아래는 실제 실행 기록(일부 생략)입니다. Stefano의 Claude가 다른 clone에서 API를 JWT로 바꾸는 동안, Jimin이 웹 클라이언트를 요청한 경우입니다.

```
❯ Build the web client in client/api.js ... Base it on how the server in src/ handles auth.

● Joining ctxflow first, as the repository requires.
● Bash(ctxflow list ...)
● A teammate (stefano) is actively replacing the `sid` cookie with JWT bearer tokens, which is
  exactly what this client depends on. Let me check their notes for the new interface.
● Bash(ctxflow start "Build web client client/api.js (login/getMe/listTodos/addTodo/toggleTodo) + test" ...)
  ...
● I didn't base it on how src/ handles auth today. When I joined ctxflow (task _Dus5DiuYC), I saw
  that stefano is in the middle of replacing the sid session cookie with JWT tokens. ...
```

요청이 팀원의 작업을 이어 가는 것이면 그 작업에 참여하고, 아니면 새 작업을 시작합니다. 자기 접근 방식을 `.ctxflow/context/<session-id>.md`에 짧게 적고, 그 뒤로는 프롬프트마다, 그리고 도구를 쓰기 전마다 팀원 전원의 작업, 노트, 최근 수정 파일을 받아 봅니다.

```
[ctxflow] collaboration status:
- jimin: "User profile API" | Using Drizzle ORM, building REST endpoints
  recent: src/api/users.ts (+CRUD endpoints), src/db/schema.ts (+users table)
```

두 사람이 같은 파일을 고치면 요약이 상세 경고로 바뀝니다.

```
  ⚠ conflict: src/types/index.ts (stefano, jimin)
```

### 슬래시 명령

Claude가 ctxflow를 직접 실행하기 때문에 쓸 일은 많지 않습니다. 방향을 직접 잡고 싶을 때 씁니다.

| 명령 | 하는 일 |
|------|---------|
| `/ctxflow:start <하는 일>` | 이 세션의 작업 시작 |
| `/ctxflow:join [작업]` | 팀원의 진행 중인 작업에 참여 |
| `/ctxflow:status` | 누가 무엇을 하는지, 동기화가 잘 되는지 확인 |
| `/ctxflow:stop` | 현재 작업에서 나가기 |
| `/ctxflow:resolve` | 충돌 난 `git merge` 뒤에 `ctxflow resolve`를 실행하고 남은 충돌을 정리 |
| `/ctxflow:init` | 저장소를 팀용으로 설정 (2단계) |

### 업데이트와 삭제

```bash
claude plugin marketplace update ctxflow && claude plugin update ctxflow@ctxflow   # 업데이트
claude plugin uninstall ctxflow@ctxflow                                            # 삭제
```

### 플러그인 없이 쓰기

다른 에이전트를 쓰거나 Claude Code 밖의 터미널에서 ctxflow를 쓰려면 npm CLI를 설치합니다.

```bash
git clone https://github.com/torajim/ctxflow.git
cd ctxflow && npm install && npm run build && npm link
```

그런 다음 터미널마다 Claude를 켜기 전에 세션을 시작합니다.

```bash
cd my-project
ctxflow start "JWT 인증 미들웨어 구현"   # 또는 `ctxflow`로 작업을 골라 참여
claude
```

플러그인이 없으면 `ctxflow start`와 `ctxflow join`이 `.claude/settings.local.json`에 훅을 설치합니다. 플러그인이 켜져 있으면 이 파일을 건드리지 않고, 예전 npm 설치가 남긴 훅은 지워서 훅이 두 번 실행되지 않게 합니다. 새 Claude 세션은 아직 다른 Claude 세션이 가져가지 않은 가장 최근 ctxflow 세션을 가져갑니다. 특정 세션에 고정하려면 `claude` 실행 전에 `export CTXFLOW_SESSION=<session-id>`를 설정하세요. CLI 삭제는 `npm unlink -g ctxflow`입니다.

## 데모 실행 가이드

로컬에서 두 터미널로 바로 따라할 수 있는 완전한 데모입니다. 외부 서버 없이 로컬 bare git repo를 remote로 사용합니다.

### 준비

```bash
# bare repo 생성 (remote 역할)
git init --bare /tmp/ctxflow-demo-remote.git

# 프로젝트 생성
mkdir /tmp/ctxflow-demo && cd /tmp/ctxflow-demo
git init
git remote add origin /tmp/ctxflow-demo-remote.git
echo '# ctxflow demo' > README.md
git add README.md && git commit -m "init"
git push -u origin main
```

저장소에서 ctxflow를 켭니다. `/tmp/ctxflow-demo`에서 `claude`를 열어 `/ctxflow:init`을 실행하고 종료한 뒤, 만들어진 파일을 커밋합니다(npm CLI가 있다면 `ctxflow init`도 같은 일을 합니다).

```bash
git add -A && git commit -m "Use ctxflow" && git push
```

아래 두 터미널은 이 폴더 하나에서 작업합니다. `CTXFLOW_WORKER`로 서로 다른 이름을 줍니다. 실제 팀에서는 각자 clone과 `git config user.name`이 있으니 필요 없습니다.

### 터미널 1 — Stefano

```bash
cd /tmp/ctxflow-demo
CTXFLOW_WORKER="stefano" claude
```

폴더를 신뢰한 뒤 다음 프롬프트를 입력합니다. Claude가 코드를 쓰기 전에 ctxflow 작업을 시작합니다:

```
간단한 Todo 유틸리티를 TypeScript로 만들어줘 (의존성 없이 순수 .ts 파일):
1. src/types.ts — Todo 인터페이스 export (필드: id (string), title (string), completed (boolean))
2. src/store.ts — TodoStore 클래스 export. 메서드: add(title: string): Todo, list(): Todo[], toggle(id: string): void. 배열을 인메모리 저장소로 사용하고 ID는 Math.random().toString(36).slice(2)로 생성.
```

Claude가 두 파일을 모두 생성할 때까지 기다립니다.

### 터미널 2 — Jimin

**새 터미널**을 엽니다:

```bash
cd /tmp/ctxflow-demo
CTXFLOW_WORKER="jimin" claude
```

다음 프롬프트를 입력합니다. Claude가 활성 작업 목록에서 Stefano의 작업을 보고 참여하거나 자기 작업을 시작합니다:

```
Todo 포맷터를 TypeScript로 만들어줘:
1. src/types.ts — Todo 인터페이스가 있는지 확인 (id, title, completed 필드)
2. src/formatter.ts — formatTodo(todo: Todo): string ("[ ] 제목" 또는 "[x] 제목" 반환)과 formatList(todos: Todo[]): string (모든 Todo를 번호와 함께 포맷) 함수 export.
```

### 확인할 수 있는 것

아래 메시지들은 hook을 통해 **Claude(LLM)의 컨텍스트에 자동 주입**됩니다. 매 도구 사용 전에 주입되어 Claude가 협업 상황을 파악하지만, **터미널에는 표시되지 않습니다**. 확인 방법:

- **주입될 내용 미리보기:** 아무 터미널에서 `ctxflow debug-hooks` 실행
- **Claude가 받았는지 확인:** Claude에게 "ctxflow collaboration context가 보이니?" 라고 질문

<p align="center"><img src="docs/assets/screenshots/4-injected-context.png" alt="ctxflow debug-hooks 출력: jimin의 접근 방식 메모, 최근 파일, src/types.ts 충돌 경고" width="820" /></p>

Claude에게 실제로 무엇이 주입되는지는 `ctxflow debug-hooks`로 볼 수 있습니다. 위 화면은 Jimin도 임시 `src/types.ts`를 만든 뒤 Stefano 쪽에서 본 내용으로, Jimin의 접근 방식 메모와 최근 파일, 겹침 경고가 함께 보입니다.

**컨텍스트 공유** — Worker B의 Claude가 도구를 사용할 때 자동으로 받는 내용:

```
[ctxflow] collaboration status:
- stefano: "Todo 유틸리티 라이브러리 만들기"
  recent: src/types.ts (+modified types.ts), src/store.ts (+modified store.ts)

[ctxflow] When making key architectural decisions or changing your approach,
please update .ctxflow/context/<session-id>.md with a brief summary.
```

Worker B의 Claude는 `src/types.ts`에 이미 `Todo` 인터페이스가 있다는 것을 알고, 중복 정의 없이 기존 것을 재사용할 수 있습니다.

**충돌 감지** — 두 워커가 `src/types.ts`를 수정하면 ctxflow가 경고합니다:

```
[ctxflow] collaboration status:
- jimin: "Todo 유틸리티 라이브러리 만들기"
  recent: src/types.ts (+modified types.ts), src/formatter.ts (+modified formatter.ts)
  ⚠ conflict: src/types.ts (stefano, jimin)
```

이것이 핵심 가치입니다: ctxflow 없이는 Worker B의 Claude가 인터페이스를 모르고 덮어쓰거나 중복 정의할 수 있습니다. ctxflow가 있으면 겹침을 감지하고 조율합니다.

### 상태 확인

아무 터미널에서 실행하거나, Claude에게 Bash 도구로 실행을 요청할 수 있습니다:

```bash
ctxflow status
```

```
ctxflow status

  Daemon: running
  Sync: ok (just now)
  Sessions: 2
    <session-A> (stefano) - working - "Todo 유틸리티 라이브러리 만들기"
    <session-B> (jimin) - working - "Todo 유틸리티 라이브러리 만들기"
```

### 정리

```bash
# 각 터미널에서 세션 종료 (--session으로 지정)
ctxflow stop --session <session-id>

# 잔여 데이터 정리
ctxflow cleanup

# 데모 파일 삭제
rm -rf /tmp/ctxflow-demo /tmp/ctxflow-demo-remote.git
```

## 프로젝트 구조

```
.ctxflow/                          # 자동 생성, gitignore됨
├── tasks/
│   └── {task-id}.json             # 태스크 메타데이터
├── workers/
│   └── {session-id}.json          # 각 세션이 자기 파일만 수정
├── sessions/
│   └── {session-id}.json          # 세션-태스크 매핑 (로컬 전용, 동기화 안 됨)
├── bindings/
│   └── {claude-session-id}        # Claude Code 세션 → ctxflow 세션 연결 (로컬 전용)
├── context/
│   └── {session-id}.md            # 접근 방식 메모 (LLM이 작성)
├── changes/
│   ├── {session-id}.patch         # 공유 기준 커밋 대비 커밋 전 diff
│   └── {session-id}.json          # 그 diff의 파일별 요약
├── applied/
│   └── {session-id}.json          # `ctxflow apply`로 가져온 팀원 버전 기록
├── locks/
│   └── {name}.lock/               # 원자적 디렉토리 기반 lock
├── .sync/                         # orphan branch 동기화용 git 저장소
├── current-session                # 자동 저장된 현재 세션 ID
├── daemon.pid                     # 백그라운드 데몬 PID
├── daemon.lock/                   # 데몬 싱글톤 lock
└── debug.log                      # 데몬 디버그 로그
```

## CLI 레퍼런스

| 명령어 | 설명 |
|--------|------|
| `ctxflow` | 인터랙티브 플로우: 활성 작업 표시, 참여 또는 생성 |
| `ctxflow start <설명>` | 새 작업 생성 및 시작 |
| `ctxflow join <task-id>` | 기존 활성 작업에 참여 |
| `ctxflow list` | 모든 활성 작업 및 참여자 목록 |
| `ctxflow status` | 데몬 및 세션 상태 확인 |
| `ctxflow stop` | 현재 작업 중단 |
| `ctxflow stop --session <id>` | 특정 세션 중단 |
| `ctxflow cleanup` | 비활성 워커 및 완료 태스크 정리 |
| `ctxflow diff <팀원> [경로...]` | 팀원의 커밋 전 변경 보기 |
| `ctxflow apply <팀원> [경로...]` | 팀원의 커밋 전 변경을 내 작업 트리에 그대로 적용 |
| `ctxflow resolve` | 충돌 난 `git merge` 뒤에, `ctxflow apply`로 가져온 팀원 버전을 기준으로 파일을 다시 머지. ctxflow 세션 없이도 저장소의 어느 클론에서나 동작 |
| `ctxflow init [--marketplace <owner/repo>]` | 저장소를 팀용으로 설정: `.claude/settings.json`, `ctxflow.config.json`, `.gitignore` 항목 작성 |
| `ctxflow debug-hooks` | hook 설정 확인 및 주입될 컨텍스트 미리보기 |

플러그인을 쓰면 Claude가 Bash 도구로 이 명령들을 실행합니다(플러그인이 그 도구의 `PATH`에 `ctxflow`를 올려 둡니다). 사용자 터미널에서 직접 쓰려면 npm CLI가 필요합니다.

### 내부 명령어 (훅에서 사용)

| 명령어 | 설명 |
|--------|------|
| `ctxflow context --format <hook\|text>` | 컨텍스트 출력 생성 |
| `ctxflow on-edit --file <경로>` | 파일 변경 기록 |
| `ctxflow on-session-start` | 새 Claude 세션을 ctxflow 세션에 연결하거나, 팀 저장소라면 Claude에게 참여를 요청 |
| `ctxflow on-session-end` | 워커를 idle 상태로 전환 |

### 환경변수

| 변수 | 설명 |
|------|------|
| `CTXFLOW_WORKER` | 워커 이름 오버라이드 (기본값: `git config user.name`). 같은 repo에서 여러 터미널을 사용할 때 유용합니다. |
| `CTXFLOW_SESSION` | 현재 세션 ID. Claude Code 세션별로 자동 감지되며(`.ctxflow/bindings/`), 없으면 `.ctxflow/current-session`을 사용합니다. 수동 오버라이드가 필요할 때만 설정합니다. |

### 설정 파일

프로젝트 루트의 `ctxflow.config.json`은 팀 저장소 표시입니다. 이 파일이 있으면 아직 참여하지 않은 Claude 세션이 첫 요청 때 참여하라는 안내를 받습니다. `ctxflow init`은 빈 파일(`{}`)로 만듭니다. 다음 기본값도 여기서 바꿀 수 있습니다:

```json
{
  "syncIntervalMs": 5000,
  "inactiveThresholdMs": 60000,
  "maxFilesTouched": 50,
  "pushMaxRetries": 3,
  "pushRetryBaseMs": 500,
  "conflictWindowMs": 7200000,
  "heartbeatIntervalMs": 20000,
  "maxSyncCommits": 200,
  "shareChanges": true
}
```

`shareChanges: false`로 두면 커밋 전 diff를 공유하지 않습니다. 팀원은 메모와 파일 목록만 보게 됩니다.

데몬 재시작 없이 변경사항이 자동 반영됩니다.

## 동기화 방식

ctxflow는 `ctxflow`라는 이름의 **git orphan branch**를 동기화 채널로 사용합니다:

1. 이 브랜치에는 `.ctxflow/` 상태 파일만 존재합니다 (소스 코드 없음)
2. 각 워커는 자기 파일만 수정합니다 (`workers/{session-id}.json`, `context/{session-id}.md`)
3. 백그라운드 데몬이 설정 가능한 간격으로 push/pull합니다 (기본 5초)
4. 파일이 겹치지 않으므로 `git rebase`는 항상 깨끗하게 성공합니다
5. 변화가 없으면 하트비트만 `heartbeatIntervalMs`(기본 20초)마다 커밋됩니다. 커밋 전 diff는 하트비트(그리고 Claude의 턴이 끝날 때)와 함께 갱신되므로, 코드 공유 때문에 커밋이 따로 늘지 않습니다
6. 브랜치 커밋이 `maxSyncCommits`(기본 200)를 넘으면 같은 내용의 커밋 하나로 압축되고, 다른 워커는 다음 동기화 때 압축된 브랜치를 자동으로 받습니다

충돌 경고는 작업 중(`working`)이거나 턴 사이 대기(`idle`)인 워커가 최근 `conflictWindowMs`(기본 2시간) 안에 같은 파일을 수정했을 때 표시됩니다.

즉, **N명이 동시에 동기화해도 머지 충돌이 발생하지 않습니다**.

## 오프라인 및 복구

| 상황 | 동작 | 복구 |
|------|------|------|
| 순간 끊김 | 데몬이 다음 주기에 재시도 | 자동 |
| 장기 오프라인 | 로컬 작업 계속, 상대방에겐 "disconnected" 표시 | 재연결 시 catch-up 동기화 |
| 데몬 크래시 | `ctxflow start`가 자동 재시작 | 자동 |
| 워커 크래시 | 하트비트 타임아웃 (60초) → disconnected 표시 | 자동 |
| 세션 없음 | 데몬 자동 종료 | 자동 |
| 오래된 lock | PID + 타임스탬프로 감지 (120초 임계값) | 자동 |

## 보안

ctxflow에는 다음과 같은 보안 강화 조치가 포함되어 있습니다:

- **경로 탐색 방지.** 파일 경로를 `path.relative()`로 검증하여 프로젝트 루트 외부 접근을 차단합니다.
- **입력 크기 제한.** stdin 입력을 1 MB로 제한하며, 증분 검사로 메모리 고갈을 방지합니다.
- **원자적 파일 연산.** 모든 상태 파일은 tmp + rename 방식으로 작성되어 손상을 방지합니다.
- **Lock 만료 감지.** Lock에 PID + 타임스탬프를 저장하며, 죽거나 재활용된 프로세스의 오래된 lock을 자동 회수합니다.
- **ID 위생 처리.** 모든 태스크/세션 ID는 `[\w-]+` 패턴과 128자 제한으로 검증됩니다.
- **에러 경계.** 모든 CLI 명령이 try-catch로 감싸져 예상치 못한 크래시를 방지합니다.
- **팀원 노트 크기 제한과 구분 표기.** 주입되는 팀원 접근 방식 노트는 1인당 2,000자로 제한되며, 지시가 아니라 상대 작업에 대한 정보라고 표시됩니다.
- **커밋 전 코드가 공유 브랜치로 올라갑니다.** `shareChanges`가 켜져 있으면(기본값) 공유 기준 커밋 대비 diff를 같은 원격의 `ctxflow` 브랜치에 push합니다. git이 커밋할 파일만 포함하고(`.gitignore` 준수, `.ctxflow/`와 `.claude/`는 항상 제외), 256KB가 넘는 diff는 파일 목록으로 대체합니다.
- **셸 없이 git 직접 실행.** 동기화는 `git` CLI를 인자 배열로 실행하고(셸 미사용), 사용자의 git 설정(SSH, 인증, 프록시)은 그대로 쓰며, 자동 생성 커밋에는 사용자의 커밋 훅과 서명을 적용하지 않습니다.

## 개발

```bash
npm install          # 의존성 설치
npm run build        # TypeScript를 dist/로 컴파일하고 플러그인용 CLI 번들 생성
npm test             # 테스트 실행 (vitest)
npm run dev          # 감시 모드
```

이 저장소는 플러그인 마켓플레이스이기도 합니다:

```
.claude-plugin/marketplace.json    # 마켓플레이스 "ctxflow", ./plugin을 등록
plugin/
├── .claude-plugin/plugin.json
├── bin/ctxflow                    # 실행 스크립트, Bash 도구의 PATH에 올라감
├── lib/ctxflow.mjs                # src/와 의존성을 묶은 번들 (자동 생성)
├── hooks/hooks.json               # SessionStart, UserPromptSubmit, PreToolUse, PostToolUse, Stop
├── commands/                      # /ctxflow:start, join, status, stop, resolve, init
└── skills/team-context/SKILL.md   # Claude가 언제 참여하고 공유 컨텍스트를 읽고 쓸지
```

플러그인은 git에서 바로 설치되기 때문에 `plugin/lib/ctxflow.mjs`와 `dist/`를 커밋합니다. `src/`를 바꾼 뒤에는 `npm run build`를 실행하세요. 번들이 오래되면 테스트가 실패합니다. 로컬 체크아웃을 시험하려면 저장소 루트에서 `claude plugin marketplace add ./`를 실행하고 `ctxflow@ctxflow`를 설치합니다.

## 라이선스

이 프로젝트는 [MIT License](LICENSE)에 따라 라이선스가 부여됩니다.

Copyright (c) 2025 Stefano Jang
