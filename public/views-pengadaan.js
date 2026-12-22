import { h, icon, number, badge, empty } from './lib.js';

function fmtRp(v) {
  const n = Number(v || 0);
  if (!n) return 'Rp 0';
  if (n >= 1e12) return `Rp ${(n / 1e12).toLocaleString('id-ID', { maximumFractionDigits: 2 })} T`;
  if (n >= 1e9) return `Rp ${(n / 1e9).toLocaleString('id-ID', { maximumFractionDigits: 2 })} M`;
  if (n >= 1e6) return `Rp ${(n / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 2 })} Jt`;
  return `Rp ${n.toLocaleString('id-ID', { maximumFractionDigits: 0 })}`;
}

function fmtRpFull(v) {
  return 'Rp ' + Number(v || 0).toLocaleString('id-ID', { maximumFractionDigits: 0 });
}

function fmtPct(v) {
  if (v === null || v === undefined || !Number.isFinite(Number(v))) return '—';
  return Number(v).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%';
}

function shortQty(v, unit) {
  const val = Number(v || 0) / (unit === 'ton' ? 1000 : 1);
  if (val >= 1e6) return (val / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + 'jt';
  if (val >= 1e3) return (val / 1e3).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + 'rb';
  return val.toLocaleString('id-ID', { maximumFractionDigits: 1 });
}

function kpiCards(data, unit) {
  const s = data.summary || {};
  const isOver = Number(s.achievementPct) >= 100;
  return `<div class="pgd-kpi-grid">
    <article class="pgd-kpi">
      <div class="pgd-kpi-top"><span class="pgd-kpi-label">Target Pengadaan</span><span class="pgd-kpi-icon">${icon('box')}</span></div>
      <div class="pgd-kpi-value">${number(s.targetKg, unit)}<span>${unit}</span></div>
      <div class="pgd-kpi-sub">Total target tahun 2026 (3 wilayah)</div>
    </article>
    <article class="pgd-kpi">
      <div class="pgd-kpi-top"><span class="pgd-kpi-label">Realisasi S/D Hari Ini</span><span class="pgd-kpi-icon">${icon('wheat')}</span></div>
      <div class="pgd-kpi-value">${number(s.realizedKg, unit)}<span>${unit}</span></div>
      <div class="pgd-kpi-sub">${isOver ? 'Melampaui target' : 'Sisa ' + number(Math.max(0, s.remainingKg), unit) + ' ' + unit} · <b>${fmtPct(s.achievementPct)}</b></div>
    </article>
    <article class="pgd-kpi">
      <div class="pgd-kpi-top"><span class="pgd-kpi-label">${h(s.highlightLabel || 'Sorotan')}</span><span class="pgd-kpi-icon">${icon('chart')}</span></div>
      <div class="pgd-kpi-value">${number(s.highlightValueKg, unit)}<span>${unit}</span></div>
      <div class="pgd-kpi-sub">${fmtPct(s.highlightPct)} · ${h(s.secondaryNote || '')}</div>
    </article>
    <article class="pgd-kpi">
      <div class="pgd-kpi-top"><span class="pgd-kpi-label">Nilai PO ERP &amp; Vendor</span><span class="pgd-kpi-icon">${icon('users')}</span></div>
      <div class="pgd-kpi-value">${h(fmtRp(s.poValueRp))}</div>
      <div class="pgd-kpi-sub">${s.vendorCount || 0} vendor aktif · ${(s.poCount || 0).toLocaleString('id-ID')} PO (${(s.txCount || 0).toLocaleString('id-ID')} baris)</div>
    </article>
  </div>`;
}

function regionsPanel(data, unit) {
  const regions = data.regions || [];
  return `<section class="panel">
    <div class="panel-heading">
      <div>
        <h2>Capaian Per Wilayah</h2>
        <p>Perbandingan target vs realisasi pengadaan untuk Bojonegoro, Lamongan, dan Tuban (${unit}).</p>
      </div>
      ${badge('3 Wilayah', 'green')}
    </div>
    <div class="pgd-region-grid">
      ${regions.map(r => {
        const pct = Number(r.achievementPct || 0);
        const pillCls = pct >= 100 ? 'over' : pct < 80 ? 'warn' : '';
        return `<div class="pgd-region-card">
          <div class="pgd-region-head">
            <b>${h(r.name)}</b>
            <span class="pgd-pct-pill ${pillCls}">${fmtPct(pct)}</span>
          </div>
          <div class="pgd-progress-track">
            <div class="pgd-progress-fill" style="width:${Math.min(100, Math.max(0, pct))}%"></div>
          </div>
          <div class="pgd-region-meta">
            <span>Target: <b>${number(r.targetKg, unit)} ${unit}</b></span>
            <span>Realisasi: <b>${number(r.realizedKg, unit)} ${unit}</b></span>
            <span>${r.remainingKg < 0 ? 'Surplus' : 'Sisa Target'}: <b>${number(Math.abs(r.remainingKg), unit)} ${unit}</b></span>
            ${r.setaraRealizedKg ? `<span>Setara Beras: <b>${number(r.setaraRealizedKg, unit)} ${unit}</b> (${fmtPct(r.setaraPct)})</span>` : ''}
          </div>
        </div>`;
      }).join('')}
    </div>
  </section>`;
}

function breakdownPanel(data, unit) {
  const items = data.breakdown || [];
  const total = items.reduce((s, it) => s + Number(it.valueKg || 0), 0) || 1;
  return `<section class="panel">
    <div class="panel-heading">
      <div>
        <h2>${h(data.breakdownTitle || 'Komposisi Pengadaan')}</h2>
        <p>Proporsi serapan berdasarkan kategori sumber / kemasan.</p>
      </div>
    </div>
    <div class="pgd-ratio-wrap">
      <div class="pgd-ratio-track">
        ${items.map(it => `<div class="pgd-seg-${it.tone === 'teal' ? 'teal' : 'emerald'}" style="width:${(it.valueKg / total * 100).toFixed(2)}%" title="${h(it.label)}: ${number(it.valueKg, unit)} ${unit}"></div>`).join('')}
      </div>
      <div class="pgd-ratio-cards">
        ${items.map(it => `<div class="pgd-ratio-card">
          <small>${h(it.label)}</small>
          <strong>${number(it.valueKg, unit)} ${unit}</strong>
          <span>${fmtPct(it.pct)} dari total</span>
        </div>`).join('')}
      </div>
    </div>
  </section>`;
}

function monthlyPanel(data, unit) {
  const monthly = data.monthly || [];
  const maxVal = Math.max(1, ...monthly.map(m => Number(m.totalKg || 0)));
  return `<section class="panel">
    <div class="panel-heading">
      <div>
        <h2>Tren Realisasi Bulanan 2026</h2>
        <p>Akumulasi serapan bulanan (${unit}) dari Januari hingga Desember.</p>
      </div>
      ${badge('Jan – Des 2026', 'green')}
    </div>
    <div class="pgd-chart-scroll">
      <div class="pgd-bar-chart">
        ${monthly.map(m => {
          const val = Number(m.totalKg || 0);
          const pct = Math.max(0, Math.min(100, (val / maxVal) * 100));
          return `<div class="pgd-bar-col" title="${h(m.month)}: ${number(val, unit)} ${unit}">
            <span class="pgd-bar-val">${val > 0 ? shortQty(val, unit) : '—'}</span>
            <div class="pgd-bar-track-v">
              <div class="pgd-bar-fill-v ${val > 0 ? '' : 'zero'}" style="height:${val > 0 ? Math.max(3, pct).toFixed(1) : 1.5}%"></div>
            </div>
            <span class="pgd-bar-lbl">${h(m.month)}</span>
          </div>`;
        }).join('')}
      </div>
    </div>
  </section>`;
}

function vendorsTable(data, state, unit) {
  const q = (state.vendorSearch || '').trim().toLowerCase();
  const filtered = (data.vendors || []).filter(v => {
    if (state.region !== 'all' && v.region !== state.region) return false;
    if (state.category !== 'all' && v.category !== state.category) return false;
    if (q && !`${v.name} ${v.category} ${v.region} ${v.desa} ${v.kecamatan} ${v.kemasan || ''}`.toLowerCase().includes(q)) return false;
    return true;
  });
  const categories = [...new Set((data.vendors || []).map(v => v.category).filter(Boolean))].sort();
  const pageSize = 15;
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  state.vendorPage = Math.min(state.vendorPage || 1, pages);
  const rows = filtered.slice((state.vendorPage - 1) * pageSize, state.vendorPage * pageSize);

  return `<section class="panel table-panel">
    <div class="panel-heading table-title">
      <div>
        <h2>Rekap Vendor &amp; Mitra <span class="count-pill">${filtered.length}</span></h2>
        <p>Daftar serapan per vendor, desa/kecamatan, dan kategori (${unit}).</p>
      </div>
      <div class="table-actions">
        <a class="btn small" href="/api/pengadaan.csv?komoditi=${h(data.id)}&type=vendors">${icon('download')} Ekspor CSV</a>
      </div>
    </div>
    <div class="table-toolbar multi-toolbar">
      <div class="toolbar-search-row">
        <label class="search-field">${icon('search')}<input id="pgd-vendor-search" type="search" placeholder="Cari vendor, desa, kecamatan…" value="${h(state.vendorSearch || '')}" autocomplete="off"></label>
        <div class="results-tag"><b>${filtered.length}</b> dari ${(data.vendors || []).length} vendor</div>
      </div>
      <div class="toolbar-filters-row">
        <div class="filter-group">
          <label for="pgd-region-filter">${icon('pin')} Wilayah:</label>
          <select id="pgd-region-filter">
            <option value="all" ${state.region === 'all' ? 'selected' : ''}>Semua Wilayah</option>
            <option value="Bojonegoro" ${state.region === 'Bojonegoro' ? 'selected' : ''}>Bojonegoro</option>
            <option value="Lamongan" ${state.region === 'Lamongan' ? 'selected' : ''}>Lamongan</option>
            <option value="Tuban" ${state.region === 'Tuban' ? 'selected' : ''}>Tuban</option>
          </select>
        </div>
        <div class="filter-group">
          <label for="pgd-cat-filter">${icon('filter')} Kategori:</label>
          <select id="pgd-cat-filter">
            <option value="all" ${state.category === 'all' ? 'selected' : ''}>Semua Kategori</option>
            ${categories.map(c => `<option value="${h(c)}" ${state.category === c ? 'selected' : ''}>${h(c)}</option>`).join('')}
          </select>
        </div>
      </div>
    </div>
    <div class="table-scroll">
      <table>
        <thead>
          <tr>
            <th>No</th>
            <th>Vendor / Mitra</th>
            <th>Kategori</th>
            <th>Wilayah</th>
            <th>Desa / Kecamatan</th>
            ${data.id === 'jagung' ? '<th>Kemasan</th>' : ''}
            <th class="numeric">S/D Kemarin (${unit})</th>
            <th class="numeric">Hari Ini (${unit})</th>
            <th class="numeric">Total (${unit})</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map((v, idx) => `<tr>
            <td>${(state.vendorPage - 1) * pageSize + idx + 1}</td>
            <td><b>${h(v.name)}</b></td>
            <td>${badge(v.category || '—', v.category === 'MPP' ? 'green' : 'muted')}</td>
            <td>${h(v.region || '—')}</td>
            <td>${h([v.desa, v.kecamatan].filter(Boolean).join(', ') || '—')}</td>
            ${data.id === 'jagung' ? `<td>${badge(v.kemasan || '50 KG', String(v.kemasan || '').includes('CURAH') ? 'amber' : 'green')}</td>` : ''}
            <td class="numeric">${number(v.prevKg, unit)}</td>
            <td class="numeric">${number(v.todayKg, unit)}</td>
            <td class="numeric"><b>${number(v.totalKg, unit)}</b></td>
          </tr>`).join('') || `<tr><td colspan="${data.id === 'jagung' ? 9 : 8}">${empty('Vendor tidak ditemukan', 'Ubah kata kunci atau filter wilayah.', 'search')}</td></tr>`}
        </tbody>
      </table>
    </div>
    <div class="table-bottom">
      <span>Halaman ${state.vendorPage} / ${pages}</span>
      <div class="pagination">
        <button class="btn small" data-action="vendor-prev" ${state.vendorPage <= 1 ? 'disabled' : ''}>Sebelumnya</button>
        <button class="btn small" data-action="vendor-next" ${state.vendorPage >= pages ? 'disabled' : ''}>Berikutnya</button>
      </div>
    </div>
  </section>`;
}

function targetsTable(data, state, unit) {
  const isJagung = data.id === 'jagung';
  const rows = data.targets || [];
  return `<section class="panel table-panel">
    <div class="panel-heading table-title">
      <div>
        <h2>${isJagung ? 'Rekap Kelompok / Instansi (Polres)' : 'Target & Realisasi Mitra Pangan'} <span class="count-pill">${rows.length}</span></h2>
        <p>${isJagung ? 'Rangkuman serapan jagung per kelompok pendamping & kemasan.' : 'Perbandingan target setara beras terhadap realisasi GKP & beras.'}</p>
      </div>
    </div>
    <div class="table-scroll">
      <table>
        <thead>
          <tr>
            <th>No</th>
            <th>${isJagung ? 'Kelompok / Keterangan' : 'Nama Mitra'}</th>
            <th>Wilayah</th>
            <th>${isJagung ? 'Jumlah Vendor' : 'Status'}</th>
            ${isJagung ? `<th class="numeric">Polos 50 Kg (${unit})</th><th class="numeric">Curah (${unit})</th><th class="numeric">Total (${unit})</th><th class="numeric">Porsi (%)</th>`
              : `<th class="numeric">Target Setara (${unit})</th><th class="numeric">Realisasi GKP (${unit})</th><th class="numeric">Real. Setara (${unit})</th><th class="numeric">Sisa / Surplus (${unit})</th><th class="numeric">Capaian</th>`}
          </tr>
        </thead>
        <tbody>
          ${rows.map((t, i) => `<tr>
            <td>${i + 1}</td>
            <td><b>${h(t.name)}</b></td>
            <td>${h(t.region || '—')}</td>
            <td>${badge(t.registered || '—', t.registered === 'Terdaftar' ? 'green' : 'muted')}</td>
            ${isJagung
              ? `<td class="numeric">${number(t.realGkpKg, unit)}</td><td class="numeric">${number(t.realBerasKg, unit)}</td><td class="numeric"><b>${number(t.realSetaraKg, unit)}</b></td><td class="numeric">${fmtPct(t.achievementPct)}</td>`
              : `<td class="numeric">${number(t.targetKg, unit)}</td><td class="numeric">${number(t.realGkpKg, unit)}</td><td class="numeric"><b>${number(t.realSetaraKg, unit)}</b></td><td class="numeric">${t.remainingKg < 0 ? `<span class="text-green">+${number(Math.abs(t.remainingKg), unit)}</span>` : number(t.remainingKg, unit)}</td><td class="numeric">${t.achievementPct !== null ? badge(fmtPct(t.achievementPct), t.achievementPct >= 100 ? 'green' : 'amber') : '—'}</td>`}
          </tr>`).join('') || `<tr><td colspan="9">${empty('Belum ada data', 'Data target belum tersedia.', 'database')}</td></tr>`}
        </tbody>
      </table>
    </div>
  </section>`;
}

function transactionsTable(data, state, unit) {
  const q = (state.txSearch || '').trim().toLowerCase();
  const filtered = (data.transactions || []).filter(t => {
    if (state.txRegion !== 'all' && t.gudang !== state.txRegion) return false;
    if (q && !`${t.poNo} ${t.mitra} ${t.gudang} ${t.sku} ${t.qcNo} ${t.inNo}`.toLowerCase().includes(q)) return false;
    return true;
  });
  const pageSize = 20;
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  state.txPage = Math.min(state.txPage || 1, pages);
  const rows = filtered.slice((state.txPage - 1) * pageSize, state.txPage * pageSize);

  return `<section class="panel table-panel">
    <div class="panel-heading table-title">
      <div>
        <h2>Transaksi ERP (PO / LHPK / Inbound) <span class="count-pill">${filtered.length.toLocaleString('id-ID')}</span></h2>
        <p>Rincian Purchase Order, QC/LHPK, dan dokumen pemasukan gudang (${unit}).</p>
      </div>
      <div class="table-actions">
        <a class="btn small" href="/api/pengadaan.csv?komoditi=${h(data.id)}&type=transactions">${icon('download')} Ekspor CSV</a>
      </div>
    </div>
    <div class="table-toolbar multi-toolbar">
      <div class="toolbar-search-row">
        <label class="search-field">${icon('search')}<input id="pgd-tx-search" type="search" placeholder="Cari No PO, mitra, SKU, LHPK, atau Inbound…" value="${h(state.txSearch || '')}" autocomplete="off"></label>
        <div class="results-tag"><b>${filtered.length.toLocaleString('id-ID')}</b> baris transaksi</div>
      </div>
      <div class="toolbar-filters-row">
        <div class="filter-group">
          <label for="pgd-tx-region">${icon('pin')} Wilayah/Gudang:</label>
          <select id="pgd-tx-region">
            <option value="all" ${state.txRegion === 'all' ? 'selected' : ''}>Semua</option>
            <option value="Bojonegoro" ${state.txRegion === 'Bojonegoro' ? 'selected' : ''}>Bojonegoro</option>
            <option value="Lamongan" ${state.txRegion === 'Lamongan' ? 'selected' : ''}>Lamongan</option>
            <option value="Tuban" ${state.txRegion === 'Tuban' ? 'selected' : ''}>Tuban</option>
          </select>
        </div>
      </div>
    </div>
    <div class="table-scroll">
      <table>
        <thead>
          <tr>
            <th>No PO</th>
            <th>Tgl PO</th>
            <th>Mitra</th>
            <th>Wilayah</th>
            <th class="numeric">Kuantum PO (${unit})</th>
            <th class="numeric">Total Nilai</th>
            <th>LHPK / QC</th>
            <th class="numeric">Qty IN (${unit})</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(t => `<tr>
            <td><b>${h(t.poNo || '—')}</b></td>
            <td>${h(t.poDate || '—')}</td>
            <td>${h(t.mitra || '—')}</td>
            <td>${h(t.gudang || '—')}</td>
            <td class="numeric">${t.qtyKg ? number(t.qtyKg, unit) : '—'}</td>
            <td class="numeric" title="${h(fmtRpFull(t.totalRp))}">${t.totalRp ? fmtRp(t.totalRp) : '—'}</td>
            <td><small>${h(t.qcNo || '—')}</small></td>
            <td class="numeric"><b>${number(t.inKg || t.qcKg, unit)}</b></td>
          </tr>`).join('') || `<tr><td colspan="8">${empty('Transaksi tidak ditemukan', 'Coba ubah filter atau kata pencarian.', 'search')}</td></tr>`}
        </tbody>
      </table>
    </div>
    <div class="table-bottom">
      <span>Halaman ${state.txPage} / ${pages}</span>
      <div class="pagination">
        <button class="btn small" data-action="tx-prev" ${state.txPage <= 1 ? 'disabled' : ''}>Sebelumnya</button>
        <button class="btn small" data-action="tx-next" ${state.txPage >= pages ? 'disabled' : ''}>Berikutnya</button>
      </div>
    </div>
  </section>`;
}

export function pengadaanDashboardView(data, state, unit) {
  if (!data) return empty('Data Pengadaan belum tersedia', 'Pastikan file data/source/pengadaan.xlsx ada di server.');
  const tabs = [
    ['overview', 'Ringkasan & Wilayah'],
    ['vendors', `Rekap Vendor (${(data.vendors || []).length})`],
    ['targets', data.id === 'jagung' ? 'Kelompok / Polres' : 'Target Mitra'],
    ['transactions', `Transaksi ERP (${(data.transactions || []).length.toLocaleString('id-ID')})`]
  ];

  let body = '';
  if (state.tab === 'vendors') body = vendorsTable(data, state, unit);
  else if (state.tab === 'targets') body = targetsTable(data, state, unit);
  else if (state.tab === 'transactions') body = transactionsTable(data, state, unit);
  else {
    body = kpiCards(data, unit)
      + regionsPanel(data, unit)
      + `<div class="pgd-split-grid">${monthlyPanel(data, unit)}${breakdownPanel(data, unit)}</div>`;
  }

  return `<div class="pgd-tabs" role="tablist">
    ${tabs.map(([id, label]) => `<button type="button" role="tab" aria-selected="${state.tab === id}" class="${state.tab === id ? 'active' : ''}" data-action="pgd-tab" data-tab="${id}">${h(label)}</button>`).join('')}
  </div>${body}`;
}

