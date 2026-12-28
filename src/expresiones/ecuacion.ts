// Ecuaciones de una incógnita y fórmulas de las que se despeja una letra.

import { raicesReales } from "../math/polinomio";
import { noResoluble } from "./resoluble";
import { type E, PI, igualE, NoLegible, clave, contiene, div, conHijos, esNum, fun, hijos, leer, letrasDe, menos, neg, num, poner, porIncognita, prod, raiz, sim, sum } from "./arbol";
import { type Cero, anula, ceroEn, ceros, fundir, mismo, recta, simple } from "./ceros";
import { type Corte, type Tramo as TramoReal, conjuntoLatex } from "../solver/conjuntoReal";
import { constanteVale, corte, describir, despejada, familiaTex, letraEntera, suelta, valorTex } from "./condiciones";
import { type Condicion, condicionesDe, hechosDe } from "./condicionesEscritas";
import { Cuerpo, SIN_HECHOS } from "./cuerpo";
import { latex, simboloLatex } from "./escribir";
import { evaluar } from "./evaluar";
import { signoDe } from "./fino";
import { costo, intentar } from "./formas";
import { raicesNumericas } from "./numericos";
import { type Igualdad, type Muestra, type PasoEcuacion, pasosEcuacion, sinDenominadores } from "./pasosEcuacion";
import { alAzar } from "./simplificar";
import { esEntero } from "../math/racional";
import { type Franja, type PorTramos, cortesDe, hayRoturas, porTramos } from "./tramos";
import { noTras } from "../algebra/patronAislado";

export interface Solucion {
  /** `null`: solo se conoce el valor aproximado `n`. */
  readonly v: E | null;
  readonly n: number;
  readonly periodo: E | null;
  /** El valor escrito, con `≈` delante si no es exacto y con sus vueltas si es una familia. */
  readonly tex: string;
  /** Lo que se exige a las demás letras, o a `k`. */
  readonly condiciones: readonly string[];
}
/** `x ≥ 0`, o `x = √(kπ)` con `k ≥ 0`. */
export interface Conjunto { readonly tex: string; readonly condiciones: readonly string[] }
export interface Descartada {
  readonly tex: string;
  /** `noExiste`: la ecuación no tiene sentido ahí. `noCumple`: los dos lados valen distinto. `fuera`: no está en lo pedido. */
  readonly motivo: "noExiste" | "noCumple" | "fuera";
  readonly izquierda: string | null;
  readonly derecha: string | null;
}
export type NotaEcuacion = "sinRadicales" | "formulaLarga" | "sinFormaExacta" | "puedeFaltar" | "ventana" | "masComplejas";
export interface Resuelta {
  readonly ecuacion: Igualdad;
  readonly letra: string;
  /** `conjunto`: hay intervalos enteros, o familias que no avanzan a pasos iguales, y van escritos en `conjuntos`. */
  readonly estado: "soluciones" | "ninguna" | "todas" | "noSe" | "vacia" | "conjunto";
  readonly soluciones: readonly Solucion[];
  readonly conjuntos: readonly Conjunto[];
  readonly descartadas: readonly Descartada[];
  readonly complejas: readonly string[];
  /** Dónde existe la ecuación. */
  readonly condiciones: readonly string[];
  readonly pasos: readonly PasoEcuacion[];
  readonly notas: readonly NotaEcuacion[];
  readonly ventana: readonly [number, number] | null;
}

const VUELTAS = 60, PARTES = 12, SUELTOS = 40, RELACIONES = 8, EXCLUIDOS = 6, MUESTRAS: readonly number[] = [0, 1, -2];
const cumplen = (cs: readonly Condicion[], letra: string, v: E | null, n: number): boolean => cs.every((c) => {
  if (!contiene(c.e, letra)) return constanteVale(c);
  const y = evaluar(c.e, { [letra]: n }), claro = Math.abs(y) > 1e-6 && Math.abs(y) < 1e6;
  if (v && !(claro && c.tipo !== "entero")) return constanteVale({ tipo: c.tipo, e: poner(c.e, letra, v) });
  return c.tipo === "noNulo" ? Math.abs(y) > 1e-9 : c.tipo === "entero" ? false : c.tipo === "positivo" ? y > 0 : y >= 0;
});

/** `0 ≤ x < 2π`, `x > 0`. */
export function leerRestriccion(tex: string): Condicion[] {
  const trozos = tex.replace(/\\leq?(?![a-z])/g, "≤").replace(/\\geq?(?![a-z])/g, "≥").replace(/\\lt(?![a-z])/g, "<").replace(/\\gt(?![a-z])/g, ">").replace(/\\neq?(?![a-z])|!=/g, "≠").replace(/<=/g, "≤").replace(/>=/g, "≥").split(/([≤≥<>≠])/);
  if (trozos.length < 3 || trozos.length % 2 === 0) throw new NoLegible();
  return Array.from({ length: (trozos.length - 1) / 2 }, (_, i): Condicion => {
    const [a, s, b] = [leer(trozos[2 * i]).e, trozos[2 * i + 1], leer(trozos[2 * i + 2]).e];
    return { tipo: s === "≠" ? "noNulo" : s === "≤" || s === "≥" ? "noNegativo" : "positivo", e: s === "≤" || s === "<" ? menos(b, a) : menos(a, b) };
  });
}

interface Tramo { readonly desde: number; readonly hasta: number; readonly dentro: boolean }
interface Trozo { readonly z: Cero; readonly condiciones: string[]; /** Vueltas que sí valen, para comprobar los pasos. */ readonly ks: readonly number[] }

/** Donde las condiciones pueden dejar de cumplirse. `seguro: false`: alguno puede faltar. */
function criticosDe(cs: readonly Condicion[], letra: string): { ns: readonly number[]; seguro: boolean } {
  let seguro = true;
  const ns = cs.filter((c) => contiene(c.e, letra)).flatMap((c) => {
    const r = ceros(c.e, letra), exactos = [...r.ceros, ...r.falsos].filter((z) => !z.periodo).map((z) => z.n);
    if (r.tramo) { const t = cortesDe(c.e, letra); seguro &&= t.completo; return t.ceros.map((z) => z.n); }
    if (r.todos || r.completo) return exactos;
    const h = raicesNumericas(c.e, letra, [-Infinity, Infinity]);
    if (!h.completo || h.ventana) seguro = false;
    return [...exactos, ...h.raices.map((z) => z.n)];
  });
  return { ns: ns.filter(Number.isFinite), seguro };
}

/** `e^x − e^{2x} ≠ 0` pasa a `x ≠ 0`: con números fallaría lejos del cero, donde todo se redondea a 0. */
const porSusCeros = (cs: readonly Condicion[], letra: string): Condicion[] => cs.flatMap((c): Condicion[] => {
  if (c.tipo !== "noNulo" || !contiene(c.e, letra)) return [c];
  const r = ceros(c.e, letra);
  if (!r.completo || r.todos || r.tramo || r.curvas.length) return [c];
  const vs = r.ceros.flatMap((z) => (z.v && !z.periodo ? [z.v] : []));
  return vs.length === r.ceros.length ? vs.map((v) => ({ tipo: "noNulo", e: menos(sim(letra), v) })) : [c];
});

/** Los tramos de enteros en los que `vale` no cambia: solo puede cambiar al lado de un crítico. */
function tramosDe(criticos: readonly number[], vale: (j: number) => boolean): Tramo[] {
  const bordes = [...new Set(criticos.flatMap((c) => [Math.floor(c), Math.ceil(c)]))].sort((a, b) => a - b), salen: Tramo[] = [];
  const poner = (desde: number, hasta: number, j: number): void => {
    if (desde > hasta) return;
    const dentro = vale(j), ultimo = salen[salen.length - 1];
    if (ultimo?.dentro === dentro) salen[salen.length - 1] = { ...ultimo, hasta }; else salen.push({ desde, hasta, dentro });
  };
  if (!bordes.length) return [{ desde: -Infinity, hasta: Infinity, dentro: vale(0) }];
  poner(-Infinity, bordes[0] - 1, bordes[0] - 7);
  bordes.forEach((b, i) => { poner(b, b, b); const sig = bordes[i + 1]; if (sig !== undefined) poner(b + 1, sig - 1, Math.floor((b + sig) / 2)); });
  poner(bordes[bordes.length - 1] + 1, Infinity, bordes[bordes.length - 1] + 7);
  return salen;
}

const cuantos = (ts: readonly Tramo[]): number => ts.reduce((n, t) => n + t.hasta - t.desde + 1, 0);
const enteros = (ts: readonly Tramo[]): number[] => ts.flatMap((t) => Array.from({ length: t.hasta - t.desde + 1 }, (_, i) => t.desde + i));

/** Lo que se exige a `k`, contado desde `base`. */
function exigir(tramos: readonly Tramo[], k: string, base: number): string[] {
  const dentro = tramos.filter((t) => t.dentro), fuera = tramos.filter((t) => !t.dentro && t.desde > dentro[0].desde && t.hasta < dentro[dentro.length - 1].hasta);
  const a = dentro[0].desde - base, b = dentro[dentro.length - 1].hasta - base;
  const lados = a === b ? [`${k}=${a}`] : a > -Infinity && b < Infinity ? [`${a}\\le ${k}\\le ${b}`] : a > -Infinity ? [`${k}\\ge ${a}`] : b < Infinity ? [`${k}\\le ${b}`] : [];
  if (!fuera.length) return lados;
  if (cuantos(fuera) <= EXCLUIDOS) { const no = enteros(fuera).map((j) => j - base); return [...lados, no.length === 1 ? `${k}\\ne ${no[0]}` : `${k}\\notin\\{${no.join(",\\,")}\\}`]; }
  return [dentro.map((t) => { const [x, y] = [t.desde - base, t.hasta - base]; return x === y ? `${k}=${x}` : x === -Infinity ? `${k}\\le ${y}` : y === Infinity ? `${k}\\ge ${x}` : `${x}\\le ${k}\\le ${y}`; }).join("\\;\\lor\\;")];
}

