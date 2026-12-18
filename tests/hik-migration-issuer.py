"""Issue synthetic preview proofs using the pinned Foundation implementation."""
import json
import os
import pathlib
import subprocess
import sys
import tempfile
import time
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat

root = pathlib.Path(os.environ["HB_INSTALLER_SOURCE"]).resolve()
assert subprocess.check_output(["git", "-C", str(root), "rev-parse", "HEAD"], text=True).strip() == "52b9bd615f8541efb5ef15d634996116c8f91897"
assert not subprocess.check_output(["git", "-C", str(root), "status", "--porcelain", "--",
                                   "lib/foundation_authority.py", "lib/foundation_enrollment.py"], text=True)
sys.path.insert(0, str(root))
from lib.foundation_authority import Authority
from lib.foundation_enrollment import message

item = json.load(sys.stdin)
def public(key):
    return key.public_key().public_bytes(Encoding.Raw, PublicFormat.Raw)
# Both issuers are independent, ephemeral synthetic keys.
if sys.argv[1] == "challenge":
    # Separate challenge process not needed: caller signs a challenge issued by authority.
    raise SystemExit(2)
# In this test only the ephemeral synthetic subject seed is passed in stdin;
# no production secret, browser keystore or DB is involved.
subject = Ed25519PrivateKey.from_private_bytes(bytes.fromhex(item["test_seed"]))
foundation = Ed25519PrivateKey.generate()
migration = Ed25519PrivateKey.generate()
with tempfile.TemporaryDirectory() as tmp:
    authority = Authority(pathlib.Path(tmp) / "authority.db", foundation, public(foundation), {"en": "a" * 64})
    challenge = authority.issue(public(subject).hex(), "a" * 64, "en")
    cert, sig = authority.enroll(challenge, subject.sign(message(challenge)))
    assert authority.check(cert, sig)
    if sys.argv[1] != "issue-active":
        authority.revoke(cert["serial"])
        try:
            authority.check(cert, sig)
        except ValueError:
            pass
        else:
            raise AssertionError("Revocation not enforced")
    authority.close()
    # Offline consumer cannot check current revocation: proof remains preview-only.
    payload = {**item["request"], "foundation_serial": cert["serial"],
               "issued": int(time.time()), "expires": int(time.time()) + 600}
    print(json.dumps({"certificate": {"payload": cert, "signature": sig.hex()},
                      "binding": {"payload": payload, "signature": migration.sign(message(payload)).hex()},
                      "trust": {"foundationIssuer": public(foundation).hex(), "migrationIssuer": public(migration).hex(),
                                "language": "en", "termsSha256": "a" * 64}}))
