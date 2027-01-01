#!/usr/bin/env node
'use strict';
// Read-only facts about the user-level Claude Code setup, printed as compact JSON.
// Used by the checkup and audit-config skills so the model does not have to write
// (and pay for) its own log parser on every run. Local files only, no network.
// Never prints environment values, credentials, or any text from a conversation.
//
// Usage: node checkup.js --setup    settings, plugins, marketplaces, CLAUDE.md: what the skills use
//        node checkup.js [days]     the same plus totals from the session transcripts (default 30)
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const readline = require('node:readline');

// ponytail: newest files first up to this many bytes; `transcripts.skipped` says what was left out.
const MAX_BYTES = 500 * 1024 * 1024;

const readJson = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  } catch (e) {
    return e.code === 'ENOENT' ? null : { __invalid: true };
  }
};
const list = (dir) => {
  try {
    return fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
};
const obj = (v) => (v && typeof v === 'object' ? v : {});
const array = (v) => (Array.isArray(v) ? v : []);
const compareVersions = (a, b) => String(a).localeCompare(String(b), 'en', { numeric: true });
// Permission rules are free text: a command approved with "always allow" can carry a token.
const redact = (rule) => String(rule)
  .replace(/(:\/\/)[^/\s@]+@/g, '$1***@')
  .replace(/\b(gh[pousr]_|github_pat_|glpat-|npm_|hf_|sk[-_]|xox[abposr]-|AKIA|AIza)[\w-]{8,}/g, '***')
  .replace(/\beyJ[\w.-]{8,}/g, '***')
  .replace(/\b(bearer|basic)\s+[^\s"')*]+/gi, '$1 ***')
  .replace(/((?:token|secret|passw(?:or)?d|pwd|credential|(?:api|access|private)[_-]?key)[\w-]*["']?=["']?)[^\s"')*]+/gi, '$1***')
  .replace(/((?:token|secret|passw(?:or)?d|api[_-]?key)["']?(?:\s*[=:]\s*|\s+)["']?)[^\s"')*:]+/gi, '$1***')
  .replace(/(\s(?:-u|--user)[=\s]?["']?[^\s:"'*]+:)[^\s"')*]+/g, '$1***')
  .replace(/(\b(?:mysql|mysqldump|mysqladmin|mariadb)\b[^|;&]*?\s-p|\bsshpass\s+-p\s*)["']?[^\s"')*]+/g, '$1***')
  // any other long word that mixes letters and digits looks like a key
  .replace(/(?<![\w/.-])(?=[\w+-]*\d)(?=[\w+-]*[a-z])[\w+-]{32,}/gi, '***');
const median = (a) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : null);

function globalClaudeMd(dir, template) {
  const file = path.join(dir, 'CLAUDE.md');
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    return { exists: false, block: 'missing' };
  }
  const norm = (s) => s.replace(/\r\n/g, '\n').trim();
  const found = norm(text).match(/^<!-- starterkit:start -->$[\s\S]*?^<!-- starterkit:end -->$/m);
  const block = !found ? 'missing' : found[0] === norm(template) ? 'current' : 'different';
  return { exists: true, lines: text.split('\n').length, chars: text.length, block };
}

function plugins(dir, settings, state) {
  const enabled = obj(settings.enabledPlugins);
  const usage = obj(state.pluginUsage);
  const describe = (id, dirName, on) => {
    const root = typeof dirName === 'string' ? dirName : path.join(dir, 'plugins', 'missing-install-path');
    return {
      id,
      version: obj(readJson(path.join(root, '.claude-plugin', 'plugin.json'))).version || 'unknown',
      enabled: on,
      skills: list(path.join(root, 'skills')).filter((d) => d.isDirectory()).length,
      usesSinceInstall: obj(usage[id]).usageCount || 0,
    };
  };

  const installed = Object.entries(obj(obj(readJson(path.join(dir, 'plugins', 'installed_plugins.json'))).plugins))
    .filter(([, copies]) => Array.isArray(copies) && copies[0])
    .map(([id, copies]) => {
      // A marketplace added from a local folder is read from that folder, not from the cache.
      const source = obj(obj(obj(settings.extraKnownMarketplaces)[id.split('@')[1]]).source);
      const live = source.source === 'directory' && typeof source.path === 'string' && fs.existsSync(path.join(source.path, '.claude-plugin', 'plugin.json'));
      return describe(id, live ? source.path : copies[0].installPath, enabled[id] === true);
    });

  // Plugins synced from claude.ai: <bucket>/<name>[~gN], where the highest version is the current one.
  const synced = new Map();
  const syncedRoot = path.join(dir, 'plugins', 'synced');
  for (const bucket of list(syncedRoot).filter((d) => d.isDirectory())) {
    for (const d of list(path.join(syncedRoot, bucket.name)).filter((e) => e.isDirectory())) {
      const root = path.join(syncedRoot, bucket.name, d.name);
      const name = obj(readJson(path.join(root, '.claude-plugin', 'plugin.json'))).name;
      if (!name) continue;
      const p = describe(name + '@synced', root, enabled[name + '@synced'] !== false);
      const seen = synced.get(name);
      if (!seen || compareVersions(p.version, seen.version) > 0) synced.set(name, p);
    }
  }

  // An enabled local copy hides the synced one: a problem when the hidden one is newer.
  const olderCopyWins = [];
  for (const p of installed.filter((x) => x.enabled)) {
    const hidden = synced.get(p.id.split('@')[0]);
    if (!hidden || !hidden.enabled) continue;
    hidden.hiddenBy = p.id;
    if (compareVersions(hidden.version, p.version) > 0) {
      olderCopyWins.push({ running: p.id, version: p.version, newer: hidden.id, newerVersion: hidden.version });
    }
  }
  return { list: [...installed, ...synced.values()], olderCopyWins };
}

function marketplaces(dir, settings) {
  const declared = obj(settings.extraKnownMarketplaces);
  const known = obj(readJson(path.join(dir, 'plugins', 'known_marketplaces.json')));
  return [...new Set([...Object.keys(known), ...Object.keys(declared)])].map((name) => {
    const source = obj(obj(declared[name]).source || obj(known[name]).source);
    const auto = obj(declared[name]).autoUpdate ?? obj(known[name]).autoUpdate;
    const out = { name, source: source.source, autoUpdate: auto ?? 'default' };
    if (typeof source.path === 'string' && !fs.existsSync(source.path)) out.pathMissing = true;
    return out;
  });
}

async function transcripts(dir, days) {
  const cutoff = Date.now() - days * 864e5;
  const files = [];
  const walk = (d) => {
    for (const e of list(d)) {
      const file = path.join(d, e.name);
      if (e.isDirectory()) walk(file);
      else if (e.name.endsWith('.jsonl')) {
        let s;
        try { s = fs.statSync(file); } catch { continue; } // broken link, or deleted meanwhile
        if (s.mtimeMs >= cutoff) files.push({ file, size: s.size, mtime: s.mtimeMs });
      }
    }
  };
  const root = path.join(dir, 'projects');
  walk(root);
  files.sort((a, b) => b.mtime - a.mtime);

  const responses = new Map(); // one response spans several lines: count each message id once
  const calls = new Set();
  const mcpCalls = {};
  const hooks = {};
  const sessions = new Set();
  let loaded = null; // MCP tools announced in the most recent session that lists them
  let bytes = 0;
  let skipped = 0;
  let from = null;
  let to = null;

  for (const { file, size } of files) {
    if (bytes + size > MAX_BYTES) {
      skipped++;
      continue;
    }
    bytes += size;
    const names = new Set();
    const lines = readline.createInterface({ input: fs.createReadStream(file, 'utf8'), crlfDelay: Infinity });
    for await (const line of lines) {
      let j;
      try {
        j = JSON.parse(line);
      } catch {
        continue; // a line still being written
      }
      if (!j || !j.timestamp || Date.parse(j.timestamp) < cutoff) continue;
      if (!from || j.timestamp < from) from = j.timestamp;
      if (!to || j.timestamp > to) to = j.timestamp;
      const a = obj(j.attachment);
      if (a.type === 'deferred_tools_delta' && Array.isArray(a.addedNames)) a.addedNames.forEach((n) => names.add(n));
      if (String(a.type).startsWith('hook_') && typeof a.durationMs === 'number') (hooks[a.hookName || a.hookEvent] ??= []).push(a.durationMs);
      const m = obj(j.message);
      if (j.type !== 'assistant' || !m.id) continue;
      for (const b of Array.isArray(m.content) ? m.content : []) {
        if (b.type !== 'tool_use' || calls.has(b.id)) continue;
        calls.add(b.id);
        const server = /^mcp__(.+?)__/.exec(b.name);
        if (server) mcpCalls[server[1]] = (mcpCalls[server[1]] || 0) + 1;
      }
      const u = obj(m.usage);
      const context = (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0);
      if (!context) continue;
      sessions.add(j.sessionId || file);
      responses.set(m.id, {
        file,
        context,
        output: u.output_tokens || 0,
        time: j.timestamp,
        side: !!j.isSidechain,
        project: path.relative(root, file).split(path.sep)[0],
        model: m.model,
        skill: j.attributionSkill,
        agent: j.attributionAgent,
      });
    }
    if (!loaded && names.size) loaded = names;
  }

  let total = 0;
  const by = { project: {}, model: {}, skill: {}, agent: {} };
  const first = {};
  for (const r of responses.values()) {
    const tokens = r.context + r.output;
    total += tokens;
    for (const key of Object.keys(by)) if (r[key]) by[key][r[key]] = (by[key][r[key]] || 0) + tokens;
    if (!r.side && (!first[r.file] || r.time < first[r.file].time)) first[r.file] = r;
  }
  const top = (o) => Object.entries(o).sort((x, y) => y[1] - x[1]).slice(0, 5)
    .map(([name, tokens]) => ({ name, tokens, percent: Math.round((100 * tokens) / total) }));

  const servers = {};
  for (const n of loaded || []) {
    const s = /^mcp__(.+?)__/.exec(n);
    if (s) servers[s[1]] = (servers[s[1]] || 0) + 1;
  }
  const mcp = [...new Set([...Object.keys(servers), ...Object.keys(mcpCalls)])]
    .map((name) => ({ name, tools: servers[name] || 0, calls: mcpCalls[name] || 0 }))
    .sort((x, y) => y.tools - x.tools);

  return {
    transcripts: { days, from, to, files: files.length - skipped, skipped, sessions: sessions.size },
    tokens: {
      total,
      note: 'includes cached reads, which cost much less',
      medianAtSessionStart: median(Object.values(first).map((r) => r.context)),
      byProject: top(by.project),
      byModel: top(by.model),
      bySkill: top(by.skill),
      bySubagent: top(by.agent),
    },
    mcpServers: mcp,
    hooks: Object.entries(hooks).map(([name, d]) => ({ name, runs: d.length, medianMs: median(d), maxMs: Math.max(...d) })),
  };
}

async function collect(days, setupOnly) {
  const custom = process.env.CLAUDE_CONFIG_DIR;
  const dir = custom || path.join(os.homedir(), '.claude');
  const settings = obj(readJson(path.join(dir, 'settings.json')));
  const state = obj(readJson(path.join(custom || os.homedir(), '.claude.json')));
  const template = fs.readFileSync(path.join(__dirname, '..', 'templates', 'global-claude.md'), 'utf8');
  const pluginDirs = String(obj(settings.env).CLAUDE_CODE_PLUGIN_DIRS || '').split(path.delimiter).filter(Boolean);
  const own = (kind) => list(path.join(dir, kind)).map((e) => e.name).filter((n) => n !== 'synced');
  return {
    settings: {
      valid: !settings.__invalid,
      effortLevel: settings.effortLevel ?? 'default',
      model: settings.model ?? 'default',
      defaultMode: obj(settings.permissions).defaultMode ?? 'default',
      allow: array(obj(settings.permissions).allow).map(redact),
      connectorsOff: settings.disableClaudeAiConnectors === true,
      deniedMcpServers: array(settings.deniedMcpServers).map((s) => obj(s).serverName || '(by url or command)'),
      missingPluginDirs: pluginDirs.filter((p) => !fs.existsSync(p)).length,
      claudeCodeAutoUpdates: state.autoUpdates ?? 'default',
    },
    globalClaudeMd: globalClaudeMd(dir, template),
    own: { skills: own('skills'), agents: own('agents'), commands: own('commands') },
    plugins: plugins(dir, settings, state),
    marketplaces: marketplaces(dir, settings),
    ...(setupOnly ? {} : await transcripts(dir, days)),
  };
}

if (require.main === module) {
  const setupOnly = process.argv[2] === '--setup';
  const days = setupOnly || process.argv[2] === undefined ? 30 : Number(process.argv[2]);
  if (!Number.isInteger(days) || days < 1) {
    console.error('Usage: node checkup.js [--setup | days]');
    process.exit(2);
  }
  collect(days, setupOnly).then((r) => console.log(JSON.stringify(r)));
}
