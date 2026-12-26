import { comandosNoSoportados, compilarFuncion, evaluarConstante, exprALatex } from "../../CAS/api-legado";
import { parse } from "mathjs";
import type { EstiloLinea } from "../../engine/parsing/estiloLinea";
import type { LimitesVista } from "../../engine/contracts";
import { leerFuncionTaylor, leerLimite, leerSuma, normalizar, type LimiteEscrito, type SumaEscrita } from "../../engine/parsing/operadorCalculo";
import { sustituirParametros, type Parametro } from "../../engine/parsing/parametros";
import type { Marca } from "../../engine/scene/marcas";
import { calcularLimite, type ResultadoLimite, type ValorLimite } from "../../solver/limite";
import { limiteExacto } from "../../solver/limiteExacto";
import { calcularSuma, type ResultadoSuma } from "../../solver/sumatoria";
import { GRADO_MAXIMO, polinomioTaylor, type Coeficiente } from "../../solver/taylor";
import { decimalLatex, igualdadLatex, reconocerValor, valorLatex, type ValorCerrado } from "../../solver/valorExacto";
import type { ModoBloque } from "../contexto";
import { t } from "../../i18n";

export type ModoCalculo = "limit" | "sum" | "taylor";
export const esModoCalculo = (modo: ModoBloque): modo is ModoCalculo => modo === "limit" || modo === "sum" || modo === "taylor";

interface Velo { readonly etiqueta: string; readonly detalle: string }

/** Lo que un bloque de cálculo enseña: su fórmula, su resultado y lo que pinta en el plano. */
export interface Calculo {
  readonly velo: Velo | null;
  readonly operador: string;
  readonly resultado: string;
  readonly curvas: readonly string[];
  readonly estilos: readonly (EstiloLinea | null)[];
  readonly marcas: readonly Marca[];
  /** La vista de partida: un rectángulo, o el punto que conviene tener en el centro. */
  readonly vista: LimitesVista | { readonly x: number; readonly y: number } | null;
  readonly lineas: () => readonly string[];
}

const AZUL = 0, NARANJA = 1;

const velado = (velo: Velo, operador = ""): Calculo =>
  ({ velo, operador, resultado: operador, curvas: [], estilos: [], marcas: [], vista: null, lineas: () => [] });

const math = (tex: string): string => `$${tex}$`;
const numero = (v: unknown): number => (typeof v === "number" ? v : NaN);

