# HashBurst WebApp Core

## Release references

[WebApp Core v2.0.0](https://github.com/hashburst/HashBurst-Blockchain-WebApp-Core/releases/tag/v2.0.0) · [Node Installer v2.2.3](https://github.com/hashburst/node-installer/releases/tag/v2.2.3) · [Installation and verification](https://github.com/hashburst/node-installer/blob/v2.2.3/docs/operations/INSTALLER-v2.2.3-PRODUCTIVE.md)

The web interface displays network data. Validator admission is independent of the UI. Installer v2.2.3 starts the HVM observer and Web3 after explicit activation. Mining stays off. Earlier v2.2.2 instructions apply only to isolated field tests.


HashBurst WebApp Core is the public browser application for the HashBurst blockchain ecosystem. Historical deployment topology, raw node addresses, internal ports and obsolete deployment procedures are not current public network configuration.

## Current HVM public profile

### Mainnet

| Parameter | Value |
|---|---|
| Network | HashBurst HVM Mainnet |
| Chain ID | `4735489` |
| EVM chain ID | `0x484201` |
| Native asset | `HBT` |
| HTTPS JSON-RPC | `https://blockchainapi.one/api/hashburst/hvm/mainnet/evm` |
| WSS JSON-RPC | `wss://blockchainapi.one/api/hashburst/hvm/mainnet/evm/ws` |

### Testnet

| Parameter | Value |
|---|---|
| Network | HashBurst HVM Testnet |
| Chain ID | `4735490` |
| EVM chain ID | `0x484202` |
| Native asset | `tHBT` |
| HTTPS JSON-RPC | `https://blockchainapi.one/api/hashburst/hvm/testnet/evm` |
| WSS JSON-RPC | `wss://blockchainapi.one/api/hashburst/hvm/testnet/evm/ws` |

Legacy Chain ID `1337` is historical only. It is not the current HVM Mainnet Chain ID.

## Public interface boundary

- Application REST API: `https://hashburst.io/api`
- HVM Mainnet JSON-RPC: `https://blockchainapi.one/api/hashburst/hvm/mainnet/evm`

The REST API and EVM JSON-RPC endpoint are distinct interfaces.

## Wallet and Web3 security

- wallet key generation and transaction signing occur client-side;
- private keys remain on the user's device and persistent local wallet material is encrypted;
- founder and validator keys are not used for user wallet operations;
- administrative private-key signing APIs are not public.

## Node Installer

The signed [Node Installer v2.2.2](https://github.com/hashburst/node-installer/releases/tag/v2.2.2) supports isolated field tests. Download the 11 assets together, check the pinned source commit and release key, and verify both Ed25519 signatures and archive digests before extraction.

Installation and verification guides · [English](https://github.com/hashburst/node-installer/blob/v2.2.2/docs/operations/INSTALLER-v2.2.2-EN.md) · [Italiano](https://github.com/hashburst/node-installer/blob/v2.2.2/docs/operations/INSTALLER-v2.2.2-IT.md)

## Official documentation

- EN index: https://github.com/hashburst/node-installer/blob/main/docs/operations/HASHBURST-OFFICIAL-DOCUMENTATION-INDEX-EN.md
- IT index: https://github.com/hashburst/node-installer/blob/main/docs/operations/HASHBURST-OFFICIAL-DOCUMENTATION-INDEX-IT.md
- API/Web3 EN: https://github.com/hashburst/node-installer/blob/main/docs/operations/HASHBURST-API-WEB3-GUIDE-EN.md
- API/Web3 IT: https://github.com/hashburst/node-installer/blob/main/docs/operations/HASHBURST-API-WEB3-GUIDE-IT.md
- Mainnet/Testnet EN: https://github.com/hashburst/node-installer/blob/main/docs/operations/HASHBURST-MAINNET-TESTNET-GUIDE-EN.md
- Mainnet/Testnet IT: https://github.com/hashburst/node-installer/blob/main/docs/operations/HASHBURST-MAINNET-TESTNET-GUIDE-IT.md

The canonical IT/EN set covers Deployment & Operations, Release Verification & Provenance, Secure Signing & Keystore Handling, Mainnet/Testnet, Node Installer, API/Web3 and Repository Architecture.

## Environment configuration

```text
VITE_HASHBURST_NODE_PRIMARY=https://hashburst.io/api
VITE_HASHBURST_NODES_FALLBACK=https://hashburst.io/api
VITE_HVM_ENDPOINT=https://blockchainapi.one/api/hashburst/hvm/mainnet/evm
VITE_CHAIN_ID=4735489
VITE_NETWORK_NAME=HashBurst Mainnet
```

## Build verification

```bash
npm run typecheck
npm run build
```

## Repository boundary

This repository is the browser/client application. It is not the protocol authority or authoritative production node installer. Historical deployment files may remain for traceability, but raw node addresses, internal ports, historical topology and obsolete deployment procedures are not current public HVM configuration.

**HVM Mainnet:** `4735489` / `0x484201` / `HBT`

**HVM Testnet:** `4735490` / `0x484202` / `tHBT`


## Public Web3 participation boundary

`https://hashburst.io/web3/` is the public browser client. A user may use the local-first HashBurst wallet or an EVM-compatible external wallet; an external wallet is optional.

Wallet identity, node identity and validator/infrastructure identity are separate cryptographic domains. Connecting a wallet does not enroll or federate the user's computer and does not create validator authority.

Node participation is an explicit workflow. Installation, enrollment, federation, full-node and validator procedures are governed by the canonical Node Installer and official operations documentation:

- EN: https://github.com/hashburst/node-installer/blob/main/docs/operations/HASHBURST-OFFICIAL-DOCUMENTATION-INDEX-EN.md
- IT: https://github.com/hashburst/node-installer/blob/main/docs/operations/HASHBURST-OFFICIAL-DOCUMENTATION-INDEX-IT.md

Historical deployment bundles, raw fleet topology and cloud-database registration procedures are not part of this WebApp repository's current public operational contract.
