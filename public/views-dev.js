import { h, icon, number, date, badge, empty, sourceRef, themeToggleButton } from './lib.js';

const envExample = `DATA_SOURCE=google_sheets
PORT=5173
SYNC_INTERVAL_SECONDS=60
GOOGLE_APPLICATION_CREDENTIALS=./secrets/google-service-account.json
GOOGLE_SHEET_WETTY_ID=ID_FILE_WETTY
GOOGLE_SHEET_MAKLOON_ID=ID_FILE_MAKLOON
ENABLE_DETAIL_CHECKS=true
DEV_ACCESS_KEY=bulog-dev-2026`;

export function devUnlockView({ error = '', busy = false, user = null } = {}) {
  return `
  <div class="portal-shell dev-unlock-shell">
    <header class="portal-topbar">
      <div class="portal-topbar-inner">
        <div class="portal-brand">
          <div class="portal-logo-wrap"><img src="/bulog-logo-outlined.png" alt="Perum BULOG" class="portal-logo-img"></div>
          <div class="portal-brand-sep"></div>
          <div>
            <div class="portal-kicker">AKSES TERBATAS · DEVELOPER</div>
            <h1>Konsol Kualitas Data &amp; Sumber</h1>
          </div>
        </div>
        <div class="portal-userbar">
          ${themeToggleButton('theme-toggle-btn portal-theme-btn')}
          <a href="#/home" class="portal-logout-btn">${icon('back')}<span>Menu Utama</span></a>
        </div>
      </div>
    </header>
    <main class="portal-main dev-unlock-main">
      <section class="panel dev-pin-card">
        <div class="dev-pin-icon">${icon('shield')}</div>
        <h2>Verifikasi PIN Developer</h2>
        <p>Halaman ini berisi konfigurasi sumber spreadsheet, log ETL, dan audit data lintas divisi. Masukkan PIN Developer untuk melanjutkan${user?.username ? ` (login saat ini: <b>${h(user.username)}</b>)` : ''}.</p>
        ${error ? `<div class="auth-error" role="alert">${h(error)}</div>` : ''}
        <form id="devUnlockForm" class="dev-pin-form">
          <input id="devPinInput" type="password" placeholder="Masukkan PIN Developer" autocomplete="off" required>
          <button type="submit" class="btn primary" ${busy ? 'disabled' : ''}>${busy ? 'Memeriksa…' : 'Buka Konsol Developer'}</button>
        </form>
        <small class="dev-pin-note">Kembali ke <a href="#/home">Menu Utama</a> jika Anda tidak memiliki akses developer.</small>
      </section>
    </main>
  </div>`;
}

