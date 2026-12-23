---
name: release
description: Prepare a starterkit release (checks, README, prepare-release, PR, tag). Manual only.
disable-model-invocation: true
---

Release of the `starterkit` plugin. Version requested (optional): $ARGUMENTS

1. Read the current `version` in `plugins/starterkit/.claude-plugin/plugin.json`. If no bump was given, propose
   patch, minor or major (new skill/template or behaviour = minor, fix only = patch) and say why.
2. On `develop`: README documents new or changed commands, variables, templates and skills in the English body
   AND in the "In italiano" summary. Run `node --test`; `bash -n` on any changed `.sh`; `claude plugin validate .`
   and `claude plugin validate plugins/starterkit` if the CLI is available (say so if it is not).
   Fix and rerun until green; never weaken a test.
3. Write the CHANGELOG bullets, one per user-visible change, from `git log` and the diff since the last tag.
4. Run the `prepare-release` workflow with that bump and those notes (Actions tab, or
   `gh workflow run prepare-release -f bump=<level> -f notes="..."`). It commits on `develop` and opens the PR to `main`.
5. After the `checks` job passes, the PR is merged with a merge commit; do not delete `develop`.
6. After the merge: confirm tag `v<version>` and its GitHub Release exist.

Report: version, CHANGELOG lines, checks run with their result, PR link, tag status.
