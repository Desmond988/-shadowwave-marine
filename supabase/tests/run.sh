#!/usr/bin/env bash
# Runs migrations + security tests on a throwaway local PostgreSQL. Run as a non-root user with PostgreSQL installed.
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
bin="$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | tail -1)"; [ -n "$bin" ] && PATH="$bin:$PATH"
dir="$(mktemp -d)"; trap 'pg_ctl -D "$dir/db" stop -m immediate >/dev/null 2>&1; rm -rf "$dir"' EXIT
initdb -D "$dir/db" -U postgres >/dev/null
pg_ctl -D "$dir/db" -o "-k $dir -c listen_addresses=''" -l "$dir/log" -w start >/dev/null
for f in tests/stub_supabase.sql migrations/0001_schema.sql migrations/0002_security.sql migrations/0003_storage.sql migrations/0004_brand_rows_and_sorting.sql seed.sql tests/rls_test.sql; do
  psql -h "$dir" -U postgres -q -v ON_ERROR_STOP=1 -o /dev/null -f "$here/$f"
done
echo "ALL DATABASE TESTS PASSED"
