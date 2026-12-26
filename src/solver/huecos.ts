// Discontinuidades evitables de una f(x): los puntos sueltos donde un denominador se anula pero la
// función tiene límite. La curva pasa por ahí salvo en ese punto.

import { parse } from "mathjs";
import { raicesEnVista } from "../engine/analysis/raicesEnVista";
import { compilarFuncion } from "../algebra/evaluador";
import { restriccionesDe, variablesLibresDe } from "../math/dominio";
import { ecuacionAPolinomio } from "../math/extraer";
import { gradoY } from "../math/polinomio2";
import { raicesConForma } from "../math/simbolico/raicesSimbolicas";
import { aLatexE } from "../math/simbolico/valorExacto";
import { calcularLimite } from "./limite";
import { poner, valeExactamente } from "./puntoExacto";
import { reconocerValor } from "./valorExacto";

export interface Hueco {
  readonly x: number;
  readonly y: number;
  /** Las dos coordenadas en forma cerrada; `null` si alguna solo se conoce en decimal. */
  readonly tex: readonly [string, string] | null;
}

interface Cero { readonly x: number; readonly tex: string | null }

export interface Huecos {
  readonly puntos: readonly Hueco[];
  /** Con `false` se han buscado solo en la ventana y por muestras. */
  readonly completo: boolean;
}

const MAX_CEROS = 60;
const MAX_GUARDADOS = 256;
const CACHE = new Map<string, Hueco | null>();
const DEMOSTRADOS = new Map<string, Cero | null>();

/** Al desplazar la vista se vuelven a preguntar los mismos ceros, y demostrarlos es lo caro. */
function guardado<T>(cache: Map<string, T>, clave: string, hallar: () => T): T {
  const previo = cache.get(clave);
  if (previo !== undefined) return previo;
  if (cache.size >= MAX_GUARDADOS) cache.clear();
  const valor = hallar();
  cache.set(clave, valor);
  return valor;
}

/** La forma cerrada de un cero hallado por muestras, solo si se demuestra que lo es. */
function demostrado(den: string, hallado: number): Cero {
  const x = Math.abs(hallado) < 1e-12 ? 0 : hallado;
  const { tex } = reconocerValor(x);
  if (tex === null) return { x, tex };
  return guardado(DEMOSTRADOS, `${den}\u0000${tex}`, () =>
    valeExactamente(poner(den, tex), "0") ? { x: compilarFuncion(poner("x", tex), "x")(0) as number, tex } : null) ?? { x, tex: null };
}

/** `u` si `expr` es exactamente `sqrt(u)`: se anula donde `u`. */
function radicando(expr: string): string | null {
  const s = expr.trim();
  if (!s.startsWith("sqrt(") || !s.endsWith(")")) return null;
  let abiertos = 0;
  for (let i = 4; i < s.length; i++) {
    if (s[i] === "(") abiertos++;
    else if (s[i] === ")" && --abiertos === 0) return i === s.length - 1 ? s.slice(5, -1) : null;
  }
  return null;
}

interface CerosDe { readonly ceros: readonly Cero[]; readonly todos: boolean }

/** Los ceros de un denominador: todos si es un polinomio y, si no, los que se ven. */
function cerosDe(escrito: string, [a, b]: readonly [number, number]): CerosDe | null {
  const den = radicando(escrito) ?? escrito;
  const q = ecuacionAPolinomio(`${den} = 0`);
  if (q && gradoY(q.p) === 0)
    return { todos: true, ceros: raicesConForma(q.p[0]).map(({ raiz, exacto }) => ({ x: raiz.valor, tex: exacto ? aLatexE(exacto) : null })) };
  const f = compilarFuncion(den, "x");
  const vistos = raicesEnVista((x) => { const v: unknown = f(x); return typeof v === "number" ? v : NaN; }, a, b);
  return vistos && { todos: false, ceros: vistos.map((x) => demostrado(den, x)) };
}

const DIVIDE_POR: Readonly<Record<string, string>> = { tan: "cos", sec: "cos", cot: "sin", csc: "sin", coth: "sinh", csch: "sinh" };

/** Todo lo que no puede valer cero en `expr`, también lo que divide dentro de una tangente. */
function denominadoresDe(expr: string): readonly string[] {
  const salen = (restriccionesDe(expr) ?? []).flatMap((r) => r.tipo === "noCero" ? [r.expr] : []);
  try {
    parse(expr).traverse((n) => {
      const { type, fn, args } = n as unknown as { type: string; fn?: { name?: string }; args?: readonly unknown[] };
      const base = type === "FunctionNode" ? DIVIDE_POR[fn?.name ?? ""] : undefined;
      if (base && args?.length === 1) salen.push(`${base}(${String(args[0])})`);
    });
  } catch { /* Lo que mathjs no lee se queda con las restricciones ya halladas. */ }
  return [...new Set(salen)].filter((d) => variablesLibresDe(d).join() === "x");
}

/** Con `x` redondeada un polo puede dar un número enorme en vez de infinito: se mira la función cerca. */
function seAcerca(expr: string, x: number, y: number): boolean {
  const f = compilarFuncion(expr, "x"), h = 1e-6 * Math.max(1, Math.abs(x));
  return [x - h, x + h].every((c) => { const v = f(c); return typeof v !== "number" || !Number.isFinite(v) || Math.abs(v - y) <= 0.01 * Math.max(1, Math.abs(y)); });
}

function huecoEn(expr: string, { x, tex }: Cero): Hueco | null {
  return guardado(CACHE, `${expr}\u0000${x}`, () => {
    const { valor } = calcularLimite(expr, "x", x, 0);
    if (valor.tipo !== "finito" || !seAcerca(expr, x, valor.valor)) return null;
    return { x, y: valor.valor, tex: tex !== null && valor.tex !== null && !valor.estimado ? [tex, valor.tex] as const : null };
  });
}

/** Los huecos de `expr`; `null` si hay demasiados candidatos para mirarlos todos. */
export function huecosDe(expr: string, ventana: readonly [number, number]): Huecos | null {
  const ceros: Cero[] = [];
  let completo = true;
  for (const den of denominadoresDe(expr)) {
    const suyos = cerosDe(den, ventana);
    if (!suyos) return null;
    completo &&= suyos.todos;
    for (const c of suyos.ceros) {
      const i = ceros.findIndex((o) => Math.abs(o.x - c.x) <= 1e-9 * Math.max(1, Math.abs(c.x)));
      if (i < 0) ceros.push(c); else if (ceros[i].tex === null) ceros[i] = c;
    }
    if (ceros.length > MAX_CEROS) return null;
  }
  return { completo, puntos: ceros.sort((p, q) => p.x - q.x).flatMap((c) => huecoEn(expr, c) ?? []) };
}