function renderGkpSection(gkp, state, helpers) {
  const { syncButton, action, isChecking, sheetCheck } = helpers;
  const ds = gkp?.dataset;
  const rt = gkp?.runtime || {};
  const conn = gkp?.connection || {};
  const sub = state.devGkpTab || 'quality';

  if (!ds) {
    return `<div class="panel"><div class="panel-heading"><div><h3>Proses 1 · Pengolahan &amp; Rendemen GKP 2026</h3><p>Snapshot GKP belum tersedia.</p></div>${syncButton()}</div></div>`;
  }

  const severityNames = { all: 'Semua catatan', blocker: 'Sumber belum ada', warning: 'Perlu tinjau', error: 'Error nilai', info: 'Informasi' };
  const issues = (ds.issues || []).filter(i => state.issueFilter === 'all' || i.severity === state.issueFilter);
  const pages = Math.max(1, Math.ceil(issues.length / 12));
  state.issuePage = Math.min(state.issuePage, pages);
  const coverage = [['K01', 'gkp_procured'], ['K02', 'gkp_milled'], ['K03', 'hgl_in'], ['K04', 'byproduct_in'], ['K05', 'bran_in'], ['K06', 'rice_in']];
  const runs = rt.runs || [];
  const labels = { published: 'Diperbarui', unchanged: 'Tidak berubah', failed: 'Gagal', running: 'Berjalan' };

  return `
  <section class="dev-process-block">
    <div class="dev-process-head">
      <div>
        <span class="dev-proc-kicker">PROSES 1 · DIVISI OPERASI</span>
        <h3>Pengolahan &amp; Rendemen GKP 2026</h3>
      </div>
      <div class="dev-subtabs" role="tablist">
        <button type="button" class="gkp-chip ${sub === 'quality' ? 'active' : ''}" data-action="dev-gkp-tab" data-tab="quality">Kualitas Data (${ds.issues?.length || 0})</button>
        <button type="button" class="gkp-chip ${sub === 'sources' ? 'active' : ''}" data-action="dev-gkp-tab" data-tab="sources">Sumber &amp; Koneksi</button>
      </div>
    </div>

    ${sub === 'quality' ? `
    <div class="quality-stats">
      <div>${icon('users')}<strong>${ds.partners.length}<small>/ 41</small></strong><span>Mitra sumber utama</span></div>
      <div>${icon('check')}<strong>${ds.checks.filter(c => c.match).length}<small>/ ${ds.checks.length}</small></strong><span>Total cocok dengan sumber</span></div>
      <div>${icon('file')}<strong>${ds.unresolved.length}</strong><span>Angka wajib belum dipetakan</span></div>
      <div>${icon('alert')}<strong>${ds.issues.filter(i => ['warning', 'error'].includes(i.severity)).length}</strong><span>Catatan perlu ditinjau</span></div>
    </div>
    <section class="panel">
      <div class="panel-heading"><div><h2>Cakupan metrik utama</h2><p>Status kelengkapan pembacaan data operasional dari spreadsheet sumber.</p></div>${badge(ds.unresolved.length ? 'Belum lengkap' : 'Lengkap', 'green')}</div>
      <div class="table-scroll"><table><thead><tr><th>Ketentuan</th><th>Informasi</th><th>Nilai tersedia</th><th>Status sumber</th></tr></thead><tbody>${coverage.map(([ref, key]) => `<tr><td><span class="code-label">${ref}</span></td><td><b>${h(ds.metrics[key]?.label || key)}</b><small class="block muted">${h(ds.metrics[key]?.subtitle || '')}</small></td><td>${ds.totals[key]?.validCount || 0}/41 mitra</td><td>${badge(ds.totals[key]?.complete ? 'Terbaca · sesuai sumber' : ds.totals[key]?.validCount ? 'Parsial' : 'Sumber belum dipetakan', ds.totals[key]?.complete ? 'green' : 'amber')}</td></tr>`).join('')}</tbody></table></div>
    </section>
    <section class="panel">
      <div class="panel-heading"><div><h2>Rekonsiliasi total</h2><p>Penjumlahan mitra dibandingkan langsung dengan sel TOTAL sumber. Satuan kg.</p></div></div>
      <div class="check-list">${ds.checks.map(c => `<div class="check-item"><span class="check-symbol ${c.match ? 'green' : 'amber'}">${icon(c.match ? 'check' : 'alert')}</span><div><b>${h(ds.metrics[c.metric]?.label || c.metric)}</b><small>${h(sourceRef(c.source))}</small></div><div class="check-values"><strong>${number(c.actual)} kg</strong><small>Sumber: ${number(c.expected)} kg</small></div>${badge(c.match ? 'Cocok' : 'Perlu tinjau', c.match ? 'green' : 'amber')}</div>`).join('')}</div>
    </section>
    <section class="panel">
      <div class="panel-heading"><div><h2>Catatan kualitas <span class="count-pill">${ds.issues.length}</span></h2><p>Perbedaan dicatat, tidak dibetulkan diam-diam.</p></div><select id="issue-filter" aria-label="Filter catatan kualitas">${Object.entries(severityNames).map(([key, label]) => `<option value="${key}" ${key === state.issueFilter ? 'selected' : ''}>${label}</option>`).join('')}</select></div>
      <div class="issues">${issues.slice((state.issuePage - 1) * 12, state.issuePage * 12).map(i => `<article class="issue-row"><span class="issue-symbol ${i.severity === 'error' ? 'red' : i.severity === 'info' ? 'blue' : 'amber'}">${icon(i.severity === 'info' ? 'info' : 'alert')}</span><div><div class="issue-heading"><b>${h(i.partnerId ? ds.partners.find(p => p.id === i.partnerId)?.name || 'Mitra' : 'Sumber data')}</b>${badge(severityNames[i.severity], i.severity === 'error' ? 'red' : i.severity === 'info' ? 'muted' : 'amber')}</div><p>${h(i.message)}</p>${i.sources.length ? `<small class="source-ref">${i.sources.map(s => h(sourceRef(s))).join(' · ')}</small>` : ''}</div>${i.partnerId ? `<a href="#/mitra/${i.partnerId}" class="icon-btn" aria-label="Lihat mitra">${icon('chevron')}</a>` : ''}</article>`).join('') || empty('Tidak ada catatan pada filter ini', 'Pilih filter lain untuk melihat temuan.')}</div>
      <div class="table-bottom"><span>${issues.length} catatan</span><div class="pagination">${action('issue-prev', 'Sebelumnya', '', 'btn small', state.issuePage <= 1 ? 'disabled' : '')}<span>${state.issuePage}/${pages}</span>${action('issue-next', 'Berikutnya', '', 'btn small', state.issuePage >= pages ? 'disabled' : '')}</div></div>
    </section>
    ` : `
    <div class="source-cards">${(ds.sources || []).map(s => `<section class="panel source-card"><span class="source-logo">${icon('file')}</span><div><div class="source-card-top"><h2>${h(s.id.toUpperCase())}</h2>${badge(ds.mode === 'excel' ? 'Excel lokal' : 'Google Sheets', 'green')}</div><p>${h(s.name)}</p><div class="source-card-stats"><span><b>${s.sheetCount}</b> tab tersedia</span><span><b>${new Set(s.ranges.map(r => r.sheet)).size}</b> tab dibaca</span></div></div></section>`).join('')}</div>
    <section class="panel"><div class="panel-heading"><div><h2>Peta sumber yang digunakan</h2><p>Rekap utama dan tab pembanding punya peran berbeda. Tidak dijumlahkan dua kali.</p></div></div><div class="table-scroll"><table><thead><tr><th>Peran</th><th>Workbook / tab</th><th>Range utama</th></tr></thead><tbody><tr><td><b>Pengadaan, pengolahan, HGL</b></td><td>WETTY · KERTAS KERJA GKP DONI</td><td class="source-ref">B6:B46 · E6:F46 · L6:V46</td></tr><tr><td><b>Bekatul masuk</b></td><td>WETTY · REKAP HASIL SAMPING</td><td class="source-ref">B5:AM45 · IN, SO, SISA STOK</td></tr><tr><td><b>Menir masuk</b></td><td>WETTY · REKAP HASIL SAMPING</td><td class="source-ref">B50:AM90 · IN, SO, SISA STOK</td></tr><tr><td><b>Pembanding HGL fisik</b></td><td>WETTY · Rekap Pemasukan per Mitra</td><td class="source-ref">B2:D42</td></tr><tr><td><b>Identitas &amp; total 41 mitra</b></td><td>MAKLOON · AI, AJ, AJP, …, 9B</td><td class="source-ref">C2 · C6 · K6 · Q6 · S6 · V6:W6</td></tr><tr><td><b>Biodata, kapasitas &amp; hyperlink lokasi</b></td><td>WETTY · Data Mitra (spasi akhir ditani)</td><td class="source-ref">A1:Y2000 · hanya baris bernama</td></tr><tr><td><b>Koordinat titik</b></td><td>16 koordinat sumber + 44 hasil resolver pengguna</td><td class="source-ref">config/locations.json · cache identitas + URL</td></tr><tr><td><b>Rendemen &amp; Realisasi Olah</b></td><td>Dihitung otomatis dari realisasi fisik masuk</td><td>${badge('Aktif · HGL & Hasil Samping', 'green')}</td></tr></tbody></table></div><div class="panel-note">${icon('file')} Mapping terperinci berada di <code>config/source-map.json</code> dan <code>config/optional-metrics.json</code>.</div></section>
    <section class="panel setup-panel"><div class="panel-heading"><div><h2>Koneksi Google Spreadsheet</h2><p>Koneksi dilakukan backend. Jangan menaruh private key di frontend atau GitHub.</p></div>${icon('link')}</div><div class="setup-grid"><div class="setup-steps"><div class="setup-step"><span>1</span><div><h3>Siapkan akses Google</h3><p>Di Google Cloud Console, aktifkan Google Sheets API dan service account.</p></div></div><div class="setup-step"><span>2</span><div><h3>Bagikan spreadsheet</h3><p>Share file WETTY &amp; MAKLOON ke service account sebagai <b>Viewer</b>.</p></div></div><div class="setup-step"><span>3</span><div><h3>Uji koneksi</h3><p>Gunakan tombol uji baca di sebelah kanan untuk memverifikasi kredensial.</p></div></div></div><div><div class="code-panel"><div><span>.env</span>${action('copy-env', 'Salin', 'copy', 'btn ghost small')}</div><pre>${h(envExample)}</pre></div><div class="connection-check"><h3>Kesiapan konfigurasi</h3>${[[conn.credentialExists, 'JSON service account tersedia'], [conn.wettyIdConfigured, 'ID spreadsheet WETTY terisi'], [conn.makloonIdConfigured, 'ID spreadsheet MAKLOON terisi']].map(([ok, label]) => `<div>${icon(ok ? 'check' : 'info', ok ? 'text-green' : 'text-amber')}<span>${label}</span>${badge(ok ? 'Ada' : 'Belum', ok ? 'green' : 'muted')}</div>`).join('')}${action('check-sheets', isChecking ? 'Menguji koneksi…' : 'Uji baca Google Sheets', 'link', 'btn', isChecking ? 'disabled' : '')}${sheetCheck ? `<div class="test-feedback" role="status">${h(sheetCheck)}</div>` : ''}</div></div></div></section>
    <section class="panel etl-panel"><div class="panel-heading"><div><h2>Riwayat ETL</h2><p>40 proses terakhir</p></div>${icon('clock')}</div><div class="table-scroll"><table><thead><tr><th>Mulai (WIB)</th><th>Mode / pemicu</th><th>Status</th><th>Durasi</th><th>Hasil</th></tr></thead><tbody>${runs.map(r => `<tr class="etl-run"><td>${h(date(r.started_at, true))}</td><td>${h(r.mode)}<small class="block muted">${h(r.trigger_kind)}</small></td><td>${badge(labels[r.status] || r.status, r.status === 'failed' ? 'red' : r.status === 'running' ? 'amber' : 'green')}</td><td>${r.duration_ms === null ? '—' : h((r.duration_ms / 1000).toFixed(2)) + ' s'}</td><td><span>${h(r.message || 'Sedang membaca sumber…')}</span>${r.partner_count !== null ? `<small class="block muted">${r.partner_count} mitra · ${r.issue_count} catatan</small>` : ''}</td></tr>`).join('') || '<tr><td colspan="5">Belum ada eksekusi ETL.</td></tr>'}</tbody></table></div></section>
    `}
  </section>`;
}

