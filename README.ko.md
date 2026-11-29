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

같은 저장소를 두 곳에 클론하고 각자 Claude Code를 실행해서 찍은 실제 화면입니다. 서로의 코드는 pull하지 않았고, 공유하는 것은 ctxflow 동기화 브랜치뿐입니다.

Stefano의 Claude가 먼저 `src/types.ts`에 `Todo { id, title, done, priority, due? }` 모델을 만들었습니다. 이어서 Jimin이 자기 Claude에게 포매터를 만들고 "필요한 Todo 타입은 알아서 정의하라"고 시켰습니다. Claude는 비슷하지만 다른 `Todo`를 하나 더 만드는 대신 Stefano의 모양을 그대로 따랐습니다. `src/types.ts`가 아직 Jimin 쪽에 없으니 같은 모양의 사본을 두고, 머지한 뒤에는 Stefano의 타입을 import하라고 남겼습니다.

<p align="center"><img src="docs/assets/screenshots/1-reuse-teammate-type.png" alt="Jimin의 Claude가 ctxflow로 Stefano의 Todo 모양을 보고 그대로 맞췄다고 설명하는 화면" width="820" /></p>

이후 Stefano가 자기 Claude에게 `done`을 `completed`로 바꾸라고 합니다. Claude는 변경을 마친 뒤, 한 번도 본 적 없는 Jimin 쪽 코드가 이 변경으로 깨진다는 사실까지 짚어 줍니다.

<p align="center"><img src="docs/assets/screenshots/2-breaking-change-warning.png" alt="Stefano의 Claude가 done을 completed로 바꾸면 jimin의 포매터가 깨진다고 경고하는 화면" width="820" /></p>

몇 초 뒤 Jimin이 짧게 물어봅니다. Claude는 도구를 하나도 쓰지 않고 답하는데도 이미 이름 변경을 알고 있습니다.

<p align="center"><img src="docs/assets/screenshots/3-teammate-gets-the-news.png" alt="Jimin의 Claude가 Stefano의 필드 이름 변경을 알리고 반영하겠냐고 묻는 화면" width="820" /></p>

