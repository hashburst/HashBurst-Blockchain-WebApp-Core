/** Offline raw-block CID and encrypted storage preparation only. No IPFS network or policy claims. */
import { validateBackup, validateEnvelope, MIGRATION_FORMAT, sealStoragePreview, openStoragePreview } from './hik.ts';
import { restoreMigrationPreview } from './localMigration.ts';

const LIMIT = 1024 * 1024;
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });
function base32(bytes: Uint8Array) {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz234567';
  let acc = 0, bits = 0, out = '';
  for (const byte of bytes) {
    acc = (acc << 8) | byte; bits += 8;
    while (bits >= 5) { bits -= 5; out += alphabet[(acc >> bits) & 31]; }
    acc &= (1 << bits) - 1;
  }
  if (bits) out += alphabet[(acc << (5 - bits)) & 31];
  return out;
}
/** CIDv1/raw/sha2-256 for the exact bytes, not a UnixFS DAG root or a pin receipt. */
export async function rawBlockCid(bytes: Uint8Array<ArrayBuffer>) {
  if (bytes.length > LIMIT) throw new Error('Raw block size exceeds local bound');
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const cid = new Uint8Array(36);
  cid.set([0x01, 0x55, 0x12, 0x20]); cid.set(hash, 4);
  return 'b' + base32(cid);
}
function quota(n: number) {
  if (!Number.isSafeInteger(n) || n < 1 || n > LIMIT) throw new Error('Local quota required');
  return n;
}
export async function preparePersonalStorage(backupValue: unknown, migrationValue: unknown, password: string, localQuotaBytes: number) {
  quota(localQuotaBytes);
  const backup = validateBackup(backupValue);
  const migration = validateEnvelope(migrationValue, MIGRATION_FORMAT);
  // Authenticates identity, both personal envelopes, and the migration archive.
  // Recovery of a preview is NOT validation of current issuer/revocation status.
  await restoreMigrationPreview(backup, password, migration);
  const envelope = await sealStoragePreview({ backup, migration, state: 'local-preview-only' }, password);
  const bytes = encoder.encode(JSON.stringify(envelope));
  if (bytes.length > localQuotaBytes) throw new Error('Local quota exceeded');
  return { bytes, cid: await rawBlockCid(bytes), size: bytes.length, localQuotaBytes,
    storagePolicyVerified: false as const, publishAuthorized: false as const };
}
export async function recoverPersonalStorage(bytes: Uint8Array<ArrayBuffer>, expectedCid: string, password: string) {
  if (await rawBlockCid(bytes) !== expectedCid) throw new Error('Encrypted storage CID mismatch');
  const payload = await openStoragePreview(JSON.parse(decoder.decode(bytes)), password);
  if (!payload || typeof payload !== 'object' || Array.isArray(payload) ||
      Object.keys(payload).length !== 3 || !['backup', 'migration', 'state'].every(k => Object.prototype.hasOwnProperty.call(payload,k))) throw new Error('Invalid storage archive');
  const p = payload as Record<string, unknown>;
  if (p.state !== 'local-preview-only') throw new Error('Invalid storage state');
  const backup = validateBackup(p.backup), migration = validateEnvelope(p.migration, MIGRATION_FORMAT);
  await restoreMigrationPreview(backup, password, migration);
  return { backup, migration, state: 'local-preview-only' as const };
}
