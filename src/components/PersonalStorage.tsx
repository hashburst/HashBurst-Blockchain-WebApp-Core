import { useRef, useState } from 'react';
import { type Envelope, type PersonalBackup } from '../lib/hik';
import { preparePersonalStorage, recoverPersonalStorage } from '../lib/personalStorage';
import type { Language } from '../lib/i18n';

function save(bytes: Uint8Array<ArrayBuffer>, name: string) {
  const url=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'}));
  const a=document.createElement('a');a.href=url;a.download=name;a.click();
  window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function PersonalStorage({backup,migration,language}:{backup?:PersonalBackup;migration?:Envelope;language:Language}) {
  const t=(it:string,en:string)=>language==='it'?it:en;
  const [password,setPassword]=useState('');
  const [quota,setQuota]=useState('65536');
  const [busy,setBusy]=useState(false);
  const [status,setStatus]=useState('');
  const [cid,setCid]=useState('');
  const [recover,setRecover]=useState(!backup || !migration);
  const [recovered,setRecovered]=useState<{backup:PersonalBackup;migration:Envelope}>();
  const [file,setFile]=useState<File>();
  const [expected,setExpected]=useState('');
  const pending=useRef(false);
  async function submit(e:React.FormEvent) {
    e.preventDefault();if(pending.current)return;
    pending.current=true;setBusy(true);setStatus('');setCid('');setRecovered(undefined);
    const pwd=password;setPassword('');
    try {
      if(recover){
        if(!file || file.size>1024*1024)throw new Error('Invalid archive');
        const result=await recoverPersonalStorage(new Uint8Array(await file.arrayBuffer()),expected,pwd);
        setRecovered(result);
        setStatus(t('Integrità e recupero verificati. Gli archivi restano cifrati.','Integrity and recovery verified. The archives remain encrypted.'));
      }else{
        if(!backup || !migration)throw new Error('No local migration archive');
        const result=await preparePersonalStorage(backup,migration,pwd,Number(quota));
        save(result.bytes,'hashburst-personal.hbstorage');
        setCid(result.cid);
        setStatus(t('Pacchetto cifrato locale preparato. Nessuna pubblicazione o quota autorizzata.','Encrypted local package prepared. No publication or authorized quota.'));
      }
    }catch{setStatus(t('Operazione rifiutata. Verifica password, limite locale e integrità.','Operation refused. Check password, local limit and integrity.'));}
    finally{pending.current=false;setBusy(false);setFile(undefined);}
  }
  return <section className="hb-panel hb-settings">
    <h3>{t('Backup storage cifrato (offline)','Encrypted storage backup (offline)')}</h3>
    <p>{t('Il limite è una stima locale, non una quota concessa. Nessun upload IPFS o pin automatico.','The limit is a local estimate, not an assigned quota. No IPFS upload or automatic pin.')}</p>
    <form onSubmit={submit}>
      <label className="hb-field">{t('Operazione storage','Storage mode')}
        <select value={recover?'recover':'prepare'} disabled={busy} onChange={e=>{setRecover(e.target.value==='recover');setPassword('');setCid('');setFile(undefined);}}>
          {backup && migration && <option value="prepare">{t('Prepara pacchetto','Prepare package')}</option>}
          <option value="recover">{t('Verifica e recupera pacchetto','Verify and recover package')}</option>
        </select>
      </label>
      {recover?<><label className="hb-field">{t('Archivio storage cifrato','Encrypted storage archive')}<input type="file" accept=".hbstorage" required disabled={busy} onChange={e=>setFile(e.target.files?.[0])}/></label>
        <label className="hb-field">{t('CID atteso (conservato privatamente)','Expected CID (kept privately)')}<input value={expected} required disabled={busy} onChange={e=>setExpected(e.target.value)}/></label></>:<label className="hb-field">{t('Limite locale in byte','Local limit in bytes')}<input type="number" min="1" max="1048576" step="1" value={quota} required disabled={busy} onChange={e=>setQuota(e.target.value)}/></label>}
      <label className="hb-field">{t('Password backup storage','Storage backup password')}<input type="password" autoComplete="current-password" value={password} required disabled={busy} onChange={e=>setPassword(e.target.value)}/></label>
      <button className="hb-button" disabled={busy || (recover && !file)} type="submit">{busy?t('Elaborazione locale…','Processing locally…'):t('Procedi offline','Proceed offline')}</button>
    </form>
    {recovered && <div>
      <button className="hb-button" onClick={()=>save(new TextEncoder().encode(JSON.stringify(recovered.backup)),'hashburst-recovered.hbvault')}>{t('Scarica vault recuperato','Download recovered vault')}</button>{' '}
      <button className="hb-button" onClick={()=>save(new TextEncoder().encode(JSON.stringify(recovered.migration)),'hashburst-recovered.hbmove')}>{t('Scarica migrazione recuperata','Download recovered migration')}</button>
    </div>}
    {cid && <p>{t('CID raw: conserva in privato','Raw CID: keep private')} <code>{cid}</code></p>}
    {status && <p role="status">{status}</p>}
  </section>;
}
