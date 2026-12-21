import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import 'fake-indexeddb/auto';
import {
  createBackup, createVault, foundationPublic, generateHIK, openHIK, openVault,
  parseBackup, parseHIK, sealHIK, signEnrollmentChallenge, unlockBackup, validateHIK, validateBackup
} from '../src/lib/hik.ts';
import { addPersonal, readPersonal } from '../src/lib/personalStore.ts';

const P = 'synthetic-only-passphrase-é';
function python(mode, input) {
  const result = spawnSync('python3', ['tests/hik-python-interop.py', mode], {
    input: input === undefined ? undefined : JSON.stringify(input), encoding: 'utf8', timeout: 30000
  });
  assert.equal(result.status, 0, 'Python HIK interoperability failed');
  return result.stdout.trim();
}
const f = JSON.parse(python('generate'));
const hik = await openHIK(f.box, P);
assert.deepEqual(hik, f.material);
assert.equal(await foundationPublic(hik), f.challenge.public_key);
const signature = await signEnrollmentChallenge(hik, f.challenge, 'a'.repeat(64), 'it');
assert.equal(python('verify', { box: await sealHIK(hik, P), material: hik, challenge: f.challenge, signature }),
  'PYTHON_HIK_AND_ENROLLMENT_REPLAY=PASS');
console.log('HIK_PYTHON_TYPESCRIPT_BIDIRECTIONAL=PASS');
console.log('FOUNDATION_PROOF_AND_ISSUER_REPLAY_REJECTION=PASS');
await assert.rejects(signEnrollmentChallenge(hik, {...f.challenge, expires: 0}, 'a'.repeat(64), 'it'));
await assert.rejects(signEnrollmentChallenge(hik, f.challenge, 'b'.repeat(64), 'it'));
await assert.rejects(signEnrollmentChallenge(generateHIK(), f.challenge, 'a'.repeat(64), 'it'));
await assert.rejects(signEnrollmentChallenge(hik, {...f.challenge, extra: true}, 'a'.repeat(64), 'it'));
const profile = { displayName: 'Synthetic fixture', email: 'fixture@example.invalid' };
const backup = await createBackup(profile, P, f.box);
assert.deepEqual(backup.hik, f.box);
assert.deepEqual(await unlockBackup(parseBackup(JSON.stringify(backup)), P), profile);
assert.deepEqual(parseHIK(JSON.stringify(f.box)), f.box);
assert.equal((await openVault(backup.vault, hik, P)).apiKeyCandidate.length, 40);
assert.equal((await openVault(backup.vault, hik, P)).state, 'local-unissued');
await assert.rejects(openHIK(f.box, 'incorrect-password'));
const corrupt = {...f.box, ciphertext: (f.box.ciphertext[0] === 'A' ? 'B' : 'A') + f.box.ciphertext.slice(1)};
await assert.rejects(openHIK(corrupt, P));
assert.throws(() => parseHIK(JSON.stringify({...f.box, format: 'future-unknown'})));
assert.throws(() => parseBackup('x'.repeat(200001)));
assert.throws(() => validateHIK({...hik, keys: {...hik.keys, tep: hik.keys.foundation}}));
assert.throws(() => validateHIK({...hik, keys: {...hik.keys, hvm: btoa('\0'.repeat(32))}}));
assert.throws(() => validateHIK({...hik, keys: {...hik.keys, founder: hik.keys.foundation}}));
const other = generateHIK();
await assert.rejects(openVault(backup.vault, other, P));
await assert.rejects(openVault(backup.hik, hik, P));
const anotherVault = await createVault(other, profile, P);
await assert.rejects(unlockBackup({...backup, vault: anotherVault}, P));
assert.throws(() => validateBackup({...backup, plaintext: profile}));
console.log('HIK_TAMPER_WRONG_PASSWORD_SCOPE_BINDING=PASS');

assert.equal(await readPersonal(), undefined);
await assert.rejects(addPersonal({...backup, vault: anotherVault}, P));
assert.equal(await readPersonal(), undefined);
await addPersonal(backup, P);
assert.deepEqual(await readPersonal(), backup);
await assert.rejects(addPersonal(backup, P));
assert.deepEqual(await readPersonal(), backup);
const persisted = JSON.stringify(await readPersonal());
for (const value of [profile.displayName, profile.email, hik.keys.foundation, hik.worker_auth]) {
  assert.equal(persisted.includes(value), false);
}
assert.deepEqual(await unlockBackup(await readPersonal(), P), profile);
console.log('PERSONAL_VAULT_ENCRYPTED_INSERT_RESTORE_NO_OVERWRITE=PASS');
console.log('R3_LF01_LOCAL_PREVIEW_TESTS=PASS');
