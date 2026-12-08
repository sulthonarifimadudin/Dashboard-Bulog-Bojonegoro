import { h, icon, number, date, badge, empty } from './lib.js';

const MONTH_NAMES = {
  '01': 'Jan', '02': 'Feb', '03': 'Mar', '04': 'Apr', '05': 'Mei', '06': 'Jun',
  '07': 'Jul', '08': 'Agu', '09': 'Sep', '10': 'Okt', '11': 'Nov', '12': 'Des'
};

function fmtMonth(ym) {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return ym || 'Lainnya';
  const [y, m] = ym.split('-');
  return `${MONTH_NAMES[m] || m} ${y}`;
}

function fmtPct(v) {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return '—';
  return Number(v).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%';
}

function fmtRp(v) {
  if (!v) return 'Rp 0';
  return 'Rp ' + new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(v);
}

function fmtInt(v) {
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(Number(v || 0));
}

function statusBadge(status) {
  if (status === 'Selesai (BA Rampung)') return badge('BA Rampung', 'green');
  if (status === 'Menunggu BA Rampung') return badge('Menunggu BA', 'blue');
  if (status === 'Perlu Tinjau') return badge('Perlu Tinjau', 'red');
  return badge(status || 'Proses', 'amber');
}

function filterRecords(data, rState) {
  const q = (rState.search || '').trim().toLowerCase();
  return data.records.filter(r => {
    if (rState.sdi !== 'all' && r.sdi !== rState.sdi) return false;
    if (rState.mitra !== 'all' && r.mitra !== rState.mitra) return false;
    if (rState.gudang !== 'all' && r.gudang !== rState.gudang) return false;
    if (rState.tipe !== 'all' && r.tipeProses !== rState.tipe) return false;
    if (rState.status !== 'all' && r.status !== rState.status) return false;
    if (q && !`${r.mo} ${r.spk} ${r.sdi} ${r.mitra} ${r.gudang} ${r.jenisBahan} ${r.noBaRampung || ''} ${r.noInInduk || ''}`.toLowerCase().includes(q)) return false;
    return true;
  });
}

function summarizeRecords(records) {
  let bahanUtama = 0, bahanMixing = 0, totalBahan = 0, hasilInInduk = 0, baRampung = 0, scrap = 0, kemasanLembar = 0;
  let moReguler = 0, moMixing = 0, moWithBa = 0, moWaitingBa = 0, moReview = 0;
  const sdiSet = new Set(), mitraSet = new Set(), gudangSet = new Set(), spkSet = new Set();

  for (const r of records) {
    bahanUtama += r.bahanUtama || 0;
    bahanMixing += r.bahanMixing || 0;
    totalBahan += r.totalBahan || 0;
    hasilInInduk += r.hasilInInduk || 0;
    baRampung += r.baRampung || 0;
    scrap += r.scrap || 0;
    kemasanLembar += r.kemasanLembar || 0;
    if (r.tipeProses === 'Mixing 1:1') moMixing++;
    else moReguler++;
    if (r.status === 'Selesai (BA Rampung)') moWithBa++;
    else if (r.status === 'Menunggu BA Rampung') moWaitingBa++;
    else if (r.status === 'Perlu Tinjau') moReview++;
    if (r.sdi) sdiSet.add(r.sdi);
    if (r.mitra) mitraSet.add(r.mitra);
    if (r.gudang) gudangSet.add(r.gudang);
    if (r.spk && r.spk !== '-') spkSet.add(r.spk);
  }

  return {
    moCount: records.length,
    moReguler,
    moMixing,
    moWithBa,
    moWaitingBa,
    moReview,
    sdiCount: sdiSet.size,
    mitraCount: mitraSet.size,
    gudangCount: gudangSet.size,
    spkCount: spkSet.size,
    bahanUtama,
    bahanMixing,
    totalBahan,
    hasilInInduk,
    baRampung,
    scrap,
    kemasanLembar,
    rendemenHasilPct: totalBahan > 0 ? Number(((hasilInInduk / totalBahan) * 100).toFixed(2)) : 0,
    susutAktualPct: totalBahan > 0 ? Number((((totalBahan - hasilInInduk) / totalBahan) * 100).toFixed(2)) : 0,
    scrapPct: totalBahan > 0 ? Number(((scrap / totalBahan) * 100).toFixed(2)) : 0,
    baProgressPct: hasilInInduk > 0 ? Number(((baRampung / hasilInInduk) * 100).toFixed(2)) : 0
  };
}

function globalFilterBar(data, rState, filteredCount) {
  const hasFilter = rState.sdi !== 'all' || rState.mitra !== 'all' || rState.gudang !== 'all' || rState.tipe !== 'all';
  return `
  <section class="panel repro-filter-panel">
    <div class="repro-filter-row">
      <div class="filter-group">
        <label for="repro-sdi">${icon('file')} SDI:</label>
        <select id="repro-sdi" aria-label="Filter SDI">
          <option value="all">Semua SDI (${data.bySdi.length})</option>
          ${data.bySdi.map(s => `<option value="${h(s.key)}" ${rState.sdi === s.key ? 'selected' : ''}>${h(s.key)} (${s.moCount})</option>`).join('')}
        </select>
      </div>
      <div class="filter-group">
        <label for="repro-mitra">${icon('users')} Mitra:</label>
        <select id="repro-mitra" aria-label="Filter Mitra">
          <option value="all">Semua Mitra (${data.byMitra.length})</option>
          ${data.byMitra.map(m => `<option value="${h(m.key)}" ${rState.mitra === m.key ? 'selected' : ''}>${h(m.key)} (${m.moCount})</option>`).join('')}
        </select>
      </div>
      <div class="filter-group">
        <label for="repro-gudang">${icon('warehouse')} Gudang:</label>
        <select id="repro-gudang" aria-label="Filter Gudang">
          <option value="all">Semua Gudang (${data.byGudang.length})</option>
          ${data.byGudang.map(g => `<option value="${h(g.key)}" ${rState.gudang === g.key ? 'selected' : ''}>Gudang ${h(g.key)} (${g.moCount})</option>`).join('')}
        </select>
      </div>
      <div class="filter-group">
        <label for="repro-tipe">${icon('settings')} Tipe:</label>
        <select id="repro-tipe" aria-label="Filter Tipe Proses">
          <option value="all" ${rState.tipe === 'all' ? 'selected' : ''}>Semua Tipe</option>
          <option value="Reguler" ${rState.tipe === 'Reguler' ? 'selected' : ''}>Reguler (${data.totals.moReguler})</option>
          <option value="Mixing 1:1" ${rState.tipe === 'Mixing 1:1' ? 'selected' : ''}>Mixing 1:1 (${data.totals.moMixing})</option>
        </select>
      </div>
      <div class="repro-filter-right">
        ${hasFilter ? `<button class="btn ghost small" data-action="repro-reset-filters">${icon('x')} Reset</button>` : ''}
        <span class="results-tag"><b>${filteredCount}</b> transaksi MO</span>
      </div>
    </div>
  </section>`;
}

