# Implementation ledger — 2026-11-07-gkp-v2
- Baseline extracted from user's v1 ZIP, 19/19 tests pass.
- Isolated local directory/branch; no user remote repository touched.
- Ruling: use pasted terminal results to reconstruct 44 coordinates; preserve provenance as user resolver log, not a newly verified external lookup. No second upload needed.
- Ruling: existing JS/Node architecture retained (not React rewrite).
- Ruling: external dependency downloads unavailable in build environment. Bundle a tested native Web Mercator/OSM map component instead of an unresolved CDN dependency. It uses standard OSM tiles on demand, displays attribution, supports grouped markers/pan/zoom, and keeps points visible offline with an explicit basemap warning.

- Source-change finding: latest WETTY has 17 tabs and updated totals E47=169521768, F47=167969443, V47=87053500; IN totals N46=8579280/N91=1486351. v1 fixture expectations updated only after tracing differences to those exact source cells. Logic unchanged.
- UI regression: Chromium interaction test found the Aneka Tani grouped marker intercepted by the nearby Karangkembang marker. Cause: equal stacking order. Group markers now receive higher z-index; list focus and zoom still expose individual nearby points. Same browser click test rerun.

- Task 1 complete: hyperlinks, trimmed tabs, readonly Google metadata and ranges.
- Task 2 complete: profiles, inventory, coordinates, lineage;5 KPI and6 stock checks match; all negative stocks preserved.
- Task 3 complete: 11 Chromium UI/layout groups passed using source harness + real API bridge; direct browser localhost navigation blocked by platform.
- Task 4 complete: readonly APIs/CSV/GeoJSON/CSP/origin restrictions tested. No secret/source static exposure.
- Task 5 complete: 46 tests and30 syntax modules passed again from freshly extracted ZIP; fresh startup/API and repeat ETL passed without npm install. No live Sheets/online OSM/Windows claim.
- Self-review confirmed no source workbook changes, no invented target/shortage/HGL stock, URL-bound coordinate cache, Trucuk III separate, no merged duplicate entities. No subagent tools available; review done in current session.
- Packaging verification first long tool invocation hit executor timeout after spawning fresh server; resumed API verification and all test commands against that same clean extraction. Product server remained healthy.