function renderRebagSection(rebag) {
  const ok = rebag?.status === 'ok';
  return `
  <section class="dev-process-block">
    <div class="dev-process-head">
      <div>
        <span class="dev-proc-kicker">PROSES 2 · DIVISI OPERASI</span>
        <h3>Rebagging Beras (BANPANG &amp; SPHP)</h3>
      </div>
      ${badge(ok ? 'Terhubung · Live' : 'Perlu Periksa', ok ? 'green' : 'amber')}
    </div>
    ${ok ? `
    <div class="quality-stats">
      <div>${icon('box')}<strong>${number(rebag.totalRecords)}</strong><span>Total kegiatan rebag terbaca</span></div>
      <div>${icon('chart')}<strong>${number(rebag.banpangCount)} / ${number(rebag.sphpCount)}</strong><span>BANPANG / SPHP</span></div>
      <div>${icon('alert')}<strong>${number(rebag.unmappedCount)}</strong><span>Lokasi belum terpetakan</span></div>
      <div>${icon('clock')}<strong>${number(rebag.missingDateCount)}</strong><span>Tanggal kosong / tidak valid</span></div>
    </div>
    <section class="panel">
      <div class="panel-heading"><div><h2>Sumber &amp; Koneksi Rebagging</h2><p>Terakhir dibaca: ${h(date(rebag.updatedAt, true))} · ${rebag.profileCount} entri RAW_MAKLOON_PROFIL</p></div></div>
      <div class="table-scroll"><table><thead><tr><th>Peran</th><th>Spreadsheet ID / Sheet</th><th>Status</th></tr></thead><tbody>
        <tr><td><b>Data Rekap Rebagging</b></td><td class="source-ref">${h(rebag.sourceSheetId)} · REKAP REBAGGING 2026</td><td>${badge('Live Read-only', 'green')}</td></tr>
        <tr><td><b>Master Data &amp; Profil Lokasi</b></td><td class="source-ref">${h(rebag.masterSheetId)} · RAW_MAKLOON_PROFIL</td><td>${badge('Terpetakan', 'green')}</td></tr>
      </tbody></table></div>
    </section>
    ` : `<div class="notice error">${icon('alert')}<div><strong>Gagal memuat audit Rebagging</strong><p>${h(rebag?.error || 'Data belum tersedia.')}</p></div></div>`}
  </section>`;
}