function summaryKpiGrid(stats, unit) {
  const qty = (v, max = 1) => number(v, unit, max);
  const cards = [
    {
      label: 'Hasil Reproses (IN Induk)',
      val: qty(stats.hasilInInduk),
      unit,
      ico: 'box',
      tone: 'green',
      pill: `${stats.moCount} MO`,
      sub: `Rendemen ${fmtPct(stats.rendemenHasilPct)} dari ${qty(stats.totalBahan)} ${unit} bahan`
    },
    {
      label: 'Total Bahan Beras Diolah',
      val: qty(stats.totalBahan),
      unit,
      ico: 'wheat',
      tone: 'blue',
      pill: `${stats.moReguler} Reg · ${stats.moMixing} Mix`,
      sub: `Utama ${qty(stats.bahanUtama)} + Mixing 1:1 ${qty(stats.bahanMixing)} ${unit}`
    },
    {
      label: 'Scrap & Susut Reproses',
      val: qty(stats.scrap),
      unit,
      ico: 'leaf',
      tone: 'ochre',
      pill: `Susut ${fmtPct(stats.susutAktualPct)}`,
      sub: `Scrap tercatat ${fmtPct(stats.scrapPct)} · ${stats.spkCount} SPK aktif`
    },
    {
      label: 'Realisasi BA Rampung',
      val: qty(stats.baRampung),
      unit,
      ico: 'check',
      tone: 'green',
      pill: fmtPct(stats.baProgressPct),
      sub: `${stats.moWithBa}/${stats.moCount} MO ber-BA · ${fmtInt(stats.kemasanLembar)} lbr karplas`
    }
  ];

  return `<div class="kpi-grid repro-kpi-4">${cards.map(c => `
    <article class="kpi">
      <div class="kpi-top">
        <span class="metric-icon ${c.tone}">${icon(c.ico)}</span>
        ${badge(c.pill, c.tone === 'ochre' ? 'amber' : c.tone)}
      </div>
      <div class="kpi-label">${h(c.label)}</div>
      <div class="kpi-value">${h(c.val)}<span>${h(c.unit)}</span></div>
      <div class="kpi-footer"><span class="mini-dot ${c.tone}"></span><span>${h(c.sub)}</span></div>
    </article>`).join('')}</div>`;
}

