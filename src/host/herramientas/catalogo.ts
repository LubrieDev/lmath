// Las herramientas del menú de ajustes, sin interfaz: qué piden y qué escriben en la nota.

import { leerContorno, NIVELES_POR_DEFECTO } from "../../contorno/lectura";
import { derivarExpr, integrarExpr } from "../../CAS/api-legado";
import { areaDefinida } from "../../engine/analysis/areaBajoRama";
import { leerDatos } from "../../engine/parsing/datos";
import { pedidoDe, pideConica, separarDirectivas } from "../../engine/parsing/directivas";
import { separarEstilosLinea } from "../../engine/parsing/estiloLinea";
import { separarRestriccion } from "../../engine/parsing/restriccionDominio";
import { construir } from "../../geometria/construccion";
import { crearLector } from "../../geometria/lector";
import type { NombreCuadrica } from "../../desarrollo/contratos";
import type { NombreSolido } from "../../espacio/contratos";
import type { ClaseArco, ClaseCuadrilatero, ClaseDatoRegular, ClaseTransformacion } from "../../geometria/contratos";
import { leerGeo } from "../../geometria/lectura";
import { ESCRITURA } from "../../geometria/resolverPoligono";
import { TRANSFORMACIONES } from "../../geometria/edicionTransformacion";
import { lineaDe, type Anadido } from "../../complejos/edicion";
import { leerComplejos } from "../../complejos/lectura";
import { lineaDe as lineaDeMatriz, type Anadido as OperacionMatriz } from "../../matrices/edicion";
import { leerMatrices } from "../../matrices/lectura";
import { PALABRAS, conAccion, nombreLetra } from "../../cuaderno/lineas";
import { leer, letrasDe, porIncognita } from "../../expresiones/arbol";
import { simboloLatex } from "../../expresiones/escribir";
import { leerEdo } from "../../diferenciales/lectura";
import { leerSucesiones } from "../../sucesiones/lectura";
import { parsearBloqueVector } from "../../vector/bloqueVector";
import { camposDeBloque } from "../../vector/campo";
import { esDegenerada, leerConica, type ClaseConica } from "../../solver/conica";
import { curvaExplicita } from "../../solver/puntosCurva";
import { rectaLatex, tangenteEn } from "../../solver/tangente";
import { GRADO_MAXIMO, polinomioTaylor } from "../../solver/taylor";
import { reconocerValor, valorLatex } from "../../solver/valorExacto";
import { clasificarBloque } from "../analysis/clasificacion";
import { esDesigualdad } from "../analysis/desigualdadesPlano";
import { alternarMarca, anadirCurvas, anadirTangente, ecuacionesDe, fijarArea, fijarElementosConica, lineaDeCurva } from "../edicionFuente";
import type { SeccionLeida } from "../reescrituraBloque";
import { esFalla, leerLinea } from "../../cuaderno/lineas";
import type { NombreIcono } from "../ui/iconos";
import { aplicar3D, herramientas3D, type Grupo3D, type IdHerramienta3D } from "./catalogo3d";
import {
  curvasEscritas, declaracionesDe, enLatex, enVariable, escribirFuncion, leerFuncion, ponerParametros, valorDe, type FuncionBloque,
} from "./funcion";

export type Rotulo =
  | "desde" | "hasta" | "punto" | "centro" | "grado" | "orden" | "ecuacion" | "termino" | "constante"
  | "escala" | "horizontal" | "vertical" | "eje" | "lado" | "tipo" | "riemann" | "rectangulos" | "angulo" | "vector" | "radio" | "datos" | "lados" | "razon" | "suma" | "desigualdad" | "numero" | "indice" | "matriz" | "base" | "arista" | "integrando" | "region" | "letra";
export type OpcionCampo = { readonly valor: string; readonly texto?: string; readonly metodo?: "left" | "right" | "midpoint" | "trapezoid";
  readonly figura?: ClaseCuadrilatero; readonly medida?: ClaseDatoRegular; readonly arco?: ClaseArco; readonly transformacion?: ClaseTransformacion; readonly conica?: ClaseConica;
  readonly cuadrica?: NombreCuadrica; readonly solido?: NombreSolido };
export interface Campo {
  readonly id: string;
  readonly rotulo: Rotulo;
  readonly inicial: string;
  readonly opciones?: readonly OpcionCampo[];
  /** Solo se pide cuando otro campo vale algo distinto de vacío. */
  readonly si?: string;
  /** Mientras no se toque, sigue a lo elegido en otro campo. */
  readonly segun?: { readonly campo: string; readonly valores: Readonly<Record<string, string>> };
  /** Otro rótulo mientras otro campo valga `valor`. */
  readonly rotuloSi?: { readonly campo: string; readonly valor: string; readonly rotulo: Rotulo };
}

export type HerramientaAlgebra = "simplificar" | "factorizar" | "despejar";
export type IdHerramienta =
  | "area" | "tangente" | "normal" | "secante" | "raices" | "extremos" | "derivada" | "primitiva" | "taylor"
  | "inversa" | "transformar" | "reflejar" | "media" | "otra"
  | "nuevaIntegral" | "nuevaDerivada" | "nuevoLimite" | "nuevoTaylor" | "revolucion"
  | "graph" | "system" | "sum" | "trig" | "vector" | "campo" | "graph3d" | "contorno" | "geoTriangulo" | "geoDatos" | "geoCirculo" | "geoPoligono" | "geoCuadrilatero" | "geoSector" | "geoTangentes" | "geoTransformar" | "geoComparar" | "geoTales" | "geoAngulo" | "geoAngulos" | "conica" | "marcarConica" | "ajustarDatos" | "region" | "inecuacion" | "sombrear" | "complejo" | "raicesComplejas" | "matriz" | "sistemaLineal" | "sucesion" | "edo" | "algebra" | "algoritmo" | "tensor" | HerramientaAlgebra;
