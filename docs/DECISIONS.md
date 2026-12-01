# Architecture decisions

Short records, newest last. Each has context, decision, consequences. Revisit when the context changes.

## ADR-001 — Monorepo exports TypeScript source, no build step for packages (2026-11-07)
**Context.** Plan §7.2 layout with pnpm + Turborepo. A build step per package slows the Phase 0–1 loop and adds publish ceremony nobody needs yet.
**Decision.** Every `@desk/*` package sets `main`/`exports` to `./src/index.ts`. Consumers are tsx (CLIs), vitest and Next.js (`transpilePackages`). `typecheck` is `tsc --noEmit` per package.
**Consequences.** Fast iteration; no dist drift. If a package is ever published or consumed outside the repo, add a build.

## ADR-002 — PGlite for database tests; Postgres (Neon/Supabase) for runtime (2026-11-07)
**Context.** No Docker or local Postgres on the dev machine; RLS and pg_trgm behaviour must still be tested in CI.
**Decision.** Tests run migrations against `@electric-sql/pglite` with the `pg_trgm` extension; pgvector is optional (a shim is installed when the extension is unavailable). Tests `SET ROLE app_user` because PGlite's default user is a superuser that bypasses RLS.
**Consequences.** Isolation and idempotency tests run anywhere in seconds. Vector-index behaviour is not covered until a real Postgres with pgvector is in CI.

## ADR-003 — Tenant isolation = RLS with a transaction-local GUC and a non-bypass role (2026-11-07)
**Context.** Plan §6.4 requires Postgres row-level security.
**Decision.** `withTenant(db, tenantId, fn)` is the only path to tenant data: `SET LOCAL ROLE app_user` + `set_config('app.tenant_id', $1, true)` inside a transaction. Policies on every tenant-scoped table use `USING`/`WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid)`; RLS is ENABLED and FORCED. `events` is append-only for `app_user`.
**Consequences.** A pooled connection can never leak a tenant context past the transaction. Application code must not open raw connections. Migrations run as the owner role.

## ADR-004 — Structured extraction via `messages.parse` + Zod; model IDs from env (2026-11-07)
**Context.** Plan §6.6 asks for tool-use/JSON-schema constrained extraction with per-field confidence and provenance.
**Decision.** `ExtractionOutput` (zod, packages/core) is passed as `output_config.format` via `zodOutputFormat`; the model returns exactly that shape. Extraction and L4 re-rank default to `claude-opus-5-5`, classification to `claude-haiku-5-5`; both overridable by env. PDF/images go to the model natively; spreadsheets, CSV, DOCX and HTML are rendered to text first.
**Consequences.** No prompt-side JSON parsing, no prefill. Pricing table in `packages/extract/src/client.ts` must be kept current for the cost gate.

## ADR-005 — Matching layers L0–L2 shipped; L3 (vector) deferred behind an interface (2026-11-07)
**Context.** Plan §6.6 lists L3 pgvector similarity. Anthropic has no embeddings endpoint; an embedding provider (e.g. Voyage AI) is a new vendor and a new cost line.
**Decision.** `CatalogIndex.vector` is optional. L0 exact, L1 alias, L2 trigram (pure-TS in `InMemoryCatalog`, pg_trgm in `PgCatalogIndex`) and L4 LLM re-rank are implemented. L3 is added when real golden sets show L2+L4 missing matches that embeddings would catch.
**Consequences.** Lower cost and one fewer vendor now; `items.embedding` column exists so adding L3 is additive.

## ADR-006 — Auto-post is off and in shadow mode by default; L4 matches never auto-post (2026-11-07)
**Context.** Plan §6.2/§6.6: never auto-post below confidence; shadow mode for new tenants; false-auto-post rate must be ~0.
**Decision.** `DEFAULT_AUTOPOST` = disabled, shadow, exact/alias/manual methods only, 2% price tolerance, 0.98 match score. Trigram-accepted lines auto-post only once a human has confirmed them (then they are aliases).
**Consequences.** Touchless rate rises through learned aliases, not through lower thresholds, as §6.6 requires.

## ADR-007 — Eval gate runs offline in CI from cached model outputs (2026-11-07)
**Context.** CI must not need an API key or spend money, yet matching/validation/rules regressions must block merges.
**Decision.** Golden cases carry a `cached.extraction`; `pnpm evals` (cached mode) re-runs matching, validation and rules on it and gates on accuracy, zero false auto-posts and no regression vs docs/EVALS.md. `pnpm evals --live --record` refreshes the cache when prompts or models change.
**Consequences.** Prompt changes are only measured in live runs; the CHANGELOG + EVALS.md discipline carries that.

## ADR-008 — Service choices pending accounts (2026-11-07)
**Context.** Plan §7.1 names Clerk, Stripe, Postmark, Inngest, Neon, Vercel, Sentry, PostHog. None of these accounts exist yet.
**Decision.** Code integrates Clerk (gated: the site builds and runs with no keys) and Stripe customer creation on org creation. Postmark inbound, Inngest, storage, Sentry and PostHog are Phase 2 work once accounts exist; env names are reserved in .env.example.
**Consequences.** Nothing in Phase 0–1 blocks on a vendor signup. Revisit Clerk vs Auth.js if Clerk pricing per MAU becomes material.

## ADR-009 — Repository lives inside a OneDrive-synced folder for now (2026-11-07)
**Context.** The working folder is under OneDrive. node_modules (pnpm hard links) and PGlite temp files sync poorly and can corrupt installs.
**Decision.** Tolerated for the first sessions; node_modules is gitignored. Move the clone to a local, non-synced path (e.g. `C:\dev\desk`) before Phase 2 and push to a Git remote as the source of truth.
**Consequences.** Until moved, expect occasional slow installs or locked files; `pnpm install` again fixes them.
