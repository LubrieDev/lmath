import { por, type Valor } from "../geometria/surdo";
import type { Operacion, PiezaEcuacion, PiezaRaices } from "./lectura";
import {
  anguloLatex, binomicaLatex, comoFactor, factor, formaLatex, igual, moduloLatex, nombreLatex, numero, parentesis, trigonometricaLatex,
} from "./latex";
import { conjugar, esCero, esImaginario, esReal, igualesC, I, multiplicarC, opuesto, sumar, type Complejo } from "./numero";

const tex = (z: Complejo): string => binomicaLatex(z).tex;
const con = (s: string): string => s.startsWith("-") ? s : `+${s}`;
const polar = (z: Complejo): string => formaLatex(z, "polar").tex;
const exactos = (...zs: readonly Complejo[]): boolean => zs.every((z) => z.re.x && z.im.x);
const angulosExactos = (...zs: readonly Complejo[]): boolean => zs.every((z) => z.arg?.exacto);

/** `b i` con su signo, sin plegar a `-i` cuando hay que ver el factor. */
const parteI = (v: Valor, potencia = ""): string => { const t = numero(v).tex; return `${t === "1" ? "" : t === "-1" ? "-" : factor(t)}i${potencia}`; };

function producto(a: Complejo, b: Complejo, z: Complejo): string[] {
  if (esReal(a) || esReal(b) || !exactos(a, b)) return [];
  const terminos = [
    a.re.n && b.re.n ? numero(por(a.re, b.re)).tex : "", a.re.n && b.im.n ? parteI(por(a.re, b.im)) : "",
    a.im.n && b.re.n ? parteI(por(a.im, b.re)) : "", a.im.n && b.im.n ? parteI(por(a.im, b.im), "^{2}") : "",
  ].filter(Boolean);
  const lineas = [`${comoFactor(a)}${comoFactor(b)}=${terminos.map((t, i) => i ? con(t) : t).join("")}`, "i^{2}=-1"];
  return [...lineas, igual(binomicaLatex(z))];
}

function enPolar(op: "*" | "/", a: Complejo, b: Complejo, z: Complejo): string[] {
  if (!angulosExactos(a, b)) return [];
  const [ra, rb, ga, gb] = [moduloLatex(a).tex, moduloLatex(b).tex, anguloLatex(a.arg!).tex, anguloLatex(b.arg!).tex];
  const r = op === "*" ? `${factor(ra)}\\cdot ${factor(rb)}` : `\\frac{${ra}}{${rb}}`;
  return [`${r}\\left(${trigonometricaLatex(`(${ga}${op === "*" ? "+" : "-"}${parentesis(gb)})`)}\\right)`, `=${polar(z)}`];
}

const suma = (op: "+" | "-", a: Complejo, b: Complejo): string => {
  const junta = (x: Valor, y: Valor): string => `(${numero(x).tex}${op}${parentesis(numero(y).tex)})`;
  return `${junta(a.re, b.re)}+${junta(a.im, b.im)}i`;
};

/** `(z)^n` por De Moivre, o por el resto de dividir entre cuatro si la base es `i`. */
function potencia(a: Complejo, n: number, z: Complejo): string[] {
  if (igualesC(a, I) && n >= 4) {
    const r = n % 4, c = (n - r) / 4;
    return ["i^{4}=1", `i^{${n}}=i^{4\\cdot ${c}${r ? `+${r}` : ""}}=${r ? `i^{${r}}` : "1"}`, igual(binomicaLatex(z))];
  }
  if (!a.arg || esCero(a)) return [];
  const m = moduloLatex(a).tex, g = anguloLatex(a.arg).tex, r = m === "1" ? "" : `${/^\d+$/.test(m) ? m : `\\left(${m}\\right)`}^{${n}}`;
  const dentro = trigonometricaLatex(`(${n < 0 ? `(${n})` : n}\\cdot ${parentesis(g)})`);
  return [r ? `${r}\\left(${dentro}\\right)` : dentro, ...(angulosExactos(a) ? [`=${polar(z)}`] : []), igual(binomicaLatex(z))];
}

export const moduloDesarrollo = (z: Complejo): string =>
  `\\sqrt{${[z.re, z.im].map((v) => { const t = numero(v).tex; return `${/^\d+$/.test(t) ? t : `\\left(${t}\\right)`}^{2}`; }).join("+")}}`;

/** `θ = arctan(b/a)`, corregido según el cuadrante; `null` sobre los ejes, donde se ve sin cuentas. */
export function argumentoDesarrollo(z: Complejo): string | null {
  if (!z.arg || esReal(z) || esImaginario(z)) return null;
  const cuarto = z.re.n > 0 ? "" : z.im.n > 0 ? "+180^\\circ" : "-180^\\circ";
  return `\\arctan\\frac{${numero(z.im).tex}}{${numero(z.re).tex}}${cuarto}`;
}