export type GrupoHerramienta = "curva" | "funcion" | "bloque" | Grupo3D;

export interface ContextoHerramienta {
  readonly modo: string;
  readonly source: string;
  readonly dominio: readonly [number, number];
  /** La curva del plano sobre la que se trabaja; sin ella, la del bloque. */
  readonly curva?: number;
}
export type Resultado = { readonly source: string } | { readonly bloque: SeccionLeida };
export type Valores = Readonly<Record<string, string>>;

export interface Herramienta {
  readonly id: IdHerramienta;
  readonly grupo: GrupoHerramienta;
  readonly icono: NombreIcono;
  readonly campos: readonly Campo[];
  readonly aplicar: (v: Valores, c: ContextoHerramienta, f: FuncionBloque) => Resultado | null;
  /** Se enciende y se apaga, sin pedir nada. */
  readonly puesta?: (source: string, curva: number) => boolean;
}

const campo = (id: string, rotulo: Rotulo, inicial: string, opciones?: readonly (string | OpcionCampo)[], si?: string): Campo =>
  ({ id, rotulo, inicial, ...(opciones ? { opciones: opciones.map((o) => typeof o === "string" ? { valor: o } : o) } : {}), ...(si ? { si } : {}) });

const plot = (c: ContextoHerramienta, derecha: string | null): Resultado | null =>
  derecha === null ? null : { source: anadirCurvas(c.source, [`y = ${derecha}`]) };
/** Un bloque de complejos que se lee sin errores, o nada. */
const comprobado = (cabecera: string, ...lineas: readonly string[]): Resultado | null => leerComplejos(lineas.join("\n")).error ? null : bloque(cabecera, ...lineas);
const comprobadas = (...lineas: readonly string[]): Resultado | null => leerMatrices(lineas.join("\n")).error ? null : bloque("_matrix", ...lineas);
const bloque = (cabecera: string, ...lineas: readonly string[]): Resultado => ({ bloque: { cabecera, source: lineas.join("\n") } });
const EJEMPLOS_SUCESION = {
  explicita: "a_n = \\frac{2n+1}{n+3}", recurrente: "a_1 = 1, a_{n+1} = \\frac{a_n}{2} + 1", arithmetic: "a_1 = 3, d = 4", geometric: "a_1 = 2, r = 3", lista: "2, 5, 8, ...",
} as const;
const DATOS_CONICA: Readonly<Record<ClaseConica, string>> = { circunferencia: "r = 3", elipse: "a = 5, b = 3", parabola: "p = 1", hiperbola: "a = 3, b = 2" };
const CONICAS = Object.keys(DATOS_CONICA) as ClaseConica[];

/** La ecuación canónica con esos datos; `centro` es el vértice de una parábola. */
function ecuacionConica(clase: ClaseConica, centro: string, datos: string, vertical: boolean): string | null {
  const xy = /^\(\s*([^,;]+?)\s*[,;]\s*([^,;]+?)\s*\)$/.exec(centro);
  const leidos = new Map(datos.split(/[,;]/).map((d) => d.split("=").map((s) => s.trim()) as [string, string]));
  const pedidos = clase === "circunferencia" ? ["r"] : clase === "parabola" ? ["p"] : ["a", "b"];
  if (!xy || leidos.size !== pedidos.length || pedidos.some((k) => !leidos.get(k))) return null;
  const corrido = (l: string, k: string): string => k === "0" ? l : k.startsWith("-") ? `(${l} + ${k.slice(1)})` : `(${l} - ${k})`;
  const x = corrido("x", xy[1]), y = corrido("y", xy[2]), [focal, otro] = vertical ? [y, x] : [x, y];
  const sobre = (l: string, k: string): string => `\\frac{${l}^2}{${/^\d+$/.test(k) ? Number(k) ** 2 : `(${k})^2`}}`;
  const [a, b] = pedidos.map((k) => leidos.get(k)!);
  const ec = clase === "circunferencia" ? `${x}^2 + ${y}^2 = ${/^\d+$/.test(a) ? Number(a) ** 2 : `(${a})^2`}`
    : clase === "parabola" ? `${otro}^2 = ${/^-?\d+$/.test(a) ? 4 * Number(a) : `4(${a})`}${focal}`
      : `${sobre(focal, a)} ${clase === "elipse" ? "+" : "-"} ${sobre(otro, b)} = 1`;
  const leida = leerConica(ec);
  return leida && !esDegenerada(leida) ? ec : null;
}
const DATOS_TRANSFORMACION: Readonly<Record<ClaseTransformacion, { readonly orden: string; readonly datos: string }>> = {
  traslacion: { orden: "translate", datos: "(4, 1)" }, giro: { orden: "rotate", datos: "O, 90°" }, axial: { orden: "reflect", datos: "y" },
  central: { orden: "reflect", datos: "O" }, homotecia: { orden: "dilate", datos: "O, 2" },
};
function bloqueGeo(...lineas: readonly string[]): Resultado | null {
  const { declaraciones, error } = leerGeo(lineas.join("\n"));
  const f = error ? null : construir(declaraciones, crearLector((s) => s));
  return !f || f.error || f.avisos.has("sinTangente") ? null : bloque("_geo", ...lineas);
}
const cerrado = (v: number): string => valorLatex(reconocerValor(Math.abs(v) < 1e-13 ? 0 : v));

function intervalo(v: Valores, f: FuncionBloque): [number, number] | null {
  const a = valorDe(v.a, f.poner), b = valorDe(v.b, f.poner);
  return a === null || b === null || a === b ? null : [a, b];
}

function recta(c: ContextoHerramienta, f: FuncionBloque, m: number, x: number, y: number): Resultado | null {
  const b = y - m * x;
  return plot(c, escribirFuncion([
    rectaLatex(reconocerValor(m), reconocerValor(Math.abs(b) < 1e-12 ? 0 : b)),
    `${Number(m.toPrecision(10))}x + ${Number(b.toPrecision(10))}`,
  ], (t) => m * t + b, f.poner, c.dominio));
}

