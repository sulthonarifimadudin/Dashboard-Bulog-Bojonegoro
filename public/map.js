/** Native Web Mercator slippy map. No CDN or build dependency.
 * Tiles are requested on demand only, honoring the browser's HTTP cache.
 */
import {h,icon,number} from './lib.js';
const views=new Map(),instances=[];
const MAX_LAT=85.05112878;
export function project(lat,lng,zoom=0){const n=256*2**zoom,l=Math.min(MAX_LAT,Math.max(-MAX_LAT,lat))*Math.PI/180;return{x:(lng+180)/360*n,y:(1-Math.log(Math.tan(l)+1/Math.cos(l))/Math.PI)/2*n};}
export function unproject(x,y,zoom=0){const n=256*2**zoom;return{latitude:Math.atan(Math.sinh(Math.PI*(1-2*y/n)))*180/Math.PI,longitude:x/n*360-180};}
export function groupPoints(points){const groups=new Map();for(const p of points){const key=`${p.location.latitude.toFixed(7)},${p.location.longitude.toFixed(7)}`;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(p);}return [...groups.values()];}
export function entityHref(p){return p.group==='mitra_monitoring'?`#/mitra/${p.partnerId}`:p.warehouseId?`#/gudang/${p.warehouseId}`:`#/lokasi/${p.id}`;}
const kindLabel=p=>p.group==='gudang'?'Gudang BULOG':p.group==='mitra_monitoring'?'Mitra utama':'Mitra tambahan';
function regionClass(p){
 const addr=String(p.address||''), reg=p.region||(/Bojonegoro/i.test(addr)?'Bojonegoro':/Lamongan/i.test(addr)?'Lamongan':/Tuban/i.test(addr)?'Tuban':'Luar Wilayah');
 return reg==='Bojonegoro'?'reg-bojonegoro':reg==='Lamongan'?'reg-lamongan':reg==='Tuban'?'reg-tuban':'reg-luar';
}
export function mapHost(points,key,compact=false,mode='default'){return `<div class="geo-map ${compact?'compact':''} ${mode==='regional'?'regional-map':''}" data-gkp-map="${h(key)}" data-map-mode="${h(mode)}" data-map-ids="${h(points.map(p=>p.id).join(','))}" tabindex="0" role="region" aria-label="Peta lokasi. Gunakan tombol plus/minus untuk zoom; pan dengan drag atau tombol panah."><div class="map-loading">Menyiapkan peta lokasi…</div></div>`;}
export function disposeMaps(){for(const m of instances)m.destroy();instances.length=0;}
export function mountMaps(data,options={}){
 const partnersById=new Map((data.partners||[]).map(p=>[p.id,p]));
 const warehousesById=new Map((data.warehouses||[]).map(w=>[w.id,w]));
 for(const host of document.querySelectorAll('[data-gkp-map]')){
  const ids=new Set(host.dataset.mapIds.split(',').filter(Boolean));
  const points=(data.locations||[]).filter(p=>ids.has(p.id)&&p.location?.ready);
  instances.push(new LocalMap(host,points,{...options,mode:host.dataset.mapMode||'default',partnersById,warehousesById}));
 }
}
export function focusLocation(id,mapKey=null){
 for(const map of instances){
  if(mapKey&&map.key!==mapKey)continue;
  if(map.points.some(p=>p.id===id)){map.focus(id);return true;}
 }
 for(const map of instances)if(map.points.some(p=>p.id===id)){map.focus(id);return true;}
 return false;
}
class LocalMap {
 constructor(host,points,options){
  this.host=host;this.points=points;this.groups=groupPoints(points);this.key=host.dataset.gkpMap;this.options=options;this.mode=options.mode||'default';this.tiles=new Map();this.tileSuccess=false;this.tileErrors=0;this.zoom=9;this.center={latitude:-7.2,longitude:112.1};this.selected=null;this.destroyed=false;this.drag=null;this.pointers=new Map();this.raf=null;
  host.innerHTML=`<div class="map-tiles"></div><div class="map-markers"></div><div class="map-popup" hidden></div><div class="map-controls"><button type="button" data-map-control="in" aria-label="Perbesar peta">+</button><button type="button" data-map-control="out" aria-label="Perkecil peta">−</button><button type="button" data-map-control="fit" aria-label="Tampilkan semua titik" title="Tampilkan semua titik">${icon('expand')}</button></div><div class="map-count">${points.length} entitas · ${this.groups.length} titik</div><div class="map-offline" role="status">${options.tilesEnabled===false?'Peta dasar dinonaktifkan. Titik koordinat tetap ditampilkan.':'Memuat peta dasar; titik memakai koordinat sumber.'}</div><div class="map-attribution"><span>GKP Map</span> · © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a></div>`;
  this.tilePane=host.querySelector('.map-tiles');this.markerPane=host.querySelector('.map-markers');this.popup=host.querySelector('.map-popup');this.status=host.querySelector('.map-offline');
  this.markers=this.groups.map((group,i)=>{
   const b=document.createElement('button');b.type='button';
   const baseType=group.length>1?'mixed':group[0].group==='gudang'?'warehouse':group[0].group==='mitra_tambahan'?'extra':'partner';
   const extraCls=this.mode==='regional'&&baseType==='partner'?' '+regionClass(group[0]):(this.mode==='regional'&&baseType==='warehouse'?' warehouse-regional':'');
   b.className=`map-pin ${baseType}${extraCls}`;
   b.innerHTML=group.length>1?`<span>${group.length}</span>`:icon(baseType==='warehouse'?'warehouse':baseType==='extra'?'users':'wheat');
   b.setAttribute('aria-label',group.map(p=>p.name).join(' / '));b.title=group.map(p=>p.name).join(' / ');
   b.addEventListener('click',e=>{e.stopPropagation();this.openGroup(i);});this.markerPane.append(b);return b;
  });
  const saved=views.get(this.key);if(saved){this.center=saved.center;this.zoom=saved.zoom;}else this.fit();
  this.click=e=>{const control=e.target.closest('[data-map-control]');if(control){const a=control.dataset.mapControl;if(a==='in')this.setZoom(this.zoom+1);else if(a==='out')this.setZoom(this.zoom-1);else this.fit();return;}if(e.target.closest('[data-map-close]')){this.selected=null;this.popup.hidden=true;}};
  this.down=e=>{if(e.target.closest('button,a,.map-popup'))return;host.focus({preventScroll:true});this.pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});host.setPointerCapture(e.pointerId);if(this.pointers.size===2){this.pinch={distance:this.distance(),zoom:this.zoom};this.drag=null;}else this.drag={x:e.clientX,y:e.clientY,center:project(this.center.latitude,this.center.longitude,this.zoom),moved:false};};
  this.move=e=>{if(!this.pointers.has(e.pointerId))return;this.pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(this.pointers.size===2&&this.pinch){const z=this.pinch.zoom+Math.round(Math.log2(this.distance()/this.pinch.distance));if(Number.isFinite(z)&&z!==this.zoom)this.setZoom(z);return;}if(!this.drag)return;const dx=e.clientX-this.drag.x,dy=e.clientY-this.drag.y;this.drag.moved=Math.abs(dx)+Math.abs(dy)>3;this.center=unproject(this.drag.center.x-dx,this.drag.center.y-dy,this.zoom);this.clamp();this.queue();};
  this.up=e=>{this.pointers.delete(e.pointerId);if(host.hasPointerCapture(e.pointerId))host.releasePointerCapture(e.pointerId);this.drag=null;this.pinch=null;};
  this.wheel=e=>{if(!e.ctrlKey)return;e.preventDefault();this.setZoom(this.zoom+(e.deltaY<0?1:-1));};
  this.keyDown=e=>{if(e.target!==host)return;const moves={ArrowLeft:[-80,0],ArrowRight:[80,0],ArrowUp:[0,-80],ArrowDown:[0,80]};if(moves[e.key]){e.preventDefault();const c=project(this.center.latitude,this.center.longitude,this.zoom),[x,y]=moves[e.key];this.center=unproject(c.x+x,c.y+y,this.zoom);this.queue();}else if(['+','=','-'].includes(e.key)){e.preventDefault();this.setZoom(this.zoom+(e.key==='-'?-1:1));}else if(e.key==='Escape'){this.selected=null;this.popup.hidden=true;}};
  host.addEventListener('click',this.click);host.addEventListener('pointerdown',this.down);host.addEventListener('pointermove',this.move);host.addEventListener('pointerup',this.up);host.addEventListener('pointercancel',this.up);host.addEventListener('wheel',this.wheel,{passive:false});host.addEventListener('keydown',this.keyDown);
  this.resize=new ResizeObserver(()=>this.queue());this.resize.observe(host);this.render();
  this.timeout=setTimeout(()=>{if(this.options.tilesEnabled!==false&&!this.tileSuccess&&!this.destroyed){this.status.hidden=false;this.status.textContent='Peta dasar belum termuat. Periksa internet. Titik tetap berasal dari koordinat sumber.';}},10000);
 }
 distance(){const p=[...this.pointers.values()];return p.length<2?1:Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y);}
 clamp(){this.center.latitude=Math.max(-MAX_LAT,Math.min(MAX_LAT,this.center.latitude));this.center.longitude=Math.max(-180,Math.min(180,this.center.longitude));}
 fit(){if(!this.points.length){this.render();return;}const xy=this.points.map(p=>project(p.location.latitude,p.location.longitude)),xs=xy.map(p=>p.x),ys=xy.map(p=>p.y);const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);this.center=unproject((minX+maxX)/2,(minY+maxY)/2);const width=Math.max(100,this.host.clientWidth-100),height=Math.max(100,this.host.clientHeight-100),scale=Math.min(width/Math.max(.00001,maxX-minX),height/Math.max(.00001,maxY-minY));this.zoom=Math.max(5,Math.min(this.points.length===1?15:13,Math.floor(Math.log2(scale))));this.selected=null;if(this.popup)this.popup.hidden=true;this.queue();}
 setZoom(z){const n=Math.max(5,Math.min(19,z));if(n!==this.zoom){this.zoom=n;this.queue();}}
 queue(){if(this.destroyed||this.raf)return;this.raf=requestAnimationFrame(()=>{this.raf=null;this.render();});}
 focus(id){const i=this.groups.findIndex(g=>g.some(p=>p.id===id));if(i<0)return;this.center={latitude:this.groups[i][0].location.latitude,longitude:this.groups[i][0].location.longitude};this.zoom=Math.max(this.zoom,14);this.openGroup(i);this.render();this.host.scrollIntoView({behavior:'smooth',block:'center'});}
 openGroup(i){
  this.selected=i;const group=this.groups[i],unit=this.options.unit||'ton';
  const partnerMeta=p=>{
   const partner=p.group==='mitra_monitoring'?this.options.partnersById?.get(p.partnerId||p.id):null;
   if(!partner)return '';
   const dry=partner.profile?.drying?.raw||'—',mill=partner.profile?.milling?.raw||'—';
   return `<div class="popup-metrics"><span>GKP: <b>${number(partner.metrics.gkp_procured?.value,unit,1)} ${unit}</b></span><span>HGL: <b>${number(partner.metrics.hgl_in?.value,unit,1)} ${unit}</b></span><span>Rendemen: <b>${(partner.analytics?.rendemenHgl||0).toFixed(2)}%</b></span><span>Kapasitas: <b>${h(dry)} / ${h(mill)}</b></span></div>`;
  };
  this.popup.innerHTML=`<button class="popup-close" data-map-close aria-label="Tutup informasi lokasi">×</button>${group.length>1?'<strong class="coincident-note">Beberapa entitas pada koordinat yang sama</strong>':''}${group.map(p=>`<div class="popup-entity"><small>${kindLabel(p)}${p.region?' · '+h(p.region):''}</small><b>${h(p.name)}</b><p>${h(p.address||'Alamat belum tersedia')}</p>${partnerMeta(p)}${p.identityStatus==='review'?'<em>Pemetaan identitas perlu verifikasi.</em>':''}<div><a href="${entityHref(p)}">Lihat detail →</a>${p.phone?.waUrl?`<a href="${h(p.phone.waUrl)}" target="_blank" rel="noopener noreferrer">WhatsApp</a>`:''}${p.location?.googleMapsUrl?`<a href="${h(p.location.googleMapsUrl)}" target="_blank" rel="noopener noreferrer">Maps</a>`:''}</div></div>`).join('')}<small class="coordinate-line">${group[0].location.latitude}, ${group[0].location.longitude} · belum diverifikasi lapangan</small>`;
  this.popup.hidden=false;this.queue();
 }
 render(){if(this.destroyed||!this.tilePane)return;const width=this.host.clientWidth,height=this.host.clientHeight;if(!width||!height)return;this.clamp();const center=project(this.center.latitude,this.center.longitude,this.zoom),left=center.x-width/2,top=center.y-height/2,size=2**this.zoom;const keep=new Set();
  if(this.options.tilesEnabled!==false){for(let tx=Math.floor(left/256);tx<=Math.floor((left+width)/256);tx++)for(let ty=Math.floor(top/256);ty<=Math.floor((top+height)/256);ty++){if(ty<0||ty>=size)continue;const x=((tx%size)+size)%size,key=`${this.zoom}/${x}/${ty}`;keep.add(key);let img=this.tiles.get(key);if(!img){img=document.createElement('img');img.alt='';img.draggable=false;img.referrerPolicy='strict-origin-when-cross-origin';img.className='map-tile';img.width=256;img.height=256;img.addEventListener('load',()=>{this.tileSuccess=true;if(this.status)this.status.hidden=true;});img.addEventListener('error',()=>{this.tileErrors++;if(!this.tileSuccess){this.status.hidden=false;this.status.textContent='Peta dasar tidak tersedia. Periksa internet; marker koordinat tetap aktif.';}});img.src=(this.options.tileUrl||'https://tile.openstreetmap.org/{z}/{x}/{y}.png').replace('{z}',this.zoom).replace('{x}',x).replace('{y}',ty);this.tilePane.append(img);this.tiles.set(key,img);}img.style.transform=`translate(${Math.round(tx*256-left)}px,${Math.round(ty*256-top)}px)`;}}
  for(const[k,img]of this.tiles)if(!keep.has(k)){img.remove();this.tiles.delete(k);}
  this.groups.forEach((g,i)=>{const a=project(g[0].location.latitude,g[0].location.longitude,this.zoom),x=a.x-left,y=a.y-top,b=this.markers[i];b.hidden=x< -40||x>width+40||y< -40||y>height+40;b.style.left=x+'px';b.style.top=y+'px';b.classList.toggle('selected',i===this.selected);});
  if(!this.points.length){this.status.hidden=false;this.status.textContent='Tidak ada koordinat yang dapat dipetakan pada pilihan ini.';}
  views.set(this.key,{center:{...this.center},zoom:this.zoom});
 }
 destroy(){this.destroyed=true;clearTimeout(this.timeout);if(this.raf)cancelAnimationFrame(this.raf);this.resize?.disconnect();for(const [type,fn]of [['click',this.click],['pointerdown',this.down],['pointermove',this.move],['pointerup',this.up],['pointercancel',this.up],['wheel',this.wheel],['keydown',this.keyDown]])this.host.removeEventListener(type,fn);}
}
