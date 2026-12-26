import { rac } from "../math/racional";
import { deRacional, entero, valor } from "../geometria/surdo";
import { ErrorComplejo, enteroDe, evaluar, type Contexto, type Nodo } from "./expresion";
import {
  NULO, UNIDAD, deBinomica, deReal, dividir, esCero, esReal, igualesC, multiplicarC, opuesto, raices, restar, sumar, type Complejo,
} from "./numero";

const GRADO_MAXIMO = 24;
/** Coeficientes, del término independiente al principal. */
export type Polinomio = readonly Complejo[];
export interface RaizEcuacion { readonly valor: Complejo; readonly multiplicidad: number }
export interface Resolucion {
  readonly metodo: "lineal" | "binomia" | "cuadratica" | "general";
  readonly raices: readonly RaizEcuacion[];
  /** En una binomia, `z^n = de`. */
  readonly de?: Complejo;
  readonly discriminante?: Complejo;
  readonly coeficientes: Polinomio;
}

const recortar = (p: readonly Complejo[]): Polinomio => {
  const escala = Math.max(...p.map((c) => c.mod.n), 0);
  let n = p.length;
  while (n > 0 && p[n - 1].mod.n <= 1e-13 * escala) n--;
  return p.slice(0, n);
};
const sumaP = (a: Polinomio, b: Polinomio): Polinomio => Array.from({ length: Math.max(a.length, b.length) }, (_, i) => sumar(a[i] ?? NULO, b[i] ?? NULO));
const opuestoP = (a: Polinomio): Polinomio => a.map(opuesto);
const incalculable = (): never => { throw new ErrorComplejo({ tipo: "incalculable" }); };
function productoP(a: Polinomio, b: Polinomio): Polinomio {
  if (a.length + b.length - 2 > GRADO_MAXIMO) return incalculable();
  const s: Complejo[] = Array.from({ length: Math.max(1, a.length + b.length - 1) }, () => NULO);
  a.forEach((x, i) => b.forEach((y, j) => { s[i + j] = sumar(s[i + j], multiplicarC(x, y)); }));
  return s;
}

const contiene = (n: Nodo, z: string): boolean =>
  (n.t === "nombre" && n.n === z) || ("a" in n && contiene(n.a, z)) || ("b" in n && contiene(n.b, z));

function aPolinomio(n: Nodo, z: string, ctx: Contexto): Polinomio {
  if (!contiene(n, z)) return [evaluar(n, ctx)];
  const ver = (x: Nodo): Polinomio => aPolinomio(x, z, ctx);
  switch (n.t) {
    case "nombre": return [NULO, UNIDAD];
    case "neg": return opuestoP(ver(n.a));
    case "op": {
      if (n.op === "/") {
        if (contiene(n.b, z)) return incalculable();
        const d = evaluar(n.b, ctx);
        return ver(n.a).map((c) => dividir(c, d) ?? incalculable());
      }
      const a = ver(n.a), b = ver(n.b);
      return n.op === "*" ? productoP(a, b) : sumaP(a, n.op === "+" ? b : opuestoP(b));
    }
    case "pot": {
      const k = contiene(n.b, z) ? null : enteroDe(evaluar(n.b, ctx));
      if (k === null || k < 0 || k > GRADO_MAXIMO) return incalculable();
      let p: Polinomio = [UNIDAD];
      const base = ver(n.a);
      for (let i = 0; i < k; i++) p = productoP(p, base);
      return p;
    }
    default: return incalculable();
  }
}

const evaluarEn = (p: Polinomio, z: Complejo): Complejo => p.reduceRight((s, c) => sumar(multiplicarC(s, z), c), NULO);
/** Divide entre `z − r` cuando `r` es raíz. */
function deflactar(p: Polinomio, r: Complejo): Polinomio {
  const q: Complejo[] = [];
  let s = NULO;
  for (let i = p.length - 1; i > 0; i--) { s = sumar(multiplicarC(s, r), p[i]); q.unshift(s); }
  return q;
}

