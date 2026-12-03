import { h, icon, number, badge, empty } from './lib.js';
import { mapHost, entityHref } from './map.js';

export const REGIONS = [
  {
    key: 'Bojonegoro',
    label: 'Bojonegoro',
    shortLabel: 'Kab. Bojonegoro',
    subtitle: 'Wilayah Kerja Utama · Kab. Bojonegoro',
    tone: 'blue',
    color: '#184e8e',
    softBg: '#edf4fc',
    pinClass: 'reg-bojonegoro'
  },
  {
    key: 'Lamongan',
    label: 'Lamongan',
    shortLabel: 'Kab. Lamongan',
    subtitle: 'Wilayah Kerja Utama · Kab. Lamongan',
    tone: 'green',
    color: '#1b7a44',
    softBg: '#eaf6ef',
    pinClass: 'reg-lamongan'
  },
  {
    key: 'Tuban',
    label: 'Tuban',
    shortLabel: 'Kab. Tuban',
    subtitle: 'Wilayah Kerja Utama · Kab. Tuban',
    tone: 'gold',
    color: '#d98a0b',
    softBg: '#fff6e3',
    pinClass: 'reg-tuban'
  },
  {
    key: 'Luar Wilayah',
    label: 'Luar Wilayah',
    shortLabel: 'Ngawi · Gresik · Probolinggo',
    subtitle: 'Mitra Makloon Berlokasi di Luar Wilayah Kerja',
    tone: 'purple',
    color: '#6b4c9a',
    softBg: '#f3effa',
    pinClass: 'reg-luar'
  }
];

export function classifyAddress(address, fallbackCity = '') {
  const addr = String(address || '');
  const kecM = /(?:Kecamatan|Kec\.?)\s+([^,]+)/i.exec(addr);
  const kecamatan = kecM ? kecM[1].trim() : null;
  if (/Bojonegoro/i.test(addr)) return { region: 'Bojonegoro', kabupaten: 'Bojonegoro', kecamatan };
  if (/Lamongan/i.test(addr)) return { region: 'Lamongan', kabupaten: 'Lamongan', kecamatan };
  if (/Tuban/i.test(addr)) return { region: 'Tuban', kabupaten: 'Tuban', kecamatan };
  if (/Ngawi/i.test(addr)) return { region: 'Luar Wilayah', kabupaten: 'Ngawi', kecamatan };
  if (/Gresik/i.test(addr)) return { region: 'Luar Wilayah', kabupaten: 'Gresik', kecamatan };
  if (/Probolinggo/i.test(addr)) return { region: 'Luar Wilayah', kabupaten: 'Probolinggo', kecamatan };
  const fb = String(fallbackCity || '').trim();
  if (/^(Bojonegoro|Lamongan|Tuban)$/i.test(fb)) {
    const norm = fb[0].toUpperCase() + fb.slice(1).toLowerCase();
    return { region: norm, kabupaten: norm, kecamatan };
  }
  return { region: 'Luar Wilayah', kabupaten: fb || 'Lainnya', kecamatan };
}

function sumCapacity(caps) {
  let hari = 0, jam = 0;
  for (const c of caps) {
    if (!c) continue;
    let val = null, unit = null;
    if (c.state === 'valid' && c.value != null) {
      val = Number(c.value);
      unit = c.unit;
    } else if (c.raw) {
      const m = /^\s*([\d.,]+)\s*(?:ton|t)\s*\/\s*(hari|jam)\s*$/i.exec(String(c.raw));
      if (m) {
        val = Number(m[1].replace(/\./g, '').replace(',', '.'));
        unit = 'ton/' + m[2].toLowerCase();
      }
    }
    if (!Number.isFinite(val)) continue;
    if (unit === 'ton/hari') hari += val;
    else if (unit === 'ton/jam') jam += val;
  }
  const fmt = v => new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(v);
  const parts = [];
  if (hari > 0) parts.push(`${fmt(hari)} Ton/Hari`);
  if (jam > 0) parts.push(`${fmt(jam)} Ton/Jam`);
  return { hari, jam, label: parts.join(' + ') || '—' };
}

function pct(num, den) {
  return den > 0 ? (num / den) * 100 : 0;
}

