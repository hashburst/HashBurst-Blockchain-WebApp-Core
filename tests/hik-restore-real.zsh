#!/bin/zsh
# For disposable GitHub-hosted CI only. No production host or personal data.
setopt errexit nounset pipefail
umask 077
[[ "${CI:-}" == true && "${GITHUB_ACTIONS:-}" == true && -n "${RUNNER_TEMP:-}" ]]
D="$(mktemp -d "$RUNNER_TEMP/hb-restore-fixture.XXXXXX")"
C="hb-r3-restore-fixture-${GITHUB_RUN_ID}"
IMAGE="mysql@sha256:7dcddc01f13bab2f15cde676d44d01f61fc9f99fe7785e86196dfc07d358ae2b"
[[ ! -e "$HOME/.docker/run/docker.sock" && ! -L "$HOME/.docker/run/docker.sock" ]]
if docker context inspect desktop-linux >/dev/null 2>&1; then
  echo 'CI_CONTEXT_ALREADY_EXISTS=HOLD'
  exit 2
fi
mkdir -p "$HOME/.docker/run"
ln -s /var/run/docker.sock "$HOME/.docker/run/docker.sock"
docker context create desktop-linux --docker "host=unix://$HOME/.docker/run/docker.sock" >/dev/null
trap 'docker --context desktop-linux rm -f -v "$C" >/dev/null 2>&1 || true; docker context rm -f desktop-linux >/dev/null 2>&1 || true; rm -f "$HOME/.docker/run/docker.sock"; rm -rf "$D"' EXIT
age-keygen -o "$D/fixture.identity" 2>/dev/null
RECIPIENT="$(age-keygen -y "$D/fixture.identity")"
age --encrypt --recipient "$RECIPIENT" -o "$D/middleware.sql.age" <<'SQL'
CREATE DATABASE fixture CHARACTER SET utf8mb4;
USE fixture;
CREATE TABLE users(id BIGINT PRIMARY KEY,email VARCHAR(320),apikey CHAR(40),signature VARCHAR(32)) ENGINE=InnoDB;
CREATE TABLE licenses(id BIGINT PRIMARY KEY,code VARCHAR(32)) ENGINE=InnoDB;
CREATE TABLE licenses_users(fk_user BIGINT,fk_license BIGINT) ENGINE=InnoDB;
CREATE TABLE password_resets(id BIGINT PRIMARY KEY) ENGINE=InnoDB;
INSERT INTO users VALUES (71,'fixture@example.invalid','synthetic-old-key','synthetic-old-signature'),(72,'other@example.invalid','another-old-key','another-old-signature');
INSERT INTO licenses VALUES (1,'HPC-fixture'),(2,'NODE-fixture');
INSERT INTO licenses_users VALUES (71,1),(71,2),(72,2);
CREATE VIEW fixture_user_count AS SELECT COUNT(*) AS n FROM users;
CREATE TRIGGER fixture_before_insert BEFORE INSERT ON users FOR EACH ROW SET NEW.email=NEW.email;
SQL
python3 - "$D/inventory.sql" <<'PY'
import importlib.util
import pathlib
import sys
spec=importlib.util.spec_from_file_location('exporter','tools/export-legacy-transfer.py')
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
pathlib.Path(sys.argv[1]).write_text(m.INVENTORY_SQL+'\n')
PY
printf '%s\n' 'SOURCE_SNAPSHOT=4:0:1:1:0:0:2:3:2:0' 'SOURCE_EXPORT=PASS' > "$D/acquisition.private.log"
(cd "$D"; shasum -a 256 middleware.sql.age inventory.sql acquisition.private.log > SHA256SUMS)
zsh tools/restore-legacy-backup.zsh "$D" "$D/fixture.identity" "$C" "$IMAGE"
# Exercise the repair path using the same synthetic imported data, no second import.
mv "$D/restore.receipt" "$D/fixture-initial.receipt"
docker --context desktop-linux stop "$C" >/dev/null
zsh tools/restore-legacy-backup.zsh "$D" "$D/fixture.identity" "$C" "$IMAGE" --resume-checked-import
cmp "$D/fixture-initial.receipt" "$D/restore.receipt"
echo 'LF03_SYNTHETIC_RESTORE_RESUME=PASS'
python3 - "$D" "$RECIPIENT" <<'PY'
import importlib.util
import json
import pathlib
import subprocess
import sys
spec=importlib.util.spec_from_file_location('exporter','tools/export-legacy-transfer.py')
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
d=pathlib.Path(sys.argv[1]); recipient=sys.argv[2]
r=m.receipt(m.private_dir(d))
clone=m.Clone(r)
clone.verify()
row=clone.select(71)
assert row=={'email':'fixture@example.invalid','hpc':1,'node':1}
assert clone.select(72)=={'email':'other@example.invalid','hpc':0,'node':1}
try:
    clone.select(73)
except m.Hold:
    pass
else:
    raise AssertionError('missing user accepted')
wallets={'user_id':71,'wallets':{'BTC':['fixture-a','fixture-a'],'HBT':'fixture-hbt'}}
value=m.transfer(row,wallets,71)
target=d/'fixture.json.age'
m.encrypt_transfer(value,recipient,target)
raw=subprocess.check_output(['age','--decrypt','-i',str(d/'fixture.identity'),str(target)])
assert json.loads(raw)==value
assert b'synthetic-old' not in raw and b'other@example.invalid' not in raw
clone.verify()
print('LF03_SYNTHETIC_REAL_MYSQL_RESTORE_AND_SINGLE_EXPORT=PASS')
print('LF03_SYNTHETIC_REAL_AGE_ENCRYPTION=PASS')
print('LF03_PRODUCTION_DATA_AND_OWNERSHIP=NOT_TESTED')
PY
