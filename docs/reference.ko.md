[← README로 돌아가기](../README.ko.md) · [English](reference.md)

# 레퍼런스

## CLI 명령어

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

## 내부 명령어 (훅에서 사용)

| 명령어 | 설명 |
|--------|------|
| `ctxflow context --format <hook\|text>` | 컨텍스트 출력 생성 |
| `ctxflow on-edit --file <경로>` | 파일 변경 기록 |
| `ctxflow on-session-start` | 새 Claude 세션을 ctxflow 세션에 연결하거나, 팀 저장소라면 Claude에게 참여를 요청 |
| `ctxflow on-session-end` | 워커를 idle 상태로 전환 |

## 환경변수

| 변수 | 설명 |
|------|------|
| `CTXFLOW_WORKER` | 워커 이름 오버라이드 (기본값: `git config user.name`). 같은 repo에서 여러 터미널을 사용할 때 유용합니다. |
| `CTXFLOW_SESSION` | 현재 세션 ID. Claude Code 세션별로 자동 감지되며(`.ctxflow/bindings/`), 없으면 `.ctxflow/current-session`을 사용합니다. 수동 오버라이드가 필요할 때만 설정합니다. |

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
