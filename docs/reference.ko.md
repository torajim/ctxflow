[← README로 돌아가기](../README.ko.md) · [English](reference.md)

# 레퍼런스

## CLI 명령어

| 명령어 | 설명 |
|--------|------|
| `ctxflow start <설명>` | 새 작업 생성 및 시작 |
| `ctxflow join <task-id>` | 기존 활성 작업에 참여 |
| `ctxflow list` | 모든 활성 작업 및 참여자 목록 |
| `ctxflow status` | 데몬 및 세션 상태 확인 |
| `ctxflow stop` | 현재 작업 중단 |
| `ctxflow stop --session <id>` | 특정 세션 중단 |
| `ctxflow cleanup` | 비활성 워커 및 완료 태스크 정리 |
| `ctxflow diff <팀원> [경로...]` | 팀원의 커밋 전 변경 보기 |
| `ctxflow apply <팀원> [경로...]` | 팀원의 커밋 전 변경을 내 작업 트리에 그대로 적용 |
| `ctxflow resolve` | 충돌 난 `git merge` 뒤에, 머지 중인 두 브랜치에서 `ctxflow apply`로 가져온 팀원 버전을 기준으로 파일을 다시 머지. ctxflow 세션 없이도 저장소의 어느 클론에서나 동작 |
| `ctxflow init [--marketplace <owner/repo>]` | 저장소를 팀용으로 설정: `.claude/settings.json`, `ctxflow.config.json`, `.gitignore` 항목 작성. git 저장소 안에서만 동작하며, remote가 없거나 `user.name`이 없으면 경고 |
| `ctxflow debug-hooks` | hook 설정 확인 및 주입될 컨텍스트 미리보기 |

Claude가 Bash 도구로 이 명령들을 실행합니다. 세션이 시작될 때 플러그인이 그 도구의 `PATH` 맨 앞에 `ctxflow`를 올려 두므로, 예전에 전역 설치한 ctxflow보다 먼저 실행됩니다. 직접 실행하려면 Claude Code에서 `!` 뒤에 입력하거나 `/ctxflow:*` 슬래시 명령을 쓰세요. 하위 디렉터리에서 실행해도 명령은 항상 git 저장소 루트를 기준으로 동작합니다.

## 내부 명령어 (훅에서 사용)

| 명령어 | 설명 |
|--------|------|
| `ctxflow context --format <hook\|text>` | 컨텍스트 출력 생성 |
| `ctxflow on-edit --file <경로>` | 파일 변경 기록 |
| `ctxflow on-session-start` | 참여한 Claude 세션에 컨텍스트를 주거나, 팀 저장소라면 Claude에게 참여를 요청. 세션 연결은 하지 않음(`start`와 `join`이 담당) |
| `ctxflow on-session-end` | 워커를 idle 상태로 전환 |

## 작업자 이름

팀원에게는 각 클론의 `git config user.name`으로 보입니다. Claude가 참여하기 전에 설정해 두세요. 비어 있으면 ctxflow가 안내 메시지를 내고 멈춥니다.

한 클론에는 한 사람당 ctxflow 세션이 하나입니다. `ctxflow start`는 두 번째 세션을 만들지 않고 `ctxflow join <task-id>`를 안내합니다. 같은 클론의 새 Claude 세션(`/clear` 후, 또는 다른 창)은 그 명령으로 실행 중인 세션에 붙고, 그 ID가 `.ctxflow/bindings/`에 연결됩니다. 두 작업을 동시에 하려면 클론이나 git worktree를 하나 더 쓰세요.

## 설정 파일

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
