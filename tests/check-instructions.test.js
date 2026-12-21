'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const SCRIPT = path.join(__dirname, '..', 'plugins', 'starterkit-copilot', 'scripts', 'check-instructions.js');

function repo(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ci-'));
  for (const [f, c] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.writeFileSync(path.join(dir, f), c);
  }
  return dir;
}
const run = (dir) => spawnSync(process.execPath, [SCRIPT, dir], { encoding: 'utf8' });

test('clean repo passes', () => {
  const dir = repo({
    'package.json': '{"scripts":{"test":"x","build":"y"}}',
    'src/app.ts': '',
    '.github/copilot-instructions.md': 'Run `npm test` and `npm run build` before done.\nCode is in `src/app.ts`.\n',
    '.github/instructions/ts.instructions.md': '---\napplyTo: "**/*.ts"\n---\nUse strict types.\n',
  });
  const r = run(dir);
  assert.equal(r.status, 0, r.stdout);
  assert.match(r.stdout, /no problems/);
});

test('flags missing paths, unknown npm scripts, dead and missing applyTo', () => {
  const dir = repo({
    'package.json': '{"scripts":{"test":"x"}}',
    'src/app.ts': '',
    '.github/copilot-instructions.md': 'Run `npm run lint`. See `src/gone.ts` and `docs/`.\n',
    '.github/instructions/a.instructions.md': '---\napplyTo: "**/*.java"\n---\nx\n',
    '.github/instructions/b.instructions.md': '---\ndescription: x\n---\nx\n',
  });
  const r = run(dir);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /no "lint" script/);
  assert.match(r.stdout, /`src\/gone\.ts` does not exist/);
  assert.match(r.stdout, /`docs\/` does not exist/);
  assert.match(r.stdout, /a\.instructions\.md: applyTo ".*java" matches no file/);
  assert.match(r.stdout, /b\.instructions\.md: frontmatter has no applyTo/);
});

test('applyTo supports braces, comma lists and bare patterns; CRLF is fine', () => {
  const { matchingFiles } = require(SCRIPT);
  const files = ['src/a.ts', 'src/b.html', 'web/c.scss', 'README.md'];
  assert.deepEqual(matchingFiles('**/*.{ts,html}', files), ['src/a.ts', 'src/b.html']);
  assert.deepEqual(matchingFiles('*.scss, README.md', files), ['web/c.scss', 'README.md']);
  const dir = repo({ 'src/a.ts': '', '.github/instructions/t.instructions.md': '---\r\napplyTo: "src/**"\r\n---\r\nx\r\n', '.github/copilot-instructions.md': 'ok\r\n' });
  assert.equal(run(dir).status, 0);
});

test('warnings do not fail: duplicates across files, missing copilot-instructions.md', () => {
  const line = 'Never report done while the tests are failing in this repository.';
  const dir = repo({ 'CLAUDE.md': line + '\n', 'AGENTS.md': line + '\n' });
  const r = run(dir);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /identical line/);
  assert.match(r.stdout, /copilot-instructions\.md: missing/);
});

test('this repository passes its own check', () => {
  const r = spawnSync(process.execPath, [SCRIPT, path.join(__dirname, '..')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout);
});

test('the starterkit copy is identical and --claude skips the Copilot-only warning', () => {
  const read = (p) => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
  const copy = path.join(__dirname, '..', 'plugins', 'starterkit', 'scripts', 'check-instructions.js');
  assert.equal(read(copy), read(SCRIPT));
  const dir = repo({ 'CLAUDE.md': 'Code is in `src/gone.ts`.\n' });
  const r = spawnSync(process.execPath, [copy, dir, '--claude'], { encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.match(r.stdout, /src\/gone\.ts/);
  assert.doesNotMatch(r.stdout, /copilot-instructions/);
});
