/**
 * Generator Paparan Interaktif 16:9 (1 File HTML Mandiri — Tanpa Server!)
 * Membaca data terbaru dari SQLite lokal + logo BULOG (base64)
 * Output: Paparan_Interaktif_Mitra_Makloon_2026.html
 *
 * Fitur:
 * - 10 Slide Presentasi Interaktif 16:9 + Navigasi Keyboard (←/→/F) & Fullscreen
 * - 7 Variasi Grafik Interaktif (Doughnut, Column, Horizontal Bar, 100% Stacked Bar,
 *   Line with Markers, XY Scatter 41 Mitra, Pie) dengan hover tooltip & klik detail
 * - 5 Peta Interaktif Zoom In / Zoom Out / Drag / Pan / Scroll Wheel / Switch Basemap
 *   + Klik Pin → Popup Detail + Fokus Otomatis
 * - Toggle Satuan Ton/Kg real-time, Tab Peta/Tabel di dalam slide, Search/Sort tabel,
 *   dan Modal Biodata Lengkap Mitra (WhatsApp & Google Maps)
 */
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { ROOT } from '../server/config.mjs';
import { buildRegionalModel } from '../public/views-wilayah.js';

const dbPath = path.join(ROOT, 'data/runtime/monitor.sqlite');
const logoPath = path.join(ROOT, 'public/bulog-logo.png');
const stokPath = path.join(ROOT, 'data/stok-kancab-2026-11-30.json');
const outPath = path.join(ROOT, 'Paparan_Interaktif_Mitra_Makloon_2026.html');

const db = new DatabaseSync(dbPath, { readOnly: true });
const row = db.prepare('SELECT s.payload FROM current_snapshot c JOIN snapshots s ON s.id=c.snapshot_id WHERE c.id=1').get();
db.close();
if (!row) throw new Error('Snapshot SQLite belum tersedia. Jalankan npm run etl dahulu.');

const dataset = JSON.parse(row.payload);
const model = buildRegionalModel(dataset);
const logoBase64 = 'data:image/png;base64,' + fs.readFileSync(logoPath).toString('base64');

// Compact payload strictly needed for the interactive presentation
const deckData = {
  generatedAt: new Date().toISOString(),
  mode: dataset.mode,
  sourceDates: dataset.sourceDates,
  grand: model.grand,
  groups: model.groups.map(g => ({
    key: g.key,
    label: g.label,
    shortLabel: g.shortLabel,
    subtitle: g.subtitle,
    tone: g.tone,
    color: g.color,
    softBg: g.softBg,
    count: g.count,
    warehouseCount: g.warehouseCount,
    gkpProcured: g.gkpProcured,
    gkpMilled: g.gkpMilled,
    unmilledGkp: g.unmilledGkp,
    millingRate: g.millingRate,
    hglIn: g.hglIn,
    branIn: g.branIn,
    riceIn: g.riceIn,
    byproductIn: g.byproductIn,
    rendemenHgl: g.rendemenHgl,
    rendemenBran: g.rendemenBran,
    rendemenRice: g.rendemenRice,
    rendemenByproduct: g.rendemenByproduct,
    rendemenTotal: g.rendemenTotal,
    sharePartners: g.sharePartners,
    shareGkp: g.shareGkp,
    shareHgl: g.shareHgl,
    dryingCap: g.dryingCap,
    millingCap: g.millingCap,
    kecamatanBreakdown: g.kecamatanBreakdown,
    kabupatenBreakdown: g.kabupatenBreakdown,
    scaleCounts: g.scaleCounts,
    partners: g.partners.map(p => ({
      id: p.id,
      code: p.code,
      name: p.name,
      region: p.region,
      kabupaten: p.kabupaten,
      kecamatan: p.kecamatan,
      address: p.resolvedAddress || p.profile?.address || '',
      owner: p.profile?.owner || null,
      pic: p.profile?.pic || null,
      phoneRaw: p.profile?.phone?.raw || null,
      waUrl: p.profile?.phone?.waUrl || null,
      dryingRaw: p.profile?.drying?.raw || '—',
      millingRaw: p.profile?.milling?.raw || '—',
      scale: p.profile?.millingCategory || p.profile?.dryingCategory || null,
      config: p.profile?.configuration || null,
      contractNumber: p.profile?.administration?.contractNumber || null,
      gkpProcured: Number(p.metrics.gkp_procured?.value || 0),
      gkpMilled: Number(p.metrics.gkp_milled?.value || 0),
      hglIn: Number(p.metrics.hgl_in?.value || 0),
      branIn: Number(p.metrics.bran_in?.value || 0),
      riceIn: Number(p.metrics.rice_in?.value || 0),
      byproductIn: Number(p.metrics.byproduct_in?.value || 0),
      millingRate: p.analytics?.millingRate || 0,
      unmilledGkp: p.analytics?.unmilledGkp || 0,
      rendemenHgl: p.analytics?.rendemenHgl || 0,
      rendemenTotal: p.analytics?.rendemenTotal || 0,
      efficiencyLevel: p.analytics?.efficiencyLevel || 'standar',
      lat: p.resolvedLocation?.latitude ?? null,
      lng: p.resolvedLocation?.longitude ?? null,
      mapsUrl: p.resolvedLocation?.googleMapsUrl || null
    })),
    warehouses: g.warehouses.map(w => {
      const loc = g.warehouseLocs.find(l => (l.warehouseId || l.id) === w.id);
      return {
        id: w.id,
        name: w.name,
        region: g.key,
        kecamatan: w.kecamatan,
        address: w.profile?.address || '',
        pic: w.profile?.pic || w.profile?.owner || null,
        phoneRaw: w.profile?.phone?.raw || null,
        waUrl: w.profile?.phone?.waUrl || null,
        hglIn: Number(w.totals?.hgl?.in?.value || 0),
        branStock: w.totals?.bran?.stock?.value != null ? Number(w.totals.bran.stock.value) : null,
        riceStock: w.totals?.rice?.stock?.value != null ? Number(w.totals.rice.stock.value) : null,
        lat: loc?.location?.latitude ?? null,
        lng: loc?.location?.longitude ?? null,
        mapsUrl: loc?.location?.googleMapsUrl || null
      };
    })
  }))
};

const stokData = fs.existsSync(stokPath) ? JSON.parse(fs.readFileSync(stokPath, 'utf8')) : null;
const safeJson = JSON.stringify(deckData).replace(/</g, '\\u003c');
const safeStokJson = JSON.stringify(stokData).replace(/</g, '\\u003c');

