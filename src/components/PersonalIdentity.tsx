import { useEffect, useRef, useState } from 'react';
import { createBackup, parseBackup, parseHIK, unlockBackup, type PersonalBackup, type Profile } from '../lib/hik';
import { addPersonal, readPersonal } from '../lib/personalStore';
import { PersonalStorage } from './PersonalStorage';
import { LocalMigration } from './LocalMigration';
import type { Language } from '../lib/i18n';

export function PersonalIdentity({ language }: { language: Language }) {
  const it = language === 'it';
  const t = (a: string, b: string) => it ? a : b;
  const [backup, setBackup] = useState<PersonalBackup>();
  const [profile, setProfile] = useState<Profile>();
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [file, setFile] = useState<File>();
  const [mode, setMode] = useState<'create' | 'hik' | 'backup'>('create');
  const mounted = useRef(true);
  const operation = useRef(false);

  useEffect(() => {
    mounted.current = true;
    readPersonal().then(value => {
      if (mounted.current) { setBackup(value); setReady(true); }
    }).catch(() => { if (mounted.current) setMessage('Local storage unavailable / Archivio locale non disponibile'); });
    return () => { mounted.current = false; };
  }, []);
  useEffect(() => {
    if (!profile) return;
    const lock = () => setProfile(undefined);
    const handle = window.setTimeout(lock, 5 * 60 * 1000);
    const visibility = () => { if (document.hidden) lock(); };
    document.addEventListener('visibilitychange', visibility);
    return () => { window.clearTimeout(handle); document.removeEventListener('visibilitychange', visibility); };
  }, [profile]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (operation.current) return;
    operation.current = true;
    setBusy(true);
    setMessage('');
    const pwd = password;
    setPassword(''); setRepeat('');
    try {
      if (backup) {
        const p = await unlockBackup(backup, pwd);
        if (mounted.current && !document.hidden) setProfile(p);
      } else {
        let next: PersonalBackup;
        if (mode === 'backup') {
          if (!file || file.size > 200000) throw new Error('Invalid backup');
          next = parseBackup(await file.text());
        } else {
          if (mode === 'create' && pwd !== repeat) throw new Error('Passwords do not match');
          if (mode === 'hik' && (!file || file.size > 200000)) throw new Error('Invalid HIK');
          next = await createBackup({ displayName: name, email }, pwd,
            mode === 'hik' && file ? parseHIK(await file.text()) : undefined);
        }
        await addPersonal(next, pwd);
        if (mounted.current) {
          setBackup(next); setName(''); setEmail(''); setFile(undefined);
          setMessage(t('Archivio cifrato salvato. Scarica subito il backup.', 'Encrypted vault saved. Download the backup now.'));
        }
      }
    } catch {
      if (mounted.current) setMessage(t('Operazione non riuscita: verifica password, formato e archivio locale.', 'Operation failed: check password, format and local storage.'));
    } finally { operation.current = false; if (mounted.current) setBusy(false); }
  }
  function download(value: unknown, filename: string) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(value)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = filename; a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <section className="hb-panel hb-settings">
    <h2>{t('Identità personale', 'Personal identity')}</h2>
    <p>{t('Anteprima locale: nessuna adesione, rotazione produttiva o attivazione dei servizi.', 'Local preview: no enrollment, live rotation or service activation.')}</p>
    {!ready && <p>{t('Apertura archivio locale…', 'Opening local vault…')}</p>}
    {ready && !backup && <div>
      <p className="hb-note">{t('Hai un file .hbtransfer? Crea o ripristina prima il tuo archivio personale, poi importalo nella migrazione guidata qui sotto. Non usare il file .hbtransfer come keystore.', 'Have a .hbtransfer file? First create or restore your personal vault, then import it in the guided migration below. Do not use the .hbtransfer file as a keystore.')}</p>
      <label className="hb-field">{t('Operazione', 'Action')}
        <select value={mode} disabled={busy} onChange={e => { setMode(e.target.value as typeof mode); setFile(undefined); setPassword(''); setRepeat(''); }}>
          <option value="create">{t('Crea HashBurst Identity Keystore', 'Create HashBurst Identity Keystore')}</option>
          <option value="hik">{t('Usa HashBurst Identity Keystore esistente', 'Use existing HashBurst Identity Keystore')}</option>
          <option value="backup">{t('Ripristina backup personale', 'Restore personal backup')}</option>
        </select>
      </label>
    </div>}
    {ready && !profile && <form onSubmit={submit}>
      {!backup && mode !== 'backup' && <>
        <label className="hb-field">{t('Nome visualizzato (facoltativo)', 'Display name (optional)')}
          <input value={name} onChange={e => setName(e.target.value)} maxLength={200} disabled={busy} autoComplete="off"/>
        </label>
        <label className="hb-field">{t('E-mail (facoltativa)', 'Email (optional)')}
          <input value={email} onChange={e => setEmail(e.target.value)} maxLength={320} type="email" disabled={busy} autoComplete="off"/>
        </label>
      </>}
      {!backup && mode !== 'create' && <label className="hb-field">{t('File cifrato', 'Encrypted file')}
        <input key={mode} type="file" accept=".hbks,.hbvault,.json" disabled={busy} required onChange={e => setFile(e.target.files?.[0])}/>
      </label>}
      <label className="hb-field">{t('Password keystore (minimo 12 caratteri)', 'Keystore password (minimum 12 characters)')}
        <input type="password" autoComplete={backup || mode !== 'create' ? 'current-password' : 'new-password'} value={password} onChange={e => setPassword(e.target.value)} disabled={busy} required/>
      </label>
      {!backup && mode === 'create' && <label className="hb-field">{t('Ripeti password', 'Repeat password')}
        <input type="password" autoComplete="new-password" value={repeat} onChange={e => setRepeat(e.target.value)} disabled={busy} required/>
      </label>}
      <button className="hb-button" disabled={busy} type="submit">{busy ? t('Elaborazione locale…', 'Processing locally…') : backup ? t('Sblocca', 'Unlock') : t('Salva archivio cifrato', 'Save encrypted vault')}</button>
    </form>}
    {profile && <div>
      <p>{t('Nome', 'Name')}: {profile.displayName || '—'}</p>
      <p>Email: {profile.email || '—'}</p>
      <button className="hb-button" onClick={() => setProfile(undefined)}>{t('Blocca', 'Lock')}</button>
    </div>}
    {backup && <div>
      <p>{t('Conserva una copia cifrata fuori dal browser. La perdita della password può rendere i dati irrecuperabili.', 'Keep an encrypted copy outside the browser. Losing the password may make the data unrecoverable.')}</p>
      <button className="hb-button" onClick={() => download(backup, 'hashburst-personal.hbvault')}>{t('Scarica backup personale', 'Download personal backup')}</button>{' '}
      <button className="hb-button" onClick={() => download(backup.hik, 'hashburst-identity.hbks')}>{t('Esporta HashBurst Identity Keystore', 'Export HashBurst Identity Keystore')}</button>{' '}
      <a className="hb-button" href="#personal-migration">{t('Apri migrazione guidata', 'Open guided migration')}</a>
    </div>}
    {message && <p role="status">{message}</p>}
    {ready && !backup && <PersonalStorage language={language}/>}
    {backup && <LocalMigration backup={backup} language={language}/>}
  </section>;
}
