/** Quantity values are canonical decimal strings. Aggregation uses BigInt, never binary floats. */
export function canonical(value) {
  const input = String(value).trim();
  const m = /^([+-]?)(\d+)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(input);
  if (!m) throw new Error('Nilai desimal tidak valid.');
  const exponent = Number(m[4] || 0);
  if (Math.abs(exponent) > 100 || input.length > 180) throw new Error('Nilai di luar batas.');
  let digits = m[2] + (m[3] || '');
  let point = m[2].length + exponent;
  if (point <= 0) { digits = '0'.repeat(1 - point) + digits; point = 1; }
  if (point >= digits.length) digits += '0'.repeat(point - digits.length);
  let whole = (digits.slice(0, point) || '0').replace(/^0+(?=\d)/, '');
  const fraction = digits.slice(point).replace(/0+$/, '');
  const zero = /^0+$/.test(whole) && !fraction;
  return (m[1] === '-' && !zero ? '-' : '') + whole + (fraction ? '.' + fraction : '');
}
export function parseQuantity(value, mode = 'locale') {
  if (value === null || value === undefined || (typeof value === 'string' && !value.trim())) return { value: null, state: 'missing' };
  if (typeof value !== 'string' && typeof value !== 'number') return { value: null, state: 'error' };
  try {
    let text = String(value).trim();
    if (typeof value === 'number' && (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER)) throw Error();
    if (mode !== 'machine' && typeof value !== 'number' && !/[eE]/.test(text)) {
      text = text.replace(/[\u00a0 ]/g, '');
      if (text.includes(',')) {
        if (!/^[+-]?(?:\d{1,3}(?:\.\d{3})+|\d+),\d+$/.test(text)) throw Error();
        text = text.replace(/\./g, '').replace(',', '.');
      } else if (/^[+-]?\d{1,3}(?:\.\d{3})+$/.test(text)) text = text.replace(/\./g, '');
    }
    const result = canonical(text);
    if (result.startsWith('-')) throw Error();
    return { value: result, state: 'valid' };
  } catch { return { value: null, state: 'error' }; }
}
function parts(value) {
  const text = canonical(value), negative = text.startsWith('-');
  const [whole, frac = ''] = text.replace('-', '').split('.');
  return { integer: BigInt(whole + frac) * (negative ? -1n : 1n), scale: frac.length };
}
export function sumExact(values) {
  const ps = values.map(parts), scale = Math.max(0, ...ps.map(p => p.scale));
  const total = ps.reduce((s, p) => s + p.integer * 10n ** BigInt(scale - p.scale), 0n);
  const digits = (total < 0n ? -total : total).toString().padStart(scale + 1, '0');
  return canonical((total < 0n ? '-' : '') + (scale ? `${digits.slice(0, -scale)}.${digits.slice(-scale)}` : digits));
}
export function subtractExact(a, b) { return sumExact([a, b === '0' ? '0' : String(b).startsWith('-') ? b.slice(1) : '-' + b]); }
export function normalizeName(name) { return String(name ?? '').normalize('NFKC').toUpperCase().replace(/\./g, '').replace(/\s+/g, ' ').trim(); }
export function columnIndex(letters) { return [...letters.toUpperCase()].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0); }
export function columnName(index) { let result = ''; while (index > 0) { index--; result = String.fromCharCode(65 + index % 26) + result; index = Math.floor(index / 26); } return result; }
export function parseRange(range) {
  const m = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(range.toUpperCase());
  if (!m) throw new Error(`Range tidak valid: ${range}`);
  return { minCol: columnIndex(m[1]), minRow: +m[2], maxCol: columnIndex(m[3]), maxRow: +m[4] };
}
export function escapeCsv(value) { let s = value == null ? '' : String(value); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replaceAll('"', '""') + '"'; }
