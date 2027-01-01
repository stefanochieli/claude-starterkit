# Security

What the `starterkit` plugin and the scripts in this repository do on your machine.

## What runs by itself

Two kinds of hooks. `plugins/starterkit/scripts/title.js` runs when a session starts or resumes: it reads the hook input and `STARTERKIT_TITLE` and prints the session name, with no network, file or process access. The alert hooks run `plugins/starterkit/scripts/notify.js`, which:

- makes no network request and reads no file of your project;
- runs your system's sound and speech programs (`powershell.exe`, `afplay`, `say`, `spd-say`, `espeak`, ...) without a shell;
- writes a timestamp file in a private per-user folder under the temporary directory (to collapse duplicate alerts), and may write a bell to `/dev/tty` on Linux.

Skills and the `verifier` agent run only when invoked. `checkup` and `audit-config` run `scripts/checkup.js`: it reads your Claude Code settings, plugin list and global CLAUDE.md under `~/.claude`, only on your machine, and prints names and values. It does not read session transcripts, prints no environment values, and masks what looks like a credential in permission rules; the masking is pattern-based, so it can miss an unusual one. `audit-config` also runs `scripts/check-instructions.js`, which only reads files of the projects you name. The `verifier` has no edit tools, but `Bash` is not restricted, and verification runs your project's build and test scripts: do not use it on a repository you do not trust.

## What writes to your configuration

- `scripts/install-global.sh` / `.ps1`: one marked block in `CLAUDE.md` under `CLAUDE_CONFIG_DIR` (default `~/.claude`), with a backup; `--remove` / `-Remove` takes it out.
- `scripts/export-skills.sh` / `.ps1`: copies or zips the skills to the folders you name.
- `setup-project` and `audit-config` propose changes and wait for your OK. This is an instruction to the model, not a sandbox: your permission settings are what enforces it.

The templates (`guard-web.js`, `web-defence.json`) are not enabled by the plugin. `guard-web.js` reduces risk but is not a security boundary: it fails open and matches text patterns. Known to get through: a download saved to a file or a variable and run by a later step, a script that itself downloads code, encoded or obfuscated commands, and programs it does not know that run a quoted string. Permission rules and the sandbox are what enforces a limit.

## Reporting a problem

Use GitHub's "Report a vulnerability" (Security tab) if it is enabled on this repository; otherwise open an issue without exploit details and ask for a private channel.
