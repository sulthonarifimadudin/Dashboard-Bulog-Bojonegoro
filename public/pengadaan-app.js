import { h, icon, date, getTheme, applyTheme, toggleTheme, themeToggleButton } from './lib.js';
import { pengadaanDashboardView } from './views-pengadaan.js';
import { loginView } from './portal.js';

applyTheme();

const params = new URLSearchParams(location.search);
let activeCommodity = params.get('komoditi') === 'jagung' ? 'jagung' : 'gabah-beras';
let apiPayload = null;
let loadError = '';
let isLoading = false;
let authState = { checked: false, authenticated: false, user: null, showHint: false, loginUser: '', loginError: '', loginBusy: false, isCloud: false };

const state = {
  unit: localStorage.getItem('gkp-unit') || 'kg',
  tab: 'overview',
  vendorSearch: '',
  region: 'all',
  category: 'all',
  vendorPage: 1,
  txSearch: '',
  txRegion: 'all',
  txPage: 1
};

const app = document.getElementById('app');

function unitSwitcher() {
  return `<div class="unit-switch" aria-label="Satuan tampilan">
    <button data-action="unit" data-unit="kg" class="${state.unit === 'kg' ? 'active' : ''}" aria-pressed="${state.unit === 'kg'}">kg</button>
    <button data-action="unit" data-unit="ton" class="${state.unit === 'ton' ? 'active' : ''}" aria-pressed="${state.unit === 'ton'}">ton</button>
  </div>`;
}

function commoditySwitcher() {
  return `<div class="pgd-commodity-switch" aria-label="Pilih komoditas pengadaan">
    <a href="/pengadaan.html?komoditi=gabah-beras" class="${activeCommodity === 'gabah-beras' ? 'active' : ''}">${icon('wheat')} Gabah / Beras</a>
    <a href="/pengadaan.html?komoditi=jagung" class="${activeCommodity === 'jagung' ? 'active' : ''}">${icon('leaf')} Jagung</a>
  </div>`;
}

function navTab(tab, label, ico, count = '') {
  const active = state.tab === tab;
  return `<button type="button" class="nav-item ${active ? 'active' : ''}" data-action="pgd-tab" data-tab="${tab}" style="width:100%;border:0;text-align:left;cursor:pointer;background:${active ? '' : 'transparent'}">${icon(ico)}<span>${h(label)}</span>${count ? `<small>${h(count)}</small>` : ''}</button>`;
}

