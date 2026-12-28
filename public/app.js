import { h, icon, number, date, timeAgo, badge, empty, metricState, sourceRef, applyTheme, toggleTheme, themeToggleButton } from './lib.js';
import { disposeMaps, mountMaps, focusLocation } from './map.js';
import { profileSummary, profilePanel, mapOverview, warehouseOverview, warehouseDetails, inventoryTable, inventoryNotice, inventorySourceHtml } from './views-v2.js';
import { wilayahInfographic } from './views-wilayah.js';
import { reprosesPage } from './views-reproses.js';
import { loginView, portalHomeView } from './portal.js';
import { devUnlockView, devAuditView } from './views-dev.js';
let payload = null, fetchError = '', selectedTab = 'profile', pendingSync = false, sheetCheck = '', isChecking = false, toastTimer;
let reprosesData = null, reprosesSyncing = false, reprosesError = '', reprosesIsCloud = false;
const reproState = { tab: 'overview', search: '', sdi: 'all', mitra: 'all', gudang: 'all', tipe: 'all', status: 'all', page: 1 };
let authState = { checked: false, authenticated: false, isDeveloper: false, devPinError: '', devPinBusy: false, user: null, showHint: false, loginUser: localStorage.getItem('bulog-last-user') || '', loginError: '', loginBusy: false };
let portalData = null, portalSummary = {}, portalIsCloud = false, portalLoading = false, portalError = '', portalSearch = '', portalDivision = 'all', portalStatus = 'all', portalShowPlanned = localStorage.getItem('portal-show-planned') !== '0';
let devAuditData = null, devAuditLoading = false, devAuditError = '';
const state = { unit: localStorage.getItem('gkp-unit') || 'kg', search: '', status: 'all', regionFilter: 'all', scaleFilter: 'all', efficiencyFilter: 'all', progressFilter: 'all', sort: 'name', direction: 1, page: 1, pageSize: Number(localStorage.getItem('gkp-page-size')) || 10, showCapacity: localStorage.getItem('gkp-show-capacity') !== '0', chartMetric: 'rendemen_hgl', chartLimit: 8, issueFilter: 'all', issuePage: 1, devGkpTab: 'quality', devProcFilter: 'all', mapGroup: 'all', mapSearch: '', warehouseSearch: '', warehouseFilter: 'all', inventorySearch: '', inventoryCommodity: 'all', inventoryIncludeEmpty: false, wilayahSelected: 'all', wilayahShowWarehouses: true, wilayahSearch: '', presentationMode: false };
const app = document.getElementById('app');
const route = () => location.hash.replace(/^#\/?/, '') || 'home';
const d = () => { const x = payload?.dataset; return x ? { profiles: [], locations: [], warehouses: [], inventory: [], inventoryChecks: [], inventoryTotals: {}, locationCoverage: { total: 0, ready: 0, monitoringReady: 0, warehouseReady: 0, missing: 0 }, ...x } : null; };
const runtime = () => payload?.runtime || {};
const qty = (v, max = 2) => number(v, state.unit, max);
const action = (name, label, ico, cls = 'btn', extra = '') => `<button class="${cls}" data-action="${name}" ${extra}>${ico ? icon(ico) : ''}${h(label)}</button>`;
const link = (url, label, ico, cls = 'btn') => `<a class="${cls}" href="${url}">${ico ? icon(ico) : ''}${h(label)}</a>`;
const sourceButton = (metric, id = '') => `<button class="icon-btn source-button" data-action="source" data-metric="${h(metric)}" data-id="${h(id)}" aria-label="Lihat sumber ${h(d()?.metrics[metric]?.label || metric)}" title="Lihat asal angka">${icon('info')}</button>`;
function unitSwitcher() { return `<div class="unit-switch" aria-label="Satuan tampilan"><button data-action="unit" data-unit="kg" class="${state.unit === 'kg' ? 'active' : ''}" aria-pressed="${state.unit === 'kg'}">kg</button><button data-action="unit" data-unit="ton" class="${state.unit === 'ton' ? 'active' : ''}" aria-pressed="${state.unit === 'ton'}">ton</button></div>`; }
function navItem(page, label, ico, count = '') { const current = route().split('/')[0]; return `<a href="#/${page}" class="nav-item ${current === page ? 'active' : ''}" ${current === page ? 'aria-current="page"' : ''}>${icon(ico)}<span>${label}</span>${count ? `<small>${count}</small>` : ''}</a>`; }
function layout(content, title) {
  const data = d(), r = runtime();
  const initials = (authState.user?.name || authState.user?.username || 'BM').split(/\s+/).slice(0, 2).map(s => s[0]?.toUpperCase() || '').join('') || 'BM';
  return `<div class="layout"><aside class="sidebar"><a class="brand" href="#/home" aria-label="Menu Utama BULOG"><div class="brand-box"><img src="/bulog-logo-outlined.png" alt="BULOG · mengantarkan kebaikan" class="bulog-logo-img"></div></a><div class="workspace"><span class="workspace-mark">B</span><div><b>Dashboard Pengolahan GKP</b><small>Divisi Operasi · 2026</small></div><span class="workspace-dot"></span></div><div class="nav-caption">PORTAL &amp; MONITORING</div><nav>${navItem('home', 'Menu Utama (Portal)', 'back')}${navItem('dashboard', 'Dashboard', 'grid')}${navItem('wilayah', 'Infografis Wilayah', 'chart', '4')}${navItem('mitra', 'Daftar mitra', 'users', '41')}${navItem('gudang', 'Gudang & persediaan', 'warehouse')}${navItem('peta', 'Peta lokasi', 'map')}</nav><div class="sidebar-bottom"><span class="status-light"></span><div><strong>Lingkungan lokal</strong><small>Data tersimpan di laptop</small></div><span class="version">v2.1</span></div></aside><button class="drawer-overlay" data-action="menu" aria-label="Tutup navigasi"></button><div class="main-shell"><header class="topbar"><div class="breadcrumb">${action('menu', 'Menu', 'menu', 'icon-btn mobile-menu')}<a href="#/home" class="btn small ghost">Portal</a>${icon('chevron')}<b>${h(title)}</b></div><div class="topbar-right">${themeToggleButton('theme-toggle-btn dash-theme-btn')}${action('print', 'Cetak / PDF', 'printer', 'btn small print-top-btn')}<span class="local-badge">${icon('terminal')} ${payload?.connection?.isCloud ? 'CLOUD' : 'LOCAL'}</span><span class="year-badge">2026</span><span class="avatar" title="${h(authState.user?.name || 'Pengguna')}">${h(initials)}</span>${action('logout', 'Keluar', 'x', 'btn small ghost')}</div></header><main id="main-content"><div class="print-header-report"><div class="print-header-left"><img src="/bulog-logo-cropped.png" alt="Logo BULOG" class="print-bulog-logo"><div><h2>PERUM BULOG · KANTOR CABANG BOJONEGORO</h2><h3>MONITORING REALISASI GILING &amp; EFISIENSI RENDEMEN GKP 2026</h3><p>Periode Data: 2026 · Cakupan: 41 Mitra Pengolahan Makloon · Dicetak: ${date(new Date().toISOString(), true)}</p></div></div><div class="print-header-right"><span>Sumber Data: WETTY &amp; MAKLOON</span><span>Mode: ${data?.mode === 'excel' ? 'Snapshot Excel' : 'Google Sheets Live'}</span></div></div>${fetchError ? `<div class="notice error">${icon('alert')}<div><strong>Koneksi lokal terputus</strong><p>${h(fetchError)} Data yang sudah tampil dipertahankan.</p></div>${action('refresh', 'Coba lagi', 'refresh', 'btn small')}</div>` : ''}${r.stale || data && data.mode !== r.requestedMode ? `<div class="notice error">${icon('alert')}<div><strong>Menampilkan snapshot sebelumnya</strong><p>${h(r.latest?.message || 'Mode sumber berubah tetapi belum berhasil disinkronkan.')} Data ini belum dianggap mutakhir.</p></div></div>` : ''}${content}<div class="print-signature-section"><div><p>Disiapkan oleh:</p><b>Staf Monitoring &amp; Rekonsiliasi GKP</b><div class="sig-line"></div><small>Tanggal: ___________________</small></div><div><p>Mengetahui / Menyetujui:</p><b>Pimpinan / Koordinator Pengadaan</b><div class="sig-line"></div><small>Tanggal: ___________________</small></div></div></main><footer class="footer"><span>GKP Monitor · 41 mitra · Read-only</span><span>Angka mengikuti sumber resmi. Dilengkapi analisis rendemen dan realisasi olah.</span></footer></div></div>`;
}
function header(eyebrow, title, subtitle, buttons = '') { return `<section class="page-heading"><div><div class="eyebrow">${h(eyebrow)}</div><h1>${h(title)}</h1><p>${h(subtitle)}</p></div><div class="heading-actions">${buttons}</div></section>`; }
function syncButton() { return `<button class="btn primary" data-action="sync" ${runtime().busy || pendingSync ? 'disabled' : ''}>${icon('refresh', runtime().busy || pendingSync ? 'spinning' : '')}${runtime().busy || pendingSync ? 'Sinkronisasi…' : 'Sinkronkan'}</button>`; }
function syncStrip() { const data = d(), r = runtime(); return `<div class="sync-strip"><div><span class="status-dot ${r.stale ? 'amber' : ''}"></span><b>${data.mode === 'excel' ? 'Snapshot Excel' : 'Google Sheets · read-only'}</b><span class="separator">/</span><span>${data.partners.length} mitra terbaca</span></div><div>${icon('clock')}<span>Sinkronisasi ${h(timeAgo(r.lastSuccessfulSync))}</span><span class="sync-full" title="Waktu membaca sumber, bukan waktu edit bisnis">${h(date(r.lastSuccessfulSync, true))}</span></div></div>`; }
const mainKpis = [['gkp_procured', 'wheat', 'green'], ['gkp_milled', 'settings', 'blue'], ['milling_rate', 'clock', 'blue'], ['hgl_in', 'box', 'green'], ['rendemen_hgl', 'chart', 'green'], ['byproduct_in', 'leaf', 'ochre']];
function kpi(key, ico = 'box', tone = 'green', partner = null) {
  const def = d().metrics[key], m = partner ? partner.metrics[key] : d().totals[key], available = m?.value !== null && m?.value !== undefined;
  const isRate = ['milling_rate', 'rendemen_hgl', 'rendemen_total'].includes(key);
  const displayVal = available ? (isRate ? Number(m.value).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : qty(m.value)) : '—';
  const displayUnit = available ? (isRate ? '%' : state.unit) : '';
  const an = partner ? partner.analytics : d().analytics;
  let sub = def?.subtitle || 'Nilai sumber';
  if (key === 'milling_rate' && an) {
    sub = an.unmilledGkp > 0 ? `Sisa: ${qty(an.unmilledGkp)} ${state.unit}` : 'Selesai 100% diolah';
  } else if (key === 'rendemen_hgl' && an) {
    const count = partner ? null : (m?.validCount || d().partners.length);
    sub = count ? `Rata-rata ${count} mitra · Rendemen beras HGL` : 'Rendemen beras HGL';
  } else if (!partner && m?.validCount < 41) {
    sub += ` · parsial ${m.validCount}/41`;
  }
  const footerAction = !partner && key === 'milling_rate' && an?.unmilledGkp > 0
    ? `<button type="button" class="kpi-drill-btn" data-action="filter-pending-milling" title="Tampilkan mitra dengan sisa gabah belum olah">Lihat mitra →</button>`
    : '';
  return `<article class="kpi ${!available ? 'unavailable' : ''}"><div class="kpi-top"><span class="metric-icon ${tone}">${icon(ico)}</span>${sourceButton(key, partner?.id)}</div><div class="kpi-label">${h(def?.label || key)}</div><div class="kpi-value" title="${available ? (isRate ? m.value + '%' : h(m.value) + ' kg') : 'Belum ada nilai yang dapat ditampilkan'}">${displayVal}${displayUnit ? `<span>${displayUnit}</span>` : ''}</div><div class="kpi-footer">${available ? `<span class="mini-dot ${tone}"></span><span>${h(sub)}</span>${footerAction}` : `${icon('info')}<span>${m?.state === 'error' ? 'Error sumber' : m?.state === 'missing' ? 'Sel kosong' : 'Sumber belum terkonfirmasi'}</span>`}</div></article>`;
}
function capacitySummaryPanel() {
  const an = d().analytics?.capacitySummary || {
    drying: { label: '3.170 Ton/Hari' },
    milling: { label: '1.495 Ton/Hari + 13 Ton/Jam' },
    husker: { label: '1.089 Ton/Hari + 65 Ton/Jam' },
    whitener: { label: '737 Ton/Hari + 63,5 Ton/Jam' },
    polisher: { label: '879 Ton/Hari + 67,5 Ton/Jam' }
  };

  return `<section class="panel capacity-summary-panel">
    <div class="panel-heading">
      <div>
        <h2>Kapasitas Mesin & Fasilitas Pengolahan 41 Mitra</h2>
        <p>${state.showCapacity ? 'Total agregat kapasitas pengeringan (Drying), penggilingan, dan rincian mesin pengolahan' : `Ringkas: Drying ${h(an.drying.label)} · Giling ${h(an.milling.label)}`}</p>
      </div>
      <div class="panel-heading-badges">
        ${badge('41 Mitra Makloon', 'blue')}
        <button type="button" class="btn small ghost" data-action="toggle-capacity" aria-expanded="${state.showCapacity ? 'true' : 'false'}">${state.showCapacity ? 'Sembunyikan' : 'Tampilkan'}</button>
      </div>
    </div>
    ${state.showCapacity ? `<div class="capacity-stat-cards">
      <div class="cap-card cap-main-dry">
        <div class="cap-card-icon">${icon('drying')}</div>
        <div class="cap-card-content">
          <span>TOTAL KAPASITAS DRYING</span>
          <strong>${h(an.drying.label)}</strong>
          <small>Pengeringan gabah basah (GKP)</small>
        </div>
      </div>
      <div class="cap-card cap-main-mill">
        <div class="cap-card-icon">${icon('settings')}</div>
        <div class="cap-card-content">
          <span>TOTAL KAPASITAS GILING</span>
          <strong>${h(an.milling.label)}</strong>
          <small>Kapasitas giling gabah ke beras</small>
        </div>
      </div>
    </div>
    <div class="machine-breakdown-row">
      <div class="machine-mini-card">
        <div class="machine-badge-title"><span class="mini-dot green"></span> <b>Husker (Pecah Kulit)</b></div>
        <strong>${h(an.husker.label)}</strong>
        <small>40 unit aktif</small>
      </div>
      <div class="machine-mini-card">
        <div class="machine-badge-title"><span class="mini-dot blue"></span> <b>Whitener (Penyosoh)</b></div>
        <strong>${h(an.whitener.label)}</strong>
        <small>34 unit aktif</small>
      </div>
      <div class="machine-mini-card">
        <div class="machine-badge-title"><span class="mini-dot ochre"></span> <b>Polisher (Pengkilap)</b></div>
        <strong>${h(an.polisher.label)}</strong>
        <small>40 unit aktif</small>
      </div>
    </div>` : ''}
  </section>`;
}

function rendemenGlobalPanel() {
  const an = d().analytics || {};
  const hglPct = an.rendemenHgl || 0, branPct = an.rendemenBran || 0, ricePct = an.rendemenRice || 0, byPct = an.rendemenByproduct || 0, totalProdPct = an.rendemenTotal || 0;
  const millRate = an.millingRate || 0, unmilled = an.unmilledGkp || 0, lossPct = Math.max(0, 100 - totalProdPct);

  return `<section class="panel rendemen-panel"><div class="panel-heading"><div><h2>Rendemen & Realisasi Pengolahan GKP 2026</h2><p>Realisasi giling gabah dan proporsi fisik produk masuk gudang</p></div><div class="panel-heading-badges">${badge('Rendemen HGL: ' + hglPct.toFixed(2) + '%', 'green')}${badge('Realisasi: ' + millRate.toFixed(2) + '%', 'blue')}</div></div><div class="rendemen-flow-grid"><div class="rendemen-card"><div class="rendemen-card-header"><div><b>Realisasi Pengolahan GKP</b><small class="block muted">Perbandingan GKP sudah olah terhadap GKP pengadaan</small></div><strong class="rendemen-big-rate">${millRate.toFixed(2)}%</strong></div><div class="progress-track-large" title="Realisasi olah: ${millRate.toFixed(2)}%"><span style="width:${Math.min(100, millRate)}%" class="progress-fill-blue"></span></div><div class="rendemen-stat-row"><span>GKP Olah: <b>${qty(d().totals.gkp_milled?.value)} ${state.unit}</b></span><span>Sisa: <b>${qty(unmilled)} ${state.unit}</b></span><span>Total PO: <b>${qty(d().totals.gkp_procured?.value)} ${state.unit}</b></span></div></div><div class="rendemen-card"><div class="rendemen-card-header"><div><b>Distribusi Rendemen Hasil Giling</b><small class="block muted">Proporsi fisik produk per kg GKP olah</small></div><strong class="rendemen-big-rate">${totalProdPct.toFixed(2)}% <small>total</small></strong></div><div class="multi-progress-bar" title="HGL: ${hglPct.toFixed(2)}%, Bekatul: ${branPct.toFixed(2)}%, Menir: ${ricePct.toFixed(2)}%, Susut/Sekam: ${lossPct.toFixed(2)}%"><span class="seg-hgl" style="width:${hglPct}%"></span><span class="seg-bran" style="width:${branPct}%"></span><span class="seg-rice" style="width:${ricePct}%"></span><span class="seg-chaff" style="width:${lossPct}%"></span></div><div class="rendemen-legend"><span class="rendemen-legend-item"><i class="rendemen-dot seg-hgl"></i> Beras HGL: <b>${hglPct.toFixed(2)}%</b></span><span class="rendemen-legend-item"><i class="rendemen-dot seg-bran"></i> Bekatul: <b>${branPct.toFixed(2)}%</b></span><span class="rendemen-legend-item"><i class="rendemen-dot seg-rice"></i> Menir: <b>${ricePct.toFixed(2)}%</b></span><span class="rendemen-legend-item"><i class="rendemen-dot seg-chaff"></i> Susut/Sekam: <b>${lossPct.toFixed(2)}%</b></span></div></div></div></section>`;
}
function chart() {
  const key = state.chartMetric || 'rendemen_hgl', limit = Number(state.chartLimit), isRate = ['rendemen_hgl', 'milling_rate', 'rendemen_total'].includes(key);
  const partners = [...d().partners].filter(p => p.metrics[key]?.value !== null).sort((a, b) => Number(b.metrics[key].value) - Number(a.metrics[key].value));
  const top = limit ? partners.slice(0, limit) : partners;
  const max = isRate ? Math.max(65, ...top.map(p => Number(p.metrics[key].value))) : Math.max(1, ...top.map(p => Number(p.metrics[key].value)));
  const chartKeys = ['rendemen_hgl', 'milling_rate', 'rendemen_total', 'hgl_in', 'gkp_procured', 'gkp_milled', 'byproduct_in', 'bran_in', 'rice_in'];
  return `<section class="panel chart-panel"><div class="panel-heading"><div><h2>Perbandingan antar mitra</h2><p>${isRate ? 'Peringkat efisiensi rendemen & persentase capaian (%)' : 'Urutan kuantum terbesar · satuan ' + state.unit}</p></div><div class="compact-controls"><select id="chart-metric" aria-label="Metrik grafik">${chartKeys.map(k => `<option value="${k}" ${k === key ? 'selected' : ''}>${h(d().metrics[k]?.label || k)}</option>`).join('')}</select><select id="chart-limit" aria-label="Jumlah mitra dalam grafik"><option value="8" ${limit === 8 ? 'selected' : ''}>8 teratas</option><option value="0" ${!limit ? 'selected' : ''}>Semua 41</option></select></div></div>${top.length ? `<div class="bar-chart ${!limit ? 'all' : ''}" aria-label="Grafik perbandingan ${h(d().metrics[key]?.label || key)}">${top.map((p, i) => {
    const raw = Number(p.metrics[key].value);
    const formatted = isRate ? raw.toFixed(2) + '%' : qty(p.metrics[key].value);
    const barWidth = isRate ? (raw / max * 100).toFixed(2) : Math.max(0.3, raw / max * 100).toFixed(3);
    return `<a class="bar-row" href="#/mitra/${p.id}" title="${h(p.name)}: ${formatted}"><div class="bar-label"><span class="rank">${i + 1}</span><span><b>${h(p.code)}</b><small>${h(p.name.replace(/^(CV|PT|UD)\.?\s*/i, ''))}</small></span></div><div class="bar-track"><div class="bar-fill ${i === 0 ? 'lead' : ''} ${isRate ? 'fill-rate' : ''}" style="width:${barWidth}%"></div></div><span class="bar-number">${formatted}</span></a>`;
  }).join('')}</div><div class="chart-footer"><span>${top.length} dari ${d().partners.length} mitra ditampilkan</span><span>${icon('info')} Klik mitra untuk melihat detail</span></div>` : empty('Angka belum tersedia', 'Grafik akan tampil setelah data sumber dibaca.', 'chart')}</section>`;
}
function sourceHealth() {
  const good = d().checks.filter(c => c.match).length, core = d().coverage;
  return `<aside class="panel health-panel"><div class="panel-heading"><div><h2>Kondisi sumber</h2><p>Bedakan waktu baca dan waktu data</p></div>${icon('database')}</div><div class="health-score"><span class="health-circle">${icon('check')}</span><div><strong>${good}/${d().checks.length} total cocok</strong><small>Uji penjumlahan terhadap sel sumber</small></div></div><div class="source-time-list">${d().sourceDates.map((s, i) => `<div class="source-time"><span class="source-time-icon ${i ? 'ochre' : 'green'}">${icon(i ? 'leaf' : 'wheat')}</span><div><b>${i ? 'Hasil samping' : 'GKP & HGL fisik'}</b><strong>${h(date(s.date))}</strong><small>${h((s.label.match(/(?:PUKUL|Jam)\s*([0-9.:]+)/i) || [])[1] || 'Waktu tidak tercatat')} WIB · tanggal pada sumber</small></div></div>`).join('')}</div><div class="coverage-box"><div><b>Kelengkapan sumber KPI</b><span>${core.coreMetricsWithData}/${core.coreMetricsTotal}</span></div><div class="progress-track"><span style="width:${core.coreMetricsWithData / core.coreMetricsTotal * 100}%"></span></div><p>Angka terbaca, bukan pengesahan definisi bisnis.</p></div>${authState.isDeveloper ? `<a class="panel-bottom-link" href="#/dev-audit">Lihat konsol audit ${icon('arrow')}</a>` : ''}</aside>`;
}
function table(full = false) {
  const filtered = d().partners.filter(p => {
    const q = (p.name + ' ' + p.code + ' ' + (p.region || '') + ' ' + (p.city || '') + ' ' + (p.profile?.address || '')).toLowerCase();
    if (!q.includes(state.search.toLowerCase())) return false;
    if (state.status !== 'all' && p.dataStatus !== state.status) return false;
    if (state.regionFilter !== 'all' && p.region !== state.regionFilter) return false;
    if (state.scaleFilter !== 'all' && p.profile?.millingCategory !== state.scaleFilter && p.profile?.dryingCategory !== state.scaleFilter) return false;
    if (state.efficiencyFilter !== 'all' && p.analytics?.efficiencyLevel !== state.efficiencyFilter) return false;
    if (state.progressFilter === 'done' && (p.analytics?.millingRate || 0) < 100) return false;
    if (state.progressFilter === 'pending' && (p.analytics?.millingRate || 0) >= 100) return false;
    return true;
  });
  filtered.sort((a, b) => {
    if (state.sort === 'name') return a.name.localeCompare(b.name, 'id') * state.direction;
    const av = a.metrics[state.sort]?.value, bv = b.metrics[state.sort]?.value;
    if (av === null && bv === null) return 0; if (av === null) return 1; if (bv === null) return -1; return (Number(av) - Number(bv)) * state.direction;
  });
  const pageSize = state.pageSize >= 999 ? Math.max(1, filtered.length) : state.pageSize;
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize)); state.page = Math.min(state.page, pages); const rows = filtered.slice((state.page - 1) * pageSize, state.page * pageSize);
  const columns = [['name', 'Mitra'], ['gkp_procured', 'GKP pengadaan'], ['gkp_milled', 'GKP olah'], ['milling_rate', '% Olah'], ['hgl_in', 'HGL masuk'], ['rendemen_hgl', 'Rendemen HGL'], ['byproduct_in', 'Hasil samping'], ['rendemen_total', 'Total rendemen']];
  const isFilterActive = state.search || state.regionFilter !== 'all' || state.scaleFilter !== 'all' || state.efficiencyFilter !== 'all' || state.progressFilter !== 'all' || state.status !== 'all';
  const allPartners = d().partners;
  const optimalCount = allPartners.filter(p => p.analytics?.efficiencyLevel === 'optimal').length;
  const lowCount = allPartners.filter(p => p.analytics?.efficiencyLevel === 'rendah').length;
  const pendingCount = allPartners.filter(p => (p.analytics?.millingRate || 0) < 100).length;

  return `<section id="gkp-mitra-table" class="panel table-panel">
  <div class="panel-heading table-title">
    <div>
      <h2>Rekap ${d().partners.length} mitra <span class="count-pill">${d().partners.length}</span></h2>
      <p>Data pengadaan, olah, rendemen aktual, dan wilayah · ${state.unit} · klik nama untuk rincian</p>
    </div>
    <div class="table-actions">
      ${action('print', 'Cetak Rekap', 'printer', 'btn small')}
      ${link('/api/export.csv', 'Ekspor 41 mitra', 'download', 'btn small')}
    </div>
  </div>
  <div class="table-toolbar multi-toolbar">
    <div class="toolbar-search-row">
      <label class="search-field">
        ${icon('search')}
        <input id="mitra-search" type="search" placeholder="Cari nama, kode, atau alamat mitra…" value="${h(state.search)}" autocomplete="off" aria-label="Cari mitra">
      </label>
      <div class="results-tag"><b>${filtered.length}</b> dari ${d().partners.length} mitra</div>
      ${isFilterActive ? `<button class="btn ghost small reset-filters-btn" data-action="reset-filters">${icon('x')} Reset Filter</button>` : ''}
    </div>
    <div class="gkp-quick-chips" role="group" aria-label="Filter cepat mitra">
      <button type="button" class="gkp-chip ${!isFilterActive ? 'active' : ''}" data-action="quick-mitra-chip" data-chip="all">Semua (${allPartners.length})</button>
      <button type="button" class="gkp-chip tone-green ${state.efficiencyFilter === 'optimal' ? 'active' : ''}" data-action="quick-mitra-chip" data-chip="optimal">Optimal ≥52% (${optimalCount})</button>
      <button type="button" class="gkp-chip tone-amber ${state.efficiencyFilter === 'rendah' ? 'active' : ''}" data-action="quick-mitra-chip" data-chip="rendah">Perlu Tinjau &lt;51% (${lowCount})</button>
      <button type="button" class="gkp-chip tone-blue ${state.progressFilter === 'pending' ? 'active' : ''}" data-action="quick-mitra-chip" data-chip="pending">Ada Sisa Olah (${pendingCount})</button>
    </div>
    <div class="toolbar-filters-row">
      <div class="filter-group">
        <label for="mitra-region">${icon('pin')} Wilayah:</label>
        <select id="mitra-region" aria-label="Filter wilayah">
          <option value="all" ${state.regionFilter === 'all' ? 'selected' : ''}>Semua Wilayah</option>
          <option value="Bojonegoro" ${state.regionFilter === 'Bojonegoro' ? 'selected' : ''}>Bojonegoro (20)</option>
          <option value="Lamongan" ${state.regionFilter === 'Lamongan' ? 'selected' : ''}>Lamongan (14)</option>
          <option value="Tuban" ${state.regionFilter === 'Tuban' ? 'selected' : ''}>Tuban (3)</option>
          <option value="Luar Wilayah" ${state.regionFilter === 'Luar Wilayah' ? 'selected' : ''}>Luar Wilayah (4)</option>
        </select>
      </div>
      <div class="filter-group">
        <label for="mitra-scale">${icon('settings')} Skala:</label>
        <select id="mitra-scale" aria-label="Filter skala kapasitas">
          <option value="all" ${state.scaleFilter === 'all' ? 'selected' : ''}>Semua Skala</option>
          <option value="Besar" ${state.scaleFilter === 'Besar' ? 'selected' : ''}>Besar</option>
          <option value="Menengah" ${state.scaleFilter === 'Menengah' ? 'selected' : ''}>Menengah</option>
          <option value="Kecil" ${state.scaleFilter === 'Kecil' ? 'selected' : ''}>Kecil</option>
        </select>
      </div>
      <div class="filter-group">
        <label for="mitra-efficiency">${icon('chart')} Rendemen:</label>
        <select id="mitra-efficiency" aria-label="Filter efisiensi rendemen">
          <option value="all" ${state.efficiencyFilter === 'all' ? 'selected' : ''}>Semua Efisiensi</option>
          <option value="optimal" ${state.efficiencyFilter === 'optimal' ? 'selected' : ''}>Optimal (≥52%)</option>
          <option value="standar" ${state.efficiencyFilter === 'standar' ? 'selected' : ''}>Standar (51–52%)</option>
          <option value="rendah" ${state.efficiencyFilter === 'rendah' ? 'selected' : ''}>Perlu Tinjau (&lt;51%)</option>
        </select>
      </div>
      <div class="filter-group">
        <label for="mitra-progress">${icon('clock')} Progres:</label>
        <select id="mitra-progress" aria-label="Filter progres giling">
          <option value="all" ${state.progressFilter === 'all' ? 'selected' : ''}>Semua Progres</option>
          <option value="done" ${state.progressFilter === 'done' ? 'selected' : ''}>100% Selesai</option>
          <option value="pending" ${state.progressFilter === 'pending' ? 'selected' : ''}>Ada Sisa Belum Olah</option>
        </select>
      </div>
      <div class="filter-group">
        <label for="mitra-status">${icon('shield')} Status:</label>
        <select id="mitra-status" aria-label="Filter status validasi">
          <option value="all" ${state.status === 'all' ? 'selected' : ''}>Semua Validasi</option>
          <option value="available" ${state.status === 'available' ? 'selected' : ''}>Angka tersedia</option>
          <option value="review" ${state.status === 'review' ? 'selected' : ''}>Perlu tinjau</option>
        </select>
      </div>
    </div>
  </div>
  <div class="table-scroll">
    <table>
      <thead>
        <tr>
          ${columns.map(([key, label]) => `<th class="${key === 'name' ? '' : 'numeric'} ${state.sort === key ? 'is-sorted' : ''}" scope="col"><button data-action="sort" data-key="${key}">${label}${state.sort === key ? `<span class="sort-arrow">${state.direction === 1 ? '↑' : '↓'}</span>` : icon('chevrons')}</button></th>`).join('')}
          <th scope="col">Status</th>
          <th scope="col"><span class="sr-only">Detail</span></th>
        </tr>
      </thead>
      <tbody>
        ${rows.map(p => {
    const an = p.analytics || {};
    const effTone = an.efficiencyLevel === 'optimal' ? 'green' : an.efficiencyLevel === 'rendah' ? 'amber' : 'blue';
    return `<tr>
            <td>
              <a class="partner-cell" href="#/mitra/${p.id}">
                <span class="partner-code">${h(p.code)}</span>
                <span>
                  <b>${h(p.name)}</b>
                  <small class="partner-sub-meta">
                    <span class="region-badge">${h(p.region === 'Luar Wilayah' && p.kabupaten ? 'Luar · ' + p.kabupaten : (p.region || 'Lainnya'))}</span>
                    ${p.profile?.millingCategory ? ` · Skala ${h(p.profile.millingCategory)}` : ''}
                  </small>
                </span>
              </a>
            </td>
            ${columns.slice(1).map(([key]) => {
      const m = p.metrics[key];
      const isRate = ['milling_rate', 'rendemen_hgl', 'rendemen_total'].includes(key);
      if (m?.value === null || m?.value === undefined) return `<td class="numeric missing-cell">—</td>`;
      const val = isRate ? Number(m.value).toFixed(2) + '%' : qty(m.value);
      if (key === 'rendemen_hgl') {
        return `<td class="numeric rate-cell"><b>${val}</b><span class="eff-dot ${effTone}" title="${an.efficiencyLabel || ''}"></span></td>`;
      }
      if (key === 'milling_rate') {
        return `<td class="numeric rate-cell"><span>${val}</span>${an.unmilledGkp > 0 ? `<small class="sisa-note text-amber block">Sisa ${qty(an.unmilledGkp)}</small>` : ''}</td>`;
      }
      return `<td class="numeric ${isRate ? 'rate-cell' : ''}" title="${h(key + ': ' + m.value)}">${val}</td>`;
    }).join('')}
            <td><span class="eff-tag ${effTone}">${an.efficiencyLevel === 'optimal' ? 'Optimal' : an.efficiencyLevel === 'rendah' ? '&lt;51%' : 'Standar'}</span></td>
            <td><a href="#/mitra/${p.id}" class="icon-btn" aria-label="Detail ${h(p.name)}">${icon('chevron')}</a></td>
          </tr>`;
  }).join('') || `<tr><td colspan="${columns.length + 2}">${empty('Mitra tidak ditemukan', 'Coba ubah kata pencarian atau sesuaikan filter multi-dimensi.', 'search')}</td></tr>`}
      </tbody>
    </table>
  </div>
  <div class="table-bottom">
    <div class="table-bottom-left">
      <span>${filtered.length ? `Menampilkan ${(state.page - 1) * pageSize + 1}–${Math.min(state.page * pageSize, filtered.length)} dari ${filtered.length} mitra` : '0 mitra'}</span>
      <label class="table-size-wrap">Tampilkan:
        <select id="mitra-page-size" aria-label="Jumlah baris per halaman">
          <option value="10" ${state.pageSize === 10 ? 'selected' : ''}>10</option>
          <option value="25" ${state.pageSize === 25 ? 'selected' : ''}>25</option>
          <option value="999" ${state.pageSize >= 999 ? 'selected' : ''}>Semua</option>
        </select>
      </label>
    </div>
    <div class="pagination">
      ${action('prev', 'Sebelumnya', '', 'btn small', state.page <= 1 ? 'disabled' : '')}
      <span>${state.page} / ${pages}</span>
      ${action('next', 'Berikutnya', '', 'btn small', state.page >= pages ? 'disabled' : '')}
    </div>
  </div>
</section>`;
}
function overview() { return header('OPERASIONAL', 'Monitoring pengolahan GKP', 'Satu tampilan untuk pengadaan, pengolahan, rendemen, dan realisasi 41 mitra.', `${unitSwitcher()}${syncButton()}`) + syncStrip() + `<div class="kpi-grid">${mainKpis.map(k => kpi(...k)).join('')}</div>` + capacitySummaryPanel() + rendemenGlobalPanel() + `<div class="analysis-grid">${chart()}${sourceHealth()}</div>` + table(); }
function partnerList() { return header('REKAP TERPERINCI', 'Seluruh mitra, satu tempat', 'Cari mitra, bandingkan kuantum, efisiensi rendemen, dan telusuri sumber setiap angka.', `${unitSwitcher()}${syncButton()}`) + syncStrip() + table(true); }
function settlements(p) {
  const an = p.analytics || {};
  return `<div class="settlement-grid"><section class="panel"><div class="panel-heading"><div><h2>Realisasi Pengolahan GKP</h2><p>Progres giling gabah kering panen</p></div>${badge(an.millingRate >= 100 ? 'Selesai 100%' : 'Sedang proses', an.millingRate >= 100 ? 'green' : 'blue')}</div><div class="settlement-values"><div><span>GKP Pengadaan${sourceButton('gkp_procured', p.id)}</span><strong>${qty(p.metrics.gkp_procured?.value)}<small>${state.unit}</small></strong><small>Kuantum PO diterima</small></div><div><span>GKP Sudah Olah${sourceButton('gkp_milled', p.id)}</span><strong>${qty(p.metrics.gkp_milled?.value)}<small>${state.unit}</small></strong><small>Tercatat giling ERP</small></div><div><span>Realisasi Olah</span><strong>${an.millingRate?.toFixed(2)}%</strong><small>Sisa: ${qty(an.unmilledGkp)} ${state.unit}</small></div></div></section><section class="panel"><div class="panel-heading"><div><h2>Realisasi Setoran HGL & Rendemen</h2><p>Beras pecah kulit / giling fisik masuk gudang</p></div>${badge('Rendemen: ' + (an.rendemenHgl?.toFixed(2) || '0') + '%', 'green')}</div><div class="settlement-values"><div><span>HGL Masuk Fisik${sourceButton('hgl_in', p.id)}</span><strong>${qty(p.metrics.hgl_in?.value)}<small>${state.unit}</small></strong><small>Masuk gudang Bulog</small></div><div><span>Rendemen HGL</span><strong>${an.rendemenHgl?.toFixed(2)}%</strong><small>vs GKP sudah olah</small></div><div><span>Rasio thd PO</span><strong>${(Number(p.metrics.gkp_procured?.value) > 0 ? (Number(p.metrics.hgl_in?.value || 0) / Number(p.metrics.gkp_procured.value) * 100).toFixed(2) : '0')}%</strong><small>vs Total pengadaan</small></div></div></section></div><section class="panel"><div class="panel-heading"><div><h2>Rincian Hasil Samping & Total Rendemen Produk</h2><p>Realisasi fisik bekatul, menir, dan total konversi produk giling</p></div>${badge('Total Rendemen: ' + (an.rendemenTotal?.toFixed(2) || '0') + '%', 'green')}</div><div class="table-scroll"><table><thead><tr><th>Komoditas</th><th class="numeric">Masuk fisik (${state.unit})</th><th class="numeric">Rendemen (% thd GKP olah)</th><th>Keterangan</th></tr></thead><tbody><tr><td><b>Beras HGL (Utama)</b></td><td class="numeric"><b>${qty(p.metrics.hgl_in?.value)}</b></td><td class="numeric"><b>${an.rendemenHgl?.toFixed(2)}%</b></td><td>Beras pecah kulit masuk gudang</td></tr><tr><td><b>Bekatul (Dedak)</b></td><td class="numeric">${qty(p.metrics.bran_in?.value)}</td><td class="numeric">${an.rendemenBran?.toFixed(2)}%</td><td>Blok IN rekap hasil samping</td></tr><tr><td><b>Menir (Pecah Kecil)</b></td><td class="numeric">${qty(p.metrics.rice_in?.value)}</td><td class="numeric">${an.rendemenRice?.toFixed(2)}%</td><td>Blok IN rekap hasil samping</td></tr><tr style="background:#f4f8ee"><td><b>TOTAL HASIL SAMPING</b></td><td class="numeric"><b>${qty(p.metrics.byproduct_in?.value)}</b></td><td class="numeric"><b>${an.rendemenByproduct?.toFixed(2)}%</b></td><td>Bekatul + Menir</td></tr><tr style="background:#eaf2e2"><td><b>TOTAL RENDEMEN PRODUK</b></td><td class="numeric"><b>${qty(Number(p.metrics.hgl_in?.value || 0) + Number(p.metrics.byproduct_in?.value || 0))}</b></td><td class="numeric"><b>${an.rendemenTotal?.toFixed(2)}%</b></td><td>HGL + Bekatul + Menir (Susut/Sekam: ${(Math.max(0, 100 - (an.rendemenTotal || 0))).toFixed(2)}%)</td></tr></tbody></table></div></section>`;
}
function warehouse(p) { return `<section class="panel"><div class="panel-heading"><div><h2>Pemasukan per gudang</h2><p>Rincian yang membentuk total sumber, bukan kuantum tambahan.</p></div>${badge(`${p.warehouses.length} gudang`)}</div><div class="table-scroll"><table><thead><tr><th>Gudang</th><th class="numeric">HGL (${state.unit})</th><th class="numeric">Bekatul (${state.unit})</th><th class="numeric">Menir (${state.unit})</th></tr></thead><tbody>${[...p.warehouses].sort((a, b) => a.name.localeCompare(b.name)).map(w => `<tr><td><a class="text-link" href="#/gudang/${h(w.warehouseId || '')}"><b>${h(w.name)}</b>${icon('chevron')}</a></td>${['hgl_in', 'bran_in', 'rice_in'].map(key => { const m = w.metrics[key]; return `<td class="numeric" title="${m ? h(m.sources.map(sourceRef).join(' · ')) : 'Tidak ada kolom gudang ini pada sumber'}">${qty(m?.value)}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div><div class="panel-note">${icon('info')} Sel kosong tetap “—”, bukan otomatis nol. Label gudang sumber tetap tercatat di metadata.</div></section>`; }
function provenance(p) { const keys = ['gkp_procured', 'gkp_milled', 'hgl_in', 'bran_in', 'rice_in', 'byproduct_in']; return `<section class="panel"><div class="panel-heading"><div><h2>Asal angka</h2><p>Nilai dapat ditelusuri sampai workbook, tab, dan sel.</p></div>${icon('link')}</div><div class="table-scroll"><table><thead><tr><th>Metrik</th><th class="numeric">Nilai (${state.unit})</th><th>Sumber</th><th>Status pembacaan</th></tr></thead><tbody>${keys.map(key => { const m = p.metrics[key]; return `<tr><td><b>${h(d().metrics[key]?.label || key)}</b></td><td class="numeric">${qty(m.value)}</td><td class="source-ref">${m.sources.map(s => h(sourceRef(s))).join('<br>') || 'Belum dipetakan'}</td><td>${badge(metricState(m), m.state === 'valid' ? 'green' : m.state === 'error' ? 'red' : 'amber')}</td></tr>`; }).join('')}</tbody></table></div></section>`; }
function comparisons(p) { return `<section class="panel"><div class="panel-heading"><div><h2>Pemeriksaan antar sumber</h2><p>Angka pembanding tidak ditambahkan ke KPI dan tidak mengganti sumber utama.</p></div></div>${p.comparisons.length ? `<div class="table-scroll"><table><thead><tr><th>Sumber pembanding</th><th class="numeric">Dashboard (${state.unit})</th><th class="numeric">Pembanding (${state.unit})</th><th class="numeric">Selisih (${state.unit})</th><th>Catatan</th></tr></thead><tbody>${p.comparisons.map(c => `<tr><td><b>${h(c.label)}</b><small class="block source-ref">${h(c.sources.map(sourceRef).join(' · '))}</small></td><td class="numeric">${qty(c.primary)}</td><td class="numeric">${qty(c.value)}</td><td class="numeric">${qty(c.delta)}</td><td>${badge(c.basis === 'different' ? 'Beda basis' : c.delta === '0' ? 'Cocok' : 'Perlu tinjau', c.basis === 'different' ? 'muted' : c.delta === '0' ? 'green' : 'amber')}</td></tr>`).join('')}</tbody></table></div>` : empty('Identitas detail perlu ditinjau', 'Nama antarsumber belum disahkan sebagai mitra yang sama. Data tidak digabung otomatis.', 'shield')}<div class="panel-note">${icon('info')} Selisih fisik–ERP atau produksi–pemasukan bukan otomatis kekurangan setoran.</div></section>`; }
function detailPage(id) {
  const p = d().partners.find(p => p.id === id); if (!p) return empty('Mitra tidak ditemukan', 'Kembali ke daftar mitra.');
  return `<a href="#/mitra" class="back-link">${icon('back')} Kembali ke daftar mitra</a>` + header(`DETAIL MITRA / ${p.code}`, p.name, p.city ? `${p.city} · ${p.id} · Data berdasarkan sumber rekap` : `${p.id} · Identitas detail belum sepenuhnya terkonfirmasi`, `${unitSwitcher()}<select id="partner-jump" aria-label="Pilih mitra">${d().partners.map(m => `<option value="${m.id}" ${m.id === id ? 'selected' : ''}>${h(m.code + ' · ' + m.name)}</option>`).join('')}</select>`) + `${profileSummary(p.profile)}<div class="kpi-grid detail-kpis">${mainKpis.map(([k, i, t]) => kpi(k, i, t, p)).join('')}</div><div class="tabs" role="tablist" aria-label="Bagian detail mitra">${[['profile', 'Biodata & lokasi'], ['overview', 'Realisasi & Rendemen'], ['warehouse', 'Per gudang'], ['inventory', 'Inventory'], ['sources', 'Asal angka'], ['comparisons', 'Pembanding']].map(([key, label]) => `<button role="tab" aria-selected="${selectedTab === key}" class="${selectedTab === key ? 'active' : ''}" data-action="detail-tab" data-tab="${key}">${label}</button>`).join('')}</div>${selectedTab === 'profile' ? profilePanel(p.profile, 'partner:' + p.id) : selectedTab === 'inventory' ? inventoryNotice() + inventoryTable(d(), { partnerId: p.id }, state, state.unit) : selectedTab === 'overview' ? settlements(p) : selectedTab === 'warehouse' ? warehouse(p) : selectedTab === 'sources' ? provenance(p) : comparisons(p)}${p.issueCount ? `<div class="notice subtle">${icon('alert')}<div><strong>${p.issueCount} catatan perlu ditinjau untuk mitra ini</strong><p>${h(d().issues.filter(i => i.partnerId === id && ['warning', 'error'].includes(i.severity)).map(i => i.message).join(' '))}</p></div></div>` : ''}`;
}
function quality() {
  const severityNames = { all: 'Semua catatan', blocker: 'Sumber belum ada', warning: 'Perlu tinjau', error: 'Error nilai', info: 'Informasi' };
  const issues = d().issues.filter(i => state.issueFilter === 'all' || i.severity === state.issueFilter), pages = Math.max(1, Math.ceil(issues.length / 12)); state.issuePage = Math.min(state.issuePage, pages);
  const coverage = [['K01', 'gkp_procured'], ['K02', 'gkp_milled'], ['K03', 'hgl_in'], ['K04', 'byproduct_in'], ['K05', 'bran_in'], ['K06', 'rice_in']];
  return header('VALIDASI & KETELUSURAN', 'Kualitas data', 'Data yang terbaca belum selalu berarti definisi bisnisnya sudah disahkan.', syncButton()) + `<div class="quality-stats"><div>${icon('users')}<strong>${d().partners.length}<small>/ 41</small></strong><span>Mitra sumber utama</span></div><div>${icon('check')}<strong>${d().checks.filter(c => c.match).length}<small>/ ${d().checks.length}</small></strong><span>Total cocok dengan sumber</span></div><div>${icon('file')}<strong>${d().unresolved.length}</strong><span>Angka wajib belum dipetakan</span></div><div>${icon('alert')}<strong>${d().issues.filter(i => ['warning', 'error'].includes(i.severity)).length}</strong><span>Catatan perlu ditinjau</span></div></div><section class="panel"><div class="panel-heading"><div><h2>Cakupan metrik utama</h2><p>Status kelengkapan pembacaan data operasional dari spreadsheet sumber.</p></div>${badge(d().unresolved.length ? 'Belum lengkap' : 'Lengkap', 'green')}</div><div class="table-scroll"><table><thead><tr><th>Ketentuan</th><th>Informasi</th><th>Nilai tersedia</th><th>Status sumber</th></tr></thead><tbody>${coverage.map(([ref, key]) => `<tr><td><span class="code-label">${ref}</span></td><td><b>${h(d().metrics[key]?.label || key)}</b><small class="block muted">${h(d().metrics[key]?.subtitle || '')}</small></td><td>${d().totals[key]?.validCount || 0}/41 mitra</td><td>${badge(d().totals[key]?.complete ? 'Terbaca · sesuai sumber' : d().totals[key]?.validCount ? 'Parsial' : 'Sumber belum dipetakan', d().totals[key]?.complete ? 'green' : 'amber')}</td></tr>`).join('')}</tbody></table></div></section><section class="panel"><div class="panel-heading"><div><h2>Rekonsiliasi total</h2><p>Penjumlahan mitra dibandingkan langsung dengan sel TOTAL sumber. Satuan kg.</p></div></div><div class="check-list">${d().checks.map(c => `<div class="check-item"><span class="check-symbol ${c.match ? 'green' : 'amber'}">${icon(c.match ? 'check' : 'alert')}</span><div><b>${h(d().metrics[c.metric]?.label || c.metric)}</b><small>${h(sourceRef(c.source))}</small></div><div class="check-values"><strong>${number(c.actual)} kg</strong><small>Sumber: ${number(c.expected)} kg</small></div>${badge(c.match ? 'Cocok' : 'Perlu tinjau', c.match ? 'green' : 'amber')}</div>`).join('')}</div></section><section class="panel"><div class="panel-heading"><div><h2>Catatan kualitas <span class="count-pill">${d().issues.length}</span></h2><p>Perbedaan dicatat, tidak dibetulkan diam-diam.</p></div><select id="issue-filter" aria-label="Filter catatan kualitas">${Object.entries(severityNames).map(([key, label]) => `<option value="${key}" ${key === state.issueFilter ? 'selected' : ''}>${label}</option>`).join('')}</select></div><div class="issues">${issues.slice((state.issuePage - 1) * 12, state.issuePage * 12).map(i => `<article class="issue-row"><span class="issue-symbol ${i.severity === 'error' ? 'red' : i.severity === 'info' ? 'blue' : 'amber'}">${icon(i.severity === 'info' ? 'info' : 'alert')}</span><div><div class="issue-heading"><b>${h(i.partnerId ? d().partners.find(p => p.id === i.partnerId)?.name || 'Mitra' : 'Sumber data')}</b>${badge(severityNames[i.severity], i.severity === 'error' ? 'red' : i.severity === 'info' ? 'muted' : 'amber')}</div><p>${h(i.message)}</p>${i.sources.length ? `<small class="source-ref">${i.sources.map(s => h(sourceRef(s))).join(' · ')}</small>` : ''}</div>${i.partnerId ? `<a href="#/mitra/${i.partnerId}" class="icon-btn" aria-label="Lihat mitra">${icon('chevron')}</a>` : ''}</article>`).join('') || empty('Tidak ada catatan pada filter ini', 'Pilih filter lain untuk melihat temuan.')}</div><div class="table-bottom"><span>${issues.length} catatan</span><div class="pagination">${action('issue-prev', 'Sebelumnya', '', 'btn small', state.issuePage <= 1 ? 'disabled' : '')}<span>${state.issuePage}/${pages}</span>${action('issue-next', 'Berikutnya', '', 'btn small', state.issuePage >= pages ? 'disabled' : '')}</div></div></section>`;
}
const envExample = `DATA_SOURCE=google_sheets\nPORT=5173\nSYNC_INTERVAL_SECONDS=60\nGOOGLE_APPLICATION_CREDENTIALS=./secrets/google-service-account.json\nGOOGLE_SHEET_WETTY_ID=ID_FILE_WETTY\nGOOGLE_SHEET_MAKLOON_ID=ID_FILE_MAKLOON\nENABLE_DETAIL_CHECKS=true`;
function etlHistory() {
  const runs = runtime().runs || [], labels = { published: 'Diperbarui', unchanged: 'Tidak berubah', failed: 'Gagal', running: 'Berjalan' };
  return `<section class="panel etl-panel"><div class="panel-heading"><div><h2>Riwayat ETL</h2><p>40 proses terakhir · kegagalan tidak menghapus snapshot valid sebelumnya</p></div>${icon('clock')}</div><div class="table-scroll"><table><thead><tr><th>Mulai (WIB)</th><th>Mode / pemicu</th><th>Status</th><th>Durasi</th><th>Hasil</th></tr></thead><tbody>${runs.map(r => `<tr class="etl-run"><td>${h(date(r.started_at, true))}</td><td>${h(r.mode)}<small class="block muted">${h(r.trigger_kind)}</small></td><td>${badge(labels[r.status] || r.status, r.status === 'failed' ? 'red' : r.status === 'running' ? 'amber' : 'green')}</td><td>${r.duration_ms === null ? '—' : h((r.duration_ms / 1000).toFixed(2)) + ' s'}</td><td><span>${h(r.message || 'Sedang membaca sumber…')}</span>${r.partner_count !== null ? `<small class="block muted">${r.partner_count} mitra · ${r.issue_count} catatan validasi</small>` : ''}</td></tr>`).join('') || '<tr><td colspan="5">Belum ada eksekusi ETL.</td></tr>'}</tbody></table></div></section>`;
}
function sourcesPage() {
  const connected = payload.connection;
  return header('INTEGRASI READ-ONLY', 'Sumber & koneksi', 'Mulai dari Excel lokal. Beralih ke Google Sheets tanpa mengubah tampilan.', syncButton()) + syncStrip() + `<div class="source-cards">${d().sources.map(s => `<section class="panel source-card"><span class="source-logo">${icon('file')}</span><div><div class="source-card-top"><h2>${h(s.id.toUpperCase())}</h2>${badge(d().mode === 'excel' ? 'Excel lokal' : 'Google Sheets', 'green')}</div><p>${h(s.name)}</p><div class="source-card-stats"><span><b>${s.sheetCount}</b> tab tersedia</span><span><b>${new Set(s.ranges.map(r => r.sheet)).size}</b> tab dibaca</span></div></div></section>`).join('')}</div><section class="panel"><div class="panel-heading"><div><h2>Peta sumber yang digunakan</h2><p>Rekap utama dan tab pembanding punya peran berbeda. Tidak dijumlahkan dua kali.</p></div></div><div class="table-scroll"><table><thead><tr><th>Peran</th><th>Workbook / tab</th><th>Range utama</th></tr></thead><tbody><tr><td><b>Pengadaan, pengolahan, HGL</b></td><td>WETTY · KERTAS KERJA GKP DONI</td><td class="source-ref">B6:B46 · E6:F46 · L6:V46</td></tr><tr><td><b>Bekatul masuk</b></td><td>WETTY · REKAP HASIL SAMPING</td><td class="source-ref">B5:AM45 · IN, SO, SISA STOK</td></tr><tr><td><b>Menir masuk</b></td><td>WETTY · REKAP HASIL SAMPING</td><td class="source-ref">B50:AM90 · IN, SO, SISA STOK</td></tr><tr><td><b>Pembanding HGL fisik</b></td><td>WETTY · Rekap Pemasukan per Mitra</td><td class="source-ref">B2:D42</td></tr><tr><td><b>Identitas & total 41 mitra</b></td><td>MAKLOON · AI, AJ, AJP, …, 9B</td><td class="source-ref">C2 · C6 · K6 · Q6 · S6 · V6:W6</td></tr><tr><td><b>Biodata, kapasitas & hyperlink lokasi</b></td><td>WETTY · Data Mitra (spasi akhir ditangani)</td><td class="source-ref">A1:Y2000 · hanya baris bernama</td></tr><tr><td><b>Koordinat titik</b></td><td>16 koordinat sumber + 44 hasil resolver pengguna</td><td class="source-ref">config/locations.json · cache identitas + URL</td></tr><tr><td><b>Rendemen & Realisasi Olah</b></td><td>Dihitung otomatis dari realisasi fisik masuk</td><td>${badge('Aktif · HGL & Hasil Samping', 'green')}</td></tr></tbody></table></div><div class="panel-note">${icon('file')} Mapping terperinci berada di <code>config/source-map.json</code> dan <code>config/optional-metrics.json</code>.</div></section><section class="panel setup-panel"><div class="panel-heading"><div><h2>Hubungkan Google Spreadsheet</h2><p>Koneksi dilakukan backend. Jangan menaruh private key di frontend atau GitHub.</p></div>${icon('link')}</div><div class="setup-grid"><div class="setup-steps"><div class="setup-step"><span>1</span><div><h3>Siapkan akses Google</h3><p>Di Google Cloud Console, aktifkan Google Sheets API. Buat service account dan key JSON dengan izin organisasi.</p></div></div><div class="setup-step"><span>2</span><div><h3>Bagikan dua spreadsheet</h3><p>Share file WETTY dan MAKLOON ke email service account sebagai <b>Viewer</b>. Tidak perlu Publish to Web.</p></div></div><div class="setup-step"><span>3</span><div><h3>Simpan kredensial dan ID</h3><p>Simpan JSON sebagai <code>secrets/google-service-account.json</code>. Isi ID kedua file pada <code>.env</code>, bukan nilai <code>gid</code>.</p></div></div><div class="setup-step"><span>4</span><div><h3>Uji koneksi, lalu mulai ulang</h3><p>Jalankan <code>npm run sheets:check</code>. Setelah berhasil, ubah <code>DATA_SOURCE=google_sheets</code>, lalu restart <code>npm run dev</code>.</p></div></div><div class="setup-step"><span>5</span><div><h3>Periksa tanggal dan angka</h3><p>Pastikan status mode Google Sheets tampil. Bandingkan beberapa mitra dan sel total sebelum memakai dashboard.</p></div></div></div><div><div class="code-panel"><div><span>.env</span>${action('copy-env', 'Salin', 'copy', 'btn ghost small')}</div><pre>${h(envExample)}</pre></div><div class="connection-check"><h3>Kesiapan konfigurasi yang dimuat</h3>${[[connected.credentialExists, 'JSON service account tersedia'], [connected.wettyIdConfigured, 'ID spreadsheet WETTY terisi'], [connected.makloonIdConfigured, 'ID spreadsheet MAKLOON terisi']].map(([ok, label]) => `<div>${icon(ok ? 'check' : 'info', ok ? 'text-green' : 'text-amber')}<span>${label}</span>${badge(ok ? 'Ada' : 'Belum', ok ? 'green' : 'muted')}</div>`).join('')}<p>Isi konfigurasi, restart aplikasi, lalu uji. Indikator ini bukan bukti akses Google berhasil.</p>${action('check-sheets', isChecking ? 'Menguji koneksi…' : 'Uji baca Google Sheets', 'link', 'btn', isChecking ? 'disabled' : '')}${sheetCheck ? `<div class="test-feedback" role="status">${h(sheetCheck)}</div>` : ''}</div></div></div></section>${etlHistory()}${connected.isCloud ? `<div class="notice subtle">${icon('shield')}<div><strong>Mode Cloud Aktif (Vercel + Supabase)</strong><p>Data disinkronkan otomatis dari Google Sheets setiap ~10 detik saat dashboard dibuka, melalui Auto-Push Apps Script, serta Cron harian jam 08.00 WIB.</p></div></div>` : `<div class="notice subtle">${icon('shield')}<div><strong>Untuk penggunaan lokal</strong><p>Server terikat ke 127.0.0.1, dan sinkronisasi berhenti saat laptop/proses berhenti. Jangan membuka port ini ke internet.</p></div></div>`}`;
}
function render() {
  disposeMaps();
  const active = document.activeElement, activeId = active?.id, selection = typeof active?.selectionStart === 'number' ? active.selectionStart : null;
  if (!authState.checked) {
    app.innerHTML = `<div class="auth-shell"><div class="auth-card"><div class="welcome-empty"><span class="spinner"></span><h1>Memeriksa sesi…</h1></div></div></div>`;
    return;
  }
  if (!authState.authenticated) {
    document.body.classList.remove('presentation-mode');
    app.innerHTML = loginView({ username: authState.loginUser, error: authState.loginError, busy: authState.loginBusy, showHint: authState.showHint }, h);
    document.title = 'Masuk · Dashboard BULOG Bojonegoro';
    if (activeId) { const el = document.getElementById(activeId); if (el) el.focus({ preventScroll: true }); }
    return;
  }
  const page = route(), kind = page.split('/')[0];
  if (kind === 'home') {
    document.body.classList.remove('presentation-mode');
    app.innerHTML = portalHomeView({ user: authState.user, portal: portalData, summary: portalSummary, isCloud: portalIsCloud, isDeveloper: authState.isDeveloper, loading: portalLoading, error: portalError, search: portalSearch, divisionFilter: portalDivision, statusFilter: portalStatus, showPlanned: portalShowPlanned }, h);
    document.title = 'Menu Utama · Dashboard BULOG Bojonegoro';
    if (activeId) { const el = document.getElementById(activeId); if (el) { el.focus({ preventScroll: true }); if (selection !== null && el.type === 'search') el.setSelectionRange(selection, selection); } }
    return;
  }
  if (kind === 'quality' || kind === 'sources') {
    location.hash = '#/dev-audit';
    return;
  }
  if (kind === 'dev-audit') {
    document.body.classList.remove('presentation-mode');
    if (!authState.isDeveloper) {
      app.innerHTML = devUnlockView({ error: authState.devPinError, busy: authState.devPinBusy, user: authState.user });
      document.title = 'Verifikasi Developer · Dashboard BULOG Bojonegoro';
      if (activeId) document.getElementById(activeId)?.focus({ preventScroll: true });
      return;
    }
    app.innerHTML = devAuditView({ auditData: devAuditData, loading: devAuditLoading, error: devAuditError, state, helpers: { syncButton, action, isChecking, sheetCheck } });
    document.title = 'Konsol Developer · Dashboard BULOG Bojonegoro';
    return;
  }
  if (kind === 'reproses') {
    document.body.classList.remove('presentation-mode');
    const validSub = ['overview', 'sdi', 'mitra', 'mo'];
    const sub = page.split('/')[1];
    reproState.tab = validSub.includes(sub) ? sub : 'overview';
    app.innerHTML = reprosesPage(reprosesData, reproState, state.unit, {
      syncing: reprosesSyncing,
      error: reprosesError,
      user: authState.user,
      isCloud: Boolean(reprosesIsCloud || payload?.connection?.isCloud)
    });
    document.title = 'Reproses Beras 2026 · Dashboard BULOG Bojonegoro';
    if (activeId) { const replacement = document.getElementById(activeId); if (replacement) { replacement.focus({ preventScroll: true }); if (selection !== null && replacement.type === 'search') replacement.setSelectionRange(selection, selection); } }
    return;
  }
  if (!d()) {
    const error = runtime().latest?.status === 'failed' ? runtime().latest.message : fetchError;
    app.innerHTML = layout(`<div class="welcome-empty"><div class="boot-mark">${icon('wheat')}</div><h1>${error ? 'Sumber belum dapat dibaca' : 'Menyiapkan data monitoring'}</h1><p>${h(error || 'ETL membaca Excel dan memeriksa 41 mitra. Halaman akan terisi otomatis.')}</p>${error ? action('sync', 'Coba sinkronisasi', 'refresh', 'btn primary') : '<span class="spinner"></span>'}<small>Periksa terminal serta pengaturan .env bila proses tidak selesai.</small></div>`, 'Dashboard');
  } else {
    let content, title;
    if (kind !== 'wilayah' && state.presentationMode) { state.presentationMode = false; }
    document.body.classList.toggle('presentation-mode', state.presentationMode && kind === 'wilayah');
    if (kind === 'wilayah') {
      title = 'Infografis Wilayah';
      const presBar = state.presentationMode ? `<div class="pres-floating-bar no-print"><span><b>Mode Paparan</b> · Perum BULOG KC Bojonegoro</span><div class="pres-floating-actions">${unitSwitcher()}${action('print', 'Cetak / PDF', 'printer', 'btn small')}${action('toggle-presentation', 'Keluar Paparan', 'x', 'btn primary small')}</div></div>` : '';
      content = presBar + header('PAPARAN EKSEKUTIF PER WILAYAH', 'Infografis mitra makloon per wilayah', 'Sebaran geografis, kapasitas, realisasi giling, dan rendemen untuk Bojonegoro, Lamongan, Tuban, serta Luar Wilayah.', `${unitSwitcher()}${action('toggle-presentation', state.presentationMode ? 'Keluar Paparan' : 'Mode Paparan', 'expand', 'btn')}${action('print', 'Cetak / PDF', 'printer', 'btn primary')}`) + syncStrip() + wilayahInfographic(d(), state, state.unit);
    }
    else if (kind === 'mitra' && page.split('/')[1]) { content = detailPage(page.split('/')[1]); title = 'Detail mitra'; }
    else if (kind === 'mitra') { content = partnerList(); title = 'Daftar mitra'; }
    else if (kind === 'gudang' && page.split('/')[1]) { const id = page.split('/')[1], w = d().warehouses.find(w => w.id === id); title = 'Detail gudang'; content = `<a class="back-link" href="#/gudang">${icon('back')} Kembali ke daftar gudang</a>` + header('DETAIL GUDANG', w?.name || 'Gudang tidak ditemukan', 'Telusuri biodata, lokasi, dan asal barang per mitra.', unitSwitcher()) + warehouseDetails(d(), id, state, state.unit); }
    else if (kind === 'gudang') { title = 'Gudang & persediaan'; content = header('MONITORING PERSEDIAAN', 'Gudang & asal barang', 'Dari mitra mana, komoditas apa, dan berapa sisa menurut rekap.', `${unitSwitcher()}${syncButton()}`) + syncStrip() + warehouseOverview(d(), state, state.unit); }
    else if (kind === 'peta') { title = 'Peta lokasi'; content = header('SEBARAN OPERASIONAL', 'Peta mitra & gudang', 'Semua lokasi dari sumber dalam satu peta. Klik titik untuk detail atau kontak.', syncButton()) + mapOverview(d(), state); }
    else if (kind === 'lokasi') { const p = d().profiles.find(p => p.id === page.split('/')[1]); title = 'Profil lokasi'; content = `<a class="back-link" href="#/peta">${icon('back')} Kembali ke peta</a>` + header('DIREKTORI LOKASI', p?.name || 'Lokasi tidak ditemukan', 'Profil tambahan tidak masuk hitungan KPI 41 mitra.') + profilePanel(p, 'extra:' + p?.id); }
    else { content = overview(); title = 'Dashboard'; }
    app.innerHTML = layout(content, title); document.title = `${title} · Dashboard BULOG Bojonegoro`;
  }
  if (d() && authState.authenticated && route().split('/')[0] !== 'home') mountMaps(d(), { ...(payload.mapOptions || {}), unit: state.unit });
  if (activeId) { const replacement = document.getElementById(activeId); if (replacement) { replacement.focus({ preventScroll: true }); if (selection !== null && replacement.type === 'search') replacement.setSelectionRange(selection, selection); } }
}
async function checkAuth() {
  try {
    const res = await fetch('/api/auth/me', { cache: 'no-store' });
    const me = await res.json();
    authState.checked = true;
    authState.authenticated = Boolean(me.authenticated);
    authState.isDeveloper = Boolean(me.isDeveloper);
    authState.user = me.user || null;
    authState.showHint = Boolean(me.showHint);
  } catch {
    authState.checked = true;
    authState.authenticated = false;
    authState.user = null;
  }
}
async function loadPortal() {
  portalLoading = true;
  portalError = '';
  if (authState.authenticated && !portalData && route().split('/')[0] === 'home') render();
  try {
    const res = await fetch('/api/portal', { cache: 'no-store' });
    if (res.status === 401) { authState.authenticated = false; authState.user = null; portalLoading = false; render(); return; }
    if (!res.ok) throw Error('Gagal memuat daftar modul portal.');
    const data = await res.json();
    portalData = data.portal;
    portalSummary = data.summary || {};
    portalIsCloud = Boolean(data.isCloud);
    portalError = '';
  } catch (e) {
    if (!portalData) portalError = e.message || 'Gagal memuat menu utama. Periksa koneksi Anda.';
  } finally {
    portalLoading = false;
  }
}
async function loadDevAudit(refresh = false) {
  if (!authState.authenticated || !authState.isDeveloper) return;
  devAuditLoading = true;
  devAuditError = '';
  render();
  try {
    const res = await fetch(refresh ? '/api/dev/audit?refresh=1' : '/api/dev/audit', { cache: 'no-store' });
    if (res.status === 401) { authState.authenticated = false; authState.user = null; devAuditLoading = false; render(); return; }
    if (res.status === 403) { authState.isDeveloper = false; devAuditData = null; devAuditLoading = false; render(); return; }
    const json = await res.json();
    if (!res.ok) throw Error(json.error || 'Gagal memuat audit developer.');
    devAuditData = json;
    if (json.divisions?.operasi?.processes?.gkp?.dataset && !payload) {
      payload = {
        dataset: json.divisions.operasi.processes.gkp.dataset,
        runtime: json.divisions.operasi.processes.gkp.runtime,
        connection: json.divisions.operasi.processes.gkp.connection
      };
    }
    devAuditError = '';
  } catch (e) {
    devAuditError = e.message || 'Gagal memuat konsol developer.';
  } finally {
    devAuditLoading = false;
    render();
  }
}
async function logout() {
  try { await post('/api/auth/logout'); } catch { /* ignore */ }
  authState.authenticated = false;
  authState.isDeveloper = false;
  authState.devPinError = '';
  authState.user = null;
  authState.loginError = '';
  payload = null;
  devAuditData = null;
  portalData = null;
  portalSummary = {};
  portalError = '';
  reprosesData = null;
  reprosesError = '';
  location.hash = '#/home';
  render();
}
async function loadReproses(force = false) {
  if (!authState.authenticated) return;
  if (force) { reprosesSyncing = true; render(); }
  try {
    const res = force
      ? await fetch('/api/reproses/sync', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-GKP-Request': 'local' }, body: '{}' })
      : await fetch('/api/reproses', { cache: 'no-store' });
    if (res.status === 401) { authState.authenticated = false; authState.user = null; render(); return; }
    const json = await res.json();
    if (!res.ok) throw Error(json.error || 'Gagal memuat data Reproses.');
    const fresh = json.dataset || json.data;
    if (typeof json.isCloud === 'boolean') reprosesIsCloud = json.isCloud;
    const changed = !reprosesData || reprosesError || force || fresh?.contentHash !== reprosesData?.contentHash;
    reprosesData = fresh;
    reprosesError = '';
    if (force) toast('Data Reproses berhasil disinkronkan.');
    if (changed) render();
  } catch (e) {
    reprosesError = e.message || 'Gagal membaca data Reproses.';
    if (force) toast(reprosesError);
    render();
  } finally {
    if (force) { reprosesSyncing = false; render(); }
  }
}
async function load() {
  if (!authState.authenticated) return;
  try {
    const response = await fetch('/api/state', { cache: 'no-store' });
    if (response.status === 401) { authState.authenticated = false; authState.user = null; render(); return; }
    if (!response.ok) throw Error('Server lokal tidak merespons.');
    const fresh = await response.json(), changed = !payload || fetchError || fresh.dataset?.contentHash !== payload.dataset?.contentHash || fresh.runtime?.latest?.id !== payload.runtime?.latest?.id || fresh.runtime?.latest?.status !== payload.runtime?.latest?.status || fresh.runtime?.busy !== payload.runtime?.busy || fresh.runtime?.stale !== payload.runtime?.stale;
    payload = fresh; fetchError = '';
    if (!payload.runtime.busy) pendingSync = false;
    if (changed) render();
  } catch (e) { fetchError = 'Pastikan terminal npm run dev tetap terbuka.'; render(); }
}
function toast(message) { const el = document.getElementById('toast'); el.textContent = message; el.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 4000); }
async function post(url) { const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-GKP-Request': 'local' }, body: '{}' }); const json = await res.json(); if (!res.ok) throw Error(json.error || 'Permintaan gagal.'); return json; }
function showSource(key, id) { const def = d().metrics[key], p = id ? d().partners.find(p => p.id === id) : null, m = p?.metrics[key], isRate = ['milling_rate', 'rendemen_hgl', 'rendemen_total'].includes(key), unitLabel = isRate ? '%' : state.unit, rawUnit = isRate ? '%' : 'kg'; const dialog = document.getElementById('source-dialog'); const examples = p ? [p] : d().partners.slice(0, 4); const val = m ? m.value : d().totals[key].value; dialog.innerHTML = `<div class="dialog-heading"><div><div class="eyebrow">ASAL ANGKA</div><h2>${h(def.label)}</h2></div>${action('close-modal', 'Tutup', 'x', 'icon-btn')}</div><p>${h(p ? p.name : 'Contoh lokasi sumber per mitra. Total dashboard menjumlahkan mitra tanpa menambahkan sel TOTAL lagi.')}</p>${val !== null && val !== undefined ? `<div class="dialog-value">${isRate ? Number(val).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : qty(val)} <span>${unitLabel}</span></div>` : empty('Sumber belum terkonfirmasi', 'Angka ini tidak dihitung dari rendemen, selisih ERP, sisa stok, atau sisa pembayaran.', 'file')}<div class="source-detail-list">${examples.map(partner => { const q = partner.metrics[key]; return q.sources.length ? `<div><b>${h(partner.name)}</b>${q.sources.map(s => `<code>${h(sourceRef(s))}</code>`).join('')}<small>Nilai tepat tersimpan: ${h(q.value ?? 'tidak tersedia')} ${rawUnit}</small></div>` : ''; }).join('')}</div><div class="dialog-note">${icon('info')} Nilai hasil formula dibaca dari sumber. Rumus bisnis tidak dijalankan ulang.</div>`; dialog.showModal(); }
app.addEventListener('submit', async event => {
  if (event.target.id === 'devUnlockForm') {
    event.preventDefault();
    const pin = document.getElementById('devPinInput')?.value || '';
    authState.devPinBusy = true;
    authState.devPinError = '';
    render();
    try {
      const res = await fetch('/api/dev/unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-GKP-Request': 'local' },
        body: JSON.stringify({ pin })
      });
      const json = await res.json();
      if (!res.ok) throw Error(json.error || 'PIN Developer salah.');
      authState.isDeveloper = true;
      authState.devPinBusy = false;
      authState.devPinError = '';
      await loadDevAudit();
    } catch (e) {
      authState.devPinBusy = false;
      authState.devPinError = e.message || 'Verifikasi gagal.';
      render();
    }
    return;
  }
  if (event.target.id !== 'loginForm') return;
  event.preventDefault();
  const username = document.getElementById('loginUser')?.value?.trim() || '';
  const password = document.getElementById('loginPass')?.value || '';
  authState.loginUser = username;
  authState.loginBusy = true;
  authState.loginError = '';
  render();
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-GKP-Request': 'local' },
      body: JSON.stringify({ username, password })
    });
    const json = await res.json();
    if (!res.ok) throw Error(json.error || 'Username atau kata sandi salah.');
    authState.authenticated = true;
    authState.isDeveloper = Boolean(json.isDeveloper);
    authState.user = json.user;
    if (username) localStorage.setItem('bulog-last-user', username);
    authState.loginBusy = false;
    authState.loginError = '';
    await loadPortal();
    if (!location.hash || location.hash === '#/') location.hash = '#/home';
    const cur = route().split('/')[0];
    if (cur === 'reproses') await loadReproses();
    else if (cur !== 'home') await load();
    render();
  } catch (e) {
    authState.loginBusy = false;
    authState.loginError = e.message || 'Gagal masuk.';
    render();
  }
});
app.addEventListener('click', async event => {
  if (event.target.closest('#logoutBtn')) { await logout(); return; }
  const statusBtn = event.target.closest('[data-portal-status]');
  if (statusBtn) {
    const next = statusBtn.dataset.portalStatus || 'all';
    portalStatus = (portalStatus === next && next !== 'all') ? 'all' : next;
    if (next === 'all') portalDivision = 'all';
    render();
    return;
  }
  const plannedBtn = event.target.closest('[data-planned-name]');
  if (plannedBtn) { toast(`"${plannedBtn.dataset.plannedName}" sedang dalam tahap pengembangan.`); return; }
  if (event.target.closest('[data-portal-toggle-planned]')) {
    portalShowPlanned = !portalShowPlanned;
    localStorage.setItem('portal-show-planned', portalShowPlanned ? '1' : '0');
    render();
    return;
  }
  const divBtn = event.target.closest('[data-div-filter]');
  if (divBtn) {
    portalDivision = divBtn.dataset.divFilter || 'all';
    if (portalDivision === 'all') portalStatus = 'all';
    render();
    return;
  }
  if (event.target.closest('[data-portal-clear]')) { portalSearch = ''; render(); document.getElementById('portalSearch')?.focus(); return; }
  if (event.target.closest('[data-portal-reset]')) { portalSearch = ''; portalDivision = 'all'; portalStatus = 'all'; render(); return; }
  const button = event.target.closest('[data-action]'); if (!button) return; const name = button.dataset.action;
  if (name === 'toggle-password') {
    const input = document.getElementById('loginPass');
    if (!input) return;
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    button.classList.toggle('is-visible', show);
    button.setAttribute('aria-pressed', String(show));
    button.setAttribute('aria-label', show ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi');
    button.setAttribute('title', show ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi');
    input.focus();
    return;
  }
  if (name === 'toggle-theme') { toggleTheme(); render(); return; }
  if (name === 'dev-refresh') { await loadDevAudit(true); return; }
  if (name === 'dev-gkp-tab') { state.devGkpTab = button.dataset.tab || 'quality'; render(); return; }
  if (name === 'dev-proc-filter') { state.devProcFilter = button.dataset.proc || 'all'; render(); return; }
  if (name === 'retry-portal') { await loadPortal(); render(); return; }
  if (name === 'logout') { await logout(); return; }
  if (name === 'print' || name === 'print-report') { window.print(); return; }
  if (name === 'toggle-presentation') { state.presentationMode = !state.presentationMode; render(); return; }
  if (name === 'select-wilayah') { const next = button.dataset.wilayah || 'all'; state.wilayahSelected = (state.wilayahSelected === next && next !== 'all' && button.tagName === 'ARTICLE') ? 'all' : next; render(); return; }
  if (name === 'toggle-capacity') { state.showCapacity = !state.showCapacity; localStorage.setItem('gkp-show-capacity', state.showCapacity ? '1' : '0'); render(); return; }
  if (name === 'filter-pending-milling') { state.progressFilter = 'pending'; state.page = 1; render(); document.getElementById('gkp-mitra-table')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  if (name === 'quick-mitra-chip') {
    const chip = button.dataset.chip || 'all';
    if (chip === 'all') { state.search = ''; state.regionFilter = 'all'; state.scaleFilter = 'all'; state.efficiencyFilter = 'all'; state.progressFilter = 'all'; state.status = 'all'; }
    else if (chip === 'optimal' || chip === 'rendah') { state.efficiencyFilter = state.efficiencyFilter === chip ? 'all' : chip; }
    else if (chip === 'pending') { state.progressFilter = state.progressFilter === 'pending' ? 'all' : 'pending'; }
    state.page = 1; render(); return;
  }
  if (name === 'reset-filters') { state.search = ''; state.regionFilter = 'all'; state.scaleFilter = 'all'; state.efficiencyFilter = 'all'; state.progressFilter = 'all'; state.status = 'all'; state.page = 1; render(); return; }
  if (name === 'focus-location') { if (!focusLocation(button.dataset.locationId, button.dataset.mapKey || null)) toast('Lokasi belum dapat dipetakan.'); return; }
  if (name === 'copy-coordinates') { try { await navigator.clipboard.writeText(button.dataset.coordinates); toast('Koordinat disalin.'); } catch { toast(button.dataset.coordinates); } return; }
  if (name === 'inventory-source') { const dialog = document.getElementById('source-dialog'); dialog.innerHTML = inventorySourceHtml(d(), button.dataset.inventoryId, state.unit); dialog.showModal(); return; }
  if (name === 'menu') { document.body.classList.toggle('menu-open'); return; }
  if (name === 'unit') { state.unit = button.dataset.unit; localStorage.setItem('gkp-unit', state.unit); render(); return; }
  if (name === 'sort') { if (state.sort === button.dataset.key) state.direction *= -1; else { state.sort = button.dataset.key; state.direction = state.sort === 'name' ? 1 : -1; } state.page = 1; render(); return; }
  if (name === 'prev' || name === 'next') { state.page += name === 'prev' ? -1 : 1; render(); return; }
  if (name === 'issue-prev' || name === 'issue-next') { state.issuePage += name === 'issue-prev' ? -1 : 1; render(); return; }
  if (name === 'detail-tab') { selectedTab = button.dataset.tab; render(); return; }
  if (name === 'repro-tab') { const nextTab = button.dataset.tab || 'overview'; location.hash = nextTab === 'overview' ? '#/reproses' : `#/reproses/${nextTab}`; return; }
  if (name === 'repro-filter-sdi') { reproState.sdi = button.dataset.sdi || 'all'; reproState.page = 1; if (location.hash === '#/reproses/mo') render(); else location.hash = '#/reproses/mo'; return; }
  if (name === 'repro-filter-mitra') { reproState.mitra = button.dataset.mitra || 'all'; reproState.page = 1; if (location.hash === '#/reproses/mo') render(); else location.hash = '#/reproses/mo'; return; }
  if (name === 'repro-filter-gudang') { reproState.gudang = button.dataset.gudang || 'all'; reproState.page = 1; if (location.hash === '#/reproses/mo') render(); else location.hash = '#/reproses/mo'; return; }
  if (name === 'repro-quick-chip') {
    const chip = button.dataset.chip || 'all';
    reproState.tipe = 'all'; reproState.status = 'all';
    if (chip === 'reguler') reproState.tipe = 'Reguler';
    else if (chip === 'mixing') reproState.tipe = 'Mixing 1:1';
    else if (chip === 'ba_done') reproState.status = 'Selesai (BA Rampung)';
    else if (chip === 'ba_wait') reproState.status = 'Menunggu BA Rampung';
    else if (chip === 'review') reproState.status = 'Perlu Tinjau';
    reproState.page = 1;
    render();
    return;
  }
  if (name === 'repro-reset-filters') { reproState.search = ''; reproState.sdi = 'all'; reproState.mitra = 'all'; reproState.gudang = 'all'; reproState.tipe = 'all'; reproState.status = 'all'; reproState.page = 1; render(); return; }
  if (name === 'repro-prev' || name === 'repro-next') { reproState.page = Math.max(1, reproState.page + (name === 'repro-prev' ? -1 : 1)); render(); return; }
  if (name === 'repro-sync') { await loadReproses(true); return; }
  if (name === 'source') { showSource(button.dataset.metric, button.dataset.id); return; }
  if (name === 'refresh') { await load(); return; }
  if (name === 'copy-env') { try { await navigator.clipboard.writeText(envExample); toast('Contoh konfigurasi disalin. Ganti placeholder ID sebelum digunakan.'); } catch { toast('Salin contoh .env secara manual.'); } return; }
  if (name === 'check-sheets') { isChecking = true; sheetCheck = ''; render(); try { const r = await post('/api/check-sheets'); sheetCheck = r.message; } catch (e) { sheetCheck = e.message; } finally { isChecking = false; render(); } return; }
  if (name === 'sync') {
    pendingSync = true; render();
    try {
      const r = await post('/api/sync');
      if (r.ok) {
        pendingSync = false;
        toast(r.status === 'unchanged' ? 'Data sudah paling baru.' : 'Sinkronisasi selesai.');
        await load();
      } else {
        toast('Sinkronisasi dimulai. Menunggu hasil ETL.');
        setTimeout(load, 1000);
      }
    } catch (e) { pendingSync = false; toast(e.message); render(); }
    return;
  }
});
app.addEventListener('input', event => {
  if (event.target.id === 'portalSearch') { portalSearch = event.target.value; render(); return; }
  if (event.target.id === 'repro-search') { reproState.search = event.target.value; reproState.page = 1; render(); return; }
  const fields = { 'mitra-search': 'search', 'map-search': 'mapSearch', 'warehouse-search': 'warehouseSearch', 'inventory-search': 'inventorySearch', 'wilayah-search': 'wilayahSearch' }, key = fields[event.target.id];
  if (key) { state[key] = event.target.value; state.page = 1; render(); }
});
app.addEventListener('change', event => {
  const { id, value } = event.target;
  if (id === 'repro-sdi') { reproState.sdi = value; reproState.page = 1; render(); return; }
  if (id === 'repro-mitra') { reproState.mitra = value; reproState.page = 1; render(); return; }
  if (id === 'repro-gudang') { reproState.gudang = value; reproState.page = 1; render(); return; }
  if (id === 'repro-tipe') { reproState.tipe = value; reproState.page = 1; render(); return; }
  if (id === 'repro-status') { reproState.status = value; reproState.page = 1; render(); return; }
  if (id === 'mitra-region') { state.regionFilter = value; state.page = 1; }
  else if (id === 'mitra-page-size') { state.pageSize = Number(value) || 10; localStorage.setItem('gkp-page-size', String(state.pageSize)); state.page = 1; }
  else if (id === 'mitra-scale') { state.scaleFilter = value; state.page = 1; }
  else if (id === 'mitra-efficiency') { state.efficiencyFilter = value; state.page = 1; }
  else if (id === 'mitra-progress') { state.progressFilter = value; state.page = 1; }
  else if (id === 'map-group') state.mapGroup = value;
  else if (id === 'warehouse-filter') state.warehouseFilter = value;
  else if (id === 'inventory-commodity') state.inventoryCommodity = value;
  else if (id === 'inventory-empty') state.inventoryIncludeEmpty = event.target.checked;
  else if (id === 'wilayah-warehouses') state.wilayahShowWarehouses = event.target.checked;
  else if (id === 'mitra-status') { state.status = value; state.page = 1; }
  else if (id === 'chart-metric') state.chartMetric = value;
  else if (id === 'chart-limit') state.chartLimit = Number(value);
  else if (id === 'issue-filter') { state.issueFilter = value; state.issuePage = 1; }
  else if (id === 'partner-jump') { location.hash = '#/mitra/' + value; return; } else return; render();
});
document.addEventListener('keydown', event => {
  if (authState.authenticated && event.ctrlKey && event.shiftKey && event.key.toLowerCase() === 'd') {
    event.preventDefault();
    location.hash = '#/dev-audit';
    return;
  }
  if (!authState.authenticated || route().split('/')[0] !== 'home') return;
  const tag = event.target?.tagName;
  if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
    const searchEl = document.getElementById('portalSearch');
    if (searchEl) { event.preventDefault(); searchEl.focus(); }
  } else if (event.key === 'Escape' && event.target?.id === 'portalSearch' && portalSearch) {
    portalSearch = '';
    render();
    document.getElementById('portalSearch')?.focus();
  }
});
document.getElementById('source-dialog').addEventListener('click', event => { if (event.target.closest('[data-action="close-modal"]') || event.target === event.currentTarget) event.currentTarget.close(); });
window.addEventListener('hashchange', () => {
  selectedTab = 'profile'; state.page = 1; state.inventorySearch = ''; state.inventoryCommodity = 'all'; state.inventoryIncludeEmpty = false;
  document.body.classList.remove('menu-open');
  const cur = route().split('/')[0];
  if (authState.authenticated && cur === 'dev-audit') { if (authState.isDeveloper) void loadDevAudit(); }
  else if (authState.authenticated && cur === 'reproses' && !reprosesData) void loadReproses();
  else if (authState.authenticated && cur !== 'home' && cur !== 'reproses' && cur !== 'dev-audit' && !payload) void load();
  render(); window.scrollTo(0, 0);
});
const scrollTopBtn = document.createElement('button');
scrollTopBtn.id = 'scrollTopBtn';
scrollTopBtn.type = 'button';
scrollTopBtn.className = 'scroll-top-btn';
scrollTopBtn.setAttribute('aria-label', 'Kembali ke atas');
scrollTopBtn.title = 'Kembali ke atas';
scrollTopBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m18 15-6-6-6 6"/></svg>';
scrollTopBtn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
document.body.appendChild(scrollTopBtn);
window.addEventListener('scroll', () => scrollTopBtn.classList.toggle('is-visible', window.scrollY > 360), { passive: true });
applyTheme();
await checkAuth();
if (authState.authenticated) {
  await loadPortal();
  const cur = route().split('/')[0];
  if (cur === 'dev-audit') { if (authState.isDeveloper) await loadDevAudit(); }
  else if (cur === 'reproses') await loadReproses();
  else if (cur !== 'home') await load();
}
render();
setInterval(() => { if (authState.authenticated && !['home', 'reproses'].includes(route().split('/')[0]) && (runtime().busy || pendingSync || !d())) void load(); }, 1500);
setInterval(() => {
  if (document.hidden || !authState.authenticated) return;
  const cur = route().split('/')[0];
  if (cur === 'reproses' && !reprosesSyncing) void loadReproses();
  else if (cur !== 'home' && !runtime().busy && !pendingSync) void load();
}, 5000);
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !authState.authenticated) return;
  const cur = route().split('/')[0];
  if (cur === 'reproses') void loadReproses();
  else if (cur !== 'home') void load();
});
