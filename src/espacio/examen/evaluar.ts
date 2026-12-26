import { desdeDecimal } from "../../math/racional";
import { compilar3D, normalizar3D } from "../compilar";
import { NOMBRES_EJE } from "../contratos";
import { leerPrograma, type Programa } from "../programa";
import {
  cocienteX, deFraccion, E, funcionX, negadoX, numero, PI, potenciaX, productoX, soloFraccion, sumaX, aproximar, type Exacto, type Numero,
} from "./numero";

export function exponencial(e: Exacto): Exacto | null { return funcionX("exp", [e]); }

function exactoDe(p: Programa, valores: ReadonlyMap<string, Exacto | null>): Exacto | null {
  if (p.clase === "numero") {
    const r = desdeDecimal(String(Math.abs(p.valor)));
    return r && (p.valor < 0 ? negadoX(deFraccion(r)) : deFraccion(r));
  }
  if (p.clase === "nombre") return p.nombre === "pi" ? PI : p.nombre === "e" ? E : valores.get(p.nombre) ?? null;
  if (p.clase === "unaria") { const a = exactoDe(p.argumento, valores); return a && (p.operador === "-" ? negadoX(a) : a); }
  if (p.clase === "funcion") {
    const args = p.argumentos.map((a) => exactoDe(a, valores));
    return args.every((a): a is Exacto => a !== null) ? funcionX(p.nombre, args) : null;
  }
  const a = exactoDe(p.izquierda, valores), b = exactoDe(p.derecha, valores);
  if (!a || !b) return null;
  if (p.operador === "+") return sumaX(a, b);
  if (p.operador === "-") return sumaX(a, negadoX(b));
  if (p.operador === "*") return productoX(a, b);
  if (p.operador === "/") return cocienteX(a, b);
  if (p.operador !== "^") return null;
  const k = soloFraccion(b);
  if (p.izquierda.clase === "nombre" && p.izquierda.nombre === "e") return exponencial(b);
  if (!k || a.length === 0 && k.n <= 0n) return null;
  return potenciaX(a, k);
}

/** ¿Hay en `p` un `sign` de algo que vale exactamente cero? Ahí la derivada de `|x|` no existe. */
function enEsquina(p: Programa, valores: ReadonlyMap<string, Exacto | null>): boolean {
  if (p.clase === "unaria") return enEsquina(p.argumento, valores);
  if (p.clase === "binaria") return enEsquina(p.izquierda, valores) || enEsquina(p.derecha, valores);
  if (p.clase !== "funcion") return false;
  return p.argumentos.some((a) => enEsquina(a, valores)) || p.nombre === "sign" && exactoDe(p.argumentos[0], valores)?.length === 0;
}

export interface Evaluable { readonly texto: string; readonly en: (p: readonly Numero[]) => Numero }

/** Prepara una expresión en `x`, `y`, `z` para evaluarla en puntos exactos. */
export function evaluable(texto: string): Evaluable | null {
  const p = leerPrograma(texto), f = compilar3D(texto, NOMBRES_EJE);
  if (!p || !f) return null;
  return { texto, en: (en) => {
    const valores = new Map(NOMBRES_EJE.map((v, i) => [v as string, en[i].x]));
    if (enEsquina(p, valores)) return numero(NaN);
    const n = f(en[0].n, en[1].n, en[2].n), x = exactoDe(p, valores);
    // Las dos cuentas son independientes: si no coinciden, no hay forma exacta que dar.
    return numero(n, x && Number.isFinite(n) && Math.abs(aproximar(x) - n) <= 1e-7 * (1 + Math.abs(n)) ? x : null);
  } };
}

export function constante(texto: string): Numero {
  const normal = normalizar3D(texto), cero = numero(0, []);
  return evaluable(normal)?.en([cero, cero, cero]) ?? numero(NaN);
}
