# starterkit-copilot

GitHub Copilot counterpart of the `starterkit` plugin: same verification-first approach, targeting `.github/copilot-instructions.md` (and `CLAUDE.md` when you also use Claude Code).

| Skill | Purpose |
|---|---|
| `copilot-setup-project` | Analyzes the repo and proposes lean instructions: `.github/copilot-instructions.md`, optional `.github/instructions/*.instructions.md`, and a single source of truth with `CLAUDE.md` / `AGENTS.md`. Nothing is written before your OK. |
| `copilot-audit-config` | Audits instruction files, prompts, skills, agents and MCP config for bloat, duplication across tools, stale content and web-result risks. Report-only unless you say "apply". |

`templates/` holds a `copilot-instructions.md` skeleton and a path-specific `.instructions.md` example (not installed by the plugin).

The Claude Code hooks (alerts, `guard-web`) and the `verifier` agent are not ported: Copilot hook support is not documented for plugins.
