# Architecture decisions

Newest last. Each entry: what was decided, why, and what would make us revisit it.

## D-001 Application layer as its own package (`@desk/service`)
The plan's layout (§7.2) has no home for "receive a message, build drafts, confirm, post, learn".
That logic lives in `packages/service`, takes explicit dependencies (db, blob store, model client,
mailer, connector factory) and never reads `process.env` or imports Next.js.
Why: the whole order lifecycle is tested end to end against in-process Postgres with fakes, and the
web app and the job runner call the same functions.
Revisit: never, unless the package grows a second bounded context.

## D-002 No database transaction is held while waiting on the model
`processMessage` reads and writes in short tenant transactions; catalog and validation lookups made
during matching each open their own (`ScopedCatalog`, `PgValidationContext`).
Why: extraction can take a minute; a transaction held that long pins a pooled connection and blocks vacuum.
Cost: a few extra round trips per order.

## D-003 `tenant_routes` is a global table without RLS
Maps an external key (auth organization, inbound address slug, Stripe customer, QuickBooks realm) to a
tenant id. It must be readable before a tenant context exists, so it cannot be tenant-scoped.
It holds identifiers only. Everything else stays behind RLS, including `tenants` itself.
Revisit: if a route key ever becomes sensitive on its own.

## D-004 Credentials are sealed in a `secrets` table, not an external vault (yet)
ERP OAuth tokens are AES-256-GCM encrypted with `DESK_SECRETS_KEY` and stored in the tenant-scoped
`secrets` table; `integrations.credentials_ref` holds the reference, as the schema intended.
Why: no extra vendor before revenue; the database never sees plaintext; rotation is a re-encrypt.
Revisit: at SOC 2 prep (plan Phase 3), move the key to a KMS and consider envelope encryption per tenant.

## D-005 The duplicate-PO unique index covers only `confirmed` and `posted`
Originally the index covered every non-rejected order, which made a re-sent PO fail on insert.
Now a duplicate may sit in review flagged `DUPLICATE_PO`, and the index guarantees it cannot be
confirmed while the original is confirmed or posted. "Zero duplicate posts" is enforced by the database.

## D-006 QuickBooks Online: Estimates by default, Sales Orders opt-in
Intuit launched a Sales Order API in October 2026. It is GraphQL (`salesCreateSalesOrder` at
`qb.api.intuit.com/graphql`), needs the restricted scopes `sales.sales-order.read/write`, and the
Sales Orders feature must be on in the company (Plus, Advanced, Enterprise Suite).
The connector supports both: `orderEntity: "estimate"` (Accounting REST v3, idempotent via `requestid`)
and `orderEntity: "sales_order"`.
**Not yet verified against a sandbox:** the GraphQL input field names in `buildSalesOrderInput`
(packages/erp/src/quickbooks.ts) and the attachable entity type for sales orders. They follow the
launch announcement and Intuit's other GraphQL APIs. Check them in Intuit's GraphQL explorer with a
sandbox company before offering Sales Order mode to a customer. Estimate mode uses long-stable fields.
Also unverified: whether the GraphQL endpoint honors an idempotency header. Until it is, the guard
against a double post in Sales Order mode is our own state machine (an order posts once), not Intuit.
QuickBooks Online has no units of measure and exposes one price per item, so pack factors and
contract prices come from DESK (aliases carry the unit factor; price lists can be imported later).

## D-007 Shadow mode is enforced where posting happens
The rules engine records "would have posted" on the draft (`orders.shadow_eligible`); the posting
code refuses to call the ERP while shadow mode is on. A person can still confirm in shadow mode,
which trains aliases and gives the before/after report real numbers without touching the ERP.

## D-008 Touchless means no human action at all
`orders.touchless` is true only for orders the rules engine confirmed and that had zero edits.
A one-click human confirm is not touchless. Billing counts every posted order (plan §8.1).

## D-009 Job runner is optional
With Inngest keys, inbound messages are processed by durable, retried functions. Without them the
pipeline runs in the web process after the response (`after()`), which is fine for demo and a first
pilot but loses work if the process dies mid-run (the message stays `processing` and can be retried
from the inbox). Production should set the Inngest keys.

## D-010 Demo mode
`DESK_DEMO=1` with no Clerk keys gives a single sample tenant, PGlite on disk, a mock ERP and a
rule-based offline parser (`HeuristicLlm`, text and CSV only). It exists so the product can be shown
and tested with zero accounts. It cannot be enabled when Clerk is configured.

## D-011 Units of measure are never guessed
`resolveUom` used to read any unit it did not recognize as the base unit ("10 BDL" became 10 EA).
An unrecognized unit is now a blocking `UOM_UNKNOWN` error; only a missing unit defaults to base.
Bundles were added to the synonym table and pack factors match on canonical unit names.

## D-012 Offline evals replay recorded re-rank answers
The cached golden format gained `cached.rerank` (lineNo → recorded L4 answer) so the offline gate
exercises layer 4 deterministically instead of silently skipping it. `--live --record` stores them.

## D-013 Relative imports without `.js`
Workspace packages are consumed as TypeScript source by tsx, vitest and Next. Turbopack does not map
`./x.js` to `./x.ts`, so relative imports carry no extension (`moduleResolution: Bundler`).

## D-014 The paywall gates posting, nothing else
A workspace without a live subscription may post `TRIAL_POSTED_ORDER_LIMIT` orders (default 25) to
its ERP. After that, and whenever a subscription lapses (`past_due` is a grace period), confirmed
orders are held as `confirmed` with a clear reason and post with one click once billing is fixed.
Intake, reading, matching, review and shadow mode are never limited: a prospect sees the value
before paying and a lapsed customer never loses an inbound order. Nothing is gated when Stripe is
not configured. The plan (§8) does not define a trial; this is a default to tune, including the
per-plan user limits on the price card, which are not enforced yet.

## D-015 Error reporting without an SDK
`apps/web/instrumentation.ts` logs one JSON line per failed request and, when `SENTRY_DSN` is set,
posts the event to Sentry's envelope endpoint with fetch. No request bodies, headers or query
strings are sent. Revisit when we want traces or client-side errors: then add the Sentry SDK.

## D-016 Legal pages are drafts with company details from the environment
`/terms` and `/privacy` describe what the product actually does (posting-only billing, no model
training, encrypted ERP credentials, deletion within 30 days on request). Company name, address,
contact, governing law and effective date come from `LEGAL_*` variables and render as visible
placeholders until set; `pnpm preflight` fails without them. They need a lawyer's review.
The 30-day deletion promise is carried out by hand today (docs/runbooks/LAUNCH.md).


---

# Earlier decisions (Phase 0/1 session, recorded 2026-11-07, merged 2026-12-01)

These predate D-001 and keep their original numbering. Where a later D-record supersedes one, the D-record wins.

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
