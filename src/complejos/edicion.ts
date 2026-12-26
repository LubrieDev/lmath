import { redondearCoordenada } from "../geometria/lector";
import { leerExpresion } from "./expresion";
import { nombreLatex } from "./latex";
import type { BloqueComplejo, PiezaNumero } from "./lectura";

export type Anadido = "conj" | "cuadrado" | "raices" | "+" | "-" | "*" | "/";

/** Los números con nombre, que son los que admiten operaciones. */
export const editables = (b: BloqueComplejo): readonly PiezaNumero[] => b.piezas.filter((p): p is PiezaNumero => p.clase === "numero" && p.nombre !== null && !p.medida);

const escrito = (n: string): string => nombreLatex(n).replace(/_\{(\w)\}$/, "_$1");
export function lineaDe(que: Anadido, a: string, b?: string): string {
  const x = escrito(a), y = b ? escrito(b) : "";
  switch (que) {
    case "conj": return `\\overline{${x}}`;
    case "cuadrado": return `${x}^2`;
    case "raices": return `roots 3: ${x}`;
    case "+": case "-": return `${x} ${que} ${y}`;
    case "*": return `${x} \\cdot ${y}`;
    case "/": return `\\frac{${x}}{${y}}`;
  }
}
const clave = (linea: string): string => {
  const raices = /^\s*roots\s+(\d+)\s*:\s*(.+)$/i.exec(linea), n = leerExpresion(raices ? raices[2] : linea);
  return `${raices ? raices[1] : ""}|${n ? JSON.stringify(n) : linea.trim()}`;
};
export const estaPuesta = (source: string, linea: string): boolean => source.split(/\r?\n/).some((l) => clave(l) === clave(linea));
export function alternarLinea(source: string, linea: string): string {
  const lineas = source.split(/\r?\n/);
  if (estaPuesta(source, linea)) return lineas.filter((l) => clave(l) !== clave(linea)).join("\n");
  return `${source.replace(/\s+$/, "")}\n${linea}`;
}

/** La línea con el número en otro sitio, en la misma forma en que estaba escrito. */
export function moverNumero(linea: string, forma: "binomica" | "polar", [x, y]: readonly [number, number], porPixel: number): string {
  const corte = linea.indexOf("="), izquierda = corte < 0 ? "" : `${linea.slice(0, corte).trimEnd()} = `;
  if (forma === "binomica") {
    const a = redondearCoordenada(x, porPixel), b = redondearCoordenada(y, porPixel), solo = b.replace(/^-/, ""), i = `${solo === "1" ? "" : solo}i`;
    return `${izquierda}${b === "0" ? a : a === "0" ? `${b.startsWith("-") ? "-" : ""}${i}` : `${a} ${b.startsWith("-") ? "-" : "+"} ${i}`}`;
  }
  const r = redondearCoordenada(Math.hypot(x, y), porPixel), g = Math.round(Math.atan2(y, x) * 180 / Math.PI), derecha = linea.slice(corte + 1);
  if (/cos/i.test(derecha)) return `${izquierda}${r}(\\cos ${g < 0 ? `(${g}°)` : `${g}°`} + i \\sin ${g < 0 ? `(${g}°)` : `${g}°`})`;
  if (/\be\s*\^|exp/i.test(derecha)) return `${izquierda}${r} e^{${g}° i}`;
  return `${izquierda}${r}∠${g}°`;
}

/** `movidas` va de la línea tal como está escrita a la nueva. */
export const escribirMovidas = (source: string, movidas: ReadonlyMap<string, string>): string => {
  const pendientes = new Map(movidas);
  return source.split(/\r?\n/).map((l) => {
    const nueva = pendientes.get(l.trim());
    if (nueva === undefined) return l;
    pendientes.delete(l.trim());
    return l.replace(l.trim(), () => nueva);
  }).join("\n");
};
