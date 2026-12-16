import { entero, suma, producto, potencia, cociente, opuesto, hijos, type Expresion, type Condicion } from "../nucleo/expresion";
import { derivarGeneral } from "./diferencialGeneral";
import { normalizar } from "../normal/canonica";
import { conRecursos, type ResultadoExacto } from "../transformar/exactos/proveedores";
import { FalloProveedor, type OpcionesExactas } from "../transformar/exactos/recursos";
export interface DiferencialImplicito {
  /** La fórmula describe exclusivamente puntos de esta ecuación F=0. */
  readonly ecuacion: Expresion;
  readonly independiente: string; readonly dependiente: string; readonly orden: 1 | 2;
  readonly primera: Expresion; readonly segunda?: Expresion; readonly condiciones: readonly Condicion[];
  readonly alcance: "rama-local-regular-de-F-igual-a-cero";
}
/** Teorema de la función implícita: la salida exige F=0 y F_y distinto de cero
 * además de las condiciones abiertas de las derivadas parciales utilizadas. */
export function derivarImplicitaGeneral(e: Expresion, independiente: string, dependiente: string, orden: 1 | 2 = 1, opciones: OpcionesExactas = {}): ResultadoExacto<DiferencialImplicito> {
  return conRecursos(opciones, p => {
    if (independiente === dependiente || ![1, 2].includes(orden)) throw new FalloProveedor("entrada-invalida", "variables u orden de diferenciación implícita");
    const condiciones: Condicion[] = [];
    const simplificar = (e: Expresion): Expresion => {
      const validar = (e: Expresion): void => { let nodos = 0; const pila = [{ e, nivel: 1 }];
        while (pila.length) { p.r.paso(); const h = pila.pop()!;
          if (++nodos > p.r.p.nodos || h.nivel > p.r.p.profundidad) p.r.limite("AST diferencial implícito");
          const hs = hijos(h.e); if (hs.length + pila.length + nodos > p.r.p.nodos) p.r.limite("AST diferencial implícito");
          for (const e of hs) pila.push({ e, nivel: h.nivel + 1 }); }
      };
      validar(e); const r = normalizar(e); validar(r); return r;
    };
    const derivar = (f: Expresion, v: string): Expresion => {
      const r = derivarGeneral(f, v, 1, { recursos: p.r }); if (r.estado !== "calculado") throw new FalloProveedor(r.estado, r.motivo);
      p.r.reservar(r.valor.condiciones.length); condiciones.push(...r.valor.condiciones); return r.valor.derivada;
    };
    const fx = derivar(e, independiente), fy = derivar(e, dependiente); condiciones.push({ tipo: "noCero", expr: fy });
    if (fy.clase === "literal" && fy.numero.clase === "racional" && fy.numero.valor.n === 0n)
      throw new FalloProveedor("no-soportado", "la parcial dependiente es idénticamente cero");
    const primera = simplificar(opuesto(cociente(fx, fy)));
    if (orden === 1) return { ecuacion: e, independiente, dependiente, orden, primera, condiciones, alcance: "rama-local-regular-de-F-igual-a-cero" };
    const fxx = derivar(fx, independiente), fxy = derivar(fx, dependiente), fyy = derivar(fy, dependiente);
    const segunda = simplificar(opuesto(cociente(suma([fxx, producto([entero(2), fxy, primera]), producto([fyy, potencia(primera, entero(2))])]), fy)));
    return { ecuacion: e, independiente, dependiente, orden, primera, segunda, condiciones, alcance: "rama-local-regular-de-F-igual-a-cero" };
  });
}
