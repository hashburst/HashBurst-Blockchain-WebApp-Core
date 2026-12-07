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
  docsEN: 'https://github.com/hashburst/node-installer/blob/main/docs/operations/HASHBURST-OFFICIAL-DOCUMENTATION-INDEX-EN.md',
  docsIT: 'https://github.com/hashburst/node-installer/blob/main/docs/operations/HASHBURST-OFFICIAL-DOCUMENTATION-INDEX-IT.md',
  apiGuideEN: 'https://github.com/hashburst/node-installer/blob/main/docs/operations/HASHBURST-API-WEB3-GUIDE-EN.md',
  apiGuideIT: 'https://github.com/hashburst/node-installer/blob/main/docs/operations/HASHBURST-API-WEB3-GUIDE-IT.md',
};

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
}: {
  name: string;
  native: string;
  evm: string;
  asset: string;
  httpsRpc: string;
  wssRpc: string;
  purpose: string;
}) {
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
        <dt style={{ color: '#808B96' }}>Native chain ID</dt>
        <dd style={{ margin: 0 }}>{native}</dd>

        <dt style={{ color: '#808B96' }}>EVM chain ID</dt>
        <dd style={{ margin: 0 }}>{evm}</dd>
        <dt style={{ color: '#808B96' }}>Native asset</dt>
        <dd style={{ margin: 0 }}>{asset}</dd>
        <dt style={{ color: '#808B96' }}>HTTPS JSON-RPC</dt>
        <dd style={{ margin: 0, overflowWrap: 'anywhere' }}>{httpsRpc}</dd>
        <dt style={{ color: '#808B96' }}>WSS JSON-RPC</dt>
        <dd style={{ margin: 0, overflowWrap: 'anywhere' }}>{wssRpc}</dd>
      </dl>

      <div style={{ marginTop: 16 }}>
        <ExternalLink href={PUBLIC.explorer}>
          Public API Site
        </ExternalLink>

        <ExternalLink href={PUBLIC.apiDocs}>
          API Documentation
        </ExternalLink>
      </div>
    </div>
  );
}

