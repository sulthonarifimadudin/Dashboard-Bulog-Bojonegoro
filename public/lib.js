export const h = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths={
 map:'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z M9 3v15 M15 6v15',
 pin:'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
 phone:'M5 3h4l2 5-3 2a14 14 0 0 0 6 6l2-3 5 2v4c0 2-3 3-7 1C8 18 5 15 3 9 1 5 3 3 5 3',
 warehouse:'M3 10l9-7 9 7v11H3z M7 21V11h10v10 M7 15h10 M7 18h10',
 expand:'M8 3H3v5 M16 3h5v5 M3 16v5h5 M21 16v5h-5',
 drying:'M12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10 M12 1v3 M12 20v3 M1 12h3 M20 12h3 M4 4l2 2 M18 18l2 2 M4 20l2-2 M18 6l2-2',
 grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 users:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M16 3a4 4 0 0 1 0 8 M22 21v-2a4 4 0 0 0-3-3.87 M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
 chart:'M4 20V10 M10 20V4 M16 20v-8 M22 20H2',
 shield:'M12 3l8 3v6c0 5-8 10-8 10S4 17 4 12V6z M8 12l3 3 5-6',
 database:'M20 5c0 2-3.6 3-8 3S4 7 4 5s3.6-3 8-3 8 1 8 3Z M4 5v14c0 2 3.6 3 8 3s8-1 8-3V5 M4 12c0 2 3.6 3 8 3s8-1 8-3',
 link:'M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2 M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2',
 clock:'M12 8v5l3 2 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
 check:'M5 12l4 4L19 6',
 alert:'M12 9v4 M12 17h.01 M10 3 1 19a2 2 0 0 0 2 3h18a2 2 0 0 0 2-3L14 3a2 2 0 0 0-4 0',
 arrow:'M5 12h14 M13 6l6 6-6 6',
 download:'M12 3v12 M7 10l5 5 5-5 M4 16v5h16v-5',
 refresh:'M20 7v5h-5 M4 17v-5h5 M6 6a8 8 0 0 1 14 6 M18 18a8 8 0 0 1-14-6',
 chevron:'M9 5l7 7-7 7',
 menu:'M3 6h18 M3 12h18 M3 18h18',
 x:'M6 6l12 12 M18 6 6 18',
 wheat:'M12 22V2 M12 10C6 10 4 6 4 3c6 0 8 4 8 7 M12 17c-6 0-8-4-8-7 6 0 8 4 8 7 M12 14c6 0 8-4 8-7-6 0-8 4-8 7 M12 21c6 0 8-4 8-7-6 0-8 4-8 7',
 search:'M21 21l-5-5 M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0',
 box:'M3 7 12 2l9 5v10l-9 5-9-5Z M3 7l9 5 9-5 M12 12v10 M7 4l10 6',
 info:'M12 11v6 M12 7h.01 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
 copy:'M9 9h12v12H9z M15 5V2H2v13h3',
 terminal:'M4 6l5 5-5 5 M12 18h8',
 file:'M14 2H4v20h16V8z M14 2v6h6 M8 13h8 M8 17h6',
 filter:'M3 5h18l-7 8v6l-4 2v-8z',
 chevrons:'M8 9l4-4 4 4 M8 15l4 4 4-4',
 back:'M19 12H5 M11 6l-6 6 6 6',
 arrowup:'M6 15 16 5 M7 5h9v9',
 leaf:'M20 3c-8 0-16 3-16 10a7 7 0 0 0 7 7c7 0 9-9 9-17Z M4 21l11-12',
 settings:'M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8 M3 12h2 M19 12h2 M12 3v2 M12 19v2 M5.6 5.6 7 7 M17 17l1.4 1.4 M5.6 18.4 7 17 M17 7l1.4-1.4',
 printer:'M6 9V2h12v7 M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2 M6 14h12v8H6z',
 sun:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z M12 2v2 M12 20v2 M4.93 4.93l1.41 1.41 M17.66 17.66l1.41 1.41 M2 12h2 M20 12h2 M4.93 19.07l1.41-1.41 M17.66 6.34l1.41-1.41',
 moon:'M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z',
};
export function icon(name, cls=''){return `<svg class="icon ${h(cls)}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]||paths.info}"/></svg>`;}
export function number(value,unit='kg',max=2){if(value===null||value===undefined)return '—';const n=Number(value)/(unit==='ton'?1000:1);return Number.isFinite(n)?new Intl.NumberFormat('id-ID',{maximumFractionDigits:max}).format(n):'—';}
export function date(value,time=false){if(!value)return 'Belum tersedia';const d=new Date(value);return Number.isNaN(d.getTime())?'Tidak diketahui':new Intl.DateTimeFormat('id-ID',{timeZone:'Asia/Jakarta',day:'2-digit',month:'short',year:'numeric',...(time?{hour:'2-digit',minute:'2-digit',hour12:false}:{})}).format(d)+(time?' WIB':'');}
export function timeAgo(value){if(!value)return'Belum pernah';const s=Math.max(0,Math.floor((Date.now()-Date.parse(value))/1000));return s<60?'Baru saja':s<3600?`${Math.floor(s/60)} menit lalu`:s<86400?`${Math.floor(s/3600)} jam lalu`:`${Math.floor(s/86400)} hari lalu`;}
export function badge(text,tone='muted'){return `<span class="badge ${tone}">${h(text)}</span>`;}
export function empty(title,description,iconName='database'){return `<div class="empty">${icon(iconName)}<strong>${h(title)}</strong><p>${h(description)}</p></div>`;}
export function metricState(m){return m?.state==='valid'?'Nilai terbaca':m?.state==='error'?'Error sumber':m?.state==='missing'?'Sel kosong':'Belum dipetakan';}
export function sourceRef(s){return `${s.book.toUpperCase()} · ${s.sheet}!${s.cell}`;}
export function getTheme(){return localStorage.getItem('bulog-theme')==='dark'?'dark':'light';}
export function applyTheme(theme=getTheme()){
  const dark=theme==='dark';
  document.documentElement.setAttribute('data-theme',dark?'dark':'light');
  const meta=document.querySelector('meta[name="theme-color"]');
  if(meta)meta.setAttribute('content',dark?'#0b1628':'#184e8e');
  return dark?'dark':'light';
}
export function toggleTheme(){
  const next=getTheme()==='dark'?'light':'dark';
  localStorage.setItem('bulog-theme',next);
  return applyTheme(next);
}
export function themeToggleButton(cls='theme-toggle-btn'){
  const dark=getTheme()==='dark';
  const label=dark?'Mode Terang':'Mode Gelap';
  const title=dark?'Ganti ke Light Mode':'Ganti ke Dark Mode';
  return `<button type="button" class="${h(cls)}" data-action="toggle-theme" aria-pressed="${dark}" aria-label="${h(title)}" title="${h(title)}">${icon(dark?'sun':'moon')}<span>${label}</span></button>`;
}
