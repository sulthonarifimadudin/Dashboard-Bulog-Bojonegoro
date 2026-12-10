import { h, icon, number, badge, empty } from './lib.js';

const MONTH_NAMES = {
  '01': 'Januari', '02': 'Februari', '03': 'Maret', '04': 'April',
  '05': 'Mei', '06': 'Juni', '07': 'Juli', '08': 'Agustus',
  '09': 'September', '10': 'Oktober', '11': 'November', '12': 'Desember'
};

function fmtMonthLabel(monthKey) {
  if (!monthKey || !monthKey.includes('-')) return monthKey || 'Tanpa Tanggal';
  const [y, m] = monthKey.split('-');
  return `${MONTH_NAMES[m] || m} ${y}`;
}

function fmtSak(v) {
  if (v === null || v === undefined || !Number.isFinite(Number(v))) return '—';
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(Number(v));
}

function fmtPct(part, total) {
  if (!total || total <= 0) return '0%';
  const pct = (part / total) * 100;
  return `${pct >= 10 || pct === 0 ? pct.toFixed(1) : pct.toFixed(2)}%`;
}

function groupByLocation(records) {
  const map = new Map();
  for (const r of records) {
    const key = `${r.category}::${r.locationName || r.locationRaw}`;
    if (!map.has(key)) {
      map.set(key, {
        name: r.locationName || r.locationRaw || 'Tidak diketahui',
        rawNames: new Set(),
        category: r.category || 'Lainnya',
        count: 0,
        kuantum: 0,
        sak: 0,
        biaya: 0
      });
    }
    const g = map.get(key);
    if (r.locationRaw) g.rawNames.add(r.locationRaw);
    g.count += 1;
    g.kuantum += r.kuantum;
    g.sak += r.totalSak;
    g.biaya += r.biaya || 0;
  }
  return [...map.values()].sort((a, b) => b.kuantum - a.kuantum || a.name.localeCompare(b.name, 'id'));
}

function groupByPeriod(records, mode = 'month') {
  const map = new Map();
  for (const r of records) {
    const key = mode === 'year'
      ? (r.year ? String(r.year) : 'Tanpa Tahun')
      : (r.monthKey || 'Tanpa Tanggal');
    if (!map.has(key)) {
      map.set(key, {
        key,
        label: mode === 'year' ? key : fmtMonthLabel(key),
        banpangKuantum: 0,
        banpangSak: 0,
        banpangCount: 0,
        sphpKuantum: 0,
        sphpSak: 0,
        sphpCount: 0,
        totalKuantum: 0,
        totalCount: 0
      });
    }
    const p = map.get(key);
    p.totalKuantum += r.kuantum;
    p.totalCount += 1;
    if (r.jenis === 'BANPANG') {
      p.banpangKuantum += r.kuantum;
      p.banpangSak += r.totalSak;
      p.banpangCount += 1;
    } else if (r.jenis === 'SPHP') {
      p.sphpKuantum += r.kuantum;
      p.sphpSak += r.totalSak;
      p.sphpCount += 1;
    }
  }
  return [...map.values()].sort((a, b) => a.key.localeCompare(b.key));
}

