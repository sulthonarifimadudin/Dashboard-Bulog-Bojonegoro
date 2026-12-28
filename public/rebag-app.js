import { h, icon, date, applyTheme, toggleTheme, themeToggleButton } from './lib.js';
import { rebagDashboardView, rebagDetailModalView } from './views-rebag.js';
import { loginView } from './portal.js';

let rebagPayload = null;
let rebagError = '';
let rebagLoading = false;
let authState = { checked: false, authenticated: false, user: null, showHint: false, loginUser: '', loginError: '', loginBusy: false, isCloud: false };

const state = {
  unit: localStorage.getItem('gkp-unit') || 'kg',
  tab: 'overview',
  rebagYear: 'all',
  rebagMonth: 'all',
  rebagDateFrom: '',
  rebagDateTo: '',
  rebagType: 'all',
  rebagCategory: 'all',
  rebagSearch: '',
  rebagPeriodView: 'month',
  rebagPage: 1,
  rebagPageSize: Number(localStorage.getItem('rebag-page-size')) || 15,
  rebagDetail: null
};

const app = document.getElementById('app');

function navTab(tab, label, ico, badgeText = '') {
  const active = state.tab === tab;
  return `<button type="button" class="nav-item ${active ? 'active' : ''}" data-action="rebag-tab" data-tab="${tab}" ${active ? 'aria-current="page"' : ''} style="width:100%;border:0;background:${active ? 'var(--blue)' : 'transparent'};text-align:left;cursor:pointer">${icon(ico)}<span>${label}</span>${badgeText ? `<small>${badgeText}</small>` : ''}</button>`;
}

function unitSwitcher() {
  return `<div class="unit-switch" aria-label="Satuan tampilan"><button data-action="unit" data-unit="kg" class="${state.unit === 'kg' ? 'active' : ''}" aria-pressed="${state.unit === 'kg'}">kg</button><button data-action="unit" data-unit="ton" class="${state.unit === 'ton' ? 'active' : ''}" aria-pressed="${state.unit === 'ton'}">ton</button></div>`;
}

function layout(content, title) {
  const initials = (authState.user?.name || authState.user?.username || 'BM').split(/\s+/).slice(0, 2).map(s => s[0]?.toUpperCase() || '').join('') || 'BM';
  const sum = rebagPayload?.summary || {};
  return `<div class="layout">
    <aside class="sidebar">
      <a class="brand" href="/#/home" aria-label="Menu Utama BULOG">
        <div class="brand-box"><img src="/bulog-logo-outlined.png" alt="BULOG · mengantarkan kebaikan" class="bulog-logo-img"></div>
      </a>
      <div class="workspace">
        <span class="workspace-mark">R</span>
        <div><b>Dashboard Rebagging</b><small>Divisi Operasi · Proses 2</small></div>
        <span class="workspace-dot"></span>
      </div>
      <div class="nav-caption">MENU REBAGGING</div>
      <nav>
        <a href="/#/home" class="nav-item">${icon('back')}<span>Menu Utama (Portal)</span></a>
        ${navTab('overview', 'Ringkasan & Klasifikasi', 'grid')}
        ${navTab('banpang', 'Rebag BANPANG', 'warehouse', sum.banpang?.count || '')}
        ${navTab('sphp', 'Rebag SPHP', 'wheat', sum.sphp?.count || '')}
        ${navTab('periode', 'Rekap Bulanan & Tahunan', 'chart')}
        ${navTab('transaksi', 'Data Proses Rebag', 'file', sum.processCount || '')}
      </nav>
      <div class="sidebar-bottom">
        <span class="status-light"></span>
        <div><strong>${authState.isCloud ? 'Lingkungan Cloud' : 'Lingkungan Lokal'}</strong><small>Modul Rebagging Mandiri</small></div>
        <span class="version">v2.1</span>
      </div>
    </aside>
    <button class="drawer-overlay" data-action="menu" aria-label="Tutup navigasi"></button>
    <div class="main-shell">
      <header class="topbar">
        <div class="breadcrumb">
          <button class="icon-btn mobile-menu" data-action="menu">${icon('menu')}Menu</button>
          <a href="/#/home" class="btn small ghost">Portal</a>
          ${icon('chevron')}
          <b>${h(title)}</b>
        </div>
        <div class="topbar-right">
          ${themeToggleButton('theme-toggle-btn dash-theme-btn')}
          <button class="btn small print-top-btn" data-action="print">${icon('printer')}Cetak / PDF</button>
          <span class="local-badge">${icon('terminal')} ${authState.isCloud ? 'CLOUD' : 'LOCAL'}</span>
          <span class="year-badge">2026</span>
          <span class="avatar" title="${h(authState.user?.name || 'Pengguna')}">${h(initials)}</span>
          <button class="btn small ghost" data-action="logout">${icon('x')}Keluar</button>
        </div>
      </header>
      <main id="main-content">
        <div class="print-header-report">
          <div class="print-header-left">
            <img src="/bulog-logo-cropped.png" alt="Logo BULOG" class="print-bulog-logo">
            <div>
              <h2>PERUM BULOG · KANTOR CABANG BOJONEGORO</h2>
              <h3>MONITORING REBAGGING BERAS (BANPANG &amp; SPHP) 2026</h3>
              <p>Klasifikasi Per Gudang &amp; Mitra · Dicetak: ${date(new Date().toISOString(), true)}</p>
            </div>
          </div>
          <div class="print-header-right">
            <span>Sumber: REKAP REBAGGING 2026</span>
            <span>Mode: Google Sheets Live</span>
          </div>
        </div>
        ${content}
      </main>
      <footer class="footer">
        <span>Monitoring Rebagging · Divisi Operasi · Read-only</span>
        <span>Klasifikasi BANPANG (10 kg/sak) &amp; SPHP (5 kg/sak) per Gudang dan Mitra.</span>
      </footer>
    </div>
  </div>`;
}

