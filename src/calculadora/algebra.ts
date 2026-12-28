import { aLatexE, aTextoE, resolverBloque, type Solucion } from "../CAS/api-legado";
import { expresionExactaLatex, expresionExactaTexto, expresionesPuntoAlgebraico } from "../CAS/api";
import { porDespejar } from "../cuaderno/tarjeta";
import { normalizar } from "../engine/parsing/operadorCalculo";
import { type E, NoLegible, contiene, esNum, leer, leerNormalizada, letrasDe, menos, num, poner, porIncognita, prod, recorrer, sim, sum } from "../expresiones/arbol";
import { letraEntera } from "../expresiones/condiciones";
import { condicionesDe } from "../expresiones/condicionesEscritas";
import { derivar } from "../expresiones/derivar";
import { resolver } from "../expresiones/ecuacion";
import { latex } from "../expresiones/escribir";
import { evaluar } from "../expresiones/evaluar";
import { bezout, congruencias, factores } from "../lenguaje/enteros";
import { factorizarLeida } from "../expresiones/factorizar";
import { alAzar, simplificarLeida } from "../expresiones/simplificar";
import { expandirLeida } from "../expresiones/transformar";
import { type Nodo, visitar } from "../lenguaje/arbol";
import { aTextoPlano, decimal, escribirNumero, nombreTex, type Escrito } from "../lenguaje/escribir";
import { Falla } from "../lenguaje/fallas";
import { type Numero, type Valor, deRacional, enDecimal, entero, exigeEntero, exigeNumero, mas, numero, por } from "../lenguaje/valores";
import { type Racional, cociente, desdeNumero, esCero, producto, resta } from "../math/racional";
import { calcularLimite } from "../solver/limite";
import { limiteExacto } from "../solver/limiteExacto";
import { integrarExpr } from "../solver/integrar";
import { conjuntoLatex } from "../solver/conjuntoReal";
import { resolverInecuacion } from "../solver/inecuacion";
import { calcularSuma } from "../solver/sumatoria";

/** Lo que el panel de `_integral` dice de una integral definida escrita en LaTeX. */
export type IntegralDefinida = (source: string) => { readonly exacta: string | null; readonly valor: number | null; readonly diverge: boolean };
export type EvaluaCon = (n: Nodo, ligadas: ReadonlyMap<string, Valor>) => Valor;
export interface Hecho extends Escrito { readonly valor: Valor; /** Lo escrito no es igual al resultado: lo tiene por solución. */ readonly deduce?: true }

export const DE_CALCULO: ReadonlySet<string> = new Set(["diff", "int", "lim", "prod", "factor", "expand", "simplify", "solve"]);
export const INFINITO = "inf";
const TERMINOS_EXACTOS = 1000, ORDEN_MAXIMO = 20, INCOGNITAS_MAXIMAS = 8, CIFRAS_NUMERICAS = 10, CIFRAS_ESTIMADAS = 7;

const nombre = (n: Nodo | undefined): string | null => n?.t === "nombre" ? n.n : null;
const conLetras = (e: E): boolean => letrasDe(e).length > 0;
const real = (v: Valor): E => { const n = exigeNumero(v); if (n.im) throw new Falla("noExiste"); return n.re; };
const redondo = (v: number, cifras: number): Numero => deRacional(desdeNumero(Number(v.toPrecision(cifras))), true);
const cifras = (v: number): { tex: string; texto: string } => decimal(desdeNumero(Number(v.toPrecision(CIFRAS_NUMERICAS))));
const infinito = (n: Nodo): 1 | -1 | 0 => n.t === "neg" ? (-infinito(n.a) || 0) as 1 | -1 | 0 : n.t === "nombre" && n.n === INFINITO ? 1 : 0;
export const esInfinito = (n: Nodo): boolean => infinito(n) !== 0;
/** Los motores solo operan con letras sin subíndice (y `k` cuenta las vueltas): las que lo llevan se cambian mientras trabajan. */
export function sinSubindices(...es: readonly E[]): { es: E[]; e: (e: E) => E; tex: (t: string) => string; de: (letra: string) => string } {
  const letras = [...new Set(es.flatMap((e) => letrasDe(e)))], sueltas = [..."xyzuvwpqrstabcdfghjlmn"].filter((l) => !letras.includes(l));
  const cambios = letras.filter((l) => l.includes("_")).slice(0, sueltas.length).map((l, i) => [l, sueltas[i]] as const), vuelta = new Map(cambios.map(([l, s]) => [s, nombreTex(l)]));
  return {
    es: es.map((e) => cambios.reduce((x, [l, s]) => poner(x, l, sim(s)), e)),
    e: (e) => cambios.reduce((x, [l, s]) => poner(x, s, sim(l)), e),
    tex: (t) => t.replace(/\\[a-zA-Z]+|[a-zA-Z]/g, (x) => vuelta.get(x) ?? x),
    de: (letra) => cambios.find(([l]) => l === letra)?.[1] ?? letra,
  };
}
export function simplificar(e: E): { e: E; condiciones: string[] } {
  const c = sinSubindices(e), r = simplificarLeida({ e: c.es[0], noNegativos: [] });
  if (r.vacia) throw new Falla("noExiste");
  return { e: c.e(r.e), condiciones: r.condiciones.map(c.tex) };
}
const simplificado = (e: E): E => simplificar(e).e;
const SIN_VALOR: Valor = { t: "texto", v: "" };
const simbolo = (signo: 1 | -1): Hecho => ({ tex: signo > 0 ? "\\infty" : "-\\infty", texto: signo > 0 ? "∞" : "-∞", valor: SIN_VALOR });

