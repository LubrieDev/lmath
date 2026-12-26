import {
  dividir, escalarPol, evaluar, grado, normalizar, type Polinomio,
} from "../math/polinomio";
import { normalizar2, type Polinomio2 } from "../math/polinomio2";
import { absoluto, aNumero, CERO, cociente, esCero, negado, producto, rac, resta, signo, suma, UNO, type Racional } from "../math/racional";
import { raicesConForma } from "../math/simbolico/raicesSimbolicas";
import { aLatexE, aNumeroE, exacto, raizCuadrada, racionalDe, type ValorExacto } from "../math/simbolico/valorExacto";
import { decimalLatex } from "../solver/valorExacto";
import type { Paso } from "./contratos";

export const racLatex = (r: Racional): string => r.d === 1n ? String(r.n) : `${r.n < 0n ? "-" : ""}\\frac{${r.n < 0n ? -r.n : r.n}}{${r.d}}`;
export const entreParentesis = (s: string): string => `\\left(${s}\\right)`;
const esNegativo = (s: string): boolean => s.startsWith("-");
const suelto = (s: string): boolean => /^(?:\d+(?:\.\d+)?|[a-z]|\\sqrt\{\d+\})$/.test(s);
/** Como segundo factor o base de una potencia. */
export const agrupado = (s: string): string => suelto(s) ? s : entreParentesis(s);

export interface Nombres { readonly x: string; readonly y: string }
const XY: Nombres = { x: "x", y: "y" };
const potencia = (base: string, k: number): string => k === 0 ? "" : k === 1 ? base : `${base}^{${k}}`;

const FRACCION_SOLA = /^\\frac\{[^{}]*\}\{[^{}]*\}$/;

/** `3x^2-2xy+5`; con otros `nombres`, el polinomio ya sustituido, sin operar. */
export function polinomio2Latex(p: Polinomio2, nombres: Nombres = XY): string {
  const terminos: { i: number; j: number; k: Racional }[] = [];
  normalizar2(p).forEach((c, j) => c.forEach((k, i) => { if (!esCero(k)) terminos.push({ i, j, k }); }));
  terminos.sort((a, b) => b.i + b.j - a.i - a.j || b.i - a.i);
  const propias = nombres.x === "x" && nombres.y === "y";
  return terminos.map(({ i, j, k }, n) => {
    const letras = [potencia(nombres.x, i), potencia(nombres.y, j)].filter(Boolean), m = racLatex(absoluto(k)), negativo = signo(k) < 0;
    if (letras.length === 1 && i + j === 1 && m === "1") {
      const dentro = /^\\left\((.*)\\right\)$/.exec(letras[0])?.[1];
      if (dentro !== undefined && (n === 0 && !negativo || FRACCION_SOLA.test(dentro))) letras[0] = dentro;
    }
    const partes = m === "1" && letras.length > 0 ? letras : [m, ...letras];
    const cuerpo = partes.reduce((a, b, l) => a + (l > 0 && !propias && !/^\\left|^[a-z]/.test(b) || /^[a-z]/.test(b) && /[a-z}]$/.test(a) && !propias ? "\\cdot " : "") + b, "");
    return `${signo(k) < 0 ? "-" : n ? "+" : ""}${cuerpo}`;
  }).join("") || "0";
}
export const polinomioLatex = (p: Polinomio, x = "x"): string => polinomio2Latex([p], { x, y: "y" });
export const enY = (p: Polinomio): Polinomio2 => p.map((k) => esCero(k) ? [] : [k]);

const mcd = (a: bigint, b: bigint): bigint => b === 0n ? (a < 0n ? -a : a) : mcd(b, a % b);
/** El número por el que hay que multiplicar para dejar coeficientes enteros, sin factor común y con el primero positivo. */
export function factorPrimitivo(ks: readonly Racional[], principal: Racional): Racional {
  const usados = ks.filter((k) => !esCero(k));
  if (usados.length === 0) return UNO;
  const m = usados.reduce((a, k) => a / mcd(a, k.d) * k.d, 1n), g = usados.reduce((a, k) => mcd(a, k.n * (m / k.d)), 0n);
  return rac(signo(principal) < 0 ? -m : m, g);
}
export const primitivo = (p: Polinomio): Polinomio => {
  const q = normalizar(p);
  return q.length === 0 ? q : escalarPol(q, factorPrimitivo(q, q[q.length - 1]));
};
export const escalar2 = (p: Polinomio2, k: Racional): Polinomio2 => normalizar2(p.map((c) => escalarPol(c, k)));
export { intercambiar } from "../math/polinomio2";

