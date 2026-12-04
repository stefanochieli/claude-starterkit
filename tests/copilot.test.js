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
  const manifest = json(PLUGIN + '/.github/plugin/plugin.json');
  assert.equal(manifest.name, mp.plugins[0].name);
  assert.match(manifest.name, /^[a-z0-9-]{1,64}$/);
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