/** Una familia recortada al dominio: entera, con condiciones para `k`, partida en otras más anchas o en valores sueltos. */
function recortar(z: Cero & { periodo: E }, vale: (v: E | null, n: number) => boolean, criticos: ReturnType<typeof criticosDe> | null, k: string): { dentro: Trozo[]; fuera: boolean; seguro: boolean } {
  if (!criticos) return { dentro: [{ z, condiciones: [], ks: MUESTRAS }], fuera: false, seguro: true };
  const p = evaluar(z.periodo), memo = new Map<number, boolean>();
  const en = (i: number): Cero => (z.v ? ceroEn(sum(z.v, prod(num(i), z.periodo))) : { v: null, n: z.n + i * p, periodo: null });
  const si = (i: number): boolean => { let y = memo.get(i); if (y === undefined) memo.set(i, y = vale(z.v && sum(z.v, prod(num(i), z.periodo)), z.n + i * p)); return y; };
  const cs = criticos.ns.map((n) => (n - z.n) / p), lejos = Math.ceil(Math.max(VUELTAS, ...cs.map((c) => Math.abs(c) + 2)));
  const probadas = [...Array.from({ length: 2 * VUELTAS + 1 }, (_, j) => j - VUELTAS), ...Array.from({ length: 2 * PARTES }, (_, j) => (j % 2 ? 1 : -1) * (lejos + 1 + (j >> 1)))];
  for (let m = 1; m <= PARTES; m++) {
    const clases = Array.from({ length: m }, (_, r) => ({ r, tramos: tramosDe(cs.map((c) => (c - r) / m), (j) => si(r + m * j)) }));
    const dice = (i: number): boolean => { const { r, tramos } = clases[((i % m) + m) % m], j = (i - r) / m; return tramos.some((t) => t.dentro && t.desde <= j && j <= t.hasta); };
    if (!probadas.every((i) => dice(i) === si(i))) continue;
    const ancho = m === 1 ? z.periodo : simple(prod(num(m), z.periodo)), enteras: Trozo[] = [], partes: Trozo[] = [];
    for (const { r, tramos } of clases) {
      const dentro = tramos.filter((t) => t.dentro);
      if (!dentro.length) continue;
      const a = dentro[0].desde, b = dentro[dentro.length - 1].hasta;
      if (tramos.length === 1) { enteras.push({ z: m === 1 ? z : { ...en(r), periodo: ancho }, condiciones: [], ks: MUESTRAS }); continue; }
      if (a > -Infinity && b < Infinity && cuantos(dentro) <= SUELTOS) { partes.push(...enteros(dentro).map((j) => ({ z: en(r + m * j), condiciones: [], ks: [0] }))); continue; }
      const base = z.v && r === 0 && esNum(z.v, 0) ? 0 : a > -Infinity && b === Infinity ? a : b < Infinity && a === -Infinity ? b : 0;
      partes.push({ z: { ...(base === 0 && r === 0 ? z : en(r + m * base)), periodo: ancho }, condiciones: exigir(tramos, k, base), ks: dentro.flatMap((t) => [t.desde, t.hasta].filter(Number.isFinite).map((j) => j - base)).slice(0, 3) });
    }
    return { dentro: [...(enteras.length > 1 ? fundir(enteras.map((t) => t.z)).map((y): Trozo => ({ z: y, condiciones: [], ks: MUESTRAS })) : enteras), ...partes], fuera: clases.some((c) => c.tramos.some((t) => !t.dentro)), seguro: criticos.seguro };
  }
  return { dentro: probadas.filter((i) => Math.abs(i) <= VUELTAS && si(i)).map((i) => ({ z: en(i), condiciones: [], ks: [0] })), fuera: true, seguro: false };
}

const lado = (e: E, letra: string, v: E): string | null => {
  const y = poner(e, letra, v);
  return condicionesDe(y).every((c) => letrasDe(c.e).length > 0 || constanteVale(c)) ? latex(simple(y)) : null;
};

/** `(−b ± i√−D)/2a` de los factores de segundo grado sin raíces reales. */
function complejasDe(F: E, letra: string): string[] {
  return intentar(() => {
    const { C, fs: [f] } = Cuerpo.de([F], SIN_HECHOS, { abrir: false }), { A } = C;
    return A.factorizar(f.n).factores.flatMap(({ p }) => {
      const con = C.nucleos.flatMap((o, i) => (A.grado(p, i) > 0 && contiene(o.e, letra) ? [i] : []));
      if (con.length !== 1 || C.nucleos[con[0]].origen.tipo !== "letra" || A.grado(p, con[0]) !== 2) return [];
      const [c, b, a] = A.coeficientes(p, con[0]).map((q) => C.arbolPoli(q)), D = simple(menos(prod(b, b), prod(num(4), a, c)));
      if (letrasDe(D).length || !(evaluar(D) < 0)) return [];
      const reducida = fraccionCompleja(simple(neg(b)), simple(raiz(neg(D))), simple(prod(num(2), a)));
      if (reducida) return [reducida];
      const re = simple(div(neg(b), prod(num(2), a))), im = simple(div(raiz(neg(D)), prod(num(2), a))), i = (e: E): string => latex(prod(e, sim("i"))).replace("1i", "i");
      if (evaluar(re) === 0) return [`\\pm ${i(im)}`];
      const cuadrado = simple(prod(im, im)), entera = cuadrado.t === "num" && im.t === "num" && im.v.d === 1n && re.t === "num" && re.v.d === 1n;
      if (entera) return [`${latex(re)}\\pm ${i(im)}`];
      const den = simple(prod(num(2), a)), arriba = simple(neg(b)), raizD = simple(raiz(neg(D)));
      const redondo = simple(div(raizD, den));
      return redondo.t === "prod" && re.t === "num" && re.v.d === 1n && !latex(redondo).includes("\\frac") ? [`${latex(re)}\\pm ${latex(redondo)}\\,i`] : [`\\frac{${latex(arriba)}\\pm ${raizD.t === "num" ? i(raizD) : `${latex(raizD)}\\,i`}}{${latex(den)}}`];
    });
  }) ?? [];
}

const enteroDe = (e: E): bigint | null => (e.t === "num" && e.v.d === 1n ? e.v.n : null);
const mcd = (a: bigint, b: bigint): bigint => (b ? mcd(b, a % b) : a < 0n ? -a : a);
/** `(-2 ± 2√5 i)/4` con todo dividido entre lo que tienen en común. */
function fraccionCompleja(re: E, raizD: E, den: E): string | null {
  const [f, resto] = raizD.t === "prod" && raizD.xs[0].t === "num" ? [enteroDe(raizD.xs[0]), prod(...raizD.xs.slice(1))] : raizD.t === "num" ? [enteroDe(raizD), null] : [1n, raizD], [r, d] = [enteroDe(re), enteroDe(den)];
  if (f === null || r === null || d === null || !r || !d) return null;
  const g = mcd(mcd(r, f), d) * (d < 0n ? -1n : 1n), n = (f < 0n ? -f : f) / (g < 0n ? -g : g), radical = resto && latex(resto);
  const im = radical ? `${n === 1n ? "" : n}${radical}\\,i` : `${n === 1n ? "" : n}i`, arriba = `${r / g}\\pm ${im}`;
  return d / g === 1n ? arriba : `\\frac{${arriba}}{${d / g}}`;
}
/** Un factor de grado mayor que dos tiene más raíces que las reales que se ven. */
function faltanComplejas(F: E, letra: string): boolean {
  if (conExponente(F, letra)) return false;
  return intentar(() => {
    const { C, fs: [f] } = Cuerpo.de([F], SIN_HECHOS, { abrir: false }), { A } = C;
    return A.factorizar(f.n).factores.some(({ p }) => {
      const con = C.nucleos.flatMap((o, i) => (A.grado(p, i) > 0 && contiene(o.e, letra) ? [i] : []));
      if (con.length !== 1 || C.nucleos[con[0]].origen.tipo !== "letra" || A.grado(p, con[0]) < 3) return false;
      const cs = A.coeficientes(p, con[0]).map((q) => C.arbolPoli(q)), racionales = cs.flatMap((c) => (c.t === "num" ? [c.v] : []));
      return racionales.length === cs.length && raicesReales(racionales).length < A.grado(p, con[0]);
    });
  }) ?? false;
}

/** `x^{2x}`: solo existe con `x > 0`, así que sus soluciones complejas no se buscan. */
const conExponente = (e: E, letra: string): boolean => (e.t === "pot" && contiene(e.b, letra) && contiene(e.e, letra)) || hijos(e).some((y) => conExponente(y, letra));

/** Por qué una raíz de un polinomio va con `≈`. */
function notaDe(F: E, letra: string): NotaEcuacion {
  return intentar((): NotaEcuacion | null => {
    const { C, fs: [f] } = Cuerpo.de([F], SIN_HECHOS, { abrir: false }), { A } = C;
    const notas = A.factorizar(f.n).factores.flatMap(({ p }): NotaEcuacion[] => {
      const con = C.nucleos.flatMap((o, i) => (A.grado(p, i) > 0 && contiene(o.e, letra) ? [i] : []));
      if (con.length !== 1 || C.nucleos[con[0]].origen.tipo !== "letra") return con.length ? ["sinFormaExacta"] : [];
      const cs = A.coeficientes(p, con[0]).map((q) => A.valorConstante(q)), n = cs.length - 1;
      if (n < 3 || ceros(C.arbolPoli(p), letra).ceros.every((z) => z.v)) return [];
      if (n < 5) return ["formulaLarga"];
      return cs.every((c) => c?.d === 1n) && noResoluble(cs.map((c) => c!.n)) ? ["sinRadicales"] : ["sinFormaExacta"];
    });
    return (["sinFormaExacta", "sinRadicales", "formulaLarga"] as const).find((n) => notas.includes(n)) ?? "sinFormaExacta";
  }) ?? "sinFormaExacta";
}

/** `0^u` vale 0 donde existe; que `u > 0` ya lo piden las condiciones. */
const sinBaseCero = (e: E): E => e.t === "pot" && esNum(e.b, 0) ? num(0) : conHijos(e, sinBaseCero);

