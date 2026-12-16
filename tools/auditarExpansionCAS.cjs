const path = require('node:path');
const fs = require('node:fs');
const Module = require('node:module');
const assert = require('node:assert/strict');
const {huellasFuentesCAS}=require('./huellasFuentesCAS.cjs');
const {validateCapabilities}=require('./check-cas-capabilities.cjs');
// Derive module imports from the canonical manifest, not a second API inventory.
function moduleFacadeSource(capacidades) {
  const files=[...new Set(capacidades.operations.filter(c=>c.facade==='module').map(c=>c.module))];
  return {
    imports:files.map((file,i)=>`import * as capabilityModule${i} from ${JSON.stringify('./'+file)};`).join('\n'),
    lookup:'{'+files.map((file,i)=>`${JSON.stringify(file)}:capabilityModule${i}`).join(',')+'}',
  };
}
async function ejecutar() {
  const raiz = path.resolve(__dirname, '..'); process.chdir(raiz);
  const capacidades=JSON.parse(fs.readFileSync(path.join(raiz,'tests/referencia/cas-capabilities-v1.json'),'utf8'));
  assert.deepEqual(validateCapabilities(capacidades),[],'Invalid capability contracts');
  const modules=moduleFacadeSource(capacidades);
  const herramientas=['tools/auditarExpansionCAS.cjs','tools/check-cas-capabilities.cjs','tests/referencia/cas-capabilities-v1.json','tests/referencia/cas-expansion-v1.json','tests/referencia/auditarExpansion.ts'];
  const fuentes=huellasFuentesCAS(herramientas);
  const contenido = `import {writeFileSync,mkdirSync} from 'node:fs'; import {corpusExpansion,auditarCasoExpansion,inventarioFunciones} from './tests/referencia/auditarExpansion';
    import capacidades from './tests/referencia/cas-capabilities-v1.json'; import * as core from './src/CAS/api'; import * as legacy from './src/CAS/api-legado';
    ${modules.imports}
    const moduleFacades=${modules.lookup};
    if(capacidades.schema!==1)throw new Error('Esquema de capacidades inválido');const ids=new Set();for(const c of capacidades.operations){if(ids.has(c.id))throw new Error('Capacidad duplicada');ids.add(c.id);const api=c.facade==='core'?core:c.facade==='legacy'?legacy:moduleFacades[c.module];for(const nombre of c.apis)if(typeof api?.[nombre]!=='function')throw new Error('API ausente: '+nombre);}
    const fríos=corpusExpansion.casos.map(c=>auditarCasoExpansion(c,false)); const calientes=[];
    for(let i=0;i<5;i++)for(const c of corpusExpansion.casos)calientes.push(auditarCasoExpansion(c,false));
    const operaciones=[...new Set(fríos.map(r=>r.operacion))].map(operacion=>{const datos=calientes.filter(r=>r.operacion===operacion).map(r=>r.milisegundos).sort((a,b)=>a-b);return {operacion,casos:fríos.filter(r=>r.operacion===operacion).length,frioTotalMs:fríos.filter(r=>r.operacion===operacion).reduce((s,r)=>s+r.milisegundos,0),p50Ms:datos[Math.floor(datos.length*.5)],p95Ms:datos[Math.floor(datos.length*.95)]};});
    const informe={estado:'PASS',fuentes:${JSON.stringify(fuentes)},version:1,fecha:new Date().toISOString(),node:process.version,plataforma:process.platform,arquitectura:process.arch,corpusVersion:corpusExpansion.version,capacidades,verificacionIncluidaEnTiempo:false,repeticionesCalientes:5,cachePrimitivasMaxEntradas:64,memoriaFinalProceso:process.memoryUsage(),operaciones,funciones:inventarioFunciones(),resultadosFrios:fríos};
    mkdirSync('tmp/cas-expansion',{recursive:true});writeFileSync('tmp/cas-expansion/inventory.json',JSON.stringify(informe,null,2)+'\\n');console.table(operaciones);console.log('tmp/cas-expansion/inventory.json');`;
  const r = await require('esbuild').build({ stdin: { contents: contenido, resolveDir: raiz, loader: 'ts' }, bundle: true, platform: 'node', format: 'cjs', write: false });
  const archivo = path.join(raiz, 'tmp/cas-expansion/audit.cjs'), m = new Module(archivo, module); m.paths = module.paths; m._compile(r.outputFiles[0].text, archivo);
  assert.deepEqual(huellasFuentesCAS(herramientas),fuentes,'Inventory sources changed during the run');
}
module.exports={moduleFacadeSource};
if(require.main===module)ejecutar().catch(e => { console.error(e); process.exitCode = 1; });
