import { evaluarConstante } from "../../CAS/api-legado";
import { MODELOS, type Modelo } from "../../engine/parsing/datos";
import type { Directivas } from "../../engine/parsing/directivas";
import type { LimitesVista } from "../../engine/contracts";
import type { Marca } from "../../engine/scene/marcas";
import { cifras, texto, type Punto } from "../../solver/ajusteTrazo";
import { pasosRegresion } from "../../solver/desarrolloRegresion";
import { ajustarModelo, compararModelos, media, PARAMETROS, type MotivoSinAjuste, type Regresion } from "../../solver/regresion";
import { t } from "../../i18n";
import type { Seccion } from "../info/secciones";

export interface DatosPlano {
  readonly puntos: readonly Punto[];
  readonly ajustes: readonly Regresion[];
  readonly residuos: boolean;
  /** Se pidió el mejor modelo, no uno concreto. */
  readonly elegido: boolean;
  readonly fallo: { readonly modelo: Modelo | null; readonly motivo: MotivoSinAjuste } | null;
  /** Una casilla de la tabla que no vale ningún número. */
  readonly ilegible: string | null;
}

export const ecuacionAjuste = (r: Regresion): string => `y = ${r.latex}`;

function leerPuntos(parejas: readonly (readonly [string, string])[]): readonly Punto[] | string {
  const puntos: Punto[] = [];
  for (const [x, y] of parejas) {
    const a = evaluarConstante(x), b = evaluarConstante(y);
    if (a === null || b === null || !Number.isFinite(a) || !Number.isFinite(b)) return `(${x}, ${y})`;
    puntos.push([a, b]);
  }
  return puntos;
}

export function resolverDatos({ datos }: Pick<Directivas, "datos">): DatosPlano | null {
  if (!datos) return null;
  const puntos = leerPuntos(datos.parejas);
  const base = { residuos: datos.residuos, elegido: false, fallo: null, ilegible: null };
  if (typeof puntos === "string") return { ...base, puntos: [], ajustes: [], ilegible: puntos };
  const ajustes: Regresion[] = [];
  let elegido = false;
  for (const modelo of datos.modelos) {
    if (modelo === "auto") {
      const [mejor] = compararModelos(puntos);
      if (!mejor) return { ...base, puntos, ajustes: [], fallo: { modelo: null, motivo: new Set(puntos.map((p) => p[0])).size === 1 && puntos.length > 1 ? "vertical" : "pocos" } };
      elegido = true;
      if (!ajustes.some((r) => r.modelo === mejor.modelo)) ajustes.push(mejor);
      continue;
    }
    const r = ajustarModelo(puntos, modelo);
    if (typeof r === "string") return { ...base, puntos, ajustes: [], fallo: { modelo, motivo: r } };
    if (!ajustes.some((a) => a.modelo === modelo)) ajustes.push(r);
  }
  return { ...base, puntos, ajustes, elegido };
}

/**
 * Convierte los ajustes en curvas del bloque: la primera curva escrita o ajustada es su ecuación y
 * las demás se añaden como las de `plot:`, así que se les puede preguntar lo mismo que a cualquiera.
 */
export function incorporarDatos(
  leido: { readonly source: string; readonly directivas: Directivas }, tieneEcuacion: (source: string) => boolean,
): { readonly source: string; readonly directivas: Directivas; readonly datos: DatosPlano | null; readonly promovida: Directivas["trazos"][number] | null } {
  const datos = resolverDatos(leido.directivas);
  if (!datos) return { ...leido, datos, promovida: null };
  const trazos = [...datos.ajustes.map((r) => ({ ecuacion: ecuacionAjuste(r), estilo: null })), ...leido.directivas.trazos];
  if (trazos.length === 0 || tieneEcuacion(leido.source)) return { source: leido.source, directivas: { ...leido.directivas, trazos }, datos, promovida: null };
  const [promovida, ...resto] = trazos;
  return { source: `${leido.source}\n${promovida.ecuacion}`, directivas: { ...leido.directivas, trazos: resto }, datos, promovida };
}

/** Lo que se dice de una directiva que el bloque no puede atender. */
export const veloDirectiva = (texto: string): { readonly etiqueta: string; readonly detalle: string } => {
  const velo = t().velo.directiva(texto);
  return /^(?:data|fit)\s*:\s*\S/.test(texto) || texto === "data:" ? { ...velo, detalle: t().datos.sinPuntos(texto) } : velo;
};