function overviewPage(data, rState, unit) {
  const qty = (v, max = 1) => number(v, unit, max);
  const filtered = filterRecords(data, rState);
  const stats = summarizeRecords(filtered);

  // Proporsi Bahan: Reguler vs Mixing 1:1 + DN vs LN + Status BA
  const regBahan = filtered.filter(r => r.tipeProses !== 'Mixing 1:1').reduce((a, r) => a + r.totalBahan, 0);
  const mixBahan = filtered.filter(r => r.tipeProses === 'Mixing 1:1').reduce((a, r) => a + r.totalBahan, 0);
  const totB = Math.max(1, regBahan + mixBahan);
  const regPct = (regBahan / totB) * 100;
  const mixPct = (mixBahan / totB) * 100;

  const dnBahan = filtered.filter(r => r.jenisBahan.startsWith('DN')).reduce((a, r) => a + r.totalBahan, 0);
  const lnBahan = filtered.filter(r => r.jenisBahan.startsWith('LN')).reduce((a, r) => a + r.totalBahan, 0);
  const dnPct = (dnBahan / totB) * 100;
  const lnPct = (lnBahan / totB) * 100;

  // Group filtered records by Mitra & Month
  const mitraMap = new Map();
  const monthMap = new Map();
  for (const r of filtered) {
    if (!mitraMap.has(r.mitra)) mitraMap.set(r.mitra, { key: r.mitra, hasil: 0, bahan: 0, mo: 0, gudangs: new Set() });
    const m = mitraMap.get(r.mitra);
    m.hasil += r.hasilInInduk; m.bahan += r.totalBahan; m.mo++; m.gudangs.add(r.gudang);

    const mk = r.bulan || '2026-00';
    if (!monthMap.has(mk)) monthMap.set(mk, { key: mk, hasil: 0, bahan: 0, mo: 0 });
    const mm = monthMap.get(mk);
    mm.hasil += r.hasilInInduk; mm.bahan += r.totalBahan; mm.mo++;
  }
  const topMitras = [...mitraMap.values()].sort((a, b) => b.hasil - a.hasil);
  const maxMitra = Math.max(1, ...topMitras.map(m => m.hasil));
  const months = [...monthMap.values()].sort((a, b) => a.key.localeCompare(b.key));
  const maxMonth = Math.max(1, ...months.map(m => m.hasil));

  return `
  ${globalFilterBar(data, rState, filtered.length)}
  ${summaryKpiGrid(stats, unit)}

  <div class="analysis-grid repro-2col">
    <section class="panel">
      <div class="panel-heading">
        <div>
          <h2>Proporsi &amp; Klasifikasi Reproses</h2>
          <p>Komposisi metode olah (Reguler vs Mixing 1:1) serta asal beras (DN vs LN)</p>
        </div>
        ${badge(`${stats.moCount} Proses`, 'blue')}
      </div>
      <div class="repro-prop-stack">
        <div class="repro-prop-block">
          <div class="repro-prop-head">
            <b>Metode Pengolahan</b>
            <span>Total: ${qty(stats.totalBahan)} ${unit}</span>
          </div>
          <div class="multi-progress-bar">
            <span class="seg-hgl" style="width:${regPct.toFixed(1)}%"></span>
            <span class="seg-rice" style="width:${mixPct.toFixed(1)}%"></span>
          </div>
          <div class="rendemen-legend">
            <span class="rendemen-legend-item"><i class="rendemen-dot seg-hgl"></i> Reguler: <b>${regPct.toFixed(1)}%</b> (${qty(regBahan)} ${unit})</span>
            <span class="rendemen-legend-item"><i class="rendemen-dot seg-rice"></i> Mixing 1:1: <b>${mixPct.toFixed(1)}%</b> (${qty(mixBahan)} ${unit})</span>
          </div>
        </div>

        <div class="repro-prop-block">
          <div class="repro-prop-head">
            <b>Asal Beras Bahan (DN vs LN)</b>
            <span>${data.byJenis.length} jenis beras</span>
          </div>
          <div class="multi-progress-bar">
            <span class="seg-bran" style="width:${dnPct.toFixed(1)}%"></span>
            <span class="seg-hgl" style="width:${lnPct.toFixed(1)}%"></span>
          </div>
          <div class="rendemen-legend">
            <span class="rendemen-legend-item"><i class="rendemen-dot seg-bran"></i> Dalam Negeri (HGL/Medium): <b>${dnPct.toFixed(1)}%</b> (${qty(dnBahan)} ${unit})</span>
            <span class="rendemen-legend-item"><i class="rendemen-dot seg-hgl"></i> Luar Negeri (Vietnam/Pakistan): <b>${lnPct.toFixed(1)}%</b> (${qty(lnBahan)} ${unit})</span>
          </div>
        </div>

        <div class="repro-prop-block">
          <div class="repro-prop-head">
            <b>Kelengkapan Dokumen BA Rampung</b>
            <span>${stats.moWithBa} dari ${stats.moCount} MO selesai BA</span>
          </div>
          <div class="progress-track-large">
            <span class="progress-fill-blue" style="width:${Math.min(100, stats.baProgressPct)}%"></span>
          </div>
          <div class="rendemen-legend">
            <span>Sudah BA: <b>${qty(stats.baRampung)} ${unit}</b> (${fmtPct(stats.baProgressPct)})</span>
            <span>Menunggu BA / Tinjau: <b>${stats.moWaitingBa + stats.moReview} MO</b></span>
          </div>
        </div>
      </div>
    </section>

    <section class="panel">
      <div class="panel-heading">
        <div>
          <h2>Mitra Pelaksana Reproses Terbesar</h2>
          <p>Kontribusi hasil reproses IN Induk per mitra pada filter aktif (${unit})</p>
        </div>
        <button class="btn small" data-action="repro-tab" data-tab="mitra">Detail Mitra ${icon('chevron')}</button>
      </div>
      <div class="bar-chart">
        ${topMitras.map((m, i) => {
          const w = Math.max(4, (m.hasil / maxMitra) * 100).toFixed(1);
          const share = stats.hasilInInduk > 0 ? ((m.hasil / stats.hasilInInduk) * 100).toFixed(1) : '0.0';
          return `<button type="button" class="bar-row repro-bar-btn" data-action="repro-filter-mitra" data-mitra="${h(m.key)}">
            <div class="bar-label"><span class="rank">${i + 1}</span><span><b>${h(m.key)}</b><small>${m.mo} MO · ${[...m.gudangs].join(', ')}</small></span></div>
            <div class="bar-track"><div class="bar-fill ${i === 0 ? 'lead' : ''}" style="width:${w}%"></div></div>
            <span class="bar-number">${qty(m.hasil)} ${unit} <small class="muted">(${share}%)</small></span>
          </button>`;
        }).join('') || empty('Tidak ada data', 'Ubah filter di atas untuk melihat mitra.')}
      </div>
    </section>
  </div>

  <div class="analysis-grid repro-2col">
    <section class="panel">
      <div class="panel-heading">
        <div>
          <h2>Progres Realisasi per Nomor SDI</h2>
          <p>Ringkasan serapan bahan terhadap kuantum izin SDI (${unit})</p>
        </div>
        <button class="btn small" data-action="repro-tab" data-tab="sdi">Semua ${data.bySdi.length} SDI ${icon('chevron')}</button>
      </div>
      <div class="repro-sdi-list">
        ${data.bySdi.map(s => {
          const pct = s.quotaProgressPct;
          return `<div class="repro-sdi-row">
            <div class="repro-sdi-info">
              <b class="repro-sdi-code">${h(s.key)}</b>
              <small>${h(s.mitras.join(', '))} · ${s.moCount} MO · Gudang ${h(s.gudangs.join(', '))}</small>
            </div>
            <div class="repro-sdi-nums">
              <span>Bahan: <b>${qty(s.totalBahan)} ${unit}</b></span>
              <span>Hasil: <b>${qty(s.hasilInInduk)} ${unit}</b></span>
              <span>Susut: <b>${fmtPct(s.susutPct)}</b></span>
            </div>
            ${pct != null ? `<div class="repro-mini-prog" style="min-width:130px">
              <span><b>${pct.toFixed(1)}% izin</b><small>Sisa ${qty(s.quotaRemaining, 0)}</small></span>
              <div class="progress-track"><span style="width:${Math.min(100, pct)}%"></span></div>
            </div>` : badge('Tanpa pagu SDI', 'muted')}
          </div>`;
        }).join('')}
      </div>
    </section>

    <section class="panel">
      <div class="panel-heading">
        <div>
          <h2>Tren Realisasi per Bulan</h2>
          <p>Volume hasil reproses masuk gudang induk tiap bulan (${unit})</p>
        </div>
        ${icon('chart')}
      </div>
      <div class="bar-chart">
        ${months.map((m, i) => {
          const w = Math.max(3, (m.hasil / maxMonth) * 100).toFixed(1);
          const susut = m.bahan > 0 ? (((m.bahan - m.hasil) / m.bahan) * 100).toFixed(1) : '0.0';
          return `<div class="bar-row">
            <div class="bar-label"><span class="rank">${i + 1}</span><span><b>${h(fmtMonth(m.key))}</b><small>${m.mo} MO · Susut ${susut}%</small></span></div>
            <div class="bar-track"><div class="bar-fill ${m.hasil === maxMonth ? 'lead' : ''}" style="width:${w}%"></div></div>
            <span class="bar-number">${qty(m.hasil)} ${unit}</span>
          </div>`;
        }).join('')}
      </div>
    </section>
  </div>`;
}