function renderFilterBar(state, years, filteredMonths, filteredCount, totalCount, opts = {}) {
  const { showSearch = false, showType = false, showMonth = true, showDateRange = false } = opts;
  const isFiltered = state.rebagYear !== 'all'
    || (showMonth && state.rebagMonth !== 'all')
    || (showDateRange && (Boolean(state.rebagDateFrom) || Boolean(state.rebagDateTo)))
    || (showType && state.rebagType !== 'all')
    || state.rebagCategory !== 'all'
    || (showSearch && Boolean(state.rebagSearch));

  return `<section class="panel" style="margin-bottom:18px">
    <div class="table-toolbar multi-toolbar" style="padding-top:16px">
      ${showSearch ? `<div class="toolbar-search-row">
        <label class="search-field">
          ${icon('search')}
          <input id="rebag-search" type="search" placeholder="${h(opts.searchPlaceholder || 'Cari gudang, mitra, no MO, atau no SDI…')}" value="${h(state.rebagSearch)}" autocomplete="off" aria-label="Cari data rebag">
        </label>
        <div class="results-tag"><b>${filteredCount}</b> dari ${totalCount} proses</div>
        ${isFiltered ? `<button class="btn ghost small reset-filters-btn" data-action="rebag-reset">${icon('x')} Reset Filter</button>` : ''}
      </div>` : ''}
      <div class="toolbar-filters-row" style="${showSearch ? '' : 'justify-content:space-between;width:100%'}">
        <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center">
          <div class="filter-group">
            <label for="rebag-year">${icon('clock')} Tahun:</label>
            <select id="rebag-year" aria-label="Filter tahun rebag">
              <option value="all" ${state.rebagYear === 'all' ? 'selected' : ''}>Semua Tahun</option>
              ${years.map(y => `<option value="${y}" ${String(state.rebagYear) === String(y) ? 'selected' : ''}>${y}</option>`).join('')}
            </select>
          </div>
          ${showMonth ? `<div class="filter-group">
            <label for="rebag-month">${icon('clock')} Bulan:</label>
            <select id="rebag-month" aria-label="Filter bulan rebag">
              <option value="all" ${state.rebagMonth === 'all' ? 'selected' : ''}>Semua Bulan</option>
              ${filteredMonths.map(m => `<option value="${h(m)}" ${state.rebagMonth === m ? 'selected' : ''}>${h(fmtMonthLabel(m))}</option>`).join('')}
            </select>
          </div>` : ''}
          ${showType ? `<div class="filter-group">
            <label for="rebag-type">${icon('filter')} Jenis:</label>
            <select id="rebag-type" aria-label="Filter jenis rebag">
              <option value="all" ${state.rebagType === 'all' ? 'selected' : ''}>Semua (BANPANG &amp; SPHP)</option>
              <option value="BANPANG" ${state.rebagType === 'BANPANG' ? 'selected' : ''}>BANPANG (10 kg/sak)</option>
              <option value="SPHP" ${state.rebagType === 'SPHP' ? 'selected' : ''}>SPHP (5 kg/sak)</option>
            </select>
          </div>` : ''}
          <div class="filter-group">
            <label for="rebag-category">${icon('warehouse')} Lokasi:</label>
            <select id="rebag-category" aria-label="Filter kategori lokasi">
              <option value="all" ${state.rebagCategory === 'all' ? 'selected' : ''}>Semua (Gudang &amp; Mitra)</option>
              <option value="Gudang" ${state.rebagCategory === 'Gudang' ? 'selected' : ''}>Gudang Bulog</option>
              <option value="Mitra" ${state.rebagCategory === 'Mitra' ? 'selected' : ''}>Mitra Pengolahan</option>
            </select>
          </div>
          ${showDateRange ? `<div class="filter-group">
            <label for="rebag-date-from">${icon('clock')} Dari Tgl:</label>
            <input id="rebag-date-from" class="rebag-date-input" type="date" value="${h(state.rebagDateFrom || '')}" aria-label="Filter dari tanggal">
          </div>
          <div class="filter-group">
            <label for="rebag-date-to">s/d Tgl:</label>
            <input id="rebag-date-to" class="rebag-date-input" type="date" value="${h(state.rebagDateTo || '')}" aria-label="Filter sampai tanggal">
          </div>` : ''}
        </div>
        ${!showSearch ? `<div style="display:flex;align-items:center;gap:10px">
          <div class="results-tag"><b>${filteredCount}</b> proses</div>
          ${isFiltered ? `<button class="btn ghost small reset-filters-btn" data-action="rebag-reset">${icon('x')} Reset</button>` : ''}
        </div>` : ''}
      </div>
    </div>
  </section>`;
}

