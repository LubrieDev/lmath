import { type MathNode, parse } from "mathjs";
import { compilarFuncion } from "../algebra/evaluador";
import { type E, div, leerNormalizada, letrasDe, poner } from "../expresiones/arbol";
import { anula, simple } from "../expresiones/ceros";
import { constanteVale } from "../expresiones/condiciones";
import { condicionesDe, hechosDe } from "../expresiones/condicionesEscritas";
import { latex, partes } from "../expresiones/escribir";
import { evaluar } from "../expresiones/evaluar";
import { contexto, mejorForma } from "../expresiones/formas";
import { normalizarEntrada } from "../algebra/parser";
import { derivarExpr } from "./derivar";

const LARGO_MAXIMO = 90, HOLGURA = 1e-6;

/** El valor en el punto, si la función existe allí: las elementales son continuas en todo su dominio. */
function enElPunto(f: E, letra: string, p: E): E | null {
  const v = poner(f, letra, p);
  return Number.isFinite(evaluar(v)) && condicionesDe(v).every(constanteVale) ? simple(v) : null;
}
/** `dom(f, condición)` sin su condición: que se cumple en el punto se comprueba aparte. */
const sinGuardas = (d: string): string => parse(d).transform((n) => {
  const f = n as unknown as { type: string; fn?: { name?: string }; args: MathNode[] };
  return f.type === "FunctionNode" && f.fn?.name === "dom" ? f.args[0] : n;
}).toString();
function derivadaEn(f: E, letra: string, p: E): E | null {
  const d = derivarExpr(normalizarEntrada(latex(poner(f, letra, { t: "sim", s: "x" }))));
  if (d === null || !Number.isFinite(compilarFuncion(d, "x")(evaluar(p)) as number)) return null;
  return enElPunto(leerNormalizada(sinGuardas(d)).e, "x", p);
}

/** La forma exacta de un límite, o `null` si no se demuestra. Sin `valor` conocido solo vale la continuidad. */
export function limiteExacto(expr: string, letra: string, punto: string, valor: number | null): { valor: number; tex: string } | null {
  try {
    const f = leerNormalizada(expr).e, p = leerNormalizada(punto).e;
    if (letrasDe(p).length || letrasDe(f).some((l) => l !== letra)) return null;
    const corta = mejorForma(f, contexto(hechosDe(condicionesDe(f))));
    const porDefinicion = (g: E): E | null => {
      // f(a) = g(a) = 0 y g′(a) ≠ 0: f/g tiende a f′(a)/g′(a) por la propia definición de derivada.
      const [n, d] = partes(g);
      if (!anula(poner(n, letra, p)) || !anula(poner(d, letra, p))) return null;
      const a = derivadaEn(n, letra, p), b = derivadaEn(d, letra, p);
      return a && b && !anula(b) && Math.abs(evaluar(b)) > 1e-12 ? simple(div(a, b)) : null;
    };
    const v = enElPunto(corta, letra, p) ?? enElPunto(f, letra, p) ?? (valor === null ? null : porDefinicion(corta) ?? porDefinicion(f));
    if (!v) return null;
    const n = evaluar(v);
    if (valor !== null && !(Math.abs(n - valor) <= HOLGURA * Math.max(1, Math.abs(valor)))) return null;
    const tex = latex(v);
    return tex.length <= LARGO_MAXIMO ? { valor: n, tex } : null;
  } catch { return null; }
}