/** Los nombres que el operador del bloque usa como variable, y que por tanto no son parámetros. */
export function reservadosCalculo(modo: ModoCalculo, source: string): ReadonlySet<string> {
  if (modo === "taylor") return new Set(["x", "y"]);
  const m = modo === "limit"
    ? /\\lim(?:\\limits|\s)*_\s*\{?\s*\\?([a-zA-Z]+)/.exec(source) ?? /^\s*\\?([a-zA-Z]+)\s*(?:\\to(?![a-zA-Z])|\\rightarrow|->|→)/m.exec(source)
    : /\\(?:sum|prod)(?:\\limits|\s)*(?:\^\s*(?:\{[^{}]*\}|\S)\s*)?_\s*\{?\s*\\?([a-zA-Z]+)\s*=/.exec(source);
  return new Set(m ? [m[1]] : []);
}

/** Los parámetros del bloque: los declarados, con el centro y el grado de _taylor aunque no se escriban. */
export function parametrosCalculo(modo: ModoCalculo, source: string, declarados: readonly Parametro[]): Parametro[] {
  if (modo === "sum") {
    const s = leerSuma(source);
    const enTope = (p: Parametro): boolean => !!s && [s.desde, s.hasta].some((x) => sustituirParametros(x, [p]) !== x);
    return declarados.map((p) => (Number.isInteger(p.valor) && enTope(p) ? { ...p, entero: true } : p));
  }
  if (modo === "limit") return [...declarados];
  const de = (nombre: string): Parametro | undefined => declarados.find((p) => p.nombre === nombre);
  const grado = (v: number): number => Math.max(0, Math.min(GRADO_MAXIMO, Math.round(v)));
  const n = de("n");
  return [
    ...declarados.filter((p) => p.nombre !== "n" && p.nombre !== "a"),
    de("a") ?? { nombre: "a", escrito: "a", valor: 0 },
    { nombre: "n", escrito: "n", valor: grado(n?.valor ?? 5), entero: true,
      rango: n?.rango ? [grado(n.rango[0]), grado(n.rango[1])] : [0, GRADO_MAXIMO] },
  ];
}

const CONSTANTES = new Set(["e", "pi", "tau", "phi", "Infinity"]);

/** Por qué no se puede calcular con `escrita`, o su forma normalizada. */
function leerExpresion(escrita: string, variable: string): { expr: string } | { velo: Velo } {
  const noSoportados = comandosNoSoportados(escrita);
  if (noSoportados.length > 0) return { velo: {
    etiqueta: noSoportados.length === 1 ? t().velo.simboloNoSoportado : t().velo.simbolosNoSoportados,
    detalle: t().velo.simboloDetalle(noSoportados.join(", ")),
  } };
  try {
    const expr = normalizar(escrita);
    const ajenos = new Set<string>();
    parse(expr).traverse((n, camino) => {
      const s = n as unknown as { type: string; name: string };
      if (s.type === "SymbolNode" && camino !== "fn" && s.name !== variable && !CONSTANTES.has(s.name)) ajenos.add(s.name);
    });
    if (ajenos.size > 0) return { velo: t().velo.simboloSinValor([...ajenos].join(", ")) };
    compilarFuncion(expr, variable)(1);
    return { expr };
  } catch { return { velo: { ...t().velo.expresionNoValida } }; }
}

function leerExtremo(escrito: string): number | null {
  const m = /^\s*([+-]?)\s*(?:\\infty|∞|Infinity)\s*$/.exec(escrito);
  return m ? (m[1] === "-" ? -Infinity : Infinity) : evaluarConstante(escrito);
}

function extremoLatex(escrito: string, valor: number): string {
  if (!Number.isFinite(valor)) return decimalLatex(valor);
  if (Number.isInteger(valor)) return String(valor);
  try { return exprALatex(normalizar(escrito)); } catch { return valorLatex(reconocerValor(valor)); }
}

/** Entre paréntesis si es una suma: sin ellos el operador solo alcanzaría al primer término. */
function agrupado(tex: string): string {
  let nivel = 0;
  for (let i = 0; i < tex.length; i++) {
    if ("({".includes(tex[i])) nivel++;
    else if (")}".includes(tex[i])) nivel--;
    else if (nivel === 0 && i > 0 && "+-".includes(tex[i])) return `\\left(${tex}\\right)`;
  }
  return tex;
}

// ── Límites ────────────────────────────────────────────────────────────────────────────

function textoLateral(v: ValorLimite): string {
  const T = t().limite;
  if (v.tipo === "finito") return math(v.tex ?? `\\approx ${decimalLatex(v.valor)}`);
  if (v.tipo === "infinito") return math(v.signo > 0 ? "+\\infty" : "-\\infty");
  return v.tipo === "oscila" ? T.oscila : v.tipo === "fuera" ? T.fuera : T.sinDeterminar;
}

/** Lo que quedó en decimal o sin decidir, con su forma exacta si se demuestra. */
function conFormaExacta(r: ResultadoLimite, expr: string, q: LimiteEscrito, a: number): ResultadoLimite {
  const v = r.valor, abierto = v.tipo === "indeterminado";
  if (!Number.isFinite(a) || !(abierto || (v.tipo === "finito" && v.tex === null))) return r;
  const exacto = limiteExacto(expr, q.variable, normalizar(q.punto), v.tipo === "finito" ? v.valor : null);
  if (!exacto) return r;
  const de = <T extends ResultadoLimite["valor"] | null>(l: T): T | ValorLimite => l?.tipo === "finito" ? (Math.abs(l.valor - exacto.valor) <= 1e-6 * Math.max(1, Math.abs(l.valor)) ? { ...l, ...exacto, estimado: false } : l) : l?.tipo === "indeterminado" && abierto ? { tipo: "finito", ...exacto, estimado: false } : l;
  return { valor: de(r.valor), izquierda: de(r.izquierda) as ValorLimite | null, derecha: de(r.derecha) as ValorLimite | null };
}

function describirLimite(source: string, pedidos: readonly (EstiloLinea | null)[]): Calculo {
  const q: LimiteEscrito | null = leerLimite(source);
  if (!q) return velado({ ...t().velo.sinLimite });
  const leida = leerExpresion(q.expresion, q.variable);
  if ("velo" in leida) return velado(leida.velo);
  const { expr } = leida, a = leerExtremo(q.punto);
  if (a === null || Number.isNaN(a)) return velado({ ...t().velo.sinLimite });
  const r = conFormaExacta(calcularLimite(expr, q.variable, a, q.lado), expr, q, a), v = r.valor;
  const punto = extremoLatex(q.punto, a), variable = exprALatex(q.variable);
  const signoLado = q.lado === 0 ? "" : `^{${q.lado > 0 ? "+" : "-"}}`;
  const cuerpo = exprALatex(expr);
  const operador = `\\lim_{${variable} \\to ${punto}${signoLado}} ${agrupado(cuerpo)}`;
  if (v.tipo === "fuera") return velado(t().velo.limiteFuera(Number.isFinite(a) ? `${q.variable} = ${Number(a.toPrecision(6))}` : a > 0 ? "∞" : "−∞"), operador);
  const resultado = v.tipo === "no-existe" ? `\\nexists\\, ${operador}`
    : v.tipo === "infinito" ? `${operador} = ${v.signo > 0 ? "\\infty" : "-\\infty"}`
    : v.tipo === "finito" ? `${operador} ${igualdadLatex(v)}` : `${operador} = \\;?`;

  const f = compilarFuncion(expr, q.variable);
  const fa = Number.isFinite(a) ? numero(f(a)) : NaN;
  const definida = Number.isFinite(fa);
  const marcas: Marca[] = [];
  let centroY = 0;
  if (Number.isFinite(a)) {
    marcas.push({ tipo: "vertical", x: a, rol: NARANJA });
    const alturas = new Set<number>();
    for (const l of v.tipo === "finito" ? [v] : [r.izquierda, r.derecha]) if (l?.tipo === "finito") alturas.add(l.valor);
    for (const y of alturas) marcas.push({ tipo: "punto", x: a, y, hueco: !definida || Math.abs(y - fa) > 1e-6 * Math.max(1, Math.abs(y)), rol: NARANJA });
    if (definida && !marcas.some((m) => m.tipo === "punto" && !m.hueco)) marcas.push({ tipo: "punto", x: a, y: fa, hueco: false, rol: AZUL });
    centroY = [...alturas][0] ?? 0;
  } else if (v.tipo === "finito") {
    marcas.push({ tipo: "horizontal", y: v.valor, rol: NARANJA });
    centroY = v.valor;
  }
  const cerca = (n: number): boolean => Math.abs(n) <= 5;
  const vista = Number.isFinite(a)
    ? cerca(a) && cerca(centroY) ? null : { x: a, y: centroY }
    : { x: Math.sign(a) * 10, y: cerca(centroY) ? 0 : centroY };

  const lineas = (): string[] => {
    const T = t().limite, ls: string[] = [], enA = `${variable} = ${punto}`;
    if (r.izquierda) ls.push(T.porIzquierda(textoLateral(r.izquierda)));
    if (r.derecha) ls.push(T.porDerecha(textoLateral(r.derecha)));
    if (v.tipo === "no-existe") ls.push([r.izquierda, r.derecha].some((l) => l?.tipo === "oscila") || !r.izquierda && !r.derecha ? T.noExisteOscila : T.noExiste);
    if (v.tipo === "indeterminado") ls.push(T.indeterminado);
    if (Number.isFinite(a) && v.tipo === "finito") {
      if (!definida) ls.push(T.evitable(math(enA)));
      else if (Math.abs(fa - v.valor) <= 1e-6 * Math.max(1, Math.abs(fa))) ls.push(q.lado === 0 ? T.continua(math(enA)) : T.coincide(math(enA)));
      else ls.push(T.valorDistinto(math(enA), math(valorLatex(reconocerValor(fa)))));
    }
    if (Number.isFinite(a) && [v, r.izquierda, r.derecha].some((l) => l?.tipo === "infinito")) ls.push(T.asintotaVertical(math(enA)));
    if (!Number.isFinite(a) && v.tipo === "finito") ls.push(T.asintotaHorizontal(math(`y = ${valorLatex(v)}`)));
    if ([v, r.izquierda, r.derecha].some((l) => l && "estimado" in l && l.estimado)) ls.push(T.estimado);
    return ls;
  };
  const curva = q.variable === "x" ? expr : renombrarVariable(expr, q.variable);
  return { velo: null, operador, resultado, curvas: [`y=${curva}`], estilos: pedidos.slice(0, 1), marcas, vista, lineas };
}

function renombrarVariable(expr: string, variable: string): string {
  return parse(expr).transform((n) => {
    const s = n as unknown as { type: string; name: string };
    return s.type === "SymbolNode" && s.name === variable ? parse("x") : n;
  }).toString();
}

// ── Sumas y productos ──────────────────────────────────────────────────────────────────

const TERMINOS_A_LA_VISTA = 20;

function vistaDeSuma(r: ResultadoSuma, desde: number, hasta: number): LimitesVista | null {
  const visibles = r.pasos.filter((p) => p.n <= desde + TERMINOS_A_LA_VISTA);
  if (visibles.length === 0) return null;
  const alturas = [0, ...visibles.flatMap((p) => [p.termino, p.parcial]), ...(r.valor.tipo === "finito" && !Number.isFinite(hasta) ? [r.valor.valor] : [])];
  const min = Math.min(...alturas), max = Math.max(...alturas);
  if (!Number.isFinite(max - min)) return null;
  const aire = (max - min || 2) * 0.12;
  return { domX: [desde - 1, visibles[visibles.length - 1].n + 1], domY: [min - aire, max + aire] };
}

function resultadoDeSuma(operador: string, q: SumaEscrita, r: ResultadoSuma, cuerpo: string): string {
  const v = r.valor;
  switch (v.tipo) {
    case "finito": return `${operador} ${igualdadLatex(v)}`;
    case "infinito": return `${operador} = ${v.signo > 0 ? "\\infty" : "-\\infty"}`;
    case "converge": return `${operador} \\in \\mathbb{R}`;
    case "diverge": return `\\nexists\\, \\lim_{N \\to \\infty} \\sum_{${exprALatex(q.variable)}=${extremoLatex(q.desde, leerExtremo(q.desde) ?? 0)}}^{N} ${cuerpo}`;
    default: return `${operador} = \\;?`;
  }
}

function describirSuma(source: string): Calculo {
  const q = leerSuma(source);
  if (!q) return velado({ ...t().velo.sinSuma });
  const leida = leerExpresion(q.termino, q.variable);
  if ("velo" in leida) return velado(leida.velo);
  const { expr } = leida, desde = leerExtremo(q.desde), hasta = leerExtremo(q.hasta);
  if (desde === null || hasta === null || !Number.isSafeInteger(desde) || !(hasta === Infinity || Number.isSafeInteger(hasta)))
    return velado({ ...t().velo.extremosSuma });
  const cuerpo = agrupado(exprALatex(expr));
  const operador = `\\${q.producto ? "prod" : "sum"}_{${exprALatex(q.variable)}=${desde}}^{${decimalLatexEntero(hasta)}} ${cuerpo}`;
  const r = calcularSuma(expr, q.variable, q.producto, desde, hasta);
  if (r.valor.tipo === "sin-termino") return velado(t().velo.terminoSinValor(`${q.variable} = ${r.valor.n}`), operador);
  const marcas: Marca[] = [];
  if (r.valor.tipo === "finito" && !Number.isFinite(hasta)) marcas.push({ tipo: "horizontal", y: r.valor.valor, rol: NARANJA });
  for (const p of r.pasos) marcas.push({ tipo: "tallo", x: p.n, y: p.termino, rol: AZUL }, { tipo: "punto", x: p.n, y: p.termino, hueco: false, rol: AZUL });
  for (const p of r.pasos) marcas.push({ tipo: "punto", x: p.n, y: p.parcial, hueco: false, rol: NARANJA });
  const lineas = (): string[] => {
    const T = t().suma, ls: string[] = [], v = r.valor;
    if (!Number.isFinite(hasta)) {
      if (v.tipo === "finito") ls.push(T.converge);
      else if (v.tipo === "converge") ls.push(T.convergeSinValor);
      else ls.push(v.tipo === "indeterminado" ? T.indeterminada : T.diverge);
      if (r.criterio) ls.push(T.criterio(T.criterios[r.criterio]));
      for (const n of [10, 100]) {
        const p = r.pasos.find((paso) => paso.n === n);
        if (p) ls.push(T.parcial(n, math(decimalLatex(p.parcial))));
      }
    } else if (v.tipo === "indeterminado") ls.push(T.indeterminada);
    else ls.push(T.terminos(Math.max(0, hasta - desde + 1)));
    ls.push(q.producto ? T.leyendaProducto : T.leyenda);
    return ls;
  };
  return { velo: null, operador, resultado: resultadoDeSuma(operador, q, r, cuerpo), curvas: [], estilos: [], marcas,
    vista: vistaDeSuma(r, desde, hasta), lineas };
}

const decimalLatexEntero = (v: number): string => (Number.isFinite(v) ? String(v) : "\\infty");

// ── Polinomio de Taylor ────────────────────────────────────────────────────────────────

/** El número escrito sin notación científica, que el lector de fórmulas partiría en `1·e − 9`. */
const decimalPlano = (v: number): string =>
  v === 0 || Number.isInteger(v) ? String(v) : v.toFixed(Math.min(100, Math.max(0, 17 - Math.floor(Math.log10(Math.abs(v))))));

const fuenteCoeficiente = (c: Coeficiente): string =>
  c.exacto ? `(${c.exacto.n}/${c.exacto.d})` : `(${decimalPlano(c.valor)})`;

function baseLatex(a: ValorCerrado): string {
  if (a.valor === 0) return "x";
  const tex = valorLatex(a);
  return `\\left(x${tex.startsWith("-") ? `+${tex.slice(1)}` : `-${tex}`}\\right)`;
}

function terminoLatex(c: Coeficiente, k: number, base: string): string {
  const tex = valorLatex(c);
  if (k === 0) return tex;
  const potencia = k === 1 ? base : `${base}^{${k}}`;
  if (tex === "1" || tex === "-1") return `${tex.slice(0, -1)}${potencia}`;
  return `${tex}${/\\ln|\d$/.test(tex) && base !== "x" || tex.includes("\\ln") ? "\\," : ""}${potencia}`;
}

function polinomioLatex(coeficientes: readonly Coeficiente[], base: string): string {
  const terminos = coeficientes.flatMap((c, k) => (c.valor === 0 ? [] : [terminoLatex(c, k, base)]));
  return terminos.length ? terminos.reduce((s, x) => (x.startsWith("-") ? `${s}${x}` : `${s}+${x}`)) : "0";
}

function describirTaylor(source: string, pedidos: readonly (EstiloLinea | null)[], valores: ReadonlyMap<string, number>): Calculo {
  const escrita = leerFuncionTaylor(source);
  if (!escrita) return velado({ ...t().velo.sinTaylor });
  const leida = leerExpresion(escrita, "x");
  if ("velo" in leida) return velado(leida.velo);
  const { expr } = leida, a = reconocerValor(valores.get("a") ?? 0), n = valores.get("n") ?? 5;
  const operador = `f\\left(x\\right) = ${exprALatex(expr)}`;
  const T = polinomioTaylor(expr, "x", a.valor, n);
  if (!T) return velado(t().velo.sinDesarrollo(`a = ${Number(a.valor.toPrecision(6))}`), operador);
  const base = baseLatex(a);
  const fuente = T.coeficientes.map((c, k) => k === 0 ? fuenteCoeficiente(c) : `${fuenteCoeficiente(c)}*(x-(${decimalPlano(a.valor)}))^${k}`)
    .filter((_, k) => T.coeficientes[k].valor !== 0).join("+") || "0";
  const fa = T.coeficientes[0].valor;
  const lineas = (): string[] => {
    const S = t().taylor;
    return [
      S.centro(math(`a = ${valorLatex(a)}`), math(`f\\left(a\\right) = ${valorLatex(T.coeficientes[0])}`)),
      ...(T.siguiente ? [S.siguiente(math(terminoLatex(T.siguiente.coeficiente, T.siguiente.grado, base)))] : []),
      ...(pedidos[0]?.color === undefined ? [S.leyenda] : []),
    ];
  };
  return {
    velo: null, operador, resultado: `T_{${n}}\\left(x\\right) = ${polinomioLatex(T.coeficientes, base)}`,
    curvas: [`y=${expr}`, `y=${fuente}`],
    estilos: [pedidos[0] ?? null, { trazo: "dashed", color: NARANJA }],
    marcas: [{ tipo: "punto", x: a.valor, y: fa, hueco: false, rol: NARANJA }],
    vista: Math.abs(a.valor) <= 5 && Math.abs(fa) <= 5 ? null : { x: a.valor, y: fa },
    lineas,
  };
}

/** `source`, con los parámetros sustituidos y sin sufijos de estilo. */
export function describirCalculo(
  modo: ModoCalculo, source: string, estilos: readonly (EstiloLinea | null)[], valores: ReadonlyMap<string, number>,
): Calculo {
  return modo === "limit" ? describirLimite(source, estilos)
    : modo === "sum" ? describirSuma(source) : describirTaylor(source, estilos, valores);
}
