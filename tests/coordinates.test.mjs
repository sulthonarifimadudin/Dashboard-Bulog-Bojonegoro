import test from 'node:test';
import assert from 'node:assert/strict';
import {parseDms, extractTarget, extractHtmlTarget, resolveGoogleLink, createLocation, toGeoJSON, toCsv, allowedGoogleUrl} from '../server/etl/coordinates.mjs';

test('DMS sumber menjadi pasangan latitude longitude', () => {
  assert.deepEqual(parseDms('6° 54\' 32.7672" S 112° 8\' 15.6264" E'), {latitude:-6.909102, longitude:112.137674});
});
test('DMS invalid dan nama tempat tidak menjadi angka', () => {
  assert.equal(parseDms('CV Anugrah Illahi'),null);
  assert.equal(parseDms('7° 61\' 0" S 112° 0\' 0" E'),null);
});
test('pin dipilih bukan pusat viewport', () => {
  assert.deepEqual(extractTarget('https://www.google.com/maps/place/Test/@-7,111,15z/data=!4m6!3m5!8m2!3d-6.909102!4d112.137674').coordinates,{latitude:-6.909102,longitude:112.137674});
});
test('center, ll dan @ tidak menghasilkan koordinat pin', () => {
  for (const u of ['https://www.google.com/maps/@-7,112,15z','https://www.google.com/maps/?center=-7,112','https://www.google.com/maps/?ll=-7,112']) assert.equal(extractTarget(u).coordinates,null);
});
test('kueri pasangan angka didukung; nama tempat tidak ditebak', () => {
  assert.deepEqual(extractTarget('https://www.google.com/maps/search/?api=1&query=-7.1%2C112.2').coordinates,{latitude:-7.1,longitude:112.2});
  assert.equal(extractTarget('https://www.google.com/maps/search/?api=1&query=Kenep').coordinates,null);
});
test('kueri dengan place id tidak menggunakan koordinat fallback sebagai fakta', () => {
  assert.equal(extractTarget('https://www.google.com/maps/search/?api=1&query=-7,112&query_place_id=someid').coordinates,null);
});
test('banyak titik pada rute ambigu; tidak mengambil titik pertama', () => {
  assert.equal(extractTarget('https://www.google.com/maps/dir/x/data=!3d-7!4d112!3d-8!4d113').coordinates,null);
});
test('koordinat tidak valid ditolak', () => {
  assert.equal(extractTarget('https://www.google.com/maps/?q=100,200').coordinates,null);
});
test('HTML hanya mengambil URL kanonik; gambar center diabaikan', () => {
  assert.deepEqual(extractHtmlTarget('<link rel="canonical" href="https://www.google.com/maps/place/Test/data=!3d-7.1!4d112.2">').coordinates,{latitude:-7.1,longitude:112.2});
  assert.equal(extractHtmlTarget('<meta property="og:image" content="https://maps.googleapis.com/maps/api/staticmap?center=-7,112">').coordinates,null);
});
test('host non-Google dan kredensial URL ditolak', () => {
  assert.equal(allowedGoogleUrl('http://localhost/'), false);
  assert.equal(allowedGoogleUrl('https://google.com.evil.test/'),false);
  assert.equal(allowedGoogleUrl('https://user:password@www.google.com/maps'),false);
  assert.equal(allowedGoogleUrl('https://maps.app.goo.gl/a'),true);
});
test('resolusi redirect mengikuti Location target yang eksplisit', async () => {
  let calls=0;
  const result=await resolveGoogleLink('https://maps.app.goo.gl/test',{fetchImpl:async()=>{calls++;return new Response(null,{status:302,headers:{location:'https://www.google.com/maps/place/Test/data=!3d-7.1!4d112.2'}});}});
  assert.equal(calls,1);
  assert.deepEqual(result.coordinates,{latitude:-7.1,longitude:112.2});
  assert.equal(result.chain.length,1);
});
test('redirect keluar host Google diblokir sebelum request', async () => {
  let calls=0;
  const result=await resolveGoogleLink('https://maps.app.goo.gl/test',{fetchImpl:async()=>{calls++;return new Response(null,{status:302,headers:{location:'http://127.0.0.1/'}});}});
  assert.equal(calls,1);assert.equal(result.coordinates,null);assert.match(result.reason,/blocked_host/);
});
test('consent tidak dilewati; tercatat sebagai perlu browser',async()=>{
  const result=await resolveGoogleLink('https://maps.app.goo.gl/test',{fetchImpl:async()=>new Response(null,{status:302,headers:{location:'https://consent.google.com/'}})});
  assert.equal(result.coordinates,null);assert.equal(result.reason,'consent_or_login');
});
test('error jaringan tidak menghasilkan titik palsu',async()=>{
  const result=await resolveGoogleLink('https://maps.app.goo.gl/test',{fetchImpl:async()=>{throw new Error('ENOTFOUND');}});
  assert.equal(result.coordinates,null);assert.match(result.reason,/network_error/);
});
test('null bukan 0,0 dan GeoJSON memakai urutan longitude latitude',()=>{
  const a=createLocation({source_row:4,name:'Test',group:'mitra_monitoring',location_label:'6° 54\' 32.7672" S 112° 8\' 15.6264" E',google_maps_url:'https://maps.app.goo.gl/a'});
  const b=createLocation({source_row:2,name:'Unknown',group:'mitra_monitoring',location_label:'Unknown',google_maps_url:'https://maps.app.goo.gl/b'});
  assert.equal(b.latitude,null);assert.equal(b.map_ready,false);
  const geo=toGeoJSON([a,b]);assert.equal(geo.features.length,1);assert.deepEqual(geo.features[0].geometry.coordinates,[112.137674,-6.909102]);
});
test('CSV melindungi teks dari formula injection',()=>{
  assert.ok(toCsv([createLocation({source_row:1,name:'=HYPERLINK("x")',group:'mitra_monitoring',location_label:null})]).includes("'=HYPERLINK"));
});
