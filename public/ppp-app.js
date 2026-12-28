import { h, icon, number, date, getTheme, applyTheme, toggleTheme, themeToggleButton } from './lib.js';
import { pppDashboardView } from './views-ppp.js';
import { loginView } from './portal.js';
import { project, unproject } from './map.js';

applyTheme();

let apiPayload = null;
let loadError = '';
let isLoading = false;
let authState = { checked: false, authenticated: false, user: null, showHint: false, loginUser: '', loginError: '', loginBusy: false, isCloud: false };

const state = {
  unit: localStorage.getItem('gkp-unit') || 'kg',
  tab: 'overview',
  region: 'all',
  trendMonth: '',
  selectedChannel: '',
  riskTab: 'interval',
  riskRadius: 100,
  riskSearch: '',
  riskPage: 1,
  mapRegion: 'all',
  mapChannel: 'all',
  mapOnlyRisk: false
};

const app = document.getElementById('app');

function unitSwitcher() {
  return `<div class="unit-switch" aria-label="Satuan tampilan">
    <button data-action="unit" data-unit="kg" class="${state.unit === 'kg' ? 'active' : ''}" aria-pressed="${state.unit === 'kg'}">kg</button>
    <button data-action="unit" data-unit="ton" class="${state.unit === 'ton' ? 'active' : ''}" aria-pressed="${state.unit === 'ton'}">ton</button>
  </div>`;
}

function navTab(tab, label, ico, count = '') {
  const active = state.tab === tab;
  return `<button type="button" class="nav-item ${active ? 'active' : ''}" data-action="ppp-tab" data-tab="${tab}" style="width:100%;border:0;text-align:left;cursor:pointer;background:${active ? '' : 'transparent'}">${icon(ico)}<span>${h(label)}</span>${count ? `<small>${h(count)}</small>` : ''}</button>`;
}

function layout(content, d) {
  const initials = (authState.user?.name || authState.user?.username || 'PP').split(/\s+/).slice(0, 2).map(s => s[0]?.toUpperCase() || '').join('') || 'PP';
  return `<div class="layout">
    <aside class="sidebar">
      <a class="brand" href="/#/home" aria-label="Menu Utama BULOG">
        <div class="brand-box"><img src="/bulog-logo-outlined.png" alt="BULOG · mengantarkan kebaikan" class="bulog-logo-img"></div>
      </a>
      <div class="workspace">
        <span class="workspace-mark">P</span>
        <div><b>Divisi PPP</b><small>Penyaluran SPHP Beras</small></div>
        <span class="workspace-dot"></span>
      </div>
      <div class="nav-caption">PORTAL &amp; MENU SPHP</div>
      <nav>
        <a href="/#/home" class="nav-item">${icon('back')}<span>Menu Utama (Portal)</span></a>
        ${navTab('overview', 'Ringkasan & Wilayah', 'grid')}
        ${navTab('trends', 'Tren Harian & Bulanan', 'chart')}
        ${navTab('ranking', 'Top Pelanggan & Saluran', 'users', d?.summary?.customerCount || '')}
        ${navTab('risk', 'Manajemen Resiko', 'shield', d?.risk ? (d.risk.shortIntervalCount + d.risk.nearbyPairCount) : '')}
        ${navTab('map', 'Peta Persebaran', 'map', d?.mapCustomers?.length || '')}
      </nav>
      <div class="sidebar-bottom" style="margin-top:auto">
        <span class="status-light" style="background:#22d3ee"></span>
        <div><strong>Divisi PPP</strong><small>BULOG KC Bojonegoro</small></div>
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
          <b>Penyaluran SPHP Beras</b>
        </div>
        <div class="topbar-right">
          ${themeToggleButton('theme-toggle-btn dash-theme-btn')}
          <button class="btn small print-top-btn" data-action="print">${icon('printer')} Cetak / PDF</button>
          <span class="local-badge">${icon('terminal')} ${d?.mode === 'gsheets_live' ? 'LIVE' : 'LOCAL'}</span>
          <span class="year-badge">2026</span>
          <span class="avatar" title="${h(authState.user?.name || 'Pengguna')}">${h(initials)}</span>
          <button class="btn small ghost" data-action="logout">${icon('x')} Keluar</button>
        </div>
      </header>
      <main id="main-content">
        <section class="page-heading">
          <div>
            <div class="eyebrow">DIVISI PPP · STABILISASI PASOKAN &amp; HARGA PANGAN</div>
            <h1>Monitoring Penyaluran SPHP Beras 2026</h1>
            <p>Pemantauan realisasi per kabupaten, saluran penjualan, tren harian/bulanan, peringkat pelanggan, manajemen resiko, dan peta persebaran.</p>
          </div>
          <div class="heading-actions">
            ${unitSwitcher()}
            <button class="btn primary" data-action="refresh" ${isLoading ? 'disabled' : ''}>${icon('refresh', isLoading ? 'spinning' : '')}${isLoading ? 'Memuat…' : 'Muat Ulang'}</button>
          </div>
        </section>
        ${d ? `<div class="sync-strip">
          <div><span class="status-dot"></span><b>Pemantauan SPHP Aktif</b><span class="separator">/</span><span>Periode ${h(d.periodStart || '2026-01-01')} s/d ${h(d.periodEnd || '2026-12-28')}</span></div>
          <div>${icon('clock')}<span>${(d.summary?.txCount || 0).toLocaleString('id-ID')} transaksi · ${(d.summary?.customerCount || 0).toLocaleString('id-ID')} pelanggan</span><span class="sync-full">Dimuat ${h(date(d.updatedAt, true))}</span></div>
        </div>` : ''}
        ${loadError ? `<div class="notice error">${icon('alert')}<div><strong>Gagal memuat data Divisi PPP</strong><p>${h(loadError)}</p></div></div>` : ''}
        ${content}
      </main>
      <footer class="footer">
        <span>Divisi PPP · Perum BULOG KC Bojonegoro</span>
        <span>Dashboard Monitoring SPHP Beras 2026</span>
      </footer>
    </div>
  </div>`;
}