function header(eyebrow, title, subtitle, buttons = '') {
  return `<section class="page-heading"><div><div class="eyebrow">${h(eyebrow)}</div><h1>${h(title)}</h1><p>${h(subtitle)}</p></div><div class="heading-actions">${buttons}</div></section>`;
}

function render() {
  const active = document.activeElement;
  const activeId = active?.id;
  const selection = typeof active?.selectionStart === 'number' ? active.selectionStart : null;

  if (!authState.checked) {
    app.innerHTML = `<div class="auth-shell"><div class="auth-card"><div class="welcome-empty"><span class="spinner"></span><h1>Memeriksa sesi…</h1></div></div></div>`;
    return;
  }

  if (!authState.authenticated) {
    app.innerHTML = loginView({ username: authState.loginUser, error: authState.loginError, busy: authState.loginBusy, showHint: authState.showHint }, h);
    document.title = 'Masuk · Monitoring Rebagging';
    if (activeId) { const el = document.getElementById(activeId); if (el) el.focus({ preventScroll: true }); }
    return;
  }

  const tabMeta = {
    overview: { title: 'Ringkasan & Klasifikasi Rebagging', sub: 'Gambaran cepat proporsi BANPANG (10 kg/sak) & SPHP (5 kg/sak) per Gudang & Mitra.' },
    banpang: { title: 'Klasifikasi Rebag BANPANG', sub: 'Rincian kuantum dan total sak beras BANPANG (÷ 10 kg/sak) per Gudang & Mitra.' },
    sphp: { title: 'Klasifikasi Rebag SPHP', sub: 'Rincian kuantum dan total sak beras SPHP (÷ 5 kg/sak) per Gudang & Mitra.' },
    periode: { title: 'Rekap Bulanan & Tahunan', sub: 'Tren kuantum dan sak beras BANPANG vs SPHP berdasarkan rentang waktu.' },
    transaksi: { title: 'Data Proses Rebag', sub: 'Daftar lengkap setiap kegiatan PK/SPK rebagging beserta ekspor CSV.' }
  }[state.tab] || { title: 'Monitoring Rebagging Beras', sub: 'Klasifikasi Rebag BANPANG (10 kg/sak) dan SPHP (5 kg/sak) per Gudang & Mitra.' };

  const rebagActions = `${unitSwitcher()}<button class="btn primary" data-action="rebag-refresh" ${rebagLoading ? 'disabled' : ''}>${icon('refresh', rebagLoading ? 'spinning' : '')}${rebagLoading ? 'Memuat…' : 'Muat Ulang'}</button>`;
  let content;
  if (rebagLoading && !rebagPayload) {
    content = `<div class="welcome-empty"><span class="spinner"></span><h1>Memuat data Rebagging…</h1><p>Mengambil data live REKAP REBAGGING 2026 &amp; klasifikasi RAW_MAKLOON_PROFIL dari Google Sheets.</p></div>`;
  } else if (rebagError && !rebagPayload) {
    content = header('DIVISI OPERASI · PROSES 2', tabMeta.title, tabMeta.sub, rebagActions)
      + `<div class="notice error">${icon('alert')}<div><strong>Gagal memuat data Rebagging</strong><p>${h(rebagError)}</p></div><button class="btn small" data-action="rebag-refresh">${icon('refresh')}Coba lagi</button></div>`;
  } else {
    content = header('DIVISI OPERASI · PROSES 2', tabMeta.title, tabMeta.sub, rebagActions)
      + rebagDashboardView(rebagPayload, state, state.unit, { includeModal: false });
  }

  const modalHtml = rebagPayload ? rebagDetailModalView(rebagPayload, state, state.unit) : '';
  app.innerHTML = layout(content, 'Monitoring Rebagging') + modalHtml;
  document.title = 'Rebagging · Dashboard BULOG Bojonegoro';
  if (activeId) {
    const replacement = document.getElementById(activeId);
    if (replacement) {
      replacement.focus({ preventScroll: true });
      if (selection !== null && replacement.type === 'search') replacement.setSelectionRange(selection, selection);
    }
  }
}

