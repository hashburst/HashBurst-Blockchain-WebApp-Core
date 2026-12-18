import { useEffect, useRef, useState } from 'react';
import { type Envelope, type PersonalBackup } from '../lib/hik';
import { migrationProofBundle } from '../lib/foundationResponse';
import { PersonalStorage } from './PersonalStorage';
import { prepareMigrationRequest, type Trust } from '../lib/localMigration';
import { addMigrationPreview, readMigration, restoreStoredMigration } from '../lib/personalStore';
import type { Language } from '../lib/i18n';

async function readFile(file: File | undefined): Promise<unknown> {
  if (!file || file.size > 200000) throw new Error('Invalid local file');
  return JSON.parse(await file.text());
}
function download(value: unknown, filename: string) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value)], {type:'application/json'}));
  const a = document.createElement('a'); a.href = url; a.download = filename; a.click();
  window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function LocalMigration({backup, language}: {backup: PersonalBackup; language: Language}) {
  const t = (it: string, en: string) => language === 'it' ? it : en;
  const [mode,setMode] = useState<'request'|'accept'|'restore'>('request');
  const [transfer,setTransfer] = useState<File>();
  const [proof,setProof] = useState<File>();
  const [trustFile,setTrustFile] = useState<File>();
  const [password,setPassword] = useState('');
  const [reviewed,setReviewed] = useState(false);
  const [saved,setSaved] = useState<Envelope>();
  const [ready,setReady] = useState(false);
  const [busy,setBusy] = useState(false);
  const [status,setStatus] = useState('');
  const pending = useRef(false);
  const mounted = useRef(true);
  useEffect(()=>{
    mounted.current = true;
    readMigration().then(v=>{ if(mounted.current){setSaved(v);setReady(true);} })
      .catch(()=>{if(mounted.current)setStatus('Local migration storage unavailable / Archivio migrazione non disponibile');});
    return ()=>{mounted.current=false;};
  },[]);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (pending.current || !reviewed || saved) return;
    pending.current = true; setBusy(true);setStatus('');
    const pwd=password;setPassword('');
    try {
      if(mode==='restore'){
        const result=await restoreStoredMigration(backup,pwd,await readFile(proof));
        if(mounted.current)setSaved(result);
      } else {
        const record=await readFile(transfer);
        if(mode==='request'){
          const nonce=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
          const request=await prepareMigrationRequest(backup,pwd,record,nonce);
          if(mounted.current)download(request,'hashburst-private-migration-request.json');
        } else {
          const bundle=migrationProofBundle(await readFile(proof));
          const trust=await readFile(trustFile) as Trust;
          const result=await addMigrationPreview(backup,pwd,record,bundle.certificate,bundle.binding,trust);
          if(mounted.current)setSaved(result);
        }
      }
      if(mounted.current)setStatus(t('Operazione locale completata. Nessuna autorizzazione produttiva.','Local operation complete. No production authorization.'));
    } catch {
      if(mounted.current)setStatus(t('Operazione rifiutata: verifica file, password, attendibilità e binding.','Operation refused: check files, password, trust and binding.'));
    } finally {
      pending.current=false;
      if(mounted.current){setBusy(false);setTransfer(undefined);setProof(undefined);setTrustFile(undefined);setReviewed(false);}
    }
  }
  return <section className="hb-panel hb-settings">
    <h3>{t('Trasferimento locale (anteprima)','Local transfer (preview)')}</h3>
    <p>{t('Solo record individuale revisionato e prove autorizzate. Nessuna rotazione, modifica dei payout o attivazione.','Reviewed single-person record and authorized proofs only. No rotation, payout changes or activation.')}</p>
    {saved && <button className="hb-button" onClick={()=>download(saved,'hashburst-personal-migration.hbmove')}>{t('Scarica archivio migrazione cifrato','Download encrypted migration archive')}</button>}
    {saved && <PersonalStorage backup={backup} migration={saved} language={language}/>}
    {ready && !saved && <form onSubmit={submit}>
      <label className="hb-field">{t('Operazione migrazione','Migration action')}
        <select value={mode} disabled={busy} onChange={e=>{setMode(e.target.value as typeof mode);setTransfer(undefined);setProof(undefined);setTrustFile(undefined);setPassword('');setReviewed(false);}}>
          <option value="request">{t('Prepara richiesta privata','Prepare private request')}</option>
          <option value="accept">{t('Importa prove firmate','Import signed proofs')}</option>
          <option value="restore">{t('Ripristina archivio cifrato','Restore encrypted archive')}</option>
        </select>
      </label>
      {mode!=='restore' && <label className="hb-field">{t('Record personale revisionato','Reviewed personal record')}
        <input key={mode+'transfer'} type="file" accept=".json" required disabled={busy} onChange={e=>setTransfer(e.target.files?.[0])}/>
      </label>}
      {mode!=='request' && <label className="hb-field">{mode==='accept'?t('Prove certificate e binding','Certificate and binding proofs'):t('Archivio cifrato','Encrypted archive')}
        <input key={mode+'proof'} type="file" accept=".json,.hbmove" required disabled={busy} onChange={e=>setProof(e.target.files?.[0])}/>
      </label>}
      {mode==='accept' && <label className="hb-field">{t('Policy di fiducia verificata da fonte indipendente','Trust policy verified from an independent source')}
        <input type="file" accept=".json" required disabled={busy} onChange={e=>setTrustFile(e.target.files?.[0])}/>
      </label>}
      <label className="hb-field">{t('Password per la migrazione','Migration password')}
        <input type="password" autoComplete="current-password" value={password} required disabled={busy} onChange={e=>setPassword(e.target.value)}/>
      </label>
      <label><input type="checkbox" checked={reviewed} required disabled={busy} onChange={e=>setReviewed(e.target.checked)}/>{' '}
        {t('Ho verificato localmente provenienza e contenuto; non carico credenziali legacy né chiavi private.','I verified the source and content locally; I am not importing legacy credentials or private keys.')}
      </label>
      <button className="hb-button" type="submit" disabled={busy || !reviewed || (mode!=='restore' && !transfer) || (mode!=='request' && !proof) || (mode==='accept' && !trustFile)}>
        {busy?t('Elaborazione locale…','Processing locally…'):t('Procedi localmente','Proceed locally')}
      </button>
    </form>}
    {status && <p role="status">{status}</p>}
  </section>;
}
