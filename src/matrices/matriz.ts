import { entero, entre, esNulo, mas, menos, por, seguroIguales, valor, type Valor } from "../geometria/surdo";

export interface Matriz {
  readonly filas: readonly (readonly Valor[])[];
  /** Columnas a la izquierda de la raya de una matriz ampliada. */
  readonly corte?: number;
}

const CERO = entero(0), UNO = entero(1);
const TOLERANCIA = 1e-10;

export const altoDe = (m: Matriz): number => m.filas.length;
export const anchoDe = (m: Matriz): number => m.filas[0].length;
export const esCuadrada = (m: Matriz): boolean => altoDe(m) === anchoDe(m);
export const mismaForma = (a: Matriz, b: Matriz): boolean => altoDe(a) === altoDe(b) && anchoDe(a) === anchoDe(b);
export const esExacta = (m: Matriz): boolean => m.filas.every((f) => f.every((v) => v.x !== null));
export const crear = (alto: number, ancho: number, f: (i: number, j: number) => Valor, corte?: number): Matriz =>
  ({ filas: Array.from({ length: alto }, (_, i) => Array.from({ length: ancho }, (__, j) => f(i, j))), ...(corte ? { corte } : {}) });
export const identidad = (n: number, k: Valor = UNO): Matriz => crear(n, n, (i, j) => i === j ? k : CERO);
export const columna = (m: Matriz, j: number): readonly Valor[] => m.filas.map((f) => f[j]);
export const columnas = (m: Matriz, desde: number, hasta: number): Matriz => crear(altoDe(m), hasta - desde, (i, j) => m.filas[i][desde + j]);
export const ampliar = (a: Matriz, b: Matriz): Matriz => ({ filas: a.filas.map((f, i) => [...f, ...b.filas[i]]), corte: anchoDe(a) });
const aplicar = (m: Matriz, f: (v: Valor) => Valor): Matriz => crear(altoDe(m), anchoDe(m), (i, j) => f(m.filas[i][j]), m.corte);

const escalaDe = (m: Matriz): number => Math.max(1, ...m.filas.flatMap((f) => f.map((v) => Math.abs(v.n))));
const casiNulo = (v: Valor, escala: number, tolerancia = TOLERANCIA): boolean => v.x ? esNulo(v) : Math.abs(v.n) <= tolerancia * escala;
export const esNula = (m: Matriz): boolean => { const e = escalaDe(m); return m.filas.every((f) => f.every((v) => casiNulo(v, e))); };
export const igualesM = (a: Matriz, b: Matriz): boolean =>
  mismaForma(a, b) && a.filas.every((f, i) => f.every((v, j) => seguroIguales(v, b.filas[i][j]) || (!(v.x && b.filas[i][j].x) && Math.abs(v.n - b.filas[i][j].n) < 1e-9 * Math.max(1, Math.abs(v.n)))));

export const sumarM = (a: Matriz, b: Matriz): Matriz => crear(altoDe(a), anchoDe(a), (i, j) => mas(a.filas[i][j], b.filas[i][j]));
export const restarM = (a: Matriz, b: Matriz): Matriz => crear(altoDe(a), anchoDe(a), (i, j) => menos(a.filas[i][j], b.filas[i][j]));
export const escalarM = (k: Valor, a: Matriz): Matriz => aplicar(a, (v) => por(k, v));
export const transponer = (a: Matriz): Matriz => crear(anchoDe(a), altoDe(a), (i, j) => a.filas[j][i]);
export const multiplicarM = (a: Matriz, b: Matriz): Matriz =>
  crear(altoDe(a), anchoDe(b), (i, j) => a.filas[i].reduce((s, v, k) => mas(s, por(v, b.filas[k][j])), CERO));
export const traza = (a: Matriz): Valor => a.filas.reduce((s, f, i) => mas(s, f[i]), CERO);

export type OperacionFila =
  | { readonly op: "cambio"; readonly i: number; readonly j: number }
  | { readonly op: "escala"; readonly i: number; readonly k: Valor }
  /** `R_i → R_i − k·R_j` */
  | { readonly op: "resta"; readonly i: number; readonly j: number; readonly k: Valor };
export interface PasoFilas { readonly ops: readonly OperacionFila[]; readonly matriz: Matriz }
export interface Reduccion {
  readonly inicial: Matriz;
  readonly pasos: readonly PasoFilas[];
  readonly matriz: Matriz;
  /** La columna del pivote de cada fila no nula. */
  readonly pivotes: readonly number[];
  readonly cambios: number;
}
export type ModoReduccion = "triangular" | "escalonada" | "reducida";

