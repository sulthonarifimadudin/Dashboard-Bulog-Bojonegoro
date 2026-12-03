/** Optional maintenance only. v2 already includes 60 coordinates: not required on first run. */
import fs from 'node:fs';import path from 'node:path';
import {loadConfig} from '../server/config.mjs';
import {extractExcel} from '../server/adapters/excel.mjs';import{extractGoogle}from'../server/adapters/google.mjs';
import{transform}from'../server/etl/transform.mjs';import{resolveGoogleLink}from'../server/etl/coordinates.mjs';import{normalizeName}from'../server/etl/values.mjs';
try{
 const config=loadConfig(),sources=await(config.mode==='excel'?extractExcel:extractGoogle)(config),data=transform(sources,config);
 const pending=data.profiles.filter(p=>!p.location.ready&&p.location.googleMapsUrl),missing=data.profiles.filter(p=>!p.location.googleMapsUrl&&!p.location.ready);
 console.log(`${data.locationCoverage.ready} koordinat tersedia; ${pending.length} hyperlink perlu ditelusuri; ${missing.length} lokasi kosong.`);
 if(!pending.length){console.log('Tidak ada hyperlink yang perlu diproses. Cache tidak diubah; dashboard sudah memakai koordinat yang tersedia.');}
 else{
  const file=path.join(config.root,'config/locations.json'),cache=JSON.parse(fs.readFileSync(file,'utf8')),rows=[...cache.locations],log=[];let updated=0;
  for(const p of pending){
   const result=await resolveGoogleLink(p.location.googleMapsUrl);log.push({name:p.name,source:p.source,result,checkedAt:new Date().toISOString()});
   if(result.coordinates){const row={name:p.name,group:p.group,source_row:p.sourceRow,source_cell:`'${p.source.sheet}'!F${p.sourceRow}`,google_maps_url:p.location.googleMapsUrl,...result.coordinates,map_ready:true,status:'resolved_local',coordinate_source:result.method,field_verified:false,resolved_url:result.resolved_url,note:'Titik tujuan hyperlink dari resolver lokal, belum diverifikasi lapangan.',checked_at:new Date().toISOString()};const i=rows.findIndex(r=>normalizeName(r.name)===normalizeName(p.name)&&r.google_maps_url===p.location.googleMapsUrl);if(i>=0)rows[i]=row;else rows.push(row);updated++;console.log(`[OK] ${p.name}: ${row.latitude}, ${row.longitude}`);}
   else console.log(`[BELUM] ${p.name}: ${result.reason}`);
   await new Promise(r=>setTimeout(r,300));
  }
  fs.mkdirSync(path.join(config.root,'data/runtime'),{recursive:true});fs.writeFileSync(path.join(config.root,'data/runtime/coordinate-resolution-log.json'),JSON.stringify(log,null,2));
  if(updated){fs.copyFileSync(file,file+'.bak');fs.writeFileSync(file+'.tmp',JSON.stringify({...cache,locations:rows,cache_updated_at:new Date().toISOString()},null,2));fs.renameSync(file+'.tmp',file);console.log(`${updated} titik diperbarui. Restart npm run dev agar cache baru dimuat. Spreadsheet tidak diubah.`);}else console.log('Belum ada titik baru. Cache lama tidak diubah.');
 }
}catch(e){console.error('Resolver: '+e.message);process.exitCode=1;}
