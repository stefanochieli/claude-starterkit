'use strict';
// checkup.js against a small fake config folder.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const PLUGIN = path.join(__dirname, '..', 'plugins', 'starterkit');
const SCRIPT = path.join(PLUGIN, 'scripts', 'checkup.js');

function setup(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'checkup-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const write = (file, data) => {
    const full = path.join(dir, file);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, typeof data === 'string' ? data : JSON.stringify(data));
    return full;
  };
  const run = (...args) => {
    const r = spawnSync(process.execPath, [SCRIPT, ...args], {
      encoding: 'utf8',
      env: { ...process.env, CLAUDE_CONFIG_DIR: dir },
    });
    return { ...r, json: r.status === 0 ? JSON.parse(r.stdout) : null };
  };
  return { dir, write, run };
}

const reply = (id, usage, content = [], ageDays = 0) => JSON.stringify({
  type: 'assistant',
  timestamp: new Date(Date.now() - ageDays * 864e5).toISOString(),
  sessionId: 's1',
  message: { id, model: 'm', usage, content },
});

test('an empty config folder works and reports a missing global CLAUDE.md', (t) => {
  const { json } = setup(t).run();
  assert.deepEqual(json.globalClaudeMd, { exists: false, block: 'missing' });
  assert.equal(json.tokens.total, 0);
  assert.equal(json.tokens.medianAtSessionStart, null);
});

test('counts each response once, ignores old lines and broken lines', (t) => {
  const { write, run } = setup(t);
  const usage = { input_tokens: 10, cache_creation_input_tokens: 20, cache_read_input_tokens: 70, output_tokens: 5 };
  const call = { type: 'tool_use', id: 'c1', name: 'mcp__used__do' };
  write('projects/p/a.jsonl', [
    JSON.stringify({ timestamp: new Date().toISOString(), attachment: { type: 'deferred_tools_delta', addedNames: ['mcp__used__do', 'mcp__idle__x', 'mcp__idle__y'] } }),
    reply('m1', usage, [call]),
    reply('m1', usage, [call]),
    reply('old', usage, [], 60),
    '{"broken',
  ].join('\n'));
  const { json } = run();
  assert.equal(json.tokens.total, 105);
  assert.equal(json.tokens.medianAtSessionStart, 100);
  assert.deepEqual(json.mcpServers, [{ name: 'idle', tools: 2, calls: 0 }, { name: 'used', tools: 1, calls: 1 }]);
});

test('finds an older local copy that hides a newer synced one, until it is disabled', (t) => {
  const { dir, write, run } = setup(t);
  const manifest = (version) => ({ name: 'kit', version });
  write('plugins/cache/kit/.claude-plugin/plugin.json', manifest('0.4.0'));
  write('plugins/installed_plugins.json', { plugins: { 'kit@market': [{ installPath: path.join(dir, 'plugins/cache/kit') }] } });
  write('plugins/synced/b/kit/.claude-plugin/plugin.json', manifest('0.9.0'));
  write('plugins/synced/b/kit~g2/.claude-plugin/plugin.json', manifest('0.12.0'));
  write('settings.json', { enabledPlugins: { 'kit@market': true } });
  assert.deepEqual(run().json.plugins.olderCopyWins,
    [{ running: 'kit@market', version: '0.4.0', newer: 'kit@synced', newerVersion: '0.12.0' }]);
  write('settings.json', { enabledPlugins: { 'kit@market': false } });
  assert.deepEqual(run().json.plugins.olderCopyWins, []);
});

test('recognises the global block: current (also with CRLF), then different', (t) => {
  const { write, run } = setup(t);
  const block = fs.readFileSync(path.join(PLUGIN, 'templates', 'global-claude.md'), 'utf8').replace(/\r\n/g, '\n');
  write('CLAUDE.md', ('# Mine\n\n' + block).replace(/\n/g, '\r\n'));
  assert.equal(run().json.globalClaudeMd.block, 'current');
  write('CLAUDE.md', block.replace('## Working rules', '## Old rules'));
  assert.equal(run().json.globalClaudeMd.block, 'different');
});

test('never prints environment values and reports broken settings', (t) => {
  const { write, run } = setup(t);
  write('settings.json', { env: { TOKEN: 'secret-value', CLAUDE_CODE_PLUGIN_DIRS: path.join(os.tmpdir(), 'gone-secret-value') } });
  const r = run();
  assert.equal(r.json.settings.missingPluginDirs, 1);
  assert.doesNotMatch(r.stdout, /secret-value/);
  write('settings.json', '{ nope');
  assert.equal(run().json.settings.valid, false);
});

test('masks credentials inside allow rules and keeps the rest', (t) => {
  const { write, run } = setup(t);
  write('settings.json', { permissions: { allow: [
    'Bash(curl -H "Authorization: Bearer abc123secret" https://example.com)',
    'Bash(git clone https://me:abc123secret@example.com/r.git)',
    'Bash(API_KEY=abc123secret npm test)',
    'Bash(gh auth login --with-token ghp_abc123secretabc123)',
    'Bash(git branch*)',
  ] } });
  const r = run();
  assert.doesNotMatch(r.stdout, /abc123secret/);
  assert.equal(r.json.settings.allow[4], 'Bash(git branch*)');
});

test('rejects a bad number of days', (t) => {
  assert.equal(setup(t).run('soon').status, 2);
});

test('--setup prints the setup facts without reading the transcripts', (t) => {
  const { write, run } = setup(t);
  write('settings.json', { extraKnownMarketplaces: { m: { source: { source: 'github', repo: 'a/b' } } } });
  write('projects/p/a.jsonl', reply('m1', { input_tokens: 10 }));
  const { json } = run('--setup');
  assert.deepEqual(json.marketplaces, [{ name: 'm', source: 'github', autoUpdate: 'default' }]);
  assert.equal(json.globalClaudeMd.block, 'missing');
  assert.equal(json.tokens, undefined);
  assert.equal(json.transcripts, undefined);
  assert.equal(run('30').json.tokens.total, 10);
});
