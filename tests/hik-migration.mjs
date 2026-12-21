import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { prepareFoundationChallenge, resumeFoundationEnrollment, restoreFoundationSession, verifyFoundationSessionBinding } from '../src/lib/foundationBinding.ts';
import 'fake-indexeddb/auto';
import { createBackup, openHIK } from '../src/lib/hik.ts';
import { acceptMigrationPreview, prepareMigrationRequest, restoreMigrationPreview, validateTransfer, prepareTransferDraft, restoreTransferDraft, acceptDraftPreview } from '../src/lib/localMigration.ts';
import { foundationResponse, migrationProofBundle } from '../src/lib/foundationResponse.ts';
import { preparePersonalStorage, rawBlockCid, recoverPersonalStorage } from '../src/lib/personalStorage.ts';
import { addPersonal, readPersonal, addMigrationPreview, readMigration, restoreStoredMigration, addTransferDraft, readTransferDraft, restoreStoredDraft, addDraftMigrationPreview, addFoundationSession, readFoundationSession, restoreStoredFoundationSession } from '../src/lib/personalStore.ts';

const password = 'synthetic-migration-only';
const profile = {displayName: 'Synthetic transfer', email: 'test@example.invalid'};
const transfer = {profile, type: ['node', 'hpc'], wallets: {BTC: ['fixture-a', 'fixture-a', 'fixture-b'], HBT: 'fixture-hbt'}};
const backup = await createBackup(profile, password);
const hik = await openHIK(backup.hik, password);
const nonce = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('hex');
const request = await prepareMigrationRequest(backup, password, transfer, nonce);
const result = spawnSync('python3', ['tests/hik-migration-issuer.py', 'issue'], {
  input: JSON.stringify({request, test_seed: Buffer.from(hik.keys.foundation,'base64').toString('hex')}),
  encoding: 'utf8', timeout: 30000
});
assert.equal(result.status, 0, 'Pinned Foundation issuer test failed');
const {certificate, binding, trust} = JSON.parse(result.stdout);
const native = {certificate:certificate.payload,signature:certificate.signature};
assert.deepEqual(foundationResponse(native),certificate);
assert.deepEqual(migrationProofBundle({foundationResponse:native,binding}),{certificate,binding});
assert.throws(()=>migrationProofBundle({certificate,foundationResponse:native,binding}));
assert.throws(()=>foundationResponse({...native,issuer:'untrusted'}));
console.log('LF03_EXISTING_FOUNDATION_RESPONSE_ADAPTER=PASS');
assert.deepEqual(validateTransfer(transfer), transfer);
for (const x of [
  {...transfer, apikey: 'synthetic'}, {...transfer, type: ['node','node']},
  {...transfer, wallets: {HBT: 'a'.repeat(64)}}, {...transfer, wallets: {UNKNOWN: 'fixture'}},
  {...transfer, wallets: {BTC: []}}, [transfer]
]) assert.throws(() => validateTransfer(x));
assert.equal(JSON.stringify(request).includes(profile.email), false);
assert.equal(request.activation_authorized, false);
assert.equal(request.payout_change_authorized, false);
await addPersonal(backup, password);
const envelope = await addMigrationPreview(backup, password, transfer, certificate, binding, trust);
assert.deepEqual(await readMigration(), envelope);
assert.deepEqual(await restoreMigrationPreview(backup, password, envelope), {transfer, state:'local-preview-only'});
assert.deepEqual(await readPersonal(), backup);
assert.equal(JSON.stringify(envelope).includes(profile.email), false);
await assert.rejects(addMigrationPreview(backup, password, transfer, certificate, binding, trust));
assert.deepEqual(await readMigration(), envelope);
console.log('LF02_ENCRYPTED_TRANSFER_NO_OVERWRITE=PASS');
const invalid = [
  [transfer, certificate, binding, {...trust, foundationIssuer: '0'.repeat(64)}],
  [transfer, certificate, binding, {...trust, migrationIssuer: '0'.repeat(64)}],
  [transfer, {...certificate, payload:{...certificate.payload, activation_authorized:true}}, binding, trust],
  [transfer, certificate, {...binding, payload:{...binding.payload, worker_id:'0'.repeat(32)}}, trust],
  [transfer, certificate, {...binding, payload:{...binding.payload, payout_change_authorized:true}}, trust],
  [{...transfer,wallets:{...transfer.wallets, HBT:'changed'}}, certificate, binding, trust]
];
for (const args of invalid) await assert.rejects(acceptMigrationPreview(backup,password,...args));
await assert.rejects(acceptMigrationPreview(backup,password,transfer,certificate,binding,trust,binding.payload.expires));
await assert.rejects(restoreMigrationPreview(backup,'incorrect-password',envelope));
const another = await createBackup(profile,password);
await assert.rejects(restoreMigrationPreview(another,password,envelope));
const corrupt = {...envelope, ciphertext:(envelope.ciphertext[0]==='A'?'B':'A')+envelope.ciphertext.slice(1)};
await assert.rejects(restoreMigrationPreview(backup,password,corrupt));
assert.deepEqual(await readPersonal(), backup);
assert.deepEqual(await readMigration(), envelope);
// Simulate restoring encrypted backups on a different local browser.
await new Promise((ok,bad)=>{const req=indexedDB.deleteDatabase('hashburst_personal_vault');req.onsuccess=ok;req.onerror=req.onblocked=bad;});
await addPersonal(backup,password);
assert.equal(await readMigration(),undefined);
await restoreStoredMigration(backup,password,envelope);
assert.deepEqual(await readMigration(),envelope);
assert.deepEqual(await readPersonal(),backup);
await assert.rejects(restoreStoredMigration(backup,password,envelope));
console.log('LF02_ENCRYPTED_MIGRATION_ARCHIVE_RESTORE=PASS');
console.log('LF02_FOUNDATION_AND_WORKER_PREVIEW_PROOF=PASS');
console.log('LF02_TAMPER_EXPIRY_WRONG_IDENTITY_PAYOUT_REFUSAL=PASS');
console.log('LF02_CURRENT_REVOCATION_AND_PRODUCTION_AUTHORIZATION=NOT_TESTED');

