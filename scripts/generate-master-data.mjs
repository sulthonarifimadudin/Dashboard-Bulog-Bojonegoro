import fs from 'node:fs';
import path from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { readXlsx } from '../server/adapters/xlsx.mjs';
import { normalizeName, parseQuantity, sumExact, columnName, columnIndex } from '../server/etl/values.mjs';

const ROOT = process.cwd();
const PARTNERS_PATH = path.join(ROOT, 'config', 'partners.json');
const MPP_PATH = path.join(ROOT, 'data', 'source', 'GILING MPP.xlsx');
const WETTY_PATH = path.join(ROOT, 'data', 'source', 'wetty.xlsx');
const MAKLOON_PATH = path.join(ROOT, 'data', 'source', 'makloon.xlsx');
const OUTPUT_PATH = path.join(ROOT, 'data', 'source', 'Master Data Dashboard Pengolahan GKP 2026.xlsx');

function xmlEscape(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

// Standard CRC-32 for ZIP archive validity
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  CRC_TABLE[n] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function buildZip(files) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const { name, data } of files) {
    const nameBuf = Buffer.from(name, 'utf8');
    const rawBuf = Buffer.isBuffer(data) ? data : Buffer.from(data, 'utf8');
    const compressed = deflateRawSync(rawBuf);
    const crc = crc32(rawBuf);

    const localHeader = Buffer.alloc(30 + nameBuf.length);
    localHeader.writeUInt32LE(0x04034b50, 0); // signature
    localHeader.writeUInt16LE(20, 4);         // version needed
    localHeader.writeUInt16LE(0, 6);          // flags
    localHeader.writeUInt16LE(8, 8);          // method: deflate
    localHeader.writeUInt16LE(0, 10);         // mod time
    localHeader.writeUInt16LE(0, 12);         // mod date
    localHeader.writeUInt32LE(crc, 14);       // crc32
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(rawBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);         // extra len
    nameBuf.copy(localHeader, 30);

    localParts.push(localHeader, compressed);

    const centralHeader = Buffer.alloc(46 + nameBuf.length);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);       // version made by
    centralHeader.writeUInt16LE(20, 6);       // version needed
    centralHeader.writeUInt16LE(0, 8);        // flags
    centralHeader.writeUInt16LE(8, 10);       // method: deflate
    centralHeader.writeUInt16LE(0, 12);       // mod time
    centralHeader.writeUInt16LE(0, 14);       // mod date
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(rawBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);       // extra len
    centralHeader.writeUInt16LE(0, 32);       // comment len
    centralHeader.writeUInt16LE(0, 34);       // disk num
    centralHeader.writeUInt16LE(0, 36);       // internal attr
    centralHeader.writeUInt32LE(0, 38);       // external attr
    centralHeader.writeUInt32LE(offset, 42);  // local header offset
    nameBuf.copy(centralHeader, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + compressed.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

/**
 * Build worksheet XML from a grid of cell objects:
 * { [rowNumber]: [ { col: 'A', value, type: 'text'|'number', formula, style } ] }
 */
function buildSheetXml(rowsMap, colWidths = []) {
  const rowNums = Object.keys(rowsMap).map(Number).sort((a, b) => a - b);
  let colsXml = '';
  if (colWidths.length) {
    colsXml = '<cols>' + colWidths.map((w, idx) => `<col min="${idx + 1}" max="${idx + 1}" width="${w}" customWidth="1"/>`).join('') + '</cols>';
  }
  const rowsXml = rowNums.map(r => {
    const cells = rowsMap[r].sort((a, b) => columnIndex(a.col) - columnIndex(b.col));
    const cXml = cells.map(c => {
      const addr = `${c.col}${r}`;
      const sAttr = c.style != null ? ` s="${c.style}"` : '';
      const fTag = c.formula ? `<f>${xmlEscape(c.formula)}</f>` : '';
      if (c.type === 'number') {
        const numVal = c.value !== undefined && c.value !== null && c.value !== '' ? `<v>${xmlEscape(c.value)}</v>` : '';
        return `<c r="${addr}"${sAttr}>${fTag}${numVal}</c>`;
      }
      if (c.formula) {
        const strVal = c.value !== undefined && c.value !== null ? `<v>${xmlEscape(c.value)}</v>` : '';
        return `<c r="${addr}" t="str"${sAttr}>${fTag}${strVal}</c>`;
      }
      return `<c r="${addr}" t="inlineStr"${sAttr}><is><t>${xmlEscape(c.value)}</t></is></c>`;
    }).join('');
    return `<row r="${r}">${cXml}</row>`;
  }).join('');

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  ${colsXml}
  <sheetData>${rowsXml}</sheetData>
</worksheet>`;
}

function copySourceSheetToRows(sheetData, maxRow, maxColName) {
  const rowsMap = {};
  const maxC = columnIndex(maxColName);
  for (let r = 1; r <= maxRow; r++) {
    const rowCells = [];
    for (let c = 1; c <= maxC; c++) {
      const col = columnName(c);
      const addr = `${col}${r}`;
      const val = sheetData.cells[addr];
      const kind = sheetData.kinds[addr];
      if (val === undefined || val === '') continue;
      if (kind === 'number') {
        rowCells.push({ col, value: val, type: 'number', style: 0 });
      } else {
        rowCells.push({ col, value: String(val), type: 'text', style: r <= 4 ? 1 : 0 });
      }
    }
    if (rowCells.length) rowsMap[r] = rowCells;
  }
  return rowsMap;
}

function main() {
  const partners = JSON.parse(fs.readFileSync(PARTNERS_PATH, 'utf8'));

  const mpp = readXlsx(MPP_PATH, [{ sheet: 'rekap baru', range: 'A1:Z47' }]);
  const wetty = readXlsx(WETTY_PATH, [
    { sheet: 'KERTAS KERJA GKP DONI', range: 'A1:W47' },
    { sheet: 'REKAP HASIL SAMPING', range: 'A1:AM91' },
    { sheet: 'Rekap Makloon GKP 2026', range: 'A1:Z47' }
  ]);
  const makloon = readXlsx(MAKLOON_PATH, [{ sheet: 'Profil', range: 'A1:M47' }]);

  const wGkp = wetty.sheets['KERTAS KERJA GKP DONI'];
  const wHs = wetty.sheets['REKAP HASIL SAMPING'];
  const wMakloon = wetty.sheets['Rekap Makloon GKP 2026'];
  const mProfil = makloon.sheets['Profil'];
  const gRekap = mpp.sheets['rekap baru'];

  // Build lookup maps by normalized partner name & partner code
  const partnerByNorm = new Map();
  for (const p of partners) {
    for (const alias of [p.name, ...(p.aliases || [])]) {
      partnerByNorm.set(normalizeName(alias), p);
    }
  }

  // City / Wilayah lookup from Makloon Profil & Wetty Rekap Makloon GKP 2026
  const cityByPartnerId = new Map();
  for (let r = 7; r <= 47; r++) {
    const pName = mProfil.cells['B' + r];
    const city = mProfil.cells['D' + r];
    const p = partnerByNorm.get(normalizeName(pName));
    if (p && city) cityByPartnerId.set(p.id, String(city).trim());
  }
  for (let r = 7; r <= 47; r++) {
    const pName = wMakloon.cells['B' + r];
    const city = wMakloon.cells['F' + r];
    const p = partnerByNorm.get(normalizeName(pName));
    if (p && city && !cityByPartnerId.has(p.id)) cityByPartnerId.set(p.id, String(city).trim());
  }

  // Map GILING MPP rows by partner ID
  const mppRowByPartnerId = new Map();
  for (let r = 6; r <= 46; r++) {
    const name = gRekap.cells['B' + r];
    const f = gRekap.formulas['G' + r];
    const sheetCode = f ? f.split('!')[0].replace(/'/g, '').trim() : null;
    let p = partners.find(x =>
      (sheetCode && (x.code.toUpperCase() === sheetCode.toUpperCase() || x.detailSheet.toUpperCase() === sheetCode.toUpperCase())) ||
      (normalizeName(name) === 'SPP' && x.code === 'SPP')
    ) || partnerByNorm.get(normalizeName(name));
    if (p) mppRowByPartnerId.set(p.id, r);
  }

  // Map Wetty KERTAS KERJA GKP DONI rows (6..46)
  const wettyGkpRowByPartnerId = new Map();
  for (let r = 6; r <= 46; r++) {
    const name = wGkp.cells['B' + r];
    const p = partnerByNorm.get(normalizeName(name));
    if (p) wettyGkpRowByPartnerId.set(p.id, r);
  }

  // Map Wetty REKAP HASIL SAMPING rows (Bekatul: 5..45, Menir: 50..90)
  const wettyBranRowByPartnerId = new Map();
  for (let r = 5; r <= 45; r++) {
    const name = wHs.cells['B' + r];
    const p = partnerByNorm.get(normalizeName(name));
    if (p) wettyBranRowByPartnerId.set(p.id, r);
  }
  const wettyRiceRowByPartnerId = new Map();
  for (let r = 50; r <= 90; r++) {
    const name = wHs.cells['B' + r];
    const p = partnerByNorm.get(normalizeName(name));
    if (p) wettyRiceRowByPartnerId.set(p.id, r);
  }

  // Build Sheet 1: Master Data Dashboard Pengolahan GKP 2026
  const masterRows = {};
  const updateBanner = wGkp.cells['A1'] || 'UPDATE DATA TAHUN 2026';

  masterRows[1] = [
    { col: 'A', value: 'MASTER DATA DASHBOARD PENGOLAHAN GKP 2026 - PERUM BULOG KC BOJONEGORO', type: 'text', style: 1 },
    { col: 'F', value: String(updateBanner), type: 'text', style: 1 },
    { col: 'K', value: String(wHs.cells['A1'] || ''), type: 'text', style: 1 }
  ];

  const headers = [
    ['A', 'NO'],
    ['B', 'ID MITRA'],
    ['C', 'KODE MITRA'],
    ['D', 'NAMA MITRA'],
    ['E', 'WILAYAH'],
    ['F', 'GKP PENGADAAN (KG)'],
    ['G', 'GKP SUDAH DIOLAH (KG)'],
    ['H', 'REALISASI GKP OLAH (%)'],
    ['I', 'HGL MASUK GUDANG (KG)'],
    ['J', 'RENDEMEN HGL (%)'],
    ['K', 'BEKATUL MASUK (KG)'],
    ['L', 'MENIR MASUK (KG)'],
    ['M', 'HASIL SAMPING MASUK (KG)'],
    ['N', 'TOTAL RENDEMEN PRODUK (%)']
  ];
  masterRows[2] = headers.map(([col, text]) => ({ col, value: text, type: 'text', style: 2 }));

  let sumProc = '0';
  let sumMilled = '0';
  let sumHgl = '0';
  let sumBran = '0';
  let sumRice = '0';
  let sumByproduct = '0';

  partners.forEach((p, idx) => {
    const rowNum = idx + 3; // Rows 3 to 43
    const wRow = wettyGkpRowByPartnerId.get(p.id);
    const mppRow = mppRowByPartnerId.get(p.id);
    const branRow = wettyBranRowByPartnerId.get(p.id);
    const riceRow = wettyRiceRowByPartnerId.get(p.id);

    const wettyName = wGkp.cells['B' + wRow] || p.name;
    const wilayah = cityByPartnerId.get(p.id) || 'Bojonegoro';

    const procVal = parseQuantity(wGkp.cells['E' + wRow] ?? gRekap.cells['G' + mppRow], 'machine').value || '0';
    const milledVal = parseQuantity(wGkp.cells['F' + wRow], 'machine').value || '0';
    const hglVal = parseQuantity(wGkp.cells['V' + wRow], 'machine').value || '0';
    const branVal = parseQuantity(wHs.cells['N' + branRow], 'machine').value || '0';
    const riceVal = parseQuantity(wHs.cells['N' + riceRow], 'machine').value || '0';
    const byproductVal = sumExact([branVal, riceVal]);

    sumProc = sumExact([sumProc, procVal]);
    sumMilled = sumExact([sumMilled, milledVal]);
    sumHgl = sumExact([sumHgl, hglVal]);
    sumBran = sumExact([sumBran, branVal]);
    sumRice = sumExact([sumRice, riceVal]);
    sumByproduct = sumExact([sumByproduct, byproductVal]);

    const numProc = Number(procVal);
    const numMilled = Number(milledVal);
    const numHgl = Number(hglVal);
    const numByproduct = Number(byproductVal);

    const realisasiOlah = numProc > 0 ? Number(((numMilled / numProc) * 100).toFixed(2)) : 0;
    const rendemenHgl = numMilled > 0 ? Number(((numHgl / numMilled) * 100).toFixed(2)) : 0;
    const rendemenTotal = numMilled > 0 ? Number((((numHgl + numByproduct) / numMilled) * 100).toFixed(2)) : 0;

    // Formulas linking to RAW sheets inside this workbook (and ready for Google Sheets)
    const fProc = mppRow
      ? `IFERROR(VLOOKUP(D${rowNum},RAW_WETTY_GKP!$B$6:$E$46,4,FALSE),RAW_MPP!G${mppRow})`
      : `VLOOKUP(D${rowNum},RAW_WETTY_GKP!$B$6:$E$46,4,FALSE)`;
    const fMilled = `VLOOKUP(D${rowNum},RAW_WETTY_GKP!$B$6:$F$46,5,FALSE)`;
    const fRealisasi = `IFERROR(ROUND((G${rowNum}/F${rowNum})*100,2),0)`;
    const fHgl = `VLOOKUP(D${rowNum},RAW_WETTY_GKP!$B$6:$V$46,21,FALSE)`;
    const fRendHgl = `IFERROR(ROUND((I${rowNum}/G${rowNum})*100,2),0)`;
    const fBran = `VLOOKUP(D${rowNum},RAW_WETTY_HS!$B$5:$N$45,13,FALSE)`;
    const fRice = `VLOOKUP(D${rowNum},RAW_WETTY_HS!$B$50:$N$90,13,FALSE)`;
    const fByproduct = `K${rowNum}+L${rowNum}`;
    const fRendTotal = `IFERROR(ROUND(((I${rowNum}+M${rowNum})/G${rowNum})*100,2),0)`;

    masterRows[rowNum] = [
      { col: 'A', value: String(idx + 1), type: 'number', style: 0 },
      { col: 'B', value: p.id, type: 'text', style: 0 },
      { col: 'C', value: p.code, type: 'text', style: 0 },
      { col: 'D', value: String(wettyName), type: 'text', style: 0 },
      { col: 'E', value: wilayah, type: 'text', style: 0 },
      { col: 'F', value: procVal, type: 'number', formula: fProc, style: 3 },
      { col: 'G', value: milledVal, type: 'number', formula: fMilled, style: 3 },
      { col: 'H', value: String(realisasiOlah), type: 'number', formula: fRealisasi, style: 4 },
      { col: 'I', value: hglVal, type: 'number', formula: fHgl, style: 3 },
      { col: 'J', value: String(rendemenHgl), type: 'number', formula: fRendHgl, style: 4 },
      { col: 'K', value: branVal, type: 'number', formula: fBran, style: 3 },
      { col: 'L', value: riceVal, type: 'number', formula: fRice, style: 3 },
      { col: 'M', value: byproductVal, type: 'number', formula: fByproduct, style: 3 },
      { col: 'N', value: String(rendemenTotal), type: 'number', formula: fRendTotal, style: 4 }
    ];
  });

  // Row 44: TOTAL
  const totalRow = 44;
  const totalRealisasi = Number(sumProc) > 0 ? Number(((Number(sumMilled) / Number(sumProc)) * 100).toFixed(2)) : 0;
  const totalRendHgl = Number(sumMilled) > 0 ? Number(((Number(sumHgl) / Number(sumMilled) * 100)).toFixed(2)) : 0;
  const totalRendAll = Number(sumMilled) > 0 ? Number((((Number(sumHgl) + Number(sumByproduct)) / Number(sumMilled)) * 100).toFixed(2)) : 0;

  masterRows[totalRow] = [
    { col: 'A', value: '', type: 'text', style: 2 },
    { col: 'B', value: 'TOTAL', type: 'text', style: 2 },
    { col: 'C', value: 'ALL', type: 'text', style: 2 },
    { col: 'D', value: 'TOTAL KESELURUHAN (41 MITRA)', type: 'text', style: 2 },
    { col: 'E', value: 'Semua Wilayah', type: 'text', style: 2 },
    { col: 'F', value: sumProc, type: 'number', formula: 'SUM(F3:F43)', style: 3 },
    { col: 'G', value: sumMilled, type: 'number', formula: 'SUM(G3:G43)', style: 3 },
    { col: 'H', value: String(totalRealisasi), type: 'number', formula: 'IFERROR(ROUND((G44/F44)*100,2),0)', style: 4 },
    { col: 'I', value: sumHgl, type: 'number', formula: 'SUM(I3:I43)', style: 3 },
    { col: 'J', value: String(totalRendHgl), type: 'number', formula: 'IFERROR(ROUND((I44/G44)*100,2),0)', style: 4 },
    { col: 'K', value: sumBran, type: 'number', formula: 'SUM(K3:K43)', style: 3 },
    { col: 'L', value: sumRice, type: 'number', formula: 'SUM(L3:L43)', style: 3 },
    { col: 'M', value: sumByproduct, type: 'number', formula: 'SUM(M3:M43)', style: 3 },
    { col: 'N', value: String(totalRendAll), type: 'number', formula: 'IFERROR(ROUND(((I44+M44)/G44)*100,2),0)', style: 4 }
  ];

  // Build RAW helper sheets from the 3 source workbooks
  const rawWettyGkpRows = copySourceSheetToRows(wGkp, 47, 'W');
  const rawWettyHsRows = copySourceSheetToRows(wHs, 91, 'AM');
  const rawMppRows = copySourceSheetToRows(gRekap, 47, 'Z');
  const rawProfilRows = copySourceSheetToRows(mProfil, 47, 'M');

  // Build Guide sheet for Google Sheets IMPORTRANGE setup
  const guideRows = {
    1: [{ col: 'A', value: 'PANDUAN KONEKSI OTOMATIS GOOGLE SPREADSHEET (IMPORTRANGE)', type: 'text', style: 1 }],
    3: [
      { col: 'A', value: 'TAB DI FILE MASTER INI', type: 'text', style: 2 },
      { col: 'B', value: 'SUMBER FILE SPREADSHEET ASLI', type: 'text', style: 2 },
      { col: 'C', value: 'RUMUS IMPORTRANGE (TEMPEL DI SEL A1 PADA TAB RAW TERKAIT SAAT DI GOOGLE SHEETS)', type: 'text', style: 2 }
    ],
    4: [
      { col: 'A', value: 'RAW_MPP', type: 'text', style: 0 },
      { col: 'B', value: 'GILING MPP (Tab: rekap baru)', type: 'text', style: 0 },
      { col: 'C', value: '=IMPORTRANGE("ISI_URL_ATAU_ID_SPREADSHEET_GILING_MPP"; "\'rekap baru\'!A1:Z47")', type: 'text', style: 0 }
    ],
    5: [
      { col: 'A', value: 'RAW_WETTY_GKP', type: 'text', style: 0 },
      { col: 'B', value: 'WETTY (Tab: KERTAS KERJA GKP DONI)', type: 'text', style: 0 },
      { col: 'C', value: '=IMPORTRANGE("ISI_URL_ATAU_ID_SPREADSHEET_WETTY"; "\'KERTAS KERJA GKP DONI\'!A1:W47")', type: 'text', style: 0 }
    ],
    6: [
      { col: 'A', value: 'RAW_WETTY_HS', type: 'text', style: 0 },
      { col: 'B', value: 'WETTY (Tab: REKAP HASIL SAMPING)', type: 'text', style: 0 },
      { col: 'C', value: '=IMPORTRANGE("ISI_URL_ATAU_ID_SPREADSHEET_WETTY"; "\'REKAP HASIL SAMPING\'!A1:AM91")', type: 'text', style: 0 }
    ],
    7: [
      { col: 'A', value: 'RAW_MAKLOON_PROFIL', type: 'text', style: 0 },
      { col: 'B', value: 'MAKLOON (Tab: Profil)', type: 'text', style: 0 },
      { col: 'C', value: '=IMPORTRANGE("ISI_URL_ATAU_ID_SPREADSHEET_MAKLOON"; "\'Profil\'!A1:M47")', type: 'text', style: 0 }
    ]
  };

  const sheets = [
    { name: 'Master Data', xml: buildSheetXml(masterRows, [6, 10, 12, 34, 16, 22, 22, 20, 22, 18, 20, 20, 24, 22]) },
    { name: 'RAW_WETTY_GKP', xml: buildSheetXml(rawWettyGkpRows) },
    { name: 'RAW_WETTY_HS', xml: buildSheetXml(rawWettyHsRows) },
    { name: 'RAW_MPP', xml: buildSheetXml(rawMppRows) },
    { name: 'RAW_MAKLOON_PROFIL', xml: buildSheetXml(rawProfilRows) },
    { name: 'PANDUAN_GSHEETS', xml: buildSheetXml(guideRows, [24, 36, 85]) }
  ];

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('\n  ')}
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    ${sheets.map((s, i) => `<sheet name="${xmlEscape(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('\n    ')}
  </sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('\n  ')}
  <Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="2">
    <numFmt numFmtId="164" formatCode="#,##0"/>
    <numFmt numFmtId="165" formatCode="0.00"/>
  </numFmts>
  <fonts count="3">
    <font><sz val="10"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1B4D3E"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFD0D7DE"/></left>
      <right style="thin"><color rgb="FFD0D7DE"/></right>
      <top style="thin"><color rgb="FFD0D7DE"/></top>
      <bottom style="thin"><color rgb="FFD0D7DE"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="5">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="2" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1"/>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1"/>
    <xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1"/>
  </cellXfs>
</styleSheet>`;

  const zipEntries = [
    { name: '[Content_Types].xml', data: contentTypesXml },
    { name: '_rels/.rels', data: rootRelsXml },
    { name: 'xl/workbook.xml', data: workbookXml },
    { name: 'xl/_rels/workbook.xml.rels', data: workbookRelsXml },
    { name: 'xl/styles.xml', data: stylesXml },
    ...sheets.map((s, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: s.xml }))
  ];

  const buffer = buildZip(zipEntries);
  fs.writeFileSync(OUTPUT_PATH, buffer);
  console.log(`Berhasil membuat: ${OUTPUT_PATH} (${buffer.length} bytes)`);
  console.log('Ringkasan Total Master Data (41 Mitra):');
  console.log({
    gkp_pengadaan_kg: sumProc,
    gkp_sudah_diolah_kg: sumMilled,
    realisasi_gkp_olah_persen: totalRealisasi + '%',
    hgl_masuk_gudang_kg: sumHgl,
    rendemen_hgl_persen: totalRendHgl + '%',
    bekatul_masuk_kg: sumBran,
    menir_masuk_kg: sumRice,
    hasil_samping_masuk_kg: sumByproduct,
    total_rendemen_produk_persen: totalRendAll + '%'
  });
}

main();

