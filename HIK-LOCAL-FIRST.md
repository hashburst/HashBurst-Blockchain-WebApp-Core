# HIK local-first preview

The Identity tab creates or imports an Installer HIK protocol-material preview v2
envelope and creates a separate personal vault envelope. Both are encrypted with
AES-256-GCM and Argon2id (64 MiB, 3 passes, 4 lanes, 32-byte key). The vault
contains a minimal optional profile, a private binding to the HIK Foundation
identity and a locally generated, unissued API-key candidate. It is not a
credential issuer or production account migration.

The user can export the encrypted HIK as .hbks and the combined encrypted
backup as .hbvault. Both must be authenticated and identity-bound before a new
local vault is inserted. Existing vaults cannot be silently overwritten; the
existing wallet database and wallet formats are unchanged. Import an existing
HIK instead of generating new keys when identity continuity is required.

The Foundation signing helper accepts only the existing enrollment challenge
contract, with the expected terms digest, language, subject and expiry. The
issuer remains responsible for authorization, one-time challenges and revocation.
No production service is invoked. Browser Ed25519 support is required for
signing; an unsupported browser fails closed. Passwords and decrypted content
are held transiently in application memory; JavaScript cannot guarantee erasure.
The separate IndexedDB contains only encrypted envelopes; browser storage is
origin-specific and may be cleared, so an external encrypted backup is essential.
IPFS publication, live legacy account migration, API credential issuance/revocation,
quota enforcement and runtime federation are outside this preview.

The test uses ephemeral synthetic identities and the pinned Python Installer
implementation, not a production registry. IndexedDB transaction tests use a
test-only implementation; real browser/mobile acceptance remains separate.