let apartadas = 0;
/** Un resultado que no es un número y que solo se puede enseñar, no seguir calculando con él. */
export class SoloEscrito extends Error { constructor(readonly hecho: Hecho) { super(); } }

/** `sum(a, b, c)` suma una lista; `sum(1/n; n; 1; 10)` recorre `n`. */
export const conIndice = (f: string, xs: readonly Nodo[]): boolean => (f === "sum" || f === "prod") && xs.length === 4 && nombre(xs[1]) !== null && tieneNombre(xs[0], nombre(xs[1])!);
function tieneNombre(n: Nodo, buscado: string): boolean { let si = false; visitar(n, (m) => { if (m.t === "nombre" && m.n === buscado) si = true; }); return si || n.t === "num"; }

/** Las letras a las que el operador da valor él mismo. */
export function ligada(f: string, xs: readonly Nodo[], sueltas: (n: Nodo) => readonly string[]): string | null {
  if (f === "sum" || f === "prod") return conIndice(f, xs) ? nombre(xs[1]) : null;
  if (f !== "diff" && f !== "int" && f !== "lim") return null;
  const dicha = nombre(xs[1]);
  return dicha && dicha !== INFINITO ? dicha : porIncognita(sueltas(xs[0]))[0] ?? "x";
}

export function calcular(f: string, xs: readonly Nodo[], letra: string | null, ev: EvaluaCon, integral: IntegralDefinida): Valor {
  const pide = (min: number, max: number): void => { if (xs.length < min || xs.length > max) throw new Falla("argumentos", f); };
  const v = (n: Nodo): Valor => ev(n, new Map()), dicha = letra !== null && nombre(xs[1]) === letra, resto = xs.slice(dicha ? 2 : 1);
  const conLetra = (alias: string): E => real(ev(xs[0], new Map([[letra!, numero(sim(alias))]])));
  /** Por dentro la letra ligada es `x_0`; si el operador está dentro de otro, el `x_0` de aquel se aparta antes. */
  const conX0 = (haz: (e: E) => Valor): Valor => {
    const mia = `m_${++apartadas}`, ajena = `n_${apartadas}`, r = haz(poner(poner(conLetra(mia), "x_0", sim(ajena)), mia, sim("x_0")));
    return r.t === "num" ? { ...r, re: poner(r.re, ajena, sim("x_0")) } : r;
  };
  const simboloDe = (): E => real(ev(xs[1] && dicha ? xs[1] : { t: "nombre", n: letra! }, new Map([[letra!, numero(sim(letra!))]])));
  const extremo = (n: Nodo): E | 1 | -1 => { const s = infinito(n); return s || poner(real(v(n)), "x_0", sim(`n_${apartadas}`)); };
  if (f === "factor" || f === "expand" || f === "simplify") {
    pide(1, 1);
    const c = sinSubindices(real(v(xs[0]))), leida = { e: c.es[0], noNegativos: [] }, r = f === "factor" ? factorizarLeida(leida) : f === "expand" ? expandirLeida(leida) : simplificarLeida(leida);
    if (r.vacia) throw new Falla("noExiste");
    return { t: "num", re: c.e(r.e), im: null, aprox: false };
  }
  if (f === "diff") {
    pide(1, 3);
    if (resto.length > 1) throw new Falla("argumentos", f);
    const orden = resto[0] ? exigeEntero(v(resto[0]), 0, ORDEN_MAXIMO) : 1;
    let e = conLetra(letra!);
    for (let k = 0; k < orden; k++) { const d = derivar(e, letra!); if (!d) throw new Falla("formaExacta"); e = simplificado(d); }
    return numero(e);
  }
  if (f === "int") {
    if (resto.length !== 0 && resto.length !== 2) throw new Falla("argumentos", f);
    const [a, b] = resto;
    if (!a) return conX0((e) => numero(poner(simplificado(primitiva(e)), "x_0", simboloDe())));
    return conX0((e) => definida(e, extremo(a), extremo(b), integral));
  }
  if (f === "lim") {
    if (resto.length < 1 || resto.length > 2) throw new Falla("argumentos", f);
    const [p, l] = resto, lado = l?.t === "texto" ? (l.v === "+" ? 1 : -1) : 0;
    if (l && !lado) throw new Falla("tipo");
    return conX0((e) => limite(e, extremo(p), lado));
  }
  const [, , a, b] = xs, desde = exigeEntero(v(a)), esProducto = f === "prod";
  const hasta = infinito(b) > 0 ? Infinity : exigeEntero(v(b));
  if (hasta - desde < TERMINOS_EXACTOS) {
    let total: Numero = entero(esProducto ? 1 : 0);
    for (let k = desde; k <= hasta; k++) { const t = exigeNumero(ev(xs[0], new Map([[letra!, entero(k)]]))); total = esProducto ? por(total, t) : mas(total, t); }
    return conLetras(total.re) ? numero(simplificado(total.re), total.im, total.aprox) : total;
  }
  const suya = conLetra("n_0"), e = poner(suya, "n_0", sim("n"));
  if (letrasDe(suya).some((x) => x !== "n_0")) throw new Falla("sinDecidir");
  const { valor: s } = calcularSuma(normalizar(latex(e)), "n", esProducto, desde, hasta);
  switch (s.tipo) {
    case "finito": return cerrado(s.valor, s.tex, CIFRAS_NUMERICAS);
    case "infinito": throw new SoloEscrito(simbolo(s.signo));
    case "diverge": throw new Falla("diverge");
    case "sin-termino": throw new Falla("noExiste");
    default: throw new Falla("sinDecidir");
  }
}