function renderOverviewTab(filtered, unit) {
  const banpangRows = filtered.filter(r => r.jenis === 'BANPANG');
  const sphpRows = filtered.filter(r => r.jenis === 'SPHP');

  const banpangKuantum = banpangRows.reduce((s, r) => s + r.kuantum, 0);
  const banpangSak = banpangRows.reduce((s, r) => s + r.totalSak, 0);
  const sphpKuantum = sphpRows.reduce((s, r) => s + r.kuantum, 0);
  const sphpSak = sphpRows.reduce((s, r) => s + r.totalSak, 0);
  const totalKuantum = banpangKuantum + sphpKuantum;

  const banpangShare = totalKuantum > 0 ? (banpangKuantum / totalKuantum) * 100 : 0;
  const sphpShare = totalKuantum > 0 ? 100 - banpangShare : 0;

  const gudangRows = filtered.filter(r => r.category === 'Gudang');
  const mitraRows = filtered.filter(r => r.category === 'Mitra');
  const gudangKuantum = gudangRows.reduce((s, r) => s + r.kuantum, 0);
  const mitraKuantum = mitraRows.reduce((s, r) => s + r.kuantum, 0);
  const gudangShare = totalKuantum > 0 ? (gudangKuantum / totalKuantum) * 100 : 0;
  const mitraShare = totalKuantum > 0 ? 100 - gudangShare : 0;

  const gudangLocCount = new Set(gudangRows.map(r => r.locationName || r.locationRaw)).size;
  const mitraLocCount = new Set(mitraRows.map(r => r.locationName || r.locationRaw)).size;

  const topLocations = groupByLocation(filtered).slice(0, 5);
  const topMax = topLocations[0]?.kuantum || 1;

  return `
    <div class="kpi-grid rebag-kpi-grid">
      <article class="kpi">
        <div class="kpi-top"><span class="metric-icon green">${icon('warehouse')}</span>${badge(`${banpangRows.length} Proses`, 'green')}</div>
        <div class="kpi-label">Kuantum Rebag BANPANG</div>
        <div class="kpi-value">${number(banpangKuantum, unit)}<span>${h(unit)}</span></div>
        <div class="kpi-footer"><span class="mini-dot green"></span><span>${fmtPct(banpangKuantum, totalKuantum)} dari total kuantum</span></div>
      </article>
      <article class="kpi">
        <div class="kpi-top"><span class="metric-icon green">${icon('box')}</span>${badge('10 kg / sak', 'green')}</div>
        <div class="kpi-label">Total Sak Beras BANPANG</div>
        <div class="kpi-value">${fmtSak(banpangSak)}<span>sak</span></div>
        <div class="kpi-footer"><span class="mini-dot green"></span><span>Hasil konversi kuantum ÷ 10 kg</span></div>
      </article>
      <article class="kpi">
        <div class="kpi-top"><span class="metric-icon ochre">${icon('chart')}</span>${badge(`${sphpRows.length} Proses`, 'amber')}</div>
        <div class="kpi-label">Kuantum Rebag SPHP</div>
        <div class="kpi-value">${number(sphpKuantum, unit)}<span>${h(unit)}</span></div>
        <div class="kpi-footer"><span class="mini-dot ochre"></span><span>${fmtPct(sphpKuantum, totalKuantum)} dari total kuantum</span></div>
      </article>
      <article class="kpi">
        <div class="kpi-top"><span class="metric-icon ochre">${icon('wheat')}</span>${badge('5 kg / sak', 'amber')}</div>
        <div class="kpi-label">Total Sak Beras SPHP</div>
        <div class="kpi-value">${fmtSak(sphpSak)}<span>sak</span></div>
        <div class="kpi-footer"><span class="mini-dot ochre"></span><span>Hasil konversi kuantum ÷ 5 kg</span></div>
      </article>
    </div>

    <div class="rebag-split-grid">
      <section class="panel">
        <div class="panel-heading">
          <div>
            <h2>Proporsi Jenis &amp; Pelaksana Rebagging</h2>
            <p>Ringkasan pembagian volume antara BANPANG vs SPHP serta Gudang BULOG vs Mitra</p>
          </div>
          ${badge(`${filtered.length} Proses`, 'blue')}
        </div>
        <div class="rebag-overview-body">
          <div class="rebag-ratio-block">
            <div class="rebag-ratio-head">
              <b>Perbandingan Jenis Rebag</b>
              <span>Total: ${number(totalKuantum, unit)} ${h(unit)}</span>
            </div>
            <div class="rebag-ratio-track" aria-label="Proporsi BANPANG dan SPHP">
              <div class="rebag-seg-green" style="width:${banpangShare.toFixed(1)}%"></div>
              <div class="rebag-seg-amber" style="width:${sphpShare.toFixed(1)}%"></div>
            </div>
            <div class="rebag-ratio-legend">
              <span class="rebag-legend-item"><i class="rebag-dot" style="background:#1e874b"></i>BANPANG: <b>${banpangShare.toFixed(1)}%</b> (${number(banpangKuantum, unit)} ${h(unit)})</span>
              <span class="rebag-legend-item"><i class="rebag-dot" style="background:#e89b25"></i>SPHP: <b>${sphpShare.toFixed(1)}%</b> (${number(sphpKuantum, unit)} ${h(unit)})</span>
            </div>
          </div>

          <div class="rebag-ratio-block">
            <div class="rebag-ratio-head">
              <b>Perbandingan Lokasi Pelaksana</b>
              <span>${gudangLocCount} Gudang · ${mitraLocCount} Mitra</span>
            </div>
            <div class="rebag-ratio-track" aria-label="Proporsi Gudang dan Mitra">
              <div class="rebag-seg-blue" style="width:${gudangShare.toFixed(1)}%"></div>
              <div class="rebag-seg-green" style="width:${mitraShare.toFixed(1)}%"></div>
            </div>
          </div>

          <div class="rebag-mini-cards">
            <div class="rebag-mini-card">
              <small>Gudang BULOG (${gudangLocCount} Lokasi)</small>
              <strong>${number(gudangKuantum, unit)} ${h(unit)}</strong>
              <span>${gudangRows.length} proses · ${gudangShare.toFixed(1)}% dari total</span>
            </div>
            <div class="rebag-mini-card green-soft">
              <small>Mitra Pengolahan (${mitraLocCount} Lokasi)</small>
              <strong>${number(mitraKuantum, unit)} ${h(unit)}</strong>
              <span>${mitraRows.length} proses · ${mitraShare.toFixed(1)}% dari total</span>
            </div>
          </div>
        </div>
      </section>

      <section class="panel">
        <div class="panel-heading">
          <div>
            <h2>5 Lokasi Volume Rebag Terbesar</h2>
            <p>Gudang atau Mitra dengan total kuantum rebagging tertinggi pada filter aktif</p>
          </div>
          ${badge('Top 5', 'muted')}
        </div>
        <div class="rebag-top-list">
          ${topLocations.length ? topLocations.map((loc, idx) => `
            <div class="rebag-top-row rebag-clickable-row" style="padding:5px 7px;border-radius:8px" data-action="rebag-detail" data-kind="location" data-key="${h(loc.category + '::' + loc.name)}" data-label="${h(loc.name)}" data-category="${h(loc.category)}" title="Klik untuk melihat rincian ${h(loc.name)}">
              <div class="rebag-top-meta">
                <div class="rebag-top-name">
                  <span class="rebag-rank-badge">${idx + 1}</span>
                  <span class="truncate" title="${h(loc.name)}">${h(loc.name)}</span>
                  ${badge(loc.category, loc.category === 'Gudang' ? 'blue' : 'green')}
                </div>
                <span class="rebag-top-val">${number(loc.kuantum, unit)} ${h(unit)}</span>
              </div>
              <div class="rebag-inline-track">
                <div class="rebag-inline-fill ${loc.category === 'Gudang' ? '' : 'green'}" style="width:${((loc.kuantum / topMax) * 100).toFixed(1)}%"></div>
              </div>
            </div>
          `).join('') : empty('Belum ada data', 'Tidak ada data pada filter yang dipilih.', 'box')}
        </div>
        <div class="rebag-panel-foot">
          <span class="muted" style="font-size:10px">Lihat rincian lengkap tiap lokasi atau tren bulanan:</span>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn small" data-action="rebag-tab" data-tab="banpang">Rincian BANPANG →</button>
            <button class="btn small" data-action="rebag-tab" data-tab="sphp">Rincian SPHP →</button>
            <button class="btn small" data-action="rebag-tab" data-tab="periode">Tren Bulanan →</button>
          </div>
        </div>
      </section>
    </div>
  `;
}

