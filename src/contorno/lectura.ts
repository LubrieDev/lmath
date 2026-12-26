import { evaluarConstante } from "../algebra/evaluador";
import { alFinal } from "../diferenciales/edicion";
import { partirComas } from "../espacio/combinacion";
import { compilar3D } from "../espacio/compilar";
import { NOMBRES_EJE, type Escena3D } from "../espacio/contratos";
import { leerEscena3D } from "../espacio/lectura";
import { alturaDe, type Superficie } from "../espacio/niveles";

export const ASPECTOS_CONTORNO = ["colors", "labels", "gradient"] as const;
/** El mapa de color, los números de las curvas y las flechas del gradiente. */
export type AspectoContorno = typeof ASPECTOS_CONTORNO[number];
const DE_SERIE: readonly AspectoContorno[] = ["colors", "labels"];

export const FALLAS_CONTORNO = ["vacio", "ilegible", "varias", "funcion", "niveles"] as const;
export type CodigoContorno = typeof FALLAS_CONTORNO[number];
export interface FallaContorno { readonly codigo: CodigoContorno; readonly dato: string }
export class ErrorContorno extends Error { constructor(readonly falla: FallaContorno) { super(falla.codigo); } }
const fallar = (codigo: CodigoContorno, dato = ""): never => { throw new ErrorContorno({ codigo, dato }); };

export type Niveles = { readonly fijos: readonly number[] } | { readonly cuantos: number };
export type Altura = (x: number, y: number) => number;
export interface Contorno {
  readonly altura: Altura;
  readonly niveles: Niveles;
  readonly aspecto: ReadonlySet<AspectoContorno>;
  /** La misma función como superficie: de ella salen el gradiente, los extremos con condición y su examen. */
  readonly escena: Escena3D;
  /** El bloque tal como lo entiende `_graph3d`. */
  readonly cuerpo: string;
}

export const RESERVADOS_CONTORNO: ReadonlySet<string> = new Set(["x", "y", "z"]);
export const NIVELES_POR_DEFECTO = 10, NIVELES_MAXIMOS = 40;
const NIVELES = /^\s*levels\s*:(.*)$/i, ASPECTO = /^\s*(show|hide)\s*:(.*)$/i, ORDEN = /^\s*(gradient|constraint)\s*:/, PUNTO = /^\s*gradient\s*:(.*)$/;
const FUNCION = /^\s*(?:z|[a-zA-Z]\s*(?:\\left)?\(\s*x\s*,\s*y\s*(?:\\right)?\))\s*=(?!.*=)([^=]*)$/;

const pedidosDe = (texto: string): AspectoContorno[] | null => {
  const pedidos = texto.split(",").map((s) => s.trim().toLowerCase());
  return pedidos.every((p): p is AspectoContorno => (ASPECTOS_CONTORNO as readonly string[]).includes(p)) ? pedidos : null;
};
function aspectoDe(lineas: readonly string[]): Set<AspectoContorno> {
  const puesto = new Set(DE_SERIE);
  for (const l of lineas) {
    const m = ASPECTO.exec(l);
    for (const a of m ? pedidosDe(m[2]) ?? [] : []) if (m![1].toLowerCase() === "show") puesto.add(a); else puesto.delete(a);
  }
  return puesto;
}
function leerNiveles(texto: string, linea: string): Niveles {
  const n = /^\s*n\s*=\s*(\d+)\s*$/.exec(texto);
  if (n) return Number(n[1]) >= 1 && Number(n[1]) <= NIVELES_MAXIMOS ? { cuantos: Number(n[1]) } : fallar("niveles", linea);
  const valores = partirComas(texto).map((s) => s.trim() ? evaluarConstante(s) : null);
  if (!valores.length || valores.length > NIVELES_MAXIMOS || !valores.every((v): v is number => v !== null && Number.isFinite(v))) return fallar("niveles", linea);
  return { fijos: [...new Set(valores)].sort((a, b) => a - b) };
}