function cerrado(valor: number, tex: string | null, cifras: number): Numero {
  if (tex !== null) try { return numero(leer(tex).e); } catch (x) { if (!(x instanceof NoLegible)) throw x; }
  return redondo(valor, cifras);
}

/** El integrador solo conoce `x`: las demás letras salen fuera como factores o van término a término. */
function primitiva(e: E): E {
  if (!contiene(e, "x_0")) return prod(e, sim("x_0"));
  if (letrasDe(e).every((l) => l === "x_0")) {
    const p = integrarExpr(normalizar(latex(poner(e, "x_0", sim("x")))));
    if (p === null) throw new Falla("formaExacta");
    try { return poner(leerNormalizada(p).e, "x", sim("x_0")); } catch (x) { if (x instanceof NoLegible) throw new Falla("formaExacta"); throw x; }
  }
  const { fuera, dentro } = separada(e);
  if (fuera) return prod(fuera, primitiva(dentro));
  if (dentro.t === "sum") return sum(...dentro.xs.map(primitiva));
  throw new Falla("formaExacta");
}
function separada(e: E): { fuera: E | null; dentro: E } {
  const partida = (x: E): { fuera: E | null; dentro: E } => {
    if (x.t !== "prod") return { fuera: null, dentro: x };
    const fijos = x.xs.filter((y) => !contiene(y, "x_0"));
    return fijos.length ? { fuera: prod(...fijos), dentro: prod(...x.xs.filter((y) => contiene(y, "x_0"))) } : { fuera: null, dentro: x };
  };
  const tal = partida(e);
  if (tal.fuera || tal.dentro.t === "sum") return tal;
  return partida(expandirLeida({ e, noNegativos: [] }).e);
}

