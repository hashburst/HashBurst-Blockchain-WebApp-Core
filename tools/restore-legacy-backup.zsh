#!/bin/zsh
# Restore only to a new, disconnected local Docker Desktop container.
setopt errexit nounset pipefail
umask 077
D="${1:?backup directory required}"
I="${2:?age identity required}"
C="${3:?new restore container name required}"
IMAGE="${4:?source MySQL image digest required}"
RESUME="${5:-}"
[[ -z "$RESUME" || "$RESUME" == --resume-checked-import ]]
CTX=desktop-linux
[[ "$D" == /* && -d "$D" && ! -L "$D" && -r "$I" ]]
[[ "$C" =~ '^hb-r3-restore-[a-z0-9-]+$' ]]
[[ "$IMAGE" =~ '^mysql@sha256:[a-f0-9]{64}$' ]]
[[ "$(docker context inspect "$CTX" --format '{{.Endpoints.docker.Host}}')" == "unix://$HOME/.docker/run/docker.sock" ]]
docker --context "$CTX" info >/dev/null
cd "$D"
for f in middleware.sql.age inventory.sql acquisition.private.log SHA256SUMS; do
  [[ -f "$f" && ! -L "$f" ]]
done
[[ "$(awk '{print $2}' SHA256SUMS | LC_ALL=C sort)" == $'acquisition.private.log\ninventory.sql\nmiddleware.sql.age' ]]
shasum -a 256 -c SHA256SUMS
[[ ! -e restore.receipt && ! -L restore.receipt ]]
EXPECTED="$(sed -n 's/^SOURCE_SNAPSHOT=//p' acquisition.private.log)"
[[ "$EXPECTED" =~ '^[0-9]+(:[0-9]+){9}$' ]]
grep -qx 'SOURCE_EXPORT=PASS' acquisition.private.log
EXISTS=0
if docker --context "$CTX" container inspect "$C" >/dev/null 2>&1; then
  EXISTS=1
fi
if (( EXISTS )) && [[ "$RESUME" != --resume-checked-import ]]; then
  echo 'RESTORE_CONTAINER_ALREADY_EXISTS=HOLD'
  exit 2
fi
if (( ! EXISTS )) && [[ -n "$RESUME" ]]; then
  echo 'RESUME_CONTAINER_MISSING=HOLD'
  exit 2
fi
LOG="$(mktemp "$D/restore-private.XXXXXX")"
CREATED=0
STAGE=IMAGE_PULL
trap 'rc=$?; if (( rc != 0 )); then if (( CREATED )); then docker --context "$CTX" stop "$C" >/dev/null 2>&1 || true; fi; echo "R3_DATABASE_BACKUP_RESTORE=HOLD"; echo "STAGE=$STAGE"; echo "PRIVATE_LOG=$LOG"; fi' EXIT
if (( ! EXISTS )); then
  docker --context "$CTX" pull --platform linux/amd64 "$IMAGE" >>"$LOG" 2>&1
STAGE=CONTAINER_START
MYSQL_ROOT_PASSWORD="$(openssl rand -hex 32)" docker --context "$CTX" run -d --pull never \
  --platform linux/amd64 --name "$C" --network none \
  --env MYSQL_ROOT_PASSWORD "$IMAGE" --skip-networking \
  --event-scheduler=DISABLED --skip-log-bin --general-log=OFF \
  --slow-query-log=OFF --local-infile=OFF >>"$LOG" 2>&1
CREATED=1
fi
STAGE=CONTAINER_BINDING
[[ "$(docker --context "$CTX" inspect "$C" --format '{{.HostConfig.NetworkMode}}')" == none ]]
[[ "$(docker --context "$CTX" inspect "$C" --format '{{if .HostConfig.PortBindings}}YES{{else}}NO{{end}}')" == NO ]]
[[ "$(docker --context "$CTX" inspect "$C" --format '{{range .Mounts}}{{if eq .Type "bind"}}BIND{{end}}{{end}}')" == '' ]]
[[ "$(docker --context "$CTX" inspect "$C" --format '{{.HostConfig.Privileged}}')" == false ]]
[[ "$(docker --context "$CTX" inspect "$C" --format '{{.Image}}')" == "$(docker --context "$CTX" image inspect "$IMAGE" --format '{{.Id}}')" ]]
if (( EXISTS )); then
  # Only after the operator observed successful import and matching inventory.
  docker --context "$CTX" start "$C" >>"$LOG" 2>&1
  CREATED=1
fi
mysql_local() {
  docker --context "$CTX" exec -i "$C" sh -c 'export MYSQL_PWD="$MYSQL_ROOT_PASSWORD"; exec mysql --protocol=socket -uroot --batch --raw --skip-column-names --binary-mode=1 "$@"' sh "$@"
}
STAGE=MYSQL_READY
READY=0
for n in {1..120}; do
  if docker --context "$CTX" exec "$C" sh -c 'test "$(cat /proc/1/comm)" = mysqld' >/dev/null 2>&1 &&
     mysql_local -e 'SELECT 1' >/dev/null 2>&1; then
    READY=1
    break
  fi
  sleep 2
done
(( READY == 1 ))
echo 'ISOLATED_MYSQL_READY=PASS'
STAGE=ISOLATION_POLICY
[[ "$(mysql_local -e "SELECT CONCAT_WS(':',@@GLOBAL.skip_networking,@@GLOBAL.event_scheduler,@@GLOBAL.general_log,@@GLOBAL.slow_query_log,@@GLOBAL.log_bin,@@GLOBAL.local_infile)" 2>>"$LOG")" == '1:DISABLED:0:0:0:0' ]]
STAGE=DECRYPT_IMPORT
if (( ! EXISTS )); then
  age --decrypt -i "$I" middleware.sql.age 2>>"$LOG" | mysql_local >>"$LOG" 2>&1
else
  echo 'RESUMED_PREVIOUS_CHECKED_IMPORT=YES'
fi
STAGE=INVENTORY
DB="$(mysql_local -e "SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME NOT IN ('mysql','sys','performance_schema','information_schema') ORDER BY SCHEMA_NAME" 2>>"$LOG")"
[[ "$DB" =~ '^[A-Za-z0-9_][A-Za-z0-9_-]*$' ]]
ACTUAL="$(mysql_local --database="$DB" < inventory.sql 2>>"$LOG")"
[[ "$ACTUAL" == "$EXPECTED" ]]
echo 'SOURCE_RESTORE_INVENTORY=PASS'
STAGE=TABLE_CHECK
CHECK="$(mktemp "$D/table-check-private.XXXXXX")"
CHECK_SQL="$(mktemp "$D/table-check-sql.XXXXXX")"
mysql_local --database="$DB" >"$CHECK_SQL" 2>>"$LOG" <<'SQL'
SELECT CONCAT('CHECK TABLE `',REPLACE(TABLE_SCHEMA,'`','``'),'`.`',
              REPLACE(TABLE_NAME,'`','``'),'`;')
FROM information_schema.TABLES
WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE IN ('BASE TABLE','VIEW')
ORDER BY TABLE_NAME;
SQL
EXPECTED_TABLES="$(printf '%s\n' "$EXPECTED" | awk -F: '{print $1+$3}')"
[[ "$(wc -l < "$CHECK_SQL" | tr -d '[:space:]')" == "$EXPECTED_TABLES" ]]
mysql_local --database="$DB" < "$CHECK_SQL" >"$CHECK" 2>>"$LOG"
awk -F '\t' -v expected="$EXPECTED_TABLES" '
  $2=="check" && $3=="status" && $4=="OK" {ok++;next}
  {bad++}
  END {exit !(ok==expected && bad==0)}
' "$CHECK"
echo 'MYSQL_TABLE_CHECK=PASS'
STAGE=READONLY_POLICY
mysql_local -e 'SET GLOBAL super_read_only=ON' >>"$LOG" 2>&1
[[ "$(mysql_local -e "SELECT CONCAT_WS(':',@@GLOBAL.read_only,@@GLOBAL.super_read_only,@@GLOBAL.skip_networking,@@GLOBAL.event_scheduler,@@GLOBAL.general_log,@@GLOBAL.slow_query_log,@@GLOBAL.log_bin,@@GLOBAL.local_infile)" 2>>"$LOG")" == '1:1:1:DISABLED:0:0:0:0' ]]
STAGE=RESTORE_RECEIPT
# Recheck immutable capture files before creating the private receipt.
shasum -a 256 -c SHA256SUMS
C_ID="$(docker --context "$CTX" inspect "$C" --format '{{.Id}}')"
IMG_ID="$(docker --context "$CTX" inspect "$C" --format '{{.Image}}')"
[[ "$IMG_ID" == "$(docker --context "$CTX" image inspect "$IMAGE" --format '{{.Id}}')" ]]
ARCHIVE_SHA="$(shasum -a 256 middleware.sql.age | awk '{print $1}')"
INVENTORY_SHA="$(shasum -a 256 inventory.sql | awk '{print $1}')"
MANIFEST_SHA="$(shasum -a 256 SHA256SUMS | awk '{print $1}')"
(
  setopt noclobber
  printf '%s\n' 'SCHEMA=hb-r3-isolated-restore-v1' "CONTAINER=$C" "CONTAINER_ID=$C_ID" \
    "IMAGE_ID=$IMG_ID" "IMAGE_REF=$IMAGE" "DATABASE=$DB" \
    "BACKUP_SHA256=$ARCHIVE_SHA" "INVENTORY_SHA256=$INVENTORY_SHA" "MANIFEST_SHA256=$MANIFEST_SHA" \
    "SOURCE_SNAPSHOT=$EXPECTED" 'RESTORE_ACCEPTANCE=PASS' > restore.receipt
)
echo 'RESTORED_DATABASE_READONLY=PASS'
echo 'R3_DATABASE_BACKUP_RESTORE=PASS'
echo "RESTORE_CONTAINER=$C"
echo "RESTORE_RECEIPT=$D/restore.receipt"
