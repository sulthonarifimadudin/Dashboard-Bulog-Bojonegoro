import test from 'node:test';
import assert from 'node:assert/strict';
import { parseQuantity, sumExact, subtractExact, normalizeName } from '../server/etl/values.mjs';
import { readXlsx } from '../server/adapters/xlsx.mjs';

test('angka Indonesia, nol, eksponen, kosong, error tetap berbeda', () => {
  assert.deepEqual(parseQuantity('1.250,50'), { value: '1250.5', state: 'valid' });
  assert.deepEqual(parseQuantity(0), { value: '0', state: 'valid' });
  assert.deepEqual(parseQuantity(''), { value: null, state: 'missing' });
  assert.deepEqual(parseQuantity('#N/A'), { value: null, state: 'error' });
  assert.equal(parseQuantity('1.0380307E7', 'machine').value, '10380307');
  assert.equal(parseQuantity('8473.5', 'machine').value, '8473.5');
  assert.equal(parseQuantity(true).state, 'error');
  assert.equal(parseQuantity('Rp 200').state, 'error');
  assert.equal(parseQuantity('-10').state, 'error');
});
test('penjumlahan desimal tidak membulatkan per baris', () => {
  assert.equal(sumExact(['0.1', '0.2']), '0.3');
  assert.equal(sumExact(['8465.009865046168','0.000000000001']), '8465.009865046169');
  assert.equal(subtractExact('10.01', '11.02'), '-1.01');
});
test('normalisasi identitas hanya variasi format, tidak fuzzy', () => {
  assert.equal(normalizeName(' CV. Anugerah   Illahi '), normalizeName('CV ANUGERAH ILLAHI'));
  assert.notEqual(normalizeName('CV Makmur'), normalizeName('UD Makmur'));
});
test('baca cached values Excel asli; tidak menghitung ulang formula', () => {
  const data = readXlsx('data/source/wetty.xlsx', [
    { sheet: 'KERTAS KERJA GKP DONI', range: 'A1:V47' },
    { sheet: 'REKAP HASIL SAMPING', range: 'A1:N92' },
  ]);
  assert.equal(data.sheets['KERTAS KERJA GKP DONI'].cells.B6, 'CV Anugerah Illahi');
  assert.equal(data.sheets['KERTAS KERJA GKP DONI'].cells.V6, '4713250');
  assert.equal(data.sheets['REKAP HASIL SAMPING'].cells.N5, '467355');
  assert.equal(data.sheets['REKAP HASIL SAMPING'].cells.N50, '75788');
  assert.equal(data.sheets['KERTAS KERJA GKP DONI'].cells.M6, undefined);
});