function definida(e: E, a: E | 1 | -1, b: E | 1 | -1, integral: IntegralDefinida): Valor {
  const extremos = [a, b].filter((x): x is E => typeof x !== "number");
  if (letrasDe(e).every((l) => l === "x_0") && !extremos.some(conLetras)) {
    const tex = (x: E | 1 | -1): string => typeof x === "number" ? (x > 0 ? "\\infty" : "-\\infty") : latex(x);
    const r = integral(`\\int_{${tex(a)}}^{${tex(b)}} ${latex(poner(e, "x_0", sim("x")))}\\,dx`);
    if (r.diverge) throw new Falla("diverge");
    if (r.valor === null && r.exacta === null) throw new Falla("sinDecidir");
    return cerrado(r.valor ?? NaN, r.exacta, CIFRAS_NUMERICAS);
  }
  const { fuera, dentro } = separada(e);
  if (fuera && !extremos.some(conLetras)) return por(numero(fuera), exigeNumero(definida(dentro, a, b, integral)));
  if (dentro.t === "sum" && !extremos.some(conLetras) && extremos.length === 2) {
    // Que un sumando diverja no dice que diverja la suma.
    try { return dentro.xs.map((x) => exigeNumero(definida(x, a, b, integral))).reduce(mas); }
    catch (x) { throw x instanceof Falla && x.codigo === "diverge" ? new Falla("sinDecidir") : x; }
  }
  if (extremos.length < 2) throw new Falla("sinDecidir");
  // Con letras no se sabe si el intervalo pisa un punto donde la función no existe: la regla de Barrow solo vale si no hay ninguno.
  const F = primitiva(e);
  if (condicionesDe(e).length || condicionesDe(F).length) throw new Falla("sinDecidir");
  return numero(simplificado(menos(poner(F, "x_0", b as E), poner(F, "x_0", a as E))));
}

function limite(e: E, p: E | 1 | -1, lado: -1 | 0 | 1): Valor {
  if (letrasDe(e).some((l) => l !== "x_0") || (typeof p !== "number" && conLetras(p))) return limiteConLetras(e, p);
  const expr = normalizar(latex(poner(e, "x_0", sim("x")))), punto = typeof p === "number" ? p * Infinity : evaluar(p), { valor: v } = calcularLimite(expr, "x", punto, lado);
  if (typeof p !== "number" && (v.tipo === "indeterminado" || (v.tipo === "finito" && v.tex === null))) {
    const x = limiteExacto(expr, "x", normalizar(latex(p)), v.tipo === "finito" ? v.valor : null);
    if (x) return cerrado(x.valor, x.tex, CIFRAS_ESTIMADAS);
  }
  switch (v.tipo) {
    case "finito": return cerrado(v.valor, v.tex, v.estimado ? CIFRAS_ESTIMADAS : CIFRAS_NUMERICAS);
    case "infinito": throw new SoloEscrito(simbolo(v.signo));
    case "indeterminado": throw new Falla("sinDecidir");
    default: throw new Falla("noExiste");
  }
}
const CONTINUAS: ReadonlySet<string> = new Set(["sin", "cos", "tan", "ln", "exp", "abs", "atan", "asin", "acos", "sinh", "cosh", "tanh"]);
/** `((x+h)^2-x^2)/h` en `h = 0`: ya simplificada es continua allí, y basta con sustituir. */
function limiteConLetras(e: E, p: E | 1 | -1): Valor {
  if (typeof p === "number") throw new Falla("sinDecidir");
  let salta = false;
  recorrer(e, (x) => { if (x.t === "fun" && !CONTINUAS.has(x.f) && x.xs.some((y) => contiene(y, "x_0"))) salta = true; });
  if (salta) throw new Falla("sinDecidir");
  const expandir = (x: E): E => { const c = sinSubindices(x); return c.e(expandirLeida({ e: c.es[0], noNegativos: [] }).e); };
  for (const f of [simplificado(e), simplificado(e.t === "prod" ? prod(...e.xs.map(expandir)) : expandir(e))]) {
    const r = poner(f, "x_0", p);
    let nulo = false;
    recorrer(r, (x) => { if (x.t === "pot" && esNum(x.b, 0) && !(x.e.t === "num" && x.e.v.n > 0n)) nulo = true; });
    if (!nulo && alAzar(letrasDe(r), new Set(), 12).filter((en) => Number.isFinite(evaluar(r, en))).length >= 3) return numero(simplificado(r));
  }
  throw new Falla("sinDecidir");
}