function derivadaDe(expr: string, orden: number): string | null {
  let d: string | null = expr;
  for (let i = 0; i < orden && d !== null; i++) d = derivarExpr(d);
  return d;
}

function primitiva(c: ContextoHerramienta, f: FuncionBloque, constante: string): Resultado | null {
  if (valorDe(constante, f.poner) === null) return null;
  const mas = (tex: string | null): string | null => tex === null || constante === "0" ? tex
    : /^[-+]/.test(constante) ? `${tex} ${constante}` : `${tex} + ${constante}`;
  const h = 1e-5 * (c.dominio[1] - c.dominio[0]);
  return plot(c, escribirFuncion([mas(enLatex(integrarExpr(f.expr))), mas(enLatex(integrarExpr(f.exprValor)))],
    f.curva.f, f.poner, c.dominio, (F) => (x) => (F(x + h) - F(x - h)) / (2 * h)));
}

function polinomio(c: ContextoHerramienta, f: FuncionBloque, v: Valores): Resultado | null {
  const a = valorDe(v.a, f.poner), n = valorDe(v.n, f.poner);
  if (a === null || n === null || !Number.isInteger(n) || n < 0 || n > GRADO_MAXIMO) return null;
  const T = polinomioTaylor(f.exprValor, "x", a, n);
  if (!T) return null;
  const base = a === 0 ? "x" : `\\left(x ${a < 0 ? "+" : "-"} ${cerrado(Math.abs(a))}\\right)`;
  const escribir = (numero: (k: number) => string): string => T.coeficientes.map(({ valor }, k) => {
    if (valor === 0) return "";
    const potencia = k === 0 ? "" : k === 1 ? base : `${base}^{${k}}`, abs = numero(k);
    return `${valor < 0 ? "-" : "+"} ${potencia && abs === "1" ? "" : abs}${potencia}`;
  }).filter((s) => s).join(" ").replace(/^\+ /, "").replace(/^- /, "-") || "0";
  return plot(c, escribirFuncion([
    escribir((k) => cerrado(Math.abs(T.coeficientes[k].valor))),
    escribir((k) => String(Number(Math.abs(T.coeficientes[k].valor).toPrecision(12)))),
  ], (x) => T.coeficientes.reduceRight((s, { valor }) => s * (x - a) + valor, 0), f.poner, c.dominio));
}

function transformada(c: ContextoHerramienta, f: FuncionBloque, v: Valores): Resultado | null {
  const [a, h, k] = [v.a, v.h, v.k].map((s) => valorDe(s, f.poner));
  if (a === null || h === null || k === null || a === 0) return null;
  const armar = (expr: string, nombre: (s: string) => string): string => {
    const dentro = h === 0 ? expr : enVariable(expr, `x-(${nombre(v.h)})`);
    const escalada = a === 1 ? dentro : a === -1 ? `-(${dentro})` : `(${nombre(v.a)})*(${dentro})`;
    return k === 0 ? escalada : `${escalada}+(${nombre(v.k)})`;
  };
  return plot(c, escribirFuncion([
    enLatex(armar(f.expr, (s) => s)), enLatex(armar(f.exprValor, (s) => String(valorDe(s, f.poner)))),
  ], (x) => a * f.curva.f(x - h) + k, f.poner, c.dominio));
}

function reflejada(c: ContextoHerramienta, f: FuncionBloque, eje: string): Resultado | null {
  const armar = (expr: string): string => {
    const dentro = eje === "x" ? expr : enVariable(expr, "-x");
    return eje === "y" ? dentro : `-(${dentro})`;
  };
  const signo = eje === "y" ? 1 : -1, lado = eje === "x" ? 1 : -1;
  return plot(c, escribirFuncion([enLatex(armar(f.expr)), enLatex(armar(f.exprValor))],
    (x) => signo * f.curva.f(lado * x), f.poner, c.dominio));
}

function inversa(c: ContextoHerramienta, f: FuncionBloque): Resultado | null {
  if (f.acotada) return null;
  for (const expr of [f.expr, f.exprValor]) {
    const enX = enLatex(expr), enY = enLatex(expr.replace(/\bx\b/g, "y"));
    if (enX && enY && escribirFuncion([enX], f.curva.f, f.poner, c.dominio)) return { source: anadirCurvas(c.source, [`x = ${enY}`]) };
  }
  return null;
}

function valorMedio(c: ContextoHerramienta, f: FuncionBloque, v: Valores): Resultado | null {
  const i = intervalo(v, f);
  if (!i) return null;
  const [a, b] = [Math.min(...i), Math.max(...i)], r = areaDefinida({ eval: f.curva.f }, a, b);
  if (r.tipo !== "valor" || !Number.isFinite(r.valor)) return null;
  const [desde, hasta] = i[0] < i[1] ? [v.a, v.b] : [v.b, v.a];
  const dominio = ` {${desde} \\leq x \\leq ${hasta}}`;
  if (!separarRestriccion(f.poner(`y = 1${dominio}`)).restriccion) return null;
  return { source: anadirCurvas(fijarArea(c.source, { a: desde, b: hasta }, c.curva), [`y = ${cerrado(r.valor / (b - a))}${dominio} [dashed]`]) };
}

/** La curva pasa a ser la frontera de su propia desigualdad; estilo y dominio se quedan donde estaban. */
function sombreada(c: ContextoHerramienta, f: FuncionBloque, signo: string): Resultado | null {
  const lineas = c.source.split(/\r?\n/), { curva = 1 } = c;
  const i = curva === 1 ? lineas.findIndex((l) => l.includes(f.tex)) : lineaDeCurva(c.source, curva) ?? -1;
  if (c.modo !== "graph" || !lineas[i]?.includes(f.tex)) return null;
  const linea = `y ${signo} ${lineas[i].slice(lineas[i].indexOf(f.tex))}`;
  return esDesigualdad(separarEstilosLinea(linea).source)
    ? { source: lineas.map((l, k) => k !== i ? l : curva === 1 ? linea : `plot: ${linea}`).join("\n") } : null;
}

