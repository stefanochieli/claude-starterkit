'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const json = (p) => JSON.parse(read(p));
const PLUGIN = 'plugins/starterkit-copilot';

test('copilot marketplace entry and manifest agree', () => {
  const mp = json('.github/plugin/marketplace.json');
  assert.equal(mp.name, 'claude-starterkit');
  assert.equal(mp.plugins.length, 1);
  assert.equal(mp.plugins[0].source, './' + PLUGIN);
  const manifest = json(PLUGIN + '/plugin.json');
  assert.equal(manifest.name, mp.plugins[0].name);
  assert.match(manifest.name, /^[a-z0-9-]{1,64}$/);
  // awesome-copilot intake "spec compliance" gate (Agent Plugins v1.0.0): plugin.json at the root,
  // $schema set, only the spec's top-level fields.
  assert.equal(manifest.$schema, 'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json');
  const allowed = ['$schema', 'name', 'version', 'description', 'author', 'homepage', 'repository', 'license', 'keywords', 'extensions'];
  for (const k of Object.keys(manifest)) assert.ok(allowed.includes(k), 'field not in Agent Plugins v1.0.0: ' + k);
  for (const k of Object.keys(manifest.author || {})) assert.ok(['name', 'email', 'url'].includes(k), 'author.' + k);
  assert.ok(!fs.existsSync(path.join(ROOT, PLUGIN, '.github', 'plugin', 'plugin.json')), 'manifest must live only at the plugin root');
});

test('copilot skills: folder name equals name, only name and description in frontmatter', () => {
  for (const dir of fs.readdirSync(path.join(ROOT, PLUGIN, 'skills'))) {
    const text = read(`${PLUGIN}/skills/${dir}/SKILL.md`);
    const fm = text.match(/^---\n([\s\S]*?)\n---\n/)[1];
    assert.match(fm, new RegExp('^name: ' + dir + '$', 'm'));
    assert.match(fm, /^description: .+/m);
    assert.deepEqual(fm.split('\n').map((l) => l.split(':')[0]), ['name', 'description']);
    assert.doesNotMatch(text, /\$ARGUMENTS/);
    assert.match(text, /language/);
  }
});

test('copilot skills keep their key instructions', () => {
  const setup = read(PLUGIN + '/skills/copilot-setup-project/SKILL.md');
  assert.match(setup, /copilot-instructions\.md/);
  assert.match(setup, /CLAUDE\.md/);
  assert.match(setup, /Write no file in this phase/);
  assert.match(setup, /Start Phase 3 without my confirmation/);
  const audit = read(PLUGIN + '/skills/copilot-audit-config/SKILL.md');
  assert.match(audit, /Report-only|report-only|nothing changes/);
  assert.match(audit, /bak-YYYYMMDD/);
  assert.match(audit, /Do NOT/);
});

test('copilot plugin mirrors the starterkit skills and verifier', () => {
  for (const n of ['setup-project', 'audit-config', 'deeper', 'verify']) {
    assert.ok(fs.existsSync(path.join(ROOT, PLUGIN, 'skills', 'copilot-' + n, 'SKILL.md')), 'missing copilot-' + n);
  }
  const deeper = read(PLUGIN + '/skills/copilot-deeper/SKILL.md');
  assert.match(deeper, /Do NOT execute the task/);
  const verifier = read(PLUGIN + '/agents/verifier.agent.md');
  const fm = verifier.match(/^---\n([\s\S]*?)\n---\n/)[1];
  assert.match(fm, /^name: verifier$/m);
  assert.match(fm, /^description: .+/m);
  assert.doesNotMatch(fm.match(/^tools: .*$/m)[0], /edit/);
  assert.match(verifier, /Never edit files/);
});

test('challenge rule is the same in the Claude global block and the Copilot template', () => {
  const rule = (t) => t.split('\n').find((l) => l.startsWith('- Do not agree to please'));
  const claude = rule(read('plugins/starterkit/templates/global-claude.md'));
  const copilot = rule(read(PLUGIN + '/templates/copilot-instructions.md'));
  for (const r of [claude, copilot]) {
    assert.ok(r, 'challenge rule missing');
    assert.match(r, /proposals as given/);
    assert.match(r, /simplest, cheapest solution/);
    assert.match(r, /Keep answers short/);
  }
});

test('tag-release workflow also tags the Copilot plugin version', () => {
  const wf = read('.github/workflows/tag-release.yml');
  assert.match(wf, /starterkit-copilot-v/);
  assert.match(wf, /plugins\/starterkit-copilot\/plugin\.json/);
});
