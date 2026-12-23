'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const script = (n) => path.join(__dirname, '..', '.github', 'scripts', n);
const MANIFEST = 'plugins/starterkit/.claude-plugin/plugin.json';

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'release-'));
  fs.mkdirSync(path.dirname(path.join(root, MANIFEST)), { recursive: true });
  fs.writeFileSync(path.join(root, MANIFEST), '{\n  "name": "starterkit",\n  "version": "1.2.3"\n}\n');
  fs.writeFileSync(path.join(root, 'CHANGELOG.md'), '# Changelog\n\n## 1.2.3\n\n- old\n');
  const git = (...a) => assert.equal(spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', ...a], { cwd: root }).status, 0, a.join(' '));
  git('init', '-q');
  git('add', '-A');
  git('commit', '-qm', 'init');
  git('tag', 'v1.2.3');
  return root;
}
const run = (name, root, ...a) => spawnSync(process.execPath, [script(name), ...a, '--root', root], { encoding: 'utf8' });

test('check fails on an already tagged version, passes after the bump', () => {
  const root = fixture();
  assert.equal(run('check-release-version.mjs', root).status, 1);
  assert.equal(run('bump-version.mjs', root, 'minor', '--notes', '- new').status, 0);
  assert.match(fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8'), /^## 1\.3\.0\n\n- new\n\n## 1\.2\.3$/m);
  assert.equal(JSON.parse(fs.readFileSync(path.join(root, MANIFEST), 'utf8')).version, '1.3.0');
  assert.equal(run('check-release-version.mjs', root).status, 0);
});