export function buildRegionalModel(data) {
  const locById = new Map((data.locations || []).map(l => [l.partnerId || l.id, l]));
  const totalPartners = data.partners.length || 1;
  const grandProc = Number(data.totals?.gkp_procured?.value || 0);
  const grandMilled = Number(data.totals?.gkp_milled?.value || 0);
  const grandHgl = Number(data.totals?.hgl_in?.value || 0);
  const grandBy = Number(data.totals?.byproduct_in?.value || 0);

  const enrichedPartners = data.partners.map(p => {
    const locObj = locById.get(p.id);
    const addr = p.profile?.address || locObj?.address || '';
    const info = classifyAddress(addr, p.city);
    const loc = p.profile?.location?.ready ? p.profile.location : (locObj?.location || p.profile?.location || { ready: false });
    return {
      ...p,
      region: info.region,
      kabupaten: info.kabupaten,
      kecamatan: info.kecamatan,
      resolvedAddress: addr,
      resolvedLocation: loc
    };
  });

  const enrichedWarehouses = (data.warehouses || []).map(w => {
    const addr = w.profile?.address || '';
    const info = addr ? classifyAddress(addr) : { region: null, kabupaten: null, kecamatan: null };
    return { ...w, region: info.region, kabupaten: info.kabupaten, kecamatan: info.kecamatan };
  });

  const groups = REGIONS.map(meta => {
    const partners = enrichedPartners
      .filter(p => p.region === meta.key)
      .sort((a, b) => Number(b.metrics.gkp_procured?.value || 0) - Number(a.metrics.gkp_procured?.value || 0));
    const warehouses = enrichedWarehouses.filter(w => w.region === meta.key);

    let gkpProcured = 0, gkpMilled = 0, hglIn = 0, branIn = 0, riceIn = 0, byproductIn = 0;
    const kecCounts = new Map();
    const kabCounts = new Map();
    const scaleCounts = { Besar: 0, Menengah: 0, Kecil: 0 };

    for (const p of partners) {
      gkpProcured += Number(p.metrics.gkp_procured?.value || 0);
      gkpMilled += Number(p.metrics.gkp_milled?.value || 0);
      hglIn += Number(p.metrics.hgl_in?.value || 0);
      branIn += Number(p.metrics.bran_in?.value || 0);
      riceIn += Number(p.metrics.rice_in?.value || 0);
      byproductIn += Number(p.metrics.byproduct_in?.value || 0);
      if (p.kecamatan) kecCounts.set(p.kecamatan, (kecCounts.get(p.kecamatan) || 0) + 1);
      if (p.kabupaten) kabCounts.set(p.kabupaten, (kabCounts.get(p.kabupaten) || 0) + 1);
      const sc = p.profile?.millingCategory || p.profile?.dryingCategory;
      if (sc && sc in scaleCounts) scaleCounts[sc]++;
    }

    const unmilledGkp = Math.max(0, gkpProcured - gkpMilled);
    const millingRate = pct(gkpMilled, gkpProcured);
    const rendemenHgl = pct(hglIn, gkpMilled);
    const rendemenBran = pct(branIn, gkpMilled);
    const rendemenRice = pct(riceIn, gkpMilled);
    const rendemenByproduct = pct(byproductIn, gkpMilled);
    const rendemenTotal = pct(hglIn + byproductIn, gkpMilled);

    const dryingCap = sumCapacity(partners.map(p => p.profile?.drying));
    const millingCap = sumCapacity(partners.map(p => p.profile?.milling));

    const partnerLocs = partners
      .map(p => locById.get(p.id))
      .filter(l => l && l.location?.ready);
    const warehouseLocs = warehouses
      .map(w => (data.locations || []).find(l => l.warehouseId === w.id || l.id === w.id))
      .filter(l => l && l.location?.ready);

    return {
      ...meta,
      partners,
      warehouses,
      partnerLocs,
      warehouseLocs,
      count: partners.length,
      warehouseCount: warehouses.length,
      gkpProcured,
      gkpMilled,
      unmilledGkp,
      millingRate,
      hglIn,
      branIn,
      riceIn,
      byproductIn,
      rendemenHgl,
      rendemenBran,
      rendemenRice,
      rendemenByproduct,
      rendemenTotal,
      sharePartners: pct(partners.length, totalPartners),
      shareGkp: pct(gkpProcured, grandProc),
      shareHgl: pct(hglIn, grandHgl),
      dryingCap,
      millingCap,
      kecamatanBreakdown: [...kecCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])),
      kabupatenBreakdown: [...kabCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])),
      scaleCounts
    };
  });

  const totalDrying = sumCapacity(enrichedPartners.map(p => p.profile?.drying));
  const totalMilling = sumCapacity(enrichedPartners.map(p => p.profile?.milling));

  return {
    groups,
    grand: {
      partners: enrichedPartners.length,
      warehouses: enrichedWarehouses.filter(w => w.profile).length,
      gkpProcured: grandProc,
      gkpMilled: grandMilled,
      hglIn: grandHgl,
      byproductIn: grandBy,
      millingRate: pct(grandMilled, grandProc),
      rendemenHgl: data.analytics?.rendemenHgl ?? pct(grandHgl, grandMilled),
      rendemenTotal: pct(grandHgl + grandBy, grandMilled),
      dryingCap: totalDrying,
      millingCap: totalMilling
    }
  };
}

function fmtQty(v, unit, max = 1) {
  return number(v, unit, max);
}

function fmtPct(v) {
  return Number(v || 0).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%';
}

