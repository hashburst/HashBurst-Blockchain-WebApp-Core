/** Offline handoff of a single age-decrypted transfer; no authority or entitlement. */
import { validateTransfer, type PersonalTransfer } from './localMigration.ts';

export const HANDOFF_FORMAT = 'hashburst-personal-transfer-handoff-v1';
const MAX_PLAIN = 65520;
const encoder = new TextEncoder();
function decode(value: unknown, min: number, max = min): Uint8Array<ArrayBuffer> {
  if (typeof value !== 'string' || value.length > Math.ceil(max/3)*4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(value)) throw new Error('Invalid handoff encoding');
  const b = Uint8Array.from(atob(value), c=>c.charCodeAt(0));
  let binary='';for(const c of b)binary+=String.fromCharCode(c);
  if (b.length<min || b.length>max || btoa(binary)!==value) throw new Error('Invalid handoff encoding');
  return b;
}
export async function openPersonalTransfer(value: unknown, code: string): Promise<PersonalTransfer> {
  if (!value || typeof value!=='object' || Array.isArray(value)) throw new Error('Invalid handoff');
  const v=value as Record<string,unknown>;
  if(Object.keys(v).length!==3 || !['format','nonce','ciphertext'].every(k=>Object.prototype.hasOwnProperty.call(v,k)) || v.format!==HANDOFF_FORMAT || !/^[a-f0-9]{64}$/.test(code)) throw new Error('Invalid handoff');
  const raw=Uint8Array.from(code.match(/../g)!,x=>parseInt(x,16));
  let plain:Uint8Array|undefined;
  try {
    const key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['decrypt']);
    plain=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(v.nonce,12),additionalData:encoder.encode(HANDOFF_FORMAT),tagLength:128},key,decode(v.ciphertext,17,MAX_PLAIN+16)));
    return validateTransfer(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(plain)));
  } finally {raw.fill(0);plain?.fill(0);}
}
