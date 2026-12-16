import {describe,test,igual,assert} from '../runner';
import {encerrarNumeroAlgebraico,verificarEncierroNumeroAlgebraico,encerrarCoordenadasAlgebraicas,
 encerrarExpresionReal,verificarEvaluacionReal,leerEntradaSimbolica,literal,consultarRelacionSupuestos,
 type PeticionNumeroAlgebraico,type OpcionesExactas,type Algebraico} from '../../src/CAS/api';
import {rac,comparar,suma,producto,negado} from '../../src/math/racional';
const opts:OpcionesExactas={reloj:()=>0,presupuesto:{bits:8192,operaciones:2000000}};
const sqrt2:Algebraico={polinomio:[rac(-2n),rac(0n),rac(1n)],a:rac(1n),b:rac(2n)};
const radical=(n:bigint,k=2,d=1n):PeticionNumeroAlgebraico=>({tipo:'radical',radicando:rac(n,d),indice:k});
function calcular(p:PeticionNumeroAlgebraico,bits=64){
 const r=encerrarNumeroAlgebraico(p,bits,opts);
 if(r.estado!=='calculado')throw new Error(`${r.estado}: ${r.motivo}`);
 assert(verificarEncierroNumeroAlgebraico(p,r.valor,opts),'comprobador independiente');
 assert(comparar(suma(r.valor.superior,negado(r.valor.inferior)),rac(1n,1n<<BigInt(bits)))<=0,'precisión absoluta');
 return r.valor;
}
describe('Raíces algebraicas con precisión declarada y rama real',()=>{
 test('raíces racionales perfectas se conservan como singletons con comprobación independiente',()=>{
  for(const [n,d,k] of [[25n,1n,2],[49n,121n,2],[-125n,343n,3],[3n**31n,5n**31n,31],[((1n<<300n)+17n)**2n,1n,2]] as const){
   const v=calcular(radical(n,k,d));igual(v.inferior.n,v.superior.n);igual(v.inferior.d,v.superior.d);
   let a=rac(1n);for(let j=0;j<k;j++)a=producto(a,v.inferior);igual(comparar(a,rac(n,d)),0);
  }
 });

 test('radicales positivos, negativos impares y raíces seleccionadas alcanzan 1024 bits',()=>{
  for(const bits of [1,64,256,1024])for(const p of [radical(2n),radical(-2n,3),radical(1n,5,7n),radical(1n,7,7n),
    {tipo:'aislada' as const,raiz:sqrt2},{tipo:'aislada' as const,raiz:{...sqrt2,a:rac(-2n),b:rac(-1n)}}]){
   const v=calcular(p,bits);assert(v.inferior.n*v.superior.n>0n,'rama seleccionada');
  }
 });
 test('raíces racionales, cero y extremos derechos exactos conservan singletons',()=>{
  for(const [p,q] of [[radical(0n),rac(0n)],[radical(8n,3),rac(2n)],[radical(-8n,3),rac(-2n)],
   [radical(3n,1,7n),rac(3n,7n)],[{tipo:'aislada',raiz:{polinomio:[rac(-1n),rac(1n)],a:rac(0n),b:rac(1n)}},rac(1n)]] as const){
   const v=calcular(p);igual(comparar(v.inferior,q),0);igual(comparar(v.superior,q),0);
  }
 });
 test('Sturm distingue el extremo izquierdo excluido de la raíz seleccionada',()=>{
  const p:PeticionNumeroAlgebraico={tipo:'aislada',raiz:{polinomio:[rac(0n),rac(-1n),rac(1n)],a:rac(0n),b:rac(2n)}};
  const v=calcular(p);igual(comparar(v.inferior,rac(1n)),0);
  assert(!verificarEncierroNumeroAlgebraico(p,{...v,inferior:rac(0n),superior:rac(0n)},opts),'no seleccionar raíz excluida');
 });
 test('raíces casi múltiples mantienen precisión absoluta sin confundir las dos ramas',()=>{
  const eps=rac(1n,1n<<201n),p=[suma(rac(1n),negado(eps)),rac(-2n),rac(1n)];
  for(const [a,b,signo] of [[rac(1n),suma(rac(1n),rac(1n,1n<<100n)),1],
    [suma(rac(1n),rac(-1n,1n<<100n)),rac(1n),-1]] as const){
   const v=calcular({tipo:'aislada',raiz:{polinomio:p,a,b}},256);
   assert(signo>0?comparar(v.inferior,rac(1n))>0:comparar(v.superior,rac(1n))<0,'separación rigurosa');
  }
 });
 test('polinomios con multiplicidad se refinan como una única raíz distinta',()=>{
  const p:PeticionNumeroAlgebraico={tipo:'aislada',raiz:{polinomio:[rac(4n),rac(0n),rac(-4n),rac(0n),rac(1n)],a:rac(1n),b:rac(2n)}};
  const v=calcular(p,256);assert(comparar(producto(v.inferior,v.inferior),rac(2n))<=0,'cota inferior');
  assert(comparar(producto(v.superior,v.superior),rac(2n))>=0,'cota superior');
 });
 test('certificados alterados, rama cambiada, precisión falsa y fuente distinta se rechazan',()=>{
  const p=radical(2n),v=calcular(p);
  for(const falso of [{...v,inferior:v.superior,superior:v.inferior},{...v,inferior:rac(1n),superior:rac(1n)},
   {...v,inferior:negado(v.superior),superior:negado(v.inferior)},{...v,bitsAbsolutos:1024}])
   assert(!verificarEncierroNumeroAlgebraico(p,falso,opts),'no aceptar encierro falso');
  assert(!verificarEncierroNumeroAlgebraico(radical(3n),v,opts),'vincular a radicando');
  assert(!verificarEncierroNumeroAlgebraico({tipo:'aislada',raiz:{...sqrt2,a:rac(-2n),b:rac(-1n)}},v,opts),'vincular a aislamiento');
 });
 test('aislamientos inválidos, índices y dominios se rechazan antes de entregar números',()=>{
  for(const p of [radical(-2n),radical(2n,0),radical(2n,1.5),
   {tipo:'aislada' as const,raiz:{...sqrt2,a:rac(-2n),b:rac(2n)}},
   {tipo:'aislada' as const,raiz:{...sqrt2,a:rac(2n),b:rac(2n)}},
   {tipo:'aislada' as const,raiz:{polinomio:[rac(1n)],a:rac(0n),b:rac(1n)}}])
   igual(encerrarNumeroAlgebraico(p,64,opts).estado,'entrada-invalida');
  for(const bits of [0,1025,NaN,1.5])igual(encerrarNumeroAlgebraico(radical(2n),bits,opts).estado,'entrada-invalida');
 });
 test('límites, reloj y cancelación preservan estados tipados y no devuelven intervalos parciales',()=>{
  for(const presupuesto of [{operaciones:0},{bits:16},{celdas:0},{grado:1}])
   igual(encerrarNumeroAlgebraico(radical(2n),64,{...opts,presupuesto}).estado,'presupuesto');
  igual(encerrarNumeroAlgebraico(radical(2n),64,{cancelado:()=>true}).estado,'cancelado');
  let pasos=0;igual(encerrarNumeroAlgebraico(radical(2n),1024,{...opts,cancelado:()=>++pasos>100}).estado,'cancelado');
  const v=calcular(radical(2n));assert(!verificarEncierroNumeroAlgebraico(radical(2n),v,{cancelado:()=>true}),'checker cancelado');
 });
 test('coordenadas amplificadas comparten el refinador y cumplen su propia anchura',()=>{
  const r=encerrarCoordenadasAlgebraicas(sqrt2,[[rac(0n),rac(10n**40n)],[rac(0n),rac(0n),rac(1n)]],32,opts);
  if(r.estado!=='calculado')throw new Error(r.motivo);
  for(const q of r.valor.coordenadas)assert(comparar(suma(q.superior,negado(q.inferior)),rac(1n,10n**32n))<=0,'anchura de cada coordenada');
 });
 test('evaluador real compone raíces, phi y logaritmos con ramas explícitas',()=>{
  for(const bits of [64,256,1024])for(const s of ['sqrt(2)','cbrt(-2)','nthRoot(2,5)','sqrt(pi)',
    'sqrt(ln(2))','ln(sqrt(2))','exp(cbrt(-2))','phi','1/(sqrt(2)-1)']){
   const p={dominio:'real' as const,expresion:leerEntradaSimbolica(s,'matematico')!.expresion,bitsAbsolutos:bits};
   const r=encerrarExpresionReal(p,opts);if(r.estado!=='calculado')throw new Error(`${s},${bits}: ${r.estado}: ${r.motivo}`);
   assert(verificarEvaluacionReal(p,r.valor,opts),s);
  }
 });
 test('árbol de raíces rechaza testigos sobrantes, ausentes y vinculados a otra fuente',()=>{
  const expresion=leerEntradaSimbolica('sqrt(2)','matematico')!.expresion;
  const p={dominio:'real' as const,expresion,bitsAbsolutos:64},r=encerrarExpresionReal(p,opts);
  if(r.estado!=='calculado')throw new Error(r.motivo);
  const v=r.valor,c=v.certificado,w=c.algebraicos[0];assert(!!w,'testigo de raíz');
  for(const algebraicos of [[],[w,w],[{...w,inferior:rac(1n),superior:rac(1n)}],[{...w,bitsAbsolutos:1024}]])
    assert(!verificarEvaluacionReal(p,{...v,certificado:{...c,algebraicos}},opts),'replay no acepta testigo adulterado');
  assert(!verificarEvaluacionReal({...p,expresion:leerEntradaSimbolica('sqrt(3)','matematico')!.expresion},v,opts),'radicando cambiado');
 });
 test('literal algebraico general conserva polinomio e intervalo al verificar y comparar',()=>{
  const e=literal({clase:'algebraico',valor:sqrt2}),p={dominio:'real' as const,expresion:e,bitsAbsolutos:128};
  const r=encerrarExpresionReal(p,opts);if(r.estado!=='calculado')throw new Error(r.motivo);
  assert(verificarEvaluacionReal(p,r.valor,opts),'literal');
  const negativo=literal({clase:'algebraico',valor:{...sqrt2,a:rac(-2n),b:rac(-1n)}});
  assert(!verificarEvaluacionReal({...p,expresion:negativo},r.valor,opts),'fuente cambiada');
  const contexto={uso:'presentar' as const,variable:'x',supuestos:[]};
  igual(consultarRelacionSupuestos(e,'>',leerEntradaSimbolica('7/5','matematico')!.expresion,contexto,opts),'demostrado');
 });
 test('raíces pares inválidas sobreviven al producto por cero y a potencias cero',()=>{
  for(const s of ['sqrt(-pi)','nthRoot(-2,4)','0*sqrt(-2)','sqrt(-2)^0','nthRoot(2,0)','nthRoot(2,1/2)']){
   const r=encerrarExpresionReal({dominio:'real',expresion:leerEntradaSimbolica(s,'matematico')!.expresion,bitsAbsolutos:64},opts);
   assert(r.estado==='no-soportado'||r.estado==='presupuesto',`${s}: ${r.estado}`);
  }
 });
});
