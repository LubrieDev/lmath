import { resolverBloque, type ResultadoBloque } from "../../CAS/api-legado";
import type { Aviso, Paso, Regla } from "../../desarrollo/contratos";
import { resolverEcuacion } from "../../desarrollo/polinomios";
import { desarrollarSistema } from "../../desarrollo/sistema";
import { cociente2, gradoX, gradoY, mcd2, normalizar2, type Polinomio2 } from "../../math/polinomio2";
import { aNumero, CERO, rac, type Racional } from "../../math/racional";
import { racionalCercano } from "../../math/simbolico/raicesSimbolicas";
import type { ValorExacto } from "../../math/simbolico/valorExacto";
import { puntosCriticos } from "../analisis";
import { NOMBRES_EJE, type Caja, type Eje, type Rango } from "../contratos";
import { EJES_DE } from "../mallas";
import { fraccionesDe, numerador, poliTexto, type Poli } from "./algebra";
import type { Expresion } from "./expresion";
import { deValor, propuestas } from "./reconocer";
import {
  cifra, deFraccion, entero, igualA, mas, menos, numero, por, seAnula, signoIgual, ternaLatex, type Numero,
} from "./numero";
import { noTras } from "../../algebra/patronAislado";

export const CLASES_CRITICO = ["minimo", "maximo", "silla", "noDecide", "sinDerivada"] as const;
export type ClaseCritico = typeof CLASES_CRITICO[number];
export interface Critico { readonly en: readonly Numero[]; readonly clase: ClaseCritico }
export interface Criticos {
  readonly puntos: readonly Critico[];
  /** Ecuaciones cuyos puntos son críticos todos: `x=0` en `z=x^2`. */
  readonly lugares: readonly string[];
  readonly avisos: readonly Aviso[];
  readonly pasos: readonly Paso[];
}

type Solucion = ResultadoBloque["puntos"][number];
const MAX_PUNTOS = 8;
export const casos = (t: readonly string[]): string => t.length === 1 ? t[0] : `\\begin{cases}${t.join("\\\\ ")}\\end{cases}`;

/** Un polinomio en los ejes `a`, `b` como polinomio en `x`, `y`, que es lo que entiende el resolvedor. */
function enXY(p: Poli, [a, b]: readonly [string, string]): Polinomio2 | null {
  const r = fraccionesDe(p);
  if (!r) return null;
  const filas: Racional[][] = [];
  p.forEach((t, i) => {
    const k = (v: string): number => t.m.find((f) => f.a.clave === v)?.k ?? 0, fila = (filas[k(b)] ??= []);
    fila[k(a)] = r[i];
  });
  return normalizar2(Array.from(filas, (f) => Array.from(f ?? [], (c) => c ?? CERO)));
}
const texto = (p: Polinomio2): string => p.flatMap((c, j) => c.flatMap((k, i) => k.n === 0n ? [] : [`(${k.n}/${k.d})*x^${i}*y^${j}`])).join("+").replace(/\*[xy]\^0/g, "").replace(/\^1(?!\d)/g, "") || "0";
const girarNombres = (s: string, a: string, b: string): string => a === "x" && b === "y" ? s
  : s.replace(noTras(/[a-zA-Z\\]/, /[xy](?![a-zA-Z])/g), (v) => v === "x" ? a : b);

const valor2 = (p: Polinomio2, x: Numero, y: Numero): Numero =>
  p.reduceRight((s, c) => mas(por(s, y), c.reduceRight((t, k) => mas(por(t, x), numero(aNumero(k), deFraccion(k))), entero(0))), entero(0));