function revolucion(f: FuncionBloque, v: Valores): Resultado | null {
  const i = intervalo(v, f), enU = enLatex(f.expr.replace(/\bx\b/g, "u"));
  if (!i || !enU) return null;
  const [desde, hasta] = i[0] < i[1] ? [v.a, v.b] : [v.b, v.a], radio = `\\left(${enU}\\right)`;
  const punto = v.eje === "x" ? `(u, ${radio}\\cos v, ${radio}\\sin v)` : `(u\\cos v, u\\sin v, ${enU})`;
  const linea = `${punto} {${desde} \\leq u \\leq ${hasta}}`;
  return bloque("_graph3d", linea, ...declaracionesDe(f, linea));
}

const marcasDe = (source: string, curva = 1) => pedidoDe(separarDirectivas(source).directivas, curva).marcas;

const EJES = ["x", "y"], NUMERO_A_B = [campo("a", "desde", "0"), campo("b", "hasta", "1")];

export const HERRAMIENTAS: readonly Herramienta[] = [
  { id: "area", grupo: "curva", icono: "area", campos: NUMERO_A_B,
    aplicar: (v, c, f) => intervalo(v, f) && { source: fijarArea(c.source, { a: v.a, b: v.b }, c.curva) } },
  { id: "tangente", grupo: "curva", icono: "derivative", campos: [campo("a", "punto", "1")],
    aplicar: (v, c, f) => {
      const a = valorDe(v.a, f.poner);
      return a !== null && tangenteEn(f.exprValor, a) ? { source: anadirTangente(c.source, v.a, c.curva) } : null;
    } },
  { id: "normal", grupo: "curva", icono: "normal_line", campos: [campo("a", "punto", "1")],
    aplicar: (v, c, f) => {
      const a = valorDe(v.a, f.poner), T = a === null ? null : tangenteEn(f.exprValor, a);
      if (a === null || !T) return null;
      return Math.abs(T.pendiente) < 1e-12 ? { source: anadirCurvas(c.source, [`x = ${v.a}`]) } : recta(c, f, -1 / T.pendiente, a, T.fa);
    } },
  { id: "secante", grupo: "curva", icono: "secant", campos: NUMERO_A_B,
    aplicar: (v, c, f) => {
      const i = intervalo(v, f);
      if (!i) return null;
      const [ya, yb] = i.map(f.curva.f);
      return Number.isFinite(ya + yb) ? recta(c, f, (yb - ya) / (i[1] - i[0]), i[0], ya) : null;
    } },
  { id: "raices", grupo: "curva", icono: "roots", campos: [], puesta: (s, n) => marcasDe(s, n).has("roots"),
    aplicar: (_, c) => ({ source: alternarMarca(c.source, "roots", c.curva) }) },
  { id: "extremos", grupo: "curva", icono: "extrema", campos: [], puesta: (s, n) => marcasDe(s, n).has("extrema"),
    aplicar: (_, c) => ({ source: alternarMarca(c.source, "extrema", c.curva) }) },
  { id: "derivada", grupo: "curva", icono: "derivative_prime", campos: [campo("n", "orden", "1", ["1", "2", "3"])],
    aplicar: (v, c, f) => {
      const n = Number(v.n), valor = derivadaDe(f.exprValor, n), real = valor === null ? null : curvaExplicita(valor, null);
      if (!real) return null;
      return plot(c, escribirFuncion([enLatex(derivadaDe(f.expr, n)), enLatex(valor)],
        (x) => Number.isFinite(f.curva.f(x)) ? real.f(x) : NaN, f.poner, c.dominio));
    } },
  { id: "primitiva", grupo: "curva", icono: "antiderivative", campos: [campo("c", "constante", "0")],
    aplicar: (v, c, f) => primitiva(c, f, v.c) },
  { id: "taylor", grupo: "curva", icono: "taylor", campos: [campo("a", "centro", "0"), campo("n", "grado", "3")],
    aplicar: (v, c, f) => polinomio(c, f, v) },
  { id: "inversa", grupo: "curva", icono: "inverse_function", campos: [], aplicar: (_, c, f) => inversa(c, f) },
  { id: "transformar", grupo: "curva", icono: "transform_curve",
    campos: [campo("a", "escala", "1"), campo("h", "horizontal", "1"), campo("k", "vertical", "0")],
    aplicar: (v, c, f) => transformada(c, f, v) },
  { id: "reflejar", grupo: "curva", icono: "reflect", campos: [campo("eje", "eje", "x", [...EJES, { valor: "o", texto: "(0, 0)" }])],
    aplicar: (v, c, f) => reflejada(c, f, v.eje) },
  { id: "media", grupo: "curva", icono: "mean_value", campos: NUMERO_A_B, aplicar: (v, c, f) => valorMedio(c, f, v) },
  { id: "sombrear", grupo: "curva", icono: "inequality_region",
    campos: [campo("s", "desigualdad", "<", [{ valor: "<", texto: "y <" }, { valor: "\\leq", texto: "y ≤" }, { valor: "\\geq", texto: "y ≥" }, { valor: ">", texto: "y >" }])],
    aplicar: (v, c, f) => sombreada(c, f, v.s) },

  { id: "nuevaIntegral", grupo: "funcion", icono: "integral",
    campos: [...NUMERO_A_B, campo("metodo", "riemann", "", [{ valor: "", texto: "—" },
      { valor: "left", metodo: "left" }, { valor: "right", metodo: "right" }, { valor: "mid", metodo: "midpoint" },
      { valor: "trapezoid", metodo: "trapezoid" }]), campo("n", "rectangulos", "8", undefined, "metodo")],
    aplicar: (v, _, f) => {
      const n = v.metodo ? valorDe(v.n, f.poner) : 1;
      if (!intervalo(v, f) || n === null || !Number.isInteger(n) || n < 1) return null;
      const linea = `\\int_{${v.a}}^{${v.b}} ${f.tex} \\, dx`;
      return bloque("_integral", linea, ...(v.metodo ? [`riemann: ${v.n}, ${v.metodo}`] : []), ...declaracionesDe(f, linea + (v.metodo ? ` ${v.n}` : "")));
    } },
  { id: "nuevaDerivada", grupo: "funcion", icono: "derivative_prime", campos: [],
    aplicar: (_, __, f) => bloque("_derivate", f.tex, ...declaracionesDe(f, f.tex)) },
  { id: "nuevoLimite", grupo: "funcion", icono: "limit",
    campos: [campo("a", "punto", "0"), campo("lado", "lado", "", [{ valor: "-", texto: "x → a⁻" }, { valor: "", texto: "x → a" }, { valor: "+", texto: "x → a⁺" }])],
    aplicar: (v, _, f) => {
      const infinito = /^[-+]?\s*(?:\\infty|∞)$/.test(v.a);
      if (!infinito && valorDe(v.a, f.poner) === null) return null;
      const linea = `\\lim_{x \\to ${v.a}${v.lado && !infinito ? `^{${v.lado}}` : ""}} ${f.tex}`;
      return bloque("_limit", linea, ...declaracionesDe(f, `${f.tex} ${v.a}`));
    } },
  { id: "nuevoTaylor", grupo: "funcion", icono: "taylor", campos: [campo("a", "centro", "0"), campo("n", "grado", "5")],
    aplicar: (v, _, f) => {
      const a = valorDe(v.a, f.poner), n = valorDe(v.n, f.poner);
      if (a === null || n === null || !Number.isInteger(n) || n < 0 || n > GRADO_MAXIMO) return null;
      return bloque("_taylor", f.tex, `a = ${v.a}`, `n = ${v.n}`, ...declaracionesDe(f, f.tex));
    } },
  { id: "revolucion", grupo: "funcion", icono: "solid_revolution", campos: [...NUMERO_A_B, campo("eje", "eje", "x", EJES)],
    aplicar: (v, _, f) => revolucion(f, v) },
];

