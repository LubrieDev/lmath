// Desigualdades de una variable. Las de polinomios y cocientes se resuelven con sus raíces exactas; las
// demás, buscando dónde cambia el signo y reconociendo la forma cerrada de cada punto.

import { compilarFuncion } from "../algebra/evaluador";
import { normalizarEntrada } from "../algebra/parser";
import { insertarProductoImplicito } from "../engine/parsing/productoImplicito";
import { esEstricta, leerDesigualdad, type SignoDesigualdad } from "../engine/parsing/desigualdad";
import { periodoComun, periodoDeExpresion } from "../engine/parsing/periodoPolar";
import { puntosDeQuiebre, variablesLibresDe } from "../math/dominio";
import { ecuacionAPolinomio } from "../math/extraer";
import { derivada, dividir, escalarPol, evaluarNum, grado, mcdPol, principal, type Polinomio } from "../math/polinomio";
import { gradoX, gradoY } from "../math/polinomio2";
import { CERO, cociente, negado, UNO, type Racional } from "../math/racional";
import { raicesConForma } from "../math/simbolico/raicesSimbolicas";
import { aLatexE } from "../math/simbolico/valorExacto";
import { acotado, combinar, contiene, corteDe, mismoValor, ordenarCortes, pruebas, tramosDe, type ConjuntoReal, type Corte, type Tramo } from "./conjuntoReal";
import { curvaExplicita, puntosDeCurva } from "./puntosCurva";
import { racionalLatex } from "./valorExacto";

const MAX_CORTES = 24;

/** Un factor de la forma factorizada, con su signo en cada intervalo de los puntos críticos. */
export interface FactorSigno {
  readonly tex: string;
  readonly abajo: boolean;
  readonly signos: readonly (1 | -1)[];
}

export interface Relacion {
  readonly lados: readonly [string, string];
  readonly signo: SignoDesigualdad;
  /** Donde los dos lados valen lo mismo, y donde alguno deja de existir o salta. */
  readonly ceros: readonly Corte[];
  readonly excluidos: readonly Corte[];
  /** El signo de `lado − lado` entre los puntos críticos; `null` donde no existe. */
  readonly signos: readonly (1 | -1 | 0 | null)[];
  readonly factores: readonly FactorSigno[] | null;
  /** El polinomio de la diferencia, si no hay denominador. */
  readonly polinomio: Polinomio | null;
  readonly conjunto: ConjuntoReal;
}

export interface LineaResuelta {
  readonly relaciones: readonly Relacion[];
  readonly tramos: readonly Tramo[];
}

export interface Inecuacion {
  readonly variable: string;
  readonly lineas: readonly LineaResuelta[];
  readonly tramos: readonly Tramo[];
  /** La solución se repite cada tanto. */
  readonly periodo: Corte | null;
}

const enX = (lado: string, variable: string): string =>
  insertarProductoImplicito(normalizarEntrada(lado)).replace(new RegExp(`\\b${variable}\\b`, "g"), "x");

export function polinomioLatex(p: Polinomio, variable = "x"): string {
  let salida = "";
  for (let i = p.length - 1; i >= 0; i--) {
    const c = p[i];
    if (c.n === 0n) continue;
    const m: Racional = c.n < 0n ? negado(c) : c;
    const potencia = i === 0 ? "" : i === 1 ? variable : `${variable}^{${i}}`;
    const coef = potencia && m.n === 1n && m.d === 1n ? "" : racionalLatex(m);
    salida += `${c.n < 0n ? "-" : salida ? "+" : ""}${coef}${potencia}`;
  }
  return salida || "0";
}

interface Factorizado { readonly factores: { tex: string; signo: (x: number) => number }[]; readonly raices: readonly Corte[] }

const elevado = (tex: string, k: number, compuesto: boolean): string => k === 1 ? tex : `${compuesto ? `\\left(${tex}\\right)` : tex}^{${k}}`;

