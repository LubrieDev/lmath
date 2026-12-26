import { igual, numero } from "../complejos/latex";
import { entero, entre, esNulo, mas, menos, por, raiz, type Valor } from "../geometria/surdo";
import { pasosDe, type Paso } from "./desarrollo";
import type { Nodo } from "./expresion";
import { combinacion, determinanteLatex, escritaM, matrizLatex, nodoLatex } from "./latex";
import { fallar } from "./literal";
import {
  altoDe, anchoDe, columna, columnas, crear, determinante, esCuadrada, esSingular, identidad, igualesM, multiplicarM, reducir, resolverLineal, restarM, transponer, vectorSencillo, type Matriz,
} from "./matriz";
import { propiosDe } from "./propios";

export type Estudio = "lu" | "qr" | "nucleo" | "columnas" | "filas" | "diagonal" | "jordan" | "proyeccion" | "cramer";
export type AvisoEstudio = "noDiagonalizable" | "dependientes" | "sinCramer" | "propiosComplejos" | "infinitas";

/** Lo que se halla de una matriz que no es un solo valor: una factorización, una base, una proyección. */
export interface Hallazgo {
  readonly titulo: string;
  readonly halladas: readonly string[];
  readonly aviso: AvisoEstudio | null;
  /** Las matrices halladas, por su letra. */
  readonly partes: ReadonlyMap<string, Matriz>;
  readonly pasos: (letra: string) => readonly Paso[];
}

export const PALABRAS_ESTUDIO: Readonly<Record<string, Estudio>> = {
  lu: "lu", qr: "qr", gramschmidt: "qr", null: "nucleo", nullspace: "nucleo", kernel: "nucleo", ker: "nucleo", col: "columnas", columnspace: "columnas", row: "filas", rowspace: "filas",
  diagonalize: "diagonal", jordan: "jordan", project: "proyeccion", leastsquares: "proyeccion", cramer: "cramer",
};
/** Las que piden una matriz y un vector: `cramer A, b`. */
export const CON_VECTOR: ReadonlySet<Estudio> = new Set<Estudio>(["proyeccion", "cramer"]);

const CERO = entero(0), UNO = entero(1);
const es = (nombre: string, m: Matriz): string => `${nombre}${igual(escritaM(m))}`;
const punto = (a: readonly Valor[], b: readonly Valor[]): Valor => a.reduce((s, v, i) => mas(s, por(v, b[i])), CERO);
const enColumna = (v: readonly Valor[]): Matriz => ({ filas: v.map((x) => [x]) });
const juntar = (cs: readonly Matriz[]): Matriz => crear(altoDe(cs[0]), cs.length, (i, j) => cs[j].filas[i][0]);
const espacio = (vs: readonly Matriz[]): string => vs.length ? `\\operatorname{span}\\left\\{${vs.map(matrizLatex).join(",\\;")}\\right\\}` : "\\left\\{\\vec{0}\\right\\}";
const nada: ReadonlyMap<string, Matriz> = new Map();

function lu(a: Matriz, x: string): Hallazgo {
  const n = altoDe(a), r = reducir(a, "triangular"), orden = Array.from({ length: n }, (_, i) => i), l = Array.from({ length: n }, () => new Map<number, Valor>());
  let columnaL = 0;
  for (const { ops } of r.pasos) for (const o of ops) {
    if (o.op === "cambio") { [orden[o.i], orden[o.j]] = [orden[o.j], orden[o.i]]; [l[o.i], l[o.j]] = [l[o.j], l[o.i]]; }
    else if (o.op === "resta") { columnaL = o.j; l[o.i].set(columnaL, o.k); }
  }
  const L = crear(n, n, (i, j) => i === j ? UNO : j < i ? l[i].get(j) ?? CERO : CERO), P = crear(n, n, (i, j) => orden[i] === j ? UNO : CERO);
  const partes = new Map([...(r.cambios ? [["P", P] as const] : []), ["L", L] as const, ["U", r.matriz] as const]);
  return { titulo: `${r.cambios ? "P" : ""}${x}=LU`, halladas: [...partes].map(([k, m]) => es(k, m)), aviso: null, partes, pasos: (letra) => [...pasosDe(r, letra), ...[...partes].map(([k, m]) => ({ tex: es(k, m) }))] };
}

