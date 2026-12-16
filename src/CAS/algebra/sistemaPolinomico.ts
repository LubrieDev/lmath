import type { Expresion } from "../nucleo/expresion";
import type { Algebraico } from "../numeros/algebraico";
import {refinarRaizAlgebraicaConRecursos} from "../numeros/cotasAlgebraico";
import type { Polinomio } from "../../math/polinomio";
import { CERO, UNO, negado, type Racional } from "../../math/racional";
import { calcularGroebner, verificarGroebner, extraerPolinomiosMultivariantes, type BaseGroebner } from "./multivariante";
import { conRecursos, type ResultadoExacto } from "../transformar/exactos/proveedores";
import { verificarProveedorExacto } from "../transformar/exactos/verificar";
import { FalloProveedor, type OpcionesExactas } from "../transformar/exactos/recursos";
import type { PolinomiosExactos } from "../transformar/exactos/polinomios";

export type SistemaPolinomicoExacto =
  | { readonly tipo: "vacio"; readonly certificado: BaseGroebner }
  | { readonly tipo: "implicito"; readonly certificado: BaseGroebner }
  | { readonly tipo: "finitas"; readonly certificado: BaseGroebner; readonly parametro: string;
      readonly polinomio: Polinomio; readonly raices: readonly Algebraico[];
      /** Para cada raíz real t, x_i = coordenadas[i](t). Todas las soluciones. */
      readonly coordenadas: readonly Polinomio[] };
function forma(g: BaseGroebner, p: PolinomiosExactos): { polinomio: Polinomio; coordenadas: Polinomio[] } | null {
  const n = g.variables.length, ultimo = n - 1; if (g.base.length !== n) return null;
  const soloParametro = (exp: readonly number[]): boolean => exp.every((e, i) => i === ultimo || e === 0);
  const convertir = (f: BaseGroebner["base"][number]): Polinomio => {
    const grado = Math.max(0, ...f.map(t => t.exponentes[ultimo])), a = p.r.ceros(grado + 1);
    for (const t of f) a[t.exponentes[ultimo]] = p.r.suma(a[t.exponentes[ultimo]], t.coeficiente); return p.normal(a);
  };
  const q = g.base.find(f => f.length && f.every(t => soloParametro(t.exponentes)));
  if (!q) return null; const polinomio = convertir(q); if (polinomio.length < 2) return null;
  const coordenadas: Polinomio[] = [];
  for (let i = 0; i < ultimo; i++) {
    const f = g.base.find(f => f[0].exponentes[i] === 1 && f[0].exponentes.every((e, j) => j === i || e === 0));
    if (!f || f.slice(1).some(t => !soloParametro(t.exponentes))) return null;
    coordenadas.push(p.escalar(convertir(f.slice(1)), negado(UNO)));
  }
  coordenadas.push([CERO, UNO]); return { polinomio, coordenadas };
}
/** Internal projection of an already generated/checked basis. The public
 * verifier still binds the complete basis to the original equations. */
export function solucionesDeBaseGroebner(certificado: BaseGroebner, p: PolinomiosExactos): SistemaPolinomicoExacto {
  if (certificado.dimension === "ideal-unidad") return { tipo: "vacio", certificado };
  const f = certificado.dimension === "cero-dimensional" ? forma(certificado, p) : null;
  if (!f) return { tipo: "implicito", certificado };
  return { tipo: "finitas", certificado, parametro: certificado.variables[certificado.variables.length - 1], ...f, raices: p.raices(f.polinomio) };
}
/** Una forma lexicográfica x_i=P_i(t), q(t)=0 permite aislar globalmente todas
 * las soluciones reales sin elegir una ventana ni semillas numéricas. Los demás
 * ideales conservan su representación exacta implícita, sin inventar puntos. */