function factorizar(p: Polinomio, variable: string): Factorizado {
  const formas = raicesConForma(p);
  const raices = formas.map(({ raiz, exacto }): Corte =>
    exacto ? { valor: raiz.valor, tex: aLatexE(exacto), exacto: true } : corteDe(raiz.valor));
  const factores: Factorizado["factores"] = [];
  let resto = p, irracionales = 0;
  const menos = (c: Corte): string => c.valor === 0 ? variable : c.valor < 0 && c.tex.startsWith("-") ? `${variable}+${c.tex.slice(1)}` : `${variable}-${/^[^{(]*[+-]/.test(c.tex) ? `\\left(${c.tex}\\right)` : c.tex}`;
  const poner = (c: Corte, k: number) => factores.push({ tex: elevado(menos(c), k, c.valor !== 0), signo: (x) => Math.sign(x - c.valor) ** k });
  formas.forEach(({ raiz }, i) => {
    if (raiz.exacto === null) return;
    const lineal: Polinomio = [negado(raiz.exacto), UNO];
    let k = 0;
    for (let d = dividir(resto, lineal); grado(resto) > 0 && d.resto.every((c) => c.n === 0n); d = dividir(resto, lineal)) { resto = d.coc; k++; }
    poner(raices[i], k);
  });
  const pendientes: [Corte, number][] = [];
  formas.forEach(({ raiz, exacto }, i) => {
    if (raiz.exacto !== null) return;
    let k = 0;
    for (let q = resto; grado(q) > 0 && raicesConForma(q).some((r) => mismoValor(r.raiz.valor, raiz.valor)); q = mcdPol(q, derivada(q))) k++;
    pendientes.push([raices[i], exacto ? k : NaN]);
    irracionales += k;
  });
  if (pendientes.length > 0 && pendientes.every(([, k]) => k > 0) && irracionales === grado(resto)) {
    pendientes.forEach(([c, k]) => poner(c, k));
    resto = [principal(resto)];
  }
  if (!(resto.length === 1 && resto[0].n === resto[0].d)) {
    const q = resto;
    factores.unshift({ tex: polinomioLatex(q, variable), signo: (x) => Math.sign(evaluarNum(q, x)) });
  }
  factores.sort((a, b) => Number(/^-?(?:\\frac\{\d+\}\{\d+\}|\d+)$/.test(b.tex)) - Number(/^-?(?:\\frac\{\d+\}\{\d+\}|\d+)$/.test(a.tex)));
  return { factores, raices };
}

const vale = (d: number, s: SignoDesigualdad): boolean => s === "<" ? d < 0 : s === "<=" ? d <= 0 : s === ">" ? d > 0 : d >= 0;

interface Lados { readonly a: (x: number) => number; readonly b: (x: number) => number }

const real = (f: (x: number) => unknown) => (x: number): number => { const v = f(x); return typeof v === "number" ? v : NaN; };

/** `a − b` con lo que solo es redondeo llevado a cero. */
function diferencia({ a, b }: Lados, x: number): number {
  const u = a(x), v = b(x), d = u - v;
  if (!Number.isFinite(d)) return NaN;
  return Math.abs(d) <= 1e-14 * (Math.abs(u) + Math.abs(v)) ? 0 : d;
}

const estado = (d: number): number => Number.isNaN(d) ? 2 : Math.sign(d);

const REJILLA_INFINITA: readonly number[] = (() => {
  const lineal = Array.from({ length: 5841 }, (_, i) => -40 + i * 0.0137);
  const lejos = Array.from({ length: 700 }, (_, i) => 40 * 10 ** (i * 0.0064));
  const cerca = Array.from({ length: 120 }, (_, i) => 10 ** (-7 + i * 0.045));
  return [...lineal, ...lejos, ...lejos.map((x) => -x), ...cerca, ...cerca.map((x) => -x)].sort((p, q) => p - q);
})();

/** El borde del tramo en estado `e` que empieza en `p` (dentro) y ha acabado en `q` (fuera). */
function limite(l: Lados, e: number, p: number, q: number): number {
  for (let i = 0; i < 90; i++) {
    const m = (p + q) / 2;
    if (m === p || m === q) break;
    if (estado(diferencia(l, m)) === e) p = m; else q = m;
  }
  return p;
}

/** Los evaluadores redondean a cero los alrededores de un cero de seno o coseno: el corte es su centro. */
function centrar(l: Lados, p: number): number {
  const radio = 1e-7 * Math.max(1, Math.abs(p)), dentro = p + 1e-14 * Math.max(1, Math.abs(p));
  const e = estado(diferencia(l, dentro));
  return (e === 0 || e === 2) && estado(diferencia(l, p + radio)) !== e ? (p + limite(l, e, dentro, p + radio)) / 2 : p;
}

