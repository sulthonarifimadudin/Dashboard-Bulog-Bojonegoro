/** Server-to-server OAuth2 JWT. Private key never leaves this process. Read-only scope only. */
import fs from 'node:fs';
import { createSign, createHash } from 'node:crypto';
import { sourceRequests } from '../config.mjs';
import { parseRange, columnName } from '../etl/values.mjs';
let cachedToken = null;
const SCOPE = 'https://www.googleapis.com/auth/spreadsheets.readonly';
const b64 = obj => Buffer.from(JSON.stringify(obj)).toString('base64url');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

export function sanitizeGoogleError(error) {
  const status = error?.status;
  if (status === 401) return 'Google menolak autentikasi. Periksa key service account, status key, dan jam laptop.';
  if (status === 403) return 'Akses Google ditolak. Aktifkan Google Sheets API dan share kedua file ke email service account sebagai Viewer. Periksa kebijakan organisasi.';
  if (status === 404) return 'Spreadsheet tidak ditemukan atau tidak dibagikan ke service account. Periksa Spreadsheet ID.';
  if (status === 429) return 'Kuota Google Sheets tercapai. Tunggu lalu tambah SYNC_INTERVAL_SECONDS.';
  if (status === 400) return 'Permintaan Google tidak valid. Periksa ID file, nama tab/range, key service account, dan jam laptop.';
  if (error?.name === 'TimeoutError' || error?.name === 'AbortError') return 'Koneksi Google melewati batas waktu. Data sebelumnya dipertahankan.';
  return 'Tidak dapat membaca Google Sheets. Periksa koneksi internet, konfigurasi service account, dan nama tab. Detail rahasia tidak dicatat.';
}
async function requestJson(url, options = {}, retries = 2) {
  for (let n = 0; ; n++) {
    try {
      const response = await fetch(url, { ...options, signal: AbortSignal.timeout(20000) });
      if (!response.ok) {
        const error = new Error('Google request failed'); error.status = response.status;
        if ((response.status === 429 || response.status >= 500) && n < retries) { await sleep(1000 * 2 ** n + Math.random() * 300); continue; }
        throw error;
      }
      return await response.json();
    } catch (error) {
      if (!error.status && n < retries) { await sleep(1000 * 2 ** n); continue; }
      throw error;
    }
  }
}
async function getToken(credentialPath) {
  if (!fs.existsSync(credentialPath)) throw new Error('File service account belum ada. Simpan JSON di secrets/google-service-account.json.');
  let credential;
  try { credential = JSON.parse(fs.readFileSync(credentialPath, 'utf8')); }
  catch { throw new Error('File kredensial bukan JSON yang valid.'); }
  if (credential.type !== 'service_account' || !credential.client_email?.endsWith('.gserviceaccount.com') || !credential.private_key?.includes('PRIVATE KEY')) throw new Error('Gunakan JSON key service account, bukan API key atau OAuth client JSON.');
  const signatureId = createHash('sha256').update(credential.client_email + credential.private_key).digest('hex');
  if (cachedToken?.id === signatureId && cachedToken.expires > Date.now() + 60000) return cachedToken.token;
  const now = Math.floor(Date.now() / 1000);
  const assertion = `${b64({alg:'RS256',typ:'JWT'})}.${b64({iss:credential.client_email,scope:SCOPE,aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+3600})}`;
  let signature;
  try { signature = createSign('RSA-SHA256').update(assertion).end().sign(credential.private_key, 'base64url'); }
  catch { throw new Error('Private key tidak valid atau rusak. Unduh key JSON baru melalui admin yang berwenang.'); }
  const token = await requestJson('https://oauth2.googleapis.com/token', {
    method:'POST', headers:{'Content-Type':'application/x-www-form-urlencoded'},
    body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:`${assertion}.${signature}`}).toString(),
  });
  if (!token.access_token) throw new Error('Google tidak mengembalikan access token.');
  cachedToken = { id: signatureId, token: token.access_token, expires: Date.now() + Math.min(Number(token.expires_in || 3600),3600)*1000 };
  return token.access_token;
}
export function applyGoogleRange(target, request, values) {
  const bounds = parseRange(request.range);
  const sheet = target.sheets[request.sheet] ||= {cells:{}, kinds:{}, formulas:{}, hyperlinks:{}, formatted:{}};
  for (let r = 0; r < values.length; r++) for (let c = 0; c < values[r].length; c++) {
    if (r + bounds.minRow > bounds.maxRow || c + bounds.minCol > bounds.maxCol) throw new Error('Respons range melampaui mapping.');
    const value = values[r][c], address = columnName(bounds.minCol+c) + (bounds.minRow+r);
    if (value === '' || value === null) continue;
    sheet.cells[address] = value;
    sheet.kinds[address] = typeof value === 'number' ? 'number' : typeof value === 'boolean' ? 'boolean' : String(value).startsWith('#') ? 'error' : 'text';
  }
}
/** Preserve rich-text hyperlinks and formatted dates/contacts; never write Google cells. */
export function applyGoogleMetadata(book,canonicalSheet,response) {
 const sheet=book.sheets[canonicalSheet];if(!sheet)throw new Error('Grid target tidak tersedia.');
 sheet.hyperlinks ||= {};sheet.formatted ||= {};let found=false;
 for(const tab of response.sheets||[]){
  if(tab.properties?.title?.trim()!==canonicalSheet.trim())continue;
  found=true;sheet.actualName=tab.properties.title;
  for(const grid of tab.data||[])for(const [ri,row]of (grid.rowData||[]).entries())for(const [ci,cell]of (row.values||[]).entries()){
   const a=columnName((grid.startColumn||0)+ci+1)+((grid.startRow||0)+ri+1);
   const links=[cell.hyperlink,cell.effectiveFormat?.textFormat?.link?.uri,...(cell.textFormatRuns||[]).map(t=>t.format?.link?.uri)].filter(Boolean);
   const formula=cell.userEnteredValue?.formulaValue;
   const linkFormula=formula&&/^=HYPERLINK\s*\(\s*"([^"]+)"/i.exec(formula);
   if(linkFormula)links.push(linkFormula[1]);
   const unique=[...new Set(links)];if(unique.length===1)sheet.hyperlinks[a]=unique[0];
   if(cell.formattedValue!==undefined)sheet.formatted[a]=cell.formattedValue;
  }
 }
 if(!found)throw new Error('Metadata hyperlink Data Mitra tidak lengkap.');
}
export async function extractGoogle(config) {
  const requests = sourceRequests(config);
  for (const id of ['wetty','makloon']) if (requests[id].length && !/^[A-Za-z0-9_-]{15,}$/.test(config.ids[id])) throw new Error(`Isi GOOGLE_SHEET_${id.toUpperCase()}_ID dengan ID file, bukan URL atau gid.`);
  // Validate credentials before catch so setup problems retain actionable, non-secret messages.
  let token;
  try { token = await getToken(config.credentialPath); }
  catch (e) { if (e.status || e.cause || ['TypeError','TimeoutError','AbortError'].includes(e.name)) throw new Error(sanitizeGoogleError(e)); throw e; }
  const result = {};
  try {
    for (const id of ['wetty','makloon']) {
      if (!requests[id].length) continue;
      const headers = { Authorization: `Bearer ${token}` };
      const base = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(config.ids[id])}`;
      const meta = await requestJson(`${base}?fields=properties(title,locale),sheets.properties(title)`, { headers });
      const book = { name:meta.properties?.title||id.toUpperCase(), sheets:{}, sheetNames:(meta.sheets||[]).map(s=>s.properties.title), extractedAt:new Date().toISOString(), requests:requests[id] };
      for (let i=0; i<requests[id].length; i+=20) {
        const batch=requests[id].slice(i,i+20), params=new URLSearchParams({valueRenderOption:'UNFORMATTED_VALUE',dateTimeRenderOption:'SERIAL_NUMBER',majorDimension:'ROWS'});
        for (const r of batch) {const exact=book.sheetNames.includes(r.sheet)?r.sheet:null;const candidates=book.sheetNames.filter(n=>n.trim()===r.sheet.trim());const actual=exact||(candidates.length===1?candidates[0]:null);if(!actual)throw new Error('Tab sumber tidak ditemukan atau ambigu.');params.append('ranges', `'${actual.replaceAll("'", "''")}'!${r.range}`);}
        const response=await requestJson(`${base}/values:batchGet?${params}`,{headers});
        if (response.valueRanges?.length !== batch.length) throw new Error('Respons Google tidak lengkap.');
        batch.forEach((request,j)=>applyGoogleRange(book,request,response.valueRanges[j].values||[]));
      }
      const profile=config.mapping.profiles;
      if(profile&&profile.book===id){
        const actual=book.sheetNames.find(n=>n===profile.sheet)||book.sheetNames.find(n=>n.trim()===profile.sheet.trim());
        const q=new URLSearchParams({ranges:`'${actual.replaceAll("'","''")}'!${profile.range}`,fields:'sheets(properties(title),data(startRow,startColumn,rowData(values(hyperlink,formattedValue,userEnteredValue(formulaValue),textFormatRuns(format(link(uri))),effectiveFormat(textFormat(link(uri)))))))'});
        const grid=await requestJson(`${base}?${q}`,{headers});applyGoogleMetadata(book,profile.sheet,grid);
      }
      book.hash=createHash('sha256').update(JSON.stringify(book.sheets)).digest('hex');
      result[id]=book;
    }
    return result;
  } catch(e) { if(e.status===401)cachedToken=null; throw new Error(sanitizeGoogleError(e)); }
}