function renderSingleTypeTab(filtered, unit, jenis) {
  const isSphp = jenis === 'SPHP';
  const sakRuleLabel = isSphp ? '÷ 5' : '÷ 10';
  const sakDivisorText = isSphp ? '5 kg/sak' : '10 kg/sak';
  const badgeTone = isSphp ? 'amber' : 'green';
  const rows = groupByLocation(filtered);
  const totKuantum = rows.reduce((s, r) => s + r.kuantum, 0);
  const totSak = rows.reduce((s, r) => s + r.sak, 0);
  const totCount = rows.reduce((s, r) => s + r.count, 0);
  const gudangCount = rows.filter(r => r.category === 'Gudang').length;
  const mitraCount = rows.filter(r => r.category === 'Mitra').length;
  const maxKuantum = rows[0]?.kuantum || 1;

  return `
    <div class="kpi-grid rebag-kpi-3">
      <article class="kpi">
        <div class="kpi-top"><span class="metric-icon ${isSphp ? 'ochre' : 'green'}">${icon(isSphp ? 'wheat' : 'warehouse')}</span>${badge(`${totCount} Proses`, badgeTone)}</div>
        <div class="kpi-label">Total Kuantum Rebag ${jenis}</div>
        <div class="kpi-value">${number(totKuantum, unit)}<span>${h(unit)}</span></div>
        <div class="kpi-footer"><span class="mini-dot ${isSphp ? 'ochre' : 'green'}"></span><span>Kemasan ${sakDivisorText}</span></div>
      </article>
      <article class="kpi">
        <div class="kpi-top"><span class="metric-icon ${isSphp ? 'ochre' : 'green'}">${icon('box')}</span>${badge(sakDivisorText, badgeTone)}</div>
        <div class="kpi-label">Total Sak Beras ${jenis}</div>
        <div class="kpi-value">${fmtSak(totSak)}<span>sak</span></div>
        <div class="kpi-footer"><span class="mini-dot ${isSphp ? 'ochre' : 'green'}"></span><span>Kuantum ${jenis} ${sakRuleLabel} kg</span></div>
      </article>
      <article class="kpi">
        <div class="kpi-top"><span class="metric-icon blue">${icon('users')}</span>${badge(`${rows.length} Lokasi`, 'blue')}</div>
        <div class="kpi-label">Cakupan Gudang &amp; Mitra</div>
        <div class="kpi-value">${gudangCount}<span>Gudang</span>&nbsp;·&nbsp;${mitraCount}<span>Mitra</span></div>
        <div class="kpi-footer"><span class="mini-dot blue"></span><span>Klasifikasi via RAW_MAKLOON_PROFIL</span></div>
      </article>
    </div>

    <section class="panel">
      <div class="panel-heading">
        <div>
          <h2>Klasifikasi Rebag ${jenis} per Gudang &amp; Mitra <span class="count-pill">${rows.length}</span></h2>
          <p>Total kuantum &amp; total sak beras (kuantum ${sakRuleLabel} kg) · ${gudangCount} Gudang, ${mitraCount} Mitra</p>
        </div>
        ${badge(`${jenis} · ${sakDivisorText}`, badgeTone)}
      </div>
      <div class="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Gudang / Mitra</th>
              <th>Kategori</th>
              <th class="numeric">Proses</th>
              <th class="numeric">Total Kuantum (${h(unit)})</th>
              <th class="numeric">Total Sak Beras (${h(sakRuleLabel)})</th>
              <th style="min-width:130px">Kontribusi</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map(r => {
              const sharePct = totKuantum > 0 ? (r.kuantum / totKuantum) * 100 : 0;
              const barPct = (r.kuantum / maxKuantum) * 100;
              const locKey = `${r.category}::${r.name}`;
              return `<tr class="rebag-clickable-row" data-action="rebag-detail" data-kind="location" data-key="${h(locKey)}" data-label="${h(r.name)}" data-jenis="${h(jenis)}" data-category="${h(r.category)}" title="Klik untuk melihat rincian ${h(r.name)}">
                <td>
                  <b>${h(r.name)}</b><span class="rebag-row-hint">Lihat rincian →</span>
                  ${r.rawNames.size && ![...r.rawNames].includes(r.name) ? `<small class="block muted">Sumber: ${h([...r.rawNames].join(', '))}</small>` : ''}
                </td>
                <td>${badge(r.category, r.category === 'Gudang' ? 'blue' : 'green')}</td>
                <td class="numeric">${r.count}</td>
                <td class="numeric"><b>${number(r.kuantum, unit)}</b></td>
                <td class="numeric"><b>${fmtSak(r.sak)}</b> <small class="muted">sak</small></td>
                <td>
                  <div style="display:flex;align-items:center;gap:8px">
                    <div class="rebag-inline-track" style="flex:1"><div class="rebag-inline-fill ${isSphp ? 'amber' : 'green'}" style="width:${barPct.toFixed(1)}%"></div></div>
                    <small class="muted" style="width:40px;text-align:right;font-variant-numeric:tabular-nums">${sharePct.toFixed(1)}%</small>
                  </div>
                </td>
              </tr>`;
            }).join('') || `<tr><td colspan="6">${empty('Tidak ada data', `Tidak ada proses rebag ${jenis} pada filter yang dipilih.`, 'box')}</td></tr>`}
          </tbody>
          ${rows.length ? `<tfoot>
            <tr class="rebag-total-row">
              <td colspan="2"><b>TOTAL ${jenis}</b></td>
              <td class="numeric"><b>${totCount}</b></td>
              <td class="numeric"><b>${number(totKuantum, unit)} ${h(unit)}</b></td>
              <td class="numeric"><b>${fmtSak(totSak)} sak</b></td>
              <td><b>100%</b></td>
            </tr>
          </tfoot>` : ''}
        </table>
      </div>
    </section>
  `;
}