function qr(a: Matriz, x: string): Hallazgo {
  const n = anchoDe(a), titulo = `${x}=QR`, as = Array.from({ length: n }, (_, j) => columna(a, j));
  if (reducir(a, "escalonada").pivotes.length < n) return { titulo, halladas: [], aviso: "dependientes", partes: nada, pasos: (letra) => [...pasosDe(reducir(a, "escalonada"), letra), { tex: "", aviso: "dependientes" }] };
  const us: (readonly Valor[])[] = [], pasos: Paso[] = [];
  as.forEach((v, k) => {
    const cs = us.map((u) => entre(punto(v, u), punto(u, u))), u = us.reduce((s, w, j) => s.map((c, i) => menos(c, por(cs[j], w[i]))), v);
    us.push(u);
    const resta = us.slice(0, k).map((_, j) => `-\\frac{\\vec{a}_{${k + 1}}\\cdot\\vec{u}_{${j + 1}}}{\\vec{u}_{${j + 1}}\\cdot\\vec{u}_{${j + 1}}}\\vec{u}_{${j + 1}}`).join("");
    pasos.push({ tex: `\\vec{u}_{${k + 1}}=\\vec{a}_{${k + 1}}${resta}${k ? `=${matrizLatex(enColumna(v))}${combinacion([[entero(0), ""], ...cs.map((c, j) => [menos(CERO, c), matrizLatex(enColumna(us[j]))] as const)]).replace(/^(?!-)/, "+")}` : ""}${es("", enColumna(u))}` });
  });
  const normas = us.map((u) => raiz(punto(u, u)));
  const Q = crear(altoDe(a), n, (i, j) => entre(us[j][i], normas[j])), R = crear(n, n, (i, j) => j < i ? CERO : i === j ? normas[i] : entre(punto(as[j], us[i]), normas[i]));
  return { titulo, halladas: [es("Q", Q), es("R", R)], aviso: null, partes: new Map([["Q", Q], ["R", R], ["U", juntar(us.map(enColumna))]]),
    pasos: () => [...pasos, { tex: normas.map((v, k) => `\\left\\|\\vec{u}_{${k + 1}}\\right\\|${igual(numero(v))}`).join(",\\quad ") }, { tex: es("Q", Q) }, { tex: `R=Q^{T}${x}${es("", R)}` }] };
}

function base(a: Matriz, x: string, que: "nucleo" | "columnas" | "filas"): Hallazgo {
  const r = reducir(a, "reducida", anchoDe(a)), s = resolverLineal(a, crear(altoDe(a), 1, () => CERO));
  const vs = que === "nucleo" ? s.nucleo.map(vectorSencillo) : que === "columnas" ? r.pivotes.map((j) => columnas(a, j, j + 1)) : r.pivotes.map((_, i) => vectorSencillo(enColumna(r.matriz.filas[i])));
  const nombre = `\\operatorname{${que === "nucleo" ? "null" : que === "columnas" ? "col" : "row"}}\\left(${x}\\right)`, dim = `\\dim=${vs.length}`;
  return { titulo: nombre, halladas: [`=${espacio(vs)}`, dim], aviso: null, partes: vs.length ? new Map([["B", juntar(vs)]]) : nada,
    pasos: (letra) => [...pasosDe(r, letra), { tex: `${nombre}=${espacio(vs)}` }, { tex: que === "nucleo" ? `\\dim=${anchoDe(a)}-${r.pivotes.length}=${vs.length}` : dim }] };
}