/** Los renglones de una operación, del planteo al resultado. */
export function desarrollar(o: Operacion, z: Complejo): readonly string[] {
  switch (o.op) {
    case "+": case "-": return [suma(o.op, o.a, o.b), igual(binomicaLatex(z))];
    case "*": { const cuentas = producto(o.a, o.b, z), otra = enPolar("*", o.a, o.b, z); return cuentas.length || otra.length ? [...cuentas, ...otra] : [igual(binomicaLatex(z))]; }
    case "/": {
      if (esReal(o.b)) return [`\\frac{${tex(o.a)}}{${tex(o.b)}}${igual(binomicaLatex(z))}`];
      const c = conjugar(o.b), otra = enPolar("/", o.a, o.b, z);
      const cuentas = exactos(o.a, o.b)
        ? [`\\frac{${tex(o.a)}}{${tex(o.b)}}\\cdot\\frac{${tex(c)}}{${tex(c)}}`, `=\\frac{${tex(multiplicarC(o.a, c))}}{${tex(multiplicarC(o.b, c))}}`, igual(binomicaLatex(z))] : [];
      return [...cuentas, ...otra];
    }
    case "pot": return potencia(o.a, o.n, z);
    case "conj": return [`\\overline{${tex(o.a)}}${igual(binomicaLatex(z))}`];
    case "abs": return [`${moduloDesarrollo(o.a)}${igual(moduloLatex(o.a))}`];
    case "arg": { const d = argumentoDesarrollo(o.a); return d && o.a.arg ? [`${d}${igual(anguloLatex(o.a.arg))}`] : []; }
    case "re": case "im": return [];
  }
}

const giroDe = (n: number): string => 360 % n === 0 ? `${360 / n}^\\circ` : `\\frac{360^\\circ}{${n}}`;
/** La fórmula de las raíces n-ésimas con los datos puestos. */
export function formulaRaices(de: Complejo, n: number, w: Complejo): readonly string[] {
  if (!de.arg) return [];
  const g = anguloLatex(de.arg).tex, angulo = `\\frac{${g === "0^\\circ" ? "" : `${g}+`}360^\\circ k}{${n}}`, r = moduloLatex(w).tex;
  return [`${r === "1" ? "" : factor(r)}\\left(${trigonometricaLatex(angulo)}\\right)`, `k=0,\\dots,${n - 1}`];
}
export const separacionRaices = (p: Pick<PiezaRaices, "n">): string => giroDe(p.n);

const coeficiente = (z: Complejo, resto: string, primero: boolean): string => {
  if (esCero(z)) return "";
  const t = tex(z), solo = !resto, c = solo ? t : t === "1" ? "" : t === "-1" ? "-" : !esReal(z) && !esImaginario(z) ? `(${t})` : factor(t);
  return `${primero || c.startsWith("-") ? "" : "+"}${c}${resto}`;
};
/** El polinomio ya ordenado: `z^2+2z+5=0`. */
export function polinomioLatex(p: readonly Complejo[], incognita: string): string {
  const z = nombreLatex(incognita);
  let s = "";
  for (let k = p.length - 1; k >= 0; k--) s += coeficiente(p[k], k === 0 ? "" : k === 1 ? z : `${z}^{${k}}`, s === "");
  return `${s}=0`;
}

export function desarrollarEcuacion(e: PiezaEcuacion): readonly string[] {
  const { metodo, coeficientes: c, de, raices, discriminante } = e.resolucion, z = nombreLatex(e.incognita);
  if (metodo === "binomia" && de) return [`${z}^{${c.length - 1}}=${tex(de)}`, ...formulaRaices(de, c.length - 1, raices[0].valor)];
  if (metodo === "lineal") return [polinomioLatex(c, e.incognita), `${z}=\\frac{${tex(raices.length ? multiplicarC(raices[0].valor, c[1]) : c[0])}}{${tex(c[1])}}`];
  if (metodo === "cuadratica" && discriminante) {
    const [c0, c1, c2] = c, menosB = tex(opuesto(c1));
    const grande = (w: Complejo): string => esReal(w) && !tex(w).startsWith("-") ? tex(w) : `(${tex(w)})`;
    return [
      polinomioLatex(c, e.incognita), `\\Delta=${grande(c1)}^{2}-4\\cdot ${comoFactor(c2)}\\cdot ${comoFactor(c0)}${igual(binomicaLatex(discriminante))}`,
      `${z}=\\frac{${esCero(c1) ? "" : menosB}\\pm\\sqrt{${tex(discriminante)}}}{${tex(sumar(c2, c2))}}`,
    ];
  }
  return [polinomioLatex(c, e.incognita)];
}