const conDesigualdades = (lineas: readonly string[]): Resultado | null =>
  lineas.length > 0 && lineas.every(esDesigualdad) && !clasificarBloque(lineas, { sistema: false, derivada: false, integral: false }, lineas.join("\n"))
    ? bloque("_graph", ...lineas) : null;

const CUADRILATEROS = Object.keys(ESCRITURA) as ClaseCuadrilatero[];

const NUEVOS: readonly (Omit<Herramienta, "grupo" | "aplicar"> & { readonly aplicar: (v: Valores) => Resultado | null })[] = [
  { id: "graph", icono: "plane", campos: [campo("f", "ecuacion", "y = \\sin x")], aplicar: (v) => bloque("_graph", v.f) },
  { id: "conica", icono: "conic",
    campos: [campo("tipo", "tipo", "elipse", CONICAS.map((c) => ({ valor: c, conica: c }))), campo("c", "centro", "(0, 0)"),
      { ...campo("d", "datos", DATOS_CONICA.elipse), segun: { campo: "tipo", valores: DATOS_CONICA } },
      { ...campo("e", "eje", "x", ["x", "y"]), segun: { campo: "tipo", valores: { circunferencia: "x", elipse: "x", parabola: "y", hiperbola: "x" } } }],
    aplicar: (v) => { const ec = ecuacionConica(v.tipo as ClaseConica, v.c, v.d, v.e === "y"); return ec === null ? null : bloque("_graph", ec, "mark: conic"); } },
  { id: "ajustarDatos", icono: "regression",
    campos: [campo("d", "datos", "(0, 2), (1, 3), (2, 5), (3, 6), (4, 9)")],
    aplicar: (v) => leerDatos(v.d, [])?.length ? bloque("_graph", `data: ${v.d}`, "fit: auto") : null },
  { id: "region", icono: "inequality_region",
    campos: [campo("f", "desigualdad", "y \\leq x + 2"), campo("g", "desigualdad", "y > x^2")],
    aplicar: (v) => conDesigualdades([v.f, v.g].filter((s) => s.trim())) },
  { id: "inecuacion", icono: "inequality", campos: [campo("f", "desigualdad", "x^2 - x - 6 \\leq 0")], aplicar: (v) => conDesigualdades([v.f]) },
  { id: "system", icono: "system", campos: [campo("f", "ecuacion", "y = x^2"), campo("g", "ecuacion", "y = x + 2")],
    aplicar: (v) => v.g ? bloque("_system", v.f, v.g) : null },
  { id: "sum", icono: "sum", campos: [campo("tipo", "tipo", "sum", [{ valor: "sum", texto: "Σ" }, { valor: "prod", texto: "Π" }]),
    campo("f", "termino", "\\frac{1}{n^2}"), campo("a", "desde", "1"), campo("b", "hasta", "\\infty")],
    aplicar: (v) => v.a && v.b ? bloque("_sum", `\\${v.tipo}_{n=${v.a}}^{${v.b}} ${v.f}`) : null },
  { id: "trig", icono: "unit_circle", campos: [campo("f", "angulo", "30°")], aplicar: (v) => bloque("_trig", `α = ${v.f}`) },
  { id: "vector", icono: "vector", campos: [campo("f", "vector", "(3, 2)"), campo("g", "vector", "(1, -1)")],
    aplicar: (v) => bloque("_vector", `v = ${v.f}`, ...(v.g ? [`w = ${v.g}`] : [])) },
  { id: "campo", icono: "vector_field", campos: [campo("f", "vector", "(-y, x)"), campo("g", "punto", "(1, 0)")],
    aplicar: (v) => {
      const lineas = [`F(x, y) = ${v.f}`, ...(v.g ? [`P = ${v.g}`] : [])];
      return camposDeBloque(parsearBloqueVector(lineas.join("\n"))).length ? bloque("_vector", ...lineas) : null;
    } },
  { id: "complejo", icono: "complex_plane", campos: [campo("z", "numero", "3 + 2i"), campo("w", "numero", "1 - i"), campo("op", "tipo", "+", [
    { valor: "", texto: "z, w" }, { valor: "+", texto: "z + w" }, { valor: "-", texto: "z − w" }, { valor: "*", texto: "z · w" }, { valor: "/", texto: "z / w" }])],
    aplicar: (v) => v.z ? comprobado("_complex", `z = ${v.z}`, ...(v.w ? [`w = ${v.w}`, ...(v.op ? [lineaDe(v.op as Anadido, "z", "w")] : [])] : [])) : null },
  { id: "raicesComplejas", icono: "indexed_root", campos: [campo("n", "indice", "5"), campo("z", "numero", "32")],
    aplicar: (v) => comprobado("_complex", `roots ${v.n}: ${v.z}`) },
  { id: "sucesion", icono: "series", campos: [
    campo("forma", "tipo", "explicita", [{ valor: "explicita", texto: "aₙ = f(n)" }, { valor: "recurrente", texto: "aₙ₊₁ = f(aₙ)" }, { valor: "arithmetic", texto: "a, a + d, …" }, { valor: "geometric", texto: "a, a·r, …" }, { valor: "lista", texto: "2, 5, 8, …" }]),
    { ...campo("datos", "datos", EJEMPLOS_SUCESION.explicita), segun: { campo: "forma", valores: EJEMPLOS_SUCESION } },
    campo("ver", "suma", "", [{ valor: "", texto: "—" }, { valor: "S_{10}", texto: "S₁₀" }, { valor: "S_\\infty", texto: "S∞" }])],
    aplicar: (v) => {
      const datos = v.datos.trim(), progresion = v.forma === "arithmetic" || v.forma === "geometric";
      if (!datos) return null;
      // La regla va en su propio renglón, debajo de los primeros términos.
      const lineas = [progresion ? `${v.forma}: ${datos}` : datos.replace(/,\s*(?=[a-zA-Z]_(?:\{n\s*\+\s*\d\}|\{?n\}?)\s*=)/, "\n"), ...(v.ver ? [v.ver] : [])].join("\n");
      return leerSucesiones(lineas, [], new Map()).error ? null : bloque("_sequence", lineas);
    } },
  { id: "edo", icono: "vector_field", campos: [campo("f", "ecuacion", "y' = x - y"), campo("g", "ecuacion", ""), campo("d", "datos", "y(0) = 1")],
    aplicar: (v) => {
      const lineas = [v.f, v.g, v.d].map((s) => s.trim()).filter(Boolean).join("\n");
      try { leerEdo(lineas); } catch { return null; }
      return bloque("_ode", lineas);
    } },
  { id: "algebra", icono: "solve", campos: [
    campo("que", "tipo", "", [{ valor: "", texto: "f, a = b" }, ...["factor", "expand", "together", "apart", "square", "solve", "prove"].map((valor) => ({ valor, texto: `${valor}:` }))]),
    campo("f", "ecuacion", "(x^2-9)/(x+3)")],
    aplicar: (v) => { const linea = `${v.que ? `${v.que}: ` : ""}${v.f.trim()}`; return esFalla(leerLinea(linea)) ? null : bloque("_algebra", linea); } },
  { id: "matriz", icono: "matrix", campos: [campo("a", "matriz", "[2 1; 1 3]"), campo("b", "matriz", "[0 -1; 1 0]"), campo("op", "tipo", "*", [
    { valor: "", texto: "A, B" }, { valor: "*", texto: "A · B" }, { valor: "+", texto: "A + B" }, { valor: "-", texto: "A − B" }, { valor: "det", texto: "det A" }, { valor: "inversa", texto: "A⁻¹" },
    { valor: "tras", texto: "Aᵀ" }, { valor: "rref", texto: "rref A" }, { valor: "propios", texto: "A·v = λ·v" }])],
    aplicar: (v) => {
      const conDos = v.op === "" || "*+-".includes(v.op);
      return v.a && (v.b || !conDos) ? comprobadas(`A = ${v.a}`, ...(conDos ? [`B = ${v.b}`] : []), ...(v.op ? [lineaDeMatriz(v.op as OperacionMatriz, "A", "B")] : [])) : null;
    } },
  { id: "sistemaLineal", icono: "determinant", campos: [campo("a", "ecuacion", "2x + y = 5"), campo("b", "ecuacion", "x - y = 1"), campo("c", "ecuacion", "")],
    aplicar: (v) => [v.a, v.b, v.c].filter((e) => e).length < 2 ? null : comprobadas(...[v.a, v.b, v.c].filter((e) => e)) },
  { id: "graph3d", icono: "axes_3d", campos: [campo("f", "ecuacion", "z = x^2 - y^2")], aplicar: (v) => bloque("_graph3d", v.f) },
  { id: "contorno", icono: "gradient", campos: [campo("f", "ecuacion", "z = x^3 - 3x + y^2"), campo("n", "indice", "10")],
    aplicar: (v) => {
      const lineas = [v.f, ...(v.n && v.n !== String(NIVELES_POR_DEFECTO) ? [`levels: n = ${v.n}`] : [])].join("\n");
      try { leerContorno(lineas); } catch { return null; }
      return bloque("_contour", lineas);
    } },
  { id: "geoTriangulo", icono: "triangle", campos: [campo("a", "punto", "(0, 0)"), campo("b", "punto", "(6, 0)"), campo("c", "punto", "(2, 4)")],
    aplicar: (v) => bloqueGeo(`A = ${v.a}`, `B = ${v.b}`, `C = ${v.c}`, "triangle ABC") },
  { id: "geoDatos", icono: "right_triangle", campos: [campo("d", "datos", "a = 5, b = 6, C = 60°")],
    aplicar: (v) => bloqueGeo(`triangle ABC: ${v.d}`) },
  { id: "geoCirculo", icono: "circle", campos: [campo("o", "centro", "(0, 0)"), campo("r", "radio", "3")],
    aplicar: (v) => bloqueGeo(`O = ${v.o}`, `circle O: r = ${v.r}`) },
  { id: "geoAngulo", icono: "angle", campos: [campo("d", "angulo", "60°")], aplicar: (v) => bloqueGeo(`angle AOB: ${v.d}`) },
  { id: "geoAngulos", icono: "angle_bisector", campos: [campo("d", "datos", "2x, 3x, 4x"), campo("s", "suma", "90°")],
    aplicar: (v) => {
      const medidas = v.d.split(",").map((x) => x.trim()).filter(Boolean), rayos = "ABCDEFGH";
      if (medidas.length < 2 || medidas.length >= rayos.length) return null;
      return bloqueGeo(`angles ${medidas.map((_, i) => `${rayos[i]}O${rayos[i + 1]}`).join(", ")}: ${medidas.join(", ")}${v.s ? ` = ${v.s}` : ""}`);
    } },
  { id: "geoSector", icono: "sector",
    campos: [campo("tipo", "tipo", "sector", [{ valor: "arc", arco: "arco" }, { valor: "sector", arco: "sector" }, { valor: "circular segment", arco: "segmento" }]),
      campo("r", "radio", "3"), campo("a", "desde", "0°"), campo("b", "hasta", "60°")],
    aplicar: (v) => bloqueGeo(`circle O: r = ${v.r}`, `${v.tipo} O: ${v.a}, ${v.b}`) },
  { id: "geoTangentes", icono: "circle_tangent", campos: [campo("r", "radio", "3"), campo("p", "punto", "(6, 2)")],
    aplicar: (v) => bloqueGeo(`circle O: r = ${v.r}`, `P = ${v.p}`, "tangents PST") },
  { id: "geoPoligono", icono: "polygon",
    campos: [campo("n", "lados", "6"), campo("medida", "tipo", "side", [{ valor: "side", medida: "lado" }, { valor: "apothem", medida: "apotema" }, { valor: "radius", medida: "radio" }]), campo("d", "datos", "4")],
    aplicar: (v) => bloqueGeo(`polygon ${v.n}: ${v.medida} = ${v.d}`) },
  { id: "geoCuadrilatero", icono: "quadrilateral",
    campos: [campo("tipo", "tipo", ESCRITURA.cuadrado.orden, CUADRILATEROS.map((c) => ({ valor: ESCRITURA[c].orden, figura: c }))),
      { ...campo("d", "datos", ESCRITURA.cuadrado.datos), segun: { campo: "tipo", valores: Object.fromEntries(CUADRILATEROS.map((c) => [ESCRITURA[c].orden, ESCRITURA[c].datos])) } }],
    aplicar: (v) => bloqueGeo(`${v.tipo} ABCD: ${v.d}`) },
  { id: "geoTransformar", icono: "reflect",
    campos: [campo("tipo", "tipo", "traslacion", TRANSFORMACIONES.map((c) => ({ valor: c, transformacion: c }))),
      { ...campo("d", "datos", DATOS_TRANSFORMACION.traslacion.datos), segun: { campo: "tipo", valores: Object.fromEntries(TRANSFORMACIONES.map((c) => [c, DATOS_TRANSFORMACION[c].datos])) } }],
    aplicar: (v) => bloqueGeo("A = (1, 1)", "B = (4, 1)", "C = (2, 3)", "triangle ABC", `${DATOS_TRANSFORMACION[v.tipo as ClaseTransformacion].orden} ABC: ${v.d}`) },
  { id: "geoComparar", icono: "equals",
    campos: [campo("tipo", "tipo", "congruent", [{ valor: "congruent", texto: "≅" }, { valor: "similar", texto: "∼" }]), campo("a", "datos", "a = 5, b = 6, C = 60°"),
      { ...campo("b", "datos", "d = 5, e = 6, F = 60°"), segun: { campo: "tipo", valores: { congruent: "d = 5, e = 6, F = 60°", similar: "d = 10, e = 12, F = 60°" } } }],
    aplicar: (v) => bloqueGeo(`triangle ABC: ${v.a}`, `triangle DEF: ${v.b}`, `${v.tipo} ABC, DEF`) },
  { id: "geoTales", icono: "parallel", campos: [campo("d", "datos", "a = 6, b = 5, c = 4"), campo("k", "razon", "2/3")],
    aplicar: (v) => bloqueGeo(`triangle ABC: ${v.d}`, `thales DE: ABC, ${v.k}`) },
];

