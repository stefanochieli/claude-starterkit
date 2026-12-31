#!/usr/bin/env node
// Prepara il rilascio del plugin starterkit: nuova voce "## X.Y.Z" in CHANGELOG.md e stessa versione in
// plugins/starterkit/.claude-plugin/plugin.json. NON fa commit. La versione di starterkit-copilot resta a mano.
// Uso: node .github/scripts/bump-version.mjs [patch|minor|major] [--notes "testo"] [--root <dir>]
// Note: --notes, altrimenti i subject dei commit dall'ultimo tag v*.
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

function fail(msg) { console.error(`bump-version: ${msg}`); process.exit(1); }

let root = process.cwd();
let notes = null;
let kind = 'patch';
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--notes') { notes = args[++i]; if (!notes) fail('--notes richiede un testo'); }
  else if (args[i] === '--root') root = resolve(args[++i]);
  else if (['patch', 'minor', 'major'].includes(args[i])) kind = args[i];
  else fail(`argomento non riconosciuto: ${args[i]}`);
}

const git = (...a) => spawnSync('git', a, { cwd: root, encoding: 'utf8' });
const manifest = join(root, 'plugins/starterkit/.claude-plugin/plugin.json');
const json = readFileSync(manifest, 'utf8');
const current = JSON.parse(json).version;
const tags = (git('tag', '-l', 'v*', '--sort=-version:refname').stdout || '').split('\n').filter(Boolean);
// Versione gia' preparata ma mai rilasciata (es. PR non creata): un secondo bump salterebbe un numero.
if (tags.length && !tags.includes(`v${current}`)) {
  console.log(`bump-version: v${current} e' gia' pronta e senza tag, nessuna modifica. Per cambiare le note modifica CHANGELOG.md.`);
  process.exit(0);
}
const [maj, min, pat] = current.split('.').map(Number);
const next = kind === 'major' ? `${maj + 1}.0.0` : kind === 'minor' ? `${maj}.${min + 1}.0` : `${maj}.${min}.${pat + 1}`;

if (notes === null) {
  const last = tags[0];
  const log = git('log', ...(last ? [`${last}..HEAD`] : ['-n', '30']), '--no-merges', '--pretty=%s');
  if (log.status !== 0) fail('git log fallito');
  notes = log.stdout.split('\n').filter((s) => s && !/^chore: release v\d/.test(s)).map((s) => `- ${s}`).join('\n');
  if (!notes) fail('nessun commit dall\'ultimo tag: usa --notes "testo"');
}

// Un titolo "# " o "## " nelle note sembrerebbe un'altra versione e troncherebbe la release.
notes = notes.replace(/^#{1,2}(?=\s)/gm, '###');

const clPath = join(root, 'CHANGELOG.md');
const changelog = readFileSync(clPath, 'utf8');
if (!/^## /m.test(changelog)) fail('CHANGELOG.md senza voci "## X.Y.Z"');
writeFileSync(clPath, changelog.replace(/^## /m, () => `## ${next}\n\n${notes.trim()}\n\n## `));
writeFileSync(manifest, json.replace(/("version"\s*:\s*")[^"]*(")/, `$1${next}$2`));
console.log(`bump-version: nuova versione ${next}. Nessun commit eseguito.`);