// ── Ecuaciones ─────────────────────────────────────────────────────────────────────────

const RELACION: ReadonlySet<string> = new Set(["=", "!=", "<", "<=", ">", ">="]);
const COMPARADOR: Readonly<Record<string, string>> = { "<": "<", "<=": "\\le ", ">": ">", ">=": "\\ge " };
/** `0 < x < 3` son dos relaciones; `null` si `n` no es ninguna. */
export function relaciones(n: Nodo): (Nodo & { t: "op" })[] | null {
  if (n.t !== "op") return null;
  if (RELACION.has(n.op)) return [n];
  const a = n.op === "and" ? relaciones(n.a) : null, b = a && relaciones(n.b);
  return a && b && [...a, ...b];
}
interface Relacion { readonly op: string; readonly a: E; readonly b: E }
const escrita = (r: Relacion): string => `${latex(r.a)}${COMPARADOR[r.op] ?? "="}${latex(r.b)}`;
const junta = (xs: readonly string[], con: string): string => xs.join(con);
const VACIO: Hecho = { tex: "\\varnothing", texto: "∅", valor: SIN_VALOR, deduce: true };

export function resolverRelaciones(rs: readonly (Nodo & { t: "op" })[], pedida: string | null, v: (n: Nodo) => Valor): Hecho {
  const todas = rs.map((r) => ({ op: r.op, a: real(v(r.a)), b: real(v(r.b)) })), iguales = todas.filter((r) => r.op === "="), otras = todas.filter((r) => r.op !== "=");
  if (otras.some((r) => r.op === "!=")) throw new Falla("sinDecidir");
  const letras = [...new Set(todas.flatMap((r) => [...letrasDe(r.a), ...letrasDe(r.b)]))];
  if (pedida && !letras.includes(pedida)) throw new Falla("nombre", pedida);
  if (!iguales.length) {
    if (letras.length !== 1) throw new Falla("sinDecidir");
    const [l] = letras, r = resolverInecuacion(todas.map((x) => escrita({ ...x, a: poner(x.a, l, sim("x")), b: poner(x.b, l, sim("x")) })), "x");
    if (!r) throw new Falla("sinDecidir");
    const tex = r.tramos.length ? `${nombreTex(l)}\\in ${conjuntoLatex(r.tramos, r.periodo)}` : "\\varnothing";
    return { tex, texto: r.tramos.length ? tex : "∅", valor: SIN_VALOR, deduce: true };
  }
  if (iguales.length === 1) return ecuacion(iguales[0].a, iguales[0].b, pedida, otras);
  if (otras.length) throw new Falla("sinDecidir");
  return sistema(iguales.map((r) => menos(r.a, r.b)), porIncognita(letras));
}

