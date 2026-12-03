import fs from 'node:fs';import path from 'node:path';
import {loadConfig,ROOT}from'./config.mjs';import{Store}from'./store.mjs';import{Pipeline}from'./etl/pipeline.mjs';import{createApp}from'./http.mjs';
if(!fs.existsSync(path.join(ROOT,'.env')))fs.copyFileSync(path.join(ROOT,'.env.example'),path.join(ROOT,'.env'));
const config=loadConfig(),store=new Store(config.databasePath),pipeline=new Pipeline(config,store),server=createApp(config,store,pipeline);
let stopped=false,timer;
async function cycle(trigger){
 try{const result=await pipeline.run(trigger);console.log(`[ETL] ${result.status}: ${result.partners} mitra | ${result.issues} catatan kualitas.`);}catch(e){console.error(`[ETL] ${e.message}`);}
 if(!stopped&&['google_sheets','gsheets_live'].includes(config.mode)){
  pipeline.nextRun=new Date(Date.now()+config.interval*1000).toISOString();timer=setTimeout(()=>cycle('scheduled'),config.interval*1000);
 }
}
server.on('error',e=>{console.error(e.code==='EADDRINUSE'?`Port ${config.port} sedang dipakai. Tutup aplikasi sebelumnya atau ganti PORT di .env.`:e.message);store.close();process.exitCode=1;});
server.listen(config.port,'127.0.0.1',()=>{
 const modeLabel = config.mode==='gsheets_live'?'Google Sheets Live Master Data (real-time sync)':config.mode==='excel'?'Excel unggahan (snapshot lokal)':'Google Sheets (read-only)';
 console.log(`\n  GKP MONITOR v2 / LOKAL\n  Buka: http://localhost:${config.port}\n  Sumber: ${modeLabel}\n  Hentikan: Ctrl+C\n`);
 void cycle('startup');
});
function stop(){if(stopped)return;stopped=true;clearTimeout(timer);pipeline.release();server.close(()=>{store.close();process.exit(0);});setTimeout(()=>process.exit(0),2000).unref();}
process.on('SIGINT',stop);process.on('SIGTERM',stop);
