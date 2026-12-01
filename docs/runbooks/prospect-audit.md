# Runbook: free PO audit for a prospect (plan §5.4)

Goal: within a week of the discovery call, send a one-page accuracy report built from the prospect's own documents.

1. Ask for: an item-master export (SKU, description, UPC/MPN if they have them, UoM, pack size, list price), a customer
   list export (name, email domain or website, account number), and 50–100 recent customer POs (PDF/Excel/email).
   Anonymized is fine. Store under a private, non-synced folder, never in the repo.
2. Preview the item master: `pnpm import-items --file items.csv`. Low UPC/MPN coverage predicts more L2/L4 matches;
   SKU collisions after normalization need a note in the report.
3. Run: `pnpm replay --items items.csv --customers customers.csv --dir ./pos --report "<Company>" --erp "<ERP>" --out ./out`
   (needs `ANTHROPIC_API_KEY`). Watch the per-file table: cost per document should stay under $0.15.
4. Read `out/report.md`; spot-check 10 drafts against the source documents. Any wrong-item match (not an abstention)
   is a defect: open an issue with the line text and candidates before sending anything.
5. Label 20+ of the documents into a golden set `packages/evals/golden/<prospect-slug>/` (keep the set private if the
   documents are; only scores go into docs/EVALS.md). Run `pnpm evals --set <slug> --live --record --write`.
6. Send the report with the offer from §5.5 (60-day paid pilot, shadow mode first). Log the call in
   docs/research/calls/YYYY-MM-DD-company.md.
