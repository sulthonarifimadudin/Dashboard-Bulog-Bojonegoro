import test from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../server/config.mjs';
import { extractExcel } from '../server/adapters/excel.mjs';
import { transform } from '../server/etl/transform.mjs';
const config = loadConfig({ DATA_SOURCE: 'excel' });
let sources;
test.before(async () => { sources = await extractExcel(config); });
test('41 mitra terpetakan; total cocok sumber tanpa hitung ganda', () => {
  const d = transform(sources, config);
  assert.equal(d.partners.length, 41);
  assert.equal(d.totals.gkp_procured.value, '169521768');
  assert.equal(d.totals.gkp_milled.value, '167969443');
  assert.equal(d.totals.hgl_in.value, '87053500');
  assert.equal(d.totals.bran_in.value, '8579280');
  assert.equal(d.totals.rice_in.value, '1486351');
  assert.equal(d.totals.byproduct_in.value, '10065631');
  assert.equal(d.analytics.millingRate, 99.08);
  assert.equal(d.analytics.rendemenHgl, 51.83);
  assert.equal(d.analytics.rendemenTotal, 57.82);
  assert.equal(d.totals.hgl_due.value, null);
  assert.equal(d.totals.hgl_short.value, null);
  assert.equal(d.totals.byproduct_short.value, null);
  const ai = d.partners.find(p => p.code === 'AI');
  assert.equal(ai.metrics.hgl_in.value, '4713250');
  assert.equal(ai.metrics.hgl_in.sources[0].cell, 'V6');
  assert.equal(ai.metrics.hgl_in.sources[0].sheet, 'KERTAS KERJA GKP DONI');
  assert.equal(d.sources.find(s=>s.id==='wetty').sheetCount,17);
  assert.equal(d.sources.find(s=>s.id==='makloon').sheetCount,49);
});
test('header bergeser menolak publikasi', () => {
  const copy = structuredClone(sources); copy.wetty.sheets[config.mapping.primary.sheet].cells.E2 = 'kolom berbeda';
  assert.throws(() => transform(copy, config), /Header/);
});
test('mitra ganda menolak publikasi, tidak menambah kuantum', () => {
  const copy = structuredClone(sources), cells = copy.wetty.sheets[config.mapping.primary.sheet].cells;
  cells.B7 = cells.B6;
  assert.throws(() => transform(copy, config), /duplikat/i);
});
test('error sel menjadi null dan total parsial, tidak pernah nol palsu', () => {
  const copy = structuredClone(sources), s=copy.wetty.sheets[config.mapping.primary.sheet]; s.cells.V6='#REF!';s.kinds.V6='error';
  const d=transform(copy,config);
  assert.equal(d.partners[0].metrics.hgl_in.state,'error');
  assert.equal(d.totals.hgl_in.complete,false);
  assert.equal(d.totals.hgl_in.validCount,40);
  assert.equal(d.totals.hgl_in.value,'82340250');
});
test('empat identitas detail berbeda tidak digabung diam-diam', () => {
  const d=transform(sources,config);
  assert.equal(d.issues.filter(i=>i.code==='DETAIL_IDENTITY_REVIEW').length,4);
});
test('baris TOTAL bergeser menolak publikasi, bukan terpotong diam-diam',()=>{
 const copy=structuredClone(sources);copy.wetty.sheets[config.mapping.primary.sheet].cells.B47='MITRA BARU';
 assert.throws(()=>transform(copy,config),/Header/);
});
test('sumber wajib terpetakan tetapi masih parsial tidak dinyatakan lengkap',()=>{
 const c=structuredClone(config);
 const copy=structuredClone(sources);let s=copy.wetty.sheets[c.mapping.primary.sheet];
 for(const key of ['hgl_due','hgl_short','byproduct_due','byproduct_short'])c.optional[key]={enabled:true,approved:true,book:'wetty',sheet:c.mapping.primary.sheet,range:'A1:V48',startRow:6,endRow:46,nameCol:'B',valueCol:'E',headerCell:'E2',expectedHeader:'PO GKP',unit:'kg',definition:'Fixture test only'};
 s.cells.E6='#N/A';s.kinds.E6='error';
 const d=transform(copy,c);assert.equal(d.unresolved.length,0);assert.equal(d.coverage.requirementsComplete,false);
});