function layout(content, currentData) {
  const initials = (authState.user?.name || authState.user?.username || 'PG').split(/\s+/).slice(0, 2).map(s => s[0]?.toUpperCase() || '').join('') || 'PG';
  const theme = getTheme();
  const title = currentData?.title || (activeCommodity === 'jagung' ? 'Pengadaan Jagung' : 'Pengadaan Gabah / Beras');

  return `<div class="layout">
    <aside class="sidebar">
      <a class="brand" href="/#/home" aria-label="Menu Utama BULOG">
        <div class="brand-box"><img src="/bulog-logo-outlined.png" alt="BULOG · mengantarkan kebaikan" class="bulog-logo-img"></div>
      </a>
      <div class="workspace">
        <span class="workspace-mark">P</span>
        <div><b>Divisi Pengadaan</b><small>${activeCommodity === 'jagung' ? 'Jagung (JPK/PSO)' : 'Gabah / Beras'}</small></div>
        <span class="workspace-dot"></span>
      </div>
      <div class="nav-caption">KOMODITAS PENGADAAN</div>
      <nav>
        <a href="/#/home" class="nav-item">${icon('back')}<span>Menu Utama (Portal)</span></a>
        <a href="/pengadaan.html?komoditi=gabah-beras" class="nav-item ${activeCommodity === 'gabah-beras' ? 'active' : ''}">${icon('wheat')}<span>Gabah / Beras</span></a>
        <a href="/pengadaan.html?komoditi=jagung" class="nav-item ${activeCommodity === 'jagung' ? 'active' : ''}">${icon('leaf')}<span>Jagung</span></a>
      </nav>
      <div class="nav-caption" style="margin-top:14px">ISI MENU</div>
      <nav>
        ${navTab('overview', 'Ringkasan & Wilayah', 'grid')}
        ${navTab('vendors', 'Rekap Vendor & Mitra', 'users', currentData?.summary?.vendorCount || '')}
        ${navTab('targets', activeCommodity === 'jagung' ? 'Kelompok / Polres' : 'Target Mitra Pangan', 'chart')}
        ${navTab('transactions', 'Transaksi ERP (PO)', 'file', currentData?.summary?.poCount || '')}
      </nav>
      <div class="sidebar-bottom" style="margin-top:auto">
        <span class="status-light" style="background:#22c55e"></span>
        <div><strong>Divisi Pengadaan</strong><small>BULOG KC Bojonegoro</small></div>
        <span class="version">v2.0</span>
      </div>
    </aside>
    <button class="drawer-overlay" data-action="menu" aria-label="Tutup navigasi"></button>
    <div class="main-shell">
      <header class="topbar">
        <div class="breadcrumb">
          <button class="icon-btn mobile-menu" data-action="menu" aria-label="Menu">${icon('menu')}</button>
          <a href="/#/home" class="btn small ghost">Portal</a>
          ${icon('chevron')}
          <b>${h(title)}</b>
        </div>
        <div class="topbar-right">
          ${themeToggleButton('theme-toggle-btn dash-theme-btn')}
          <button class="btn small print-top-btn" data-action="print">${icon('printer')} Cetak / PDF</button>
          <span class="local-badge">${icon('terminal')} ${apiPayload?.mode === 'gsheets_live' ? 'LIVE' : 'LOCAL'}</span>
          <span class="year-badge">2026</span>
          <span class="avatar" title="${h(authState.user?.name || 'Pengguna')}">${h(initials)}</span>
          <button class="btn small ghost" data-action="logout">${icon('x')} Keluar</button>
        </div>
      </header>
      <main id="main-content">
        <section class="page-heading">
          <div>
            <div class="eyebrow">DIVISI PENGADAAN · ${activeCommodity === 'jagung' ? 'JAGUNG PIPIL KERING' : 'GABAH & BERAS'}</div>
            <h1>${h(title)}</h1>
            <p>${h(currentData?.subtitle || 'Monitoring target, realisasi per wilayah, tren bulanan, vendor, dan transaksi PO ERP.')}</p>
          </div>
          <div class="heading-actions">
            ${commoditySwitcher()}
            ${unitSwitcher()}
            <button class="btn primary" data-action="refresh" ${isLoading ? 'disabled' : ''}>${icon('refresh', isLoading ? 'spinning' : '')}${isLoading ? 'Memuat…' : 'Muat Ulang'}</button>
          </div>
        </section>
        ${currentData ? `<div class="sync-strip">
          <div><span class="status-dot"></span><b>Pemantauan Realtime Aktif</b><span class="separator">/</span><span>${h(apiPayload?.sheetUpdatedLabel ? 'Pembaruan data: ' + apiPayload.sheetUpdatedLabel : 'Periode s/d ' + (currentData.periodDate || '2026-12-22'))}</span></div>
          <div>${icon('clock')}<span>Periode s/d ${h(currentData.periodDate || '2026-12-22')}</span><span class="sync-full">Dimuat ${h(date(apiPayload?.updatedAt, true))}</span></div>
        </div>` : ''}
        ${loadError ? `<div class="notice error">${icon('alert')}<div><strong>Gagal membaca data Pengadaan</strong><p>${h(loadError)}</p></div></div>` : ''}
        ${content}
      </main>
      <footer class="footer">
        <span>Divisi Pengadaan · Perum BULOG KC Bojonegoro</span>
        <span>Dashboard Monitoring Pengadaan 2026</span>
      </footer>
    </div>
  </div>`;
}

function render() {
  const active = document.activeElement;
  const activeId = active?.id;
  const sel = typeof active?.selectionStart === 'number' ? active.selectionStart : null;

  if (!authState.checked) {
    app.innerHTML = `<div class="auth-shell"><div class="auth-card"><div class="welcome-empty"><span class="spinner"></span><h1>Memeriksa sesi…</h1></div></div></div>`;
    return;
  }
  if (!authState.authenticated) {
    app.innerHTML = loginView({ username: authState.loginUser, error: authState.loginError, busy: authState.loginBusy, showHint: authState.showHint }, h);
    document.title = 'Masuk · Dashboard BULOG Bojonegoro';
    return;
  }

  const currentData = apiPayload?.data || null;
  const body = isLoading && !currentData
    ? `<div class="welcome-empty"><span class="spinner"></span><h1>Membaca data ${activeCommodity === 'jagung' ? 'Jagung' : 'Gabah / Beras'}…</h1></div>`
    : pengadaanDashboardView(currentData, state, state.unit);

  app.innerHTML = layout(body, currentData);
  document.title = `${currentData?.title || 'Pengadaan'} · Dashboard BULOG Bojonegoro`;

  if (activeId) {
    const el = document.getElementById(activeId);
    if (el) {
      el.focus({ preventScroll: true });
      if (sel !== null && el.type === 'search') el.setSelectionRange(sel, sel);
    }
  }
}

async function checkAuth() {
  try {
    const res = await fetch('/api/auth/me', { cache: 'no-store' });
    const data = await res.json();
    authState.checked = true;
    authState.authenticated = Boolean(data.authenticated);
    authState.user = data.user || null;
    authState.isCloud = Boolean(data.isCloud);
    authState.showHint = Boolean(data.showHint);
    if (authState.authenticated) await loadData(false);
    else render();
  } catch (e) {
    authState.checked = true;
    loadError = e.message;
    render();
  }
}