function renderPeriodTab(filtered, state, unit) {
  const periodMode = state.rebagPeriodView === 'year' ? 'year' : 'month';
  const periodRows = groupByPeriod(filtered, periodMode);
  const maxPeriodKuantum = Math.max(1, ...periodRows.map(p => p.totalKuantum));

  const totBanpangKtm = periodRows.reduce((s, p) => s + p.banpangKuantum, 0);
  const totBanpangSak = periodRows.reduce((s, p) => s + p.banpangSak, 0);
  const totSphpKtm = periodRows.reduce((s, p) => s + p.sphpKuantum, 0);
  const totSphpSak = periodRows.reduce((s, p) => s + p.sphpSak, 0);
  const totAllKtm = totBanpangKtm + totSphpKtm;

  return `<section class="panel">
    <div class="panel-heading">
      <div>
        <h2>Rekapitulasi Rebagging ${periodMode === 'year' ? 'Per Tahun' : 'Per Bulan'}</h2>
        <p>Grafik dan tabel perbandingan kuantum serta sak beras BANPANG (÷ 10) vs SPHP (÷ 5)</p>
      </div>
      <div class="unit-switch" aria-label="Rentang waktu rekap">
        <button data-action="rebag-period" data-period="month" class="${periodMode === 'month' ? 'active' : ''}">Per Bulan</button>
        <button data-action="rebag-period" data-period="year" class="${periodMode === 'year' ? 'active' : ''}">Per Tahun</button>
      </div>
    </div>

    ${periodRows.length ? `<div class="rebag-period-bars">
      <div class="rebag-ratio-legend" style="margin-bottom:4px">
        <span class="rebag-legend-item"><i class="rebag-dot" style="background:#1e874b"></i>BANPANG (10 kg/sak)</span>
        <span class="rebag-legend-item"><i class="rebag-dot" style="background:#e89b25"></i>SPHP (5 kg/sak)</span>
      </div>
      ${periodRows.map(p => {
        const wBan = (p.banpangKuantum / maxPeriodKuantum) * 100;
        const wSphp = (p.sphpKuantum / maxPeriodKuantum) * 100;
        return `<div class="rebag-period-bar-row rebag-clickable-row" style="padding:4px 6px;border-radius:6px" data-action="rebag-detail" data-kind="${h(periodMode)}" data-key="${h(p.key)}" data-label="${h(p.label)}" title="Klik untuk rincian ${h(p.label)}">
          <b class="rebag-period-label">${h(p.label)}</b>
          <div class="rebag-ratio-track" style="height:12px">
            <div class="rebag-seg-green" style="width:${wBan.toFixed(1)}%" title="BANPANG: ${number(p.banpangKuantum, unit)} ${unit}"></div>
            <div class="rebag-seg-amber" style="width:${wSphp.toFixed(1)}%" title="SPHP: ${number(p.sphpKuantum, unit)} ${unit}"></div>
          </div>
          <span class="numeric rebag-period-val">${number(p.totalKuantum, unit)} ${h(unit)}</span>
        </div>`;
      }).join('')}
    </div>` : ''}

    <div class="table-scroll">
      <table>
        <thead>
          <tr>
            <th>${periodMode === 'year' ? 'Tahun' : 'Bulan'}</th>
            <th class="numeric">BANPANG (${h(unit)})</th>
            <th class="numeric">BANPANG (Sak)</th>
            <th class="numeric">SPHP (${h(unit)})</th>
            <th class="numeric">SPHP (Sak)</th>
            <th class="numeric">Total Kuantum (${h(unit)})</th>
          </tr>
        </thead>
        <tbody>
          ${periodRows.map(p => `<tr class="rebag-clickable-row" data-action="rebag-detail" data-kind="${h(periodMode)}" data-key="${h(p.key)}" data-label="${h(p.label)}" title="Klik untuk melihat rincian ${h(p.label)}">
            <td><b>${h(p.label)}</b> <small class="muted">(${p.totalCount} proses)</small><span class="rebag-row-hint">Lihat rincian →</span></td>
            <td class="numeric">${number(p.banpangKuantum, unit)}</td>
            <td class="numeric"><b>${fmtSak(p.banpangSak)} sak</b></td>
            <td class="numeric">${number(p.sphpKuantum, unit)}</td>
            <td class="numeric"><b>${fmtSak(p.sphpSak)} sak</b></td>
            <td class="numeric"><b>${number(p.totalKuantum, unit)}</b></td>
          </tr>`).join('') || `<tr><td colspan="6">${empty('Tidak ada data periode', 'Sesuaikan filter untuk melihat rekapitulasi.', 'clock')}</td></tr>`}
        </tbody>
        ${periodRows.length ? `<tfoot>
          <tr class="rebag-total-row">
            <td><b>TOTAL (${filtered.length} proses)</b></td>
            <td class="numeric"><b>${number(totBanpangKtm, unit)}</b></td>
            <td class="numeric"><b>${fmtSak(totBanpangSak)} sak</b></td>
            <td class="numeric"><b>${number(totSphpKtm, unit)}</b></td>
            <td class="numeric"><b>${fmtSak(totSphpSak)} sak</b></td>
            <td class="numeric"><b>${number(totAllKtm, unit)} ${h(unit)}</b></td>
          </tr>
        </tfoot>` : ''}
      </table>
    </div>
  </section>`;
}

