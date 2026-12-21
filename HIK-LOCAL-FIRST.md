# HashBurst Identity Keystore local-first preview

The Identity tab creates or imports an Installer HashBurst Identity Keystore protocol-material preview v2
envelope and creates a separate personal vault envelope. Both are encrypted with
AES-256-GCM and Argon2id (64 MiB, 3 passes, 4 lanes, 32-byte key). The vault
contains a minimal optional profile, a private binding to the HashBurst Identity Keystore Foundation
identity and a locally generated, unissued API-key candidate. It is not a
credential issuer or production account migration.

The user can export the encrypted HashBurst Identity Keystore as .hbks and the combined encrypted
backup as .hbvault. Both must be authenticated and identity-bound before a new
local vault is inserted. Existing vaults cannot be silently overwritten; the
existing wallet database and wallet formats are unchanged. Import an existing
HashBurst Identity Keystore instead of generating new keys when identity continuity is required.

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
and atomically under the existing vault, with no overwrite; the old HashBurst Identity Keystore, vault,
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

## LF03 — isolated backup, individual transfer, storage preview

`tools/restore-legacy-backup.zsh BACKUP_DIR AGE_IDENTITY NEW_CONTAINER SOURCE_IMAGE_DIGEST`
is intended for a local Docker Desktop context. It checks the encrypted
capture manifest, restores to a fresh disconnected MySQL container using the
explicit source image digest, compares the count inventory, checks every base table and view using server-side CHECK TABLE through the existing mysql client,
disables networking, events and logging, sets super-read-only, and writes a
private restore receipt. The restored database is plaintext within Docker
storage and must stay on the operator's protected machine. A receipt is a
local operator assertion, not a signed production source attestation. Do not
reuse an unchecked failed container; preserve the capture and review the private log.
After observing SOURCE_RESTORE_INVENTORY=PASS, an explicit fifth argument
--resume-checked-import may recheck the same isolated image/container without
reimporting; absent that prior import evidence, do not use resume.

`tools/export-legacy-transfer.py` requires a matching private restore receipt,
capture digests, exact container/image identity, local Docker socket,
disconnected network, read-only MySQL policy, and count inventory. It reads
only the single operator-selected email and recognized license scope using
the existing users/ licenses_users/ licenses joins. It does not retrieve legacy
credentials or infer ownership. A separately reviewed private wallet map of
shape `{"user_id": <integer>, "wallets": {...}}` is mandatory and must match
the selected record; wallet data are not reconstructed arbitrarily from a
SQL dump. The optional profile name is left empty unless a future reviewed
source supplies it. The sanitized transfer is encrypted to a supplied age
recipient, with atomic non-overwrite and no raw data in stdout. The operator
can decrypt the individual ciphertext locally for the WebApp import, never
upload it to a public service. Real authority, wallet ownership and current
revocation evidence remain separate gates.

The WebApp accepts the native Foundation enrollment response
(`foundationResponse: {certificate, signature}`) in a private proof bundle
with the separately signed migration binding, or the pre-existing
`certificate: {payload, signature}` representation, never both. This is a
wire adapter only; the independently verified authority keys and approved
terms still must be provided. No automatic enrollment or rotation is added.
Revocation requires a separately authorized decision, current proof status,
confirmed replacement binding and recoverable rollback; no credential mutation
is implemented by LF03.

The offline storage preview wraps the authenticated encrypted vault and
migration archive in another encrypted envelope and calculates a CIDv1
raw/sha2-256 for the exact downloaded bytes. It checks an explicit local
byte limit, not a granted infrastructure quota. The private CID and archive
must be held by the user. Local recovery checks the CID, decrypts the outer
envelope and verifies the unchanged inner pair. The browser can then download
both still-encrypted inner files for ordinary restore. No pin, upload, IPFS
gateway, quota allocation, entitlement or public advertisement is performed.
The intended raw-block CID is not a UnixFS directory/file DAG root; any
future storage consumer must verify the exact block and authorized policy.

CI tests the exporter using synthetic fixtures, plus actual MySQL and age in
a disposable, isolated runner container. This never establishes acceptance of
an operator's restored production data. Storage preview is a cryptographic
local regression, not live IPFS storage acceptance.

## LF04 — recoverable individual transfer before authorization

The first reviewed transfer now creates an encrypted, non-overwriting
`.hbdraft` checkpoint in the personal vault database before downloading the
private migration request. The draft is bound to the unlocked HashBurst Identity Keystore, vault and
unissued credential candidate. A reload or restore of the draft reproduces
the same request and nonce without rereading the plaintext transfer. Save
both `.hbvault` and `.hbdraft` privately; neither is an activated identity.
The existing independent proof verification is required to complete the
draft, and the reply must match the exact stored request, including nonce.
A pre-existing draft cannot be bypassed via the legacy direct preview path.
Distinct issuer pins are required. The draft and signed preview use separate
envelope formats; a draft is not accepted as a signed migration or IPFS
storage authorization. Existing signed-preview restore on a fresh vault
remains supported. No legacy credential revocation or IPFS publication is
performed; an independently authorized production issuer and policy are
still required.