누구도 메시지를 보내지 않았습니다. [데모 실행 가이드](#데모-실행-가이드)는 작업 폴더 하나로 이를 단순화한 버전입니다. 위 화면을 그대로 재현하려면 같은 원격에서 저장소를 두 번 클론하고, `done` 필드를 쓰는 `Todo`로 시작한 뒤 두 번째 클론이 참여한 다음에 이름을 바꾸면 됩니다.

## 특징

- **인터랙티브 CLI.** `ctxflow`로 활성 작업 확인, 참여 또는 새로 생성 — 한 번에 처리.
- **설정 불필요.** git remote 자동 감지, 동기화 채널 생성, Claude Code 훅 설치 — 첫 실행에 전부 자동 처리.
- **세션 기반.** 각 터미널 세션이 고유 세션 ID를 부여받아, 같은 사용자도 여러 작업을 동시에 수행 가능.
- **로컬 우선.** 오프라인에서도 작동, 네트워크 가능 시 동기화.
- **설계상 머지 충돌 없음.** 각 워커가 자기 파일만 수정 (세션 ID 기반) — 구조적으로 충돌 불가능.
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

### 사전 요구사항

- **Node.js** 22.12+
- **Git** (원격 리포지토리 설정 필요 — GitHub, GitLab 등)
- **Claude Code** (자동 훅 연동)

### 설치

```bash
git clone https://github.com/torajim/ctxflow.git
cd ctxflow
npm install
npm run build
npm link
```

설치 확인:

```bash
ctxflow --version   # 0.1.0
```

### 삭제

```bash
npm unlink -g ctxflow
```

### 빠른 시작

#### 1. 작업 시작

프로젝트 디렉토리에서 터미널을 열고 실행합니다:

```bash
cd my-project
ctxflow
```

첫 실행 시 ctxflow가 자동으로:
- `git config user.name`을 워커 식별자로 사용합니다 (미설정 시 입력 요청)
- 활성 작업 목록을 표시하거나 새 작업 생성을 안내합니다
- `.ctxflow/` 디렉토리를 생성합니다 (자동으로 gitignore에 추가)
- Claude Code 훅을 `.claude/settings.local.json`에 설치합니다
- 백그라운드 동기화 데몬을 시작합니다

직접 새 작업을 시작할 수도 있습니다:

```bash
ctxflow start "JWT 인증 미들웨어 구현"
```

#### 2. LLM과 코딩

세션이 자동 저장되므로 바로 Claude Code를 시작하면 됩니다:

```bash
claude
```

이미 실행 중인 Claude Code 세션 안에서 Bash 도구로 `ctxflow start`를 실행해도 됩니다. 별도 터미널이 필요 없습니다.

한 프로젝트 디렉토리를 여러 터미널이 함께 써도 됩니다. 새 Claude Code 세션은 아직 다른 Claude 세션이 가져가지 않은 가장 최근의 ctxflow 세션을 자기 것으로 연결하므로, 한 터미널에서 `ctxflow start` 후 바로 `claude`를 실행한 다음 다음 터미널로 넘어가세요. 세션을 명시적으로 고정하려면 `claude` 실행 전에 `export CTXFLOW_SESSION=<session-id>`를 설정합니다.

이제부터 프롬프트를 보낼 때와 Claude가 도구를 사용할 때마다, 팀원들이 무엇을 하고 있는지 자동으로 컨텍스트를 받습니다:

```
[ctxflow] collaboration status:
- jimin: "사용자 프로필 API" | Drizzle ORM 사용, REST 엔드포인트 구축 중
  recent: src/api/users.ts (+CRUD endpoints), src/db/schema.ts (+users 테이블)

[ctxflow] When making key architectural decisions or changing your approach,
please update .ctxflow/context/<session-id>.md with a brief summary.
```

#### 3. 팀원이 참여

다른 머신(또는 터미널)에서 팀원이 기존 작업에 참여하거나 새 작업을 만듭니다:

```bash
cd my-project
ctxflow
```

```
ctxflow - collaboration status

Active tasks:
  [1] JWT 인증 미들웨어 구현 (abc123)
      stefano (working, 방금 전)
  [N] Create a new task

Select a task to join, or N to create new:
```

또는 작업 ID로 직접 참여:

```bash
ctxflow join abc123
```

팀원의 Claude는 이제 자동으로 나의 작업 컨텍스트를 보고, 나의 Claude도 팀원의 컨텍스트를 봅니다.

#### 4. 충돌 감지

두 워커가 같은 파일을 수정하면, ctxflow가 자동으로 상세 모드로 전환합니다:

```
[ctxflow] collaboration status:
- jimin: "사용자 프로필 API" | Drizzle ORM, REST 패턴
  recent: src/api/users.ts (+CRUD endpoints)

  ⚠ conflict: src/types/index.ts (stefano, jimin)

[ctxflow] ...
```

#### 5. 작업 종료

```bash
ctxflow stop
```

여러 세션이 활성화되어 있으면 특정 세션을 지정합니다:

```bash
ctxflow stop --session <session-id>
```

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

### 터미널 1 — Stefano

```bash
cd /tmp/ctxflow-demo
export CTXFLOW_WORKER="stefano"
ctxflow start "Todo 유틸리티 라이브러리 만들기"
```

세션이 자동 저장됩니다. Claude Code를 실행합니다:

```bash
claude
```

Claude에게 다음 프롬프트를 입력합니다:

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
export CTXFLOW_WORKER="jimin"
ctxflow
```

활성 작업 목록에서 선택하면 세션이 자동 저장됩니다. Claude Code를 실행합니다:

```bash
claude
```

Claude에게 다음 프롬프트를 입력합니다:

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
| `ctxflow debug-hooks` | hook 설정 확인 및 주입될 컨텍스트 미리보기 |

### 내부 명령어 (훅에서 사용)

| 명령어 | 설명 |
|--------|------|
| `ctxflow context --format <hook\|text>` | 컨텍스트 출력 생성 |
| `ctxflow on-edit --file <경로>` | 파일 변경 기록 |
| `ctxflow on-session-end` | 워커를 idle 상태로 전환 |

### 환경변수

| 변수 | 설명 |
|------|------|
| `CTXFLOW_WORKER` | 워커 이름 오버라이드 (기본값: `git config user.name`). 같은 repo에서 여러 터미널을 사용할 때 유용합니다. |
| `CTXFLOW_SESSION` | 현재 세션 ID. Claude Code 세션별로 자동 감지되며(`.ctxflow/bindings/`), 없으면 `.ctxflow/current-session`을 사용합니다. 수동 오버라이드가 필요할 때만 설정합니다. |

### 설정 파일

프로젝트 루트에 `ctxflow.config.json`을 생성하여 기본값을 변경할 수 있습니다 (선택사항):

```json
{
  "syncIntervalMs": 5000,
  "inactiveThresholdMs": 60000,
  "maxFilesTouched": 50,
  "pushMaxRetries": 3,
  "pushRetryBaseMs": 500,
  "conflictWindowMs": 7200000,
  "heartbeatIntervalMs": 20000,
  "maxSyncCommits": 200
}
```

데몬 재시작 없이 변경사항이 자동 반영됩니다.

## 동기화 방식

ctxflow는 `ctxflow`라는 이름의 **git orphan branch**를 동기화 채널로 사용합니다:

1. 이 브랜치에는 `.ctxflow/` 상태 파일만 존재합니다 (소스 코드 없음)
2. 각 워커는 자기 파일만 수정합니다 (`workers/{session-id}.json`, `context/{session-id}.md`)
3. 백그라운드 데몬이 설정 가능한 간격으로 push/pull합니다 (기본 5초)
4. 파일이 겹치지 않으므로 `git rebase`는 항상 깨끗하게 성공합니다
5. 변화가 없으면 하트비트만 `heartbeatIntervalMs`(기본 20초)마다 커밋됩니다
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
- **셸 없이 git 직접 실행.** 동기화는 `git` CLI를 인자 배열로 실행하고(셸 미사용), 사용자의 git 설정(SSH, 인증, 프록시)은 그대로 쓰며, 자동 생성 커밋에는 사용자의 커밋 훅과 서명을 적용하지 않습니다.

## 개발

```bash
npm install          # 의존성 설치
npm run build        # TypeScript 컴파일
npm test             # 테스트 실행 (vitest)
npm run dev          # 감시 모드
```

## 라이선스

이 프로젝트는 [MIT License](LICENSE)에 따라 라이선스가 부여됩니다.

Copyright (c) 2025 Stefano Jang
