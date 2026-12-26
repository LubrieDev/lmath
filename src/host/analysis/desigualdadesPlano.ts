// Las desigualdades de _graph y _system: qué líneas se dibujan juntas, cuándo el bloque es una recta
// numérica y qué cuenta el panel ⓘ.

import { t } from "../../i18n";
import { bloqueALatex, ecuacionALatex, exprALatex } from "../../CAS/api-legado";
import type { FuncionDegenerada } from "../../CAS/api-legado";
import { desigualdadPlana, esPolar, normalizarLado, variablesDeDesigualdad, type DesigualdadPlana, type Frontera } from "../../engine/analysis/desigualdadPlana";
import { leerDesigualdad, type SignoDesigualdad } from "../../engine/parsing/desigualdad";
import type { EstiloLinea } from "../../engine/parsing/estiloLinea";
import type { DibujoRecta, TramoRecta } from "../../engine/rendering/overlay/OverlayRecta";
import { colorCurva, css } from "../../engine/rendering/paleta";
import { condicionLatex, conjuntoLatex, escrito, igualALatex, type Corte, type Tramo } from "../../solver/conjuntoReal";
import { despejeEnY, formaLineal, polinomioLatex, resolverInecuacion, type Inecuacion, type Relacion } from "../../solver/inecuacion";
import { verticesDe, type Vertice } from "../../solver/verticesRegion";
import { verticesPolares } from "../../solver/verticesPolares";
import type { Fila, Seccion } from "../info/secciones";

const COMPARADOR: Readonly<Record<SignoDesigualdad, string>> = { "<": "<", "<=": "\\le", ">": ">", ">=": "\\ge" };
const INVERSO: Readonly<Record<SignoDesigualdad, SignoDesigualdad>> = { "<": ">", "<=": ">=", ">": "<", ">=": "<=" };
const MAX_VERTICES = 12;

export const esDesigualdad = (linea: string): boolean => leerDesigualdad(linea) !== null;

/** En _graph, la primera ecuación y todas las desigualdades; la ecuación va primero, que es la que se interroga. */
export function lineasDelPlano(ecuaciones: readonly string[], estilos: readonly (EstiloLinea | null)[]): { lineas: string[]; estilos: (EstiloLinea | null)[] } {
  const zonas = ecuaciones.flatMap((l, i) => esDesigualdad(l) ? [i] : []);
  const curva = zonas.length === 0 ? 0 : ecuaciones.findIndex((l) => !esDesigualdad(l));
  const indices = [...(curva >= 0 && curva < ecuaciones.length ? [curva] : []), ...zonas];
  return { lineas: indices.map((i) => ecuaciones[i]), estilos: indices.map((i) => estilos[i] ?? null) };
}

/** La única variable de un bloque de desigualdades que se resuelve sobre la recta numérica, o `null`. */
export function variableDeRecta(lineas: readonly string[]): string | null {
  if (lineas.length === 0) return null;
  const nombres = new Set<string>();
  for (const l of lineas) {
    const suyas = variablesDeDesigualdad(l);
    if (suyas === null) return null;
    for (const v of suyas) nombres.add(v);
  }
  const [unica] = nombres;
  // `r < 2` es un disco, igual que `r = 2` es una circunferencia.
  return nombres.size === 1 && unica !== "y" && unica !== "r" ? unica : null;
}

/** El velo de las desigualdades de un plano, o `null` si se pueden dibujar. */
export function veloDesigualdades(lineas: readonly string[]): FuncionDegenerada | null {
  for (const l of lineas) {
    if (!esDesigualdad(l)) continue;
    try {
      const nombres = variablesDeDesigualdad(l)!, ajenas = esPolar(nombres) ? [] : nombres.filter((v) => v !== "x" && v !== "y");
      if (ajenas.length > 0) return t().velo.simboloSinValor(ajenas.join(", "));
      desigualdadPlana(l)!.cumple(0, 0);
    } catch { return { ...t().velo.expresionNoValida }; }
  }
  return null;
}