/** Las letras de la ecuación, con la que se despeja primero delante; `null` si el álgebra no la lee. */
function letrasDespejables(ecuacion: string): readonly string[] | null {
  const lados = ecuacion.split("=");
  if (lados.length !== 2) return null;
  try {
    const [a, b] = lados.map((l) => leer(l).e), solas = [a, b].flatMap((e) => e.t === "sim" ? [e.s] : []);
    const todas = porIncognita([...new Set([...letrasDe(a), ...letrasDe(b)])]), sola = (l: string): boolean => solas.includes(l);
    if (todas.every(sola)) return null;
    const letras = [...todas.filter((l) => !sola(l)), ...todas.filter(sola)];
    // En una implícita lo natural es la y: la curva como función de x.
    return !solas.length && letras.includes("y") ? ["y", ...letras.filter((l) => l !== "y")] : letras;
  } catch { return null; }
}
/** Bloques `_algebra`: las letras se quedan como letras, y las condiciones del resultado caben allí. */
function herramientasAlgebra(modo: string, source: string, curva: number, funcion: FuncionBloque | null): readonly HerramientaLista[] {
  const deBloque = (id: HerramientaAlgebra, icono: NombreIcono, campos: readonly Campo[], linea: (v: Valores) => string | null): HerramientaLista =>
    ({ id, grupo: "funcion", icono, campos, puesta: null, aplicar: (v) => { const l = linea(v); return l === null ? null : bloque("_algebra", l); } });
  const legible = (tex: string): boolean => { try { leer(tex); return true; } catch { return false; } };
  const escrita = modo === "graph" ? separarRestriccion(curvasEscritas(source)[curva - 1] ?? "").expr : "";
  const ecuacion = funcion ? `y = ${funcion.tex}` : escrita, letras = letrasDespejables(ecuacion);
  return [
    ...(funcion && legible(funcion.tex) ? [
      deBloque("simplificar", "simplify", [], () => conAccion(funcion.tex, "simplificar", null, false)),
      deBloque("factorizar", "factorize", [], () => conAccion(funcion.tex, "factorizar", null, false)),
    ] : []),
    ...(letras?.length ? [deBloque("despejar", "isolate", [campo("l", "letra", simboloLatex(letras[0]), letras.map((l) => ({ valor: simboloLatex(l), texto: l })))],
      (v) => letras.includes(nombreLetra(v.l) ?? "") ? `${PALABRAS.resolver} ${v.l}: ${ecuacion}` : null)] : []),
  ];
}

