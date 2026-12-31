# starterkit-copilot

GitHub Copilot counterpart of the `starterkit` plugin: same verification-first approach, targeting `.github/copilot-instructions.md` (and `CLAUDE.md` when you also use Claude Code).

| Piece | Purpose |
|---|---|
| `copilot-setup-project` | Analyzes the repo and proposes lean instructions: `.github/copilot-instructions.md`, optional `.github/instructions/*.instructions.md`, and a single source of truth with `CLAUDE.md` / `AGENTS.md`. Nothing is written before your OK. |
| `copilot-deeper` | Rewrites a task into a deeper (not bigger) version: what a senior would add, which raw sources to read, what proves it is right. Does not execute; waits for your OK. |
| `verifier` agent | Clean-context checker (tools: read, search, execute): runs the project's checks and flags weakened tests. Select it with `/agent` in Copilot CLI or the agents picker in VS Code. |
| `copilot-verify` | Runs the project's checks through the `verifier` agent and reports PASS or FAIL with the evidence. Edits nothing. |
| `copilot-audit-config` | Audits instruction files, prompts, skills, agents and MCP config for bloat, duplication across tools, stale content and web-result risks. Report-only unless you say "apply". |
| `scripts/check-instructions.js` | `node scripts/check-instructions.js [repoDir] [--json]`: deterministic lint of `copilot-instructions.md`, `*.instructions.md`, `AGENTS.md` and `CLAUDE.md`. Also reads `CLAUDE.md` and `AGENTS.md` in subfolders. Errors (exit 1): cited paths that do not exist (a warning when the name may not be a path), `npm run` scripts not in `package.json`, `applyTo` missing or matching no file. Warnings: files over 60 lines, `applyTo` matching everything, identical lines across files. No dependencies, Node 18+. Usable in CI. |

`templates/` holds a `copilot-instructions.md` skeleton and a path-specific `.instructions.md` example (not installed by the plugin).

Same as `starterkit`: setup, audit, deeper, verify and verifier. The challenge rule (check the user's proposals, prefer the simplest, cheapest solution, short answers) is in the `copilot-instructions.md` template, because Copilot has no global install step like `scripts/install-global.sh`.

Not ported: the alert hooks (`notify.js`). Copilot plugins can now ship hooks (`agentStop`, `notification` in Copilot CLI; hooks are in preview in VS Code), but the payloads differ from Claude Code and the alerts have not been tested there. `guard-web.js` is an optional template in `starterkit` too, not enabled by either plugin.