export interface Pedido { /** Con letras, mirar los valores que cambian la respuesta: `x + a = x` se cumple con `a = 0`. */ readonly especiales?: boolean; readonly letra?: string; readonly restricciones?: readonly string[]; /** Los pasos cuestan más que las soluciones: quien no los enseña los deja fuera. */ readonly conPasos?: boolean }
/** Lanza `NoLegible` si no es una igualdad que se entienda. */
export function resolver(tex: string, { letra: pedida, restricciones = [], conPasos = true, especiales = true }: Pedido = {}): Resuelta {
  const lados = tex.split("=");
  if (lados.length !== 2 || lados.some((l) => !l.trim())) throw new NoLegible();
  const [l, m] = lados.map(leer), a = l.e, b = m.e, F = sinBaseCero(menos(a, b)), letras = [...new Set([...letrasDe(a), ...letrasDe(b)])], letra = pedida ?? porIncognita(letras)[0] ?? "x";
  const propias = [...condicionesDe(a, l.noNegativos), ...condicionesDe(b, m.noNegativos)], puestas = restricciones.flatMap(leerRestriccion), cs = [...propias, ...puestas], d = describir(propias), k = letraEntera(letras);
  const base: Resuelta = { ecuacion: { a, b }, letra, estado: "ninguna", soluciones: [], conjuntos: [], descartadas: [], complejas: [], condiciones: d.tex, pasos: [], notas: [], ventana: null };
  if (d.vacia) return { ...base, estado: "vacia" };
  const ajenas = [...letras, ...puestas.flatMap((c) => letrasDe(c.e))].some((y) => y !== letra), iguales = ajenas ? deOndasIguales(base, F, cs, k, propias.length) : null;
  if (iguales) return iguales;
  const r = ceros(F, letra, hechosDe(cs));
  if (r.todos && !(d.puntos && !ajenas)) {
    const donde = ajenas || !cs.length ? null : describir(cs);
    if (donde?.vacia) return base;
    return { ...base, estado: "todas", conjuntos: donde?.tramos && donde.tex.length ? [{ tex: `${simboloLatex(letra)}\\in ${conjuntoLatex(donde.tramos)}`, condiciones: [] }] : [] };
  }
  if (ajenas) {
    const noNegativa = deNoNegativos(base, F, cs), signos = noNegativa ? null : porSignos(F, letra, cs);
    if (signos) return conSignos(base, F, signos, propias, puestas, restricciones);
    const nulas = noNegativa ? [] : deBasesNulas(F, letra, propias, puestas), suya = noNegativa ?? conBasesNulas(conLetras({ ...base, propias: propias.length }, r, cs, k), nulas), hay = suya.estado === "soluciones";
    const giros = hay ? pendientesDeOndas(F, letra) : [];
    const enCorte = suya.estado === "ninguna" ? enLosCortes(suya, F, cs) : null;
    return enCorte ?? (especiales && (suya.estado === "ninguna" || (hay && (hayRoturas(F, letra) || giros.length))) ? enEspeciales(suya, F, propias, puestas, restricciones, giros) : suya);
  }

  const vale = (v: E | null, n: number): boolean => cumplen(cs, letra, v, n), notas: NotaEcuacion[] = [];
  if (!r.completo) { const suya = deNoNegativos(base, F, cs); if (suya) return suya; }
  const enCero = r.completo ? null : soloEnCero(F, letra);
  if (enCero !== null) return enCero && vale(num(0), 0) ? { ...base, estado: "soluciones", soluciones: [{ v: num(0), n: 0, periodo: null, tex: "0", condiciones: [] }] } : base;
  if (r.tramo || (!r.completo && !r.salvoCurvas && hayRoturas(F, letra))) {
    const t = porTramos(F, letra, puestas, vistaDe(puestas, letra));
    if (t?.franjas.length || (r.tramo && t?.completo)) return conTramos(base, t, k, { propias, puestas });
    if (r.tramo) return { ...base, estado: "noSe" };
  }
  if (!r.completo && r.salvoCurvas) { const c = conCurvas(base, r, cs, k, letras); if (c) return c; }
  const bordes = enElBorde(F, propias, letra, vale, d.puntos);
  const enCortes = r.completo ? [] : cortesEn(F, letra).filter((v) => signoDe(poner(F, letra, v)) === 0).map((v) => ceroEn(v));
  let ventana: readonly [number, number] | null = null, todos: readonly Cero[] = fundir([...r.ceros, ...bordes, ...enCortes, ...alQuitarDenominadores({ a, b }, letra)]), completo = r.completo;
  if (!completo) {
    const h = raicesNumericas(F, letra, vistaDe(puestas, letra));
    todos = fundir([...r.ceros, ...bordes, ...enCortes, ...h.raices]); completo = h.completo; ventana = h.ventana;
    if (ventana) notas.push("ventana"); else if (!completo) notas.push("puedeFaltar");
  }
  const criticos = todos.some((z) => z.periodo) && cs.some((c) => contiene(c.e, letra)) ? criticosDe(cs, letra) : null;
  const claras = criticos ? porSusCeros(cs, letra) : cs, valeEnFamilia = (v: E | null, n: number): boolean => cumplen(claras, letra, v, n);
  const sols: Trozo[] = [], malas: Cero[] = [...r.falsos];
  for (const z of todos) {
    if (z.periodo) { const { dentro, fuera, seguro } = recortar(z as Cero & { periodo: E }, valeEnFamilia, criticos, k); sols.push(...dentro); if (!seguro && !notas.includes("puedeFaltar")) notas.push("puedeFaltar"); if (fuera && !dentro.length) malas.push(z); }
    else if (vale(z.v, z.n)) sols.push({ z, condiciones: [], ks: [0] }); else malas.push(z);
  }
  sols.sort((p, q) => Number(Boolean(p.z.periodo)) - Number(Boolean(q.z.periodo)) || p.z.n - q.z.n);
  if (sols.some(({ z }) => !z.v)) notas.unshift(notaDe(F, letra));
  const soluciones = sols.map(({ z, condiciones }): Solucion => ({ v: z.v, n: z.n, periodo: z.periodo, tex: escrita(z, k), condiciones }));
  const descartadas = malas.filter((z, i) => !sols.some((s) => !z.periodo && mismo(s.z, z)) && malas.findIndex((y) => mismo(y, z)) === i).map((z): Descartada => {
    const existe = cumplen(propias, letra, z.v, z.n), [izquierda, derecha] = z.v && !z.periodo ? [lado(a, letra, z.v), lado(b, letra, z.v)] : [null, null], f = z.v && !z.periodo ? signoDe(poner(F, letra, z.v)) : !puestas.length;
    return { tex: escrita(z, k), motivo: !existe ? "noExiste" : f ? "noCumple" : "fuera", izquierda, derecha };
  });
  const muestras = sols.flatMap(({ z, ks }): Muestra[] => ks.map((i) => ({ [letra]: z.n + i * (z.periodo ? evaluar(z.periodo) : 0) }))).slice(0, 24);
  const estado = soluciones.length ? "soluciones" : completo && !ventana ? "ninguna" : "noSe";
  if (faltanComplejas(F, letra)) notas.push("masComplejas");
  return conBasesNulas({ ...base, estado, soluciones, descartadas, complejas: complejasDe(F, letra), notas, ventana, pasos: conPasos ? pasosEcuacion({ a, b }, letra, muestras) : [] }, deBasesNulas(F, letra, propias, puestas));
}
const MEDIO_PI = div(PI, num(2));
const soloUnaPotencia = (u: E, letra: string): boolean => { const fs = u.t === "prod" ? u.xs : [u]; return fs.every((f) => f.t === "num" || (f.t === "sim" && f.s === letra) || (f.t === "pot" && f.b.t === "sim" && f.b.s === letra && f.e.t === "num")); };
interface Seno { readonly f: "sin" | "cos"; readonly u: E }
/** `|sin u|`, `cos⁴u`: la onda que hay dentro, si `e` solo es cero cuando lo es ella. */
const senoDe = (e: E): Seno | null => e.t === "fun" ? (e.f === "sin" || e.f === "cos" ? { f: e.f, u: e.xs[0] } : e.f === "abs" ? senoDe(e.xs[0]) : null) : e.t === "pot" && e.e.t === "num" && e.e.v.d === 1n && e.e.v.n > 0n ? senoDe(e.b) : null;
/** El grado de un polinomio de coeficientes racionales, o `null`. */
function gradoRacional(e: E, letra: string): number | null {
  if (e.t === "num") return 0;
  if (e.t === "sim") return e.s === letra ? 1 : null;
  if (e.t === "pot") { const g = e.e.t === "num" && e.e.v.d === 1n && e.e.v.n > 0n && e.e.v.n < 64n ? gradoRacional(e.b, letra) : null; return g === null ? null : g * Number((e.e as E & { t: "num" }).v.n); }
  if (e.t === "fun") return null;
  const gs = e.xs.map((x) => gradoRacional(x, letra));
  return gs.includes(null) ? null : e.t === "sum" ? Math.max(...gs as number[]) : (gs as number[]).reduce((p, q) => p + q, 0);
}
/**
 * `cos x·cos x³ = 1` obliga a que las dos ondas estén en ±1 a la vez, y `|sin x| + |sin x²| = 0` a que las dos sean cero.
 * Con `x = qπ` y `q` racional, `x²` nunca es otro múltiplo racional de π salvo en `x = 0`, porque π es trascendente.
 * `null` si la ecuación no es de esas; si lo es, dice si `x = 0` la cumple.
 */
function soloEnCero(F: E, letra: string): boolean | null {
  const ts = (F.t === "sum" ? F.xs : [F]).map((t) => (t.t === "prod" ? t.xs : [t])), con = ts.filter((xs) => xs.some((x) => contiene(x, letra))), sueltos = ts.filter((xs) => !con.includes(xs));
  const partes = con.map((xs) => ({ k: prod(...xs.filter((x) => !contiene(x, letra))), ondas: xs.filter((x) => contiene(x, letra)).map(senoDe) }));
  if (partes.some(({ k, ondas }) => letrasDe(k).length || ondas.includes(null))) return null;
  const total = partes.reduce((n, { k }) => sum(n, evaluar(k) < 0 ? neg(k) : k), num(0)), fijo = sum(...sueltos.map((xs) => prod(...xs)));
  const sumaNula = !sueltos.length && partes.length > 1 && partes.every(({ ondas }) => ondas.length === 1) && con.every((xs) => nuncaNegativo(prod(...xs)));
  const falta = sueltos.length > 0 && !letrasDe(fijo).length ? signoDe(menos(total, evaluar(fijo) < 0 ? neg(fijo) : fijo)) : null;
  if (falta !== null && falta < 0) return false;
  const alMaximo = falta === 0;
  if (!sumaNula && !alMaximo) return null;
  const angulos = partes.flatMap(({ ondas }) => ondas.map((o) => o!.u)), entrePi = (u: E): E => simple(div(u, PI)), grado = (u: E): number => gradoRacional(u, letra) ?? 0;
  const racional = (x: E): boolean => simple(x).t === "num", lineal = (u: E, porPi: boolean): boolean => { const r = recta(porPi ? entrePi(u) : u, letra); return !!r && racional(r.a) && racional(porPi ? r.b : div(r.b, PI)); };
  // `x` múltiplo racional de π, y otro ángulo que entonces no puede serlo; o `x` racional, y `xⁿ` múltiplo de π.
  const enPi = angulos.some((u) => lineal(u, false)) && angulos.some((u) => grado(u) > 1 || grado(entrePi(u)) > 0);
  const enRacional = angulos.some((u) => lineal(u, true)) && angulos.some((u) => grado(u) > 0 && soloUnaPotencia(u, letra));
  if (!enPi && !enRacional) return null;
  return signoDe(poner(F, letra, num(0))) === 0;
}