/** Dónde cambia el signo o el dominio de `a − b`. */
function cambios(l: Lados, xs: readonly number[]): number[] {
  const salida: number[] = [];
  let x0 = xs[0], e0 = estado(diferencia(l, x0));
  for (const x1 of xs.slice(1)) {
    const e1 = estado(diferencia(l, x1));
    if (e1 !== e0) {
      const p = limite(l, e0, x0, x1);
      // Lejos, `e^x` se queda en cero o en infinito por falta de cifras: ahí no cambia nada.
      const lado = e0 === 0 || e0 === 2 ? p + 1e-3 : p - 1e-3;
      const u = l.a(lado), v = l.b(lado), escala = Math.max(Math.abs(u), Math.abs(v));
      const agotada = (e0 === 0 || e1 === 0) ? Math.abs(u - v) < 1e-11 * Math.max(1, escala)
        : (e0 === 2 || e1 === 2) && escala > 1e250;
      if (!agotada) {
        const c = centrar(l, p);
        salida.push(Math.abs(c) < 1e-12 ? 0 : limpio(c));
      }
    }
    x0 = x1; e0 = e1;
  }
  return salida;
}

const limpio = (x: number): number => {
  const corto = Number(x.toPrecision(9));
  return Math.abs(x - corto) <= 5e-12 * Math.max(1, Math.abs(x)) ? corto : x;
};

/**
 * Lo que vale la diferencia en un punto crítico. Uno irracional nunca cae exacto, y en el borde de un
 * dominio puede quedar fuera por la última cifra: allí manda el lado por el que la función sí llega.
 */
function enCorte(l: Lados, x: number): number {
  const d = diferencia(l, x), escala = Math.max(1, Math.abs(x));
  if (Number(x.toPrecision(12)) === x && !Number.isNaN(d)) return Math.abs(d) < 1e-12 ? 0 : d;
  if (Math.abs(d) < 1e-9) return 0;
  if (Number(x.toPrecision(12)) === x || (!Number.isNaN(d) && Math.abs(d) < 1e9)) return d;
  const lados = [-1, 1].map((s) => [1e-12, 1e-9].map((r) => diferencia(l, x + s * r * escala)));
  const llegan = lados.filter(([a, b]) => Math.abs(a - b) < 1e-3);
  if (llegan.length !== 1 || lados.some(([a, b]) => !Number.isNaN(a) && Math.abs(a - b) >= 1e-3)) return NaN;
  return Math.abs(llegan[0][0]) < 1e-5 ? 0 : llegan[0][0];
}

