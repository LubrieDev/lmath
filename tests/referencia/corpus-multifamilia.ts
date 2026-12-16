import { azar, generar, construir, evaluar, modeloDe, fraccion } from "./generador-simbolico";
import { expresionExactaTexto, leerEntradaSimbolica, compilarRealRapido } from "../../src/CAS/api";
import { normalizarEntrada } from "../../src/algebra/parser";
import { insertarProductoImplicito } from "../../src/engine/parsing/productoImplicito";
import { compilarFuncion } from "../../src/algebra/evaluador";
import { simplificarEcuaciones } from "../../src/algebra/simplificar";
import { exprALatex } from "../../src/algebra/latex";
import { despejar } from "../../src/solver/despejar";
import { expandirDobleSigno } from "../../src/engine/parsing/dobleSigno";
import { resolverSistema } from "../../src/math/resolverSistema";
import { derivarExpr, derivadaLatex } from "../../src/solver/derivar";
import { calcularCASHost } from "../../src/host/cas/calcular";
import { parsearBloqueVector, dibujoDeBloque } from "../../src/vector/bloqueVector";
import { analizarDibujo } from "../../src/vector/analisisVector";

export interface CasoGenerado {
  readonly id: string;
  readonly familia: "explicita" | "implicita" | "sistema" | "derivada" | "integral" | "simplificacion" | "vector" | "puntos";
  readonly variante: string;
  readonly fuente: string;
  readonly datos: readonly number[];
  readonly modelo?: ReturnType<typeof generar>;
}
export interface ObservacionGenerada {
  readonly caso: CasoGenerado;
  readonly estado: "ok" | "fallo" | "parcial";
  readonly comprobaciones: number;
  readonly errores: readonly { capa: string; mensaje: string }[];
  readonly observado: Record<string, unknown>;
}

/** Deterministic written inputs. Expected arithmetic uses the existing independent
 * test model or separately derived formulas, never LMath's own simplification. */
export function generarCorpusMultifamilia(semilla = 20261017, cantidad = 32): CasoGenerado[] {
  if (!Number.isSafeInteger(semilla) || !Number.isSafeInteger(cantidad) || cantidad < 1 || cantidad > 128)
    throw new Error("semilla/cantidad inválidas");
  const r = azar(semilla), ri = (n: number) => r() % n, nz = () => ri(9) + 1;
  const casos: CasoGenerado[] = [];
  const add = (familia: CasoGenerado["familia"], variante: string, fuente: string, datos: number[], modelo?: CasoGenerado["modelo"]) =>
    casos.push({ id: `${familia}-${casos.length}`, familia, variante, fuente, datos, ...(modelo ? { modelo } : {}) });
  for (let i = 0; i < cantidad; i++) {
    const a = nz(), b = nz(), h = ri(7) - 3, k = ri(4) + 1, p = ri(9) - 4, q = ri(9) - 4;
    add("explicita", "polinomio-con-polo", `${a}*x^3+${b}/(x-(${h}))`, [a,b,h]);
    add("implicita", "dos-ramas-cuadraticas", `(y-(${h}))^2=${k*k}*(x-(${p}))^2`, [h,k,p]);
    // A triangular invertible system with a planted rational solution.
    add("sistema", "afin-racional", `${a}*x+${b}*y=(${a*p+b*q})/${k}\n${b}*y=(${b*q})/${k}`, [p,q,k]);
    add("derivada", "producto-y-composicion", `${a}*x^3+sin(${k}*x+${h})+ln(x^2+${b})`, [a,k,h,b]);
    const lo = ri(7)-3, hi = ri(7)-3;
    add("integral", "polinomio-orientado", `\\int_{${lo}}^{${hi}} (${a}*x^2+${b}*x+${h})\\,dx`, [a,b,h,lo,hi]);
    const modelo = generar(r, 3, true);
    add("simplificacion", "modelo-racional-parcial", expresionExactaTexto(construir(modelo)), [], modelo);
    const s = [1, 1, 1, 1, 1, 1e-200, 1e200, 1e-200][i % 8];
    switch (i % 8) {
      case 0: add("vector", "ordinario", `u=(${a},${b})\nv=(${b},${-a})`, [Math.PI/2,1]); break;
      case 1: add("vector", "paralelo-exacto", `u=(${a},${b})\nv=(${2*a},${2*b})`, [0,2]); break;
      case 2: add("vector", "opuesto-exacto", `u=(${a},${b})\nv=(${-a},${-b})`, [Math.PI,2]); break;
      case 3: add("vector", "casi-paralelo-exacto", "u=(1,1)\nv=(1,1.0000000000001)", [Math.atan2(1e-13,2+1e-13),0]); break;
      case 4: add("vector", "casi-perpendicular-exacto", "u=(1,1)\nv=(1,-0.9999999999999)", [Math.atan2(2-1e-13,1e-13),0]); break;
      case 5: case 6: add("vector", "escala-"+s, `u=(${s},${s})\nv=(${s},${-s})`, [Math.PI/2,1]); break;
      default: add("vector", "escalas-distintas", "u=(1e-200,0)\nv=(1e200,1e200)", [Math.PI/4,0]);
    }
  }
  for (const s of [1e308,-1e308,1e-300,Number.MIN_VALUE])
    add("puntos", "medio-finito", `A=(${s},${s})\nB=(${s},${s})`, [s,s]);
  for (const s of [1e308,1.7e308,Number.MIN_VALUE])
    add("vector", "unitario-extremo", `u=(${s},${s})\nv=(${-s},${s})`, [Math.PI/2,1]);
  add("vector", "vector-nulo", "u=(0,0)\nv=(3,4)", [NaN,0]);
  add("vector", "cancelacion-exacta-productos", "u=(1e200,1e200)\nv=(1e200,1e200+1e-200)", [0,0,1,0.5]);
  add("vector", "area-representable", "u=(1e154,0)\nv=(0,1.8e154)", [Math.PI/2,1,Infinity,9e307]);
  add("vector", "diferencia-exacta-grande", "A=(100000000000000000000,0)\nB=(100000000000000000001,0)\nAB\nu=(0,1)", [Math.PI/2,1,1,0.5]);
  add("puntos", "medio-por-cancelacion", "A=(-100000000000000000001,0)\nB=(100000000000000000000,0)", [-0.5,0]);
  add("puntos", "distancia-entre-coordenadas-proximas", "A=(100000000000000000000,0)\nB=(100000000000000000001,0)", [1e20,0,1]);
  return casos;
}

