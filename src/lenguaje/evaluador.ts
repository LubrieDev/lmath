import { NUM_E, PI, num, prod, sim } from "../expresiones/arbol";
import type { Celda, Nodo } from "./arbol";
import { Falla } from "./fallas";
import { FUNCIONES, type Unidad, factorial } from "./funciones";
import {
  type Valor, comparados, deRacional, elevar, entero, entre, exigeLogico, exigeNumero, iguales, logico, mas, numero, opuesto, por,
} from "./valores";

export interface Entorno {
  readonly unidad: Unidad;
  nombre(n: string): Valor | undefined;
  celda?(c: Celda): Valor;
  rango?(a: Celda, b: Celda): Valor;
  /** Funciones propias y las que miran sus argumentos sin calcular. `undefined`: no es suya. */
  llamar?(f: string, xs: readonly Nodo[], evaluar: (n: Nodo) => Valor): Valor | undefined;
  /** Una letra sin valor se deja como incógnita. */
  readonly libres?: boolean;
  /** Se llama en cada nodo; lanza si se agota lo que se permite calcular. */
  gastar?(): void;
}

const CONSTANTES: ReadonlyMap<string, () => Valor> = new Map(Object.entries({
  pi: () => numero(PI), e: () => numero(NUM_E), i: () => ({ t: "num", re: num(0), im: num(1), aprox: false }), true: () => logico(true), false: () => logico(false),
} satisfies Record<string, () => Valor>));
export const esConstante = (n: string): boolean => CONSTANTES.has(n);

function sonIguales(a: Valor, b: Valor): boolean | null {
  if (a.t === "texto" || b.t === "texto") return a.t === b.t ? (a as { v: string }).v === (b as { v: string }).v : a.t === "vacio" || b.t === "vacio" ? (a.t === "texto" ? a.v : (b as { v: string }).v) === "" : false;
  if (a.t === "logico" && b.t === "logico") return a.v === null || b.v === null ? null : a.v === b.v;
  return iguales(exigeNumero(a), exigeNumero(b));
}
const contrario = (v: boolean | null): boolean | null => v === null ? null : !v;

export function evaluarNodo(n: Nodo, en: Entorno): Valor {
  en.gastar?.();
  const v = (x: Nodo): Valor => evaluarNodo(x, en);
  switch (n.t) {
    case "num": return deRacional(n.v);
    case "texto": return { t: "texto", v: n.v };
    case "nombre": {
      const r = en.nombre(n.n) ?? CONSTANTES.get(n.n)?.();
      if (r) return r;
      if (en.libres) return { t: "num", re: sim(n.n), im: null, aprox: false };
      throw new Falla("nombre", n.n);
    }
    case "celda": if (en.celda) return en.celda(n.c); throw new Falla("sintaxis");
    case "rango": if (en.rango) return en.rango(n.a, n.b); throw new Falla("sintaxis");
    case "neg": return opuesto(exigeNumero(v(n.a)));
    case "no": { const a = v(n.a); if (a.t !== "logico") throw new Falla("tipo"); return logico(contrario(a.v)); }
    case "fact": return factorial(v(n.a));
    case "porcentaje": return entre(exigeNumero(v(n.a)), entero(100));
    case "grados": { const a = exigeNumero(v(n.a)); return en.unidad === "deg" ? a : numero(prod(a.re, num(1, 180), PI), null, a.aprox); }
    case "llama": {
      const propia = en.llamar?.(n.f, n.xs, v);
      if (propia) return propia;
      if (n.f === "if") {
        if (n.xs.length < 2 || n.xs.length > 3) throw new Falla("argumentos", "if");
        return exigeLogico(v(n.xs[0])) ? v(n.xs[1]) : n.xs[2] ? v(n.xs[2]) : { t: "vacio" };
      }
      const f = FUNCIONES.get(n.f);
      if (!f) throw new Falla("funcion", n.f);
      if (n.xs.length < f.min || n.xs.length > f.max) throw new Falla("argumentos", n.f);
      return f.f(n.xs.map(v), en.unidad);
    }
    case "op": {
      const { op } = n;
      if (op === "and" || op === "or") {
        const a = v(n.a);
        if (a.t !== "logico") throw new Falla("tipo");
        if (a.v === (op === "or")) return a;
        const b = v(n.b);
        if (b.t !== "logico") throw new Falla("tipo");
        return b.v === (op === "or") || a.v !== null ? b : a;
      }
      const x = v(n.a), y = v(n.b);
      if (op === "=") return logico(sonIguales(x, y));
      if (op === "!=") return logico(contrario(sonIguales(x, y)));
      const a = exigeNumero(x), b = exigeNumero(y);
      switch (op) {
        case "+": return mas(a, b);
        case "-": return mas(a, opuesto(b));
        case "*": return por(a, b);
        case "/": return entre(a, b);
        case "^": return elevar(a, b);
      }
      const c = comparados(a, b);
      return logico(c === null ? null : op === "<" ? c < 0 : op === "<=" ? c <= 0 : op === ">" ? c > 0 : c >= 0);
    }
  }
}
