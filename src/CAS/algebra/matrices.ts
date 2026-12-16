import { esLista } from "../nucleo/lista";
import { CERO, UNO, negado, type Racional } from "../../math/racional";
import type { Polinomio } from "../../math/polinomio";
import { resolverLinealExacto, verificarLinealExacto, type CertificadoLineal } from "./lineal";
import { conRecursos, type ResultadoExacto } from "../transformar/exactos/proveedores";
import { FalloProveedor, type RecursosExactos, type OpcionesExactas } from "../transformar/exactos/recursos";
import type { PolinomiosExactos } from "../transformar/exactos/polinomios";

export type MatrizRacional = readonly (readonly Racional[])[];
export interface InerciaExacta { readonly positivos: number; readonly negativos: number; readonly ceros: number }
export interface AnalisisMatrizExacta {
  readonly filas: number; readonly columnas: number; readonly rango: number;
  readonly baseNucleo: readonly (readonly Racional[])[]; readonly certificadoRango: CertificadoLineal;
  /** Ausente para matrices rectangulares; inversa null significa singular. */
  readonly cuadrada?: { readonly traza: Racional; readonly determinante: Racional;
    readonly inversa: MatrizRacional | null; readonly caracteristico: Polinomio; readonly inercia?: InerciaExacta };
}
function entrada(a: MatrizRacional, r: RecursosExactos): Racional[][] {
  if (!esLista(a) || !a.length || a.length > 24 || !esLista(a[0]) || !a[0].length || a[0].length > 24)
    throw new FalloProveedor("entrada-invalida", "dimensiones matriciales (1..24)");
  r.reservar(a.length * a[0].length);
  return a.map(f => { if (!esLista(f) || f.length !== a[0].length) throw new FalloProveedor("entrada-invalida", "matriz irregular"); return f.map(q => r.entrada(q)); });
}
const igual = (a: Racional, b: Racional): boolean => a.n === b.n && a.d === b.d;
function identidad(n: number, r: RecursosExactos): Racional[][] {
  r.reservar(n * n); return Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => i === j ? UNO : CERO));
}
function multiplicar(a: MatrizRacional, b: MatrizRacional, r: RecursosExactos): Racional[][] {
  r.reservar(a.length * b[0].length);
  return a.map(f => b[0].map((_, j) => f.reduce((s, q, k) => r.suma(s, r.producto(q, b[k][j])), CERO)));
}
function traza(a: MatrizRacional, r: RecursosExactos): Racional { return a.reduce((s, f, i) => r.suma(s, f[i]), CERO); }
const simetrica = (a: MatrizRacional): boolean => a.every((f, i) => f.every((q, j) => igual(q, a[j][i])));
/** Congruencia simétrica exacta. Un pivote de diagonal nula con entrada fuera
 * de diagonal usa un bloque 2×2 con un signo positivo y otro negativo. */
function inerciaCongruencia(a: MatrizRacional, r: RecursosExactos): InerciaExacta {
  let b = a.map(f => [...f]), positivos = 0, negativos = 0, ceros = 0; r.reservar(a.length * a.length);
  const mover = (desde: number, hasta: number): void => { [b[desde], b[hasta]] = [b[hasta], b[desde]]; for (const f of b) [f[desde], f[hasta]] = [f[hasta], f[desde]]; };
  while (b.length) {
    r.paso(); const n = b.length, k = b.findIndex((f, i) => f[i].n !== 0n);
    if (k >= 0) {
      mover(k, 0); const d = b[0][0]; if (d.n > 0n) positivos++; else negativos++;
      r.reservar((n - 1) ** 2);
      b = b.slice(1).map((f, i) => f.slice(1).map((q, j) => r.suma(q, negado(r.cociente(r.producto(b[i + 1][0], b[0][j + 1]), d)))));
    } else {
      let i = -1, j = -1; for (let u = 0; u < n && i < 0; u++) for (let v = u + 1; v < n; v++) if (b[u][v].n) { i = u; j = v; break; }
      if (i < 0) { ceros += n; break; }
      mover(i, 0); mover(j, 1); const d = b[0][1]; positivos++; negativos++; r.reservar((n - 2) ** 2);
      b = b.slice(2).map((f, i) => f.slice(2).map((q, j) => r.suma(q, negado(r.cociente(r.suma(r.producto(b[i + 2][0], b[1][j + 2]), r.producto(b[i + 2][1], b[0][j + 2])), d)))));
    }
  }
  return { positivos, negativos, ceros };
}
/** Comprobación independiente mediante recuento espectral de Sturm, incluyendo
 * multiplicidades y la raíz cero como extremo cerrado de (-c,0]. */