const esUno = (v: Valor): boolean => v.x ? seguroIguales(v, UNO) : v.n === 1;

/** Reduce por filas anotando cada paso. `hasta` limita las columnas donde se buscan pivotes. */
export function reducir(inicial: Matriz, modo: ModoReduccion, hasta = inicial.corte ?? anchoDe(inicial), tolerancia = TOLERANCIA): Reduccion {
  const escala = escalaDe(inicial), nulo = (v: Valor): boolean => casiNulo(v, escala, tolerancia), limpiar = (v: Valor): Valor => nulo(v) ? CERO : v;
  let m = aplicar(inicial, limpiar);
  const pasos: PasoFilas[] = [], pivotes: number[] = [];
  let cambios = 0;
  const anotar = (ops: readonly OperacionFila[], filas: Matriz["filas"]): void => {
    m = { ...m, filas };
    pasos.push({ ops, matriz: m });
  };
  for (let c = 0, r = 0; c < hasta && r < altoDe(m); c++) {
    const candidatas = m.filas.map((f, i) => ({ i, v: f[c] })).filter(({ i, v }) => i >= r && !nulo(v));
    if (!candidatas.length) continue;
    const exacta = candidatas.every(({ v }) => v.x), conUno = modo === "triangular" ? undefined : candidatas.find(({ v }) => esUno(v));
    const elegida = !exacta ? candidatas.reduce((a, b) => Math.abs(b.v.n) > Math.abs(a.v.n) * (1 + 1e-9) ? b : a) : conUno ?? candidatas[0];
    if (elegida.i !== r) {
      const filas = [...m.filas];
      [filas[r], filas[elegida.i]] = [filas[elegida.i], filas[r]];
      anotar([{ op: "cambio", i: r, j: elegida.i }], filas);
      cambios++;
    }
    if (modo !== "triangular" && !esUno(m.filas[r][c])) {
      const k = entre(UNO, m.filas[r][c]), pivote = m.filas[r][c];
      anotar([{ op: "escala", i: r, k }], m.filas.map((f, i) => i === r ? f.map((v, j) => j === c ? UNO : esNulo(v) ? CERO : limpiar(entre(v, pivote))) : f));
    }
    const pivote = m.filas[r], ops: OperacionFila[] = [];
    const filas = m.filas.map((f, i) => {
      if (i === r || (modo !== "reducida" && i < r) || nulo(f[c])) return f;
      const k = esUno(pivote[c]) ? f[c] : entre(f[c], pivote[c]);
      ops.push({ op: "resta", i, j: r, k });
      return f.map((v, j) => j === c ? CERO : limpiar(menos(v, por(k, pivote[j]))));
    });
    if (ops.length) anotar(ops, filas);
    pivotes.push(c);
    r++;
  }
  return { inicial, pasos, matriz: m, pivotes, cambios };
}

export const rango = (m: Matriz): number => reducir(m, "escalonada", anchoDe(m)).pivotes.length;

export const menorDe = (m: Matriz, f: number, c: number): Matriz => ({ filas: m.filas.filter((_, i) => i !== f).map((x) => x.filter((_, j) => j !== c)) });

/** Coeficientes de `det(λI − A)`, del término independiente al principal. Solo divide entre enteros. */
export function polinomioCaracteristico(a: Matriz): readonly Valor[] {
  const n = altoDe(a), c: Valor[] = [UNO];
  let m = identidad(n);
  for (let k = 1; k <= n; k++) {
    const am = multiplicarM(a, m), ck = por(valor(-1 / k, entre(entero(-1), entero(k)).x), traza(am));
    c.unshift(ck);
    m = sumarM(am, identidad(n, ck));
  }
  return c;
}

