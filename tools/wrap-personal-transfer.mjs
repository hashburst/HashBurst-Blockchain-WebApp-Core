#!/usr/bin/env node
/** Local, offline age-to-browser handoff. No external JS packages. */
import { randomBytes, createCipheriv } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { constants, openSync, fstatSync, closeSync, readFileSync, writeFileSync, fsyncSync, linkSync, unlinkSync, lstatSync, realpathSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
export const FORMAT='hashburst-personal-transfer-handoff-v1';
const MAX=65520;
const coins=new Set(['BTC','BCH','DOGE','LTC','XMR','DASH','ETC','RVN','HBT']);
function obj(v,keys) {
  if(!v || typeof v!=='object' || Array.isArray(v) || (keys && (Object.keys(v).length!==keys.length || keys.some(k=>!Object.hasOwn(v,k))))) throw new Error('Invalid transfer');
  return v;
}
function ref(x) {return typeof x==='string' && /^[A-Za-z0-9._:-]{1,256}$/.test(x) && !/^(?:0x)?[0-9a-f]{64}$/i.test(x) && !/^[5KL9c][1-9A-HJ-NP-Za-km-z]{50,51}$/.test(x) && !/^(xprv|yprv|zprv|tprv|sprv)/i.test(x);}
export function validate(v) {
  obj(v,['profile','type','wallets']);const p=obj(v.profile,['displayName','email']);
  if(typeof p.displayName!=='string'||p.displayName.length>200||typeof p.email!=='string'||p.email.length>320||/[\x00-\x1f\x7f]/.test(p.displayName+p.email))throw new Error('Invalid profile');
  if(!Array.isArray(v.type)||v.type.length<1||v.type.length>2||v.type.some(t=>t!=='node'&&t!=='hpc')||new Set(v.type).size!==v.type.length)throw new Error('Invalid license scope');
  const w=obj(v.wallets);if(!Object.keys(w).length||Object.keys(w).some(k=>!coins.has(k)))throw new Error('Invalid wallets');
  for(const x of Object.values(w))if(Array.isArray(x)?x.length<1||x.length>64||!x.every(ref):!ref(x))throw new Error('Invalid wallet reference');
  return v;
}
export function wrap(raw) {
  if(!Buffer.isBuffer(raw)||!raw.length||raw.length>MAX)throw new Error('Invalid transfer size');
  validate(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw)));
  const key=randomBytes(32),nonce=randomBytes(12);
  try {
    const cipher=createCipheriv('aes-256-gcm',key,nonce);cipher.setAAD(Buffer.from(FORMAT));
    const encrypted=Buffer.concat([cipher.update(raw),cipher.final(),cipher.getAuthTag()]);
    return {envelope:{format:FORMAT,nonce:nonce.toString('base64'),ciphertext:encrypted.toString('base64')},code:key.toString('hex')};
  } finally {key.fill(0);}
}
function checkPrivateFile(path,max) {
  const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try {const s=fstatSync(fd);if(!s.isFile()||s.uid!==process.getuid()||(s.mode&0o077)!==0||s.size<1||s.size>max)throw new Error('Private file required');return readFileSync(fd);}
  finally{closeSync(fd);}
}
export function unwrapAge(source,identity) {
  const encrypted=checkPrivateFile(source,262144);
  const guard=checkPrivateFile(identity,65536);guard.fill(0);
  const r=spawnSync('age',['--decrypt','--identity',identity],{input:encrypted,timeout:30000,maxBuffer:MAX+1,windowsHide:true});
  if(r.error||r.status!==0||!r.stdout?.length||r.stdout.length>MAX){r.stdout?.fill(0);r.stderr?.fill(0);throw new Error('age decryption failed');}
  r.stderr?.fill(0);return r.stdout;
}
export function writePrivate(path,envelope) {
  const parent=dirname(path), dir=lstatSync(parent);
  if(!dir.isDirectory()||dir.uid!==process.getuid()||(dir.mode&0o077)!==0||realpathSync(parent)!==parent)throw new Error('Private directory required');
  const temp=path+'.partial-'+randomBytes(12).toString('hex');
  const fd=openSync(temp,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600);
  try {try{writeFileSync(fd,JSON.stringify(envelope)+'\n');fsyncSync(fd);}finally{closeSync(fd);}linkSync(temp,path);}
  finally{unlinkSync(temp);}
}
function main(args) {
  if(args.length!==3||!process.stdout.isTTY||!process.stdin.isTTY)throw new Error('Usage: node wrap-personal-transfer.mjs SOURCE.age IDENTITY OUTPUT.hbtransfer (interactive terminal only)');
  const [source,identity,target]=args.map(x=>resolve(x));
  if(!target.endsWith('.hbtransfer'))throw new Error('Invalid output extension');
  // The key is presented only on the interactive terminal, never saved to a file.
  const raw=unwrapAge(source,identity);
  try {
    const {envelope,code}=wrap(raw);writePrivate(target,envelope);
    console.log('LF04_ENCRYPTED_HANDOFF=PASS\nPLAINTEXT_FILE_CREATED=NO\nENCRYPTED_HANDOFF='+target);
    console.log('PRIVATE IMPORT CODE (do not share; paste only into the local WebApp):\n'+code);
  }finally{raw.fill(0);}
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{main(process.argv.slice(2));}catch{console.error('LF04_ENCRYPTED_HANDOFF=HOLD');process.exitCode=2;}
}