function ecuacion(a: E, b: E, pedida: string | null, otras: readonly Relacion[]): Hecho {
  const letra = pedida ?? porDespejar(a, b)[0], l = nombreTex(letra), c = sinSubindices(a, b, ...otras.flatMap((x) => [x.a, x.b])), r = resolver(`${latex(c.es[0])}=${latex(c.es[1])}`, { letra: c.de(letra), restricciones: otras.map((x, i) => escrita({ ...x, a: c.es[2 + 2 * i], b: c.es[3 + 2 * i] })), conPasos: false, especiales: false });
  if (r.estado === "vacia") return VACIO;
  if (r.estado === "noSe") throw new Falla("sinDecidir");
  const conSi = (cs: readonly string[]): string => (cs.length ? `\\;\\left(${junta(cs.map(c.tex), ",\\ ")}\\right)` : "");
  const vueltas = letraEntera([...letrasDe(c.es[0]), ...letrasDe(c.es[1])]);
  /** Dice qué es `k` si aparece en la respuesta. */
  const conVueltas = (tex: string): string => new RegExp(`(^|[^a-zA-Z])${vueltas}(?![a-zA-Z])`).test(tex.replace(/\\[a-zA-Z]+/g, " ")) ? `${tex},\\quad ${vueltas}\\in\\mathbb{Z}` : tex;
  if (r.estado === "todas" || r.conjuntos.length) {
    const tex = r.conjuntos.length ? junta(r.conjuntos.map((x) => c.tex(x.tex) + conSi(x.condiciones)), ",\\;") : r.condiciones.length ? junta(r.condiciones.map(c.tex), ",\\;") : `${l}\\in \\mathbb{R}`;
    return { tex: conVueltas(tex), texto: tex, valor: SIN_VALOR, deduce: true };
  }
  if (!r.soluciones.length) {
    if (!r.complejas.length || otras.length) return VACIO;
    const tex = junta(r.complejas.map((x) => `${l}=${c.tex(x)}`), ",\\;");
    return { tex, texto: tex, valor: SIN_VALOR, deduce: true };
  }
  const faltan = r.notas.includes("puedeFaltar") || r.notas.includes("ventana");
  const valores = r.soluciones.map((s) => s.v && !conLetras(s.v) && !s.periodo ? numero(c.e(s.v)) : s.v ? null : redondo(s.n, CIFRAS_NUMERICAS));
  const uno = (s: typeof r.soluciones[number]): string => (!s.v && !s.periodo ? `${l}\\approx ${cifras(s.n).tex}` : s.tex.startsWith("{\\approx}") ? `${l}\\approx ${s.tex.slice("{\\approx}".length)}` : `${l}=${c.tex(s.tex)}`) + conSi(s.condiciones);
  const plano = (s: typeof r.soluciones[number]): string => `${letra} = ${s.v ? aTextoPlano(c.e(s.v)) : cifras(s.n).texto}${s.periodo ? ` + k*(${aTextoPlano(s.periodo)})` : ""}`;
  const listos = valores.filter((x): x is Numero => x !== null), decimales = listos.length === valores.length ? listos.map((x) => decimal(enDecimal(x.re))) : [];
  const interesa = r.soluciones.some((s, i) => s.v && decimales[i] && !/^-?\d+$/.test(s.tex));
  const simbolicas = r.soluciones.length === 1 && r.soluciones[0].v && !r.soluciones[0].periodo ? numero(c.e(r.soluciones[0].v)) : null;
  return {
    tex: conVueltas(junta(r.soluciones.map(uno), ",\\;") + (faltan ? ",\\;\\ldots" : "")), texto: junta(r.soluciones.map(plano), ", ") + (faltan ? ", …" : ""), deduce: true,
    ...(interesa ? { aprox: { tex: junta(decimales.map((d) => `${l}${d.exacto ? "=" : "\\approx "}${d.tex}`), ",\\;"), texto: junta(decimales.map((d) => `${letra} = ${d.texto}`), ", ") } } : {}),
    valor: simbolicas ?? (listos.length === valores.length ? (listos.length === 1 ? listos[0] : { t: "lista", xs: listos }) : SIN_VALOR),
  };
}

function sistema(es: readonly E[], letras: readonly string[]): Hecho {
  const lineal = lineales(es, letras);
  if (lineal === "incompatible") return VACIO;
  if (lineal) {
    const vs = lineal.map((x) => deRacional(x)), escritos = vs.map(escribirNumero);
    return {
      tex: junta(letras.map((l, i) => `${nombreTex(l)}=${escritos[i].tex}`), ",\\;"), texto: junta(letras.map((l, i) => `${l} = ${escritos[i].texto}`), ", "), deduce: true, valor: { t: "lista", xs: vs },
      ...(escritos.some((x) => x.aprox) ? { aprox: { tex: junta(letras.map((l, i) => `${nombreTex(l)}${escritos[i].aprox?.tex ?? `=${escritos[i].tex}`}`), ",\\;"), texto: junta(letras.map((l, i) => `${l} = ${escritos[i].aprox?.texto ?? escritos[i].texto}`), ", ") } } : {}),
    };
  }
  if (letras.length !== 2) throw new Falla("sinDecidir");
  const [p, q] = letras, en = (e: E): E => poner(poner(poner(e, p, sim("x_0")), q, sim("y")), "x_0", sim("x")), r = resolverBloque(es.map((e) => `${latex(en(e))}=0`));
  if (r.tipo === "solape") throw new Falla("infinitas");
  if (r.tipo === "noResoluble" || (!r.puntos.length && (r.aproximado || r.parcial))) throw new Falla("sinDecidir");
  if (!r.puntos.length) return VACIO;
  const puntos = r.puntos.map(coordenadas), falta = r.aproximado || r.parcial, filas = puntos.map(({ tex: [x, y] }) => `${nombreTex(p)}${x},\\;${nombreTex(q)}${y}`);
  if (falta) filas.push("\\ldots");
  return {
    tex: filas.length > 1 ? `\\begin{gathered}${junta(filas, "\\\\")}\\end{gathered}` : filas[0], texto: junta(puntos.map(({ texto: [x, y] }) => `(${x}, ${y})`), ", ") + (falta ? ", …" : ""), valor: SIN_VALOR, deduce: true,
  };
}
function coordenadas(p: Solucion): { tex: readonly [string, string]; texto: readonly [string, string] } {
  if (p.algebraico) {
    const [x, y] = expresionesPuntoAlgebraico(p.algebraico), tex = (e: typeof x): string => `=${expresionExactaLatex(e, { notacionLMath: true, multiplicacionImplicita: true })}`, texto = (e: typeof x): string => expresionExactaTexto(e, { notacionLMath: true });
    return { tex: [tex(x), tex(y)], texto: [texto(x), texto(y)] };
  }
  const tex = (e: Solucion["exactoX"], n: number): string => e !== null ? `=${aLatexE(e)}` : `\\approx ${cifras(n).tex}`, texto = (e: Solucion["exactoX"], n: number): string => e !== null ? aTextoE(e) : cifras(n).texto;
  return { tex: [tex(p.exactoX, p.x), tex(p.exactoY, p.y)], texto: [texto(p.exactoX, p.x), texto(p.exactoY, p.y)] };
}

