import test from 'node:test';import assert from 'node:assert/strict';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import {generateKeyPairSync,verify} from 'node:crypto';
import{extractGoogle,sanitizeGoogleError}from'../server/adapters/google.mjs';
import{extractExcel}from'../server/adapters/excel.mjs';
import{loadConfig,sourceRequests}from'../server/config.mjs';
import{parseRange,columnName}from'../server/etl/values.mjs';
import{transform}from'../server/etl/transform.mjs';

test('adapter Google: JWT readonly + batchGet menerima nilai aktual tanpa write',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'gkp-google-')),credentialPath=path.join(dir,'key.json');
 const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
 fs.writeFileSync(credentialPath,JSON.stringify({type:'service_account',client_email:'test@gkp-test.iam.gserviceaccount.com',private_key:privateKey.export({type:'pkcs8',format:'pem'})}));
 const config={...loadConfig({DATA_SOURCE:'excel'}),mode:'google_sheets',credentialPath,ids:{wetty:'wetty_example_id_12345',makloon:'makloon_example_id_12345'}};
 const sources=await extractExcel(config),calls=[],original=globalThis.fetch;
 globalThis.fetch=async(url,opts={})=>{
  const u=new URL(url);calls.push({url:u.toString(),method:opts.method||'GET'});
  if(u.hostname==='oauth2.googleapis.com'){
   const jwt=new URLSearchParams(opts.body).get('assertion'),[header,payload,signature]=jwt.split('.'),claims=JSON.parse(Buffer.from(payload,'base64url'));
   assert.equal(claims.scope,'https://www.googleapis.com/auth/spreadsheets.readonly');
   assert.equal(claims.aud,'https://oauth2.googleapis.com/token');
   assert.equal(verify('RSA-SHA256',Buffer.from(header+'.'+payload),publicKey,Buffer.from(signature,'base64url')),true);
   return Response.json({access_token:'mock-token',expires_in:3600});
  }
  assert.equal(u.hostname,'sheets.googleapis.com');assert.equal(opts.method||'GET','GET');assert.equal(opts.headers.Authorization,'Bearer mock-token');
  const book=u.pathname.includes(config.ids.wetty)?sources.wetty:sources.makloon;
  if(!u.pathname.endsWith('values:batchGet')&&u.searchParams.has('ranges')){
   const s=book.sheets['Data Mitra'],rowData=[];for(let row=1;row<=62;row++){const values=[];for(let c=1;c<=25;c++){const a=columnName(c)+row;values.push({hyperlink:s.hyperlinks[a],formattedValue:String(s.cells[a]??'')});}rowData.push({values});}return Response.json({sheets:[{properties:{title:'Data Mitra '},data:[{startRow:0,startColumn:0,rowData}]}]});
  }
  if(!u.pathname.endsWith('values:batchGet'))return Response.json({properties:{title:book.name,locale:'id_ID'},sheets:book.sheetNames.map(title=>({properties:{title}}))});
  assert.equal(u.searchParams.get('valueRenderOption'),'UNFORMATTED_VALUE');
  return Response.json({valueRanges:u.searchParams.getAll('ranges').map(range=>{
   const m=/^'(.*)'!(.*)$/.exec(range),sheet=book.sheets[m[1].replaceAll("''","'")]||book.sheets[m[1].trim()],bounds=parseRange(m[2]),values=[];
   for(let row=bounds.minRow;row<=bounds.maxRow;row++){const cells=[];for(let col=bounds.minCol;col<=bounds.maxCol;col++){const address=columnName(col)+row,v=sheet.cells[address];cells.push(v===undefined?'':sheet.kinds[address]==='number'?Number(v):v);}values.push(cells);}
   return{range,values};
  })});
 };
 try{
  const extracted=await extractGoogle(config),data=transform(extracted,config);
  assert.equal(data.partners.length,41);assert.equal(data.mode,'google_sheets');
  assert.equal(data.locationCoverage.ready,60);assert.equal(extracted.wetty.sheets['Data Mitra'].hyperlinks.F2,'https://maps.app.goo.gl/QqiEDwDSDSugwWBf7');
  assert.equal(data.totals.hgl_in.value,'87053500');assert.equal(data.totals.byproduct_in.value,'10065631');
  assert.equal(calls.filter(c=>c.method==='POST').length,1);assert.ok(calls.filter(c=>c.url.includes('values:batchGet')).length>=5);
 }finally{globalThis.fetch=original;fs.rmSync(dir,{recursive:true,force:true});}
});
test('konfigurasi belum diisi gagal sebelum koneksi keluar',async()=>{
 const c=loadConfig({GOOGLE_SHEET_WETTY_ID:'',GOOGLE_SHEET_MAKLOON_ID:''});await assert.rejects(()=>extractGoogle(c),/GOOGLE_SHEET_WETTY_ID/);
});
test('pesan error Google tidak membocorkan respons atau private key',()=>{
 assert.match(sanitizeGoogleError({status:403,message:'SECRET_PRIVATE_KEY'}),/Viewer/);
 assert.equal(sanitizeGoogleError({status:403,message:'SECRET_PRIVATE_KEY'}).includes('SECRET'),false);
 assert.match(sanitizeGoogleError({status:429}),/SYNC_INTERVAL_SECONDS/);
});
