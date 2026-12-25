# Isolated SQL release checks (no live Supabase)
The data restore and declared-system-schema suites run the real repository SQL on an in-memory PGlite PostgreSQL fixture. Owners and projects are synthetic UUIDs; no secrets, network or production data are loaded. The fixture models the relevant Supabase auth/ownership tables and functions; it is not a proof of live provider or full multi-role behavior.

Use a temporary dependency location so these checks don't change the app's dependencies:
```sh
npm install --prefix /tmp/najm-db-qa --save-exact @electric-sql/pglite@0.6.4
export NAJM_PGLITE_PATH=/tmp/najm-db-qa/node_modules/@electric-sql/pglite
node tests/sql/qa-data-restore.mjs
node tests/sql/qa-system-schema.mjs
```

The restore suite exercises IDs, existing orphan repair, numeric limits, backup cap and malformed/legacy snapshots, collision isolation, direct RLS and owner-only restore.
The schema suite exercises actual checked system-draft approval, direct HTML save, schema parser, preservation of existing data/rules and owner-only installation.
