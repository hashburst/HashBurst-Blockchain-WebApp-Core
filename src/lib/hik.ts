/** Local HIK preview interoperability; no issuance, runtime activation or network I/O. */
import { argon2idAsync } from '@noble/hashes/argon2';
import * as secp from '@noble/secp256k1';

export const HIK_FORMAT = 'hik-protocol-material-preview-v2';
export const VAULT_FORMAT = 'hashburst-personal-vault-v1';
const ROLES = ['foundation', 'tep', 'ipfs', 'ipns', 'connect', 'hvm'] as const;
type Role = typeof ROLES[number];
export type HIK = { keys: Record<Role, string> & { tep_transport?: string }; worker_id: string; worker_auth: string };
export type Envelope = { format: string; salt: string; nonce: string; ciphertext: string };
export type Profile = { displayName: string; email: string };
export type Vault = { profile: Profile; binding: string; apiKeyCandidate: string; state: 'local-unissued' };
export type PersonalBackup = { version: 1; type: 'hashburst-personal-backup'; hik: Envelope; vault: Envelope };
const utf8 = new TextEncoder();
const decode = new TextDecoder('utf-8', { fatal: true });
const MAX_CIPHER = 65536;
const MAX_FILE = 200000;

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('Invalid object');
  return value as Record<string, unknown>;
}
function exact(value: unknown, fields: string[]) {
  const x = record(value);
  if (Object.keys(x).length !== fields.length || fields.some(k => !Object.prototype.hasOwnProperty.call(x, k))) throw new Error('Unexpected fields');
  return x;
}
function b64(bytes: Uint8Array): string {
  let s = '';
  for (const byte of bytes) s += String.fromCharCode(byte);
  return btoa(s);
}
function unb64(value: unknown, min: number, max = min): Uint8Array<ArrayBuffer> {
  if (typeof value !== 'string' || value.length > Math.ceil(max / 3) * 4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(value)) throw new Error('Invalid encoding');
  const bytes = Uint8Array.from(atob(value), c => c.charCodeAt(0));
  if (bytes.length < min || bytes.length > max || b64(bytes) !== value) throw new Error('Invalid encoding');
  return bytes;
}
function hex(bytes: Uint8Array): string { return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join(''); }
function random(n: number) { return crypto.getRandomValues(new Uint8Array(n)); }
function passwordOK(password: string) {
  // Python counts Unicode code points, not UTF-16 code units.
  if (typeof password !== 'string' || Array.from(password).length < 12 || utf8.encode(password).length > 1024) throw new Error('Invalid password length');
}
export function validateHIK(value: unknown): HIK {
  const x = exact(value, ['keys', 'worker_id', 'worker_auth']);
  const keys = record(x.keys);
  exact(keys, [...ROLES, ...(Object.prototype.hasOwnProperty.call(keys, 'tep_transport') ? ['tep_transport'] : [])]);
  const seen = new Set<string>();
  for (const v of Object.values(keys)) {
    const bytes = unb64(v, 32);
    if (seen.has(v as string)) { bytes.fill(0); throw new Error('Reused key'); }
    seen.add(v as string);
    bytes.fill(0);
  }
  const hvm = unb64(keys.hvm, 32);
  try { if (!secp.utils.isValidPrivateKey(hvm)) throw new Error('Invalid HVM key'); }
  finally { hvm.fill(0); }
  if (typeof x.worker_id !== 'string' || !/^[a-fA-F0-9]{32}$/.test(x.worker_id) ||
      typeof x.worker_auth !== 'string' || !/^[a-fA-F0-9]{64}$/.test(x.worker_auth)) throw new Error('Invalid worker material');
  return x as unknown as HIK;
}
export function generateHIK(): HIK {
  const keys = {} as HIK['keys'];
  for (const role of ROLES) {
    const seed = role === 'hvm' ? secp.utils.randomPrivateKey() : random(32);
    keys[role] = b64(seed);
    seed.fill(0);
  }
  // Existing HIK v2 permits this additional independent X25519 seed.
  const transport = random(32);
  keys.tep_transport = b64(transport);
  transport.fill(0);
  return validateHIK({ keys, worker_id: hex(random(16)), worker_auth: hex(random(32)) });
}
export function validateEnvelope(value: unknown, format: string): Envelope {
  const x = exact(value, ['format', 'salt', 'nonce', 'ciphertext']);
  if (x.format !== format) throw new Error('Unsupported envelope');
  unb64(x.salt, 16); unb64(x.nonce, 12); unb64(x.ciphertext, 16, MAX_CIPHER);
  return { format, salt: x.salt as string, nonce: x.nonce as string, ciphertext: x.ciphertext as string };
}
async function keyFor(password: string, salt: Uint8Array<ArrayBuffer>) {
  passwordOK(password);
  const bytes = utf8.encode(password);
  let derived: Uint8Array | undefined;
  try {
    derived = await argon2idAsync(bytes, salt, { t: 3, m: 65536, p: 4, dkLen: 32, version: 0x13 });
    return await crypto.subtle.importKey('raw', new Uint8Array(derived), 'AES-GCM', false, ['encrypt', 'decrypt']);
  } finally { bytes.fill(0); derived?.fill(0); }
}
async function seal(value: unknown, password: string, format: string): Promise<Envelope> {
  const plaintext = utf8.encode(JSON.stringify(value));
  try {
    if (plaintext.length + 16 > MAX_CIPHER) throw new Error('Data too large');
    const salt = random(16), nonce = random(12);
    const key = await keyFor(password, salt);
    const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce, additionalData: utf8.encode(format), tagLength: 128 }, key, plaintext);
    return { format, salt: b64(salt), nonce: b64(nonce), ciphertext: b64(new Uint8Array(ciphertext)) };
  } finally { plaintext.fill(0); }
}
async function open(box: unknown, password: string, format: string): Promise<unknown> {
  const env = validateEnvelope(box, format);
  const key = await keyFor(password, unb64(env.salt, 16));
  const plaintext = new Uint8Array(await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: unb64(env.nonce, 12), additionalData: utf8.encode(format), tagLength: 128 }, key, unb64(env.ciphertext, 16, MAX_CIPHER)));
  try { return JSON.parse(decode.decode(plaintext)); }
  finally { plaintext.fill(0); }
}
export async function sealHIK(hik: HIK, password: string) { return seal(validateHIK(hik), password, HIK_FORMAT); }
export async function openHIK(box: unknown, password: string) { return validateHIK(await open(box, password, HIK_FORMAT)); }
function validateProfile(value: unknown): Profile {
  const p = exact(value, ['displayName', 'email']);
  if (typeof p.displayName !== 'string' || p.displayName.length > 200 ||
      typeof p.email !== 'string' || p.email.length > 320 ||
      /[\x00-\x1f\x7f]/.test(p.displayName + p.email)) throw new Error('Invalid profile');
  return { displayName: p.displayName, email: p.email };
}
async function binding(hik: HIK): Promise<string> {
  // Denotes the personal seed inside the encrypted vault, not a public TEP identifier.
  const seed = unb64(validateHIK(hik).keys.foundation, 32);
  const domain = utf8.encode('hashburst-personal-vault-binding-v1:');
  const material = new Uint8Array(domain.length + seed.length);
  material.set(domain); material.set(seed, domain.length);
  try { return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', material))); }
  finally { seed.fill(0); material.fill(0); }
}
export async function createVault(hik: HIK, profile: Profile, password: string): Promise<Envelope> {
  // A local candidate only: an authorized issuer must bind/activate or revoke credentials later.
  const vault: Vault = { profile: validateProfile(profile), binding: await binding(hik),
    apiKeyCandidate: hex(random(20)), state: 'local-unissued' };
  return seal(vault, password, VAULT_FORMAT);
}
export async function openVault(box: unknown, hik: HIK, password: string): Promise<Vault> {
  const v = exact(await open(box, password, VAULT_FORMAT), ['profile', 'binding', 'apiKeyCandidate', 'state']);
  if (v.binding !== await binding(hik) || v.state !== 'local-unissued' ||
      typeof v.apiKeyCandidate !== 'string' || !/^[a-f0-9]{40}$/.test(v.apiKeyCandidate)) throw new Error('Vault identity mismatch');
  return { profile: validateProfile(v.profile), binding: v.binding as string, apiKeyCandidate: v.apiKeyCandidate, state: 'local-unissued' };
}
export function validateBackup(value: unknown): PersonalBackup {
  const x = exact(value, ['version', 'type', 'hik', 'vault']);
  if (x.version !== 1 || x.type !== 'hashburst-personal-backup') throw new Error('Unsupported backup');
  return { version: 1, type: 'hashburst-personal-backup', hik: validateEnvelope(x.hik, HIK_FORMAT), vault: validateEnvelope(x.vault, VAULT_FORMAT) };
}
export function parseBackup(text: string) {
  if (text.length > MAX_FILE) throw new Error('Backup too large');
  return validateBackup(JSON.parse(text));
}
export function parseHIK(text: string) {
  if (text.length > MAX_FILE) throw new Error('HIK too large');
  return validateEnvelope(JSON.parse(text), HIK_FORMAT);
}
export async function createBackup(profile: Profile, password: string, existing?: Envelope): Promise<PersonalBackup> {
  const hik = existing ? await openHIK(existing, password) : generateHIK();
  return { version: 1, type: 'hashburst-personal-backup',
    hik: existing || await sealHIK(hik, password), vault: await createVault(hik, profile, password) };
}
export async function unlockBackup(value: unknown, password: string): Promise<Profile> {
  const backup = validateBackup(value);
  const hik = await openHIK(backup.hik, password);
  return (await openVault(backup.vault, hik, password)).profile;
}

/** Sign only the existing Foundation enrollment challenge contract; not a generic signing oracle. */
async function foundationKey(hik: HIK) {
  const seed = unb64(validateHIK(hik).keys.foundation, 32);
  // RFC 8410 PKCS#8 wrapper for a 32-byte Ed25519 seed.
  const prefix = Uint8Array.from([0x30,0x2e,0x02,0x01,0x00,0x30,0x05,0x06,0x03,0x2b,0x65,0x70,0x04,0x22,0x04,0x20]);
  const pkcs8 = new Uint8Array(prefix.length + seed.length);
  pkcs8.set(prefix); pkcs8.set(seed, prefix.length);
  try { return await crypto.subtle.importKey('pkcs8', pkcs8, { name: 'Ed25519' }, true, ['sign']); }
  finally { seed.fill(0); pkcs8.fill(0); }
}
async function publicOf(key: CryptoKey) {
  const jwk = await crypto.subtle.exportKey('jwk', key);
  if (!jwk.x) throw new Error('Public key unavailable');
  const standard = jwk.x.replace(/-/g, '+').replace(/_/g, '/') + '=';
  return hex(unb64(standard, 32));
}
export async function foundationPublic(hik: HIK) { return publicOf(await foundationKey(hik)); }
export async function signEnrollmentChallenge(hik: HIK, value: unknown, termsDigest: string, language: 'it' | 'en'): Promise<string> {
  const c = exact(value, ['domain', 'public_key', 'terms_sha256', 'language', 'nonce', 'expires']);
  const now = Math.floor(Date.now() / 1000);
  if (c.domain !== 'hashburst-enrollment-preview-v1' || (language !== 'it' && language !== 'en') ||
      c.language !== language || !/^[a-f0-9]{64}$/.test(termsDigest) || c.terms_sha256 !== termsDigest ||
      typeof c.nonce !== 'string' || !/^[a-f0-9]{64}$/.test(c.nonce) ||
      typeof c.expires !== 'number' || !Number.isSafeInteger(c.expires) || c.expires <= now || c.expires > now + 300) {
    throw new Error('Invalid enrollment challenge');
  }
  const key = await foundationKey(hik);
  if (c.public_key !== await publicOf(key)) throw new Error('Challenge subject mismatch');
  // All fields are constrained to ASCII and a safe integer; matches Python sorted compact JSON.
  const payload = JSON.stringify(Object.fromEntries(Object.keys(c).sort().map(k => [k, c[k]])));
  return hex(new Uint8Array(await crypto.subtle.sign('Ed25519', key, utf8.encode(payload))));
}

export const MIGRATION_FORMAT = 'hashburst-local-migration-preview-v1';
/** A separate encrypted format: never changes the existing vault or HIK. */
export async function sealMigrationPreview(value: unknown, password: string): Promise<Envelope> {
  return seal(value, password, MIGRATION_FORMAT);
}
export async function openMigrationPreview(box: unknown, password: string): Promise<unknown> {
  return open(box, password, MIGRATION_FORMAT);
}

export const STORAGE_FORMAT = 'hashburst-personal-storage-preview-v1';
export async function sealStoragePreview(value: unknown, password: string): Promise<Envelope> {
  return seal(value, password, STORAGE_FORMAT);
}
export async function openStoragePreview(box: unknown, password: string): Promise<unknown> {
  return open(box, password, STORAGE_FORMAT);
}

// An unsigned, identity-bound transfer draft is not a migration certificate.
export const TRANSFER_DRAFT_FORMAT = 'hashburst-personal-transfer-draft-v1';
export async function sealTransferDraft(value: unknown, password: string): Promise<Envelope> {
  return seal(value, password, TRANSFER_DRAFT_FORMAT);
}
export async function openTransferDraft(box: unknown, password: string): Promise<unknown> {
  return open(box, password, TRANSFER_DRAFT_FORMAT);
}

export const FOUNDATION_SESSION_FORMAT = 'hashburst-foundation-session-preview-v1';
export async function sealFoundationSession(value: unknown, password: string): Promise<Envelope> {
  return seal(value, password, FOUNDATION_SESSION_FORMAT);
}
export async function openFoundationSession(box: unknown, password: string): Promise<unknown> {
  return open(box, password, FOUNDATION_SESSION_FORMAT);
}