function heroBanner(model, unit) {
  const g = model.grand;
  return `<section class="infog-hero">
    <div class="infog-hero-top">
      <div class="infog-hero-brand">
        <div class="infog-hero-logo"><img src="/bulog-logo.png" alt="Logo Perum BULOG"></div>
        <div>
          <span class="infog-hero-kicker">PERUM BULOG · KANTOR CABANG BOJONEGORO</span>
          <h2>Infografis Sebaran &amp; Realisasi Mitra Makloon GKP 2026</h2>
          <p>Rekap detail per wilayah kerja Bojonegoro, Lamongan, Tuban, serta mitra luar wilayah (Ngawi, Gresik, Probolinggo)</p>
        </div>
      </div>
      <div class="infog-hero-badges">
        <span class="infog-pill-light">${icon('users')} ${g.partners} Mitra Aktif</span>
        <span class="infog-pill-light">${icon('warehouse')} ${g.warehouses} Gudang BULOG</span>
      </div>
    </div>
    <div class="infog-hero-strip">
      <div><span>TOTAL GKP PENGADAAN</span><strong>${fmtQty(g.gkpProcured, unit)} <small>${unit}</small></strong></div>
      <div><span>GKP SUDAH DIOLAH</span><strong>${fmtQty(g.gkpMilled, unit)} <small>${unit}</small></strong><em>Realisasi ${fmtPct(g.millingRate)}</em></div>
      <div><span>HGL MASUK GUDANG</span><strong>${fmtQty(g.hglIn, unit)} <small>${unit}</small></strong><em>Rendemen ${fmtPct(g.rendemenHgl)}</em></div>
      <div><span>HASIL SAMPING MASUK</span><strong>${fmtQty(g.byproductIn, unit)} <small>${unit}</small></strong><em>Total Produk ${fmtPct(g.rendemenTotal)}</em></div>
      <div><span>KAPASITAS DRYING</span><strong>${h(g.dryingCap.label)}</strong><em>Giling: ${h(g.millingCap.label)}</em></div>
    </div>
  </section>`;
}

function regionCards(model, selected, unit) {
  return `<div class="infog-tabs-bar" role="tablist" aria-label="Pilih wilayah infografis">
    <button type="button" role="tab" aria-selected="${selected === 'all'}" class="infog-tab ${selected === 'all' ? 'active' : ''}" data-action="select-wilayah" data-wilayah="all">
      ${icon('grid')} Semua Wilayah <span>${model.grand.partners}</span>
    </button>
    ${model.groups.map(r => `<button type="button" role="tab" aria-selected="${selected === r.key}" class="infog-tab tone-${r.tone} ${selected === r.key ? 'active' : ''}" data-action="select-wilayah" data-wilayah="${h(r.key)}">
      <i class="infog-tab-dot" style="background:${r.color}"></i> ${h(r.label)} <span>${r.count}</span>
    </button>`).join('')}
  </div>
  <div class="infog-region-cards">
    ${model.groups.map(r => `<article class="infog-region-card tone-${r.tone} ${selected === r.key ? 'selected' : ''}" data-action="select-wilayah" data-wilayah="${h(r.key)}" role="button" tabindex="0" aria-label="Filter wilayah ${h(r.label)}">
      <div class="infog-rc-top">
        <div>
          <span class="infog-rc-dot" style="background:${r.color}"></span>
          <h3>${h(r.label)}</h3>
          <small>${h(r.shortLabel)}</small>
        </div>
        <div class="infog-rc-counts">
          <strong>${r.count}</strong>
          <span>Mitra${r.warehouseCount ? ` · ${r.warehouseCount} Gdg` : ''}</span>
        </div>
      </div>
      <div class="infog-rc-metrics">
        <div>
          <span>GKP Pengadaan</span>
          <b>${fmtQty(r.gkpProcured, unit)} <small>${unit}</small></b>
        </div>
        <div>
          <span>HGL Masuk</span>
          <b>${fmtQty(r.hglIn, unit)} <small>${unit}</small></b>
        </div>
        <div>
          <span>Rendemen HGL</span>
          <b class="tone-text-${r.tone}">${fmtPct(r.rendemenHgl)}</b>
        </div>
        <div>
          <span>Realisasi Olah</span>
          <b>${fmtPct(r.millingRate)}</b>
        </div>
      </div>
      <div class="infog-rc-cap">
        <span>${icon('drying')} Drying: <b>${h(r.dryingCap.label)}</b></span>
        <span>${icon('settings')} Giling: <b>${h(r.millingCap.label)}</b></span>
      </div>
      <div class="infog-rc-share">
        <div><span>Porsi GKP Cabang</span><b>${r.shareGkp.toFixed(1)}%</b></div>
        <div class="infog-share-track"><span style="width:${Math.max(2, r.shareGkp).toFixed(1)}%;background:${r.color}"></span></div>
      </div>
    </article>`).join('')}
  </div>`;
}

