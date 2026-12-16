const { buildSync } = require('esbuild');
const Module = require('node:module');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const raiz = path.resolve(__dirname, '..'), archivo = path.join(raiz, 'tmp/cas-expansion/advanced-api.cjs');
const b = buildSync({ absWorkingDir: raiz, entryPoints: ['src/CAS/api.ts'], bundle: true, platform: 'node', format: 'cjs', write: false });
const m = new Module(archivo, module); m.filename = archivo; m.paths = module.paths; m._compile(b.outputFiles[0].text, archivo); const api = m.exports;
const leer = s => { const r = api.leerEntradaSimbolica(s, 'matematico'); if (!r) throw new Error(s); return r.expresion; };
const q = n => api.racionales.rac(BigInt(n));
const pruebas = [];
pruebas.push({nombre:'derivada-compuesta-certificada',trabajo:{tipo:'derivada-general',expresion:leer('exp(sin(x))*log(1+x^2,e)'),variable:'x',orden:1}});
pruebas.push({nombre:'derivada-orden-doce',trabajo:{tipo:'derivada-general',expresion:leer('sin(x)'),variable:'x',orden:12}});
pruebas.push({nombre:'segunda-derivada-indice-variable',trabajo:{tipo:'derivada-general',expresion:leer('nthRoot(x,2+x)'),variable:'x',orden:2}});
pruebas.push({nombre:'gradiente-certificado-3D',trabajo:{tipo:'gradiente-general',expresion:leer('sin(x*y)+z^2'),variables:['x','y','z']}});
pruebas.push({nombre:'jacobiano-certificado-2x3',trabajo:{tipo:'jacobiano-general',expresiones:[leer('sin(x*y)'),leer('exp(z)+x')],variables:['x','y','z']}});
pruebas.push({nombre:'hessiano-certificado-3x3',trabajo:{tipo:'hessiano-general',expresion:leer('sin(x*y)+z^2+exp(z)'),variables:['x','y','z']}});
pruebas.push({nombre:'segunda-derivada-implicita',trabajo:{tipo:'derivada-implicita',expresion:leer('x^2+y^2-1'),independiente:'x',dependiente:'y',orden:2}});
const contexto={uso:'presentar',variable:'x',supuestos:[]};
for(const [nombre,texto] of [['identidad-hiperbolica','cosh(x)^2-sinh(x)^2'],['composicion-exp-log-con-agujero','ln(exp(1/x))'],['notable-acos-cero','acos(0)']])
  pruebas.push({nombre,trabajo:{tipo:'buscar',expresion:leer(texto),contexto}});