## LF04B — existing Foundation authority challenge binding

With a saved individual draft the WebApp can prepare the exact native
`/challenge` JSON body, then sign a separately obtained challenge using the
local HashBurst Identity Keystore Ed25519 key. The operator must independently verify the authority
pins, approved terms bytes and provenance/channel. No issuer or endpoint is
discovered or contacted by the WebApp; the existing challenge is not itself
issuer-signed. The approved terms digest is checked against the exact document
bytes before challenge preparation or signature. The signed `/enroll` body
contains only the native challenge and subject signature.

An encrypted `.hbenroll` checkpoint binds the exact individual draft request,
trust pins and subject signature to the challenge nonce and signing window.
It can be recovered with the same vault and draft. A new challenge may replace
an existing session only after expiration, on explicit operator action, with a
different nonce and unchanged trust policy. An expired request cannot be
redownloaded for submission. Acceptance of a stored draft now requires the
corresponding session and the issuer-signed certificate must match the signed
challenge nonce, subject, terms and issuance window. The existing independent
migration proof verification still applies. Storage writes compare the vault,
draft and session within a transaction. No overwrite of an accepted migration.
Previously exported signed preview archives remain recoverable as previews;
the archive alone does not assert a historical LF04B challenge.

The native two-stage synthetic CI fixture runs the pinned Installer
`foundation_remote.dispatch` and `Authority` implementation, including rejection
of replay after enrollment. No production trust pins, current revocation status,
pool ownership, economic authorization or IPFS policy are established by this
test. Do not use test keys as production authority. Do not transmit enrollment
files until the separately recognized authority and channel are available.

### LF04B — encrypted local import handoff

The operator can convert the already accepted individual `age` transfer to
an authenticated `.hbtransfer` file without ever writing plaintext JSON to
disk. Run `node tools/wrap-personal-transfer.mjs SOURCE.age IDENTITY OUTPUT.hbtransfer`
interactively with Node 24 and the existing compatible age CLI. Inputs must
be owner-only files; output must be a new file in an owner-only directory.
The helper decrypts in memory, rejects non-individual/legacy credential
fields, wraps with AES-256-GCM using a fresh random 256-bit key, and prints
that key only to the local interactive terminal as a private import code.
Keep the terminal private; never include the code in logs, tickets or chat.
The original age file and identity remain unchanged. The handoff file is
not a replacement for the original backup. If the code is lost, a new
handoff can be created from the original into a different output path.

The new encrypted-file UI is restricted to the secure loopback origin
`127.0.0.1`; do not import on the public hosted WebApp.
On the trusted offline WebApp preview, create or restore the personal vault,
choose Prepare private request, select the `.hbtransfer` file, enter the
private import code and vault password separately, and review the source.
The browser authenticates and validates the transfer before creating the
existing encrypted draft. Wrong keys, changed bytes and extra fields are
refused. The original sanitized JSON input remains supported for offline
compatibility. No network request, new authority, entitlement or payout
claim is created by the handoff; Foundation and migration issuer pins,
original approved terms and recognized live authority channel still require
independent authorization. CI uses synthetic records only.

### LF04C preparation and guided migration

The Identity page explicitly distinguishes `.hbtransfer` (migration input)
from `.hbvault` / `.hbks` (personal vault or keystore). The guided migration
shows persisted checkpoints, a next Foundation step and a separate, blocked
live-rotation state. A saved draft is resumed, not reimported. No new
cryptographic or trust protocol is introduced. Before the native challenge
or proof action, the WebApp now displays the independently supplied public
pins and checks the exact terms bytes when required. An explicit independent
source comparison is required; matching bytes alone do not authenticate
an issuer. The existing signature and replay checks remain mandatory.

For an operator who already has the recognized sources, the read-only
`tools/prepare-foundation-policy.py` accepts the existing native authority
configuration (`issuer_public`, `approved_terms`), an independently recognized
migration issuer public-key file, the authorized HTTPS endpoint and the
original terms IT/EN. It prepares the two exact existing trust-file shapes
and a preparation receipt, rejecting mismatching terms, shared issuer keys,
extra URL credentials and overwrites. It does not open the private-key or
database paths referenced by the native configuration, contact the endpoint,
issue credentials, or assert authority recognition. Run only on a trusted
operator machine; do not copy private service configuration to users or Git.
Without established authority references and terms, keep LF04C on HOLD.
The receipt does not prove service availability, custody, payout ownership,
revocation or production authorization; no live activation is enabled.
