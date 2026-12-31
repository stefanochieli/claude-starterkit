#!/usr/bin/env node
'use strict';
// Deterministic lint of instruction files (Copilot and Claude Code). No dependencies, Node 18+.
// Usage: node check-instructions.js [repoDir] [--json] [--claude]
// --claude: do not warn about a missing copilot-instructions.md.
// The same file ships in plugins/starterkit/scripts/ (a test keeps the two copies identical).
// Exit code: 1 if any error, 0 otherwise (warnings do not fail).
const fs = require('node:fs');
const path = require('node:path');

const MAX_LINES = 60;
const SKIP_DIRS = new Set(['.git', 'node_modules', 'target', 'dist', 'build', '.angular', '.gradle', '.idea', 'out']);
const FILE_EXT = /\.(?:js|ts|tsx|jsx|mjs|cjs|java|kt|py|go|rs|rb|cs|json|ya?ml|xml|gradle|md|html|scss|css|sh|ps1|toml|properties)$/;

// Tokens that contain "/" but are not repository paths: npm scopes, MIME types, git refs.
const NOT_A_PATH = /^(?:@|(?:application|audio|image|multipart|text|video)\/|(?:origin|upstream|refs)\/)/;
// Nor are product names and pairs of acronyms: `Node.js`, `GET/POST`, `I/O`.
const NOT_A_FILE = /^(?:(?:Node|Next|Nuxt|Vue|React|Express|Nest|Three|D3|Chart|Electron)\.js|[A-Z]+(?:\/[A-Z]+)+)$/;
// Loaded in every session; the ones in subfolders are read only when working there.
const ALWAYS_ON = new Set(['.github/copilot-instructions.md', 'AGENTS.md', 'CLAUDE.md', '.claude/CLAUDE.md']);
const norm = (t) => t.replace(/\r\n/g, '\n');

function walk(root) {
  const out = [];
  (function rec(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.isDirectory()) {
        // .claude/worktrees holds whole copies of the repo
        if (!SKIP_DIRS.has(e.name) && !(e.name === 'worktrees' && path.basename(dir) === '.claude')) rec(path.join(dir, e.name));
      } else out.push(path.relative(root, path.join(dir, e.name)).split(path.sep).join('/'));
    }
  })(root);
  return out;
}

function expandBraces(p) {
  const m = p.match(/\{([^{}]*)\}/);
  if (!m) return [p];
  return m[1].split(',').flatMap((alt) => expandBraces(p.slice(0, m.index) + alt + p.slice(m.index + m[0].length)));
}

function globToRegex(g) {
  let re = '';
  for (let i = 0; i < g.length; i++) {
    const c = g[i];
    if (c === '*') {
      if (g[i + 1] === '*') {
        i++;
        if (g[i + 1] === '/') { i++; re += '(?:.*/)?'; } else re += '.*';
      } else re += '[^/]*';
    } else if (c === '?') re += '[^/]';
    else re += c.replace(/[.+^$()|[\]\\]/g, '\\$&');
  }
  return new RegExp('^' + re + '$');
}

// applyTo is a comma-separated list of globs; a pattern without "/" matches at any depth.
function matchingFiles(applyTo, files) {
  const pats = applyTo.split(/,(?![^{]*\})/).map((s) => s.trim()).filter(Boolean).flatMap(expandBraces);
  const res = pats.map((p) => globToRegex(p.includes('/') ? p : '**/' + p));
  return files.filter((f) => res.some((r) => r.test(f)));
}