export function veloDatos(d: DatosPlano | null): { readonly etiqueta: string; readonly detalle: string } | null {
  const T = t().datos;
  if (d?.ilegible) return { etiqueta: t().velo.directiva("").etiqueta, detalle: T.sinPuntos(d.ilegible) };
  if (!d?.fallo) return null;
  const { modelo, motivo } = d.fallo;
  return {
    etiqueta: T.sinAjuste,
    detalle: motivo === "vertical" ? T.fallos.vertical
      : motivo === "pocos" ? T.fallos.pocos(modelo ? T.modelos[modelo] : T.auto, modelo ? PARAMETROS[modelo] : 2)
        : motivo === "sinForma" ? T.fallos.sinForma(T.modelos[modelo!])
          : modelo === "logarithmic" ? T.fallos.xPositiva : modelo === "power" ? T.fallos.ambasPositivas : T.fallos.mismoSigno,
  };
}

const ROL_RESIDUOS = 2;

export function marcasDatos(d: DatosPlano | null): Marca[] {
  if (!d) return [];
  const [ajuste] = d.ajustes;
  return [
    ...(d.residuos && ajuste ? d.puntos.map(([x, y]): Marca => ({ tipo: "trazo", puntos: [x, y, x, ajuste.f(x)], rol: ROL_RESIDUOS, guiones: [] })) : []),
    ...d.puntos.map(([x, y]): Marca => ({ tipo: "dato", x, y })),
  ];
}

/** Un extremo se lleva hasta el cero si los datos ya empiezan cerca de él. `fin` es el aire del final. */
function tramo(valores: readonly number[], fin: number): [number, number] {
  let a = Math.min(...valores), b = Math.max(...valores);
  if (a > 0 && a < 0.4 * (b - a)) a = 0;
  if (b < 0 && -b < 0.4 * (b - a)) b = 0;
  const alto = b - a || Math.max(10, Math.abs(a) * 5);
  return [a - 0.1 * alto, b + fin * alto];
}

export function encuadreDatos(d: DatosPlano | null): LimitesVista | null {
  // A la derecha queda sitio para los botones del plano.
  return d && d.puntos.length > 0 ? { domX: tramo(d.puntos.map((p) => p[0]), 0.14), domY: tramo(d.puntos.map((p) => p[1]), 0.1) } : null;
}

const MAX_FILAS = 10;
const num = (v: number, n = 5): string => texto(cifras(v, n));

/** La tabla de los datos, recortada si no cabe. */
export function tablaDatos(d: DatosPlano): string {
  const filas = d.puntos.slice(0, MAX_FILAS).map(([x, y]) => `${num(x, 8)} & ${num(y, 8)}`);
  if (d.puntos.length > MAX_FILAS) filas.push("\\vdots & \\vdots");
  return `\\begin{array}{c|c} x & y \\\\ \\hline ${filas.join(" \\\\ ")} \\end{array}`;
}

/** Lo que ocupa una fórmula, contando a ojo: sin órdenes ni llaves. */
const anchura = (tex: string): number => tex.replace(/\\(?:left|right|cdot)/g, ".").replace(/\\[a-z]+/g, "aaa").replace(/[{}^ ]/g, "").length;
const CABE = 21;

/** La ecuación en dos renglones si no cabe en la ficha, partida delante de un término o de un factor. */
function enRenglones(r: Regresion): string {
  const tex = ecuacionAjuste(r).replace(/\\left|\\right/g, "");
  if (anchura(tex) <= CABE || r.modelo === "logistic") return `\\displaystyle ${tex}`;
  const cortes: number[] = [], factores: number[] = [];
  let hondo = 0;
  for (let i = 0; i < tex.length; i++) {
    if (tex[i] === "{" || tex[i] === "(") hondo++;
    else if (tex[i] === "}" || tex[i] === ")") hondo--;
    else if (hondo === 0 && /^ [+-] /.test(tex.slice(i, i + 3))) cortes.push(i);
    else if (hondo === 0 && tex.startsWith(" \\cdot ", i)) factores.push(i);
  }
  const corte = cortes.filter((i) => anchura(tex.slice(0, i)) <= CABE + 2).pop() ?? cortes[0] ?? factores.pop();
  if (corte === undefined) return `\\displaystyle ${tex}`;
  const talla = anchura(tex.slice(0, corte)) > CABE - 2 ? "\\small " : "";
  return `${talla}${tex.slice(0, corte)} \\\\&${talla}\\quad {}${tex.slice(corte)}`;
}

