/** A separate IndexedDB database: only validated encrypted envelopes are persisted. */
import { type PersonalBackup, type Envelope, MIGRATION_FORMAT, validateEnvelope, validateBackup, unlockBackup } from './hik.ts';
import { acceptMigrationPreview, restoreMigrationPreview, type Trust } from './localMigration.ts';
const DB = 'hashburst_personal_vault';
const STORE = 'encrypted';
const ID = 'personal';
function connect(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(new Error('Personal storage unavailable'));
    req.onblocked = () => reject(new Error('Personal storage blocked'));
  });
}
export async function readPersonal(): Promise<PersonalBackup | undefined> {
  const db = await connect();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get(ID);
      tx.oncomplete = () => {
        try { resolve(req.result === undefined ? undefined : validateBackup(req.result)); }
        catch (error) { reject(error); }
      };
      tx.onabort = tx.onerror = () => reject(new Error('Personal storage read failed'));
    });
  } finally { db.close(); }
}
export async function addPersonal(value: unknown, password: string): Promise<void> {
  const encrypted = validateBackup(value);
  // Authenticate both envelopes and their binding before the atomic, non-overwriting insert.
  await unlockBackup(encrypted, password);
  const db = await connect();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).add(encrypted, ID);
      tx.oncomplete = () => resolve();
      tx.onabort = tx.onerror = () => reject(new Error('Personal vault already exists or storage failed'));
    });
  } finally { db.close(); }
}

/** One authenticated encrypted migration preview per personal vault.
 * Same-transaction compare-and-add prevents stale vault writes and replacement.
 * No global or productive replay guarantee is implied by one local browser.
 */
export async function readMigration(): Promise<Envelope | undefined> {
  const db = await connect();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get('migration');
      tx.oncomplete = () => {
        try { resolve(req.result === undefined ? undefined : validateEnvelope(req.result, MIGRATION_FORMAT)); }
        catch (error) { reject(error); }
      };
      tx.onabort = tx.onerror = () => reject(new Error('Migration storage read failed'));
    });
  } finally { db.close(); }
}
export async function addMigrationPreview(value: unknown, password: string, transfer: unknown,
    certificate: unknown, binding: unknown, trust: Trust): Promise<Envelope> {
  const backup = validateBackup(value);
  const envelope = await acceptMigrationPreview(backup, password, transfer, certificate, binding, trust);
  await insertMigration(backup, envelope);
  return envelope;
}
export async function restoreStoredMigration(value: unknown, password: string, archive: unknown): Promise<Envelope> {
  const backup = validateBackup(value);
  const envelope = validateEnvelope(archive, MIGRATION_FORMAT);
  await restoreMigrationPreview(backup, password, envelope);
  await insertMigration(backup, envelope);
  return envelope;
}
async function insertMigration(backup: PersonalBackup, envelope: Envelope): Promise<void> {
  const db = await connect();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      const req = store.get(ID);
      req.onsuccess = () => {
        try {
          if (JSON.stringify(validateBackup(req.result)) !== JSON.stringify(backup)) throw new Error('Vault changed');
          store.add(envelope, 'migration');
        } catch { tx.abort(); }
      };
      tx.oncomplete = () => resolve();
      tx.onabort = tx.onerror = () => reject(new Error('Migration already exists or storage failed'));
    });
  } finally { db.close(); }
}
