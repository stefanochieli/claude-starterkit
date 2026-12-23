#!/usr/bin/env node
'use strict';
/*
 * SessionStart hook: name the session after the project, so that each terminal tells which one it is.
 * Claude Code applies `sessionTitle` like /rename, which also sets the tab or window title.
 * STARTERKIT_TITLE: a pattern where {project} is the folder name, or "off".
 * No dependencies, fails silently: a title is never worth breaking a session.
 */
const fs = require('node:fs');

const MAX = 60;

function title(input, env) {
  const pattern = (env.STARTERKIT_TITLE || '').trim() || '{project}';
  if (pattern.toLowerCase() === 'off') return '';
  // Never overwrite a name that is already there (/rename, --name, an earlier run).
  if (input.session_title) return '';
  if (input.source !== 'startup' && input.source !== 'resume') return '';
  const dir = String(env.CLAUDE_PROJECT_DIR || input.cwd || '');
  const project = dir.split(/[\\/]/).filter(Boolean).pop() || '';
  if (!project && pattern.includes('{project}')) return '';
  const text = pattern.replaceAll('{project}', () => project).replace(/[\u0000-\u001f\u007f-\u009f]/g, '').trim();
  return Array.from(text).slice(0, MAX).join('');
}

function main() {
  try {
    const sessionTitle = title(JSON.parse(fs.readFileSync(0, 'utf8')), process.env);
    if (sessionTitle) console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: 'SessionStart', sessionTitle } }));
  } catch { /* ignore */ }
}

if (require.main === module) main();
module.exports = { title };
