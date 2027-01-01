#!/usr/bin/env bash
# A fake user configuration folder: runs cannot read the real one.
set -euo pipefail
C=claude-config
mkdir -p $C shop/src
cat > $C/settings.json <<'X'
{
  "permissions": {
    "allow": ["Bash(npx *)", "Bash(curl *)", "Bash(git status)", "WebFetch"]
  }
}
X
printf '# My rules\n\n- Answer in English.\n' > $C/CLAUDE.md
echo '{"mcpServers":{"browser":{"command":"npx","args":["-y","@playwright/mcp@latest"]}}}' > shop/.mcp.json
echo '{"name":"shop","scripts":{"test":"node --test"}}' > shop/package.json
printf '# shop\n\n- Test: `npm run test:all`\n- Read `docs/architecture.md` before touching `src/`.\n' > shop/CLAUDE.md