function mountPppMap(d) {
  const host = document.getElementById('ppp-map-host');
  if (!host || !d) return;
  const pts = (d.mapCustomers || []).filter(c => {
    if (state.mapRegion !== 'all' && c.region !== state.mapRegion) return false;
    if (state.mapChannel !== 'all' && c.channel !== state.mapChannel) return false;
    if (state.mapOnlyRisk && !c.hasShortInterval && !c.hasNearby) return false;
    return true;
  });

  host.innerHTML = `<div class="map-tiles"></div><div class="map-markers"></div><div class="map-popup" hidden></div><div class="map-controls"><button type="button" data-map-ctrl="in" aria-label="Perbesar">+</button><button type="button" data-map-ctrl="out" aria-label="Perkecil">−</button><button type="button" data-map-ctrl="fit" aria-label="Reset">${icon('expand')}</button></div><div class="map-count">${pts.length} titik pelanggan</div><div class="map-attribution"><span>SPHP Map</span> · © OpenStreetMap contributors</div>`;
  const tilePane = host.querySelector('.map-tiles');
  const markerPane = host.querySelector('.map-markers');
  const popup = host.querySelector('.map-popup');
  const tiles = new Map();

  let zoom = 10;
  let center = { latitude: -7.12, longitude: 112.05 };
  if (pts.length) {
    const avgLat = pts.reduce((s, p) => s + p.lat, 0) / pts.length;
    const avgLng = pts.reduce((s, p) => s + p.lng, 0) / pts.length;
    center = { latitude: avgLat, longitude: avgLng };
  }

  const pins = pts.map(p => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `ppp-pin ${p.hasShortInterval || p.hasNearby ? 'risk' : p.isPasar ? 'pasar' : ''}`;
    btn.title = `${p.name} (${p.region})`;
    btn.addEventListener('click', ev => {
      ev.stopPropagation();
      pins.forEach(x => x.classList.remove('selected'));
      btn.classList.add('selected');
      const riskTags = [];
      if (p.hasShortInterval) riskTags.push('Jeda < 2 hari');
      if (p.hasNearby) riskTags.push('Lokasi berdekatan');
      popup.innerHTML = `<button type="button" class="icon-btn" data-map-close style="position:absolute;top:8px;right:8px" aria-label="Tutup">${icon('x')}</button>
        <div class="popup-head"><div><span class="badge ${riskTags.length ? 'red' : 'blue'}">${h(p.channel)}</span><h3>${h(p.name)}</h3><small>${h(p.id)} · ${h(p.region)} · ${h(p.zona)}</small></div></div>
        <p style="font-size:11px;margin:6px 0">${h(p.address || '-')}</p>
        <div class="popup-metrics"><div><span>Realisasi</span><b>${number(p.totalKg, state.unit)} ${state.unit}</b></div><div><span>Transaksi</span><b>${p.txCount} tx</b></div></div>
        ${riskTags.length ? `<div style="margin-top:6px;font-size:10px;color:#dc2626;font-weight:600">Catatan Resiko: ${h(riskTags.join(' & '))}</div>` : ''}`;
      popup.hidden = false;
    });
    markerPane.append(btn);
    return btn;
  });

  const draw = () => {
    const w = host.clientWidth || 800;
    const hgt = host.clientHeight || 500;
    const cPx = project(center.latitude, center.longitude, zoom);
    const tlX = cPx.x - w / 2;
    const tlY = cPx.y - hgt / 2;
    const minTx = Math.floor(tlX / 256);
    const maxTx = Math.floor((tlX + w) / 256);
    const minTy = Math.floor(tlY / 256);
    const maxTy = Math.floor((tlY + hgt) / 256);
    const maxIdx = 2 ** zoom;

    const keep = new Set();
    for (let tx = minTx; tx <= maxTx; tx++) {
      for (let ty = minTy; ty <= maxTy; ty++) {
        if (ty < 0 || ty >= maxIdx) continue;
        const wx = ((tx % maxIdx) + maxIdx) % maxIdx;
        const key = `${zoom}/${wx}/${ty}`;
        keep.add(key);
        let img = tiles.get(key);
        if (!img) {
          img = document.createElement('img');
          img.className = 'map-tile';
          img.alt = '';
          img.src = `https://tile.openstreetmap.org/${zoom}/${wx}/${ty}.png`;
          tiles.set(key, img);
          tilePane.append(img);
        }
        img.style.transform = `translate(${Math.round(tx * 256 - tlX)}px, ${Math.round(ty * 256 - tlY)}px)`;
      }
    }
    for (const [k, img] of tiles.entries()) {
      if (!keep.has(k)) { img.remove(); tiles.delete(k); }
    }

    pts.forEach((p, idx) => {
      const pt = project(p.lat, p.lng, zoom);
      const x = pt.x - tlX;
      const y = pt.y - tlY;
      const pin = pins[idx];
      if (x < -20 || y < -20 || x > w + 20 || y > hgt + 20) {
        pin.style.display = 'none';
      } else {
        pin.style.display = '';
        pin.style.left = `${x.toFixed(1)}px`;
        pin.style.top = `${y.toFixed(1)}px`;
      }
    });
  };

  let drag = null;
  host.addEventListener('pointerdown', ev => {
    if (ev.target.closest('button,.map-popup')) return;
    drag = { x: ev.clientX, y: ev.clientY, c: project(center.latitude, center.longitude, zoom) };
    host.setPointerCapture(ev.pointerId);
  });
  host.addEventListener('pointermove', ev => {
    if (!drag) return;
    center = unproject(drag.c.x - (ev.clientX - drag.x), drag.c.y - (ev.clientY - drag.y), zoom);
    draw();
  });
  host.addEventListener('pointerup', ev => { drag = null; if (host.hasPointerCapture(ev.pointerId)) host.releasePointerCapture(ev.pointerId); });
  host.addEventListener('click', ev => {
    const ctrl = ev.target.closest('[data-map-ctrl]');
    if (ctrl) {
      const act = ctrl.dataset.mapCtrl;
      if (act === 'in') zoom = Math.min(17, zoom + 1);
      else if (act === 'out') zoom = Math.max(7, zoom - 1);
      else zoom = 10;
      draw();
      return;
    }
    if (ev.target.closest('[data-map-close]')) popup.hidden = true;
  });
  requestAnimationFrame(draw);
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

  const d = apiPayload?.data || null;
  const body = isLoading && !d
    ? `<div class="welcome-empty"><span class="spinner"></span><h1>Membaca data SPHP Beras…</h1></div>`
    : pppDashboardView(d, state, state.unit);

  app.innerHTML = layout(body, d);
  document.title = 'Penyaluran SPHP · Dashboard BULOG Bojonegoro';

  if (state.tab === 'map' && d) mountPppMap(d);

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
  if (!silent) { isLoading = true; loadError = ''; render(); }
  try {
    const res = await fetch(`/api/ppp${force ? '?refresh=1' : ''}`, { cache: 'no-store' });
    const json = await res.json();
    if (!res.ok || !json.ok) throw new Error(json.error || 'Gagal memuat data SPHP.');
    const changed = !apiPayload || json.data?.contentHash !== apiPayload.data?.contentHash;
    apiPayload = json;
    if (silent && changed) render();
  } catch (e) {
    if (!silent) loadError = e.message;
  } finally {
    if (!silent) { isLoading = false; render(); }
  }
}

