import { CERO, UNO, negado, type Racional } from "../../math/racional";
import type { Polinomio } from "../../math/polinomio";
import { conRecursos, type ResultadoExacto } from "../transformar/exactos/proveedores";
import type { PolinomiosExactos } from "../transformar/exactos/polinomios";
import { FalloProveedor, type OpcionesExactas } from "../transformar/exactos/recursos";

export interface PeticionRecurrenciaRacional {
  /** u_n = c_1 u_(n-1) + ... + c_k u_(n-k), para n >= k. */
  readonly coeficientes: readonly Racional[];
  /** u_0,...,u_(k-1). */
  readonly iniciales: readonly Racional[];
}
export interface RecurrenciaRacionalExacta {
  /** Serie formal sum u_n z^n = numerador/denominador; D(0)=1. */
  readonly numerador: Polinomio; readonly denominador: Polinomio;
  readonly alcance: "todos-los-indices-enteros-no-negativos";
}
export interface TerminoRecurrenciaExacto {
  readonly indice: bigint; readonly valor: Racional;
  readonly recurrencia: RecurrenciaRacionalExacta;
}
function entrada(s: PeticionRecurrenciaRacional, p: PolinomiosExactos): { c: Racional[]; u: Racional[] } {
  const k = s.coeficientes.length;
  if (k < 1 || k > 24 || s.iniciales.length !== k) throw new FalloProveedor("entrada-invalida", "orden de recurrencia 1..24 y datos iniciales completos");
  p.r.grado(k); p.r.reservar(2 * k);
  return { c: s.coeficientes.map(q => p.r.entrada(q)), u: s.iniciales.map(q => p.r.entrada(q)) };
}
function fraccion(c: readonly Racional[], u: readonly Racional[], p: PolinomiosExactos): { N: Polinomio; D: Polinomio } {
  p.r.reservar(c.length + 1);
  const D = p.normal([UNO, ...c.map(negado)]), N = p.r.ceros(u.length);
  for (let j = 0; j < u.length; j++) {
    N[j] = u[j];
    for (let i = 1; i <= j; i++) N[j] = p.r.suma(N[j], negado(p.r.producto(c[i - 1], u[j - i])));
  }
  return { N: p.normal(N), D };
}
function construir(c: readonly Racional[], u: readonly Racional[], p: PolinomiosExactos): RecurrenciaRacionalExacta {
  const { N, D } = fraccion(c, u, p), g = p.mcd(N, D), A = p.exacta(N, g), B = p.exacta(D, g), escala = p.r.cociente(UNO, B[0]);
  return { numerador: p.escalar(A, escala), denominador: p.escalar(B, escala), alcance: "todos-los-indices-enteros-no-negativos" };
}
/** D*S=N caracteriza todos los coeficientes de la serie formal, junto con
 * los datos iniciales. Comprueba también la normalización y reducción. */