interface Onda { readonly f: string; readonly u: E; readonly k: E }
/** Las dos ondas de `sin u ± sin v`. `|sin u|` y `sin²u` se comparan por `cos 2u`. */
function dosOndas(F: E, letra: string): readonly [Onda, Onda] | null {
  const ts = F.t === "sum" ? F.xs : [];
  if (ts.length !== 2) return null;
  const partes = ts.map((t): Onda & { doble: boolean; debajo: boolean } | null => {
    const fs = t.t === "prod" ? t.xs : [t], f = fs.find((x) => contiene(x, letra)), k = simple(prod(...fs.filter((x) => x !== f)));
    if (!f || contiene(k, letra)) return null;
    const debajo = f.t === "pot" && esNum(f.e, -1) ? f.b : f.t === "fun" && (f.f === "csc" || f.f === "sec") ? fun(f.f === "csc" ? "sin" : "cos", f.xs[0]) : null, dentro = f.t === "fun" && f.f === "abs" ? f.xs[0] : f.t === "pot" && esNum(f.e, 2) ? f.b : null, w = dentro ?? debajo ?? f;
    if (w.t !== "fun" || !["sin", "cos", "tan"].includes(w.f) || ((dentro || debajo) && w.f === "tan")) return null;
    return dentro ? { f: "cos", u: simple(prod(num(2), w.xs[0])), k: w.f === "sin" ? neg(k) : k, doble: true, debajo: false } : { f: w.f, u: w.xs[0], k, doble: false, debajo: debajo !== null };
  }), [p, q] = partes;
  if (!p || !q || p.doble !== q.doble || p.debajo !== q.debajo || (p.f === "tan") !== (q.f === "tan")) return null;
  // Al pasar a `cos 2u` quedan dos constantes sueltas, que solo se van con coeficientes opuestos.
  if (p.doble) { const suma = simple(sum(...ts.map((t) => prod(...(t.t === "prod" ? t.xs : [t]).filter((x) => !contiene(x, letra)))))); if (!esNum(suma, 0)) return null; }
  // `a/sin u = b/sin v` es `a·sin v = b·sin u`; que no valgan 0 ya va en las condiciones.
  return p.debajo ? [{ ...p, k: q.k }, { ...q, k: p.k }] : [p, q];
}
/** `3sin(x + a) = 2sin(x + b)`: se abren y queda la tangente. */
function deDistintaAmplitud(base: Resuelta, p: Onda, q: Onda, cs: readonly Condicion[], k: string, propias: number): Resuelta | null {
  const { letra } = base, enSeno = ({ f, u }: Onda): E => (f === "cos" ? sum(u, MEDIO_PI) : u), r = recta(enSeno(p), letra), suya = recta(enSeno(q), letra), alReves = !!r && !!suya && esNum(simple(sum(r.a, suya.a)), 0), t = suya && alReves ? { a: neg(suya.a), b: neg(suya.b) } : suya, kq = alReves ? neg(q.k) : q.k;
  if (p.f === "tan" || !r || !t || igualE(simple(r.b), simple(t.b)) || letrasDe(r.a).length || !igualE(simple(r.a), simple(t.a)) || !letrasDe(sum(r.b, t.b)).length) return null;
  const mezcla = (f: "sin" | "cos"): E => simple(sum(prod(p.k, fun(f, r.b)), prod(kq, fun(f, t.b)))), abajo = mezcla("cos"), v = simple(div(fun("atan", div(simple(neg(mezcla("sin"))), abajo)), r.a)), periodo = simple(div(PI, r.a));
  return conLetras({ ...base, propias }, { ceros: [{ v, n: evaluar(v), periodo: evaluar(periodo) < 0 ? simple(neg(periodo)) : periodo, si: [{ tipo: "noNulo", e: abajo }] }], falsos: [], completo: true, todos: false, tramo: false, cuando: [], curvas: [], salvoCurvas: true }, cs, k);
}
/** Con qué valores de las letras giran igual las dos: `a − 1` y `a + 1` en `cos(ax) = cos x`. */
function pendientesDeOndas(F: E, letra: string): E[] {
  const w = dosOndas(F, letra), [p, q] = w ? [recta(w[0].u, letra), recta(w[1].u, letra)] : [null, null];
  return p && q ? [menos(p.a, q.a), sum(p.a, q.a)].map(simple).filter((e) => letrasDe(e).length) : [];
}
/** `sin(x − a) = sin(x − b)`: los ángulos son iguales o suplementarios, salvo vueltas. */
function deOndasIguales(base: Resuelta, F: E, cs: readonly Condicion[], k: string, propias: number): Resuelta | null {
  const { letra } = base, [p, q] = dosOndas(F, letra) ?? [];
  if (!p || !q) return null;
  if (p.k.t !== "num" && (letrasDe(p.k).length || letrasDe(q.k).length)) {
    const sin = p.k.t === "sim" ? p.k : q.k.t === "sim" ? q.k : null, razon = simple(div(q.k, p.k));
    if (!sin || !(esNum(razon, 1) || esNum(razon, -1))) return null;
    const una = (o: Onda): E => ({ t: "fun", f: o.f, xs: [o.u] }), suya = deOndasIguales(base, sum(una(p), prod(razon, una(q))), cs, k, propias);
    if (!suya || suya.estado === "todas" || cs.some((c) => contiene(c.e, letra) || contiene(c.e, sin.s))) return suya?.estado === "todas" ? suya : null;
    return { ...suya, estado: "conjunto", conjuntos: [...suya.soluciones.filter(() => suya.estado === "soluciones").map((y): Conjunto => ({ tex: `${simboloLatex(letra)}=${y.tex}`, condiciones: y.condiciones })), ...suya.conjuntos, { tex: `${simboloLatex(letra)}\\in\\mathbb{R}`, condiciones: [`${latex(sin)}=0`] }] };
  }
  const opuestos = esNum(simple(sum(p.k, q.k)), 0), tangente = p.f === "tan";
  if (!opuestos && !igualE(p.k, q.k)) return deDistintaAmplitud(base, p, q, cs, k, propias);
  const enCoseno = ({ f, u }: Onda): E => (f === "sin" ? menos(MEDIO_PI, u) : u), A = enCoseno(p), B = opuestos ? enCoseno(q) : tangente ? neg(q.u) : menos(PI, enCoseno(q)), vueltaEntera = tangente ? PI : prod(num(2), PI);
  const x = simboloLatex(letra), conjuntos: Conjunto[] = [], familias: Cero[] = [], deLetras = cs.filter((c) => !contiene(c.e, letra)), donde = describir(cs.filter((c) => contiene(c.e, letra))), comunes = describir(deLetras).tex, deX = donde.tex.filter((t) => !comunes.includes(t));
  if (donde.vacia || describir(cs).vacia) return null;
  const cabe = (igualdad: string): boolean => {
    const [l, v] = igualdad.split("\\ne "), n = letrasDe(F).find((y) => simboloLatex(y) === l), e = v && n ? intentar(() => leer(v).e) : null;
    return !e || !n || !deLetras.some((c) => { const en = simple(poner(c.e, n, e)); return !letrasDe(en).length && !constanteVale({ tipo: c.tipo, e: en }); });
  };
  const todo = (condiciones: readonly string[]): Conjunto => donde.tramos ? { tex: `${x}\\in ${donde.tex.length ? conjuntoLatex(donde.tramos) : "\\mathbb{R}"}`, condiciones } : { tex: `${x}\\in\\mathbb{R}`, condiciones: [...condiciones, ...deX] };
  const positiva = (e: E): boolean => { const ls = letrasDe(e); return !(evaluar(e, Object.fromEntries(ls.map((l, i) => [l, i ? 0 : 1]))) < 0); };
  // Si `k` ya cuenta las vueltas del dominio, las de los ángulos llevan otra letra.
  const giro = deX.some((t) => noTras(/[a-zA-Z\\]/, new RegExp(`${k}(?![a-zA-Z])`)).test(t)) ? letraEntera([letra, k, ...letrasDe(F)]) : k;
  const enVueltas = (e: E): string => { const n = e.t === "prod" && e.xs[0].t === "num" ? e.xs[0] : null, b = n ? simple(div(e, n)) : e, vuelta = n ? simple(div(vueltaEntera, n)) : vueltaEntera; return `${latex(positiva(b) ? b : simple(neg(b)))}=${latex(prod(sim(giro), evaluar(vuelta) < 0 ? simple(neg(vuelta)) : vuelta))}`; };
  for (const e of tangente ? [menos(A, B)] : [menos(A, B), sum(A, B)]) {
    const uno = simple(e), pendiente = contiene(uno, letra) ? recta(uno, letra)?.a : uno, s = pendiente && !positiva(simple(pendiente)) ? simple(neg(uno)) : uno, r = contiene(s, letra) ? recta(s, letra) : null;
    if (contiene(s, letra) && !r) return null;
    const vueltas = (y: E): boolean => { const n = simple(div(y, vueltaEntera)); return n.t === "num" && esEntero(n.v); };
    if (!r) {
      if (letrasDe(s).length) conjuntos.push(todo([enVueltas(s)])); else if (vueltas(s)) return donde.tex.length ? { ...base, condiciones: comunes, estado: "conjunto", conjuntos: [todo([])] } : { ...base, estado: "todas" };
      continue;
    }
    const a = simple(r.a), distinta = letrasDe(a).length ? describir([{ tipo: "noNulo", e: a }]).tex : [];
    if (distinta.some((t) => !t.includes("\\ne "))) return null;
    const suelto = simple(r.b);
    if (letrasDe(suelto).length || vueltas(suelto)) conjuntos.push(...distinta.filter(cabe).map((t) => todo([t.replace("\\ne", "="), ...(letrasDe(suelto).length ? [enVueltas(suelto)] : [])])));
    const v = letrasDe(r.a).length ? cocienteCorto(neg(r.b), r.a) : simple(div(neg(r.b), r.a)), cociente = letrasDe(r.a).length ? cocienteCorto(vueltaEntera, r.a) : sinComun(simple(div(vueltaEntera, r.a))), periodo = evaluar(cociente) < 0 ? simple(neg(cociente)) : cociente;
    familias.push({ v, n: evaluar(v), periodo, si: letrasDe(a).length ? [{ tipo: "noNulo", e: a }] : [] });
  }
  const suya = conLetras({ ...base, propias }, { ceros: familias, falsos: [], completo: true, todos: false, tramo: false, cuando: [], curvas: [], salvoCurvas: true }, cs, k);
  const distintos = [...new Map(conjuntos.map((c) => [c.tex + c.condiciones.join(), c])).values()];
  return conjuntos.length ? { ...suya, condiciones: comunes, estado: "conjunto", conjuntos: [...suya.soluciones.map((y): Conjunto => ({ tex: `${x}=${y.tex}`, condiciones: [...suya.condiciones.filter((t) => !comunes.includes(t)), ...y.condiciones] })), ...distintos] } : suya;
}
function conSignos(base: Resuelta, F: E, { soluciones, especiales, llenos }: { soluciones: Solucion[]; especiales: E[]; llenos: Conjunto[] }, propias: readonly Condicion[], puestas: readonly Condicion[], restricciones: readonly string[]): Resuelta {
  const con = enEspeciales({ ...base, condiciones: [], estado: "soluciones", soluciones: soluciones.length ? soluciones : [] }, F, propias, puestas, restricciones, especiales, true);
  if (con.estado === "conjunto") return { ...con, conjuntos: [...con.conjuntos, ...llenos] };
  if (llenos.length) return { ...base, estado: "conjunto", conjuntos: [...soluciones.map((s): Conjunto => ({ tex: `${simboloLatex(base.letra)}=${s.tex}`, condiciones: s.condiciones })), ...llenos] };
  const comunes = soluciones[0]?.condiciones.filter((c) => soluciones.every((s) => s.condiciones.includes(c))) ?? [];
  return { ...base, condiciones: comunes, estado: soluciones.length ? "soluciones" : "ninguna", soluciones: soluciones.map((s) => ({ ...s, condiciones: s.condiciones.filter((c) => !comunes.includes(c)) })) };
}

