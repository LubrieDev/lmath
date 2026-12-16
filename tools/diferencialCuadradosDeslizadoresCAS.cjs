const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{spawnSync}=require('node:child_process');
const {api,muestras,fuente,json,raiz}=require('./cuadradosDeslizadoresSoporte.cjs');
const {huellasFuentesCAS}=require('./huellasFuentesCAS.cjs');
const herramientas=['tools/diferencialCuadradosDeslizadoresCAS.cjs','tools/cuadradosDeslizadoresSoporte.cjs','tools/verificarCuadradosDeslizadores.py'];
const fuentes=huellasFuentesCAS(herramientas),a=api(),casos=[],fijo={reloj:()=>0};
const ast=s=>{const e=a.leerEntradaSimbolica(s,'matematico');assert(e,s);return e.expresion;};
for(const [i,[u,v,c]] of muestras(96).entries()) {
  const source=fuente(u,v,c),simple=a.simplificarElementalTexto(source,fijo),panel=a.simplificarEcuaciones([source])[0];
  const primitiva=a.integrarCuadradoAfinTexto(source,['-2','1'],fijo),derivada=a.derivarExpr(source);
  const diferencial=a.derivarCuadradoAfinTexto(source,fijo),vista=a.derivarEcuacion(source);
  assert.equal(diferencial.estado,'verificada',source);
  assert(a.verificarDerivadaCuadradoAfin(ast(source),'x',diferencial.certificado,fijo));
  assert.equal(primitiva.estado,'verificada',json({source,primitiva}));
  assert(a.verificarPrimitivaCuadradoAfin(ast(source),'x',primitiva.certificado,fijo));
  if(simple.estado==='verificada')assert(a.verificarTrayectoria(ast(source),simple.trayectoria,simple.trayectoria.contexto));
  casos.push({id:i,parametros:[u,v,c],source,panel:ast(panel),simplificado:!panel.includes('sqrt'),
    primitiva:ast(primitiva.texto),valor:primitiva.valor,derivada:ast(diferencial.texto),dominioDerivada:diferencial.certificado.dominio,
    derivadaLegada:derivada?ast(derivada):null,derivadaVista:vista?ast(vista):null});
}
for(const [i,[u,v]] of muestras(24).entries()) {
  const source=fuente(u,v,'1',2),r=a.simplificarElementalTexto(source,fijo);
  assert.equal(r.estado,'verificada',source);
  assert(a.verificarTrayectoria(ast(source),r.trayectoria,r.trayectoria.contexto));
  casos.push({id:'cuartica-'+i,parametros:[u,v,'1'],potencia:2,source,panel:ast(r.texto),simplificado:!r.texto.includes('sqrt')});
}
const py=spawnSync(process.env.LMATH_PYTHON||'python',['tools/verificarCuadradosDeslizadores.py'],{cwd:raiz,input:json({casos}),encoding:'utf8',maxBuffer:8*1024*1024});
assert(!py.error&&py.status===0,py.error?.message??py.stderr);
const referencia=JSON.parse(py.stdout);assert.equal(referencia.estado,'PASS');
assert.deepEqual(huellasFuentesCAS(herramientas),fuentes,'Fuentes cambiadas durante la referencia');
const informe={fecha:new Date().toISOString(),fuentes,semilla:20261014,referencia,casos,
  alcance:'Corpus finito reproducible de parámetros decimales exactos; referencia SymPy separada. Las tasas solo describen este corpus. No valida interacción de sliders ni Obsidian móvil.'};
fs.mkdirSync(path.join(raiz,'tmp/cas-sliders'),{recursive:true});fs.writeFileSync(path.join(raiz,'tmp/cas-sliders/reference.json'),json(informe));
console.log(json(referencia));
