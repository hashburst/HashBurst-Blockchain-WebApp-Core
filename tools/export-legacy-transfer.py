#!/usr/bin/env python3
"""Read one operator-selected record from an isolated restored MySQL clone.
No production connection, account ownership, credential export or mutation.
The only output is a private age ciphertext; source/authority status is HOLD.
"""
import argparse
import getpass
import hashlib
import json
import os
from pathlib import Path
import re
import stat
import subprocess
import tempfile

COINS = ("BTC", "BCH", "DOGE", "LTC", "XMR", "DASH", "ETC", "RVN", "HBT")
FIELDS = {"SCHEMA", "CONTAINER", "CONTAINER_ID", "IMAGE_ID", "IMAGE_REF",
          "DATABASE", "BACKUP_SHA256", "INVENTORY_SHA256", "MANIFEST_SHA256",
          "SOURCE_SNAPSHOT", "RESTORE_ACCEPTANCE"}
FILES = {"middleware.sql.age", "inventory.sql", "acquisition.private.log"}
POLICY = "1:1:1:DISABLED:0:0:0:0"
POLICY_SQL = """SELECT CONCAT_WS(':',@@GLOBAL.read_only,@@GLOBAL.super_read_only,
@@GLOBAL.skip_networking,@@GLOBAL.event_scheduler,@@GLOBAL.general_log,
@@GLOBAL.slow_query_log,@@GLOBAL.log_bin,@@GLOBAL.local_infile);"""
INVENTORY_SQL = """SELECT CONCAT_WS(':',
(SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'),
(SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE' AND ENGINE<>'InnoDB'),
(SELECT COUNT(*) FROM information_schema.VIEWS WHERE TABLE_SCHEMA=DATABASE()),
(SELECT COUNT(*) FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE()),
(SELECT COUNT(*) FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA=DATABASE()),
(SELECT COUNT(*) FROM information_schema.EVENTS WHERE EVENT_SCHEMA=DATABASE()),
(SELECT COUNT(*) FROM users),(SELECT COUNT(*) FROM licenses_users),
(SELECT COUNT(*) FROM licenses),(SELECT COUNT(*) FROM password_resets));"""

class Hold(Exception):
    pass

def need(ok, stage):
    if not ok:
        raise Hold(stage)

def private_dir(path):
    p = Path(path).absolute()
    need(p.resolve(strict=True) == p and p.is_dir() and p.stat().st_uid == os.geteuid()
         and not stat.S_IMODE(p.stat().st_mode) & 0o077, "PRIVATE_DIRECTORY")
    return p

def private_file(p, cap=2_000_000):
    p = Path(p).absolute()
    fd = os.open(p, os.O_RDONLY | os.O_NOFOLLOW)
    with os.fdopen(fd, "rb") as file:
        st = os.fstat(file.fileno())
        need(stat.S_ISREG(st.st_mode) and st.st_uid == os.geteuid()
             and not stat.S_IMODE(st.st_mode) & 0o077 and st.st_size <= cap, "PRIVATE_INPUT")
        raw = file.read(cap + 1)
        need(len(raw) <= cap, "PRIVATE_INPUT")
        return raw

