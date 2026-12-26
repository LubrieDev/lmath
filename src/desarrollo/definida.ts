import { compilarFuncion } from "../algebra/evaluador";
import { normalizarEntrada } from "../algebra/parser";
import type { Nodo } from "../algebra/expr/nodo";
import { insertarProductoImplicito } from "../engine/parsing/productoImplicito";
import { barrowCerrado } from "../math/simbolico/constanteCerrada";
import type { Paso } from "./contratos";
import { leerNodo, nodoLatex, sinParentesis } from "./escritura";
import { integrarPorPasos } from "./integral";
import { entreParentesis } from "./polinomios";

/** Lo que el panel ya sabe de la integral: el desarrollo nunca dice otra cosa. */
export interface ValorIntegral {
  readonly valor: number | null;
  /** El valor escrito, y si es exacto. */
  readonly cuerpo: string | null;
  readonly exacto: boolean;
  readonly impropia: boolean;
  readonly diverge: boolean;
}
export interface IntegralEscrita { readonly integrando: string; readonly a: string; readonly b: string; readonly variable: string }

const esInfinito = (s: string): boolean => /\\infty|Infinity|∞/.test(s);
const nodoDeTexto = (s: string): Nodo => leerNodo(insertarProductoImplicito(normalizarEntrada(s)));
const numeroDe = (n: Nodo): number => { const v = compilarFuncion(n.toString(), "x")(0); return typeof v === "number" ? v : NaN; };
const decimal = (v: number): string => String(parseFloat(v.toPrecision(6))).replace(/e([+-]?)0*(\d+)/, (_, s: string, k: string) => `\\cdot 10^{${s === "-" ? "-" : ""}${k}}`);
const yaEsNumero = (tex: string): boolean => /^-?\d+$/.test(tex);

/** Una primitiva del motor más larga que esto ya no se lee como un renglón. */
const MAX_AJENA = 260;
interface Extremo { readonly tex: string; readonly nodo: Nodo | null; readonly valor: number; readonly limite: string | null }
function extremo(texto: string, letra: string, lado: "+" | "-", existe: (x: number) => boolean): Extremo {
  if (esInfinito(texto)) { const tex = `${/^\s*-/.test(texto) ? "-" : ""}\\infty`; return { tex, nodo: null, valor: tex === "\\infty" ? Infinity : -Infinity, limite: `${letra}\\to ${tex}` }; }
  const nodo = nodoDeTexto(texto), tex = nodoLatex(nodo), valor = numeroDe(nodo);
  return { tex, nodo, valor, limite: Number.isFinite(valor) && !existe(valor) ? `${letra}\\to ${/^-?[\da-z\\]+$/.test(tex) ? tex : entreParentesis(tex)}^{${lado}}` : null };
}