/** Las mismas, ya resueltas con sus valores de partida, para el menú que se abre al pulsar la curva. */
export function bloquesAlgebra(modo: string, source: string, curva: number): readonly { readonly id: HerramientaAlgebra; readonly bloque: SeccionLeida }[] {
  const contexto = { modo, source, curva, dominio: [-10, 10] as const };
  return herramientasAlgebra(modo, source, curva, leerFuncion(modo, source, curva)).flatMap((h) => {
    const r = h.aplicar(Object.fromEntries(h.campos.map((c) => [c.id, c.inicial])), contexto);
    return r && "bloque" in r ? [{ id: h.id as HerramientaAlgebra, bloque: r.bloque }] : [];
  });
}

const OTRA = { id: "otra", grupo: "curva", icono: "curve_add", campos: [campo("f", "ecuacion", "y = \\cos x")] } as const;

export interface HerramientaLista extends Pick<Herramienta, "grupo" | "icono" | "campos"> {
  readonly id: IdHerramienta | IdHerramienta3D;
  readonly iconoPorTipo?: Readonly<Record<string, NombreIcono>>;
  readonly puesta: boolean | null;
  readonly aplicar: (valores: Valores, c: ContextoHerramienta) => Resultado | null;
}

/** Elegir una opción cambia también los campos que la siguen, si nadie los ha tocado. */
export function elegirOpcion(campos: readonly Campo[], valores: Record<string, string>, id: string, valor: string): void {
  for (const { id: otro, segun } of campos) if (segun?.campo === id && valores[otro] === segun.valores[valores[id]]) valores[otro] = segun.valores[valor];
  valores[id] = valor;
}