function renderTransactionsTab(filtered, state, unit) {
  const rawSize = Number(state.rebagPageSize) || 15;
  const pageSize = rawSize >= 999 ? Math.max(1, filtered.length) : rawSize;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const page = Math.min(state.rebagPage || 1, totalPages);
  const pagedRecords = filtered.slice((page - 1) * pageSize, page * pageSize);

  return `<section class="panel">
    <div class="panel-heading table-title">
      <div>
        <h2>Daftar Proses Rebagging <span class="count-pill">${filtered.length}</span></h2>
        <p>Rincian per kegiatan PK/SPK dari REKAP REBAGGING 2026</p>
      </div>
      <div class="table-actions">
        <a class="btn small" href="/api/rebag.csv">${icon('download')} Ekspor CSV</a>
      </div>
    </div>
    <div class="table-scroll">
      <table>
        <thead>
          <tr>
            <th>No</th>
            <th>Tanggal Rebag</th>
            <th>Jenis</th>
            <th>Gudang / Mitra</th>
            <th>Kategori</th>
            <th>No MO / SDI</th>
            <th class="numeric">Kuantum (${h(unit)})</th>
            <th class="numeric">Total Sak Beras</th>
          </tr>
        </thead>
        <tbody>
          ${pagedRecords.map(r => `<tr>
            <td>${h(r.no)}</td>
            <td>${h(r.tanggal || '—')}</td>
            <td>${badge(r.jenis, r.jenis === 'SPHP' ? 'amber' : 'green')}</td>
            <td><b>${h(r.locationName)}</b>${r.locationRaw && r.locationRaw !== r.locationName ? `<small class="block muted">${h(r.locationRaw)}</small>` : ''}</td>
            <td>${badge(r.category, r.category === 'Gudang' ? 'blue' : 'green')}</td>
            <td><span class="source-ref">${h(r.noMo || '—')}</span>${r.noSdi ? `<small class="block muted">${h(r.noSdi)}</small>` : ''}</td>
            <td class="numeric"><b>${number(r.kuantum, unit)}</b></td>
            <td class="numeric"><b>${fmtSak(r.totalSak)}</b> <small class="muted">sak</small></td>
          </tr>`).join('') || `<tr><td colspan="8">${empty('Tidak ada transaksi', 'Tidak ada baris yang cocok dengan filter.', 'search')}</td></tr>`}
        </tbody>
      </table>
    </div>
    <div class="table-bottom">
      <div class="table-bottom-left">
        <span>${filtered.length ? `Menampilkan ${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, filtered.length)} dari ${filtered.length} proses` : '0 proses'}</span>
        <label class="table-size-wrap">Tampilkan:
          <select id="rebag-page-size" aria-label="Jumlah proses per halaman">
            <option value="15" ${rawSize === 15 ? 'selected' : ''}>15</option>
            <option value="30" ${rawSize === 30 ? 'selected' : ''}>30</option>
            <option value="999" ${rawSize >= 999 ? 'selected' : ''}>Semua</option>
          </select>
        </label>
      </div>
      <div class="pagination">
        <button class="btn small" data-action="rebag-prev" ${page <= 1 ? 'disabled' : ''}>Sebelumnya</button>
        <span>${page} / ${totalPages}</span>
        <button class="btn small" data-action="rebag-next" ${page >= totalPages ? 'disabled' : ''}>Berikutnya</button>
      </div>
    </div>
  </section>`;
}

