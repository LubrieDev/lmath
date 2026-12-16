const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const raiz=path.resolve(__dirname,'..'),dir=path.join(raiz,'tmp/cas-expansion');
const leer=f=>JSON.parse(fs.readFileSync(path.join(raiz,f),'utf8'));
const hash=f=>crypto.createHash('sha256').update(fs.readFileSync(path.join(raiz,f))).digest('hex');
const referencias=['complex-evaluation-reference.json','real-evaluation-reference.json','real-roots-reference.json','complex-roots-reference.json','root-sum-numeric-reference.json','reciprocal-hyperbolic-reference.json','exponent-order-reference.json','complex-evaluation-performance.json','real-roots-performance.json','complex-roots-performance.json','root-sum-numeric-performance.json','cold-sign-production-performance.json','elementary-production-performance.json','inventory.json'];
const informes=referencias.map(nombre=>{
 const r=leer(`tmp/cas-expansion/${nombre}`);if(nombre!=='elementary-production-performance.json')assert.equal(r.estado,'PASS',nombre);
 assert(Object.keys(r.fuentes).length>300,`${nombre}: complete source fingerprint required`);
 for(const [f,h] of Object.entries(r.fuentes))assert.equal(hash(f),h,`${nombre}: stale source ${f}`);
 return {nombre,fecha:r.fecha,sha256:hash(`tmp/cas-expansion/${nombre}`),fuentes:Object.keys(r.fuentes).length};
});
const n=leer('tmp/native/browser.json'),b=leer('tmp/bundle/summary.json');
assert.equal(n.estado,'PASS');assert.equal(n.bundleSha256,hash('main.js'),'native loaded bundle must match current main');
assert.equal(n.harnessSha256,hash('tools/probarObsidianCAS.cjs'),'native harness must match the executed version');
assert.equal(n.casos.length,require('./probarObsidianCAS.cjs').casos.length,'full native corpus must be renewed');
assert.equal(b.sha256,n.bundleSha256,'analyzed bundle must match native and current main');
const a=n.resultados.find(r=>r.id==='atan2-certificado');assert(a&&a.math.some(m=>m.includes('atan2')&&!m.includes('abs')&&!m.includes('\\approx')));
for(const [id,f] of [['acoth-real-certificada','acoth'],['asech-real-certificada','asech'],['acsch-real-certificada','acsch']]) {
 const inversaTex={acoth:'\\coth^{-1}',asech:'\\mathrm{sech}^{-1}',acsch:'\\mathrm{csch}^{-1}'}[f];
 const r=n.resultados.find(r=>r.id===id);assert(r&&r.math.some(m=>(m.includes(f)||m.includes(inversaTex))&&!m.includes('abs')&&!m.includes('\\approx')),id);
}
const orden=n.resultados.find(r=>r.id==='orden-exponentes-radical');assert(orden&&orden.math.some(m=>m.includes('\\sqrt')&&m.indexOf('\\sqrt')<m.indexOf('3x')));
const integral=n.resultados.find(r=>r.id==='cuartica-infinita');assert(integral&&integral.math.some(m=>m.includes('\\in \\left[2.221441,2.221442\\right]')),'native certified root-sum enclosure');
const estrecha=n.resultados.find(r=>r.id==='cuartica-infinita-encierro-estrecho');assert(estrecha&&estrecha.viewport===390&&estrecha.math.some(m=>m.includes('\\in \\left[2.221441,2.221442\\right]')),'native narrow root-sum enclosure');
for(const id of ['raices-exp-certificadas-info','raices-multiplicidad-info','raices-agujero-info','raices-parametro-cambio','raices-exp-certificadas-estrecho','raices-seno-cuadrado-info']) {
 const r=n.resultados.find(r=>r.id===id);assert(r,`missing native root observation ${id}`);
 assert(r.mathEnLinea.some(m=>m.includes('-10,10')),`missing declared search interval ${id}`);
 assert.equal(r.erroresMath,0);
}
const informe={fecha:new Date().toISOString(),estado:'PASS',mainSha256:n.bundleSha256,nativeFecha:n.fecha,nativeCarpeta:n.carpeta,
 observacionesNativas:n.resultados.length,mainBytes:b.bytes,gzipBytes:b.gzipBytes,workerSha256:b.worker.sha256,
 workerBytes:b.worker.bytes,workerGzipBytes:b.worker.gzipBytes,harnessSha256:hash('tools/probarObsidianCAS.cjs'),informes,
 alcance:'Report/source and main/native/analyzed bundle identity audit. Test command logs, native screenshots and benchmark scope remain separate evidence; this does not establish mobile performance or heap allocation bounds.'};
fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,'numeric-evidence-audit.json'),JSON.stringify(informe,null,2)+'\n');console.log(JSON.stringify(informe,null,2));
