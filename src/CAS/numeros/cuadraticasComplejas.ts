import type { Polinomio } from "../../math/polinomio";
import { type Racional, negado } from "../../math/racional";
import { RecursosExactos, bits } from "../transformar/exactos/recursos";
import { encerrarNumeroAlgebraicoConRecursos } from "./cotasAlgebraico";
import { type IntervaloReal, redondear, siguientePrecision } from "./intervalosReales";
import type { DiscoRaizCompleja, PeticionRaicesComplejas } from "./raicesComplejas";

const cero: Racional = Object.freeze({ n: 0n, d: 1n });
const uno: Racional = Object.freeze({ n: 1n, d: 1n });
const absoluto = (a: Racional): Racional => a.n < 0n ? negado(a) : a;

/** Local exact arithmetic for the quadratic shift. Reducing common factors
 * BEFORE multiplication avoids artificial huge intermediates. All allocations,
 * Euclidean reductions and integer products use the original resource session;
 * this does not change shared arithmetic or its limits. */
class Exactos {
  constructor(readonly r: RecursosExactos) {}
  sumar(a: Racional, b: Racional): Racional {
    const r = this.r, denominadores = r.racional(a.d, b.d);
    const n = r.multiplicarEnteros(a.n, denominadores.d), m = r.multiplicarEnteros(b.n, denominadores.n);
    r.comprobarBits(Math.max(bits(n), bits(m)) + 1);
    return r.racional(n + m, r.multiplicarEnteros(a.d, denominadores.d));
  }
  multiplicar(a: Racional, b: Racional): Racional {
    const x = this.r.racional(a.n, b.d), y = this.r.racional(b.n, a.d);
    return this.r.producto(x, y);
  }
  dividir(a: Racional, b: Racional): Racional {
    return this.multiplicar(a, this.r.racional(b.d, b.n));
  }
  intervalo(a: IntervaloReal, b: IntervaloReal): IntervaloReal {
    return { inferior: this.sumar(a.inferior, b.inferior), superior: this.sumar(a.superior, b.superior) };
  }
  escalar(a: IntervaloReal, q: Racional): IntervaloReal {
    const x = this.multiplicar(a.inferior, q), y = this.multiplicar(a.superior, q);
    return q.n >= 0n ? { inferior: x, superior: y } : { inferior: y, superior: x };
  }
}

/** Exact quadratic Taylor coefficients, independently recomputed at an offered
 * rational center. No seed, square root, Newton step or proposal is trusted.
 * Radius zero is handled separately by the caller's linear-only contract. */
export function probarDiscoCuadratico(f: Polinomio, v: DiscoRaizCompleja, r: RecursosExactos): boolean {
  const q = new Exactos(r), [c, b, a] = f, u = v.centro.real, w = v.centro.imaginaria;
  const au = q.multiplicar(a, u), aw = q.multiplicar(a, w);
  const dr = q.sumar(b, q.sumar(au, au)), di = q.sumar(aw, aw);
  const fr = q.sumar(q.sumar(c, q.multiplicar(q.sumar(b, au), u)), negado(q.multiplicar(aw, w)));
  const fi = q.multiplicar(dr, w);
  const pendiente = r.comparar(absoluto(dr), absoluto(di)) >= 0 ? absoluto(dr) : absoluto(di);
  if (!pendiente.n) return false;
  const error = q.sumar(q.dividir(q.sumar(absoluto(fr), absoluto(fi)), v.radio), q.multiplicar(absoluto(a), v.radio));
  return r.comparar(error, pendiente) < 0;
}

/** Exact floor(log2(q)), for positive rationals only. Used to choose a scale,
 * never to compare mathematical values or certify a root. */
function exponente(q: Racional, r: RecursosExactos): number {
  let e = bits(q.n) - bits(q.d);
  r.comprobarBits(Math.abs(e) + 1);
  const menor = e >= 0 ? q.n < r.multiplicarEnteros(q.d, 1n << BigInt(e))
    : r.multiplicarEnteros(q.n, 1n << BigInt(-e)) < q.d;
  if (menor) e--;
  return e;
}
function potenciaDos(e: number, r: RecursosExactos): Racional {
  r.comprobarBits(Math.abs(e) + 1);
  return e >= 0 ? r.racional(1n << BigInt(e)) : r.racional(1n, 1n << BigInt(-e));
}
const negar = (a: IntervaloReal): IntervaloReal => ({ inferior: negado(a.superior), superior: negado(a.inferior) });

