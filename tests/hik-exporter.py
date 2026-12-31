"""Synthetic fixture tests for the fail-closed exporter; no live data."""
import importlib.util
import json
import os
from pathlib import Path
import tempfile
import unittest
import hashlib

spec = importlib.util.spec_from_file_location("exporter", Path(__file__).resolve().parents[1] / "tools/export-legacy-transfer.py")
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

RID = 71
ROW = {"email": "fixture@example.invalid", "hpc": 1, "node": 1}
WALLET = {"user_id": RID, "wallets": {"BTC": ["synthetic-a", "synthetic-a", "synthetic-b"], "HBT": "synthetic-hbt"}}
R = {"SCHEMA": "hb-r3-isolated-restore-v1", "CONTAINER": "hb-r3-restore-test", "CONTAINER_ID": "a"*64,
     "IMAGE_ID": "sha256:"+"b"*64, "IMAGE_REF": "mysql@sha256:"+"c"*64, "DATABASE": "fixture",
     "SOURCE_SNAPSHOT": "4:0:0:0:0:0:1:2:2:0", "RESTORE_ACCEPTANCE": "PASS"}

class Tests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.r = dict(R)
        files = {"middleware.sql.age": b"synthetic ciphertext", "inventory.sql": b"SELECT 'fixture';\n",
                 "acquisition.private.log": b"SOURCE_SNAPSHOT="+R["SOURCE_SNAPSHOT"].encode()+b"\nSOURCE_EXPORT=PASS\n"}
        hashes = {}
        for name,value in files.items():
            (self.root/name).write_bytes(value)
            (self.root/name).chmod(0o600)
            hashes[name] = hashlib.sha256(value).hexdigest()
        manifest = "".join(f"{digest}  {name}\n" for name,digest in hashes.items()).encode()
        (self.root/"SHA256SUMS").write_bytes(manifest)
        (self.root/"SHA256SUMS").chmod(0o600)
        self.r.update(BACKUP_SHA256=hashes["middleware.sql.age"], INVENTORY_SHA256=hashes["inventory.sql"], MANIFEST_SHA256=hashlib.sha256(manifest).hexdigest())
        (self.root/"restore.receipt").write_text("".join(f"{k}={v}\n" for k,v in self.r.items()))
        (self.root/"restore.receipt").chmod(0o600)
    def tearDown(self):
        self.temp.cleanup()
    def test_receipt(self):
        self.assertEqual(m.receipt(self.root),self.r)
        (self.root/"middleware.sql.age").write_bytes(b"tamper")
        with self.assertRaises(m.Hold):
            m.receipt(self.root)
    def test_permissions(self):
        (self.root/"restore.receipt").chmod(0o644)
        with self.assertRaises(m.Hold):
            m.receipt(self.root)
    def runner(self, args, data=None, state=None):
        state=state or {}
        if "context" in args[3:]:
            return ("unix://"+str(Path.home()/".docker/run/docker.sock")).encode()
        if "image" in args:
            return self.r["IMAGE_ID"].encode()
        if "inspect" in args:
            return ("|".join((self.r["CONTAINER_ID"], self.r["IMAGE_ID"], state.get("network","none"), "true","NO","false",""))).encode()
        sql=data.decode()
        if "@@GLOBAL.read_only" in sql:
            return state.get("policy",m.POLICY).encode()
        if "information_schema.TABLES" in sql:
            return self.r["SOURCE_SNAPSHOT"].encode()
        self.assertIn("START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY",sql)
        self.assertIn(f"u.id={RID}",sql)
        self.assertNotIn("apikey",sql)
        self.assertNotIn("signature",sql)
        return state.get("row",json.dumps(ROW)).encode()
    def test_clone(self):
        clone=m.Clone(self.r,self.runner)
        clone.verify()
        self.assertEqual(clone.select(RID),ROW)
        with self.assertRaises(m.Hold):
            m.Clone(self.r,lambda a,d=None:self.runner(a,d,{"network":"bridge"})).verify()
        with self.assertRaises(m.Hold):
            m.Clone(self.r,lambda a,d=None:self.runner(a,d,{"policy":"0:0:1:DISABLED:0:0:0:0"})).verify()
        with self.assertRaises(m.Hold):
            m.Clone(self.r,lambda a,d=None:self.runner(a,d,{"row":"\n".join([json.dumps(ROW)]*2)})).select(RID)
        with self.assertRaises(m.Hold):
            clone.select("1 OR 1")
    def test_transfer(self):
        x=m.transfer(ROW,WALLET,RID)
        self.assertEqual(x,{"profile":{"displayName":"","email":ROW["email"]},"type":["hpc","node"],"wallets":WALLET["wallets"]})
        for v in [dict(WALLET,user_id=RID+1),dict(WALLET,wallets={"HBT":"a"*64}),dict(WALLET,wallets={"ZEC":"fixture"}),dict(WALLET,wallets={"BTC":[]}),dict(WALLET,apikey="fixture")]:
            with self.assertRaises(m.Hold):
                m.transfer(ROW,v,RID)
        with self.assertRaises(m.Hold):
            m.load(b'{"x":1,"x":2}')
    def test_atomic_output(self):
        out=self.root/"fixture.json.age"
        def synthetic(args, data):
            self.assertEqual(args[0],"age")
            self.assertEqual(json.loads(data),m.transfer(ROW,WALLET,RID))
            self.assertNotIn(ROW["email"]," ".join(args))
            return b"age-encryption.org/v1\nsynthetic-only"
        m.encrypt_transfer(m.transfer(ROW,WALLET,RID),"age1"+"a"*58,out,synthetic)
        self.assertEqual(out.stat().st_mode & 0o777,0o600)
        with self.assertRaises(m.Hold):
            m.encrypt_transfer(m.transfer(ROW,WALLET,RID),"age1"+"a"*58,out,synthetic)
        self.assertEqual(out.read_bytes(),b"age-encryption.org/v1\nsynthetic-only")

if __name__=="__main__":
    unittest.main()
