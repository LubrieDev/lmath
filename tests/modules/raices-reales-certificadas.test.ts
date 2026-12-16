import {describe,test,assert as exigir,igual} from "../runner";
import {leerEntradaSimbolica,encerrarEnIntervaloReal,verificarEvaluacionIntervaloReal,encerrarExpresionReal,
  resolverRaicesReales,verificarRaicesReales,presentarRaicesReales,resolverRaicesTexto,type PeticionRaicesReales,type BusquedaRaicesReales,type OpcionesExactas} from "../../src/CAS/api";
import {lineasResumen} from "../../src/host/analysis/lineasAnalisis";
import {fijarIdioma} from "../../src/i18n";
import {rac,aNumero,comparar,suma,negado} from "../../src/math/racional";
const leer=(s:string)=>leerEntradaSimbolica(s,"matematico")!.expresion;
const assert=(c:boolean,m="condición matemática verificada"):void=>exigir(c,m);
const i=(a:number,b:number)=>({inferior:rac(BigInt(a)),superior:rac(BigInt(b))});
const o:OpcionesExactas={reloj:()=>0,presupuesto:{bits:8192,operaciones:2000000}};
const pedir=(s:string,a=-2,b=2,bitsAbsolutos=64):PeticionRaicesReales=>({dominio:"real",expresion:leer(s),variable:"x",intervalo:i(a,b),bitsAbsolutos});
const calcular=(p:PeticionRaicesReales):BusquedaRaicesReales=>{
  const r=resolverRaicesReales(p,o);assert(r.estado==="calculado",r.estado==="calculado"?"":r.motivo);
  if(r.estado!=="calculado")throw new Error(r.motivo);assert(verificarRaicesReales(p,r.valor,o),"prueba independiente");return r.valor;
};
describe("Rangos y raíces reales con certificados",()=>{
  test("símbolos libres y sintaxis no admitida no se convierten en celdas parciales",()=>{
    for(const s of ["exp(x)-a","0*floor(x)+sin(x)"])
      igual(resolverRaicesReales(pedir(s),o).estado,"no-soportado",s);
    igual(resolverRaicesReales({...pedir("x"),expresion:null} as unknown as PeticionRaicesReales,o).estado,"entrada-invalida");
    const v=calcular({...pedir("1/sin(x)"),profundidad:0,regiones:1});igual(v.completitud,"parcial","un corte de dominio conserva estado parcial");
  });
  test("el rango de una variable no es una constante ni precisión final",()=>{
    const p={dominio:"real" as const,expresion:leer("x^2"),variable:"x",intervalo:i(-2,3),bitsTrabajo:64};
    const r=encerrarEnIntervaloReal(p,o);assert(r.estado==="calculado");if(r.estado!=="calculado")return;
    igual(r.valor.inferior.n,0n);igual(r.valor.superior.n,9n);assert(verificarEvaluacionIntervaloReal(p,r.valor,o));
    assert(!verificarEvaluacionIntervaloReal({...p,intervalo:i(-2,4)},r.valor,o),"el certificado queda ligado al intervalo");
    igual(encerrarExpresionReal({dominio:"real",expresion:p.expresion,bitsAbsolutos:64},o).estado,"no-soportado");
    const falso={...structuredClone(r.valor),superior:rac(8n)};assert(!verificarEvaluacionIntervaloReal(p,falso,o));
  });
  test("el rango visita dominios antes de cancelaciones y respeta cortes",()=>{
    for(const s of ["1/x","0/x","x/x","0*ln(x)","ln(x)^0","sqrt(x)","atan2(x,-1)"])
      igual(encerrarEnIntervaloReal({dominio:"real",expresion:leer(s),variable:"x",intervalo:i(-1,1),bitsTrabajo:64},o).estado,"no-soportado",s);
    for(const s of ["sin(x)","cos(x)","exp(x)","atan2(x,1)","cosh(x)"]){
      const r=encerrarEnIntervaloReal({dominio:"real",expresion:leer(s),variable:"x",intervalo:i(-1,1),bitsTrabajo:64},o);assert(r.estado==="calculado",s);
      if(r.estado==="calculado")for(const x of [-1,-.5,0,.5,1]){
        const y=s==="sin(x)"?Math.sin(x):s==="cos(x)"?Math.cos(x):s==="exp(x)"?Math.exp(x):s==="cosh(x)"?Math.cosh(x):Math.atan2(x,1);
        assert(aNumero(r.valor.inferior)<=y+1e-15&&aNumero(r.valor.superior)>=y-1e-15,s);
      }
    }
  });
  test("raíces trascendentes: existencia, unicidad, anchura y residuo separados",()=>{
    for(const [s,a,b,x] of [["exp(x)-2",0,1,Math.log(2)],["cos(x)-x",0,1,.7390851332151607],["ln(x)-1",1,4,Math.E],["atan(x)-1",1,2,Math.tan(1)]] as const){
      const p=pedir(s,a,b),v=calcular(p);igual(v.metodo,"intervalos-monotonia");igual(v.completitud,"completa-en-intervalo");igual(v.raices.length,1);
      const a0=v.raices[0];assert(aNumero(a0.inferior)<=x+1e-15&&aNumero(a0.superior)>=x-1e-15,s);
      assert(comparar(suma(a0.superior,negado(a0.inferior)),rac(1n,1n<<64n))<=0,s);
      if(v.metodo==="intervalos-monotonia")for(const r of v.regiones)if(r.tipo==="raiz-unica"){
        igual(r.multiplicidad,1);assert(r.residual.inferior.n<=0n&&r.residual.superior.n>=0n,"el residuo encierra cero");
      }
    }
  });
  test("la búsqueda solo afirma completitud dentro del intervalo solicitado",()=>{
    const v=calcular(pedir("sin(x)",-4,4,32));igual(v.completitud,"completa-en-intervalo");igual(v.raices.length,3);
    assert(v.raices.some(a=>!a.inferior.n&&!a.superior.n),"raíz compartida por dos celdas, una sola vez");
    const u=calcular(pedir("sin(x)",1,2,32));igual(u.completitud,"completa-en-intervalo");igual(u.raices.length,0);
    igual(u.alcance,"intervalo-cerrado-solicitado");
  });
  test("Sturm conserva raíces múltiples, casi coincidentes y agujeros originales",()=>{
    for(const [s,n,ms] of [["(x-1)^2",1,[2]],["x^2*(x-1)^3",2,[2,3]],["(x^2-2)^2",2,[2,2]],["(x-1)^2/(x-1)",0,[]],["(x-1)^2/(x+1)",1,[2]]] as const){
      const v=calcular(pedir(s));igual(v.metodo,"racional-sturm");igual(v.raices.length,n,s);
      if(v.metodo==="racional-sturm")v.refinadas.forEach((r,k)=>igual(r.multiplicidad,ms[k],s));
    }
    const v=calcular(pedir("(x-1)*(x-1-2^-80)",0,2,128));igual(v.raices.length,2);
    assert(comparar(v.raices[0].superior,v.raices[1].inferior)<0,"raíces próximas separadas");
  });
  test("familias periódicas prueban cobertura y multiplicidad sin agotar la ruta productiva",()=>{
    for(const [s,n,m] of [["sin(x)",7,1],["cos(x)",6,1],["sin(x)^2",7,2],["-3*cos(-2*x+1/3)^3",12,3]] as const) {
      const p=pedir(s,-10,10,128),v=calcular(p);igual(v.metodo,"periodica-elemental");igual(v.raices.length,n,s);
      if(v.metodo!=="periodica-elemental")return;igual(v.multiplicidad,m);igual(v.completitud,"completa-en-intervalo");
      v.indices.forEach((k,j)=>igual(k,v.primero+BigInt(j),"índices consecutivos"));
      const r=resolverRaicesTexto(s);assert(r.estado==="calculado",s);if(r.estado==="calculado")igual(r.valor.raices.length,n);
    }
    igual(calcular(pedir("sin(x)",0,0)).raices.length,1);
    igual(calcular(pedir("cos(x)",0,0)).raices.length,0);
    const p={...pedir("sin(x+1/3)^4"),intervalo:{inferior:rac(-1n,3n),superior:rac(-1n,3n)},bitsRelativos:128};
    const v=calcular(p);igual(v.raices.length,1);igual(v.raices[0].inferior.n,-1n);igual(v.raices[0].inferior.d,3n);
    const agujero=calcular({...pedir("sin(x/(x-1)*(x-1))"),profundidad:2,regiones:4});
    assert(agujero.metodo!=="periodica-elemental","un argumento cancelado conserva su agujero");igual(agujero.completitud,"parcial");
  });
  test("las pruebas periódicas rechazan índices omitidos, vecinos falsos y precisión alterada",()=>{
    const p=pedir("sin(2*x+1/3)^2",-10,10),v=calcular(p);assert(v.metodo==="periodica-elemental");if(v.metodo!=="periodica-elemental")return;
    for(const f of [(u:any)=>u.multiplicidad=1,(u:any)=>u.funcion="cos",(u:any)=>u.primero++,
      (u:any)=>u.indices[1]++,(u:any)=>{u.indices.pop();u.raices.pop();},(u:any)=>u.anterior=i(-10,-10),
      (u:any)=>u.posterior=i(10,10),(u:any)=>u.pi.inferior=rac(3n),
      (u:any)=>u.raices[0]=i(-10,10),(u:any)=>u.anterior=null]) {
      const u=structuredClone(v);f(u);assert(!verificarRaicesReales(p,u,o),"rechazo independiente de familia alterada");
    }
    assert(!verificarRaicesReales(pedir("sin(2*x+1/2)^2",-10,10),v,o),"desplazamiento distinto");
    igual(resolverRaicesReales(pedir("sin(1000*x)",-10,10),o).estado,"presupuesto","no enumerar ni ocultar miles de raíces");
  });
  test("intervalos completos de ceros conservan el dominio y no se vuelven listas finitas",()=>{
    for(const s of ["x-x","0/x","(x^2-1)/(x-1)-x-1"]){
      const v=calcular(pedir(s));assert(v.metodo==="racional-sturm");if(v.metodo!=="racional-sturm")return;
      igual(v.raices.length,0);assert(v.conjunto.intervalos.some(Boolean),s);
      if(s!=="x-x")assert(v.conjunto.puntos.some(x=>!x),"agujero conservado");
    }
    const v=calcular(pedir("0*sin(x)"));assert(v.metodo==="intervalos-monotonia");if(v.metodo==="intervalos-monotonia")igual(v.intervalosDeCeros.length,1);
  });
  test("raíces en extremos cerrados y solicitudes puntuales",()=>{
    for(const p of [pedir("exp(x)-1",0,1),pedir("exp(x)-1",-1,0),pedir("exp(x)-1",0,0),pedir("(x-1)^2",1,1)]){
      const v=calcular(p);igual(v.completitud,"completa-en-intervalo");
      // A singleton search on a defined zero is also a zero interval.
      if(v.metodo==="intervalos-monotonia"&&v.intervalosDeCeros.length){igual(v.intervalosDeCeros[0].inferior.n,0n);continue;}
      igual(v.raices.length,1);igual(v.raices[0].inferior.n,v.raices[0].superior.n);
    }
    igual(calcular(pedir("x-1",0,0)).raices.length,0);
  });
  test("precisión relativa para raíces diminutas y cero exacto",()=>{
    const p:PeticionRaicesReales={dominio:"real",expresion:leer("x-2^-300"),variable:"x",intervalo:i(0,1),bitsRelativos:128};
    const v=calcular(p);igual(v.raices.length,1);assert(v.raices[0].inferior.n>0n,"magnitud positiva");
    const z=calcular({...p,expresion:leer("exp(x)-1"),intervalo:i(-1,1)});igual(z.raices[0].inferior.n,0n);igual(z.raices[0].superior.n,0n);
  });
  test("regiones singulares o tangentes sin prueba permanecen parciales",()=>{
    for(const s of ["tan(x)","atan2(x,-1)","sin(x)^2+sin(x)^4"]){
      const v=calcular({...pedir(s,-2,2,24),profundidad:3,regiones:8});igual(v.completitud,"parcial",s);
      if(v.metodo==="intervalos-monotonia")assert(v.regiones.some(r=>r.tipo==="no-resuelta"),s);
    }
    const v=calcular({...pedir("sin(x)+x^2",-4,4,24),profundidad:0,regiones:1});igual(v.completitud,"parcial");igual(v.raices.length,0);
  });
  test("un residuo pequeño sin cero ni cambio de signo no prueba una raíz",()=>{
    const v=calcular(pedir("exp(x)^2+2^-300",-1,1));igual(v.completitud,"completa-en-intervalo");igual(v.raices.length,0);
  });
  test("rechaza falsificaciones de fuente, región, monotonía, precisión y Newton",()=>{
    const p=pedir("exp(x)-2",0,1),v=calcular(p);assert(v.metodo==="intervalos-monotonia");if(v.metodo!=="intervalos-monotonia")return;
    assert(!verificarRaicesReales(pedir("exp(x)-3",0,1),v,o),"fuente diferente");
    const cambiar=(f:(a:any)=>void)=>{const u=structuredClone(v);f(u);assert(!verificarRaicesReales(p,u,o),"certificado alterado");};
    cambiar(u=>u.regiones=[]);cambiar(u=>u.regiones[0].intervalo.inferior=rac(1n,4n));
    cambiar(u=>u.regiones[0].prueba.pendiente.inferior=rac(0n));
    cambiar(u=>u.regiones[0].prueba.izquierda.inferior=rac(0n));
    cambiar(u=>u.regiones[0].contracciones[0].siguiente=i(0,0));
    cambiar(u=>{u.regiones[0].raiz=i(0,1);u.raices=[i(0,1)];});
    cambiar(u=>u.regiones[0].multiplicidad=2);cambiar(u=>u.regiones[0].residual.superior=rac(-1n));
    const parcial=calcular({...pedir("sin(x)^2+sin(x)^4"),profundidad:0,regiones:1});
    assert(!verificarRaicesReales(pedir("sin(x)^2+sin(x)^4"),{...parcial,completitud:"completa-en-intervalo"},o),"parcial no es completo");
  });
  test("rechaza multiplicidades falsas y omisiones del conjunto racional completo",()=>{
    const p=pedir("(x^2-2)^2"),v=calcular(p);assert(v.metodo==="racional-sturm");if(v.metodo!=="racional-sturm")return;
    for(const f of [(u:any)=>u.refinadas[0].multiplicidad=1,(u:any)=>{u.refinadas.pop();u.raices.pop();},(u:any)=>u.conjunto.puntos[0]=false]){
      const u=structuredClone(v);f(u);assert(!verificarRaicesReales(p,u,o));
    }
  });
  test("los certificados truncados o con campos ausentes se rechazan sin lanzar",()=>{
    const p=pedir("exp(x)-2",0,1),v=calcular(p);
    for(const f of [(u:any)=>u.regiones[0]=null,(u:any)=>u.regiones[0].intervalo={},
      (u:any)=>u.regiones[0].prueba.pendiente.certificado.inferior=null,
      (u:any)=>u.regiones[0].contracciones[0]=null,(u:any)=>u.regiones[0].residual.superior=null,
      (u:any)=>u.raices[0].inferior=null]) {
      const u=structuredClone(v);f(u);assert(!verificarRaicesReales(p,u,o));
    }
    const rp=pedir("(x-1)^2"),rv=calcular(rp);
    for(const f of [(u:any)=>u.refinadas[0]=null,(u:any)=>u.raices[0]={},(u:any)=>u.refinadas[0].encierro=null]) {
      const u=structuredClone(rv);f(u);assert(!verificarRaicesReales(rp,u,o));
    }
    const q={dominio:"real" as const,expresion:leer("x"),variable:"x",intervalo:i(0,1),bitsTrabajo:32};
    igual(encerrarEnIntervaloReal({...q,intervalo:{} as any},o).estado,"entrada-invalida");
    igual(resolverRaicesReales({...p,intervalo:{} as any},o).estado,"entrada-invalida");
  });
  test("cancelación, presupuestos y entradas inválidas no generan candidatos",()=>{
    const p=pedir("cos(x)-x",0,1);
    igual(resolverRaicesReales(p,{cancelado:()=>true}).estado,"cancelado");
    for(const presupuesto of [{operaciones:0},{celdas:0},{bits:8},{milisegundos:0}])igual(resolverRaicesReales(p,{presupuesto}).estado,"presupuesto");
    for(const cambio of [{dominio:"complejo"},{bitsAbsolutos:0},{profundidad:17},{regiones:0},{variable:"i"},{intervalo:i(2,1)}])
      igual(resolverRaicesReales({...p,...cambio} as PeticionRaicesReales,o).estado,"entrada-invalida");
  });
  test("presentación productiva conserva alcance, multiplicidad y ceros con agujeros",()=>{
    for(const source of ["exp(x)-2","(x-1)^2","0/x","0/(x^2-2)"]){
      const r=resolverRaicesTexto(source,o);assert(r.estado==="calculado",source);if(r.estado!=="calculado")continue;
      igual(r.valor.completitud,"completa-en-intervalo");assert(r.valor.intervalo.includes("-10,10"),"alcance visible");
      if(source==="(x-1)^2")igual(r.valor.raices[0].multiplicidad,2);
      if(source.startsWith("0/"))assert(r.valor.conjuntoExacto?.includes("setminus")??false,"exclusiones visibles");
    }
    const p=pedir("exp(x)-2",0,1),v=calcular(p);
    igual(presentarRaicesReales(pedir("exp(x)-3",0,1),v,o).estado,"entrada-invalida");
    igual(resolverRaicesTexto("exp(x)-2",{presupuesto:{operaciones:0}}).estado,"presupuesto");
  });
  test("un intervalo de ceros conserva extremos exactos sin ampliar su dominio",()=>{
    const p={...pedir("0*sin(x)"),intervalo:{inferior:rac(1n,3n),superior:rac(2n,3n)}};
    const v=calcular(p);igual(v.completitud,"completa-en-intervalo");
    const r=presentarRaicesReales(p,v,o);assert(r.estado==="calculado");if(r.estado!=="calculado")return;
    igual(r.valor.intervalosDeCeros.length,1);
    assert(r.valor.intervalosDeCeros[0].includes("\\frac{1}{3}")&&r.valor.intervalosDeCeros[0].includes("\\frac{2}{3}"),"todos y solo los puntos certificados");
    assert(!r.valor.intervalosDeCeros[0].includes("0.333333"),"un extremo decimal exterior añadiría puntos indefinidos");
    const s={...p,expresion:leer("0*sqrt(x-1/3)")},u=calcular(s),vista=presentarRaicesReales(s,u,o);
    igual(u.completitud,"parcial");assert(vista.estado==="calculado");
    if(vista.estado==="calculado")assert(vista.valor.intervalosDeCeros.length>0&&vista.valor.intervalosDeCeros.every(a=>a.includes("\\frac")&&!a.includes(".")),"también los subintervalos probados conservan extremos exactos");
  });
  test("el resumen separa pruebas, parcialidad y muestreo sin negar raíces globales",()=>{
    fijarIdioma("en");const a={raices:[],vertices:[],intervalosRaiz:[]};
    const v=resolverRaicesTexto("exp(x)-2",o);assert(v.estado==="calculado");if(v.estado!=="calculado")return;
    assert(v.valor.raices[0].intervalo.includes("0.693147"),"el encierro certificado conserva su precisión interna");
    const completo=lineasResumen(a,-1,false,false,v.valor).join(" ");assert(completo.includes("Roots (approx.)")&&completo.includes("0.6931")&&!completo.includes("mult"));
    const parcial=lineasResumen(a,-1,false,false,{...v.valor,completitud:"parcial",regionesNoResueltas:1}).join(" ");assert(parcial.includes("0.6931")&&!parcial.includes("Partial search"));
    const no=lineasResumen(a,1,false,false,{...v.valor,raices:[]}).join(" ");assert(no.includes("Roots in")&&no.includes("varnothing")&&!no.includes("No real roots"));
    const estimado=lineasResumen({ ...a,intervalosRaiz:[{a:1,b:Infinity,cerradoA:false,cerradoB:false}]},NaN,false,false,{estado:"no-disponible"}).join(" ");
    assert(estimado.includes("Roots (approx.)")&&!estimado.includes("infty")&&!estimado.includes("uncertified"),"estimaciones conservadas, sin avisos operacionales");
    assert(!lineasResumen(a,1,false,false,{estado:"calculando"}).join(" ").includes("Checking roots"));
  });
});