export function PublicReleaseSurface({
  section, language: _language = 'en',
}: {
  section: PublicSection;
  language?: Language;
}) {
  return (
    <div style={{ padding: 24, maxWidth: 1040 }}>
      {section === 'download' && (
        <>
          <h2 style={{ color: '#2E86C1' }}>
            Download HashBurst Node Installer
          </h2>

          <p style={{ color: '#AED6F1', maxWidth: 820 }}>
            The authoritative public distribution is the official HashBurst
            Node Installer GitHub Release. Verify release provenance and
            SHA-256 checksums before installation.
          </p>

          <div style={card}>
            <h3 style={{ marginTop: 0 }}>
              Node Installer {RELEASE.version}
            </h3>

            <p>
              <strong>Release commit:</strong>{' '}
              <code>{RELEASE.commit}</code>
            </p>

            <ExternalLink href={RELEASE.page}>
              Official GitHub Release
            </ExternalLink>

            <ExternalLink href={RELEASE.checksums}>
              SHA-256 Checksums
            </ExternalLink>

            <ExternalLink href={RELEASE.provenance}>
              Release Provenance
            </ExternalLink>

            <ExternalLink href={RELEASE.manifest}>
              Release Manifest
            </ExternalLink>

            <ExternalLink href={RELEASE.assetChecksums}>
              Release Asset Digests
            </ExternalLink>
          </div>

          <div style={{ ...card, marginTop: 16 }}>
            <h3 style={{ marginTop: 0 }}>Platform support</h3>

            <p style={{ color: '#AED6F1' }}>
              Use only environments explicitly documented by the release.
              The production installation path is Linux. Running the Linux
              installer through a virtual machine, compatibility subsystem
              or container does not establish native Windows or macOS
              support.
            </p>
          </div>
        </>
      )}

      {section === 'install' && (
        <>
          <h2 style={{ color: '#2E86C1' }}>Install a Node</h2>

          <div style={card}>
            <ol style={{ lineHeight: 1.8, color: '#ECF0F1' }}>
              <li>
                Obtain {RELEASE.version} from the official GitHub Release.
              </li>
              <li>
                Download the published manifest, provenance and SHA-256
                checksum files.
              </li>
              <li>
                Verify every required artifact before installation.
              </li>
              <li>
                Install only the verified release package.
              </li>
              <li>
                Supply the authorized node-specific configuration.
              </li>
              <li>
                Activate the service only after configuration validation
                succeeds.
              </li>
              <li>
                Wait for authoritative healthy state; process startup alone
                is not node readiness.
              </li>
            </ol>

            <Code>
              sha256sum -c SHA256SUMS-v2.2.0.txt
            </Code>

            <p style={{ color: '#F39C12' }}>
              Stop if any digest differs. Do not copy another node's
              identity, network authority data or private keys.
            </p>

            <ExternalLink href={RELEASE.page}>
              Get {RELEASE.version}
            </ExternalLink>

            <ExternalLink href={RELEASE.installGuide}>
              Installation and Verification Guide
            </ExternalLink>
          </div>
        </>
      )}

      {section === 'mainnet' && (
        <>
          <h2 style={{ color: '#2E86C1' }}>HashBurst Mainnet</h2>

          <NetworkCard
            name="Mainnet"
            native={NETWORKS.mainnet.native}
            evm={NETWORKS.mainnet.evm}
            asset={NETWORKS.mainnet.asset}
            httpsRpc={NETWORKS.mainnet.httpsRpc}
            wssRpc={NETWORKS.mainnet.wssRpc}
            purpose="Production HashBurst HVM network. Use HBT, the canonical public RPC profile and verified production release artifacts."
          />
        </>
      )}

      {section === 'testnet' && (
        <>
          <h2 style={{ color: '#2E86C1' }}>HashBurst Testnet</h2>

          <NetworkCard
            name="Testnet"
            native={NETWORKS.testnet.native}
            evm={NETWORKS.testnet.evm}
            asset={NETWORKS.testnet.asset}
            httpsRpc={NETWORKS.testnet.httpsRpc}
            wssRpc={NETWORKS.testnet.wssRpc}
            purpose="Public testing network using tHBT. Keep Testnet configuration and identities separate from Mainnet."
          />
        </>
      )}

      {section === 'api' && (
        <>
          <h2 style={{ color: '#2E86C1' }}>
            Public API and Web3
          </h2>

          <p style={{ color: '#AED6F1', maxWidth: 820 }}>
            Public blockchain interfaces are published through
            blockchainapi.one. Administrative interfaces, private
            credentials and validator control endpoints are not part of
            the public API surface.
          </p>

          <div style={card}>
            <ExternalLink href={PUBLIC.explorer}>
              Public API Site
            </ExternalLink>

            <ExternalLink href={PUBLIC.apiDocs}>
              API Documentation
            </ExternalLink>

            <ExternalLink href={PUBLIC.apiRoot}>
              Machine-readable API
            </ExternalLink>
            <ExternalLink href={PUBLIC.apiGuideEN}>API/Web3 Guide - EN</ExternalLink>
            <ExternalLink href={PUBLIC.apiGuideIT}>API/Web3 Guide - IT</ExternalLink>
          </div>
          <div style={{ ...card, marginTop: 16 }}>
            <h3 style={{ marginTop: 0 }}>Official documentation</h3>
            <ExternalLink href={PUBLIC.docsEN}>Official Documentation - EN</ExternalLink>
            <ExternalLink href={PUBLIC.docsIT}>Official Documentation - IT</ExternalLink>
          </div>
          <div style={{ ...card, marginTop: 16 }}>
            <h3 style={{ marginTop: 0 }}>Public Web3 security boundary</h3>
            <ul style={{ lineHeight: 1.8, color: '#AED6F1' }}>
              <li>User transaction signing is client-side.</li>
              <li>User private keys are not sent to the public RPC service.</li>
              <li>Founder keys are not used for user wallet operations.</li>
              <li>Validator keys are not used for user wallet operations.</li>
              <li>Administrative private-key signing APIs are not public.</li>
            </ul>
          </div>
        </>
      )}
    </div>
  );
}

export default PublicReleaseSurface;
