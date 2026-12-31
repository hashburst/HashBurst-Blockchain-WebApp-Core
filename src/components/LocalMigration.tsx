import { useEffect, useRef, useState } from 'react';
import { type Envelope, type PersonalBackup } from '../lib/hik';
import { prepareFoundationChallenge, resumeFoundationEnrollment, verifyFoundationTerms } from '../lib/foundationBinding';
import { migrationProofBundle } from '../lib/foundationResponse';
import { openPersonalTransfer } from '../lib/transferHandoff';
import { PersonalStorage } from './PersonalStorage';
import { restoreTransferDraft, validateTrust, type Trust } from '../lib/localMigration';
import { addMigrationPreview, readMigration, restoreStoredMigration, addTransferDraft, readTransferDraft, restoreStoredDraft, addDraftMigrationPreview, addFoundationSession, readFoundationSession, restoreStoredFoundationSession } from '../lib/personalStore';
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
  const [mode,setMode] = useState<'request'|'accept'|'restore'|'restore-draft'|'challenge-request'|'sign-challenge'|'resume-enrollment'|'restore-enrollment'>('request');
  const [transfer,setTransfer] = useState<File>();
  const [handoffCode,setHandoffCode]=useState('');
  const [proof,setProof] = useState<File>();
  const [trustFile,setTrustFile] = useState<File>();
  const [termsFile,setTermsFile]=useState<File>();
  const [termsReviewed,setTermsReviewed]=useState(false);
  const [authorityReviewed,setAuthorityReviewed]=useState(false);
  const [checkedTrust,setCheckedTrust]=useState<Trust>();
  const [policyCheck,setPolicyCheck]=useState<'empty'|'checking'|'valid'|'invalid'>('empty');
  const [replaceExpired,setReplaceExpired]=useState(false);
  const [session,setSession]=useState<Envelope>();
  const [password,setPassword] = useState('');
  const [reviewed,setReviewed] = useState(false);
  const [saved,setSaved] = useState<Envelope>();
  const [draft,setDraft] = useState<Envelope>();
  const [ready,setReady] = useState(false);
  const [busy,setBusy] = useState(false);
  const [status,setStatus] = useState('');
  const [fileEpoch,setFileEpoch]=useState(0);
  const pending = useRef(false);
  const mounted = useRef(true);
  useEffect(()=>{
    mounted.current = true;
    Promise.all([readMigration(),readTransferDraft(),readFoundationSession()]).then(([v,d,e])=>{ if(mounted.current){setSaved(v);setDraft(d);setSession(e);setReady(true);} })
      .catch(()=>{if(mounted.current)setStatus('Local migration storage unavailable / Archivio migrazione non disponibile');});
    return ()=>{mounted.current=false;};
  },[]);
  const needsTerms=mode==='challenge-request'||mode==='sign-challenge';
  const needsTrust=mode==='accept'||needsTerms;
  const needsProof=['accept','restore','restore-draft','sign-challenge','restore-enrollment'].includes(mode);
  const needsTransfer=!draft && (mode==='request'||mode==='accept');
  useEffect(()=>{
    let cancelled=false;
    setCheckedTrust(undefined);setAuthorityReviewed(false);setTermsReviewed(false);
    if(!needsTrust || !trustFile || (needsTerms && !termsFile)){setPolicyCheck('empty');return;}
    setPolicyCheck('checking');
    (async()=>{
      const value=await readFile(trustFile);
      const trust=needsTerms?await verifyFoundationTerms(value,await termsBytes()):validateTrust(value);
      if(!cancelled){setCheckedTrust(trust);setPolicyCheck('valid');}
    })().catch(()=>{if(!cancelled)setPolicyCheck('invalid');});
    return ()=>{cancelled=true;};
  },[trustFile,termsFile,needsTerms,needsTrust]);
  const encryptedTransfer=needsTransfer && !!transfer?.name.toLowerCase().endsWith('.hbtransfer');
  const loopbackImport=window.location.hostname==='127.0.0.1' && window.isSecureContext;
  function clearInputs(){
    setTransfer(undefined);setHandoffCode('');setProof(undefined);setTrustFile(undefined);setTermsFile(undefined);
    setReviewed(false);setTermsReviewed(false);setAuthorityReviewed(false);setCheckedTrust(undefined);setPolicyCheck('empty');setReplaceExpired(false);setFileEpoch(n=>n+1);
  }
  async function termsBytes(){
    if(!termsFile || termsFile.size<1 || termsFile.size>2*1024*1024)throw new Error('Invalid terms document');
    return new Uint8Array(await termsFile.arrayBuffer());
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (pending.current || !reviewed || saved || (needsTrust && (policyCheck!=='valid' || !authorityReviewed)) || (needsTerms && !termsReviewed)) return;
    pending.current = true; setBusy(true);setStatus('');
    const pwd=password;setPassword('');
    const code=handoffCode;setHandoffCode('');
    const readTransfer=async()=>{if(encryptedTransfer&&!loopbackImport)throw new Error('Loopback preview required');const value=await readFile(transfer);return encryptedTransfer?openPersonalTransfer(value,code):value;};
    try {
      if(mode==='restore'){
        const result=await restoreStoredMigration(backup,pwd,await readFile(proof));
        if(mounted.current)setSaved(result);
      } else if(mode==='restore-draft'){
        const result=await restoreStoredDraft(backup,pwd,await readFile(proof));
        if(mounted.current){setDraft(result.envelope);setMode('request');download(result.request,'hashburst-private-migration-request.json');}
      } else if(mode==='request'){
        if(draft){
          const recovered=await restoreTransferDraft(backup,pwd,draft);
          if(mounted.current)download(recovered.request,'hashburst-private-migration-request.json');
        }else{
          const nonce=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
          const result=await addTransferDraft(backup,pwd,await readTransfer(),nonce);
          if(mounted.current){setDraft(result.envelope);download(result.request,'hashburst-private-migration-request.json');}
        }
      } else if(mode==='challenge-request'){
        if(!draft)throw new Error('Draft required');
        const request=await prepareFoundationChallenge(backup,pwd,draft,await readFile(trustFile),await termsBytes());
        if(mounted.current)download(request,'hashburst-private-foundation-challenge-request.json');
      } else if(mode==='sign-challenge'){
        if(!draft)throw new Error('Draft required');
        const result=await addFoundationSession(backup,pwd,draft,await readFile(proof),await readFile(trustFile),await termsBytes(),replaceExpired);
        if(mounted.current){setSession(result.envelope);download(result.enrollment,'hashburst-private-foundation-enroll.json');}
      } else if(mode==='resume-enrollment'){
        if(!draft||!session)throw new Error('Foundation session required');
        const enrollment=await resumeFoundationEnrollment(backup,pwd,draft,session);
        if(mounted.current)download(enrollment,'hashburst-private-foundation-enroll.json');
      } else if(mode==='restore-enrollment'){
        if(!draft)throw new Error('Draft required');
        const restored=await restoreStoredFoundationSession(backup,pwd,draft,await readFile(proof));
        if(mounted.current){setSession(restored);setMode('accept');}
      } else {
        const bundle=migrationProofBundle(await readFile(proof));
        const trust=await readFile(trustFile) as Trust;
        const result=draft
          ? await addDraftMigrationPreview(backup,pwd,draft,bundle.certificate,bundle.binding,trust)
          : await addMigrationPreview(backup,pwd,await readTransfer(),bundle.certificate,bundle.binding,trust);
        if(mounted.current)setSaved(result);
      }
      if(mounted.current)setStatus(t('Operazione locale completata. Nessuna autorizzazione produttiva.','Local operation complete. No production authorization.'));
    } catch {
      if(mounted.current)setStatus(t('Operazione rifiutata: verifica file, password, attendibilità e binding.','Operation refused: check files, password, trust and binding.'));
    } finally {
      pending.current=false;
      if(mounted.current){setBusy(false);clearInputs();}
    }
  }
  const steps=[
    {label:t('Archivio personale','Personal vault'),complete:true},
    {label:t('Importazione cifrata','Encrypted import'),complete:!!draft||!!saved},
    {label:t('Prove firmate (anteprima)','Signed proofs (preview)'),complete:!!saved},
    {label:t('Rotazione credenziali','Credential rotation'),complete:false},
  ];
  const currentStep=saved?3:draft?2:1;
  function selectMode(next:typeof mode){setMode(next);clearInputs();setPassword('');setStatus('');}
  return <section id="personal-migration" className="hb-panel hb-settings" aria-label={t('Migrazione guidata','Guided migration')}>
    <h3>{t('Migrazione guidata dell’identità','Guided identity migration')}</h3>
    <ol className="hb-migration-steps" aria-label={t('Stato migrazione','Migration progress')}>
      {steps.map((step,i)=><li key={i} aria-current={i===currentStep?'step':undefined} className={step.complete?'complete':i===currentStep?'current':''}>
        <strong>{step.label}</strong><span>{step.complete?(i===2?t('Archivio locale presente','Local archive present'):t('Completato localmente','Completed locally')):i===3?t('Non autorizzata','Not authorized'):i===currentStep?t('Da completare','Next action'):t('In attesa','Waiting')}</span>
      </li>)}
    </ol>
    {ready && !draft && !saved && <div className="hb-note"><strong>{t('Importa il tuo file .hbtransfer','Import your .hbtransfer file')}</strong><p>{t('Seleziona Prepara richiesta privata, scegli il file cifrato nel campo Record personale revisionato e inserisci il codice privato di importazione. Non selezionare un dump del database o una chiave privata.', 'Choose Prepare private request, select the encrypted file in Reviewed personal record and enter the private import code. Do not select a database dump or a private key.')}</p></div>}
    {draft && !saved && <div className="hb-note"><strong>{t('Il record è già importato.','Your record is already imported.')}</strong><p>{t('Non reimportare il file. Conserva la bozza cifrata e usa solo la policy, i termini e la challenge forniti da autorità riconosciute.', 'Do not import the file again. Keep your encrypted draft and use only policy, terms and challenge from recognized authorities.')}</p>
      <button type="button" className="hb-button" disabled={busy} onClick={()=>selectMode(session?'accept':'challenge-request')}>{session?t('Verifica prove firmate','Verify signed proofs'):t('Continua con verifica Foundation','Continue with Foundation verification')}</button>
    </div>}
    {saved && <p className="hb-note">{t('Archivio di anteprima locale presente. Non attesta lo stato attuale delle autorità. La rotazione effettiva non è autorizzata; conserva le credenziali legacy e i wallet invariati.', 'Local preview archive present. This does not attest current authority status. Live rotation is not authorized; preserve existing legacy credentials and wallets.')}</p>}
    <p>{t('Solo record individuale revisionato e prove autorizzate. Nessuna rotazione, modifica dei payout o attivazione.','Reviewed single-person record and authorized proofs only. No rotation, payout changes or activation.')}</p>
    {draft && !saved && <p>{t('Trasferimento cifrato: in attesa di autorità riconosciute. Conserva una copia.','Encrypted transfer: awaiting recognized authorities. Keep a backup.')}</p>}
    {draft && <button className="hb-button" onClick={()=>download(draft,'hashburst-transfer-draft.hbdraft')}>{t('Scarica bozza cifrata','Download encrypted draft')}</button>}
    {session && <button className="hb-button" onClick={()=>download(session,'hashburst-foundation-session.hbenroll')}>{t('Scarica sessione Foundation cifrata','Download encrypted Foundation session')}</button>}
    {saved && <button className="hb-button" onClick={()=>download(saved,'hashburst-personal-migration.hbmove')}>{t('Scarica archivio migrazione cifrato','Download encrypted migration archive')}</button>}
    {saved && <PersonalStorage backup={backup} migration={saved} language={language}/>}
    {ready && !saved && <form onSubmit={submit}>
      <label className="hb-field">{t('Operazione migrazione','Migration action')}
        <select value={mode} disabled={busy} onChange={e=>selectMode(e.target.value as typeof mode)}>
          <option value="request">{t('Prepara richiesta privata','Prepare private request')}</option>
          {draft && <option value="challenge-request">{t('Prepara richiesta challenge Foundation','Prepare Foundation challenge request')}</option>}
          {draft && <option value="sign-challenge">{t('Firma challenge Foundation','Sign Foundation challenge')}</option>}
          {draft && session && <option value="resume-enrollment">{t('Scarica richiesta enrollment firmata','Download signed enrollment request')}</option>}
          {draft && !session && <option value="restore-enrollment">{t('Ripristina sessione Foundation cifrata','Restore encrypted Foundation session')}</option>}
          {(!draft || session) && <option value="accept">{t('Importa prove firmate','Import signed proofs')}</option>}
          {!draft && <option value="restore">{t('Ripristina archivio cifrato','Restore encrypted archive')}</option>}
          {!draft && <option value="restore-draft">{t('Ripristina bozza cifrata','Restore encrypted draft')}</option>}
        </select>
      </label>
      {needsTransfer && <label className="hb-field">{t('Record personale revisionato','Reviewed personal record')}
        <input key={mode+'transfer'+fileEpoch} type="file" accept={loopbackImport?".json,.hbtransfer":".json"} required disabled={busy} onChange={e=>{setTransfer(e.target.files?.[0]);setHandoffCode('');}}/>
      </label>}
      {encryptedTransfer && !loopbackImport && <p role="alert">{t('Importazione cifrata disponibile solo nell’anteprima locale verificata.','Encrypted import is available only in the verified local preview.')}</p>}
      {encryptedTransfer && loopbackImport && <label className="hb-field">{t('Codice privato di importazione','Private import code')}
        <input type="password" autoComplete="off" spellCheck={false} required disabled={busy} value={handoffCode} onChange={e=>setHandoffCode(e.target.value.trim())}/>
      </label>}
      {needsProof && <label className="hb-field">{mode==='accept'?t('Prove certificate e binding','Certificate and binding proofs'):mode==='sign-challenge'?t('Challenge Foundation autorizzata','Authorized Foundation challenge'):t('Archivio cifrato','Encrypted archive')}
        <input key={mode+'proof'+fileEpoch} type="file" accept=".json,.hbmove,.hbdraft,.hbenroll" required disabled={busy} onChange={e=>setProof(e.target.files?.[0])}/>
      </label>}
      {needsTrust && <label className="hb-field">{t('Policy di fiducia verificata da fonte indipendente','Trust policy verified from an independent source')}
        <input key={fileEpoch} type="file" accept=".json" required disabled={busy} onChange={e=>{setPolicyCheck('empty');setCheckedTrust(undefined);setAuthorityReviewed(false);setTermsReviewed(false);setTrustFile(e.target.files?.[0]);}}/>
      </label>}
      {needsTerms && <>
        <label className="hb-field">{t('Documento termini approvato (byte originali)','Approved terms document (original bytes)')}
          <input key={'terms'+fileEpoch} type="file" required disabled={busy} onChange={e=>{setPolicyCheck('empty');setCheckedTrust(undefined);setAuthorityReviewed(false);setTermsReviewed(false);setTermsFile(e.target.files?.[0]);}}/>
        </label>
        <label><input type="checkbox" checked={termsReviewed} required disabled={busy||policyCheck!=='valid'} onChange={e=>setTermsReviewed(e.target.checked)}/>{' '}
          {t('Ho verificato le autorità, il canale e letto e accettato i termini esatti. Nessun invio automatico.','I verified the authorities and channel, and read and accepted the exact terms. No automatic submission.')}
        </label>
      </>}
      {needsTrust && <div className="hb-note" aria-live="polite">
        {policyCheck==='empty' && <p>{t('Seleziona la policy pubblica indipendente e, quando richiesto, il documento termini originale.', 'Select the independent public policy and, when requested, the original terms document.')}</p>}
        {policyCheck==='checking' && <p>{t('Verifica locale in corso…','Checking locally…')}</p>}
        {policyCheck==='invalid' && <p role="alert">{t('Policy o termini non validi: operazione bloccata.','Invalid policy or terms: operation blocked.')}</p>}
        {checkedTrust && policyCheck==='valid' && <>
          <p>{t('Formato valido'+(needsTerms?' e digest termini corrispondente.':'.')+' Non certifica la provenienza delle autorità.', 'Valid format'+(needsTerms?' and matching terms digest.':'.')+' This does not certify authority provenance.')}</p>
          <details><summary>{t('Mostra riferimenti pubblici da confrontare','Show public references for comparison')}</summary>
            <dl className="hb-trust-references"><dt>Foundation Ed25519</dt><dd><code>{checkedTrust.foundationIssuer}</code></dd><dt>CryptoMining migration Ed25519</dt><dd><code>{checkedTrust.migrationIssuer}</code></dd><dt>{t('Termini SHA-256','Terms SHA-256')} ({checkedTrust.language})</dt><dd><code>{checkedTrust.termsSha256}</code></dd></dl>
          </details>
          <label><input type="checkbox" required checked={authorityReviewed} disabled={busy} onChange={e=>setAuthorityReviewed(e.target.checked)}/>{' '}{t('Ho confrontato le chiavi pubbliche con una fonte indipendente autorizzata.', 'I compared the public keys with an independently authorized source.')}</label>
        </>}
      </div>}
      {mode==='sign-challenge' && session && <label><input type="checkbox" checked={replaceExpired} required disabled={busy} onChange={e=>setReplaceExpired(e.target.checked)}/>{' '}
        {t('Sostituisci solo una challenge scaduta con una nuova, senza cambiare policy.','Replace only an expired challenge with a new one, without changing policy.')}
      </label>}
      <label className="hb-field">{t('Password per la migrazione','Migration password')}
        <input type="password" autoComplete="current-password" value={password} required disabled={busy} onChange={e=>setPassword(e.target.value)}/>
      </label>
      <label><input type="checkbox" checked={reviewed} required disabled={busy} onChange={e=>setReviewed(e.target.checked)}/>{' '}
        {t('Ho verificato localmente provenienza e contenuto; non carico credenziali legacy né chiavi private.','I verified the source and content locally; I am not importing legacy credentials or private keys.')}
      </label>
      <button className="hb-button" type="submit" disabled={busy || !reviewed || (needsTransfer && !transfer) || (encryptedTransfer && (!loopbackImport || !/^[a-f0-9]{64}$/.test(handoffCode))) || (needsProof && !proof) || (needsTrust && (!trustFile || policyCheck!=='valid' || !authorityReviewed)) || (needsTerms && (!termsFile || !termsReviewed)) || (mode==='sign-challenge' && !!session && !replaceExpired)}>
        {busy?t('Elaborazione locale…','Processing locally…'):t('Procedi localmente','Proceed locally')}
      </button>
    </form>}
    {status && <p role="status">{status}</p>}
  </section>;
}