const posibles = (v: number): ValorExacto[] => {
  const cero = { a: CERO, b: CERO, d: 1n }, r = racionalCercano(v, 60n), c = racionalCercano(v * v, 60n);
  return Math.abs(v) < 1e-9 ? [cero] : [...(r ? [{ ...cero, a: r }] : []), ...(c ? raizExacta(c, v < 0) : [])];
};
const raizExacta = ({ n, d }: Racional, negativa: boolean): ValorExacto[] => {
  let fuera = 1n, dentro = n * d;
  for (let k = 2n; k * k <= dentro; k++) while (dentro % (k * k) === 0n) { dentro /= k * k; fuera *= k; }
  return dentro > 1n ? [{ a: CERO, b: rac(negativa ? -fuera : fuera, d), d: dentro }] : [];
};
/** El resolvedor deja sin forma algunas coordenadas sencillas: se proponen y se comprueban en las dos ecuaciones. */
function completarForma(s: Solucion, ecuaciones: readonly Polinomio2[]): Solucion {
  if (s.exactoX && s.exactoY) return s;
  for (const x of s.exactoX ? [s.exactoX] : posibles(s.x)) for (const y of s.exactoY ? [s.exactoY] : posibles(s.y)) {
    const X = deValor(s.x, x), Y = deValor(s.y, y);
    if (ecuaciones.every((p) => { const v = valor2(p, X, Y); return v.x !== null && v.x.length === 0; })) return { ...s, x: X.n, y: Y.n, exactoX: x, exactoY: y };
  }
  return s;
}

interface Hallados { readonly puntos: readonly (readonly [Numero, Numero])[]; readonly lugares: readonly string[]; readonly completos: boolean; readonly pasos: readonly Paso[] }

/** Los ceros comunes de dos polinomios en todo el plano; `null` si no se pueden resolver así. */
export function resolverPar(p: Poli, q: Poli, ejes: readonly [string, string]): Hallados | null {
  const [a, b] = ejes, P = enXY(p, ejes), Q = enXY(q, ejes);
  if (!P || !Q) return null;
  const girar = (s: string): string => girarNombres(s, a, b), pasosEn = (l: readonly Paso[]): Paso[] => l.map((s) => ({ ...s, tex: girar(s.tex) }));
  const comun = mcd2(P, Q), lugares: string[] = [], pasos: Paso[] = [];
  let hay = false;
  if (gradoX(comun) > 0 || gradoY(comun) > 0) {
    const sola = gradoY(comun) === 0 ? { p: comun[0], v: a } : gradoX(comun) === 0 ? { p: comun.map((c) => c[0] ?? CERO), v: b } : null;
    if (sola) {
      const r = resolverEcuacion(sola.p, sola.v);
      lugares.push(...r.raices.map((k) => `${sola.v}${k.exacto ? "=" : "\\approx "}${k.tex}`));
      pasos.push(...r.pasos);
      hay = true;
    } else {
      const ecuacion = lugarLatex(comun, ejes);
      // Un factor sin puntos reales, como x²+y²+1, no da ningún punto crítico.
      const real = tieneCeros(comun);
      if (real === null) return null;
      if (real) lugares.push(ecuacion);
      pasos.push({ reglas: ["factorComun"], tex: ecuacion, ...(real ? {} : { aviso: "sinReales" }) });
      hay = true;
    }
  }
  const [U, V] = hay ? [cociente2(P, comun), cociente2(Q, comun)] : [P, Q];
  if (!U || !V) return null;
  if (U.length === 0 || V.length === 0) return { puntos: [], lugares, completos: true, pasos };
  const constante = (r: Polinomio2): boolean => gradoX(r) <= 0 && gradoY(r) <= 0;
  if (constante(U) || constante(V)) return { puntos: [], lugares, completos: true, pasos };
  const ecuaciones = [`${texto(U)}=0`, `${texto(V)}=0`], hallado = resolverBloque(ecuaciones);
  if (hallado.tipo !== "puntos") return null;
  const r = { ...hallado, puntos: hallado.puntos.map((s) => completarForma(s, [U, V])) };
  const desarrollo = pasosEn(desarrollarSistema(ecuaciones, r));
  return {
    puntos: r.puntos.map((s) => [deValor(s.x, s.exactoX), deValor(s.y, s.exactoY)] as const).filter(([x, y]) => !hay || !seAnula(valor2(comun, x, y))), lugares, completos: !r.parcial,
    pasos: [...pasos, ...(hay ? desarrollo : desarrollo.slice(1))],
  };
}
function lugarLatex(p: Polinomio2, [a, b]: readonly [string, string]): string {
  const m = p.reduce((d, c) => c.reduce((e, k) => e * k.d / mcd(e, k.d), d), 1n), g = p.reduce((d, c) => c.reduce((e, k) => mcd(e, k.n * (m / k.d)), d), 0n) || 1n;
  const t = p.flatMap((c, j) => c.map((k, i) => ({ i, j, k: k.n * (m / k.d) / g }))).filter((s) => s.k !== 0n).sort((s, u) => u.i + u.j - s.i - s.j || u.i - s.i);
  const s = t[0].k < 0n ? -1n : 1n, pot = (v: string, e: number): string => e === 0 ? "" : e === 1 ? v : `${v}^{${e}}`;
  return `${t.map(({ i, j, k }) => { const c = s * k, l = pot(a, i) + pot(b, j); return `${c < 0n ? "-" : "+"}${(c < 0n ? -c : c) === 1n && l ? "" : c < 0n ? -c : c}${l}`; }).join("").replace(/^\+/, "")}=0`;
}
const mcd = (a: bigint, b: bigint): bigint => b === 0n ? (a < 0n ? -a : a) : mcd(b, a % b);
/** ¿Cambia de signo en una rejilla amplia? `null` si no se puede asegurar que no se anule. */
function tieneCeros(p: Polinomio2): boolean | null {
  const f = (x: number, y: number): number => p.reduce((s, c, j) => s + c.reduce((t, k, i) => t + aNumero(k) * x ** i, 0) * y ** j, 0);
  let mas = false, menosUno = false;
  for (let i = -40; i <= 40; i++) for (let j = -40; j <= 40; j++) { const v = f(i / 3.7, j / 3.3); if (v >= 0) mas = true; if (v <= 0) menosUno = true; }
  if (mas && menosUno) return true;
  const pares = p.every((c, j) => c.every((k, i) => k.n === 0n || i % 2 === 0 && j % 2 === 0)), signos = new Set(p.flatMap((c) => c.filter((k) => k.n !== 0n).map((k) => k.n > 0n)));
  return pares && signos.size === 1 && (p[0]?.[0]?.n ?? 0n) !== 0n ? false : null;
}

