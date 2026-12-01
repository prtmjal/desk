# DESK — AI order desk for SMB distributors and light manufacturers

Every customer order your team receives, in whatever messy format, becomes a correct sales order in your ERP
within a minute, and your team only touches the exceptions. The plan of record is [docs/MASTER_PLAN.md](docs/MASTER_PLAN.md).

## Status (Phase 1 → 2)

| Area | State |
|---|---|
| Monorepo, CI, typecheck/test/eval gate | done |
| Core contract (`ExtractionOutput`, `OrderDraft`), matching L0/L1/L2/L4, UoM, rules, customer ID | done, 36 tests |
| Extraction pipeline (Anthropic structured output, normalizer for PDF/images/XLSX/CSV/DOCX/email) | done, 13 tests; live runs need `ANTHROPIC_API_KEY` |
| Database schema, RLS, PGlite tests, pg_trgm catalog index | done, 22 tests |
| ERP connectors | mock + CSV export; first real ERP in Phase 2 |
| Evals: golden format, scorer, gate, prospect report | done; real golden sets still to be collected |
| Web: marketing site, pricing, security, waitlist, Clerk-gated app shell | done; review queue UI is Phase 2 |
| Inbound email, durable jobs, storage, billing meters | Phase 2 |

## Quick start

```bash
pnpm install
pnpm test            # all packages (PGlite-backed db tests included)
pnpm evals           # offline release gate on packages/evals/golden/demo
pnpm --filter @desk/web dev   # marketing site + app shell on :3000 (no keys needed)
```

Run a prospect's POs (plan §5.4):

```bash
pnpm replay --items ./acme/items.csv --customers ./acme/customers.csv --dir ./acme/pos --report "Acme Electric" --erp "QuickBooks Online" --out ./acme/out
```

This writes one result JSON per document, `drafts.json`, and `report.md` (the one-page accuracy report).
`pnpm import-items --file items.csv` previews item-master coverage (UPC/MPN/price presence, SKU collisions).

## Layout

```
apps/web            Next.js 16 app: marketing, pricing, security, waitlist, Clerk-gated /app shell
packages/core       zod schemas, matching engine, UoM, customer identification, validation + auto-post rules
packages/extract    normalizer, prompts (versioned), Anthropic client, pipeline, FakeLlm for tests
packages/erp        connector interface, MockConnector, CsvConnector, item/customer CSV parsers
packages/db         Drizzle schema, migrations, RLS, withTenant(), PgCatalogIndex, seed, PGlite tests
packages/evals      golden-set format, scorer, release gate, prospect report
scripts             replay, import-items
docs                MASTER_PLAN.md, DECISIONS.md, EVALS.md, research/calls, runbooks
```

Environment variables: see `.env.example`. Nothing in Phase 0–1 requires third-party accounts except a Claude API key for live extraction.
