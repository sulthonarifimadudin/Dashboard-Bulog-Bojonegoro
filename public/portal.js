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

export function portalHomeView({ user, portal, search = '', divisionFilter = 'all' }, esc) {
  const divisions = portal?.divisions || [];
  const q = search.trim().toLowerCase();
  const totalProcesses = divisions.reduce((acc, d) => acc + (d.processes?.length || 0), 0);
  const activeProcesses = divisions.reduce((acc, d) => acc + (d.processes || []).filter((p) => p.status === 'active').length, 0);
  const plannedProcesses = totalProcesses - activeProcesses;

  const visibleDivisions = divisions
    .filter((div) => divisionFilter === 'all' || div.id === divisionFilter)
    .map((div) => {
      const procs = (div.processes || []).filter((p) => {
        if (!q) return true;
        return `${div.name} ${div.short || ''} ${div.description} ${p.name} ${p.description}`.toLowerCase().includes(q);
      });
      return { ...div, processes: procs };
    })
    .filter((div) => !q || div.processes.length > 0 || div.name.toLowerCase().includes(q));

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
          <div class="portal-hero-metrics">
            <div class="portal-hero-metric">
              <strong>${divisions.length}</strong>
              <span>Divisi</span>
            </div>
            <div class="portal-hero-metric is-live">
              <strong>${activeProcesses}</strong>
              <span>Aktif</span>
            </div>
            <div class="portal-hero-metric">
              <strong>${plannedProcesses}</strong>
              <span>Rencana</span>
            </div>
          </div>
        </div>
      </section>

      <section class="portal-toolbar-bar" aria-label="Pencarian dan Filter Divisi">
        <label class="portal-search-wrap">
          ${svg('<circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>', 'p-ico sm')}
          <input id="portalSearch" class="portal-search-input" type="search" placeholder="Cari divisi atau modul..." value="${esc(search)}" autocomplete="off">
          ${q ? `<button type="button" class="portal-search-clear" data-portal-clear aria-label="Hapus pencarian">×</button>` : ''}
        </label>
        <div class="portal-pills" role="tablist" aria-label="Filter Divisi">
          <button type="button" class="portal-pill ${divisionFilter === 'all' ? 'active' : ''}" data-div-filter="all">Semua</button>
          ${divisions.map((d) => {
            const meta = DIV_META[d.id] || DIV_META.operasi;
            return `<button type="button" class="portal-pill ${divisionFilter === d.id ? 'active' : ''}" data-div-filter="${esc(d.id)}">
              <i class="pill-dot" style="background:${meta.accent}"></i>${esc(d.name.replace(/^Divisi\s+/i, ''))}
            </button>`;
          }).join('')}
        </div>
      </section>

      <section class="portal-grid">
        ${visibleDivisions.length ? visibleDivisions.map((div) => {
          const meta = DIV_META[div.id] || DIV_META.operasi;
          const hasLive = (div.processes || []).some((p) => p.status === 'active');
          return `
          <article class="division-card ${hasLive ? 'has-live' : ''}" data-division="${esc(div.id)}" style="--div-accent:${meta.accent};--div-soft:${meta.accentSoft};--div-border:${meta.accentBorder}">
            <div class="division-card-accent"></div>
            <div class="division-head">
              <div class="division-icon-box" title="${esc(div.short || 'DIV')}">
                ${svg(meta.icon, 'p-ico')}
              </div>
              <div class="division-head-text">
                <h3>${esc(div.name)}</h3>
                <p>${esc(div.description)}</p>
              </div>
            </div>

            <div class="process-list">
              ${(div.processes || []).map((proc) => proc.status === 'active' ? `
                <a class="process-item active" href="${esc(proc.route || '#/dashboard')}">
                  <div class="process-info">
                    <div class="process-title-row">
                      <strong>${esc(proc.name)}</strong>
                      <span class="process-badge live"><i class="live-dot sm"></i>Aktif</span>
                    </div>
                  </div>
                  <span class="process-open-btn">Buka ${svg('<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>', 'p-ico xs')}</span>
                </a>
              ` : `
                <div class="process-item planned" aria-disabled="true">
                  <div class="process-info">
                    <strong>${esc(proc.name)}</strong>
                  </div>
                  <span class="process-badge soon">Segera</span>
                </div>
              `).join('')}
            </div>
          </article>`;
        }).join('') : `
        <div class="portal-empty-card">
          <strong>Tidak ada divisi atau modul yang cocok</strong>
          <p>Coba ubah kata kunci pencarian atau pilih filter divisi lainnya.</p>
          <button type="button" class="portal-reset-btn" data-portal-reset>Tampilkan Semua</button>
        </div>`}
      </section>
    </main>

    <footer class="portal-footer">
      <div class="portal-footer-inner">
        <span><b>Perum BULOG</b> · Portal Dashboard Operasional · 2026</span>
        <span>Kantor Cabang Bojonegoro</span>
      </div>
    </footer>
  </div>`;
}