/** Los extremos de una rejilla, bajando o subiendo por compás: donde no hay derivada, Newton no llega. */
function esquinas(f: (a: number, b: number) => number, [a0, a1]: Rango, [b0, b1]: Rango): [number, number][] {
  const N = 24, h = [(a1 - a0) / N, (b1 - b0) / N], hallados: [number, number][] = [];
  const alturas = Array.from({ length: N + 1 }, (_, i) => Array.from({ length: N + 1 }, (_v, j) => f(a0 + i * h[0], b0 + j * h[1])));
  for (let i = 1; i < N; i++) for (let j = 1; j < N; j++) for (const s of [1, -1]) {
    const vecinos = [-1, 0, 1].flatMap((p) => [-1, 0, 1].flatMap((q) => p || q ? [alturas[i + p][j + q]] : []));
    if (!vecinos.every((v) => s * v >= s * alturas[i][j])) continue;
    let u = a0 + i * h[0], v = b0 + j * h[1], mejor = s * alturas[i][j];
    for (let k = 0.5; k > 1e-11; ) {
      const paso = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].find(([p, q]) => s * f(u + p * k * h[0], v + q * k * h[1]) < mejor);
      if (paso) { u += paso[0] * k * h[0]; v += paso[1] * k * h[1]; mejor = s * f(u, v); } else k /= 2;
    }
    if (hallados.length < 2 * MAX_PUNTOS && !hallados.some(([p, q]) => Math.hypot(p - u, q - v) < 1e-6)) hallados.push([u, v]);
  }
  return hallados;
}