function sdiPage(data, unit) {
  const qty = (v, max = 1) => number(v, unit, max);
  return `
  <section class="panel">
    <div class="panel-heading">
      <div>
        <h2>Realisasi Reproses per Nomor SDI <span class="count-pill">${data.bySdi.length}</span></h2>
        <p>Perbandingan kuantum izin SDI, bahan utama + mixing 1:1, hasil reproses masuk induk, scrap, dan sisa kuota (${unit})</p>
      </div>
      ${badge(`${data.totals.moCount} MO · ${data.totals.spkCount} SPK`, 'blue')}
    </div>
    <div class="table-scroll">
      <table>
        <thead>
          <tr>
            <th>Nomor SDI</th>
            <th>Mitra &amp; Gudang</th>
            <th class="numeric">MO / SPK</th>
            <th class="numeric">Kuantum Izin (${unit})</th>
            <th class="numeric">Total Bahan (${unit})</th>
            <th class="numeric">Hasil Reproses (${unit})</th>
            <th class="numeric">Scrap (${unit})</th>
            <th class="numeric">Susut</th>
            <th>Progres Izin</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          ${data.bySdi.map(s => {
            const pct = s.quotaProgressPct;
            return `<tr>
              <td>
                <b class="repro-sdi-code">${h(s.key)}</b>
                <small class="block muted">${h(s.jenisList.join(', '))}${s.bahanMixing > 0 ? ` · Mixing ${qty(s.bahanMixing)} ${unit}` : ''}</small>
              </td>
              <td><b>${h(s.mitras.join(', '))}</b><small class="block muted">Gudang: ${h(s.gudangs.join(', '))}</small></td>
              <td class="numeric"><b>${s.moCount}</b><small class="block muted">${s.spks.length} SPK</small></td>
              <td class="numeric">${s.quota ? qty(s.quota) : '<span class="muted">—</span>'}</td>
              <td class="numeric"><b>${qty(s.totalBahan)}</b></td>
              <td class="numeric rate-cell"><b>${qty(s.hasilInInduk)}</b><small class="block muted">${s.shareHasilPct.toFixed(1)}% total</small></td>
              <td class="numeric">${qty(s.scrap)}</td>
              <td class="numeric"><span class="eff-tag ${s.susutPct <= 5 ? 'green' : s.susutPct <= 10 ? 'blue' : 'amber'}">${fmtPct(s.susutPct)}</span></td>
              <td style="min-width:135px">
                ${pct != null ? `
                  <div class="repro-mini-prog">
                    <span><b>${pct.toFixed(1)}%</b><small>Sisa ${qty(s.quotaRemaining, 0)}</small></span>
                    <div class="progress-track"><span style="width:${Math.min(100, pct)}%"></span></div>
                  </div>` : '<span class="muted" style="font-size:11px">Izin tidak tertulis</span>'}
              </td>
              <td><button class="btn small" data-action="repro-filter-sdi" data-sdi="${h(s.key)}">Lihat MO ${icon('chevron')}</button></td>
            </tr>`;
          }).join('')}
        </tbody>
        <tfoot>
          <tr class="infog-subtotal-row">
            <td colspan="2"><b>TOTAL KESELURUHAN REPROSES 2026</b></td>
            <td class="numeric"><b>${data.totals.moCount} MO</b></td>
            <td class="numeric"><b>—</b></td>
            <td class="numeric"><b>${qty(data.totals.totalBahan)}</b></td>
            <td class="numeric"><b>${qty(data.totals.hasilInInduk)}</b></td>
            <td class="numeric"><b>${qty(data.totals.scrap)}</b></td>
            <td class="numeric"><b>${fmtPct(data.totals.susutAktualPct)}</b></td>
            <td colspan="2"><small class="muted">BA Rampung: <b>${fmtPct(data.totals.baProgressPct)}</b></small></td>
          </tr>
        </tfoot>
      </table>
    </div>
  </section>`;
}