/** Las cadenas de Jordan de un valor propio, de la más larga a la más corta; cada una empieza en un vector propio. */
function cadenas(N: Matriz, multiplicidad: number): Matriz[][] {
  const n = altoDe(N), nucleos: (readonly Matriz[])[] = [[]];
  for (let p = N; nucleos[nucleos.length - 1].length < multiplicidad; p = multiplicarM(p, N)) {
    const k = resolverLineal(p, crear(n, 1, () => CERO)).nucleo;
    if (k.length <= nucleos[nucleos.length - 1].length) return fallar({ tipo: "incalculable" });
    nucleos.push(k.map(vectorSencillo));
  }
  const halladas: Matriz[][] = [];
  for (let k = nucleos.length - 1; k > 0; k--) {
    const ya = [...nucleos[k - 1], ...halladas.map((c) => c[k - 1])];
    for (const v of nucleos[k]) {
      if (ya.length && reducir(juntar([...ya, v]), "escalonada").pivotes.length <= ya.length) continue;
      ya.push(v);
      const cadena = [v];
      while (cadena.length < k) cadena.unshift(multiplicarM(N, cadena[0]));
      halladas.push(cadena);
    }
  }
  return halladas;
}
function jordan(a: Matriz, x: string, soloDiagonal: boolean): Hallazgo {
  const n = altoDe(a), { valores } = propiosDe(a), letra = soloDiagonal ? "D" : "J", titulo = `${x}=P${letra}P^{-1}`;
  const lambdas = valores.map((v, k) => `\\lambda_{${k + 1}}${igual(numero(v.valor.re))}${v.multiplicidad > 1 ? `\\;(\\times ${v.multiplicidad})` : ""}`).join(",\\quad ");
  const sin = (aviso: AvisoEstudio, tex = ""): Hallazgo => ({ titulo, halladas: [], aviso, partes: nada, pasos: () => [{ tex, aviso }] });
  if (valores.some((v) => v.valor.im.n !== 0)) return sin("propiosComplejos");
  const deCada = valores.map((v) => ({ v, cs: v.vectores.length === v.multiplicidad ? v.vectores.map((w) => [w]) : soloDiagonal ? null : v.valor.re.x ? cadenas(restarM(a, identidad(n, v.valor.re)), v.multiplicidad) : fallar({ tipo: "incalculable" }) }));
  if (deCada.some((d) => !d.cs)) return sin("noDiagonalizable", `${lambdas}\\;\\Rightarrow\\;${valores.map((v, k) => `\\dim E_{\\lambda_{${k + 1}}}=${v.vectores.length}`).join(",\\;")}`);
  const cs = deCada.flatMap(({ v, cs: c }) => c!.map((vectores) => ({ v: v.valor.re, vectores })));
  const P = juntar(cs.flatMap((c) => c.vectores)), diagonal = cs.flatMap((c) => c.vectores.map((_, k) => ({ v: c.v, une: k > 0 })));
  const J = crear(n, n, (i, j) => i === j ? diagonal[i].v : j === i + 1 && diagonal[j].une ? UNO : CERO);
  if (!igualesM(multiplicarM(a, P), multiplicarM(P, J))) fallar({ tipo: "incalculable" });
  return { titulo, halladas: [es("P", P), es(letra, J)], aviso: null, partes: new Map([["P", P], [letra, J]]), pasos: () => [
    { tex: `\\det\\left(${x}-\\lambda I\\right)=0\\;\\Rightarrow\\;${lambdas}` },
    ...deCada.flatMap(({ v, cs: c }, k) => c!.map((cadena): Paso => ({
      notas: [`\\lambda_{${k + 1}}${igual(numero(v.valor.re))}`],
      tex: cadena.map((w, i) => `\\left(${x}-\\lambda_{${k + 1}}I\\right)${matrizLatex(w)}=${i ? matrizLatex(cadena[i - 1]) : "\\vec{0}"}`).join(",\\;"),
    }))), { tex: es("P", P) }, { tex: es(letra, J) },
  ] };
}

