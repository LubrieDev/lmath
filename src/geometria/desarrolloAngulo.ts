import type { AnguloFigura } from "./contratos";
import { gradosEntre, tipoAngulo } from "./angulos";
import { enLineas } from "./desarrollo";
import { conMinutos, gradosExactos, sexagesimal, sexagesimalLatex, type Sexagesimal } from "./grados";
import { rac } from "../math/racional";
import { multiploLatex } from "../solver/valorExacto";
import { entero, entre, type Valor } from "./surdo";

export type ReglaAngulo = "decimal" | "sexagesimal" | "radianes" | "grados" | "coterminal" | "derivado";
export interface PasoAngulo { readonly regla: ReglaAngulo; readonly tex: string }

const corto = (n: number): string => String(Number(n.toFixed(6)));
export const medidaDeAngulo = (a: AnguloFigura): Valor => a.giro ?? a.grados ?? gradosEntre(a.vertice, ...a.lados);
export const esEntero = (v: Valor): boolean => Math.abs(v.n - Math.round(v.n)) < 1e-9;
export const nombreAngulo = (a: AnguloFigura): string => `\\angle ${a.nombres.join("")}`;
export const tipoDe = (a: AnguloFigura) => tipoAngulo((a.grados ?? gradosEntre(a.vertice, ...a.lados)).n);

/** Con π si es una fracción de la media vuelta; si no, con seis decimales. */
export function radianesDe(v: Valor): string {
  const x = entre(v, entero(180)).x, q = v.n === 0 ? null : x?.length === 1 && x[0].r === 1n ? rac(x[0].c.n, x[0].c.d) : null;
  return q && q.d <= 3600n ? multiploLatex(q, "\\pi") : `\\approx ${corto(v.n * Math.PI / 180)}`;
}
const conDecimal = (v: Valor): string => { const s = radianesDe(v); return s.startsWith("\\approx") ? s : `=${s}\\approx ${corto(v.n * Math.PI / 180)}`; };

/** El de una vuelta que acaba en el mismo lado, de 0° a 360°; `null` si ya lo es. */
export function coterminalDe(a: AnguloFigura): { readonly vueltas: number; readonly grados: number } | null {
  if (!a.giro || (a.giro.n > 0 && a.giro.n <= 360)) return null;
  const vueltas = Math.floor(a.giro.n / 360);
  return { vueltas, grados: Number((a.giro.n - 360 * vueltas).toFixed(9)) };
}

const columna = ({ g, m, s }: Sexagesimal): string => `${g}^\\circ ${String(m).padStart(2, "0")}'${String(s).padStart(2, "0")}''`;
/** La resta en columnas, llevando un grado a minutos y un minuto a segundos. */
function restar(total: number, de: Valor, queda: Valor): string {
  if (esEntero(de)) return `${total}^\\circ-${gradosExactos(de)}=${gradosExactos(queda)}`;
  const s = sexagesimal(de), arriba = s.s ? `${total - 1}^\\circ 59'60''` : `${total - 1}^\\circ 60'00''`;
  return `\\begin{array}{r}${arriba}\\\\-\\ ${columna(s)}\\\\\\hline ${columna(sexagesimal(queda))}\\end{array}`;
}

export function pasosAngulo(a: AnguloFigura): readonly PasoAngulo[] {
  const v = medidaDeAngulo(a), abs = { ...v, n: Math.abs(v.n) }, s = sexagesimal(v), pasos: PasoAngulo[] = [], signo = v.n < 0 ? "-" : "";
  if (a.derivado) {
    const { clase, de } = a.derivado;
    pasos.push({ regla: "derivado", tex: clase === "opuesto" ? `${nombreAngulo(a)}=${gradosExactos(de)}` : restar(clase === "complemento" ? 90 : clase === "suplemento" ? 180 : 360, de, v) });
  }
  const escrito = a.escrito ?? "", radianes = /\\pi|rad/.test(escrito);
  if (radianes) pasos.push({ regla: "grados", tex: `${escrito.replace("\\,\\text{rad}", "")}\\cdot\\frac{180^\\circ}{\\pi}${esEntero(v) ? "=" : "\\approx "}${gradosExactos(v)}` });
  if (conMinutos(escrito)) {
    const partes = [`${s.g}^\\circ`, ...(s.m ? [`\\frac{${s.m}^\\circ}{60}`] : []), ...(s.s ? [`\\frac{${s.s}^\\circ}{3600}`] : [])];
    pasos.push({ regla: "decimal", tex: enLineas(`${escrito}&=${signo ? `-\\left(${partes.join("+")}\\right)` : partes.join("+")}`, `&\\approx ${gradosExactos(v)}`) });
  } else if (!esEntero(v) && !a.derivado) {
    const g = Math.floor(abs.n), m = (abs.n - g) * 60, enteros = Math.floor(m + 1e-9), seg = (m - enteros) * 60;
    pasos.push({ regla: "sexagesimal", tex: enLineas(`${corto(abs.n - g)}\\cdot 60'&=${corto(m)}'`, ...(seg > 0.005 ? [`${corto(m - enteros)}\\cdot 60''&=${Number(seg.toFixed(2))}''`] : []), `${gradosExactos(v)}&\\approx ${sexagesimalLatex(s)}`) });
  }
  if (!radianes) pasos.push({ regla: "radianes", tex: `${gradosExactos(v)}\\cdot\\frac{\\pi}{180^\\circ}${conDecimal(v)}` });
  const c = coterminalDe(a);
  if (c) pasos.push({ regla: "coterminal", tex: `${gradosExactos(v)}${c.vueltas > 0 ? "-" : "+"}${Math.abs(c.vueltas) === 1 ? "" : `${Math.abs(c.vueltas)}\\cdot `}360^\\circ=${gradosExactos({ n: c.grados, x: null })}` });
  return pasos;
}