export interface Recta { readonly variable: string; readonly inecuacion: Inecuacion | null; readonly velo: FuncionDegenerada | null }

export function resolverRecta(lineas: readonly string[], variable: string): Recta {
  try {
    const inecuacion = resolverInecuacion(lineas, variable, exprALatex(variable));
    return { variable, inecuacion, velo: inecuacion ? null : { ...t().desigualdad.demasiados } };
  } catch { return { variable, inecuacion: null, velo: { ...t().velo.expresionNoValida } }; }
}

const aRecta = (ts: readonly Tramo[]): TramoRecta[] => ts.map((x) => ({
  desde: x.desde?.valor ?? -Infinity, hasta: x.hasta?.valor ?? Infinity, cierraDesde: x.cierraDesde, cierraHasta: x.cierraHasta,
}));

const unicaRelacion = (i: Inecuacion): Relacion | null =>
  i.lineas.length === 1 && i.lineas[0].relaciones.length === 1 ? i.lineas[0].relaciones[0] : null;

const conTabla = (r: Relacion | null): r is Relacion & { factores: NonNullable<Relacion["factores"]> } =>
  r !== null && r.factores !== null && r.conjunto.cortes.length > 0 && (r.polinomio === null || r.polinomio.length > 2);

export function dibujoRecta({ inecuacion: i }: Recta): DibujoRecta | null {
  if (!i) return null;
  const sola = unicaRelacion(i);
  return {
    solucion: aRecta(i.tramos), periodo: i.periodo?.valor ?? null,
    pistas: i.lineas.length > 1 ? i.lineas.map((l) => aRecta(l.tramos)) : [],
    signos: conTabla(sola) ? { cortes: sola.conjunto.cortes.map((c) => c.valor), entre: sola.signos, validos: sola.conjunto.intervalos } : null,
  };
}

/** Los puntos críticos, con aire a los lados. */
export function encuadreRecta({ inecuacion: i }: Recta, aspecto: number): { x: number; semiY: number } | null {
  if (!i) return null;
  const deTramos = [i.tramos, ...i.lineas.map((l) => l.tramos)].flat().flatMap((x) => [x.desde, x.hasta]);
  const xs = [...deTramos, ...i.lineas.flatMap((l) => l.relaciones.flatMap((r) => i.periodo ? [] : r.conjunto.cortes))].flatMap((c) => c ? [c.valor] : []);
  if (xs.length === 0) return null;
  const p = i.periodo?.valor ?? 0, a = Math.min(...xs) - p, b = Math.max(...xs) + p;
  const cerca = a > -8 && b < 8 && p === 0, semi = cerca ? Math.max(5, Math.abs(a) * 1.6, Math.abs(b) * 1.6) : Math.max((b - a) / 2 * 1.5, Math.abs(b) * 0.2, 1);
  return { x: cerca ? 0 : (a + b) / 2, semiY: semi / aspecto };
}

export const solucionLatex = ({ variable, inecuacion: i }: Recta): string =>
  !i ? "" : i.tramos.length === 0 ? "\\varnothing" : `${exprALatex(variable)}\\in ${conjuntoLatex(i.tramos, i.periodo)}`;