export interface Raiz { readonly valor: number; readonly exacto: ValorExacto | null; readonly tex: string }
const raizDe = (v: ValorExacto): Raiz => ({ valor: aNumeroE(v), exacto: v, tex: aLatexE(v) });
const raicesDe = (p: Polinomio): Raiz[] => raicesConForma(p).map(({ raiz, exacto: e }) =>
  e ? raizDe(e) : { valor: raiz.valor, exacto: null, tex: decimalLatex(raiz.valor) });
export const nombrada = (v: string, k: number, cuantas: number): string => cuantas > 1 ? `${v}_{${k + 1}}` : v;
const lista = (rs: readonly Raiz[], v: string): string =>
  rs.map((r, k) => `${nombrada(v, k, rs.length)}${r.exacto ? "=" : "\\approx "}${r.tex}`).join(",\\quad ");

interface Resuelta { readonly pasos: readonly Paso[]; readonly raices: readonly Raiz[] }

function cuadratica(p: Polinomio, v: string): Resuelta {
  const [c, b, a] = p, raices = raicesDe(p);
  if (esCero(b)) {
    const k = negado(cociente(c, a)), pasos: Paso[] = [{ reglas: ["despejar"], tex: `${v}^{2}=${racLatex(k)}` }];
    if (signo(k) < 0) return { pasos: [{ ...pasos[0], aviso: "sinReales" }], raices: [] };
    if (esCero(k)) return { pasos: [...pasos, { tex: `${v}=0` }], raices };
    const r = raizCuadrada(k);
    return { pasos: [...pasos, { reglas: ["raizCuadrada"], tex: `${v}=\\pm\\sqrt{${racLatex(k)}}` }, ...(r ? [{ tex: lista(raices, v) }] : [])], raices };
  }
  if (esCero(c)) return { pasos: [
    { reglas: ["factorComun"], tex: `${v}\\left(${polinomioLatex([b, a], v)}\\right)=0` }, { tex: lista(raices, v) },
  ], raices };
  const disc = resta(producto(b, b), producto(rac(4n), producto(a, c))), n = racLatex;
  const conSigno = (k: Racional): string => agrupado(n(k)), arriba = n(negado(b)), abajo = n(producto(rac(2n), a));
  const pasos: Paso[] = [
    { reglas: ["formulaGeneral"], tex: `${v}=\\frac{-b\\pm\\sqrt{b^{2}-4ac}}{2a}` },
    { tex: `${v}=\\frac{${esNegativo(n(b)) ? `-${entreParentesis(n(b))}` : `-${n(b)}`}\\pm\\sqrt{${conSigno(b)}^{2}-4\\cdot ${conSigno(a)}\\cdot ${conSigno(c)}}}{2\\cdot ${conSigno(a)}}` },
    { tex: `${v}=\\frac{${arriba}\\pm\\sqrt{${n(disc)}}}{${abajo}}`, ...(signo(disc) < 0 ? { aviso: "sinReales" as const } : {}) },
  ];
  return signo(disc) < 0 ? { pasos, raices: [] } : { pasos: [...pasos, { tex: lista(raices, v) }], raices };
}

const soloPares = (p: Polinomio): boolean => p.every((k, i) => i % 2 === 0 || esCero(k));