export function determinante(a: Matriz): Valor {
  const n = altoDe(a), f = a.filas;
  if (n === 1) return f[0][0];
  if (n === 2) return menos(por(f[0][0], f[1][1]), por(f[0][1], f[1][0]));
  if (n === 3) return [0, 1, 2].reduce((s, j) => { const t = por(f[0][j], determinante(menorDe(a, 0, j))); return j === 1 ? menos(s, t) : mas(s, t); }, CERO);
  const { matriz, pivotes, cambios } = reducir(a, "triangular");
  if (pivotes.length < n) return CERO;
  const d = matriz.filas.reduce((p, fila, i) => por(p, fila[i]), entero(cambios % 2 ? -1 : 1));
  if (d.x || !esExacta(a)) return d;
  const libre = polinomioCaracteristico(a)[0];
  return n % 2 ? menos(CERO, libre) : libre;
}
export const esSingular = (a: Matriz): boolean => { const d = determinante(a); return d.x ? esNulo(d) : reducir(a, "triangular").pivotes.length < altoDe(a); };

export const cofactores = (a: Matriz): Matriz => altoDe(a) === 1 ? identidad(1)
  : crear(altoDe(a), altoDe(a), (i, j) => { const d = determinante(menorDe(a, i, j)); return (i + j) % 2 ? menos(CERO, d) : d; });
export const adjunta = (a: Matriz): Matriz => transponer(cofactores(a));

/** `null` si es singular. */
export function invertir(a: Matriz): Matriz | null {
  if (esSingular(a)) return null;
  if (altoDe(a) <= 3) { const d = determinante(a); return aplicar(adjunta(a), (v) => esNulo(v) ? CERO : entre(v, d)); }
  return columnas(reducir(ampliar(a, identidad(altoDe(a))), "reducida").matriz, altoDe(a), 2 * altoDe(a));
}

/** `null` si pide la inversa de una matriz singular. */
export function elevarM(a: Matriz, n: number): Matriz | null {
  const base = n < 0 ? invertir(a) : a;
  if (!base) return null;
  let p = identidad(altoDe(a));
  for (let k = 0; k < Math.abs(n); k++) p = multiplicarM(p, base);
  return p;
}

/** Las soluciones de `AX = B`: una particular y los vectores que generan las del sistema homogéneo. */
export interface SolucionLineal {
  readonly reduccion: Reduccion;
  readonly rangoA: number;
  readonly rangoAmpliada: number;
  /** `null` si es incompatible. */
  readonly particular: Matriz | null;
  /** Las columnas sin pivote, que quedan libres, y el vector que aporta cada una. */
  readonly libres: readonly number[];
  readonly nucleo: readonly Matriz[];
}
export function resolverLineal(a: Matriz, b: Matriz, tolerancia?: number): SolucionLineal {
  const n = anchoDe(a), k = anchoDe(b), reduccion = reducir(ampliar(a, b), "reducida", n, tolerancia), { matriz: r, pivotes } = reduccion;
  const escala = escalaDe(reduccion.inicial);
  const resto = r.filas.slice(pivotes.length).map((f) => f.slice(n)), incompatible = resto.some((f) => f.some((v) => !casiNulo(v, escala)));
  const libres = Array.from({ length: n }, (_, j) => j).filter((j) => !pivotes.includes(j));
  const particular = incompatible ? null : crear(n, k, (i, j) => { const f = pivotes.indexOf(i); return f < 0 ? CERO : r.filas[f][n + j]; });
  const nucleo = libres.map((l) => crear(n, 1, (i) => { if (i === l) return UNO; const f = pivotes.indexOf(i); return f < 0 ? CERO : menos(CERO, r.filas[f][l]); }));
  return { reduccion, rangoA: pivotes.length, rangoAmpliada: pivotes.length + (incompatible ? rango({ filas: resto }) : 0), particular, libres, nucleo };
}

const mcd = (a: bigint, b: bigint): bigint => { let [x, y] = [a < 0n ? -a : a, b < 0n ? -b : b]; while (y) [x, y] = [y, x % y]; return x; };
/** El mismo vector sin fracciones ni factores comunes, con la primera componente no nula positiva. */
export function vectorSencillo(v: Matriz): Matriz {
  const xs = v.filas.map((f) => f[0]);
  if (!xs.every((x) => x.x)) return v;
  const cs = xs.flatMap((x) => x.x!.map((t) => t.c));
  if (!cs.length) return v;
  const d = cs.reduce((m, c) => m / mcd(m, c.d) * c.d, 1n), g = cs.reduce((m, c) => mcd(m, c.n * (d / c.d)), 0n);
  const signo = xs.find((x) => !esNulo(x))!.n < 0 ? -1n : 1n;
  return escalarM(entre(valor(0, [{ r: 1n, c: { n: signo * d, d: 1n } }]), valor(0, [{ r: 1n, c: { n: g, d: 1n } }])), v);
}
