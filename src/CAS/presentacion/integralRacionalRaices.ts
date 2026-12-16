import type { Expresion } from "../nucleo/expresion";
import type { Polinomio } from "../../math/polinomio";
import { conRecursos, type ResultadoExacto } from "../transformar/exactos/proveedores";
import { FalloProveedor, type OpcionesExactas } from "../transformar/exactos/recursos";
import { verificarPrimitivaRacionalRaices, type PrimitivaRacionalRaices } from "../consumidores/integralRacionalRaices";
import { EscritorExacto, ErrorPresentacion } from "./latex";

export interface PresentacionPrimitivaRaices {
  readonly latex: string;
  readonly dominioLatex: string;
  readonly semantica: "raices-reales-y-pares-conjugados-completos";
}
/** Checked, bounded display of the structured value. It does not add parsing or
 * evaluation of root sums to the scalar AST, nor render a host integral block. */
export function presentarPrimitivaRacionalRaices(e: Expresion, variable: string, v: PrimitivaRacionalRaices,
  opciones: OpcionesExactas = {}): ResultadoExacto<PresentacionPrimitivaRaices> {
  return conRecursos(opciones, p => {
    const verificada = verificarPrimitivaRacionalRaices(e, variable, v, { recursos: p.r });
    // A boolean checker may have ended the shared session. Preserve its actual
    // cancellation/budget/deadline before diagnosing a false certificate.
    p.r.paso(0);
    if (!verificada)
      throw new FalloProveedor("entrada-invalida", "primitiva de raíces sin certificado válido");
    try {
      const w = new EscritorExacto(), x = w.nombre(variable), a = "\\alpha";
      const pol = (f: Polinomio, nombre: string): string => {
        const ts: string[] = [];
        for (let i = f.length - 1; i >= 0; i--) {
          p.r.paso(); const q = f[i]; if (!q.n) continue;
          const coef = q.n < 0n ? { n: -q.n, d: q.d } : q;
          const potencia = i === 0 ? "" : i === 1 ? nombre : `${nombre}^{${i}}`;
          const valor = coef.n === coef.d && i > 0 ? potencia : `${w.racional(coef)}${potencia ? `\\,${potencia}` : ""}`;
          ts.push(`${q.n < 0n ? "-" : ts.length ? "+" : ""}${valor}`);
        }
        return w.texto(ts.join("") || "0");
      };
      const h = v.hermite, ts: string[] = [];
      if (h.polinomio.length) ts.push(pol(h.polinomio, x));
      if (h.racional.numerador.length) ts.push(`\\frac{${pol(h.racional.numerador, x)}}{${pol(h.racional.denominador, x)}}`);
      if (v.logaritmos !== null) {
        const S = pol(h.resto.denominador, a), r = pol(v.logaritmos.residuos, a);
        const coef = `\\left(${r}\\right)`, arg = `\\left(${x}-${a}\\right)`;
        ts.push(`\\sum_{\\substack{${S}=0\\\\${a}\\in\\mathbb{R}}}${coef}\\log\\left|${x}-${a}\\right|`);
        ts.push(`2\\operatorname{Re}\\sum_{\\substack{${S}=0\\\\\\operatorname{Im}(${a})>0}}${coef}\\operatorname{Log}${arg}`);
      }
      const latex = w.texto(ts.map((t, i) => i && !t.startsWith("-") ? `+${t}` : t).join("") || "0");
      const exclusiones = h.exclusiones.map(q => `${pol(q, x)}\\ne0`);
      const dominioLatex = w.texto(exclusiones.length ? `\\left\\{${x}\\in\\mathbb{R}\\;\\middle|\\;${exclusiones.join(",\\;")}\\right\\}` : `${x}\\in\\mathbb{R}`);
      w.texto(latex + dominioLatex);
      return { latex, dominioLatex, semantica: "raices-reales-y-pares-conjugados-completos" };
    } catch (error) {
      if (error instanceof ErrorPresentacion) throw new FalloProveedor(error.motivo, "presentación de suma de raíces");
      throw error;
    }
  });
}
