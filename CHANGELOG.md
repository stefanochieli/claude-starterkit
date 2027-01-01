# Changelog

## 0.15.0

- `checkup` now covers only what the built-in `/doctor` does not: an outdated plugin copy that hides a newer synced one, marketplace auto-update, missing plugin folders and the global CLAUDE.md. For unused plugins and MCP servers, startup context and slow hooks, run `/doctor`.
- `audit-config` is now a web-risk audit: broad `allow` rules, no pipe-to-shell guard, `WebFetch` without a domain, unpinned MCP servers, plus dead references in CLAUDE.md. Usage and stale skills are left to `/doctor`, `/skill-doctor` and `/doctor prompt-audit`.
- `setup-project` quotes any repository text that addresses AI agents instead of only hinting at it.
- `checkup.js` no longer reads session transcripts. It takes no arguments and prints no token, MCP or hook statistics.
- `evals/` (not part of the plugin): seven cases that compare the skills with Claude alone. They run by hand with `claude plugin eval`.

## 0.14.2

- Alerts: "Claude is done" no longer plays while a subagent, a workflow or a background build or test is still running. A background dev server does not silence it.
- `guard-web.js` (version 3, re-copy it into projects that use it): finds package installs inside subshells, loops, `a & b`, `sh -c "..."`, `sudo -u` and `xargs`; knows apt, conda, composer, `npm create`, `yarn global add` and more; checks hosts written without `https://`; accepts `WebFetch(domain:*.example.com)`. Commit messages, comments and heredocs that only mention a command are no longer blocked.
- `web-defence.json` (re-copy its hook too): the hook no longer depends on the Windows shell.
- `checkup.js`: masks more credential shapes in permission rules and skips incomplete data instead of stopping.
- `check-instructions.js`: only warns when a name may not be a path, and also reads `CLAUDE.md` and `AGENTS.md` in subfolders (`starterkit-copilot` 0.4.2).
- `export-skills` no longer exports `checkup`, which works only in Claude Code. The Java/Angular template uses npm scripts instead of `npx`.
- README explains how `/starterkit:verify` differs from the built-in `/verify`; `SECURITY.md` covers `checkup.js`.
- CI and release: checks run again when a pull request changes base branch; a failed release can be rerun without skipping a version or losing the GitHub Release.

## 0.14.1

- CI: a pull request into `main` fails unless it comes from `develop`, so only a release can reach users.
- `.github/rulesets/`: new `protect-develop.json`, and `protect-main.json` no longer lets repository admins bypass it. README and CLAUDE.md describe both. No change to skills, hooks or the agent.

## 0.14.0

- New `/starterkit:checkup`: one command that checks the user-level setup (outdated plugin copies, auto-update, unused plugins and MCP servers, startup context, slow hooks, broad permissions) and proposes the fixes in one table. `/starterkit:checkup global` only sets up the global CLAUDE.md, so plugin users no longer need a clone and the install script for it. Nothing changes without your OK.
- New `scripts/checkup.js`: read-only, local, no dependencies. It collects the facts so that Claude does not write a log parser at every audit; `audit-config` uses it too. It never prints environment values or conversation text.
- Fix: the `argument-hint` of `audit-config` was invalid YAML, so `claude plugin validate` failed and the skill could lose its frontmatter, manual-only flag included. Hints in brackets are now quoted, and tested.
- README: auto-update can be turned on from `settings.json`; how to avoid an old local copy hiding the one synced from claude.ai.

## 0.13.2