function comparisonSection(model, unit) {
  const maxGkp = Math.max(1, ...model.groups.map(g => g.gkpProcured));
  const maxDry = Math.max(1, ...model.groups.map(g => g.dryingCap.hari));
  const stackedBar = (title, valueFn, labelFn) => `
    <div class="infog-stack-row">
      <div class="infog-stack-head"><b>${title}</b></div>
      <div class="infog-stack-bar">
        ${model.groups.map(r => {
          const w = valueFn(r);
          return `<span style="width:${w.toFixed(2)}%;background:${r.color}" title="${h(r.label)}: ${labelFn(r)}">${w >= 11 ? `${w.toFixed(0)}%` : ''}</span>`;
        }).join('')}
      </div>
      <div class="infog-stack-labels">
        ${model.groups.map(r => `<span><i style="background:${r.color}"></i>${h(r.label)}: <b>${labelFn(r)}</b></span>`).join('')}
      </div>
    </div>`;

  return `<section class="infog-compare-grid">
    <div class="panel infog-compare-panel">
      <div class="panel-heading">
        <div>
          <h2>Proporsi Kontribusi Antar Wilayah</h2>
          <p>Perbandingan porsi jumlah mitra, volume pengadaan GKP, dan realisasi HGL masuk gudang</p>
        </div>
        ${badge('4 Kelompok Wilayah', 'blue')}
      </div>
      <div class="infog-stack-list">
        ${stackedBar('Sebaran Jumlah Mitra (41 Mitra)', r => r.sharePartners, r => `${r.count} mitra (${r.sharePartners.toFixed(1)}%)`)}
        ${stackedBar(`Porsi GKP Pengadaan (${unit})`, r => r.shareGkp, r => `${fmtQty(r.gkpProcured, unit, 0)} ${unit} (${r.shareGkp.toFixed(1)}%)`)}
        ${stackedBar(`Porsi HGL Masuk Gudang (${unit})`, r => r.shareHgl, r => `${fmtQty(r.hglIn, unit, 0)} ${unit} (${r.shareHgl.toFixed(1)}%)`)}
      </div>
    </div>
    <div class="panel infog-compare-panel">
      <div class="panel-heading">
        <div>
          <h2>Perbandingan Volume, Kapasitas &amp; Rendemen</h2>
          <p>Volume GKP pengadaan, kapasitas drying, dan rata-rata rendemen HGL tiap wilayah</p>
        </div>
        ${icon('chart')}
      </div>
      <div class="infog-comp-bars">
        ${model.groups.map(r => `<div class="infog-comp-item">
          <div class="infog-comp-head">
            <span class="infog-comp-name"><i style="background:${r.color}"></i><b>${h(r.label)}</b> <small>(${r.count} mitra)</small></span>
            <span class="infog-comp-vals"><b>${fmtQty(r.gkpProcured, unit, 0)} ${unit}</b> · Rendemen <strong style="color:${r.color}">${fmtPct(r.rendemenHgl)}</strong></span>
          </div>
          <div class="infog-dual-bars">
            <div class="infog-mini-bar-wrap">
              <span>GKP</span>
              <div class="infog-mini-track"><div style="width:${(r.gkpProcured / maxGkp * 100).toFixed(1)}%;background:${r.color}"></div></div>
              <small>${fmtQty(r.gkpProcured, unit, 0)}</small>
            </div>
            <div class="infog-mini-bar-wrap">
              <span>Drying</span>
              <div class="infog-mini-track"><div style="width:${(r.dryingCap.hari / maxDry * 100).toFixed(1)}%;background:${r.color};opacity:.65"></div></div>
              <small>${h(r.dryingCap.label)}</small>
            </div>
          </div>
        </div>`).join('')}
      </div>
    </div>
  </section>`;
}

