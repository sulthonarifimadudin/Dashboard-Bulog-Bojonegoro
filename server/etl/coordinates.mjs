/** Conservative coordinate extraction: never substitutes a camera centre for a pin. */
const HOSTS = new Set(['maps.app.goo.gl','goo.gl','google.com','www.google.com','maps.google.com','google.co.id','www.google.co.id','maps.google.co.id']);
const round = n => Math.round(n * 1e8) / 1e8;
const valid = (lat,lng) => Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat)<=90 && Math.abs(lng)<=180;
const pair = (lat,lng) => valid(Number(lat),Number(lng)) ? {latitude:round(Number(lat)),longitude:round(Number(lng))} : null;
function decode(text) {
  let value=String(text??'').replace(/&amp;/g,'&').replace(/&#39;/g,"'").replace(/&quot;/g,'"').replace(/\\u003[dD]/g,'=').replace(/\\u0026/g,'&');
  for (let i=0;i<2;i++) { try { const next=decodeURIComponent(value); if(next===value)break;value=next; } catch {break;} }
  return value;
}
function unique(items) {
  return [...new Map(items.filter(Boolean).map(c=>[`${c.latitude},${c.longitude}`,c])).values()];
}
export function parseDms(text) {
  if(typeof text!=='string')return null;
  const regex=/(\d{1,3}(?:\.\d+)?)\s*[°º]\s*(\d{1,2}(?:\.\d+)?)\s*['′]\s*(\d{1,2}(?:\.\d+)?)\s*["″]\s*([NSEW])/gi;
  const matches=[...text.matchAll(regex)];if(matches.length!==2)return null;
  const vals={};
  for(const m of matches) {
    const d=+m[1], min=+m[2], sec=+m[3],dir=m[4].toUpperCase();
    if(min>=60||sec>=60)return null;
    const key='NS'.includes(dir)?'latitude':'longitude';if(key in vals)return null;
    vals[key]=(d+min/60+sec/3600)*('SW'.includes(dir)?-1:1);
  }
  return pair(vals.latitude,vals.longitude);
}
function numericPair(text) {
  const m=String(text??'').trim().match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  return m?pair(m[1],m[2]):null;
}
export function allowedGoogleUrl(text) {
  try {const u=new URL(text); return u.protocol==='https:' && !u.username&&!u.password && (!u.port||u.port==='443') && HOSTS.has(u.hostname) && (u.hostname!=='goo.gl'||u.pathname.startsWith('/maps/'));}
  catch{return false;}
}
export function extractTarget(text) {
  const empty=reason=>({coordinates:null,method:null,reason});
  if(!allowedGoogleUrl(text))return empty('not_allowed_google_url');
  const u=new URL(text), full=decode(text);
  // Directions, panoramas, and centre-only URLs are not locations of this entity.
  if(u.pathname.includes('/dir/')||u.searchParams.has('origin')||u.searchParams.has('destination')||u.searchParams.get('map_action')==='pano')return empty('route_or_panorama_not_place');
  const pins=unique([...full.matchAll(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/g)].map(m=>pair(m[1],m[2])));
  if(pins.length>1)return empty('ambiguous_pin_coordinates');
  if(pins.length===1)return {coordinates:pins[0],method:'google_place_data',reason:null};
  // A coordinate query with query_place_id may be only the fallback, not the place.
  if(u.searchParams.has('query_place_id'))return empty('place_id_requires_resolving');
  for(const k of ['query','q']) {
    const raw=u.searchParams.get(k), p=numericPair(raw)||parseDms(decode(raw));
    if(p)return {coordinates:p,method:'google_coordinate_query',reason:null};
  }
  const segment=u.pathname.match(/\/maps\/(?:place|search)\/([^/]+)/)?.[1];
  const p=segment?(numericPair(decode(segment).replace(/\+/g,' '))||parseDms(decode(segment).replace(/\+/g,' '))):null;
  if(p)return {coordinates:p,method:'google_coordinate_path',reason:null};
  return empty('no_explicit_pin');
}
export function extractHtmlTarget(html) {
  // Do not scan arbitrary script coordinates: nearby results and viewport values are common.
  const candidates=[];
  for(const match of String(html).matchAll(/<(?:meta|link)\b[^>]*>/gi)) {
    const attributes={};
    for(const a of match[0].matchAll(/([\w:-]+)\s*=\s*(["'])(.*?)\2/gs))attributes[a[1].toLowerCase()]=decode(a[3]);
    const isCanonical=(attributes.rel??'').toLowerCase().split(/\s+/).includes('canonical');
    const isUrl=(attributes.property??'').toLowerCase()==='og:url'||(attributes.itemprop??'').toLowerCase()==='url';
    if(!isCanonical&&!isUrl)continue;
    const source=attributes.href||attributes.content;if(!source)continue;
    const result=extractTarget(source);
    if(result.coordinates)candidates.push({...result,source_url:source});
  }
  const points=unique(candidates.map(c=>c.coordinates));
  if(points.length===1)return {...candidates[0],method:`html_${candidates[0].method}`};
  return {coordinates:null,method:null,reason:points.length>1?'ambiguous_html_pin':'needs_browser_or_full_url'};
}
async function limitedText(response,maxBytes) {
  if(!response.body)return '';
  const reader=response.body.getReader(), decoder=new TextDecoder();let size=0,text='';
  try {
    while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>maxBytes)throw new Error('response_body_too_large');text+=decoder.decode(value,{stream:true});}
    return text+decoder.decode();
  } finally {await reader.cancel().catch(()=>{});}
}
export async function resolveGoogleLink(start,{fetchImpl=globalThis.fetch,timeoutMs=15000,maxRedirects=8}={}) {
  let current=start;const chain=[],seen=new Set();
  const fail=reason=>({coordinates:null,method:null,reason,resolved_url:current,chain});
  for(let hop=0;hop<=maxRedirects;hop++) {
    let host;try{host=new URL(current).hostname;}catch{return fail('invalid_url');}
    if(['consent.google.com','accounts.google.com'].includes(host))return fail('consent_or_login');
    if(!allowedGoogleUrl(current))return fail('blocked_host');
    const direct=extractTarget(current);
    if(direct.coordinates)return {...direct,resolved_url:current,chain};
    if(seen.has(current))return fail('redirect_loop');seen.add(current);
    try {
      const response=await fetchImpl(current,{redirect:'manual',signal:AbortSignal.timeout(timeoutMs),headers:{'User-Agent':'Mozilla/5.0 (compatible; GKP-Location-Resolver/1.0)','Accept-Language':'id,en;q=0.8','Accept':'text/html,application/xhtml+xml'}});
      const location=response.headers.get('location');chain.push({url:current,status:response.status,location:location??null});
      if([301,302,303,307,308].includes(response.status)&&location) {
        await response.body?.cancel();current=new URL(location,current).href;continue;
      }
      if(!response.ok){await response.body?.cancel();return fail(`http_${response.status}`);}
      const html=await limitedText(response,8*1024*1024);
      if(/Before you continue to Google|Sebelum melanjutkan ke Google/.test(html))return fail('consent_or_login');
      const result=extractHtmlTarget(html);
      return {...result,resolved_url:result.source_url||current,chain};
    } catch(error) {return fail(`network_error: ${error?.cause?.code||error?.message||'unknown'}`);}
  }
  return fail('redirect_limit');
}
export function createLocation(source) {
  const c=parseDms(source.location_label);
  return {...source,latitude:c?.latitude??null,longitude:c?.longitude??null,
    coordinate_source:c?'spreadsheet_dms':null,status:c?'source_coordinates':source.google_maps_url?'pending_hyperlink':'missing_location',
    map_ready:!!c,field_verified:false,resolved_url:null,
    note:c?'Konversi koordinat tertulis di sel sumber; bukan hasil baru dari hyperlink dan belum diverifikasi lapangan.':source.google_maps_url?'Koordinat tujuan hyperlink belum diperoleh.':'Alamat GPS dan hyperlink kosong di sumber.'};
}
export function toGeoJSON(locations) {
  return {type:'FeatureCollection',features:locations.filter(r=>r.map_ready&&valid(r.latitude,r.longitude)).map(r=>({type:'Feature',geometry:{type:'Point',coordinates:[r.longitude,r.latitude]},properties:{name:r.name,group:r.group,source_row:r.source_row,source_cell:r.source_cell,google_maps_url:r.google_maps_url,status:r.status,coordinate_source:r.coordinate_source,field_verified:r.field_verified}}))};
}
export function toCsv(locations) {
  const fields=['group','source_row','name','latitude','longitude','status','map_ready','coordinate_source','source_cell','location_label','google_maps_url','resolved_url','note'];
  const escape=value=>{let s=value==null?'':String(value);if(typeof value==='string'&&/^[=+@\-\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
  return '\ufeff'+[fields.join(','),...locations.map(r=>fields.map(f=>escape(r[f])).join(','))].join('\r\n')+'\r\n';
}
