import { type Racional, absoluto, esEntero, negado } from "../math/racional";
import { type E, GRIEGAS, UN, esNum, negadoDe, num, pot, prod } from "./arbol";

const NOMBRES: Readonly<Record<string, string>> = {
  asin: "\\arcsin", acos: "\\arccos", atan: "\\arctan", acot: "\\operatorname{arccot}", asec: "\\operatorname{arcsec}", acsc: "\\operatorname{arccsc}",
  sech: "\\operatorname{sech}", csch: "\\operatorname{csch}", asinh: "\\operatorname{arsinh}", acosh: "\\operatorname{arcosh}", atanh: "\\operatorname{artanh}",
};
const nombreDe = (f: string): string => NOMBRES[f] ?? `\\${f}`;

export function simboloLatex(s: string): string {
  const [letra, sub] = s.split("_");
  const base = GRIEGAS.has(letra) ? `\\${letra}` : letra.length > 1 ? `\\mathrm{${letra}}` : letra;
  return sub === undefined ? base : `${base}_{${sub}}`;
}
const racionalTex = ({ n, d }: Racional): string => d === 1n ? String(n) : `${n < 0n ? "-" : ""}\\frac{${n < 0n ? -n : n}}{${d}}`;
const entreParentesis = (s: string): string => `\\left(${s}\\right)`;
/** `\sin` seguido de `x` necesita el espacio; seguido de `\left` o de una cifra, también lo admite. */
const junto = (a: string, b: string): string => /\\[a-zA-Z]+$/.test(a) && /^[a-zA-Z]/.test(b) ? `${a} ${b}` : a + b;

const CIRCULARES: ReadonlySet<string> = new Set(["sin", "cos", "tan", "cot", "sec", "csc"]);
/** El argumento de `\sin`, `\ln`…: un producto va entre llaves, `\sin{2x}`, para que la función lo tome entero. */
function argumento(x: E): string {
  const s = latex(x);
  if (x.t === "sim" || (x.t === "num" && x.v.n >= 0n)) return ` ${s}`;
  const seguido = x.t === "prod" && (x.xs.every((y) => y.t === "sim" || (y.t === "num" && y.v.n > 0n && esEntero(y.v))) || (s.startsWith("\\frac") && s.endsWith("}")));
  return seguido ? `{${s}}` : x.t === "fun" && x.f === "abs" ? s : entreParentesis(s);
}
function funcion(e: E & { t: "fun" }, exponente = ""): string {
  const [a, b] = e.xs;
  if (e.f === "abs") return `\\left|${latex(a)}\\right|${exponente}`;
  if (e.f === "fact") return `${a.t === "sim" || (a.t === "num" && a.v.n >= 0n && esEntero(a.v)) ? latex(a) : entreParentesis(latex(a))}!`;
  if (e.f === "log") return b.t === "num" && b.v.n === 10n && b.v.d === 1n ? `\\log${exponente}${argumento(a)}` : `\\log_{${latex(b)}}${exponente}${argumento(a)}`;
  // Un número suelto se lee en grados: sin la unidad, `\sin 1` volvería como el seno de un grado.
  if (CIRCULARES.has(e.f) && a.t === "num" && a.v.n !== 0n) return `${nombreDe(e.f)}${exponente}${entreParentesis(`${latex(a)}\\,\\mathrm{rad}`)}`;
  return `${nombreDe(e.f)}${exponente}${argumento(a)}`;
}

function potenciaTex(b: E, e: E): string {
  if (e.t === "num" && e.v.n < 0n) return fraccion([], [pot(b, num(negado(e.v)))], "");
  if (e.t === "num" && e.v.d !== 1n) {
    const dentro = latex(pot(b, num(e.v.n)));
    return e.v.d === 2n ? `\\sqrt{${dentro}}` : `\\sqrt[${e.v.d}]{${dentro}}`;
  }
  const ex = latex(e);
  if (b.t === "fun" && b.f !== "abs" && b.f !== "fact" && e.t === "num") return b.f === "ln" || b.f === "log" ? `${entreParentesis(funcion(b))}^{${ex}}` : funcion(b, `^{${ex}}`);
  const base = latex(b), suelta = b.t === "sim" || (b.t === "num" && b.v.n >= 0n && b.v.d === 1n) || (b.t === "fun" && b.f === "abs");
  return `${suelta ? base : entreParentesis(base)}^{${ex}}`;
}

