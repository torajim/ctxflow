<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/ctxflow-logo-dark.svg" />
    <img src="docs/assets/ctxflow-logo-light.svg" alt="ctxflow - shared context for parallel Claude Code sessions" width="560" />
  </picture>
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

## 설정

Claude Code 2.1.292 이상, Node.js 22.12 이상, git이 필요합니다. 그다음 아래 순서대로 진행하세요.

1. **예전 ctxflow CLI 삭제**: ctxflow가 플러그인이 되기 전에 `npm install -g`나 `npm link`로 설치한 적이 있다면 `npm uninstall -g ctxflow`를 실행하고, `type -a ctxflow`가 아무것도 출력하지 않는지 확인합니다.
2. **플러그인 설치** (컴퓨터마다 한 번). 실행 중인 Claude Code가 있으면 다시 시작합니다.
   ```bash
   claude plugin install ctxflow --marketplace torajim/ctxflow
   ```
3. **remote가 있는 git 저장소 준비**: ctxflow는 저장소의 remote로 동기화하므로 폴더가 git 저장소여야 합니다. 팀 저장소를 clone하거나, 새 프로젝트라면 GitHub/GitLab에 빈 저장소를 만든 뒤 폴더에서 `git init`과 `git remote add origin <url>`을 실행합니다. `git config user.name "<이름>"`으로 이름도 설정하세요. 팀원에게 이 이름으로 보입니다.
4. 저장소 폴더에서 Claude Code를 실행하고 **`/ctxflow:init` 실행** (저장소마다 한 번).
5. 생성된 파일을 **커밋하고 push**: `git add .claude/settings.json ctxflow.config.json .gitignore && git commit -m "Use ctxflow" && git push`

팀원은 1~3단계를 하고(3단계에서 저장소를 clone), 자기 clone에서 `claude`를 실행해 폴더를 신뢰하면 됩니다. 첫 요청 때 Claude가 스스로 ctxflow에 참여합니다. 자세한 내용과 문제 해결은 [시작하기](docs/getting-started.ko.md)를 보세요.

## 실제 동작 화면

Stefano와 Jimin은 서로 다른 클론에서 각자 Claude Code로 작업하고, 마지막에 두 브랜치를 머지합니다. 흔히 겪는 세 가지 상황을 같은 프롬프트로 두 번씩 돌렸습니다. 한 번은 git만으로, 한 번은 ctxflow와 함께입니다.

| 상황 | git만 사용 | ctxflow 사용 |
|---|---|---|
| 1. 웹 클라이언트를 만드는 동안 백엔드가 로그인을 쿠키에서 JWT로 변경 | 충돌 없이 머지됨. **로그인 불가**: 로그인 후 모든 요청이 `401` | Stefano의 코드 위에서 JWT 기준으로 클라이언트 작성. 로그인 정상, 테스트 8개 모두 통과 |
| 2. 한 명이 DB 컬럼 이름을 바꾸는 동안 다른 사람이 그 테이블로 리포트 작성 | 충돌 없이 머지됨. **리포트 실행 실패**: `no such column: t.user_id` | 바뀐 컬럼 위에서 리포트 작성. 대체 코드 없음, 테스트 5개 모두 통과 |
| 3. 두 사람이 같은 API에 각자 요청 제한(rate limit) 추가 | 경쟁하는 제한 모듈 두 개를 포함해 **파일 4개 충돌** | 모듈은 분리. 양쪽이 모두 고쳐야 했던 한 줄은 `/ctxflow:resolve`가 해결, 테스트 19개 모두 통과 |


차이는 각 Claude가 팀원의 메모뿐 아니라 **커밋하지 않은 코드**까지 보고, `ctxflow apply`로 그 위에서 작업하며, 양쪽이 같은 줄을 고친 머지는 `/ctxflow:resolve`가 마무리한다는 점입니다. 모든 실행을 그대로 캡처한 화면은 [실제 동작 화면](docs/scenarios.ko.md)에 있습니다.

## 문서

- [시작하기](docs/getting-started.ko.md): 설치, 팀 설정, 슬래시 명령
- [실제 동작 화면](docs/scenarios.ko.md): 세 가지 시나리오를 단계별로
- [ctxflow 동작 원리](docs/how-it-works.ko.md): 특징, 동기화, 오프라인 복구, 보안
- [레퍼런스](docs/reference.ko.md): CLI 명령어, 작업자 이름, 설정
- [개발](docs/development.ko.md): 빌드, 테스트, 플러그인 구조

## 라이선스

[MIT](LICENSE). Copyright (c) 2025 Stefano Jang