function renderReprosesSection(reproses) {
  const ok = reproses?.status === 'ok';
  const t = reproses?.totals || {};
  return `
  <section class="dev-process-block">
    <div class="dev-process-head">
      <div>
        <span class="dev-proc-kicker">PROSES 3 · DIVISI OPERASI</span>
        <h3>Reproses Beras 2026</h3>
      </div>
      ${badge(ok ? 'Terhubung · Live' : 'Perlu Periksa', ok ? 'green' : 'amber')}
    </div>
    ${ok ? `
    <div class="quality-stats">
      <div>${icon('file')}<strong>${number(t.moCount || 0)}</strong><span>Total MO tercatat</span></div>
      <div>${icon('settings')}<strong>${number(t.moReguler || 0)} / ${number(t.moMixing || 0)}</strong><span>Reguler / Mixing 1:1</span></div>
      <div>${icon('users')}<strong>${number(t.mitraCount || 0)} / ${number(t.gudangCount || 0)}</strong><span>Mitra / Gudang</span></div>
      <div>${icon('alert')}<strong>${number(reproses.issueCount || 0)}</strong><span>Catatan audit sumber</span></div>
    </div>
    <section class="panel">
      <div class="panel-heading"><div><h2>Sumber &amp; Audit Reproses</h2><p>Sumber: ${h(reproses.sourceLabel || '-')} (${h(reproses.sourceMode || '-')}) · Diperbarui: ${h(date(reproses.updatedAt, true))}</p></div></div>
      ${(reproses.issues || []).length ? `<div class="issues">${reproses.issues.map(i => `<article class="issue-row"><span class="issue-symbol amber">${icon('alert')}</span><div><div class="issue-heading"><b>${h(i.mo || i.type || 'Audit Reproses')}</b></div><p>${h(i.message || JSON.stringify(i))}</p></div></article>`).join('')}</div>` : `<div class="panel-note">${icon('check')} Tidak ada catatan anomali pada pembacaan data Reproses.</div>`}
    </section>
    ` : `<div class="notice error">${icon('alert')}<div><strong>Gagal memuat audit Reproses</strong><p>${h(reproses?.error || 'Data belum tersedia.')}</p></div></div>`}
  </section>`;
}