const enProducto = (x: E): string => x.t === "sum" ? entreParentesis(latex(x)) : latex(x);
const conNombre = (x: E): boolean => x.t === "pot" ? x.e.t === "num" && x.e.v.d === 1n && conNombre(x.b) : x.t === "fun" && x.f !== "abs" && x.f !== "fact";
function productoTex(xs: readonly E[]): string {
  let s = "";
  for (const [i, x] of xs.entries()) {
    const suya = xs.length === 1 ? latex(x) : enProducto(x), previo = xs[i - 1], f = previo && suya.startsWith("-") ? entreParentesis(suya) : suya;
    const pideCruz = previo && (/^[0-9]/.test(f) || (conNombre(previo) && !s.endsWith("\\right)") && !conNombre(x))
      || (/^\\frac/.test(f) && previo.t === "num"));
    s = s === "" ? f : pideCruz ? `${s}\\cdot ${f}` : junto(s, conNombre(previo) && conNombre(x) ? `\\,${f}` : f);
  }
  return s;
}
/** Las funciones, al final: `x\sin x` y no `\sin x·x`. */
const baseDe = (x: E): E => x.t === "pot" ? x.b : x;
const esSimbolo = (x: E, s: string): boolean => { const b = baseDe(x); return b.t === "sim" && b.s === s; };
const ordenados = (xs: readonly E[]): E[] => {
  const hayPi = xs.some((x) => esSimbolo(x, "pi"));
  const peso = (x: E): number => x.t === "num" ? 0 : hayPi && esSimbolo(x, "k") ? 1.5 : x.t === "pot" && x.e.t === "num" && x.e.v.d !== 1n && x.b.t === "num" ? 1
    : x.t === "sim" || (x.t === "pot" && x.b.t === "sim") ? 2 : x.t === "pot" && x.b.t === "num" ? 2 : x.t === "sum" || (x.t === "pot" && x.b.t === "sum") ? 3 : 4;
  return xs.map((x, i) => ({ x, i })).sort((a, b) => peso(a.x) - peso(b.x) || a.i - b.i).map(({ x }) => x);
};
function fraccion(arriba: readonly E[], abajo: readonly E[], signo: string): string {
  return `${signo}\\frac{${arriba.length ? productoTex(ordenados(arriba)) : "1"}}{${productoTex(ordenados(abajo))}}`;
}

export function latex(e: E): string {
  switch (e.t) {
    case "num": return racionalTex(e.v);
    case "sim": return simboloLatex(e.s);
    case "fun": return funcion(e);
    case "pot": return potenciaTex(e.b, e.e);
    case "sum": return e.xs.map((x, i) => {
      const menos = negadoDe(x);
      return menos ? `-${menos.t === "sum" ? entreParentesis(latex(menos)) : latex(menos)}` : `${i ? "+" : ""}${latex(x)}`;
    }).join("");
    case "prod": {
      const arriba: E[] = [], abajo: E[] = [];
      let signo = "";
      for (const x of e.xs) {
        if (x.t === "num") {
          if (x.v.n < 0n) signo = "-";
          const { n, d } = absoluto(x.v);
          if (n !== 1n) arriba.push(num(n));
          if (d !== 1n) abajo.push(num(d));
        } else if (x.t === "pot" && x.e.t === "num" && x.e.v.n < 0n) abajo.push(...(x.b.t === "prod" && x.e.v.n === -1n && x.e.v.d === 1n ? x.b.xs : [pot(x.b, num(negado(x.e.v)))]));
        else arriba.push(x);
      }
      // Sin fracción que lo abrace, −(a+b) necesita sus paréntesis.
      if (!abajo.length && signo && arriba.length === 1 && arriba[0].t === "sum") return signo + entreParentesis(latex(arriba[0]));
      const numeros = abajo.filter((x): x is E & { t: "num" } => x.t === "num");
      if (numeros.length > 1 || numeros.some((x) => x.v.d !== 1n || x.v.n < 0n)) {
        const c = prod(...numeros) as E & { t: "num" }, { n, d } = absoluto(c.v), quedan = abajo.filter((x) => x.t !== "num"), suben = arriba.filter((x) => x.t !== "num");
        if (c.v.n < 0n) signo = signo ? "" : "-";
        const alto = prod(num(d), ...arriba.filter((x) => x.t === "num"));
        arriba.splice(0, arriba.length, ...(esNum(alto, 1) ? [] : [alto]), ...suben);
        abajo.splice(0, abajo.length, ...(n === 1n ? [] : [num(n)]), ...quedan);
      }
      return abajo.length ? fraccion(arriba, abajo, signo) : signo + (arriba.length ? productoTex(ordenados(arriba)) : "1");
    }
  }
}

/** Numerador y denominador, como se escribirían. */
export function partes(e: E): [E, E] {
  const arriba: E[] = [], abajo: E[] = [];
  for (const x of e.t === "prod" ? e.xs : [e]) {
    if (x.t === "num") { arriba.push(num(x.v.n)); abajo.push(num(x.v.d)); }
    else if (x.t === "pot" && x.e.t === "num" && x.e.v.n < 0n) abajo.push(pot(x.b, num(negado(x.e.v)))); else arriba.push(x);
  }
  return [arriba.length ? prod(...arriba) : UN, abajo.length ? prod(...abajo) : UN];
}
