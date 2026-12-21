/** Real Chromium browser acceptance on the built app; mobile is emulation, not hardware. */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { resolve, extname, sep } from 'node:path';
import { chromium, devices } from 'playwright';
import { spawnSync } from 'node:child_process';
import { rawBlockCid } from '../src/lib/personalStorage.ts';
import { wrap } from '../tools/wrap-personal-transfer.mjs';
const root = resolve('dist');
const mime = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml', '.png':'image/png', '.ico':'image/x-icon' };
const server = createServer(async (req,res) => {
  try {
    const path = new URL(req.url,'http://127.0.0.1').pathname;
    if (!path.startsWith('/web3/')) throw new Error();
    const file = resolve(root, path.slice(6) || 'index.html');
    if (!file.startsWith(root+sep)) throw new Error();
    res.writeHead(200, {'Content-Type':mime[extname(file)] || 'application/octet-stream'});
    res.end(await readFile(file));
  } catch { if (!res.headersSent) res.writeHead(404); res.end(); }
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin = 'http://127.0.0.1:'+server.address().port;
const pass = 'synthetic-browser-only-passphrase';
const name = 'Synthetic browser fixture', email = 'browser@example.invalid';
let browser;
async function context(options = {}) {
  const ctx = await browser.newContext({ ...options, acceptDownloads:true, serviceWorkers:'block' });
  await ctx.route('**/*', route => {
    if (new URL(route.request().url()).origin === origin) return route.continue();
    return route.abort();
  });
  return ctx;
}
async function identity(page) {
  await page.goto(origin+'/web3/');
  await page.getByRole('button',{name:'Identity',exact:true}).click();
  await page.getByRole('heading',{name:'Personal identity'}).waitFor();
}
async function unlock(page, password) {
  await page.getByLabel('Keystore password (minimum 12 characters)').fill(password);
  await page.getByRole('button',{name:'Unlock',exact:true}).click();
}
async function persisted(page) {
  return page.evaluate(async () => {
    const db = await new Promise((ok,bad)=>{ const x=indexedDB.open('hashburst_personal_vault',1); x.onsuccess=()=>ok(x.result); x.onerror=()=>bad(); });
    try { return await new Promise((ok,bad)=>{
      const x=db.transaction('encrypted','readonly').objectStore('encrypted').get('personal');
      x.onsuccess=()=>ok(x.result); x.onerror=()=>bad();
    }); } finally { db.close(); }
  });
}
try {
  browser = await chromium.launch(process.env.HB_BROWSER_EXECUTABLE ? {executablePath:process.env.HB_BROWSER_EXECUTABLE} : process.env.HB_BROWSER_CHANNEL ? {channel:process.env.HB_BROWSER_CHANNEL} : {});
  const desktop = await context();
  const page = await desktop.newPage();
  page.setDefaultTimeout(120000);
  await identity(page);
  await page.getByRole('option',{name:'Create HashBurst Identity Keystore',exact:true}).waitFor({state:'attached'});
  assert.equal(await page.locator('option[value="hik"]').textContent(),'Use existing HashBurst Identity Keystore');
  await page.getByRole('button',{name:'IT',exact:true}).click();
  assert.equal(await page.locator('option[value="create"]').textContent(),'Crea HashBurst Identity Keystore');
  assert.equal(await page.locator('option[value="hik"]').textContent(),'Usa HashBurst Identity Keystore esistente');
  await page.getByRole('button',{name:'EN',exact:true}).click();
  await page.getByLabel('Display name (optional)').fill(name);
  await page.getByLabel('Email (optional)').fill(email);
  await page.getByLabel('Keystore password (minimum 12 characters)').fill(pass);
  await page.getByLabel('Repeat password').fill(pass);
  await page.getByRole('button',{name:'Save encrypted vault'}).click();
  await page.getByRole('status').filter({hasText:'Encrypted vault saved'}).waitFor();
  await page.getByRole('button',{name:'Export HashBurst Identity Keystore',exact:true}).waitFor();
  await page.getByRole('button',{name:'IT',exact:true}).click();
  await page.getByRole('button',{name:'Esporta HashBurst Identity Keystore',exact:true}).waitFor();
  await page.getByRole('button',{name:'EN',exact:true}).click();
  console.log('LF04C_IDENTITY_KEYSTORE_NAMING_IT_EN=PASS');
  const stored = await persisted(page);
  assert.deepEqual(Object.keys(stored).sort(),['hik','type','vault','version']);
  for (const x of [name,email,pass]) assert.equal(JSON.stringify(stored).includes(x),false);
  for (const env of [stored.hik,stored.vault]) assert.deepEqual(Object.keys(env).sort(),['ciphertext','format','nonce','salt']);
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button',{name:'Download personal backup'}).click();
  const download = await downloaded;
  const bytes = await readFile(await download.path());
  assert.deepEqual(JSON.parse(bytes.toString()),stored);
  await identity(page);
  await unlock(page,'incorrect-browser-password');
  await page.getByRole('status').filter({hasText:'Operation failed'}).waitFor();
  await unlock(page,pass);
  await page.getByText('Email: '+email,{exact:true}).waitFor();
  await page.getByRole('button',{name:'Lock',exact:true}).click();
  await page.getByText('Email: '+email,{exact:true}).waitFor({state:'hidden'});
  assert.deepEqual(await persisted(page),stored);
  console.log('LF02_REAL_CHROMIUM_DESKTOP_VAULT_RELOAD=PASS');
  await page.getByRole('link',{name:'Open guided migration'}).click();
  await page.getByText('Import your .hbtransfer file',{exact:true}).waitFor();
  await page.getByRole('button',{name:'IT',exact:true}).click();
  await page.getByRole('heading',{name:'Migrazione guidata dell’identità'}).waitFor();
  await page.getByText('Importa il tuo file .hbtransfer',{exact:true}).waitFor();
  await page.getByRole('button',{name:'EN',exact:true}).click();
  await page.getByRole('heading',{name:'Guided identity migration'}).waitFor();
  console.log('LF04C_GUIDED_IT_EN_LABELS=PASS');
  const transfer = {profile:{displayName:name,email}, type:['node'],wallets:{HBT:'synthetic-reference'}};
  const handoff=wrap(Buffer.from(JSON.stringify(transfer)));
  const transferFile={name:'transfer.hbtransfer',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(handoff.envelope))};
  await page.getByLabel('Reviewed personal record').setInputFiles(transferFile);
  await page.getByLabel('Private import code').fill('00'.repeat(32));
  await page.getByLabel('Migration password').fill(pass);
  await page.getByRole('checkbox',{name:/I verified the source/}).check();
  await page.getByRole('button',{name:'Proceed locally'}).click();
  await page.getByRole('status').filter({hasText:'Operation refused'}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Download encrypted draft'}).count(),0);
  await page.getByLabel('Reviewed personal record').setInputFiles(transferFile);
  await page.getByLabel('Private import code').fill(handoff.code);
  await page.getByLabel('Migration password').fill(pass);
  await page.getByRole('checkbox',{name:/I verified the source/}).check();
  const requestDownload = page.waitForEvent('download');
  await page.getByRole('button',{name:'Proceed locally'}).click();
  const request = JSON.parse(await readFile(await (await requestDownload).path(),'utf8'));
  assert.equal(request.domain,'hashburst-local-worker-binding-preview-v1');
  assert.equal(request.activation_authorized,false);
  assert.equal(request.payout_change_authorized,false);
  assert.match(request.worker_id,/^[a-f0-9]{32}$/);
  assert.match(request.transfer_sha256,/^[a-f0-9]{64}$/);
  assert.equal(JSON.stringify(request).includes(email),false);
  assert.equal(JSON.stringify(request).includes('synthetic-reference'),false);
  assert.deepEqual(await persisted(page),stored);
  console.log('LF02_REAL_CHROMIUM_PRIVATE_REQUEST=PASS');
  console.log('LF04_REAL_CHROMIUM_ENCRYPTED_HANDOFF=PASS');
  const draftDownload=page.waitForEvent('download');
  await page.getByRole('button',{name:'Download encrypted draft'}).click();
  const draftBytes=await readFile(await (await draftDownload).path());
  assert.equal(draftBytes.toString().includes(email),false);
  assert.equal(draftBytes.toString().includes('synthetic-reference'),false);
  await identity(page);
  await page.getByText('Encrypted transfer: awaiting recognized authorities. Keep a backup.').waitFor();
  await page.getByText('Your record is already imported.',{exact:true}).waitFor();
  assert.equal(await page.getByLabel('Reviewed personal record').count(),0);
  await page.getByLabel('Migration password').fill(pass);
  await page.getByRole('checkbox',{name:/I verified the source/}).check();
  const resumedDownload=page.waitForEvent('download');
  await page.getByRole('button',{name:'Proceed locally'}).click();
  assert.deepEqual(JSON.parse(await readFile(await (await resumedDownload).path(),'utf8')),request);
  console.log('LF04_REAL_CHROMIUM_ENCRYPTED_DRAFT_RESUME=PASS');

  // The native issuer receives only the browser's synthetic public subject and signed request.
  const fixtureState=await mkdtemp(join(tmpdir(),'hb-browser-authority-'));
  const termBytes=Buffer.from('Synthetic approved browser terms only');
  const terms_sha256=Buffer.from(await crypto.subtle.digest('SHA-256',termBytes)).toString('hex');
  const fixtureFile=(name,value)=>({name,mimeType:'application/json',buffer:Buffer.from(JSON.stringify(value))});
  const nativeCall=(mode,input)=>{
    const proc=spawnSync('python3',['tests/hik-migration-issuer.py',mode,fixtureState],{
      input:JSON.stringify(input),encoding:'utf8',timeout:30000});
    assert.equal(proc.status,0,'Synthetic native Foundation issue failed');
    return JSON.parse(proc.stdout);
  };
  let fresh;
  try {
    const started=nativeCall('begin-native',{request,terms_sha256});
    await page.getByRole('button',{name:'Continue with Foundation verification'}).click();
    await page.getByLabel('Migration action').selectOption('sign-challenge');
    await page.getByLabel('Authorized Foundation challenge').setInputFiles(fixtureFile('challenge.json',started.challenge));
    await page.getByLabel('Trust policy verified from an independent source').setInputFiles(fixtureFile('trust.json',started.trust));
    await page.getByLabel('Approved terms document (original bytes)').setInputFiles({name:'wrong.txt',mimeType:'text/plain',buffer:Buffer.from('different terms')});
    await page.getByRole('alert').filter({hasText:'Invalid policy or terms: operation blocked.'}).waitFor();
    assert.equal(await page.getByRole('button',{name:'Proceed locally'}).isEnabled(),false);
    await page.getByLabel('Approved terms document (original bytes)').setInputFiles({name:'terms.txt',mimeType:'text/plain',buffer:termBytes});
    await page.getByRole('checkbox',{name:/I compared the public keys/}).check();
    await page.getByRole('checkbox',{name:/I verified the authorities/}).check();
    await page.getByLabel('Migration password').fill(pass);
    await page.getByRole('checkbox',{name:/I verified the source/}).check();
    const enrolledDownload=page.waitForEvent('download');
    await page.getByRole('button',{name:'Proceed locally'}).click();
    const enrollment=JSON.parse(await readFile(await (await enrolledDownload).path(),'utf8'));
    fresh=nativeCall('finish-native',{enrollment});
    const sessionDownload=page.waitForEvent('download');
    await page.getByRole('button',{name:'Download encrypted Foundation session'}).click();
    const sessionBytes=await readFile(await (await sessionDownload).path());
    assert.equal(sessionBytes.toString().includes(email),false);
    assert.equal(sessionBytes.toString().includes(started.challenge.nonce),false);
    await identity(page);
    await page.getByRole('button',{name:'Download encrypted Foundation session'}).waitFor();
    console.log('LF04B_REAL_CHROMIUM_SIGNED_FOUNDATION_SESSION=PASS');
    console.log('LF04C_GUIDED_AUTHORITY_POLICY_REVIEW=PASS');
  } finally {await rm(fixtureState,{recursive:true,force:true});}
  const {certificate,binding,trust}=fresh;
  await page.getByLabel('Migration action').selectOption('accept');
  assert.equal(await page.getByLabel('Reviewed personal record').count(),0);
  await page.getByLabel('Certificate and binding proofs').setInputFiles(fixtureFile('proof.json',{foundationResponse:{certificate:certificate.payload,signature:certificate.signature},binding}));
  await page.getByLabel('Trust policy verified from an independent source').setInputFiles(fixtureFile('trust.json',trust));
  await page.getByRole('checkbox',{name:/I compared the public keys/}).check();
  await page.getByLabel('Migration password').fill(pass);
  await page.getByRole('checkbox',{name:/I verified the source/}).check();
  await page.getByRole('button',{name:'Proceed locally'}).click();
  const savedButton=page.getByRole('button',{name:'Download encrypted migration archive'});
  await savedButton.waitFor();
  const migrationDownload=page.waitForEvent('download');
  await savedButton.click();
  const migrationBytes=await readFile(await (await migrationDownload).path());
  assert.equal(migrationBytes.toString().includes(email),false);
  assert.deepEqual(await persisted(page),stored);
  console.log('LF03_REAL_CHROMIUM_SIGNED_MIGRATION_PREVIEW=PASS');
  await page.getByLabel('Storage backup password').fill(pass);
  const storageDownload=page.waitForEvent('download');
  await page.getByRole('button',{name:'Proceed offline'}).click();
  const storageBytes=await readFile(await (await storageDownload).path());
  const cid=await rawBlockCid(new Uint8Array(storageBytes));
  assert.equal(storageBytes.toString().includes(email),false);
  await page.getByText(cid,{exact:true}).waitFor();
  // Fresh browser context with no prior vault: recover ciphertext pair.
  const recovery=await context();
  const restore=await recovery.newPage();
  restore.setDefaultTimeout(120000);
  await identity(restore);
  await restore.getByLabel('Encrypted storage archive').setInputFiles({name:'fixture.hbstorage',mimeType:'application/octet-stream',buffer:storageBytes});
  await restore.getByLabel('Expected CID (kept privately)').fill(cid);
  await restore.getByLabel('Storage backup password').fill(pass);
  await restore.getByRole('button',{name:'Proceed offline'}).click();
  const vaultButton=restore.getByRole('button',{name:'Download recovered vault'});
  await vaultButton.waitFor();
  const recoveredVault=restore.waitForEvent('download');
  await vaultButton.click();
  assert.deepEqual(JSON.parse(await readFile(await (await recoveredVault).path(),'utf8')),stored);
  const recoveredMigration=restore.waitForEvent('download');
  await restore.getByRole('button',{name:'Download recovered migration'}).click();
  assert.deepEqual(JSON.parse(await readFile(await (await recoveredMigration).path(),'utf8')),JSON.parse(migrationBytes.toString()));
  await recovery.close();
  console.log('LF03_REAL_CHROMIUM_ENCRYPTED_STORAGE_RECOVERY=PASS');

  const mobile = await context(devices['Pixel 7']);
  const phone = await mobile.newPage();
  phone.setDefaultTimeout(120000);
  await identity(phone);
  await phone.getByLabel('Action').selectOption('backup');
  await phone.getByLabel('Encrypted file').setInputFiles({name:'fixture.hbvault',mimeType:'application/json',buffer:bytes});
  await phone.getByLabel('Keystore password (minimum 12 characters)').fill(pass);
  await phone.getByRole('button',{name:'Save encrypted vault'}).click();
  await phone.getByRole('status').filter({hasText:'Encrypted vault saved'}).waitFor();
  assert.deepEqual(await persisted(phone),stored);
  await unlock(phone,pass);
  await phone.getByText('Email: '+email,{exact:true}).waitFor();
  await phone.getByRole('button',{name:'Lock',exact:true}).click();
  console.log('LF02_REAL_CHROMIUM_MOBILE_EMULATION_RESTORE=PASS');
  console.log('LF02_PHYSICAL_MOBILE_DEVICE=NOT_TESTED');
  await mobile.close(); await desktop.close();
} finally {
  await browser?.close();
  await new Promise(r=>server.close(r));
}