/** Con coma decimal se entiende lo mismo que con punto. */
export const conPunto = (s: string): string => s.trim().replace(/^(-?\d+),(\d+)$/, "$1.$2");
const limpiar = (v: Valores): Valores => Object.fromEntries(Object.entries(v).map(([k, s]) => [k, conPunto(s)]));

export function herramientasDe({ modo, source, curva = 1 }: Pick<ContextoHerramienta, "modo" | "source" | "curva">): { funcion: FuncionBloque | null; lista: readonly HerramientaLista[] } {
  const nuevos = NUEVOS.map((h): HerramientaLista => ({
    ...h, grupo: "bloque", puesta: null,
    aplicar: (v) => { const l = limpiar(v); return l.f === "" ? null : h.aplicar(l); },
  }));
  if (modo === "graph3d") return { funcion: null, lista: [
    ...herramientas3D(source).map((h): HerramientaLista => ({ ...h, puesta: null, aplicar: (v, c) => aplicar3D(h, v, c.source) })), ...nuevos] };
  const funcion = leerFuncion(modo, source, curva);
  const conFuncion = funcion === null ? [] : HERRAMIENTAS.filter((h) => h.grupo === "funcion" || modo === "graph")
    .map((h): HerramientaLista => ({
      ...h, puesta: h.puesta ? h.puesta(source, curva) : null,
      aplicar: (v, c) => {
        const f = leerFuncion(c.modo, c.source, c.curva);
        return f && h.aplicar(limpiar(v), c, f);
      },
    }));
  const otra: HerramientaLista[] = modo !== "graph" ? [] : [{
    ...OTRA, puesta: null,
    aplicar: (v, c) => {
      const { f } = limpiar(v), ec = ponerParametros(c.modo, separarDirectivas(c.source).source)(f);
      return f === "" || clasificarBloque([ec], { sistema: false, derivada: false, integral: false }, ec) ? null
        : { source: anadirCurvas(c.source, [f]) };
    },
  }];
  const esConica = (s: string): boolean => {
    try {
      const leida = leerConica(separarRestriccion(ponerParametros(modo, separarDirectivas(s).source)(curva === 1 ? separarEstilosLinea(ecuacionesDe(s)[0] ?? "").source : curvasEscritas(s)[curva - 1] ?? "")).expr);
      return leida !== null && !esDegenerada(leida);
    } catch { return false; }
  };
  const conConica: HerramientaLista[] = modo !== "graph" || !esConica(source) ? [] : [{
    id: "marcarConica", grupo: "curva", icono: "conic", campos: [], puesta: pideConica(marcasDe(source, curva)),
    aplicar: (_, c) => ({ source: fijarElementosConica(c.source, pideConica(marcasDe(c.source, c.curva)) ? [] : "todos", c.curva) }),
  }];
  return { funcion, lista: [...conFuncion.filter((h) => h.grupo === "curva"), ...conConica, ...otra, ...conFuncion.filter((h) => h.grupo === "funcion"), ...herramientasAlgebra(modo, source, curva, funcion), ...nuevos] };
}