function mainRegionalMap(model, state, unit) {
  const selected = state.wilayahSelected || 'all';
  const showW = state.wilayahShowWarehouses !== false;
  const q = (state.wilayahSearch || '').trim().toLowerCase();
  const visibleGroups = selected === 'all' ? model.groups : model.groups.filter(g => g.key === selected);

  const listPartners = visibleGroups.flatMap(g => g.partners.map(p => ({ ...p, regionMeta: g })));
  const filteredPartners = listPartners.filter(p =>
    !q || `${p.name} ${p.code} ${p.kecamatan || ''} ${p.kabupaten || ''} ${p.region}`.toLowerCase().includes(q)
  );
  const filteredWarehouses = showW
    ? visibleGroups.flatMap(g => g.warehouses.map(w => ({ ...w, regionMeta: g }))).filter(w =>
        !q || `${w.name} ${w.kecamatan || ''} ${w.region || ''}`.toLowerCase().includes(q)
      )
    : [];

  const partnerMapPoints = visibleGroups
    .flatMap(g => g.partnerLocs)
    .filter(l => filteredPartners.some(p => p.id === (l.partnerId || l.id)));
  const warehouseMapPoints = showW
    ? visibleGroups.flatMap(g => g.warehouseLocs).filter(l => filteredWarehouses.some(w => w.id === (l.warehouseId || l.id)))
    : [];
  const allPoints = [...partnerMapPoints, ...warehouseMapPoints];
  const mapKey = `wilayah-main:${selected}:${showW ? 'w1' : 'w0'}:${q}`;

  return `<section class="panel infog-map-panel">
    <div class="panel-heading">
      <div>
        <h2>Peta Sebaran Mitra Makloon &amp; Gudang BULOG${selected !== 'all' ? ' · ' + h(selected) : ''}</h2>
        <p>Warna pin menunjukkan wilayah kabupaten. Klik titik pada peta untuk melihat kapasitas, realisasi GKP/HGL, rendemen, dan kontak.</p>
      </div>
      <div class="infog-map-head-actions">
        <label class="checkbox-label">
          <input id="wilayah-warehouses" type="checkbox" ${showW ? 'checked' : ''}>
          Tampilkan Gudang BULOG (${visibleGroups.reduce((s, g) => s + g.warehouseCount, 0)})
        </label>
        <a href="/api/locations.geojson" class="btn small">${icon('download')} GeoJSON</a>
      </div>
    </div>
    <div class="infog-map-body">
      <div class="infog-map-sidebar">
        <div class="infog-map-search-wrap">
          <label class="search-field">
            ${icon('search')}
            <input id="wilayah-search" type="search" placeholder="Cari mitra / kecamatan…" value="${h(state.wilayahSearch || '')}" autocomplete="off" aria-label="Cari mitra di peta wilayah">
          </label>
          <div class="infog-map-counter"><b>${filteredPartners.length}</b> mitra${showW ? ` · <b>${filteredWarehouses.length}</b> gudang` : ''}</div>
        </div>
        <div class="infog-map-list">
          ${filteredPartners.map(p => `<article class="infog-map-item">
            <div class="infog-map-item-top">
              <span class="infog-reg-pill" style="background:${p.regionMeta.softBg};color:${p.regionMeta.color}">${h(p.region === 'Luar Wilayah' ? p.kabupaten : p.region)}</span>
              <span class="infog-code-mini">${h(p.code)}</span>
              <b class="infog-rend-mini">${(p.analytics?.rendemenHgl || 0).toFixed(2)}%</b>
            </div>
            <a href="#/mitra/${p.id}" class="infog-map-item-name">${h(p.name)}</a>
            <div class="infog-map-item-sub">${p.kecamatan ? `Kec. ${h(p.kecamatan)}` : h(p.kabupaten || '')} · GKP ${fmtQty(p.metrics.gkp_procured?.value, unit, 0)} ${unit}</div>
            <div class="infog-map-item-actions">
              <button type="button" class="text-link" data-action="focus-location" data-location-id="${h(p.id)}" data-map-key="${h(mapKey)}">${icon('pin')} Fokus peta</button>
              <a href="#/mitra/${p.id}" class="text-link">Detail ${icon('arrow')}</a>
            </div>
          </article>`).join('')}
          ${filteredWarehouses.map(w => `<article class="infog-map-item is-warehouse">
            <div class="infog-map-item-top">
              <span class="infog-reg-pill warehouse-pill">${icon('warehouse')} Gudang</span>
              <span class="infog-code-mini">${h(w.region || '')}</span>
            </div>
            <a href="#/gudang/${w.id}" class="infog-map-item-name">Gudang ${h(w.name)}</a>
            <div class="infog-map-item-sub">${w.kecamatan ? `Kec. ${h(w.kecamatan)}` : ''} · HGL Masuk ${fmtQty(w.totals?.hgl?.in?.value, unit, 0)} ${unit}</div>
            <div class="infog-map-item-actions">
              <button type="button" class="text-link" data-action="focus-location" data-location-id="${h(w.id)}" data-map-key="${h(mapKey)}">${icon('pin')} Fokus peta</button>
              <a href="#/gudang/${w.id}" class="text-link">Detail ${icon('arrow')}</a>
            </div>
          </article>`).join('')}
          ${!filteredPartners.length && !filteredWarehouses.length ? empty('Tidak ditemukan', 'Ubah kata kunci pencarian.', 'search') : ''}
        </div>
      </div>
      <div class="infog-map-canvas">
        ${mapHost(allPoints, mapKey, false, 'regional')}
        <div class="map-legend infog-legend">
          <span><i class="legend-dot" style="background:#184e8e"></i>Bojonegoro (20)</span>
          <span><i class="legend-dot" style="background:#1b7a44"></i>Lamongan (14)</span>
          <span><i class="legend-dot" style="background:#d98a0b"></i>Tuban (3)</span>
          <span><i class="legend-dot" style="background:#6b4c9a"></i>Luar Wilayah (4)</span>
          <span><i class="legend-dot legend-sq" style="background:#0c2647"></i>Gudang BULOG (14)</span>
          <span><i class="legend-dot" style="background:#584a7e"></i>Titik Bersama</span>
        </div>
      </div>
    </div>
  </section>`;
}

