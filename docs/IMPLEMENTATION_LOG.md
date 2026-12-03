> **Arsip v1.** Dokumen ini mencatat rancangan/bukti versi awal. Untuk implementasi dan snapshot terbaru lihat README.md, REVISI_V2.md dan HASIL_PENGUJIAN_V2.md.

# Implementation log
Ruling: all-local zero-external-dependency Node.js implementation selected to honor single npm run dev, preserve source/business contract, remove Python/Docker prerequisites. Native browser frontend replaces originally proposed React. This is not a Supabase deployment.
Pre-flight: adapters produce range cell maps; transform consumes those maps; store publishes one serialized dataset; API and UI read the same schema.
Task 1: in progress.

Task 1: complete — parser/number tests observed red then green; actual cached cells verified.
Task 2: complete — 41-partner totals/lineage, null target rules, ambiguity guards and source TOTAL guards passed.
Task 3: complete — SQLite idempotency/retention/overlap and localhost API security passed.
Task 4: complete — dashboard/detail/quality/source/log UI; Chromium harness 8 check groups passed with no page/console errors.
Ruling: browser administrator policy blocks direct localhost navigation; use offline render + real local HTTP bridge for DOM tests, document the limitation, and separately verify HTTP server.
Fix: a visually hidden absolute table header escaped its scroll container on mobile; reproduced 997 px document width at 390 px viewport, set scroll container position:relative, then verified 390 px.
Task 5: packaging verification in progress; clean ZIP excludes .env, SQLite/staging/lock, .git, and credentials.
Review: manual code review; no independent reviewer/subagent available. No public deployment or live Google credential use performed.
Task 5: complete — clean ZIP extracted into a path with spaces; npm run dev created .env/database and served 41 partners. 5 matched totals; clean npm test/check/etl passed. Credential-less Sheets check failed explicitly as designed.
Final artifact: GKP-Monitor-Lokal.zip; raw user Excel files included, no live credentials/.env/runtime database included.
