[← README로 돌아가기](../README.ko.md) · [English](development.md)

# 개발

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