function renderPengadaanSection(pgd, auditData) {
  const ok = pgd?.status === 'ok';
  const warn = pgd?.status === 'warning';
  const gkp = pgd?.gkp || {};
  const jpk = pgd?.jagung || {};
  const tone = ok ? 'green' : warn ? 'amber' : 'red';
  const label = ok ? 'Terhubung · Google Sheets Live' : warn ? 'Fallback Lokal' : 'Gagal Terhubung';

  return `
  <section class="dev-process-block">
    <div class="dev-process-head">
      <div>
        <span class="dev-proc-kicker">PROSES 4 · DIVISI PENGADAAN</span>
        <h3>Pengadaan Gabah/Beras &amp; Jagung 2026</h3>
      </div>
      ${badge(label, tone)}
    </div>
    ${pgd?.status && pgd.status !== 'error' ? `
    <div class="quality-stats">
      <div>${icon('wheat')}<strong>${number(gkp.vendorCount || 0)}</strong><span>Vendor Gabah/Beras (${number(gkp.txCount || 0)} PO)</span></div>
      <div>${icon('leaf')}<strong>${number(jpk.vendorCount || 0)}</strong><span>Vendor Jagung (${number(jpk.txCount || 0)} PO)</span></div>
      <div>${icon('check')}<strong>${gkp.regionsCount || 0}/3 · ${jpk.regionsCount || 0}/3</strong><span>Wilayah terbaca (GKP · JPK)</span></div>
      <div>${icon('clock')}<strong>${pgd.sheetCount || 6} Tab</strong><span>Sync: ${h(pgd.sheetUpdatedLabel || date(pgd.updatedAt, true))}</span></div>
    </div>
    ${warn && pgd.error ? `<div class="notice error">${icon('alert')}<div><strong>Fallback ke Excel Lokal aktif</strong><p>${h(pgd.error)}</p></div></div>` : ''}
    <section class="panel">
      <div class="panel-heading"><div><h2>Sumber &amp; Koneksi Realtime Pengadaan</h2><p>Periode data: ${h(pgd.periodDate || '-')} · TTL cache backend: ${auditData?.autoSyncSeconds || 10} detik · Auto-refresh browser: 30 detik</p></div></div>
      <div class="table-scroll"><table><thead><tr><th>Peran</th><th>Spreadsheet ID / Tab</th><th>Status</th></tr></thead><tbody>
        <tr><td><b>Master Data Pengadaan</b></td><td class="source-ref">${h(pgd.sheetId || '-')} · 6 Tab Master</td><td>${badge(ok ? 'Live Read-only' : 'Fallback Lokal', ok ? 'green' : 'amber')}</td></tr>
        <tr><td><b>Cakupan Tab Master</b></td><td class="source-ref">Master Ringkasan Wilayah, Master Tren Bulanan, Master Vendor GKP, Master Target Mitra, Master Vendor Jagung, Master Transaksi PO</td><td>${badge(`${pgd.sheetCount || 6} Tab Aktif`, 'green')}</td></tr>
        <tr><td><b>Kelengkapan Tanggal PO/Inbound</b></td><td class="source-ref">${number(pgd.missingDateTxCount || 0)} baris tanpa tanggal PO/Inbound</td><td>${badge((pgd.missingDateTxCount || 0) === 0 ? 'Lengkap' : 'Perlu tinjau', (pgd.missingDateTxCount || 0) === 0 ? 'green' : 'amber')}</td></tr>
      </tbody></table></div>
    </section>
    ` : `<div class="notice error">${icon('alert')}<div><strong>Gagal memuat audit Pengadaan</strong><p>${h(pgd?.error || 'Data belum tersedia.')}</p></div></div>`}
  </section>`;
}

