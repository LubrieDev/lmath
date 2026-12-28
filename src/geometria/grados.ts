import { racionalCercano } from "../solver/valorExacto";
import type { Lector } from "./construccion";
import { cifra } from "./desarrollo";
import { expresionLatex } from "./incognitas";
import { gradosLatex } from "./medidaLatex";
import { deRacional, entero, valor, type Valor } from "./surdo";
import { noTras } from "../algebra/patronAislado";

const GRADO = /°|º|\^\s*(?:\\circ|\{\s*\\circ\s*\})|\\degree/g;
const NUMERO = "(\\d+(?:\\.\\d+)?)";
const SEGUNDOS = "(?:''|′′|’’|[\"″”])", MINUTOS = "(?:['′’](?!['′’]))";
const PARTES = new RegExp(`${NUMERO}\\s*°\\s*(?:${NUMERO}\\s*${MINUTOS})?\\s*(?:${NUMERO}\\s*${SEGUNDOS})?`, "g");
const RAD = noTras(/[a-zA-Z\\]/, /rad(?![a-zA-Z])/g);

const normal = (texto: string): string => texto.replace(GRADO, "°").replace(/\^\s*(?:\{\s*(?:\\prime\s*)+\}|\\prime)/g, (p) => "'".repeat((p.match(/prime/g) ?? []).length));
export const enRadianes = (texto: string): boolean => /\\pi|π/.test(texto) || texto.search(RAD) >= 0;
/** Se escribió con minutos o segundos. */
export const conMinutos = (texto: string): boolean => /['′’"″”]/.test(normal(texto));

/** Un ángulo en grados: `60`, `60°`, `48°34'23"` o, con π o `rad`, en radianes. */
export function leerGrados(texto: string, lector: Lector): Valor | null {
  const s = normal(texto).replace(PARTES, (_, g: string, m?: string, seg?: string) => m || seg ? `(${g}+${m ?? 0}/60+${seg ?? 0}/3600)` : g).replace(/°/g, "");
  if (/['′’"″”]/.test(s)) return null;
  if (!enRadianes(texto)) return lector.valorDe(s);
  const v = lector.valorDe(s.replace(RAD, ""));
  if (!v) return null;
  const g = v.n * 180 / Math.PI, redondo = Math.round(g), r = /\\pi|π/.test(texto) ? racionalCercano(g, 360) : null;
  if (Math.abs(g - redondo) < 1e-9) return entero(redondo);
  return r && Math.abs(Number(r.n) / Number(r.d) - g) < 1e-9 ? valor(0, deRacional(r)) : { n: g, x: null };
}

/** Lo escrito, con su unidad; una expresión con letras se deja como está. */
export function escritoLatex(texto: string): string {
  const s = normal(texto).trim();
  if (conMinutos(s)) return s.replace(PARTES, (_, g: string, m?: string, seg?: string) => `${g}^\\circ${m ? `${m}'` : ""}${seg ? `${seg}''` : ""}`);
  if (s.search(RAD) >= 0) return `${expresionLatex(s.replace(RAD, "").trim())}\\,\\text{rad}`;
  const cuerpo = expresionLatex(s.replace(/°/g, ""));
  return enRadianes(s) || (!s.includes("°") && /[a-zA-Z]/.test(s.replace(/\\[a-zA-Z]+/g, ""))) ? cuerpo : /^-?[\d.]+$/.test(cuerpo) || !/[-+]/.test(cuerpo) ? `${cuerpo}^\\circ` : `\\left(${cuerpo}\\right)^\\circ`;
}

export interface Sexagesimal { readonly g: number; readonly m: number; readonly s: number; readonly negativo: boolean }
export function sexagesimal(v: Valor): Sexagesimal {
  const total = Math.round(Math.abs(v.n) * 360000) / 100, g = Math.floor(total / 3600), m = Math.floor((total - g * 3600) / 60);
  return { g, m, s: Number((total - g * 3600 - m * 60).toFixed(2)), negativo: v.n < 0 };
}
export const sexagesimalLatex = ({ g, m, s, negativo }: Sexagesimal): string => `${negativo ? "-" : ""}${g}^\\circ${m || s ? `${m}'` : ""}${s ? `${s}''` : ""}`;

const corto = (g: number): boolean => Math.abs(g - Number(g.toFixed(2))) < 1e-9;
/** La medida que se pone junto al arco: en grados si son redondos, y si no, con minutos. */
export const medidaAngulo = (v: Valor): string => corto(v.n) || !v.x || !Number.isInteger(sexagesimal(v).s) ? gradosLatex(v.n) : sexagesimalLatex(sexagesimal(v));
export const gradosExactos = (v: Valor): string => corto(v.n) ? gradosLatex(v.n) : `${Number(v.n.toFixed(6))}^\\circ`;
export const radianesLatex = (v: Valor): string | null => v.x && v.x.length === 1 && v.x[0].r === 1n ? cifra(v) : null;