function inerciaSturm(c: Polinomio, p: PolinomiosExactos): InerciaExacta {
  let positivos = 0, negativos = 0, ceros = 0;
  for (const f of p.factorizar(c).factores) {
    const cadena = p.sturm(f.factor), cota = p.cota(f.factor), v0 = p.variaciones(cadena, CERO), cero = f.factor[0].n === 0n ? 1 : 0;
    negativos += f.multiplicidad * (p.variaciones(cadena, negado(cota)) - v0 - cero);
    positivos += f.multiplicidad * (v0 - p.variaciones(cadena, cota)); ceros += f.multiplicidad * cero;
  }
  return { positivos, negativos, ceros };
}

/** Faddeev–LeVerrier sobre Q. Los coeficientes se almacenan en orden ascendente,
 * igual que los proveedores polinómicos. No aproxima valores propios. */
function caracteristico(a: MatrizRacional, r: RecursosExactos): Polinomio {
  const n = a.length; r.grado(n); const c = r.ceros(n + 1); c[n] = UNO; let b = identidad(n, r);
  for (let k = 1; k <= n; k++) {
    b = multiplicar(a, b, r); const coef = negado(r.cociente(traza(b, r), r.racional(BigInt(k)))); c[n - k] = coef;
    for (let i = 0; i < n; i++) b[i][i] = r.suma(b[i][i], coef);
  }
  return c;
}
/** Bareiss con intercambio de filas. Se usa en comprobación, independiente de
 * las identidades de trazas del generador del polinomio característico. */
function determinanteBareiss(a: MatrizRacional, r: RecursosExactos): Racional {
  r.reservar(a.length * a.length); const b = a.map(f => [...f]), n = b.length; let anterior = UNO, signo = 1;
  for (let k = 0; k < n - 1; k++) {
    r.paso(); const i = b.findIndex((f, i) => i >= k && f[k].n !== 0n); if (i < 0) return CERO;
    if (i !== k) { [b[i], b[k]] = [b[k], b[i]]; signo *= -1; }
    const pivot = b[k][k];
    for (let i = k + 1; i < n; i++) {
      for (let j = k + 1; j < n; j++) b[i][j] = r.cociente(r.suma(r.producto(pivot, b[i][j]), negado(r.producto(b[i][k], b[k][j]))), anterior);
      b[i][k] = CERO;
    }
    anterior = pivot;
  }
  return signo > 0 ? b[n - 1][n - 1] : negado(b[n - 1][n - 1]);
}
export function analizarMatrizExacta(a: MatrizRacional, opciones: OpcionesExactas = {}): ResultadoExacto<AnalisisMatrizExacta> {
  return conRecursos(opciones, p => {
    const b = entrada(a, p.r), m = b.length, n = b[0].length;
    const lineal = resolverLinealExacto(b, p.r.ceros(m), { recursos: p.r });
    if (lineal.estado !== "demostrada") throw new FalloProveedor(lineal.estado, lineal.motivo);
    if (lineal.tipo === "incompatible") throw new Error("El sistema homogéneo no puede ser incompatible");
    const general = { filas: m, columnas: n, rango: lineal.rango, baseNucleo: lineal.baseNucleo, certificadoRango: lineal.certificado };
    if (m !== n) return general;
    const c = caracteristico(b, p.r);
    return { ...general, cuadrada: { traza: traza(b, p.r), determinante: n % 2 ? negado(c[0]) : c[0],
      inversa: lineal.rango === n ? lineal.certificado.transformacion : null, caracteristico: c,
      ...(simetrica(b) ? { inercia: inerciaCongruencia(b, p.r) } : {}) } };
  });
}