function renderPppSection(ppp) {
  const ok = ppp?.status === 'ok';
  const warn = ppp?.status === 'warning';
  const tone = ok ? 'green' : warn ? 'amber' : 'red';
  return `
  <section class="dev-process-block">
    <div class="dev-process-head">
      <div>
        <span class="dev-proc-kicker">PROSES 5 · DIVISI PPP</span>
        <h3>Penyaluran Beras SPHP 2026</h3>
      </div>
      ${badge(ok ? (ppp.mode === 'gsheets_live' ? 'Terhubung · Live' : 'Aktif · Snapshot Excel') : warn ? 'Fallback Lokal' : 'Gagal Terhubung', tone)}
    </div>
    ${ppp?.status && ppp.status !== 'error' ? `
    <div class="quality-stats">
      <div>${icon('file')}<strong>${number(ppp.totalRows || 0)}</strong><span>Total baris Data Mentah</span></div>
      <div>${icon('users')}<strong>${number(ppp.customerCount || 0)}</strong><span>Pelanggan unik (${ppp.channelCount || 0} saluran)</span></div>
      <div>${icon('pin')}<strong>${number(ppp.missingCoordCount || 0)}</strong><span>Baris tanpa koordinat</span></div>
      <div>${icon('clock')}<strong>${number(ppp.missingDateCount || 0)}</strong><span>Baris tanpa tanggal</span></div>
    </div>
    ` : `<div class="notice error">${icon('alert')}<div><strong>Gagal memuat audit Divisi PPP</strong><p>${h(ppp?.error || 'Data belum tersedia.')}</p></div></div>`}
  </section>`;
}

