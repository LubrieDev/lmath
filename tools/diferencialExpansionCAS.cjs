const { buildSync } = require('esbuild');
const Module = require('node:module');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const raiz = path.resolve(__dirname, '..');
const bundle = buildSync({ absWorkingDir: raiz, entryPoints: ['src/CAS/api.ts'], bundle: true, platform: 'node', format: 'cjs', write: false });
const archivoApi = path.join(raiz, 'tmp/cas-expansion/reference-api.cjs');
const modulo = new Module(archivoApi, module); modulo.paths = module.paths; modulo.filename = archivoApi;
modulo._compile(bundle.outputFiles[0].text, archivoApi); const api = modulo.exports;
const leer = s => { const r = api.leerEntradaSimbolica(s, 'matematico'); if (!r) throw new Error(s); return r.expresion; };
const q = n => api.racionales.rac(BigInt(n));
const valor = r => { assert.equal(r.estado, 'calculado', r.motivo); return r.valor; };
const opciones = { reloj: () => 0, presupuesto: { operaciones: 2000000, celdas: 2000000 } };
const casos = [];
for(let k=1;k<=16;k++) {
  for(const operacion of ['expandir','agrupar'])casos.push({tipo:'operacion-expresion',operacion,variables:['x','y','z'],variable:'x',expresion:`(x+${k}*y+z)^3+9007199254740993*y-y`});
  for(const operacion of ['simplificar','cancelar','factorizar','parciales'])casos.push({tipo:'operacion-expresion',operacion,variable:'x',expresion:`(x+${k})^2*(x^2+${k+1})/((x+${k})*(x-1)^2)/7`});
}
for(const expresion of ['x/x','0/x','x^0','(1/x)^-1','(x^2-1)/(x-1)','9007199254740993*x-9007199254740992*x'])casos.push({tipo:'operacion-expresion',operacion:'cancelar',variable:'x',expresion});
for(const expresion of ['1/(x^5+1)','(x^5+2)/((x-1)^3*(x^2+1))','0/x','7/3'])casos.push({tipo:'operacion-expresion',operacion:'parciales',variable:'x',expresion});
for(const expresion of ['0/x','7/3'])casos.push({tipo:'operacion-expresion',operacion:'factorizar',variable:'x',expresion});
for (let k = 1; k <= 32; k++) {
  const n = 1 + k % 4, matriz = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (k * 7 + i * 11 + j * j * 13 + i * j * k) % 17 - 8));
  if (k % 5 === 0 && n > 1) matriz[1] = [...matriz[0]];
  casos.push({ tipo: 'matriz', matriz });
  casos.push({ tipo: 'factor', expresion: `(x-${k})^2*(x+${k+1})*(x^2+${k+2})` });
}
for (let k = 1; k <= 24; k++) casos.push({ tipo: 'groebner', variables: ['x','y'], ecuaciones: [`x*y-${k}`, 'y^2-1'] });
for (let k = 1; k <= 16; k++) casos.push({ tipo: 'serie', expresion: `1/(x*(1-${k}*x))`, inicio: -1, orden: 8 });
casos.push({ tipo: 'groebner', variables: ['x','y','z'], ecuaciones: ['x^2+y^2+z^2-9','z-x/2','y-1'] });
casos.push({ tipo: 'groebner', variables: ['x','y'], ecuaciones: ['x*y-1','x'] });
casos.push({ tipo: 'groebner', variables: ['x','y'], ecuaciones: ['x*y'] });
for (const ecuaciones of [
  ['x^2-y','x*y-1'], ['x^2+y^2-1','x-y^2'], ['x^2-y^2','x*y-1'],
  ['x^2+y','x*y+1'], ['x^2-y','y^2-x'], ['x^3-y','x*y-2'],
  ['x^2','x*y','y^3'], ['(x-1)^2','y-x'], ['x*y-1','y^2+1'],
]) casos.push({ tipo: 'groebner', variables: ['x','y'], ecuaciones });
casos.push({ tipo: 'groebner', variables: ['x','y','z'], ecuaciones: ['x+y+z','x*y+x*z+y*z','x*y*z-1'] });
for (let k = 1; k <= 32; k++) {
  casos.push({ tipo: 'suma', expresion: `${k}*x^${1+k%12}/3-${k%7}*x+1/5`, inferior: '-5', superior: k%8 === 0 ? '1000000000000000000000000000000' : String(k+2) });
  const orden = 1+k%5;
  casos.push({ tipo: 'recurrencia', coeficientes: Array.from({length:orden}, (_,j) => `${(k+j*3)%5-2}/${k%3 === 0 ? 2 : 1}`),
    iniciales: Array.from({length:orden}, (_,j) => String((k*7+j)%11-5)), indice: String(20+k*2) });
}
for (let k=1;k<=16;k++) casos.push({tipo:'edo',a:`${1+k%5}/3`,b:`${k%7-3}/2`,forzamiento:Array.from({length:1+k%5},(_,j)=>`${(k*7+j*3)%13-6}/5`)});
for(let k=1;k<=36;k++) casos.push({tipo:'campo',polinomio:[String(-(2+k%12)),'0','1'],a:[String(k-2),String(k%4),'1'],b:[String(k+5),'1'],operacion:['sumar','multiplicar','dividir'][k%3]});
for(let k=1;k<=16;k++) casos.push({tipo:'lineal-parametrica',a:`(x-${k})*(x^2-${k+2})`,b:`x-${k}`});
for(const [a,b] of [['0','0'],['0','1'],['0','x'],['0','x^2-2'],['0','x^2+1'],['1','x^3'],['x^2-1','x-1'],['x^2-2','0']]) casos.push({tipo:'lineal-parametrica',a,b});
for(let k=1;k<=24;k++) {
  const n=1+k%4,m=1+(k*3)%4,radicando=[2,3,5,7,11,13,17][k%7];
  const matriz=Array.from({length:m},(_,i)=>Array.from({length:n},(_,j)=>[(k+i*7+j*3)%7-3,(k+j+i)%3-1]));
  const independientes=Array.from({length:m},(_,i)=>[(k*5+i)%5-2,(k+i)%3-1]);
  if(m>1 && (k%3===0 || k%5===0)){matriz[1]=matriz[0].map(c=>[...c]);independientes[1]=[...independientes[0]];if(k%5===0)independientes[1][0]++;}
  casos.push({tipo:'lineal-campo',radicando,matriz,independientes});
}
for(let d=2;d<=11;d++)casos.push({tipo:'espacios-propios',matriz:[[1,d],[1,1]]});
for(const matriz of [[[2,1,0],[0,2,1],[0,0,2]],[[1,0,0],[0,1,0],[0,0,1]],[[0,-1],[1,0]],[[0,0,2],[1,0,0],[0,1,0]],[[0,1,0],[0,0,1],[0,0,0]],[[1,0,0],[0,0,-1],[0,1,0]]])casos.push({tipo:'espacios-propios',matriz});
for(const expresion of ['sin(x)','cos(x)','exp(x)','sin(x)/x','(exp(x)-1)/x','(1-cos(x))/x^2','csc(x)','cot(x)','1/sin(x)^2','ln(1+x)','atan(x)','sqrt(1+x)','cbrt(1+x)','exp(sin(x))','sin(x+x^2)','cos(x^2)','exp(x)/(1-x)','ln(cos(x))','ln(sin(x)/x)','atan(x/(1+x))','atanh(x+x^2)','sinh(x)','cosh(x)','tanh(x)','sech(x)','csch(x)','coth(x)','(1+x)^(2/3)','expm1(x)','abs(-1+x)','x/(exp(x)-1)','(exp(x)-1-x)/x^2'])casos.push({tipo:'serie-elemental',expresion,orden:8,centro:0});
casos.push({tipo:'serie-elemental',expresion:'sin(x-2)/(x-2)',orden:8,centro:2});
for(const expresion of ['sin(x)/x','(exp(x)-1)/x','(1-cos(x))/x^2','ln(1+x)/x','(sqrt(1+x)-1)/x','(tan(x)-x)/x^3','(sin(x)-x)/x^3','(exp(x)-1-x-x^2/2-x^3/6-x^4/24)/x^5','sin(x)^2/x','cos(x)-1'])casos.push({tipo:'limite-elemental',expresion,direccion:'ambas'});
for(const expresion of ['csc(x)','cot(x)','1/sin(x)^2','-1/sin(x)^2'])for(const direccion of ['izquierda','derecha','ambas'])casos.push({tipo:'limite-elemental',expresion,direccion});
for(let k=1;k<=24;k++) {
  const a=`x-${k}`,b=`x^2-${k+2}`,matriz=[[a,'0'],['0',b]];
  if(k%3===0)for(const f of matriz)f.push('0');
  casos.push({tipo:'sistema-parametrico',matriz,independientes:[k%2===0?a:'1',k%4===0?b:'1'],critico:`(${a})*(${b})`});
}
for(let k=0;k<64;k++) {
  const primo=[2,3,5,7,11,13,17,251][k%8],grado=1+k%8;
  const polinomio=Array.from({length:grado+1},(_,i)=>i===grado?1:(k*7+i*i+3*i)%primo);
  casos.push({tipo:'factor-finito',primo,polinomio});
}
for(const primo of [2,3,5,7]){const polinomio=Array(primo+1).fill(0);polinomio[0]=1;polinomio[primo]=1;casos.push({tipo:'factor-finito',primo,polinomio});}
for(let k=1;k<=24;k++) {
  // (x-k)*(x²+2), square-free mod 5 for every integer k.
  casos.push({tipo:'hensel',primo:5,exponente:1+k%8,polinomio:[String(-2*k),'2',String(-k),'1']});
  casos.push({tipo:'factor',expresion:`(2*x^2+${k}*x+${k+2})*(3*x^2-${k}*x+${k+3})/7`});
}
for(const expresion of ['x^8+1','x^16+1','x^32+1','(x^2+1000003*x+1000033)*(x^2-1000037*x+1000039)','(x^3-2)*(x^3-3)*(x^2+1)','(x^2+1009)*(x^2+1013)'])casos.push({tipo:'factor',expresion});
for(const c of casos.filter(c=>c.tipo==='groebner'))for(const orden of ['grlex','grevlex'])casos.push({...c,orden});
for(const [ecuaciones,variables] of [
  [['x^2-y','x*y-1'],['x','y']],
  [['x^2+y^2-1','x-y^2'],['x','y']],
  [['x^2+y^2+z^2-9','z-x/2','y-1'],['x','y','z']],
  [['x^2-1','y^2-1'],['x','y']],
  [['x^2','x*y','y^3'],['x','y']],
  [['x+y+z','x*y+x*z+y*z','x*y*z-1'],['x','y','z']],
  [['x-y','(y-1)^4'],['x','y']],
  [['x^2+1','y^2+1'],['x','y']],
  [['x^2','y^2','z^2'],['x','y','z']],
  [['x*y-1','x'],['x','y']],
])for(const desde of ['lex','grlex','grevlex'])for(const orden of ['lex','grlex','grevlex'])
  if(desde!==orden)casos.push({tipo:'fglm',ecuaciones,variables,desde,orden});
