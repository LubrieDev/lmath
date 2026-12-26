// Las líneas `data:` y `fit:`: una tabla de puntos y los modelos que se le piden.

export const MODELOS = ["linear", "quadratic", "cubic", "quartic", "exponential", "logarithmic", "power", "logistic", "sine"] as const;
export type Modelo = typeof MODELOS[number];
export type ModeloPedido = Modelo | "auto";

export interface DatosEscritos {
  /** Parejas `[x, y]` tal como están escritas. */
  readonly parejas: readonly (readonly [string, string])[];
  readonly modelos: readonly ModeloPedido[];
  readonly residuos: boolean;
}

export const DATOS = /^\s*data\s*:\s*(.*?)\s*$/;
export const AJUSTE = /^\s*fit\s*:\s*(.*?)\s*$/;

const NUMERO = String.raw`[-+−]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[-+]?\d+)?(?:\/\d+)?`;
const ES_NUMERO = new RegExp(`^${NUMERO}$`, "i");
const ES_NOMBRE = /^[\p{L}][\p{L}\p{N}_ .()/$\\{}^%°-]*$/u;
const ES_REGLA = /^:?-+:?$/;

type Fila = { readonly tipo: "numeros" | "nombrada" | "adorno"; readonly celdas: readonly string[] };

/** Una fila de tabla: de Markdown, de una hoja de cálculo o con los números separados por comas o espacios. */
export function leerFila(linea: string): Fila | null {
  const limpia = linea.trim().replace(/^\|/, "").replace(/\|$/, "").trim();
  if (limpia === "" || /[=:]/.test(limpia.replace(/:?-+:?(?=\s*(?:\||$))/g, ""))) return null;
  const columnas = /[|\t;]/.test(linea.trim());
  const celdas = limpia.split(columnas ? /[|\t;]/ : /\s*,\s*|\s+/).map((c) => c.trim()).filter((c) => c !== "");
  // Con columnas de verdad, la coma que queda dentro de una celda es la decimal.
  const numero = (c: string): string => c.replace("−", "-").replace(",", ".");
  const sonNumeros = (cs: readonly string[]): boolean => cs.length > 0 && cs.every((c) => ES_NUMERO.test(c));
  if (celdas.length >= 2 && sonNumeros(celdas)) return { tipo: "numeros", celdas: celdas.map(numero) };
  if (!columnas) return null;
  if (celdas.length >= 2 && ES_NOMBRE.test(celdas[0]) && sonNumeros(celdas.slice(1))) return { tipo: "nombrada", celdas: celdas.slice(1).map(numero) };
  return celdas.length >= 2 && (celdas.every((c) => ES_REGLA.test(c)) || celdas.every((c) => ES_NOMBRE.test(c))) ? { tipo: "adorno", celdas: [] } : null;
}

/** Cuántas líneas que siguen a `data:` son filas de su tabla. */
export function filasDeDatos(lineas: readonly string[], desde: number): number {
  let n = 0;
  while (desde + n < lineas.length && leerFila(lineas[desde + n])) n++;
  return n;
}

function parejasDeFilas(filas: readonly Fila[]): (readonly [string, string])[] | null {
  const utiles = filas.filter((f) => f.tipo !== "adorno"), tumbada = utiles.length === 2
    && (utiles.every((f) => f.tipo === "nombrada") || utiles.every((f) => f.celdas.length > 2));
  if (tumbada) {
    const [xs, ys] = utiles.map((f) => f.celdas);
    return xs.length === ys.length ? xs.map((x, i) => [x, ys[i]] as const) : null;
  }
  return utiles.every((f) => f.tipo === "numeros" && f.celdas.length === 2) ? utiles.map(({ celdas: [x, y] }) => [x, y] as const) : null;
}

/** `null` si lo escrito tras `data:` no son puntos. */
export function leerDatos(resto: string, filas: readonly string[]): (readonly [string, string])[] | null {
  const puntos: (readonly [string, string])[] = [];
  if (resto !== "") {
    const sobra = resto.replace(/\(([^()]*)\)/g, (_, dentro: string) => {
      const [x, y, ...mas] = dentro.split(dentro.includes(";") ? ";" : ",").map((v) => v.trim());
      if (x && y && mas.length === 0) { puntos.push([x, y]); return ""; }
      return "?";
    });
    if (/[^\s,;]/.test(sobra)) return null;
  }
  const tabla = parejasDeFilas(filas.map((f) => leerFila(f)!));
  return tabla ? [...puntos, ...tabla] : null;
}

const NOMBRES: Readonly<Record<string, ModeloPedido>> = {
  ...Object.fromEntries(MODELOS.map((m) => [m, m])), auto: "auto", best: "auto", line: "linear", parabola: "quadratic", exp: "exponential",
  log: "logarithmic", sin: "sine", sinusoidal: "sine",
};

export function leerAjuste(resto: string): { readonly modelos: ModeloPedido[]; readonly residuos: boolean } | null {
  const partes = resto.split(",").map((p) => p.trim().toLowerCase()), modelos: ModeloPedido[] = [];
  let residuos = false;
  for (const p of partes) {
    if (p === "residuals") residuos = true;
    else if (Object.prototype.hasOwnProperty.call(NOMBRES, p)) { if (!modelos.includes(NOMBRES[p])) modelos.push(NOMBRES[p]); }
    else return null;
  }
  return { modelos: modelos.length ? modelos : ["linear"], residuos };
}
