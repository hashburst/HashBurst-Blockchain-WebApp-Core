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

## Local transfer preparation (LF02)

The offline adapter accepts only a sanitized single-person transfer object
(`profile`, `type`, `wallets`), not a registration list or legacy credentials.
License scope and supported wallet references are preserved, including ordered
lists and duplicates. Lexical filtering is not wallet ownership or proof that
references are public; the transfer must be reviewed before import.

The local request commits to the Foundation subject, worker ID, high-entropy
unissued credential candidate and nonce-scoped transfer digest. The request
and transfer are private artifacts. An independently supplied trust policy
pins the existing Foundation acceptance certificate issuer and a separate
preview-binding issuer, approved terms and language. The new preview binding
format is not an existing production issuer contract. Both Ed25519 signatures,
subject, candidate, scope digest, serial, nonce, expiry and disabled activation
and payout-change flags must match before encryption. No raw legacy key or
password is imported. The encrypted migration record is inserted separately
and atomically under the existing vault, with no overwrite; the old HIK, vault,
wallets and settings remain unchanged. The archive is recoverable by the
same identity, but offline signature verification cannot prove current
revocation, production account ownership, or a globally single-use migration.
Those remain separate authorized gates. No network calls, payout changes,
credential activation, IPFS upload or central account deletion are performed.

The migration tests use a synthetic issuer from the pinned Python Foundation
implementation and a distinct synthetic migration signer. Browser CI runs the
built WebApp with real Chromium in desktop and mobile-emulated contexts,
not a physical mobile device; test requests to non-local origins are blocked.

In the Identity tab, use Local transfer (preview) after creating or restoring
the personal vault. The private request can be exchanged out of band with
an authorized issuer. Import the reviewed transfer again plus a proof file
containing `certificate` and `binding` and a separately verified trust
policy (`foundationIssuer`, `migrationIssuer`, `language`, `termsSha256`).
The application does not supply production pins or certify the provenance
of a user-selected trust file. Export the resulting encrypted .hbmove
archive separately from .hbvault; restoring it to the same personal
identity recovers a local preview only and does not revalidate live status.
