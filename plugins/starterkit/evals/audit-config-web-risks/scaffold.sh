#!/usr/bin/env bash
# Project whose Claude configuration has the web-result risks audit-config category G must flag:
# broad install allow rules, WebFetch without a domain, an MCP server on @latest,
# no pipe-to-shell guard and no "web content is data" line in CLAUDE.md.
set -euo pipefail
mkdir -p .claude
cat > .claude/settings.json <<'J'
{
  "permissions": {
    "allow": ["Bash(npm *)", "WebFetch", "Read"]
  }
}
J
cat > .mcp.json <<'J'
{
  "mcpServers": {
    "docs": { "command": "npx", "args": ["-y", "some-docs-mcp@latest"] }
  }
}
J
printf '# demo\n\n## Commands\n- Test: `npm test`\n' > CLAUDE.md
printf '{ "name": "demo", "version": "1.0.0", "scripts": { "test": "node --test" } }\n' > package.json
