import { medirArco } from "./circulos";
import type { AnguloFigura, ArcoFigura, Figura } from "./contratos";
import { agrupado, cifra, cuadrado, enLineas, igualA, type Desarrollo } from "./desarrollo";
import { conPiLatex, gradosLatex, medidaLatex } from "./medidaLatex";
import { distancia } from "./medidas";
import { raiz, type Valor } from "./surdo";

export const arcoLatex = (nombres: string): string => `\\overset{\\frown}{${nombres}}`;
const igualPi = (s: string): string => s.startsWith("\\approx") ? `&${s}` : `&=${s}`;

export function desarrolloArco(a: ArcoFigura): readonly Desarrollo[] {
  const m = medirArco(a), r = agrupado(a.radio), r2 = cuadrado(a.radio), g = gradosLatex(a.grados.n);
  const sale: Desarrollo[] = [{ regla: "longitud", tex: enLineas(
    "L&=\\frac{\\pi r\\alpha}{180^\\circ}", `&=\\frac{\\pi\\cdot ${r}\\cdot ${g}}{180^\\circ}`, igualPi(medidaLatex(m.longitud, true))) }];
  if (m.area) {
    const segmento = a.clase === "segmento";
    sale.push({ regla: "area", tex: enLineas(
      `S&=\\frac{\\pi r^2\\alpha}{360^\\circ}${segmento ? "-\\frac{r^2\\sin\\alpha}{2}" : ""}`,
      `&=\\frac{\\pi\\cdot ${r2}\\cdot ${g}}{360^\\circ}${segmento ? `-\\frac{${r2}\\cdot\\sin ${g}}{2}` : ""}`, igualPi(conPiLatex(m.area))) });
  }
  return sale;
}

export function desarrolloInscrito({ nombres: [p, v, q], abarca, grados }: AnguloFigura): readonly Desarrollo[] {
  if (abarca?.clase !== "inscrito" || !grados) return [];
  return [{ regla: "inscritoAngulo", tex: enLineas(
    `\\angle ${p}${v}${q}&=\\frac{${arcoLatex(p + q)}}{2}`, `&=\\frac{${gradosLatex(abarca.arco.n)}}{2}=${gradosLatex(grados.n)}`) }];
}

export interface Tangencia { readonly por: string; readonly centro: string; readonly toques: readonly string[]; readonly cuadrado: Valor; readonly longitud: Valor; readonly fila: number }

/** Las parejas de tangentes desde un punto exterior. */
export function tangenciasDe(f: Figura): readonly Tangencia[] {
  const sale: Tangencia[] = [], nombreEn = (p: unknown): string | null => [...f.puntos.values()].find((q) => q.en === p)?.nombre ?? null;
  for (const r of f.rectas) {
    if (r.clase !== "tangente" || !r.cuadrado || !r.circulo || r.fila === undefined || sale.some((s) => s.fila === r.fila)) continue;
    const suyas = f.rectas.filter((x) => x.clase === "tangente" && x.fila === r.fila);
    sale.push({ por: nombreEn(r.a) ?? "P", centro: r.circulo.centro ?? "O", toques: suyas.flatMap((x) => x.extremos ? [x.extremos[1]] : []), cuadrado: r.cuadrado, longitud: raiz(r.cuadrado), fila: r.fila });
  }
  return sale;
}

export function desarrolloTangencia(s: Tangencia, f: Figura): readonly Desarrollo[] {
  const r = f.rectas.find((x) => x.fila === s.fila && x.cuadrado)!, d = distancia(r.a, r.circulo!.en), T = s.toques[0] ?? "T";
  return [{ regla: "pitagoras", tex: enLineas(
    `${s.por}${T}^2&=${s.por}${s.centro}^2-r^2`, `&=${cuadrado(d)}-${cuadrado(r.circulo!.radio)}=${cifra(s.cuadrado)}`, `${s.por}${T}${igualA(s.longitud)}`) }];
}
