import { createHash } from 'node:crypto';
import { enrich } from './enrichment.mjs';
import { parseQuantity, sumExact, subtractExact, normalizeName, columnIndex, columnName } from './values.mjs';

export const METRICS = {
  gkp_procured:{label:'GKP pengadaan',subtitle:'Sumber: PO GKP',group:'gkp'},
  gkp_milled:{label:'GKP sudah diolah',subtitle:'Basis ERP, bukan otomatis GKG',group:'gkp'},
  hgl_in:{label:'HGL masuk gudang',subtitle:'Realisasi fisik',group:'hgl'},
  byproduct_in:{label:'Hasil samping masuk',subtitle:'Bekatul + menir',group:'byproduct'},
  bran_in:{label:'Bekatul masuk',subtitle:'Blok IN',group:'byproduct'},
  rice_in:{label:'Menir masuk',subtitle:'Blok IN',group:'byproduct'},
  hgl_due:{label:'HGL wajib disetor',subtitle:'Nilai resmi dari sumber',group:'hgl'},
  hgl_short:{label:'Kekurangan setoran HGL',subtitle:'Bukan selisih fisik–ERP',group:'hgl'},
  byproduct_due:{label:'Hasil samping wajib disetor',subtitle:'Nilai resmi dari sumber',group:'byproduct'},
  byproduct_short:{label:'Kekurangan hasil samping',subtitle:'Bukan sisa stok/pembayaran',group:'byproduct'},
  bran_due:{label:'Bekatul wajib disetor',group:'byproduct'},
  rice_due:{label:'Menir wajib disetor',group:'byproduct'},
  bran_short:{label:'Kekurangan bekatul',group:'byproduct'},
  rice_short:{label:'Kekurangan menir',group:'byproduct'},
  milling_rate:{label:'Realisasi GKP olah',subtitle:'% olah dibanding pengadaan',group:'gkp'},
  rendemen_hgl:{label:'Rendemen HGL',subtitle:'HGL masuk vs GKP olah',group:'hgl'},
  rendemen_total:{label:'Total rendemen produk',subtitle:'HGL + hasil samping vs GKP olah',group:'product'},
};
const coreKeys=['gkp_procured','gkp_milled','hgl_in','byproduct_in'];
function reference(book,sheet,cell){return{book,sheet,cell};}
function missing(note='Sumber resmi belum terkonfirmasi.'){return{value:null,state:'unmapped',note,sources:[]};}
function quantity(sources,book,sheet,cell){
  const source=sources[book]?.sheets[sheet];
  if(!source)throw new Error(`Tab ${book}/${sheet} tidak terbaca.`);
  const kind=source.kinds[cell];
  let result=kind==='error'||kind==='missing_formula'?{value:null,state:'error'}:parseQuantity(source.cells[cell],kind==='number'?'machine':'locale');
  return{...result,sources:[reference(book,sheet,cell)],...(kind==='missing_formula'?{note:'Formula tidak memiliki hasil tersimpan. Ekspor ulang dari spreadsheet setelah dihitung.'}:{})};
}
function checkHeaders(sources,map){
  const cells=sources[map.book]?.sheets[map.sheet]?.cells;
  if(!cells)throw new Error(`Tab sumber tidak ditemukan: ${map.sheet}`);
  for(const [address,expected]of Object.entries(map.headers||{}))if(normalizeName(cells[address])!==normalizeName(expected))throw new Error(`Header ${map.sheet}!${address} berubah. Diharapkan “${expected}”. Periksa config/source-map.json; data lama dipertahankan.`);
}
function sourceDate(label){
  const months=['JANUARI','FEBRUARI','MARET','APRIL','MEI','JUNI','JULI','AGUSTUS','SEPTEMBER','OKTOBER','NOVEMBER','DESEMBER'];
  const m=/(\d{1,2})\s+([A-Za-z]+)\s+(20\d{2})(?:.*?(\d{1,2})[.:](\d{2}))?/.exec(String(label));
  const month=m?months.indexOf(m[2].toUpperCase()):-1;
  return m&&month>=0?`${m[3]}-${String(month+1).padStart(2,'0')}-${m[1].padStart(2,'0')}T${(m[4]||'00').padStart(2,'0')}:${m[5]||'00'}:00+07:00`:null;
}
function warehouseName(raw){
  const name=normalizeName(raw).replace(/^JP\s+/,'');
  const map={'KARNGKEMBANG':'Karang Kembang','KARANG KEMBANG':'Karang Kembang'};
  return map[name]||name.toLowerCase().replace(/\b\w/g,c=>c.toUpperCase()).replace(/Iii$/,'III');
}
export function aggregate(partners){
  const totals={};
  for(const key of Object.keys(METRICS)){
    const valid=partners.map(p=>p.metrics[key]).filter(m=>m?.state==='valid'), values=valid.map(m=>m.value);
    totals[key]={value:values.length?sumExact(values):null,validCount:values.length,expectedCount:partners.length,complete:values.length===partners.length,state:values.length===partners.length?'valid':values.length?'partial':'unmapped'};
  }
  return totals;
}
export function transform(sources,config){
  const {primary,byproducts,hglComparator,detail}=config.mapping;
  const issues=[],checks=[];
  const addIssue=(code,severity,message,partnerId=null,refs=[],extra={})=>issues.push({id:'I'+String(issues.length+1).padStart(4,'0'),code,severity,message,partnerId,sources:refs,...extra});
  const partners=config.partners.map(p=>({...p,city:null,metrics:Object.fromEntries(Object.keys(METRICS).map(k=>[k,missing()])),warehouses:[],comparisons:[]}));
  const byId=new Map(partners.map(p=>[p.id,p])),identity=new Map();
  for(const p of partners)for(const alias of [p.name,...(p.aliases||[])]){const key=normalizeName(alias);if(identity.has(key)&&identity.get(key)!==p.id)throw new Error(`Alias mitra ambigu: ${alias}`);identity.set(key,p.id);}
  const resolve=name=>byId.get(identity.get(normalizeName(name)));
  for(const m of [primary,byproducts,hglComparator])checkHeaders(sources,m);
  function mapRows(map,startRow,endRow,nameCol,strict=true){
    const cells=sources[map.book].sheets[map.sheet].cells,result=[],seen=new Set();
    for(let row=startRow;row<=endRow;row++){
      const name=cells[nameCol+row];
      if(name===undefined||name==='')throw new Error(`Nama mitra kosong di ${map.sheet}!${nameCol+row}. Periksa perubahan struktur.`);
      const p=resolve(name);
      if(!p){if(strict)throw new Error(`Mitra belum terpetakan di ${map.sheet}!${nameCol+row}: ${name}`);result.push({row,partner:null,name});continue;}
      if(seen.has(p.id))throw new Error(`Mitra duplikat di ${map.sheet}: ${name}`);
      seen.add(p.id);result.push({row,partner:p,name});
    }
    if(strict&&seen.size!==config.mapping.expectedPartnerCount)throw new Error(`Cakupan mitra ${map.sheet} tidak lengkap (${seen.size}/41).`);
    return result;
  }
  function setMetric(p,key,map,cell){
    const m=quantity(sources,map.book,map.sheet,cell);p.metrics[key]=m;
    if(m.state!=='valid')addIssue('INVALID_QUANTITY','error',`${METRICS[key].label}: ${m.state==='missing'?'sel kosong':'nilai error/tidak numerik'}. Tidak diganti nol.`,p.id,m.sources);
  }
  function addWarehouses(p,map,row,columns,metric,headerRow){
    const cells=sources[map.book].sheets[map.sheet].cells;
    for(let c=columnIndex(columns.startCol);c<=columnIndex(columns.endCol);c++){
      const col=columnName(c),rawName=cells[col+headerRow];
      if(!rawName)throw new Error(`Header gudang kosong di ${map.sheet}!${col+headerRow}.`);
      const name=warehouseName(rawName);
      let w=p.warehouses.find(w=>w.name===name);if(!w){w={name,metrics:{}};p.warehouses.push(w);}
      if(w.metrics[metric])throw new Error(`Gudang duplikat: ${name} untuk ${metric}.`);
      w.metrics[metric]={...quantity(sources,map.book,map.sheet,col+row),rawName};
    }
    const detailValues=p.warehouses.map(w=>w.metrics[metric]).filter(Boolean),valid=detailValues.filter(m=>m.state==='valid');
    const sum=sumExact(valid.map(m=>m.value)),total=p.metrics[metric];
    if(total.state==='valid'&&subtractExact(sum,total.value)!=='0')addIssue('WAREHOUSE_SUM_DIFFERENCE','warning',`Jumlah sel gudang terisi berbeda dari total ${METRICS[metric].label}.`,p.id,total.sources,{expected:total.value,actual:sum,delta:subtractExact(sum,total.value)});
    if(detailValues.some(m=>m.state==='error'))addIssue('WAREHOUSE_CELL_ERROR','error',`Ada sel gudang error pada ${METRICS[metric].label}.`,p.id,detailValues.filter(m=>m.state==='error').flatMap(m=>m.sources));
  }
  for(const {row,partner:p}of mapRows(primary,primary.startRow,primary.endRow,primary.nameCol)){
    for(const [key,col]of Object.entries(primary.metrics))setMetric(p,key,primary,col+row);
    addWarehouses(p,primary,row,primary.warehouse,'hgl_in',primary.warehouse.headerRow);
  }
  for(const block of byproducts.blocks){
    for(const{row,partner:p}of mapRows(byproducts,block.startRow,block.endRow,block.nameCol)){
      setMetric(p,block.metric,byproducts,block.valueCol+row);
      addWarehouses(p,byproducts,row,block,block.metric,block.headerRow);
    }
  }
  for(const p of partners){
    const bran=p.metrics.bran_in,rice=p.metrics.rice_in;
    p.metrics.byproduct_in=bran.state==='valid'&&rice.state==='valid'?{value:sumExact([bran.value,rice.value]),state:'valid',sources:[...bran.sources,...rice.sources],note:'Agregat IN bekatul + menir; bukan seluruh hasil samping.'}:{value:null,state:'missing',sources:[...bran.sources,...rice.sources],note:'Bekatul/menir belum lengkap; total gabungan tidak ditampilkan.'};
  }
  for(const[key,m]of Object.entries(config.optional)){
    if(!m.enabled)continue;
    checkHeaders(sources,{...m,headers:{[m.headerCell]:m.expectedHeader}});
    for(const{row,partner:p}of mapRows(m,m.startRow,m.endRow,m.nameCol))setMetric(p,key,m,m.valueCol+row);
  }
  for(const p of partners){
    const proc=Number(p.metrics.gkp_procured?.value||0);
    const milled=Number(p.metrics.gkp_milled?.value||0);
    const hgl=Number(p.metrics.hgl_in?.value||0);
    const byproduct=Number(p.metrics.byproduct_in?.value||0);
    const bran=Number(p.metrics.bran_in?.value||0);
    const rice=Number(p.metrics.rice_in?.value||0);
    p.analytics={
      millingRate:proc>0?Number((milled/proc*100).toFixed(2)):0,
      unmilledGkp:Math.max(0,proc-milled),
      rendemenHgl:milled>0?Number((hgl/milled*100).toFixed(2)):0,
      rendemenByproduct:milled>0?Number((byproduct/milled*100).toFixed(2)):0,
      rendemenBran:milled>0?Number((bran/milled*100).toFixed(2)):0,
      rendemenRice:milled>0?Number((rice/milled*100).toFixed(2)):0,
      rendemenTotal:milled>0?Number(((hgl+byproduct)/milled*100).toFixed(2)):0,
    };
    p.metrics.milling_rate={value:String(p.analytics.millingRate),state:'valid',sources:[],unit:'%'};
    p.metrics.rendemen_hgl={value:String(p.analytics.rendemenHgl),state:'valid',sources:[],unit:'%'};
    p.metrics.rendemen_total={value:String(p.analytics.rendemenTotal),state:'valid',sources:[],unit:'%'};
  }
  const totals=aggregate(partners);
  const totalProc=Number(totals.gkp_procured?.value||0);
  const totalMilled=Number(totals.gkp_milled?.value||0);
  const totalHgl=Number(totals.hgl_in?.value||0);
  const totalByproduct=Number(totals.byproduct_in?.value||0);
  const totalBran=Number(totals.bran_in?.value||0);
  const totalRice=Number(totals.rice_in?.value||0);
  const analytics={
    millingRate:totalProc>0?Number((totalMilled/totalProc*100).toFixed(2)):0,
    unmilledGkp:Math.max(0,totalProc-totalMilled),
    rendemenHgl:totalMilled>0?Number((totalHgl/totalMilled*100).toFixed(2)):0,
    rendemenByproduct:totalMilled>0?Number((totalByproduct/totalMilled*100).toFixed(2)):0,
    rendemenBran:totalMilled>0?Number((totalBran/totalMilled*100).toFixed(2)):0,
    rendemenRice:totalMilled>0?Number((totalRice/totalMilled*100).toFixed(2)):0,
    rendemenTotal:totalMilled>0?Number(((totalHgl+totalByproduct)/totalMilled*100).toFixed(2)):0,
  };
  totals.milling_rate={value:String(analytics.millingRate),validCount:partners.length,expectedCount:partners.length,complete:true,state:'valid',unit:'%'};
  totals.rendemen_hgl={value:String(analytics.rendemenHgl),validCount:partners.length,expectedCount:partners.length,complete:true,state:'valid',unit:'%'};
  totals.rendemen_total={value:String(analytics.rendemenTotal),validCount:partners.length,expectedCount:partners.length,complete:true,state:'valid',unit:'%'};
  function compareTotal(key,map,address){
    const expected=quantity(sources,map.book,map.sheet,address),actual=totals[key];
    const match=expected.state==='valid'&&actual.complete&&subtractExact(actual.value,expected.value)==='0';
    checks.push({metric:key,source:reference(map.book,map.sheet,address),expected:expected.value,actual:actual.value,match});
    if(!match)addIssue('SOURCE_TOTAL_DIFFERENCE','warning',`Total ${METRICS[key].label} belum cocok dengan sel total sumber atau cakupannya belum lengkap.`,null,expected.sources,{expected:expected.value,actual:actual.value});
  }
  for(const[key,col]of Object.entries(primary.metrics))compareTotal(key,primary,col+primary.totalRow);
  for(const b of byproducts.blocks)compareTotal(b.metric,byproducts,b.valueCol+b.totalRow);
  for(const{row,partner:p,name}of mapRows(hglComparator,hglComparator.startRow,hglComparator.endRow,hglComparator.nameCol,false)){
    if(!p){addIssue('COMPARATOR_ALIAS_REVIEW','info',`Nama pembanding “${name}” belum memiliki alias yang disahkan. Angka utama tidak ditimpa.`,null,[reference(hglComparator.book,hglComparator.sheet,hglComparator.nameCol+row)]);continue;}
    const m=quantity(sources,hglComparator.book,hglComparator.sheet,hglComparator.valueCol+row),main=p.metrics.hgl_in;
    const delta=m.state==='valid'&&main.state==='valid'?subtractExact(main.value,m.value):null;
    p.comparisons.push({label:'HGL fisik · Rekap Pemasukan per Mitra',value:m.value,primary:main.value,delta,basis:'same',sources:m.sources});
    if(delta!==null&&delta!=='0')addIssue('HGL_COMPARISON_DIFFERENCE','warning','HGL fisik berbeda dengan Rekap Pemasukan per Mitra.',p.id,[...main.sources,...m.sources],{expected:m.value,actual:main.value,delta});
  }
  if(config.detailChecks){
    for(const p of partners){
      const sheet=sources[detail.book]?.sheets[p.detailSheet];
      if(!sheet)throw new Error(`Tab detail ${p.detailSheet} tidak tersedia.`);
      if(normalizeName(sheet.cells.A2)!=='MITRA MAKLOON :')throw new Error(`Header identitas pada ${p.detailSheet}!A2 berubah.`);
      const name=sheet.cells[detail.nameCell];
      if(!p.detailIdentityConfirmed||resolve(name)?.id!==p.id){addIssue('DETAIL_IDENTITY_REVIEW','warning',`Nama detail “${name}” berbeda dari “${p.name}”. Angka detail tidak digabung ke KPI.`,p.id,[reference(detail.book,p.detailSheet,detail.nameCell)]);continue;}
      const city=sheet.cells[detail.cityCell];p.city=typeof city==='string'&&!city.startsWith('#')?city:null;
      for(const[key,cell]of Object.entries(detail.metrics)){
        const m=quantity(sources,detail.book,p.detailSheet,cell),same=['gkp_procured','gkp_milled'].includes(key);
        const mainKey=same?key:key==='hgl_erp'?'hgl_in':key==='rice_produced'?'rice_in':'bran_in',main=p.metrics[mainKey];
        const delta=m.state==='valid'&&main.state==='valid'?subtractExact(main.value,m.value):null;
        p.comparisons.push({label:`${p.detailSheet} · ${key==='hgl_erp'?'HGL ERP':key==='rice_produced'?'Menir produksi':key==='bran_produced'?'Bekatul produksi':METRICS[key].label}`,value:m.value,primary:main.value,delta,basis:same?'same':'different',sources:m.sources});
        if(same&&delta!==null&&delta!=='0')addIssue('DETAIL_TOTAL_DIFFERENCE','warning',`${METRICS[key].label} berbeda dengan total tab ${p.detailSheet}. Periksa periode/definisi sumber.`,p.id,[...main.sources,...m.sources],{expected:m.value,actual:main.value,delta});
        if(m.state==='error')addIssue('DETAIL_VALUE_ERROR','warning',`Nilai pembanding ${p.detailSheet}!${cell} error.`,p.id,m.sources);
      }
    }
  }else addIssue('DETAIL_CHECKS_DISABLED','warning','Validasi 41 tab detail dinonaktifkan. Data utama terbaca, tetapi pemeriksaan detail belum dilakukan.');
  const unresolved=coreKeys.filter(k=>totals[k].state==='unmapped');
  for(const key of unresolved)addIssue('UNMAPPED_REQUIREMENT','blocker',`${METRICS[key].label}: sumber resmi belum dipetakan. Kebutuhan PDF ini belum lengkap.`,null,[],{metric:key});
  addIssue('BUSINESS_DEFINITIONS_PENDING','info','Pengadaan memakai PO GKP; pengolahan memakai GKP ERP sudah olah (bukan GKG). Satuan dan cakupan hasil samping bekatul + menir masih perlu pengesahan.');
  const sourceDates=[{book:primary.book,sheet:primary.sheet,label:String(sources[primary.book].sheets[primary.sheet].cells[primary.dateCell]||''),date:sourceDate(sources[primary.book].sheets[primary.sheet].cells[primary.dateCell])},{book:byproducts.book,sheet:byproducts.sheet,label:String(sources[byproducts.book].sheets[byproducts.sheet].cells[byproducts.dateCell]||''),date:sourceDate(sources[byproducts.book].sheets[byproducts.sheet].cells[byproducts.dateCell])}];
  if(new Set(sourceDates.map(d=>d.date)).size>1)addIssue('SOURCE_DATES_DIFFER','info','Tanggal pembaruan GKP/HGL dan hasil samping berbeda. Waktu sinkronisasi bukan tanggal pembaruan bisnis.');
  const enrichment=enrich(sources,config,partners,addIssue);
  for(const p of partners){
    const addr=String(p.profile?.address||'');
    const kecM=/(?:Kecamatan|Kec\.?)\s+([^,]+)/i.exec(addr);
    p.kecamatan=kecM?kecM[1].trim():null;
    if(/Bojonegoro/i.test(addr)){p.region='Bojonegoro';p.kabupaten='Bojonegoro';}
    else if(/Lamongan/i.test(addr)){p.region='Lamongan';p.kabupaten='Lamongan';}
    else if(/Tuban/i.test(addr)){p.region='Tuban';p.kabupaten='Tuban';}
    else if(/Ngawi/i.test(addr)){p.region='Luar Wilayah';p.kabupaten='Ngawi';}
    else if(/Gresik/i.test(addr)){p.region='Luar Wilayah';p.kabupaten='Gresik';}
    else if(/Probolinggo/i.test(addr)){p.region='Luar Wilayah';p.kabupaten='Probolinggo';}
    else if(/^(Bojonegoro|Lamongan|Tuban)$/i.test(String(p.city||''))){p.region=p.city;p.kabupaten=p.city;}
    else{p.region='Luar Wilayah';p.kabupaten=p.city||'Lainnya';}
    if(p.profile){p.profile.region=p.region;p.profile.kabupaten=p.kabupaten;p.profile.kecamatan=p.kecamatan;}
    const hgl=p.analytics?.rendemenHgl||0;
    p.analytics.efficiencyLevel=hgl>=52?'optimal':hgl>=51?'standar':'rendah';
    p.analytics.efficiencyLabel=hgl>=52?'Optimal (≥52%)':hgl>=51?'Standar (51–52%)':'Perlu Tinjau (<51%)';
    p.issueCount=issues.filter(i=>i.partnerId===p.id&&['warning','error'].includes(i.severity)).length;
    p.dataStatus=p.issueCount?'review':'available';
  }
  const dataset={schemaVersion:2,...enrichment,mode:config.mode,expectedPartners:config.mapping.expectedPartnerCount,metrics:METRICS,partners,totals,analytics,issues,checks,sourceDates,unresolved,
    sources:Object.entries(sources).map(([id,b])=>({id,name:b.name,hash:b.hash,sheetCount:b.sheetNames.length,ranges:b.requests,extractedAt:b.extractedAt})),
    coverage:{partnerCount:partners.length,coreMetricsWithData:coreKeys.filter(k=>totals[k].validCount>0).length,coreMetricsTotal:coreKeys.length,dataCoverageComplete:coreKeys.every(k=>totals[k].complete),requirementsComplete:coreKeys.every(k=>totals[k].complete)&&config.mapping.definitionsApproved===true,detailTabsRead:config.detailChecks?config.partners.length:0},
  };
  const fingerprint={...dataset,sources:dataset.sources.map(({extractedAt,...s})=>s)};
  dataset.contentHash=createHash('sha256').update(JSON.stringify(fingerprint)).digest('hex');
  return dataset;
}
