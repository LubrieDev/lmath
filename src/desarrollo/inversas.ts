import { evaluarConstante } from "../algebra/evaluador";
import { ecuacionALatex } from "../algebra/latex";
import { normalizarEntrada } from "../algebra/parser";
import { tieneDobleSigno } from "../engine/parsing/dobleSigno";
import { insertarProductoImplicito } from "../engine/parsing/productoImplicito";
import { despejar } from "../solver/despejar";

/** Un ángulo como fracción de π: `[1, 6]` es π/6. */
type Angulo = readonly [number, number];
const angulo = ([n, d]: Angulo): string => n === 0 ? "0" : `${n < 0 ? "-" : ""}${d === 1 ? `${Math.abs(n) === 1 ? "" : Math.abs(n)}\\pi` : `\\frac{${Math.abs(n) === 1 ? "" : Math.abs(n)}\\pi}{${d}}`}`;
const CUADRADOS: Record<"sin" | "tan", readonly (readonly [number, Angulo])[]> = {
  sin: [[0, [0, 1]], [1 / 4, [1, 6]], [1 / 2, [1, 4]], [3 / 4, [1, 3]], [1, [1, 2]]],
  tan: [[0, [0, 1]], [1 / 3, [1, 6]], [1, [1, 4]], [3, [1, 3]]],
};
const notable = (de: "sin" | "tan", k: number): Angulo | null => {
  const a = CUADRADOS[de].find(([c]) => Math.abs(c - k * k) < 1e-12)?.[1];
  return a ? [Math.sign(k) * a[0], a[1]] : null;
};
const mas = (a: Angulo, periodo: string): string => a[0] === 0 ? periodo : `${angulo(a)}+${periodo}`;

/** Todas las soluciones de `sin x = k`, `cos x = k` o `tan x = k` con `k` notable. */
function periodicas(f: string, k: number): string[] | null {
  const nombre = /^\s*(sin|cos|tan)\s*\(\s*x\s*\)\s*$/.exec(f)?.[1];
  if (!nombre) return null;
  const a = notable(nombre === "tan" ? "tan" : "sin", k);
  if (!a) return null;
  if (nombre === "tan" || k === 0 && nombre === "sin") return [mas(a, "n\\pi")];
  if (nombre === "sin") return Math.abs(k) === 1 ? [mas(a, "2n\\pi")] : [mas(a, "2n\\pi"), mas([a[1] - a[0], a[1]], "2n\\pi")];
  if (k === 0) return ["\\frac{\\pi}{2}+n\\pi"];
  if (k === 1) return ["2n\\pi"];
  if (k === -1) return ["\\pi+2n\\pi"];
  const agudo = { 6: 3, 4: 4, 3: 6 }[a[1] as 3 | 4 | 6], r: Angulo = k > 0 ? [1, agudo] : [agudo - 1, agudo];
  return [`\\pm${angulo(r)}+2n\\pi`];
}

export type Inversa = { readonly tipo: "una"; readonly tex: string; readonly valor: number } | { readonly tipo: "periodicas"; readonly formas: readonly string[] };

/** `f(x) = k` deshaciendo la función: logaritmos, potencias y ángulos notables, con su forma exacta. */
export function despejarInversa(f: string, k: string): Inversa | null {
  try {
    const cuerpo = insertarProductoImplicito(normalizarEntrada(f)), numero = evaluarConstante(k);
    if (numero === null || /\by\b/.test(cuerpo)) return null;
    const formas = periodicas(cuerpo, numero);
    if (formas) return { tipo: "periodicas", formas };
    const d = despejar(`${k} = ${cuerpo.replace(/\bx\b/g, "y")}`);
    if (!d?.completo || /\bfamN?\b|\bdom\b/.test(d.ecuacion) || tieneDobleSigno(d.ecuacion)) return null;
    const valor = evaluarConstante(d.ecuacion.split("=")[1]), tex = ecuacionALatex(d.ecuacion).replace(/^\s*y\s*=\s*/, "");
    return valor === null || !Number.isFinite(valor) || /\d{7}/.test(tex) ? null : { tipo: "una", tex, valor };
  } catch {
    return null;
  }
}
