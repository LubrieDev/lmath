import {describe,test,igual,assert} from '../runner';
import {encerrarSenoCoseno,verificarEncierroSenoCoseno,encerrarExpresionReal,verificarEvaluacionReal,
 leerEntradaSimbolica,consultarRelacionSupuestos,simplificarElementalTexto,verificarTrayectoria,
 type PeticionEvaluacionReal,type OpcionesExactas} from '../../src/CAS/api';
import {rac,comparar,suma,negado} from '../../src/math/racional';
const opts:OpcionesExactas={reloj:()=>0,presupuesto:{bits:8192,operaciones:2000000}};
const leer=(s:string)=>leerEntradaSimbolica(s,'matematico')!.expresion;
const pedir=(s:string,bits=64):PeticionEvaluacionReal=>({dominio:'real',expresion:leer(s),bitsAbsolutos:bits});
function calcular(s:string,bits=64){const p=pedir(s,bits),r=encerrarExpresionReal(p,opts);if(r.estado!=='calculado')throw new Error(`${s},${bits}: ${r.estado}: ${r.motivo}`);assert(verificarEvaluacionReal(p,r.valor,opts),'replay original');return r.valor;}
describe('Encierros trigonométricos reales y polos',()=>{
 test('seno y coseno racionales cumplen 1..1024 bits incluso con ángulos grandes y diminutos',()=>{
  for(const q of [rac(0n),rac(1n,3n),rac(-7n,2n),rac(1n<<100n),rac(1n,1n<<100n)])for(const bits of [1,64,256,1024]) {
   const r=encerrarSenoCoseno(q,bits,opts);if(r.estado!=='calculado')throw new Error(r.motivo);
   assert(verificarEncierroSenoCoseno(q,r.valor,opts),'Horner independiente');
   for(const v of [r.valor.seno,r.valor.coseno])assert(comparar(suma(v.superior,negado(v.inferior)),rac(1n,1n<<BigInt(bits)))<=0,'anchura absoluta');
  }
 });
 test('paridad, rama de coseno y cero exacto se conservan sin usar Math.sin/cos',()=>{
  for(const q of [rac(1n,3n),rac(17n),rac(1n<<100n)]) {
   const a=encerrarSenoCoseno(q,128,opts),b=encerrarSenoCoseno(negado(q),128,opts);
   if(a.estado!=='calculado'||b.estado!=='calculado')throw new Error('estado');
   igual(comparar(a.valor.seno.inferior,negado(b.valor.seno.superior)),0);
   igual(comparar(a.valor.coseno.inferior,b.valor.coseno.inferior),0);
   igual(comparar(a.valor.coseno.superior,b.valor.coseno.superior),0);
  }
  const r=encerrarSenoCoseno(rac(0n),1024,opts);if(r.estado!=='calculado')throw new Error(r.motivo);
  igual(r.valor.seno.inferior.n,0n);igual(r.valor.seno.superior.n,0n);
  igual(r.valor.coseno.inferior.n,1n);igual(r.valor.coseno.superior.n,1n);
  assert(verificarEncierroSenoCoseno(rac(0n),r.valor,{reloj:()=>0,presupuesto:{bits:16}}),'valor exacto sin fabricar tolerancia gigante');
  assert(Object.isFrozen(r.valor.seno.inferior)&&Object.isFrozen(r.valor.coseno.superior),'extremos privados inmutables');
 });
 test('testigos falsos de fuente, términos, reducción, signo, precisión y componentes se rechazan',()=>{
  const q=rac(7n,3n),r=encerrarSenoCoseno(q,64,opts);if(r.estado!=='calculado')throw new Error(r.motivo);const v=r.valor;
  for(const falso of [{...v,bitsAbsolutos:1024},{...v,seno:v.coseno,coseno:v.seno},
   {...v,certificado:{...v.certificado,terminos:0}},{...v,certificado:{...v.certificado,reducciones:v.certificado.reducciones+1}},
   {...v,seno:{inferior:rac(0n),superior:rac(0n)}},{...v,seno:{inferior:v.seno.superior,superior:v.seno.inferior}}])
   assert(!verificarEncierroSenoCoseno(q,falso,opts),'testigo falso');
  assert(!verificarEncierroSenoCoseno(rac(8n,3n),v,opts),'otra fuente');
 });
 test('presupuestos, precisión y cancelación producen estados tipados',()=>{
  for(const bits of [0,1025,NaN,1.5])igual(encerrarSenoCoseno(rac(1n),bits,opts).estado,'entrada-invalida');
  for(const presupuesto of [{bits:16},{operaciones:0},{celdas:0}])igual(encerrarSenoCoseno(rac(1n),64,{...opts,presupuesto}).estado,'presupuesto');
  igual(encerrarSenoCoseno(rac(1n),64,{cancelado:()=>true}).estado,'cancelado');
  let pasos=0;igual(encerrarSenoCoseno(rac(1n<<100n),1024,{...opts,cancelado:()=>++pasos>100}).estado,'cancelado');
 });
 test('seis funciones trigonométricas componen argumentos algebraicos y transcendentes',()=>{
  for(const bits of [64,256,1024])for(const s of ['sin(1)','cos(1)','tan(1)','cot(1)','sec(1)','csc(1)',
    'sin(sqrt(2))','cos(ln(2))','tan(pi/4)','sin(exp(1))','ln(sin(1))','sqrt(cos(1))','sin(cos(1))'])calcular(s,bits);
  for(const s of ['sin(pi/2+exp(ln(2))-2)','cos(exp(ln(2))-2)'])igual(comparar(calcular(s).superior,rac(1n)),0,'máximo en intervalo que cruza el punto estacionario');
 });
 test('cuartos de vuelta exactos mantienen valores racionales y detectan polos reales',()=>{
  for(const [s,n] of [['sin(pi)',0n],['cos(pi)',-1n],['sin(pi/2)',1n],['cos(pi/2)',0n],
    ['sin(-1000003*pi/2)',1n],['tan(pi)',0n],['cot(pi/2)',0n],['sec(pi)',-1n],['csc(pi/2)',1n],['sin(pi-pi)',0n]] as const){
   const v=calcular(s,1024);igual(v.inferior.n,n);igual(v.superior.n,n);igual(v.inferior.d,1n);
  }
  for(const s of ['tan(pi/2)','sec(3*pi/2)','cot(pi)','csc(0)','0*tan(pi/2)','tan(pi/2)^0',
    'ln(sin(pi))','cos(pi+0*ln(-1))','sin(pi/2+0*ln(-1))'])
   igual(encerrarExpresionReal(pedir(s),opts).estado,'no-soportado',s);
 });
 test('denominadores próximos a polos refinan y no se confunden con cero',()=>{
  for(const s of ['tan(pi/2-2^-100)','cot(2^-100)','csc(2^-100)','sec(pi/2-2^-100)']) {
   const v=calcular(s,128);assert(v.bitsTrabajo>144,'refinamiento real');assert(v.inferior.n>0n,'rama positiva');
  }
  for(const s of ['tan(pi/2+2^-100)','sec(pi/2+2^-100)','cot(-2^-100)','csc(-2^-100)']) {
   const v=calcular(s,128);assert(v.bitsTrabajo>144,'refinamiento real');assert(v.superior.n<0n,'rama negativa');
  }
 });
 test('solape trigonométrico no demuestra identidades ni borra huecos',()=>{
  const contexto={uso:'presentar' as const,variable:'x',supuestos:[]};
  igual(consultarRelacionSupuestos(leer('sin(ln(2))'),'>',leer('1/2'),contexto,opts),'demostrado');
  igual(consultarRelacionSupuestos(leer('sin(ln(2))'),'<',leer('1/2'),contexto,opts),'refutado');
  igual(consultarRelacionSupuestos(leer('sin(1)'), '=',leer('cos(pi/2-1)'),contexto,opts),'desconocido');
  igual(consultarRelacionSupuestos(leer('0*tan(pi/2)'), '=',leer('0'),contexto,opts),'desconocido');
 });
 test('árbol composicional rechaza testigos trigonométricos sobrantes y alterados',()=>{
  const p=pedir('sin(ln(2))'),r=encerrarExpresionReal(p,opts);if(r.estado!=='calculado')throw new Error(r.motivo);
  const v=r.valor,c=v.certificado,w=c.trigonometricos[0];assert(!!w,'testigo');
  for(const trigonometricos of [[],[w,w],[{...w,argumento:rac(99n)}]])
   assert(!verificarEvaluacionReal(p,{...v,certificado:{...c,trigonometricos}},opts),'testigo falso');
 });
 test('simplificación productiva conserva seno y logaritmo exactos y comprueba la trayectoria',()=>{
  const s='abs(sin(ln(2))-1/2)',r=simplificarElementalTexto(s,{reloj:()=>0});
  assert(r.estado==='verificada',r.estado==='verificada'?r.texto:r.motivo);
  if(r.estado==='verificada') {assert(!r.texto.includes('abs')&&r.texto.includes('sin')&&r.texto.includes('log'),r.texto);
   assert(verificarTrayectoria(leer(s),r.trayectoria,{uso:'presentar',variable:'x',supuestos:[]}),'trayectoria');}
 });
});