const norm = (s: string) => insertarProductoImplicito(normalizarEntrada(s));
export function observarCasoGenerado(caso: CasoGenerado): ObservacionGenerada {
  const errores: {capa:string;mensaje:string}[] = [], observado: Record<string,unknown> = {};
  let comprobaciones = 0, parcial = false;
  const check = (ok: boolean, capa: string, mensaje: string) => { comprobaciones++; if (!ok) errores.push({capa,mensaje}); };
  const cerca = (a: unknown, b: number, tol = 2e-11) => typeof a === "number" && Number.isFinite(a) &&
    Math.abs(a-b) <= tol * Math.max(Math.abs(b),1);
  const [a,b,h,k,l] = caso.datos;
  try {
    switch (caso.familia) {
      case "explicita": {
        const source=norm(caso.fuente), f=compilarFuncion(source,"x"), propio=compilarRealRapido(source,["x"]);
        check(!!propio,"admision","admisión del compilador propio");
        const samples = [-4,-1,0,0.25,2,4,h].map(x=>{const expected=x===h?NaN:a*x*x*x+b/(x-h),legacy=f(x),native=propio?.(x);
          for(const [name,v]of [["consumidor",legacy],["compilador-propio",native]] as const)
            check(Number.isNaN(expected)?typeof v!=="number"||!Number.isFinite(v):cerca(v,expected),"evaluacion",`${name} x=${x}: ${v} vs ${expected}`);
          return {x,expected,legacy,native};});
        observado.samples=samples; break;
      }
      case "implicita": {
        const r=despejar(caso.fuente); observado.despeje=r;
        if(!r?.completo){parcial=true;break;}
        const rhs=r.ecuacion.match(/^\s*y\s*=([\s\S]*)$/)?.[1];check(!!rhs,"despeje","salida explícita de un despeje completo");if(!rhs)break;
        const fs=expandirDobleSigno(rhs).map(s=>compilarFuncion(s,"x"));
        for(const x of [-3,-0.5,0,0.5,3,h]){
          const actual=fs.map(f=>f(x)).filter((v):v is number=>typeof v==="number"&&Number.isFinite(v));
          const expected=[a+b*(x-h),a-b*(x-h)];
          check(actual.every(v=>expected.some(e=>cerca(v,e))),"ramas","no inventar soluciones, x="+x);
          check(expected.every(e=>actual.some(v=>cerca(v,e))),"ramas","conservar ambas ramas, x="+x);
        } break;
      }
      case "sistema": {
        const [A,B]=caso.fuente.split("\n"),r=resolverSistema(A,B);observado.sistema=r;
        if(r.tipo==="noResoluble"){parcial=true;break;}
        check(r.tipo==="puntos"&&r.puntos.length===1,"sistema","solución única plantada");
        if(r.tipo==="puntos"&&r.puntos.length===1){check(cerca(r.puntos[0].x,a/h)&&cerca(r.puntos[0].y,b/h),"sistema","coordenadas de la solución");check(r.puntos[0].exactoX!==null&&r.puntos[0].exactoY!==null,"exactitud","coordenadas exactas");}break;
      }
      case "derivada": {
        const d=derivarExpr(caso.fuente);observado.texto=d;observado.latex=derivadaLatex([caso.fuente]);
        if(d===null){parcial=true;break;}
        const f=compilarFuncion(d,"x");
        for(const x of [-3,-1,0,0.25,1,3])check(cerca(f(x),3*a*x*x+b*Math.cos(b*x+h)+2*x/(x*x+k)),"derivada","derivada analítica x="+x);
        break;
      }
      case "integral": {
        // Controlled clocks isolate mathematical admission; wall-clock evidence
        // is measured separately, never by increasing the 24-ms consumer cap.
        const r=calcularCASHost({tipo:"integral-panel",source:caso.fuente},2000,{reloj:()=>0},{reloj:()=>0});observado.integral=r;
        if(r.estado!=="terminado"){parcial=true;break;}
        check(r.tipo==="integral-panel","contrato","tipo de respuesta del host");if(r.tipo!=="integral-panel")break;
        const expected=a*(l*l*l-k*k*k)/3+b*(l*l-k*k)/2+h*(l-k);
        check(r.vista.area?.tipo==="valor"&&cerca(r.vista.area.valor,expected),"integral","valor y orientación de la primitiva polinómica");break;
      }
      case "simplificacion": {
        const text=simplificarEcuaciones([caso.fuente])[0];observado.texto=text;observado.latex=exprALatex(text,true);
        const own=leerEntradaSimbolica(text,"lmath");check(!!own,"lectura","texto simplificado releíble");if(!own)break;
        const result=modeloDe(own.expresion);
        for(const x of [-2n,-1n,0n,1n,2n])for(const y of [-1n,0n,2n]){
          const values={x:fraccion(x),y:fraccion(y)},u=evaluar(caso.modelo!,values),v=evaluar(result,values);
          check((u===null)===(v===null),"dominio",`x=${x},y=${y}`);
          if(u&&v)check(u[0]*v[1]===v[0]*u[1],"simplificacion",`valor exacto x=${x},y=${y}`);
        } break;
      }
      case "vector": {
        const r=analizarDibujo(dibujoDeBloque(parsearBloqueVector(caso.fuente)));observado.vector=r;
        check(r?.vectores.length===2&&r.par!==null,"lectura","dos vectores analizados");if(!r?.par)break;
        const relation=b===1?"perpendicular":b===2?"paralelo":null;
        check(r.par.relacion===relation,"relacion",`relación ${r.par.relacion} vs ${relation}`);
        check(Number.isNaN(a)?r.par.angulo===null:cerca(r.par.angulo,a,3e-14),"angulo",`ángulo ${r.par.angulo} vs ${a}`);
        if(Number.isFinite(h))check(r.par.determinante.valor===h,"proyeccion","proyección del determinante exacto");
        if(Number.isFinite(k))check(cerca(r.par.areaTriangulo.valor,k),"proyeccion","área representable del triángulo");
        for(const v of r.vectores){const nonzero=v.componentes.some(n=>n!==0);if(!nonzero)continue;
          check(v.direccion!==null&&Number.isFinite(v.direccion),"direccion","vector finito no nulo tiene dirección");
          check(v.unitario!==null&&cerca(Math.hypot(...v.unitario),1,3e-14),"unitario","norma del unitario");}
        break;
      }
      case "puntos": {
        const r=analizarDibujo(dibujoDeBloque(parsearBloqueVector(caso.fuente)));observado.puntos=r?.puntos;
        check(r?.puntos?.medio[0]===a&&r.puntos.medio[1]===b,"punto-medio","punto medio finito y representable");
        if(Number.isFinite(h))check(r?.puntos?.distancia.valor===h,"proyeccion","distancia representable entre puntos exactos");break;
      }
    }
  } catch(e){errores.push({capa:"excepcion",mensaje:String(e)});}
  return {caso,estado:errores.length?"fallo":parcial?"parcial":"ok",comprobaciones,errores,observado};
}
