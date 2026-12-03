import fs from 'node:fs';

const png16 = fs.readFileSync('public/favicon-16.png');
const png32 = fs.readFileSync('public/favicon-32.png');

// An ICO file can contain multiple PNG images directly!
// ICO header: 6 bytes (2 bytes reserved=0, 2 bytes type=1 for icon, 2 bytes count=2)
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(2, 4);

// Directory entry 1 (16x16)
const dir1 = Buffer.alloc(16);
dir1[0] = 16; // width
dir1[1] = 16; // height
dir1[2] = 0;  // palette count
dir1[3] = 0;  // reserved
dir1.writeUInt16LE(1, 4);  // color planes
dir1.writeUInt16LE(32, 6); // bpp
dir1.writeUInt32LE(png16.length, 8); // size of image data
dir1.writeUInt32LE(6 + 16 * 2, 12);  // offset of image data

// Directory entry 2 (32x32)
const dir2 = Buffer.alloc(16);
dir2[0] = 32; // width
dir2[1] = 32; // height
dir2[2] = 0;  // palette count
dir2[3] = 0;  // reserved
dir2.writeUInt16LE(1, 4);  // color planes
dir2.writeUInt32LE(32, 6); // bpp
dir2.writeUInt32LE(png32.length, 8); // size of image data
dir2.writeUInt32LE(6 + 16 * 2 + png16.length, 12); // offset of image data

const icoBuf = Buffer.concat([header, dir1, dir2, png16, png32]);
fs.writeFileSync('public/favicon.ico', icoBuf);
console.log('favicon.ico successfully generated!');

