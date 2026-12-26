import {
  ErrorComplejo, enteroDe, evaluar, leerExpresion, leerNombre, nombresDe, type Falla, type Nodo,
} from "./expresion";
import { resolverEcuacion, type Resolucion } from "./ecuacion";
import { esImaginario, esReal, potencia, raices, type Complejo } from "./numero";
import { radicalLatex } from "./latex";

export type Operacion =
  | { readonly op: "+" | "-" | "*" | "/"; readonly a: Complejo; readonly b: Complejo; readonly na: Nodo; readonly nb: Nodo }
  | { readonly op: "pot"; readonly a: Complejo; readonly na: Nodo; readonly n: number }
  | { readonly op: "conj" | "abs" | "arg" | "re" | "im"; readonly a: Complejo; readonly na: Nodo };

interface Comun { readonly fila: number; readonly nombre: string | null }
export interface PiezaNumero extends Comun {
  readonly clase: "numero";
  readonly nodo: Nodo;
  readonly valor: Complejo;
  readonly operacion: Operacion | null;
  /** Escrito tal cual, sin cuentas ni parámetros: se puede arrastrar. */
  readonly movible: "binomica" | "polar" | null;
  /** Un módulo o un argumento es un número, no un punto del plano. */
  readonly medida: boolean;
}
export interface PiezaRaices extends Comun {
  readonly clase: "raices"; readonly nodo: Nodo; readonly n: number; readonly de: Complejo; readonly raices: readonly Complejo[];
}
export interface PiezaPotencias extends Comun {
  readonly clase: "potencias"; readonly nodo: Nodo; readonly de: Complejo; readonly potencias: readonly Complejo[];
}
export interface PiezaEcuacion extends Comun {
  readonly clase: "ecuacion"; readonly incognita: string; readonly izq: Nodo; readonly der: Nodo; readonly grado: number | null; readonly resolucion: Resolucion;
}
export type Pieza = PiezaNumero | PiezaRaices | PiezaPotencias | PiezaEcuacion;

export type ErrorBloque =
  | { readonly tipo: "ilegible" | "sinIncognita" | "division" | "incalculable" | "cantidad"; readonly linea: string }
  | { readonly tipo: "repetido"; readonly nombre: string }
  | { readonly tipo: "desconocido"; readonly nombre: string; readonly linea: string };
export interface BloqueComplejo { readonly piezas: readonly Pieza[]; readonly error: ErrorBloque | null }

const ORDEN = /^(roots|powers)\s+(.+?)\s*(?::|\sof\s)\s*(.+)$/i;
const MAX_RAICES = 24, MAX_POTENCIAS = 24, MAX_LINEAS = 24;

/** Solo números y `i`, sin nada que evaluar: `3+2i`, `-√2 i`. */
const esDato = (n: Nodo): boolean => n.t === "num" || n.t === "i" || n.t === "pi" || n.t === "e"
  || (n.t === "neg" && esDato(n.a)) || (n.t === "fn" && n.f === "raiz" && esDato(n.a)) || (n.t === "op" && (n.op === "*" || n.op === "/") && esDato(n.a) && esDato(n.b));
const esPolar = (n: Nodo): boolean => n.t === "polar" || (n.t === "fn" && (n.f === "cis" || n.f === "exp")) || (n.t === "pot" && n.a.t === "e")
  || (n.t === "op" && n.op === "*" && esDato(n.a) && (esPolar(n.b) || esTrigonometrica(n.b))) || esTrigonometrica(n);
const esTrigonometrica = (n: Nodo): boolean => n.t === "op" && (n.op === "+" || n.op === "-") && n.a.t === "fn" && n.a.f === "cos" && n.b.t === "op" && n.b.op === "*"
  && [n.b.a, n.b.b].some((x) => x.t === "i") && [n.b.a, n.b.b].some((x) => x.t === "fn" && x.f === "sin");

function operacionDe(n: Nodo, ctx: ReadonlyMap<string, Complejo>): Operacion | null {
  const ver = (x: Nodo): Complejo => evaluar(x, ctx);
  if (esPolar(n)) return null;
  if (n.t === "op") {
    const a = ver(n.a), b = ver(n.b), datos = esDato(n.a) && esDato(n.b);
    if ((n.op === "+" || n.op === "-") && datos && ((esReal(a) && esImaginario(b)) || (esImaginario(a) && esReal(b)))) return null;
    if ((n.op === "*" || n.op === "/") && datos && (esReal(a) || esReal(b))) return null;
    return { op: n.op, a, b, na: n.a, nb: n.b };
  }
  if (n.t === "pot") { const k = enteroDe(ver(n.b)); return k === null || k === 0 ? null : { op: "pot", a: ver(n.a), na: n.a, n: k }; }
  if (n.t === "fn" && (n.f === "conj" || n.f === "abs" || n.f === "arg" || n.f === "re" || n.f === "im")) return { op: n.f, a: ver(n.a), na: n.a };
  return null;
}

