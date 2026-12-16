import type { Algebraico } from "../numeros/algebraico";
import type { Polinomio } from "../../math/polinomio";
import { analizarMatrizExacta, verificarMatrizExacta, type MatrizRacional, type AnalisisMatrizExacta } from "./matrices";
import { conRecursos, type ResultadoExacto } from "../transformar/exactos/proveedores";
import { verificarProveedorExacto } from "../transformar/exactos/verificar";
import type { PolinomiosExactos } from "../transformar/exactos/polinomios";
import { FalloProveedor, type OpcionesExactas } from "../transformar/exactos/recursos";
export interface EspectroRealExacto {
  readonly matriz: AnalisisMatrizExacta;
  readonly reales: readonly { readonly valor: Algebraico; readonly multiplicidadAlgebraica: number }[];
  /** Grado restante del característico, contando multiplicidades no reales. */
  readonly multiplicidadesNoReales: number;
  readonly alcance: "todos-los-autovalores-reales-con-multiplicidad-algebraica";
}
function seAnula(f: Polinomio, raiz: Algebraico, p: PolinomiosExactos): boolean {
  if (!f.length) return true; const g = p.mcd(f, raiz.polinomio), s = p.sturm(g);
  return p.variaciones(s, raiz.a) - p.variaciones(s, raiz.b) === 1;
}
export function espectroRealMatrizExacta(a: MatrizRacional, opciones: OpcionesExactas = {}): ResultadoExacto<EspectroRealExacto> {
  return conRecursos(opciones, p => {
    const m = analizarMatrizExacta(a, { recursos: p.r }); if (m.estado !== "calculado") throw new FalloProveedor(m.estado, m.motivo);
    if (!m.valor.cuadrada) throw new FalloProveedor("entrada-invalida", "espectro de matriz no cuadrada");
    const c = m.valor.cuadrada.caracteristico, fs = p.factorizar(c).factores;
    const reales = p.raices(c).map(valor => {
      const f = fs.find(f => seAnula(f.factor, valor, p)); if (!f) throw new Error("Raíz fuera del característico");
      return { valor, multiplicidadAlgebraica: f.multiplicidad };
    });
    return { matriz: m.valor, reales, multiplicidadesNoReales: c.length - 1 - reales.reduce((s, r) => s + r.multiplicidadAlgebraica, 0),
      alcance: "todos-los-autovalores-reales-con-multiplicidad-algebraica" };
  });
}
/** La multiplicidad se comprueba por el primer orden de derivada no nulo en
 * cada raíz; no se repite la descomposición usada para asignarla. */
export function verificarEspectroRealMatriz(a: MatrizRacional, v: EspectroRealExacto, opciones: OpcionesExactas = {}): boolean {
  const r = conRecursos(opciones, p => {
    if (v.alcance !== "todos-los-autovalores-reales-con-multiplicidad-algebraica" || !verificarMatrizExacta(a, v.matriz, { recursos: p.r }) || !v.matriz.cuadrada) return false;
    const c = v.matriz.cuadrada.caracteristico;
    if (verificarProveedorExacto({ operacion: "raices", polinomio: c }, { operacion: "raices", raices: v.reales.map(r => r.valor) }, { recursos: p.r }).estado !== "demostrada") return false;
    let total = 0;
    for (const r of v.reales) {
      if (!Number.isSafeInteger(r.multiplicidadAlgebraica) || r.multiplicidadAlgebraica < 1 || r.multiplicidadAlgebraica >= c.length) return false;
      let f = c, k = 0; while (seAnula(f, r.valor, p)) { p.r.paso(); f = p.derivada(f); k++; if (k >= c.length) return false; }
      if (k !== r.multiplicidadAlgebraica) return false; total += k;
    }
    return v.multiplicidadesNoReales === c.length - 1 - total;
  });
  return r.estado === "calculado" && r.valor;
}