/** Scaled quadratic proposals avoid binary64 underflow and cancellation.
 * The square root is evaluated on [1,4), then exactly rescaled. For real roots,
 * Vieta supplies the small root from the far root without subtracting two nearly
 * equal quantities. Proposed disks remain approximate and require the caller's
 * independent Rouché, separation, degree-count and final-width checks. */
export function* candidatosCuadraticos(f: Polinomio, factor: number, multiplicidad: number,
  s: PeticionRaicesComplejas, r: RecursosExactos, bitsMinimos: number,
  aceptados: readonly (DiscoRaizCompleja | undefined)[]): Generator<readonly DiscoRaizCompleja[]> {
  const q = new Exactos(r), [c, b, a] = f;
  const m = negado(q.dividir(b, q.sumar(a, a))), productoRaices = q.dividir(c, a);
  const h2 = q.sumar(q.multiplicar(m, m), negado(productoRaices));
  if (!h2.n) throw new Error("factor cuadrático repetido en una factorización libre de cuadrados");
  const escala = potenciaDos(Math.floor(exponente(absoluto(h2), r) / 2), r);
  const normalizado = q.dividir(absoluto(h2), q.multiplicar(escala, escala));
  for (let trabajo = Math.max(64, bitsMinimos); trabajo <= 2048;) {
    r.paso();
    const sqrt = encerrarNumeroAlgebraicoConRecursos({ tipo: "radical", radicando: normalizado, indice: 2 }, trabajo, r);
    const h = q.escalar(sqrt, escala), punto = { inferior: m, superior: m }, origen = { inferior: cero, superior: cero };
    let cajas: { real: IntervaloReal; imaginaria: IntervaloReal }[];
    if (h2.n < 0n) cajas = [{ real: punto, imaginaria: h }, { real: punto, imaginaria: negar(h) }];
    else {
      const lejana = q.intervalo(punto, m.n >= 0n ? h : negar(h));
      if (lejana.inferior.n <= 0n && lejana.superior.n >= 0n)
        throw new Error("la propuesta cuadrática lejana debe excluir cero");
      const reciproca = { inferior: q.dividir(uno, lejana.superior), superior: q.dividir(uno, lejana.inferior) };
      cajas = [{ real: lejana, imaginaria: origen }, { real: q.escalar(reciproca, productoRaices), imaginaria: origen }];
    }
    const discos = cajas.map((caja, indice) => {
      // A root that already passed final precision and exact Rouché replay
      // does not need the other root's much finer absolute grid (Vieta pairs
      // can differ by thousands of binary orders of magnitude).
      if (aceptados[indice]) return aceptados[indice];
      r.reservar(1);
      const max = (x: Racional, y: Racional): Racional => r.comparar(x, y) >= 0 ? x : y;
      const magnitud = max(max(absoluto(caja.real.inferior), absoluto(caja.real.superior)),
        max(absoluto(caja.imaginaria.inferior), absoluto(caja.imaginaria.superior)));
      const escalaCentro = magnitud.n && r.comparar(magnitud, h.inferior) < 0 ? magnitud : h.inferior;
      const rejilla = Math.max(1, trabajo - exponente(escalaCentro, r));
      const real = redondear(caja.real, rejilla, r), imaginaria = redondear(caja.imaginaria, rejilla, r);
      const ancho = max(q.sumar(real.superior, negado(real.inferior)), q.sumar(imaginaria.superior, negado(imaginaria.inferior)));
      const radio = q.sumar(q.sumar(ancho, ancho), q.multiplicar(escalaCentro, potenciaDos(-trabajo, r)));
      const mitad = (x: IntervaloReal): Racional => q.dividir(q.sumar(x.inferior, x.superior), r.racional(2n));
      const centro = { real: mitad(real), imaginaria: mitad(imaginaria) };
      const expandir = (x: Racional): IntervaloReal => ({ inferior: q.sumar(x, negado(radio)), superior: q.sumar(x, radio) });
      return { factor, multiplicidad, centro, radio, bitsTrabajo: trabajo,
        real: expandir(centro.real), imaginaria: expandir(centro.imaginaria) };
    });
    yield discos;
    if (trabajo === 2048) break;
    trabajo = Math.max(...discos.map(d => siguientePrecision(trabajo, s, [d.real, d.imaginaria], r)));
  }
  r.limite("raíces cuadráticas: separación o precisión no certificadas");
}
