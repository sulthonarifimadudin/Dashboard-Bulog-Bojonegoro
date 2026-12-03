import test from 'node:test';import assert from 'node:assert/strict';
import{loadConfig}from'../server/config.mjs';import{extractExcel}from'../server/adapters/excel.mjs';import{transform}from'../server/etl/transform.mjs';
const config=loadConfig({DATA_SOURCE:'excel'});let sources;
test.before(async()=>{sources=await extractExcel(config);});
test('new workbook reads Data Mitra hyperlinks not only display text',()=>{
 const s=sources.wetty.sheets['Data Mitra'];assert.ok(s,'canonical profile sheet loaded');assert.equal(s.actualName,'Data Mitra ');assert.equal(s.hyperlinks.F2,'https://maps.app.goo.gl/QqiEDwDSDSugwWBf7');
});
test('61 profiles / 60 coordinates with provenance; main KPIs match latest source totals',()=>{
 const d=transform(sources,config);assert.equal(d.profiles?.length,61);assert.equal(d.locations?.filter(p=>p.location.ready).length,60);
 assert.equal(d.partners.filter(p=>p.profile).length,41);assert.equal(d.partners.filter(p=>p.profile.location.ready).length,41);
 assert.equal(d.warehouses.filter(p=>p.profile).length,14);assert.equal(d.totals.hgl_in.value,'87053500');assert.equal(d.totals.byproduct_in.value,'10065631');
 const p=d.partners.find(p=>p.id==='M001').profile;assert.equal(p.drying.raw,'160 Ton/Hari');assert.equal(p.milling.raw,'60 Ton/Hari');assert.equal(p.location.latitude,-7.2266534);assert.match(p.location.provenance,/user_terminal/);assert.equal(p.phone.waUrl,'https://wa.me/6281334035344');
 const missing=d.profiles.find(p=>p.name==='UD. Sobat Padi');assert.equal(missing.location.ready,false);
 assert.equal(d.partners.find(p=>p.id==='M033').profileMatch,'review');
});
test('inventory cells by warehouse × partner × commodity, no double counting, no HGL stock fabrication',()=>{
 const d=transform(sources,config);assert.ok(d.inventory?.length>800);
 const r=d.inventory.find(r=>r.warehouseId==='W014'&&r.partnerId==='M001'&&r.commodity==='bran');assert.equal(r.in.value,'82531');assert.equal(r.so.value,'27520');assert.equal(r.stock.value,'55011');assert.equal(r.stock.sources[0].cell,'AB5');
 const negative=d.inventory.find(r=>r.warehouseId==='W010'&&r.partnerId==='M011'&&r.commodity==='bran');assert.equal(negative.stock.value,'-1959');assert.ok(negative.flags.includes('negative_stock'));
 const w=d.warehouses.find(w=>w.id==='W015');assert.equal(w.profile,null);assert.notEqual(w.id,d.warehouses.find(w=>w.name==='Trucuk').id);
 assert.equal(d.warehouses.find(w=>w.id==='W001').hasInventory,false);assert.equal(d.warehouses.find(w=>w.id==='W001').totals.bran.in.value,null);
 assert.equal(d.inventoryChecks.filter(c=>c.metric==='in').every(c=>c.match),true);
 const hgl=d.inventory.find(r=>r.commodity==='hgl');assert.equal(hgl.stock.value,null);assert.equal(hgl.so.value,null);
});
test('changed hyperlink invalidates old coordinate cache; profile reordering never changes owner',()=>{
 const s=structuredClone(sources);s.wetty.sheets['Data Mitra'].hyperlinks.F2='https://maps.app.goo.gl/new-link';
 let d=transform(s,config);assert.equal(d.partners[0].profile.location.ready,false);assert.equal(d.partners[0].profile.location.status,'link_changed');
 const b=structuredClone(sources).wetty.sheets['Data Mitra'];
 for(const key of ['cells','kinds','formulas','hyperlinks'])for(let col=65;col<=89;col++){let a=String.fromCharCode(col)+'2',c=String.fromCharCode(col)+'3';[b[key][a],b[key][c]]=[b[key][c],b[key][a]];}
 const s2=structuredClone(sources);s2.wetty.sheets['Data Mitra']=b;d=transform(s2,config);assert.equal(d.partners[0].profile.owner,'Yoga Surgantara');assert.equal(d.partners[0].profile.location.latitude,-7.2266534);
});
