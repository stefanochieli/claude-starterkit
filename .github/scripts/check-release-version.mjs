#!/usr/bin/env node
// Gate per la PR di release: la versione di plugin.json deve essere in testa a CHANGELOG.md,
// senza tag vX.Y.Z e maggiore dell'ultimo tag v*. Serve fetch-depth: 0.
// Uso: node .github/scripts/check-release-version.mjs [--root <dir>]
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

function fail(msg) { console.error(`check-release-version: ${msg}`); process.exit(1); }

const i = process.argv.indexOf('--root');
const root = i > -1 ? resolve(process.argv[i + 1]) : process.cwd();
const version = JSON.parse(readFileSync(join(root, 'plugins/starterkit/.claude-plugin/plugin.json'), 'utf8')).version;
const top = readFileSync(join(root, 'CHANGELOG.md'), 'utf8').match(/^## (\d+\.\d+\.\d+)\r?$/m);
if (!top || top[1] !== version) fail(`la voce in testa al CHANGELOG (${top?.[1]}) non e' la versione di plugin.json (${version}).`);

const r = spawnSync('git', ['tag', '-l', 'v*', '--sort=-version:refname'], { cwd: root, encoding: 'utf8' });
if (r.status !== 0) fail('git tag fallito');
const tags = r.stdout.split('\n').filter((t) => /^v\d+\.\d+\.\d+$/.test(t));
if (tags.includes(`v${version}`)) fail(`il tag v${version} esiste gia': lancia prepare-release.`);
const cmp = (a, b) => a.split('.').map(Number).reduce((d, n, k) => d || n - Number(b.split('.')[k]), 0);
if (tags[0] && cmp(version, tags[0].slice(1)) <= 0) fail(`v${version} non e' maggiore di ${tags[0]}.`);
console.log(`check-release-version: OK (v${version}).`);
