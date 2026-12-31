import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, statSync, writeFileSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { wrap, unwrapAge, writePrivate } from '../tools/wrap-personal-transfer.mjs';
import { openPersonalTransfer } from '../src/lib/transferHandoff.ts';
const transfer={profile:{displayName:'Synthetic fixture',email:'fixture@example.invalid'},type:['node'],wallets:{HBT:'test-ref',BTC:['test-a','test-b']}};
const raw=Buffer.from(JSON.stringify(transfer));
const {envelope,code}=wrap(raw);
assert.deepEqual(await openPersonalTransfer(envelope,code),transfer);
assert.equal(JSON.stringify(envelope).includes(transfer.profile.email),false);
assert.equal(JSON.stringify(envelope).includes(code),false);
assert.notEqual(wrap(raw).code,code);
await assert.rejects(openPersonalTransfer(envelope,'00'.repeat(32)));
await assert.rejects(openPersonalTransfer(envelope,'bad'));
await assert.rejects(openPersonalTransfer({...envelope,format:'other'},code));
await assert.rejects(openPersonalTransfer({...envelope,privateKey:'unwanted'},code));
const tampered=Buffer.from(envelope.ciphertext,'base64');tampered[0]^=1;
await assert.rejects(openPersonalTransfer({...envelope,ciphertext:tampered.toString('base64')},code));
assert.throws(()=>wrap(Buffer.from(JSON.stringify({...transfer,apikey:'legacy-credential'}))));
assert.throws(()=>wrap(Buffer.from(JSON.stringify({...transfer,wallets:{HBT:'a'.repeat(64)}}))));
assert.throws(()=>wrap(Buffer.alloc(65521)));
const dir=mkdtempSync(join(tmpdir(),'hb-handoff-'));
try {
  const path=join(dir,'record.hbtransfer');writePrivate(path,envelope);
  assert.equal(statSync(path).mode&0o777,0o600);
  assert.throws(()=>writePrivate(path,wrap(raw).envelope));
  assert.deepEqual(JSON.parse(readFileSync(path,'utf8')),envelope);
  const ageAvailable=spawnSync('age',['--version']).status===0;
  if(ageAvailable){
    const identity=join(dir,'identity'),source=join(dir,'source.age');
    const k=spawnSync('age-keygen',['-o',identity]);assert.equal(k.status,0);
    const pub=spawnSync('age-keygen',['-y',identity],{encoding:'utf8'});assert.equal(pub.status,0);
    const enc=spawnSync('age',['--encrypt','--recipient',pub.stdout.trim()],{input:raw});assert.equal(enc.status,0);writeFileSync(source,enc.stdout,{mode:0o600});
    const decrypted=unwrapAge(source,identity);assert.deepEqual(decrypted,raw);
    const fromAge=wrap(decrypted);decrypted.fill(0);
    assert.deepEqual(await openPersonalTransfer(fromAge.envelope,fromAge.code),transfer);
    chmodSync(source,0o644);assert.throws(()=>unwrapAge(source,identity));chmodSync(source,0o600);
    const wrong=join(dir,'wrong');assert.equal(spawnSync('age-keygen',['-o',wrong]).status,0);assert.throws(()=>unwrapAge(source,wrong));
    console.log('LF04_REAL_AGE_TO_ENCRYPTED_HANDOFF=PASS');
  } else {
    if(process.env.HB_REQUIRE_AGE==='1')throw new Error('Real age required');
    console.log('LF04_REAL_AGE_TO_ENCRYPTED_HANDOFF=NOT_TESTED');
  }
}finally{rmSync(dir,{recursive:true,force:true});}
console.log('LF04_ENCRYPTED_HANDOFF_CRYPTO_AND_NEGATIVE=PASS');