function renderHealthOverview(auditData) {
  const hlt = auditData?.health || {};
  const op = auditData?.divisions?.operasi?.processes || {};
  const pgd = auditData?.divisions?.pengadaan?.processes?.pengadaan;
  const ppp = auditData?.divisions?.ppp?.processes?.sphp;
  const activeOk = [op.gkp?.status === 'ok', op.rebag?.status === 'ok', op.reproses?.status === 'ok', pgd?.status === 'ok', ppp?.status === 'ok'].filter(Boolean).length;
  const gkpIssues = op.gkp?.dataset?.issues?.filter(i => ['warning', 'error'].includes(i.severity)).length || 0;
  const totalIssues = gkpIssues + (op.rebag?.unmappedCount || 0) + (op.reproses?.issueCount || 0) + (pgd?.missingDateTxCount || 0);

  return `
  <section class="quality-stats" style="margin-bottom:20px">
    <div>
      ${icon('refresh')}
      <strong>${hlt.etlHealthy ? 'Sehat' : 'Perlu Cek'}</strong>
      <span>Status ETL GKP (${h(hlt.latestRunStatus || '—')})</span>
      <small class="block muted" style="margin-top:4px">${hlt.latestRunAt ? 'Sync: ' + h(date(hlt.latestRunAt, true)) : 'Belum ada riwayat run'}</small>
    </div>
    <div>
      ${icon('check')}
      <strong>${hlt.dataQualityHealthy ? 'Sehat' : 'Ada Catatan'}</strong>
      <span>Kualitas Data Lintas Divisi (${totalIssues} catatan)</span>
      <small class="block muted" style="margin-top:4px">GKP: ${gkpIssues} · Rebag: ${op.rebag?.unmappedCount || 0} unmapped · Reproses: ${op.reproses?.issueCount || 0}</small>
    </div>
    <div>
      ${icon('link')}
      <strong>${hlt.realtimeConnected ? 'Realtime Live' : 'Parsial / Lokal'}</strong>
      <span>Koneksi Google Sheets (${h(auditData?.mode || '-')})</span>
      <small class="block muted" style="margin-top:4px">Cache TTL ${auditData?.autoSyncSeconds || 10} dtk · Cek: ${h(date(auditData?.checkedAt, true))}</small>
    </div>
    <div>
      ${icon('database')}
      <strong>${activeOk} / 5</strong>
      <span>Proses Aktif Tersambung</span>
      <small class="block muted" style="margin-top:4px">Operasi (3) · Pengadaan (1) · PPP (1)</small>
    </div>
  </section>`;
}

