/** Offline preparation only. Neither an issuer nor an authorization decision. */
import { foundationPublic, openHIK, openVault, validateBackup, sealMigrationPreview, openMigrationPreview, sealTransferDraft, openTransferDraft, type Profile } from './hik.ts';

const encoder = new TextEncoder();
const coins = ['BTC', 'BCH', 'DOGE', 'LTC', 'XMR', 'DASH', 'ETC', 'RVN', 'HBT'] as const;
type Coin = typeof coins[number];
type Scope = 'hpc' | 'node';
export type PersonalTransfer = { profile: Profile; type: Scope[]; wallets: Partial<Record<Coin, string | string[]>> };
export type Trust = { foundationIssuer: string; migrationIssuer: string; language: 'it' | 'en'; termsSha256: string };
const DOMAIN = 'hashburst-local-worker-binding-preview-v1';
function obj(x: unknown, fields?: string[]): Record<string, unknown> {
  if (!x || typeof x !== 'object' || Array.isArray(x)) throw new Error('Invalid migration record');
  const r = x as Record<string, unknown>;
  if (fields && (Object.keys(r).length !== fields.length || fields.some(k => !Object.prototype.hasOwnProperty.call(r, k)))) throw new Error('Invalid migration fields');
  return r;
}
function hex(x: unknown, n: number): x is string { return typeof x === 'string' && x.length === n && /^[a-f0-9]+$/.test(x); }
function bytes(x: unknown, n: number): Uint8Array<ArrayBuffer> {
  if (!hex(x, n * 2)) throw new Error('Invalid proof encoding');
  return Uint8Array.from(x.match(/../g)!, v => parseInt(v, 16));
}
function hexOf(x: Uint8Array): string { return Array.from(x, v => v.toString(16).padStart(2, '0')).join(''); }
function walletRef(x: unknown): x is string {
  return typeof x === 'string' && /^[A-Za-z0-9._:-]{1,256}$/.test(x) &&
    !/^(?:0x)?[0-9a-f]{64}$/i.test(x) && !/^[5KL9c][1-9A-HJ-NP-Za-km-z]{50,51}$/.test(x) &&
    !/^(xprv|yprv|zprv|tprv|sprv)/i.test(x);
}
export function validateTransfer(value: unknown): PersonalTransfer {
  // A sanitized single-person transfer, NOT download_list.php or a database dump.
  // Never import a legacy API key, signature, password or private wallet key.
  const r = obj(value, ['profile', 'type', 'wallets']);
  const p = obj(r.profile, ['displayName', 'email']);
  if (typeof p.displayName !== 'string' || p.displayName.length > 200 ||
      typeof p.email !== 'string' || p.email.length > 320 ||
      /[\x00-\x1f\x7f]/.test(p.displayName + p.email)) throw new Error('Invalid profile');
  if (!Array.isArray(r.type) || r.type.length < 1 || r.type.length > 2 ||
      r.type.some(t => t !== 'node' && t !== 'hpc') || new Set(r.type).size !== r.type.length) throw new Error('Invalid license scope');
  const wallets = obj(r.wallets);
  if (!Object.keys(wallets).length || Object.keys(wallets).some(k => !coins.includes(k as Coin))) throw new Error('Unsupported wallet reference');
  const safe: PersonalTransfer['wallets'] = {};
  for (const coin of coins) {
    if (!Object.prototype.hasOwnProperty.call(wallets, coin)) continue;
    const value = wallets[coin];
    if (Array.isArray(value)) {
      if (value.length < 1 || value.length > 64 || !value.every(walletRef)) throw new Error('Unsupported wallet reference');
      safe[coin] = [...value];
    } else {
      if (!walletRef(value)) throw new Error('Unsupported wallet reference');
      safe[coin] = value;
    }
  }
  return { profile: { displayName: p.displayName, email: p.email }, type: [...r.type], wallets: safe };
}
async function digest(value: string) { return hexOf(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value)))); }
function asciiCanonical(value: Record<string, unknown>) {
  // Proof fields are ASCII and scalar; matches Python Foundation message().
  return encoder.encode(JSON.stringify(Object.fromEntries(Object.keys(value).sort().map(k => [k, value[k]]))));
}
async function verify(payload: Record<string, unknown>, signature: unknown, pinned: string) {
  const key = await crypto.subtle.importKey('raw', bytes(pinned, 32), 'Ed25519', false, ['verify']);
  if (!await crypto.subtle.verify('Ed25519', key, bytes(signature, 64), asciiCanonical(payload))) throw new Error('Invalid issuer proof');
}
async function localContext(backup: unknown, password: string) {
  const b = validateBackup(backup);
  const hik = await openHIK(b.hik, password);
  const vault = await openVault(b.vault, hik, password);
  return {
    subject: await foundationPublic(hik), worker_id: hik.worker_id.toLowerCase(),
    // Commit only to a newly generated high-entropy local candidate.
    candidate_sha256: await digest('hashburst-local-apikey-candidate-v1:' + vault.apiKeyCandidate),
    vault_binding: vault.binding,
  };
}
async function transferCommitment(transfer: PersonalTransfer, salt: string) {
  // Random transaction nonce prevents reusable public hashes of personal records.
  // The request and its digest remain private; do not publish them.
  return digest('hashburst-local-personal-transfer-v1:' + salt + ':' + JSON.stringify(transfer));
}
async function requestFor(c: Awaited<ReturnType<typeof localContext>>, transfer: PersonalTransfer, nonce: string) {
  if (!hex(nonce, 64)) throw new Error('Invalid migration nonce');
  return {
    domain: DOMAIN, subject: c.subject, worker_id: c.worker_id, candidate_sha256: c.candidate_sha256,
    transfer_sha256: await transferCommitment(transfer, nonce), nonce,
    activation_authorized: false as const, payout_change_authorized: false as const,
  };
}
export async function prepareMigrationRequest(backup: unknown, password: string, value: unknown, nonce: string) {
  return requestFor(await localContext(backup, password), validateTransfer(value), nonce);
}
/** Keep the reviewed individual transfer encrypted while awaiting the independently recognized issuers. */
export async function prepareTransferDraft(backup: unknown, password: string, value: unknown, nonce: string) {
  const c = await localContext(backup, password);
  const transfer = validateTransfer(value);
  const request = await requestFor(c, transfer, nonce);
  const envelope = await sealTransferDraft({ transfer, nonce, subject: c.subject,
    vault_binding: c.vault_binding, worker_id: c.worker_id, candidate_sha256: c.candidate_sha256,
    state: 'awaiting-authority' }, password);
  return { envelope, request };
}
export async function restoreTransferDraft(backup: unknown, password: string, envelope: unknown) {
  const c = await localContext(backup, password);
  const r = obj(await openTransferDraft(envelope, password), ['transfer','nonce','subject',
    'vault_binding','worker_id','candidate_sha256','state']);
  if (r.state !== 'awaiting-authority' || r.subject !== c.subject || r.vault_binding !== c.vault_binding ||
      r.worker_id !== c.worker_id || r.candidate_sha256 !== c.candidate_sha256 || !hex(r.nonce,64))
    throw new Error('Draft identity mismatch');
  const transfer = validateTransfer(r.transfer);
  return { transfer, request: await requestFor(c,transfer,r.nonce), state:'awaiting-authority' as const };
}
export async function acceptDraftPreview(backup: unknown, password: string, draft: unknown,
    certificate: unknown, binding: unknown, trust: Trust, now = Math.floor(Date.now()/1000)) {
  const recovered=await restoreTransferDraft(backup,password,draft);
  // A signer response for another request (even same subject and transfer) cannot complete this draft.
  const p=obj(obj(binding,['payload','signature']).payload);
  for (const [k,v] of Object.entries(recovered.request)) {
    if (p[k] !== v) throw new Error('Draft request mismatch');
  }
  return acceptMigrationPreview(backup,password,recovered.transfer,certificate,binding,trust,now);
}
export function validateTrust(value: unknown): Trust {
  const trust=obj(value,['foundationIssuer','migrationIssuer','language','termsSha256']);
  if (!hex(trust.foundationIssuer,64) || !hex(trust.migrationIssuer,64) ||
      trust.foundationIssuer===trust.migrationIssuer || !hex(trust.termsSha256,64) ||
      (trust.language!=='it' && trust.language!=='en')) throw new Error('Independent trust configuration required');
  return {foundationIssuer:trust.foundationIssuer,migrationIssuer:trust.migrationIssuer,
    language:trust.language,termsSha256:trust.termsSha256};
}
export async function acceptMigrationPreview(backup: unknown, password: string, transferValue: unknown,
    certificateValue: unknown, bindingValue: unknown, trust: Trust, now = Math.floor(Date.now() / 1000)) {
  const transfer = validateTransfer(transferValue);
  trust=validateTrust(trust);
  if (!Number.isSafeInteger(now) || now < 0) throw new Error('Invalid clock');
  const c = await localContext(backup, password);
  const cert = obj(certificateValue, ['payload', 'signature']);
  const a = obj(cert.payload, ['domain', 'serial', 'subject', 'terms_sha256', 'language', 'nonce', 'issued', 'activation_authorized']);
  if (a.domain !== 'hashburst-foundation-acceptance-v1' || a.subject !== c.subject || a.terms_sha256 !== trust.termsSha256 ||
      a.language !== trust.language || !hex(a.serial, 64) || !hex(a.nonce, 64) ||
      typeof a.issued !== 'number' || !Number.isSafeInteger(a.issued) || a.issued < 0 || a.issued > now ||
      a.activation_authorized !== false) throw new Error('Foundation proof mismatch');
  await verify(a, cert.signature, trust.foundationIssuer);
  const bound = obj(bindingValue, ['payload', 'signature']);
  const p = obj(bound.payload, ['domain', 'subject', 'worker_id', 'candidate_sha256', 'transfer_sha256', 'nonce',
    'foundation_serial', 'issued', 'expires', 'activation_authorized', 'payout_change_authorized']);
  if (p.domain !== DOMAIN || p.subject !== c.subject || p.worker_id !== c.worker_id ||
      p.candidate_sha256 !== c.candidate_sha256 || !hex(p.nonce, 64) ||
      p.transfer_sha256 !== await transferCommitment(transfer, p.nonce) || p.foundation_serial !== a.serial ||
      typeof p.issued !== 'number' || typeof p.expires !== 'number' || !Number.isSafeInteger(p.issued) ||
      !Number.isSafeInteger(p.expires) || p.issued < a.issued || p.issued > now || p.expires <= now ||
      p.expires - p.issued > 900 || p.activation_authorized !== false || p.payout_change_authorized !== false) {
    throw new Error('Migration preview proof mismatch');
  }
  await verify(p, bound.signature, trust.migrationIssuer);
  return sealMigrationPreview({ transfer, certificate: cert, binding: bound, subject: c.subject,
    vault_binding: c.vault_binding, worker_id: c.worker_id, candidate_sha256: c.candidate_sha256,
    state: 'local-preview-only' }, password);
}
export async function restoreMigrationPreview(backup: unknown, password: string, envelope: unknown) {
  // Archive recovery may outlive proof expiry. This authenticates ciphertext and
  // its local identity only; it NEVER certifies present issuer/revocation status.
  const c = await localContext(backup, password);
  const r = obj(await openMigrationPreview(envelope, password), ['transfer', 'certificate', 'binding', 'subject',
    'vault_binding', 'worker_id', 'candidate_sha256', 'state']);
  if (r.state !== 'local-preview-only' || r.subject !== c.subject || r.vault_binding !== c.vault_binding ||
      r.worker_id !== c.worker_id || r.candidate_sha256 !== c.candidate_sha256) throw new Error('Migration identity mismatch');
  return { transfer: validateTransfer(r.transfer), state: 'local-preview-only' as const };
}
