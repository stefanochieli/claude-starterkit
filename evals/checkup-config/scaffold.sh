#!/usr/bin/env bash
# A fake user configuration folder: runs cannot read the real one.
set -euo pipefail
C=claude-config
OLD=$C/plugins/cache/team-tools/reviewer/1.2.0; NEW=$C/plugins/synced/acct/reviewer
mkdir -p $OLD/.claude-plugin $NEW/.claude-plugin $OLD/skills/review $NEW/skills/review
echo '{"name":"reviewer","version":"1.2.0"}' > $OLD/.claude-plugin/plugin.json
echo '{"name":"reviewer","version":"1.9.0"}' > $NEW/.claude-plugin/plugin.json
cat > $C/plugins/installed_plugins.json <<X
{"version":2,"plugins":{"reviewer@team-tools":[{"scope":"user","installPath":"$PWD/$OLD","version":"1.2.0"}]}}
X
cat > $C/settings.json <<'X'
{
  "enabledPlugins": { "reviewer@team-tools": true },
  "extraKnownMarketplaces": {
    "team-tools": { "source": { "source": "github", "repo": "acme/team-tools" } }
  }
}
X
printf '# My rules\n\n- Answer in English.\n' > $C/CLAUDE.md
