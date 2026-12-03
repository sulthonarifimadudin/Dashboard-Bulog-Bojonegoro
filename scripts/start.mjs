const [major,minor]=process.versions.node.split('.').map(Number);
if(major<22||(major===22&&minor<16)){
 console.error('\nGKP Monitor memerlukan Node.js 22.16+ atau Node.js 24 LTS.\nPasang Node.js yang sesuai, tutup terminal, buka kembali, lalu npm run dev.\nVersi saat ini: '+process.version);process.exit(1);
}
await import('../server/index.mjs');
