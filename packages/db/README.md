# @desk/db

Drizzle schema, migrations, row-level security and the tenant-scoped query helper.

## Rules

1. **Every query against tenant data goes through `withTenant(db, tenantId, fn)`.** It opens a transaction,
   `SET LOCAL ROLE app_user` (a NOLOGIN, NOBYPASSRLS role) and sets `app.tenant_id` transaction-locally with a
   parameterized `set_config`. RLS policies then filter reads and reject cross-tenant writes.
2. The login role used by the app must be a member of `app_user` (migration 0001 grants it to the migrating role).
   Never run application code as a superuser: superusers bypass RLS.
3. `events` is append-only for `app_user`. `users` and `waitlist` are global tables without RLS.
4. Items carry normalized key columns (`sku_key`, `upc_key`, `mpn_key`); populate them with `withItemKeys()` on insert.

## Commands

```bash
pnpm --filter @desk/db run generate   # drizzle-kit: schema → drizzle/*.sql (commit the output)
pnpm --filter @desk/db run migrate    # apply drizzle/ to DATABASE_URL
pnpm --filter @desk/db run test       # PGlite: migrations + RLS isolation + catalog index tests
```

Migrations: `0000_*` is generated from the schema; `0001_rls_extensions_trigram.sql` is hand-written
(extensions, trigram indexes, `app_user`, grants, RLS policies). Add policies for any new tenant-scoped table.

## PgCatalogIndex

`new PgCatalogIndex(tx, tenantId)` implements `CatalogIndex` from `@desk/core` on Postgres: L0 exact via the key
columns, L1 aliases, L2 `similarity()` from pg_trgm, alias learning. L3 vector search is not implemented yet
(ADR-005); the `items.embedding` column exists for it.
