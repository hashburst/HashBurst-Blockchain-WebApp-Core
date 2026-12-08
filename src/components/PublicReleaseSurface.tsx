import React from 'react';
import type { Language } from '../lib/i18n';

type PublicSection = 'download' | 'install' | 'mainnet' | 'testnet' | 'api';

const RELEASE = {
  version: 'v2.2.0',
  commit: '6a53ee0cfe6a5b24ed26312739bc936d6463b6b4',
  page: 'https://github.com/hashburst/node-installer/releases/tag/v2.2.0',
  checksums:
    'https://github.com/hashburst/node-installer/releases/download/v2.2.0/SHA256SUMS-v2.2.0.txt',
  provenance:
    'https://github.com/hashburst/node-installer/releases/download/v2.2.0/RELEASE-PROVENANCE-v2.2.0.txt',
  manifest:
    'https://github.com/hashburst/node-installer/releases/download/v2.2.0/RELEASE-MANIFEST-v2.2.0.txt',
  assetChecksums:
    'https://github.com/hashburst/node-installer/releases/download/v2.2.0/RELEASE-ASSETS-SHA256-v2.2.0.txt',
  installGuide:
    'https://github.com/hashburst/node-installer/blob/v2.2.0/docs/INSTALL-v2.2.0.md',
};

const NETWORKS = {
  mainnet: {
    native: '4735489',
    evm: '0x484201',
    asset: 'HBT',
    httpsRpc: 'https://blockchainapi.one/api/hashburst/hvm/mainnet/evm',
    wssRpc: 'wss://blockchainapi.one/api/hashburst/hvm/mainnet/evm/ws',
  },
  testnet: {
    native: '4735490',
    evm: '0x484202',
    asset: 'tHBT',
    httpsRpc: 'https://blockchainapi.one/api/hashburst/hvm/testnet/evm',
    wssRpc: 'wss://blockchainapi.one/api/hashburst/hvm/testnet/evm/ws',
  },
};

const PUBLIC = {
  explorer: 'https://blockchainapi.one/',
  apiDocs: 'https://blockchainapi.one/hashburst/api/',
  apiRoot: 'https://blockchainapi.one/api/hashburst/',
  docsEN:
    'https://github.com/hashburst/node-installer/blob/main/docs/operations/HASHBURST-OFFICIAL-DOCUMENTATION-INDEX-EN.md',
  docsIT:
    'https://github.com/hashburst/node-installer/blob/main/docs/operations/HASHBURST-OFFICIAL-DOCUMENTATION-INDEX-IT.md',
  apiGuideEN:
    'https://github.com/hashburst/node-installer/blob/main/docs/operations/HASHBURST-API-WEB3-GUIDE-EN.md',
  apiGuideIT:
    'https://github.com/hashburst/node-installer/blob/main/docs/operations/HASHBURST-API-WEB3-GUIDE-IT.md',
};