function renderDetailModal(filtered, state, unit) {
  const detail = state.rebagDetail;
  if (!detail) return '';

  const rows = filtered.filter(r => {
    if (detail.kind === 'location') {
      const locKey = `${r.category}::${r.locationName || r.locationRaw}`;
      return locKey === detail.key;
    }
    if (detail.kind === 'year') {
      return (r.year ? String(r.year) : 'Tanpa Tahun') === detail.key;
    }
    return (r.monthKey || 'Tanpa Tanggal') === detail.key;
  });

  const banpang = rows.filter(r => r.jenis === 'BANPANG');
  const sphp = rows.filter(r => r.jenis === 'SPHP');
  const totBanKtm = banpang.reduce((s, r) => s + r.kuantum, 0);
  const totBanSak = banpang.reduce((s, r) => s + r.totalSak, 0);
  const totSphpKtm = sphp.reduce((s, r) => s + r.kuantum, 0);
  const totSphpSak = sphp.reduce((s, r) => s + r.totalSak, 0);
  const subtitle = detail.kind === 'location'
    ? `Rincian 1-per-1 proses Rebag ${detail.jenis || ''} pada ${detail.category || 'Lokasi'} ini`
    : `Rincian 1-per-1 proses Rebagging pada periode ${detail.label}`;

  return `<div class="rebag-modal-backdrop" data-action="rebag-close-detail" role="dialog" aria-modal="true" aria-label="Detail Rincian Rebagging">
    <div class="rebag-modal">
      <div class="rebag-modal-head">
        <div>
          <h3>${h(detail.label)} ${detail.category ? badge(detail.category, detail.category === 'Gudang' ? 'blue' : 'green') : ''}</h3>
          <p>${h(subtitle)} · Klik di luar atau tekan Esc untuk menutup</p>
        </div>
        <button type="button" class="btn small ghost" data-action="rebag-close-detail">${icon('x')} Tutup</button>
      </div>
      <div class="rebag-modal-chips">
        <span class="rebag-chip">Total: <b>${rows.length} proses</b></span>
        ${banpang.length ? `<span class="rebag-chip">BANPANG (${banpang.length}): <b>${number(totBanKtm, unit)} ${h(unit)}</b> · <b>${fmtSak(totBanSak)} sak</b></span>` : ''}
        ${sphp.length ? `<span class="rebag-chip">SPHP (${sphp.length}): <b>${number(totSphpKtm, unit)} ${h(unit)}</b> · <b>${fmtSak(totSphpSak)} sak</b></span>` : ''}
      </div>
      <div class="rebag-modal-body">
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>No Sumber</th>
              <th>Tanggal Rebag</th>
              <th>Jenis</th>
              ${detail.kind === 'location' ? '' : '<th>Gudang / Mitra</th>'}
              <th>No Nota Dinas</th>
              <th>No MO / SDI</th>
              <th class="numeric">Kuantum (${h(unit)})</th>
              <th class="numeric">Total Sak</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map((r, idx) => `<tr>
              <td>${idx + 1}</td>
              <td>${h(r.no || '—')}</td>
              <td>${h(r.tanggal || '—')}</td>
              <td>${badge(r.jenis, r.jenis === 'SPHP' ? 'amber' : 'green')}</td>
              ${detail.kind === 'location' ? '' : `<td><b>${h(r.locationName)}</b> <small class="muted">(${h(r.category)})</small></td>`}
              <td>${h(r.notaDinas || '—')}</td>
              <td><span class="source-ref">${h(r.noMo || '—')}</span>${r.noSdi ? `<small class="block muted">${h(r.noSdi)}</small>` : ''}</td>
              <td class="numeric"><b>${number(r.kuantum, unit)}</b></td>
              <td class="numeric"><b>${fmtSak(r.totalSak)}</b> <small class="muted">sak</small></td>
            </tr>`).join('') || `<tr><td colspan="${detail.kind === 'location' ? 8 : 9}">${empty('Tidak ada rincian', 'Tidak ada proses untuk pilihan ini.', 'box')}</td></tr>`}
          </tbody>
        </table>
      </div>
    </div>
  </div>`;
}

