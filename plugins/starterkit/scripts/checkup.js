#!/usr/bin/env node
'use strict';
// Read-only facts about the user-level Claude Code setup, printed as compact JSON.
// Used by the checkup and audit-config skills. Local files only, no network; session
// transcripts are not read. Never prints environment values or credentials.
//
// Usage: node checkup.js
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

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

function collect() {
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
  };
}

if (require.main === module) console.log(JSON.stringify(collect()));
