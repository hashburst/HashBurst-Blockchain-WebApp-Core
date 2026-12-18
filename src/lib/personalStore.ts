/** A separate IndexedDB database: only validated encrypted envelopes are persisted. */
import { type PersonalBackup, validateBackup, unlockBackup } from './hik.ts';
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
