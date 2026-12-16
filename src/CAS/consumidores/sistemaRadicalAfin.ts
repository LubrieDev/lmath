import { type Expresion, simbolo, racional, suma, producto, potencia, aplicacion, hijos } from "../nucleo/expresion";
import type { Polinomio } from "../../math/polinomio";
import { extraerSistemaLineal, resolverLinealExacto, verificarLinealExacto, type ResultadoLinealExacto } from "../algebra/lineal";
import { resolverEcuacionRadical, verificarEcuacionRadical, type EcuacionRadicalReal } from "../algebra/ecuacionRadical";
import { conRecursos, type ResultadoExacto } from "../transformar/exactos/proveedores";
import { FalloProveedor, type OpcionesExactas } from "../transformar/exactos/recursos";
import type { PolinomiosExactos } from "../transformar/exactos/polinomios";

export interface PeticionSistemaRadicalAfin {
  readonly ecuaciones: readonly Expresion[]; readonly variables: readonly string[];
  readonly indiceRadical: number;
}
type Lineal = Extract<ResultadoLinealExacto, { estado: "demostrada" }>;
export type SistemaRadicalAfin =
  | { readonly tipo: "vacio"; readonly lineal: Extract<Lineal, { tipo: "incompatible" }> }
  | { readonly tipo: "reducido"; readonly lineal: Exclude<Lineal, { tipo: "incompatible" }>;
      readonly parametro: string; readonly radical: EcuacionRadicalReal;
      /** Coordinates in the radical solver's selected real algebraic parameter.
       * Null means no finite projection was proved; it never means no solutions. */
      readonly coordenadas: readonly Polinomio[] | null };
function preparar(s: PeticionSistemaRadicalAfin, p: PolinomiosExactos) {
  const n = s.variables.length;
  if (n < 2 || n > 6 || s.ecuaciones.length !== n || !Number.isSafeInteger(s.indiceRadical) || s.indiceRadical < 0 || s.indiceRadical >= n)
    throw new FalloProveedor("entrada-invalida", "sistema radical con n ecuaciones, n variables y n−1 formas afines");
  for (const e of s.ecuaciones) {
    const pila = [{ e, nivel: 1 }]; let nodos = 0;
    while (pila.length) {
      p.r.paso(); const h = pila.pop()!;
      if (++nodos > p.r.p.nodos || h.nivel > p.r.p.profundidad) p.r.limite("AST del sistema radical afín");
      if (h.e.clase === "simbolo" && !s.variables.includes(h.e.nombre)) throw new FalloProveedor("no-soportado", "parámetro libre fuera de las variables del sistema");
      pila.push(...hijos(h.e).map(e => ({ e, nivel: h.nivel + 1 })));
    }
  }
  const a = extraerSistemaLineal(s.ecuaciones.filter((_, i) => i !== s.indiceRadical), s.variables, { recursos: p.r });
  if (a.estado !== "extraido") throw new FalloProveedor(a.estado, a.motivo); return a;
}
/** Simultaneous scalar substitution before any cancellation. Inserted affine
 * images are total and are not recursively substituted into themselves. */
function reducir(s: PeticionSistemaRadicalAfin, v: Exclude<Lineal, { tipo: "incompatible" }>, parametro: string, p: PolinomiosExactos): Expresion {
  const t = simbolo(parametro), imagenes = s.variables.map((_, i) => suma([racional(v.particular[i]), producto([racional(v.baseNucleo[0][i]), t])]));
  const leer = (e: Expresion): Expresion => {
    p.r.paso(); p.r.reservar(1);
    if (e.clase === "literal" || e.clase === "constante") return e;
    if (e.clase === "simbolo") { const i = s.variables.indexOf(e.nombre); return i < 0 ? e : imagenes[i]; }
    if (e.clase === "suma") return suma(e.sumandos.map(leer));
    if (e.clase === "producto") return producto(e.factores.map(leer));
    if (e.clase === "potencia") return potencia(leer(e.base), leer(e.exponente));
    if (e.clase === "aplicacion") return aplicacion(e.funcion, e.args.map(leer));
    throw new FalloProveedor("no-soportado", "sistema fuera de expresiones escalares radicales");
  };
  return leer(s.ecuaciones[s.indiceRadical]);
}
function coordenadas(v: Exclude<Lineal, { tipo: "incompatible" }>, r: Extract<EcuacionRadicalReal, { tipo: "finitas" }>, parametro: string, p: PolinomiosExactos): Polinomio[] {
  const t = r.sistema.coordenadas[r.sistema.certificado.variables.indexOf(parametro)];
  return v.particular.map((q, i) => p.suma([q], p.escalar(t, v.baseNucleo[0][i])));
}
export function resolverSistemaRadicalAfin(s: PeticionSistemaRadicalAfin, opciones: OpcionesExactas = {}): ResultadoExacto<SistemaRadicalAfin> {
  return conRecursos(opciones, p => {
    const a = preparar(s, p), opt = { recursos: p.r }, v = resolverLinealExacto(a.matriz, a.independientes, opt);
    if (v.estado !== "demostrada") throw new FalloProveedor(v.estado, v.motivo);
    if (!verificarLinealExacto(a.matriz, a.independientes, v, opt)) { p.r.paso(0); throw new FalloProveedor("entrada-invalida", "reducción afín sin certificado"); }
    if (v.tipo === "incompatible") return { tipo: "vacio", lineal: v };
    if (v.tipo !== "familia" || v.baseNucleo.length !== 1) throw new FalloProveedor("no-soportado", "subespacio afín sin exactamente un parámetro libre");
    let parametro = "parametroRadical"; while (s.variables.includes(parametro)) parametro += "_0";
    const expresion = reducir(s, v, parametro, p), r = resolverEcuacionRadical({ expresion, variable: parametro }, opt);
    if (r.estado !== "calculado") throw new FalloProveedor(r.estado, r.motivo);
    return { tipo: "reducido", lineal: v, parametro, radical: r.valor, coordenadas: r.valor.tipo === "finitas" ? coordenadas(v, r.valor, parametro, p) : null };
  });
}
/** Checked row transformations bind the whole affine line to the source;
 * original radical reevaluation binds every finite point and every rejection.
 * No linear solving, elimination or root isolation runs here. */
export function verificarSistemaRadicalAfin(s: PeticionSistemaRadicalAfin, v: SistemaRadicalAfin, opciones: OpcionesExactas = {}): boolean {
  const r = conRecursos(opciones, p => {
    const a = preparar(s, p), opt = { recursos: p.r };
    if (!verificarLinealExacto(a.matriz, a.independientes, v.lineal, opt)) return false;
    if (v.tipo === "vacio") return v.lineal.tipo === "incompatible";
    if (v.tipo !== "reducido" || v.lineal.tipo !== "familia" || v.lineal.baseNucleo.length !== 1 || !/^[A-Za-z][A-Za-z0-9_]*$/.test(v.parametro) || v.parametro.length > 48 || s.variables.includes(v.parametro)) return false;
    const expresion = reducir(s, v.lineal, v.parametro, p);
    if (!verificarEcuacionRadical({ expresion, variable: v.parametro }, v.radical, opt)) return false;
    if (v.radical.tipo !== "finitas") return v.coordenadas === null;
    if (!v.coordenadas || v.coordenadas.length !== s.variables.length) return false;
    const esperadas = coordenadas(v.lineal, v.radical, v.parametro, p);
    return esperadas.every((q, i) => p.iguales(q, p.entrada(v.coordenadas![i])));
  });
  return r.estado === "calculado" && r.valor;
}