/** Fuera de las condiciones escritas la función no existe. */
function conCondiciones(o: Superficie): Altura {
  const f = alturaDe(o), condiciones = o.condiciones.map((c) => compilar3D(c, NOMBRES_EJE)!), [[x0, x1], [y0, y1], [z0, z1]] = o.recorte;
  return (x, y) => {
    if (x < x0 || x > x1 || y < y0 || y > y1) return NaN;
    const z = f(x, y);
    return z >= z0 && z <= z1 && condiciones.every((c) => c(x, y, z) >= 0) ? z : NaN;
  };
}

/** `source` lleva ya los parámetros con su valor. */
export function leerContorno(source: string): Contorno {
  const lineas = source.split(/\r?\n/).map((l) => l.trim().replace(/^\$+|\$+$/g, "")).filter(Boolean), cuerpo: string[] = [];
  let niveles: Niveles = { cuantos: NIVELES_POR_DEFECTO }, funcion: string | null = null;
  for (const l of lineas) {
    const n = NIVELES.exec(l), a = ASPECTO.exec(l);
    if (n) { niveles = leerNiveles(n[1], l); continue; }
    if (a) { if (!pedidosDe(a[2])) fallar("ilegible", l); continue; }
    if (ORDEN.test(l)) { cuerpo.push(l); continue; }
    if (funcion !== null) fallar("varias", l);
    funcion = l;
    const m = FUNCION.exec(l.replace(/\{[^{}]*(?:<|>|\\l|\\g)[^{}]*\}\s*$/, "")), condicion = /\{[^{}]*(?:<|>|\\l|\\g)[^{}]*\}\s*$/.exec(l)?.[0] ?? "";
    if (!m && l.replace(condicion, "").includes("=")) fallar("funcion", l);
    cuerpo.unshift(`z = ${m ? m[1].trim() : l.replace(condicion, "").trim()} ${condicion}`.trim());
  }
  if (funcion === null) return fallar("vacio");
  const texto = cuerpo.join("\n"), escena = leerEscena3D(texto), [o] = escena.objetos;
  if (escena.objetos.length !== 1 || o.tipo !== "superficie" || o.eje !== 2) return fallar(o ? "funcion" : "ilegible", funcion);
  if (escena.ilegible) return fallar("ilegible", escena.ilegible);
  return { altura: conCondiciones(o), niveles, aspecto: aspectoDe(lineas), escena, cuerpo: texto };
}

/** Pide o deja de pedir un aspecto; todos quedan en una sola línea `show:` y otra `hide:`, que se borran al vaciarse. */
export function alternarContorno(source: string, cual: AspectoContorno): string {
  const lineas = source.split(/\r?\n/), puesto = aspectoDe(lineas);
  if (!puesto.delete(cual)) puesto.add(cual);
  const pedidos = ASPECTOS_CONTORNO.filter((a) => puesto.has(a) && !DE_SERIE.includes(a)), quitados = DE_SERIE.filter((a) => !puesto.has(a));
  return [lineas.filter((l) => !ASPECTO.test(l)).join("\n").replace(/\n+$/, ""), ...(pedidos.length ? [`show: ${pedidos.join(", ")}`] : []), ...(quitados.length ? [`hide: ${quitados.join(", ")}`] : [])].join("\n");
}

/** Los renglones con `gradient:`, en el orden de los puntos de la escena. */
const filasDePuntos = (lineas: readonly string[]): number[] => lineas.flatMap((l, i) => PUNTO.test(l) ? [i] : []);
export const anadirPunto = (source: string, x: string, y: string): string => alFinal(source, `gradient: ${x}, ${y}`);
export function moverPunto(source: string, cual: number, x: string, y: string): string {
  const lineas = source.split(/\r?\n/), fila = filasDePuntos(lineas)[cual], resto = partirComas(PUNTO.exec(lineas[fila])![1]).slice(2);
  lineas[fila] = `gradient: ${[x, y, ...resto.map((s) => s.trim())].join(", ")}`;
  return lineas.join("\n");
}
export function quitarPunto(source: string, cual: number): string {
  const lineas = source.split(/\r?\n/), fila = filasDePuntos(lineas)[cual];
  return lineas.filter((_, i) => i !== fila).join("\n");
}