/** Gauss con fracciones; `null` si alguna ecuación no es lineal con coeficientes racionales. */
function lineales(es: readonly E[], letras: readonly string[]): Racional[] | "incompatible" | null {
  if (letras.length > INCOGNITAS_MAXIMAS) return null;
  const filas: Racional[][] = [];
  for (const e of es) {
    const fila = [...letras.map((l) => { const d = derivar(e, l); return d && simplificado(d); }), simplificado(letras.reduce((x, l) => poner(x, l, num(0)), e))];
    if (!fila.every((x): x is E & { t: "num" } => x?.t === "num")) return null;
    filas.push(fila.map((x) => x.v));
  }
  let puestas = 0;
  for (let c = 0; c < letras.length; c++) {
    const k = filas.findIndex((f, i) => i >= puestas && !esCero(f[c]));
    if (k < 0) continue;
    [filas[puestas], filas[k]] = [filas[k], filas[puestas]];
    const pivote = filas[puestas].map((x) => cociente(x, filas[puestas][c]));
    filas.forEach((f, i) => { filas[i] = i === puestas ? pivote : f.map((x, j) => resta(x, producto(f[c], pivote[j]))); });
    puestas++;
  }
  if (filas.slice(puestas).some((f) => !esCero(f[letras.length]))) return "incompatible";
  if (puestas < letras.length) throw new Falla("infinitas");
  return filas.slice(0, puestas).map((f) => resta({ n: 0n, d: 1n }, f[letras.length]));
}

/** `360 = 2^3 · 3^2 · 5`. */
export function enPrimos(n: bigint): Hecho {
  const primos: readonly (readonly [bigint, number])[] = n === 0n ? [[0n, 1]] : factores(n), signo = n < 0n ? "-" : "", todos = primos.length ? primos : [[1n, 1] as const];
  return { tex: signo + todos.map(([p, k]) => k > 1 ? `${p}^{${k}}` : p).join("\\cdot "), texto: signo + todos.map(([p, k]) => k > 1 ? `${p}^${k}` : p).join("*"), valor: deRacional({ n, d: 1n }) };
}
/** El máximo común divisor con la identidad de Bézout, y las congruencias con su módulo: el número solo no diría de qué se trata. */
export function deCongruencias(f: string, xs: readonly bigint[], valor: Valor): Hecho | null {
  const p = (n: bigint): string => n < 0n ? `\\left(${n}\\right)` : String(n), t = (n: bigint): string => n < 0n ? `(${n})` : String(n);
  if (f === "egcd") { const [a, b] = xs, [g, s, u] = bezout(a, b); return { tex: `${g}=${p(a)}\\cdot ${p(s)}+${p(b)}\\cdot ${p(u)}`, texto: `${g} = ${t(a)}*${t(s)}+${t(b)}*${t(u)}`, valor }; }
  if (f === "crt") { const [x, m] = congruencias(xs); return { tex: `x\\equiv ${x}\\pmod{${m}}`, texto: `${x} (mod ${m})`, valor, deduce: true }; }
  return null;
}