function resolverRelacion(ladoA: string, ladoB: string, signo: SignoDesigualdad, variable: string, texVariable: string, ventana: readonly [number, number] | null): Relacion | null {
  const ea = enX(ladoA, variable), eb = enX(ladoB, variable);
  const l: Lados = { a: real(compilarFuncion(ea, "x")), b: real(compilarFuncion(eb, "x")) };
  const comun = { lados: [ladoA, ladoB] as const, signo };
  const leida = ecuacionAPolinomio(`${ea} = ${eb}`);
  const signoEn = (x: number): 1 | -1 | 0 | null => { const d = diferencia(l, x); return Number.isNaN(d) ? null : Math.sign(d) as 1 | -1 | 0; };

  if (leida && gradoY(leida.p) === 0 && gradoY(leida.denominador) <= 0) {
    const num = factorizar(leida.p[0], texVariable), conDenominador = grado(leida.denominador[0]) > 0;
    const den = conDenominador ? factorizar(leida.denominador[0], texVariable) : null;
    const excluidos = den?.raices ?? [];
    const ceros = num.raices.filter((r) => !excluidos.some((e) => mismoValor(e.valor, r.valor)));
    const cortes = ordenarCortes([...ceros, ...excluidos]), entre = pruebas(cortes), signos = entre.map(signoEn);
    const factores = [...num.factores.map((f) => ({ ...f, abajo: false })), ...(den?.factores ?? []).map((f) => ({ ...f, abajo: true }))]
      .map(({ tex, abajo, signo: s }): FactorSigno => ({ tex, abajo, signos: entre.map((x) => s(x) < 0 ? -1 : 1) }));
    return {
      ...comun, ceros, excluidos, signos, factores, polinomio: den ? null : leida.p[0],
      conjunto: {
        cortes, intervalos: signos.map((s) => s !== null && vale(s, signo)),
        puntos: cortes.map((c) => !esEstricta(signo) && ceros.includes(c)),
      },
    };
  }

  const [min, max] = ventana ?? [-Infinity, Infinity];
  const xs = ventana ? Array.from({ length: 6001 }, (_, i) => min + ((max - min) * i) / 6000) : REJILLA_INFINITA;
  const resta = `(${ea}) - (${eb})`;
  const curva = curvaExplicita(resta, null);
  const candidatos = [
    ...cambios(l, xs), ...puntosDeQuiebre(ea, "x"), ...puntosDeQuiebre(eb, "x"),
    ...(curva ? puntosDeCurva(curva, ventana ?? [-30, 30]).raices.filter((x) => Math.abs(enCorte(l, x)) < 1e-9) : []),
  ].filter((x) => x >= min && x <= max);
  const cortes = ordenarCortes(candidatos.map(corteDe));
  if (cortes.length > MAX_CORTES * (ventana ? 4 : 1)) return null;
  const valores = cortes.map((c) => enCorte(l, c.valor)), signos = pruebas(cortes).map(signoEn);
  const cero = (i: number) => Math.abs(valores[i]) < 1e-9;
  return {
    ...comun, ceros: cortes.filter((_, i) => cero(i)), excluidos: cortes.filter((_, i) => !cero(i)), signos, factores: null, polinomio: null,
    conjunto: {
      cortes, intervalos: signos.map((s) => s !== null && vale(s, signo)),
      puntos: valores.map((v, i) => cero(i) ? !esEstricta(signo) : !Number.isNaN(v) && vale(v, signo)),
    },
  };
}

/** El periodo más corto que comparten todos los lados: `null` si alguno no se repite. */
function periodoDe(lados: readonly string[]): number | null {
  let comun: number | null = null;
  for (const lado of lados) {
    if (variablesLibresDe(lado).length === 0) continue;
    const p = periodoDeExpresion(lado, "x");
    if (p === null) return null;
    comun = comun === null ? p : periodoComun(comun, p);
    if (comun === null) return null;
  }
  return comun;
}

/** Los tramos que empiezan en una vuelta, llevados a la vuelta más cercana al cero. */
function tramosPeriodicos(conjunto: ConjuntoReal, periodo: number): { readonly tramos: Tramo[]; readonly periodo: Corte } | null {
  let p = periodo;
  const muestras = Array.from({ length: 97 }, (_, i) => ((i + 0.37) * periodo) / 97);
  const enVuelta = conjunto.cortes.map((c) => c.valor).filter((x) => x >= -1e-9 && x < periodo - 1e-9);
  for (const n of [6, 5, 4, 3, 2])
    if (enVuelta.every((x) => conjunto.cortes.some((c) => mismoValor(c.valor, x + periodo / n))) && muestras.every((x) => contiene(conjunto, x) === contiene(conjunto, (x + periodo / n) % periodo))) { p = periodo / n; break; }
  const tramos = tramosDe(conjunto).filter((t) => t.desde !== null && t.hasta !== null
    && (t.desde.valor >= 0 || mismoValor(t.desde.valor, 0)) && t.desde.valor < p && !mismoValor(t.desde.valor, p));
  if (tramos.length === 0) return null;
  const mover = (c: Corte, d: number): Corte => { const v = c.valor + d; return corteDe(Math.abs(v) < 1e-12 ? 0 : v); };
  return {
    periodo: corteDe(p),
    tramos: tramos.map((t) => {
      const medio = (t.desde!.valor + t.hasta!.valor) / 2;
      if (Math.abs(medio - p) >= Math.abs(medio) - 1e-9) return t;
      const desde = mover(t.desde!, -p);
      return { ...t, desde, hasta: t.desde === t.hasta ? desde : mover(t.hasta!, -p) };
    }).sort((a, b) => a.desde!.valor - b.desde!.valor),
  };
}