/** `∫ₐᵇ f dx`: una primitiva regla a regla y después la regla de Barrow. */
export function desarrollarDefinida(it: IntegralEscrita, visto: ValorIntegral): Paso[] {
  const x = /^[a-zA-Z]$/.test(it.variable) ? it.variable : "x", f = nodoDeTexto(it.integrando), enX = (n: Nodo): string => nodoLatex(n, { x });
  const g = compilarFuncion(f.toString(), "x"), existe = (h: (v: number) => unknown) => (v: number): boolean => { const y = h(v); return typeof y === "number" && Number.isFinite(y); };
  const fuera = sinParentesis(f), sumaEscrita = fuera.type === "OperatorNode" && (fuera.op === "+" || (fuera.op === "-" && fuera.args.length === 2)), dentro = sumaEscrita ? entreParentesis(enX(f)) : enX(f), sinLimites = `\\int ${dentro}\\,d${x}`;
  const A = extremo(it.a, "\\alpha", "+", existe(g)), B = extremo(it.b, "\\beta", "-", existe(g)), definida = `\\int_{${A.tex}}^{${B.tex}} ${dentro}\\,d${x}`;
  const muestras = Number.isFinite(A.valor) && Number.isFinite(B.valor) ? [0.2, 0.37, 0.61, 0.83].map((t) => A.valor + t * (B.valor - A.valor)) : [];
  const propia = integrarPorPasos(it.integrando, { x, muestras }), motor = propia ? null : integrarPorPasos(it.integrando, { x, muestras, conMotor: true });
  const p = propia ?? (motor && enX(motor.F).length <= MAX_AJENA ? motor : null);
  const aproximado = (): Paso[] => visto.valor === null ? [] : [{ tex: `${definida}\\approx ${decimal(visto.valor)}`, aviso: "numerica" }];
  if (visto.diverge) return [...(p ? primitiva() : [{ tex: definida }]), { tex: definida, aviso: "diverge" }];
  if (!p) {
    if (visto.exacto && visto.cuerpo) return [{ tex: `${definida}=${visto.cuerpo}`, aviso: "salto" }];
    return [{ tex: sinLimites, aviso: "sinPrimitiva" }, ...aproximado()];
  }
  function primitiva(): Paso[] {
    return p!.vueltas.map((v, i) => ({ tex: `${i === 0 ? sinLimites : ""}=${v.tex}`, formulas: v.formulas, ...(v.reglas ? { reglas: v.reglas } : {}) }));
  }
  const F = enX(p.F), Fn = compilarFuncion(p.F.toString(), "x"), existeF = existe(Fn);
  const enF = (e: Extremo, letra: string, lado: "+" | "-"): Extremo => e.limite || !Number.isFinite(e.valor) || existeF(e.valor) ? e : { ...e, limite: `${letra}\\to ${e.tex}^{${lado}}` };
  const a = enF(A, "\\alpha", "+"), b = enF(B, "\\beta", "-"), limites = [b.limite, a.limite].filter((l) => l !== null);
  const corchete = (desde: string, hasta: string): string => `\\left[${F}\\right]_{${desde}}^{${hasta}}`;
  const pasos = primitiva(), simbolica = ![a, b].every((e) => e.nodo === null || Number.isFinite(e.valor));
  const barrow = { reglas: ["barrow"] as const, formulas: [`\\int_{a}^{b} f\\left(x\\right)dx=F\\left(b\\right)-F\\left(a\\right)`] };
  if (limites.length > 0) {
    pasos.push({ ...barrow, tex: `${definida}=\\lim_{${limites.length > 1 ? `\\substack{${limites.join("\\\\")}}` : limites[0]}}${corchete(a.limite ? "\\alpha" : a.tex, b.limite ? "\\beta" : b.tex)}` });
    if (visto.cuerpo === null) return pasos;
    pasos.push({ tex: `=${visto.exacto ? visto.cuerpo : `${cierre() ?? ""}`}` });
    if (pasos[pasos.length - 1].tex === "=") { pasos.pop(); return [...pasos, ...aproximado()]; }
    return conDecimal();
  }
  const Fb = Fn(b.valor), Fa = Fn(a.valor);
  if (!simbolica && (visto.valor === null || typeof Fb !== "number" || typeof Fa !== "number" || Math.abs(Fb - Fa - visto.valor) > 1e-6 * (1 + Math.abs(visto.valor))))
    return [{ tex: definida }, ...aproximado()];
  pasos.push({ ...barrow, tex: `${definida}=${corchete(a.tex, b.tex)}` });
  const sustituida = (e: Extremo): string => nodoLatex(p.F, { x: e.tex });
  pasos.push({ reglas: ["sustituir"], tex: `=${entreParentesis(sustituida(b))}-${entreParentesis(sustituida(a))}` });
  if (simbolica) return pasos;
  const cerrado = visto.exacto && visto.cuerpo ? visto.cuerpo : cierre();
  if (cerrado === null) return [...pasos, { tex: `\\approx ${decimal(visto.valor!)}` }];
  pasos.push({ tex: `=${cerrado}` });
  return conDecimal();

  function cierre(): string | null { return a.nodo && b.nodo && visto.valor !== null ? barrowCerrado(p!.F, a.nodo, b.nodo, visto.valor, 1e-6) : null; }
  function conDecimal(): Paso[] {
    const ultimo = pasos[pasos.length - 1], tex = ultimo.tex.slice(1);
    if (visto.valor === null || yaEsNumero(tex)) return pasos;
    const d = decimal(visto.valor), justo = Number(d) === visto.valor && d.length <= 6;
    return [...pasos.slice(0, -1), { ...ultimo, tex: `${ultimo.tex}${justo ? "=" : "\\approx "}${d}` }];
  }
}