// The storage archive is a ciphertext-only raw block. No network or pin.
assert.equal(await rawBlockCid(new Uint8Array()),'bafkreihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku');
const storage = await preparePersonalStorage(backup,envelope,password,65536);
assert.equal(storage.publishAuthorized,false);
assert.equal(storage.storagePolicyVerified,false);
assert.equal(storage.size,storage.bytes.length);
assert.equal(new TextDecoder().decode(storage.bytes).includes(profile.email),false);
assert.deepEqual(await recoverPersonalStorage(storage.bytes,storage.cid,password),{backup,migration:envelope,state:'local-preview-only'});
const tamper=new Uint8Array(storage.bytes);
tamper[10]^=1;
await assert.rejects(recoverPersonalStorage(tamper,storage.cid,password));
await assert.rejects(recoverPersonalStorage(storage.bytes,storage.cid,'incorrect-password'));
await assert.rejects(preparePersonalStorage(backup,envelope,password,1));
assert.deepEqual(await readPersonal(),backup);
assert.deepEqual(await readMigration(),envelope);
console.log('LF03_ENCRYPTED_RAW_CID_ARCHIVE_RECOVERY=PASS');
console.log('LF03_STORAGE_QUOTA_AND_PIN_AUTHORIZATION=NOT_TESTED');