export function estudiarCriticos(f: Expresion, eje: Eje, caja: Caja): Criticos | null {
  const [ia, ib] = EJES_DE[eje], a = NOMBRES_EJE[ia], b = NOMBRES_EJE[ib], fa = f.derivar(ia), fb = f.derivar(ib);
  if (!fa || !fb) return null;
  const situar = (u: Numero, v: Numero, w: Numero): Numero[] => { const p = [w, w, w]; p[ia] = u; p[ib] = v; p[eje] = w; return p; };
  const en = (g: Expresion, u: Numero, v: Numero): Numero => g.en(situar(u, v, entero(0)));
  const nula = (g: Expresion): boolean => g.poli !== null && g.poli.length === 0;
  if (nula(fa) && nula(fb)) return null;
  const F = `f\\left(${a},${b}\\right)`, pasos: Paso[] = [];
  if (f.tex) pasos.push({ apartado: "criticos", tex: `${F}=${f.tex}` });
  const parciales = [`f_{${a}}=${fa.tex}`, `f_{${b}}=${fb.tex}`];
  if (fa.tex !== null && fb.tex !== null) pasos.push({ reglas: ["parciales"], tex: parciales.join(",\\quad "), ...(pasos.length ? {} : { apartado: "criticos" }) });

  const na = fa.poli && numerador(fa.poli), nb = fb.poli && numerador(fb.poli), avisos: Aviso[] = [];
  let hallados = na && nb && poliTexto(na) && poliTexto(nb) ? resolverPar(na, nb, [a, b]) : null;
  if (hallados) {
    const ceros = [na!, nb!].filter((p) => p.length > 0), limpio = ceros.map((p) => lugarLatex(enXY(p, [a, b])!, [a, b]).replace(/^(-?\d+)=0$/, "$1\\neq 0"));
    pasos.push({ reglas: ["gradienteCero"], tex: casos(limpio) }, ...hallados.pasos);
  } else {
    const g = (h: Expresion) => (u: number, v: number): number => en(h, numero(u), numero(v)).n;
    const semillas = puntosCriticos(g(f), caja[ia], caja[ib]).filter((s) => s.valor >= caja[eje][0] && s.valor <= caja[eje][1]);
    const ga = g(fa), gb = g(fb), puntos: [Numero, Numero][] = [];
    for (const s of semillas) {
      let u = s.a, v = s.b;
      for (let k = 0; k < 8; k++) {
        const h = 1e-5, aa = (ga(u + h, v) - ga(u - h, v)) / (2 * h), ab = (ga(u, v + h) - ga(u, v - h)) / (2 * h), bb = (gb(u, v + h) - gb(u, v - h)) / (2 * h), d = aa * bb - ab * ab;
        const da = (ga(u, v) * bb - gb(u, v) * ab) / d, db = (gb(u, v) * aa - ga(u, v) * ab) / d;
        if (!Number.isFinite(da + db)) break;
        u -= da; v -= db;
        if (Math.abs(da) + Math.abs(db) < 1e-14) break;
      }
      const exacto = propuestas(u).flatMap((x) => propuestas(v).map((y) => [numero(u, x), numero(v, y)] as [Numero, Numero]))
        .find(([x, y]) => [fa, fb].every((h) => { const r = en(h, x, y); return r.x !== null && r.x.length === 0; }));
      puntos.push(exacto ?? [numero(u), numero(v)]);
    }
    for (const [u, v] of esquinas(g(f), caja[ia], caja[ib])) {
      const w = g(f)(u, v);
      if (w < caja[eje][0] || w > caja[eje][1] || puntos.some(([x, y]) => Math.hypot(x.n - u, y.n - v) < 1e-5)) continue;
      const exacta = propuestas(u).flatMap((x) => propuestas(v).map((y) => [numero(u, x), numero(v, y)] as [Numero, Numero]))
        .find(([x, y]) => [fa, fb].some((h) => !Number.isFinite(en(h, x, y).n)));
      if (exacta) puntos.push(exacta);
    }
    hallados = { puntos, lugares: [], completos: false, pasos: [] };
    avisos.push("enLaCaja");
    pasos.push({ reglas: ["gradienteCero"], tex: casos([`${fa.tex ?? `f_{${a}}`}=0`, `${fb.tex ?? `f_{${b}}`}=0`]), aviso: "enLaCaja" });
  }

  const faa = fa.derivar(ia), fab = fa.derivar(ib), fbb = fb.derivar(ib), puntos: Critico[] = [], juicios: Paso[] = [];
  const ordenados = [...hallados.puntos].sort(([a1, b1], [a2, b2]) => Math.hypot(a1.n, b1.n) - Math.hypot(a2.n, b2.n));
  const segundas = [[`f_{${a}${a}}`, faa], [`f_{${b}${b}}`, fbb], [`f_{${a}${b}}`, fab]] as const;
  for (const [u, v] of ordenados) {
    const w = en(f, u, v);
    if (!Number.isFinite(w.n)) continue;
    const P = situar(u, v, w), par = ternaLatex([u, v]);
    if (![fa, fb].every((h) => Number.isFinite(en(h, u, v).n))) {
      puntos.push({ en: P, clase: "sinDerivada" });
      juicios.push({ tex: `${par}`, aviso: "sinDerivada" });
      continue;
    }
    const [A, B, C] = [faa, fbb, fab].map((h) => h ? en(h, u, v) : numero(NaN)), D = menos(por(A, B), por(C, C));
    const nulo = !Number.isFinite(D.n) || seAnula(D) || D.x === null && Math.abs(D.n) < 1e-7 * (1 + A.n * A.n + B.n * B.n + C.n * C.n);
    const clase: ClaseCritico = nulo ? "noDecide" : D.n < 0 ? "silla" : A.n > 0 ? "minimo" : "maximo";
    puntos.push({ en: P, clase });
    const comparar = (k: Numero): string => `${signoIgual(k)}${cifra(k)}${k.n > 0 ? ">0" : "<0"}`, signoA = nulo || D.n < 0 ? "" : `,\\quad f_{${a}${a}}${comparar(A)}`;
    juicios.push({
      tex: `D${par}${nulo ? "=0" : comparar(D)}${signoA}`, ...(nulo ? { aviso: "noDecide" as const } : { reglas: [clase as Regla] }),
    }, { tex: `f${par}${igualA(w)}` });
  }
  if (puntos.length > MAX_PUNTOS) avisos.push("parcial");
  if (puntos.length === 0 && hallados.lugares.length === 0) {
    if (hallados.completos) { avisos.push("sinCriticos"); pasos.push({ tex: "", aviso: "sinCriticos" }); }
  } else if (juicios.length > 0 && puntos.every((p) => p.clase === "sinDerivada")) pasos.push(...juicios);
  else if (juicios.length > 0) {
    if (segundas.every(([, h]) => h?.tex)) pasos.push({ reglas: ["segundas"], tex: segundas.map(([s, h]) => `${s}=${h!.tex}`).join(",\\quad ") });
    pasos.push({ reglas: ["hessiano"], tex: `D=f_{${a}${a}}f_{${b}${b}}-f_{${a}${b}}^{2}` }, ...juicios.slice(0, 2 * MAX_PUNTOS));
  }
  if (hallados.lugares.length) { avisos.push("infinitas"); pasos.push({ tex: hallados.lugares.join(",\\quad "), aviso: "infinitas" }); }
  if (!hallados.completos && !avisos.includes("enLaCaja") && !avisos.includes("parcial")) avisos.push("parcial");
  return { puntos: puntos.slice(0, MAX_PUNTOS), lugares: hallados.lugares, avisos, pasos };
}