/** Los extremos del dominio que cumplen la ecuación: en `√(x−1) = √(1−x)` el dominio es solo el 1. */
function enElBorde(F: E, propias: readonly Condicion[], letra: string, vale: (v: E | null, n: number) => boolean, puntos: readonly Cero[] | undefined): Cero[] {
  const zs = puntos ?? propias.filter((c) => c.tipo === "noNegativo" && contiene(c.e, letra)).flatMap((c) => cortesDe(c.e, letra).ceros);
  return zs.filter((z) => z.v && !z.periodo && vale(z.v, z.n) && signoDe(poner(F, letra, z.v)) === 0);
}

/** `x \\in [0, +\\infty)`; los puntos sueltos entran en la misma unión: `{-3} \\cup [0, +\\infty)`. */
function conjuntoTex(franjas: readonly Franja[], puntos: readonly Cero[], x: string): string {
  const cortes = new Map<string, Corte>(), de = (z: Cero | null): Corte | null => {
    if (!z) return null;
    const c = corte(z), k = `${c.exacto} ${c.tex}`;
    return cortes.get(k) ?? (cortes.set(k, c), c);
  };
  const tramos = [...puntos.map((z): TramoReal => ({ desde: de(z), hasta: de(z), cierraDesde: true, cierraHasta: true })), ...franjas.map((f): TramoReal => ({ ...f, desde: de(f.desde), hasta: de(f.hasta) }))];
  const inicio = (t: TramoReal): number => t.desde?.valor ?? -Infinity;
  return `${x}\\in ${conjuntoLatex(tramos.sort((p, q) => (inicio(p) === inicio(q) ? 0 : inicio(p) - inicio(q) || 0)))}`;
}
/** `x − a ≥ 0` como `x \\in [a, +\\infty)`. */
function enIntervalo(c: Condicion, letra: string): string | null {
  const r = c.tipo === "noNegativo" || c.tipo === "positivo" ? recta(c.e, letra) : null;
  if (r?.a.t !== "num") return null;
  const v = latex(simple(div(menos(num(0), r.b), r.a))), cierra = c.tipo === "noNegativo";
  return `${simboloLatex(letra)}\\in ${r.a.v.n > 0n ? `\\left${cierra ? "[" : "("}${v},\\ {+\\infty}\\right)` : `\\left(-\\infty,\\ ${v}\\right${cierra ? "]" : ")"}`}`;
}
function tramoTex(f: Franja, x: string, periodo: E | null, k: string): string {
  if (!periodo || !f.desde || !f.hasta) return conjuntoTex([f], [], x);
  const [a, b] = [f.desde, f.hasta].map((z) => familiaTex({ ...z, periodo }, k));
  return `${x}\\in \\left${f.cierraDesde ? "[" : "("}${a},\\ ${b}\\right${f.cierraHasta ? "]" : ")"}`;
}
/** Intervalos enteros con los ceros que quedan fuera de ellos. */
function conTramos(base: Resuelta, t: PorTramos, k: string, { propias, puestas }: { propias: readonly Condicion[]; puestas: readonly Condicion[] }): Resuelta {
  const { letra } = base, { a, b } = base.ecuacion, F = menos(a, b), x = simboloLatex(letra), cs = [...propias, ...puestas], notas: NotaEcuacion[] = t.completo ? [] : ["puedeFaltar"], sueltas: Conjunto[] = [], puntos: Cero[] = [], soluciones: Solucion[] = [];
  const anotar = (cual: Cero, condiciones: readonly string[]): void => { const z = cual.periodo && !condiciones.length ? fundir([cual])[0] : cual; if (!z.periodo && !condiciones.length && !t.periodo) puntos.push(z); else sueltas.push({ tex: z.v ? `${x}=${escrita(z, k)}` : `${x}\\approx ${escrita(z, k).replace("{\\approx}", "")}`, condiciones }); soluciones.push({ v: z.v, n: z.n, periodo: z.periodo, tex: escrita(z, k), condiciones }); };
  for (const { z, si } of t.sueltos) {
    if (!z.periodo || !si.length) { anotar(z, []); continue; }
    const { dentro, seguro } = recortar(z as Cero & { periodo: E }, (v, n) => cumplen([...cs, ...si], letra, v, n), criticosDe([...cs, ...si], letra), k);
    for (const y of dentro) anotar(y.z, y.condiciones);
    if (!seguro) notas.push("puedeFaltar");
  }
  if (soluciones.some((s) => !s.v)) notas.unshift(notaDe(F, letra));
  if (!t.franjas.length) return { ...base, estado: soluciones.length ? "soluciones" : t.completo ? "ninguna" : "noSe", soluciones, notas };
  const entera = t.franjas.length === 1 && !t.franjas[0].desde && !t.franjas[0].hasta;
  if (entera && !puestas.length) return { ...base, estado: "todas" };
  const pasos = t.partes.length > 1 ? t.partes.slice(0, 8).map(({ franja, e }): PasoEcuacion => ({ regla: "valorAbsoluto", ecs: [], tex: `${tramoTex(franja, x, t.periodo, k)}:\\quad ${latex(e)}=0` })) : [];
  return { ...base, estado: "conjunto", conjuntos: [...sueltas, ...(t.periodo ? t.franjas.map((f) => tramoTex(f, x, t.periodo, k)) : [conjuntoTex(t.franjas, puntos, x)]).map((tex) => ({ tex, condiciones: [] }))], notas: [...new Set(notas)], pasos };
}

/** Lo que se exige al entero `k` para que valga `v(k)`; `null` si no se puede saber. */
function vueltasQueValen(v: E, cs: readonly Condicion[], letra: string, k: string, u: E, vueltas: E): Tramo[] | null {
  const suya = clave(simple(u)), enVueltas = (e: E): E => (clave(e) === clave(u) || (contiene(e, letra) && clave(simple(e)) === suya) ? vueltas : conHijos(e, enVueltas));
  const suyas = [...cs.map((c): Condicion => ({ tipo: c.tipo, e: poner(enVueltas(c.e), letra, v) })), ...condicionesDe(v)], { ns, seguro } = criticosDe(suyas, k);
  const enEntero = (c: Condicion): boolean => contiene(c.e, k) && ceros(c.e, k).ceros.some((z) => z.periodo && Array.from({ length: 2 * VUELTAS + 1 }, (_, i) => z.n + (i - VUELTAS) * evaluar(z.periodo!)).some((n) => Math.abs(n - Math.round(n)) < 1e-9));
  return seguro && !suyas.some(enEntero) && !suyas.some((c) => c.tipo === "entero") ? tramosDe(ns, (j) => suyas.every((c) => constanteVale({ tipo: c.tipo, e: poner(c.e, k, num(j)) }))) : null;
}
/** `sin(x²) = 0`: `x² = kπ`, y de ahí `x = ±√(kπ)` con `k ≥ 0`. */
function conCurvas(base: Resuelta, r: ReturnType<typeof ceros>, cs: readonly Condicion[], k: string, letras: readonly string[]): Resuelta | null {
  const familias = r.ceros.filter((z) => z.periodo);
  if (r.ceros.some((z) => !z.v) || letras.includes(k) || (familias.length && cs.some((c) => contiene(c.e, base.letra)))) return null;
  const { letra } = base, x = simboloLatex(letra), conjuntos: Conjunto[] = [], pasos: PasoEcuacion[] = [], valores: E[] = [];
  const enFamilia = (v: E): boolean => familias.some((z) => { const t = (evaluar(v) - z.n) / evaluar(z.periodo!); return Math.abs(t - Math.round(t)) < 1e-9 && signoDe(menos(v, sum(z.v!, prod(num(Math.round(t)), z.periodo!)))) === 0; });
  const us = [...new Map(r.curvas.map((c) => [clave(c.u), c.u])).values()];
  for (const { u, angulo, periodo } of us.flatMap((u) => fundir(r.curvas.filter((c) => clave(c.u) === clave(u)).map((c) => ({ ...ceroEn(c.angulo), periodo: c.periodo }))).map((z) => ({ u, angulo: z.v!, periodo: z.periodo! })))) {
    const vueltas = simple(sum(angulo, prod(sim(k), periodo))), m = ceros(menos(u, vueltas), letra);
    if (!m.completo || m.ceros.some((z) => !z.v || z.periodo)) return null;
    pasos.push({ regla: "funcionInversa", ecs: [], tex: `${latex(u)}=${latex(vueltas)}` });
    for (const z of m.ceros) {
      const v = z.v!, tramos = vueltasQueValen(v, [...cs, ...(z.si ?? [])], letra, k, u, vueltas);
      if (!tramos) return null;
      const dentro = tramos.filter((t) => t.dentro);
      if (!dentro.length) continue;
      const de0 = dentro.find((t) => t.desde <= 0 && t.hasta >= 0), a = Number.isFinite(dentro[0].desde) || !de0 ? dentro[0].desde : 0, repetida = Number.isFinite(a) && (enFamilia(poner(v, k, num(a))) || valores.some((w) => signoDe(menos(poner(v, k, num(a)), poner(w, k, num(a)))) === 0));
      const suyos = repetida ? tramos.flatMap((t): Tramo[] => (t.desde <= a && t.hasta >= a ? [...(t.desde < a ? [{ ...t, hasta: a - 1 }] : []), { desde: a, hasta: a, dentro: false }, ...(t.hasta > a ? [{ ...t, desde: a + 1 }] : [])] : [t])) : tramos;
      valores.push(v);
      const validos = suyos.filter((t) => t.dentro);
      if (validos.length && Number.isFinite(cuantos(validos)) && cuantos(validos) <= EXCLUIDOS) { for (const j of enteros(validos)) conjuntos.push({ tex: `${x}=${latex(simple(poner(v, k, num(j))))}`, condiciones: [] }); continue; }
      if (validos.length) conjuntos.push({ tex: `${x}=${latex(v)}`, condiciones: suyos.every((t) => t.dentro) ? [] : exigir(suyos, k, 0) });
    }
  }
  const sueltos = r.ceros.filter((z) => !z.periodo && !enFamilia(z.v!) && cumplen(cs, letra, z.v, z.n) && !valores.some((w) => Array.from({ length: 2 * VUELTAS + 1 }, (_, i) => i - VUELTAS).some((j) => { const y = evaluar(w, { [k]: j }); return Math.abs(y - z.n) < 1e-9 * Math.max(1, Math.abs(y)); })));
  const todas = [...familias.map((z): Conjunto => ({ tex: `${x}=${familiaTex(z, k)}`, condiciones: [] })), ...sueltos.map((z): Conjunto => ({ tex: `${x}=${latex(z.v!)}`, condiciones: [] })), ...conjuntos];
  return todas.length ? { ...base, estado: "conjunto", conjuntos: todas, pasos: [...pasos, { regla: "funcionInversa", ecs: [], tex: conjuntos.map((c) => c.tex).join("\\;\\lor\\;") }] } : { ...base, estado: "ninguna" };
}