type Par = readonly [number, number];
const porN = (a: Par, b: Par): Par => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const menosN = (a: Par, b: Par): Par => [a[0] - b[0], a[1] - b[1]];
const entreN = (a: Par, b: Par): Par => { const d = b[0] ** 2 + b[1] ** 2; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
/** Todas las raíces a la vez, en decimales (Durand–Kerner). */
function aproximar(p: Polinomio): readonly Par[] {
  const n = p.length - 1, principal: Par = [p[n].re.n, p[n].im.n], c = p.map((x) => entreN([x.re.n, x.im.n], principal));
  const radio = 1 + Math.max(...c.slice(0, n).map((x) => Math.hypot(...x)));
  let z: Par[] = Array.from({ length: n }, (_, k) => { const g = 2 * Math.PI * k / n + 0.4; return [radio * 0.6 * Math.cos(g), radio * 0.6 * Math.sin(g)]; });
  for (let vuelta = 0; vuelta < 400; vuelta++) {
    let cambio = 0;
    z = z.map((x, i) => {
      const arriba = c.reduceRight<Par>((s, k) => { const m = porN(s, x); return [m[0] + k[0], m[1] + k[1]]; }, [0, 0]);
      const abajo = z.reduce<Par>((s, y, j) => j === i ? s : porN(s, menosN(x, y)), [1, 0]);
      const paso = entreN(arriba, abajo);
      cambio = Math.max(cambio, Math.hypot(...paso));
      return menosN(x, paso);
    });
    if (cambio < 1e-15 * radio) break;
  }
  return z;
}
function redondo(x: number): ReturnType<typeof rac> | null {
  for (let d = 1; d <= 12; d++) if (Math.abs(x * d - Math.round(x * d)) < 1e-4) return rac(BigInt(Math.round(x * d)), BigInt(d));
  return null;
}
/** Un candidato racional solo se acepta si anula el polinomio exactamente. */
function raizExacta(p: Polinomio, [x, y]: Par): Complejo | null {
  const a = redondo(x), b = redondo(y);
  if (!a || !b) return null;
  const z = deBinomica(valor(0, deRacional(a)), valor(0, deRacional(b)));
  return igualesC(evaluarEn(p, z), NULO) ? z : null;
}

function cuadratica([c, b, a]: Polinomio): { readonly raices: readonly Complejo[]; readonly discriminante: Complejo } {
  const d = restar(multiplicarC(b, b), multiplicarC(deReal(entero(4)), multiplicarC(a, c))), dos = multiplicarC(deReal(entero(2)), a), menosB = opuesto(b);
  const s = raices(d, 2)[0];
  return { raices: [sumar(menosB, s), restar(menosB, s)].map((x) => dividir(x, dos)!), discriminante: d };
}

function agrupar(rs: readonly Complejo[]): readonly RaizEcuacion[] {
  const grupos: { valor: Complejo; multiplicidad: number }[] = [];
  for (const r of rs) {
    const g = grupos.find(({ valor: v }) => igualesC(v, r) || Math.hypot(v.re.n - r.re.n, v.im.n - r.im.n) < 1e-7 * Math.max(1, r.mod.n));
    if (g) g.multiplicidad++; else grupos.push({ valor: r, multiplicidad: 1 });
  }
  return grupos;
}

/** `null` si no queda incógnita: la ecuación se cumple siempre o nunca. */
export function resolverEcuacion(izq: Nodo, der: Nodo, incognita: string, ctx: Contexto): Resolucion | null {
  return resolverPolinomio(sumaP(aPolinomio(izq, incognita, ctx), opuestoP(aPolinomio(der, incognita, ctx))));
}

/** Las raíces de un polinomio ya reunido; `null` si es constante. */
export function resolverPolinomio(escrito: Polinomio): Resolucion | null {
  const p = recortar(escrito), n = p.length - 1;
  if (n < 1) return null;
  if (n === 1) return { metodo: "lineal", coeficientes: p, raices: agrupar([dividir(opuesto(p[0]), p[1])!]) };
  if (p.slice(1, n).every(esCero)) {
    const de = dividir(opuesto(p[0]), p[n])!, rs = raices(de, n);
    return { metodo: "binomia", coeficientes: p, de, raices: esCero(de) ? [{ valor: NULO, multiplicidad: n }] : agrupar(rs) };
  }
  if (n === 2) { const { raices: rs, discriminante } = cuadratica(p); return { metodo: "cuadratica", coeficientes: p, raices: agrupar(rs), discriminante }; }
  const halladas: Complejo[] = [];
  let resto = p;
  for (const candidato of aproximar(p)) {
    if (resto.length <= 3) break;
    const r = raizExacta(resto, candidato);
    if (r) { halladas.push(r); resto = deflactar(resto, r); }
  }
  const otras = resto.length === 2 ? [dividir(opuesto(resto[0]), resto[1])!] : resto.length === 3 ? cuadratica(resto).raices
    : aproximar(resto).map(([x, y]) => deBinomica(valor(Math.abs(x) < 1e-12 ? 0 : x), valor(Math.abs(y) < 1e-10 * Math.max(1, Math.abs(x)) ? 0 : y)));
  const orden = (z: Complejo): number => esReal(z) ? 0 : 1;
  const todas = [...halladas, ...otras].sort((a, b) => orden(a) - orden(b) || (Math.abs(a.re.n - b.re.n) > 1e-9 ? a.re.n - b.re.n : b.im.n - a.im.n));
  return { metodo: "general", coeficientes: p, raices: agrupar(todas) };
}
