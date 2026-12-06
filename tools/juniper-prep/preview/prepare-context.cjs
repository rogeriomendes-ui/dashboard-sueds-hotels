'use strict';
// Build context contains only the files used by the isolated importer.
const fs=require('node:fs'), path=require('node:path');
const dest=path.resolve(process.argv[2] || '');
if(!process.argv[2]) throw Error('Informe uma pasta nova de destino.');
fs.mkdirSync(dest);
const prep=path.resolve(__dirname,'..'), portal=path.resolve(prep,'../../public');
function copy(from,to){
  fs.mkdirSync(path.dirname(to),{recursive:true});
  fs.copyFileSync(from,to,fs.constants.COPYFILE_EXCL);
}
for(const name of ['Dockerfile.vercel','package.json','package-lock.json','vercel.json','server.cjs','commit-snapshot.cjs','.vercelignore','.dockerignore']){
  copy(path.join(__dirname,name),path.join(dest,name));
}
for(const name of ['juniper-archive.cjs','juniper-conference.cjs','dot-channel-reports.cjs','juniper-hotel-batch.cjs']){
  copy(path.join(prep,'src',name),path.join(dest,'src',name));
}
copy(path.join(portal,'juniper-import-guard.js'),path.join(dest,'src','juniper-publication-guard.cjs'));
for(const name of ['normalize_juniper_local.py','normalize_juniper_xls.py']){
  copy(path.join(prep,'normalizers',name),path.join(dest,'normalizers',name));
}
for(const name of ['index.html','preview-ui.js']) copy(path.join(__dirname,name),path.join(dest,'public',name));
for(const name of ['channel-capture-cards.js','juniper-import-guard.js']) copy(path.join(portal,name),path.join(dest,'public',name));
