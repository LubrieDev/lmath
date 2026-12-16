import type { Expresion } from "../nucleo/expresion";
import type { Algebraico } from "../numeros/algebraico";
import type { Polinomio } from "../../math/polinomio";
import { UNO, CERO, negado, type Racional } from "../../math/racional";
import { conRecursos, extraerFraccion, type FraccionExacta, type ResultadoExacto } from "../transformar/exactos/proveedores";
import { verificarProveedorExacto } from "../transformar/exactos/verificar";
import type { PolinomiosExactos } from "../transformar/exactos/polinomios";
import { FalloProveedor, type OpcionesExactas } from "../transformar/exactos/recursos";

export type OperadorRacional = "=" | "!=" | "<" | "<=" | ">" | ">=";
export interface PeticionRelacionRacional { readonly expresion: Expresion; readonly variable: string; readonly operador: OperadorRacional }
export interface ConjuntoRacionalReal {
  readonly variable: string; readonly operador: OperadorRacional; readonly criticos: readonly Algebraico[];
  /** Intervalos abiertos (-infinito,c0), (c0,c1), ..., (cn,infinito). */
  readonly intervalos: readonly boolean[];
  /** Inclusión individual de cada raíz crítica, sin cerrar un polo o agujero. */
  readonly puntos: readonly boolean[];
  readonly muestras: readonly Racional[]; readonly exclusiones: readonly Polinomio[];
  readonly polinomioCritico: Polinomio; readonly dominioVacio: boolean;
  readonly alcance: "todos-los-reales-del-dominio-original";
}
function fraccion(s: PeticionRelacionRacional, p: PolinomiosExactos): FraccionExacta {
  if (!["=", "!=", "<", "<=", ">", ">="].includes(s.operador)) throw new FalloProveedor("entrada-invalida", "operador de relación racional");
  return extraerFraccion(s.expresion, s.variable, p);
}
function critico(f: FraccionExacta, p: PolinomiosExactos): Polinomio {
  let q: Polinomio = [UNO]; const factores: Polinomio[] = [];
  for (const a of [f.numerador, f.denominador, ...f.exclusiones]) {
    if (a.length < 2) continue; const b = p.libre(a);
    if (factores.some(a => p.iguales(a, b))) continue; factores.push(b); q = p.producto(q, b);
  }
  return p.libre(q);
}
const admite = (signo: number, op: OperadorRacional): boolean => {
  switch (op) { case "=": return signo === 0; case "!=": return signo !== 0; case "<": return signo < 0;
    case "<=": return signo <= 0; case ">": return signo > 0; case ">=": return signo >= 0; }
};
function signo(f: FraccionExacta, x: Racional, p: PolinomiosExactos): number | null {
  if (f.exclusiones.some(q => !p.evaluar(q, x).n)) return null;
  const a = p.evaluar(f.numerador, x).n, b = p.evaluar(f.denominador, x).n; if (!b) return null;
  return !a ? 0 : (a > 0n ? 1 : -1) * (b > 0n ? 1 : -1);
}
function punto(f: FraccionExacta, raiz: Algebraico, op: OperadorRacional, p: PolinomiosExactos): boolean {
  const ceroEnRaiz = (q: Polinomio): boolean => {
    if (!q.length) return true; if (q.length === 1) return false;
    const g = p.mcd(q, raiz.polinomio), cadena = p.sturm(g);
    return p.variaciones(cadena, raiz.a) - p.variaciones(cadena, raiz.b) === 1;
  };
  if (f.exclusiones.some(ceroEnRaiz) || ceroEnRaiz(f.denominador)) return false;
  if (ceroEnRaiz(f.numerador)) return admite(0, op);
  // Todos los ceros de cada factor figuran entre los críticos. Si el factor
  // no se anula en esta raíz aislada, tiene signo constante en su intervalo.
  const x = p.r.cociente(p.r.suma(raiz.a, raiz.b), p.r.racional(2n));
  const v = signo(f, x, p); return v !== null && admite(v, op);
}
function separar(raices: readonly Algebraico[], p: PolinomiosExactos): Algebraico[] {
  const salida = raices.map(r => ({ ...r }));
  const refinar = (r: Algebraico): Algebraico => {
    const m = p.r.cociente(p.r.suma(r.a, r.b), p.r.racional(2n)), s = p.sturm(r.polinomio);
    return p.variaciones(s, r.a) - p.variaciones(s, m) === 1 ? { ...r, b: m } : { ...r, a: m };
  };
  for (let i = 1; i < salida.length; i++) while (p.r.comparar(salida[i - 1].b, salida[i].a) >= 0) {
    p.r.paso(); salida[i - 1] = refinar(salida[i - 1]); salida[i] = refinar(salida[i]);
  }
  return salida;
}
export function resolverRelacionRacional(s: PeticionRelacionRacional, opciones: OpcionesExactas = {}): ResultadoExacto<ConjuntoRacionalReal> {
  return conRecursos(opciones, p => {
    const f = fraccion(s, p), dominioVacio = f.exclusiones.some(q => !q.length), polinomioCritico = dominioVacio ? [UNO] : critico(f, p);
    const criticos = separar(p.raices(polinomioCritico), p), muestras: Racional[] = [];
    if (!criticos.length) muestras.push(CERO);
    else { muestras.push(p.r.suma(criticos[0].a, negado(UNO)));
      for (let i = 1; i < criticos.length; i++) muestras.push(p.r.cociente(p.r.suma(criticos[i - 1].b, criticos[i].a), p.r.racional(2n)));
      muestras.push(p.r.suma(criticos[criticos.length - 1].b, UNO)); }
    const intervalos = muestras.map(x => { const v = dominioVacio ? null : signo(f, x, p); return v !== null && admite(v, s.operador); });
    const puntos = criticos.map(r => punto(f, r, s.operador, p));
    return { variable: s.variable, operador: s.operador, criticos, intervalos, puntos, muestras,
      exclusiones: f.exclusiones, polinomioCritico, dominioVacio, alcance: "todos-los-reales-del-dominio-original" };
  });
}
/** Verifica la cobertura de todos los puntos críticos con Sturm, la pertenencia
 * de las muestras a cada celda sin raíces y los signos originales. No repite
 * el aislamiento o la selección de muestras del generador. */
