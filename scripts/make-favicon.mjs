import fs from 'node:fs';
const b64 = fs.readFileSync('public/favicon.png').toString('base64');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 192 192"><image width="192" height="192" href="data:image/png;base64,${b64}"/></svg>`;
fs.writeFileSync('public/favicon.svg', svg);
console.log('favicon.svg successfully generated from Gambar 1!');