const mas = (tex: string): boolean => /[^{(^][+-]/.test(tex.replace(/\{[^{}]*\}/g, ""));
function factorizada(r: Relacion): string {
  const grupo = (abajo: boolean): string => {
    const suyos = r.factores!.filter((f) => f.abajo === abajo);
    if (suyos.length === 0) return "1";
    return suyos.length === 1 ? suyos[0].tex : suyos.map(({ tex }) => mas(tex) && !tex.startsWith("\\left(") ? `\\left(${tex}\\right)` : tex).join("");
  };
  return r.factores!.some((f) => f.abajo) ? `\\dfrac{${grupo(false)}}{${grupo(true)}}` : grupo(false);
}

function tablaSignos(r: Relacion): string {
  const { cortes } = r.conjunto, bordes = ["-\\infty", ...cortes.map(escrito), "+\\infty"];
  const fila = (tex: string, ss: readonly (number | null)[]) => `${tex} & ${ss.map((s) => s === null ? "" : s > 0 ? "+" : s < 0 ? "-" : "0").join(" & ")}`;
  const cabecera = r.signos.map((_, i) => `(${bordes[i]},${bordes[i + 1]})`).join(" & ");
  const suyos = r.factores!.filter((f) => /[a-zA-Z]/.test(f.tex.replace(/\\[a-zA-Z]+/g, "")) || f.signos[0] < 0);
  return `\\footnotesize\\begin{array}{c|${"c".repeat(r.signos.length)}} & ${cabecera} \\\\ \\hline ` +
    `${suyos.map((f) => fila(f.tex, f.signos)).join(" \\\\ ")}${suyos.length > 1 ? ` \\\\ \\hline ${fila(factorizada(r).replace("\\dfrac", "\\frac"), r.signos)}` : ""} \\end{array}`;
}

const relacionLatex = (r: Relacion): string => `${exprALatex(r.lados[0])} ${COMPARADOR[r.signo]} ${exprALatex(r.lados[1])}`;
const lista = (cs: readonly Corte[], v: string): string => cs.map((c) => igualALatex(v, c)).join(",\\ ");

/** `|u| < c` se abre en `-c < u < c`; `|u| > c`, en dos. */
function sinValorAbsoluto(r: Relacion): string | null {
  const lados = r.lados.map((l) => normalizarLado(l).replace(/^\(([^()]*)\)$/, "$1")), i = lados.findIndex((l) => /^abs\([^()]*(?:\([^()]*\)[^()]*)*\)$/.test(l));
  if (i < 0 || !(Number(lados[1 - i]) > 0)) return null;
  const signo = i === 0 ? r.signo : INVERSO[r.signo], u = exprALatex(lados[i].slice(4, -1)), c = exprALatex(r.lados[1 - i]), s = COMPARADOR[signo];
  return signo[0] === "<" ? `-${c} ${s} ${u} ${s} ${c}` : `${u} ${COMPARADOR[INVERSO[signo]]} -${c}\\ \\lor\\ ${u} ${s} ${c}`;
}

function pasosRelacion(r: Relacion, v: string, periodo: number | null): Fila[] {
  const P = t().desigualdad.pasos, s = COMPARADOR[r.signo], paso = (rotulo: string, valor: string): Fila => ({ rotulo, valor: `\\displaystyle ${valor}`, apilada: true });
  const escrita = relacionLatex(r).replace(/\s/g, "");
  if (r.polinomio?.length === 2) {
    const { suelto, final, gira } = formaLineal(r.polinomio, v);
    const pasos: Fila[] = [];
    const primero = `${suelto[0]} ${s} ${suelto[1]}`;
    if (primero.replace(/\s/g, "") !== escrita) pasos.push(paso(P.despejar, primero));
    if (final) pasos.push(paso(gira ? P.girar : P.dividir, `${v} ${COMPARADOR[gira ? INVERSO[r.signo] : r.signo]} ${final}`));
    return pasos;
  }
  if (r.factores) {
    const pasos: Fila[] = [];
    const junto = r.polinomio ? `${polinomioLatex(r.polinomio, v)} ${s} 0` : null, factores = `${factorizada(r)} ${s} 0`;
    if (junto && junto.replace(/\s/g, "") !== escrita) pasos.push(paso(P.unLado, junto));
    if (factores !== junto && factores.replace(/\s/g, "") !== escrita) pasos.push(paso(r.polinomio ? P.factorizar : P.fraccion, factores));
    return pasos;
  }
  const abierta = sinValorAbsoluto(r), ceros = periodo === null ? r.ceros : r.ceros.filter((c) => c.valor > -1e-9 && c.valor < periodo - 1e-9);
  return abierta ? [paso(P.absoluto, abierta)]
    : ceros.length > 0 ? [paso(P.igualar, `${exprALatex(r.lados[0])} = ${exprALatex(r.lados[1])}`), paso(P.resolver, lista(ceros, v))] : [];
}

export function seccionesRecta(recta: Recta, lineas: readonly string[]): readonly Seccion[] {
  const i = recta.inecuacion;
  if (!i) return [];
  const T = t().desigualdad, v = exprALatex(recta.variable), condicion = i.periodo ? null : condicionLatex(i.tramos, v);
  const solucion: Seccion = { prosa: T.solucion, color: null, filas: [
    { rotulo: T.intervalo, valor: solucionLatex(recta), apilada: true },
    ...(condicion ? [{ rotulo: T.condicion, valor: condicion, apilada: true }] : []),
    ...(i.tramos.length === 0 ? [{ rotulo: "", prosa: T.ninguno, apilada: true }] : []),
  ] };
  const sola = unicaRelacion(i);
  if (!sola) {
    const porLinea = i.lineas.length > 1;
    const filas = porLinea
      ? i.lineas.map((l, k): Fila => ({ tex: bloqueALatex([lineas[k]]), valor: `${v}\\in ${conjuntoLatex(l.tramos, i.periodo)}`, apilada: true }))
      : i.lineas[0].relaciones.flatMap((r): Fila[] => {
        const pasos = pasosRelacion(r, v, i.periodo?.valor ?? null), ultima = pasos[pasos.length - 1];
        return [{ tex: relacionLatex(r), valor: ultima?.valor ?? relacionLatex(r), apilada: true }];
      });
    return [solucion, { prosa: porLinea ? T.porSeparado : t().conica.desarrollo, color: null, filas }];
  }
  const criticos: Fila[] = i.periodo ? [] : [
    ...(sola.ceros.length ? [{ rotulo: sola.factores ? T.ceros : "", valor: lista(sola.ceros, v), apilada: true }] : []),
    ...(sola.excluidos.length ? [{ rotulo: T.excluidos, valor: lista(sola.excluidos, v), apilada: true }] : []),
  ];
  const pasos = pasosRelacion(sola, v, i.periodo?.valor ?? null);
  return [
    solucion,
    ...(criticos.length && sola.polinomio?.length !== 2 ? [{ prosa: T.criticos, color: null, filas: criticos }] : []),
    ...(conTabla(sola) ? [{ prosa: T.tabla, color: null, filas: [{ rotulo: T.leerTabla[sola.signo[0] === "<" ? "menor" : "mayor"], valor: tablaSignos(sola), apilada: true }] }] : []),
    ...(pasos.length ? [{ prosa: t().conica.desarrollo, color: null, plegable: true, filas: pasos }] : []),
  ];
}

const PRUEBAS: readonly (readonly [number, number])[] = [[0, 0], [1, 0], [0, 1], [2, 1], [1, 2], [-1, 1]];

function filasDeLinea(linea: string, plana: DesigualdadPlana): Fila[] {
  const T = t().desigualdad, filas: Fila[] = plana.fronteras.slice(0, 4).map(({ ecuacion, estricta }) =>
    ({ rotulo: estricta ? T.fronteraAbierta : T.fronteraCerrada, valor: bloqueALatex([ecuacion]).replace(/^f\(x\)=/, ""), apilada: true }));
  const { cadenas } = leerDesigualdad(linea)!;
  if (cadenas.length === 1 && cadenas[0].signos.length === 1 && !esPolar(variablesDeDesigualdad(linea)!)) {
    const { lados: [a, b], signos: [s] } = cadenas[0], f = despejeLineal(a, b, s);
    if (f && f.replace(/\s/g, "") !== ecuacionALatex(`${a} = ${b}`).replace("=", COMPARADOR[s]).replace(/\s/g, "")) filas.push({ rotulo: T.pasos.despejar, valor: f, apilada: true });
  }
  const p = PRUEBAS.find(([x, y]) => plana.fronteras.every((k) => Math.abs(k.diferencia(x, y)) > 1e-9));
  if (p) filas.push({ rotulo: plana.cumple(...p) ? T.pruebaDentro : T.pruebaFuera, valor: `(${p.join(",\\ ")})` });
  return filas;
}

function despejeLineal(a: string, b: string, s: SignoDesigualdad): string | null {
  const f = despejeEnY(normalizarLado(a), normalizarLado(b));
  return f && `y ${COMPARADOR[f.gira ? INVERSO[s] : s]} ${f.tex}`;
}

/** Los vértices de la zona común, con su forma exacta y si pertenecen a ella. */
function verticesComunes(planas: readonly DesigualdadPlana[]): { vertices: { v: Vertice; dentro: boolean }[]; completos: boolean } {
  const fronteras: Frontera[] = planas.flatMap((p) => p.fronteras), salida: { v: Vertice; dentro: boolean }[] = [];
  let completos = true;
  const toca = (x: number, y: number) => {
    const r = 1e-5 * Math.max(1, Math.abs(x), Math.abs(y));
    return Array.from({ length: 48 }, (_, i) => (i * Math.PI) / 24 + 0.01).some((a) => planas.every((p) => p.cumple(x + r * Math.cos(a), y + r * Math.sin(a))));
  };
  fronteras.forEach((f, i) => fronteras.slice(i + 1).forEach((g) => {
    let cruces: readonly Vertice[] | null, reales = false;
    try {
      cruces = f.lados && g.lados ? verticesDe(f.lados, g.lados) : null;
      if (cruces === null && f.polar && g.polar) { cruces = verticesPolares(f.polar, g.polar); reales = true; }
    } catch { cruces = null; }
    if (cruces === null) completos = false;
    for (const v of cruces ?? []) {
      const x = v.x.valor, y = v.y.valor;
      // Media frontera polar no llega a todos los cruces de su ecuación en x e y.
      if (!reales && [f, g].some((h) => !(Math.abs(h.diferencia(x, y)) < 1e-6 * Math.max(1, Math.hypot(x, y) ** 2)))) continue;
      if (salida.some((s) => Math.abs(s.v.x.valor - x) < 1e-7 && Math.abs(s.v.y.valor - y) < 1e-7) || !toca(x, y)) continue;
      salida.push({ v, dentro: !fronteras.some((h) => h.estricta && Math.abs(h.diferencia(x, y)) < 1e-7 * Math.max(1, Math.abs(x), Math.abs(y))) });
    }
  }));
  return { vertices: salida.sort((p, q) => p.v.x.valor - q.v.x.valor || p.v.y.valor - q.v.y.valor), completos };
}

/** Lo que el ⓘ cuenta de cada zona y de la común. */
export function seccionesRegion(lineas: readonly string[], estilos: readonly (EstiloLinea | null)[]): readonly Seccion[] {
  if (!lineas.some(esDesigualdad)) return [];
  const T = t().desigualdad, planas: DesigualdadPlana[] = [];
  const suyas = lineas.flatMap((l, i): Seccion[] => {
    const plana = desigualdadPlana(l);
    if (!plana) return [];
    planas.push(plana);
    return [{ titulo: bloqueALatex([l]), color: css(colorCurva(estilos[i]?.color ?? i)), filas: filasDeLinea(l, plana) }];
  });
  if (planas.flatMap((p) => p.fronteras).length < 2) return suyas;
  const { vertices: todos, completos } = verticesComunes(planas), vertices = todos.slice(0, MAX_VERTICES);
  const faltan = !completos || todos.length > MAX_VERTICES;
  if (vertices.length === 0 && !faltan) return suyas;
  return [{
    prosa: planas.length > 1 ? T.vertices : T.verticesZona, color: null,
    filas: [
      ...vertices.map(({ v, dentro }): Fila => ({ rotulo: dentro ? T.incluido : T.noIncluido, valor: `${v.x.exacto && v.y.exacto ? "" : "\\approx "}\\left({${v.x.tex}},\\ {${v.y.tex}}\\right)` })),
      ...(faltan ? [{ rotulo: "", prosa: T.verticesParcial, apilada: true }] : []),
    ],
  }, ...suyas];
}
