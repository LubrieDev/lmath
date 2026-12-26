import { normalizarEntrada } from "../algebra/parser";
import { compilarProgramaReal } from "../CAS/api";
import { insertarProductoImplicito } from "../engine/parsing/productoImplicito";
import { leerPrograma as leer, type Programa } from "./programa";

export type Funcion3 = (a: number, b: number, c: number) => number;

const CONSTANTES = new Set(["pi", "e", "tau", "phi", "Infinity", "NaN"]);

const GRIEGAS: Readonly<Record<string, string>> = { "ρ": "\\rho ", "φ": "\\phi ", "ϕ": "\\phi " };
export const normalizar3D = (texto: string): string => insertarProductoImplicito(normalizarEntrada(texto.trim().replace(/[ρφϕ]/g, (c) => GRIEGAS[c])));

function recorrer(p: Programa, ver: (nombre: string) => void): void {
  if (p.clase === "nombre") ver(p.nombre);
  else if (p.clase === "unaria") recorrer(p.argumento, ver);
  else if (p.clase === "binaria") { recorrer(p.izquierda, ver); recorrer(p.derecha, ver); }
  else if (p.clase === "funcion") for (const a of p.argumentos) recorrer(a, ver);
}

function nombresDe(p: Programa): Set<string> {
  const nombres = new Set<string>();
  recorrer(p, (n) => { if (!CONSTANTES.has(n)) nombres.add(n); });
  return nombres;
}

/** Las variables libres de una expresión normalizada, o `null` si no se puede leer. */
export function variablesDe(texto: string): ReadonlySet<string> | null {
  const p = leer(texto);
  return p ? nombresDe(p) : null;
}

/**
 * El compilador nativo admite dos variables. Con tres, cada operación que las mezcla se compila
 * suelta sobre los resultados de sus operandos (`u`, `v`) y se compone.
 */
function componer(p: Programa, variables: readonly string[]): Funcion3 | null {
  const usadas = variables.filter((v) => nombresDe(p).has(v));
  if (usadas.length < 3) {
    const f = compilarProgramaReal(p, usadas.length ? usadas : [variables[0]], "dominio");
    if (!f) return null;
    const [i, j] = usadas.map((v) => variables.indexOf(v));
    if (usadas.length === 0) return () => f(0);
    if (usadas.length === 1) return i === 0 ? (a) => f(a) : i === 1 ? (_a, b) => f(b) : (_a, _b, c) => f(c);
    return j === 1 ? (a, b) => f(a, b) : i === 0 ? (a, _b, c) => f(a, c) : (_a, b, c) => f(b, c);
  }
  const u: Programa = { clase: "nombre", nombre: "u" }, v: Programa = { clase: "nombre", nombre: "v" };
  const una = (suelta: Programa, dentro: Programa): Funcion3 | null => {
    const f = compilarProgramaReal(suelta, ["u"], "dominio"), g = componer(dentro, variables);
    return f && g ? (a, b, c) => f(g(a, b, c)) : null;
  };
  const dos = (suelta: Programa, izq: Programa, der: Programa): Funcion3 | null => {
    const f = compilarProgramaReal(suelta, ["u", "v"], "dominio");
    const g = componer(izq, variables), h = componer(der, variables);
    return f && g && h ? (a, b, c) => f(g(a, b, c), h(a, b, c)) : null;
  };
  if (p.clase === "unaria") return una({ ...p, argumento: u }, p.argumento);
  if (p.clase === "binaria") {
    // El exponente constante se conserva escrito: de él depende la rama real de la potencia.
    return nombresDe(p.derecha).size === 0
      ? una({ ...p, izquierda: u }, p.izquierda)
      : dos({ ...p, izquierda: u, derecha: v }, p.izquierda, p.derecha);
  }
  if (p.clase !== "funcion") return null;
  if (p.argumentos.length === 1) return una({ ...p, argumentos: [u] }, p.argumentos[0]);
  if (p.argumentos.length === 2) return dos({ ...p, argumentos: [u, v] }, p.argumentos[0], p.argumentos[1]);
  return null;
}

/** Compila una expresión normalizada de hasta tres variables; `null` si usa otra o no se entiende. */
export function compilar3D(texto: string, variables: readonly string[]): Funcion3 | null {
  const p = leer(texto);
  if (!p || [...nombresDe(p)].some((n) => !variables.includes(n))) return null;
  return componer(p, variables);
}
