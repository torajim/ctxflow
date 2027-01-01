[← README로 돌아가기](../README.ko.md) · [English](development.md)

# 개발

```bash
npm install          # 의존성 설치
npm run build        # 타입 검사 후 src/를 plugin/lib/ctxflow.mjs로 번들
npm test             # 테스트 실행 (vitest)
```

이 저장소는 플러그인 마켓플레이스이기도 합니다:

```
.claude-plugin/marketplace.json    # 마켓플레이스 "ctxflow", ./plugin을 등록
plugin/
├── .claude-plugin/plugin.json
├── bin/ctxflow                    # 실행 스크립트, SessionStart 훅이 Bash 도구의 PATH 맨 앞에 올림
├── lib/ctxflow.mjs                # src/와 의존성을 묶은 번들 (자동 생성)
├── hooks/hooks.json               # SessionStart, UserPromptSubmit, PreToolUse, PostToolUse, Stop
├── commands/                      # /ctxflow:start, join, status, stop, resolve, init
└── skills/team-context/SKILL.md   # Claude가 언제 참여하고 공유 컨텍스트를 읽고 쓸지
```

플러그인은 git에서 바로 설치되기 때문에 `plugin/lib/ctxflow.mjs`를 커밋합니다. `src/`를 바꾼 뒤에는 `npm run build`를 실행하세요. 번들이 오래되면 테스트가 실패합니다. 로컬 체크아웃을 시험하려면 저장소 루트에서 `claude plugin marketplace add ./`를 실행하고 `ctxflow@ctxflow`를 설치합니다.

## README 이미지

README의 대표 이미지(`docs/assets/hero-{en,ko}-{light,dark}.png`)와 GitHub 소셜 미리보기(`docs/assets/social-preview.png`)는 `node scripts/readme-art/render.cjs`로 만듭니다. Playwright와 Chromium이 필요합니다. 대표 이미지는 `docs/assets/screenshots/scenarios`의 실제 캡처를 배치만 하므로, 그 캡처가 바뀌면 다시 실행하세요. 한글은 Pretendard 폰트를 씁니다. 폰트를 설치하거나 `PRETENDARD_DIR`에 `.otf` 파일이 있는 폴더를 지정하세요.