const copy = {
  en: {
    downloadTitle: 'Download HashBurst Node Installer',
    downloadIntro:
      'The authoritative public distribution is the official HashBurst Node Installer GitHub Release. Verify release provenance and SHA-256 checksums before installation.',
    releaseCommit: 'Release commit:',
    officialRelease: 'Official GitHub Release',
    checksums: 'SHA-256 Checksums',
    provenance: 'Release Provenance',
    manifest: 'Release Manifest',
    assetDigests: 'Release Asset Digests',
    platformSupport: 'Platform support',
    platformText:
      'Use only environments explicitly documented by the release. The production installation path is Linux. Running the Linux installer through a virtual machine, compatibility subsystem or container does not establish native Windows or macOS support.',

    installTitle: 'Install a Node',
    installSteps: [
      'Obtain v2.2.0 from the official GitHub Release.',
      'Download the published manifest, provenance and SHA-256 checksum files.',
      'Verify every required artifact before installation.',
      'Install only the verified release package.',
      'Supply the authorized node-specific configuration.',
      'Activate the service only after configuration validation succeeds.',
      'Wait for authoritative healthy state; process startup alone is not node readiness.',
    ],
    stop:
      "Stop if any digest differs. Do not copy another node's identity, network authority data or private keys.",
    getRelease: 'Get v2.2.0',
    installGuide: 'Installation and Verification Guide',

    mainnetTitle: 'HashBurst Mainnet',
    mainnetPurpose:
      'Production HashBurst HVM network. Use HBT, the canonical public RPC profile and verified production release artifacts.',

    testnetTitle: 'HashBurst Testnet',
    testnetPurpose:
      'Public testing network using tHBT. Keep Testnet configuration and identities separate from Mainnet.',

    nativeChain: 'Native chain ID',
    evmChain: 'EVM chain ID',
    nativeAsset: 'Native asset',
    publicApiSite: 'Public API Site',
    apiDocumentation: 'API Documentation',

    apiTitle: 'Public API and Web3',
    apiIntro:
      'Public blockchain interfaces are published through blockchainapi.one. Administrative interfaces, private credentials and validator control endpoints are not part of the public API surface.',
    machineApi: 'Machine-readable API',
    officialDocs: 'Official documentation',
    securityBoundary: 'Public Web3 security boundary',
    security: [
      'User transaction signing is client-side.',
      'User private keys are not sent to the public RPC service.',
      'Founder keys are not used for user wallet operations.',
      'Validator keys are not used for user wallet operations.',
      'Administrative private-key signing APIs are not public.',
    ],
  },

  it: {
    downloadTitle: 'Scarica HashBurst Node Installer',
    downloadIntro:
      'La distribuzione pubblica autorevole è la Release GitHub ufficiale di HashBurst Node Installer. Verifica la provenienza della release e i checksum SHA-256 prima dell installazione.',
    releaseCommit: 'Commit della release:',
    officialRelease: 'Release GitHub ufficiale',
    checksums: 'Checksum SHA-256',
    provenance: 'Provenienza della release',
    manifest: 'Manifest della release',
    assetDigests: 'Digest degli artifact della release',
    platformSupport: 'Piattaforme supportate',
    platformText:
      'Utilizza esclusivamente gli ambienti documentati esplicitamente dalla release. Il percorso di installazione di produzione è Linux. Eseguire l installer Linux tramite macchina virtuale, sottosistema di compatibilità o container non costituisce supporto nativo per Windows o macOS.',

    installTitle: 'Installa un nodo',
    installSteps: [
      'Ottieni la versione v2.2.0 dalla Release GitHub ufficiale.',
      'Scarica i file pubblicati di manifest, provenienza e checksum SHA-256.',
      'Verifica tutti gli artifact richiesti prima dell installazione.',
      'Installa esclusivamente il pacchetto di release verificato.',
      'Fornisci la configurazione autorizzata specifica del nodo.',
      'Attiva il servizio soltanto dopo che la validazione della configurazione è stata completata con successo.',
      'Attendi lo stato healthy autorevole; il semplice avvio del processo non indica che il nodo sia pronto.',
    ],
    stop:
      'Interrompi la procedura se un digest non corrisponde. Non copiare l identità di un altro nodo, i dati di autorità della rete o le chiavi private.',
    getRelease: 'Ottieni v2.2.0',
    installGuide: 'Guida di installazione e verifica',

    mainnetTitle: 'HashBurst Mainnet',
    mainnetPurpose:
      'Rete HashBurst HVM di produzione. Utilizza HBT, il profilo RPC pubblico canonico e artifact di release di produzione verificati.',

    testnetTitle: 'HashBurst Testnet',
    testnetPurpose:
      'Rete pubblica di test che utilizza tHBT. Mantieni configurazioni e identità Testnet separate dalla Mainnet.',

    nativeChain: 'Chain ID nativo',
    evmChain: 'Chain ID EVM',
    nativeAsset: 'Asset nativo',
    publicApiSite: 'Sito API pubbliche',
    apiDocumentation: 'Documentazione API',

    apiTitle: 'API pubbliche e Web3',
    apiIntro:
      'Le interfacce blockchain pubbliche sono pubblicate tramite blockchainapi.one. Le interfacce amministrative, le credenziali private e gli endpoint di controllo dei validator non fanno parte della superficie API pubblica.',
    machineApi: 'API machine-readable',
    officialDocs: 'Documentazione ufficiale',
    securityBoundary: 'Perimetro di sicurezza Web3 pubblico',
    security: [
      'La firma delle transazioni utente avviene lato client.',
      'Le chiavi private degli utenti non vengono inviate al servizio RPC pubblico.',
      'Le chiavi founder non vengono utilizzate per le operazioni dei wallet utente.',
      'Le chiavi validator non vengono utilizzate per le operazioni dei wallet utente.',
      'Le API amministrative di firma con chiavi private non sono pubbliche.',
    ],
  },
} as const;

