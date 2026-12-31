"""Ephemeral synthetic cross-language test; never reads registrations, wallets or secrets."""
import json
import os
import pathlib
import subprocess
import sys

root = pathlib.Path(os.environ["HB_INSTALLER_SOURCE"]).resolve()
pin = "52b9bd615f8541efb5ef15d634996116c8f91897"
assert subprocess.check_output(["git", "-C", str(root), "rev-parse", "HEAD"], text=True).strip() == pin
assert not subprocess.check_output(["git", "-C", str(root), "status", "--porcelain", "--",
                                    "lib/hik.py", "lib/hik_protocols.py", "lib/foundation_enrollment.py"], text=True)
sys.path.insert(0, str(root))
from lib import hik_protocols, foundation_enrollment
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat

P = "synthetic-only-passphrase-é"
if sys.argv[1] == "generate":
    material = hik_protocols.generate()
    key = Ed25519PrivateKey.from_private_bytes(hik_protocols.dec(material["keys"]["foundation"]))
    pub = key.public_key().public_bytes(Encoding.Raw, PublicFormat.Raw).hex()
    challenge = foundation_enrollment.challenge(pub, "a" * 64, "it")
    print(json.dumps({"material": material, "box": hik_protocols.seal(material, P), "challenge": challenge}))
elif sys.argv[1] == "verify":
    item = json.load(sys.stdin)
    assert hik_protocols.unseal(item["box"], P) == item["material"]
    consumed = set()
    proof = foundation_enrollment.verify(item["challenge"], bytes.fromhex(item["signature"]), item["challenge"], consumed)
    assert proof == {"proof_verified": True, "membership_issued": False, "activation_authorized": False}
    try:
        foundation_enrollment.verify(item["challenge"], bytes.fromhex(item["signature"]), item["challenge"], consumed)
    except ValueError:
        pass
    else:
        raise AssertionError("Replay accepted")
    print("PYTHON_HIK_AND_ENROLLMENT_REPLAY=PASS")
else:
    raise SystemExit(2)