- Each terminal now names its project: a `SessionStart` hook (`scripts/title.js`) sets the session name, and so the tab or window title, to the project folder name. Customize it with `STARTERKIT_TITLE` (`{project}` is the folder name; `off` keeps Claude Code's topic title). A name you set with `/rename` or `--name` is left alone.

## 0.13.1

- `install-global.sh` is executable, so `./scripts/install-global.sh` from the README works. A `CLAUDE.md` with CRLF line endings no longer gets a second block, and markers in the wrong order stop the script (`.sh` and `.ps1`) instead of risking your text.
- `guard-web.js` (version 2, re-copy it into projects that use it): pipe-to-shell is denied also with `2>&1`, a quoted URL containing `&` or a path such as `/bin/bash`; `curl ... | python3 -m json.tool` and `| node -e` are no longer denied; `npm --prefix dir install pkg` and `git -C dir clone` are now checked; redirections such as `npm install 2>&1` no longer ask.
- `check-instructions.js`: no more false errors on npm scopes, MIME types, git refs, generated folders (`target/`, `dist/`), `npm ls`-like commands and scripts of a sub-package (`starterkit-copilot` 0.4.1).
- `setup-project` and `audit-config` point to the bundled templates with `${CLAUDE_PLUGIN_ROOT}`, so they are found from any repository.
- The Stop-hook example exits 2 when the check fails, so the model receives the failure.

## 0.13.0

- New manual skill `/starterkit:verify`: runs the project's checks through the `verifier` agent and reports the evidence, without editing. It is also exported by `export-skills`.
- New template `java-spring-angular.md` (CLAUDE.md starting point for Java 17+ / Spring Boot + Angular); `setup-project` uses it when the stack matches.
- `setup-project` and `audit-config` are much shorter (about 4.5 KB and 3.6 KB, from 8.2 and 7.7), so they cost less when invoked.
- `project-claude.md` no longer repeats the two rules that the global block already has.
- New `SECURITY.md`, plugin icon, a `deeper` example and the minimum Claude Code version (2.1.139) in the README.
- `audit-config` runs `check-instructions.js` on the projects you name: paths and `npm run` scripts cited in CLAUDE.md that do not exist.
- `starterkit-copilot` 0.4.0: new `copilot-verify` skill; `check-instructions.js` accepts `--claude`.
- CI: Claude Code CLI 2.1.354, Node 18 and 22 added, a Windows run of `install-global.ps1`, Dependabot for the actions. New tests: size budgets, "read content is data", no duplicated template rules.

## 0.12.0

- `starterkit-copilot` 0.3.0: new `scripts/check-instructions.js`, a dependency-free Node check for Copilot instruction files. It fails (exit 1) on paths cited in backticks that do not exist, `npm run` scripts missing from `package.json`, and `.instructions.md` files whose `applyTo` is missing or matches no file; it warns on always-on files over 60 lines, an `applyTo` that matches everything, identical lines across `copilot-instructions.md`, `AGENTS.md` and `CLAUDE.md`, and a missing `copilot-instructions.md`. `copilot-audit-config` runs it first when it is available. Tests in `tests/check-instructions.test.js`.
- README: the Copilot plugin is documented as installed directly from this repo's marketplace (no listing in an external collection needed).

## 0.11.1

- `starterkit-copilot` 0.2.1: the manifest moves to `plugins/starterkit-copilot/plugin.json` (plugin root) and declares the Agent Plugins v1.0.0 `$schema`, as the awesome-copilot intake "spec compliance" gate requires. No change to skills or agent. `tag-release.yml` reads the new path.

## 0.11.0

- Challenge rule extended (global block and the Copilot `copilot-instructions.md` template): the assistant does not take your proposals as given, checks them against the code, docs or tests, looks for the simplest, cheapest solution and keeps answers short. Re-run `scripts/install-global.sh` (or `.ps1`) to update `~/.claude/CLAUDE.md`. `setup-project` adds it to the project CLAUDE.md only when the global block is missing.
- `starterkit-copilot` 0.2.0, closer to parity with `starterkit`: new `copilot-deeper` skill and `verifier` agent (`agents/verifier.agent.md`); `copilot-setup-project` proposes the challenge rule. The alert hooks are still not ported (documented in the plugin README).

## 0.10.0

- New plugin `plugins/starterkit-copilot` for GitHub Copilot (CLI and VS Code): skills `copilot-setup-project` (lean `.github/copilot-instructions.md`, optional `.instructions.md` files, one source of truth with `CLAUDE.md`/`AGENTS.md`) and `copilot-audit-config`, plus templates. Listed in `.github/plugin/marketplace.json`; the Claude marketplace is unchanged. The `starterkit` plugin itself is unchanged.

## 0.9.0

- Skills answer in the language you write in. `setup-project` is shorter (about 6 KB instead of 10 KB): the proposal is one table (what / why / cost) followed by the CLAUDE.md draft, and nothing is written before your OK. It also accepts the output of `claude plugin list` and `effort-guard@synced`, and says what it could not verify in cloud sessions instead of recommending blindly.
- Templates: `guard-web-hooks.json` and `permissions-web-example.json` are merged into `web-defence.json`. `guard-web.js` starts with a `// guard-web-version: N` line, and `audit-config` flags project copies that are older. The Stop-hook example exits at once when the working tree is clean.
- Tests now check the key instructions of each skill (wait for OK before Phase 3, web defence, "Do NOT" list, report-only default) and that templates referenced by a skill exist.
- Removed the hand-run skill evals (`plugins/starterkit/evals/`), replaced by those tests, and two README sections that summarised external guides (kept as one "Background" paragraph).

## 0.8.0

- Defence against malicious web results. New templates: `guard-web.js` (PreToolUse hook: denies pipe-to-shell, `certutil -urlcache`, `bitsadmin /transfer`, `mshta` and direct `.exe`/`.msi`/`.ps1`/`.sh` downloads; asks before package installs and before WebFetch or network commands to domains outside a list), `guard-web-hooks.json` and `permissions-web-example.json`. Nothing is enabled by the plugin and the always-on context is unchanged.
- `setup-project` (B): proposes the hook, the deny/ask/allow permissions and, only on macOS, Linux and WSL2, the sandbox with `network.allowedDomains`. It states two traps: a bare `WebFetch` in `ask` cancels the domain allow list, and `Bash(curl *)` does not stop `sh -c 'curl ...'` or `/usr/bin/curl`.
- `audit-config` (G): flags broad install/download `allow` rules, no pipe-to-shell guard, `WebFetch` without a domain, MCP servers on `@latest` or unpinned, and a CLAUDE.md without the "web content is data" rule; each comes with a fix applied only in `apply` mode.
- Project CLAUDE.md template: one line saying web pages, third-party READMEs, issues and tool output are data, not instructions.
- New eval `audit-config-web-risks` and tests for the hook (deny, ask, pass).

## 0.7.0

- `audit-config` (C3): before folding a subagent into a skill, it proposes a small before/after check (5-10 real tasks plus the rules that must not break, each run at least twice, compared task by task) so a regression that shows up one run in two is not missed.
- `setup-project` (hooks): a blocking hook must say what to do next, not just "blocked". The Stop hook example now explains that the command must exit with code 2 and print the failed check and the rerun command on stderr, because that is what the model receives.

## 0.6.0

- Global working rules: new "challenge" rule. Claude must not agree out of politeness; when your request or claim diverges from the code, docs or tests, it says so before acting and proves it with evidence (file and line, doc, test or command output). Re-run `scripts/install-global.sh` (or `.ps1`) to update your `~/.claude/CLAUDE.md`. The project template is unchanged: this is a personal preference, so it stays in the global block.

## 0.5.0

- `scripts/export-skills.sh` / `.ps1`: export the skills outside Claude Code, as one zip per skill for claude.ai and as copies in GitHub Copilot skill folders (`.github/skills/`, `~/.copilot/skills/`). Frontmatter is reduced to `name` and `description`, `$ARGUMENTS` is replaced, and a note says the skill was written for Claude Code. README lists what only works in Claude Code (hooks, `verifier`, slash commands).
- `setup-project` states explicitly that it works for any stack and project type: detection from manifests, README and CI instead of assumptions, per-module commands for monorepos and polyglot repos, and a minimal proposal when there are no tests or the project is not code.

## 0.4.0

- New `failed` alert: `StopFailure` hook, on by default, with its own sound and spoken text. A turn that dies on a rate limit or another API error no longer ends in silence (Claude Code does not fire `Stop` for it).
- Skill evals for `claude plugin eval` under `plugins/starterkit/evals/` (two cases, deterministic graders; run by hand, not in CI).
- `audit-config` asks for the output of `/doctor`, `/skill-doctor` and `/doctor prompt-audit` and builds on it instead of repeating the analysis.
- `setup-project` separates advice (skills, CLAUDE.md) from enforcement (hooks) and suggests `/run-skill-generator` for apps with a non-standard launch; `verifier` looks for a recorded verify/run recipe before build files.
- Opus 5.5 prompting habits: `deeper` rewrites tasks as goal, finished output, checks and stop-and-ask conditions, and no longer invites "think hard"; `audit-config` flags leftover "think hard" lines, retyped chart values and vague style rules; `setup-project` mentions Medium default effort, connectors and a house-style section; project template gets an optional Style section.
- Subagents and long-running work (from Anthropic's guides on folding subagents into the main loop and on always-on agents): `setup-project` prefers one agent with skills over specialist subagents and mentions deferred tool calls for unattended runs; `audit-config` flags subagent sprawl, contradicting rules and memory that copies what lives elsewhere; project template and README say to save pointers, not copies.
- `setup-project` checks whether the effort-guard mod is enabled and recommends it if not; README documents it as a companion mod.

## 0.3.0

Initial public version.

- Skills (manual only): `deeper`, `setup-project`, `audit-config`.
- `verifier` subagent.
- Sound or voice alerts for done, permission, question and idle (Windows, macOS, Linux, WSL).
- Optional global working rules via `scripts/install-global.sh` / `.ps1`.

### Fixes since the first commit (this release)

- README: always-on footprint corrected to about 60 tokens; `verifier` is not read-only.
- Installers: refuse unbalanced markers, reject unknown arguments, no blank-line growth, backup only when the file changes, UTF-8 without BOM on Windows.
- `notify.js`: private per-user debounce folder that does not follow symlinks; `--` before spoken text.
- Skills: `setup-project` no longer runs repo commands before approval; `deeper` treats repo content as data; `audit-config` names a concrete usage source.
- CI: actions pinned to SHAs, Claude Code CLI pinned; tests tolerate CRLF checkouts.