async function loadData(force = false, silent = false) {
  if (silent && (isLoading || document.hidden)) return;
  if (!silent) {
    isLoading = true;
    loadError = '';
    render();
  }
  try {
    const res = await fetch(`/api/pengadaan?komoditi=${encodeURIComponent(activeCommodity)}${force ? '&refresh=1' : ''}`, { cache: 'no-store' });
    const json = await res.json();
    if (!res.ok || !json.ok) throw new Error(json.error || 'Gagal memuat data Pengadaan.');
    const changed = !apiPayload
      || json.sheetUpdatedLabel !== apiPayload.sheetUpdatedLabel
      || json.periodDate !== apiPayload.periodDate
      || json.mode !== apiPayload.mode
      || json.data?.summary?.realizedKg !== apiPayload.data?.summary?.realizedKg
      || json.data?.summary?.txCount !== apiPayload.data?.summary?.txCount;
    apiPayload = json;
    if (silent && changed) render();
  } catch (e) {
    if (!silent) loadError = e.message;
  } finally {
    if (!silent) {
      isLoading = false;
      render();
    }
  }
}

app.addEventListener('click', async ev => {
  const btn = ev.target.closest('[data-action]');
  if (!btn) return;
  const action = btn.dataset.action;
  if (action === 'menu') {
    document.body.classList.toggle('menu-open');
    return;
  }
  if (action === 'toggle-theme') {
    toggleTheme();
    render();
    return;
  }
  if (action === 'print') {
    window.print();
    return;
  }
  if (action === 'unit') {
    state.unit = btn.dataset.unit === 'ton' ? 'ton' : 'kg';
    localStorage.setItem('gkp-unit', state.unit);
    render();
    return;
  }
  if (action === 'pgd-tab') {
    state.tab = btn.dataset.tab || 'overview';
    document.body.classList.remove('menu-open');
    render();
    return;
  }
  if (action === 'refresh') {
    await loadData(true);
    return;
  }
  if (action === 'vendor-prev') { state.vendorPage = Math.max(1, state.vendorPage - 1); render(); return; }
  if (action === 'vendor-next') { state.vendorPage += 1; render(); return; }
  if (action === 'tx-prev') { state.txPage = Math.max(1, state.txPage - 1); render(); return; }
  if (action === 'tx-next') { state.txPage += 1; render(); return; }
  if (action === 'logout') {
    await fetch('/api/auth/logout', { method: 'POST' });
    authState.authenticated = false;
    authState.user = null;
    render();
    return;
  }
  if (action === 'toggle-pw') {
    const pw = document.getElementById('login-password');
    if (pw) {
      const show = pw.type === 'password';
      pw.type = show ? 'text' : 'password';
      btn.setAttribute('aria-pressed', String(show));
    }
  }
});

app.addEventListener('input', ev => {
  if (ev.target.id === 'pgd-vendor-search') {
    state.vendorSearch = ev.target.value;
    state.vendorPage = 1;
    render();
  } else if (ev.target.id === 'pgd-tx-search') {
    state.txSearch = ev.target.value;
    state.txPage = 1;
    render();
  }
});

app.addEventListener('change', ev => {
  if (ev.target.id === 'pgd-region-filter') { state.region = ev.target.value; state.vendorPage = 1; render(); }
  else if (ev.target.id === 'pgd-cat-filter') { state.category = ev.target.value; state.vendorPage = 1; render(); }
  else if (ev.target.id === 'pgd-tx-region') { state.txRegion = ev.target.value; state.txPage = 1; render(); }
});

app.addEventListener('submit', async ev => {
  if (ev.target.id !== 'login-form') return;
  ev.preventDefault();
  const username = document.getElementById('login-username')?.value?.trim() || '';
  const password = document.getElementById('login-password')?.value || '';
  authState.loginUser = username;
  authState.loginBusy = true;
  authState.loginError = '';
  render();
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    const data = await res.json();
    if (!res.ok || !data.authenticated) throw new Error(data.error || 'Login gagal.');
    authState.authenticated = true;
    authState.user = data.user;
    authState.loginBusy = false;
    await loadData(false);
  } catch (e) {
    authState.loginError = e.message;
    authState.loginBusy = false;
    render();
  }
});

checkAuth();

// Auto-refresh realtime tiap 30 detik (jeda saat tab tersembunyi atau sedang mengetik)
setInterval(() => {
  if (!authState.authenticated || document.hidden || isLoading) return;
  const activeTag = document.activeElement?.tagName;
  if (activeTag === 'INPUT' || activeTag === 'SELECT') return;
  loadData(false, true);
}, 30000);

document.addEventListener('visibilitychange', () => {
  if (!document.hidden && authState.authenticated && !isLoading) {
    loadData(false, true);
  }
});