function mitraGudangPage(data, unit) {
  const qty = (v, max = 1) => number(v, unit, max);
  return `
  <section class="panel">
    <div class="panel-heading">
      <div>
        <h2>Rekap Reproses per Mitra Pelaksana <span class="count-pill">${data.byMitra.length}</span></h2>
        <p>Rincian volume bahan utama, mixing 1:1, hasil IN induk, susut aktual, dan BA Rampung (${unit})</p>
      </div>
      ${badge(`${data.totals.mitraCount} Mitra Aktif`, 'green')}
    </div>
    <div class="table-scroll">
      <table>
        <thead>
          <tr>
            <th>Mitra Makloon</th>
            <th>Gudang</th>
            <th class="numeric">MO / SPK</th>
            <th class="numeric">Bahan Utama (${unit})</th>
            <th class="numeric">Mixing (${unit})</th>
            <th class="numeric">Total Bahan (${unit})</th>
            <th class="numeric">Hasil Reproses (${unit})</th>
            <th class="numeric">Scrap (${unit})</th>
            <th class="numeric">Susut</th>
            <th class="numeric">BA Rampung</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          ${data.byMitra.map(m => `<tr>
            <td><b>${h(m.key)}</b><small class="block muted">${h(m.jenisList.join(', '))}</small></td>
            <td>${h(m.gudangs.join(', '))}</td>
            <td class="numeric"><b>${m.moCount}</b><small class="block muted">${m.spks.length} SPK</small></td>
            <td class="numeric">${qty(m.bahanUtama)}</td>
            <td class="numeric">${m.bahanMixing > 0 ? qty(m.bahanMixing) : '<span class="muted">—</span>'}</td>
            <td class="numeric"><b>${qty(m.totalBahan)}</b></td>
            <td class="numeric rate-cell"><b>${qty(m.hasilInInduk)}</b></td>
            <td class="numeric">${qty(m.scrap)}</td>
            <td class="numeric"><span class="eff-tag ${m.susutPct <= 7 ? 'green' : m.susutPct <= 10 ? 'blue' : 'amber'}">${fmtPct(m.susutPct)}</span></td>
            <td class="numeric">${fmtPct(m.baProgressPct)}<small class="block muted">${m.moWithBa}/${m.moCount} MO</small></td>
            <td><button class="btn small" data-action="repro-filter-mitra" data-mitra="${h(m.key)}">Lihat MO ${icon('chevron')}</button></td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>
  </section>

  <section class="panel">
    <div class="panel-heading">
      <div>
        <h2>Sebaran per Kompleks Gudang <span class="count-pill">${data.byGudang.length}</span></h2>
        <p>Klik gudang untuk memfilter transaksi MO pada gudang tersebut (${unit})</p>
      </div>
      ${icon('warehouse')}
    </div>
    <div class="repro-wh-cards">
      ${data.byGudang.map(g => `<button type="button" class="repro-wh-card repro-wh-btn" data-action="repro-filter-gudang" data-gudang="${h(g.key)}">
        <div class="repro-wh-top">
          <span class="warehouse-avatar">${icon('warehouse')}</span>
          <div>
            <b>Gudang ${h(g.key)}</b>
            <small>${g.moCount} MO · ${g.mitras.length} mitra · ${g.spks.length} SPK</small>
          </div>
          <span class="eff-tag ${g.susutPct <= 7 ? 'green' : g.susutPct <= 10 ? 'blue' : 'amber'}">${fmtPct(g.susutPct)}</span>
        </div>
        <div class="repro-wh-nums">
          <div><span>Total Bahan</span><b>${qty(g.totalBahan)} ${unit}</b></div>
          <div><span>Hasil IN</span><b class="text-blue">${qty(g.hasilInInduk)} ${unit}</b></div>
          <div><span>Scrap</span><b>${qty(g.scrap)} ${unit}</b></div>
        </div>
        <small class="repro-wh-mitras">${h(g.mitras.join(' · '))}</small>
      </button>`).join('')}
    </div>
  </section>

  <section class="panel">
    <div class="panel-heading">
      <div>
        <h2>Daftar Kontrak SPK / PK Reproses <span class="count-pill">${data.bySpk.length}</span></h2>
        <p>Rincian realisasi pada ${data.bySpk.length} kontrak SPK/PK beserta nomor SDI (${unit})</p>
      </div>
    </div>
    <div class="table-scroll">
      <table>
        <thead>
          <tr>
            <th>No. SPK / PK</th>
            <th>No. SDI</th>
            <th>Mitra &amp; Gudang</th>
            <th>Tipe</th>
            <th class="numeric">MO</th>
            <th class="numeric">Total Bahan (${unit})</th>
            <th class="numeric">Hasil (${unit})</th>
            <th class="numeric">Scrap (${unit})</th>
            <th class="numeric">Susut</th>
            <th class="numeric">BA Rampung</th>
          </tr>
        </thead>
        <tbody>
          ${data.bySpk.map(s => `<tr>
            <td><b>${h(s.key)}</b></td>
            <td><small class="source-ref">${h(s.sdi)}</small></td>
            <td><b>${h(s.mitra)}</b><small class="block muted">Gudang ${h(s.gudang)}</small></td>
            <td>${badge(s.tipeProses, s.tipeProses === 'Mixing 1:1' ? 'amber' : 'muted')}</td>
            <td class="numeric">${s.moCount}</td>
            <td class="numeric">${qty(s.totalBahan)}</td>
            <td class="numeric rate-cell"><b>${qty(s.hasilInInduk)}</b></td>
            <td class="numeric">${qty(s.scrap)}</td>
            <td class="numeric">${fmtPct(s.susutPct)}</td>
            <td class="numeric">${fmtPct(s.baProgressPct)}<small class="block muted">${s.moWithBa}/${s.moCount}</small></td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>
  </section>`;
}

function moListPage(data, rState, unit) {
  const qty = (v, max = 1) => number(v, unit, max);
  const filtered = filterRecords(data, rState);
  const pageSize = 15;
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const page = Math.min(rState.page || 1, pages);
  const rows = filtered.slice((page - 1) * pageSize, page * pageSize);
  const hasFilter = rState.search || rState.sdi !== 'all' || rState.mitra !== 'all' || rState.gudang !== 'all' || rState.tipe !== 'all' || rState.status !== 'all';

  return `
  ${globalFilterBar(data, rState, filtered.length)}
  <section class="panel table-panel">
    <div class="panel-heading table-title">
      <div>
        <h2>Daftar Transaksi MO Reproses <span class="count-pill">${filtered.length}</span></h2>
        <p>Seluruh transaksi MO (sudah menggabungkan Mixing 1:1 &amp; Karplas) · satuan ${unit}</p>
      </div>
      <div class="table-actions">
        <a href="/api/reproses.csv" class="btn small">${icon('download')} Ekspor CSV</a>
      </div>
    </div>
    <div class="table-toolbar multi-toolbar">
      <div class="toolbar-search-row">
        <label class="search-field">
          ${icon('search')}
          <input id="repro-search" type="search" placeholder="Cari No. MO, SPK, SDI, mitra, atau nomor BA…" value="${h(rState.search || '')}" autocomplete="off">
        </label>
        <select id="repro-status" aria-label="Filter status BA">
          <option value="all" ${rState.status === 'all' ? 'selected' : ''}>Semua Status (${data.records.length})</option>
          <option value="Selesai (BA Rampung)" ${rState.status === 'Selesai (BA Rampung)' ? 'selected' : ''}>Selesai BA (${data.totals.moWithBa})</option>
          <option value="Menunggu BA Rampung" ${rState.status === 'Menunggu BA Rampung' ? 'selected' : ''}>Menunggu BA (${data.totals.moWaitingBa})</option>
          <option value="Perlu Tinjau" ${rState.status === 'Perlu Tinjau' ? 'selected' : ''}>Perlu Tinjau (${data.totals.moReview})</option>
        </select>
        ${hasFilter ? `<button class="btn ghost small reset-filters-btn" data-action="repro-reset-filters">${icon('x')} Reset</button>` : ''}
      </div>
    </div>
    <div class="table-scroll">
      <table>
        <thead>
          <tr>
            <th>No. MO &amp; Tanggal</th>
            <th>Mitra &amp; Gudang</th>
            <th>SDI &amp; SPK</th>
            <th>Komoditas</th>
            <th class="numeric">Total Bahan (${unit})</th>
            <th class="numeric">Hasil IN (${unit})</th>
            <th class="numeric">BA Rampung (${unit})</th>
            <th class="numeric">Scrap (${unit})</th>
            <th class="numeric">Karplas</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(r => `<tr>
            <td><b>${h(r.mo)}</b><small class="block muted">${r.tanggal ? h(date(r.tanggal)) : h(r.bulan)}</small></td>
            <td><b>${h(r.mitra)}</b><small class="block muted">Gudang ${h(r.gudang)}${r.gudangMixing && r.gudangMixing !== '-' ? ` + Mix ${h(r.gudangMixing)}` : ''}</small></td>
            <td><small class="source-ref">${h(r.sdi)}</small><small class="block muted">${h(r.spk)}</small></td>
            <td>${badge(r.jenisBahan, r.jenisBahan.startsWith('LN') ? 'amber' : 'blue')}${r.tipeProses === 'Mixing 1:1' ? ` ${badge('Mixing 1:1', 'green')}` : ''}</td>
            <td class="numeric"><b>${qty(r.totalBahan)}</b>${r.bahanMixing > 0 ? `<small class="block muted">${qty(r.bahanUtama, 0)} + ${qty(r.bahanMixing, 0)}</small>` : ''}</td>
            <td class="numeric rate-cell"><b>${qty(r.hasilInInduk)}</b></td>
            <td class="numeric">${r.baRampung > 0 ? qty(r.baRampung) : '<span class="muted">—</span>'}</td>
            <td class="numeric">${r.scrap > 0 ? qty(r.scrap) : '<span class="muted">—</span>'}</td>
            <td class="numeric">${r.kemasanLembar > 0 ? fmtInt(r.kemasanLembar) : '—'}</td>
            <td>${statusBadge(r.status)}${r.noBaRampung ? `<small class="block muted">${h(r.noBaRampung)}</small>` : ''}</td>
          </tr>`).join('') || `<tr><td colspan="10">${empty('Transaksi MO tidak ditemukan', 'Ubah kata kunci pencarian atau reset filter.', 'search')}</td></tr>`}
        </tbody>
      </table>
    </div>
    <div class="table-bottom">
      <span>${filtered.length ? `Menampilkan ${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, filtered.length)} dari ${filtered.length} MO` : '0 MO'}</span>
      <div class="pagination">
        <button class="btn small" data-action="repro-prev" ${page <= 1 ? 'disabled' : ''}>Sebelumnya</button>
        <span>${page} / ${pages}</span>
        <button class="btn small" data-action="repro-next" ${page >= pages ? 'disabled' : ''}>Berikutnya</button>
      </div>
    </div>
  </section>`;
}

function auditPage(data, unit) {
  const qty = (v, max = 1) => number(v, unit, max);
  const hs = data.nilaiHasilSamping;
  const batches = data.batches || [];
  const pengambilan = data.pengambilan || [];

  return `
  ${hs && hs.totalRp > 0 ? `
  <section class="panel">
    <div class="panel-heading">
      <div>
        <h2>Valuasi Hasil Samping Fisik (Sheet3)</h2>
        <p>Estimasi nilai penjualan katul, beras reject, dan menir dari ${batches.length} batch pengolahan reproses</p>
      </div>
      ${badge(fmtRp(hs.totalRp), 'green')}
    </div>
    <div class="kpi-grid repro-kpi-3">
      <article class="kpi"><div class="kpi-label">Katul</div><div class="kpi-value">${fmtInt(hs.katulKg)}<span>kg</span></div><div class="kpi-footer"><span>${fmtRp(hs.katulRp)}</span></div></article>
      <article class="kpi"><div class="kpi-label">Beras Reject</div><div class="kpi-value">${fmtInt(hs.rejectKg)}<span>kg</span></div><div class="kpi-footer"><span>${fmtRp(hs.rejectRp)}</span></div></article>
      <article class="kpi"><div class="kpi-label">Menir</div><div class="kpi-value">${fmtInt(hs.menirKg)}<span>kg</span></div><div class="kpi-footer"><span>${fmtRp(hs.menirRp)}</span></div></article>
    </div>
  </section>` : ''}

  <div class="analysis-grid repro-2col">
    <section class="panel">
      <div class="panel-heading">
        <div>
          <h2>Rincian ${batches.length} Batch Hasil Samping</h2>
          <p>Komponen beras, reject, katul, dan menir per batch (${unit})</p>
        </div>
      </div>
      ${batches.length ? `<div class="table-scroll"><table>
        <thead><tr><th>Gudang &amp; Batch</th><th class="numeric">Adm (${unit})</th><th class="numeric">Beras (${unit})</th><th class="numeric">Reject (${unit})</th><th class="numeric">Katul (${unit})</th><th class="numeric">Menir (${unit})</th></tr></thead>
        <tbody>${batches.map(b => `<tr>
          <td><b>Gudang ${h(b.gudang)} · Batch ${h(b.batch)}</b><small class="block muted">${h(b.periode)}</small></td>
          <td class="numeric">${qty(b.kuantumAdm)}</td>
          <td class="numeric"><b>${qty(b.beras)}</b></td>
          <td class="numeric">${qty(b.reject)}</td>
          <td class="numeric">${qty(b.katul)}</td>
          <td class="numeric">${qty(b.menir)}</td>
        </tr>`).join('')}</tbody>
      </table></div>` : empty('Data batch Sheet3 lokal belum dimuat', 'Akan tampil otomatis jika workbook lokal tersedia.')}
    </section>

    <section class="panel">
      <div class="panel-heading">
        <div>
          <h2>Penyaluran Banpang &amp; Audit Neraca</h2>
          <p>Log pengambilan gudang serta pemeriksaan selisih BA / neraca MO</p>
        </div>
        ${badge(`${data.issues.length} Temuan`, data.issues.length ? 'amber' : 'green')}
      </div>
      ${pengambilan.length ? `<div class="table-scroll" style="margin-bottom:14px"><table>
        <thead><tr><th>Gudang</th><th class="numeric">Diambil (${unit})</th><th class="numeric">Hasil (${unit})</th><th class="numeric">Salur Banpang (${unit})</th><th class="numeric">Sisa (${unit})</th></tr></thead>
        <tbody>${pengambilan.map(p => `<tr>
          <td><b>Gudang ${h(p.gudang)}</b></td>
          <td class="numeric">${qty(p.berasDiambil)}</td>
          <td class="numeric">${qty(p.hasilReproses)}</td>
          <td class="numeric"><b>${qty(p.salurBanpang)}</b></td>
          <td class="numeric">${qty(p.sisaStok)}</td>
        </tr>`).join('')}</tbody>
      </table></div>` : ''}
      <div class="issues">
        ${data.issues.map(i => `<article class="issue-row">
          <span class="issue-symbol amber">${icon('alert')}</span>
          <div>
            <div class="issue-heading"><b>${h(i.mo || 'Sumber Reproses')}</b>${badge(i.code, 'amber')}</div>
            <p>${h(i.message)}</p>
            <small class="source-ref">Sumber: Baris ${h(i.row)}</small>
          </div>
        </article>`).join('') || empty('Neraca seimbang', 'Seluruh transaksi MO memiliki neraca bahan, hasil, dan scrap yang konsisten.', 'check')}
      </div>
    </section>
  </div>`;
}

export function reprosesPage(data, rState, unit, meta = {}) {
  const { syncing = false, error = '', user = null, isCloud = false } = typeof meta === 'boolean' ? { syncing: meta } : meta;
  const initials = (user?.name || user?.username || 'BL').split(/\s+/).slice(0, 2).map(s => s[0]?.toUpperCase() || '').join('') || 'BL';
  const activeTab = rState.tab || 'overview';

  const navBtn = (tabKey, label, ico, count = '') => `
    <button type="button" class="nav-item repro-nav-btn ${activeTab === tabKey ? 'active' : ''}" data-action="repro-tab" data-tab="${tabKey}" ${activeTab === tabKey ? 'aria-current="page"' : ''}>
      ${icon(ico)}<span>${h(label)}</span>${count !== '' && count !== null && count !== undefined ? `<small>${h(count)}</small>` : ''}
    </button>`;

  const pageMeta = {
    overview: { title: 'Ringkasan & Klasifikasi Reproses', sub: 'Gambaran realisasi konversi bahan beras (Reguler & Mixing 1:1), hasil IN Induk, susut, dan BA Rampung.' },
    sdi: { title: 'Realisasi per Nomor SDI', sub: 'Pemantauan serapan bahan terhadap kuantum izin SDI, scrap, dan progres masing-masing kontrak.' },
    mitra: { title: 'Mitra, Gudang & Kontrak SPK', sub: 'Perbandingan performa 5 mitra pelaksana, 5 kompleks pergudangan, dan 13 kontrak SPK/PK.' },
    mo: { title: 'Data Transaksi MO Reproses', sub: 'Daftar lengkap pesanan pengolahan (MO) yang dapat dicari, difilter, dan diekspor ke CSV.' },
    audit: { title: 'Hasil Samping & Validasi Neraca', sub: 'Rekap nilai & fisik hasil samping (Sheet3), log penyaluran Banpang, serta temuan anomali dokumen.' }
  }[activeTab] || { title: 'Monitoring Reproses Beras 2026', sub: 'Realisasi reproses beras Divisi Operasi.' };

  let mainContent = '';
  if (!data) {
    mainContent = `<div class="welcome-empty"><div class="boot-mark">${icon('settings')}</div><h1>Memuat data Reproses Beras 2026</h1><p>Membaca data dari Master Data Reproses / RAW_REPROSES…</p><span class="spinner"></span></div>`;
  } else {
    mainContent =
      `<section class="page-heading">
        <div>
          <div class="eyebrow">DIVISI OPERASI · PROSES 3</div>
          <h1>${h(pageMeta.title)}</h1>
          <p>${h(pageMeta.sub)}</p>
        </div>
        <div class="heading-actions">
          <div class="unit-switch" aria-label="Satuan tampilan">
            <button data-action="unit" data-unit="kg" class="${unit === 'kg' ? 'active' : ''}">kg</button>
            <button data-action="unit" data-unit="ton" class="${unit === 'ton' ? 'active' : ''}">ton</button>
          </div>
          <button class="btn primary" data-action="repro-sync" ${syncing ? 'disabled' : ''}>${icon('refresh', syncing ? 'spinning' : '')}${syncing ? 'Menyinkronkan…' : 'Muat Ulang'}</button>
        </div>
      </section>
      <div class="sync-strip">
        <div><span class="status-dot"></span><b>${h(data.sourceLabel)}</b><span class="separator">/</span><span>${data.totals.moCount} MO tercatat · ${data.totals.sdiCount} SDI · ${data.totals.mitraCount} mitra</span></div>
        <div>${icon('clock')}<span>Diperbarui ${h(date(data.updatedAt, true))}</span></div>
      </div>` +
      (activeTab === 'sdi' ? sdiPage(data, unit)
        : activeTab === 'mitra' ? mitraGudangPage(data, unit)
          : activeTab === 'mo' ? moListPage(data, rState, unit)
            : activeTab === 'audit' ? auditPage(data, unit)
              : overviewPage(data, rState, unit));
  }

  return `
  <div class="layout">
    <aside class="sidebar">
      <a class="brand" href="#/home" aria-label="Menu Utama BULOG">
        <div class="brand-box"><img src="/bulog-logo-outlined.png" alt="BULOG · mengantarkan kebaikan" class="bulog-logo-img"></div>
      </a>
      <div class="workspace">
        <span class="workspace-mark">R</span>
        <div><b>Dashboard Reproses</b><small>Divisi Operasi · Proses 3</small></div>
        <span class="workspace-dot"></span>
      </div>
      <div class="nav-caption">MENU REPROSES</div>
      <nav>
        <a href="#/home" class="nav-item">${icon('back')}<span>Menu Utama (Portal)</span></a>
        ${navBtn('overview', 'Ringkasan & Klasifikasi', 'grid')}
        ${navBtn('sdi', 'Per SDI & Kuota', 'file', data?.bySdi?.length || '')}
        ${navBtn('mitra', 'Mitra, Gudang & SPK', 'users', data?.byMitra?.length || '')}
        ${navBtn('mo', 'Data Proses Reproses', 'database', data?.records?.length || '')}
        ${navBtn('audit', 'Hasil Samping & Audit', 'shield', data?.issues?.length ?? '')}
      </nav>
      <div class="sidebar-guide">
        <span class="sidebar-guide-icon">${icon('link')}</span>
        <strong>Live Google Sheets</strong>
        <p>Tarik data dari Master Data Reproses / RAW_REPROSES tanpa mengubah sumber asli.</p>
        <a href="/api/reproses.csv">Ekspor CSV Reproses ${icon('arrow')}</a>
      </div>
      <div class="sidebar-bottom">
        <span class="status-light"></span>
        <div><strong>${isCloud ? 'Mode Cloud' : 'Lingkungan lokal'}</strong><small>${isCloud ? 'Vercel + Google Sheets' : 'Data tersinkron lokal'}</small></div>
        <span class="version">v2.1</span>
      </div>
    </aside>
    <button class="drawer-overlay" data-action="menu" aria-label="Tutup navigasi"></button>
    <div class="main-shell">
      <header class="topbar">
        <div class="breadcrumb">
          <button class="icon-btn mobile-menu" data-action="menu">${icon('menu')}</button>
          <a href="#/home" class="btn small ghost">Portal</a>${icon('chevron')}<b>Monitoring Reproses</b>
        </div>
        <div class="topbar-right">
          <button class="btn small print-top-btn" data-action="print">${icon('printer')}Cetak / PDF</button>
          <span class="local-badge">${icon('terminal')} ${isCloud ? 'CLOUD' : 'LOCAL'}</span>
          <span class="year-badge">2026</span>
          <span class="avatar" title="${h(user?.name || 'Pengguna')}">${h(initials)}</span>
          <button class="btn small ghost" data-action="logout">${icon('x')}Keluar</button>
        </div>
      </header>
      <main id="main-content">
        ${error ? `<div class="notice error">${icon('alert')}<div><strong>Gagal menyegarkan data Reproses</strong><p>${h(error)}</p></div><button class="btn small" data-action="repro-sync">Coba lagi</button></div>` : ''}
        ${mainContent}
      </main>
      <footer class="footer">
        <span>Monitoring Reproses 2026 · Perum BULOG Kancab Bojonegoro</span>
        <span>Halaman mandiri Divisi Operasi · Proses 3 (Read-only)</span>
      </footer>
    </div>
  </div>`;
}