function filterRebagRecords(rebagData, state) {
  const records = rebagData?.records || [];
  const tab = state.tab || 'overview';
  return records.filter(r => {
    if (state.rebagYear !== 'all' && String(r.year) !== String(state.rebagYear)) return false;
    if (tab !== 'periode' && state.rebagMonth !== 'all' && r.monthKey !== state.rebagMonth) return false;
    if (tab === 'banpang' && r.jenis !== 'BANPANG') return false;
    if (tab === 'sphp' && r.jenis !== 'SPHP') return false;
    if ((tab === 'periode' || tab === 'transaksi') && state.rebagType !== 'all' && r.jenis !== state.rebagType) return false;
    if (tab === 'transaksi') {
      if (state.rebagDateFrom && (!r.tanggal || r.tanggal < state.rebagDateFrom)) return false;
      if (state.rebagDateTo && (!r.tanggal || r.tanggal > state.rebagDateTo)) return false;
    }
    if (state.rebagCategory !== 'all' && r.category !== state.rebagCategory) return false;
    if ((tab === 'banpang' || tab === 'sphp' || tab === 'transaksi') && state.rebagSearch) {
      const q = state.rebagSearch.toLowerCase();
      const hay = `${r.locationName} ${r.locationRaw} ${r.noMo} ${r.noSdi} ${r.notaDinas} ${r.jenis}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function rebagDetailModalView(rebagData, state, unit = 'kg') {
  if (!rebagData || !state?.rebagDetail) return '';
  return renderDetailModal(filterRebagRecords(rebagData, state), state, unit);
}

export function rebagDashboardView(rebagData, state, unit, { includeModal = true } = {}) {
  const records = rebagData?.records || [];
  const years = rebagData?.availableYears || [];
  const months = rebagData?.availableMonths || [];
  const tab = state.tab || 'overview';

  const filteredMonthsForYear = state.rebagYear === 'all'
    ? months
    : months.filter(m => m.startsWith(String(state.rebagYear) + '-'));

  const filtered = filterRebagRecords(rebagData, state);

  const syncStrip = `<div class="sync-strip">
    <div>
      <span class="status-dot"></span>
      <b>Sumber: ${h(rebagData?.source || 'REKAP REBAGGING 2026 (Direct)')}</b>
      <span class="separator">/</span>
      <span>${records.length} proses tercatat · Klasifikasi Gudang &amp; Mitra via RAW_MAKLOON_PROFIL (${rebagData?.profilCount || 0} entri)</span>
    </div>
    <div>
      ${icon('clock')}
      <span>Data live real-time dari Google Sheets</span>
    </div>
  </div>`;

  let filterBar = '';
  let body = '';

  if (tab === 'overview') {
    filterBar = renderFilterBar(state, years, filteredMonthsForYear, filtered.length, records.length, {
      showSearch: false, showType: false, showMonth: true
    });
    body = renderOverviewTab(filtered, unit);
  } else if (tab === 'banpang') {
    filterBar = renderFilterBar(state, years, filteredMonthsForYear, filtered.length, records.length, {
      showSearch: true, showType: false, showMonth: true, searchPlaceholder: 'Cari gudang atau mitra BANPANG…'
    });
    body = renderSingleTypeTab(filtered, unit, 'BANPANG');
  } else if (tab === 'sphp') {
    filterBar = renderFilterBar(state, years, filteredMonthsForYear, filtered.length, records.length, {
      showSearch: true, showType: false, showMonth: true, searchPlaceholder: 'Cari gudang atau mitra SPHP…'
    });
    body = renderSingleTypeTab(filtered, unit, 'SPHP');
  } else if (tab === 'periode') {
    filterBar = renderFilterBar(state, years, filteredMonthsForYear, filtered.length, records.length, {
      showSearch: false, showType: true, showMonth: false
    });
    body = renderPeriodTab(filtered, state, unit);
  } else {
    filterBar = renderFilterBar(state, years, filteredMonthsForYear, filtered.length, records.length, {
      showSearch: true, showType: true, showMonth: true, showDateRange: true
    });
    body = renderTransactionsTab(filtered, state, unit);
  }

  const modalHtml = includeModal ? renderDetailModal(filtered, state, unit) : '';
  return `${syncStrip}${filterBar}${body}${modalHtml}`;
}