export function devAuditView({ auditData, loading, error, state, helpers }) {
  const procFilter = state.devProcFilter || 'all';
  const op = auditData?.divisions?.operasi?.processes || {};
  const pgd = auditData?.divisions?.pengadaan?.processes?.pengadaan;
  return `
  <div class="portal-shell">
    <header class="portal-topbar">
      <div class="portal-topbar-inner">
        <div class="portal-brand">
          <div class="portal-logo-wrap"><img src="/bulog-logo-outlined.png" alt="Perum BULOG" class="portal-logo-img"></div>
          <div class="portal-brand-sep"></div>
          <div>
            <div class="portal-kicker">KONSOL DEVELOPER · INTERNAL</div>
            <h1>Kesehatan ETL, Kualitas Data &amp; Koneksi Realtime</h1>
          </div>
        </div>
        <div class="portal-userbar">
          ${themeToggleButton('theme-toggle-btn portal-theme-btn')}
          <button type="button" class="portal-logout-btn" data-action="dev-refresh" ${loading ? 'disabled' : ''}>${icon('refresh', loading ? 'spinning' : '')}<span>${loading ? 'Memuat…' : 'Segarkan Audit'}</span></button>
          <a href="#/home" class="portal-logout-btn">${icon('back')}<span>Menu Utama</span></a>
        </div>
      </div>
    </header>
    <main class="portal-main">
      ${auditData ? renderHealthOverview(auditData) : ''}
      <section class="dev-console-toolbar">
        <div>
          <h2>Monitoring Lintas Divisi</h2>
          <p>Pantau kesehatan ETL, kelengkapan kualitas data, dan status koneksi realtime untuk Divisi Operasi &amp; Divisi Pengadaan.</p>
        </div>
        <div class="portal-pills" role="tablist">
          <button type="button" class="portal-pill ${procFilter === 'all' ? 'active' : ''}" data-action="dev-proc-filter" data-proc="all">Semua (5)</button>
          <button type="button" class="portal-pill ${procFilter === 'gkp' ? 'active' : ''}" data-action="dev-proc-filter" data-proc="gkp">Pengolahan GKP</button>
          <button type="button" class="portal-pill ${procFilter === 'rebag' ? 'active' : ''}" data-action="dev-proc-filter" data-proc="rebag">Rebagging</button>
          <button type="button" class="portal-pill ${procFilter === 'reproses' ? 'active' : ''}" data-action="dev-proc-filter" data-proc="reproses">Reproses</button>
          <button type="button" class="portal-pill ${procFilter === 'pengadaan' ? 'active' : ''}" data-action="dev-proc-filter" data-proc="pengadaan">Pengadaan</button>
          <button type="button" class="portal-pill ${procFilter === 'ppp' ? 'active' : ''}" data-action="dev-proc-filter" data-proc="ppp">Divisi PPP</button>
        </div>
      </section>

      ${error ? `<div class="notice error">${icon('alert')}<div><strong>Gagal memuat konsol developer</strong><p>${h(error)}</p></div></div>` : ''}
      ${loading && !auditData ? `<div class="portal-skeleton-grid"><div class="portal-skeleton-card is-wide"></div><div class="portal-skeleton-card"></div><div class="portal-skeleton-card"></div></div>` : `
      <div class="dev-process-stack">
        ${procFilter === 'all' || procFilter === 'gkp' ? renderGkpSection(op.gkp, state, helpers) : ''}
        ${procFilter === 'all' || procFilter === 'rebag' ? renderRebagSection(op.rebag) : ''}
        ${procFilter === 'all' || procFilter === 'reproses' ? renderReprosesSection(op.reproses) : ''}
        ${procFilter === 'all' || procFilter === 'pengadaan' ? renderPengadaanSection(pgd, auditData) : ''}
        ${procFilter === 'all' || procFilter === 'ppp' ? renderPppSection(auditData?.divisions?.ppp?.processes?.sphp) : ''}
      </div>`}
    </main>
  </div>`;
}
