import { themeToggleButton } from './lib.js';

const DIV_META = {
  operasi: {
    accent: '#184e8e',
    accentSoft: '#eaf2fc',
    accentBorder: '#c5daf4',
    icon: '<path d="M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41"/>'
  },
  pengadaan: {
    accent: '#157a48',
    accentSoft: '#e8f7ef',
    accentBorder: '#bde5cf',
    icon: '<path d="M3 7 12 2l9 5v10l-9 5-9-5Z"/><path d="M3 7l9 5 9-5M12 12v10"/>'
  },
  ppp: {
    accent: '#0e7490',
    accentSoft: '#e6f6fa',
    accentBorder: '#b7e3ee',
    icon: '<path d="M3 3v18h18"/><path d="m7 14 4-4 3 3 5-6"/>'
  },
  ppu: {
    accent: '#c27803',
    accentSoft: '#fff6e4',
    accentBorder: '#f5d99e',
    icon: '<path d="M4 10h16v10H4z"/><path d="M3 10l2-5h14l2 5"/><path d="M9 20v-6h6v6"/>'
  },
  akuntansi: {
    accent: '#6d43a8',
    accentSoft: '#f3edfb',
    accentBorder: '#d7c4f0',
    icon: '<path d="M6 2h12v20H6z"/><path d="M9 6h6M9 10h6M9 14h2M13 14h2M9 18h2M13 18h2"/>'
  },
  minku: {
    accent: '#335c81',
    accentSoft: '#ecf2f8',
    accentBorder: '#c5d6e8',
    icon: '<path d="M12 3l8 3v6c0 5-8 10-8 10S4 17 4 12V6z"/><path d="m9 12 2 2 4-4"/>'
  }
};

const PROC_ICON = {
  'gkp-monitor': '<path d="M12 22V2"/><path d="M12 10C6 10 4 6 4 3c6 0 8 4 8 7"/><path d="M12 17c-6 0-8-4-8-7 6 0 8 4 8 7"/><path d="M12 14c6 0 8-4 8-7-6 0-8 4-8 7"/><path d="M12 21c6 0 8-4 8-7-6 0-8 4-8 7"/>',
  'rebag-monitor': '<path d="M3 7 12 2l9 5v10l-9 5-9-5Z"/><path d="M3 7l9 5 9-5"/><path d="M12 12v10"/><path d="M7 4l10 6"/>',
  'ops-reproses': '<path d="M21 7v5h-5"/><path d="M3 17v-5h5"/><path d="M5.6 9A8 8 0 0 1 20 12"/><path d="M18.4 15A8 8 0 0 1 4 12"/>'
};

function svg(paths, cls = 'p-ico') {
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
}

function greetingLabel() {
  const hour = new Date().getHours();
  if (hour < 11) return 'Selamat Pagi';
  if (hour < 15) return 'Selamat Siang';
  if (hour < 18) return 'Selamat Sore';
  return 'Selamat Malam';
}

function todayLabel() {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }).format(new Date());
  } catch {
    return '2026';
  }
}

export function loginView({ username = '', error = '', busy = false }, esc) {
  return `
  <div class="auth-shell">
    ${themeToggleButton('theme-toggle-btn auth-theme-toggle')}
    <div class="auth-split">
      <div class="auth-card">
        <div class="auth-panel-head">
          <h2>Selamat Datang</h2>
        </div>
        ${error ? `<div class="auth-error" role="alert">${esc(error)}</div>` : ''}
        <form id="loginForm" class="auth-form">
          <label class="auth-field">
            <span>Username</span>
            <input id="loginUser" name="username" type="text" autocomplete="username" placeholder="Masukkan username" value="${esc(username)}" required>
          </label>
          <div class="auth-field">
            <label for="loginPass">Kata Sandi</label>
            <div class="auth-pass-wrap">
              <input id="loginPass" name="password" type="password" autocomplete="current-password" placeholder="Masukkan kata sandi" required>
              <button type="button" class="auth-pass-toggle" data-action="toggle-password" aria-label="Tampilkan kata sandi" aria-pressed="false" title="Tampilkan kata sandi">
                <svg class="p-ico sm eye-open" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>
                <svg class="p-ico sm eye-closed" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c6.5 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3.5 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" x2="22" y1="2" y2="22"/></svg>
              </button>
            </div>
          </div>
          <button type="submit" class="btn primary auth-submit" ${busy ? 'disabled' : ''}>${busy ? 'Memeriksa...' : 'Masuk ke Portal'}</button>
        </form>
      </div>
      <section class="auth-hero">
        <img src="/bulog-logo-outlined.png" alt="Perum BULOG" class="auth-logo-outlined">
        <h1><span>DASHBOARD</span>Bulog Bojonegoro</h1>
        <p>Pusat pemantauan rekapitulasi data, realisasi, dan perkembangan kinerja operasional di setiap divisi secara terpadu dan real-time.</p>
      </section>
    </div>
  </div>`;
}