// LF04: private draft is an independent pre-authority checkpoint; no unsigned acceptance.
await new Promise((ok,bad)=>{const req=indexedDB.deleteDatabase('hashburst_personal_vault');req.onsuccess=ok;req.onerror=bad;req.onblocked=bad;});
await addPersonal(backup,password);
const draft=await addTransferDraft(backup,password,transfer,nonce);
assert.deepEqual(draft.request,request);
assert.deepEqual(await readTransferDraft(),draft.envelope);
assert.equal(JSON.stringify(draft.envelope).includes(profile.email),false);
assert.deepEqual((await restoreTransferDraft(backup,password,draft.envelope)).request,request);
await assert.rejects(restoreTransferDraft(backup,'incorrect-password',draft.envelope));
await assert.rejects(restoreTransferDraft(another,password,draft.envelope));
const badDraft={...draft.envelope,ciphertext:(draft.envelope.ciphertext[0]==='A'?'B':'A')+draft.envelope.ciphertext.slice(1)};
await assert.rejects(restoreTransferDraft(backup,password,badDraft));
await assert.rejects(addTransferDraft(backup,password,transfer,nonce));
await assert.rejects(addMigrationPreview(backup,password,transfer,certificate,binding,trust));
assert.equal(await readMigration(),undefined);
const different=await prepareTransferDraft(backup,password,transfer,nonce==='1'.repeat(64)?'2'.repeat(64):'1'.repeat(64));
await assert.rejects(acceptDraftPreview(backup,password,different.envelope,certificate,binding,trust));
await assert.rejects(acceptDraftPreview(backup,password,draft.envelope,certificate,binding,{...trust,migrationIssuer:trust.foundationIssuer}));
await assert.rejects(acceptDraftPreview(backup,password,draft.envelope,certificate,binding,trust,binding.payload.expires));
assert.deepEqual(await readTransferDraft(),draft.envelope);
await new Promise((ok,bad)=>{const req=indexedDB.deleteDatabase('hashburst_personal_vault');req.onsuccess=ok;req.onerror=bad;req.onblocked=bad;});
await addPersonal(backup,password);
const restoredDraft=await restoreStoredDraft(backup,password,draft.envelope);
assert.deepEqual(restoredDraft.request,request);
// A valid offline preview cannot bypass the signed Foundation session gate.
await assert.rejects(addDraftMigrationPreview(backup,password,restoredDraft.envelope,certificate,binding,trust));
const state=mkdtempSync(join(tmpdir(),'hb-synthetic-authority-'));
const terms=new TextEncoder().encode('Synthetic terms for LF04B tests only');
const terms_sha256=Buffer.from(await crypto.subtle.digest('SHA-256',terms)).toString('hex');
function nativeCall(mode,input){
  const res=spawnSync('python3',['tests/hik-migration-issuer.py',mode,state],{input:JSON.stringify(input),encoding:'utf8',timeout:30000});
  assert.equal(res.status,0,'Native Foundation fixture failed');
  return JSON.parse(res.stdout);
}
try {
  const started=nativeCall('begin-native',{request,terms_sha256});
  const body=await prepareFoundationChallenge(backup,password,restoredDraft.envelope,started.trust,terms);
  assert.deepEqual(body,{public_key:request.subject,terms_sha256,language:'en'});
  await assert.rejects(addFoundationSession(backup,password,restoredDraft.envelope,started.challenge,started.trust,new Uint8Array([0])));
  await assert.rejects(addFoundationSession(backup,password,restoredDraft.envelope,{...started.challenge,nonce:'bad'},started.trust,terms));
  const signedSession=await addFoundationSession(backup,password,restoredDraft.envelope,started.challenge,started.trust,terms);
  assert.equal(JSON.stringify(signedSession.envelope).includes(profile.email),false);
  assert.equal(JSON.stringify(signedSession.envelope).includes(started.challenge.nonce),false);
  assert.deepEqual(await readFoundationSession(),signedSession.envelope);
  assert.deepEqual(await resumeFoundationEnrollment(backup,password,restoredDraft.envelope,signedSession.envelope),signedSession.enrollment);
  await assert.rejects(addFoundationSession(backup,password,restoredDraft.envelope,started.challenge,started.trust,terms));
  await assert.rejects(restoreFoundationSession(backup,password,different.envelope,signedSession.envelope));
  const fresh=nativeCall('finish-native',{enrollment:signedSession.enrollment});
  await assert.rejects(verifyFoundationSessionBinding(backup,password,restoredDraft.envelope,signedSession.envelope,
    {...fresh.certificate,payload:{...fresh.certificate.payload,nonce:'0'.repeat(64)}},fresh.trust));
  // Restore vault, draft and challenge session on a fresh browser; only exact proof is accepted.
  await new Promise((ok,bad)=>{const req=indexedDB.deleteDatabase('hashburst_personal_vault');req.onsuccess=ok;req.onerror=bad;req.onblocked=bad;});
  await addPersonal(backup,password);
  await restoreStoredDraft(backup,password,draft.envelope);
  await restoreStoredFoundationSession(backup,password,draft.envelope,signedSession.envelope);
  const signed=await addDraftMigrationPreview(backup,password,draft.envelope,fresh.certificate,fresh.binding,fresh.trust);
  assert.deepEqual(await readMigration(),signed);
  assert.deepEqual(await restoreMigrationPreview(backup,password,signed),{transfer,state:'local-preview-only'});
  await assert.rejects(addDraftMigrationPreview(backup,password,draft.envelope,fresh.certificate,fresh.binding,fresh.trust));
  assert.deepEqual(await readPersonal(),backup);
  console.log('LF04B_NATIVE_FOUNDATION_CHALLENGE_ENROLL_REPLAY=PASS');
  console.log('LF04B_ENCRYPTED_SESSION_RESTORE_TERMS_NONCE_BINDING=PASS');
}finally{rmSync(state,{recursive:true,force:true});}
console.log('LF04_ENCRYPTED_DRAFT_CHECKPOINT_AND_RECOVERY=PASS');
console.log('LF04_REQUEST_NONCE_AUTHORITY_AND_NO_OVERWRITE=PASS');
console.log('LF04_PRODUCTION_ISSUANCE_REVOCATION_AND_IPFS=NOT_TESTED');
