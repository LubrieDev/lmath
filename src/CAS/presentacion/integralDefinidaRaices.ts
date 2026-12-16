import type { Polinomio } from "../../math/polinomio";
import type { Racional } from "../../math/racional";
import type { PeticionConvergenciaRacional } from "../consumidores/convergenciaRacional";
import { verificarIntegralDefinidaRaices, type IntegralDefinidaRaices } from "../consumidores/integralDefinidaRaices";
import { conRecursos, type ResultadoExacto } from "../transformar/exactos/proveedores";
import { FalloProveedor, type OpcionesExactas } from "../transformar/exactos/recursos";
import { EscritorExacto, ErrorPresentacion } from "./latex";
export interface PresentacionIntegralRaices { readonly latex: string; readonly semantica: "valor-real-con-fases-principales" }

/** A constant expression of rational numbers and finite algebraic root sums.
 * Every Log is evaluated separately: log(b-a)-log(c-a) is not rewritten as
 * log((b-a)/(c-a)), which could change its principal phase. */
export function presentarIntegralDefinidaRaices(s: PeticionConvergenciaRacional, v: IntegralDefinidaRaices,
  opciones: OpcionesExactas = {}): ResultadoExacto<PresentacionIntegralRaices> {
  return conRecursos(opciones, p => {
    const comprobada = verificarIntegralDefinidaRaices(s, v, { recursos: p.r }); p.r.paso(0);
    if (!comprobada) throw new FalloProveedor("entrada-invalida", "valor definido de raíces sin certificado válido");
    if (v.tipo !== "valor") throw new FalloProveedor("no-soportado", "integral divergente sin constante finita");
    try {
      const w = new EscritorExacto(), a = "\\alpha", ts: string[] = [];
      const pol = (f: Polinomio): string => {
        const terminos: string[] = [];
        for (let i = f.length - 1; i >= 0; i--) {
          p.r.paso(); const q = f[i]; if (!q.n) continue;
          const c = q.n < 0n ? { n: -q.n, d: q.d } : q, t = !i ? "" : i === 1 ? a : `${a}^{${i}}`;
          const coef = c.n === c.d && i ? "" : w.racional(c);
          terminos.push(`${q.n < 0n ? "-" : terminos.length ? "+" : ""}${coef}${coef && t ? "\\," : ""}${t}`);
        }
        return w.texto(terminos.join("") || "0");
      };
      const ponderar = (q: Racional, t: string, primero: boolean): string => {
        const c = q.n < 0n ? { n: -q.n, d: q.d } : q;
        return `${q.n < 0n ? "-" : primero ? "" : "+"}${c.n === c.d ? "" : `${w.racional(c)}\\,`}${t}`;
      };
      if (v.valor.racional.n) ts.push(w.racional(v.valor.racional));
      const L = v.valor.logaritmos;
      if (L !== null) {
        const S = pol(L.polinomio), r = `\\left(${pol(L.residuos)}\\right)`;
        const sobre = (condicion: string) => `\\sum_{\\substack{${S}=0\\\\${condicion}}}`;
        const superior = sobre(`\\operatorname{Im}(${a})>0`);
        if (L.terminos.length) {
          const logs = (complejo: boolean) => {
            const terminos: string[] = [];
            for (const t of L.terminos) {
              p.r.paso(); if (!t.coeficiente.n) continue;
              const arg = t.punto.n ? `${w.racional(t.punto)}-${a}` : `-${a}`;
              const log = complejo ? `\\operatorname{Log}\\left(${arg}\\right)` : `\\log\\left|${arg}\\right|`;
              terminos.push(ponderar(t.coeficiente, log, !terminos.length));
            }
            return `\\left(${terminos.join("") || "0"}\\right)`;
          };
          ts.push(`${sobre(`${a}\\in\\mathbb{R}`)}${r}${logs(false)}`);
          ts.push(`2\\operatorname{Re}${superior}${r}${logs(true)}`);
        }
        if (L.fase.n) {
          const q = p.r.producto(L.fase, p.r.racional(2n));
          ts.push(`${w.racional(q)}\\pi\\operatorname{Im}${superior}${r}`);
        }
      }
      const latex = w.texto(ts.map((t, i) => i && !t.startsWith("-") ? `+${t}` : t).join("") || "0");
      p.r.reservar(latex.length);
      return { latex, semantica: "valor-real-con-fases-principales" };
    } catch (error) {
      if (error instanceof ErrorPresentacion) throw new FalloProveedor(error.motivo, "presentación del valor de raíces");
      throw error;
    }
  });
}
