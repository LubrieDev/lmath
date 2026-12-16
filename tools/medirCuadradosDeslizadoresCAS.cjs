const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict'),{spawnSync}=require('node:child_process');
const {api,fuente,json,raiz}=require('./cuadradosDeslizadoresSoporte.cjs');
const {huellasFuentesCAS}=require('./huellasFuentesCAS.cjs');
const herramientas=['tools/medirCuadradosDeslizadoresCAS.cjs','tools/cuadradosDeslizadoresSoporte.cjs'];
const casos=[['3','0','1'],['-2','3','-2'],['0.25','-0.50','1.20']];
function medir(a,tipo,i) {
 const s=fuente(...casos[i]),t=performance.now();let r;
 if(tipo==='panel')r=a.simplificarEcuaciones([s])[0];
 else if(tipo==='primitiva')r=a.integrarCuadradoAfinTexto(s,['-2','1']);
 else if(tipo==='derivada')r=a.derivarCuadradoAfinTexto(s);
 else r=a.calcularCASHost({tipo:'integral-panel',source:`\\int_{-2}^{1}${s}dx`});
 const ms=performance.now()-t;
 if(tipo==='panel')assert(a.leerEntradaSimbolica(r,'matematico'));
 else if(tipo==='primitiva'||tipo==='derivada')assert(['verificada','conservada'].includes(r.estado),json(r));
 else assert(['terminado','presupuesto'].includes(r.estado),json(r));
 const conservada=tipo==='panel'?r.includes('sqrt'):tipo==='primitiva'||tipo==='derivada'?r.estado==='conservada':r.estado==='presupuesto';
 if(!conservada&&tipo==='primitiva')assert(a.verificarPrimitivaCuadradoAfin(a.leerEntradaSimbolica(s,'lmath').expresion,'x',r.certificado,{reloj:()=>0}));
 if(!conservada&&tipo==='derivada')assert(a.verificarDerivadaCuadradoAfin(a.leerEntradaSimbolica(s,'lmath').expresion,'x',r.certificado,{reloj:()=>0}));
 if(!conservada&&tipo==='host') {assert.equal(r.vista.garantia,'cuadrado-afin-verificado');assert.match(r.vista.resultado,/^\\left\[/);}
 return {ms,conservada};
}
if(process.argv[2]==='--cold') {
 const a=api();console.log(json(medir(a,process.argv[3],Number(process.argv[4]))));
}else {
 const fuentes=huellasFuentesCAS(herramientas),resultados=[];
 // Each cold operation runs in a fresh process. Compilation/loading is outside
 // the timer. All cold and warm operations run sequentially, with real clocks.
 for(const tipo of ['panel','primitiva','derivada','host'])for(let i=0;i<casos.length;i++) {
  const p=spawnSync(process.execPath,[__filename,'--cold',tipo,String(i)],{cwd:raiz,encoding:'utf8'});
  assert.equal(p.status,0,p.stderr);const frio=JSON.parse(p.stdout),a=api();
  const calentamientos=Array.from({length:3},()=>medir(a,tipo,i));
  const muestras=Array.from({length:21},()=>medir(a,tipo,i)),tiempos=muestras.map(r=>r.ms).sort((a,b)=>a-b);
  resultados.push({tipo,parametros:casos[i],frio,calentamientos,p50Ms:tiempos[10],p95Ms:tiempos[19],muestras});
 }
 assert.deepEqual(huellasFuentesCAS(herramientas),fuentes,'Fuentes cambiadas durante la medición');
 const r={fecha:new Date().toISOString(),fuentes,node:process.version,cpu:os.cpus()[0]?.model,plataforma:process.platform,
  frioAlcance:'Primera operación en un proceso nuevo tras compilar/cargar la API; carga, compilación y arranque de Node excluidos.',
  calienteAlcance:'3 calentamientos y 21 muestras por operación; lectura, cálculo, prueba y formato incluidos, aserciones posteriores fuera del reloj. Panel: una llamada de texto. Host: cálculo síncrono sin transporte worker.',
  alcance:'Node de escritorio secuencial, reloj real y límites existentes. No mide latencia de sliders, pintura, móvil, asignaciones ni arranque del plugin. Conservaciones registradas; sin umbral temporal artificial.',resultados};
 fs.mkdirSync(path.join(raiz,'tmp/cas-sliders'),{recursive:true});fs.writeFileSync(path.join(raiz,'tmp/cas-sliders/performance.json'),json(r));
 console.log(json({estado:'PASS',resultados:resultados.map(({tipo,parametros,frio,p50Ms,p95Ms,muestras})=>({tipo,parametros,frio,p50Ms,p95Ms,conservadas:muestras.filter(r=>r.conservada).length}))}));
}
