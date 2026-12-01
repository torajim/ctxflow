[← README로 돌아가기](../README.ko.md) · [English](getting-started.md)

# 시작하기

ctxflow는 **Claude Code 플러그인**으로 배포됩니다. 한 번 설치하면 그 뒤로는 Claude가 ctxflow를 알아서 실행하기 때문에, 팀원 누구도 명령어를 배울 필요가 없습니다.

## 사전 요구사항

- **Claude Code** 2.1.292 이상 (아래 한 줄 설치에 필요)
- **Node.js** 22.12 이상, `PATH`에 있어야 함 (플러그인이 번들된 스크립트를 `node`로 실행)
- **Git**, 그리고 팀원 모두가 push할 수 있는 **remote가 있는 git 저장소** (GitHub, GitLab, 공유 bare 저장소 등). ctxflow는 이 remote로 동기화하므로 git 저장소가 아닌 일반 폴더에서는 동작하지 않습니다
- clone마다 **`git config user.name`** 설정: 팀원에게 이 이름으로 보입니다

저장소를 처음 설정하는 사람의 전체 순서는 다음과 같습니다.

1. 예전 ctxflow CLI가 있으면 삭제 ([0단계](#0-예전-ctxflow-cli-삭제))
2. 플러그인 설치 후 Claude Code 재시작 ([1단계](#1-플러그인-설치-컴퓨터마다-한-번))
3. 폴더가 remote가 있는 git 저장소인지 확인하고 `user.name` 설정 ([2단계](#2-git-저장소-준비))
4. `/ctxflow:init` 실행 후 생성된 파일을 커밋하고 push ([3단계](#3-저장소-설정-팀마다-한-번))

팀원은 0~2단계를 하고(2단계에서 팀 저장소를 clone), [그냥 일하면](#4-그냥-일하기) 됩니다.

## 0. 예전 ctxflow CLI 삭제

플러그인이 되기 전의 ctxflow는 `npm install -g`나 `npm link`로 설치하는 명령이었습니다(예: `/opt/homebrew/bin`이나 `/usr/local/bin`에 설치됨). 아직 남아 있는지 확인하세요.

```bash
type -a ctxflow
```

경로가 출력되면 삭제합니다.

```bash
npm uninstall -g ctxflow
type -a ctxflow        # 아무것도 나오지 않아야 함 ("not found")
```

그래도 경로가 남아 있다면(다른 Node로 설치했거나 직접 복사한 경우) 출력된 파일을 직접 지웁니다. 예: `rm /opt/homebrew/bin/ctxflow`

어느 경우든 플러그인은 자기 ctxflow를 씁니다. Claude 세션이 시작될 때 플러그인의 `ctxflow`를 Claude의 `PATH` 맨 앞에 두고, 다른 ctxflow가 보이면 알려 줍니다. 예전 것을 지우면 터미널에서도 예전 것이 실행되지 않습니다.

## 1. 플러그인 설치 (컴퓨터마다 한 번)

```bash
claude plugin install ctxflow --marketplace torajim/ctxflow
```

Claude Code 안에서는 `/plugin install ctxflow --marketplace torajim/ctxflow`를 입력해도 됩니다. 이전 버전이라면 `/plugin marketplace add torajim/ctxflow` 다음에 `/plugin install ctxflow@ctxflow`를 실행합니다.

플러그인에는 컨텍스트를 공유하는 훅, Claude의 `PATH`에 올라가는 `ctxflow` 명령, `/ctxflow:*` 슬래시 명령, 그리고 언제 무엇을 쓸지 Claude에게 알려 주는 스킬이 들어 있습니다. `npm install`은 필요 없습니다. ctxflow를 쓰지 않는 저장소에서는 훅이 아무 일도 하지 않습니다.

Claude Code가 이미 실행 중이었다면 종료하고 다시 시작해야 플러그인이 로드됩니다.

## 2. git 저장소 준비

ctxflow는 공유 상태를 저장소 remote의 `ctxflow` 브랜치에 두기 때문에, 폴더가 remote가 있는 git 저장소여야 합니다.

- **이미 있는 팀 저장소에 합류할 때**: 저장소를 clone하고 그 clone에서 작업합니다.
- **새로 시작할 때**: 먼저 GitHub/GitLab에 빈 저장소를 만들고, 프로젝트 폴더에서 다음을 실행합니다.
  ```bash
  git init
  git remote add origin <빈 저장소의 url>
  ```

어느 경우든 git에 이름이 설정되어 있지 않다면, 팀원에게 보일 이름을 설정합니다.

```bash
git config user.name "<이름>"
```

## 3. 저장소 설정 (팀마다 한 번)

저장소 폴더에서 Claude Code를 실행하고(`cd`로 이동한 뒤 `claude`), 폴더를 신뢰한 다음 `/ctxflow:init`을 실행합니다. 파일 세 개를 만들어 주니 커밋하고 push하세요.

| 파일 | 역할 |
|------|------|
| `.claude/settings.json` | ctxflow 마켓플레이스를 등록하고, 이 저장소에서 플러그인을 켜고, Claude가 매번 묻지 않고 `ctxflow`를 실행하도록 허용 |
| `ctxflow.config.json` | 이 저장소가 ctxflow를 쓰는 팀 저장소임을 표시 ([설정](reference.ko.md#설정-파일)도 여기에 둘 수 있음) |
| `.gitignore` | 로컬 `.ctxflow/` 상태가 git에 들어가지 않게 함 |

```bash
git add .claude/settings.json ctxflow.config.json .gitignore
git commit -m "Use ctxflow"
git push -u origin HEAD
```

폴더가 git 저장소가 아니면 `/ctxflow:init`은 아무것도 쓰지 않고 멈춥니다. 2단계를 한 뒤 다시 실행하세요. remote가 없거나 `user.name`이 설정되지 않았다면 파일은 만들지만 경고를 보여 줍니다. 둘 다 있어야 누구든 참여할 수 있기 때문입니다.

## 4. 그냥 일하기

팀원은 0~2단계를 하고(저장소 clone), 자기 clone에서 `claude`를 실행해 폴더를 신뢰하면 끝입니다. 코드를 바꾸는 첫 요청을 받으면 Claude가 스스로 ctxflow에 참여하고, 팀원에게는 `git config user.name`으로 보입니다.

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
| `/ctxflow:init` | 저장소를 팀용으로 설정 (3단계) |

## 문제 해결

| 증상 | 해결 방법 |
|---|---|
| `ctxflow init`이 `error: too many arguments`로 실패하거나 `ctxflow --help`에 `init`이 없음 | 예전 ctxflow CLI가 실행되고 있습니다. [0단계](#0-예전-ctxflow-cli-삭제)를 하고, 플러그인을 업데이트(아래)한 뒤 Claude Code를 다시 시작하세요 |
| 세션 시작 때 "another ctxflow is on your PATH" 메시지 | 마찬가지로 예전 CLI를 지우세요([0단계](#0-예전-ctxflow-cli-삭제)). 그동안에도 Claude는 플러그인의 ctxflow를 씁니다 |
| `/ctxflow:init`이 "Not a git repository"라고 함 | [2단계](#2-git-저장소-준비)를 한 뒤 다시 실행하세요 |
| Claude가 참여할 때 `ctxflow needs a git repository with a remote` | remote를 추가하세요: `git remote add origin <url>` |
| `git user.name is not set` | `git config user.name "<이름>"` |

## 업데이트와 삭제

```bash
claude plugin marketplace update ctxflow && claude plugin update ctxflow@ctxflow   # 업데이트
claude plugin uninstall ctxflow@ctxflow                                            # 삭제
```

업데이트한 뒤에는 Claude Code를 다시 시작하세요.
