import type { Expresion } from "../nucleo/expresion";
import { CERO, negado, type Racional } from "../../math/racional";
import { analizarMatrizExacta, verificarMatrizExacta, type AnalisisMatrizExacta, type InerciaExacta } from "./matrices";
import { resolverLinealExacto, verificarLinealExacto, type ResultadoLinealExacto } from "./lineal";
import { extraerPolinomiosMultivariantes, type PolinomioMultivariante } from "./multivariante";
import { conRecursos, type ResultadoExacto } from "../transformar/exactos/proveedores";
import { FalloProveedor, type OpcionesExactas, type RecursosExactos } from "../transformar/exactos/recursos";
export type ClaseCuadratica = "minimo-global" | "maximo-global" | "silla" | "constante" | "sin-estacionarios";
export interface AnalisisCuadraticaExacta {
  readonly variables: readonly string[]; readonly clase: ClaseCuadratica;
  readonly hessiano: AnalisisMatrizExacta; readonly estacionarios: Extract<ResultadoLinealExacto, { estado: "demostrada" }>;
  readonly valorEstacionario?: Racional; readonly alcance: "polinomio-cuadratico-racional-global";
}
function coeficientes(f: PolinomioMultivariante, n: number, r: RecursosExactos): { h: Racional[][]; l: Racional[] } {
  const h = Array.from({ length: n }, () => r.ceros(n)), l = r.ceros(n);
  for (const t of f) {
    const grado = t.exponentes.reduce((s, n) => s + n, 0); if (grado > 2) throw new FalloProveedor("no-soportado", "optimización fuera de cuadráticas racionales");
    const indices = t.exponentes.flatMap((e, i) => Array.from({ length: e }, () => i));
    if (grado === 1) l[indices[0]] = r.suma(l[indices[0]], t.coeficiente);
    if (grado === 2) { const [i, j] = indices;
      if (i === j) h[i][i] = r.suma(h[i][i], r.producto(r.racional(2n), t.coeficiente));
      else { h[i][j] = r.suma(h[i][j], t.coeficiente); h[j][i] = r.suma(h[j][i], t.coeficiente); }
    }
  }
  return { h, l };
}
function evaluar(f: PolinomioMultivariante, x: readonly Racional[], r: RecursosExactos): Racional {
  let s = CERO; for (const t of f) { let q = t.coeficiente; for (let i = 0; i < x.length; i++) for (let k = 0; k < t.exponentes[i]; k++) q = r.producto(q, x[i]); s = r.suma(s, q); } return s;
}
function clasificar(i: InerciaExacta): ClaseCuadratica {
  return i.positivos && i.negativos ? "silla" : i.positivos ? "minimo-global" : i.negativos ? "maximo-global" : "constante";
}
export function analizarCuadraticaExacta(e: Expresion, variables: readonly string[], opciones: OpcionesExactas = {}): ResultadoExacto<AnalisisCuadraticaExacta> {
  return conRecursos(opciones, p => {
    const f = extraerPolinomiosMultivariantes([e], variables, { recursos: p.r }); if (f.estado !== "calculado") throw new FalloProveedor(f.estado, f.motivo);
    const { h, l } = coeficientes(f.valor[0], variables.length, p.r), H = analizarMatrizExacta(h, { recursos: p.r });
    if (H.estado !== "calculado") throw new FalloProveedor(H.estado, H.motivo);
    const estacionarios = resolverLinealExacto(h, l.map(negado), { recursos: p.r }); if (estacionarios.estado !== "demostrada") throw new FalloProveedor(estacionarios.estado, estacionarios.motivo);
    const comun = { variables: [...variables], hessiano: H.valor, estacionarios, alcance: "polinomio-cuadratico-racional-global" as const };
    return estacionarios.tipo === "incompatible" ? { ...comun, clase: "sin-estacionarios" } :
      { ...comun, clase: clasificar(H.valor.cuadrada!.inercia!), valorEstacionario: evaluar(f.valor[0], estacionarios.particular, p.r) };
  });
}
/** Comprueba Hessiano, inercia, el sistema de estacionariedad completo y el
 * valor original. La clasificación usa la forma cuadrática, no muestras. */
export function verificarCuadraticaExacta(e: Expresion, variables: readonly string[], v: AnalisisCuadraticaExacta, opciones: OpcionesExactas = {}): boolean {
  const r = conRecursos(opciones, p => {
    if (v.variables.join("\0") !== variables.join("\0") || v.alcance !== "polinomio-cuadratico-racional-global") return false;
    const f = extraerPolinomiosMultivariantes([e], variables, { recursos: p.r }); if (f.estado !== "calculado") return false;
    const { h, l } = coeficientes(f.valor[0], variables.length, p.r);
    if (!verificarMatrizExacta(h, v.hessiano, { recursos: p.r }) || !verificarLinealExacto(h, l.map(negado), v.estacionarios, { recursos: p.r })) return false;
    if (v.estacionarios.tipo === "incompatible") return v.clase === "sin-estacionarios" && v.valorEstacionario === undefined;
    if (!v.hessiano.cuadrada?.inercia || v.clase !== clasificar(v.hessiano.cuadrada.inercia) || !v.valorEstacionario) return false;
    const q = p.r.entrada(v.valorEstacionario), valor = evaluar(f.valor[0], v.estacionarios.particular, p.r);
    return q.n === valor.n && q.d === valor.d;
  });
  return r.estado === "calculado" && r.valor;
}
