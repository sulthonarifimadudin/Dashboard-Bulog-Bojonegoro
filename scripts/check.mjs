import fs from 'node:fs';import path from 'node:path';import{spawnSync}from'node:child_process';import{ROOT}from'../server/config.mjs';
let failed=false,count=0;
function scan(dir){for(const entry of fs.readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,entry.name);if(entry.isDirectory())scan(p);else if(/\.(m?js)$/.test(p)){const r=spawnSync(process.execPath,['--check',p],{encoding:'utf8'});count++;if(r.status!==0){failed=true;console.error(r.stderr);}}}}
for(const folder of ['api','server','scripts','public','tests'])if(fs.existsSync(path.join(ROOT,folder)))scan(path.join(ROOT,folder));
console.log(`Pemeriksaan sintaks: ${count} file, ${failed?'GAGAL':'lulus'}.`);if(failed)process.exitCode=1;