const escrita = (z: Cero, k: string): string => familiaTex(z, k) || valorTex(z);

/** Al multiplicar por los denominadores entran valores que la ecuación no admite: `x/(x−1) = 1/(x−1)`. */
function alQuitarDenominadores(de: Igualdad, letra: string): readonly Cero[] {
  const { d } = sinDenominadores(de, letra) ?? {};
  return d ? ceros(menos(d.a, d.b), letra).ceros.filter((z) => z.v && !z.periodo && [de.a, de.b].some((l) => !cumplen(condicionesDe(l), letra, z.v, z.n))) : [];
}

/** Lo pedido, si es un intervalo de números. */
function vistaDe(cs: readonly Condicion[], letra: string): readonly [number, number] {
  let [a, b] = [-Infinity, Infinity];
  for (const c of cs) {
    const f = (x: number): number => evaluar(c.e, { [letra]: x }), m = f(1) - f(0), n = f(0);
    if (letrasDe(c.e).some((l) => l !== letra) || Math.abs(f(2) - 2 * m - n) > 1e-9 || !m) continue;
    if (m > 0) a = Math.max(a, -n / m); else b = Math.min(b, -n / m);
  }
  return [a, b];
}

const nuncaNegativo = (e: E): boolean => (e.t === "num" ? e.v.n >= 0n : e.t === "prod" ? e.xs.every(nuncaNegativo) : e.t === "fun" ? e.f === "abs" : e.t === "pot" && e.e.t === "num" && (e.e.v.d % 2n === 0n || (e.e.v.d === 1n && e.e.v.n % 2n === 0n)) && e.e.v.n > 0n);
/** `|x − a| + |x − b| = 0`: una suma de no negativos es cero solo si lo son todos. */
function deNoNegativos(base: Resuelta, F: E, cs: readonly Condicion[]): Resuelta | null {
  const { letra } = base, ts = F.t === "sum" ? F.xs : [];
  if (!ts.length || !ts.every((t) => nuncaNegativo(t) || nuncaNegativo(simple(t)))) return null;
  const candidatos = ts.filter((t) => contiene(t, letra)).map((t) => ({ t, zs: ceros(t, letra) })).filter(({ zs }) => zs.completo && zs.ceros.every((z) => z.v && !z.si?.length));
  const cuantas = (zs: ReturnType<typeof ceros>): number => zs.ceros.reduce((n, z) => n + letrasDe(z.v!).length, 0);
  const elegido = candidatos.sort((p, q) => Number(p.zs.ceros.some((z) => z.periodo)) - Number(q.zs.ceros.some((z) => z.periodo)) || cuantas(p.zs) - cuantas(q.zs))[0];
  if (!elegido) return null;
  const { zs } = elegido, resto = ts.filter((t) => t !== elegido.t);
  if (zs.ceros.some((z) => z.periodo) && resto.some((t) => contiene(t, letra))) return null;
  const soluciones: Solucion[] = [], k = letraEntera([...letrasDe(F)]);
  for (const z of fundir(zs.ceros)) {
    const ramas = anulando(resto.map((t) => poner(t, letra, z.v!)), k);
    if (!ramas) return null;
    for (const { cambios, tex } of ramas) {
      const con = (e: E): E => cambios.reduce((x, [l, u]) => poner(x, l, u), e), v = simple(con(z.v!)), d = describir([...cs.map((c): Condicion => ({ tipo: c.tipo, e: con(poner(c.e, letra, v)) })), ...condicionesDe(v), ...(z.periodo ? condicionesDe(con(z.periodo)) : [])]);
      if (!d.vacia) soluciones.push({ v, n: evaluar(v), periodo: z.periodo, tex: escrita({ v, n: evaluar(v), periodo: z.periodo }, k), condiciones: [...tex, ...d.tex] });
    }
  }
  const una = soluciones.length === 1;
  return { ...base, condiciones: una ? soluciones[0].condiciones : [], estado: soluciones.length ? "soluciones" : "ninguna", soluciones: una ? [{ ...soluciones[0], condiciones: [] }] : soluciones };
}
interface Rama { readonly cambios: readonly (readonly [string, E])[]; readonly tex: readonly string[] }
const sinSigno = (e: E): E => e.t === "fun" && e.f === "abs" ? sinSigno(e.xs[0]) : e.t === "pot" && e.e.t === "num" && e.e.v.n > 0n ? sinSigno(e.b) : e;
/** Cuándo son cero todas a la vez: `|ab| = 0` da `a = 0` o `b = 0`. `null` si no se sabe. */
function anulando(es: readonly E[], k: string): Rama[] | null {
  if (!es.length) return [{ cambios: [], tex: [] }];
  const [e, ...otras] = es;
  if (e.t === "sum" && e.xs.every(nuncaNegativo)) return anulando([...e.xs, ...otras], k);
  const q = simple(sinSigno(e));
  if (!letrasDe(q).length) return signoDe(q) === 0 ? anulando(otras, k) : [];
  const factores = intentar(() => { const { C, fs: [f] } = Cuerpo.de([q], SIN_HECHOS, { abrir: false }); return C.A.factorizar(f.n).factores.map(({ p }) => C.arbolPoli(p)); });
  if (!factores) return null;
  const salen: Rama[] = [];
  for (const g of factores) {
    if (!letrasDe(g).length) continue;
    const opciones = letrasDe(g).map((l) => ({ l, w: ceros(g, l) })).filter(({ w }) => w.completo && w.ceros.every((y) => y.v && !y.si?.length)), limpia = opciones.find(({ w }) => w.ceros.every((y) => !condicionesDe(y.v!).length));
    if (!limpia && !(recta(g, letrasDe(g)[0]) && !otras.length)) return null;
    if (!limpia) { salen.push({ cambios: [], tex: [suelta({ tipo: "noNulo", e: g }).replace("\\ne", "=")] }); continue; }
    for (const y of limpia.w.ceros) {
      if (y.periodo && otras.length) return null;
      const l = limpia.l, sigue = anulando(otras.map((t) => poner(t, l, y.v!)), k);
      if (!sigue) return null;
      salen.push(...sigue.map((r): Rama => ({ cambios: y.periodo ? [] : [[l, y.v!], ...r.cambios], tex: [`${simboloLatex(l)}=${familiaTex(y, k)}`, ...r.tex] })));
    }
  }
  return salen;
}

