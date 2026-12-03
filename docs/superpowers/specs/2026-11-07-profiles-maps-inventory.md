# GKP Monitor v2 — approved scope from conversation
Preserve the existing local Node.js / SQLite dashboard and `npm run dev` experience.
Add biodata per partner from latest WETTY `Data Mitra `, original units and contact link to WhatsApp.
Add overview map, per-partner map and warehouse map. Use the 16 source coordinates plus 44 successful coordinates pasted by the user, never infer points from addresses. Document these as source-derived, not physically verified. One extra partner lacks GPS.
Add warehouse inventory by partner and commodity from IN / SO / SISA STOK blocks. Keep HGL IN separate from current stock. Keep Trucuk and Trucuk III distinct. Unknown targets and shortages stay null.
Integrate both Excel and Google Sheets including hyperlink metadata. Coordinate cache keyed to identity and exact hyperlink so changed links cannot silently reuse stale pins. Show unmapped or ambiguous associations rather than merging unrelated identities.
Local-only server, no telemetry, no public data upload. Native local Web Mercator widget (ruling: CDN/library unavailable); OSM tiles internet-dependent with attribution, permitted referrer and standard browser caching.
Deliver one full ZIP including latest user Excel, seed coordinates, docs, tests and screenshots. No extra action/files needed from user. Live Google credentials are not available; test adapter via mocks, disclose limitation.
