import { h, icon, number, badge, empty } from './lib.js';

function fmtRp(v) {
  const n = Number(v || 0);
  if (!n) return 'Rp 0';
  if (n >= 1e12) return `Rp ${(n / 1e12).toLocaleString('id-ID', { maximumFractionDigits: 2 })} T`;
  if (n >= 1e9) return `Rp ${(n / 1e9).toLocaleString('id-ID', { maximumFractionDigits: 2 })} M`;
  if (n >= 1e6) return `Rp ${(n / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 2 })} Jt`;
  return `Rp ${n.toLocaleString('id-ID', { maximumFractionDigits: 0 })}`;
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

function kpiGrid(data, unit) {
  const s = data.summary || {};
  return `<div class="ppp-kpi-grid">
    <article class="ppp-kpi">
      <div class="ppp-kpi-top"><span class="ppp-kpi-label">Total Realisasi SPHP</span><span class="ppp-kpi-icon">${icon('wheat')}</span></div>
      <div class="ppp-kpi-value">${number(s.totalRealizedKg, unit)}<span>${unit}</span></div>
      <div class="ppp-kpi-sub">Target ${number(s.totalTargetKg, unit)} ${unit} · <b>${fmtPct(s.achievementPct)}</b> (${s.remainingKg < 0 ? 'Surplus ' + number(Math.abs(s.remainingKg), unit) : 'Sisa ' + number(s.remainingKg, unit)} ${unit})</div>
    </article>
    <article class="ppp-kpi">
      <div class="ppp-kpi-top"><span class="ppp-kpi-label">Jumlah Pelanggan</span><span class="ppp-kpi-icon">${icon('users')}</span></div>
      <div class="ppp-kpi-value">${(s.customerCount || 0).toLocaleString('id-ID')}<span>pelanggan</span></div>
      <div class="ppp-kpi-sub">Total nilai penjualan: <b>${h(fmtRp(s.totalValueRp))}</b></div>
    </article>
    <article class="ppp-kpi">
      <div class="ppp-kpi-top"><span class="ppp-kpi-label">Pasar &amp; Pelanggan Pasar</span><span class="ppp-kpi-icon">${icon('warehouse')}</span></div>
      <div class="ppp-kpi-value">${(s.pasarCount || 0).toLocaleString('id-ID')}<span>pasar</span></div>
      <div class="ppp-kpi-sub"><b>${(s.customersInPasarCount || 0).toLocaleString('id-ID')}</b> pelanggan aktif di dalam pasar</div>
    </article>
    <article class="ppp-kpi">
      <div class="ppp-kpi-top"><span class="ppp-kpi-label">Saluran Penjualan</span><span class="ppp-kpi-icon">${icon('chart')}</span></div>
      <div class="ppp-kpi-value">${(s.channelCount || 0).toLocaleString('id-ID')}<span>saluran</span></div>
      <div class="ppp-kpi-sub">Mencakup Pasar Rakyat, GPM, RPK, Ritel &amp; KDMP</div>
    </article>
    <article class="ppp-kpi">
      <div class="ppp-kpi-top"><span class="ppp-kpi-label">Jumlah Transaksi</span><span class="ppp-kpi-icon">${icon('file')}</span></div>
      <div class="ppp-kpi-value">${(s.txCount || 0).toLocaleString('id-ID')}<span>transaksi</span></div>
      <div class="ppp-kpi-sub">${(s.rowCount || 0).toLocaleString('id-ID')} baris pengiriman${s.returCount ? ` · ${s.returCount} retur` : ''}</div>
    </article>
    <article class="ppp-kpi">
      <div class="ppp-kpi-top"><span class="ppp-kpi-label">Rata-rata Transaksi</span><span class="ppp-kpi-icon">${icon('clock')}</span></div>
      <div class="ppp-kpi-value">${Number(s.avgTxPerDay || 0).toLocaleString('id-ID', { maximumFractionDigits: 1 })}<span>tx/hari</span></div>
      <div class="ppp-kpi-sub">Harian: <b>${number(s.avgKgPerDay, unit)} ${unit}/hr</b> · Bulanan: <b>${Number(s.avgTxPerMonth || 0).toLocaleString('id-ID', { maximumFractionDigits: 0 })} tx/bln</b></div>
    </article>
  </div>`;
}

function regionsPanel(data, unit) {
  return `<section class="panel">
    <div class="panel-heading">
      <div>
        <h2>Realisasi &amp; Target Per Kabupaten</h2>
        <p>Perbandingan target penyaluran SPHP, realisasi, persentase capaian, dan sisa/surplus target (${unit}).</p>
      </div>
      ${badge('3 Kabupaten', 'blue')}
    </div>
    <div class="ppp-region-grid">
      ${(data.regions || []).map(r => {
        const pct = Number(r.achievementPct || 0);
        return `<div class="ppp-region-card">
          <div class="ppp-region-head">
            <b>${h(r.name)}</b>
            <span class="ppp-pct-pill ${pct >= 100 ? 'over' : ''}">${fmtPct(pct)}</span>
          </div>
          <div class="ppp-progress-track"><div class="ppp-progress-fill" style="width:${Math.min(100, Math.max(0, pct))}%"></div></div>
          <div class="ppp-region-meta">
            <span>Target: <b>${number(r.targetKg, unit)} ${unit}</b></span>
            <span>Realisasi: <b>${number(r.realizedKg, unit)} ${unit}</b></span>
            <span>${r.remainingKg < 0 ? 'Surplus Target' : 'Sisa Target'}: <b>${number(Math.abs(r.remainingKg), unit)} ${unit}</b></span>
            <span>Pelanggan &amp; Transaksi: <b>${r.customerCount}</b> plg · <b>${r.txCount.toLocaleString('id-ID')}</b> tx</span>
          </div>
        </div>`;
      }).join('')}
    </div>
  </section>`;
}

function channelsPanel(data, state, unit) {
  const reg = state.region || 'all';
  const list = (data.channels || []).map(c => {
    const val = reg === 'all' ? c.realizedKg : (c.byRegion?.[reg] || 0);
    return { ...c, displayKg: val };
  }).sort((a, b) => b.displayKg - a.displayKg);
  const total = list.reduce((s, c) => s + c.displayKg, 0) || 1;
  const maxVal = Math.max(1, ...list.map(c => c.displayKg));

  return `<section class="panel">
    <div class="panel-heading">
      <div>
        <h2>Realisasi Per Saluran Penjualan</h2>
        <p>Distribusi kuantum dan persentase penyaluran per saluran (${reg === 'all' ? 'Semua Kabupaten' : reg}).</p>
      </div>
      <div class="filter-group">
        <select id="ppp-region-filter" aria-label="Filter kabupaten saluran">
          <option value="all" ${reg === 'all' ? 'selected' : ''}>Semua Kabupaten</option>
          <option value="Bojonegoro" ${reg === 'Bojonegoro' ? 'selected' : ''}>Bojonegoro</option>
          <option value="Lamongan" ${reg === 'Lamongan' ? 'selected' : ''}>Lamongan</option>
          <option value="Tuban" ${reg === 'Tuban' ? 'selected' : ''}>Tuban</option>
        </select>
      </div>
    </div>
    <div class="ppp-channel-list">
      ${list.map(c => {
        const pct = (c.displayKg / total) * 100;
        const barW = (c.displayKg / maxVal) * 100;
        return `<div class="ppp-channel-row">
          <div class="ppp-channel-name"><b>${h(c.name)}</b><small>${c.customerCount} pelanggan · ${c.txCount.toLocaleString('id-ID')} tx</small></div>
          <div class="ppp-channel-bar"><div class="ppp-channel-fill" style="width:${barW.toFixed(1)}%"></div></div>
          <div class="ppp-channel-val"><b>${number(c.displayKg, unit)} ${unit}</b><small>${fmtPct(pct)}</small></div>
        </div>`;
      }).join('')}
    </div>
  </section>`;
}

function trendsView(data, state, unit) {
  const monthly = data.monthly || [];
  const maxM = Math.max(1, ...monthly.map(m => m.totalKg));
  const maxRegM = Math.max(1, ...monthly.flatMap(m => [m.regions.Bojonegoro, m.regions.Lamongan, m.regions.Tuban]));

  const monthsAvailable = [...new Set((data.daily || []).map(d => d.date.slice(0, 7)))];
  if (!state.trendMonth || !monthsAvailable.includes(state.trendMonth)) {
    state.trendMonth = monthsAvailable[monthsAvailable.length - 1] || '';
  }
  const dailyFiltered = (data.daily || []).filter(d => !state.trendMonth || d.date.startsWith(state.trendMonth));
  const maxD = Math.max(1, ...dailyFiltered.map(d => d.totalKg));

  return `
  <section class="panel">
    <div class="panel-heading">
      <div>
        <h2>Tren Realisasi Bulanan 2026</h2>
        <p>Total penyaluran SPHP per bulan (${unit}).</p>
      </div>
      ${badge('Jan – Des 2026', 'blue')}
    </div>
    <div class="ppp-chart-scroll">
      <div class="ppp-bar-chart">
        ${monthly.map(m => {
          const pct = m.totalKg > 0 ? Math.max(3, (m.totalKg / maxM) * 100) : 1.5;
          return `<div class="ppp-bar-col" title="${h(m.month)}: ${number(m.totalKg, unit)} ${unit} (${m.txCount} tx)">
            <span class="ppp-bar-val">${m.totalKg > 0 ? shortQty(m.totalKg, unit) : '—'}</span>
            <div class="ppp-bar-track-v"><div class="ppp-bar-fill-v ${m.totalKg > 0 ? '' : 'zero'}" style="height:${pct.toFixed(1)}%"></div></div>
            <span class="ppp-bar-lbl">${h(m.month)}</span>
          </div>`;
        }).join('')}
      </div>
    </div>
  </section>

  <section class="panel">
    <div class="panel-heading">
      <div>
        <h2>Tren Realisasi Antar Kabupaten</h2>
        <p>Perbandingan bulanan Bojonegoro, Lamongan, dan Tuban (${unit}) lengkap dengan matriks angka per bulan.</p>
      </div>
      <div class="ppp-legend-pills">
        <span class="ppp-leg-item"><i style="background:#0e7490"></i>Bojonegoro</span>
        <span class="ppp-leg-item"><i style="background:#06b6d4"></i>Lamongan</span>
        <span class="ppp-leg-item"><i style="background:#f59e0b"></i>Tuban</span>
      </div>
    </div>
    <div class="ppp-chart-scroll">
      <div class="ppp-reg-matrix">
        <div class="ppp-reg-plot">
          <div class="ppp-reg-label-col"></div>
          ${monthly.map(m => {
            const vB = m.regions.Bojonegoro || 0;
            const vL = m.regions.Lamongan || 0;
            const vT = m.regions.Tuban || 0;
            const hB = vB > 0 ? Math.max(4, (vB / maxRegM) * 100) : 0;
            const hL = vL > 0 ? Math.max(4, (vL / maxRegM) * 100) : 0;
            const hT = vT > 0 ? Math.max(4, (vT / maxRegM) * 100) : 0;
            return `<div class="ppp-reg-col" title="${h(m.month)} · Bojonegoro: ${number(vB, unit)} ${unit} | Lamongan: ${number(vL, unit)} ${unit} | Tuban: ${number(vT, unit)} ${unit}">
              <div class="ppp-reg-bars">
                <span class="ppp-seg-bjn" style="height:${hB.toFixed(1)}%"></span>
                <span class="ppp-seg-lmg" style="height:${hL.toFixed(1)}%"></span>
                <span class="ppp-seg-tbn" style="height:${hT.toFixed(1)}%"></span>
              </div>
              <div class="ppp-reg-month">${h(m.month)}</div>
            </div>`;
          }).join('')}
        </div>
        <div class="ppp-reg-data-row">
          <div class="ppp-reg-label-col"><i style="background:#0e7490"></i><span>Bojonegoro</span></div>
          ${monthly.map(m => `<div class="ppp-reg-cell">${m.regions.Bojonegoro > 0 ? shortQty(m.regions.Bojonegoro, unit) : '—'}</div>`).join('')}
        </div>
        <div class="ppp-reg-data-row">
          <div class="ppp-reg-label-col"><i style="background:#06b6d4"></i><span>Lamongan</span></div>
          ${monthly.map(m => `<div class="ppp-reg-cell">${m.regions.Lamongan > 0 ? shortQty(m.regions.Lamongan, unit) : '—'}</div>`).join('')}
        </div>
        <div class="ppp-reg-data-row">
          <div class="ppp-reg-label-col"><i style="background:#f59e0b"></i><span>Tuban</span></div>
          ${monthly.map(m => `<div class="ppp-reg-cell">${m.regions.Tuban > 0 ? shortQty(m.regions.Tuban, unit) : '—'}</div>`).join('')}
        </div>
      </div>
    </div>
  </section>

  <section class="panel">
    <div class="panel-heading">
      <div>
        <h2>Tren Realisasi Harian</h2>
        <p>Penyaluran harian pada bulan terpilih (${dailyFiltered.length} hari aktif).</p>
      </div>
      <div class="filter-group">
        <select id="ppp-trend-month" aria-label="Pilih bulan tren harian">
          ${monthsAvailable.map(m => `<option value="${h(m)}" ${m === state.trendMonth ? 'selected' : ''}>${h(m)}</option>`).join('')}
        </select>
      </div>
    </div>
    <div class="ppp-chart-scroll">
      <div class="ppp-bar-chart">
        ${dailyFiltered.map(d => {
          const pct = Math.max(3, (d.totalKg / maxD) * 100);
          return `<div class="ppp-bar-col" title="${h(d.date)}: ${number(d.totalKg, unit)} ${unit} (${d.txCount} tx)">
            <span class="ppp-bar-val">${shortQty(d.totalKg, unit)}</span>
            <div class="ppp-bar-track-v"><div class="ppp-bar-fill-v" style="height:${pct.toFixed(1)}%"></div></div>
            <span class="ppp-bar-lbl">${h(d.date.slice(8, 10))}</span>
          </div>`;
        }).join('') || empty('Tidak ada transaksi pada bulan ini', '')}
      </div>
    </div>
  </section>`;
}

function rankingView(data, state, unit) {
  const channels = data.channels || [];
  if (!state.selectedChannel || !channels.some(c => c.name === state.selectedChannel)) {
    state.selectedChannel = channels[0]?.name || '';
  }
  const activeCh = channels.find(c => c.name === state.selectedChannel);

  return `
  <section class="panel">
    <div class="panel-heading">
      <div>
        <h2>Top 5 Pelanggan Per Saluran</h2>
        <p>5 pelanggan dengan realisasi terbesar pada saluran terpilih.</p>
      </div>
      <div class="filter-group">
        <select id="ppp-channel-select" aria-label="Pilih saluran penjualan">
          ${channels.map(c => `<option value="${h(c.name)}" ${c.name === state.selectedChannel ? 'selected' : ''}>${h(c.name)}</option>`).join('')}
        </select>
      </div>
    </div>
    <div class="table-scroll">
      <table>
        <thead><tr><th>Peringkat</th><th>Nama Pelanggan</th><th>Kabupaten</th><th>Zona / Pasar</th><th>Transaksi</th><th>Realisasi (${unit})</th></tr></thead>
        <tbody>
          ${(activeCh?.top5 || []).map((c, i) => `<tr>
            <td><span class="partner-code">#${i + 1}</span></td>
            <td><b>${h(c.name)}</b><small class="block muted">${h(c.id)}</small></td>
            <td>${h(c.region)}</td>
            <td>${h(c.zona)}</td>
            <td>${c.txCount.toLocaleString('id-ID')}</td>
            <td><b>${number(c.totalKg, unit)}</b></td>
          </tr>`).join('') || '<tr><td colspan="6">Belum ada data pelanggan.</td></tr>'}
        </tbody>
      </table>
    </div>
  </section>

  <div class="ppp-split-grid">
    <section class="panel table-panel">
      <div class="panel-heading">
        <div>
          <h2>Pelanggan Kuantum Terbanyak</h2>
          <p>Top 15 pelanggan berdasarkan total kuantum kirim (${unit}).</p>
        </div>
        <a class="btn small" href="/api/ppp.csv?type=customers">${icon('download')} CSV</a>
      </div>
      <div class="table-scroll">
        <table>
          <thead><tr><th>No</th><th>Pelanggan</th><th>Saluran</th><th>Kabupaten</th><th>Kuantum (${unit})</th></tr></thead>
          <tbody>
            ${(data.topCustomersByQty || []).slice(0, 15).map((c, i) => `<tr>
              <td>${i + 1}</td>
              <td><b>${h(c.name)}</b><small class="block muted">${h(c.zona)}</small></td>
              <td>${h(c.channel)}</td>
              <td>${h(c.region)}</td>
              <td><b>${number(c.totalKg, unit)}</b></td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>
    </section>

    <section class="panel table-panel">
      <div class="panel-heading">
        <div>
          <h2>Pelanggan Transaksi Terbanyak</h2>
          <p>Top 15 pelanggan berdasarkan frekuensi transaksi (No SO).</p>
        </div>
      </div>
      <div class="table-scroll">
        <table>
          <thead><tr><th>No</th><th>Pelanggan</th><th>Saluran</th><th>Kabupaten</th><th>Transaksi</th><th>Kuantum (${unit})</th></tr></thead>
          <tbody>
            ${(data.topCustomersByTx || []).slice(0, 15).map((c, i) => `<tr>
              <td>${i + 1}</td>
              <td><b>${h(c.name)}</b><small class="block muted">${h(c.zona)}</small></td>
              <td>${h(c.channel)}</td>
              <td>${h(c.region)}</td>
              <td><b>${c.txCount.toLocaleString('id-ID')}</b></td>
              <td>${number(c.totalKg, unit)}</td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>
    </section>
  </div>`;
}

function riskView(data, state, unit) {
  const risk = data.risk || {};
  const sub = state.riskTab || 'interval';
  const radius = Number(state.riskRadius || 100);
  const q = (state.riskSearch || '').trim().toLowerCase();

  const intervalRows = (risk.shortIntervalTx || []).filter(t => {
    if (q && !`${t.customerName} ${t.customerId} ${t.channel} ${t.region} ${t.zona}`.toLowerCase().includes(q)) return false;
    return true;
  });
  const nearbyRows = (risk.nearbyPairs || []).filter(p => {
    if (p.distMeters > radius) return false;
    if (q && !`${p.a.name} ${p.b.name} ${p.a.address} ${p.b.address} ${p.a.zona}`.toLowerCase().includes(q)) return false;
    return true;
  });

  const pageSize = 15;
  const activeList = sub === 'interval' ? intervalRows : nearbyRows;
  const pages = Math.max(1, Math.ceil(activeList.length / pageSize));
  state.riskPage = Math.min(state.riskPage || 1, pages);
  const slice = activeList.slice((state.riskPage - 1) * pageSize, state.riskPage * pageSize);

  return `
  <div class="ppp-subtabs">
    <button type="button" class="ppp-chip ${sub === 'interval' ? 'active' : ''}" data-action="risk-tab" data-tab="interval">Jeda Transaksi &lt; 2 Hari (${risk.shortIntervalCount || 0})</button>
    <button type="button" class="ppp-chip ${sub === 'nearby' ? 'active' : ''}" data-action="risk-tab" data-tab="nearby">Lokasi / Alamat Berdekatan (${nearbyRows.length})</button>
  </div>

  <section class="panel table-panel">
    <div class="panel-heading table-title">
      <div>
        <h2>${sub === 'interval' ? 'Pelanggan dengan Jeda Transaksi < 2 Hari' : 'Pelanggan dengan Alamat / Lokasi Berdekatan'} <span class="count-pill">${activeList.length}</span></h2>
        <p>${sub === 'interval'
          ? `Terdeteksi ${risk.shortIntervalCustomerCount || 0} pelanggan melakukan pembelian berulang dalam selisih 0–1 hari.`
          : `Pasangan pelanggan berbeda dengan jarak koordinat ≤ ${radius} meter.`}</p>
      </div>
      <div class="table-actions">
        <a class="btn small" href="/api/ppp.csv?type=${sub === 'interval' ? 'short_interval' : 'nearby'}">${icon('download')} Ekspor CSV</a>
      </div>
    </div>
    <div class="table-toolbar multi-toolbar">
      <div class="toolbar-search-row">
        <label class="search-field">${icon('search')}<input id="ppp-risk-search" type="search" placeholder="Cari pelanggan, saluran, alamat, zona…" value="${h(state.riskSearch || '')}" autocomplete="off"></label>
        ${sub === 'nearby' ? `<div class="filter-group">
          <label for="ppp-risk-radius">${icon('pin')} Radius:</label>
          <select id="ppp-risk-radius">
            <option value="50" ${radius === 50 ? 'selected' : ''}>≤ 50 meter</option>
            <option value="100" ${radius === 100 ? 'selected' : ''}>≤ 100 meter</option>
            <option value="250" ${radius === 250 ? 'selected' : ''}>≤ 250 meter</option>
          </select>
        </div>` : ''}
      </div>
    </div>
    <div class="table-scroll">
      ${sub === 'interval' ? `
      <table>
        <thead><tr><th>No</th><th>Pelanggan</th><th>Saluran</th><th>Kabupaten</th><th>Tanggal 1</th><th>Tanggal 2</th><th>Selisih</th><th>Kuantum 1 &amp; 2 (${unit})</th></tr></thead>
        <tbody>
          ${slice.map((t, idx) => `<tr>
            <td>${(state.riskPage - 1) * pageSize + idx + 1}</td>
            <td><b>${h(t.customerName)}</b><small class="block muted">${h(t.customerId)} · ${h(t.zona)}</small></td>
            <td>${h(t.channel)}</td>
            <td>${h(t.region)}</td>
            <td>${h(t.prevDate)}</td>
            <td>${h(t.currDate)}</td>
            <td>${badge(t.diffDays === 0 ? 'Hari Sama (0 hr)' : '1 Hari', t.diffDays === 0 ? 'red' : 'amber')}</td>
            <td>${number(t.prevKg, unit)} + <b>${number(t.currKg, unit)}</b></td>
          </tr>`).join('') || '<tr><td colspan="8">Tidak ada temuan pada filter ini.</td></tr>'}
        </tbody>
      </table>` : `
      <table>
        <thead><tr><th>No</th><th>Jarak</th><th>Pelanggan A</th><th>Pelanggan B</th><th>Zona / Pasar</th></tr></thead>
        <tbody>
          ${slice.map((p, idx) => `<tr>
            <td>${(state.riskPage - 1) * pageSize + idx + 1}</td>
            <td>${badge(p.distMeters + ' m', p.distMeters <= 50 ? 'red' : 'amber')}${p.sameZona ? '<small class="block muted">1 Pasar</small>' : ''}</td>
            <td><b>${h(p.a.name)}</b><small class="block muted">${h(p.a.channel)} · ${h(p.a.address)} (${number(p.a.totalKg, unit)} ${unit})</small></td>
            <td><b>${h(p.b.name)}</b><small class="block muted">${h(p.b.channel)} · ${h(p.b.address)} (${number(p.b.totalKg, unit)} ${unit})</small></td>
            <td>${h(p.a.zona)}</td>
          </tr>`).join('') || '<tr><td colspan="5">Tidak ada pasangan berdekatan pada radius ini.</td></tr>'}
        </tbody>
      </table>`}
    </div>
    <div class="table-bottom">
      <span>Menampilkan ${slice.length} dari ${activeList.length} temuan</span>
      <div class="pagination">
        <button class="btn small" data-action="risk-prev" ${state.riskPage <= 1 ? 'disabled' : ''}>Sebelumnya</button>
        <span>${state.riskPage}/${pages}</span>
        <button class="btn small" data-action="risk-next" ${state.riskPage >= pages ? 'disabled' : ''}>Berikutnya</button>
      </div>
    </div>
  </section>`;
}

function mapView(data, state) {
  const all = data.mapCustomers || [];
  const reg = state.mapRegion || 'all';
  const ch = state.mapChannel || 'all';
  const onlyRisk = Boolean(state.mapOnlyRisk);
  const filtered = all.filter(c => {
    if (reg !== 'all' && c.region !== reg) return false;
    if (ch !== 'all' && c.channel !== ch) return false;
    if (onlyRisk && !c.hasShortInterval && !c.hasNearby) return false;
    return true;
  });
  const channels = [...new Set(all.map(c => c.channel).filter(Boolean))].sort();

  return `
  <section class="panel">
    <div class="panel-heading">
      <div>
        <h2>Peta Persebaran Lokasi Pelanggan SPHP (${filtered.length} Titik)</h2>
        <p>Berbasis koordinat Latitude &amp; Longitude dari Data Mentah. Klik titik untuk melihat detail pelanggan.</p>
      </div>
      <div style="display:flex;gap:10px;font-size:11px;flex-wrap:wrap">
        <span><b style="color:#0e7490">●</b> Reguler</span>
        <span><b style="color:#0284c7">●</b> Pasar</span>
        <span><b style="color:#dc2626">●</b> Catatan Resiko</span>
      </div>
    </div>
    <div class="table-toolbar" style="padding-top:0">
      <div class="toolbar-filters-row">
        <div class="filter-group">
          <label for="ppp-map-region">${icon('pin')} Kabupaten:</label>
          <select id="ppp-map-region">
            <option value="all" ${reg === 'all' ? 'selected' : ''}>Semua Kabupaten</option>
            <option value="Bojonegoro" ${reg === 'Bojonegoro' ? 'selected' : ''}>Bojonegoro</option>
            <option value="Lamongan" ${reg === 'Lamongan' ? 'selected' : ''}>Lamongan</option>
            <option value="Tuban" ${reg === 'Tuban' ? 'selected' : ''}>Tuban</option>
          </select>
        </div>
        <div class="filter-group">
          <label for="ppp-map-channel">${icon('filter')} Saluran:</label>
          <select id="ppp-map-channel">
            <option value="all" ${ch === 'all' ? 'selected' : ''}>Semua Saluran</option>
            ${channels.map(x => `<option value="${h(x)}" ${ch === x ? 'selected' : ''}>${h(x)}</option>`).join('')}
          </select>
        </div>
        <label class="checkbox-label">
          <input type="checkbox" id="ppp-map-risk" ${onlyRisk ? 'checked' : ''}> Hanya titik dengan catatan resiko
        </label>
      </div>
    </div>
    <div id="ppp-map-host" class="ppp-map-box"></div>
  </section>`;
}

export function pppDashboardView(data, state, unit) {
  if (!data) {
    return empty('Data Beras SPHP belum dimuat', 'Klik Muat Ulang untuk mencoba kembali.');
  }
  if (state.tab === 'trends') return trendsView(data, state, unit);
  if (state.tab === 'ranking') return rankingView(data, state, unit);
  if (state.tab === 'risk') return riskView(data, state, unit);
  if (state.tab === 'map') return mapView(data, state);
  return kpiGrid(data, unit) + regionsPanel(data, unit) + channelsPanel(data, state, unit);
}
