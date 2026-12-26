import { redondearCoordenada } from "../geometria/lector";
import { nombreLatex } from "../complejos/latex";
import { renglones, type BloqueMatrices, type Escrita, type PiezaValor } from "./lectura";
import { esCuadrada, type Matriz } from "./matriz";

export type Anadido = "det" | "inversa" | "tras" | "tr" | "rango" | "rref" | "propios" | "cuadrado" | "lu" | "qr" | "nucleo" | "columnas" | "jordan" | "proyeccion" | "cramer" | "+" | "-" | "*" | "resolver";

const matrizDe = (p: PiezaValor): Matriz | null => p.cosa.t === "matriz" ? p.cosa.m : null;
/** Las matrices con nombre, que son las que admiten operaciones. */
export const editables = (b: BloqueMatrices): readonly PiezaValor[] => b.piezas.filter((p): p is PiezaValor => p.clase === "valor" && p.nombre !== null && matrizDe(p) !== null);

/** Qué se puede hacer con una matriz, y con cada una de las otras, según sus tamaños. */
export function posibles(p: PiezaValor, singular: (m: Matriz) => boolean): readonly Anadido[] {
  const m = matrizDe(p)!, cuadrada = esCuadrada(m);
  return [...(cuadrada ? ["det", ...(singular(m) ? [] : ["inversa"])] : []), "tras", ...(cuadrada ? ["tr"] : []), "rango", "rref", ...(cuadrada ? ["propios", "cuadrado", "jordan"] : []), "lu", "qr", "nucleo", "columnas"] as Anadido[];
}
export function posiblesCon(p: PiezaValor, q: PiezaValor): readonly Anadido[] {
  const a = matrizDe(p)!, b = matrizDe(q)!, iguales = a.filas.length === b.filas.length && a.filas[0].length === b.filas[0].length;
  return [...(iguales ? ["+", "-"] : []), ...(a.filas[0].length === b.filas.length ? ["*"] : []), ...(a.filas.length === b.filas.length && b.filas[0].length === 1 && a.filas[0].length > 1 ? ["resolver", ...(esCuadrada(a) ? ["cramer"] : []), "proyeccion"] : [])] as Anadido[];
}

const escrito = (n: string): string => nombreLatex(n).replace(/_\{(\w)\}$/, "_$1");
export function lineaDe(que: Anadido, a: string, b?: string): string {
  const x = escrito(a), y = b ? escrito(b) : "";
  switch (que) {
    case "det": return `\\det(${x})`;
    case "inversa": return `${x}^{-1}`;
    case "tras": return `${x}^T`;
    case "tr": return `trace ${x}`;
    case "rango": return `rank ${x}`;
    case "rref": return `rref ${x}`;
    case "propios": return `eigen ${x}`;
    case "cuadrado": return `${x}^2`;
    case "lu": case "qr": case "jordan": return `${que} ${x}`;
    case "nucleo": return `null ${x}`;
    case "columnas": return `col ${x}`;
    case "cramer": return `cramer ${x}, ${y}`;
    case "proyeccion": return `leastsquares ${x}, ${y}`;
    case "resolver": return `solve ${x}, ${y}`;
    case "*": return `${x} ${y}`;
    default: return `${x} ${que} ${y}`;
  }
}
const clave = (s: string): string => s.replace(/\s+|\\cdot|\\left|\\right|[{}]/g, "").toLowerCase() + s.replace(/[^A-Z]/g, "");
export const estaPuesta = (source: string, linea: string): boolean => renglones(source).some((r) => clave(r.texto) === clave(linea));
export function alternarLinea(source: string, linea: string): string {
  const puestas = renglones(source).filter((r) => clave(r.texto) === clave(linea));
  if (puestas.length) return source.split(/\r?\n/).filter((_, i) => !puestas.some((r) => i >= r.fila && i <= r.hasta)).join("\n");
  return `${source.replace(/\s+$/, "")}\n${linea}`;
}

/** La misma línea con la columna `j` en otro sitio del plano. */
export function moverColumna({ texto, celdas }: Escrita, j: number, punto: readonly [number, number], porPixel: number): string {
  let s = texto;
  for (let i = celdas.length - 1; i >= 0; i--) { const c = celdas[i][j]; s = s.slice(0, c.ini) + redondearCoordenada(punto[i], porPixel) + s.slice(c.fin); }
  return s;
}

/** `movidas` va del renglón tal como está escrito al nuevo. */
export function escribirMovidas(source: string, movidas: ReadonlyMap<string, string>): string {
  const pendientes = new Map(movidas), lineas: (string | null)[] = source.split(/\r?\n/);
  for (const { texto, fila, hasta } of renglones(source)) {
    const nueva = pendientes.get(texto);
    if (nueva === undefined) continue;
    pendientes.delete(texto);
    lineas[fila] = `${/^\s*/.exec(lineas[fila]!)![0]}${nueva}`;
    for (let i = fila + 1; i <= hasta; i++) lineas[i] = null;
  }
  return lineas.filter((l) => l !== null).join("\n");
}
