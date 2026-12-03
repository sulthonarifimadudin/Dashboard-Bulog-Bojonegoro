import http from 'node:http';
import test from 'node:test';import assert from 'node:assert/strict';
import fs from 'node:fs';import path from 'node:path';import os from 'node:os';
import {loadConfig} from '../server/config.mjs';import{Store}from'../server/store.mjs';import{Pipeline}from'../server/etl/pipeline.mjs';import{createApp}from'../server/http.mjs';
test('HTTP membatasi origin, menyembunyikan rahasia, menyediakan dataset',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'gkp-http-'));const config={...loadConfig({DATA_SOURCE:'excel',AUTH_REQUIRED:'false'}),databasePath:path.join(dir,'test.sqlite'),port:0};
 const store=new Store(config.databasePath),pipeline=new Pipeline(config,store);await pipeline.run('test');const server=createApp(config,store,pipeline);
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url=`http://127.0.0.1:${server.address().port}`;
 try{
  assert.equal((await fetch(url+'/api/health')).status,200);
  const state=await(await fetch(url+'/api/state')).json();assert.equal(state.dataset.partners.length,41);assert.equal(JSON.stringify(state).includes('private_key'),false);
  assert.equal((await fetch(url+'/.env')).status,404);assert.equal((await fetch(url+'/server/config.mjs')).status,404);
  assert.equal((await fetch(url+'/api/sync',{method:'POST',headers:{Origin:'https://evil.example','Content-Type':'application/json','X-GKP-Request':'local'},body:'{}'})).status,403);
  assert.equal((await fetch(url+'/api/sync',{method:'POST'})).status,403);
  const reboundStatus=await new Promise((resolve,reject)=>{const request=http.get(url+'/api/health',{headers:{Host:'evil.example'}},response=>{response.resume();resolve(response.statusCode);});request.on('error',reject);});assert.equal(reboundStatus,403);
  assert.equal((await fetch(url+'/api/partners/M001')).status,200);
  const maps=await fetch(url+'/api/locations.geojson');assert.equal(maps.status,200);assert.equal((await maps.json()).features.length,60);
  const warehouses=await fetch(url+'/api/warehouses');assert.equal(warehouses.status,200);assert.equal((await warehouses.json()).length,15);
  const csv=await fetch(url+'/api/inventory.csv');assert.equal(csv.status,200);assert.match(await csv.text(),/Sisa stok/);
  const root=await fetch(url+'/');assert.match(root.headers.get('content-security-policy'),/https:\/\/tile.openstreetmap.org/);assert.equal(root.headers.get('referrer-policy'),'strict-origin-when-cross-origin');
  assert.equal((await fetch(url+'/data/source/wetty.xlsx')).status,404);
  assert.equal((await fetch(url+'/api/locations.geojson',{method:'POST',headers:{'Content-Type':'application/json','X-GKP-Request':'local'},body:'{}'})).status,404);
  assert.match(await(await fetch(url+'/api/export.csv')).text(),/CV Anugerah Illahi/);
 }finally{await new Promise(r=>server.close(r));store.close();fs.rmSync(dir,{recursive:true,force:true});}
});