const html = `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Paparan Interaktif · Mitra Makloon GKP 2026 — Perum BULOG KC Bojonegoro</title>
<style>
:root{
  --navy:#0c2647;--blue:#184e8e;--blue-soft:#edf4fc;--green:#1b7a44;--green-soft:#eaf6ef;
  --gold:#d98a0b;--gold-bright:#efa224;--gold-soft:#fff6e3;--purple:#6b4c9a;--purple-soft:#f3effa;
  --azure:#4d8ecc;--bg:#eef3f9;--card:#ffffff;--line:#d5e2f0;--ink:#0e294b;--text:#263e5a;--muted:#5c7795;
  --red:#c0392b;
  font-family:"Segoe UI",Inter,system-ui,-apple-system,sans-serif;
}
*{box-sizing:border-box}
html,body{margin:0;padding:0;height:100%;background:#0a1e38;color:var(--text);overflow:hidden;-webkit-font-smoothing:antialiased}
button,input,select{font:inherit}
button{cursor:pointer}
a{color:inherit;text-decoration:none}

/* Deck Shell */
.deck-shell{display:flex;flex-direction:column;height:100vh;width:100vw}
.deck-bar{height:52px;background:linear-gradient(90deg,#081c35 0%,#0f2e57 100%);border-bottom:1px solid #ffffff1a;display:flex;align-items:center;justify-content:space-between;padding:0 16px;gap:12px;flex-shrink:0;z-index:30}
.deck-brand{display:flex;align-items:center;gap:10px;flex-shrink:0}
.deck-logo{background:#fff;border-radius:7px;padding:3px 8px;display:flex;align-items:center}
.deck-logo img{height:24px;width:auto;display:block}
.deck-brand-text{color:#fff;font-size:11px;line-height:1.25}
.deck-brand-text b{display:block;font-size:11.5px;color:#ffc960;letter-spacing:.3px}
.deck-brand-text small{color:#a8c5e6;font-size:9.5px}

.deck-nav-wrap{display:flex;align-items:center;gap:4px;min-width:0;flex:1;justify-content:center}
.nav-scroll-btn{border:1px solid #ffffff26;background:#ffffff12;color:#dbeafe;border-radius:6px;width:24px;height:26px;font-size:13px;font-weight:800;display:grid;place-items:center;flex-shrink:0;transition:background .15s}
.nav-scroll-btn:hover{background:#ffffff2e;color:#fff}
.deck-nav-pills{display:flex;align-items:center;gap:5px;overflow-x:auto;scroll-behavior:smooth;scrollbar-width:thin;scrollbar-color:#efa22488 transparent;padding:3px 2px;min-width:0}
.deck-nav-pills::-webkit-scrollbar{height:4px}
.deck-nav-pills::-webkit-scrollbar-track{background:transparent}
.deck-nav-pills::-webkit-scrollbar-thumb{background:#efa22480;border-radius:4px}
.nav-pill{border:1px solid #ffffff22;background:#ffffff0d;color:#c7ddf5;border-radius:7px;padding:5px 10px;font-size:10.5px;font-weight:600;white-space:nowrap;transition:all .15s;display:inline-flex;align-items:center;gap:5px;flex-shrink:0}
.nav-pill:hover{background:#ffffff22;color:#fff}
.nav-pill.active{background:#efa224;border-color:#efa224;color:#0a1e38;box-shadow:0 2px 10px #efa22450}
.nav-pill .dot{width:7px;height:7px;border-radius:50%;display:inline-block}

.deck-controls{display:flex;align-items:center;gap:8px;flex-shrink:0}
.unit-pill{display:inline-flex;background:#ffffff14;border:1px solid #ffffff22;border-radius:7px;padding:2px}
.unit-pill button{border:0;background:transparent;color:#bdd5f0;font-size:10px;font-weight:650;padding:4px 9px;border-radius:5px}
.unit-pill button.active{background:#fff;color:var(--navy)}
.ctrl-btn{border:1px solid #ffffff26;background:#ffffff12;color:#fff;border-radius:7px;height:31px;padding:0 10px;font-size:10.5px;font-weight:600;display:inline-flex;align-items:center;gap:5px;transition:background .15s}
.ctrl-btn:hover{background:#ffffff28}
.ctrl-btn:disabled{opacity:.35;cursor:not-allowed}
.slide-counter{color:#ffd37d;font-size:11px;font-weight:700;min-width:46px;text-align:center;font-variant-numeric:tabular-nums}

.progress-rail{height:3px;background:#ffffff18;flex-shrink:0}
.progress-fill{height:100%;background:linear-gradient(90deg,#efa224,#38c276);transition:width .25s ease}

/* Slide Stage */
.deck-stage{flex:1;overflow-y:auto;overflow-x:hidden;background:var(--bg);position:relative}
.slide{display:none;min-height:100%;padding:18px 26px 24px;max-width:1620px;margin:0 auto;animation:slideIn .22s ease}
.slide.active{display:flex;flex-direction:column;gap:14px}
@keyframes slideIn{from{opacity:.4;transform:translateY(6px)}to{opacity:1;transform:none}}

/* Cover Slide */
.slide.cover-slide{max-width:none;padding:0;background:linear-gradient(135deg,#091e38 0%,#123764 60%,#184e8e 100%);color:#fff}
.cover-grid{display:grid;grid-template-columns:minmax(0,1.55fr) minmax(320px,0.85fr);min-height:calc(100vh - 55px)}
.cover-left{padding:44px 52px;display:flex;flex-direction:column;justify-content:center;position:relative}
.cover-logo-box{background:#fff;border-radius:14px;padding:12px 22px;width:fit-content;box-shadow:0 8px 28px #040d1a40;margin-bottom:28px}
.cover-logo-box img{height:48px;display:block}
.cover-kicker{color:#ffc960;font-size:11.5px;letter-spacing:2px;font-weight:700;margin-bottom:12px}
.cover-left h1{font-size:clamp(28px,3.4vw,44px);line-height:1.15;font-weight:800;margin:0 0 16px;color:#fff;letter-spacing:-.8px}
.cover-left p{font-size:14.5px;line-height:1.7;color:#c9ddf4;max-width:740px;margin:0 0 30px}
.cover-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin-bottom:24px}
.cover-kpi{background:#ffffff12;border:1px solid #ffffff22;border-top:3px solid #efa224;border-radius:11px;padding:14px 16px;backdrop-filter:blur(4px)}
.cover-kpi span{display:block;font-size:9px;letter-spacing:1px;color:#a8c7e8;font-weight:700}
.cover-kpi strong{display:block;font-size:21px;font-weight:800;color:#fff;margin:5px 0 4px;font-variant-numeric:tabular-nums}
.cover-kpi small{display:block;font-size:10px;color:#ffd37a}
.cover-actions{display:flex;gap:12px;flex-wrap:wrap}
.btn-hero{border:0;border-radius:9px;padding:12px 22px;font-size:12.5px;font-weight:700;display:inline-flex;align-items:center;gap:8px;transition:transform .15s,box-shadow .15s}
.btn-hero.gold{background:#efa224;color:#0a1e38;box-shadow:0 6px 20px #efa22440}
.btn-hero.gold:hover{transform:translateY(-2px);background:#f7b13b}
.btn-hero.outline{background:#ffffff14;color:#fff;border:1px solid #ffffff38}
.btn-hero.outline:hover{background:#ffffff26}

.cover-right{background:#0b2342c0;border-left:3px solid #efa224;padding:34px 28px;display:flex;flex-direction:column;justify-content:center;gap:12px}
.cover-right-head{color:#ffc960;font-size:11px;letter-spacing:1.6px;font-weight:700}
.cover-right-sub{color:#a8c5e6;font-size:11px;margin-top:-6px;margin-bottom:6px}
.cover-reg-card{background:#0f2e56;border:1px solid #ffffff24;border-left:5px solid #184e8e;border-radius:11px;padding:14px 16px;display:flex;justify-content:space-between;align-items:center;gap:12px;cursor:pointer;transition:transform .15s,background .15s,box-shadow .15s;text-align:left;width:100%}
.cover-reg-card:hover{transform:translateX(4px);background:#153c6e;box-shadow:0 8px 22px #040d1a40}
.cover-reg-card b{display:block;font-size:15px;color:#fff}
.cover-reg-card small{display:block;font-size:10px;color:#a8c5e6;margin-top:2px}
.cover-reg-card em{display:block;font-style:normal;font-size:10.5px;color:#ffd37a;margin-top:6px;font-weight:600}
.cover-reg-num{text-align:right;flex-shrink:0}
.cover-reg-num strong{display:block;font-size:26px;font-weight:800;color:#fff;line-height:1}
.cover-reg-num span{font-size:9.5px;color:#a8c5e6}

/* Standard Slide Header */
.slide-head{display:flex;justify-content:space-between;align-items:center;gap:16px;background:#fff;border:1px solid var(--line);border-left:5px solid var(--blue);border-radius:11px;padding:12px 18px;box-shadow:0 2px 8px #0c264708;flex-wrap:wrap}
.slide-head-left span{display:block;font-size:9.5px;letter-spacing:1.4px;font-weight:700;color:var(--blue)}
.slide-head-left h2{margin:2px 0 0;font-size:20px;font-weight:750;color:var(--navy);letter-spacing:-.3px}
.slide-head-right{display:flex;align-items:center;gap:8px;flex-wrap:wrap}

/* Cards & Grids */
.kpi-row-5{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:12px}
.kpi-row-6{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:11px}
.kpi-card{background:#fff;border:1px solid var(--line);border-top:4px solid var(--blue);border-radius:10px;padding:12px 14px;box-shadow:0 2px 6px #0c264706}
.kpi-card.clickable{cursor:pointer;transition:transform .15s,box-shadow .15s,border-color .15s}
.kpi-card.clickable:hover{transform:translateY(-2px);box-shadow:0 8px 20px #b4530924;border-color:#e8b76a}
.kpi-card span{display:block;font-size:9px;letter-spacing:.6px;font-weight:700;color:var(--muted)}
.kpi-card strong{display:block;font-size:19px;font-weight:800;color:var(--ink);margin:5px 0 3px;font-variant-numeric:tabular-nums;line-height:1.2}
.kpi-card small{display:block;font-size:9.5px;color:var(--blue);font-weight:600}

.sisa-strip{background:linear-gradient(90deg,#fff9ed 0%,#fffdf7 100%);border:1px solid #f0d093;border-left:5px solid #d97706;border-radius:10px;padding:10px 15px;display:flex;align-items:center;justify-content:space-between;gap:10px 16px;flex-wrap:wrap;box-shadow:0 2px 8px #b453090d}
.sisa-strip-title{font-size:11px;color:#78350f;line-height:1.45}
.sisa-strip-title b{color:#92400e}
.sisa-chips{display:flex;flex-wrap:wrap;gap:7px;align-items:center}
.sisa-chip{background:#fff;border:1px solid #e6b55c;color:#7c2d12;border-radius:8px;padding:5px 10px;font-size:10.5px;font-weight:650;display:inline-flex;align-items:center;gap:6px;cursor:pointer;transition:all .14s;box-shadow:0 1px 4px #b4530912}
.sisa-chip:hover{background:#fef3c7;border-color:#d97706;transform:translateY(-1px)}
.sisa-chip .sisa-code{background:#b45309;color:#fff;font-size:8.5px;font-weight:800;padding:1px 5px;border-radius:4px}
.sisa-chip strong{color:#b45309;font-variant-numeric:tabular-nums}
.sisa-badge{display:inline-block;background:#fef3c7;color:#b45309;border:1px solid #f3cf87;padding:2px 7px;border-radius:5px;font-size:9.5px;font-weight:800;font-variant-numeric:tabular-nums}
.sisa-zero{color:#1b7a44;font-size:10px;font-weight:650}

.panel{background:#fff;border:1px solid var(--line);border-radius:11px;box-shadow:0 2px 8px #0c264708;overflow:hidden;display:flex;flex-direction:column}
.panel-head{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 16px 8px;flex-wrap:wrap}
.panel-head h3{margin:0;font-size:13.5px;font-weight:700;color:var(--navy)}
.panel-head p{margin:2px 0 0;font-size:10px;color:var(--muted)}
.panel-body{padding:6px 16px 14px;flex:1;min-height:0}

/* Region Overview Cards (Slide 2) */
.reg-cards-4{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px}
.reg-card{background:#fff;border:1px solid var(--line);border-top:5px solid var(--blue);border-radius:12px;padding:16px;box-shadow:0 3px 10px #0c264708;display:flex;flex-direction:column;gap:10px;transition:transform .15s,box-shadow .15s;cursor:pointer}
.reg-card:hover{transform:translateY(-3px);box-shadow:0 12px 28px #0c264716}
.reg-card-top{display:flex;justify-content:space-between;align-items:flex-start}
.reg-card-top h3{margin:0;font-size:17px;font-weight:800;color:var(--navy)}
.reg-card-top small{display:block;font-size:10px;color:var(--muted);margin-top:2px}
.reg-count-pill{border-radius:10px;padding:6px 11px;text-align:center;border:1px solid}
.reg-count-pill strong{display:block;font-size:20px;line-height:1;font-weight:800}
.reg-count-pill span{font-size:9px;font-weight:700}
.reg-stat-list{display:grid;gap:6px;border-top:1px solid #edf3fa;border-bottom:1px solid #edf3fa;padding:10px 0;font-size:10.5px}
.reg-stat-list>div{display:flex;justify-content:space-between;gap:8px}
.reg-stat-list span{color:var(--muted)}
.reg-stat-list b{color:var(--ink);font-variant-numeric:tabular-nums;text-align:right}
.reg-cta{border:1px solid;border-radius:8px;padding:8px 10px;font-size:11px;font-weight:700;text-align:center;transition:filter .15s}
.reg-card:hover .reg-cta{filter:brightness(.95)}

.insight-strip{background:#fff;border:1px solid var(--line);border-left:5px solid var(--gold-bright);border-radius:10px;padding:12px 16px;font-size:11px;line-height:1.65;color:var(--text)}
.insight-strip b{color:var(--navy)}

/* Charts Layout */
.charts-grid-s3{display:grid;grid-template-columns:minmax(310px,0.9fr) minmax(0,1.65fr);gap:14px;flex:1}
.charts-right-stack{display:grid;grid-template-rows:1fr 1fr;gap:14px}
.charts-grid-s4{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.15fr);gap:14px;flex:1}
.charts-left-stack{display:grid;grid-template-rows:1fr 1fr;gap:14px}
.svg-chart{width:100%;height:100%;display:block;overflow:visible}
.chart-legend{display:flex;flex-wrap:wrap;gap:8px 14px;font-size:10px;color:var(--muted);justify-content:center;margin-top:6px}
.chart-legend-item{display:inline-flex;align-items:center;gap:5px;cursor:pointer;padding:2px 6px;border-radius:5px;transition:background .12s}
.chart-legend-item:hover{background:#eef4fc}
.chart-legend-item.off{opacity:.35;text-decoration:line-through}
.chart-legend-item i{width:9px;height:9px;border-radius:3px;display:inline-block}
.hover-bar,.hover-slice,.hover-dot{transition:opacity .15s,transform .15s;cursor:pointer}
.hover-bar:hover,.hover-slice:hover{opacity:.82}

/* Interactive Slippy Map */
.map-workspace{display:grid;grid-template-columns:300px minmax(0,1fr);flex:1;min-height:470px;border-top:1px solid var(--line)}
.map-sidebar{border-right:1px solid var(--line);background:#fafcff;display:flex;flex-direction:column;min-height:0;max-height:540px}
.map-sb-head{padding:10px 12px;border-bottom:1px solid var(--line);background:#f3f7fd;display:grid;gap:7px}
.map-search{width:100%;border:1px solid var(--line);border-radius:7px;padding:7px 10px;font-size:11px;outline:0}
.map-search:focus{border-color:var(--blue);box-shadow:0 0 0 2px #184e8e22}
.map-filter-pills{display:flex;flex-wrap:wrap;gap:4px}
.mini-pill{border:1px solid var(--line);background:#fff;color:var(--text);border-radius:6px;padding:4px 8px;font-size:9.5px;font-weight:650}
.mini-pill.active{background:var(--navy);border-color:var(--navy);color:#fff}
.map-sb-list{overflow-y:auto;flex:1}
.map-sb-item{padding:9px 12px;border-bottom:1px solid #e7eff8;cursor:pointer;transition:background .12s}
.map-sb-item:hover{background:#edf4fc}
.map-sb-item-top{display:flex;align-items:center;gap:6px;font-size:9px;margin-bottom:3px}
.map-sb-badge{padding:1px 6px;border-radius:4px;font-weight:700;font-size:8.5px}
.map-sb-item b{display:block;font-size:11px;color:var(--navy)}
.map-sb-item small{display:block;font-size:9.5px;color:var(--muted);margin-top:2px}

.map-stage{position:relative;overflow:hidden;background:#e4edf7;user-select:none;touch-action:none;cursor:grab;min-height:360px}
.map-stage:active{cursor:grabbing}
.map-tiles,.map-markers{position:absolute;inset:0;pointer-events:none}
.map-tiles{z-index:1}
.map-tile{position:absolute;top:0;left:0;width:256px;height:256px;pointer-events:none;user-select:none}
.map-markers{z-index:3}
.m-pin{position:absolute;transform:translate(-50%,-50%);width:28px;height:28px;border-radius:50%;border:2px solid #fff;color:#fff;font-size:8px;font-weight:800;display:grid;place-items:center;pointer-events:auto;box-shadow:0 2px 8px #0a1e3850;transition:transform .14s,box-shadow .14s;padding:0}
.m-pin:hover,.m-pin.selected{transform:translate(-50%,-50%) scale(1.22);z-index:20;box-shadow:0 0 0 4px #ffffffb0,0 4px 14px #0a1e3866}
.m-pin.wh-induk{border-radius:7px;background:var(--navy);border:2.2px solid var(--gold-bright);color:var(--gold-bright);width:29px;height:25px;font-size:8.5px;z-index:5}
.m-pin.wh-jp{border-radius:7px;background:#0f766e;border:2px solid #ffffff;color:#ffffff;width:27px;height:23px;font-size:8px;z-index:4}
.m-pin.multi{width:32px;height:32px;background:#5a4685;font-size:10px;z-index:6}
.map-legend-bar{position:absolute;bottom:8px;left:10px;z-index:13;background:#fffffff2;border:1px solid #cddff1;border-radius:7px;padding:4px 10px;display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:9px;font-weight:650;color:var(--navy);box-shadow:0 2px 8px #0c264715}
.map-legend-bar span{display:inline-flex;align-items:center;gap:4px}
.lg-dot{width:9px;height:9px;border-radius:50%;display:inline-block}
.lg-induk{width:13px;height:11px;border-radius:3px;background:var(--navy);border:1.5px solid var(--gold-bright);display:inline-block}
.lg-jp{width:13px;height:11px;border-radius:3px;background:#0f766e;border:1.5px solid #99f6e4;display:inline-block}
.map-hud-controls{position:absolute;top:12px;right:12px;z-index:15;display:grid;border-radius:8px;overflow:hidden;border:1px solid #c9dcef;box-shadow:0 3px 12px #0c264720}
.map-hud-controls button{width:34px;height:34px;border:0;border-bottom:1px solid #e1ecf8;background:#fff;color:var(--navy);font-size:18px;font-weight:700;display:grid;place-items:center}
.map-hud-controls button:last-child{border-bottom:0}
.map-hud-controls button:hover{background:#edf4fc}
.map-hud-top-left{position:absolute;top:12px;left:12px;z-index:15;display:flex;gap:6px;flex-wrap:wrap}
.map-chip{background:#fffffff2;border:1px solid #cddff1;border-radius:7px;padding:5px 10px;font-size:10px;font-weight:650;color:var(--navy);box-shadow:0 2px 8px #0c264715;display:inline-flex;align-items:center;gap:5px}
.map-chip button{border:0;background:transparent;color:var(--blue);font-weight:700;padding:0;font-size:10px}
.map-attrib{position:absolute;bottom:4px;right:6px;z-index:12;background:#ffffffeb;padding:2px 7px;border-radius:4px;font-size:8.5px;color:var(--muted)}
.map-popup{position:absolute;top:12px;right:56px;z-index:25;width:295px;max-width:calc(100% - 72px);max-height:calc(100% - 28px);overflow-y:auto;background:#fff;border:1px solid #c7dbf0;border-radius:12px;padding:14px 16px;box-shadow:0 14px 36px #0a1e3838}
.map-popup[hidden]{display:none}
.popup-x{position:absolute;top:8px;right:10px;border:0;background:#eef4fc;color:var(--navy);width:24px;height:24px;border-radius:6px;font-size:15px;font-weight:700}
.popup-entity{padding-bottom:10px;margin-bottom:10px;border-bottom:1px solid #e7eff8}
.popup-entity:last-of-type{border-bottom:0;margin-bottom:0;padding-bottom:0}
.popup-entity small{display:block;font-size:9px;font-weight:700;letter-spacing:.5px;color:var(--muted);text-transform:uppercase}
.popup-entity h4{margin:3px 0 4px;font-size:13px;color:var(--navy)}
.popup-entity p{margin:0 0 8px;font-size:10px;color:var(--muted);line-height:1.45}
.popup-grid{display:grid;grid-template-columns:1fr 1fr;gap:5px 8px;background:#f4f8fd;border:1px solid #e1ecf8;border-radius:7px;padding:7px 9px;font-size:9.5px;margin-bottom:9px}
.popup-grid b{color:var(--ink)}
.popup-links{display:flex;gap:6px;flex-wrap:wrap}
.popup-btn{border:1px solid var(--line);background:#f3f7fd;color:var(--blue);border-radius:6px;padding:5px 9px;font-size:9.5px;font-weight:700;display:inline-flex;align-items:center;gap:4px}
.popup-btn.primary{background:var(--blue);border-color:var(--blue);color:#fff}
.popup-btn.wa{background:#eaf6ef;border-color:#b8e2c9;color:#146c3a}

/* Regional Slide Split & Sub-tabs */
.sub-tabs{display:inline-flex;background:#e6eef8;border-radius:8px;padding:3px;gap:3px}
.sub-tabs button{border:0;background:transparent;color:#426285;padding:6px 13px;border-radius:6px;font-size:11px;font-weight:700}
.sub-tabs button.active{background:#fff;color:var(--navy);box-shadow:0 2px 6px #0c264718}
.reg-visual-grid{display:grid;grid-template-columns:minmax(0,1.08fr) minmax(0,1fr);gap:14px;flex:1;min-height:430px}
.reg-right-col{display:grid;grid-template-rows:minmax(220px,1.15fr) minmax(175px,0.85fr);gap:12px}
.reg-bottom-split{display:grid;grid-template-columns:1fr 1.15fr;gap:12px}

/* Interactive Tables */
.tbl-toolbar{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:0 16px 10px;flex-wrap:wrap}
.tbl-wrap{overflow:auto;max-height:430px}
table{width:100%;border-collapse:collapse;font-size:11px}
thead th{position:sticky;top:0;z-index:2;background:#0c2647;color:#fff;font-size:9.5px;font-weight:700;padding:9px 10px;text-align:left;white-space:nowrap;cursor:pointer;user-select:none}
thead th.num,tbody td.num,tfoot td.num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
tbody td{padding:8px 10px;border-bottom:1px solid #e9f0f8;color:var(--text);vertical-align:middle}
tbody tr{transition:background .1s;cursor:pointer}
tbody tr:nth-child(even){background:#f8fbfe}
tbody tr:hover{background:#e9f3fe}
tfoot td{background:#edf4fc;border-top:2px solid #bdd4ee;font-weight:800;color:var(--navy);padding:9px 10px}
.code-chip{display:inline-block;padding:2px 7px;border-radius:5px;font-size:9.5px;font-weight:800}
.rend-pill{display:inline-block;padding:2px 7px;border-radius:5px;font-size:9.5px;font-weight:700}
.rend-pill.opt{background:#eaf6ef;color:#156e3b}
.rend-pill.std{background:#edf4fc;color:#184e8e}
.rend-pill.low{background:#fdeeee;color:#b83e2e}

/* Warehouse Cards */
.wh-mini-list{display:grid;gap:6px;overflow-y:auto;max-height:195px}
.wh-group-hdr{font-size:9px;font-weight:800;letter-spacing:.5px;text-transform:uppercase;padding:3px 6px;border-radius:5px;display:flex;align-items:center;justify-content:space-between;margin-top:2px}
.wh-group-hdr.induk{background:#0c2647;color:#ffc960}
.wh-group-hdr.jp{background:#e6f7f5;color:#0f766e;border:1px solid #99e2d8}
.wh-mini-item{background:#f7fafe;border:1px solid #dce8f5;border-radius:7px;padding:7px 10px;display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:10px;cursor:pointer}
.wh-mini-item.is-induk{border-left:3.5px solid #efa224;background:#f4f7fc}
.wh-mini-item.is-jp{border-left:3.5px solid #0f766e;background:#f4fbfa}
.wh-mini-item:hover{background:#ebf3fd;border-color:#aac7e8}
.wh-mini-item b{display:block;color:var(--navy);font-size:10.5px}
.wh-mini-item small{color:var(--muted);font-size:9px}
.wh-tag{display:inline-block;font-size:8px;font-weight:800;padding:1px 5px;border-radius:4px;margin-right:4px;vertical-align:middle}
.wh-tag.induk{background:#0c2647;color:#ffc960}
.wh-tag.jp{background:#0f766e;color:#fff}
.wh-toggles{display:inline-flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:10.5px;font-weight:650}
.wh-toggles label{display:inline-flex;align-items:center;gap:5px;cursor:pointer;padding:3px 8px;border-radius:6px;border:1px solid var(--line);background:#fff}
.wh-toggles label.tg-induk{border-color:#0c264740;color:#0c2647}
.wh-toggles label.tg-jp{border-color:#0f766e50;color:#0f766e}

/* Floating Tooltip & Partner Detail Modal */
#chart-tooltip{position:fixed;z-index:100;pointer-events:none;background:#0a1e38f5;color:#fff;border:1px solid #ffffff28;border-radius:8px;padding:8px 11px;font-size:10.5px;line-height:1.5;box-shadow:0 8px 24px #040d1a50;max-width:270px;display:none}
#chart-tooltip b{color:#ffc960}

.modal-backdrop{position:fixed;inset:0;background:#07172ca0;backdrop-filter:blur(3px);z-index:80;display:none;place-items:center;padding:18px}
.modal-backdrop.open{display:grid}
.modal-card{background:#fff;border-radius:14px;width:min(680px,95vw);max-height:90vh;overflow-y:auto;box-shadow:0 24px 60px #040d1a55;border:1px solid #cde0f3}
.modal-head{background:linear-gradient(135deg,#0c2647,#184e8e);color:#fff;padding:18px 22px;display:flex;justify-content:space-between;align-items:flex-start;gap:14px}
.modal-head span{font-size:9.5px;letter-spacing:1.2px;color:#ffc960;font-weight:700}
.modal-head h3{margin:3px 0 0;font-size:18px}
.modal-close{border:0;background:#ffffff24;color:#fff;width:30px;height:30px;border-radius:8px;font-size:18px;font-weight:700}
.modal-body{padding:18px 22px;display:grid;gap:14px}
.modal-kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}
.modal-kpis>div{background:#f4f8fd;border:1px solid var(--line);border-radius:9px;padding:10px 12px}
.modal-kpis span{display:block;font-size:9px;color:var(--muted);font-weight:650}
.modal-kpis b{display:block;font-size:15px;color:var(--navy);margin-top:3px}
.modal-info-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px 16px;font-size:11px}
.modal-info-grid dt{font-size:9px;color:var(--muted);font-weight:700;text-transform:uppercase;margin-bottom:2px}
.modal-info-grid dd{margin:0;color:var(--ink);font-weight:550;line-height:1.45}
.modal-foot{display:flex;gap:10px;flex-wrap:wrap;padding-top:10px;border-top:1px solid var(--line)}

/* Update Stok Kancab (1-Page Executive View) */
.stok-grid{display:grid;grid-template-columns:minmax(345px,0.88fr) minmax(0,1.62fr);gap:13px;flex:1;min-height:430px}
.stok-left-col{display:grid;grid-template-rows:auto 1fr;gap:12px;min-height:0}
.stok-tbl-compact table{font-size:10px}
.stok-tbl-compact thead th{padding:7px 7px;font-size:8.8px}
.stok-tbl-compact tbody td{padding:6px 7px}
.stok-tbl-compact tfoot td{padding:7px 7px;font-size:9.8px}
.stok-tbl-compact .tbl-wrap{max-height:475px}
.cat-dot{width:8px;height:8px;border-radius:3px;display:inline-block;flex-shrink:0}
.wh-tag.lainnya{background:#475569;color:#fff}
.occ-pill{display:inline-block;padding:2px 6px;border-radius:5px;font-size:9px;font-weight:800;font-variant-numeric:tabular-nums}
.occ-pill.low{background:#eaf6ef;color:#156e3b}
.occ-pill.mid{background:#fef3c7;color:#b45309}
.occ-pill.high{background:#fdeeee;color:#b91c1c}
.occ-bar{height:8px;background:#e2ecf7;border-radius:99px;overflow:hidden;margin-top:5px}
.occ-bar-fill{height:100%;border-radius:99px;transition:width .25s ease}
.wh-summary-row{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:11px}
.wh-sum-card{background:linear-gradient(135deg,#0c2647 0%,#143a6b 100%);color:#fff;border-radius:11px;padding:11px 16px;display:flex;justify-content:space-between;align-items:center;gap:12px;cursor:pointer;border:1px solid #184e8e;border-left:5px solid #efa224;box-shadow:0 4px 14px #0c264718;transition:transform .14s,box-shadow .14s}
.wh-sum-card:hover{transform:translateY(-2px);box-shadow:0 8px 20px #0c264728}
.wh-sum-card.is-induk{background:linear-gradient(135deg,#102f58 0%,#1c4c8a 100%);border-left-color:#ffc960}
.wh-sum-card.is-jp{background:linear-gradient(135deg,#0d5c55 0%,#0f766e 100%);border-color:#0f766e;border-left-color:#5eead4}
.wh-sum-card span{display:block;font-size:9px;letter-spacing:.9px;font-weight:750;color:#c7ddf5;text-transform:uppercase}
.wh-sum-card.is-jp span{color:#ccfbf1}
.wh-sum-card b{display:block;font-size:12.5px;margin-top:3px;color:#fff;font-weight:700}
.wh-sum-card small{display:block;font-size:9.5px;color:#ffd37d;margin-top:2px;font-weight:600}
.wh-sum-card.is-jp small{color:#99f6e4}
.wh-sum-num{text-align:right;flex-shrink:0}
.wh-sum-num strong{display:block;font-size:26px;font-weight:850;line-height:1;color:#fff;font-variant-numeric:tabular-nums}
.wh-sum-num em{display:block;font-style:normal;font-size:9.5px;color:#c7ddf5;margin-top:2px;font-weight:650}
.popup-cap-highlight{background:linear-gradient(135deg,#eff6ff 0%,#fffbeb 100%);border:1.5px solid #efa224;border-radius:9px;padding:8px 10px;margin:0 0 8px}
.popup-cap-highlight.is-jp{background:linear-gradient(135deg,#f0fdfa 0%,#ecfeff 100%);border-color:#0f766e}
.popup-cap-top{display:flex;justify-content:space-between;align-items:baseline;gap:8px}
.popup-cap-top span{font-size:8.5px;font-weight:800;letter-spacing:.6px;color:#5c7795;text-transform:uppercase}
.popup-cap-val{font-size:15px;font-weight:850;color:#0c2647;font-variant-numeric:tabular-nums;margin-top:1px}
.popup-cap-highlight.is-jp .popup-cap-val{color:#0d5c55}
.popup-cap-sub{font-size:9px;color:#475569;margin-top:2px;display:flex;justify-content:space-between;gap:6px}
.map-region-bar{display:flex;align-items:center;gap:6px;flex-wrap:wrap;background:#fff;border:1px solid var(--line);border-radius:10px;padding:8px 12px;box-shadow:0 2px 6px #0c264706}
.map-region-btn{border:1px solid var(--line);background:#f7fafe;color:var(--navy);border-radius:8px;padding:6px 12px;font-size:11px;font-weight:700;display:inline-flex;align-items:center;gap:6px;transition:all .14s}
.map-region-btn:hover{background:#ebf3fd;border-color:#9fc0e6}
.map-region-btn.active{background:var(--navy);border-color:var(--navy);color:#fff;box-shadow:0 3px 10px #0c264726}
.map-region-btn .rdot{width:8px;height:8px;border-radius:50%;display:inline-block}

/* Responsive */
@media(max-width:1180px){
  .cover-grid{grid-template-columns:1fr}
  .reg-cards-4,.kpi-row-5,.kpi-row-6{grid-template-columns:repeat(2,1fr)}
  .charts-grid-s3,.charts-grid-s4,.reg-visual-grid,.map-workspace,.stok-grid,.wh-summary-row{grid-template-columns:1fr}
  .map-sidebar{max-height:220px;border-right:0;border-bottom:1px solid var(--line)}
}
@media print{
  html,body{background:#fff;overflow:visible;height:auto}
  .deck-bar,.progress-rail{display:none!important}
  .deck-shell{height:auto}
  .deck-stage{padding:0;overflow:visible}
  .tbl-wrap,.stok-tbl-compact .tbl-wrap{max-height:none;overflow:visible}
}
</style>
</head>
<body>
<div class="deck-shell">
  <header class="deck-bar">
    <div class="deck-brand">
      <div class="deck-logo"><img src="${logoBase64}" alt="BULOG"></div>
      <div class="deck-brand-text"><b>PAPARAN GKP 2026</b><small>KC Bojonegoro · 41 Mitra</small></div>
    </div>
    <div class="deck-nav-wrap">
      <button class="nav-scroll-btn" id="nav-left" title="Geser menu ke kiri">‹</button>
      <nav class="deck-nav-pills" id="top-nav"></nav>
      <button class="nav-scroll-btn" id="nav-right" title="Geser menu ke kanan">›</button>
    </div>
    <div class="deck-controls">
      <div class="unit-pill" aria-label="Satuan">
        <button data-unit="ton" class="active">Ton</button>
        <button data-unit="kg">Kg</button>
      </div>
      <button class="ctrl-btn" id="btn-prev" title="Slide sebelumnya (←)">←</button>
      <span class="slide-counter" id="slide-counter">1 / 7</span>
      <button class="ctrl-btn" id="btn-next" title="Slide berikutnya (→)">→</button>
      <button class="ctrl-btn" id="btn-fs" title="Layar penuh (F)">⛶ Fullscreen</button>
    </div>
  </header>
  <div class="progress-rail"><div class="progress-fill" id="progress-fill" style="width:14%"></div></div>
  <main class="deck-stage" id="deck-stage"></main>
</div>

<div id="chart-tooltip"></div>
<div class="modal-backdrop" id="partner-modal" role="dialog" aria-modal="true">
  <div class="modal-card" id="partner-modal-card"></div>
</div>

<script>
const DATA = ${safeJson};
const STOK_DATA = ${safeStokJson};
const LOGO = ${JSON.stringify(logoBase64)};

const SLIDES = [
  { id: 'cover', label: '1. Cover', dot: '#efa224' },
  { id: 'stok-kancab', label: '2. Manajemen Logistik', dot: '#0f766e' },
  { id: 'overview', label: '3. Overview Mitra', dot: '#184e8e' },
  { id: 'map-all', label: '4. Peta Interaktif & Wilayah', dot: '#4d8ecc' },
  { id: 'compare', label: '5. Volume & Kapasitas', dot: '#184e8e' },
  { id: 'rendemen', label: '6. Rendemen & Matriks', dot: '#1b7a44' },
  { id: 'summary', label: '7. Konsolidasi', dot: '#0c2647' }
];

const state = {
  slideIdx: 0,
  unit: 'ton',
  basemap: 'esri',
  mapView: 'all',
  mapAllRegion: 'all',
  mapAllShowInduk: true,
  mapAllShowJp: true,
  mapAllSearch: '',
  regShowInduk: { Bojonegoro: true, Lamongan: true, Tuban: true, 'Luar Wilayah': true },
  regShowJp: { Bojonegoro: true, Lamongan: true, Tuban: true, 'Luar Wilayah': true },
  scatterHidden: new Set(),
  regTab: { Bojonegoro: 'visual', Lamongan: 'visual' },
  stokTab: 'summary',
  stokWhFilter: 'all',
  stokWhSearch: '',
  stokWhSort: { col: 'beras_total', dir: -1 },
  stokSkuCat: 'all',
  stokSkuSearch: '',
  tblSearch: {},
  tblSort: {}
};

// Klasifikasi resmi Gudang Induk BULOG (4) vs Gudang JP / Jasa Penyimpanan (10) + Integrasi Kapasitas & Stok ERP 30 Nov
const INDUK_IDS = new Set(['W011', 'W012', 'W013', 'W014']);
const WH_META = {
  W001: 'Kompleks Pergudangan JP PT. BGRLI (Gudang Baureno)',
  W002: 'Kompleks Pergudangan JP PT. BGRLI (Gudang Sugihwaras)',
  W003: 'Kompleks Pergudangan JP PT. BGRLI (Gudang Trucuk)',
  W004: 'Kompleks Pergudangan JP PT. BGRLI (Gudang Gedongombo)',
  W005: 'Kompleks Pergudangan JP PT. BGRLI (Gudang Sukowati)',
  W006: 'Kompleks Pergudangan JP PT. JPLB (Gudang Babat)',
  W007: 'Kompleks Pergudangan JP PT. BGRLI (Gudang Kedungpring)',
  W008: 'Kompleks Pergudangan JP PT. BGRLI (Gudang Lamongrejo)',
  W009: 'Kompleks Pergudangan JP PT. JPLB (Gudang Kembangbahu)',
  W010: 'Kompleks Pergudangan JP PT. JPLB (Gudang Aneka Tani Sejahtera)',
  W011: 'Kompleks Pergudangan Karangkembang (Induk BULOG)',
  W012: 'Kompleks Pergudangan Sukorejo (Induk BULOG)',
  W013: 'Kompleks Pergudangan Wire (Induk BULOG)',
  W014: 'Kompleks Pergudangan Sumengko (Induk BULOG)'
};
const stokWhById = new Map((STOK_DATA?.warehouses || []).filter(x => x.whId).map(x => [x.whId, x]));
for (const g of DATA.groups) {
  for (const w of g.warehouses) {
    w.whType = INDUK_IDS.has(w.id) ? 'induk' : 'jp';
    w.whTypeLabel = w.whType === 'induk' ? 'Gudang Induk' : 'Gudang JP';
    w.profileLabel = WH_META[w.id] || '';
    const sw = stokWhById.get(w.id) || null;
    w.units = sw?.units ?? null;
    w.capacityKg = sw?.capacityKg ?? null;
    w.capacityBreakdown = sw?.capacityBreakdown || null;
    w.operator = sw?.operator || (w.whType === 'induk' ? 'Perum BULOG (Induk)' : 'Jasa Pergudangan (JP)');
    w.berasPso = sw?.beras_pso ?? 0;
    w.berasKom = sw?.beras_kom ?? 0;
    w.berasTotal = sw?.beras_total ?? 0;
    w.bekatulErp = sw?.bekatul ?? 0;
    w.menirErp = sw?.menir ?? 0;
    w.minyakErp = sw?.minyak ?? 0;
    w.gulaErp = sw?.gula ?? 0;
    w.jagungErp = sw?.jagung ?? 0;
    w.kemasanErp = sw?.kemasan ?? 0;
    w.resvBeras = sw?.resv_beras ?? 0;
    w.occupancyPct = sw?.occupancyPct ?? null;
    w.freeCapacityKg = sw?.freeCapacityKg ?? null;
    w.erpLots = sw?.lots ?? 0;
    w.erpItems = sw?.items || [];
    w.erpFullName = sw?.fullName || w.profileLabel;
  }
  g.warehousesInduk = g.warehouses.filter(w => w.whType === 'induk');
  g.warehousesJp = g.warehouses.filter(w => w.whType === 'jp');
  g.indukCount = g.warehousesInduk.length;
  g.jpCount = g.warehousesJp.length;
  for (const p of g.partners) {
    if (p.unmilledGkp == null) p.unmilledGkp = Math.max(0, (p.gkpProcured || 0) - (p.gkpMilled || 0));
  }
  g.unmilledGkp = g.unmilledGkp != null ? g.unmilledGkp : g.partners.reduce((s, p) => s + (p.unmilledGkp || 0), 0);
  g.unmilledPartners = g.partners.filter(p => (p.unmilledGkp || 0) > 0).sort((a, b) => b.unmilledGkp - a.unmilledGkp);
}
DATA.grand.warehousesInduk = DATA.groups.reduce((s, g) => s + g.indukCount, 0);
DATA.grand.warehousesJp = DATA.groups.reduce((s, g) => s + g.jpCount, 0);
DATA.grand.unmilledGkp = Math.max(0, (DATA.grand.gkpProcured || 0) - (DATA.grand.gkpMilled || 0));

const allPartners = DATA.groups.flatMap(g => g.partners);
const unmilledPartners = allPartners.filter(p => (p.unmilledGkp || 0) > 0).sort((a, b) => b.unmilledGkp - a.unmilledGkp);
const allWarehouses = DATA.groups.flatMap(g => g.warehouses);
const partnerById = new Map(allPartners.map(p => [p.id, p]));
const warehouseById = new Map(allWarehouses.map(w => [w.id, w]));
const groupByKey = new Map(DATA.groups.map(g => [g.key, g]));
const activeMaps = new Map();

const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmtNum = (n, d = 0) => n == null ? '—' : new Intl.NumberFormat('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
const fmtQty = (kg, d = 0) => kg == null ? '—' : fmtNum(state.unit === 'ton' ? kg / 1000 : kg, state.unit === 'ton' ? d : 0);
const fmtPct = (v, d = 2) => fmtNum(v || 0, d) + '%';

/* ---------------- Tooltip Helper ---------------- */
const tooltip = document.getElementById('chart-tooltip');
function showTip(evt, htmlContent) {
  tooltip.innerHTML = htmlContent;
  tooltip.style.display = 'block';
  const x = Math.min(window.innerWidth - 285, evt.clientX + 14);
  const y = Math.min(window.innerHeight - 120, evt.clientY + 14);
  tooltip.style.left = Math.max(8, x) + 'px';
  tooltip.style.top = Math.max(8, y) + 'px';
}
function hideTip() { tooltip.style.display = 'none'; }

/* ---------------- Partner Detail Modal ---------------- */
function openPartnerModal(pid) {
  const p = partnerById.get(pid);
  if (!p) return;
  const g = groupByKey.get(p.region);
  const modal = document.getElementById('partner-modal');
  const card = document.getElementById('partner-modal-card');
  const mapsUrl = p.mapsUrl || (p.lat && p.lng ? \`https://www.google.com/maps/search/?api=1&query=\${p.lat},\${p.lng}\` : null);
  card.innerHTML = \`
    <div class="modal-head" style="background:linear-gradient(135deg,#0c2647,\${g?.color || '#184e8e'})">
      <div>
        <span>DETAIL MITRA MAKLOON · \${h(p.code)} · \${h(p.region.toUpperCase())}</span>
        <h3>\${h(p.name)}</h3>
      </div>
      <button class="modal-close" onclick="closePartnerModal()">×</button>
    </div>
    <div class="modal-body">
      <div class="modal-kpis">
        <div><span>GKP Pengadaan</span><b>\${fmtQty(p.gkpProcured, 1)} \${state.unit}</b></div>
        <div><span>GKP Olah (\${fmtPct(p.millingRate, 1)})</span><b>\${fmtQty(p.gkpMilled, 1)} \${state.unit}</b></div>
        <div style="\${p.unmilledGkp > 0 ? 'background:#fff8eb;border-color:#f0c674' : ''}"><span>Sisa Pengolahan GKP</span><b style="color:\${p.unmilledGkp > 0 ? '#b45309' : '#1b7a44'}">\${p.unmilledGkp > 0 ? fmtQty(p.unmilledGkp, 1) + ' ' + state.unit : '0 (Selesai)'}</b></div>
        <div><span>HGL Masuk (\${fmtPct(p.rendemenHgl, 2)})</span><b style="color:\${g?.color || '#184e8e'}">\${fmtQty(p.hglIn, 1)} \${state.unit}</b></div>
      </div>
      <dl class="modal-info-grid">
        <div><dt>Wilayah / Lokasi</dt><dd>\${p.kecamatan ? 'Kec. ' + h(p.kecamatan) + ', ' : ''}Kab. \${h(p.kabupaten || p.region)}</dd></div>
        <div><dt>Pemilik / PIC</dt><dd>\${h(p.owner || '—')} \${p.pic ? ' · PIC: ' + h(p.pic) : ''}</dd></div>
        <div><dt>Kapasitas Drying</dt><dd>\${h(p.dryingRaw)} \${p.scale ? '(Skala ' + h(p.scale) + ')' : ''}</dd></div>
        <div><dt>Kapasitas Penggilingan</dt><dd>\${h(p.millingRaw)} \${p.config ? ' · ' + h(p.config) : ''}</dd></div>
        <div><dt>Hasil Samping Masuk</dt><dd>\${fmtQty(p.byproductIn, 1)} \${state.unit} (Bekatul \${fmtQty(p.branIn, 1)} · Menir \${fmtQty(p.riceIn, 1)})</dd></div>
        <div><dt>Total Rendemen Produk</dt><dd>\${fmtPct(p.rendemenTotal, 2)} · Nomor PK: \${h(p.contractNumber || '—')}</dd></div>
        <div style="grid-column:1/-1"><dt>Alamat Lengkap</dt><dd>\${h(p.address || '—')}</dd></div>
      </dl>
      <div class="modal-foot">
        \${p.waUrl ? \`<a class="popup-btn wa" href="\${h(p.waUrl)}" target="_blank" rel="noopener">💬 Hubungi WhatsApp (\${h(p.phoneRaw)})</a>\` : ''}
        \${mapsUrl ? \`<a class="popup-btn primary" href="\${h(mapsUrl)}" target="_blank" rel="noopener">📍 Buka di Google Maps</a>\` : ''}
        <button class="popup-btn" onclick="closePartnerModal()">Tutup</button>
      </div>
    </div>\`;
  modal.classList.add('open');
}
function openUnmilledModal() {
  const modal = document.getElementById('partner-modal');
  const card = document.getElementById('partner-modal-card');
  const g = DATA.grand;
  const pctSisa = g.gkpProcured ? (g.unmilledGkp / g.gkpProcured * 100) : 0;
  card.innerHTML = \`
    <div class="modal-head" style="background:linear-gradient(135deg,#78350f,#b45309)">
      <div>
        <span>MONITORING SISA PENGOLAHAN GKP · CABANG BOJONEGORO</span>
        <h3>Rincian Sisa Pengolahan GKP per Mitra</h3>
      </div>
      <button class="modal-close" onclick="closePartnerModal()">×</button>
    </div>
    <div class="modal-body">
      <div class="modal-kpis">
        <div><span>Total GKP Pengadaan</span><b>\${fmtQty(g.gkpProcured, 1)} \${state.unit}</b></div>
        <div><span>Sudah Diolah (\${fmtPct(g.millingRate, 2)})</span><b>\${fmtQty(g.gkpMilled, 1)} \${state.unit}</b></div>
        <div style="background:#fff8eb;border-color:#f0c674"><span>Sisa Belum Diolah</span><b style="color:#b45309">\${fmtQty(g.unmilledGkp, 1)} \${state.unit}</b></div>
        <div><span>Mitra Tersisa</span><b style="color:\${unmilledPartners.length ? '#b45309' : '#1b7a44'}">\${unmilledPartners.length} dari \${g.partners} Mitra</b></div>
      </div>
      \${unmilledPartners.length ? \`
      <div class="tbl-wrap" style="border:1px solid var(--line);border-radius:9px">
        <table>
          <thead><tr><th>Kode</th><th>Nama Mitra Makloon</th><th>Wilayah / Kec.</th><th class="num">GKP (\${state.unit})</th><th class="num">% Olah</th><th class="num">Sisa GKP (\${state.unit})</th></tr></thead>
          <tbody>\${unmilledPartners.map(p => {
            const grp = groupByKey.get(p.region);
            return \`<tr onclick="openPartnerModal('\${p.id}')">
              <td><span class="code-chip" style="background:\${grp?.softBg || '#edf4fc'};color:\${grp?.color || '#184e8e'}">\${h(p.code)}</span></td>
              <td><b>\${h(p.name)}</b><br><small style="color:#5c7795">Kapasitas: \${h(p.dryingRaw)} / \${h(p.millingRaw)}</small></td>
              <td>\${h(p.region)}\${p.kecamatan ? ' · Kec. ' + h(p.kecamatan) : ''}</td>
              <td class="num">\${fmtQty(p.gkpProcured, 1)}</td>
              <td class="num" style="color:#b45309;font-weight:700">\${fmtPct(p.millingRate, 2)}</td>
              <td class="num"><span class="sisa-badge">\${fmtQty(p.unmilledGkp, 1)}</span></td>
            </tr>\`;
          }).join('')}</tbody>
          <tfoot><tr>
            <td colspan="3">TOTAL SISA (\${pctSisa.toFixed(2)}% dari Pengadaan Cabang)</td>
            <td class="num">\${fmtQty(unmilledPartners.reduce((s, p) => s + p.gkpProcured, 0), 1)}</td>
            <td class="num">—</td>
            <td class="num" style="color:#b45309">\${fmtQty(g.unmilledGkp, 1)}</td>
          </tr></tfoot>
        </table>
      </div>
      <div style="font-size:10.5px;color:#5c7795;background:#f4f8fd;border-radius:8px;padding:9px 12px">
        ℹ️ <b>\${g.partners - unmilledPartners.length} mitra lainnya</b> di Bojonegoro, Lamongan, Tuban, dan Luar Wilayah telah mencapai realisasi pengolahan <b>100% (sisa 0)</b>. Klik baris mitra di atas untuk membuka biodata lengkap &amp; kontak WhatsApp/PIC.
      </div>\` : \`<div style="padding:18px;text-align:center;color:#1b7a44;font-weight:700">✅ Seluruh 41 mitra telah menyelesaikan 100% pengolahan GKP (Sisa 0).</div>\`}
      <div class="modal-foot">
        \${unmilledPartners.length ? \`<button class="popup-btn primary" onclick="closePartnerModal();goSlide('\${unmilledPartners[0].region}')">🗺️ Buka Wilayah \${h(unmilledPartners[0].region)}</button>\` : ''}
        <button class="popup-btn" onclick="closePartnerModal()">Tutup</button>
      </div>
    </div>\`;
  modal.classList.add('open');
}
function closePartnerModal() { document.getElementById('partner-modal').classList.remove('open'); }
document.getElementById('partner-modal').addEventListener('click', e => { if (e.target.id === 'partner-modal') closePartnerModal(); });
window.openPartnerModal = openPartnerModal;
window.openUnmilledModal = openUnmilledModal;
window.closePartnerModal = closePartnerModal;

/* ---------------- Update Stok Kancab Helpers & Modals ---------------- */
const STOK_CAT_META = {
  beras_pso: { color: '#184e8e', short: 'Beras PSO DN' },
  beras_kom: { color: '#6b4c9a', short: 'Beras Komersial' },
  gkp:       { color: '#d97706', short: 'Gabah GKP' },
  bekatul:   { color: '#b45309', short: 'Bekatul' },
  menir:     { color: '#ca8a04', short: 'Menir' },
  minyak:    { color: '#0f766e', short: 'Minyak Goreng' },
  gula:      { color: '#0284c7', short: 'Gula Pasir' },
  jagung:    { color: '#65a30d', short: 'Jagung Pakan' },
  kemasan:   { color: '#475569', short: 'Kemasan / Karplas' }
};
function fmtStokVal(val, uom, dec = 1) {
  if (!val) return '—';
  if (uom === 'Kg') return \`\${fmtQty(val, dec)} \${state.unit}\`;
  if (uom === 'L') return \`\${fmtNum(val, 0)} L\`;
  if (uom === 'Lembar') return \`\${fmtNum(val, 0)} Lbr\`;
  return \`\${fmtNum(val, 0)} \${uom || ''}\`;
}
function fmtMassCell(kg, dec = 1) {
  if (!kg) return '<span style="color:#b0c4d9">—</span>';
  return fmtQty(kg, dec);
}
function whTypeTag(type) {
  if (type === 'induk') return '<span class="wh-tag induk">INDUK</span>';
  if (type === 'jp') return '<span class="wh-tag jp">JP</span>';
  return '<span class="wh-tag lainnya">LAIN</span>';
}

function openStokCatModal(catKey) {
  if (!STOK_DATA) return;
  const cat = STOK_DATA.categories.find(c => c.key === catKey);
  if (!cat) return;
  const meta = STOK_CAT_META[catKey] || { color: '#184e8e', short: cat.label };
  const skus = STOK_DATA.skus.filter(s => s.cat === catKey);
  const whRows = STOK_DATA.warehouses.filter(w => (w[catKey] || 0) > 0).sort((a, b) => (b[catKey] || 0) - (a[catKey] || 0));
  const modal = document.getElementById('partner-modal');
  const card = document.getElementById('partner-modal-card');
  const net = Math.max(0, cat.kuantum - cat.reserved);

  card.innerHTML = \`
    <div class="modal-head" style="background:linear-gradient(135deg,#0c2647,\${meta.color})">
      <div>
        <span>RINCIAN STOK PER KOMODITI · ERP PER \${h(STOK_DATA.asOf.toUpperCase())}</span>
        <h3>\${h(cat.label)} (\${cat.skuCount} SKU · \${cat.whCount} Gudang)</h3>
      </div>
      <button class="modal-close" onclick="closePartnerModal()">×</button>
    </div>
    <div class="modal-body">
      <div class="modal-kpis">
        <div><span>Total Stok Fisik</span><b style="color:\${meta.color}">\${fmtStokVal(cat.kuantum, cat.uom, 1)}</b></div>
        <div><span>Direservasi</span><b style="color:\${cat.reserved > 0 ? '#b45309' : '#1b7a44'}">\${cat.reserved > 0 ? fmtStokVal(cat.reserved, cat.uom, 1) : '0'}</b></div>
        <div><span>Stok Tersedia (Net)</span><b style="color:#1b7a44">\${fmtStokVal(net, cat.uom, 1)}</b></div>
        <div><span>Jumlah Lot / Gudang</span><b>\${fmtNum(cat.lots, 0)} lot · \${cat.whCount} gdg</b></div>
      </div>
      <div>
        <div style="font-size:10.5px;font-weight:750;color:#0c2647;margin-bottom:6px">1. Rincian per SKU (\${skus.length} Produk)</div>
        <div class="tbl-wrap" style="max-height:200px;border:1px solid var(--line);border-radius:8px">
          <table>
            <thead><tr><th>Kode</th><th>Nama SKU</th><th class="num">Lot</th><th class="num">Stok Fisik</th><th class="num">Resv</th></tr></thead>
            <tbody>\${skus.map(s => \`<tr onclick="openStokSkuModal('\${h(s.code)}')">
              <td><span class="code-chip" style="background:#edf4fc;color:\${meta.color}">\${h(s.code)}</span></td>
              <td><b>\${h(s.name)}</b><br><small style="color:#5c7795">\${h(s.satuan)} · \${s.byWh.length} gudang</small></td>
              <td class="num">\${fmtNum(s.lots, 0)}</td>
              <td class="num"><b>\${fmtStokVal(s.kuantum, s.uom, 1)}</b></td>
              <td class="num" style="color:\${s.reserved > 0 ? '#b45309' : '#8aa3be'}">\${s.reserved > 0 ? fmtStokVal(s.reserved, s.uom, 1) : '0'}</td>
            </tr>\`).join('')}</tbody>
          </table>
        </div>
      </div>
      <div>
        <div style="font-size:10.5px;font-weight:750;color:#0c2647;margin-bottom:6px">2. Sebaran per Gudang (\${whRows.length} Gudang)</div>
        <div class="tbl-wrap" style="max-height:200px;border:1px solid var(--line);border-radius:8px">
          <table>
            <thead><tr><th>Gudang</th><th>Wilayah</th><th class="num">Stok Fisik</th><th class="num">Porsi</th></tr></thead>
            <tbody>\${whRows.map(w => {
              const v = w[catKey] || 0;
              const pct = cat.kuantum ? (v / cat.kuantum * 100) : 0;
              return \`<tr onclick="openStokWhModal('\${h(w.name)}')">
                <td>\${whTypeTag(w.type)}<b>\${h(w.name)}</b></td>
                <td>\${h(w.region)}</td>
                <td class="num"><b>\${fmtStokVal(v, cat.uom, 1)}</b></td>
                <td class="num">\${pct.toFixed(1)}%</td>
              </tr>\`;
            }).join('')}</tbody>
          </table>
        </div>
      </div>
      \${catKey === 'gkp' && STOK_DATA.gkpLots?.length ? \`<div>
        <div style="font-size:10.5px;font-weight:750;color:#92400e;margin-bottom:6px">3. Rincian 13 Lot Gabah GKP di ERP (100% di CV 44 Dewi Sri)</div>
        <div class="tbl-wrap" style="max-height:150px;border:1px solid #f0d093;border-radius:8px">
          <table>
            <thead><tr><th>Tanggal Input</th><th>Nomor Lot/Seri</th><th>Lokasi ERP</th><th class="num">Kuantum (\${state.unit})</th></tr></thead>
            <tbody>\${STOK_DATA.gkpLots.map(l => \`<tr><td>\${h(l.created)}</td><td><small>\${h(l.lot)}</small></td><td><small>\${h(l.loc)}</small></td><td class="num"><b>\${fmtQty(l.kuantum, 2)}</b></td></tr>\`).join('')}</tbody>
          </table>
        </div>
      </div>\` : ''}
      <div class="modal-foot"><button class="popup-btn primary" onclick="closePartnerModal()">Tutup</button></div>
    </div>\`;
  modal.classList.add('open');
}

function openStokWhModal(whName) {
  if (!STOK_DATA) return;
  const w = STOK_DATA.warehouses.find(x => x.name === whName);
  if (!w) return;
  const mapWh = w.whId ? warehouseById.get(w.whId) : null;
  const isInduk = w.type === 'induk';
  const hdrBg = isInduk ? 'linear-gradient(135deg,#0c2647,#184e8e)' : (w.type === 'jp' ? 'linear-gradient(135deg,#0d5c55,#0f766e)' : 'linear-gradient(135deg,#334155,#475569)');
  const occColor = w.occupancyPct == null ? '#64748b' : (w.occupancyPct > 100 ? '#dc2626' : w.occupancyPct >= 80 ? '#d97706' : '#1b7a44');
  const mapsUrl = mapWh?.mapsUrl || (mapWh?.lat && mapWh?.lng ? \`https://www.google.com/maps/search/?api=1&query=\${mapWh.lat},\${mapWh.lng}\` : null);
  const modal = document.getElementById('partner-modal');
  const card = document.getElementById('partner-modal-card');
  card.innerHTML = \`
    <div class="modal-head" style="background:\${hdrBg}">
      <div>
        <span>\${isInduk ? '🏛️ GUDANG INDUK BULOG' : (w.type === 'jp' ? '📦 GUDANG JP (JASA PENYIMPANAN)' : '🏭 GUDANG PENGOLAHAN / KONSINYASI')} · \${h(w.region.toUpperCase())}\${w.units ? ' · ' + w.units + ' UNIT GUDANG' : ''}</span>
        <h3>\${h(w.name)}</h3>
      </div>
      <button class="modal-close" onclick="closePartnerModal()">×</button>
    </div>
    <div class="modal-body">
      <div class="modal-kpis">
        <div style="background:linear-gradient(135deg,#eff6ff,#fffbeb);border:1.5px solid #efa224"><span>⭐ KAPASITAS GUDANG</span><b style="color:#0c2647;font-size:16px">\${w.capacityKg ? fmtQty(w.capacityKg, 0) + ' ' + state.unit : 'Virtual'}</b></div>
        <div><span>Stok Beras (30 Nov)</span><b style="color:#184e8e">\${w.beras_total ? fmtQty(w.beras_total, 1) + ' ' + state.unit : '0'}</b></div>
        <div><span>Okupansi / Sisa Ruang</span><b style="color:\${occColor}">\${w.occupancyPct != null ? fmtNum(w.occupancyPct, 1) + '%' : '—'}</b></div>
        <div><span>Hasil Samping / Lainnya</span><b style="color:#b45309">\${w.gkp ? fmtQty(w.gkp, 1) + ' ' + state.unit + ' GKP' : ((w.bekatul + w.menir) ? fmtQty(w.bekatul + w.menir, 1) + ' ' + state.unit : (w.minyak ? fmtNum(w.minyak, 0) + ' L' : '0'))}</b></div>
      </div>
      \${w.capacityKg ? \`<div style="background:#f8fbff;border:1px solid var(--line);border-radius:9px;padding:9px 12px;font-size:10.5px">
        <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap">
          <span><b>Rincian Unit:</b> \${h(w.capacityBreakdown || '—')} (\${h(w.operator || '—')})</span>
          <b style="color:\${w.freeCapacityKg < 0 ? '#b91c1c' : '#1b7a44'}">\${w.freeCapacityKg < 0 ? 'Over-kapasitas ' + fmtQty(Math.abs(w.freeCapacityKg), 1) + ' ' + state.unit : 'Sisa ruang ' + fmtQty(w.freeCapacityKg, 1) + ' ' + state.unit}</b>
        </div>
        <div class="occ-bar"><div class="occ-bar-fill" style="width:\${Math.min(100, w.occupancyPct || 0)}%;background:\${occColor}"></div></div>
      </div>\` : ''}
      <dl class="modal-info-grid">
        <div><dt>Nama Resmi ERP</dt><dd>\${h(w.fullName)}</dd></div>
        <div><dt>PIC / Kontak Gudang</dt><dd>\${h(mapWh?.pic || '—')}\${mapWh?.phoneRaw ? ' · ' + h(mapWh.phoneRaw) : ''}</dd></div>
        <div><dt>Ringkasan ERP (30 Nov)</dt><dd>\${fmtNum(w.lots, 0)} lot aktif · \${w.items.length} SKU · Resv Beras: \${w.resv_beras ? fmtQty(w.resv_beras, 1) + ' ' + state.unit : '0'}</dd></div>
        \${mapWh ? \`<div><dt>Alamat Lengkap</dt><dd>\${h(mapWh.address || (mapWh.kecamatan ? 'Kec. ' + mapWh.kecamatan + ', Kab. ' + w.region : '—'))}</dd></div>\` : ''}
      </dl>
      <div class="tbl-wrap" style="max-height:250px;border:1px solid var(--line);border-radius:9px">
        <table>
          <thead><tr><th>Kode</th><th>Produk / SKU</th><th class="num">Lot</th><th class="num">Stok Fisik</th><th class="num">Resv</th><th class="num">Tersedia</th></tr></thead>
          <tbody>\${w.items.map(it => {
            const net = Math.max(0, it.kuantum - it.reserved);
            const cm = STOK_CAT_META[it.cat] || { color: '#184e8e' };
            return \`<tr onclick="openStokSkuModal('\${h(it.code)}')">
              <td><span class="code-chip" style="background:#edf4fc;color:\${cm.color}">\${h(it.code)}</span></td>
              <td><b>\${h(it.name)}</b><br><small style="color:#5c7795">\${h(it.satuan)}</small></td>
              <td class="num">\${fmtNum(it.lots, 0)}</td>
              <td class="num"><b>\${fmtStokVal(it.kuantum, it.uom, 1)}</b></td>
              <td class="num" style="color:\${it.reserved > 0 ? '#b45309' : '#8aa3be'}">\${it.reserved > 0 ? fmtStokVal(it.reserved, it.uom, 1) : '0'}</td>
              <td class="num" style="color:#1b7a44"><b>\${fmtStokVal(net, it.uom, 1)}</b></td>
            </tr>\`;
          }).join('')}</tbody>
        </table>
      </div>
      <div class="modal-foot">
        \${mapWh?.waUrl ? \`<a class="popup-btn wa" href="\${h(mapWh.waUrl)}" target="_blank" rel="noopener">💬 Hubungi WhatsApp (\${h(mapWh.phoneRaw)})</a>\` : ''}
        \${mapsUrl ? \`<a class="popup-btn primary" href="\${h(mapsUrl)}" target="_blank" rel="noopener">📍 Buka di Google Maps</a>\` : ''}
        <button class="popup-btn" onclick="closePartnerModal()">Tutup</button>
      </div>
    </div>\`;
  modal.classList.add('open');
}

function openWarehouseModal(whId) {
  const w = warehouseById.get(whId);
  if (!w) return;
  const isInduk = w.whType === 'induk';
  const hdrBg = isInduk ? 'linear-gradient(135deg,#0c2647,#184e8e)' : 'linear-gradient(135deg,#0d5c55,#0f766e)';
  const occColor = w.occupancyPct == null ? '#64748b' : (w.occupancyPct > 100 ? '#dc2626' : w.occupancyPct >= 80 ? '#d97706' : '#1b7a44');
  const mapsUrl = w.mapsUrl || (w.lat && w.lng ? \`https://www.google.com/maps/search/?api=1&query=\${w.lat},\${w.lng}\` : null);
  const modal = document.getElementById('partner-modal');
  const card = document.getElementById('partner-modal-card');
  const otherItems = [];
  if (w.minyakErp) otherItems.push(\`Minyak \${fmtNum(w.minyakErp, 0)} L\`);
  if (w.gulaErp) otherItems.push(\`Gula \${fmtQty(w.gulaErp, 1)} \${state.unit}\`);
  if (w.jagungErp) otherItems.push(\`Jagung \${fmtQty(w.jagungErp, 1)} \${state.unit}\`);
  if (w.kemasanErp) otherItems.push(\`Kemasan \${fmtNum(w.kemasanErp, 0)} Lbr\`);

  card.innerHTML = \`
    <div class="modal-head" style="background:\${hdrBg}">
      <div>
        <span>DETAIL GUDANG · \${h(w.id)} · \${isInduk ? '🏛️ GUDANG INDUK BULOG' : '📦 GUDANG JP (JASA PENYIMPANAN)'} · \${h(w.region.toUpperCase())}</span>
        <h3>Gudang \${h(w.name)}</h3>
      </div>
      <button class="modal-close" onclick="closePartnerModal()">×</button>
    </div>
    <div class="modal-body">
      <div class="modal-kpis">
        <div style="background:linear-gradient(135deg,#eff6ff,#fffbeb);border:1.5px solid #efa224"><span>⭐ KAPASITAS GUDANG</span><b style="color:#0c2647;font-size:16px">\${w.capacityKg ? fmtQty(w.capacityKg, 0) + ' ' + state.unit : 'Belum Tercatat'}</b></div>
        <div><span>Stok Beras (30 Nov)</span><b style="color:#184e8e">\${fmtQty(w.berasTotal, 1)} \${state.unit}</b></div>
        <div style="\${w.occupancyPct > 100 ? 'background:#fef2f2;border-color:#fca5a5' : ''}"><span>Okupansi Kapasitas</span><b style="color:\${occColor}">\${w.occupancyPct != null ? fmtNum(w.occupancyPct, 1) + '%' : '—'}</b></div>
        <div><span>HGL Masuk Makloon</span><b style="color:#1b7a44">\${fmtQty(w.hglIn, 1)} \${state.unit}</b></div>
      </div>
      \${w.capacityKg ? \`<div style="background:#f8fbff;border:1px solid var(--line);border-radius:9px;padding:9px 12px;font-size:10.5px">
        <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap">
          <span><b>Konfigurasi Unit:</b> \${w.units} unit — \${h(w.capacityBreakdown || '—')}</span>
          <b style="color:\${w.freeCapacityKg < 0 ? '#b91c1c' : '#1b7a44'}">\${w.freeCapacityKg < 0 ? 'Over-kapasitas ' + fmtQty(Math.abs(w.freeCapacityKg), 1) + ' ' + state.unit : 'Sisa kapasitas ' + fmtQty(w.freeCapacityKg, 1) + ' ' + state.unit}</b>
        </div>
        <div class="occ-bar"><div class="occ-bar-fill" style="width:\${Math.min(100, w.occupancyPct || 0)}%;background:\${occColor}"></div></div>
      </div>\` : ''}
      <dl class="modal-info-grid">
        <div><dt>Tipe &amp; Pengelola</dt><dd>\${h(w.whTypeLabel)} · \${h(w.operator)}</dd></div>
        <div><dt>PIC / Kepala Gudang</dt><dd>\${h(w.pic || '—')}\${w.phoneRaw ? ' · ' + h(w.phoneRaw) : ''}</dd></div>
        <div><dt>Wilayah / Kecamatan</dt><dd>\${w.kecamatan ? 'Kec. ' + h(w.kecamatan) + ', ' : ''}Kab. \${h(w.region)}</dd></div>
        <div><dt>Stok Beras PSO / KOM (30 Nov)</dt><dd>PSO: <b>\${fmtQty(w.berasPso, 1)} \${state.unit}</b> · KOM: <b>\${fmtQty(w.berasKom, 1)} \${state.unit}</b> · Resv: \${fmtQty(w.resvBeras, 1)} \${state.unit}</dd></div>
        <div><dt>Hasil Samping ERP (30 Nov)</dt><dd>Bekatul: <b>\${fmtQty(w.bekatulErp, 1)} \${state.unit}</b> · Menir: <b>\${fmtQty(w.menirErp, 1)} \${state.unit}</b></dd></div>
        <div><dt>Komoditi Lain &amp; Kemasan</dt><dd>\${otherItems.length ? otherItems.join(' · ') : '—'}</dd></div>
        <div style="grid-column:1/-1"><dt>Alamat Lengkap</dt><dd>\${h(w.address || '—')}</dd></div>
      </dl>
      \${w.erpItems.length ? \`<div>
        <div style="font-size:10.5px;font-weight:750;color:#0c2647;margin-bottom:5px">Rincian Stok ERP per 30 Nov 2026 (\${w.erpItems.length} SKU · \${fmtNum(w.erpLots, 0)} lot)</div>
        <div class="tbl-wrap" style="max-height:190px;border:1px solid var(--line);border-radius:8px">
          <table>
            <thead><tr><th>Kode</th><th>Produk / SKU</th><th class="num">Lot</th><th class="num">Stok Fisik</th><th class="num">Resv</th></tr></thead>
            <tbody>\${w.erpItems.map(it => {
              const cm = STOK_CAT_META[it.cat] || { color: '#184e8e' };
              return \`<tr onclick="openStokSkuModal('\${h(it.code)}')">
                <td><span class="code-chip" style="background:#edf4fc;color:\${cm.color}">\${h(it.code)}</span></td>
                <td><b>\${h(it.name)}</b></td>
                <td class="num">\${fmtNum(it.lots, 0)}</td>
                <td class="num"><b>\${fmtStokVal(it.kuantum, it.uom, 1)}</b></td>
                <td class="num" style="color:\${it.reserved > 0 ? '#b45309' : '#8aa3be'}">\${it.reserved > 0 ? fmtStokVal(it.reserved, it.uom, 1) : '0'}</td>
              </tr>\`;
            }).join('')}</tbody>
          </table>
        </div>
      </div>\` : ''}
      <div class="modal-foot">
        \${w.waUrl ? \`<a class="popup-btn wa" href="\${h(w.waUrl)}" target="_blank" rel="noopener">💬 Hubungi WhatsApp (\${h(w.phoneRaw)})</a>\` : ''}
        \${mapsUrl ? \`<a class="popup-btn primary" href="\${h(mapsUrl)}" target="_blank" rel="noopener">📍 Buka di Google Maps</a>\` : ''}
        <button class="popup-btn" onclick="closePartnerModal();goSlide('stok-kancab')">📦 Manajemen Logistik</button>
        <button class="popup-btn" onclick="closePartnerModal()">Tutup</button>
      </div>
    </div>\`;
  modal.classList.add('open');
}
window.openWarehouseModal = openWarehouseModal;

function openStokSkuModal(code) {
  if (!STOK_DATA) return;
  const s = STOK_DATA.skus.find(x => x.code === code);
  if (!s) return;
  const meta = STOK_CAT_META[s.cat] || { color: '#184e8e' };
  const net = Math.max(0, s.kuantum - s.reserved);
  const modal = document.getElementById('partner-modal');
  const card = document.getElementById('partner-modal-card');
  card.innerHTML = \`
    <div class="modal-head" style="background:linear-gradient(135deg,#0c2647,\${meta.color})">
      <div>
        <span>DETAIL SKU · \${h(s.code)} · \${h(s.catLabel.toUpperCase())}</span>
        <h3 style="font-size:15px">\${h(s.name)}</h3>
      </div>
      <button class="modal-close" onclick="closePartnerModal()">×</button>
    </div>
    <div class="modal-body">
      <div class="modal-kpis">
        <div><span>Stok Fisik</span><b style="color:\${meta.color}">\${fmtStokVal(s.kuantum, s.uom, 1)}</b></div>
        <div><span>Direservasi</span><b style="color:\${s.reserved > 0 ? '#b45309' : '#1b7a44'}">\${s.reserved > 0 ? fmtStokVal(s.reserved, s.uom, 1) : '0'}</b></div>
        <div><span>Stok Tersedia</span><b style="color:#1b7a44">\${fmtStokVal(net, s.uom, 1)}</b></div>
        <div><span>Satuan / Lot</span><b>\${h(s.satuan)} · \${fmtNum(s.lots, 0)} lot</b></div>
      </div>
      <div class="tbl-wrap" style="max-height:290px;border:1px solid var(--line);border-radius:9px">
        <table>
          <thead><tr><th>Gudang</th><th class="num">Lot</th><th class="num">Stok Fisik</th><th class="num">Direservasi</th><th class="num">Porsi</th></tr></thead>
          <tbody>\${s.byWh.map(b => {
            const pct = s.kuantum ? (b.kuantum / s.kuantum * 100) : 0;
            return \`<tr onclick="openStokWhModal('\${h(b.wh)}')">
              <td>\${whTypeTag(b.type)}<b>\${h(b.wh)}</b></td>
              <td class="num">\${fmtNum(b.lots, 0)}</td>
              <td class="num"><b>\${fmtStokVal(b.kuantum, s.uom, 1)}</b></td>
              <td class="num" style="color:\${b.reserved > 0 ? '#b45309' : '#8aa3be'}">\${b.reserved > 0 ? fmtStokVal(b.reserved, s.uom, 1) : '0'}</td>
              <td class="num">\${pct.toFixed(1)}%</td>
            </tr>\`;
          }).join('')}</tbody>
        </table>
      </div>
      <div class="modal-foot">
        <button class="popup-btn" onclick="openStokCatModal('\${s.cat}')">← Kembali ke Komoditi \${h(s.catLabel)}</button>
        <button class="popup-btn primary" onclick="closePartnerModal()">Tutup</button>
      </div>
    </div>\`;
  modal.classList.add('open');
}

window.openStokCatModal = openStokCatModal;
window.openStokWhModal = openStokWhModal;
window.openStokSkuModal = openStokSkuModal;
window.sortStokWh = col => {
  state.stokWhSort = state.stokWhSort.col === col ? { col, dir: state.stokWhSort.dir * -1 } : { col, dir: col === 'name' || col === 'type' ? 1 : -1 };
  renderCurrentSlide();
};

/* ---------------- Interactive Web Mercator Slippy Map Engine ---------------- */
const MAX_LAT = 85.05112878;
function proj(lat, lng, z) {
  const n = 256 * (2 ** z), r = Math.max(-MAX_LAT, Math.min(MAX_LAT, lat)) * Math.PI / 180;
  return { x: (lng + 180) / 360 * n, y: (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n };
}
function unproj(x, y, z) {
  const n = 256 * (2 ** z);
  return { lat: Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) * 180 / Math.PI, lng: x / n * 360 - 180 };
}

class InteractiveMap {
  constructor(el, points, mapId) {
    this.el = el; this.points = points; this.mapId = mapId;
    this.tiles = new Map(); this.zoom = 10; this.center = { lat: -7.17, lng: 112.08 };
    this.drag = null; this.selected = null; this.raf = null; this.destroyed = false;
    this.groups = this.groupByCoord(points);

    el.innerHTML = \`
      <div class="map-tiles"></div>
      <div class="map-markers"></div>
      <div class="map-popup" hidden></div>
      <div class="map-hud-top-left">
        <span class="map-chip">📍 \${points.length} titik (\${this.groups.length} koordinat)</span>
        <span class="map-chip">Peta: <button data-mc="basemap">\${state.basemap === 'esri' ? 'Esri Street ⇄' : 'OpenStreetMap ⇄'}</button></span>
      </div>
      <div class="map-hud-controls">
        <button data-mc="in" title="Zoom In (+)">+</button>
        <button data-mc="out" title="Zoom Out (−)">−</button>
        <button data-mc="fit" title="Tampilkan Semua Titik">⊡</button>
      </div>
      <div class="map-legend-bar">
        <span><i class="lg-dot" style="background:#184e8e"></i>BJN</span>
        <span><i class="lg-dot" style="background:#1b7a44"></i>LMG</span>
        <span><i class="lg-dot" style="background:#d98a0b"></i>TBN</span>
        <span><i class="lg-dot" style="background:#6b4c9a"></i>Luar</span>
        <span><i class="lg-induk"></i>Gudang Induk (GI)</span>
        <span><i class="lg-jp"></i>Gudang JP (JP)</span>
      </div>
      <div class="map-attrib">Scroll / drag untuk zoom &amp; geser · © Esri &amp; OSM</div>\`;

    this.tilePane = el.querySelector('.map-tiles');
    this.markerPane = el.querySelector('.map-markers');
    this.popup = el.querySelector('.map-popup');

    this.pins = this.groups.map((grp, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const multi = grp.length > 1;
      const first = grp[0];
      const pinKindCls = first.kind === 'gudang' ? (first.whType === 'induk' ? ' wh-induk' : ' wh-jp') : '';
      btn.className = 'm-pin' + (multi ? ' multi' : pinKindCls);
      if (!multi && first.kind !== 'gudang') btn.style.background = first.color;
      btn.textContent = multi ? grp.length : (first.kind === 'gudang' ? (first.whType === 'induk' ? 'GI' : 'JP') : first.code.slice(0, 4));
      btn.title = grp.map(x => x.kind === 'gudang' ? \`[\${x.whType === 'induk' ? 'Gudang Induk' : 'Gudang JP'}] Gudang \${x.name}\` : x.name).join(' / ');
      btn.addEventListener('click', e => { e.stopPropagation(); this.openPopup(i); });
      this.markerPane.append(btn);
      return btn;
    });

    this.bindEvents();
    this.ro = new ResizeObserver(() => this.queue());
    this.ro.observe(el);
    requestAnimationFrame(() => { this.fit(); });
  }
  groupByCoord(pts) {
    const m = new Map();
    for (const p of pts) {
      if (p.lat == null || p.lng == null) continue;
      const k = p.lat.toFixed(5) + ',' + p.lng.toFixed(5);
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(p);
    }
    return [...m.values()];
  }
  bindEvents() {
    this.el.addEventListener('click', e => {
      const ctl = e.target.closest('[data-mc]');
      if (ctl) {
        const a = ctl.dataset.mc;
        if (a === 'in') this.setZoom(this.zoom + 1);
        else if (a === 'out') this.setZoom(this.zoom - 1);
        else if (a === 'fit') this.fit();
        else if (a === 'basemap') {
          state.basemap = state.basemap === 'esri' ? 'osm' : 'esri';
          for (const img of this.tiles.values()) img.remove();
          this.tiles.clear();
          ctl.textContent = state.basemap === 'esri' ? 'Esri Street ⇄' : 'OpenStreetMap ⇄';
          this.render();
        }
        return;
      }
      if (e.target.closest('[data-pclose]')) { this.selected = null; this.popup.hidden = true; this.queue(); }
    });
    this.el.addEventListener('pointerdown', e => {
      if (e.target.closest('button,a,.map-popup')) return;
      this.el.setPointerCapture(e.pointerId);
      this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, c: proj(this.center.lat, this.center.lng, this.zoom) };
    });
    this.el.addEventListener('pointermove', e => {
      if (!this.drag || this.drag.id !== e.pointerId) return;
      const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y;
      this.center = unproj(this.drag.c.x - dx, this.drag.c.y - dy, this.zoom);
      this.queue();
    });
    const endDrag = e => {
      if (this.drag && this.drag.id === e.pointerId) {
        if (this.el.hasPointerCapture(e.pointerId)) this.el.releasePointerCapture(e.pointerId);
        this.drag = null;
      }
    };
    this.el.addEventListener('pointerup', endDrag);
    this.el.addEventListener('pointercancel', endDrag);
    this.el.addEventListener('wheel', e => {
      e.preventDefault();
      this.setZoom(this.zoom + (e.deltaY < 0 ? 1 : -1));
    }, { passive: false });
  }
  setZoom(z) {
    const nz = Math.max(6, Math.min(17, z));
    if (nz !== this.zoom) { this.zoom = nz; this.queue(); }
  }
  fit() {
    const valid = this.points.filter(p => p.lat != null && p.lng != null);
    if (!valid.length) return;
    const w = Math.max(240, this.el.clientWidth - 90), ht = Math.max(200, this.el.clientHeight - 90);
    const xy = valid.map(p => proj(p.lat, p.lng, 0));
    const minX = Math.min(...xy.map(p => p.x)), maxX = Math.max(...xy.map(p => p.x));
    const minY = Math.min(...xy.map(p => p.y)), maxY = Math.max(...xy.map(p => p.y));
    this.center = unproj((minX + maxX) / 2, (minY + maxY) / 2, 0);
    const scale = Math.min(w / Math.max(0.0001, maxX - minX), ht / Math.max(0.0001, maxY - minY));
    this.zoom = Math.max(7, Math.min(valid.length === 1 ? 14 : 12, Math.floor(Math.log2(scale))));
    this.selected = null;
    this.popup.hidden = true;
    this.render();
  }
  focusId(id) {
    const idx = this.groups.findIndex(g => g.some(x => x.id === id));
    if (idx < 0) return;
    this.center = { lat: this.groups[idx][0].lat, lng: this.groups[idx][0].lng };
    this.zoom = Math.max(this.zoom, 13);
    this.openPopup(idx);
    this.render();
  }
  openPopup(i) {
    this.selected = i;
    const grp = this.groups[i];
    this.popup.innerHTML = \`<button class="popup-x" data-pclose>×</button>\` + grp.map(item => {
      const mapsUrl = item.mapsUrl || \`https://www.google.com/maps/search/?api=1&query=\${item.lat},\${item.lng}\`;
      if (item.kind === 'gudang') {
        const w = warehouseById.get(item.id) || item;
        const isInduk = w.whType === 'induk';
        const occCol = w.occupancyPct == null ? '#5c7795' : (w.occupancyPct > 100 ? '#b91c1c' : w.occupancyPct >= 80 ? '#b45309' : '#1b7a44');
        const occCls = w.occupancyPct == null ? '' : (w.occupancyPct > 100 ? 'high' : w.occupancyPct >= 80 ? 'mid' : 'low');
        return \`<div class="popup-entity">
          <small style="color:\${isInduk ? '#0c2647' : '#0f766e'}">\${isInduk ? '🏛️ GUDANG INDUK BULOG' : '📦 GUDANG JP (JASA PENYIMPANAN)'} · \${h(w.region.toUpperCase())}\${w.kecamatan ? ' · KEC. ' + h(w.kecamatan.toUpperCase()) : ''}</small>
          <h4>Gudang \${h(w.name)}\${w.units ? \` <small style="display:inline;color:#5c7795">(\${w.units} unit)</small>\` : ''}</h4>
          <div class="popup-cap-highlight \${isInduk ? '' : 'is-jp'}">
            <div class="popup-cap-top">
              <span>⭐ KAPASITAS GUDANG</span>
              \${w.occupancyPct != null ? \`<span class="occ-pill \${occCls}">Okup. \${fmtNum(w.occupancyPct, 1)}%</span>\` : ''}
            </div>
            <div class="popup-cap-val">\${w.capacityKg ? fmtQty(w.capacityKg, 0) + ' ' + state.unit : 'Belum Tercatat'}</div>
            \${w.capacityKg ? \`<div class="occ-bar" style="height:6px;margin:4px 0 3px"><div class="occ-bar-fill" style="width:\${Math.min(100, w.occupancyPct || 0)}%;background:\${occCol}"></div></div>
            <div class="popup-cap-sub"><span>\${h(w.capacityBreakdown || '')}</span><b style="color:\${w.freeCapacityKg < 0 ? '#b91c1c' : '#1b7a44'}">\${w.freeCapacityKg < 0 ? 'Over ' + fmtQty(Math.abs(w.freeCapacityKg), 0) : 'Sisa ' + fmtQty(w.freeCapacityKg, 0)}</b></div>\` : ''}
          </div>
          <p>\${w.pic ? \`<b>PIC:</b> \${h(w.pic)}\${w.phoneRaw ? ' (' + h(w.phoneRaw) + ')' : ''}<br>\` : ''}\${h(w.address || (w.kecamatan ? 'Kec. ' + w.kecamatan : ''))}</p>
          <div class="popup-grid">
            <span>Beras (30 Nov): <b style="color:#184e8e">\${fmtQty(w.berasTotal, 1)} \${state.unit}</b></span>
            <span>HGL Masuk: <b>\${fmtQty(w.hglIn, 1)} \${state.unit}</b></span>
            <span>Bekatul ERP: <b>\${fmtQty(w.bekatulErp, 1)} \${state.unit}</b></span>
            <span>Menir ERP: <b>\${fmtQty(w.menirErp, 1)} \${state.unit}</b></span>
          </div>
          <div class="popup-links">
            <button class="popup-btn primary" onclick="openWarehouseModal('\${w.id}')">Detail Lengkap</button>
            \${w.waUrl ? \`<a class="popup-btn wa" href="\${h(w.waUrl)}" target="_blank" rel="noopener">💬 WhatsApp</a>\` : ''}
            <a class="popup-btn" href="\${h(mapsUrl)}" target="_blank" rel="noopener">📍 Maps</a>
          </div>
        </div>\`;
      }
      const p = partnerById.get(item.id);
      return \`<div class="popup-entity">
        <small style="color:\${item.color}">\${h(p.code)} · MITRA \${h(p.region.toUpperCase())}\${p.kecamatan ? ' · KEC. ' + h(p.kecamatan.toUpperCase()) : ''}</small>
        <h4>\${h(p.name)}</h4>
        <p>\${h(p.address)}</p>
        <div class="popup-grid">
          <span>GKP: <b>\${fmtQty(p.gkpProcured, 1)} \${state.unit}</b></span>
          <span>HGL: <b>\${fmtQty(p.hglIn, 1)} \${state.unit}</b></span>
          <span>Rendemen: <b>\${fmtPct(p.rendemenHgl, 2)}</b></span>
          <span>\${p.unmilledGkp > 0 ? \`Sisa Olah: <b style="color:#b45309">\${fmtQty(p.unmilledGkp, 1)} \${state.unit}</b>\` : \`Kapasitas: <b>\${h(p.dryingRaw)}</b>\`}</span>
        </div>
        <div class="popup-links">
          <button class="popup-btn primary" onclick="openPartnerModal('\${p.id}')">Detail Lengkap</button>
          \${p.waUrl ? \`<a class="popup-btn wa" href="\${h(p.waUrl)}" target="_blank" rel="noopener">WhatsApp</a>\` : ''}
          <a class="popup-btn" href="\${h(mapsUrl)}" target="_blank" rel="noopener">Maps</a>
        </div>
      </div>\`;
    }).join('');
    this.popup.hidden = false;
    this.queue();
  }
  queue() { if (this.destroyed || this.raf) return; this.raf = requestAnimationFrame(() => { this.raf = null; this.render(); }); }
  tileUrl(z, x, y) {
    return state.basemap === 'esri'
      ? \`https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/\${z}/\${y}/\${x}\`
      : \`https://tile.openstreetmap.org/\${z}/\${x}/\${y}.png\`;
  }
  render() {
    if (this.destroyed) return;
    const w = this.el.clientWidth, ht = this.el.clientHeight;
    if (!w || !ht) return;
    const c = proj(this.center.lat, this.center.lng, this.zoom);
    const left = c.x - w / 2, top = c.y - ht / 2, maxT = 2 ** this.zoom;
    const keep = new Set();
    for (let tx = Math.floor(left / 256); tx <= Math.floor((left + w) / 256); tx++) {
      for (let ty = Math.floor(top / 256); ty <= Math.floor((top + ht) / 256); ty++) {
        if (ty < 0 || ty >= maxT) continue;
        const x = ((tx % maxT) + maxT) % maxT, k = \`\${state.basemap}/\${this.zoom}/\${x}/\${ty}\`;
        keep.add(k);
        let img = this.tiles.get(k);
        if (!img) {
          img = document.createElement('img');
          img.className = 'map-tile'; img.draggable = false; img.alt = '';
          img.src = this.tileUrl(this.zoom, x, ty);
          this.tilePane.append(img);
          this.tiles.set(k, img);
        }
        img.style.transform = \`translate(\${Math.round(tx * 256 - left)}px,\${Math.round(ty * 256 - top)}px)\`;
      }
    }
    for (const [k, img] of this.tiles) if (!keep.has(k)) { img.remove(); this.tiles.delete(k); }
    this.groups.forEach((grp, i) => {
      const pt = proj(grp[0].lat, grp[0].lng, this.zoom);
      const px = pt.x - left, py = pt.y - top, b = this.pins[i];
      b.style.left = px + 'px'; b.style.top = py + 'px';
      b.hidden = px < -40 || px > w + 40 || py < -40 || py > ht + 40;
      b.classList.toggle('selected', i === this.selected);
    });
  }
  destroy() { this.destroyed = true; if (this.raf) cancelAnimationFrame(this.raf); this.ro?.disconnect(); }
}

function disposeAllMaps() {
  for (const m of activeMaps.values()) m.destroy();
  activeMaps.clear();
}

function pointsForGroups(groups, showInduk = true, showJp = true) {
  const out = [];
  for (const g of groups) {
    for (const p of g.partners) if (p.lat != null && p.lng != null) out.push({ kind: 'mitra', id: p.id, code: p.code, name: p.name, region: g.key, kecamatan: p.kecamatan, kabupaten: p.kabupaten, color: g.color, lat: p.lat, lng: p.lng, mapsUrl: p.mapsUrl });
    for (const w of g.warehouses) {
      if (w.lat == null || w.lng == null) continue;
      if (w.whType === 'induk' && !showInduk) continue;
      if (w.whType === 'jp' && !showJp) continue;
      out.push({ kind: 'gudang', whType: w.whType, whTypeLabel: w.whTypeLabel, profileLabel: w.profileLabel, id: w.id, code: w.whType === 'induk' ? 'GI' : 'JP', name: w.name, region: g.key, kecamatan: w.kecamatan, address: w.address, hglIn: w.hglIn, branStock: w.branStock, lat: w.lat, lng: w.lng, mapsUrl: w.mapsUrl });
    }
  }
  return out;
}

/* ---------------- Interactive SVG Charts ---------------- */
function svgDoughnut(items, centerTitle, centerSub, onClickAction = '') {
  const total = items.reduce((s, x) => s + x.value, 0) || 1;
  const cx = 130, cy = 122, rOut = 96, rIn = 56;
  let angle = -Math.PI / 2;
  const slices = items.map((it, idx) => {
    const frac = it.value / total;
    const sweep = frac * Math.PI * 2;
    const a1 = angle, a2 = angle + sweep; angle = a2;
    const large = sweep > Math.PI ? 1 : 0;
    const x1 = cx + rOut * Math.cos(a1), y1 = cy + rOut * Math.sin(a1);
    const x2 = cx + rOut * Math.cos(a2), y2 = cy + rOut * Math.sin(a2);
    const x3 = cx + rIn * Math.cos(a2), y3 = cy + rIn * Math.sin(a2);
    const x4 = cx + rIn * Math.cos(a1), y4 = cy + rIn * Math.sin(a1);
    const d = \`M \${x1} \${y1} A \${rOut} \${rOut} 0 \${large} 1 \${x2} \${y2} L \${x3} \${y3} A \${rIn} \${rIn} 0 \${large} 0 \${x4} \${y4} Z\`;
    const mid = (a1 + a2) / 2;
    const lx = cx + (rOut + rIn) / 2 * Math.cos(mid), ly = cy + (rOut + rIn) / 2 * Math.sin(mid);
    const tip = h(\`<b>\${it.label}</b><br>\${it.tipVal}<br>Porsi: <b>\${(frac * 100).toFixed(1)}%</b>\`);
    return \`<path class="hover-slice" d="\${d}" fill="\${it.color}" stroke="#fff" stroke-width="2"
      data-tip="\${tip}" \${it.goto ? \`onclick="goSlide('\${it.goto}')"\` : ''}/>
      \${frac >= 0.06 ? \`<text x="\${lx}" y="\${ly + 3}" text-anchor="middle" fill="#fff" font-size="10.5" font-weight="800" pointer-events="none">\${Math.round(frac * 100)}%</text>\` : ''}\`;
  }).join('');
  return \`<svg class="svg-chart" viewBox="0 0 260 245" style="max-height:245px;margin:0 auto">
    \${slices}
    <text x="\${cx}" y="\${cy - 4}" text-anchor="middle" fill="#0c2647" font-size="16" font-weight="800">\${h(centerTitle)}</text>
    <text x="\${cx}" y="\${cy + 14}" text-anchor="middle" fill="#5c7795" font-size="9.5" font-weight="600">\${h(centerSub)}</text>
  </svg>
  <div class="chart-legend">\${items.map(it => \`<span class="chart-legend-item" \${it.goto ? \`onclick="goSlide('\${it.goto}')"\` : ''}><i style="background:\${it.color}"></i>\${h(it.label)}</span>\`).join('')}</div>\`;
}

function svgPie(items) {
  const total = items.reduce((s, x) => s + x.value, 0) || 1;
  const cx = 92, cy = 86, r = 72;
  let angle = -Math.PI / 2;
  const slices = items.map(it => {
    const frac = it.value / total, sweep = frac * Math.PI * 2;
    const a1 = angle, a2 = angle + sweep; angle = a2;
    const large = sweep > Math.PI ? 1 : 0;
    const x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
    const x2 = cx + r * Math.cos(a2), y2 = cy + r * Math.sin(a2);
    const d = \`M \${cx} \${cy} L \${x1} \${y1} A \${r} \${r} 0 \${large} 1 \${x2} \${y2} Z\`;
    const mid = (a1 + a2) / 2, lx = cx + r * 0.62 * Math.cos(mid), ly = cy + r * 0.62 * Math.sin(mid);
    const tip = h(\`<b>\${it.label}</b><br>\${it.value} mitra (\${(frac * 100).toFixed(1)}%)\`);
    return \`<path class="hover-slice" d="\${d}" fill="\${it.color}" stroke="#fff" stroke-width="1.8" data-tip="\${tip}"/>
      \${frac >= 0.08 ? \`<text x="\${lx}" y="\${ly + 3}" text-anchor="middle" fill="#fff" font-size="10" font-weight="800" pointer-events="none">\${it.value}</text>\` : ''}\`;
  }).join('');
  return \`<div style="display:grid;grid-template-columns:185px 1fr;align-items:center;gap:8px">
    <svg class="svg-chart" viewBox="0 0 185 172" style="max-height:168px">\${slices}</svg>
    <div style="display:grid;gap:5px;font-size:10px">\${items.map(it => \`<div style="display:flex;align-items:center;gap:6px"><i style="width:9px;height:9px;border-radius:3px;background:\${it.color};display:inline-block"></i><span style="color:#263e5a">\${h(it.label)}</span><b style="margin-left:auto;color:#0c2647">\${it.value}</b></div>\`).join('')}</div>
  </div>\`;
}

function svgClusteredColumn(categories, seriesList, height = 215) {
  const W = 680, H = height, padL = 56, padR = 16, padT = 22, padB = 34;
  const maxV = Math.max(1, ...seriesList.flatMap(s => s.values)) * 1.15;
  const plotW = W - padL - padR, plotH = H - padT - padB;
  const gW = plotW / categories.length, barW = Math.min(34, (gW * 0.76) / seriesList.length);
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const grid = ticks.map(t => {
    const y = padT + plotH * (1 - t);
    return \`<line x1="\${padL}" y1="\${y}" x2="\${W - padR}" y2="\${y}" stroke="#e3edf7" stroke-width="1"/>
      <text x="\${padL - 8}" y="\${y + 3}" text-anchor="end" fill="#6b86a5" font-size="9.5">\${fmtNum(maxV * t, 0)}</text>\`;
  }).join('');
  const bars = categories.map((cat, ci) => {
    const gx = padL + ci * gW + (gW - barW * seriesList.length - (seriesList.length - 1) * 4) / 2;
    const bHtml = seriesList.map((ser, si) => {
      const val = ser.values[ci], bh = Math.max(2, (val / maxV) * plotH);
      const x = gx + si * (barW + 4), y = padT + plotH - bh;
      const tip = h(\`<b>\${cat}</b><br>\${ser.name}: <b>\${fmtNum(val, 1)} \${ser.unit || ''}</b>\`);
      return \`<rect class="hover-bar" x="\${x}" y="\${y}" width="\${barW}" height="\${bh}" rx="3" fill="\${ser.color}" data-tip="\${tip}" \${ser.onClick ? \`onclick="\${ser.onClick(ci)}"\` : ''}/>
        <text x="\${x + barW / 2}" y="\${y - 4}" text-anchor="middle" fill="#1b3e67" font-size="8.5" font-weight="700">\${fmtNum(val, 0)}</text>\`;
    }).join('');
    return bHtml + \`<text x="\${padL + ci * gW + gW / 2}" y="\${H - 12}" text-anchor="middle" fill="#0e294b" font-size="10.5" font-weight="700">\${h(cat)}</text>\`;
  }).join('');
  return \`<svg class="svg-chart" viewBox="0 0 \${W} \${H}" style="max-height:\${H}px">\${grid}\${bars}</svg>
    <div class="chart-legend">\${seriesList.map(s => \`<span class="chart-legend-item"><i style="background:\${s.color}"></i>\${h(s.name)}</span>\`).join('')}</div>\`;
}

function svgHorizBar(rows, color, unitLabel, onClickFn = null, maxH = 225) {
  const W = 540, rowH = Math.min(28, Math.floor((maxH - 18) / Math.max(1, rows.length))), H = rows.length * rowH + 14;
  const padL = 148, padR = 72, plotW = W - padL - padR;
  const maxV = Math.max(1, ...rows.map(r => r.value)) * 1.08;
  const items = rows.map((r, i) => {
    const y = 6 + i * rowH, bw = Math.max(4, (r.value / maxV) * plotW);
    const tip = h(\`<b>\${r.fullLabel || r.label}</b><br>\${r.tipExtra || fmtNum(r.value, 1) + ' ' + unitLabel}\`);
    return \`<g class="hover-bar" data-tip="\${tip}" \${onClickFn && r.id ? \`onclick="\${onClickFn}('\${r.id}')"\` : ''}>
      <text x="\${padL - 8}" y="\${y + rowH * 0.62}" text-anchor="end" fill="#173a63" font-size="9.5" font-weight="650">\${h(r.label)}</text>
      <rect x="\${padL}" y="\${y + 3}" width="\${plotW}" height="\${rowH - 8}" rx="4" fill="#edf3fa"/>
      <rect x="\${padL}" y="\${y + 3}" width="\${bw}" height="\${rowH - 8}" rx="4" fill="\${r.color || color}"/>
      <text x="\${padL + bw + 6}" y="\${y + rowH * 0.62}" fill="#0c2647" font-size="9.5" font-weight="750">\${fmtNum(r.value, 0)} \${r.suffix || ''}</text>
    </g>\`;
  }).join('');
  return \`<svg class="svg-chart" viewBox="0 0 \${W} \${H}" style="max-height:\${maxH}px">\${items}</svg>\`;
}

function svgGroupedHorizCap(groups) {
  const W = 680, H = 195, padL = 95, padR = 65, padT = 10;
  const maxV = Math.max(1, ...groups.map(g => Math.max(g.dryingCap.hari, g.millingCap.hari))) * 1.12;
  const plotW = W - padL - padR, rowH = 42;
  const htmlRows = groups.map((g, i) => {
    const y = padT + i * rowH;
    const wD = Math.max(4, (g.dryingCap.hari / maxV) * plotW);
    const wM = Math.max(4, (g.millingCap.hari / maxV) * plotW);
    const tipD = h(\`<b>\${g.label} · Kapasitas Drying</b><br>\${g.dryingCap.label}\`);
    const tipM = h(\`<b>\${g.label} · Kapasitas Penggilingan</b><br>\${g.millingCap.label}\`);
    return \`<text x="\${padL - 10}" y="\${y + 22}" text-anchor="end" fill="#0e294b" font-size="10.5" font-weight="700">\${h(g.label)}</text>
      <rect class="hover-bar" x="\${padL}" y="\${y + 4}" width="\${wD}" height="14" rx="3" fill="#efa224" data-tip="\${tipD}"/>
      <text x="\${padL + wD + 6}" y="\${y + 14}" fill="#a86606" font-size="9.5" font-weight="700">\${fmtNum(g.dryingCap.hari, 0)} T/H</text>
      <rect class="hover-bar" x="\${padL}" y="\${y + 20}" width="\${wM}" height="14" rx="3" fill="#0c2647" data-tip="\${tipM}"/>
      <text x="\${padL + wM + 6}" y="\${y + 30}" fill="#0c2647" font-size="9.5" font-weight="700">\${fmtNum(g.millingCap.hari, 0)}\${g.millingCap.jam ? ' +' + g.millingCap.jam + 'T/J' : ' T/H'}</text>\`;
  }).join('');
  return \`<svg class="svg-chart" viewBox="0 0 \${W} \${H}" style="max-height:195px">\${htmlRows}</svg>
    <div class="chart-legend"><span class="chart-legend-item"><i style="background:#efa224"></i>Kapasitas Drying (Ton/Hari)</span><span class="chart-legend-item"><i style="background:#0c2647"></i>Kapasitas Giling (Ton/Hari + Ton/Jam)</span></div>\`;
}

function svgStacked100(groups) {
  const W = 540, H = 185, padL = 90, padR = 16, rowH = 38, plotW = W - padL - padR;
  const segs = [
    { key: 'rendemenHgl', label: 'Beras HGL', color: '#184e8e', text: '#fff' },
    { key: 'rendemenBran', label: 'Bekatul', color: '#efa224', text: '#0c2647' },
    { key: 'rendemenRice', label: 'Menir', color: '#4d8ecc', text: '#fff' },
    { key: 'loss', label: 'Susut/Sekam', color: '#cbd8e6', text: '#263e5a' }
  ];
  const rows = groups.map((g, i) => {
    const y = 8 + i * rowH;
    let cx = padL;
    const bars = segs.map(s => {
      const val = s.key === 'loss' ? Math.max(0, 100 - g.rendemenTotal) : g[s.key];
      const sw = (val / 100) * plotW;
      const tip = h(\`<b>\${g.label} · \${s.label}</b><br>Proporsi: <b>\${val.toFixed(2)}%</b> terhadap GKP Olah\`);
      const out = \`<rect class="hover-bar" x="\${cx}" y="\${y + 4}" width="\${sw}" height="24" fill="\${s.color}" data-tip="\${tip}"/>
        \${val >= 10 ? \`<text x="\${cx + sw / 2}" y="\${y + 20}" text-anchor="middle" fill="\${s.text}" font-size="9.5" font-weight="750" pointer-events="none">\${val.toFixed(1)}%</text>\` : ''}\`;
      cx += sw;
      return out;
    }).join('');
    return \`<text x="\${padL - 8}" y="\${y + 20}" text-anchor="end" fill="#0e294b" font-size="10.5" font-weight="700">\${h(g.label)}</text>\` + bars;
  }).join('');
  return \`<svg class="svg-chart" viewBox="0 0 \${W} \${H}" style="max-height:185px">\${rows}</svg>
    <div class="chart-legend">\${segs.map(s => \`<span class="chart-legend-item"><i style="background:\${s.color}"></i>\${s.label}</span>\`).join('')}</div>\`;
}

function svgLineTrends(groups) {
  const W = 540, H = 185, padL = 48, padR = 24, padT = 22, padB = 30;
  const plotW = W - padL - padR, plotH = H - padT - padB;
  const minY = 50, maxY = 60;
  const yOf = v => padT + plotH * (1 - (v - minY) / (maxY - minY));
  const xOf = i => padL + (i + 0.5) * (plotW / groups.length);
  const grid = [50, 52, 54, 56, 58, 60].map(v => {
    const y = yOf(v);
    return \`<line x1="\${padL}" y1="\${y}" x2="\${W - padR}" y2="\${y}" stroke="#e4eef8" stroke-width="1"/>
      <text x="\${padL - 6}" y="\${y + 3}" text-anchor="end" fill="#6b86a5" font-size="9">\${v}%</text>\`;
  }).join('');
  const line = (key, color, label) => {
    const pts = groups.map((g, i) => [xOf(i), yOf(g[key]), g]);
    const path = pts.map((p, i) => (i ? 'L' : 'M') + p[0] + ' ' + p[1]).join(' ');
    const dots = pts.map(([x, y, g]) => \`<circle class="hover-dot" cx="\${x}" cy="\${y}" r="5.5" fill="\${color}" stroke="#fff" stroke-width="2"
      data-tip="\${h(\`<b>\${g.label} · \${label}</b><br>\${g[key].toFixed(2)}%\`)}" onclick="goSlide('\${g.key}')"/>
      <text x="\${x}" y="\${y - 9}" text-anchor="middle" fill="\${color}" font-size="9.5" font-weight="800">\${g[key].toFixed(2)}%</text>\`).join('');
    return \`<path d="\${path}" fill="none" stroke="\${color}" stroke-width="2.6"/>\` + dots;
  };
  const xLabels = groups.map((g, i) => \`<text x="\${xOf(i)}" y="\${H - 8}" text-anchor="middle" fill="#0e294b" font-size="10" font-weight="700">\${h(g.label)}</text>\`).join('');
  return \`<svg class="svg-chart" viewBox="0 0 \${W} \${H}" style="max-height:185px">\${grid}\${line('rendemenTotal', '#0c2647', 'Total Rendemen Produk')}\${line('rendemenHgl', '#1b7a44', 'Rendemen HGL')}\${xLabels}</svg>
    <div class="chart-legend"><span class="chart-legend-item"><i style="background:#1b7a44"></i>Rendemen HGL (%)</span><span class="chart-legend-item"><i style="background:#0c2647"></i>Total Rendemen Produk (%)</span></div>\`;
}

function svgScatter41() {
  const W = 620, H = 370, padL = 52, padR = 22, padT = 18, padB = 38;
  const plotW = W - padL - padR, plotH = H - padT - padB;
  const maxX = 24000, minY = 50.0, maxY = 53.3;
  const xOf = ton => padL + (ton / maxX) * plotW;
  const yOf = r => padT + plotH * (1 - (r - minY) / (maxY - minY));

  const yGrid = [50.0, 50.5, 51.0, 51.5, 52.0, 52.5, 53.0].map(v => {
    const y = yOf(v);
    return \`<line x1="\${padL}" y1="\${y}" x2="\${W - padR}" y2="\${y}" stroke="\${v === 52 || v === 51 ? '#b8cee6' : '#eaf1f9'}" stroke-dasharray="\${v === 52 || v === 51 ? '4 3' : ''}"/>
      <text x="\${padL - 7}" y="\${y + 3}" text-anchor="end" fill="#6884a3" font-size="9.5">\${v.toFixed(1)}%</text>\`;
  }).join('');
  const xGrid = [0, 5000, 10000, 15000, 20000].map(v => {
    const x = xOf(v);
    return \`<line x1="\${x}" y1="\${padT}" x2="\${x}" y2="\${padT + plotH}" stroke="#eef3f9"/>
      <text x="\${x}" y="\${H - 16}" text-anchor="middle" fill="#6884a3" font-size="9.5">\${fmtNum(v, 0)} T</text>\`;
  }).join('');

  const dots = DATA.groups.flatMap(g => {
    if (state.scatterHidden.has(g.key)) return [];
    return g.partners.map(p => {
      const ton = p.gkpProcured / 1000;
      const cx = xOf(ton), cy = yOf(p.rendemenHgl);
      const tip = h(\`<b>\${p.code} · \${p.name}</b><br>Wilayah: \${p.region}\${p.kecamatan ? ' (Kec. ' + p.kecamatan + ')' : ''}<br>GKP: <b>\${fmtQty(p.gkpProcured, 1)} \${state.unit}</b> · HGL: <b>\${fmtQty(p.hglIn, 1)} \${state.unit}</b><br>Rendemen HGL: <b>\${p.rendemenHgl.toFixed(2)}%</b><br><i>Klik titik untuk detail lengkap</i>\`);
      return \`<circle class="hover-dot" cx="\${cx}" cy="\${cy}" r="6.5" fill="\${g.color}" fill-opacity="0.88" stroke="#fff" stroke-width="1.6" data-tip="\${tip}" onclick="openPartnerModal('\${p.id}')"/>\`;
    });
  }).join('');

  return \`<svg class="svg-chart" viewBox="0 0 \${W} \${H}" style="max-height:375px">
    <rect x="\${padL}" y="\${padT}" width="\${plotW}" height="\${yOf(52) - padT}" fill="#eaf6ef40"/>
    \${yGrid}\${xGrid}\${dots}
    <text x="\${W - padR - 4}" y="\${yOf(52) - 5}" text-anchor="end" fill="#1b7a44" font-size="9" font-weight="700">Zona Optimal (≥52%)</text>
    <text x="\${W - padR - 4}" y="\${yOf(51) + 11}" text-anchor="end" fill="#c0392b" font-size="9" font-weight="700">Zona Perlu Tinjau (&lt;51%)</text>
  </svg>
  <div class="chart-legend">\${DATA.groups.map(g => \`<span class="chart-legend-item \${state.scatterHidden.has(g.key) ? 'off' : ''}" onclick="toggleScatter('\${g.key}')"><i style="background:\${g.color}"></i>\${h(g.label)} (\${g.count})</span>\`).join('')}</div>\`;
}

window.toggleScatter = key => {
  if (state.scatterHidden.has(key)) state.scatterHidden.delete(key);
  else state.scatterHidden.add(key);
  renderCurrentSlide();
};

/* ---------------- Interactive Partner Table ---------------- */
function renderPartnerTable(g, tableId) {
  const q = (state.tblSearch[tableId] || '').toLowerCase();
  const sort = state.tblSort[tableId] || { col: 'gkpProcured', dir: -1 };
  let rows = g.partners.filter(p => !q || \`\${p.name} \${p.code} \${p.kecamatan || ''} \${p.kabupaten || ''}\`.toLowerCase().includes(q));
  rows = [...rows].sort((a, b) => {
    const av = a[sort.col], bv = b[sort.col];
    return typeof av === 'string' ? av.localeCompare(bv, 'id') * sort.dir : ((av || 0) - (bv || 0)) * sort.dir;
  });
  const th = (col, label, num = false) => \`<th class="\${num ? 'num' : ''}" onclick="sortTable('\${tableId}','\${col}')">\${label} \${sort.col === col ? (sort.dir === 1 ? '↑' : '↓') : ''}</th>\`;

  return \`<div class="tbl-toolbar">
    <input class="map-search" style="max-width:300px" placeholder="Cari mitra / kecamatan…" value="\${h(state.tblSearch[tableId] || '')}" oninput="searchTable('\${tableId}', this.value)">
    <span style="font-size:10.5px;color:#5c7795">Menampilkan <b>\${rows.length}</b> dari \${g.count} mitra · Klik kolom untuk urutkan · Klik baris untuk detail</span>
  </div>
  <div class="tbl-wrap">
    <table>
      <thead><tr>
        <th>No</th>\${th('code', 'Kode')}\${th('name', 'Nama Mitra Makloon')}\${th('kecamatan', 'Lokasi')}<th>Kapasitas (Dry / Giling)</th>
        \${th('gkpProcured', \`GKP (\${state.unit})\`, true)}\${th('millingRate', '% Olah', true)}\${th('unmilledGkp', \`Sisa GKP (\${state.unit})\`, true)}\${th('hglIn', \`HGL (\${state.unit})\`, true)}\${th('rendemenHgl', 'Rend. HGL', true)}\${th('byproductIn', \`HS (\${state.unit})\`, true)}
      </tr></thead>
      <tbody>\${rows.map((p, i) => {
        const rc = p.rendemenHgl >= 52 ? 'opt' : p.rendemenHgl < 51 ? 'low' : 'std';
        const loc = g.key === 'Luar Wilayah' ? \`Kab. \${p.kabupaten} (\${p.kecamatan || '—'})\` : \`Kec. \${p.kecamatan || '—'}\`;
        return \`<tr onclick="openPartnerModal('\${p.id}')">
          <td>\${i + 1}</td>
          <td><span class="code-chip" style="background:\${g.softBg};color:\${g.color}">\${h(p.code)}</span></td>
          <td><b>\${h(p.name)}</b></td>
          <td>\${h(loc)}</td>
          <td>\${h(p.dryingRaw)} / \${h(p.millingRaw)}</td>
          <td class="num">\${fmtQty(p.gkpProcured, 1)}</td>
          <td class="num" style="color:\${p.unmilledGkp > 0 ? '#b45309;font-weight:700' : ''}">\${fmtPct(p.millingRate, 1)}</td>
          <td class="num">\${p.unmilledGkp > 0 ? \`<span class="sisa-badge">\${fmtQty(p.unmilledGkp, 1)}</span>\` : '<span style="color:#8aa3be">0</span>'}</td>
          <td class="num"><b>\${fmtQty(p.hglIn, 1)}</b></td>
          <td class="num"><span class="rend-pill \${rc}">\${fmtPct(p.rendemenHgl, 2)}</span></td>
          <td class="num">\${fmtQty(p.byproductIn, 1)}</td>
        </tr>\`;
      }).join('')}</tbody>
      <tfoot><tr>
        <td colspan="4">SUBTOTAL \${h(g.label.toUpperCase())} (\${g.count} MITRA)</td>
        <td>\${h(g.dryingCap.label)} / \${h(g.millingCap.label)}</td>
        <td class="num">\${fmtQty(g.gkpProcured, 1)}</td>
        <td class="num">\${fmtPct(g.millingRate, 1)}</td>
        <td class="num" style="color:\${g.unmilledGkp > 0 ? '#b45309' : '#1b7a44'}">\${g.unmilledGkp > 0 ? fmtQty(g.unmilledGkp, 1) : '0'}</td>
        <td class="num" style="color:\${g.color}">\${fmtQty(g.hglIn, 1)}</td>
        <td class="num" style="color:\${g.color}">\${fmtPct(g.rendemenHgl, 2)}</td>
        <td class="num">\${fmtQty(g.byproductIn, 1)}</td>
      </tr></tfoot>
    </table>
  </div>\`;
}

window.sortTable = (id, col) => {
  const cur = state.tblSort[id] || { col: 'gkpProcured', dir: -1 };
  state.tblSort[id] = cur.col === col ? { col, dir: cur.dir * -1 } : { col, dir: col === 'name' || col === 'code' ? 1 : -1 };
  renderCurrentSlide();
};
window.searchTable = (id, val) => { state.tblSearch[id] = val; renderCurrentSlide(); };

/* ---------------- Slide Renderers ---------------- */
function slideCover() {
  const g = DATA.grand;
  const cm = STOK_DATA?.capacityMeta;
  const S = STOK_DATA?.summary;
  return \`<div class="cover-grid">
    <div class="cover-left">
      <div class="cover-logo-box"><img src="\${LOGO}" alt="Perum BULOG"></div>
      <div class="cover-kicker">PAPARAN INTERAKTIF · PERUM BULOG KANTOR CABANG BOJONEGORO</div>
      <h1>Manajemen Logistik, Pergudangan &amp;<br>Mitra Makloon GKP 2026</h1>
      <p>Presentasi interaktif posisi stok &amp; kapasitas pergudangan Kancab (per 30 November 2026), profil 41 mitra makloon pengolahan GKP, peta sebaran interaktif (zoom/pan/klik detail gudang &amp; mitra), serta analisis kapasitas dan rendemen.</p>
      <div class="cover-kpis">
        <div class="cover-kpi"><span>TOTAL KAPASITAS GUDANG</span><strong>\${cm ? fmtQty(cm.totalCapKg, 0) + ' ' + state.unit : '105.944 ton'}</strong><small>\${cm ? \`\${cm.totalSites} Lokasi (\${cm.totalUnits} Unit) · Okup. \${cm.totalOccupancyPct}%\` : '4 Induk · 9 JP'}</small></div>
        <div class="cover-kpi" style="border-top-color:#2dd4bf"><span>STOK BERAS KANCAB</span><strong>\${S ? fmtQty(S.berasTotal, 0) + ' ' + state.unit : '80.444 ton'}</strong><small style="color:#99f6e4">PSO \${S ? fmtQty(S.berasPso, 0) : '80.370'} · KOM \${S ? fmtQty(S.berasKom, 1) : '74,5'}</small></div>
        <div class="cover-kpi" style="border-top-color:#4d8ecc"><span>GKP PENGADAAN (41 MITRA)</span><strong>\${fmtQty(g.gkpProcured, 0)} \${state.unit}</strong><small>Olah \${fmtPct(g.millingRate, 2)} · Sisa \${fmtQty(g.unmilledGkp, 1)} \${state.unit}</small></div>
        <div class="cover-kpi" style="border-top-color:#38c276"><span>HGL MASUK MAKLOON</span><strong>\${fmtQty(g.hglIn, 0)} \${state.unit}</strong><small>Rendemen \${fmtPct(g.rendemenHgl, 2)} · Dry \${h(g.dryingCap.label)}</small></div>
      </div>
      <div class="cover-actions">
        <button class="btn-hero gold" onclick="goSlide('stok-kancab')">📦 Mulai: Manajemen Logistik →</button>
        <button class="btn-hero outline" onclick="goSlide('overview')">🌾 Overview 41 Mitra</button>
        <button class="btn-hero outline" onclick="goSlide('map-all')">🗺️ Peta Interaktif &amp; Wilayah</button>
      </div>
    </div>
    <div class="cover-right">
      <div class="cover-right-head">GAMBARAN UMUM GUDANG &amp; KAPASITAS KANCAB</div>
      <div class="cover-right-sub">Periode \${h(cm?.asOf || '30 November 2026')} · Klik kartu untuk buka Manajemen Logistik</div>
      <button class="cover-reg-card" style="border-left-color:#efa224;background:#133560" onclick="state.stokWhFilter='all';goSlide('stok-kancab')">
        <div>
          <b>Total Pergudangan Kancab</b>
          <small>\${cm ? \`\${cm.totalSites} Lokasi Berkapasitas (\${cm.totalUnits} Unit) + \${cm.virtualSites} Virtual\` : '13 Lokasi (38 Unit)'}</small>
          <em>Kapasitas \${cm ? fmtQty(cm.totalCapKg, 0) : '105.944'} \${state.unit} · Terisi \${cm ? fmtQty(cm.totalBerasInCapKg, 0) : '80.324'} \${state.unit} (\${cm?.totalOccupancyPct ?? 75.8}%)</em>
        </div>
        <div class="cover-reg-num"><strong>\${cm?.totalSites ?? 13}</strong><span>Lokasi</span></div>
      </button>
      <button class="cover-reg-card" style="border-left-color:#ffc960" onclick="state.stokWhFilter='induk';goSlide('stok-kancab')">
        <div>
          <b>🏛️ Gudang Utama / Induk BULOG</b>
          <small>\${cm?.indukUnits ?? 21} Unit · Sumengko, Wire, Karang Kembang, Sukorejo</small>
          <em>Kap. \${cm ? fmtQty(cm.indukCapKg, 0) : '53.500'} \${state.unit} · Isi \${cm ? fmtQty(cm.indukBerasKg, 0) : '21.124'} \${state.unit} (Okup. \${cm?.indukOccupancyPct ?? 39.5}%)</em>
        </div>
        <div class="cover-reg-num"><strong style="color:#ffc960">\${cm?.indukSites ?? 4}</strong><span>Induk</span></div>
      </button>
      <button class="cover-reg-card" style="border-left-color:#14b8a6" onclick="state.stokWhFilter='jp';goSlide('stok-kancab')">
        <div>
          <b>📦 Gudang JP (Jasa Pergudangan)</b>
          <small>\${cm?.jpUnits ?? 17} Unit · Sukowati, Trucuk, Trucuk III, Aneka Tani, dll</small>
          <em>Kap. \${cm ? fmtQty(cm.jpCapKg, 0) : '52.444'} \${state.unit} · Isi \${cm ? fmtQty(cm.jpBerasKg, 0) : '59.200'} \${state.unit} (Okup. \${cm?.jpOccupancyPct ?? 112.9}%)</em>
        </div>
        <div class="cover-reg-num"><strong style="color:#5eead4">\${cm?.jpSites ?? 9}</strong><span>Gudang JP</span></div>
      </button>
      <button class="cover-reg-card" style="border-left-color:#38c276" onclick="goSlide('overview')">
        <div>
          <b>🌾 Jaringan Mitra Makloon GKP</b>
          <small>Bojonegoro 20 · Lamongan 14 · Tuban 3 · Luar Wilayah 4</small>
          <em>Realisasi Olah \${fmtPct(g.millingRate, 2)} · Sisa GKP ERP \${S ? fmtQty(S.gkp, 1) : '1.198,6'} \${state.unit} (CV 44 DS)</em>
        </div>
        <div class="cover-reg-num"><strong style="color:#6ee7b7">\${g.partners}</strong><span>Mitra</span></div>
      </button>
    </div>
  </div>\`;
}

function slideOverview() {
  const g = DATA.grand;
  const pctSisa = g.gkpProcured ? (g.unmilledGkp / g.gkpProcured * 100) : 0;
  return \`
    <div class="slide-head" style="border-left-color:#0c2647">
      <div class="slide-head-left"><span>RINGKASAN EKSEKUTIF CABANG BOJONEGORO</span><h2>Gambaran Umum 41 Mitra Makloon &amp; 4 Kelompok Wilayah</h2></div>
      <div class="slide-head-right">
        <button class="mini-pill" style="background:#e6f7f5;border-color:#0f766e66;color:#0f766e" onclick="goSlide('stok-kancab')">📦 Manajemen Logistik</button>
        <button class="mini-pill" style="background:#fff8eb;border-color:#e6b55c;color:#92400e" onclick="openUnmilledModal()">⏳ Sisa GKP: \${fmtQty(g.unmilledGkp, 1)} \${state.unit} (\${unmilledPartners.length} Mitra)</button>
        <button class="mini-pill active" onclick="goSlide('map-all')">🗺️ Buka Peta Sebaran</button>
      </div>
    </div>
    <div class="kpi-row-6">
      <div class="kpi-card" style="border-top-color:#184e8e"><span>TOTAL GKP PENGADAAN</span><strong>\${fmtQty(g.gkpProcured, 0)} \${state.unit}</strong><small>41 Mitra Makloon Aktif</small></div>
      <div class="kpi-card" style="border-top-color:#4d8ecc"><span>GKP SUDAH DIOLAH</span><strong>\${fmtQty(g.gkpMilled, 0)} \${state.unit}</strong><small>Realisasi Olah \${fmtPct(g.millingRate, 2)}</small></div>
      <div class="kpi-card clickable" style="border-top-color:#d97706;background:#fffcf5" onclick="openUnmilledModal()" title="Klik untuk melihat rincian mitra sisa pengolahan GKP"><span>SISA PENGOLAHAN GKP</span><strong style="color:#b45309">\${fmtQty(g.unmilledGkp, 1)} \${state.unit}</strong><small style="color:#b45309">\${unmilledPartners.length ? \`Di \${unmilledPartners.length} Mitra (\${pctSisa.toFixed(2)}%) · Klik detail →\` : '100% Selesai Diolah'}</small></div>
      <div class="kpi-card" style="border-top-color:#1b7a44"><span>HGL MASUK GUDANG</span><strong>\${fmtQty(g.hglIn, 0)} \${state.unit}</strong><small style="color:#1b7a44">Rendemen HGL \${fmtPct(g.rendemenHgl, 2)}</small></div>
      <div class="kpi-card" style="border-top-color:#d98a0b"><span>HASIL SAMPING MASUK</span><strong>\${fmtQty(g.byproductIn, 0)} \${state.unit}</strong><small style="color:#b87306">Total Rendemen \${fmtPct(g.rendemenTotal, 2)}</small></div>
      <div class="kpi-card" style="border-top-color:#0c2647"><span>KAPASITAS DRYING</span><strong>\${h(g.dryingCap.label)}</strong><small style="color:#0c2647">Giling: \${h(g.millingCap.label)}</small></div>
    </div>
    <div class="sisa-strip">
      <div class="sisa-strip-title">
        <b>⏳ Sisa Pengolahan GKP Cabang: \${fmtQty(g.unmilledGkp, 1)} \${state.unit} (\${pctSisa.toFixed(2)}%)</b>
        \${unmilledPartners.length ? \` — Terkonsentrasi di <b>\${unmilledPartners.length} mitra</b> (\${g.partners - unmilledPartners.length} mitra lainnya sudah 100% selesai olah):\` : ' — Seluruh 41 mitra telah 100% selesai mengolah GKP.'}
      </div>
      <div class="sisa-chips">
        \${unmilledPartners.map(p => \`<button type="button" class="sisa-chip" onclick="openPartnerModal('\${p.id}')"><span class="sisa-code">\${h(p.code)}</span><span>\${h(p.name)} (\${h(p.region)}\${p.kecamatan ? ' · Kec. ' + h(p.kecamatan) : ''})</span><strong>\${fmtQty(p.unmilledGkp, 1)} \${state.unit}</strong><small style="color:#92400e">(\${fmtPct(p.millingRate, 1)} olah)</small></button>\`).join('')}
        \${unmilledPartners.length ? \`<button type="button" class="mini-pill" style="background:#92400e;border-color:#92400e;color:#fff" onclick="openUnmilledModal()">Lihat Rincian →</button>\` : ''}
      </div>
    </div>
    <div class="reg-cards-4">
      \${DATA.groups.map(r => \`<article class="reg-card" style="border-top-color:\${r.color}" onclick="goSlide('\${r.key}')">
        <div class="reg-card-top">
          <div><h3>\${h(r.label)}</h3><small>\${h(r.shortLabel)}</small></div>
          <div class="reg-count-pill" style="background:\${r.softBg};border-color:\${r.color};color:\${r.color}"><strong>\${r.count}</strong><span>Mitra</span></div>
        </div>
        <div class="reg-stat-list">
          <div><span>GKP Pengadaan</span><b>\${fmtQty(r.gkpProcured, 0)} \${state.unit} (\${r.shareGkp.toFixed(1)}%)</b></div>
          <div><span>GKP Sudah Olah</span><b>\${fmtQty(r.gkpMilled, 0)} \${state.unit} (\${r.millingRate.toFixed(1)}%)</b></div>
          <div><span>Sisa Olah GKP</span><b style="color:\${r.unmilledGkp > 0 ? '#b45309' : '#1b7a44'}">\${r.unmilledGkp > 0 ? \`\${fmtQty(r.unmilledGkp, 1)} \${state.unit} (\${r.unmilledPartners.length} mitra)\` : '0 (100% selesai)'}</b></div>
          <div><span>HGL Masuk</span><b>\${fmtQty(r.hglIn, 0)} \${state.unit}</b></div>
          <div><span>Rendemen HGL</span><b style="color:\${r.color}">\${fmtPct(r.rendemenHgl, 2)}</b></div>
          <div><span>Kapasitas Drying</span><b>\${h(r.dryingCap.label)}</b></div>
          <div><span>Kapasitas Giling</span><b>\${h(r.millingCap.label)}</b></div>
          <div><span>Gudang Induk</span><b style="color:#0c2647">\${r.indukCount ? r.indukCount + ' Gudang Induk' : '—'}</b></div>
          <div><span>Gudang JP</span><b style="color:#0f766e">\${r.jpCount ? r.jpCount + ' Gudang JP' : '—'}</b></div>
        </div>
        <div class="reg-cta" style="background:\${r.softBg};border-color:\${r.color};color:\${r.color}">Buka Peta &amp; Detail \${h(r.label)} →</div>
      </article>\`).join('')}
    </div>
    <div class="insight-strip">
      <b>Sorotan Utama:</b> <b>Lamongan</b> (14 mitra · 2 Gudang Induk, 5 Gudang JP) menyumbang <b>53,0%</b> total pengadaan cabang (\${fmtQty(groupByKey.get('Lamongan').gkpProcured, 0)} \${state.unit}) dengan realisasi 100%. <b>Bojonegoro</b> (20 mitra · 1 Gudang Induk, 4 Gudang JP) menjadi basis kapasitas drying terbesar (1.480 Ton/Hari) dengan sisa olah <b>\${fmtQty(groupByKey.get('Bojonegoro').unmilledGkp, 1)} \${state.unit}</b> seluruhnya di <b>CV 44 Dewi Sri</b>. <b>Tuban</b> (3 mitra · 1 Gudang Induk, 1 Gudang JP) mencatat rendemen HGL tertinggi (52,07%), sementara <b>4 Mitra Luar Wilayah</b> menyumbang 9,3% dengan realisasi 100%.
    </div>\`;
}

function slideCompare() {
  const donutItems = DATA.groups.map(g => ({
    label: \`\${g.label} (\${g.count})\`,
    value: g.gkpProcured,
    color: g.color,
    goto: g.key,
    tipVal: \`GKP: \${fmtQty(g.gkpProcured, 0)} \${state.unit} (\${g.count} mitra)\`
  }));
  const colSeries = [
    { name: \`GKP Pengadaan (\${state.unit})\`, color: '#184e8e', unit: state.unit, values: DATA.groups.map(g => state.unit === 'ton' ? g.gkpProcured / 1000 : g.gkpProcured) },
    { name: \`GKP Sudah Olah (\${state.unit})\`, color: '#4d8ecc', unit: state.unit, values: DATA.groups.map(g => state.unit === 'ton' ? g.gkpMilled / 1000 : g.gkpMilled) },
    { name: \`HGL Masuk (\${state.unit})\`, color: '#1b7a44', unit: state.unit, values: DATA.groups.map(g => state.unit === 'ton' ? g.hglIn / 1000 : g.hglIn) }
  ];
  return \`
    <div class="slide-head" style="border-left-color:#184e8e">
      <div class="slide-head-left"><span>ANALISIS KOMPARATIF · GRAFIK INTERAKTIF</span><h2>Perbandingan Porsi, Volume GKP/HGL &amp; Kapasitas Antar Wilayah</h2></div>
      <div class="slide-head-right"><span style="font-size:10.5px;color:#5c7795">Arahkan mouse ke grafik untuk angka detail · Klik irisan doughnut untuk buka wilayah</span></div>
    </div>
    <div class="charts-grid-s3">
      <div class="panel">
        <div class="panel-head"><div><h3>1. Proporsi GKP Pengadaan (Doughnut)</h3><p>Klik wilayah pada grafik untuk langsung menuju slidenya</p></div></div>
        <div class="panel-body" style="display:flex;flex-direction:column;justify-content:center">
          \${svgDoughnut(donutItems, fmtQty(DATA.grand.gkpProcured, 0), \`Total \${state.unit}\`)}
          <div style="margin-top:14px;background:#f4f8fd;border:1px solid #dce7f4;border-radius:9px;padding:10px 12px;font-size:10.5px;display:grid;gap:5px">
            \${DATA.groups.map(g => \`<div style="display:flex;justify-content:space-between;cursor:pointer" onclick="goSlide('\${g.key}')"><span><b style="color:\${g.color}">●</b> \${h(g.label)} (\${g.count} mitra)</span><b>\${fmtQty(g.gkpProcured, 0)} \${state.unit} (\${g.shareGkp.toFixed(1)}%)</b></div>\`).join('')}
          </div>
        </div>
      </div>
      <div class="charts-right-stack">
        <div class="panel">
          <div class="panel-head"><div><h3>2. GKP Pengadaan vs GKP Olah vs HGL Masuk (Clustered Column)</h3><p>Satuan aktif: \${state.unit} (dapat diubah dari tombol Ton/Kg di kanan atas)</p></div></div>
          <div class="panel-body">\${svgClusteredColumn(DATA.groups.map(g => g.label), colSeries, 200)}</div>
        </div>
        <div class="panel">
          <div class="panel-head"><div><h3>3. Kapasitas Drying vs Penggilingan (Horizontal Grouped Bar)</h3><p>Basis Ton/Hari · Tambahan Ton/Jam ditampilkan terpisah tanpa konversi paksa</p></div></div>
          <div class="panel-body">\${svgGroupedHorizCap(DATA.groups)}</div>
        </div>
      </div>
    </div>\`;
}

function slideRendemen() {
  return \`
    <div class="slide-head" style="border-left-color:#1b7a44">
      <div class="slide-head-left"><span>ANALISIS EFISIENSI · 3 VARIASI GRAFIK INTERAKTIF</span><h2>Komposisi Rendemen &amp; Matriks Efisiensi 41 Mitra</h2></div>
      <div class="slide-head-right"><span style="font-size:10.5px;color:#5c7795">Klik legenda matriks untuk filter wilayah · Klik titik mitra untuk buka biodata lengkap</span></div>
    </div>
    <div class="charts-grid-s4">
      <div class="charts-left-stack">
        <div class="panel">
          <div class="panel-head"><div><h3>1. Komposisi Hasil Giling (100% Stacked Bar)</h3><p>Proporsi Beras HGL, Bekatul, Menir &amp; Susut/Sekam per wilayah</p></div></div>
          <div class="panel-body">\${svgStacked100(DATA.groups)}</div>
        </div>
        <div class="panel">
          <div class="panel-head"><div><h3>2. Tren Rendemen HGL &amp; Total Produk (Line Chart)</h3><p>Klik titik wilayah untuk loncat ke slide detailnya</p></div></div>
          <div class="panel-body">\${svgLineTrends(DATA.groups)}</div>
        </div>
      </div>
      <div class="panel">
        <div class="panel-head"><div><h3>3. Matriks Sebaran Efisiensi 41 Mitra (XY Scatter Interaktif)</h3><p>Sumbu X: Volume GKP (Ton) · Sumbu Y: Rendemen HGL (%) · Klik titik untuk detail mitra</p></div></div>
        <div class="panel-body" style="display:flex;flex-direction:column;justify-content:space-between">
          \${svgScatter41()}
          <div style="background:#edf4fc;border:1px solid #cddff2;border-radius:8px;padding:9px 12px;font-size:10px;color:#123966;margin-top:8px">
            <b>Highlight:</b> 11 mitra mencapai kategori <b>Optimal (≥52%)</b> dipimpin CV 44 Dewi Sri (52,87% · 13.268 Ton) &amp; UD HR Putra (52,45%). Hanya 2 mitra di bawah 51%: UD Kautsar Lestari (50,50%) &amp; SPP Bojonegoro (50,63%).
          </div>
        </div>
      </div>
    </div>\`;
}

function slideMapAll() {
  const sel = state.mapAllRegion;
  const groups = sel === 'all' ? DATA.groups : [groupByKey.get(sel)].filter(Boolean);
  const q = state.mapAllSearch.toLowerCase();
  const listP = groups.flatMap(g => g.partners.map(p => ({ ...p, color: g.color, softBg: g.softBg })))
    .filter(p => !q || \`\${p.name} \${p.code} \${p.kecamatan || ''} \${p.kabupaten || ''}\`.toLowerCase().includes(q));
  const listInduk = state.mapAllShowInduk
    ? groups.flatMap(g => g.warehousesInduk).filter(w => !q || \`\${w.name} \${w.kecamatan || ''} \${w.region} induk\`.toLowerCase().includes(q))
    : [];
  const listJp = state.mapAllShowJp
    ? groups.flatMap(g => g.warehousesJp).filter(w => !q || \`\${w.name} \${w.kecamatan || ''} \${w.region} jp\`.toLowerCase().includes(q))
    : [];
  const totInduk = groups.reduce((s, g) => s + g.indukCount, 0);
  const totJp = groups.reduce((s, g) => s + g.jpCount, 0);

  return \`
    <div class="slide-head" style="border-left-color:#184e8e">
      <div class="slide-head-left"><span>PETA INTERAKTIF ZOOM IN / ZOOM OUT / DRAG / KLIK PIN</span><h2>Peta Sebaran 41 Mitra · 4 Gudang Induk &amp; 10 Gudang JP</h2></div>
      <div class="slide-head-right">
        <div class="wh-toggles">
          <label class="tg-induk"><input type="checkbox" \${state.mapAllShowInduk ? 'checked' : ''} onchange="state.mapAllShowInduk=this.checked;renderCurrentSlide()"> <i class="lg-induk"></i> Gudang Induk (\${totInduk})</label>
          <label class="tg-jp"><input type="checkbox" \${state.mapAllShowJp ? 'checked' : ''} onchange="state.mapAllShowJp=this.checked;renderCurrentSlide()"> <i class="lg-jp"></i> Gudang JP (\${totJp})</label>
        </div>
      </div>
    </div>
    <div class="panel" style="flex:1">
      <div class="map-workspace">
        <div class="map-sidebar">
          <div class="map-sb-head">
            <input class="map-search" id="map-all-search" placeholder="Cari mitra / gudang induk / JP…" value="\${h(state.mapAllSearch)}" oninput="state.mapAllSearch=this.value;renderCurrentSlide()">
            <div class="map-filter-pills">
              <button class="mini-pill \${sel === 'all' ? 'active' : ''}" onclick="state.mapAllRegion='all';renderCurrentSlide()">Semua (41)</button>
              \${DATA.groups.map(g => \`<button class="mini-pill \${sel === g.key ? 'active' : ''}" style="\${sel === g.key ? 'background:' + g.color + ';border-color:' + g.color : ''}" onclick="state.mapAllRegion='\${g.key}';renderCurrentSlide()">\${h(g.label)} (\${g.count})</button>\`).join('')}
            </div>
            <div style="font-size:9.5px;color:#5c7795">Klik item di bawah untuk langsung <b>zoom-in &amp; fokus</b> di peta</div>
          </div>
          <div class="map-sb-list">
            \${listInduk.length ? \`<div class="wh-group-hdr induk" style="margin:6px 10px 2px"><span>🏛️ Gudang Induk BULOG</span><span>\${listInduk.length}</span></div>\` : ''}
            \${listInduk.map(w => \`<div class="map-sb-item" style="background:#f3f6fc;border-left:3px solid #efa224" onclick="focusMapPin('map-all','\${w.id}')">
              <div class="map-sb-item-top"><span class="map-sb-badge" style="background:#0c2647;color:#ffc960">GI · Induk</span><span style="color:#5c7795">\${h(w.region)}</span>\${w.occupancyPct != null ? \`<b style="margin-left:auto;color:\${w.occupancyPct > 100 ? '#b91c1c' : '#184e8e'}">\${fmtNum(w.occupancyPct, 0)}%</b>\` : ''}</div>
              <b>Gudang \${h(w.name)}\${w.units ? \` (\${w.units}u)\` : ''}</b>
              <small>\${w.capacityKg ? 'Kap. ' + fmtQty(w.capacityKg, 0) + ' · ' : ''}Beras \${fmtQty(w.berasTotal, 0)} \${state.unit}</small>
            </div>\`).join('')}
            \${listJp.length ? \`<div class="wh-group-hdr jp" style="margin:8px 10px 2px"><span>📦 Gudang JP (Jasa Penyimpanan)</span><span>\${listJp.length}</span></div>\` : ''}
            \${listJp.map(w => \`<div class="map-sb-item" style="background:#f3fbfa;border-left:3px solid #0f766e" onclick="focusMapPin('map-all','\${w.id}')">
              <div class="map-sb-item-top"><span class="map-sb-badge" style="background:#0f766e;color:#fff">JP · Gudang JP</span><span style="color:#5c7795">\${h(w.region)}</span>\${w.occupancyPct != null ? \`<b style="margin-left:auto;color:\${w.occupancyPct > 100 ? '#b91c1c' : '#0f766e'}">\${fmtNum(w.occupancyPct, 0)}%</b>\` : ''}</div>
              <b>Gudang \${h(w.name)}\${w.units ? \` (\${w.units}u)\` : ''}</b>
              <small>\${w.capacityKg ? 'Kap. ' + fmtQty(w.capacityKg, 0) + ' · ' : ''}Beras \${fmtQty(w.berasTotal, 0)} \${state.unit}</small>
            </div>\`).join('')}
            \${listP.length ? \`<div class="wh-group-hdr" style="margin:8px 10px 2px;background:#edf4fc;color:#184e8e"><span>🌾 Mitra Makloon</span><span>\${listP.length}</span></div>\` : ''}
            \${listP.map(p => \`<div class="map-sb-item" onclick="focusMapPin('map-all','\${p.id}')">
              <div class="map-sb-item-top"><span class="map-sb-badge" style="background:\${p.softBg};color:\${p.color}">\${h(p.code)} · \${h(p.region === 'Luar Wilayah' ? p.kabupaten : p.region)}</span><b style="margin-left:auto;color:#1b7a44">\${p.rendemenHgl.toFixed(2)}%</b></div>
              <b>\${h(p.name)}</b>
              <small>\${p.kecamatan ? 'Kec. ' + h(p.kecamatan) + ' · ' : ''}GKP \${fmtQty(p.gkpProcured, 0)} \${state.unit}</small>
            </div>\`).join('')}
          </div>
        </div>
        <div class="map-stage" id="map-host-all"></div>
      </div>
    </div>\`;
}

function slideRegionLarge(regionKey) {
  const g = groupByKey.get(regionKey);
  const tab = state.regTab[regionKey] || 'visual';
  const top8 = g.partners.slice(0, 8).map(p => ({
    id: p.id,
    label: \`\${p.code} · \${p.name.replace(/^(CV|UD|PT)\\.?\\s*/i, '').slice(0, 17)}\`,
    fullLabel: \`\${p.code} · \${p.name}\`,
    value: state.unit === 'ton' ? p.gkpProcured / 1000 : p.gkpProcured,
    tipExtra: \`GKP: <b>\${fmtQty(p.gkpProcured, 1)} \${state.unit}</b> · HGL: <b>\${fmtQty(p.hglIn, 1)} \${state.unit}</b><br>Rendemen: <b>\${p.rendemenHgl.toFixed(2)}%</b> · Klik untuk detail\`
  }));

  const pieColors = ['#184e8e', '#1b7a44', '#efa224', '#4d8ecc', '#6b4c9a', '#8aa3be'];
  const breakdownItems = regionKey === 'Bojonegoro'
    ? [...g.kecamatanBreakdown.slice(0, 4).map(([k, v], i) => ({ label: 'Kec. ' + k, value: v, color: pieColors[i] })),
       ...(g.kecamatanBreakdown.length > 4 ? [{ label: 'Kec. Lainnya', value: g.kecamatanBreakdown.slice(4).reduce((s, x) => s + x[1], 0), color: '#8aa3be' }] : [])]
    : Object.entries(g.scaleCounts).filter(([, v]) => v > 0).map(([k, v], i) => ({ label: 'Skala ' + k, value: v, color: pieColors[i] }));

  return \`
    <div class="slide-head" style="border-left-color:\${g.color}">
      <div class="slide-head-left">
        <span style="color:\${g.color}">DETAIL WILAYAH · \${h(g.subtitle.toUpperCase())}</span>
        <h2>Wilayah \${h(g.label)} — \${g.count} Mitra · \${g.indukCount} Gudang Induk &amp; \${g.jpCount} Gudang JP</h2>
      </div>
      <div class="slide-head-right">
        <div class="sub-tabs">
          <button class="\${tab === 'visual' ? 'active' : ''}" onclick="state.regTab['\${regionKey}']='visual';renderCurrentSlide()">🗺️ Peta &amp; Grafik</button>
          <button class="\${tab === 'table' ? 'active' : ''}" onclick="state.regTab['\${regionKey}']='table';renderCurrentSlide()">📋 Tabel Lengkap (\${g.count} Mitra)</button>
        </div>
      </div>
    </div>
    <div class="kpi-row-6">
      <div class="kpi-card" style="border-top-color:\${g.color}"><span>MITRA &amp; GUDANG</span><strong>\${g.count} Mitra</strong><small style="color:\${g.color}">\${g.indukCount} Induk · \${g.jpCount} JP · \${g.kecamatanBreakdown.length} Kec.</small></div>
      <div class="kpi-card" style="border-top-color:\${g.color}"><span>GKP PENGADAAN</span><strong>\${fmtQty(g.gkpProcured, 0)} \${state.unit}</strong><small style="color:\${g.color}">Porsi \${g.shareGkp.toFixed(1)}% cabang</small></div>
      <div class="kpi-card" style="border-top-color:#4d8ecc"><span>GKP SUDAH OLAH</span><strong>\${fmtQty(g.gkpMilled, 0)} \${state.unit}</strong><small style="color:\${g.unmilledGkp > 0 ? '#b45309' : '#1b7a44'}">Realisasi \${fmtPct(g.millingRate, 2)}\${g.unmilledGkp > 0 ? \` · Sisa \${fmtQty(g.unmilledGkp, 1)}\` : ' · Sisa 0'}</small></div>
      <div class="kpi-card" style="border-top-color:#1b7a44"><span>HGL MASUK</span><strong>\${fmtQty(g.hglIn, 0)} \${state.unit}</strong><small style="color:#1b7a44">Rendemen \${fmtPct(g.rendemenHgl, 2)}</small></div>
      <div class="kpi-card" style="border-top-color:#d98a0b"><span>KAPASITAS DRYING</span><strong>\${h(g.dryingCap.label)}</strong><small style="color:#b87306">HS: \${fmtQty(g.byproductIn, 0)} \${state.unit}</small></div>
      <div class="kpi-card" style="border-top-color:#0c2647"><span>KAPASITAS GILING</span><strong>\${fmtNum(g.millingCap.hari, 0)} Ton/Hari</strong><small style="color:#0c2647">\${g.millingCap.jam ? '+' + g.millingCap.jam + ' Ton/Jam · ' : ''}Total Rend. \${fmtPct(g.rendemenTotal, 2)}</small></div>
    </div>
    \${g.unmilledPartners.length ? \`<div class="sisa-strip" style="padding:8px 14px">
      <div class="sisa-strip-title"><b>⏳ Sisa Pengolahan GKP \${h(g.label)}: \${fmtQty(g.unmilledGkp, 1)} \${state.unit}</b> (\${g.unmilledPartners.length} mitra belum 100% olah):</div>
      <div class="sisa-chips">\${g.unmilledPartners.map(p => \`<button type="button" class="sisa-chip" onclick="openPartnerModal('\${p.id}')"><span class="sisa-code">\${h(p.code)}</span><span>\${h(p.name)}</span><strong>\${fmtQty(p.unmilledGkp, 1)} \${state.unit}</strong><small style="color:#92400e">(\${fmtPct(p.millingRate, 1)})</small></button>\`).join('')}</div>
    </div>\` : ''}
    \${tab === 'visual' ? \`
    <div class="reg-visual-grid">
      <div class="panel">
        <div class="panel-head">
          <div><h3>Peta Interaktif \${h(g.label)}</h3><p>Pin GI = Gudang Induk · Pin JP = Gudang JP</p></div>
          <div class="wh-toggles">
            <label class="tg-induk"><input type="checkbox" \${state.regShowInduk[regionKey] !== false ? 'checked' : ''} onchange="state.regShowInduk['\${regionKey}']=this.checked;renderCurrentSlide()"> Induk (\${g.indukCount})</label>
            <label class="tg-jp"><input type="checkbox" \${state.regShowJp[regionKey] !== false ? 'checked' : ''} onchange="state.regShowJp['\${regionKey}']=this.checked;renderCurrentSlide()"> JP (\${g.jpCount})</label>
          </div>
        </div>
        <div class="map-stage" id="map-host-\${regionKey}" style="flex:1"></div>
      </div>
      <div class="reg-right-col">
        <div class="panel">
          <div class="panel-head"><div><h3>Top 8 Mitra Terbesar \${h(g.label)} (\${state.unit})</h3><p>Klik batang mitra untuk membuka biodata lengkap</p></div></div>
          <div class="panel-body">\${svgHorizBar(top8, g.color, state.unit, 'openPartnerModal', 215)}</div>
        </div>
        <div class="reg-bottom-split">
          <div class="panel">
            <div class="panel-head"><div><h3>\${regionKey === 'Bojonegoro' ? 'Sebaran Kecamatan (Pie)' : 'Komposisi Skala (Pie)'}</h3></div></div>
            <div class="panel-body">\${svgPie(breakdownItems)}</div>
          </div>
          <div class="panel">
            <div class="panel-head"><div><h3>Gudang Induk (\${g.indukCount}) &amp; JP (\${g.jpCount})</h3><p>Klik gudang untuk fokus di peta</p></div></div>
            <div class="panel-body">
              <div class="wh-mini-list">
                \${g.warehousesInduk.length ? \`<div class="wh-group-hdr induk"><span>🏛️ Gudang Induk BULOG</span><span>\${g.indukCount}</span></div>\` : ''}
                \${g.warehousesInduk.map(w => \`<div class="wh-mini-item is-induk" onclick="focusMapPin('map-\${regionKey}','\${w.id}')">
                  <div><b><span class="wh-tag induk">INDUK</span>Gudang \${h(w.name)}</b><small>Kec. \${h(w.kecamatan || '—')}</small></div>
                  <b style="color:#0c2647">\${fmtQty(w.hglIn, 0)} \${state.unit}</b>
                </div>\`).join('')}
                \${g.warehousesJp.length ? \`<div class="wh-group-hdr jp"><span>📦 Gudang JP (Jasa Penyimpanan)</span><span>\${g.jpCount}</span></div>\` : ''}
                \${g.warehousesJp.map(w => \`<div class="wh-mini-item is-jp" onclick="focusMapPin('map-\${regionKey}','\${w.id}')">
                  <div><b><span class="wh-tag jp">JP</span>Gudang \${h(w.name)}</b><small>Kec. \${h(w.kecamatan || '—')}</small></div>
                  <b style="color:#0f766e">\${fmtQty(w.hglIn, 0)} \${state.unit}</b>
                </div>\`).join('')}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>\` : \`<div class="panel" style="flex:1"><div class="panel-head"><div><h3>Daftar Detail Seluruh Mitra \${h(g.label)}</h3></div></div>\${renderPartnerTable(g, 'tbl-' + regionKey)}</div>\`}\`;
}

function slideRegionCompact(regionKey) {
  const g = groupByKey.get(regionKey);
  const colSeries = [
    { name: \`GKP Pengadaan (\${state.unit})\`, color: g.color, unit: state.unit, values: g.partners.map(p => state.unit === 'ton' ? p.gkpProcured / 1000 : p.gkpProcured) },
    { name: \`HGL Masuk (\${state.unit})\`, color: '#1b7a44', unit: state.unit, values: g.partners.map(p => state.unit === 'ton' ? p.hglIn / 1000 : p.hglIn) }
  ];
  return \`
    <div class="slide-head" style="border-left-color:\${g.color}">
      <div class="slide-head-left">
        <span style="color:\${g.color}">DETAIL WILAYAH · \${h(g.subtitle.toUpperCase())}</span>
        <h2>\${regionKey === 'Luar Wilayah' ? 'Mitra Luar Wilayah (Ngawi, Gresik, Probolinggo)' : 'Wilayah ' + h(g.label)} — Peta, Grafik &amp; Detail \${g.count} Mitra</h2>
      </div>
    </div>
    <div class="kpi-row-6">
      <div class="kpi-card" style="border-top-color:\${g.color}"><span>JUMLAH MITRA</span><strong>\${g.count} Mitra</strong><small style="color:\${g.color}">\${g.warehouseCount ? \`\${g.indukCount} Gdg Induk · \${g.jpCount} Gdg JP\` : 'Ngawi 2 · Gresik 1 · Prob 1'}</small></div>
      <div class="kpi-card" style="border-top-color:\${g.color}"><span>GKP PENGADAAN</span><strong>\${fmtQty(g.gkpProcured, 0)} \${state.unit}</strong><small style="color:\${g.color}">Porsi \${g.shareGkp.toFixed(1)}% cabang</small></div>
      <div class="kpi-card" style="border-top-color:#4d8ecc"><span>GKP SUDAH OLAH</span><strong>\${fmtQty(g.gkpMilled, 0)} \${state.unit}</strong><small style="color:\${g.unmilledGkp > 0 ? '#b45309' : '#1b7a44'}">Realisasi \${fmtPct(g.millingRate, 2)}\${g.unmilledGkp > 0 ? \` · Sisa \${fmtQty(g.unmilledGkp, 1)}\` : ' · Sisa 0'}</small></div>
      <div class="kpi-card" style="border-top-color:#1b7a44"><span>HGL MASUK</span><strong>\${fmtQty(g.hglIn, 0)} \${state.unit}</strong><small style="color:#1b7a44">Rendemen \${fmtPct(g.rendemenHgl, 2)}</small></div>
      <div class="kpi-card" style="border-top-color:#d98a0b"><span>KAPASITAS DRYING</span><strong>\${h(g.dryingCap.label)}</strong><small style="color:#b87306">HS: \${fmtQty(g.byproductIn, 0)} \${state.unit}</small></div>
      <div class="kpi-card" style="border-top-color:#0c2647"><span>KAPASITAS GILING</span><strong>\${fmtNum(g.millingCap.hari, 0)} Ton/Hari</strong><small style="color:#0c2647">\${g.millingCap.jam ? '+' + g.millingCap.jam + ' Ton/Jam · ' : ''}Total Rend. \${fmtPct(g.rendemenTotal, 2)}</small></div>
    </div>
    \${g.unmilledPartners.length ? \`<div class="sisa-strip" style="padding:8px 14px">
      <div class="sisa-strip-title"><b>⏳ Sisa Pengolahan GKP \${h(g.label)}: \${fmtQty(g.unmilledGkp, 1)} \${state.unit}</b> (\${g.unmilledPartners.length} mitra belum 100% olah):</div>
      <div class="sisa-chips">\${g.unmilledPartners.map(p => \`<button type="button" class="sisa-chip" onclick="openPartnerModal('\${p.id}')"><span class="sisa-code">\${h(p.code)}</span><span>\${h(p.name)}</span><strong>\${fmtQty(p.unmilledGkp, 1)} \${state.unit}</strong><small style="color:#92400e">(\${fmtPct(p.millingRate, 1)})</small></button>\`).join('')}</div>
    </div>\` : ''}
    <div style="display:grid;grid-template-columns:1fr 1.15fr;gap:14px;min-height:275px">
      <div class="panel">
        <div class="panel-head">
          <div><h3>Peta Interaktif \${h(g.label)}</h3><p>Zoom in/out &amp; klik pin untuk biodata / Maps</p></div>
          \${g.warehouseCount ? \`<div class="wh-toggles">
            <label class="tg-induk"><input type="checkbox" \${state.regShowInduk[regionKey] !== false ? 'checked' : ''} onchange="state.regShowInduk['\${regionKey}']=this.checked;renderCurrentSlide()"> Induk (\${g.indukCount})</label>
            <label class="tg-jp"><input type="checkbox" \${state.regShowJp[regionKey] !== false ? 'checked' : ''} onchange="state.regShowJp['\${regionKey}']=this.checked;renderCurrentSlide()"> JP (\${g.jpCount})</label>
          </div>\` : ''}
        </div>
        <div class="map-stage" id="map-host-\${regionKey}" style="flex:1;min-height:220px"></div>
      </div>
      <div class="panel">
        <div class="panel-head"><div><h3>Perbandingan GKP vs HGL — \${g.count} Mitra \${h(g.label)}</h3></div></div>
        <div class="panel-body">
          \${svgClusteredColumn(g.partners.map(p => regionKey === 'Luar Wilayah' ? \`\${p.code} (\${p.kabupaten})\` : p.code), colSeries, 180)}
          \${g.warehouses.length ? \`<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px">
            \${g.warehousesInduk.map(w => \`<div class="wh-mini-item is-induk" onclick="focusMapPin('map-\${regionKey}','\${w.id}')"><div><b><span class="wh-tag induk">INDUK</span>Gudang \${h(w.name)}</b><small>Kec. \${h(w.kecamatan || '—')} · Induk BULOG</small></div><b style="color:#0c2647">\${fmtQty(w.hglIn, 0)} \${state.unit}</b></div>\`).join('')}
            \${g.warehousesJp.map(w => \`<div class="wh-mini-item is-jp" onclick="focusMapPin('map-\${regionKey}','\${w.id}')"><div><b><span class="wh-tag jp">JP</span>Gudang \${h(w.name)}</b><small>Kec. \${h(w.kecamatan || '—')} · Jasa Penyimpanan</small></div><b style="color:#0f766e">\${fmtQty(w.hglIn, 0)} \${state.unit}</b></div>\`).join('')}
          </div>\` : ''}
        </div>
      </div>
    </div>
    <div class="panel"><div class="panel-head"><div><h3>Daftar Detail \${g.count} Mitra \${h(g.label)} &amp; Subtotal</h3></div></div>\${renderPartnerTable(g, 'tbl-' + regionKey)}</div>\`;
}

function slideStokKancab() {
  if (!STOK_DATA) return '<div class="panel"><div class="panel-body">Data stok kancab belum dimuat.</div></div>';
  const S = STOK_DATA.summary;
  const cm = STOK_DATA.capacityMeta || {};
  const tab = state.stokTab || 'summary';
  const whF = state.stokWhFilter || 'all';
  const whQ = (state.stokWhSearch || '').toLowerCase();
  const whSort = state.stokWhSort || { col: 'beras_total', dir: -1 };

  const whRows = STOK_DATA.warehouses
    .filter(w => (whF === 'all' || w.type === whF) && (!whQ || \`\${w.name} \${w.region} \${w.type} \${w.fullName}\`.toLowerCase().includes(whQ)))
    .sort((a, b) => {
      if (whSort.col === 'name' || whSort.col === 'type') return String(a[whSort.col]).localeCompare(String(b[whSort.col]), 'id') * whSort.dir;
      const valOf = x => whSort.col === 'gula_jagung' ? (x.gula + x.jagung) : (x[whSort.col] ?? -1);
      return (valOf(a) - valOf(b)) * whSort.dir;
    });

  const totRow = whRows.reduce((t, w) => ({
    units: t.units + (w.units || 0),
    cap: t.cap + (w.capacityKg || 0),
    beras_total: t.beras_total + w.beras_total,
    beras_in_cap: t.beras_in_cap + (w.capacityKg ? w.beras_total : 0),
    gkp: t.gkp + w.gkp,
    bekatul: t.bekatul + w.bekatul,
    menir: t.menir + w.menir,
    minyak: t.minyak + w.minyak,
    gula_jagung: t.gula_jagung + w.gula + w.jagung,
    kemasan: t.kemasan + w.kemasan
  }), { units: 0, cap: 0, beras_total: 0, beras_in_cap: 0, gkp: 0, bekatul: 0, menir: 0, minyak: 0, gula_jagung: 0, kemasan: 0 });
  const totOcc = totRow.cap ? (totRow.beras_in_cap / totRow.cap * 100) : null;

  const thW = (col, label, num = true) => \`<th class="\${num ? 'num' : ''}" onclick="sortStokWh('\${col}')">\${label} \${whSort.col === col ? (whSort.dir === 1 ? '↑' : '↓') : ''}</th>\`;
  const occBadge = pct => {
    if (pct == null) return '<span style="color:#b0c4d9">—</span>';
    const cls = pct > 100 ? 'high' : pct >= 80 ? 'mid' : 'low';
    return \`<span class="occ-pill \${cls}">\${fmtNum(pct, 1)}%</span>\`;
  };

  const donutWhType = [
    { label: \`Gudang JP (\${STOK_DATA.jpCount} gdg)\`, value: S.berasJp, color: '#0f766e', tipVal: \`Beras di Gudang JP: <b>\${fmtQty(S.berasJp, 1)} \${state.unit}</b> (Kap. \${fmtQty(cm.jpCapKg, 0)} \${state.unit})\` },
    { label: \`Gudang Induk (\${STOK_DATA.indukCount} gdg)\`, value: S.berasInduk, color: '#0c2647', tipVal: \`Beras di Gudang Induk: <b>\${fmtQty(S.berasInduk, 1)} \${state.unit}</b> (Kap. \${fmtQty(cm.indukCapKg, 0)} \${state.unit})\` },
    { label: 'Pengolahan & Konsinyasi', value: S.berasOther, color: '#d97706', tipVal: \`Pengolahan & Konsinyasi: <b>\${fmtQty(S.berasOther, 1)} \${state.unit}</b>\` }
  ];

  // SKU tab filter
  const skuCat = state.stokSkuCat || 'all';
  const skuQ = (state.stokSkuSearch || '').toLowerCase();
  const skuRows = STOK_DATA.skus.filter(s => {
    const matchCat = skuCat === 'all'
      || (skuCat === 'hs' ? ['gkp', 'bekatul', 'menir'].includes(s.cat)
        : skuCat === 'other' ? ['minyak', 'gula', 'jagung'].includes(s.cat)
        : s.cat === skuCat);
    const matchQ = !skuQ || \`\${s.code} \${s.name} \${s.catLabel}\`.toLowerCase().includes(skuQ);
    return matchCat && matchQ;
  });

  return \`
    <div class="slide-head" style="border-left-color:#0f766e">
      <div class="slide-head-left">
        <span style="color:#0f766e">MANAJEMEN LOGISTIK · STOK &amp; KAPASITAS GUDANG KANCAB PER \${h(STOK_DATA.asOf.toUpperCase())}</span>
        <h2>Manajemen Logistik — Stok Per Komoditi, Gudang &amp; Kapasitas (1 Halaman)</h2>
      </div>
      <div class="slide-head-right">
        <div class="sub-tabs">
          <button class="\${tab === 'summary' ? 'active' : ''}" onclick="state.stokTab='summary';renderCurrentSlide()">📊 1 Halaman (Komoditi &amp; Gudang)</button>
          <button class="\${tab === 'sku' ? 'active' : ''}" onclick="state.stokTab='sku';renderCurrentSlide()">📋 Rincian \${STOK_DATA.skuCount} SKU</button>
        </div>
        <button class="mini-pill active" onclick="window.print()">🖨️ Cetak / PDF</button>
      </div>
    </div>
    <div class="wh-summary-row">
      <div class="wh-sum-card" onclick="state.stokWhFilter='all';state.stokTab='summary';renderCurrentSlide()">
        <div>
          <span>TOTAL GUDANG KESELURUHAN</span>
          <b>\${cm.totalUnits} Unit Gudang + \${cm.virtualSites} Virtual</b>
          <small>Kap. \${fmtQty(cm.totalCapKg, 0)} \${state.unit} · Terisi \${fmtQty(cm.totalBerasInCapKg, 0)} \${state.unit} (Okup. \${cm.totalOccupancyPct}%)</small>
        </div>
        <div class="wh-sum-num"><strong>\${cm.totalSites}</strong><em>Lokasi</em></div>
      </div>
      <div class="wh-sum-card is-induk" onclick="state.stokWhFilter='induk';state.stokTab='summary';renderCurrentSlide()">
        <div>
          <span>🏛️ GUDANG UTAMA / INDUK BULOG</span>
          <b>\${cm.indukUnits} Unit · Sumengko, Wire, K.Kembang, Sukorejo</b>
          <small>Kap. \${fmtQty(cm.indukCapKg, 0)} \${state.unit} · Terisi \${fmtQty(cm.indukBerasKg, 0)} \${state.unit} (\${cm.indukOccupancyPct}% · Sisa \${fmtQty(cm.indukFreeKg, 0)})</small>
        </div>
        <div class="wh-sum-num"><strong style="color:#ffc960">\${cm.indukSites}</strong><em>Induk</em></div>
      </div>
      <div class="wh-sum-card is-jp" onclick="state.stokWhFilter='jp';state.stokTab='summary';renderCurrentSlide()">
        <div>
          <span>📦 GUDANG JP (JASA PERGUDANGAN)</span>
          <b>\${cm.jpUnits} Unit · PT. BGRLI &amp; PT. JPLB</b>
          <small>Kap. \${fmtQty(cm.jpCapKg, 0)} \${state.unit} · Terisi \${fmtQty(cm.jpBerasKg, 0)} \${state.unit} (Okup. \${cm.jpOccupancyPct}%)</small>
        </div>
        <div class="wh-sum-num"><strong style="color:#5eead4">\${cm.jpSites}</strong><em>Gudang JP</em></div>
      </div>
    </div>
    <div class="kpi-row-6">
      <div class="kpi-card clickable" style="border-top-color:#0c2647" onclick="state.stokWhFilter='all';state.stokTab='summary';renderCurrentSlide()"><span>KAPASITAS GUDANG TOTAL</span><strong>\${fmtQty(cm.totalCapKg, 0)} \${state.unit}</strong><small style="color:#0c2647">\${cm.totalSites} Lokasi (\${cm.totalUnits} Unit) · Okup. \${cm.totalOccupancyPct}%</small></div>
      <div class="kpi-card clickable" style="border-top-color:#184e8e" onclick="openStokCatModal('beras_pso')"><span>BERAS FISIK (PSO + KOM)</span><strong style="color:#184e8e">\${fmtQty(S.berasTotal, 1)} \${state.unit}</strong><small>PSO \${fmtQty(S.berasPso, 0)} · KOM \${fmtQty(S.berasKom, 1)} · Resv \${fmtQty(S.berasResvTotal, 1)}</small></div>
      <div class="kpi-card clickable" style="border-top-color:#d97706;background:#fffcf5" onclick="openStokCatModal('gkp')"><span>GABAH GKP (ERP)</span><strong style="color:#b45309">\${fmtQty(S.gkp, 1)} \${state.unit}</strong><small style="color:#b45309">\${S.gkpLots} lot · 100% CV 44 Dewi Sri →</small></div>
      <div class="kpi-card clickable" style="border-top-color:#b45309" onclick="openStokCatModal('bekatul')"><span>HASIL SAMPING (BEK+MNR)</span><strong>\${fmtQty(S.bekatul + S.menir, 1)} \${state.unit}</strong><small style="color:#b45309">Bekatul \${fmtQty(S.bekatul, 1)} · Menir \${fmtQty(S.menir, 1)}</small></div>
      <div class="kpi-card clickable" style="border-top-color:#0f766e" onclick="openStokCatModal('minyak')"><span>MINYAK / GULA / JAGUNG</span><strong style="color:#0f766e">\${fmtNum(S.minyak, 0)} L</strong><small style="color:#0f766e">Gula \${fmtQty(S.gula, 1)} · Jagung \${fmtQty(S.jagung, 1)} \${state.unit}</small></div>
      <div class="kpi-card clickable" style="border-top-color:#475569" onclick="openStokCatModal('kemasan')"><span>KEMASAN / KARPLAS</span><strong>\${fmtNum(S.kemasan, 0)} Lbr</strong><small style="color:#475569">10 SKU · Resv \${fmtNum(S.kemasanResv, 0)} Lbr</small></div>
    </div>
    \${tab === 'summary' ? \`
    <div class="stok-grid">
      <div class="stok-left-col">
        <div class="panel stok-tbl-compact">
          <div class="panel-head"><div><h3>1. Rekap Per Komoditi (9 Komoditi)</h3><p>Klik baris komoditi untuk lihat rincian SKU &amp; sebaran gudangnya</p></div></div>
          <div class="tbl-wrap" style="max-height:285px">
            <table>
              <thead><tr><th>Komoditi</th><th class="num">SKU</th><th class="num">Stok Fisik</th><th class="num">Resv</th><th class="num">Gdg</th></tr></thead>
              <tbody>\${STOK_DATA.categories.map(c => {
                const cmItem = STOK_CAT_META[c.key] || { color: '#184e8e' };
                return \`<tr onclick="openStokCatModal('\${c.key}')">
                  <td><span style="display:inline-flex;align-items:center;gap:6px"><i class="cat-dot" style="background:\${cmItem.color}"></i><b>\${h(c.label)}</b></span></td>
                  <td class="num">\${c.skuCount}</td>
                  <td class="num"><b>\${fmtStokVal(c.kuantum, c.uom, 1)}</b></td>
                  <td class="num" style="color:\${c.reserved > 0 ? '#b45309' : '#94a3b8'}">\${c.reserved > 0 ? fmtStokVal(c.reserved, c.uom, 1) : '—'}</td>
                  <td class="num">\${c.whCount}</td>
                </tr>\`;
              }).join('')}</tbody>
            </table>
          </div>
        </div>
        <div class="panel">
          <div class="panel-head"><div><h3>Kapasitas vs Terisi: Gudang Induk vs JP</h3><p>Total Kapasitas <b>\${fmtQty(cm.totalCapKg, 0)} \${state.unit}</b> · Sisa Ruang <b>\${fmtQty(cm.totalFreeKg, 0)} \${state.unit}</b></p></div></div>
          <div class="panel-body" style="display:grid;grid-template-columns:180px 1fr;align-items:center;gap:8px;padding-top:2px">
            <div style="max-width:180px">\${svgDoughnut(donutWhType, fmtQty(S.berasTotal, 0), \`Beras (\${state.unit})\`)}</div>
            <div style="display:grid;gap:7px;font-size:10px">
              <div style="background:#f4f7fc;border:1px solid #c5d6ec;border-left:4px solid #efa224;border-radius:7px;padding:7px 9px;cursor:pointer" onclick="state.stokWhFilter='induk';renderCurrentSlide()">
                <div style="display:flex;justify-content:space-between;align-items:center"><span style="font-size:8.8px;font-weight:800;color:#0c2647">🏛️ INDUK (\${cm.indukSites} Gdg · \${cm.indukUnits} Unit)</span>\${occBadge(cm.indukOccupancyPct)}</div>
                <div style="margin-top:2px"><b style="font-size:12.5px;color:#0c2647">\${fmtQty(cm.indukBerasKg, 0)}</b> / \${fmtQty(cm.indukCapKg, 0)} \${state.unit}</div>
                <div class="occ-bar"><div class="occ-bar-fill" style="width:\${Math.min(100, cm.indukOccupancyPct || 0)}%;background:#184e8e"></div></div>
                <small style="color:#1b7a44;font-weight:650">Sisa ruang: \${fmtQty(cm.indukFreeKg, 0)} \${state.unit}</small>
              </div>
              <div style="background:#f3fbfa;border:1px solid #99e2d8;border-left:4px solid #0f766e;border-radius:7px;padding:7px 9px;cursor:pointer" onclick="state.stokWhFilter='jp';renderCurrentSlide()">
                <div style="display:flex;justify-content:space-between;align-items:center"><span style="font-size:8.8px;font-weight:800;color:#0f766e">📦 GUDANG JP (\${cm.jpSites} Gdg · \${cm.jpUnits} Unit)</span>\${occBadge(cm.jpOccupancyPct)}</div>
                <div style="margin-top:2px"><b style="font-size:12.5px;color:#0c2647">\${fmtQty(cm.jpBerasKg, 0)}</b> / \${fmtQty(cm.jpCapKg, 0)} \${state.unit}</div>
                <div class="occ-bar"><div class="occ-bar-fill" style="width:100%;background:#dc2626"></div></div>
                <small style="color:#b91c1c;font-weight:650">Padat / Over-kapasitas di 5 JP</small>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div class="panel stok-tbl-compact">
        <div class="panel-head">
          <div><h3>2. Matriks Kapasitas &amp; Stok Per Gudang (\${whRows.length} Lokasi)</h3><p>Klik baris gudang untuk detail lengkap kapasitas, okupansi &amp; seluruh SKU · Satuan: <b>\${state.unit}</b></p></div>
          <div style="display:flex;gap:5px;align-items:center;flex-wrap:wrap">
            <button class="mini-pill \${whF === 'all' ? 'active' : ''}" onclick="state.stokWhFilter='all';renderCurrentSlide()">Semua (\${STOK_DATA.whCount})</button>
            <button class="mini-pill \${whF === 'induk' ? 'active' : ''}" style="\${whF === 'induk' ? 'background:#0c2647;border-color:#0c2647;color:#ffc960' : ''}" onclick="state.stokWhFilter='induk';renderCurrentSlide()">🏛️ Induk (\${STOK_DATA.indukCount})</button>
            <button class="mini-pill \${whF === 'jp' ? 'active' : ''}" style="\${whF === 'jp' ? 'background:#0f766e;border-color:#0f766e' : ''}" onclick="state.stokWhFilter='jp';renderCurrentSlide()">📦 JP (\${STOK_DATA.jpCount})</button>
            <button class="mini-pill \${whF === 'lainnya' ? 'active' : ''}" onclick="state.stokWhFilter='lainnya';renderCurrentSlide()">🏭 Virtual (\${STOK_DATA.otherCount})</button>
            <input class="map-search" id="stok-wh-search" style="width:130px;padding:4px 8px;font-size:10px" placeholder="Cari gudang…" value="\${h(state.stokWhSearch)}" oninput="state.stokWhSearch=this.value;renderCurrentSlide()">
          </div>
        </div>
        <div class="tbl-wrap" style="flex:1">
          <table>
            <thead><tr>
              \${thW('name', 'Gudang (Unit)', false)}\${thW('capacityKg', \`Kapasitas\`)}\${thW('beras_total', \`Beras (\${state.unit})\`)}\${thW('occupancyPct', 'Okup.')}\${thW('gkp', 'GKP')}\${thW('bekatul', 'Bekatul')}\${thW('menir', 'Menir')}\${thW('minyak', 'Minyak (L)')}\${thW('gula_jagung', 'Gula/Jgg')}\${thW('kemasan', 'Kemasan')}
            </tr></thead>
            <tbody>\${whRows.map(w => \`<tr onclick="openStokWhModal('\${h(w.name)}')">
              <td>\${whTypeTag(w.type)}<b>\${h(w.name)}</b>\${w.units ? \` <small style="color:#64748b">(\${w.units}u)</small>\` : ''}</td>
              <td class="num" style="color:#475569">\${w.capacityKg ? fmtQty(w.capacityKg, 0) : '<span style="color:#b0c4d9">—</span>'}</td>
              <td class="num"><b style="color:\${w.beras_total ? '#0c2647' : '#b0c4d9'}">\${fmtMassCell(w.beras_total, 1)}</b></td>
              <td class="num">\${occBadge(w.occupancyPct)}</td>
              <td class="num">\${w.gkp ? \`<span class="sisa-badge">\${fmtQty(w.gkp, 1)}</span>\` : '<span style="color:#b0c4d9">—</span>'}</td>
              <td class="num">\${fmtMassCell(w.bekatul, 1)}</td>
              <td class="num">\${fmtMassCell(w.menir, 1)}</td>
              <td class="num" style="color:\${w.minyak ? '#0f766e;font-weight:700' : '#b0c4d9'}">\${w.minyak ? fmtNum(w.minyak, 0) : '—'}</td>
              <td class="num">\${(w.gula + w.jagung) ? fmtQty(w.gula + w.jagung, 1) : '<span style="color:#b0c4d9">—</span>'}</td>
              <td class="num" style="color:\${w.kemasan ? '#334155' : '#b0c4d9'}">\${w.kemasan ? fmtNum(w.kemasan, 0) : '—'}</td>
            </tr>\`).join('')}</tbody>
            <tfoot><tr>
              <td>\${whF === 'all' ? 'GRAND TOTAL KANCAB' : (whF === 'induk' ? 'SUBTOTAL INDUK' : whF === 'jp' ? 'SUBTOTAL JP' : 'SUBTOTAL VIRTUAL')} (\${totRow.units ? totRow.units + 'u' : whRows.length})</td>
              <td class="num">\${totRow.cap ? fmtQty(totRow.cap, 0) : '—'}</td>
              <td class="num">\${fmtQty(totRow.beras_total, 1)}</td>
              <td class="num">\${occBadge(totOcc)}</td>
              <td class="num" style="color:#b45309">\${totRow.gkp ? fmtQty(totRow.gkp, 1) : '0'}</td>
              <td class="num">\${fmtQty(totRow.bekatul, 1)}</td>
              <td class="num">\${fmtQty(totRow.menir, 1)}</td>
              <td class="num" style="color:#0f766e">\${fmtNum(totRow.minyak, 0)}</td>
              <td class="num">\${fmtQty(totRow.gula_jagung, 1)}</td>
              <td class="num">\${fmtNum(totRow.kemasan, 0)}</td>
            </tr></tfoot>
          </table>
        </div>
      </div>
    </div>\` : \`
    <div class="panel" style="flex:1">
      <div class="panel-head">
        <div><h3>Daftar Rincian Seluruh SKU Persediaan Kancab (\${skuRows.length} dari \${STOK_DATA.skuCount} SKU)</h3><p>Klik baris SKU mana saja untuk melihat sebaran stoknya per gudang</p></div>
        <div style="display:flex;gap:5px;align-items:center;flex-wrap:wrap">
          <button class="mini-pill \${skuCat === 'all' ? 'active' : ''}" onclick="state.stokSkuCat='all';renderCurrentSlide()">Semua (\${STOK_DATA.skuCount})</button>
          <button class="mini-pill \${skuCat === 'beras_pso' ? 'active' : ''}" onclick="state.stokSkuCat='beras_pso';renderCurrentSlide()">Beras PSO (6)</button>
          <button class="mini-pill \${skuCat === 'beras_kom' ? 'active' : ''}" onclick="state.stokSkuCat='beras_kom';renderCurrentSlide()">Beras KOM (4)</button>
          <button class="mini-pill \${skuCat === 'hs' ? 'active' : ''}" onclick="state.stokSkuCat='hs';renderCurrentSlide()">GKP &amp; HS (3)</button>
          <button class="mini-pill \${skuCat === 'other' ? 'active' : ''}" onclick="state.stokSkuCat='other';renderCurrentSlide()">Minyak/Gula/Jgg (7)</button>
          <button class="mini-pill \${skuCat === 'kemasan' ? 'active' : ''}" onclick="state.stokSkuCat='kemasan';renderCurrentSlide()">Kemasan (10)</button>
          <input class="map-search" id="stok-sku-search" style="width:170px;padding:4px 9px;font-size:10.5px" placeholder="Cari kode / nama SKU…" value="\${h(state.stokSkuSearch)}" oninput="state.stokSkuSearch=this.value;renderCurrentSlide()">
        </div>
      </div>
      <div class="tbl-wrap" style="max-height:460px">
        <table>
          <thead><tr><th>Kode SKU</th><th>Nama Produk</th><th>Komoditi</th><th>Kemasan</th><th class="num">Lot</th><th class="num">Stok Fisik</th><th class="num">Direservasi</th><th class="num">Stok Tersedia</th><th class="num">Gudang</th></tr></thead>
          <tbody>\${skuRows.map(s => {
            const cmItem = STOK_CAT_META[s.cat] || { color: '#184e8e' };
            const net = Math.max(0, s.kuantum - s.reserved);
            return \`<tr onclick="openStokSkuModal('\${h(s.code)}')">
              <td><span class="code-chip" style="background:#edf4fc;color:\${cmItem.color}">\${h(s.code)}</span></td>
              <td><b>\${h(s.name)}</b></td>
              <td><span style="display:inline-flex;align-items:center;gap:5px"><i class="cat-dot" style="background:\${cmItem.color}"></i>\${h(s.catLabel)}</span></td>
              <td>\${h(s.satuan)}</td>
              <td class="num">\${fmtNum(s.lots, 0)}</td>
              <td class="num"><b>\${fmtStokVal(s.kuantum, s.uom, 1)}</b></td>
              <td class="num" style="color:\${s.reserved > 0 ? '#b45309;font-weight:700' : '#94a3b8'}">\${s.reserved > 0 ? fmtStokVal(s.reserved, s.uom, 1) : '—'}</td>
              <td class="num" style="color:#1b7a44"><b>\${fmtStokVal(net, s.uom, 1)}</b></td>
              <td class="num">\${s.byWh.length} gdg</td>
            </tr>\`;
          }).join('')}</tbody>
        </table>
      </div>
    </div>\`}\`;
}

function slideSummary() {
  const g = DATA.grand;
  return \`
    <div class="slide-head" style="border-left-color:#0c2647">
      <div class="slide-head-left"><span>PENUTUP · KONSOLIDASI 41 MITRA MAKLOON KC BOJONEGORO</span><h2>Rekapitulasi Konsolidasi 4 Wilayah &amp; Kesimpulan Eksekutif</h2></div>
      <div class="slide-head-right"><button class="mini-pill active" onclick="window.print()">🖨️ Cetak / PDF</button></div>
    </div>
    <div class="panel">
      <div class="panel-head"><div><h3>Tabel Konsolidasi 4 Wilayah</h3><p>Klik baris wilayah mana saja untuk langsung kembali ke detail &amp; petanya</p></div></div>
      <div class="tbl-wrap">
        <table>
          <thead><tr><th>Wilayah</th><th class="num">Mitra</th><th class="num">Gdg Induk</th><th class="num">Gdg JP</th><th class="num">GKP Pengadaan (\${state.unit})</th><th class="num">GKP Olah (\${state.unit})</th><th class="num">% Olah</th><th class="num">Sisa GKP (\${state.unit})</th><th class="num">HGL Masuk (\${state.unit})</th><th class="num">Rend. HGL</th><th>Total Kapasitas (Drying / Giling)</th></tr></thead>
          <tbody>\${DATA.groups.map(r => \`<tr onclick="goSlide('\${r.key}')">
            <td><b style="color:\${r.color}">● \${h(r.label)}</b></td>
            <td class="num"><b>\${r.count}</b></td>
            <td class="num"><b style="color:#0c2647">\${r.indukCount || '—'}</b></td>
            <td class="num"><b style="color:#0f766e">\${r.jpCount || '—'}</b></td>
            <td class="num"><b>\${fmtQty(r.gkpProcured, 0)}</b> <small style="color:#5c7795">(\${r.shareGkp.toFixed(1)}%)</small></td>
            <td class="num">\${fmtQty(r.gkpMilled, 0)}</td>
            <td class="num">\${fmtPct(r.millingRate, 2)}</td>
            <td class="num">\${r.unmilledGkp > 0 ? \`<span class="sisa-badge">\${fmtQty(r.unmilledGkp, 1)} (\${r.unmilledPartners.length}m)</span>\` : '<span class="sisa-zero">0</span>'}</td>
            <td class="num"><b>\${fmtQty(r.hglIn, 0)}</b></td>
            <td class="num"><b style="color:\${r.color}">\${fmtPct(r.rendemenHgl, 2)}</b></td>
            <td>\${h(r.dryingCap.label)}  |  \${h(r.millingCap.label)}</td>
          </tr>\`).join('')}</tbody>
          <tfoot><tr>
            <td>TOTAL CABANG BOJONEGORO</td>
            <td class="num">\${g.partners}</td>
            <td class="num">\${g.warehousesInduk}</td>
            <td class="num">\${g.warehousesJp}</td>
            <td class="num">\${fmtQty(g.gkpProcured, 0)} (100%)</td>
            <td class="num">\${fmtQty(g.gkpMilled, 0)}</td>
            <td class="num">\${fmtPct(g.millingRate, 2)}</td>
            <td class="num" style="color:#b45309">\${fmtQty(g.unmilledGkp, 1)}</td>
            <td class="num">\${fmtQty(g.hglIn, 0)}</td>
            <td class="num">\${fmtPct(g.rendemenHgl, 2)}</td>
            <td>\${h(g.dryingCap.label)}  |  \${h(g.millingCap.label)}</td>
          </tr></tfoot>
        </table>
      </div>
    </div>
    <div class="reg-cards-4">
      <div class="reg-card" style="border-top-color:#1b7a44" onclick="goSlide('Lamongan')"><h3 style="margin:0;color:#1b7a44;font-size:14px">1. Pusat Volume di Lamongan</h3><p style="margin:0;font-size:11.5px;line-height:1.6">14 mitra Lamongan mengolah <b>53,0%</b> total GKP cabang (\${fmtQty(groupByKey.get('Lamongan').gkpProcured, 0)} \${state.unit}) dengan realisasi 100% (sisa 0), didukung <b>2 Gudang Induk</b> (Karang Kembang, Sukorejo) &amp; <b>5 Gudang JP</b>.</p></div>
      <div class="reg-card" style="border-top-color:#184e8e" onclick="goSlide('Bojonegoro')"><h3 style="margin:0;color:#184e8e;font-size:14px">2. Basis Kapasitas &amp; Sisa Olah</h3><p style="margin:0;font-size:11.5px;line-height:1.6">20 mitra Bojonegoro menopang drying terbesar (<b>1.480 Ton/Hari</b>), didukung <b>1 Gudang Induk</b> (Sumengko) &amp; <b>4 Gudang JP</b>. Sisa olah cabang <b>\${fmtQty(g.unmilledGkp, 1)} \${state.unit}</b> (0,76%) seluruhnya di <b>CV 44 Dewi Sri</b>.</p></div>
      <div class="reg-card" style="border-top-color:#d98a0b" onclick="goSlide('Tuban')"><h3 style="margin:0;color:#d98a0b;font-size:14px">3. Efisiensi Tertinggi di Tuban</h3><p style="margin:0;font-size:11.5px;line-height:1.6">3 mitra Tuban mencatat rendemen HGL tertinggi (<b>52,07%</b>) dan total rendemen produk 58,19%, didukung <b>1 Gudang Induk</b> (Wire) &amp; <b>1 Gudang JP</b> (Gedongombo).</p></div>
      <div class="reg-card" style="border-top-color:#6b4c9a" onclick="goSlide('Luar Wilayah')"><h3 style="margin:0;color:#6b4c9a;font-size:14px">4. Penguatan Mitra Luar Wilayah</h3><p style="margin:0;font-size:11.5px;line-height:1.6">4 mitra di Ngawi, Gresik &amp; Probolinggo menyumbang 9,3% volume dengan realisasi 100%. Disarankan melengkapi data kapasitas mesin CV JBU (Probolinggo).</p></div>
    </div>\`;
}

function slideMapHub() {
  const mv = state.mapView || 'all';
  const navBar = \`<div class="map-region-bar">
    <span style="font-size:10px;font-weight:800;letter-spacing:.8px;color:#5c7795;margin-right:4px">PILIH TAMPILAN WILAYAH:</span>
    <button class="map-region-btn \${mv === 'all' ? 'active' : ''}" onclick="state.mapView='all';renderCurrentSlide()">🗺️ Semua Wilayah (41 Mitra)</button>
    \${DATA.groups.map(g => \`<button class="map-region-btn \${mv === g.key ? 'active' : ''}" style="\${mv === g.key ? 'background:' + g.color + ';border-color:' + g.color : ''}" onclick="state.mapView='\${g.key}';renderCurrentSlide()"><i class="rdot" style="background:\${mv === g.key ? '#fff' : g.color}"></i>\${h(g.label)} (\${g.count})</button>\`).join('')}
  </div>\`;
  let body = '';
  if (mv === 'all') body = slideMapAll();
  else if (mv === 'Bojonegoro' || mv === 'Lamongan') body = slideRegionLarge(mv);
  else body = slideRegionCompact(mv);
  return navBar + body;
}

/* ---------------- Render & Navigation Engine ---------------- */
function mountActiveMaps() {
  const slideId = SLIDES[state.slideIdx].id;
  if (slideId === 'map-all') {
    const mv = state.mapView || 'all';
    if (mv === 'all') {
      const el = document.getElementById('map-host-all');
      if (el) {
        const grps = state.mapAllRegion === 'all' ? DATA.groups : [groupByKey.get(state.mapAllRegion)].filter(Boolean);
        const q = state.mapAllSearch.toLowerCase();
        const pts = pointsForGroups(grps, state.mapAllShowInduk, state.mapAllShowJp).filter(p => !q || \`\${p.name} \${p.code} \${p.region} \${p.kecamatan || ''} \${p.kabupaten || ''} \${p.whTypeLabel || ''}\`.toLowerCase().includes(q));
        activeMaps.set('map-all', new InteractiveMap(el, pts, 'map-all'));
      }
    } else if (groupByKey.has(mv)) {
      const el = document.getElementById('map-host-' + mv);
      if (el) {
        const g = groupByKey.get(mv);
        const pts = pointsForGroups([g], state.regShowInduk[mv] !== false, state.regShowJp[mv] !== false);
        activeMaps.set('map-' + mv, new InteractiveMap(el, pts, 'map-' + mv));
      }
    }
  }
}

window.focusMapPin = (mapId, entityId) => {
  const m = activeMaps.get(mapId);
  if (m) m.focusId(entityId);
};

function renderNav() {
  const nav = document.getElementById('top-nav');
  nav.innerHTML = SLIDES.map((s, i) => \`<button class="nav-pill \${i === state.slideIdx ? 'active' : ''}" onclick="goIndex(\${i})"><i class="dot" style="background:\${s.dot}"></i>\${h(s.label)}</button>\`).join('');
  nav.querySelector('.nav-pill.active')?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
  document.getElementById('slide-counter').textContent = \`\${state.slideIdx + 1} / \${SLIDES.length}\`;
  document.getElementById('progress-fill').style.width = ((state.slideIdx + 1) / SLIDES.length * 100) + '%';
  document.getElementById('btn-prev').disabled = state.slideIdx === 0;
  document.getElementById('btn-next').disabled = state.slideIdx === SLIDES.length - 1;
}

function renderCurrentSlide() {
  const activeEl = document.activeElement;
  const focusId = activeEl?.id || null;
  const caret = typeof activeEl?.selectionStart === 'number' ? activeEl.selectionStart : null;

  disposeAllMaps();
  hideTip();
  renderNav();

  const s = SLIDES[state.slideIdx];
  const stage = document.getElementById('deck-stage');
  let inner = '';
  if (s.id === 'cover') inner = slideCover();
  else if (s.id === 'stok-kancab') inner = slideStokKancab();
  else if (s.id === 'overview') inner = slideOverview();
  else if (s.id === 'map-all') inner = slideMapHub();
  else if (s.id === 'compare') inner = slideCompare();
  else if (s.id === 'rendemen') inner = slideRendemen();
  else inner = slideSummary();

  stage.innerHTML = \`<section class="slide active \${s.id === 'cover' ? 'cover-slide' : ''}">\${inner}</section>\`;
  stage.scrollTop = 0;
  mountActiveMaps();

  if (focusId) {
    const rep = document.getElementById(focusId);
    if (rep) { rep.focus(); if (caret !== null) rep.setSelectionRange(caret, caret); }
  }
}

window.goIndex = i => {
  const next = Math.max(0, Math.min(SLIDES.length - 1, i));
  if (next !== state.slideIdx) { state.slideIdx = next; renderCurrentSlide(); }
};
window.goSlide = id => {
  if (groupByKey.has(id)) {
    state.mapView = id;
    const mapIdx = SLIDES.findIndex(s => s.id === 'map-all');
    if (mapIdx >= 0) { state.slideIdx = mapIdx; renderCurrentSlide(); }
    return;
  }
  if (id === 'map-all') state.mapView = 'all';
  const idx = SLIDES.findIndex(s => s.id === id);
  if (idx >= 0) { state.slideIdx = idx; renderCurrentSlide(); }
};

// Mouse wheel horizontal scroll + arrow buttons for Top Navigation Menu
const topNavEl = document.getElementById('top-nav');
topNavEl.addEventListener('wheel', e => {
  if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
    e.preventDefault();
    topNavEl.scrollLeft += e.deltaY;
  }
}, { passive: false });
document.getElementById('nav-left')?.addEventListener('click', () => { topNavEl.scrollLeft -= 220; });
document.getElementById('nav-right')?.addEventListener('click', () => { topNavEl.scrollLeft += 220; });

// Hover Tooltip Delegation
document.addEventListener('mousemove', e => {
  const t = e.target.closest('[data-tip]');
  if (t) showTip(e, t.dataset.tip);
  else hideTip();
});

// Controls & Keyboard
document.getElementById('btn-prev').addEventListener('click', () => goIndex(state.slideIdx - 1));
document.getElementById('btn-next').addEventListener('click', () => goIndex(state.slideIdx + 1));
document.getElementById('btn-fs').addEventListener('click', () => {
  if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
  else document.exitFullscreen?.();
});
document.querySelectorAll('.unit-pill button').forEach(btn => {
  btn.addEventListener('click', () => {
    state.unit = btn.dataset.unit;
    document.querySelectorAll('.unit-pill button').forEach(b => b.classList.toggle('active', b.dataset.unit === state.unit));
    renderCurrentSlide();
  });
});
document.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  if (e.key === 'ArrowRight' || e.key === 'PageDown') goIndex(state.slideIdx + 1);
  else if (e.key === 'ArrowLeft' || e.key === 'PageUp') goIndex(state.slideIdx - 1);
  else if (e.key === 'Escape') closePartnerModal();
  else if (e.key === 'f' || e.key === 'F') {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
    else document.exitFullscreen?.();
  }
});

renderCurrentSlide();
</script>
</body>
</html>`;

fs.writeFileSync(outPath, html, 'utf8');
console.log(`BERHASIL membuat Paparan Interaktif HTML: ${outPath} (${Buffer.byteLength(html, 'utf8').toLocaleString('id-ID')} bytes)`);