const card: React.CSSProperties = {
  background: '#1A2634',
  border: '1px solid #2E86C1',
  borderRadius: 8,
  padding: 20,
};

const linkButton: React.CSSProperties = {
  display: 'inline-block',
  background: '#2E86C1',
  color: '#fff',
  textDecoration: 'none',
  padding: '9px 14px',
  borderRadius: 5,
  marginRight: 8,
  marginBottom: 8,
};

function ExternalLink({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      style={linkButton}
    >
      {children}
    </a>
  );
}

function Code({ children }: { children: React.ReactNode }) {
  return (
    <pre
      style={{
        background: '#0D1117',
        border: '1px solid #2C3E50',
        borderRadius: 6,
        padding: 14,
        overflowX: 'auto',
        color: '#AED6F1',
        whiteSpace: 'pre-wrap',
      }}
    >
      {children}
    </pre>
  );
}

function NetworkCard({
  name,
  native,
  evm,
  asset,
  httpsRpc,
  wssRpc,
  purpose,
  language,
}: {
  name: string;
  native: string;
  evm: string;
  asset: string;
  httpsRpc: string;
  wssRpc: string;
  purpose: string;
  language: Language;
}) {
  const t = copy[language];

  return (
    <div style={card}>
      <h3 style={{ color: '#2E86C1', marginTop: 0 }}>{name}</h3>

      <p style={{ color: '#AED6F1' }}>{purpose}</p>

      <dl
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(150px, 220px) 1fr',
          gap: '8px 14px',
          fontSize: 13,
        }}
      >
        <dt style={{ color: '#808B96' }}>{t.nativeChain}</dt>
        <dd style={{ margin: 0 }}>{native}</dd>

        <dt style={{ color: '#808B96' }}>{t.evmChain}</dt>
        <dd style={{ margin: 0 }}>{evm}</dd>

        <dt style={{ color: '#808B96' }}>{t.nativeAsset}</dt>
        <dd style={{ margin: 0 }}>{asset}</dd>

        <dt style={{ color: '#808B96' }}>HTTPS JSON-RPC</dt>
        <dd style={{ margin: 0, overflowWrap: 'anywhere' }}>{httpsRpc}</dd>

        <dt style={{ color: '#808B96' }}>WSS JSON-RPC</dt>
        <dd style={{ margin: 0, overflowWrap: 'anywhere' }}>{wssRpc}</dd>
      </dl>

      <div style={{ marginTop: 16 }}>
        <ExternalLink href={PUBLIC.explorer}>
          {t.publicApiSite}
        </ExternalLink>

        <ExternalLink href={PUBLIC.apiDocs}>
          {t.apiDocumentation}
        </ExternalLink>
      </div>
    </div>
  );
}