export function verificarRelacionRacional(s: PeticionRelacionRacional, v: ConjuntoRacionalReal, opciones: OpcionesExactas = {}): boolean {
  const r = conRecursos(opciones, p => {
    const f = fraccion(s, p), vacio = f.exclusiones.some(q => !q.length), q = vacio ? [UNO] : critico(f, p), n = v.criticos.length;
    if (v.variable !== s.variable || v.operador !== s.operador || v.dominioVacio !== vacio || v.alcance !== "todos-los-reales-del-dominio-original" ||
      v.intervalos.length !== n + 1 || v.puntos.length !== n || v.muestras.length !== n + 1 ||
      !p.iguales(q, p.entrada(v.polinomioCritico)) || v.exclusiones.length !== f.exclusiones.length ||
      f.exclusiones.some((q, i) => !p.iguales(q, p.entrada(v.exclusiones[i])))) return false;
    if (verificarProveedorExacto({ operacion: "raices", polinomio: q }, { operacion: "raices", raices: v.criticos }, { recursos: p.r }).estado !== "demostrada") return false;
    for (let i = 0; i <= n; i++) {
      const x = p.r.entrada(v.muestras[i]);
      if ((i > 0 && p.r.comparar(x, v.criticos[i - 1].b) <= 0) || (i < n && p.r.comparar(x, v.criticos[i].a) >= 0)) return false;
      const signoOriginal = vacio ? null : signo(f, x, p), incluido = signoOriginal !== null && admite(signoOriginal, s.operador);
      if (v.intervalos[i] !== incluido) return false;
    }
    return v.criticos.every((raiz, i) => v.puntos[i] === punto(f, raiz, s.operador, p));
  });
  return r.estado === "calculado" && r.valor;
}
