import { type E, leer, menos } from "./arbol";
import { describir } from "./condiciones";
import { type Condicion, condicionesDe } from "./condicionesEscritas";
import { costo } from "./formas";
import { simplificarLeida } from "./simplificar";

export interface FormaCorta {
  readonly tex: string;
  readonly de: E;
  readonly e: E;
}

const LARGO_MAXIMO = 400, MEMORIA = 64;

/** Signos que se ven, sin las órdenes de LaTeX ni sus llaves. */
const visibles = (tex: string): number => tex.replace(/\\(?:left|right|cdot|,)|[{}\s]/g, "").replace(/\\[a-zA-Z]+/g, "@").length;
const cuantos = (tex: string, orden: RegExp): number => (tex.match(orden) ?? []).length;
const numeros = (tex: string): number => (tex.match(/\d+/g) ?? []).reduce((s, n) => s + Number(n), 0);
const barras = (tex: string): number => cuantos(tex, /\\frac|\\sqrt/g);
/** Claramente más corta, igual de larga con números más pequeños, o una sola fracción en vez de varias. */
function mejora(antes: string, despues: string, de: E, e: E): boolean {
  const a = visibles(antes), b = visibles(despues), ahorro = costo(de) - costo(e);
  if (ahorro < -1e-9 || (ahorro < 1 && de.t === "prod" && e.t === "sum")) return false;
  return b <= a * 0.9 || (b <= a && (ahorro >= 1 || numeros(despues) <= numeros(antes) * 0.9)) || (b <= a + 2 && ahorro >= 2 && barras(despues) < barras(antes));
}

function recordar<T>(f: (tex: string) => T): (tex: string) => T {
  const memoria = new Map<string, T>();
  return (tex) => {
    if (memoria.has(tex)) return memoria.get(tex)!;
    const r = f(tex);
    if (memoria.size >= MEMORIA) memoria.delete(memoria.keys().next().value!);
    memoria.set(tex, r);
    return r;
  };
}

/** Una forma demostrada y más corta de un resultado ya correcto, o `null` si la que hay está bien. */
export const formaCorta = recordar((tex: string): FormaCorta | null => {
  if (tex.length > LARGO_MAXIMO) return null;
  try {
    const s = simplificarLeida(leer(tex));
    return s.vacia || !mejora(tex, s.tex, s.de, s.e) ? null : { tex: s.tex, de: s.de, e: s.e };
  } catch { return null; }
});

const SI = "\\quad\\text{si }", COMA = ",\\quad ";
function condicionEscrita(tex: string): Condicion | null {
  const m = /^(.*?)\s*(\\ne|\\geq?|\\leq?|>|<)(?![a-zA-Z])\s*(.*)$/.exec(tex);
  if (!m) return null;
  const a = leer(m[1]).e, b = leer(m[3]).e, menor = m[2] === "<" || m[2].startsWith("\\le");
  return { tipo: m[2] === "\\ne" ? "noNulo" : m[2] === ">" || m[2] === "<" ? "positivo" : "noNegativo", e: menor ? menos(b, a) : menos(a, b) };
}
function condicionesResueltas(escritas: readonly string[]): readonly string[] | null {
  try {
    const cs = escritas.map(condicionEscrita);
    if (cs.some((c) => c === null)) return null;
    const d = describir(cs as Condicion[]);
    return d.vacia ? null : d.tex;
  } catch { return null; }
}

/** `fórmula si condiciones` con la fórmula corta y las condiciones resueltas: `1, x ≠ −1`. Ninguna se pierde al cancelar. */
export const presentarConCondiciones = recordar((tex: string): string => {
  const i = tex.indexOf(SI), cuerpo = i < 0 ? tex : tex.slice(0, i), escritas = i < 0 ? [] : tex.slice(i + SI.length).split(COMA);
  const corta = formaCorta(cuerpo), resueltas = condicionesResueltas(escritas) ?? escritas;
  let perdidas: readonly string[] = [];
  if (corta) {
    const quedan = new Set([...describir(condicionesDe(corta.e)).tex, ...resueltas]);
    perdidas = i < 0 ? describir(condicionesDe(corta.de)).tex.filter((c) => !quedan.has(c)) : [];
  }
  return [corta?.tex ?? cuerpo, ...resueltas, ...perdidas].join(COMA);
});
