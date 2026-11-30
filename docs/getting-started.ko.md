[← README로 돌아가기](../README.ko.md) · [English](getting-started.md)

# 시작하기

ctxflow는 **Claude Code 플러그인**으로 배포됩니다. 한 번 설치하면 그 뒤로는 Claude가 ctxflow를 알아서 실행하기 때문에, 팀원 누구도 명령어를 배울 필요가 없습니다.

## 사전 요구사항

- **Claude Code** 2.1.292 이상 (아래 한 줄 설치에 필요)
- **Node.js** 22.12 이상, `PATH`에 있어야 함 (플러그인이 번들된 스크립트를 `node`로 실행)
- **Git** (원격 리포지토리 설정 필요 — GitHub, GitLab 등)

## 1. 플러그인 설치 (컴퓨터마다 한 번)

```bash
claude plugin install ctxflow --marketplace torajim/ctxflow
```

Claude Code 안에서는 `/plugin install ctxflow --marketplace torajim/ctxflow`를 입력해도 됩니다. 이전 버전이라면 `/plugin marketplace add torajim/ctxflow` 다음에 `/plugin install ctxflow@ctxflow`를 실행합니다.

플러그인에는 컨텍스트를 공유하는 훅, Claude의 `PATH`에 올라가는 `ctxflow` 명령, `/ctxflow:*` 슬래시 명령, 그리고 언제 무엇을 쓸지 Claude에게 알려 주는 스킬이 들어 있습니다. `npm install`은 필요 없습니다. ctxflow를 쓰지 않는 저장소에서는 훅이 아무 일도 하지 않습니다.

## 2. 저장소 설정 (팀마다 한 번)

Claude Code에서 `/ctxflow:init`을 실행합니다(터미널에서는 `ctxflow init`). 파일 세 개를 만들어 주니 커밋하고 push하세요.

| 파일 | 역할 |
|------|------|
| `.claude/settings.json` | ctxflow 마켓플레이스를 등록하고, 이 저장소에서 플러그인을 켜고, Claude가 매번 묻지 않고 `ctxflow`를 실행하도록 허용 |
| `ctxflow.config.json` | 이 저장소가 ctxflow를 쓰는 팀 저장소임을 표시 ([설정](reference.ko.md#설정-파일)도 여기에 둘 수 있음) |
| `.gitignore` | 로컬 `.ctxflow/` 상태가 git에 들어가지 않게 함 |

## 3. 그냥 일하기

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

이 컨텍스트는 터미널이 아니라 Claude에게 전달됩니다. Claude가 실제로 무엇을 전달받는지 보려면 Claude에게 `ctxflow debug-hooks`를 실행해 달라고 하세요.

## 슬래시 명령

Claude가 ctxflow를 직접 실행하기 때문에 쓸 일은 많지 않습니다. 방향을 직접 잡고 싶을 때 씁니다.

| 명령 | 하는 일 |
|------|---------|
| `/ctxflow:start <하는 일>` | 이 세션의 작업 시작 |
| `/ctxflow:join [작업]` | 팀원의 진행 중인 작업에 참여 |
| `/ctxflow:status` | 누가 무엇을 하는지, 동기화가 잘 되는지 확인 |
| `/ctxflow:stop` | 현재 작업에서 나가기 |
| `/ctxflow:resolve` | 충돌 난 `git merge` 뒤에 `ctxflow resolve`를 실행하고 남은 충돌을 정리 |
| `/ctxflow:init` | 저장소를 팀용으로 설정 (2단계) |

## 업데이트와 삭제

```bash
claude plugin marketplace update ctxflow && claude plugin update ctxflow@ctxflow   # 업데이트
claude plugin uninstall ctxflow@ctxflow                                            # 삭제
```

## 플러그인 없이 쓰기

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
