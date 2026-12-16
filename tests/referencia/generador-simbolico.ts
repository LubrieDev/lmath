import { type Expresion, entero, racional, simbolo, suma, producto, potencia } from "../../src/CAS/api";

/** Modelo de pruebas separado del AST y de la aritmética racional del CAS. */
export type Modelo = { tipo: "q"; n: string; d: string } | { tipo: "s"; nombre: string }
  | { tipo: "suma" | "producto"; hijos: Modelo[] } | { tipo: "potencia"; base: Modelo; k: number };
export type Fraccion = readonly [bigint, bigint];
export function fraccion(n: bigint, d = 1n): Fraccion {
  if (d === 0n) throw new Error("denominador cero en el modelo");
  let a = n < 0n ? -n : n, b = d < 0n ? -d : d;
  while (b) [a, b] = [b, a % b];
  return [n / a * (d < 0n ? -1n : 1n), (d < 0n ? -d : d) / a];
}
export const sumar = (a: Fraccion, b: Fraccion) => fraccion(a[0] * b[1] + b[0] * a[1], a[1] * b[1]);
export const multiplicar = (a: Fraccion, b: Fraccion) => fraccion(a[0] * b[0], a[1] * b[1]);
export function elevar(a: Fraccion, k: number): Fraccion | null {
  if (a[0] === 0n && k <= 0) return null; // Dominio estricto de LMath, incluido 0^0.
  return k < 0 ? fraccion(a[1] ** BigInt(-k), a[0] ** BigInt(-k))
    : fraccion(a[0] ** BigInt(k), a[1] ** BigInt(k));
}
export function azar(semilla: number): () => number {
  let s = semilla >>> 0;
  return () => s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
}
export function generar(r: () => number, profundidad: number, parcial = true): Modelo {
  if (profundidad === 0) return r() % 3 === 0
    ? { tipo: "q", n: String(r() % 11 - 5), d: String(r() % 5 + 1) }
    : { tipo: "s", nombre: r() % 2 ? "x" : "y" };
  const tipo = r() % 4;
  if (tipo === 3) return { tipo: "potencia", base: generar(r, profundidad - 1, parcial),
    k: parcial ? r() % 5 - 2 : r() % 3 + 1 };
  return { tipo: tipo === 0 ? "producto" : "suma",
    hijos: Array.from({ length: r() % 2 + 2 }, () => generar(r, profundidad - 1, parcial)) };
}
export function construir(m: Modelo): Expresion {
  switch (m.tipo) {
    case "q": return racional({ n: BigInt(m.n), d: BigInt(m.d) });
    case "s": return simbolo(m.nombre);
    case "suma": return suma(m.hijos.map(construir));
    case "producto": return producto(m.hijos.map(construir));
    case "potencia": return potencia(construir(m.base), entero(m.k));
  }
}
export function evaluar(m: Modelo, valores: Readonly<Record<string, Fraccion>>): Fraccion | null {
  switch (m.tipo) {
    case "q": return fraccion(BigInt(m.n), BigInt(m.d));
    case "s": if (!valores[m.nombre]) throw new Error(`símbolo sin valor: ${m.nombre}`); return valores[m.nombre];
    case "potencia": { const a = evaluar(m.base, valores); return a && elevar(a, m.k); }
    default: {
      let a: Fraccion = m.tipo === "suma" ? [0n, 1n] : [1n, 1n];
      for (const hijo of m.hijos) {
        const b = evaluar(hijo, valores); if (b === null) return null;
        a = m.tipo === "suma" ? sumar(a, b) : multiplicar(a, b);
      }
      return a;
    }
  }
}
/** Sin recurrir al normalizador ni al proveedor para evaluar sus resultados. */
export function modeloDe(e: Expresion): Modelo {
  switch (e.clase) {
    case "literal": if (e.numero.clase === "racional") return { tipo: "q", n: String(e.numero.valor.n), d: String(e.numero.valor.d) }; break;
    case "simbolo": return { tipo: "s", nombre: e.nombre };
    case "suma": return { tipo: "suma", hijos: e.sumandos.map(modeloDe) };
    case "producto": return { tipo: "producto", hijos: e.factores.map(modeloDe) };
    case "aplicacion":
      // Explicit real-power syntax has the same contract for integer powers.
      // Noninteger powers and other functions remain outside this model.
      if (e.funcion === "potenciaReal" && e.args.length === 2)
        return modeloDe(potencia(e.args[0], e.args[1]));
      break;
    case "potencia": {
      // The own reader represents a written negative exponent as a product.
      // Reuse the independent model arithmetic for closed exponent syntax;
      // do not ask the production normalizer to repair the observed output.
      let k: Fraccion | null;
      try { k = evaluar(modeloDe(e.exponente), {}); } catch { break; }
      if (k && k[1] === 1n && k[0] >= -64n && k[0] <= 64n)
        return { tipo: "potencia", base: modeloDe(e.base), k: Number(k[0]) };
      break;
    }
  }
  throw new Error(`resultado fuera del modelo de prueba: ${e.clase}`);
}
function peso(m: Modelo): number {
  return 1 + (m.tipo === "potencia" ? peso(m.base) : m.tipo === "suma" || m.tipo === "producto"
    ? m.hijos.reduce((s, h) => s + peso(h), 0) : 0);
}
/** Reducción determinista por subárboles; no garantiza mínimo global. */
export function reducir(m: Modelo, falla: (m: Modelo) => boolean, intentos = 128): Modelo {
  let actual = m;
  for (let i = 0; i < intentos; i++) {
    const nodo = actual;
    const candidatos = nodo.tipo === "potencia" ? [nodo.base]
      : nodo.tipo === "suma" || nodo.tipo === "producto"
        ? [...nodo.hijos, ...nodo.hijos.map((_, j) => ({ ...nodo, hijos: nodo.hijos.filter((_, k) => j !== k) }))] : [];
    const menor = candidatos.find(c => peso(c) < peso(actual) && falla(c));
    if (!menor) break;
    actual = menor;
  }
  return actual;
}
export const SEMILLAS = [0x17, 0xc0ffee, 0x12345678, 0xdeadbeef];
export function propiedad(nombre: string, comprobar: (m: Modelo) => void, parcial = true): void {
  const semillaElegida = process.env.LMATH_FUZZ_SEED;
  const semillas = semillaElegida === undefined ? SEMILLAS : [Number(semillaElegida)];
  const casos = Number(process.env.LMATH_FUZZ_CASES ?? 24);
  if (!semillas.every(s => Number.isInteger(s) && s >= 0 && s <= 0xffffffff) ||
    !Number.isInteger(casos) || casos < 1 || casos > 2048) throw new RangeError("Semilla/cantidad de fuzz inválida");
  for (const semilla of semillas) {
    const r = azar(semilla);
    for (let caso = 0; caso < casos; caso++) {
      const m = generar(r, caso % 3 + 1, parcial);
      try { comprobar(m); } catch (error) {
        const minimo = reducir(m, a => { try { comprobar(a); return false; } catch { return true; } });
        throw new Error(`${nombre}; semilla=${semilla}; caso=${caso}; reducido=${JSON.stringify(minimo)}; ${String(error)}`);
      }
    }
  }
}
