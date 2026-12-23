'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const SCRIPT = path.join(__dirname, '..', 'plugins', 'starterkit', 'scripts', 'title.js');
const { title } = require(SCRIPT);
const start = (extra) => ({ source: 'startup', cwd: '/home/me/cobra-kai', ...extra });

test('default title is the project folder name, on Windows and Unix paths', () => {
  assert.equal(title(start(), {}), 'cobra-kai');
  assert.equal(title(start({ cwd: 'C:\\dev\\shop\\' }), {}), 'shop');
  // the launch directory wins over the current one
  assert.equal(title(start({ cwd: '/w/app/backend' }), { CLAUDE_PROJECT_DIR: '/w/app' }), 'app');
});

test('STARTERKIT_TITLE is a pattern, and off disables it', () => {
  assert.equal(title(start(), { STARTERKIT_TITLE: '🟢 {project} (be)' }), '🟢 cobra-kai (be)');
  assert.equal(title(start(), { STARTERKIT_TITLE: 'Negozio' }), 'Negozio');
  assert.equal(title(start(), { STARTERKIT_TITLE: 'OFF' }), '');
});

test('keeps an existing name and ignores other sources', () => {
  assert.equal(title(start({ session_title: 'mine' }), {}), '');
  assert.equal(title(start({ source: 'resume' }), {}), 'cobra-kai');
  for (const source of ['clear', 'compact']) assert.equal(title(start({ source }), {}), '');
});

test('control characters are dropped and long names are cut', () => {
  assert.equal(title(start({ cwd: '/w/a\u001b]0;x\u0007' }), {}), 'a]0;x');
  assert.equal(title(start({ cwd: '/w/' + 'x'.repeat(100) }), {}).length, 60);
  assert.equal(title(start({ cwd: '/' }), {}), '');
});

test('as a hook: prints the SessionStart output, and nothing on bad input', () => {
  const run = (input) => spawnSync(process.execPath, [SCRIPT], {
    input, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: '', STARTERKIT_TITLE: '' },
  });
  assert.deepEqual(JSON.parse(run(JSON.stringify(start())).stdout),
    { hookSpecificOutput: { hookEventName: 'SessionStart', sessionTitle: 'cobra-kai' } });
  const bad = run('not json');
  assert.equal(bad.status, 0);
  assert.equal(bad.stdout, '');
});

test('the manifest registers the title hook next to the alert hooks, synchronous', () => {
  const plugin = path.join(__dirname, '..', 'plugins', 'starterkit');
  const load = (f) => require(path.join(plugin, f));
  assert.equal(load('.claude-plugin/plugin.json').hooks, './hooks/title.json');
  const [group] = load('hooks/title.json').hooks.SessionStart;
  assert.equal(group.matcher, 'startup|resume');
  // an async hook's output would arrive too late to name the session
  assert.notEqual(group.hooks[0].async, true);
  assert.deepEqual(group.hooks[0].args, ['${CLAUDE_PLUGIN_ROOT}/scripts/title.js']);
});
