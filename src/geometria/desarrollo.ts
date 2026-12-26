import { decimalLatex } from "../solver/valorExacto";
import type { Figura, PoligonoFigura } from "./contratos";
import { gradosLatex, medidaLatex } from "./medidaLatex";
import { area, esRecto, resta, suma } from "./medidas";
import { medirTriangulo, radioCircunscrito, radioInscrito, siguientes } from "./notables";
import { entero, entre, menos, por, raiz, seguroIguales, surdoLatex, type Valor } from "./surdo";

export type Regla = "cosenos" | "senos" | "suma" | "area" | "pitagoras" | "circunscrito" | "inscrito"
  | "interior" | "central" | "lado" | "apotema" | "radio" | "altura" | "diagonal" | "perimetro" | "longitud" | "inscritoAngulo" | "metricas" | "heron" | "baseAltura";
export interface Desarrollo { readonly regla: Regla; readonly tex: string }

export const cifra = (v: Valor): string => surdoLatex(v) ?? decimalLatex(v.n);
const simple = (s: string): boolean => /^\d+(\.\d+)?$/.test(s);
const entreParentesis = (s: string): string => `\\left(${s}\\right)`;
export const agrupado = (v: Valor): string => { const s = cifra(v); return simple(s) || /^\d*\\sqrt\{\d+\}$/.test(s) ? s : entreParentesis(s); };
export const cuadrado = (v: Valor): string => { const s = cifra(v); return `${simple(s) ? s : entreParentesis(s)}^2`; };
const redondo = (g: number): boolean => Math.abs(g - Number(g.toFixed(2))) < 1e-9;
export const enLineas = (...lineas: string[]): string => `\\begin{aligned}${lineas.join("\\\\[3pt]")}\\end{aligned}`;
export const igualA = (v: Valor): string => { const s = medidaLatex(v); return s.startsWith("\\approx") ? `&${s}` : `&=${s}`; };

/** Un factor positivo: una fracción o un radical no necesitan paréntesis, una suma sí. */
export const factor = (v: Valor): string => v.n > 0 && v.x?.length === 1 ? cifra(v) : agrupado(v);
const racional = (v: Valor): boolean => v.x !== null && v.x.every(({ r }) => r === 1n);

/** El área a partir de los tres lados, cuando los tres son racionales. */
export function desarrolloHeron(l: readonly Valor[], m: readonly string[]): Desarrollo | null {
  if (!l.every(racional)) return null;
  const s = entre(suma(l), entero(2)), factores = [s, ...l.map((x) => menos(s, x))], dentro = factores.reduce(por);
  return { regla: "heron", tex: enLineas(
    `s&=\\frac{${m.join("+")}}{2}=\\frac{${l.map(cifra).join("+")}}{2}=${cifra(s)}`,
    `S&=\\sqrt{s\\left(s-${m[0]}\\right)\\left(s-${m[1]}\\right)\\left(s-${m[2]}\\right)}`,
    `&=\\sqrt{${factores.map(factor).join("\\cdot ")}}=\\sqrt{${cifra(dentro)}}`, igualA(raiz(dentro))) };
}

