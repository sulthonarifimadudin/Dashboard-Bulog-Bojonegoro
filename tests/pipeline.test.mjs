import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from '../server/config.mjs';
import { Store } from '../server/store.mjs';
import { Pipeline } from '../server/etl/pipeline.mjs';
import { applyGoogleRange } from '../server/adapters/google.mjs';
import { escapeCsv } from '../server/etl/values.mjs';

test('Google range offset mempertahankan sel, blank dan error', () => {
 const book={sheets:{}};applyGoogleRange(book,{sheet:'Test',range:'B5:D7'},[['AI',0,'#N/A'],['AJ','',42]]);
 assert.equal(book.sheets.Test.cells.B5,'AI');assert.equal(book.sheets.Test.cells.C5,0);assert.equal(book.sheets.Test.cells.C6,undefined);assert.equal(book.sheets.Test.kinds.D5,'error');
});
test('CSV melindungi formula injection',()=>assert.equal(escapeCsv('=1+1'),'"\'=1+1"'));
test('ETL idempotent, kegagalan mempertahankan snapshot sebelumnya', async () => {
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'gkp-test-'));
 const config={...loadConfig({DATA_SOURCE:'excel'}),databasePath:path.join(dir,'test.sqlite')};
 const store=new Store(config.databasePath),pipeline=new Pipeline(config,store);
 try{
  await pipeline.run('test'); const first=store.getCurrent();assert.equal(first.partners.length,41);
  await pipeline.run('test');assert.equal(store.snapshotCount(),1);assert.equal(store.runs()[0].status,'unchanged');
  pipeline.extractor=async()=>{throw new Error('Uji kegagalan sumber');};
  await assert.rejects(()=>pipeline.run('test'),/Uji kegagalan/);
  assert.equal(store.getCurrent().contentHash,first.contentHash);assert.equal(store.runs()[0].status,'failed');
  assert.equal(pipeline.status().stale,true);
 }finally{store.close();fs.rmSync(dir,{recursive:true,force:true});}
});
test('dua ETL bersamaan tidak dijalankan ganda', async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'gkp-lock-'));const config={...loadConfig({DATA_SOURCE:'excel'}),databasePath:path.join(dir,'test.sqlite')};
 const store=new Store(config.databasePath);let release;
 const pipeline=new Pipeline(config,store,()=>new Promise(resolve=>{release=resolve;}));
 try{const first=pipeline.run('test').catch(()=>{});await assert.rejects(()=>pipeline.run('test'),/berjalan/);release({});await first;assert.equal(store.runs().length,1);}
 finally{store.close();fs.rmSync(dir,{recursive:true,force:true});}
});
