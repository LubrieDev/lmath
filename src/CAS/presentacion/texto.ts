import type { Expresion } from "../nucleo/expresion";
import { ErrorPresentacion, LIMITES_PRESENTACION } from "./latex";
import {polinomioComoExpresion} from "../algebra/operacionesExpresion";
import {racional} from "../nucleo/expresion";
import {comparar} from "../../math/racional";
import { fichaDe } from "../registro/catalogo";
import { esLista } from "../esLista";

/** Texto escalar exacto con agrupación explícita. No aproxima números algebraicos,
 * ni añade convenciones a ramas o ligaduras que el formato no puede representar. */
export function expresionExactaTexto(e: Expresion, opciones: { readonly notacionLMath?: boolean } = {}): string {
  let nodos = 0; const activos = new Set<Expresion>();
  const maximo = (1n << BigInt(LIMITES_PRESENTACION.bits)) - 1n;
  const nombre = (s: string): string => {
    if (typeof s !== "string" || !/^[A-Za-z][A-Za-z0-9_]*$/.test(s) || s.length > 64) throw new ErrorPresentacion("no-soportado"); return s;
  };
  function escribir(e: Expresion, nivel: number): string {
    if (++nodos > LIMITES_PRESENTACION.nodos || nivel > LIMITES_PRESENTACION.profundidad) throw new ErrorPresentacion("presupuesto");
    if (activos.has(e)) throw new ErrorPresentacion("entrada-invalida"); activos.add(e);
    const h = (x: Expresion): string => escribir(x, nivel + 1); let s: string;
    switch (e.clase) {
      case "literal": {
        if(e.numero.clase==="algebraico"){
          const a=e.numero.valor;if(!esLista(a.polinomio)||a.polinomio.length<2||a.polinomio.length>128)throw new ErrorPresentacion("entrada-invalida");
          h(racional(a.a));h(racional(a.b));for(const q of a.polinomio)h(racional(q));if(comparar(a.a,a.b)>=0)throw new ErrorPresentacion("entrada-invalida");
          s=`Root(${h(polinomioComoExpresion(a.polinomio,"t"))};(${h(racional(a.a))},${h(racional(a.b))}])`;break;
        }
        if (e.numero.clase !== "racional") throw new ErrorPresentacion("no-soportado");
        const { n, d } = e.numero.valor;
        if (typeof n !== "bigint" || typeof d !== "bigint" || d <= 0n) throw new ErrorPresentacion("entrada-invalida");
        if (n > maximo || n < -maximo || d > maximo) throw new ErrorPresentacion("presupuesto");
        s = d === 1n ? (n < 0n ? `(${n})` : String(n)) : `(${n}/${d})`; break;
      }
      case "simbolo": if (e.nombre.length !== 1 || e.nombre === "e") throw new ErrorPresentacion("no-soportado"); s = nombre(e.nombre); break;
      case "constante": s = nombre(e.nombre); break;
      case "suma": s = `(${e.sumandos.length ? e.sumandos.map(h).join("+") : "0"})`; break;
      case "producto": s = `(${e.factores.length ? e.factores.map(h).join("*") : "1"})`; break;
      case "potencia": s = `(${h(e.base)}^${h(e.exponente)})`; break;
      case "aplicacion": {
        const ficha = fichaDe(e.funcion);
        if (!ficha || !e.args.length || (ficha.aridad !== null && ficha.aridad !== e.args.length)) throw new ErrorPresentacion("no-soportado");
        const base = e.args[0];
        const positiva = base.clase === "constante" || base.clase === "literal" && base.numero.clase === "racional" && base.numero.valor.n > 0n;
        s = opciones.notacionLMath && e.funcion === "potenciaReal" && positiva
          ? `(${h(base)}^(${h(e.args[1])}))` : `${nombre(e.funcion)}(${e.args.map(h).join(",")})`; break;
      }
      case "condicionado": {
        if (e.condicion.tipo !== "noNegativo") throw new ErrorPresentacion("no-soportado");
        s = `dom(${h(e.cuerpo)},${h(e.condicion.expr)})`; break;
      }
      default: throw new ErrorPresentacion("no-soportado");
    }
    activos.delete(e); if (s.length > LIMITES_PRESENTACION.caracteres) throw new ErrorPresentacion("presupuesto"); return s;
  }
  return escribir(e, 1);
}
