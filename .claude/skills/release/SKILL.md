---
name: release
description: Prepare a starterkit release (version bump, CHANGELOG, README, checks, PR, tag). Manual only.
disable-model-invocation: true
---

Release of the `starterkit` plugin. Version requested (optional): $ARGUMENTS

1. Read the current `version` in `plugins/starterkit/.claude-plugin/plugin.json` and the top of `CHANGELOG.md`.
   If no version was given, propose one (semver: new skill/template or behaviour = minor, fix only = patch) and say why.
2. Bump `version` in `plugin.json`. Add `## <version>` at the top of `CHANGELOG.md` with one bullet per user-visible change,
   written from `git log` and the diff since the last tag (`git describe --tags --abbrev=0`), not from memory.
3. README: check that new or changed commands, variables, templates and skills are documented in the English body
   AND in the "In italiano" summary. Do not touch the README if nothing user-visible changed.
4. Run `node --test`; `bash -n` on any changed `.sh`; `claude plugin validate .` and `claude plugin validate plugins/starterkit`
   if the CLI is available (say so if it is not). Fix and rerun until green; never weaken a test.
5. Commit on a branch and open a PR to `main` (main is PR-only; the `checks` job must pass).
6. After the merge: confirm that tag `v<version>` exists on origin (`git ls-remote --tags origin v<version>`).
   `tag-release.yml` creates it; if it is missing, create it on the merge commit and push it yourself.

Report: version, CHANGELOG lines, checks run with their result, PR link, tag status.