for(let k=1;k<=12;k++)for(const expresion of [
  `(x^2+${k}*x+1)/(x^3+x+${k})^2`,
  `(x^3-${k}*x+2)/(x^4+x+${k})^3`,
  `x^2+${k}/3-(3*x^2+1)/(x^3+x+${k})^2`,
  `1/((x^2+1)^2*(x^3+x+${k})^2)`,
])casos.push({tipo:'hermite',expresion});
for(const expresion of ['0/x','7/3','x^5+1','1/(x^5+1)',
  '-9007199254740993*(3*x^2+1)/(x^3+x+1)^2',
  '-(3*x^2+1)*(2*x-1)/((x^3+x+1)^2*(2*x-1))'])casos.push({tipo:'hermite',expresion});
const r = spawnSync(process.env.LMATH_PYTHON ?? 'python', ['tools/oraculoExpansionCAS.py'], {
  cwd: raiz, input: JSON.stringify(casos), encoding: 'utf8', timeout: 120000, maxBuffer: 4 * 1024 * 1024 });
if (r.error || r.status !== 0) throw new Error(r.error?.message ?? r.stderr);
const externo = JSON.parse(r.stdout); assert.equal(externo.sympy, '1.14.0'); assert.equal(externo.resultados.length, casos.length);
const counts = {};
casos.forEach((c, i) => {
  let obtenido;
  if(c.tipo==='operacion-expresion') {
    const peticion={operacion:c.operacion,expresion:leer(c.expresion),...(c.variables?{variables:c.variables}:{}),...(c.variable?{variable:c.variable}:{})};
    const s=valor(api.operarExpresionExacta(peticion,opciones));assert(api.verificarOperacionExpresion(peticion,s,opciones));
    if(s.operacion==='expandir'||s.operacion==='agrupar')obtenido={polinomio:s.polinomio.map(t=>[[...t.exponentes],api.racionales.aTexto(t.coeficiente)])};
    else {
      obtenido={numerador:s.fraccion.numerador.map(api.racionales.aTexto),denominador:s.fraccion.denominador.map(api.racionales.aTexto)};
      const factores=f=>f?{contenido:api.racionales.aTexto(f.contenido),factores:f.factores.map(t=>[t.factor.map(api.racionales.aTexto),t.multiplicidad]).sort((a,b)=>JSON.stringify(a)<JSON.stringify(b)?-1:JSON.stringify(a)>JSON.stringify(b)?1:0)}:null;
      if(s.operacion==='factorizar')Object.assign(obtenido,{factorNumerador:factores(s.numerador),factorDenominador:factores(s.denominador)});
      if(s.operacion==='parciales')Object.assign(obtenido,{polinomio:s.parciales.polinomio.map(api.racionales.aTexto),terminos:s.parciales.terminos.map(t=>[t.numerador.map(api.racionales.aTexto),t.factor.map(api.racionales.aTexto),t.potencia]).sort((a,b)=>JSON.stringify(a)<JSON.stringify(b)?-1:JSON.stringify(a)>JSON.stringify(b)?1:0)});
    }
  } else if(c.tipo==='hermite') {
    const e=leer(c.expresion),s=valor(api.reducirHermiteRacional(e,'x',opciones));
    assert(api.verificarReduccionHermiteRacional(e,'x',s,opciones));
    const fraction=f=>({numerador:f.numerador.map(api.racionales.aTexto),denominador:f.denominador.map(api.racionales.aTexto)});
    obtenido={polinomio:s.polinomio.map(api.racionales.aTexto),racional:fraction(s.racional),resto:fraction(s.resto)};
  } else if (c.tipo === 'matriz') {
    const a = valor(api.analizarMatrizExacta(c.matriz.map(f => f.map(q)), opciones));
    obtenido = { rango: a.rango, determinante: api.racionales.aTexto(a.cuadrada.determinante),
      caracteristico: a.cuadrada.caracteristico.map(api.racionales.aTexto), inversa: a.cuadrada.inversa?.map(f => f.map(api.racionales.aTexto)) ?? null };
  } else if (c.tipo === 'groebner' || c.tipo === 'fglm') {
    const ps = valor(api.extraerPolinomiosMultivariantes(c.ecuaciones.map(leer), c.variables, opciones));
    const opt = {...opciones,orden:c.orden??'lex'};
    const g = c.tipo==='fglm' ? valor(api.cambiarOrdenGroebner(ps,c.variables,
      valor(api.calcularGroebner(ps,c.variables,{...opciones,orden:c.desde})),opt.orden,opciones))
      : valor(api.calcularGroebner(ps, c.variables, opt));
    assert(api.verificarGroebner(ps,c.variables,g,opt));
    obtenido = { base: g.base.map(p => p.map(t => [[...t.exponentes], api.racionales.aTexto(t.coeficiente)])), dimension: g.dimension };
  } else if (c.tipo === 'factor') {
    const ps = valor(api.ejecutarProveedorExacto({ operacion: 'polinomio', expresion: leer(c.expresion), variable: 'x' }, opciones));
    const f = valor(api.factorizarRacional(ps.polinomio, opciones));
    assert(api.verificarFactorizacionRacional(ps.polinomio,f,opciones));
    obtenido = { contenido: api.racionales.aTexto(f.contenido), factores: f.factores.map(f => [f.factor.map(api.racionales.aTexto), f.multiplicidad]) };
    // Python's codepoint order and JS locale collation differ for punctuation.
    obtenido.factores.sort((a,b) => JSON.stringify(a) < JSON.stringify(b) ? -1 : JSON.stringify(a) > JSON.stringify(b) ? 1 : 0);
  } else if(c.tipo==='factor-finito') {
    const s=valor(api.factorizarFinito(c.polinomio,c.primo,opciones));assert(api.verificarFactorizacionFinita(c.polinomio,c.primo,s,opciones));
    obtenido={contenido:s.contenido,factores:s.factores.map(t=>[[...t.factor],t.multiplicidad])};
  } else if(c.tipo==='hensel') {
    const f=c.polinomio.map(q),s=valor(api.levantarHensel(f,c.primo,c.exponente,opciones));assert(api.verificarHensel(f,s,opciones));
    obtenido={modulo:String(s.modulo),factores:s.factores.map(f=>f.map(t=>String(t.n)))};
  } else if (c.tipo === 'serie') {
    const s = valor(api.serieRacional({ expresion: leer(c.expresion), variable: 'x', centro: q(0), orden: c.orden }, opciones));
    obtenido = { coeficientes: s.coeficientes.map(api.racionales.aTexto) };
  } else if (c.tipo === 'suma') {
    const peticion = { expresion: leer(c.expresion), variable: 'x', inferior: BigInt(c.inferior), superior: BigInt(c.superior) };
    const s = valor(api.sumarPolinomioExacto(peticion, opciones));
    assert(api.verificarSumaPolinomica(peticion, s, opciones));
    obtenido = { antidiferencia: s.antidiferencia.polinomio.map(api.racionales.aTexto), valor: api.racionales.aTexto(s.valor) };
  } else if (c.tipo === 'recurrencia') {
    const racional = s => { const [n,d='1'] = s.split('/'); return api.racionales.rac(BigInt(n), BigInt(d)); };
    const peticion = { coeficientes: c.coeficientes.map(racional), iniciales: c.iniciales.map(racional) }, n = BigInt(c.indice);
    const s = valor(api.terminoRecurrenciaRacional(peticion, n, opciones));
    assert(api.verificarTerminoRecurrencia(peticion, n, s, opciones));
    obtenido = { numerador: s.recurrencia.numerador.map(api.racionales.aTexto), denominador: s.recurrencia.denominador.map(api.racionales.aTexto), valor: api.racionales.aTexto(s.valor) };
  } else if (c.tipo === 'edo') {
    const racional = s => { const [n,d='1'] = s.split('/'); return api.racionales.rac(BigInt(n),BigInt(d)); };
    const peticion = {a:racional(c.a),b:racional(c.b),forzamiento:c.forzamiento.map(racional),variable:'x'};
    const s=valor(api.resolverEDOLineal(peticion,opciones)); assert(api.verificarEDOLineal(peticion,s,opciones));
    obtenido={particular:s.particular.map(api.racionales.aTexto),tasa:api.racionales.aTexto(s.tasa)};
  } else if(c.tipo==='campo') {
    const polinomio=c.polinomio.map(q),raices=valor(api.ejecutarProveedorExacto({operacion:'raices',polinomio},opciones)).raices;
    const peticion={raiz:raices[raices.length-1],a:c.a.map(q),b:c.b.map(q),operacion:c.operacion},s=valor(api.operarCampoAlgebraico(peticion,opciones));
    assert(api.verificarCampoAlgebraico(peticion,s,opciones)); obtenido={polinomio:s.polinomio.map(api.racionales.aTexto)};
  } else if(c.tipo==='lineal-parametrica') {
    const extraer=texto=>valor(api.ejecutarProveedorExacto({operacion:'polinomio',expresion:leer(texto),variable:'x'},opciones)).polinomio;
    const peticion={a:extraer(c.a),b:extraer(c.b),parametro:'p',variable:'x'},s=valor(api.resolverLinealParametrica(peticion,opciones));
    assert(api.verificarLinealParametrica(peticion,s,opciones));
    obtenido={critico:s.critico.map(api.racionales.aTexto),generica:s.generica.tipo==='unica'?{tipo:'unica',numerador:s.generica.numerador.map(api.racionales.aTexto),denominador:s.generica.denominador.map(api.racionales.aTexto)}:{tipo:s.generica.tipo},excepciones:s.excepciones.map(e=>e.tipo)};
  } else if(c.tipo==='lineal-campo') {
    const raiz={polinomio:[q(-c.radicando),q(0),q(1)],a:q(Math.floor(Math.sqrt(c.radicando))),b:q(Math.floor(Math.sqrt(c.radicando))+1)};
    const A=c.matriz.map(f=>f.map(cs=>cs.map(q))),B=c.independientes.map(cs=>cs.map(q)),s=valor(api.resolverLinealAlgebraico(raiz,A,B,opciones));
    assert(api.verificarLinealAlgebraico(raiz,A,B,s,opciones));obtenido={tipo:s.tipo,rango:s.rango};
    if(s.tipo!=='incompatible'){obtenido.particular=s.particular.map(p=>p.map(api.racionales.aTexto));obtenido.baseNucleo=s.baseNucleo.map(f=>f.map(p=>p.map(api.racionales.aTexto)));}
  } else if(c.tipo==='sistema-parametrico') {
    const extraer=texto=>valor(api.ejecutarProveedorExacto({operacion:'polinomio',expresion:leer(texto),variable:'x'},opciones)).polinomio;
    const peticion={parametro:'p',variables:['x','y','z'].slice(0,c.matriz[0].length),matriz:c.matriz.map(f=>f.map(extraer)),independientes:c.independientes.map(extraer)},s=valor(api.resolverSistemaParametrico(peticion,opciones));
    assert(api.verificarSistemaParametrico(peticion,s,opciones));const g=s.generica;
    const fraccion=f=>({numerador:f.numerador.map(api.racionales.aTexto),denominador:f.denominador.map(api.racionales.aTexto)});
    const generica={tipo:g.tipo,rango:g.rango};
    if(g.tipo!=='incompatible'){generica.particular=g.particular.map(fraccion);generica.baseNucleo=g.baseNucleo.map(f=>f.map(fraccion));}
    obtenido={critico:s.critico.map(api.racionales.aTexto),generica,excepciones:s.excepciones.map(e=>({tipo:e.solucion.tipo,rango:e.solucion.rango}))};
  } else if(c.tipo==='espacios-propios') {
    const A=c.matriz.map(f=>f.map(q)),s=valor(api.espaciosPropiosRealesExactos(A,opciones));assert(api.verificarEspaciosPropiosReales(A,s,opciones));
    obtenido={multiplicidadesAlgebraicas:s.espectro.reales.map(r=>r.multiplicidadAlgebraica),dimensiones:s.espacios.map(e=>e.dimension),multiplicidadesNoReales:s.espectro.multiplicidadesNoReales,diagonalizableSobreReales:s.diagonalizableSobreReales};
  } else if(c.tipo==='serie-elemental') {
    const peticion={expresion:leer(c.expresion),variable:'x',centro:q(c.centro),orden:c.orden},s=valor(api.serieElemental(peticion,opciones));
    assert(api.verificarSerieElemental(peticion,s,opciones));obtenido={inicio:s.inicio,coeficientes:s.coeficientes.map(api.racionales.aTexto)};
  } else if(c.tipo==='limite-elemental') {
    const peticion={expresion:leer(c.expresion),variable:'x',punto:{tipo:'finito',valor:q(c.centro??0)},direccion:c.direccion},s=valor(api.limiteElemental(peticion,opciones));
    assert(api.verificarLimiteElemental(peticion,s,opciones));
    const codificar=v=>v.tipo==='finito'?{tipo:v.tipo,valor:api.racionales.aTexto(v.valor)}:v.tipo==='infinito'?v:{tipo:v.tipo,izquierda:codificar(v.izquierda),derecha:codificar(v.derecha)};
    obtenido=codificar(s.limite);
  }
  assert.deepEqual(obtenido, externo.resultados[i], `Discrepancia ${i}: ${JSON.stringify(c)}`); counts[c.tipo] = (counts[c.tipo] ?? 0) + 1;
});
const informe = { fecha: new Date().toISOString(), sympy: externo.sympy, casos: casos.length, coincidencias: casos.length, operaciones: counts,
  alcance: 'Comparación fresca exacta sobre Q, cuerpos primos y raíces reales seleccionadas: matrices, bases, factores, Hensel, reducción de Hermite frente a Horowitz–Ostrogradsky, series, sumas, recurrencias, EDO y casos paramétricos; no prueba universal ni cobertura de todo el plan.' };
fs.mkdirSync(path.join(raiz, 'tmp/cas-expansion'), { recursive: true });
fs.writeFileSync(path.join(raiz, 'tmp/cas-expansion/differential.json'), JSON.stringify(informe, null, 2) + '\n');
console.log(JSON.stringify(informe, null, 2));
