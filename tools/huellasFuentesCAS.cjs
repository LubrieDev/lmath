const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const raiz=path.resolve(__dirname,'..');
/** Fingerprint the complete source tree, including transitive numerical and
 * presentation dependencies. Reports retain these hashes and verify stability. */
function huellasFuentesCAS(herramientas=[]){
 const walk=d=>fs.readdirSync(path.join(raiz,d),{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(`${d}/${e.name}`):[`${d}/${e.name}`]);
 const files=[...walk('src'),'main.ts','package.json','package-lock.json','tools/huellasFuentesCAS.cjs',...herramientas];
 return Object.fromEntries([...new Set(files)].sort().map(f=>[f,crypto.createHash('sha256').update(fs.readFileSync(path.join(raiz,f))).digest('hex')]));
}
module.exports={huellasFuentesCAS};
