import hashlib
import importlib.util
import json
import pathlib
import subprocess
import sys
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
PATH = ROOT / 'tools/prepare-foundation-policy.py'
spec = importlib.util.spec_from_file_location('prepare', PATH)
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)


class PublicPolicy(unittest.TestCase):
    def setUp(self):
        self.terms = {'it': b'Synthetic Italian terms', 'en': b'Synthetic English terms'}
        self.config = {'issuer_public': 'ab' * 32, 'issuer_key': '/must-not-read/private.key',
                       'database': '/must-not-read/database',
                       'approved_terms': {k: hashlib.sha256(v).hexdigest() for k, v in self.terms.items()}}
        self.migration = 'cd' * 32
        self.endpoint = 'https://foundation.example.invalid/api'

    def prepare(self, **kw):
        args = dict(config=self.config, migration_public=self.migration, endpoint=self.endpoint,
                    terms=self.terms, confirmed=True); args.update(kw)
        return m.prepare(**args)

    def test_exact_native_shape_and_hold(self):
        policies, receipt = self.prepare()
        for lang in ('it', 'en'):
            self.assertEqual(policies[lang], dict(foundationIssuer=self.config['issuer_public'],
              migrationIssuer=self.migration, language=lang, termsSha256=self.config['approved_terms'][lang]))
        self.assertFalse(receipt['production_authorized']); self.assertFalse(receipt['live_authority_verified'])
        self.assertNotIn('private.key', json.dumps([policies, receipt])); self.assertNotIn('/must-not-read', json.dumps([policies, receipt]))

    def test_independent_approval_required(self):
        for kwargs in (dict(confirmed=False), dict(migration_public=self.config['issuer_public']),
          dict(migration_public='00'*32), dict(terms={'it': b'different', 'en': self.terms['en']}),
          dict(terms={'it': self.terms['it']}), dict(endpoint='http://foundation.example.invalid'),
          dict(endpoint='https://user:password@foundation.example.invalid'),
          dict(endpoint='https://foundation.example.invalid/?token=x')):
            with self.subTest(kwargs=list(kwargs)):
                with self.assertRaises(m.Hold): self.prepare(**kwargs)

    def test_cli_no_secret_export_and_no_overwrite(self):
        with tempfile.TemporaryDirectory() as d:
            d = pathlib.Path(d); config = d/'config.json';config.write_text(json.dumps(self.config))
            mk = d/'migration.pub';mk.write_text(self.migration+'\n')
            for k, v in self.terms.items(): (d/k).write_bytes(v)
            out=d/'out'
            args=[sys.executable,str(PATH),'--foundation-config',str(config),'--migration-public-key',str(mk),
               '--endpoint',self.endpoint,'--terms-it',str(d/'it'),'--terms-en',str(d/'en'),'--output',str(out),
               '--operator-confirmed-authorized-sources']
            r=subprocess.run(args,capture_output=True,text=True);self.assertEqual(r.returncode,0,r.stdout)
            self.assertIn('LF04C_LIVE_AUTHORITY_VERIFIED=HOLD',r.stdout)
            self.assertEqual(set(x.name for x in out.iterdir()),{'trust-it.json','trust-en.json','preparation-receipt.json'})
            before=(out/'trust-it.json').read_bytes();self.assertEqual(subprocess.run(args,capture_output=True).returncode,2)
            self.assertEqual((out/'trust-it.json').read_bytes(),before)
            self.assertEqual(out.stat().st_mode & 0o777,0o700)
            # Native configuration may reference secrets; this data is never copied.
            self.assertNotIn(b'must-not-read',b''.join(x.read_bytes() for x in out.iterdir()))

    def test_duplicate_config_fields_rejected(self):
        with self.assertRaises(m.Hold): json.loads('{"issuer_public":"1","issuer_public":"2"}',object_pairs_hook=m.unique_pairs)


if __name__=='__main__':
    unittest.main()