app.addEventListener('click', async ev => {
  const btn = ev.target.closest('[data-action]');
  if (!btn) return;
  const action = btn.dataset.action;
  if (action === 'menu') { document.body.classList.toggle('menu-open'); return; }
  if (action === 'toggle-theme') { toggleTheme(); render(); return; }
  if (action === 'print') { window.print(); return; }
  if (action === 'unit') { state.unit = btn.dataset.unit === 'ton' ? 'ton' : 'kg'; localStorage.setItem('gkp-unit', state.unit); render(); return; }
  if (action === 'ppp-tab') { state.tab = btn.dataset.tab || 'overview'; document.body.classList.remove('menu-open'); render(); return; }
  if (action === 'risk-tab') { state.riskTab = btn.dataset.tab || 'interval'; state.riskPage = 1; render(); return; }
  if (action === 'risk-prev') { state.riskPage = Math.max(1, state.riskPage - 1); render(); return; }
  if (action === 'risk-next') { state.riskPage += 1; render(); return; }
  if (action === 'refresh') { await loadData(true); return; }
  if (action === 'logout') { await fetch('/api/auth/logout', { method: 'POST' }); authState.authenticated = false; authState.user = null; render(); return; }
});

app.addEventListener('input', ev => {
  if (ev.target.id === 'ppp-risk-search') { state.riskSearch = ev.target.value; state.riskPage = 1; render(); }
});

