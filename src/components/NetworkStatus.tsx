import { useNetwork } from '../hooks/useNetwork';
import { text, type Language } from '../lib/i18n';

export function NetworkStatus({language='en'}:{language?:Language}){
  const t=text[language];
  const {status,blocks,transactions,loading,error,isOnline,lastUpdated,refresh}=useNetwork();
  const locale=language==='it'?'it-IT':'en-GB';
  const fmt=(n?:number)=>n?.toLocaleString(locale) ?? 'N/A';
  const fmtTime=(ts?:number)=>ts?new Date(ts*1000).toLocaleTimeString(locale):'N/A';

  return <div className="hb-content">
    <div className="hb-section-header"><h2>HashBurst Network</h2><div className="hb-status-row">
      <span className={isOnline?'hb-status online':'hb-status offline'}>{isOnline?t.online:t.offline}</span>
      {lastUpdated && <span className="hb-muted">{t.updated}: {lastUpdated.toLocaleTimeString(locale)}</span>}
      <button className="hb-button hb-button-small" onClick={refresh}>{t.refresh}</button>
    </div></div>
    {error && !loading && <div className="hb-alert">{t.cached}</div>}
    {loading && <p className="hb-muted">{t.connecting}</p>}
    {status && <div className="hb-grid">{[
      [t.height,fmt(status.blockHeight)],[t.peers,fmt(status.peers)],[t.tps,fmt(status.tps)],[t.chain,String(status.chainId)],[status.version==='HashBurst/HVM-Network/EVM-Cancun'?'v1.0.1':t.version,status.version==='HashBurst/HVM-Network/EVM-Cancun'?'HVM-Network':status.version]
    ].map(([label,value])=><div className="hb-card" key={label}><strong>{value}</strong><span>{label}</span></div>)}</div>}
    {blocks.length>0 && <section><h3>{t.blocks}</h3><div className="hb-table-wrap"><table><thead><tr>{['#','Hash',t.miner,'TX',t.time].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>
      {blocks.map(b=><tr key={b.hash}><td>{fmt(b.number)}</td><td><code>{b.hash.slice(0,12)}...</code></td><td><code>{b.miner.slice(0,10)}...</code></td><td>{fmt(b.transactions)}</td><td>{fmtTime(b.timestamp)}</td></tr>)}
    </tbody></table></div></section>}
    {transactions.length>0 && <section><h3>{t.transactions}</h3><div className="hb-table-wrap"><table><thead><tr>{['Hash',t.from,t.to,t.value,t.status].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>
      {transactions.slice(0,10).map(tx=><tr key={tx.hash}><td><code>{tx.hash.slice(0,10)}...</code></td><td><code>{tx.from.slice(0,10)}...</code></td><td><code>{tx.to.slice(0,10)}...</code></td><td>{tx.value} HBT</td><td>{tx.status}</td></tr>)}
    </tbody></table></div></section>}
    <div className="hb-note">{t.networkNote}</div>
  </div>;
}
export default NetworkStatus;