export function fichaAjuste(d: DatosPlano): string | null {
  const lineas = d.ajustes.map(enRenglones);
  if (lineas.length === 1 && d.ajustes[0].r2 !== null) lineas.push(`R^2 = ${num(d.ajustes[0].r2, 4)}`);
  return lineas.length ? `\\begin{aligned}&${lineas.join("\\\\[1.5ex]&")}\\end{aligned}` : null;
}

function resumen(d: DatosPlano): Seccion {
  const F = t().datos.filas;
  return { prosa: t().herramientas.campos.datos, color: null, filas: [
    { rotulo: F.puntos, valor: String(d.puntos.length) },
    { rotulo: F.mediaX, valor: `\\bar{x} = ${num(media(d.puntos.map((p) => p[0])))}` },
    { rotulo: F.mediaY, valor: `\\bar{y} = ${num(media(d.puntos.map((p) => p[1])))}` },
  ] };
}

function residuosLatex(d: DatosPlano, r: Regresion): string {
  const filas = d.puntos.slice(0, MAX_FILAS).map(([x, y]) => `${num(x)} & ${num(y)} & ${num(r.f(x), 4)} & ${num(y - r.f(x), 3)}`);
  if (d.puntos.length > MAX_FILAS) filas.push("\\vdots & \\vdots & \\vdots & \\vdots");
  return `\\begin{array}{c|c|c|c} x & y & \\hat{y} & y - \\hat{y} \\\\ \\hline ${filas.join(" \\\\ ")} \\end{array}`;
}

export function seccionesDatos(d: DatosPlano | null): readonly Seccion[] {
  if (!d || d.puntos.length === 0) return [];
  const T = t().datos, F = T.filas;
  const deAjuste = d.ajustes.map((r): Seccion => ({
    prosa: T.modelos[r.modelo], color: null, filas: [
      { rotulo: F.ecuacion, valor: `\\displaystyle ${ecuacionAjuste(r)}`, apilada: true },
      ...(r.r2 === null ? [] : [{ rotulo: F.determinacion, valor: `R^2 = ${num(r.r2)}`, apilada: true }]),
      ...(r.modelo === "linear" && r.recta && r.r2 !== null ? [{ rotulo: F.correlacion, valor: `r = ${num(r.recta.r)}` }] : []),
    ],
  }));
  const [unico] = d.ajustes;
  if (d.ajustes.length !== 1) return [...deAjuste, resumen(d)];
  const pasos = pasosRegresion(unico, d.puntos), otros = d.elegido ? compararModelos(d.puntos) : [];
  return [
    ...deAjuste, resumen(d),
    ...(otros.length > 1 ? [{ prosa: T.comparacion, color: null, plegable: true,
      filas: [otros[0], ...otros.slice(1).sort((a, b) => (b.r2 ?? 0) - (a.r2 ?? 0))].map((r) => ({ rotulo: T.modelos[r.modelo], valor: r.r2 === null ? "-" : `R^2 = ${num(r.r2)}` })) }] : []),
    { prosa: T.residuos, color: null, plegable: true, filas: [{ rotulo: "", valor: residuosLatex(d, unico), apilada: true }] },
    ...(pasos.length ? [{ prosa: t().conica.desarrollo, color: null, plegable: true, filas: pasos.map(({ regla, tex }) => ({ rotulo: T.pasos[regla], valor: tex, apilada: true })) }] : []),
  ];
}

/** Los modelos que estos puntos admiten, en el orden de siempre, con lo bien que explican los datos. */
export const modelosPosibles = (d: DatosPlano): { readonly modelo: Modelo; readonly r2: number | null }[] => MODELOS.flatMap((modelo) => {
  const r = ajustarModelo(d.puntos, modelo);
  return typeof r === "string" ? [] : [{ modelo, r2: r.r2 }];
});
export const r2Latex = (v: number | null): string => v === null ? "" : `$R^2 = ${num(v, 4)}$`;