export function portalHomeView({ user, portal, summary = {}, isCloud = false, isDeveloper = false, loading = false, error = '', search = '', divisionFilter = 'all', statusFilter = 'all', showPlanned = true }, esc) {
  const divisions = portal?.divisions || [];
  const q = search.trim().toLowerCase();
  const totalProcesses = divisions.reduce((acc, d) => acc + (d.processes?.length || 0), 0);
  const activeProcesses = divisions.reduce((acc, d) => acc + (d.processes || []).filter((p) => p.status === 'active').length, 0);
  const plannedProcesses = totalProcesses - activeProcesses;
  const isDefaultAllView = divisionFilter === 'all' && statusFilter === 'all' && !q;
  const isInitialLoading = !portal && loading;
  const isInitialError = !portal && Boolean(error);

  const visibleDivisions = divisions
    .filter((div) => divisionFilter === 'all' || div.id === divisionFilter)
    .map((div) => {
      const procs = (div.processes || []).filter((p) => {
        if (statusFilter === 'active' && p.status !== 'active') return false;
        if (statusFilter === 'planned' && p.status === 'active') return false;
        if (!q) return true;
        return `${div.name} ${div.short || ''} ${div.description} ${p.name} ${p.description || ''} ${p.badge || ''}`.toLowerCase().includes(q);
      });
      return { ...div, processes: procs };
    })
    .filter((div) => {
      if (statusFilter !== 'all') return div.processes.length > 0;
      return !q || div.processes.length > 0 || div.name.toLowerCase().includes(q);
    });

  const activeDivisions = visibleDivisions.filter((div) => (div.processes || []).some((p) => p.status === 'active'));
  const plannedDivisions = visibleDivisions.filter((div) => !(div.processes || []).some((p) => p.status === 'active'));

  const renderDivisionCard = (div, featured = false) => {
    const meta = DIV_META[div.id] || DIV_META.operasi;
    const activeCount = (div.processes || []).filter((p) => p.status === 'active').length;
    const totalCount = (div.processes || []).length;
    const hasLive = activeCount > 0;
    return `
    <article class="division-card ${hasLive ? 'has-live' : ''} ${featured ? 'is-featured' : ''}" data-division="${esc(div.id)}" style="--div-accent:${meta.accent};--div-soft:${meta.accentSoft};--div-border:${meta.accentBorder}">
      <div class="division-card-accent"></div>
      <div class="division-head" title="${esc(div.description || div.name)}">
        <div class="division-icon-box" title="${esc(div.short || 'DIV')}">
          ${svg(meta.icon, 'p-ico')}
        </div>
        <div class="division-head-text">
          <h3>${esc(div.name)}</h3>
        </div>
        <span class="division-count-pill ${hasLive ? 'is-live' : ''}">
          ${hasLive ? `${activeCount} Aktif` : `${totalCount} Segera`}
        </span>
      </div>

      <div class="process-list ${featured ? 'process-list-featured' : ''}">
        ${(div.processes || []).map((proc) => proc.status === 'active' ? `
          <a class="process-item active" href="${esc(proc.route || '#/dashboard')}" title="${esc(proc.description || proc.name)}">
            <div class="process-top-row">
              <span class="process-mod-ico">${svg(PROC_ICON[proc.id] || meta.icon, 'p-ico sm')}</span>
              <div class="process-info">
                <strong>${esc(proc.name)}</strong>
                <div class="process-meta-row">
                  <span class="process-badge live"><i class="live-dot sm"></i>Aktif</span>
                  ${summary[proc.id] ? `<span class="process-meta-tag is-summary">${esc(summary[proc.id])}</span>` : (proc.badge ? `<span class="process-meta-tag">${esc(proc.badge)}</span>` : '')}
                </div>
              </div>
            </div>
            <span class="process-open-btn">Buka ${svg('<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>', 'p-ico xs')}</span>
          </a>
        ` : `
          <button type="button" class="process-item planned" data-planned-name="${esc(proc.name)}" title="${esc(proc.description || proc.name)}">
            <div class="process-planned-left">
              <span class="process-planned-ico">${svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', 'p-ico xs')}</span>
              <div class="process-info">
                <strong>${esc(proc.name)}</strong>
              </div>
            </div>
            <span class="process-badge soon">Segera</span>
          </button>
        `).join('')}
      </div>
    </article>`;
  };

  const initials = (user?.name || user?.username || 'BL')
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() || '')
    .join('') || 'BL';

  return `
  <div class="portal-shell">
    <header class="portal-topbar">
      <div class="portal-topbar-inner">
        <div class="portal-brand">
          <div class="portal-logo-wrap"><img src="/bulog-logo-outlined.png" alt="Perum BULOG" class="portal-logo-img"></div>
          <div class="portal-brand-sep"></div>
          <div>
            <div class="portal-kicker">PERUM BULOG · MENU UTAMA</div>
            <h1>${esc(portal?.title || 'Portal Dashboard Operasional BULOG')}</h1>
          </div>
        </div>
        <div class="portal-userbar">
          <div class="portal-date-pill">
            ${svg('<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>', 'p-ico sm')}
            <span>${esc(todayLabel())}</span>
          </div>
          ${themeToggleButton('theme-toggle-btn portal-theme-btn')}
          <div class="portal-user-chip">
            <span class="portal-avatar">${esc(initials)}</span>
            <div>
              <b>${esc(user?.name || user?.username || 'Pengguna')}</b>
              <small>${esc(user?.role || 'Operator')}</small>
            </div>
          </div>
          <button id="logoutBtn" type="button" class="portal-logout-btn" title="Keluar dari Portal">
            ${svg('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>', 'p-ico sm')}
            <span>Keluar</span>
          </button>
        </div>
      </div>
    </header>

    <main class="portal-main">
      <section class="portal-hero-banner">
        <div class="portal-hero-row">
          <div class="portal-hero-copy">
            <div class="portal-greeting-pill">
              <span class="portal-pulse-gold"></span>
              <span>${esc(greetingLabel())}, <b>${esc(user?.name || user?.username || 'Pengguna')}</b></span>
            </div>
            <h2>Pilih Divisi &amp; Proses Bisnis</h2>
            <p>${esc(portal?.subtitle || 'Pusat kendali terintegrasi lintas divisi dan proses bisnis.')}</p>
          </div>
          <div class="portal-hero-metrics" role="group" aria-label="Ringkasan status modul">
            <button type="button" class="portal-hero-metric ${statusFilter === 'all' && divisionFilter === 'all' ? 'is-selected' : ''}" data-portal-status="all" title="Tampilkan semua divisi &amp; modul">
              <strong>${isInitialLoading ? '—' : divisions.length}</strong>
              <span>Divisi</span>
            </button>
            <button type="button" class="portal-hero-metric is-live ${statusFilter === 'active' ? 'is-selected' : ''}" data-portal-status="active" title="Filter hanya modul aktif">
              <strong>${isInitialLoading ? '—' : activeProcesses}</strong>
              <span>Aktif</span>
            </button>
            <button type="button" class="portal-hero-metric ${statusFilter === 'planned' ? 'is-selected' : ''}" data-portal-status="planned" title="Filter modul dalam pengembangan">
              <strong>${isInitialLoading ? '—' : plannedProcesses}</strong>
              <span>Rencana</span>
            </button>
          </div>
        </div>
      </section>

      <section class="portal-toolbar-bar" aria-label="Pencarian dan Filter Divisi">
        <label class="portal-search-wrap">
          ${svg('<circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>', 'p-ico sm')}
          <input id="portalSearch" class="portal-search-input" type="search" placeholder="Cari divisi atau modul..." value="${esc(search)}" autocomplete="off">
          ${q ? `<button type="button" class="portal-search-clear" data-portal-clear aria-label="Hapus pencarian">×</button>` : '<kbd class="portal-kbd" title="Tekan / untuk mencari">/</kbd>'}
        </label>
        <div class="portal-pills" role="tablist" aria-label="Filter Divisi">
          <button type="button" role="tab" aria-selected="${divisionFilter === 'all' && statusFilter === 'all' ? 'true' : 'false'}" class="portal-pill ${divisionFilter === 'all' && statusFilter === 'all' ? 'active' : ''}" data-div-filter="all">Semua</button>
          <button type="button" role="tab" aria-selected="${statusFilter === 'active' ? 'true' : 'false'}" class="portal-pill portal-pill-live ${statusFilter === 'active' ? 'active' : ''}" data-portal-status="active">
            <i class="live-dot sm"></i>Aktif (${isInitialLoading ? '…' : activeProcesses})
          </button>
          ${divisions.map((d) => {
            const meta = DIV_META[d.id] || DIV_META.operasi;
            const selected = divisionFilter === d.id;
            return `<button type="button" role="tab" aria-selected="${selected ? 'true' : 'false'}" class="portal-pill ${selected ? 'active' : ''}" data-div-filter="${esc(d.id)}">
              <i class="pill-dot" style="background:${meta.accent}"></i>${esc(d.name.replace(/^Divisi\s+/i, ''))}
            </button>`;
          }).join('')}
        </div>
      </section>

      ${isInitialLoading ? `
      <section class="portal-skeleton-grid" aria-busy="true" aria-label="Memuat daftar modul">
        <div class="portal-skeleton-card is-wide"></div>
        <div class="portal-skeleton-card"></div>
        <div class="portal-skeleton-card"></div>
        <div class="portal-skeleton-card"></div>
      </section>
      ` : isInitialError ? `
      <section class="portal-empty-card portal-error-card" role="alert">
        <strong>Koneksi sedang lambat atau terputus</strong>
        <p>${esc(error)}</p>
        <button type="button" class="portal-reset-btn" data-action="retry-portal">Muat Ulang Portal</button>
      </section>
      ` : isDefaultAllView ? `
      <section class="portal-featured-stack" aria-label="Divisi dan Modul Aktif">
        ${activeDivisions.map((div) => renderDivisionCard(div, true)).join('')}
      </section>

      ${plannedDivisions.length ? `
      <section class="portal-planned-section" aria-label="Divisi Dalam Pengembangan">
        <div class="portal-section-bar">
          <div class="portal-section-title">
            <h3>Divisi Lainnya</h3>
            <span class="portal-section-pill">${plannedDivisions.length} Divisi · Segera</span>
          </div>
          <button type="button" class="portal-collapse-btn" data-portal-toggle-planned aria-expanded="${showPlanned ? 'true' : 'false'}">
            ${showPlanned ? 'Sembunyikan' : 'Tampilkan'} ${svg(showPlanned ? '<path d="m18 15-6-6-6 6"/>' : '<path d="m6 9 6 6 6-6"/>', 'p-ico xs')}
          </button>
        </div>
        ${showPlanned ? `<div class="portal-grid">${plannedDivisions.map((div) => renderDivisionCard(div, false)).join('')}</div>` : ''}
      </section>` : ''}
      ` : `
      <div class="portal-filter-status">
        <span>Menampilkan <b>${visibleDivisions.length}</b> divisi (${visibleDivisions.reduce((acc, d) => acc + (d.processes?.length || 0), 0)} modul)</span>
        <button type="button" class="portal-inline-reset" data-portal-reset>Reset filter</button>
      </div>
      <section class="portal-grid">
        ${visibleDivisions.length ? visibleDivisions.map((div) => renderDivisionCard(div, false)).join('') : `
        <div class="portal-empty-card">
          <strong>Tidak ada divisi atau modul yang cocok</strong>
          <p>Coba ubah kata kunci pencarian atau pilih filter divisi lainnya.</p>
          <button type="button" class="portal-reset-btn" data-portal-reset>Tampilkan Semua</button>
        </div>`}
      </section>`}
    </main>

    <footer class="portal-footer">
      <div class="portal-footer-inner">
        <span><b>Perum BULOG</b> · Portal Dashboard Operasional · 2026</span>
        <span class="portal-footer-right">
          ${isDeveloper ? `<a href="#/dev-audit" class="portal-dev-link" title="Konsol Kualitas Data &amp; Sumber (Ctrl+Shift+D)">Konsol Developer</a>` : ''}
          Kantor Cabang Bojonegoro <span class="portal-env-badge">${isCloud ? 'CLOUD' : 'LOCAL'}</span>
        </span>
      </div>
    </footer>
  </div>`;
}