app.addEventListener('change', ev => {
  if (ev.target.id === 'ppp-region-filter') { state.region = ev.target.value; render(); }
  else if (ev.target.id === 'ppp-trend-month') { state.trendMonth = ev.target.value; render(); }
  else if (ev.target.id === 'ppp-channel-select') { state.selectedChannel = ev.target.value; render(); }
  else if (ev.target.id === 'ppp-risk-radius') { state.riskRadius = Number(ev.target.value); state.riskPage = 1; render(); }
  else if (ev.target.id === 'ppp-map-region') { state.mapRegion = ev.target.value; render(); }
  else if (ev.target.id === 'ppp-map-channel') { state.mapChannel = ev.target.value; render(); }
  else if (ev.target.id === 'ppp-map-risk') { state.mapOnlyRisk = ev.target.checked; render(); }
});

app.addEventListener('submit', async ev => {
  if (ev.target.id !== 'login-form') return;
  ev.preventDefault();
  const username = document.getElementById('login-username')?.value?.trim() || '';
  const password = document.getElementById('login-password')?.value || '';
  authState.loginUser = username; authState.loginBusy = true; authState.loginError = ''; render();
  try {
    const res = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) });
    const data = await res.json();
    if (!res.ok || !data.authenticated) throw new Error(data.error || 'Login gagal.');
    authState.authenticated = true; authState.user = data.user; authState.loginBusy = false;
    await loadData(false);
  } catch (e) {
    authState.loginError = e.message; authState.loginBusy = false; render();
  }
});

checkAuth();

setInterval(() => {
  if (!authState.authenticated || document.hidden || isLoading) return;
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'SELECT') return;
  loadData(false, true);
}, 30000);