/** Fórmula, sustitución y resultado de lo que se dedujo de un triángulo, en el orden en que se calculó. */
export function desarrolloDe(p: PoligonoFigura, f: Figura): readonly Desarrollo[] {
  const V = p.nombres, m = V.map((n) => n.toLowerCase()), t = medirTriangulo([p.vertices[0], p.vertices[1], p.vertices[2]], p.resuelto?.lados ?? p.dado?.lados), l = t.l;
  const sale: Desarrollo[] = [], S = area(p.vertices), r = p.resuelto, ang = (k: number): string => gradosLatex(r!.angulos[k].n);
  const signo = (...ks: number[]): string => ks.every((k) => redondo(r!.angulos[k].n)) ? "=" : "\\approx ";
  const recto = [0, 1, 2].find((k) => r ? seguroIguales(r.angulos[k], entero(90)) : esRecto(t.v[k], t.v[(k + 1) % 3], t.v[(k + 2) % 3]));

  for (const { regla, k, desde: d } of r?.pasos ?? []) {
    const [i, j] = siguientes(k);
    if (regla === "cosenosLado") sale.push({ regla: "cosenos", tex: enLineas(
      `${m[k]}^2&=${m[i]}^2+${m[j]}^2-2${m[i]}${m[j]}\\cos ${V[k]}`,
      `&=${cuadrado(l[i])}+${cuadrado(l[j])}-2\\cdot ${agrupado(l[i])}\\cdot ${agrupado(l[j])}\\cdot\\cos ${ang(k)}`, `${m[k]}${igualA(l[k])}`) });
    else if (regla === "cosenosAngulo") sale.push({ regla: "cosenos", tex: enLineas(
      `\\cos ${V[k]}&=\\frac{${m[i]}^2+${m[j]}^2-${m[k]}^2}{2${m[i]}${m[j]}}`,
      `&=\\frac{${cuadrado(l[i])}+${cuadrado(l[j])}-${cuadrado(l[k])}}{2\\cdot ${agrupado(l[i])}\\cdot ${agrupado(l[j])}}`,
      `${V[k]}&${signo(k)}${ang(k)}`) });
    else if (regla === "suma") sale.push({ regla, tex: enLineas(`${V[k]}&=180^\\circ-${V[Math.min(i, j)]}-${V[Math.max(i, j)]}`, `&${signo(i, j)}180^\\circ-${ang(Math.min(i, j))}-${ang(Math.max(i, j))}=${ang(k)}`) });
    else if (regla === "senosLado") sale.push({ regla: "senos", tex: enLineas(
      `\\frac{${m[k]}}{\\sin ${V[k]}}&=\\frac{${m[d]}}{\\sin ${V[d]}}`,
      `${m[k]}&=\\frac{${agrupado(l[d])}\\cdot\\sin ${ang(k)}}{\\sin ${ang(d)}}`, igualA(l[k])) });
    else sale.push({ regla: "senos", tex: enLineas(
      `\\sin ${V[k]}&=\\frac{${m[k]}\\cdot\\sin ${V[d]}}{${m[d]}}=\\frac{${agrupado(l[k])}\\cdot\\sin ${ang(d)}}{${agrupado(l[d])}}`,
      r!.angulos[k].n > 90 ? `${V[k]}&${signo(k)}180^\\circ-${gradosLatex(180 - r!.angulos[k].n)}=${ang(k)}` : `${V[k]}&${signo(k)}${ang(k)}`) });
  }
  if (recto !== undefined) {
    const [i, j] = siguientes(recto);
    sale.push({ regla: "pitagoras", tex: enLineas(`${m[recto]}^2&=${m[i]}^2+${m[j]}^2`, `${cuadrado(l[recto])}&=${cuadrado(l[i])}+${cuadrado(l[j])}`) });
    if (f.rectas.some((q) => q.clase === "altura" && q.desde?.vertice === V[recto] && q.desde.figura.join() === V.join())) {
      const c = m[recto], partes = [i, j].map((q) => entre(por(l[q], l[q]), l[recto])), h = entre(por(l[i], l[j]), l[recto]);
      sale.push({ regla: "metricas", tex: enLineas(
        ...[i, j].flatMap((q, k) => [`${m[q]}^2&=${c}\\cdot ${"mn"[k]}`, `${"mn"[k]}&=\\frac{${cuadrado(l[q])}}{${cifra(l[recto])}}=${cifra(partes[k])}`]),
        "h^2&=m\\cdot n", `h${igualA(h)}`) });
    }
    sale.push({ regla: "area", tex: enLineas(`S&=\\frac{${m[i]}\\cdot ${m[j]}}{2}=\\frac{${agrupado(l[i])}\\cdot ${agrupado(l[j])}}{2}`, igualA(S)) });
  } else if (r) {
    const exacto = [0, 1, 2].find((q) => r.angulos[q].x !== null), k = exacto ?? 2, [i, j] = siguientes(k);
    const heron = exacto === undefined ? desarrolloHeron(l, m) : null;
    sale.push(heron ?? { regla: "area", tex: enLineas(`S&=\\tfrac{1}{2}\\,${m[i]}\\,${m[j]}\\sin ${V[k]}`,
      `&=\\tfrac{1}{2}\\cdot ${agrupado(l[i])}\\cdot ${agrupado(l[j])}\\cdot\\sin ${ang(k)}`, igualA(S)) });
  } else {
    const u = resta(t.v[1], t.v[0]), w = resta(t.v[2], t.v[0]), con = (v: Valor): string => v.n < 0 ? `\\left(${cifra(v)}\\right)` : agrupado(v);
    sale.push({ regla: "area", tex: enLineas(
      `\\overrightarrow{${V[0]}${V[1]}}&=\\left(${cifra(u.x)},\\ ${cifra(u.y)}\\right)`, `\\overrightarrow{${V[0]}${V[2]}}&=\\left(${cifra(w.x)},\\ ${cifra(w.y)}\\right)`,
      `S&=\\tfrac{1}{2}\\left|${con(u.x)}\\cdot ${con(w.y)}-${con(u.y)}\\cdot ${con(w.x)}\\right|`, igualA(S)) });
  }
  const pide = (clase: string, centro: string): boolean => f.circulos.some((c) => c.notable?.clase === clase && c.notable.figura === p.nombres)
    || [...f.puntos.values()].some((q) => q.notable?.centro === centro && q.notable.figura === p.nombres);
  if (pide("circunscrito", "circuncentro")) sale.push({ regla: "circunscrito", tex: enLineas(
    `R&=\\frac{${m.join("\\,")}}{4S}=\\frac{${l.map(agrupado).join("\\cdot ")}}{4\\cdot ${agrupado(S)}}`, igualA(radioCircunscrito(t))) });
  if (pide("inscrito", "incentro")) {
    const s = entre(suma(l), entero(2));
    sale.push({ regla: "inscrito", tex: enLineas(`s&=\\frac{${m.join("+")}}{2}=${cifra(s)}`, `r&=\\frac{S}{s}=\\frac{${cifra(S)}}{${cifra(s)}}`, igualA(radioInscrito(t))) });
  }
  return sale;
}