async function checkAuth() {
  try {
    const res = await fetch('/api/auth/me', { cache: 'no-store' });
    const me = await res.json();
    authState.checked = true;
    authState.authenticated = Boolean(me.authenticated);
    authState.user = me.user || null;
    authState.showHint = Boolean(me.showHint);
    authState.isCloud = Boolean(me.isCloud);
  } catch {
    authState.checked = true;
    authState.authenticated = false;
    authState.user = null;
  }
}

async function loadRebag(force = false) {
  if (!authState.authenticated) return;
  rebagLoading = true;
  if (!rebagPayload) render();
  try {
    const res = await fetch(`/api/rebag${force ? '?refresh=1' : ''}`, { cache: 'no-store' });
    if (res.status === 401) { authState.authenticated = false; authState.user = null; render(); return; }
    const json = await res.json();
    if (!res.ok || !json.ok) throw Error(json.error || 'Gagal memuat data Rebagging.');
    rebagPayload = json.data;
    rebagError = '';
  } catch (e) {
    rebagError = e.message || 'Gagal memuat data Rebagging.';
  } finally {
    rebagLoading = false;
    render();
  }
}

async function logout() {
  try {
    await fetch('/api/auth/logout', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-GKP-Request': 'local' }, body: '{}' });
  } catch { /* ignore */ }
  location.href = '/#/home';
}

app.addEventListener('submit', async event => {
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
    authState.user = json.user;
    authState.loginBusy = false;
    authState.loginError = '';
    await loadRebag();
  } catch (e) {
    authState.loginBusy = false;
    authState.loginError = e.message || 'Gagal masuk.';
    render();
  }
});

app.addEventListener('click', async event => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const name = button.dataset.action;
  if (name === 'toggle-theme') { toggleTheme(); render(); return; }
  if (name === 'logout') { await logout(); return; }
  if (name === 'print') { window.print(); return; }
  if (name === 'menu') { document.body.classList.toggle('menu-open'); return; }
  if (name === 'unit') { state.unit = button.dataset.unit; localStorage.setItem('gkp-unit', state.unit); render(); return; }
  if (name === 'rebag-refresh') { await loadRebag(true); return; }
  if (name === 'rebag-tab') {
    state.tab = button.dataset.tab || 'overview';
    if (state.tab === 'banpang') state.rebagType = 'BANPANG';
    else if (state.tab === 'sphp') state.rebagType = 'SPHP';
    else state.rebagType = 'all';
    state.rebagPage = 1;
    state.rebagDetail = null;
    document.body.classList.remove('menu-open');
    render();
    return;
  }
  if (name === 'rebag-reset') {
    state.rebagYear = 'all';
    state.rebagMonth = 'all';
    state.rebagDateFrom = '';
    state.rebagDateTo = '';
    state.rebagType = state.tab === 'banpang' ? 'BANPANG' : (state.tab === 'sphp' ? 'SPHP' : 'all');
    state.rebagCategory = 'all';
    state.rebagSearch = '';
    state.rebagPage = 1;
    state.rebagDetail = null;
    render();
    return;
  }
  if (name === 'rebag-detail') {
    state.rebagDetail = {
      kind: button.dataset.kind || 'location',
      key: button.dataset.key || '',
      label: button.dataset.label || '',
      jenis: button.dataset.jenis || '',
      category: button.dataset.category || ''
    };
    render();
    return;
  }
  if (name === 'rebag-close-detail') {
    if (event.target === button || button.tagName === 'BUTTON') {
      state.rebagDetail = null;
      render();
    }
    return;
  }
  if (name === 'rebag-period') { state.rebagPeriodView = button.dataset.period || 'month'; render(); return; }
  if (name === 'rebag-prev' || name === 'rebag-next') { state.rebagPage = Math.max(1, (state.rebagPage || 1) + (name === 'rebag-prev' ? -1 : 1)); render(); return; }
});

app.addEventListener('input', event => {
  if (event.target.id === 'rebag-search') {
    state.rebagSearch = event.target.value;
    state.rebagPage = 1;
    render();
  }
});

app.addEventListener('change', event => {
  const { id, value } = event.target;
  if (id === 'rebag-year') { state.rebagYear = value; state.rebagMonth = 'all'; state.rebagPage = 1; }
  else if (id === 'rebag-month') { state.rebagMonth = value; state.rebagPage = 1; }
  else if (id === 'rebag-date-from') { state.rebagDateFrom = value; state.rebagPage = 1; }
  else if (id === 'rebag-date-to') { state.rebagDateTo = value; state.rebagPage = 1; }
  else if (id === 'rebag-type') { state.rebagType = value; state.rebagPage = 1; }
  else if (id === 'rebag-category') { state.rebagCategory = value; state.rebagPage = 1; }
  else if (id === 'rebag-page-size') { state.rebagPageSize = Number(value) || 15; localStorage.setItem('rebag-page-size', String(state.rebagPageSize)); state.rebagPage = 1; }
  else return;
  state.rebagDetail = null;
  render();
});

document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && state.rebagDetail) {
    state.rebagDetail = null;
    render();
  }
});

applyTheme();
await checkAuth();
if (authState.authenticated) await loadRebag();
render();
