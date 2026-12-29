/** @module release — verify the built archive against the tag checkout before signing. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, createPrivateKey, sign } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const output = process.argv[2] ?? 'dist';
const manifest = JSON.parse(readFileSync('mentalok.json'));
const pkg = JSON.parse(readFileSync('package.json'));
const tag = `v${manifest.version}`;
const descriptions = {
  code: 'Edit source files, inspect changes and format JSON.',
  markdown: 'Edit Markdown documents with a live preview.',
  pdf: 'View PDF documents and navigate their pages.',
  image: 'View, resize and edit images.',
  media: 'Play audio and video with subtitles and markers.',
  archive: 'Browse and extract archive contents.',
};
const app = manifest.id.match(/^mentalok\.work([a-z]+)$/)?.[1];
const repository = `jefflee1990710/mentalok-work-app-${app}`;
if (!Object.hasOwn(descriptions, app) || process.env.GITHUB_REPOSITORY !== repository ||
    process.env.GITHUB_REF_NAME !== tag || pkg.version !== manifest.version ||
    pkg.name !== `mentalok-work${app}` || manifest.runtime.type !== 'web' ||
    !manifest.permissions.every(p => ['files', 'system', 'workflow', 'agent.tools', 'agent.draft', 'agent.message', 'agent.request'].includes(p)) ||
    !['icon.png', 'dist/icon.png'].includes(manifest.icon)) throw Error('Invalid Web release');

const name = 'app.mentalokapp';
const archive = join('dist', name);
const bytes = readFileSync(archive);
assert.ok(bytes.length && bytes.length <= 32 * 1024 ** 2);
// Never run package code or pass the signing key to the archive reader.
const unpack = (...args) => execFileSync('/usr/bin/unzip', args, { env: {} });
const entries = unpack('-Z1', archive).toString().trim().split('\n');
assert.equal(new Set(entries).size, entries.length);
assert.ok(entries.includes(manifest.runtime.entry));
assert.ok(entries.some(path => /^dist\/.*(license|notice).*\.txt$/i.test(path)));
assert.deepEqual(JSON.parse(unpack('-p', archive, 'mentalok.json')), manifest);
const icon = unpack('-p', archive, manifest.icon);
assert.ok(icon.length && icon.length <= 98304);
assert.deepEqual(icon, readFileSync(manifest.icon === 'icon.png' ? 'icon.png' : 'public/icon.png'));
const digest = createHash('sha256').update(bytes).digest('hex');
const payload = JSON.stringify({ schema: 1, repository, publisher: 'Mentalok', tag, manifest,
  description: descriptions[app], iconData: `data:image/png;base64,${icon.toString('base64')}`,
  minCore: '1.0.42', minSdk: '0.10.0', os: 'any', cpu: 'any', asset: { name, digest, size: bytes.length }, runtimes: [] });
const key = createPrivateKey(process.env.WORKAPP_SIGNING_KEY);
assert.equal(key.asymmetricKeyType, 'ed25519');
const signature = sign(null, Buffer.from(payload), key).toString('base64');
writeFileSync(join(output, 'workapp-v1.json'), JSON.stringify({ payload, signature }));
writeFileSync(join(output, 'SHA256SUMS'), `${digest}  ${name}\n`);
