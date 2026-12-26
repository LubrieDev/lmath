import { compilarFuncion } from "../algebra/evaluador";
import { desarrollar, limiteDe, FueraDeDominio } from "./serieLocal";
import { reconocerValor } from "./valorExacto";

export type ValorLimite =
  /** `tex` es la forma cerrada; sin ella, `valor` es decimal. `estimado`: leído de los valores de f. */
  | { readonly tipo: "finito"; readonly valor: number; readonly tex: string | null; readonly estimado: boolean }
  | { readonly tipo: "infinito"; readonly signo: 1 | -1; readonly estimado: boolean }
  | { readonly tipo: "oscila" }
  | { readonly tipo: "fuera" }
  | { readonly tipo: "indeterminado" };

export interface ResultadoLimite {
  /** El límite pedido; `no-existe` cuando los laterales no coinciden o la función oscila. */
  readonly valor: ValorLimite | { readonly tipo: "no-existe" };
  /** Solo en un punto finito. */
  readonly izquierda: ValorLimite | null;
  readonly derecha: ValorLimite | null;
}

/** Los últimos valores de una sucesión que se acerca al punto; `null` si no se asientan. */
function estimar(expr: string, variable: string, a: number, lado: 1 | -1): ValorLimite {
  const f = compilarFuncion(expr, variable);
  const valores: number[] = [];
  let reales = 0;
  for (let k = 1; k <= 30; k++) {
    const t = Math.pow(0.37, k);
    const v = f(Number.isFinite(a) ? a + lado * t * Math.max(1, Math.abs(a)) : Math.sign(a) / t);
    if (typeof v === "number" && !Number.isNaN(v)) { valores.push(v); reales++; }
    else if (reales > 0) break;
  }
  if (reales === 0) return { tipo: "fuera" };
  if (reales < 6) return { tipo: "indeterminado" };
  for (let i = valores.length - 4; i >= 1; i--) {
    const v = valores[i + 3];
    const cambio = Math.max(...[0, 1, 2].map((d) => Math.abs(valores[i + d + 1] - valores[i + d])));
    if (Number.isFinite(v) && cambio <= 1e-8 * Math.max(1, Math.abs(v))) {
      const limpio = Math.abs(v) < 1e-7 ? 0 : v;
      return { tipo: "finito", valor: limpio, tex: null, estimado: true };
    }
  }
  const cola = valores.slice(-5);
  if (cola.every((v, i) => Math.abs(v) > 1e6 && Math.sign(v) === Math.sign(cola[0]) && (i === 0 || Math.abs(v) >= Math.abs(cola[i - 1]))))
    return { tipo: "infinito", signo: Math.sign(cola[0]) as 1 | -1, estimado: true };
  return { tipo: "indeterminado" };
}

export function limiteLateral(expr: string, variable: string, a: number, lado: 1 | -1): ValorLimite {
  try {
    const l = limiteDe(desarrollar(expr, variable, { a, lado }));
    if (l.tipo === "finito") return { tipo: "finito", ...reconocerValor(l.valor), estimado: false };
    return l.tipo === "infinito" ? { ...l, estimado: false } : l;
  } catch (e) {
    return e instanceof FueraDeDominio ? { tipo: "fuera" } : estimar(expr, variable, a, lado);
  }
}

function coinciden(a: ValorLimite, b: ValorLimite): boolean {
  if (a.tipo === "infinito" && b.tipo === "infinito") return a.signo === b.signo;
  if (a.tipo !== "finito" || b.tipo !== "finito") return false;
  const holgura = a.estimado || b.estimado ? 1e-6 : 1e-10;
  return Math.abs(a.valor - b.valor) <= holgura * Math.max(1, Math.abs(a.valor));
}

/** `expr` normalizada; `a` puede ser ±∞. */
export function calcularLimite(expr: string, variable: string, a: number, lado: -1 | 0 | 1): ResultadoLimite {
  const concluir = (v: ValorLimite): ResultadoLimite["valor"] => (v.tipo === "oscila" ? { tipo: "no-existe" } : v);
  if (!Number.isFinite(a)) return { valor: concluir(limiteLateral(expr, variable, a, 1)), izquierda: null, derecha: null };
  const izquierda = lado === 1 ? null : limiteLateral(expr, variable, a, -1);
  const derecha = lado === -1 ? null : limiteLateral(expr, variable, a, 1);
  const unico = izquierda === null ? derecha : derecha === null ? izquierda : null;
  if (unico) return { valor: concluir(unico), izquierda, derecha };
  const i = izquierda!, d = derecha!;
  // Con f definida a un solo lado, el límite dentro de su dominio es ese lateral.
  const valor = i.tipo === "fuera" ? concluir(d) : d.tipo === "fuera" ? concluir(i)
    : i.tipo === "oscila" || d.tipo === "oscila" ? { tipo: "no-existe" as const }
    : i.tipo === "indeterminado" || d.tipo === "indeterminado" ? { tipo: "indeterminado" as const }
    : coinciden(i, d) ? (i.tipo === "finito" && !i.estimado ? i : d) : { tipo: "no-existe" as const };
  return { valor, izquierda, derecha };
}