/** El criterio de rango certifica la base completa del núcleo. La inversa se
 * comprueba por productos; n+1 determinantes prueban el polinomio de grado n. */
export function verificarMatrizExacta(a: MatrizRacional, v: AnalisisMatrizExacta, opciones: OpcionesExactas = {}): boolean {
  const resultado = conRecursos(opciones, p => {
    const b = entrada(a, p.r), m = b.length, n = b[0].length;
    if (v.filas !== m || v.columnas !== n) return false;
    if (!verificarLinealExacto(b, p.r.ceros(m), { estado: "demostrada", tipo: v.rango === n ? "unica" : "familia",
      rango: v.rango, particular: p.r.ceros(n), baseNucleo: v.baseNucleo, certificado: v.certificadoRango, estadisticas: { ...p.r.estadisticas } }, { recursos: p.r })) return false;
    if (m !== n) return v.cuadrada === undefined;
    if (!v.cuadrada) return false; const c = v.cuadrada;
    const poly = p.entrada(c.caracteristico); if (poly.length !== n + 1 || !igual(poly[n], UNO)) return false;
    if (!igual(p.r.entrada(c.traza), traza(b, p.r)) || !igual(p.r.entrada(c.determinante), determinanteBareiss(b, p.r))) return false;
    for (let k = 0; k <= n; k++) {
      const x = p.r.racional(BigInt(k)); p.r.reservar(n * n);
      const t = b.map((f, i) => f.map((q, j) => p.r.suma(i === j ? x : CERO, negado(q))));
      if (!igual(p.evaluar(poly, x), determinanteBareiss(t, p.r))) return false;
    }
    if (simetrica(b)) {
      if (!c.inercia) return false; const i = inerciaSturm(poly, p);
      if (i.positivos !== c.inercia.positivos || i.negativos !== c.inercia.negativos || i.ceros !== c.inercia.ceros || i.positivos + i.negativos + i.ceros !== n) return false;
    } else if (c.inercia !== undefined) return false;
    if (v.rango < n) return c.inversa === null && c.determinante.n === 0n;
    if (!c.inversa || c.determinante.n === 0n) return false;
    const inv = entrada(c.inversa, p.r); if (inv.length !== n || inv[0].length !== n) return false;
    const izq = multiplicar(b, inv, p.r), der = multiplicar(inv, b, p.r);
    return izq.every((f, i) => f.every((q, j) => igual(q, i === j ? UNO : CERO) && igual(der[i][j], q)));
  });
  return resultado.estado === "calculado" && resultado.valor;
}

/** Exponenciación binaria exacta, incluyendo A^0. Potencias negativas exigen
 * invertibilidad comprobada; no devuelven una pseudoinversa para A singular. */
export function potenciaMatrizExacta(a: MatrizRacional, exponente: number, opciones: OpcionesExactas = {}): ResultadoExacto<MatrizRacional> {
  return conRecursos(opciones, p => {
    let b = entrada(a, p.r); if (b.length !== b[0].length || !Number.isSafeInteger(exponente) || Math.abs(exponente) > 4096)
      throw new FalloProveedor("entrada-invalida", "potencia matricial: matriz cuadrada y exponente entero -4096..4096");
    if (exponente < 0) {
      const v = analizarMatrizExacta(b, { recursos: p.r });
      if (v.estado !== "calculado") throw new FalloProveedor(v.estado, v.motivo);
      if (!v.valor.cuadrada?.inversa) throw new FalloProveedor("no-soportado", "potencia negativa de matriz singular");
      if (!verificarMatrizExacta(b, v.valor, { recursos: p.r })) {
        p.r.paso(0); throw new Error("La inversa matricial no superó la comprobación");
      }
      b = v.valor.cuadrada.inversa.map(f => [...f]);
    }
    let n = Math.abs(exponente), resultado = identidad(b.length, p.r);
    while (n) { p.r.paso(); if (n % 2) resultado = multiplicar(resultado, b, p.r); n = Math.floor(n / 2); if (n) b = multiplicar(b, b, p.r); }
    return resultado;
  });
}