/** Donde se anula la base de una potencia con letras en el exponente, `xⁿ` vale 0 si `n > 0`: el resto de la ecuación decide. */
function deBasesNulas(F: E, letra: string, propias: readonly Condicion[], puestas: readonly Condicion[]): Solucion[] {
  const conLetra = (e: E): E[] => [...(e.t === "pot" && contiene(e.b, letra) && letrasDe(e.e).length ? [e] : []), ...hijos(e).flatMap(conLetra)];
  const bases = [...new Map(conLetra(F).map((p) => (p as E & { t: "pot" }).b).map((b) => [clave(b), b])).values()], salen: Solucion[] = [];
  const suelta = (b: E): boolean => { const tapar = (e: E): E => e.t === "pot" && letrasDe(e.e).length && igualE(e.b, b) ? num(0) : conHijos(e, tapar); return !contiene(tapar(F), letra); };
  const cerosDeBase = (b: E): (Cero & { ademas?: readonly string[]; base?: E })[] => {
    const signos = porSignos(b, letra, propias.filter((c) => !igualE(simple(c.e), simple(b))));
    if (signos) return signos.especiales.length || signos.llenos.length ? [] : signos.soluciones.map((s) => ({ ...ceroEn(s.v!), ademas: s.condiciones, base: b }));
    const zs = ceros(b, letra);
    return zs.completo ? zs.ceros.filter((y) => y.v && (!y.periodo || suelta(b))) : [];
  };
  for (const z of bases.flatMap(cerosDeBase)) {
    const v = z.v!, k = letraEntera([letra, ...letrasDe(F)]);
    const positivos: E[] = [];
    const enCero = (e: E): E => {
      if (e.t === "pot" && letrasDe(e.e).length && ((z.base && igualE(e.b, z.base)) || esNum(simple(poner(enCero(e.b), letra, v)), 0))) { positivos.push(simple(poner(e.e, letra, v))); return num(0); }
      return conHijos(e, enCero);
    };
    const queda = simple(poner(enCero(F), letra, v));
    if (!esNum(queda, 0)) continue;
    const deBase = (c: Condicion): boolean => (z.base && igualE(simple(c.e), simple(z.base))) || esNum(simple(poner(enCero(c.e), letra, v)), 0) && bases.some((b) => igualE(simple(b), simple(c.e)));
    const d = describir([...(z.si ?? []), ...positivos.map((e): Condicion => ({ tipo: "positivo", e })), ...propias.filter((c) => !deBase(c)).map((c): Condicion => ({ tipo: c.tipo, e: simple(poner(c.e, letra, v)) })), ...puestas.map((c): Condicion => ({ tipo: c.tipo, e: simple(poner(c.e, letra, v)) }))]);
    const tex = escrita({ v, n: evaluar(v), periodo: z.periodo }, k);
    if (!d.vacia && !salen.some((s) => s.tex === tex)) salen.push({ v, n: evaluar(v), periodo: z.periodo, tex, condiciones: [...new Set([...(z.ademas ?? []), ...d.tex])] });
  }
  return salen;
}
function conBasesNulas(suya: Resuelta, nulas: readonly Solucion[]): Resuelta {
  const nuevas = nulas.filter((n) => !suya.soluciones.some((s) => s.tex === n.tex && !s.condiciones.length && !suya.condiciones.length));
  if (!nuevas.length) return suya;
  const todas = [...suya.soluciones.filter((s) => !nuevas.some((n) => n.tex === s.tex)).map((s) => ({ ...s, condiciones: [...new Set([...suya.condiciones.filter((c) => !s.v || letrasDe(s.v).length || !c.startsWith(`${simboloLatex(suya.letra)}>`)), ...s.condiciones])] })), ...nuevas], comunes = todas[0].condiciones.filter((c) => todas.every((s) => s.condiciones.includes(c)));
  if (todas.every((s) => s.v && !letrasDe(s.v).length)) todas.sort((p, q) => Number(Boolean(p.periodo)) - Number(Boolean(q.periodo)) || p.n - q.n);
  return { ...suya, estado: "soluciones", descartadas: suya.descartadas.filter((x) => !nuevas.some((n) => n.tex === x.tex)), condiciones: comunes, soluciones: todas.map((s) => ({ ...s, condiciones: s.condiciones.filter((c) => !comunes.includes(c)) })) };
}

