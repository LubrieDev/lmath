import { type E, clave, esNum, fun, letrasDe, menos, num, pot, recorrer, sum, UN } from "./arbol";
import type { Hechos } from "./cuerpo";

/** Lo que tiene que cumplirse para que una expresión exista, leído de cómo está escrita. */
export interface Condicion { readonly tipo: "noNulo" | "noNegativo" | "positivo" | "entero"; readonly e: E }

/** Mayor que cero en todos los puntos donde existe, se mire como se mire: `e^x`, `x² + 1`. */
function siemprePositivo(e: E): boolean {
  switch (e.t) {
    case "num": return e.v.n > 0n;
    case "sim": return e.s === "e" || e.s === "pi";
    case "sum": return e.xs.some(siemprePositivo) && e.xs.every((x) => siemprePositivo(x) || esCuadrado(x));
    case "prod": return e.xs.every(siemprePositivo);
    case "pot": return siemprePositivo(e.b);
    default: return e.f === "cosh";
  }
}
const esCuadrado = (e: E): boolean => e.t === "pot" ? e.e.t === "num" && e.e.v.n > 0n && e.e.v.n % 2n === 0n : e.t === "fun" ? e.f === "abs" : e.t === "prod" && e.xs.every((x) => siemprePositivo(x) || esCuadrado(x));
/** Comprobarla con números fallaría lejos del cero, donde `e^x` se redondea a 0. */
const sobra = ({ tipo, e }: Condicion): boolean => tipo !== "entero" && letrasDe(e).length > 0 &&
  (siemprePositivo(e) || (tipo === "noNulo" && e.t === "prod" && e.xs.every((x) => siemprePositivo(x) || (x.t === "num" && x.v.n !== 0n))));

export function condicionesDe(e: E, noNegativos: readonly E[] = []): Condicion[] {
  const cs: Condicion[] = noNegativos.map((x) => ({ tipo: "noNegativo", e: x }));
  const pide = (tipo: Condicion["tipo"], x: E): void => { cs.push({ tipo, e: x }); };
  recorrer(e, (x) => {
    if (x.t === "pot") {
      if (x.e.t === "num") {
        const { n, d } = x.e.v;
        if (d % 2n === 0n) pide(n < 0n ? "positivo" : "noNegativo", x.b); else if (n <= 0n) pide("noNulo", x.b);
      } else if (esNum(x.b, 0)) pide("positivo", x.e); else if (!(x.b.t === "num" && x.b.v.n > 0n) && !(x.b.t === "sim" && (x.b.s === "e" || x.b.s === "pi"))) pide("positivo", x.b);
    }
    if (x.t !== "fun") return;
    const [u, b] = x.xs, uMas = sum(UN, u), uMenos = menos(UN, u);
    switch (x.f) {
      case "ln": pide("positivo", u); break;
      case "log": pide("positivo", u); pide("positivo", b); pide("noNulo", menos(b, UN)); break;
      case "tan": case "sec": pide("noNulo", fun("cos", u)); break;
      case "cot": case "csc": pide("noNulo", fun("sin", u)); break;
      case "coth": case "csch": pide("noNulo", u); break;
      case "asin": case "acos": pide("noNegativo", uMas); pide("noNegativo", uMenos); break;
      case "atanh": pide("positivo", uMas); pide("positivo", uMenos); break;
      case "acosh": pide("noNegativo", menos(u, UN)); break;
      case "asec": case "acsc": pide("noNegativo", menos(pot(u, num(2)), UN)); break;
      case "fact": pide("entero", u); pide("noNegativo", u); break;
    }
  });
  const vistas = new Set<string>();
  return cs.filter((c) => { const k = `${c.tipo} ${clave(c.e)}`; return !esNum(c.e, 1) && !sobra(c) && !vistas.has(k) && Boolean(vistas.add(k)); });
}

export function hechosDe(cs: readonly Condicion[]): Hechos {
  const de = (t: Condicion["tipo"]): E[] => cs.filter((c) => c.tipo === t && letrasDe(c.e).length > 0).map((c) => c.e);
  return { noNegativos: de("noNegativo"), positivos: de("positivo"), noNulos: de("noNulo"), enteros: de("entero") };
}
