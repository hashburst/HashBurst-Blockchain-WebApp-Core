import { useState } from 'react';

export type Language = 'en' | 'it';

export const text = {
  en: {
    dashboard:'Dashboard', download:'Download', install:'Install a Node', mainnet:'Mainnet',
    testnet:'Testnet', api:'API', wallet:'Wallet', network:'P2P Network', settings:'Settings',
    online:'Online', offline:'Offline', refresh:'Refresh', updated:'Updated',
    connecting:'Connecting to public nodes...', cached:'Live network data are unavailable. Locally cached data are displayed.',
    height:'Block Height', peers:'Peers', tps:'TPS', chain:'Chain ID', version:'Version',
    blocks:'Recent Blocks', transactions:'Recent Transactions', miner:'Miner', time:'Time',
    from:'From', to:'To', value:'Value', status:'Status',
    networkNote:'Network data are requested from the configured HashBurst public API. Cached data may be displayed during a temporary connection failure.',
    localDb:'Local database', dbInit:'Initializing local database...',
    dbError:'The local database cannot be opened.',
    dbHelp:'Use a standard browser window with IndexedDB enabled and sufficient local storage.',
    noWallet:'No wallet is selected.', openWallet:'Open Wallet',
    welcome:'HashBurst Wallet', welcomeText:'Create a local wallet to sign user transactions. Private keys remain on this device.',
    createWallet:'Create Wallet', lock:'Lock',
    footer:'HashBurst Blockchain Platform v2.0 All private keys must be only on your device · No cloud · No Custodial',
    localSettings:'Local Settings', nodeConfig:'Node Configuration', primaryNode:'Primary node URL',
    save:'Save', testConnection:'Test connection', saved:'Saved', backup:'Backup and Restore',
    backupText:'Export encrypted wallet data and local settings to a file stored on this device.',
    exportBackup:'Export backup', importBackup:'Import backup', localData:'Local Data Reset',
    resetText:'This operation removes local wallets, settings and cache from this browser. Blockchain balances are not modified. Restore access requires a valid private-key backup.',
    reset:'Reset local data', resetConfirm:'Remove all local wallets, settings and cache from this browser?',
    exportError:'Data export failed.', importError:'Invalid backup file.', loading:'Loading...'
  },
  it: {
    dashboard:'Dashboard', download:'Download', install:'Installa un nodo', mainnet:'Mainnet',
    testnet:'Testnet', api:'API', wallet:'Wallet', network:'Rete P2P', settings:'Impostazioni',
    online:'Online', offline:'Offline', refresh:'Aggiorna', updated:'Aggiornato',
    connecting:'Connessione ai nodi pubblici...', cached:'I dati live della rete non sono disponibili. Sono mostrati i dati presenti nella cache locale.',
    height:'Altezza blocco', peers:'Peer', tps:'TPS', chain:'Chain ID', version:'Versione',
    blocks:'Blocchi recenti', transactions:'Transazioni recenti', miner:'Miner', time:'Ora',
    from:'Da', to:'A', value:'Valore', status:'Stato',
    networkNote:'I dati di rete sono richiesti alla API pubblica HashBurst configurata. In caso di interruzione temporanea possono essere mostrati dati presenti nella cache locale.',
    localDb:'Database locale', dbInit:'Inizializzazione database locale...',
    dbError:'Il database locale non può essere aperto.',
    dbHelp:'Usa una finestra standard del browser con IndexedDB abilitato e spazio locale disponibile.',
    noWallet:'Nessun wallet selezionato.', openWallet:'Apri Wallet',
    welcome:'HashBurst Wallet', welcomeText:'Crea un wallet locale per firmare le transazioni utente. Le chiavi private restano su questo dispositivo.',
    createWallet:'Crea Wallet', lock:'Blocca',
    footer:'HashBurst Blockchain Platform v2.0 Tutte le chiavi private devono rimanere solo sul tuo dispositivo · No cloud · No Custodial',
    localSettings:'Impostazioni locali', nodeConfig:'Configurazione nodo', primaryNode:'URL nodo primario',
    save:'Salva', testConnection:'Test connessione', saved:'Salvato', backup:'Backup e ripristino',
    backupText:'Esporta wallet cifrati e impostazioni locali in un file salvato su questo dispositivo.',
    exportBackup:'Esporta backup', importBackup:'Importa backup', localData:'Reset dati locali',
    resetText:'Questa operazione rimuove wallet, impostazioni e cache locali dal browser. I saldi blockchain non vengono modificati. Per ripristinare l accesso serve un backup valido della chiave privata.',
    reset:'Reset dati locali', resetConfirm:'Rimuovere wallet, impostazioni e cache locali da questo browser?',
    exportError:'Esportazione dati non riuscita.', importError:'File di backup non valido.', loading:'Caricamento...'
  }
} as const;

export function useLanguage() {
  const [language,setLanguage] = useState<Language>(() => {
    const saved=localStorage.getItem('hashburst_language');
    return saved === 'it' ? 'it' : 'en';
  });
  const changeLanguage=(next:Language)=>{ localStorage.setItem('hashburst_language',next); setLanguage(next); };
  return { language, changeLanguage, t:text[language] };
}