export function PublicReleaseSurface({
  section,
  language = 'en',
}: {
  section: PublicSection;
  language?: Language;
}) {
  const t = copy[language];

  return (
    <div style={{ padding: 24, maxWidth: 1040 }}>
      {section === 'download' && (
        <>
          <h2 style={{ color: '#2E86C1' }}>{t.downloadTitle}</h2>

          <p style={{ color: '#AED6F1', maxWidth: 820 }}>
            {t.downloadIntro}
          </p>

          <div style={card}>
            <h3 style={{ marginTop: 0 }}>
              Node Installer {RELEASE.version}
            </h3>

            <p>
              <strong>{t.releaseCommit}</strong>{' '}
              <code>{RELEASE.commit}</code>
            </p>

            <ExternalLink href={RELEASE.page}>
              {t.officialRelease}
            </ExternalLink>

            <ExternalLink href={RELEASE.checksums}>
              {t.checksums}
            </ExternalLink>

            <ExternalLink href={RELEASE.provenance}>
              {t.provenance}
            </ExternalLink>

            <ExternalLink href={RELEASE.manifest}>
              {t.manifest}
            </ExternalLink>

            <ExternalLink href={RELEASE.assetChecksums}>
              {t.assetDigests}
            </ExternalLink>
          </div>

          <div style={{ ...card, marginTop: 16 }}>
            <h3 style={{ marginTop: 0 }}>{t.platformSupport}</h3>

            <p style={{ color: '#AED6F1' }}>
              {t.platformText}
            </p>
          </div>
        </>
      )}

      {section === 'install' && (
        <>
          <h2 style={{ color: '#2E86C1' }}>{t.installTitle}</h2>

          <div style={card}>
            <ol style={{ lineHeight: 1.8, color: '#ECF0F1' }}>
              {t.installSteps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>

            <Code>sha256sum -c SHA256SUMS-v2.2.0.txt</Code>

            <p style={{ color: '#ECF0F1' }}>
              {t.stop}
            </p>

            <ExternalLink href={RELEASE.page}>
              {t.getRelease}
            </ExternalLink>

            <ExternalLink href={RELEASE.installGuide}>
              {t.installGuide}
            </ExternalLink>
          </div>
        </>
      )}

      {section === 'mainnet' && (
        <>
          <h2 style={{ color: '#2E86C1' }}>{t.mainnetTitle}</h2>

          <NetworkCard
            name="Mainnet"
            native={NETWORKS.mainnet.native}
            evm={NETWORKS.mainnet.evm}
            asset={NETWORKS.mainnet.asset}
            httpsRpc={NETWORKS.mainnet.httpsRpc}
            wssRpc={NETWORKS.mainnet.wssRpc}
            purpose={t.mainnetPurpose}
            language={language}
          />
        </>
      )}

      {section === 'testnet' && (
        <>
          <h2 style={{ color: '#2E86C1' }}>{t.testnetTitle}</h2>

          <NetworkCard
            name="Testnet"
            native={NETWORKS.testnet.native}
            evm={NETWORKS.testnet.evm}
            asset={NETWORKS.testnet.asset}
            httpsRpc={NETWORKS.testnet.httpsRpc}
            wssRpc={NETWORKS.testnet.wssRpc}
            purpose={t.testnetPurpose}
            language={language}
          />
        </>
      )}

      {section === 'api' && (
        <>
          <h2 style={{ color: '#2E86C1' }}>{t.apiTitle}</h2>

          <p style={{ color: '#AED6F1', maxWidth: 820 }}>
            {t.apiIntro}
          </p>

          <div style={card}>
            <ExternalLink href={PUBLIC.explorer}>
              {t.publicApiSite}
            </ExternalLink>

            <ExternalLink href={PUBLIC.apiDocs}>
              {t.apiDocumentation}
            </ExternalLink>

            <ExternalLink href={PUBLIC.apiRoot}>
              {t.machineApi}
            </ExternalLink>

            <ExternalLink href={PUBLIC.apiGuideEN}>
              API/Web3 Guide - EN
            </ExternalLink>

            <ExternalLink href={PUBLIC.apiGuideIT}>
              API/Web3 Guide - IT
            </ExternalLink>
          </div>

          <div style={{ ...card, marginTop: 16 }}>
            <h3 style={{ marginTop: 0 }}>{t.officialDocs}</h3>

            <ExternalLink href={PUBLIC.docsEN}>
              Official Documentation - EN
            </ExternalLink>

            <ExternalLink href={PUBLIC.docsIT}>
              Documentazione ufficiale - IT
            </ExternalLink>
          </div>

          <div style={{ ...card, marginTop: 16 }}>
            <h3 style={{ marginTop: 0 }}>{t.securityBoundary}</h3>

            <ul style={{ lineHeight: 1.8, color: '#AED6F1' }}>
              {t.security.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}

export default PublicReleaseSurface;
