import { separarParametros, sustituirParametros } from '../src/engine/parsing/parametros';
import { etiquetaIntegral, cuerpoAreaLatexExacto } from '../src/host/analysis/areaIntegral';
import { integralOperadorLatex, integralPrimitivaLatex } from '../src/CAS/api-legado';

// Mide cálculo puro, sin atribuir estos tiempos a FPS o a un Obsidian abierto.
const bloque=String.raw`\int_{A}^{B}Cx^{D}\,dx`+'\nA=1\nB=2\nC=0.8\nD=2';
const { source, parametros }=separarParametros(bloque,new Set(['x','y']));
const fuente=(a:number,b:number,c:number,d:number)=>sustituirParametros(source,parametros,
  new Map([['A',a],['B',b],['C',c],['D',d]]));
function medir(nombre:string, casos:string[], ejecutar:(s:string)=>unknown): void {
  const tiempos=casos.map(s=>{const inicio=performance.now(); ejecutar(s); return performance.now()-inicio;}).sort((a,b)=>a-b);
  const redondear=(n:number)=>Math.round(n*100)/100;
  process.stdout.write(JSON.stringify({fase:nombre,muestras:tiempos.length,
    medianaMs:redondear(tiempos[Math.floor(tiempos.length/2)]),
    p95Ms:redondear(tiempos[Math.min(tiempos.length-1,Math.floor(tiempos.length*.95))]),
    maxMs:redondear(tiempos[tiempos.length-1])})+'\n');
}
// Estados distintos para medir trabajo nuevo, no solo aciertos de caché.
medir('interactiva',Array.from({length:240},(_,i)=>fuente((i-120)/100,2,100,2)),s=>etiquetaIntegral(s,true));
medir('final',Array.from({length:24},(_,i)=>fuente(.17+i/100,2.53,100,Number((.37+i*.13).toFixed(2)))),s=>{
  integralOperadorLatex(s);
  const valor=cuerpoAreaLatexExacto(s);
  if(valor.cuerpo!==null) integralPrimitivaLatex(s);
});
