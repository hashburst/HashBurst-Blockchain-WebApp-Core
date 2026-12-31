/** File-only binding to the existing Foundation challenge/enroll contract.
 * No network, issuer discovery, membership/status assertion, or activation.
 */
import { openHIK, validateBackup, signEnrollmentChallenge, sealFoundationSession, openFoundationSession } from './hik.ts';
import { restoreTransferDraft, validateTrust, type Trust } from './localMigration.ts';

const encoder=new TextEncoder();
const nowSeconds=()=>Math.floor(Date.now()/1000);
function exact(value:unknown,keys:string[]) {
  if(!value || typeof value!=='object' || Array.isArray(value))throw new Error('Invalid Foundation binding');
  const r=value as Record<string,unknown>;
  if(Object.keys(r).length!==keys.length || keys.some(k=>!Object.prototype.hasOwnProperty.call(r,k)))
    throw new Error('Unexpected Foundation fields');
  return r;
}
function hex(x:unknown,n:number):x is string {return typeof x==='string' && x.length===n && /^[a-f0-9]+$/.test(x);}
function bytes(x:string){return Uint8Array.from(x.match(/../g)!,v=>parseInt(v,16));}
function canon(r:Record<string,unknown>){return JSON.stringify(Object.fromEntries(Object.keys(r).sort().map(k=>[k,r[k]])));}
export async function verifyFoundationTerms(value:unknown,terms:Uint8Array<ArrayBuffer>) {
  const trust=validateTrust(value);
  if(!terms.length || terms.length>2*1024*1024)throw new Error('Invalid terms document');
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',terms)),x=>x.toString(16).padStart(2,'0')).join('');
  if(digest!==trust.termsSha256)throw new Error('Terms bytes do not match approved pin');
  return trust;
}
function challenge(value:unknown,subject:string,trust:Trust,at:number) {
  const c=exact(value,['domain','public_key','terms_sha256','language','nonce','expires']);
  if(c.domain!=='hashburst-enrollment-preview-v1' || c.public_key!==subject || c.terms_sha256!==trust.termsSha256 ||
      c.language!==trust.language || !hex(c.nonce,64) || !Number.isSafeInteger(at) || at<0 ||
      typeof c.expires!=='number' || !Number.isSafeInteger(c.expires) || c.expires<=at || c.expires>at+300)
    throw new Error('Invalid Foundation challenge');
  return {domain:'hashburst-enrollment-preview-v1',public_key:subject,terms_sha256:trust.termsSha256,
    language:trust.language,nonce:c.nonce,expires:c.expires};
}
export async function prepareFoundationChallenge(backup:unknown,password:string,draft:unknown,trustValue:unknown,terms:Uint8Array<ArrayBuffer>) {
  const trust=await verifyFoundationTerms(trustValue,terms);
  const {request}=await restoreTransferDraft(backup,password,draft);
  // Exact native POST /challenge body. Keep it private; do not send automatically.
  return {public_key:request.subject,terms_sha256:trust.termsSha256,language:trust.language};
}
export async function prepareFoundationSession(backup:unknown,password:string,draft:unknown,
    challengeValue:unknown,trustValue:unknown,terms:Uint8Array<ArrayBuffer>) {
  const trust=await verifyFoundationTerms(trustValue,terms);
  const {request}=await restoreTransferDraft(backup,password,draft);
  const hik=await openHIK(validateBackup(backup).hik,password);
  const signed_at=nowSeconds();
  const c=challenge(challengeValue,request.subject,trust,signed_at);
  const signature=await signEnrollmentChallenge(hik,c,trust.termsSha256,trust.language);
  if(nowSeconds()>=c.expires)throw new Error('Challenge expired while signing');
  const enrollment={challenge:c,signature};
  const envelope=await sealFoundationSession({state:'signed-local-challenge-only',request,trust,signed_at,enrollment},password);
  if(nowSeconds()>=c.expires)throw new Error('Challenge expired while saving');
  return {envelope,enrollment};
}
export async function restoreFoundationSession(backup:unknown,password:string,draft:unknown,session:unknown) {
  const {request}=await restoreTransferDraft(backup,password,draft);
  const r=exact(await openFoundationSession(session,password),['state','request','trust','signed_at','enrollment']);
  const saved=exact(r.request,Object.keys(request));
  if(r.state!=='signed-local-challenge-only' || canon(saved)!==canon(request) ||
      typeof r.signed_at!=='number' || !Number.isSafeInteger(r.signed_at) || r.signed_at<0 || r.signed_at>nowSeconds())
    throw new Error('Foundation session belongs to another request');
  const signed_at=r.signed_at, trust=validateTrust(r.trust);
  const e=exact(r.enrollment,['challenge','signature']);
  const c=challenge(e.challenge,request.subject,trust,signed_at);
  if(!hex(e.signature,128))throw new Error('Invalid subject signature');
  const key=await crypto.subtle.importKey('raw',bytes(request.subject),'Ed25519',false,['verify']);
  if(!await crypto.subtle.verify('Ed25519',key,bytes(e.signature),encoder.encode(canon(c))))throw new Error('Invalid subject signature');
  return {request,trust,signed_at,enrollment:{challenge:c,signature:e.signature}};
}
export async function resumeFoundationEnrollment(backup:unknown,password:string,draft:unknown,session:unknown) {
  const restored=await restoreFoundationSession(backup,password,draft,session);
  if(nowSeconds()>=restored.enrollment.challenge.expires)throw new Error('Challenge expired: obtain a new authorized challenge');
  return restored.enrollment;
}
export async function verifyFoundationSessionBinding(backup:unknown,password:string,draft:unknown,
    session:unknown,certificate:unknown,trustValue:unknown) {
  const restored=await restoreFoundationSession(backup,password,draft,session);
  const trust=validateTrust(trustValue);
  if(canon(trust)!==canon(restored.trust))throw new Error('Foundation trust policy changed');
  const cert=exact(certificate,['payload','signature']);
  const p=exact(cert.payload,['domain','serial','subject','terms_sha256','language','nonce','issued','activation_authorized']);
  const c=restored.enrollment.challenge;
  // Certificate may be received after expiry, but issuance must fall in the signed challenge window.
  if(p.nonce!==c.nonce || p.subject!==c.public_key || p.terms_sha256!==c.terms_sha256 || p.language!==c.language ||
     typeof p.issued!=='number' || !Number.isSafeInteger(p.issued) || p.issued<restored.signed_at-30 || p.issued>=c.expires)
    throw new Error('Certificate does not bind to signed Foundation challenge');
  // The caller MUST still check issuer signatures, exact draft binding and policy flags.
}