function regionDetailBlock(r, unit, showInlineMap, showWarehouses) {
  const maxPartnerGkp = Math.max(1, ...r.partners.map(p => Number(p.metrics.gkp_procured?.value || 0)));
  const topPartners = r.partners.slice(0, 6);
  const inlineMapPoints = showWarehouses ? [...r.partnerLocs, ...r.warehouseLocs] : [...r.partnerLocs];
  const inlineMapKey = `wilayah-detail:${r.key}:${showWarehouses ? 'w1' : 'w0'}`;
  const chips = r.key === 'Luar Wilayah'
    ? r.kabupatenBreakdown.map(([k, n]) => `<span class="infog-chip">Kab. ${h(k)} <b>${n}</b></span>`).join('')
    : r.kecamatanBreakdown.map(([k, n]) => `<span class="infog-chip">Kec. ${h(k)} <b>${n}</b></span>`).join('');

  return `<section class="infog-region-section tone-${r.tone}" id="section-wilayah-${h(r.key.toLowerCase().replace(/\s+/g, '-'))}">
    <div class="infog-sec-banner" style="border-left:5px solid ${r.color}">
      <div class="infog-sec-title">
        <div class="infog-sec-eyebrow" style="color:${r.color}">${h(r.subtitle.toUpperCase())}</div>
        <h2>Wilayah ${h(r.label)} <span class="infog-sec-count" style="background:${r.softBg};color:${r.color}">${r.count} Mitra Makloon${r.warehouseCount ? ` · ${r.warehouseCount} Gudang BULOG` : ''}</span></h2>
        <div class="infog-chips-row">${chips}</div>
      </div>
      <div class="infog-sec-share-badge" style="background:${r.softBg};border-color:${r.color}30">
        <span style="color:${r.color}">Kontribusi GKP</span>
        <strong style="color:${r.color}">${r.shareGkp.toFixed(1)}%</strong>
        <small>dari total 41 mitra</small>
      </div>
    </div>

    <div class="infog-sec-kpis">
      <div class="infog-kpi">
        <span>GKP Pengadaan</span>
        <strong>${fmtQty(r.gkpProcured, unit)} <small>${unit}</small></strong>
        <small>Porsi ${r.shareGkp.toFixed(1)}% cabang</small>
      </div>
      <div class="infog-kpi">
        <span>GKP Sudah Diolah</span>
        <strong>${fmtQty(r.gkpMilled, unit)} <small>${unit}</small></strong>
        <small>Realisasi ${fmtPct(r.millingRate)}${r.unmilledGkp > 0 ? ` · Sisa ${fmtQty(r.unmilledGkp, unit, 0)}` : ''}</small>
      </div>
      <div class="infog-kpi">
        <span>HGL Masuk Gudang</span>
        <strong style="color:${r.color}">${fmtQty(r.hglIn, unit)} <small>${unit}</small></strong>
        <small>Rendemen HGL: <b>${fmtPct(r.rendemenHgl)}</b></small>
      </div>
      <div class="infog-kpi">
        <span>Hasil Samping Masuk</span>
        <strong>${fmtQty(r.byproductIn, unit)} <small>${unit}</small></strong>
        <small>Bekatul ${fmtQty(r.branIn, unit, 0)} · Menir ${fmtQty(r.riceIn, unit, 0)}</small>
      </div>
      <div class="infog-kpi">
        <span>Total Kapasitas Drying</span>
        <strong>${h(r.dryingCap.label)}</strong>
        <small>Skala: ${r.scaleCounts.Besar} Besar · ${r.scaleCounts.Menengah} Men. · ${r.scaleCounts.Kecil} Kecil</small>
      </div>
      <div class="infog-kpi">
        <span>Total Kapasitas Giling</span>
        <strong>${h(r.millingCap.label)}</strong>
        <small>Total rendemen produk: <b>${fmtPct(r.rendemenTotal)}</b></small>
      </div>
    </div>

    <div class="infog-sec-visual-grid">
      ${showInlineMap ? `<div class="panel infog-submap-panel">
        <div class="panel-heading">
          <div>
            <h3>Peta Sebaran Wilayah ${h(r.label)}</h3>
            <p>${r.partnerLocs.length} titik mitra${showWarehouses && r.warehouseLocs.length ? ` + ${r.warehouseLocs.length} gudang BULOG` : ''}</p>
          </div>
        </div>
        <div class="infog-submap-host">${mapHost(inlineMapPoints, inlineMapKey, true, 'regional')}</div>
      </div>` : ''}
      <div class="panel infog-rank-panel">
        <div class="panel-heading">
          <div>
            <h3>${r.count <= 6 ? `Seluruh Mitra Wilayah ${h(r.label)}` : `Top 6 Mitra Terbesar · ${h(r.label)}`}</h3>
            <p>Urutan berdasarkan volume pengadaan GKP (${unit}) &amp; capaian rendemen HGL</p>
          </div>
        </div>
        <div class="infog-rank-bars">
          ${topPartners.map((p, idx) => {
            const proc = Number(p.metrics.gkp_procured?.value || 0);
            const rend = p.analytics?.rendemenHgl || 0;
            return `<a class="infog-rank-row" href="#/mitra/${p.id}">
              <span class="infog-rank-num">${idx + 1}</span>
              <div class="infog-rank-info">
                <div class="infog-rank-top">
                  <b>${h(p.name)}</b>
                  <span>${fmtQty(proc, unit, 0)} ${unit} · <strong style="color:${r.color}">${rend.toFixed(2)}%</strong></span>
                </div>
                <div class="infog-rank-track"><div style="width:${Math.max(3, proc / maxPartnerGkp * 100).toFixed(1)}%;background:${r.color}"></div></div>
                <small>${p.kecamatan ? `Kec. ${h(p.kecamatan)}` : ''}${r.key === 'Luar Wilayah' ? ` · Kab. ${h(p.kabupaten)}` : ''} · Drying ${h(p.profile?.drying?.raw || '—')} · Giling ${h(p.profile?.milling?.raw || '—')}</small>
              </div>
            </a>`;
          }).join('')}
        </div>
        <div class="infog-rendemen-strip">
          <div class="multi-progress-bar">
            <span class="seg-hgl" style="width:${r.rendemenHgl.toFixed(2)}%"></span>
            <span class="seg-bran" style="width:${r.rendemenBran.toFixed(2)}%"></span>
            <span class="seg-rice" style="width:${r.rendemenRice.toFixed(2)}%"></span>
            <span class="seg-chaff" style="width:${Math.max(0, 100 - r.rendemenTotal).toFixed(2)}%"></span>
          </div>
          <div class="rendemen-legend">
            <span class="rendemen-legend-item"><i class="rendemen-dot seg-hgl"></i>HGL: <b>${fmtPct(r.rendemenHgl)}</b></span>
            <span class="rendemen-legend-item"><i class="rendemen-dot seg-bran"></i>Bekatul: <b>${fmtPct(r.rendemenBran)}</b></span>
            <span class="rendemen-legend-item"><i class="rendemen-dot seg-rice"></i>Menir: <b>${fmtPct(r.rendemenRice)}</b></span>
            <span class="rendemen-legend-item"><i class="rendemen-dot seg-chaff"></i>Susut/Sekam: <b>${fmtPct(Math.max(0, 100 - r.rendemenTotal))}</b></span>
          </div>
        </div>
      </div>
    </div>

    <div class="panel infog-table-panel">
      <div class="panel-heading">
        <div>
          <h3>Daftar Detail Mitra Makloon · Wilayah ${h(r.label)} <span class="count-pill">${r.count}</span></h3>
          <p>Rincian lokasi kecamatan, kapasitas mesin, realisasi pengolahan, dan rendemen (${unit})</p>
        </div>
      </div>
      <div class="table-scroll">
        <table class="infog-table">
          <thead>
            <tr>
              <th>No</th>
              <th>Mitra Makloon</th>
              <th>Lokasi</th>
              <th>Kapasitas (Drying / Giling)</th>
              <th class="numeric">GKP Pengadaan</th>
              <th class="numeric">GKP Olah (% Real.)</th>
              <th class="numeric">HGL Masuk</th>
              <th class="numeric">Rendemen HGL</th>
              <th class="numeric">Hasil Samping</th>
              <th class="no-print">Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${r.partners.map((p, idx) => {
              const an = p.analytics || {};
              const effTone = an.efficiencyLevel === 'optimal' ? 'green' : an.efficiencyLevel === 'rendah' ? 'amber' : 'blue';
              return `<tr>
                <td>${idx + 1}</td>
                <td>
                  <a class="partner-cell" href="#/mitra/${p.id}">
                    <span class="partner-code" style="background:${r.softBg};color:${r.color}">${h(p.code)}</span>
                    <span>
                      <b>${h(p.name)}</b>
                      <small>${h(p.profile?.owner || p.id)}${p.profile?.millingCategory ? ` · Skala ${h(p.profile.millingCategory)}` : ''}</small>
                    </span>
                  </a>
                </td>
                <td>
                  <b>${p.kecamatan ? `Kec. ${h(p.kecamatan)}` : '—'}</b>
                  <small class="block muted">Kab. ${h(p.kabupaten || r.label)}</small>
                </td>
                <td>
                  <b>${h(p.profile?.drying?.raw || '—')}</b>
                  <small class="block muted">Giling: ${h(p.profile?.milling?.raw || '—')}</small>
                </td>
                <td class="numeric">${fmtQty(p.metrics.gkp_procured?.value, unit)}</td>
                <td class="numeric">
                  ${fmtQty(p.metrics.gkp_milled?.value, unit)}
                  <small class="block ${an.unmilledGkp > 0 ? 'text-amber' : 'muted'}">${(an.millingRate || 0).toFixed(1)}%</small>
                </td>
                <td class="numeric"><b>${fmtQty(p.metrics.hgl_in?.value, unit)}</b></td>
                <td class="numeric"><span class="eff-tag ${effTone}">${(an.rendemenHgl || 0).toFixed(2)}%</span></td>
                <td class="numeric">${fmtQty(p.metrics.byproduct_in?.value, unit)}</td>
                <td class="no-print">
                  <div class="infog-row-actions">
                    <button type="button" class="icon-btn" data-action="focus-location" data-location-id="${h(p.id)}" title="Lihat di peta" aria-label="Lihat ${h(p.name)} di peta">${icon('pin')}</button>
                    ${p.profile?.phone?.waUrl ? `<a class="icon-btn" href="${h(p.profile.phone.waUrl)}" target="_blank" rel="noopener noreferrer" title="Hubungi WhatsApp" aria-label="WhatsApp ${h(p.name)}">${icon('phone')}</a>` : ''}
                    <a class="icon-btn" href="#/mitra/${p.id}" title="Detail mitra" aria-label="Detail ${h(p.name)}">${icon('chevron')}</a>
                  </div>
                </td>
              </tr>`;
            }).join('')}
          </tbody>
          <tfoot>
            <tr class="infog-subtotal-row">
              <td colspan="3"><b>SUBTOTAL WILAYAH ${h(r.label.toUpperCase())} (${r.count} MITRA)</b></td>
              <td><b>${h(r.dryingCap.label)}</b><small class="block muted">Giling: ${h(r.millingCap.label)}</small></td>
              <td class="numeric"><b>${fmtQty(r.gkpProcured, unit)}</b></td>
              <td class="numeric"><b>${fmtQty(r.gkpMilled, unit)}</b><small class="block muted">${fmtPct(r.millingRate)}</small></td>
              <td class="numeric"><b>${fmtQty(r.hglIn, unit)}</b></td>
              <td class="numeric"><b>${fmtPct(r.rendemenHgl)}</b></td>
              <td class="numeric"><b>${fmtQty(r.byproductIn, unit)}</b></td>
              <td class="no-print"></td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>

    ${r.warehouses.length ? `<div class="panel infog-wh-panel">
      <div class="panel-heading">
        <div>
          <h3>Gudang BULOG di Wilayah ${h(r.label)} <span class="count-pill">${r.warehouses.length}</span></h3>
          <p>Fasilitas pergudangan di Kab. ${h(r.label)} beserta pemasukan HGL &amp; sisa hasil samping rekap</p>
        </div>
      </div>
      <div class="infog-wh-grid">
        ${r.warehouses.map(w => `<a class="infog-wh-card" href="#/gudang/${w.id}">
          <div class="infog-wh-head">
            <span class="warehouse-avatar">${icon('warehouse')}</span>
            <div>
              <b>Gudang ${h(w.name)}</b>
              <small>${w.kecamatan ? `Kec. ${h(w.kecamatan)}` : `Kab. ${h(r.label)}`}</small>
            </div>
          </div>
          <div class="infog-wh-stats">
            <div><span>HGL Masuk</span><b>${fmtQty(w.totals?.hgl?.in?.value, unit)} ${unit}</b></div>
            <div><span>Sisa Bekatul</span><b>${fmtQty(w.totals?.bran?.stock?.value, unit)} ${unit}</b></div>
            <div><span>Sisa Menir</span><b>${fmtQty(w.totals?.rice?.stock?.value, unit)} ${unit}</b></div>
          </div>
        </a>`).join('')}
      </div>
    </div>` : ''}
  </section>`;
}

export function wilayahInfographic(data, state, unit) {
  const model = buildRegionalModel(data);
  const selected = state.wilayahSelected || 'all';
  const showWarehouses = state.wilayahShowWarehouses !== false;
  const visibleGroups = selected === 'all' ? model.groups : model.groups.filter(g => g.key === selected);

  return `<div class="infog-page">
    ${heroBanner(model, unit)}
    ${regionCards(model, selected, unit)}
    ${selected === 'all' ? comparisonSection(model, unit) : ''}
    ${mainRegionalMap(model, state, unit)}
    <div class="infog-regions-stack">
      ${visibleGroups.map(r => regionDetailBlock(r, unit, selected === 'all', showWarehouses)).join('')}
    </div>
  </div>`;
}

