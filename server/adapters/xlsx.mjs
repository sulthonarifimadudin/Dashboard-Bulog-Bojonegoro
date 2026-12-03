/** Read-only, bounded XLSX cached-value adapter. Does not evaluate formulas or edit the workbook. */
import fs from 'node:fs';
import path from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { columnIndex, parseRange } from '../etl/values.mjs';

export function xmlText(s = '') {
  return s.replace(/&#x([0-9a-f]+);|&#(\d+);|&(lt|gt|amp|quot|apos);/gi, (_, hex, dec, named) => {
    if (hex || dec) { const code = parseInt(hex || dec, hex ? 16 : 10); return code <= 0x10ffff ? String.fromCodePoint(code) : ''; }
    return ({ lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" })[named.toLowerCase()];
  });
}
function attributes(s) { const out = {}; for (const m of s.matchAll(/([\w:]+)\s*=\s*"([^"]*)"/g)) out[m[1]] = xmlText(m[2]); return out; }
function texts(s) { return [...s.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m => xmlText(m[1])).join(''); }
export function zipEntries(buffer) {
  let end = -1;
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 65557); i--) if (buffer.readUInt32LE(i) === 0x06054b50) { end = i; break; }
  if (end < 0) throw new Error('Bukan berkas XLSX/ZIP yang valid.');
  const count = buffer.readUInt16LE(end + 10), offset = buffer.readUInt32LE(end + 16);
  if (count === 65535 || offset === 0xffffffff) throw new Error('XLSX ZIP64 belum didukung; ekspor workbook biasa.');
  const entries = new Map(); let pos = offset;
  for (let i = 0; i < count; i++) {
    if (pos + 46 > buffer.length || buffer.readUInt32LE(pos) !== 0x02014b50) throw new Error('Struktur ZIP rusak.');
    const nameLength = buffer.readUInt16LE(pos + 28), extra = buffer.readUInt16LE(pos + 30), comment = buffer.readUInt16LE(pos + 32);
    const name = buffer.subarray(pos + 46, pos + 46 + nameLength).toString('utf8');
    entries.set(name, { flags: buffer.readUInt16LE(pos + 8), method: buffer.readUInt16LE(pos + 10), size: buffer.readUInt32LE(pos + 24), compressed: buffer.readUInt32LE(pos + 20), offset: buffer.readUInt32LE(pos + 42) });
    pos += 46 + nameLength + extra + comment;
  }
  return entries;
}
export function readXlsx(filePath, requests) {
  const stat = fs.statSync(filePath);
  if (stat.size > 125 * 1024 * 1024) throw new Error('Workbook melebihi batas lokal 125 MiB.');
  const buffer = fs.readFileSync(filePath), entries = zipEntries(buffer); let readBytes = 0;
  function read(name) {
    const e = entries.get(name);
    if (!e) throw new Error(`Komponen XLSX tidak ditemukan: ${name}`);
    if (e.flags & 1) throw new Error('Workbook terenkripsi tidak didukung.');
    if (e.size > 64 * 1024 * 1024 || (readBytes += e.size) > 400 * 1024 * 1024) throw new Error('Ukuran XML sumber melebihi batas aman.');
    const p = e.offset;
    if (p + 30 > buffer.length || buffer.readUInt32LE(p) !== 0x04034b50) throw new Error('Header ZIP rusak.');
    const start = p + 30 + buffer.readUInt16LE(p + 26) + buffer.readUInt16LE(p + 28);
    if (start + e.compressed > buffer.length) throw new Error('Data ZIP terpotong.');
    const chunk = buffer.subarray(start, start + e.compressed);
    const bytes = e.method === 0 ? chunk : e.method === 8 ? inflateRawSync(chunk, { maxOutputLength: 64 * 1024 * 1024 }) : null;
    if (!bytes || bytes.length !== e.size) throw new Error('Kompresi XLSX tidak didukung atau rusak.');
    return bytes.toString('utf8');
  }
  const workbook = read('xl/workbook.xml'), relationships = read('xl/_rels/workbook.xml.rels');
  const rels = new Map([...relationships.matchAll(/<Relationship\b([^>]*?)\/?\s*>/g)].map(m => { const a = attributes(m[1]); return [a.Id, a.Target]; }));
  const names = new Map([...workbook.matchAll(/<sheet\b([^>]*?)\/?\s*>/g)].map(m => {
    const a = attributes(m[1]); const target = rels.get(a['r:id']);
    return [a.name, target?.startsWith('/') ? target.slice(1) : path.posix.normalize('xl/' + target)];
  }));
  const shared = entries.has('xl/sharedStrings.xml') ? [...read('xl/sharedStrings.xml').matchAll(/<si(?:\s[^>]*)?>([\s\S]*?)<\/si>/g)].map(m => texts(m[1])) : [];
  const sheets = {};
  for (const name of new Set(requests.map(r => r.sheet))) {
    const matches = [...names.keys()].filter(n=>n.trim()===name.trim());
    const actualName = names.has(name) ? name : matches.length===1 ? matches[0] : null;
    if (!actualName) throw new Error(`Tab tidak ditemukan atau ambigu: ${name}`);
    const ranges = requests.filter(r => r.sheet === name).map(r => parseRange(r.range));
    const maxRow = Math.max(...ranges.map(r => r.maxRow));
    const sheetPath = names.get(actualName), xml = read(sheetPath), cells = {}, kinds = {}, formulas = {}, hyperlinks = {};
    const relPath=path.posix.join(path.posix.dirname(sheetPath),'_rels',path.posix.basename(sheetPath)+'.rels');
    const sheetRels=entries.has(relPath)?new Map([...read(relPath).matchAll(/<Relationship\b([^>]*?)\/?\s*>/g)].map(m=>{const a=attributes(m[1]);return[a.Id,a.TargetMode==='External'?a.Target:null];})):new Map();
    for (const m of xml.matchAll(/<hyperlink\b([^>]*?)\/?\s*>/g)){const a=attributes(m[1]); const target=sheetRels.get(a['r:id']); if(a.ref&&target)hyperlinks[a.ref]=target;}
    const sheetPart = xml.slice(xml.indexOf('<sheetData'));
    for (const row of sheetPart.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>/g)) {
      const ri = Number(attributes(row[1]).r);
      if (ri > maxRow) break;
      for (const match of row[2].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const a = attributes(match[1]), addr = a.r;
        if (!addr || !match[2]) continue;
        const cm = /^([A-Z]+)(\d+)$/.exec(addr); if (!cm) continue;
        const col = columnIndex(cm[1]), r = +cm[2];
        if (!ranges.some(b => r >= b.minRow && r <= b.maxRow && col >= b.minCol && col <= b.maxCol)) continue;
        const body = match[2], vm = /<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/.exec(body), fm = /<f(?:\s[^>]*)?>([\s\S]*?)<\/f>/.exec(body);
        if (fm) { formulas[addr] = xmlText(fm[1]); const link=/^(?:_xlfn\.)?HYPERLINK\s*\(\s*"([^"]+)"/i.exec(formulas[addr]);if(link&&!hyperlinks[addr])hyperlinks[addr]=link[1]; }
        let value = vm ? xmlText(vm[1]) : undefined;
        if (a.t === 'inlineStr') value = texts(body);
        else if (a.t === 's') value = shared[Number(value)];
        else if (a.t === 'b') value = value === '1';
        if (value !== undefined && value !== '') cells[addr] = value;
        kinds[addr] = a.t === 'e' ? 'error' : (a.t === 's' || a.t === 'inlineStr' || a.t === 'str') ? 'text' : a.t === 'b' ? 'boolean' : 'number';
        if (fm && (value === undefined || value === '')) kinds[addr] = 'missing_formula';
      }
    }
    sheets[name] = { cells, kinds, formulas, hyperlinks, actualName };
  }
  return { name: path.basename(filePath), hash: createHash('sha256').update(buffer).digest('hex'), fileModifiedAt: stat.mtime.toISOString(), sheets, sheetNames: [...names.keys()] };
}
