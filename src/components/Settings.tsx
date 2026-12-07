import React,{useEffect,useState} from 'react';
import {settingsStore,exportAllData,importData,type AppSettings} from '../lib/localStore';
import {hashburstClient} from '../services/hashburst';
import {text,type Language} from '../lib/i18n';

export function Settings({language='en'}:{language?:Language}){
 const t=text[language]; const [settings,setSettings]=useState<AppSettings|null>(null);
 const [nodeStatus,setNodeStatus]=useState<Array<{url:string;online:boolean;latencyMs?:number}>>([]);
 const [saved,setSaved]=useState(false); const [error,setError]=useState(''); const [testing,setTesting]=useState(false);
 useEffect(()=>{settingsStore.get().then(setSettings)},[]);
 const save=async()=>{if(!settings)return;await settingsStore.save(settings);setSaved(true);setTimeout(()=>setSaved(false),2500)};
 const testNodes=async()=>{setTesting(true);try{setNodeStatus(await hashburstClient.checkAllNodes())}finally{setTesting(false)}};
 const handleExport=async()=>{try{const json=await exportAllData();const blob=new Blob([json],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`hashburst-backup-${new Date().toISOString().slice(0,10)}.json`;a.click();URL.revokeObjectURL(url)}catch{setError(t.exportError)}};
 const handleImport=async(e:React.ChangeEvent<HTMLInputElement>)=>{const f=e.target.files?.[0];if(!f)return;try{await importData(await f.text());window.location.reload()}catch{setError(t.importError)}};
 const handleReset=()=>{if(!confirm(t.resetConfirm))return;indexedDB.deleteDatabase('hashburst_local');window.location.reload()};
 if(!settings)return <p className="hb-content">{t.loading}</p>;
 const field=(label:string,key:keyof AppSettings)=><label className="hb-field">{label}<input value={String(settings[key])} onChange={e=>setSettings(s=>s?{...s,[key]:e.target.value}:s)}/></label>;
 return <div className="hb-content hb-settings"><h2>{t.localSettings}</h2>
  {error&&<div className="hb-alert">{error}</div>}{saved&&<div className="hb-note">{t.saved}</div>}
  <section className="hb-panel"><h3>{t.nodeConfig}</h3>{field(t.primaryNode,'nodeUrl')}{field('IPFS Gateway','ipfsGateway')}{field('IPFS API','ipfsApi')}
   <div className="hb-actions"><button className="hb-button" onClick={save}>{t.save}</button><button className="hb-button" onClick={testNodes} disabled={testing}>{testing?'...':t.testConnection}</button></div>
   {nodeStatus.map(n=><div key={n.url} className="hb-node-result"><code>{n.url}</code> {n.online?'Online':'Offline'} {n.latencyMs?`${n.latencyMs} ms`:''}</div>)}
  </section>
  <section className="hb-panel"><h3>{t.backup}</h3><p>{t.backupText}</p><div className="hb-actions"><button className="hb-button" onClick={handleExport}>{t.exportBackup}</button><label className="hb-button">{t.importBackup}<input type="file" accept=".json" onChange={handleImport} hidden/></label></div></section>
  <section className="hb-panel hb-danger"><h3>{t.localData}</h3><p>{t.resetText}</p><button className="hb-button hb-button-danger" onClick={handleReset}>{t.reset}</button></section>
 </div>;
}
export default Settings;
