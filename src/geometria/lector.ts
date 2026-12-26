import { evaluarConstante } from "../algebra/evaluador";
import { normalizarEntrada } from "../algebra/parser";
import { insertarProductoImplicito } from "../engine/parsing/productoImplicito";
import type { Lector } from "./construccion";
import { leerSurdo, valor, type Valor } from "./surdo";

/** Valor de una constante, con su forma exacta si es una suma de raíces cuadradas. */
export function leerValor(texto: string): Valor | null {
  let exacto = null;
  try { exacto = leerSurdo(insertarProductoImplicito(normalizarEntrada(texto))); } catch { /* queda el decimal */ }
  if (exacto) return valor(0, exacto);
  const n = evaluarConstante(texto);
  return n === null || !Number.isFinite(n) ? null : valor(n);
}

/** `poner` escribe los valores de los parámetros. Recuerda lo leído: al arrastrar solo cambia un punto. */
export function crearLector(
  poner: (s: string) => string, movidos: ReadonlyMap<string, readonly string[]> = new Map(), memoria = new Map<string, Valor | null>(),
): Lector {
  const valorDe = (texto: string): Valor | null => {
    const s = poner(texto);
    if (!memoria.has(s)) { if (memoria.size > 500) memoria.clear(); memoria.set(s, leerValor(s)); }
    return memoria.get(s) ?? null;
  };
  const pares = new Map<string, readonly Valor[]>();
  for (const [n, par] of movidos) {
    const leido = par.map(valorDe);
    if (leido.every((v) => v !== null)) pares.set(n, leido);
  }
  return { valorDe, usaParametros: (s) => poner(s) !== s, movidos: pares };
}

/** La coordenada escrita más sencilla a menos de unos píxeles de `v`: primero redondas, después finas. */
export function redondearCoordenada(v: number, porPixel: number): string {
  const potencia = (px: number): number => 10 ** Math.ceil(Math.log10(px * porPixel) - 1e-9);
  const fino = potencia(1), grueso = potencia(12);
  const cerca = Math.round(v / grueso) * grueso;
  const paso = Math.abs(cerca - v) <= 5 * porPixel ? grueso : fino;
  const s = (Math.round(v / paso) * paso).toFixed(Math.min(12, Math.max(0, -Math.round(Math.log10(paso)))));
  return Number(s) === 0 ? "0" : s.includes(".") ? s.replace(/\.?0+$/, "") : s;
}

/** Los grados de un punto que se arrastra por su circunferencia: enteros salvo cuando el píxel es mucho más fino. */
export function gradosHacia([x, y]: readonly number[], c: { readonly en: { readonly x: Valor; readonly y: Valor }; readonly radio: Valor }, porPixel: number): string {
  const paso = porPixel / c.radio.n * 180 / Math.PI < 0.05 ? 10 : 1, g = Math.atan2(y - c.en.y.n, x - c.en.x.n) * 180 / Math.PI;
  return String((Math.round(g * paso) / paso + 360) % 360);
}