/** `−1/(−a − 1)` es `1/(a + 1)`, y `2π/((a − b)·1/(ab))`, `2abπ/(a − b)`. */
function cocienteCorto(arriba: E, abajo: E): E {
  const e = simple(div(arriba, abajo)), menosE = (x: E): E => (x.t === "sum" ? sum(...x.xs.map(menosE)) : simple(neg(x)));
  const otras = intentar(() => { const { C, fs: [f] } = Cuerpo.de([e], SIN_HECHOS, { abrir: false }), n = C.arbolPoli(f.n), d = C.arbolPoli(f.d); return [div(n, d), div(menosE(n), menosE(d))]; }) ?? [];
  const mide = (x: E): number => costo(x) + (latex(x).match(/(?:^|[{(])-/g) ?? []).length;
  return otras.reduce((a, b) => (mide(b) < mide(a) - 1e-9 && igualE(simple(menos(a, b)), num(0)) ? b : a), e);
}

/** `x ≥ 0`, `x ≤ a` es `[0, a]` si `a ≥ 0`. Con dos topes del mismo lado no se sabe cuál manda, y se dejan escritos. */
function comoIntervalo(letra: string, condiciones: readonly string[]): Conjunto {
  const x = simboloLatex(letra), lados = condiciones.map((c) => { const [, signo, v] = (c.startsWith(`${x}\\`) && /^\\(ge|le|ne) (.+)$/.exec(c.slice(x.length))) || []; return signo ? { signo, v } : null; });
  const de = (signo: string): string[] => lados.filter((l) => l?.signo === signo).map((l) => l!.v), [abajo, ...otros] = de("ge"), [arriba, ...mas] = de("le"), fuera = de("ne");
  if (lados.some((l, i) => !l && noTras(/[a-zA-Z\\]/, new RegExp(`${letra}(?![a-zA-Z])`)).test(condiciones[i])) || otros.length || mas.length || (!abajo && !arriba)) return { tex: `${x}\\in\\mathbb{R}`, condiciones };
  const abierto = [abajo, arriba].some((v) => v && fuera.includes(v)), noVacio = abajo && arriba ? describir([{ tipo: abierto ? "positivo" : "noNegativo", e: menos(leer(arriba).e, leer(abajo).e) }]).tex : [];
  const desde = abajo ? `\\left${fuera.includes(abajo) ? "(" : "["}${abajo}` : "\\left(-\\infty", hasta = arriba ? `${arriba.startsWith("-") ? `{${arriba}}` : arriba}\\right${fuera.includes(arriba) ? ")" : "]"}` : "{+\\infty}\\right)";
  return { tex: `${x}\\in ${desde},\\ ${hasta}`, condiciones: [...new Set([...condiciones.filter((_, i) => !lados[i] || (lados[i].signo === "ne" && lados[i].v !== abajo && lados[i].v !== arriba)), ...noVacio])] };
}

const SIGNOS = 4;
/**
 * `|x| − |x − 1| = a`: con cada combinación de signos la ecuación es de primer grado, y su solución vale si respeta esos signos.
 * `especiales` son los valores de las letras con los que se llena un trozo entero. `null` si no todo es de primer grado.
 */
function porSignos(F: E, letra: string, cs: readonly Condicion[]): { soluciones: Solucion[]; especiales: E[]; llenos: Conjunto[] } | null {
  const conAbs = (e: E): E => { const s = e.t === "pot" && e.e.t === "num" && e.e.v.n === 1n && e.e.v.d === 2n && contiene(e, letra) ? simple(e) : null; return s && s.t !== "pot" ? s : conHijos(e, conAbs); };
  const G = conAbs(F), us = new Map<string, E>(), ver = (e: E): void => { if (e.t === "fun" && e.f === "abs" && contiene(e, letra)) us.set(clave(e.xs[0]), e.xs[0]); hijos(e).forEach(ver); };
  ver(G);
  const args = [...us.values()], rs = args.map((u) => recta(simple(u), letra));
  if (!args.length || args.length > SIGNOS || rs.some((r) => !r || letrasDe(r.a).length) || args.some((u) => hayRoturas(u, letra))) return null;
  const especiales: E[] = [], soluciones: Solucion[] = [], puntos: { v: E; extra: Condicion[] }[] = [], siempreLlenos: Condicion[][] = [], zonas: { l: string; v: E; signos: Condicion[] }[] = [], ajenas = letrasDe(F).filter((l) => l !== letra);
  const zona = (nulo: E, resto: E, signos: Condicion[]): void => {
    if (ajenas.length !== 1) return;
    const [l] = ajenas, zs = ceros(nulo, l);
    for (const z of zs.ceros) if (z.v && !z.periodo && esNum(simple(poner(resto, l, z.v)), 0)) zonas.push({ l, v: z.v, signos: signos.map((c) => ({ tipo: c.tipo, e: poner(c.e, l, z.v!) })) });
  };
  const meter = (v: E, extra: readonly Condicion[]): void => {
    // Con ese valor de la letra, el punto queda dentro de un intervalo que ya se da entero.
    const llenos = zonas.filter((w) => { const x0 = simple(poner(v, w.l, w.v)); return Number.isFinite(evaluar(x0)) && w.signos.every((c) => constanteVale({ tipo: c.tipo, e: poner(c.e, letra, x0) })); }).map((w): Condicion => ({ tipo: "noNulo", e: menos(sim(w.l), w.v) }));
    const siempre = esNum(simple(poner(F, letra, v)), 0), tex = latex(v), d = describir([...(siempre ? [] : [...extra, ...llenos]), ...cs].map((c) => ({ tipo: c.tipo, e: simple(poner(c.e, letra, v)) })));
    if (!d.vacia && !soluciones.some((s) => s.tex === tex && s.condiciones.join() === d.tex.join())) soluciones.push({ v, n: evaluar(v), periodo: null, tex, condiciones: d.tex });
  };
  for (let m = 0; m < 1 << args.length; m++) {
    const signo = (u: E): E => { const i = args.findIndex((x) => clave(x) === clave(u)); return m >> i & 1 ? neg(u) : u; };
    const quitar = (e: E): E => e.t === "fun" && e.f === "abs" && us.has(clave(e.xs[0])) ? signo(e.xs[0]) : conHijos(e, quitar);
    const H = simple(quitar(G)), h = contiene(H, letra) ? recta(H, letra) : null;
    if (contiene(H, letra) && !h) return null;
    const extra = args.map((u): Condicion => ({ tipo: "noNegativo", e: signo(u) }));
    if (!h) { if (!letrasDe(H).length && signoDe(H) === 0) { if (!ajenas.length) return null; siempreLlenos.push(extra); } if (letrasDe(H).length) { especiales.push(H); zona(H, num(0), extra); } continue; }
    const a = simple(h.a);
    if (letrasDe(a).length) { especiales.push(a); zona(a, h.b, extra); }
    puntos.push({ v: cocienteCorto(neg(h.b), h.a), extra: letrasDe(a).length ? [...extra, { tipo: "noNulo", e: a }] : extra });
  }
  // Un punto que cae siempre dentro de un intervalo ya dado no se repite.
  const dentro = (v: E, extra: readonly Condicion[]): boolean => { const en = (cs2: readonly Condicion[]): string => describir(cs2.map((c) => ({ tipo: c.tipo, e: simple(poner(c.e, letra, v)) }))).tex.join(); return siempreLlenos.some((z) => en([...extra, ...z]) === en(extra)); };
  for (const { v, extra } of puntos) if (!dentro(v, extra)) meter(v, extra);
  if (especiales.some((q) => !letrasDe(q).some((l) => ceros(q, l).completo))) return null;
  const llenos = siempreLlenos.map((signos) => describir([...signos, ...cs])).filter((d) => !d.vacia).map((d) => comoIntervalo(letra, d.tex));
  return { soluciones, especiales, llenos };
}

const cortesEn = (F: E, letra: string): E[] => {
  const salen: E[] = [], ver = (e: E): void => {
    const u = e.t === "fun" ? e.xs[0] : e.t === "pot" ? e.b : null, r = u && contiene(u, letra) ? recta(u, letra) : null;
    if (r) salen.push(simple(div(neg(r.b), r.a)));
    hijos(e).forEach(ver);
  };
  ver(F);
  return [...new Map(salen.map((v) => [clave(v), v])).values()];
};
/** `√(x − a) = √(a − x)` solo existe en `x = a`, y ahí se cumple valga lo que valga `a`. */
function enLosCortes(base: Resuelta, F: E, cs: readonly Condicion[]): Resuelta | null {
  const { letra } = base, soluciones = cortesEn(F, letra).flatMap((v): Solucion[] => {
    if (!esNum(simple(poner(F, letra, v)), 0)) return [];
    const d = describir(cs.map((c) => ({ tipo: c.tipo, e: simple(poner(c.e, letra, v)) })));
    return d.vacia ? [] : [{ v, n: evaluar(v), periodo: null, tex: latex(v), condiciones: d.tex }];
  });
  return soluciones.length ? { ...base, estado: "soluciones", soluciones, condiciones: [] } : null;
}

/** Relaciones entre las demás letras con las que la ecuación puede cambiar: `a = 0`, `a = b`, y las que igualan dos cortes. */
function relaciones(F: E, letra: string, otras: readonly string[], extra: readonly E[] = [], solo = false): { readonly l: string; readonly v: E }[] {
  const cortes = cortesEn(F, letra);
  const libres = intentar(() => { const { C, fs: [f] } = Cuerpo.de([F], SIN_HECHOS, { abrir: false }); return C.A.factorizar(f.n).factores.map(({ p }) => C.arbolPoli(p)).filter((q) => !contiene(q, letra)); }) ?? [];
  const ceroPara = solo ? [...extra, ...libres] : [...extra, ...libres, ...cortes.map((v) => simple(poner(F, letra, v))), ...cortes.flatMap((u, i) => cortes.slice(i + 1).map((w) => menos(u, w))), ...otras.flatMap((l, i) => [sim(l), ...otras.slice(i + 1).map((m) => menos(sim(l), sim(m)))]), ...otras.map((l) => menos(sim(l), num(1)))];
  const salen = new Map<string, { l: string; v: E }>();
  for (const q of ceroPara) for (const l of otras) {
    const zs = contiene(q, l) ? intentar(() => ceros(q, l)) : null;
    if (!zs) continue;
    for (const z of zs.ceros) if (z.v && !z.periodo && !z.si?.length) salen.set(`${l}=${latex(z.v)}`, { l, v: z.v });
    break;
  }
  return [...salen.values()].slice(0, RELACIONES);
}
/** `|x − a| + |x − b| = 0` no tiene solución salvo que `a = b`. */
function enEspeciales(base: Resuelta, F: E, propias: readonly Condicion[], puestas: readonly Condicion[], restricciones: readonly string[], extra: readonly E[] = [], solo = false): Resuelta {
  // Con soluciones ya halladas solo faltan los valores en los que se llena un intervalo: `|x| = x + a` con `a = 0`.
  const soloIntervalos = base.estado === "soluciones";
  const { letra, ecuacion: { a, b } } = base, otras = [...new Set([...letrasDe(a), ...letrasDe(b)])].filter((l) => l !== letra), x = simboloLatex(letra), conjuntos: Conjunto[] = [], comunes = new Set(soloIntervalos ? [] : base.condiciones);
  for (const { l, v } of relaciones(F, letra, otras, extra, solo)) {
    if (puestas.some((c) => contiene(c.e, l))) continue;
    const r = intentar(() => resolver(`${latex(poner(a, l, v))}=${latex(poner(b, l, v))}`, { letra, restricciones, conPasos: false, especiales: false }));
    if (!r || (soloIntervalos && r.estado !== "todas" && !r.conjuntos.some((c) => /[[(]|\\mathbb\{R\}$/.test(c.tex)))) continue;
    const si = `${simboloLatex(l)}=${latex(v)}`, d = describir([...propias, ...puestas].map((c) => ({ tipo: c.tipo, e: poner(c.e, l, v) }))), comun = r.estado === "todas" ? [] : r.condiciones.filter((t) => r.estado !== "conjunto" || !noTras(/[a-zA-Z\\]/, new RegExp(`${letra}(?![a-zA-Z])`)).test(t)), suyos = d.vacia ? [] : r.estado === "todas" ? [d.tramos ? { tex: `${x}\\in ${conjuntoLatex(d.tramos)}`, condiciones: [] } : { tex: `${x}\\in\\mathbb{R}`, condiciones: d.tex }] : r.estado === "conjunto" ? r.conjuntos : r.estado === "soluciones" ? r.soluciones.map((s) => ({ tex: `${x}=${s.tex}`, condiciones: s.condiciones })) : [];
    conjuntos.push(...suyos.map((c) => ({ tex: c.tex, condiciones: [si, ...new Set([...comun, ...c.condiciones].filter((t) => !comunes.has(t)))] })));
  }
  const propiasDe = base.soluciones.map((s) => ({ tex: s.tex, condiciones: [...base.condiciones, ...s.condiciones] }));
  return conjuntos.length ? { ...base, estado: "conjunto", conjuntos: [...propiasDe.map((s) => ({ tex: `${x}=${s.tex}`, condiciones: s.condiciones })), ...conjuntos], ...(soloIntervalos ? { condiciones: [] } : {}) } : base;
}

/** `2kπ/(2a)` es `kπ/a`. */
const sinComun = (e: E): E => {
  const fs = e.t === "prod" ? e.xs.flatMap((x) => (x.t === "pot" && esNum(x.e, -1) && x.b.t === "prod" ? x.b.xs.map((y) => div(num(1), y)) : [x])) : null;
  return fs ? prod(...fs) : e;
};
/** `k ≠ 1/4 + m`, con `k` entero, se cumple siempre. */
const NUNCA_ENTERO = /^[kmj]\\ne -?\\frac\{\d+\}\{\d+\}(?:\+\d*[kmj])?$/;
function conLetras({ propias, ...base }: Resuelta & { propias: number }, r: ReturnType<typeof ceros>, cs: readonly Condicion[], k: string): Resuelta {
  const { letra } = base, libres = describir(cs.filter((c) => !contiene(c.e, letra))).tex, soluciones: Solucion[] = [], descartadas: Descartada[] = [];
  for (const z of r.ceros) {
    if (!z.v) continue;
    const suyas = [...cs.map((c) => ({ tipo: c.tipo, e: simple(poner(c.e, letra, z.periodo ? sum(z.v!, prod(sim(k), z.periodo)) : z.v!)) })), ...(z.si ?? []), ...condicionesDe(z.v), ...(z.periodo ? condicionesDe(z.periodo) : [])].filter((c) => !contiene(c.e, letra)), d = describir(suyas);
    const fijada = !z.periodo && d.puntos?.length === 1 && d.puntos[0].v ? [...new Set(suyas.flatMap((c) => letrasDe(c.e)))] : [];
    if (fijada.length === 1) {
      const w = ceroEn(poner(z.v, fijada[0], d.puntos![0].v!)), tex = escrita(w, k);
      if (!soluciones.some((s) => s.tex === tex)) soluciones.push({ v: w.v, n: w.n, periodo: null, tex, condiciones: d.tex });
      continue;
    }
    const escritaCorta = escrita({ ...z, v: simple(z.v), periodo: z.periodo && sinComun(simple(z.periodo)) }, k);
    if (d.vacia) descartadas.push({ tex: escrita(z, k), motivo: describir(suyas.filter((_, i) => i < propias || i >= cs.length)).vacia ? "noExiste" : "fuera", izquierda: null, derecha: null });
    else soluciones.push({ v: z.v, n: z.n, periodo: z.periodo, tex: escritaCorta, condiciones: d.tex.filter((t) => !NUNCA_ENTERO.test(t)) });
  }
  for (const c of r.cuando) {
    const borde = recta(c.e, letra), fuera = borde && c.tipo === "noNegativo" ? cs.filter((o) => o.tipo !== "noNegativo" && contiene(o.e, letra) && anula(poner(o.e, letra, div(neg(borde.b), borde.a)))) : [];
    if (fuera.length) return conLetras({ ...base, propias }, { ...r, cuando: [{ tipo: "positivo", e: c.e }] }, cs.filter((o) => !fuera.includes(o)), k);
    const si = despejada(c, [letra]) ?? suelta(c), donde = enIntervalo(c, letra) ?? si, resto = describir([...cs, c]);
    if (!resto.vacia) return { ...base, estado: "conjunto", condiciones: libres, conjuntos: [...soluciones.map((s) => ({ tex: `${simboloLatex(letra)}=${s.tex}`, condiciones: s.condiciones })), { tex: donde, condiciones: resto.tex.filter((t) => t !== si && !libres.includes(t)) }] };
  }
  const { a, b } = base.ecuacion, otras = [...new Set([...letrasDe(a), ...letrasDe(b)])].filter((l) => l !== letra);
  const muestras = soluciones.flatMap((s) => alAzar(otras, new Set(), 40).map((en): Muestra => ({ ...en, [letra]: evaluar(s.v!, en) })).filter((en) => { const y = evaluar(a, en) - evaluar(b, en); return Math.abs(y) < 1e-8 * Math.max(1, Math.abs(evaluar(a, en))); }).slice(0, 4));
  // Las condiciones comunes se dicen una vez; las de cada solución, a su lado.
  const exponente = (e: E): boolean => (e.t === "pot" && e.b.t === "sim" && e.b.s === letra && e.e.t !== "num") || hijos(e).some(exponente);
  const comunes = soluciones.length ? soluciones[0].condiciones.filter((c) => !noTras(/[a-zA-Z\\]/, new RegExp(`${k}(?![a-zA-Z])`)).test(c) && soluciones.every((s) => s.condiciones.includes(c))) : libres;
  return { ...base, condiciones: soluciones.length && exponente(menos(a, b)) ? [`${simboloLatex(letra)}> 0`, ...comunes] : comunes, estado: soluciones.length ? "soluciones" : r.completo ? "ninguna" : "noSe", soluciones: soluciones.map((s) => ({ ...s, condiciones: s.condiciones.filter((c) => !comunes.includes(c)) })), descartadas, notas: r.completo ? [] : ["puedeFaltar"], pasos: soluciones.length ? pasosEcuacion({ a, b }, letra, muestras) : [] };
}