function frontmatter(text) {
  const m = text.match(/^---\n([\s\S]*?)\n---\n/);
  if (!m) return {};
  const o = {};
  for (const line of m[1].split('\n')) {
    const kv = line.match(/^(\w+):\s*(.*)$/);
    if (kv) o[kv[1]] = kv[2].trim().replace(/^["']|["']$/g, '');
  }
  return o;
}

function stripFrontmatter(text) {
  return text.replace(/^---\n[\s\S]*?\n---\n/, '');
}

function check(root, { claude = false } = {}) {
  const findings = [];
  const add = (level, file, msg) => findings.push({ level, file, msg });
  const files = walk(root);
  const fileSet = new Set(files);
  const dirSet = new Set(files.flatMap((f) => { const p = f.split('/'); return p.slice(0, -1).map((_, i) => p.slice(0, i + 1).join('/')); }));

  const instr = files.filter((f) => f === '.github/copilot-instructions.md' || /^\.github\/instructions\/.+\.instructions\.md$/.test(f) || /(?:^|\/)(?:AGENTS|CLAUDE)\.md$/.test(f));
  if (!claude && !instr.includes('.github/copilot-instructions.md')) add('warn', '.github/copilot-instructions.md', 'missing: Copilot has no repo-wide instructions');

  // Scripts of every package.json: in a monorepo (backend/ + frontend/) they are not at the root.
  let pkgScripts = null;
  for (const f of files.filter((x) => x === 'package.json' || x.endsWith('/package.json'))) {
    try {
      const scripts = Object.keys(JSON.parse(fs.readFileSync(path.join(root, f), 'utf8')).scripts || {});
      pkgScripts = new Set([...(pkgScripts || []), ...scripts]);
    } catch { /* ignore */ }
  }

  const lines = new Map();
  for (const f of instr) {
    const text = norm(fs.readFileSync(path.join(root, f), 'utf8'));
    const body = stripFrontmatter(text);
    const bodyLines = body.split('\n');
    lines.set(f, new Set(bodyLines.map((l) => l.trim()).filter((l) => l.length > 25 && !l.startsWith('#') && !l.startsWith('<!--'))));

    if (ALWAYS_ON.has(f) && bodyLines.filter((l) => l.trim()).length > MAX_LINES) add('warn', f, `over ${MAX_LINES} non-empty lines: always-on weight`);

    if (/\.instructions\.md$/.test(f)) {
      const fm = frontmatter(text);
      if (!fm.applyTo) add('error', f, 'frontmatter has no applyTo: the file is never applied by path');
      else {
        const hit = matchingFiles(fm.applyTo, files);
        if (hit.length === 0) add('error', f, `applyTo "${fm.applyTo}" matches no file`);
        else if (hit.length === files.length && files.length > 1) add('warn', f, `applyTo "${fm.applyTo}" matches every file: move the rules to copilot-instructions.md`);
      }
    }

    for (const m of body.matchAll(/`([^`\n]+)`/g)) {
      const tok = m[1].trim();
      // only these run a package.json script: `npm ls` or `npm outdated` do not
      const run = tok.match(/^npm (?:run(?:-script)? |(?=(?:test|start|stop|restart)(?:\s|$)))([\w:.-]+)(?:\s|$)/);
      if (run && pkgScripts && !pkgScripts.has(run[1])) {
        add('error', f, `\`${tok}\`: no "${run[1]}" script in package.json`);
        continue;
      }
      if (/\s|[*<>$|{}]|^https?:|^-/.test(tok)) continue; // commands, globs, placeholders, URLs, flags
      const p = tok.replace(/^\.\//, '').replace(/:\d+(?::\d+)?$/, '');
      if (p.includes('..') || path.isAbsolute(p) || p.startsWith('~')) continue;
      if (/^\.\w+$/.test(p)) continue; // bare extension such as `.sh`
      if (NOT_A_PATH.test(p) || NOT_A_FILE.test(p) || p.split('/').some((part) => SKIP_DIRS.has(part))) continue; // generated folders are not walked
      const looksLikePath = p.includes('/') || FILE_EXT.test(p);
      // a path may be written relative to a subfolder: accept a match on its tail
      const q = p.replace(/\/$/, '');
      const exists = fileSet.has(q) || dirSet.has(q) || files.some((x) => x.endsWith('/' + q)) || [...dirSet].some((x) => x.endsWith('/' + q))
        || fs.existsSync(path.join(root, q)); // also behind a symbolic link, which is not walked
      if (!looksLikePath || exists) continue;
      // `src/gone.ts`, `docs/` and `Gone.java` are paths. `api/orders`, `feature/login` and `spring.jpa.properties` may not be.
      const sure = p.endsWith('/') || (p.includes('/') ? FILE_EXT.test(p) || dirSet.has(p.split('/')[0]) : /^[^.]+\.\w+$/.test(p));
      if (sure) add('error', f, `\`${tok}\` does not exist in the repo`);
      else add('warn', f, `\`${tok}\` is not in the repo: fix it if it is meant to be a path`);
    }
  }

  // Same long line in two always-on files: one source of truth is enough.
  const names = [...lines.keys()].filter((f) => ALWAYS_ON.has(f) || /\.instructions\.md$/.test(f));
  for (let i = 0; i < names.length; i++) {
    for (let j = i + 1; j < names.length; j++) {
      const dup = [...lines.get(names[i])].filter((l) => lines.get(names[j]).has(l));
      if (dup.length) add('warn', `${names[i]} / ${names[j]}`, `${dup.length} identical line(s), e.g. "${dup[0].slice(0, 60)}": keep one source of truth`);
    }
  }
  return findings;
}

function main(argv) {
  const json = argv.includes('--json');
  const dir = path.resolve(argv.find((a) => !a.startsWith('--')) || '.');
  const findings = check(dir, { claude: argv.includes('--claude') });
  if (json) console.log(JSON.stringify(findings, null, 2));
  else if (!findings.length) console.log('check-instructions: no problems found');
  else for (const f of findings) console.log(`${f.level.toUpperCase()} ${f.file}: ${f.msg}`);
  return findings.some((f) => f.level === 'error') ? 1 : 0;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));
module.exports = { check, matchingFiles };