/** `null` si hay más puntos críticos de los que se pueden enumerar. Lanza si un lado no se puede leer. */
export function resolverInecuacion(lineas: readonly string[], variable: string, texVariable = variable): Inecuacion | null {
  const leidas = lineas.map((l) => leerDesigualdad(l)!);
  const lados = leidas.flatMap((l) => l.cadenas.flatMap((c) => c.lados.map((s) => enX(s, variable))));
  const cotas = leidas.flatMap((l) => l.restriccion ? [l.restriccion] : []);
  const min = Math.max(-Infinity, ...cotas.map((c) => c.min)), max = Math.min(Infinity, ...cotas.map((c) => c.max));
  const finita = Number.isFinite(min) && Number.isFinite(max) && min < max;
  const p = finita || cotas.length > 0 ? null : periodoDe(lados);
  const ventana = finita ? [min, max] as const : p !== null ? [-p, 2 * p] as const : null;

  const resueltas: { relaciones: Relacion[]; conjunto: ConjuntoReal }[] = [];
  for (const { cadenas, restriccion } of leidas) {
    const relaciones: Relacion[] = [], partes: ConjuntoReal[] = [];
    for (const { lados: ls, signos } of cadenas) {
      const pares: Relacion[] = [];
      for (let i = 0; i < signos.length; i++) {
        const r = resolverRelacion(ls[i], ls[i + 1], signos[i], variable, texVariable, ventana);
        if (!r) return null;
        pares.push(r);
      }
      relaciones.push(...pares);
      partes.push(combinar(pares.map((r) => r.conjunto), "todas"));
    }
    const suya = combinar(partes, "alguna");
    resueltas.push({ relaciones, conjunto: restriccion ? combinar([suya, acotado(restriccion.min, restriccion.max)], "todas") : suya });
  }
  const conjunto = combinar([...resueltas.map((r) => r.conjunto), ...(finita ? [acotado(min, max)] : [])], "todas");
  if (p !== null) {
    const muestras = Array.from({ length: 97 }, (_, i) => ((i + 0.37) * p) / 97);
    const constante = muestras.every((x) => contiene(conjunto, x) === contiene(conjunto, muestras[0])) && tramosPeriodicos(conjunto, p) === null;
    if (!constante) {
      const final = tramosPeriodicos(conjunto, p);
      if (final) return {
        variable, periodo: final.periodo, tramos: final.tramos,
        lineas: resueltas.map((r) => ({ relaciones: r.relaciones, tramos: tramosPeriodicos(r.conjunto, p)?.tramos ?? [] })),
      };
    }
    const todo = contiene(conjunto, muestras[0]);
    return {
      variable, periodo: null, tramos: todo ? [{ desde: null, hasta: null, cierraDesde: false, cierraHasta: false }] : [],
      lineas: resueltas.map((r) => ({ relaciones: r.relaciones, tramos: [] })),
    };
  }
  return { variable, periodo: null, tramos: tramosDe(conjunto), lineas: resueltas.map((r) => ({ relaciones: r.relaciones, tramos: tramosDe(r.conjunto) })) };
}

/** `ax + b ⋛ 0` en dos pasos: `ax ⋛ −b` y `x ⋛ −b/a`, que da la vuelta al signo si `a` es negativo. */
export function formaLineal(p: Polinomio, variable: string): { suelto: [string, string]; final: string | null; gira: boolean } {
  const [b, a] = p, uno = a.n === 1n && a.d === 1n;
  return {
    suelto: [polinomioLatex([CERO, a], variable), racionalLatex(negado(b))],
    final: uno ? null : racionalLatex(negado(cociente(b, a))), gira: a.n < 0n,
  };
}

/** `ax + by + c ⋛ 0` despejada en `y`, o `null` si no es lineal o no tiene `y`. */
export function despejeEnY(a: string, b: string): { tex: string; gira: boolean } | null {
  const leida = ecuacionAPolinomio(`${a} = ${b}`);
  if (!leida || gradoX(leida.p) > 1 || gradoY(leida.p) !== 1 || grado(leida.p[1]) !== 0 || gradoX(leida.denominador) > 0 || gradoY(leida.denominador) > 0) return null;
  const k = leida.p[1][0];
  return { tex: polinomioLatex(escalarPol(leida.p[0], negado(cociente(UNO, k)))), gira: k.n < 0n };
}