pruebas.push({nombre:'expandir-polinomio-3-variables',trabajo:{tipo:'operacion-expresion',peticion:{operacion:'expandir',expresion:leer('(x+y+z)^4'),variables:['x','y','z']}}});
pruebas.push({nombre:'agrupar-polinomio-en-x',trabajo:{tipo:'operacion-expresion',peticion:{operacion:'agrupar',expresion:leer('(x+y+z)^4'),variables:['x','y','z'],variable:'x'}}});
pruebas.push({nombre:'cancelar-racional-con-agujero',trabajo:{tipo:'operacion-expresion',peticion:{operacion:'cancelar',expresion:leer('(x^2-1)/(x-1)'),variable:'x'}}});
pruebas.push({nombre:'factorizar-fraccion-racional',trabajo:{tipo:'operacion-expresion',peticion:{operacion:'factorizar',expresion:leer('(x^4+5*x^2+4)/(x^2-2*x+1)'),variable:'x'}}});
pruebas.push({nombre:'parciales-uno-sobre-x5-mas-1',trabajo:{tipo:'operacion-expresion',peticion:{operacion:'parciales',expresion:leer('1/(x^5+1)'),variable:'x'}}});
pruebas.push({nombre:'factor-finito-F5-grado-8',trabajo:{tipo:'factor-finito',polinomio:[1,0,0,0,0,0,0,0,1],primo:5}});
pruebas.push({nombre:'hensel-multifactor-3e8',trabajo:{tipo:'hensel',polinomio:[q(-1),q(0),q(0),q(0),q(1)],primo:3,exponente:8}});
pruebas.push({nombre:'factor-racional-coeficientes-grandes',trabajo:{tipo:'factor-racional',polinomio:[1000033n*1000039n,1000003n*1000039n-1000037n*1000033n,1000033n+1000039n-1000003n*1000037n,-34n,1n].map(n=>api.racionales.rac(n))}});
for (const n of [3, 5, 8]) {
  const matriz = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => q(i === j ? 2 * n : (i + j) % 3 - 1)));
  pruebas.push({ nombre: `matriz-simetrica-${n}`, trabajo: { tipo: 'matriz-exacta', matriz } });
}
for (const [nombre, variables, expresiones] of [
  ['eliminacion-curvas', ['x','y'], ['x^2+y^2-1','x-y^2']],
  ['esfera-y-planos', ['x','y','z'], ['x^2+y^2+z^2-9','z-x/2','y-1']],
  ['ciclico-3', ['x','y','z'], ['x+y+z','x*y+x*z+y*z','x*y*z-1']],
]) pruebas.push({ nombre, trabajo: { tipo: 'sistema-polinomico', variables, ecuaciones: expresiones.map(leer) } });
pruebas.push({ nombre: 'desigualdad-con-agujero', trabajo: { tipo: 'relacion-racional', peticion: { expresion: leer('(x^2-1)/(x-1)'), variable: 'x', operador: '>=' } } });
pruebas.push({ nombre: 'raices-cercanas', trabajo: { tipo: 'relacion-racional', peticion: { expresion: leer('(x-1)*(x-1.000000000001)'), variable: 'x', operador: '>' } } });
pruebas.push({ nombre: 'cuadratica-con-minimos-planos', trabajo: { tipo: 'cuadratica-exacta', expresion: leer('(x-y)^2+2*(z-1)^2'), variables: ['x','y','z'] } });
pruebas.push({nombre:'suma-hasta-10e30',trabajo:{tipo:'suma-polinomica',peticion:{expresion:leer('x^12/3-2*x+1/5'),variable:'x',inferior:1n,superior:10n**30n}}});
pruebas.push({nombre:'fibonacci-1000',trabajo:{tipo:'termino-recurrencia',peticion:{coeficientes:[q(1),q(1)],iniciales:[q(0),q(1)]},indice:1000n}});
pruebas.push({nombre:'periodica-indice-100-bits',trabajo:{tipo:'termino-recurrencia',peticion:{coeficientes:[q(0),q(1)],iniciales:[q(3),q(-2)]},indice:(1n<<100n)+1n}});
pruebas.push({nombre:'edo-lineal-con-inicial',trabajo:{tipo:'edo-lineal',peticion:{a:q(2),b:q(3),forzamiento:[q(1),q(-2),q(3),q(0),q(4)],variable:'x',inicial:{punto:q(2),valor:q(5)}}}});
pruebas.push({nombre:'lineal-parametrica-excepciones',trabajo:{tipo:'lineal-parametrica',peticion:{a:[q(-1),q(0),q(1)],b:[q(-1),q(1)],parametro:'p',variable:'x'}}});
pruebas.push({nombre:'lineal-sobre-raiz-2',trabajo:{tipo:'lineal-algebraica',raiz:{polinomio:[q(-2),q(0),q(1)],a:q(1),b:q(2)},matriz:[[[q(0),q(1)],[q(1)]],[[q(1)],[q(0),q(1)]]],independientes:[[q(2),q(1)],[q(1),q(2)]]}});
pruebas.push({nombre:'autovectores-algebraicos',trabajo:{tipo:'espacios-propios-reales',matriz:[[q(0),q(2)],[q(1),q(0)]]}});
pruebas.push({nombre:'sistema-parametrico-3-incognitas',trabajo:{tipo:'sistema-parametrico',peticion:{parametro:'p',variables:['x','y','z'],matriz:[[[q(-2),q(0),q(1)],[q(1)],[]],[[],[q(-2),q(0),q(1)],[]]],independientes:[[],[]]}}});
pruebas.push({nombre:'serie-elemental-compuesta',trabajo:{tipo:'serie-elemental',peticion:{expresion:leer('exp(sin(x))'),variable:'x',centro:q(0),orden:8}}});
pruebas.push({nombre:'limite-cancelacion-orden-5',trabajo:{tipo:'limite-elemental',peticion:{expresion:leer('(exp(x)-1-x-x^2/2-x^3/6-x^4/24)/x^5'),variable:'x',punto:{tipo:'finito',valor:q(0)},direccion:'ambas'}}});
const resultados = pruebas.map(({ nombre, trabajo }) => {
  // Sin caché: todos los pases incluyen generación, verificación y clone.
  const motor = new api.MotorTrabajosSimbolicos({ entradas: 0, bytes: 0 });
  const ejecutar = () => { const t = performance.now(), r = motor.ejecutar(trabajo, 2000), ms = performance.now() - t;
    if (r.estado !== 'terminado' || (trabajo.tipo==='buscar' ? r.valor.parada!=='agotado' : !['calculado','demostrada'].includes(r.valor.estado))) throw new Error(`${nombre}: ${JSON.stringify(r,(_,v)=>typeof v==='bigint'?String(v):v)}`);
    return { ms, datos: r.bytesDatos, operacionesGenerador: r.valor.estadisticas?.operaciones ?? null }; };
  const frio = ejecutar(); for (let i = 0; i < 2; i++) ejecutar();
  const muestras = Array.from({ length: 7 }, ejecutar).map(r => r.ms).sort((a,b) => a-b);
  return { nombre, frioMs: frio.ms, p50Ms: muestras[3], p95Ms: muestras[6], bytesDatos: frio.datos, operacionesGenerador: frio.operacionesGenerador };
});
const informe = { fecha: new Date().toISOString(), node: process.version, plataforma: process.platform,
  cpu: os.cpus()[0]?.model, cache: false, repeticiones: 7, calentamientos: 2, resultados,
  memoriaFinalProceso: process.memoryUsage(), alcance: 'Tiempo del executor con generación y verificación; las operaciones del valor corresponden al instante anterior al verificador y el heap es una instantánea del proceso.' };
fs.mkdirSync(path.join(raiz, 'tmp/cas-expansion'), { recursive: true });
fs.writeFileSync(path.join(raiz, 'tmp/cas-expansion/advanced-performance.json'), JSON.stringify(informe, null, 2) + '\n');
console.table(resultados); console.log('tmp/cas-expansion/advanced-performance.json');
