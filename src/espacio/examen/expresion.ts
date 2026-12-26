import { expresionExactaTexto, gradienteGeneral, leerEntradaSimbolica } from "../../CAS/api";
import { exprALatex, simplificarExpr, sinPotenciasInternas } from "../../CAS/api-legado";
import { compilar3D } from "../compilar";
import { NOMBRES_EJE } from "../contratos";
import { derivarP, poliLatex, polinomioDe, valorP, type Poli } from "./algebra";
import { leerPrograma } from "../programa";
import { evaluable } from "./evaluar";
import type { Numero } from "./numero";

/** Una función de `x`, `y`, `z` que se puede escribir, evaluar y derivar sin perder exactitud. */
export interface Expresion {
  /** `null` si saldría demasiado larga para leerse. */
  readonly tex: string | null;
  /** Su forma de suma de monomios, si la tiene. */
  readonly poli: Poli | null;
  readonly en: (p: readonly Numero[]) => Numero;
  readonly derivar: (v: number) => Expresion | null;
}

const LARGO_MAXIMO = 170;
const DECIMAL_LARGO = /\d{9}|\.\d{6}/;
const cabe = (tex: string): string | null => tex.length <= LARGO_MAXIMO ? tex : null;

const deP = (poli: Poli): Expresion => ({
  poli, tex: cabe(poliLatex(poli)), en: (p) => valorP(poli, new Map(NOMBRES_EJE.map((v, i) => [v as string, p[i]]))),
  derivar: (v) => { const d = derivarP(poli, NOMBRES_EJE[v]); return d && deP(d); },
});

const MUESTRAS = [[0.31, 0.47, 0.23], [-0.62, 0.83, 1.1], [1.37, -0.58, 0.71], [2.1, 1.3, -0.4], [-1.7, -1.1, 0.9]] as const;
/** ¿Dan lo mismo dos textos donde ambos existen? La simplificación histórica no trae certificado. */
function iguales(a: string, b: string): boolean {
  const f = compilar3D(a, NOMBRES_EJE), g = compilar3D(b, NOMBRES_EJE);
  if (!f || !g) return false;
  const pares = MUESTRAS.map(([x, y, z]) => [f(x, y, z), g(x, y, z)]).filter(([u, v]) => Number.isFinite(u) || Number.isFinite(v));
  return pares.length > 0 && pares.every(([u, v]) => Math.abs(u - v) <= 1e-9 * (1 + Math.abs(u)));
}
function textoLatex(texto: string): string | null {
  // Simplificar puede cambiar 2/9 por 0.2222…: esa forma se descarta.
  let corto = texto;
  if (texto.length < 400) try { const s = String(simplificarExpr(texto) ?? texto); if (!DECIMAL_LARGO.test(s) && iguales(s, texto)) corto = s; } catch { /* queda la forma directa */ }
  try { return cabe(exprALatex(corto)); } catch { return null; }
}

function deTexto(texto: string): Expresion | null {
  const e = evaluable(texto);
  let tex: string | null | undefined;
  return e && {
    poli: null, en: e.en, get tex() { return tex === undefined ? (tex = textoLatex(texto)) : tex; },
    derivar: (v) => {
      try {
        const entrada = leerEntradaSimbolica(texto, "lmath"), g = entrada && gradienteGeneral(entrada.expresion, [NOMBRES_EJE[v]]);
        return g && g.estado === "calculado" ? leerExpresion(sinPotenciasInternas(expresionExactaTexto(g.valor.expresiones[0][0]))) : null;
      } catch { return null; }
    },
  };
}

export function leerExpresion(texto: string): Expresion | null {
  const p = leerPrograma(texto), poli = p && polinomioDe(p, NOMBRES_EJE);
  return poli ? deP(poli) : deTexto(texto);
}
export const expresionDe = deP;