/** `t^2 - 5t + 4 = 0` con `t = x^2`, si es bicuadrada y sus dos cuadrados son racionales. */
function bicuadrada(p: Polinomio, v: string): Resuelta | null {
  if (grado(p) !== 4 || !soloPares(p) || esCero(p[0])) return null;
  const t = v === "t" ? "s" : "t", enT = cuadratica([p[0], p[2], p[4]], t), raices = raicesDe(p);
  if (enT.raices.some((r) => !r.exacto || !racionalDe(r.exacto))) return null;
  const vueltas = enT.raices.map((r): Paso => {
    const k = racionalDe(r.exacto!)!, s = signo(k);
    return { tex: `${v}^{2}=${r.tex}${s > 0 ? `\\;\\Rightarrow\\;${v}=\\pm${agrupado(aLatexE(raizCuadrada(k) ?? exacto(CERO)))}` : s === 0 ? `\\;\\Rightarrow\\;${v}=0` : ""}`, ...(s < 0 ? { aviso: "sinReales" as const } : {}) };
  });
  return { pasos: [
    { reglas: ["cambio"], tex: `${t}=${v}^{2}` }, { tex: `${polinomioLatex([p[0], p[2], p[4]], t)}=0` },
    ...enT.pasos, ...vueltas.map((s, k): Paso => k === 0 ? { reglas: ["sustituirAtras"], ...s } : s),
  ], raices };
}

/** Las raíces reales de `p = 0`, con el método que daría un libro. `p` llega primitivo. */
export function resolverEcuacion(p: Polinomio, v: string): Resuelta {
  const n = grado(p);
  if (n === 0) return { pasos: [{ tex: `${racLatex(p[0])}\\neq 0`, aviso: "sinSolucion" }], raices: [] };
  if (n === 1) {
    const r = raizDe(exacto(negado(cociente(p[0], p[1])))), k = racLatex(p[1]);
    return { pasos: [...(k === "1" || esCero(p[0]) ? [] : [{ reglas: ["despejar"] as const, tex: `${k}${v}=${racLatex(negado(p[0]))}` }]), { ...(k === "1" || esCero(p[0]) ? { reglas: ["despejar"] as const } : {}), tex: `${v}=${r.tex}` }], raices: [r] };
  }
  if (n === 2) return cuadratica(p, v);
  const bi = bicuadrada(p, v);
  if (bi) return bi;

  const raices = raicesDe(p), factores: { tex: string; veces: number }[] = [];
  let resto = p;
  for (const r of raices) {
    const q = r.exacto && racionalDe(r.exacto);
    if (!q) continue;
    const lineal: Polinomio = [rac(-q.n), rac(q.d)];
    let veces = 0;
    while (grado(resto) > 0 && esCero(evaluar(resto, q))) { resto = dividir(resto, lineal).coc; veces++; }
    factores.push({ tex: esCero(q) ? v : entreParentesis(polinomioLatex(lineal, v)), veces });
  }
  const pasos: Paso[] = [], queda = grado(resto) > 0 ? primitivo(resto) : null;
  if (factores.length > 0) {
    const delante = queda ? "" : racLatex(resto[0] ?? UNO);
    factores.sort((a, b) => Number(a.tex.startsWith("\\")) - Number(b.tex.startsWith("\\")));
    pasos.push({ reglas: ["factorizar"], tex: `${delante === "1" ? "" : delante === "-1" ? "-" : delante}${factores.map((f) => potencia(f.tex, f.veces)).join("")}${queda ? entreParentesis(polinomioLatex(queda, v)) : ""}=0` });
    if (queda && grado(queda) <= 2) {
      pasos.push({ tex: `${polinomioLatex(queda, v)}=0` });
      const aparte = cuadratica(queda, v), unicas = aparte.raices.length === raices.length;
      pasos.push(...(unicas || aparte.raices.length === 0 ? aparte.pasos : aparte.pasos.slice(0, -1)));
    }
  }
  const sinForma = raices.some((r) => !r.exacto);
  pasos.push(raices.length === 0 ? { tex: `${polinomioLatex(p, v)}\\neq 0`, aviso: "sinReales" } : { tex: lista(raices, v), ...(sinForma ? { aviso: "sinForma" as const } : {}) });
  return { pasos, raices };
}

export { aNumero, CERO, esCero, negado, producto, cociente, suma, resta, UNO, signo };