/** Lee el bloque de arriba abajo: cada línea puede usar los nombres de las anteriores. */
export function leerComplejos(source: string, poner: (s: string) => string = (s) => s): BloqueComplejo {
  const ctx = new Map<string, Complejo>(), piezas: Pieza[] = [];
  const lineas = source.split(/\r?\n/);
  for (let fila = 0; fila < lineas.length; fila++) {
    const linea = lineas[fila].trim().replace(/;$/, "");
    if (!linea || linea.startsWith("%")) continue;
    if (piezas.length >= MAX_LINEAS) return { piezas, error: { tipo: "cantidad", linea } };
    try {
      const pieza = leerLinea(linea, fila);
      if ("tipo" in pieza) return { piezas, error: pieza };
      piezas.push(pieza);
    } catch (e) {
      if (!(e instanceof ErrorComplejo)) throw e;
      return { piezas, error: deFalla(e.falla, linea) };
    }
  }
  return { piezas, error: null };

  function leerLinea(linea: string, fila: number): Pieza | ErrorBloque {
    const partes = linea.split("=").map((s) => s.trim());
    if (partes.length === 2 && partes[1] === "") partes.pop();
    if (partes.length > 2 || partes.some((p) => !p)) return { tipo: "ilegible", linea };
    const nombre = partes.length === 2 ? leerNombre(partes[0]) : null, derecha = partes[partes.length - 1];
    const orden = ORDEN.exec(derecha);
    if (partes.length === 2 && !orden) {
      const izq = leerExpresion(poner(partes[0])), der = leerExpresion(poner(derecha));
      if (!der || (!izq && !nombre)) return { tipo: "ilegible", linea };
      if (!nombre || nombresDe(der).has(nombre)) return leerEcuacion(izq, der, linea, fila);
    }
    if (nombre && ctx.has(nombre)) return { tipo: "repetido", nombre };
    if (partes.length === 2 && !nombre) return { tipo: "ilegible", linea };
    if (orden) {
      const nodo = leerExpresion(poner(orden[3])), cuantas = leerExpresion(poner(orden[2]));
      if (!nodo || !cuantas) return { tipo: "ilegible", linea };
      const de = evaluar(nodo, ctx), n = enteroDe(evaluar(cuantas, ctx)), esRaices = orden[1].toLowerCase() === "roots";
      if (n === null || n < (esRaices ? 2 : 1) || n > (esRaices ? MAX_RAICES : MAX_POTENCIAS)) return { tipo: "cantidad", linea };
      return esRaices
        ? { clase: "raices", fila, nombre, nodo, n, de, raices: raices(de, n, (k) => radicalLatex(de.mod, k)) }
        : { clase: "potencias", fila, nombre, nodo, de, potencias: Array.from({ length: n }, (_, k) => potencia(de, k + 1)!) };
    }
    const nodo = leerExpresion(poner(derecha));
    if (!nodo) return { tipo: "ilegible", linea };
    const valor = evaluar(nodo, ctx), operacion = operacionDe(nodo, ctx);
    if (nombre) ctx.set(nombre, valor);
    const literal = !operacion && nombresDe(nodo).size === 0 && poner(derecha) === derecha;
    const suelto = nodo.t === "op" && (nodo.op === "+" || nodo.op === "-") ? esDato(nodo.a) && esDato(nodo.b) : esDato(nodo);
    return {
      clase: "numero", fila, nombre, nodo, valor, operacion, medida: operacion !== null && ["abs", "arg", "re", "im"].includes(operacion.op),
      movible: !literal ? null : esPolar(nodo) ? "polar" : suelto ? "binomica" : null,
    };
  }

  function leerEcuacion(izq: Nodo | null, der: Nodo, linea: string, fila: number): Pieza | ErrorBloque {
    if (!izq) return { tipo: "ilegible", linea };
    const libres = [...new Set([...nombresDe(izq), ...nombresDe(der)])].filter((n) => !ctx.has(n));
    if (libres.length === 0) return { tipo: "sinIncognita", linea };
    if (libres.length > 1) return { tipo: "desconocido", nombre: libres[1], linea };
    const resolucion = resolverEcuacion(izq, der, libres[0], ctx);
    if (!resolucion) return { tipo: "sinIncognita", linea };
    return { clase: "ecuacion", fila, nombre: null, incognita: libres[0], izq, der, grado: resolucion.raices.reduce((s, r) => s + r.multiplicidad, 0), resolucion };
  }
}

const deFalla = (f: Falla, linea: string): ErrorBloque => f.tipo === "desconocido" ? { ...f, linea } : { tipo: f.tipo, linea };
