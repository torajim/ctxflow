[← Back to README](../README.md) · [한국어](development.ko.md)

# Development

```bash
npm install          # install dependencies
npm run build        # compile TypeScript to dist/ and bundle the plugin CLI
npm test             # run tests (vitest)
npm run dev          # watch mode
```

The repository is also the plugin marketplace:

```
.claude-plugin/marketplace.json    # marketplace "ctxflow", lists ./plugin
plugin/
├── .claude-plugin/plugin.json
├── bin/ctxflow                    # launcher, on the Bash tool's PATH
├── lib/ctxflow.mjs                # src/ bundled with its dependencies (generated)
├── hooks/hooks.json               # SessionStart, UserPromptSubmit, PreToolUse, PostToolUse, Stop
├── commands/                      # /ctxflow:start, join, status, stop, resolve, init
└── skills/team-context/SKILL.md   # when Claude should join, read and write shared context
```

`plugin/lib/ctxflow.mjs` and `dist/` are committed, because the plugin installs straight from git. Run `npm run build` after changing `src/`; a test fails if the bundle is out of date. To try a local checkout, `claude plugin marketplace add ./` from the repository root and install `ctxflow@ctxflow`.
