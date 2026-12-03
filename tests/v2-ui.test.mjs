import test from 'node:test';import assert from 'node:assert/strict';
import fs from 'node:fs';
import {normalizePhone,capacity,coordinateFor} from '../server/etl/enrichment.mjs';
import {classifyAddress} from '../public/views-wilayah.js';
test('WhatsApp validation never joins multiple numbers or interprets bad text as a URL',()=>{
 assert.equal(normalizePhone('0813-3403-5344').waUrl,'https://wa.me/6281334035344');assert.equal(normalizePhone('+62 813 3403 5344').waUrl,'https://wa.me/6281334035344');
 for(const raw of ['javascript:alert(1)','08130000000 / 08140000000','-','', '12345'])assert.equal(normalizePhone(raw).waUrl,null);
});
test('capacity preserves incompatible units and absence',()=>{
 assert.equal(capacity('2,5 Ton/Jam').unit,'ton/jam');assert.equal(capacity('2,5 Ton/Jam').value,'2.5');assert.equal(capacity('60 Ton/Hari').unit,'ton/hari');assert.equal(capacity(null).value,null);
});
test('location rejects center-only URLs and non-Google javascript',()=>{
 assert.equal(coordinateFor({name:'n',url:'javascript:alert(1)'},[]).ready,false);
 assert.equal(coordinateFor({name:'n',url:'https://www.google.com/maps/@-7,112,12z'},[]).ready,false);
});
test('new navigation, profile panel, regional infographic and map host exist in UI',()=>{
 const s=fs.readFileSync(new URL('../public/app.js',import.meta.url),'utf8');assert.match(s,/Infografis Wilayah/);assert.match(s,/Gudang & persediaan/);assert.match(s,/Peta lokasi/);assert.match(s,/profilePanel/);assert.match(s,/wilayahInfographic/);
});
test('regional address classifier separates Bojonegoro, Lamongan, Tuban, and Luar Wilayah',()=>{
 assert.deepEqual(classifyAddress('Desa Kenep, Kecamatan Balen, Kabupaten Bojonegoro, Provinsi Jawa Timur'),{region:'Bojonegoro',kabupaten:'Bojonegoro',kecamatan:'Balen'});
 assert.deepEqual(classifyAddress('Desa Nguwok, Kecamatan Modo, Kaupaten Lamongan, Provinsi Jawa Timur'),{region:'Lamongan',kabupaten:'Lamongan',kecamatan:'Modo'});
 assert.deepEqual(classifyAddress('Desa Gedongombo, Kec. Semanding, Kabupaten Tuban, Jawa Timur'),{region:'Tuban',kabupaten:'Tuban',kecamatan:'Semanding'});
 assert.deepEqual(classifyAddress('Desa Kedungprahu, Kecamatan Padas, Kabupaten Ngawi, Provinsi Jawa Timur'),{region:'Luar Wilayah',kabupaten:'Ngawi',kecamatan:'Padas'});
 assert.deepEqual(classifyAddress('Desa Lasem, Kecamatan Sidayu, Kabupaten Gresik, Provinsi Jawa Timur'),{region:'Luar Wilayah',kabupaten:'Gresik',kecamatan:'Sidayu'});
 assert.deepEqual(classifyAddress('Desa Wonorejo, Kecamatan Maron, Kabupaten Probolinggo, Provinsi Jawa Timur'),{region:'Luar Wilayah',kabupaten:'Probolinggo',kecamatan:'Maron'});
});
