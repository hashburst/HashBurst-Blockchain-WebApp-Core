#!/usr/bin/env python3
"""Prepare browser trust files from operator-recognized native public references.
No network calls, key generation, database access, enrollment or authorization.
The configured private-key/database paths are neither opened nor exported.
"""
import argparse
import hashlib
import json
import os
import re
import stat
import sys
from pathlib import Path
from urllib.parse import urlsplit


class Hold(ValueError):
    pass


def require(condition, stage):
    if not condition:
        raise Hold(stage)


def read_regular(path, limit):
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, 'rb') as f:
        st = os.fstat(f.fileno())
        require(stat.S_ISREG(st.st_mode) and 0 < st.st_size <= limit, 'INPUT_FILE')
        raw = f.read(limit + 1)
    require(0 < len(raw) <= limit, 'INPUT_FILE')
    return raw


def unique_pairs(pairs):
    out = {}
    for key, value in pairs:
        require(key not in out, 'DUPLICATE_CONFIG_FIELD')
        out[key] = value
    return out


def public_hex(value, stage):
    require(isinstance(value, str) and re.fullmatch(r'[0-9a-f]{64}', value)
            and value != '0' * 64, stage)
    # Shape check only; actual signature verification uses the native Ed25519 contract.
    return value


def endpoint_url(value):
    require(isinstance(value, str) and len(value) <= 1024 and all(32 < ord(c) < 127 for c in value), 'ENDPOINT')
    u = urlsplit(value)
    require(u.scheme == 'https' and u.hostname and not u.username and not u.password
            and not u.query and not u.fragment and not '\\' in value
            and not '%' in value and not any(p in ('.', '..') for p in u.path.split('/')), 'ENDPOINT')
    require(u.port is None or 0 < u.port <= 65535, 'ENDPOINT')
    require(u.hostname not in ('localhost', '127.0.0.1', '::1'), 'ENDPOINT')
    return value.rstrip('/')


def prepare(config, migration_public, endpoint, terms, confirmed):
    require(confirmed, 'OPERATOR_CONFIRMATION')
    require(isinstance(config, dict), 'FOUNDATION_CONFIG')
    foundation = public_hex(config.get('issuer_public'), 'FOUNDATION_PUBLIC_KEY')
    migration = public_hex(migration_public, 'MIGRATION_PUBLIC_KEY')
    require(foundation != migration, 'DISTINCT_AUTHORITIES')
    canonical_endpoint = endpoint_url(endpoint)
    approved = config.get('approved_terms')
    require(isinstance(approved, dict) and set(approved) == {'it', 'en'}, 'APPROVED_TERMS')
    require(isinstance(terms, dict) and set(terms) == {'it', 'en'}, 'TERMS_FILES')
    policies = {}
    for language in ('it', 'en'):
        raw = terms[language]
        require(isinstance(raw, bytes) and 0 < len(raw) <= 2 * 1024 * 1024, 'TERMS_FILES')
        pin = public_hex(approved[language], 'TERMS_DIGEST')
        require(hashlib.sha256(raw).hexdigest() == pin, 'TERMS_MISMATCH_' + language.upper())
        policies[language] = dict(foundationIssuer=foundation, migrationIssuer=migration,
                                  language=language, termsSha256=pin)
    receipt = {'schema': 'hashburst-foundation-public-policy-preparation-v1',
               'endpoint': canonical_endpoint, 'foundationIssuer': foundation,
               'migrationIssuer': migration, 'termsSha256': {k: v['termsSha256'] for k, v in policies.items()},
               'operator_review': 'asserted_by_operator', 'live_authority_verified': False,
               'production_authorized': False, 'automatic_production_apply': False}
    return policies, receipt


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--foundation-config', type=Path, required=True)
    p.add_argument('--migration-public-key', type=Path, required=True)
    p.add_argument('--endpoint', required=True)
    p.add_argument('--terms-it', type=Path, required=True)
    p.add_argument('--terms-en', type=Path, required=True)
    p.add_argument('--output', type=Path, required=True)
    p.add_argument('--operator-confirmed-authorized-sources', action='store_true')
    a = p.parse_args()
    try:
        require(a.operator_confirmed_authorized_sources, 'OPERATOR_CONFIRMATION')
        config = json.loads(read_regular(a.foundation_config, 65536), object_pairs_hook=unique_pairs)
        public = read_regular(a.migration_public_key, 128).decode('ascii').strip()
        terms = {lang: read_regular(path, 2 * 1024 * 1024) for lang, path in [('it', a.terms_it), ('en', a.terms_en)]}
        policies, receipt = prepare(config, public, a.endpoint, terms, a.operator_confirmed_authorized_sources)
        # Never overwrite previously reviewed evidence. Do not copy config or terms.
        require(not a.output.exists() and not a.output.is_symlink(), 'OUTPUT_EXISTS')
        os.umask(0o077)
        a.output.mkdir(mode=0o700)
        for name, value in [('trust-it.json', policies['it']), ('trust-en.json', policies['en']), ('preparation-receipt.json', receipt)]:
            with (a.output / name).open('x', encoding='utf-8') as f:
                json.dump(value, f, sort_keys=True, indent=2)
                f.write('\n')
        print('LF04C_PUBLIC_POLICY_PREPARED=PASS')
        print('LF04C_LIVE_AUTHORITY_VERIFIED=HOLD')
        print('PRODUCTION_AUTHORIZED=NO')
    except Hold as exc:
        print('LF04C_PUBLIC_POLICY_PREPARED=HOLD\nSTAGE=' + str(exc))
        return 2
    except (OSError, ValueError, UnicodeError, TypeError):
        print('LF04C_PUBLIC_POLICY_PREPARED=HOLD\nSTAGE=INPUT_OR_OUTPUT')
        return 2
    return 0


if __name__ == '__main__':
    sys.exit(main())
