# Eval results

Append-only log written by `pnpm evals --write` (plan §7.3 #5, §7.6). The release gate: header and line
field accuracy ≥ 95%, line-match accuracy ≥ 90%, zero false auto-posts, mean cost per document under
budget (`DESK_MODEL_BUDGET_USD_PER_DOC`, $0.15 in Phase 1, $0.10 at MVP), and no regression against the
previous entry for the same set.

Sets:
- `demo` — 4 synthetic, fully labeled cases with cached outputs (offline CI gate). Not evidence of real-world accuracy.
- `<tenant>` — built from each prospect's real POs during the free audit (plan §5.4) and from the first 50
  confirmed orders per live tenant (plan §6.6). Real documents never leave the private golden store; only
  the scores are recorded here.

Phase 1 is done when a 100-document mixed set (clean PDF, scanned, Excel, email body, handwritten photo,
adversarial) from at least 5 prospects passes the gate in live mode.

## 2026-12-01 — set `demo` (cached)

- Prompts: extract-order.v1, classify.v1, rerank.v1 · Model: cached · Ref: 3c32d82
- Gate: **PASS**

| Metric | Value |
|---|---|
| Cases | 4 |
| Document type accuracy | 100.0% |
| Header field accuracy | 100.0% |
| Line recall | 100.0% |
| Line field accuracy | 100.0% |
| Match accuracy | 100.0% |
| Wrong-item rate | 0.0% |
| Customer identification | 100.0% |
| False auto-posts | 0 |
| Mean cost / document | $0.0000 |
| P95 latency | 0.0s |

| Kind | Cases | Header acc | Line acc | Match acc |
|---|---|---|---|---|
| excel | 2 | 100.0% | 100.0% | 100.0% |
| email_body | 1 | 100.0% | 100.0% | 100.0% |
| adversarial | 1 | 100.0% | 100.0% | 100.0% |
