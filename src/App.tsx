import { useEffect, useState } from 'react';
import { WalletManager } from './components/WalletManager';
import { NetworkStatus } from './components/NetworkStatus';
import { PublicReleaseSurface } from './components/PublicReleaseSurface';
import { PersonalIdentity } from './components/PersonalIdentity';
import { Settings } from './components/Settings';
import { useWallets } from './hooks/useWallets';
import { openDB, networkCache } from './lib/localStore';
import { useLanguage, type Language } from './lib/i18n';

type Tab='dashboard'|'download'|'install'|'mainnet'|'testnet'|'api'|'wallet'|'identity'|'network'|'settings';

export default function App(){
  const [tab,setTab]=useState<Tab>('dashboard');
  const [dbReady,setDbReady]=useState(false);
  const [dbError,setDbError]=useState('');
  const walletCtx=useWallets();
  const {language,changeLanguage,t}=useLanguage();

  useEffect(()=>{ openDB().then(()=>{networkCache.purgeExpired();setDbReady(true);}).catch(e=>setDbError(String(e?.message || e))); },[]);

  if(dbError) return <div className="hb-shell hb-message"><h2>{t.dbError}</h2><p>{t.dbHelp}</p></div>;
  if(!dbReady) return <div className="hb-shell hb-message">{t.dbInit}</div>;

  const tabs:Array<{id:Tab;label:string}>=[
    {id:'dashboard',label:t.dashboard},{id:'download',label:t.download},{id:'install',label:t.install},
    {id:'mainnet',label:t.mainnet},{id:'testnet',label:t.testnet},{id:'api',label:t.api},
    {id:'wallet',label:t.wallet},{id:'identity',label:language==='it'?'Identità':'Identity'},{id:'network',label:t.network},{id:'settings',label:t.settings}
  ];

  return <div className="hb-app">
    <header className="hb-header">
      <div><strong className="hb-brand">HashBurst</strong><span className="hb-subtitle">Blockchain Platform</span></div>
      <div className="hb-header-actions">
        <LanguageSwitch language={language} changeLanguage={changeLanguage}/>
        {walletCtx.activeWallet && <div className="hb-wallet-summary"><span>{walletCtx.activeWallet.name}</span><code>{walletCtx.activeWallet.balance?.toFixed(4) ?? 'N/A'} HBT</code></div>}
        {walletCtx.unlockedKey && <button className="hb-button hb-button-danger" onClick={walletCtx.lock}>{t.lock}</button>}
      </div>
    </header>

    {!walletCtx.activeWallet && !['wallet','identity','settings','dashboard'].includes(tab) &&
      <div className="hb-notice">{t.noWallet} <button className="hb-text-button" onClick={()=>setTab('wallet')}>{t.openWallet}</button></div>}

    <nav className="hb-nav">{tabs.map(x=><button key={x.id} onClick={()=>setTab(x.id)} className={tab===x.id?'active':''}>{x.label}</button>)}</nav>

    <main>
      {tab==='dashboard' && <><NetworkStatus language={language}/>{walletCtx.wallets.length===0 &&
        <section className="hb-panel hb-welcome"><h3>{t.welcome}</h3><p>{t.welcomeText}</p><button className="hb-button" onClick={()=>setTab('wallet')}>{t.createWallet}</button></section>}</>}
      {(['download','install','mainnet','testnet','api'] as Tab[]).includes(tab) && <PublicReleaseSurface section={tab as 'download'|'install'|'mainnet'|'testnet'|'api'} language={language}/>}
      {tab==='wallet' && <WalletManager onWalletSelect={walletCtx.setActiveWallet}/>}
      {tab==='identity' && <PersonalIdentity language={language}/>}
      {tab==='network' && <NetworkStatus language={language}/>}
      {tab==='settings' && <Settings language={language}/>}
    </main>
    <footer className="hb-footer">{t.footer}</footer>
  </div>;
}

function LanguageSwitch({language,changeLanguage}:{language:Language;changeLanguage:(l:Language)=>void}){
  return <div className="hb-language" aria-label="Language">
    <button className={language==='en'?'active':''} onClick={()=>changeLanguage('en')}>EN</button>
    <button className={language==='it'?'active':''} onClick={()=>changeLanguage('it')}>IT</button>
  </div>;
}
