/** @module check-release — test the actual archive without a production secret. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, generateKeyPairSync, verify } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';

const manifest = JSON.parse(readFileSync('mentalok.json'));
const repository = `jefflee1990710/mentalok-work-app-${manifest.id.slice('mentalok.work'.length)}`;
const tag = `v${manifest.version}`;
const { privateKey, publicKey } = generateKeyPairSync('ed25519');
const output = mkdtempSync('dist/check-');
try {
  const run = ref => execFileSync(process.execPath, ['scripts/release.mjs', output], {
    stdio: 'pipe', env: { PATH: process.env.PATH, GITHUB_REF_NAME: ref, GITHUB_REPOSITORY: repository,
      WORKAPP_SIGNING_KEY: privateKey.export({ type: 'pkcs8', format: 'pem' }) },
  });
  assert.throws(() => run(`${tag}-wrong`), /Invalid Web release/);
  run(tag);
  const { payload, signature } = JSON.parse(readFileSync(`${output}/workapp-v1.json`));
  assert.ok(verify(null, Buffer.from(payload), publicKey, Buffer.from(signature, 'base64')));
  const metadata = JSON.parse(payload);
  assert.deepEqual(metadata.manifest, manifest);
  assert.equal(metadata.tag, tag);
  assert.equal(metadata.repository, repository);
  assert.equal(metadata.iconData, `data:image/png;base64,${readFileSync(manifest.icon).toString('base64')}`);
  const name = 'app.mentalokapp';
  const bytes = readFileSync(`dist/${name}`);
  const digest = createHash('sha256').update(bytes).digest('hex');
  assert.deepEqual(metadata.asset, { name, digest, size: bytes.length });
  assert.equal(readFileSync(`${output}/SHA256SUMS`, 'utf8'), `${digest}  ${name}\n`);
  console.log(`Verified ${repository} ${tag}`);
} finally {
  rmSync(output, { recursive: true });
}
