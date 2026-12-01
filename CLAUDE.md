# DESK — AI order desk for distributors

## What this is
Read docs/MASTER_PLAN.md §1, §4, §6 before any product work. We are in **Phase 1 → 2** (see §7.5):
Phase 0 foundations and the Phase 1 extraction/matching core exist as code; Phase 1 is "done" only when
the 100-document golden set from real prospects passes the gate (≥95% field accuracy, ≥90% line-match,
<$0.15/document). Phase 2 (MVP app + first ERP) starts once design partners' ERP mix is known.
Current phase goal: run prospects' real POs through `pnpm replay`, build their golden sets, send accuracy reports.

## Non-negotiables
- Tenant isolation: every query is scoped by tenant_id through `withTenant()` in packages/db; RLS policies in
  packages/db/drizzle/0001_* must not be bypassed or weakened. The superuser bypasses RLS: never run app code as it.
- Pipeline steps are pure, persisted, replayable (docs/MASTER_PLAN.md §7.3). `processDocument` takes its LLM,
  catalog and ERP facts as dependencies; tests use `FakeLlm` and `InMemoryCatalog`.
- Prompts live in packages/extract/src/prompts/*.vN.md; bump version + CHANGELOG on any change.
- Run `pnpm evals` before proposing a merge that touches extract/, core/matching, or prompts. Report accuracy
  delta and cost per document. `pnpm evals --live --record` refreshes cached outputs (spends money; needs a key).
- Never post to a real ERP from tests; use `MockConnector` / `CsvConnector` and recorded fixtures.
- No secrets in code; env names are in .env.example. Never log document contents or customer PII.
- Deterministic before probabilistic (§6.6): add a rule or an alias before reaching for the model.
  Abstention is a feature; do not lower match thresholds to raise touchless rate.

## Commands
pnpm dev · pnpm test · pnpm typecheck · pnpm lint · pnpm evals · pnpm replay · pnpm db:generate · pnpm db:migrate
On this machine pnpm lives at `C:\Users\299112\AppData\Roaming\npm\pnpm` (not on PATH in Git Bash).

## Conventions
TypeScript strict; zod schemas in packages/core/src/schema are the source of truth (`ExtractionOutput` is what the
model returns, `OrderDraft` is what the app stores); packages export TypeScript source directly (no build step;
Next transpiles @desk/*); server actions for mutations; Inngest functions for anything >2s or external I/O (Phase 2);
conventional commits. Anthropic SDK via `messages.parse` + `zodOutputFormat`; model IDs come from env
(DESK_EXTRACT_MODEL, DESK_CLASSIFY_MODEL), prices in packages/extract/src/client.ts.

## Where things are
See docs/MASTER_PLAN.md §7.2. Decisions: docs/DECISIONS.md. Eval results: docs/EVALS.md. Golden sets:
packages/evals/golden/<set>/. Prospect call notes: docs/research/calls/.

## Working style
Plan first for any multi-file change; list files you will touch; write tests alongside; ask before adding dependencies.