function proyectar(a: Matriz, b: Matriz, x: string, y: string): Hallazgo {
  const at = transponer(a), ata = multiplicarM(at, a), atb = multiplicarM(at, b), s = resolverLineal(ata, atb), xs = s.particular!, p = multiplicarM(a, xs), e = restarM(b, p);
  const unica = !s.libres.length, sombrero = "\\hat{x}", proyeccion = `\\operatorname{proj}_{\\operatorname{col}${x}}${y}`, error2 = e.filas.reduce((t, [v]) => mas(t, por(v, v)), CERO);
  const error = `\\left\\|${y}-${x}${sombrero}\\right\\|${igual(numero(raiz(error2)))}`;
  return { titulo: `${x}^{T}${x}${sombrero}=${x}^{T}${y}`, halladas: [...(unica ? [es(sombrero, xs)] : []), es(proyeccion, p), error], aviso: unica ? null : "infinitas", partes: new Map([["x", xs], ["p", p]]),
    pasos: (letra) => [{ tex: `${x}^{T}${x}${es("", ata)},\\quad ${x}^{T}${y}${es("", atb)}` }, ...pasosDe(s.reduccion, letra), ...(unica ? [{ tex: es(sombrero, xs) }] : [{ tex: "", aviso: "infinitas" as const }]), { tex: `${proyeccion}=${x}${sombrero}${es("", p)}` }, { tex: error }] };
}

function cramer(a: Matriz, b: Matriz, x: string, y: string): Hallazgo {
  const n = altoDe(a), d = determinante(a), titulo = `${x}\\vec{x}=${y}`, det = `\\det ${x}=${determinanteLatex(a)}${igual(numero(d))}`;
  if (esSingular(a)) return { titulo, halladas: [], aviso: "sinCramer", partes: nada, pasos: () => [{ tex: det, aviso: "sinCramer" }] };
  const nombre = (j: number): string => n <= 3 ? "xyz"[j] : `x_{${j + 1}}`;
  const ds = Array.from({ length: n }, (_, j) => { const m = crear(n, n, (i, k) => k === j ? b.filas[i][0] : a.filas[i][k]), dj = determinante(m); return { m, dj, v: esNulo(dj) ? CERO : entre(dj, d) }; });
  return { titulo, halladas: ds.map(({ v }, j) => `${nombre(j)}${igual(numero(v))}`), aviso: null, partes: new Map([["x", enColumna(ds.map((q) => q.v))]]),
    pasos: () => [{ tex: det }, ...ds.map(({ m, dj, v }, j) => ({ tex: `${nombre(j)}=\\frac{\\det ${x}_{${j + 1}}}{\\det ${x}}=\\frac{1}{${numero(d).tex}}${determinanteLatex(m)}=\\frac{${numero(dj).tex}}{${numero(d).tex}}${igual(numero(v))}` }))] };
}

interface Dado { readonly m: Matriz; readonly nodo: Nodo }
/** Lo que se escribe sin nombre recibe una letra que el bloque no use ya, y el título dice cuál es. */
export function estudiar(que: Estudio, a: Matriz, nodo: Nodo, vector: Dado | null, enUso: (nombre: string) => boolean): Hallazgo {
  const presentadas: string[] = [], llamar = (d: Dado, letras: string): string => {
    if (d.nodo.t === "nombre") return nodoLatex(d.nodo);
    const letra = [...letras].find((l) => !enUso(l)) ?? letras[0];
    presentadas.push(`${letra}${igual(escritaM(d.m))},\\;`);
    return letra;
  };
  const sola: Matriz = { filas: a.filas }, x = llamar({ m: sola, nodo }, "AMCKN"), y = vector ? llamar(vector, "bcdvw") : "";
  if ((que === "diagonal" || que === "jordan" || que === "cramer") && !esCuadrada(sola)) fallar({ tipo: "cuadrada" });
  if (vector && (altoDe(vector.m) !== altoDe(sola) || anchoDe(vector.m) !== 1)) fallar({ tipo: "sistema", a: `${altoDe(sola)} \\times ${anchoDe(sola)}`, b: `${altoDe(vector.m)} \\times ${anchoDe(vector.m)}` });
  const h = hallar();
  return { ...h, titulo: presentadas.join("") + h.titulo };
  function hallar(): Hallazgo { switch (que) {
    case "lu": return lu(sola, x);
    case "qr": return qr(sola, x);
    case "nucleo": case "columnas": case "filas": return base(sola, x, que);
    case "diagonal": return jordan(sola, x, true);
    case "jordan": return jordan(sola, x, false);
    case "proyeccion": return proyectar(sola, vector!.m, x, y);
    case "cramer": return cramer(sola, vector!.m, x, y);
  } }
}