def file_sha(p):
    p = Path(p).absolute()
    h = hashlib.sha256()
    fd = os.open(p, os.O_RDONLY | os.O_NOFOLLOW)
    with os.fdopen(fd, "rb") as file:
        st = os.fstat(file.fileno())
        need(stat.S_ISREG(st.st_mode) and st.st_uid == os.geteuid()
             and not stat.S_IMODE(st.st_mode) & 0o077, "PRIVATE_INPUT")
        for chunk in iter(lambda: file.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()

def unique(pairs):
    out = {}
    for key, value in pairs:
        need(key not in out, "JSON_DUPLICATE")
        out[key] = value
    return out

def load(raw):
    return json.loads(raw, object_pairs_hook=unique, parse_constant=lambda _: (_ for _ in ()).throw(Hold("JSON_FORMAT")))

def record(raw):
    out = {}
    for line in raw.decode("ascii").splitlines():
        key, sep, value = line.partition("=")
        need(bool(sep and key and value) and key not in out, "RESTORE_RECEIPT")
        out[key] = value
    return out

def receipt(root):
    r = record(private_file(root / "restore.receipt"))
    need(set(r) == FIELDS and r["SCHEMA"] == "hb-r3-isolated-restore-v1"
         and r["RESTORE_ACCEPTANCE"] == "PASS", "RESTORE_RECEIPT")
    for key in ("CONTAINER_ID", "BACKUP_SHA256", "INVENTORY_SHA256", "MANIFEST_SHA256"):
        need(re.fullmatch(r"[a-f0-9]{64}", r[key]), "RESTORE_RECEIPT")
    need(re.fullmatch(r"hb-r3-restore-[a-z0-9-]+", r["CONTAINER"])
         and re.fullmatch(r"sha256:[a-f0-9]{64}", r["IMAGE_ID"])
         and re.fullmatch(r"mysql@sha256:[a-f0-9]{64}", r["IMAGE_REF"])
         and re.fullmatch(r"[A-Za-z0-9_][A-Za-z0-9_-]*", r["DATABASE"])
         and re.fullmatch(r"[0-9]+(?::[0-9]+){9}", r["SOURCE_SNAPSHOT"]), "RESTORE_RECEIPT")
    manifest = private_file(root / "SHA256SUMS")
    need(hashlib.sha256(manifest).hexdigest() == r["MANIFEST_SHA256"], "BACKUP_DIGEST")
    entries = {}
    for line in manifest.decode("ascii").splitlines():
        m = re.fullmatch(r"([a-f0-9]{64}) [ *]([a-z0-9.]+)", line)
        need(m and m[2] not in entries, "BACKUP_DIGEST")
        entries[m[2]] = m[1]
    need(set(entries) == FILES and entries["middleware.sql.age"] == r["BACKUP_SHA256"]
         and entries["inventory.sql"] == r["INVENTORY_SHA256"], "BACKUP_DIGEST")
    for name in FILES:
        need(file_sha(root / name) == entries[name], "BACKUP_DIGEST")
    log = private_file(root / "acquisition.private.log")
    need(log.splitlines().count(b"SOURCE_EXPORT=PASS") == 1
         and log.splitlines().count(b"SOURCE_SNAPSHOT=" + r["SOURCE_SNAPSHOT"].encode()) == 1, "SOURCE_RECEIPT")
    return r

def call(args, data=None, timeout=30):
    p = subprocess.run(args, input=data, capture_output=True, timeout=timeout, check=False)
    need(p.returncode == 0 and len(p.stdout) <= 2_000_000, "LOCAL_TRANSPORT")
    return p.stdout

class Clone:
    def __init__(self, r, runner=call):
        self.r, self.run = r, runner
        self.docker = ["docker", "--context", "desktop-linux"]
    def text(self, args):
        return self.run(args).decode("utf-8").strip()
    def sql(self, query):
        return self.run(self.docker + ["exec", "-i", self.r["CONTAINER"], "sh", "-c",
            'export MYSQL_PWD="$MYSQL_ROOT_PASSWORD"; exec mysql --protocol=socket -uroot --batch --raw --skip-column-names --binary-mode=1 "$@"',
            "sh", "--database=" + self.r["DATABASE"]], query.encode("utf-8")).decode("utf-8").strip()
    def verify(self):
        endpoint = self.text(self.docker + ["context", "inspect", "desktop-linux", "--format", "{{.Endpoints.docker.Host}}"])
        need(endpoint == "unix://" + str(Path.home() / ".docker/run/docker.sock"), "LOCAL_DOCKER_CONTEXT")
        fmt = ('{{.Id}}|{{.Image}}|{{.HostConfig.NetworkMode}}|{{.State.Running}}|'
               '{{if .HostConfig.PortBindings}}YES{{else}}NO{{end}}|'
               '{{.HostConfig.Privileged}}|{{range .Mounts}}{{if eq .Type "bind"}}BIND{{end}}{{end}}')
        expected = "|".join((self.r["CONTAINER_ID"], self.r["IMAGE_ID"], "none", "true", "NO", "false", ""))
        need(self.text(self.docker + ["inspect", self.r["CONTAINER"], "--format", fmt]) == expected, "CONTAINER_BINDING")
        need(self.text(self.docker + ["image", "inspect", self.r["IMAGE_REF"], "--format", "{{.Id}}"]) == self.r["IMAGE_ID"], "IMAGE_BINDING")
        need(self.sql(POLICY_SQL) == POLICY, "CLONE_READONLY_POLICY")
        need(self.sql("START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY;\n" + INVENTORY_SQL + "\nROLLBACK;") == self.r["SOURCE_SNAPSHOT"], "CLONE_INVENTORY")
    def select(self, user_id):
        need(type(user_id) is int and 0 < user_id <= 2**63 - 1, "USER_SELECTION")
        # Exact reviewed contract joins; never SELECT legacy credentials or password.
        query = """START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY;
SELECT JSON_OBJECT('email',u.email,'hpc',CAST(EXISTS(
 SELECT 1 FROM licenses_users lu JOIN licenses l ON l.id=lu.fk_license
 WHERE lu.fk_user=u.id AND l.code LIKE 'HPC%%') AS UNSIGNED),
 'node',CAST(EXISTS(SELECT 1 FROM licenses_users lu JOIN licenses l ON l.id=lu.fk_license
 WHERE lu.fk_user=u.id AND l.code NOT LIKE 'HPC%%') AS UNSIGNED))
 FROM users u WHERE u.id=%d LIMIT 2;
ROLLBACK;""" % user_id
        raw = self.sql(query)
        need(len(raw.splitlines()) == 1, "UNIQUE_USER")
        row = load(raw)
        need(type(row) is dict and set(row) == {"email", "hpc", "node"}
             and type(row["email"]) is str and 0 < len(row["email"]) <= 320
             and not re.search(r"[\x00-\x1f\x7f]", row["email"])
             and type(row["hpc"]) is int and row["hpc"] in (0, 1)
             and type(row["node"]) is int and row["node"] in (0, 1), "SOURCE_PROFILE")
        need(row["hpc"] or row["node"], "LICENSE_SCOPE")
        return row

def wallet_ref(v):
    return (type(v) is str and re.fullmatch(r"[A-Za-z0-9._:-]{1,256}", v)
            and not re.fullmatch(r"(?:0x)?[0-9a-fA-F]{64}", v)
            and not re.fullmatch(r"[5KL9c][1-9A-HJ-NP-Za-km-z]{50,51}", v)
            and not v.lower().startswith(("xprv","yprv","zprv","tprv","sprv")))

def transfer(row, wallet_input, user_id):
    need(type(wallet_input) is dict and set(wallet_input) == {"user_id", "wallets"}
         and type(wallet_input["user_id"]) is int and wallet_input["user_id"] == user_id, "WALLET_SOURCE_BINDING")
    wallets = wallet_input["wallets"]
    need(type(wallets) is dict and bool(wallets) and set(wallets) <= set(COINS), "WALLET_REFERENCES")
    for v in wallets.values():
        need((type(v) is list and 1 <= len(v) <= 64 and all(wallet_ref(x) for x in v))
             or bool(wallet_ref(v)), "WALLET_REFERENCES")
    # displayName is optional; the reviewed source only establishes email.
    return {"profile": {"displayName": "", "email": row["email"]},
            "type": [key for key in ("hpc", "node") if row[key]],
            "wallets": {coin: wallets[coin] for coin in COINS if coin in wallets}}

def encrypt_transfer(value, recipient, target, runner=call):
    need(re.fullmatch(r"age1[0-9a-z]{58}", recipient), "AGE_RECIPIENT")
    raw = json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode("utf-8")
    need(len(raw) <= 200_000, "TRANSFER_SIZE")
    target = Path(target).absolute()
    root = private_dir(target.parent)
    need(target.name.endswith(".json.age") and not target.exists() and not target.is_symlink(), "OUTPUT_EXISTS")
    fd, temp = tempfile.mkstemp(prefix=".transfer-", dir=root)
    try:
        # Only the age recipient is in process arguments; data enter through stdin.
        ciphertext = runner(["age", "--encrypt", "--recipient", recipient], raw)
        need(ciphertext.startswith(b"age-encryption.org/v1\n"), "AGE_ENCRYPTION")
        with os.fdopen(fd, "wb") as file:
            fd = None
            file.write(ciphertext)
            file.flush()
            os.fsync(file.fileno())
        os.link(temp, target, follow_symlinks=False)
        dirfd = os.open(root, os.O_DIRECTORY)
        try:
            os.fsync(dirfd)
        finally:
            os.close(dirfd)
    finally:
        if fd is not None:
            os.close(fd)
        os.unlink(temp)

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--backup", required=True, type=Path)
    parser.add_argument("--wallet-map", required=True, type=Path)
    parser.add_argument("--recipient", required=True)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--operator-reviewed-single-user-and-wallet-references", action="store_true")
    args = parser.parse_args()
    stage = "OPERATOR_REVIEW"
    try:
        need(args.operator_reviewed_single_user_and_wallet_references, stage)
        raw_id = getpass.getpass("Authorized record ID (not echoed): ")
        need(re.fullmatch(r"[1-9][0-9]{0,18}", raw_id), "USER_SELECTION")
        user_id = int(raw_id)
        stage = "RESTORE_RECEIPT"
        r = receipt(private_dir(args.backup))
        stage = "CLONE_VERIFICATION"
        clone = Clone(r)
        clone.verify()
        stage = "SINGLE_USER"
        row = clone.select(user_id)
        stage = "WALLET_REFERENCES"
        value = transfer(row, load(private_file(args.wallet_map)), user_id)
        # Recheck clone binding and inventory immediately before encrypting.
        clone.verify()
        stage = "ENCRYPTED_OUTPUT"
        encrypt_transfer(value, args.recipient, args.output)
        print("LF03_SINGLE_USER_ENCRYPTED_EXPORT=PASS")
        print("LF03_PRODUCTION_OWNERSHIP_AND_PAYOUT_AUTHORIZATION=HOLD")
        print("LEGACY_CREDENTIALS_EXPORTED=NO")
    except Hold as exc:
        print("LF03_SINGLE_USER_ENCRYPTED_EXPORT=HOLD")
        print("STAGE=" + str(exc))
        return 2
    except Exception:
        print("LF03_SINGLE_USER_ENCRYPTED_EXPORT=HOLD")
        print("STAGE=" + stage)
        return 2
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
