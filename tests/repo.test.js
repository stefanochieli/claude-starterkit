'use strict';
// Consistency checks between the manifests, the CI workflow and the ruleset.
// Run from the repository root with:  node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
// Normalize CRLF: on Windows, git (core.autocrlf / text=auto) checks files out with \r\n.
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const json = (p) => JSON.parse(read(p));

test('marketplace entry, plugin manifest and directory agree', () => {
  const mp = json('.claude-plugin/marketplace.json');
  assert.equal(mp.name, 'claude-starterkit');
  assert.equal(mp.plugins.length, 1);
  const entry = mp.plugins[0];
  const manifest = json(path.join(entry.source, '.claude-plugin', 'plugin.json'));
  assert.equal(manifest.name, entry.name, 'entry name must equal the manifest name');
  assert.ok(fs.existsSync(path.join(ROOT, entry.source, 'hooks', 'hooks.json')));
  assert.ok(manifest.repository.endsWith('/claude-starterkit'));
});

test('every skill and agent has frontmatter with a name matching its folder or file', () => {
  const base = path.join(ROOT, 'plugins', 'starterkit');
  for (const dir of fs.readdirSync(path.join(base, 'skills'))) {
    const text = read(path.join('plugins', 'starterkit', 'skills', dir, 'SKILL.md'));
    assert.match(text, new RegExp('^---\\nname: ' + dir + '\\n', 'm'), 'skill ' + dir);
    assert.match(text, /^description: .+/m);
    // Unquoted [..] is a YAML list, or invalid YAML that drops the whole frontmatter.
    assert.doesNotMatch(text, /^argument-hint: \[/m, 'quote the argument-hint of ' + dir);
  }
  for (const file of fs.readdirSync(path.join(base, 'agents'))) {
    const text = read(path.join('plugins', 'starterkit', 'agents', file));
    assert.match(text, new RegExp('^---\\nname: ' + file.replace(/\.md$/, '') + '\\n', 'm'), 'agent ' + file);
  }
});

test('ruleset: pull request required, no bypass, and a check the workflow really produces', () => {
  const rs = json('.github/rulesets/protect-main.json');
  assert.equal(rs.name, 'protect-main');
  assert.equal(rs.enforcement, 'active');
  assert.ok(rs.rules.some((r) => r.type === 'pull_request'));
  assert.deepEqual(rs.bypass_actors, []);
  for (const type of ['deletion', 'non_fast_forward']) assert.ok(rs.rules.some((r) => r.type === type), type);

  const required = rs.rules
    .find((r) => r.type === 'required_status_checks')
    .parameters.required_status_checks.map((c) => c.context);
  assert.deepEqual(required, ['checks']);

  const wf = read('.github/workflows/checks.yml');
  // job id and display name of the aggregator job must both be "checks"
  assert.match(wf, /^  checks:\n    name: checks\n/m);
  // and it must wait for every other job
  assert.match(wf, /needs: \[test, validate\]/);
});

// prepare-release and sync-develop push straight to develop: a pull request rule there would block them.
test('ruleset: develop cannot be deleted or force-pushed, and bot pushes still work', () => {
  const rs = json('.github/rulesets/protect-develop.json');
  assert.equal(rs.enforcement, 'active');
  assert.deepEqual(rs.conditions.ref_name.include, ['refs/heads/develop']);
  assert.deepEqual(rs.rules.map((r) => r.type).sort(), ['deletion', 'non_fast_forward']);
  assert.deepEqual(rs.bypass_actors, []);
});

test('a pull request into main must come from develop of this repository', () => {
  const wf = read('.github/workflows/checks.yml');
  assert.match(wf, /if: github\.base_ref == 'main' && \(github\.head_ref != 'develop' \|\| github\.event\.pull_request\.head\.repo\.full_name != github\.repository\)\n.*\n.*\n\s+exit 1\n/);
});

// Without `edited`, a green pull request into develop could be retargeted to main and merged.
test('workflow runs on pull requests (also when the base changes) and on pushes to main', () => {
  const wf = read('.github/workflows/checks.yml');
  assert.match(wf, /^on:\n  pull_request:\n(?:    #.*\n)?    types: \[opened, synchronize, reopened, edited\]\n  push:\n    branches: \[main\]/m);
});

test('plugin version is documented in the CHANGELOG and tagged by the tag-release workflow', () => {
  const version = json('plugins/starterkit/.claude-plugin/plugin.json').version;
  assert.match(read('CHANGELOG.md'), new RegExp('^## ' + version.replace(/\./g, '\\.') + '$', 'm'));
  const wf = read('.github/workflows/tag-release.yml');
  assert.match(wf, /^on:\n  push:\n    branches: \[main\]/m);
  assert.match(wf, /plugins\/starterkit\/\.claude-plugin\/plugin\.json/);
});

test('global template has one balanced marker block with the verification, tests and challenge rules', () => {
  const t = read('plugins/starterkit/templates/global-claude.md');
  assert.equal(t.match(/^<!-- starterkit:start -->$/gm).length, 1);
  assert.equal(t.match(/^<!-- starterkit:end -->$/gm).length, 1);
  assert.match(t, /Never report "done" with failing checks/);
  assert.match(t, /Never modify or weaken existing tests/);
  assert.match(t, /Do not agree to please me/);
});

// The skills are the product: guard the instructions that must not disappear.
test('skills keep their key instructions', () => {
  const skill = (n) => read('plugins/starterkit/skills/' + n + '/SKILL.md');
  const setup = skill('setup-project');
  assert.match(setup, /Phase 3 - Apply \(only after my OK\)/);
  assert.match(setup, /Start Phase 3 without my confirmation/);
  assert.match(setup, /Write no file in this phase/);
  assert.match(setup, /guard-web\.js/);
  assert.match(setup, /guard-web-version: N` line is missing or lower/);
  assert.match(setup, /web-defence\.json/);
  assert.match(setup, /bare `WebFetch` in `ask`/);
  assert.match(setup, /no sandbox/i);
  assert.match(setup, /Do NOT/);
  assert.match(setup, /effort-guard@synced/);
  const audit = skill('audit-config');
  assert.match(audit, /empty means "report"/);
  assert.match(audit, /make a backup copy/);
  assert.match(audit, /guard-web-version/);
  assert.match(audit, /Do NOT/);
  const deeper = skill('deeper');
  assert.match(deeper, /Do NOT execute the task/);
  const checkup = skill('checkup');
  assert.match(checkup, /scripts\/checkup\.js/);
  assert.match(checkup, /Show the complete resulting file and wait for my OK/);
  assert.match(checkup, /ask which numbers to apply/);
  for (const s of [setup, audit, deeper, checkup]) {
    assert.doesNotMatch(s, /ultrathink/i, 'Claude Code acts on this keyword even when it is only quoted');
    assert.match(s, /disable-model-invocation: true/);
    assert.match(s, /language I write to you in/);
  }
});

test('every template file referenced by a skill exists', () => {
  for (const n of ['setup-project', 'audit-config', 'checkup']) {
    const text = read('plugins/starterkit/skills/' + n + '/SKILL.md');
    for (const m of text.matchAll(/templates\/([\w.-]+\.(?:json|js|md))/g)) {
      assert.ok(fs.existsSync(path.join(ROOT, 'plugins/starterkit/templates', m[1])), n + ' references missing ' + m[1]);
    }
  }
});

// Keeps the "little context" promise true over time.
test('size budgets: always-on text and skill files stay small', () => {
  const bytes = (p) => Buffer.byteLength(read(p));
  const base = 'plugins/starterkit/';
  // Always on: agent descriptions (manual skills are not listed to the model) and the global block.
  let descriptions = 0;
  for (const f of fs.readdirSync(path.join(ROOT, base, 'agents'))) {
    descriptions += read(base + 'agents/' + f).match(/^description: (.+)$/m)[1].length;
  }
  assert.ok(descriptions <= 200, 'agent descriptions: ' + descriptions + ' chars (max 200)');
  assert.ok(bytes(base + 'templates/global-claude.md') <= 1024, 'global block over 1 KB');
  for (const n of fs.readdirSync(path.join(ROOT, base, 'skills'))) {
    const size = bytes(base + 'skills/' + n + '/SKILL.md');
    assert.ok(size <= 5120, n + ': ' + size + ' bytes (max 5120)');
  }
});

test('every skill and agent is manual or listed on purpose, and treats what it reads as data', () => {
  const base = 'plugins/starterkit/';
  const files = fs.readdirSync(path.join(ROOT, base, 'skills')).map((n) => base + 'skills/' + n + '/SKILL.md');
  for (const f of files) assert.match(read(f), /^disable-model-invocation: true$/m, f);
  for (const f of fs.readdirSync(path.join(ROOT, base, 'agents'))) files.push(base + 'agents/' + f);
  for (const f of files) assert.match(read(f), /data, (never|not) instructions/i, f);
});

test('verify skill reports only', () => {
  const t = read('plugins/starterkit/skills/verify/SKILL.md');
  assert.match(t, /`verifier` subagent/);
  assert.match(t, /Do not edit files/);
  assert.match(t, /Do not invent commands/);
});

test('the global block and the project template do not repeat a rule', () => {
  const rules = (p) => read(p).split('\n').filter((l) => l.startsWith('- '));
  const project = read('plugins/starterkit/templates/project-claude.md').replace(/<!--[\s\S]*?-->/g, '');
  assert.doesNotMatch(project, /failing checks|weaken existing tests/);
  for (const r of rules('plugins/starterkit/templates/global-claude.md')) assert.ok(!project.includes(r), r);
});
