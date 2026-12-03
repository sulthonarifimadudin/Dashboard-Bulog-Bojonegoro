/** Read-only profile and stock enrichment. Keeps business quantities in source decimal strings. */
import { createHash } from 'node:crypto';
import {normalizeName,parseQuantity,sumExact,subtractExact,columnName,columnIndex} from './values.mjs';
import {parseDms,extractTarget,allowedGoogleUrl} from './coordinates.mjs';

export function normalizePhone(value) {
  const raw=String(value??'').trim();
  if(!raw)return {raw:null,number:null,waUrl:null,state:'missing'};
  // Do not concatenate multiple numbers, extension text, or malformed source data.
  if(!/^[+\d\s().-]+$/.test(raw))return {raw,number:null,waUrl:null,state:'invalid'};
  let n=raw.replace(/[^\d]/g,'');
  if(n.startsWith('0'))n='62'+n.slice(1);
  if(!/^62[1-9]\d{7,11}$/.test(n))return {raw,number:null,waUrl:null,state:'invalid'};
  return {raw,number:n,waUrl:'https://wa.me/'+n,state:'valid'};
}
export function capacity(value) {
  const raw=value==null?null:String(value).trim();
  if(!raw||raw==='-'||raw.startsWith('#'))return {raw:raw==='-'?null:raw,value:null,unit:null,state:raw?.startsWith('#')?'error':'missing'};
  const m=/^\s*([\d.,]+)\s*(?:ton|t)\s*\/\s*(hari|jam)\s*$/i.exec(raw);
  if(!m)return {raw,value:null,unit:null,state:'raw'};
  const q=parseQuantity(m[1]);return {raw,value:q.value,unit:'ton/'+m[2].toLowerCase(),state:q.state};
}
export function coordinateFor({name,label,url},cache=[]) {
  const base={latitude:null,longitude:null,ready:false,googleMapsUrl:allowedGoogleUrl(url)?url:null,provenance:null,fieldVerified:false};
  const written=parseDms(label)||(String(label??'').match(/^\s*-?\d+\.\d+\s*,\s*-?\d+\.\d+\s*$/)?extractTarget('https://www.google.com/maps?q='+encodeURIComponent(label)).coordinates:null);
  if(written)return {...base,...written,ready:true,status:'source_coordinates',provenance:'spreadsheet_coordinates',note:'Koordinat tertulis di sumber; belum diverifikasi lapangan.'};
  if(!url)return {...base,status:'missing_location',note:'Tidak ada hyperlink lokasi pada sumber saat ini.'};
  if(!allowedGoogleUrl(url))return {...base,status:'invalid_url',note:'Tautan lokasi tidak valid atau bukan Google Maps HTTPS.'};
  const direct=extractTarget(url);
  if(direct.coordinates)return {...base,...direct.coordinates,ready:true,status:'direct_link',provenance:direct.method,note:'Koordinat eksplisit tujuan hyperlink; bukan pusat peta.'};
  const identity=cache.filter(c=>normalizeName(c.name)===normalizeName(name));
  const match=identity.find(c=>c.google_maps_url===url&&c.map_ready);
  if(match&&Number.isFinite(match.latitude)&&Number.isFinite(match.longitude)&&Math.abs(match.latitude)<=90&&Math.abs(match.longitude)<=180)return {...base,latitude:match.latitude,longitude:match.longitude,ready:true,status:match.status,provenance:match.coordinate_source,note:match.note};
  return {...base,status:identity.some(c=>c.map_ready&&c.google_maps_url!==url)?'link_changed':'pending_link',note:'Tautan belum mempunyai koordinat cache yang cocok. Tidak memakai titik lama/tebakan. Jalankan npm run coordinates:resolve.'};
}
function source(book,sheet,cell){return {book,sheet,cell};}
function readQuantity(sheet,cell,book,name) {
  const kind=sheet.kinds[cell];let q;
  if(kind==='error'||kind==='missing_formula')q={value:null,state:'error'};
  else{
    const v=sheet.cells[cell];const negative=String(v??'').trim().startsWith('-');
    q=parseQuantity(negative?String(v).trim().slice(1):v,kind==='number'?'machine':'locale');
    if(negative&&q.value!==null&&q.value!=='0')q.value='-'+q.value;
  }
  return {...q,sources:[source(book,name,cell)]};
}
function unavailable(){return {value:null,state:'not_available',sources:[]};}
export function summarizeCells(cells) {
  const present=cells.filter(c=>c?.state!=='not_available'),valid=present.filter(c=>c.state==='valid');
  const errors=present.filter(c=>c.state==='error').length,missing=present.length-valid.length-errors;
  return {value:valid.length?sumExact(valid.map(c=>c.value)):null,state:errors?'error':missing?'partial':valid.length?'valid':'not_available',validCount:valid.length,expectedCount:present.length,missingCount:missing,errorCount:errors,complete:present.length>0&&valid.length===present.length};
}
export function enrich(sources,config,partners,addIssue) {
  const map=config.mapping.profiles;if(!map)return {profiles:[],locations:[],warehouses:[],inventory:[],inventoryChecks:[]};
  const s=sources[map.book]?.sheets[map.sheet];
  if(!s)throw new Error('Tab Data Mitra belum terbaca. Gunakan Excel terbaru atau periksa Google Sheets.');
  for(const[a,v]of Object.entries(map.headers))if(normalizeName(s.cells[a])!==normalizeName(v))throw new Error(`Header biodata berubah di ${map.sheet}!${a}. Data lama dipertahankan.`);
  const actual=s.actualName||map.sheet;
  const profileRegistry=new Map((config.warehouseRegistry||[]).filter(w=>w.profileName).map(w=>[normalizeName(w.profileName),w]));
  const pByName=new Map();for(const p of partners)for(const n of [p.name,...(p.aliases||[])])pByName.set(normalizeName(n),p);
  const profiles=[],seen=new Set();
  for(let row=map.startRow;row<=map.endRow;row++){
    const name=s.cells[map.nameCol+row];if(name==null||!String(name).trim())continue;
    const key=normalizeName(name);if(seen.has(key))throw new Error(`Biodata duplikat: ${name}. Tidak digabung otomatis.`);seen.add(key);
    const get=col=>s.kinds[col+row]==='error'?null:(s.cells[col+row]??null);
    const p=pByName.get(key),alias=!p?(map.aliases||[]).find(a=>normalizeName(a.sourceName)===key):null;
    const partner=p||(alias?partners.find(p=>p.id===alias.partnerId):null),w=profileRegistry.get(key);
    const isWarehouse=!!w||/^(KOMPLEKS PERGUDANGAN|JP PT)/.test(key);
    const group=partner?'mitra_monitoring':isWarehouse?'gudang':'mitra_tambahan';
    const id=partner?.id||w?.id||'P'+createHash('sha256').update(key).digest('hex').slice(0,10);
    let url=s.hyperlinks?.['F'+row]||null;
    if(!url&&/^https:\/\//.test(String(get('F'))))url=get('F');
    const profile={id,partnerId:partner?.id||null,warehouseId:w?.id||null,group,name:String(name),sourceRow:row,source:source(map.book,actual,'B'+row+':Y'+row),owner:get('C'),phone:normalizePhone(get('D')),address:get('E'),pic:get('G'),gpsLabel:get('F'),location:coordinateFor({name,label:get('F'),url},config.locationCache),drying:capacity(get('H')),milling:capacity(get('I')),machines:[{name:'Husker',available:get('Q'),capacity:capacity(get('T'))},{name:'Whitener',available:get('R'),capacity:capacity(get('U'))},{name:'Polisher',available:get('S'),capacity:capacity(get('V'))}],dryingCategory:get('W'),millingCategory:get('X'),configuration:get('Y'),administration:{guarantee:get('J'),offer:get('K'),negotiation:get('L'),appointment:get('M'),contractDate:s.formatted?.['N'+row]||get('N'),contractNumber:get('O'),taxStatus:get('P')},fieldSources:Object.fromEntries('CDEFGHIJKLMNOPQRSTUVWXY'.split('').map(c=>[c,source(map.book,actual,c+row)])),identityStatus:alias?'review':'matched',identityNote:alias?.note||null};
    if(partner){if(partner.profile)throw new Error(`Dua profil terhubung ke ${partner.name}. Periksa mapping.`);partner.profile=profile;partner.profileMatch=alias?'review':'matched';}
    profiles.push(profile);
    if(alias)addIssue('PROFILE_IDENTITY_REVIEW','warning',alias.note,partner.id,[profile.source]);
    if(!profile.location.ready)addIssue('LOCATION_UNAVAILABLE','warning',`${name}: ${profile.location.note}`,partner?.id||null,[source(map.book,actual,'F'+row)]);
    if(profile.phone.state==='invalid')addIssue('INVALID_CONTACT','warning',`${name}: nomor kontak tidak valid; tautan WhatsApp tidak diaktifkan.`,partner?.id||null,[source(map.book,actual,'D'+row)]);
  }
  for(const p of partners)if(!p.profile)addIssue('PROFILE_MISSING','warning',`Biodata untuk ${p.name} belum dipetakan.`,p.id,[]);
  const warehouses=(config.warehouseRegistry||[]).map(w=>({...w,profile:profiles.find(p=>p.warehouseId===w.id)||null}));
  const wByAlias=new Map();
  for(const w of warehouses)for(const name of [w.name,...w.aliases]){const key=normalizeName(name);if(wByAlias.has(key)&&wByAlias.get(key)!==w)throw new Error('Alias gudang ambigu: '+name);wByAlias.set(key,w);}
  const resolveWarehouse=name=>{
    const key=normalizeName(name);let w=wByAlias.get(key);
    if(!w){w={id:'WX'+createHash('sha256').update(key).digest('hex').slice(0,8),name:String(name),aliases:[],profile:null,mappingNote:'Label gudang baru belum terhubung dengan biodata/lokasi.'};warehouses.push(w);wByAlias.set(key,w);addIssue('WAREHOUSE_UNMAPPED','warning',`Gudang ${name} belum terhubung ke profil.`,null,[]);}
    return w;
  };
  const inventory=[],inventoryChecks=[],mapBy=config.mapping.byproducts,bs=sources[mapBy.book].sheets[mapBy.sheet];
  const refs=(row,col)=>readQuantity(bs,col+row,mapBy.book,bs.actualName||mapBy.sheet);
  const pResolve=name=>pByName.get(normalizeName(name));
  for(const block of mapBy.blocks){
    const count=columnIndex(block.endCol)-columnIndex(block.startCol)+1;
    for(let offset=0;offset<count;offset++){
      const a=columnName(columnIndex(block.startCol)+offset),b=columnName(columnIndex(block.so.startCol)+offset),c=columnName(columnIndex(block.stock.startCol)+offset),raw=bs.cells[a+block.headerRow];
      const w=resolveWarehouse(raw);
      for(const col of [b,c])if(resolveWarehouse(bs.cells[col+block.headerRow]).id!==w.id)throw new Error(`Urutan kolom gudang IN/SO/STOK berbeda di ${mapBy.sheet}!${col+block.headerRow}.`);
      for(let row=block.startRow;row<=block.endRow;row++){
        const p=pResolve(bs.cells[block.nameCol+row]);if(!p)throw new Error(`Mitra inventory belum dipetakan: ${bs.cells[block.nameCol+row]}`);
        const qIn=refs(row,a),so=refs(row,b),stock=refs(row,c),flags=[];
        if(stock.value?.startsWith('-')){flags.push('negative_stock');addIssue('NEGATIVE_STOCK','warning',`${w.name} · ${p.name} · ${block.commodity}: sisa rekap negatif (${stock.value}). Tidak diubah menjadi nol.`,p.id,stock.sources,{warehouseId:w.id});}
        for(const [label,q]of [['IN',qIn],['SO',so],['SISA',stock]])if(q.state==='error'){flags.push('source_error');addIssue('INVENTORY_CELL_ERROR','error',`${w.name} / ${block.commodity}: sel ${label} error.`,p.id,q.sources,{warehouseId:w.id});}
        if(qIn.state==='valid'&&so.state==='valid'&&stock.state==='valid'&&subtractExact(qIn.value,so.value)!==stock.value){flags.push('reconciliation_difference');addIssue('INVENTORY_RECONCILIATION','warning',`${w.name} / ${p.name} / ${block.commodity}: IN − SO berbeda dengan sisa rekap.`,p.id,[...qIn.sources,...so.sources,...stock.sources],{warehouseId:w.id});}
        inventory.push({id:`${w.id}:${p.id}:${block.metric}`,warehouseId:w.id,warehouseName:w.name,sourceWarehouseName:raw,partnerId:p.id,partnerName:p.name,partnerCode:p.code,commodity:block.metric==='bran_in'?'bran':'rice',commodityLabel:block.commodity,in:qIn,so,stock,flags,active:[qIn,so,stock].some(q=>q.state==='error'||q.value!==null&&q.value!=='0')});
      }
    }
    for(const [metric,col]of [['in',block.valueCol],['so',block.so.totalCol],['stock',block.stock.totalCol]]){
      const rows=inventory.filter(r=>r.commodity===(block.metric==='bran_in'?'bran':'rice')),actual=summarizeCells(rows.map(r=>r[metric])),expected=refs(block.totalRow,col),match=actual.value!==null&&expected.state==='valid'&&actual.errorCount===0&&subtractExact(actual.value,expected.value)==='0';
      inventoryChecks.push({commodity:block.commodity,metric,actual:actual.value,expected:expected.value,match,coverage:actual,sources:expected.sources});
      if(!match)addIssue('INVENTORY_TOTAL_DIFFERENCE','warning',`Total ${metric.toUpperCase()} ${block.commodity} berbeda atau belum lengkap.`,null,expected.sources,{actual:actual.value,expected:expected.value});
    }
  }
  // Existing HGL warehouses supply receipts only, never assert current HGL stock.
  for(const p of partners)for(const old of p.warehouses){
    const w=resolveWarehouse(old.name);old.warehouseId=w.id;
    if(old.metrics.hgl_in){const q=old.metrics.hgl_in;inventory.push({id:`${w.id}:${p.id}:hgl_in`,warehouseId:w.id,warehouseName:w.name,sourceWarehouseName:q.rawName,partnerId:p.id,partnerName:p.name,partnerCode:p.code,commodity:'hgl',commodityLabel:'HGL',in:q,so:unavailable(),stock:unavailable(),flags:[],active:q.value!==null&&q.value!=='0'||q.state==='error'});}
  }
  for(const w of warehouses){
    const rows=inventory.filter(r=>r.warehouseId===w.id);w.hasInventory=rows.some(r=>r.commodity!=='hgl');w.hasHgl=rows.some(r=>r.commodity==='hgl');w.partnerCount=new Set(rows.filter(r=>r.active).map(r=>r.partnerId)).size;w.negativeCount=rows.filter(r=>r.flags.includes('negative_stock')).length;
    w.totals=Object.fromEntries(['bran','rice','hgl'].map(c=>[c,Object.fromEntries(['in','so','stock'].map(k=>[k,summarizeCells(rows.filter(r=>r.commodity===c).map(r=>r[k]))]))]));
    w.status=!w.hasInventory&&!w.hasHgl?'not_in_source':w.negativeCount?'review':'available';
  }
  const inventoryTotals=Object.fromEntries(['bran','rice','hgl'].map(c=>[c,Object.fromEntries(['in','so','stock'].map(k=>[k,summarizeCells(inventory.filter(r=>r.commodity===c).map(r=>r[k]))]))]));
  return {profiles,locations:profiles,warehouses,inventory,inventoryChecks,inventoryTotals,locationCoverage:{total:profiles.length,ready:profiles.filter(p=>p.location.ready).length,monitoringReady:profiles.filter(p=>p.group==='mitra_monitoring'&&p.location.ready).length,warehouseReady:profiles.filter(p=>p.group==='gudang'&&p.location.ready).length,missing:profiles.filter(p=>!p.location.ready).length}};
}