function comprobar(c: readonly Racional[], u: readonly Racional[], v: RecurrenciaRacionalExacta, p: PolinomiosExactos): boolean {
  if (v.alcance !== "todos-los-indices-enteros-no-negativos") return false;
  const N = p.entrada(v.numerador), D = p.entrada(v.denominador);
  if (!D.length || D[0].n !== 1n || D[0].d !== 1n || p.mcd(N, D).length !== 1) return false;
  // Recupera los primeros k términos de la fracción recibida, sin generar N.
  const serie = p.r.ceros(u.length);
  for (let j = 0; j < u.length; j++) {
    serie[j] = N[j] ?? CERO;
    for (let i = 1; i <= j && i < D.length; i++) serie[j] = p.r.suma(serie[j], negado(p.r.producto(D[i], serie[j - i])));
    if (p.r.comparar(serie[j], u[j])) return false;
  }
  // El producto con el denominador ORIGINAL debe ser un polinomio de grado
  // <k. Ello prueba la recurrencia a partir de k, incluso tras cancelaciones.
  const originalD = p.normal([UNO, ...c.map(negado)]), Q = p.dividir(p.producto(N, originalD), D);
  return !Q.resto.length && Q.cociente.length <= c.length;
}
function indiceValido(n: bigint, p: PolinomiosExactos): void {
  if (typeof n !== "bigint" || n < 0n) throw new FalloProveedor("entrada-invalida", "índice entero no negativo bigint");
  p.r.entrada({ n, d: 1n });
  if (n >= (1n << 128n)) throw new FalloProveedor("no-soportado", "índice fuera de 128 bits");
}
/** Kitamasa: x^n modulo el polinomio característico de la recurrencia. */
function termino(c: readonly Racional[], u: readonly Racional[], n: bigint, p: PolinomiosExactos): Racional {
  if (n < BigInt(u.length)) return u[Number(n)];
  p.r.reservar(c.length + 1);
  const C = [...c].reverse().map(negado); C.push(UNO);
  let A: Polinomio = [UNO], B = p.dividir([CERO, UNO], C).resto;
  while (n) {
    p.r.paso(); if (n & 1n) A = p.dividir(p.producto(A, B), C).resto;
    n >>= 1n; if (n) B = p.dividir(p.producto(B, B), C).resto;
  }
  let valor = CERO;
  for (let i = 0; i < A.length; i++) valor = p.r.suma(valor, p.r.producto(A[i], u[i]));
  return valor;
}
/** Verificador distinto: extracción binaria de coeficientes (Bostan–Mori).
 * N(z)/D(z) = N(z)D(-z) / (D(z)D(-z)); separa paridad n en cada paso. */
function coeficiente(v: RecurrenciaRacionalExacta, n: bigint, p: PolinomiosExactos): Racional {
  let N = p.entrada(v.numerador), D = p.entrada(v.denominador);
  while (n) {
    p.r.paso(); p.r.reservar(D.length);
    const opuesto = D.map((q, i) => i % 2 ? negado(q) : q), A = p.producto(N, opuesto), B = p.producto(D, opuesto);
    if (B.some((q, i) => i % 2 && q.n !== 0n)) throw new Error("producto de paridad incoherente");
    p.r.reservar(A.length + B.length);
    N = p.normal(A.filter((_, i) => i % 2 === Number(n & 1n)));
    D = p.normal(B.filter((_, i) => !(i % 2))); n >>= 1n;
  }
  return p.r.cociente(N[0] ?? CERO, D[0]);
}
export function resolverRecurrenciaRacional(s: PeticionRecurrenciaRacional, opciones: OpcionesExactas = {}): ResultadoExacto<RecurrenciaRacionalExacta> {
  return conRecursos(opciones, p => { const { c, u } = entrada(s, p); return construir(c, u, p); });
}
export function verificarRecurrenciaRacional(s: PeticionRecurrenciaRacional, v: RecurrenciaRacionalExacta, opciones: OpcionesExactas = {}): boolean {
  const r = conRecursos(opciones, p => { const { c, u } = entrada(s, p); return comprobar(c, u, v, p); });
  return r.estado === "calculado" && r.valor;
}
export function terminoRecurrenciaRacional(s: PeticionRecurrenciaRacional, n: bigint, opciones: OpcionesExactas = {}): ResultadoExacto<TerminoRecurrenciaExacto> {
  return conRecursos(opciones, p => { indiceValido(n, p); const { c, u } = entrada(s, p);
    return { indice: n, valor: termino(c, u, n, p), recurrencia: construir(c, u, p) };
  });
}
export function verificarTerminoRecurrencia(s: PeticionRecurrenciaRacional, n: bigint, v: TerminoRecurrenciaExacto, opciones: OpcionesExactas = {}): boolean {
  const r = conRecursos(opciones, p => { indiceValido(n, p); const { c, u } = entrada(s, p);
    if (v.indice !== n || !comprobar(c, u, v.recurrencia, p)) return false;
    return p.r.comparar(p.r.entrada(v.valor), coeficiente(v.recurrencia, n, p)) === 0;
  });
  return r.estado === "calculado" && r.valor;
}