export function resolverSistemaPolinomicoExacto(ecuaciones: readonly Expresion[], variables: readonly string[], opciones: OpcionesExactas = {}): ResultadoExacto<SistemaPolinomicoExacto> {
  return conRecursos(opciones, p => {
    const F = extraerPolinomiosMultivariantes(ecuaciones, variables, { recursos: p.r });
    if (F.estado !== "calculado") throw new FalloProveedor(F.estado, F.motivo);
    const G = calcularGroebner(F.valor, variables, { recursos: p.r });
    if (G.estado !== "calculado") throw new FalloProveedor(G.estado, G.motivo);
    return solucionesDeBaseGroebner(G.valor, p);
  });
}
export function verificarSistemaPolinomicoExacto(ecuaciones: readonly Expresion[], variables: readonly string[], v: SistemaPolinomicoExacto, opciones: OpcionesExactas = {}): boolean {
  const r = conRecursos(opciones, p => {
    const F = extraerPolinomiosMultivariantes(ecuaciones, variables, { recursos: p.r });
    if (F.estado !== "calculado" || v.certificado.orden !== "lex" || !verificarGroebner(F.valor, variables, v.certificado, { recursos: p.r, orden: "lex" })) return false;
    if (v.tipo === "vacio") return v.certificado.dimension === "ideal-unidad";
    const f = v.certificado.dimension === "cero-dimensional" ? forma(v.certificado, p) : null;
    if (v.tipo === "implicito") return v.certificado.dimension !== "ideal-unidad" && !f;
    if (!f || v.parametro !== variables[variables.length - 1] || !p.iguales(f.polinomio, p.entrada(v.polinomio)) || v.coordenadas.length !== variables.length ||
      f.coordenadas.some((q, i) => !p.iguales(q, p.entrada(v.coordenadas[i])))) return false;
    return verificarProveedorExacto({ operacion: "raices", polinomio: f.polinomio }, { operacion: "raices", raices: v.raices }, { recursos: p.r }).estado === "demostrada";
  });
  return r.estado === "calculado" && r.valor;
}

export interface IntervaloRacional { readonly inferior: Racional; readonly superior: Racional }
export interface AproximacionAlgebraica { readonly digitosAbsolutos: number; readonly parametro: IntervaloRacional; readonly coordenadas: readonly IntervaloRacional[] }
/** Encierro racional exacto de P_i(t), con anchura absoluta <= 10^-digitos.
 * La prueba es aritmética de intervalos; no es una estimación por residuo. */
export function encerrarCoordenadasAlgebraicas(raiz: Algebraico, coordenadas: readonly Polinomio[], digitos = 12, opciones: OpcionesExactas = {}): ResultadoExacto<AproximacionAlgebraica> {
  return conRecursos(opciones, p => {
    if (!Number.isSafeInteger(digitos) || digitos < 1 || digitos > 128 || !coordenadas.length || coordenadas.length > 24)
      throw new FalloProveedor("entrada-invalida", "precisión absoluta (1..128) o coordenadas");
    const qs = coordenadas.map(q => p.entrada(q));
    let inferior = p.r.entrada(raiz.a), superior = p.r.entrada(raiz.b);
    const tolerancia = p.r.racional(1n, 10n ** BigInt(digitos));
    const evaluar = (q: Polinomio): IntervaloRacional => {
      // Exact affine interval image; endpoint order follows the rational slope.
      // The root check and requested final width remain unchanged.
      if(q.length===2){
        if(!q[0].n&&q[1].n===q[1].d)return {inferior,superior};
        const a=p.r.suma(p.r.producto(q[1],inferior),q[0]),b=p.r.suma(p.r.producto(q[1],superior),q[0]);
        return q[1].n>=0n?{inferior:a,superior:b}:{inferior:b,superior:a};
      }
      // Start Horner at its leading coefficient. Multiplying an initial zero
      // interval adds no information and makes constant/affine coordinate maps
      // unnecessarily consume the shared proof budget at every refinement.
      let lo = q.length?q[q.length-1]:CERO, hi = lo;
      for (let i = q.length - 2; i >= 0; i--) {
        const vals = [p.r.producto(lo, inferior), p.r.producto(lo, superior), p.r.producto(hi, inferior), p.r.producto(hi, superior)];
        let a = vals[0], b = vals[0]; for (const t of vals.slice(1)) { if (p.r.comparar(t, a) < 0) a = t; if (p.r.comparar(t, b) > 0) b = t; }
        lo = p.r.suma(a, q[i]); hi = p.r.suma(b, q[i]);
      }
      return { inferior: lo, superior: hi };
    };
    const parametro=refinarRaizAlgebraicaConRecursos(raiz,tolerancia,p,v=>{
      inferior=v.inferior;superior=v.superior;
      return qs.map(evaluar).every(q=>p.r.comparar(p.r.suma(q.superior,negado(q.inferior)),tolerancia)<=0);
    });
    inferior=parametro.inferior;superior=parametro.superior;
    return {digitosAbsolutos:digitos,parametro,coordenadas:qs.map(evaluar)};
  });
}
