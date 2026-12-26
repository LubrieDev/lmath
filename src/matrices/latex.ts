import { factor, igual, nombreLatex, numero, numerosJuntos, type Escrito } from "../complejos/latex";
import { esNulo, menos, type Valor } from "../geometria/surdo";
import type { Nodo } from "./expresion";
import type { Cosa } from "./literal";
import type { Pieza, PiezaPropios, PiezaSistema } from "./lectura";
import { altoDe, anchoDe, esExacta, type Matriz } from "./matriz";
import type { ValorPropio } from "./propios";

const filasLatex = (filas: readonly (readonly string[])[]): string => {
  const hueco = filas.some((f) => f.some((c) => c.includes("\\frac"))) ? "\\\\[3pt] " : "\\\\ ";
  return filas.map((f) => f.join(" & ")).join(hueco);
};
/** Una matriz de textos: sirve igual para los valores que para las cuentas que los dan. */
export const rejillaLatex = (filas: readonly (readonly string[])[], corte?: number): string =>
  !corte ? `\\begin{bmatrix}${filasLatex(filas)}\\end{bmatrix}`
    : `\\left[\\begin{array}{${"c".repeat(corte)}|${"c".repeat(filas[0].length - corte)}}${filasLatex(filas)}\\end{array}\\right]`;
export const textos = (m: Matriz): string[][] => {
  const juntos = numerosJuntos(m.filas.flat()), ancho = m.filas[0].length;
  return m.filas.map((f, i) => f.map((_, j) => juntos[i * ancho + j].tex));
};
export const matrizLatex = (m: Matriz): string => rejillaLatex(textos(m), m.corte);
export const determinanteLatex = (m: Matriz): string => `\\begin{vmatrix}${filasLatex(textos(m))}\\end{vmatrix}`;
export const escritaM = (m: Matriz): Escrito => ({ tex: matrizLatex(m), exacto: esExacta(m) });
export const cosaLatex = (c: Cosa): Escrito => c.t === "matriz" ? escritaM(c.m) : numero(c.t === "escalar" ? c.v : c.k);

const FUNCION = { det: "\\det", tr: "\\operatorname{tr}", rango: "\\operatorname{rank}", ref: "\\operatorname{ref}", rref: "\\operatorname{rref}", adj: "\\operatorname{adj}", cof: "\\operatorname{cof}", propios: "\\operatorname{eig}" } as const;
const nivel = (n: Nodo): number => n.t === "op" ? (n.op === "+" || n.op === "-" ? 1 : n.op === "*" ? 2 : 4) : n.t === "neg" ? 1.5 : n.t === "fn" && n.f in FUNCION ? 2.5 : 4;
export function nodoLatex(n: Nodo): string {
  const en = (x: Nodo, minimo: number): string => nivel(x) < minimo ? `\\left(${nodoLatex(x)}\\right)` : nodoLatex(x);
  switch (n.t) {
    case "num": return n.v;
    case "pi": return "\\pi";
    case "lit": return matrizLatex(n.l.m);
    case "nombre": return nombreLatex(n.n);
    case "identidad": return n.n ? `I_{${n.n}}` : "I";
    case "neg": return `-${en(n.a, 2)}`;
    case "pot": return `${en(n.a, 3)}^{${n.n}}`;
    case "op": {
      if (n.op === "/") return `\\frac{${nodoLatex(n.a)}}{${nodoLatex(n.b)}}`;
      if (n.op !== "*") return `${nodoLatex(n.a)}${n.op}${en(n.b, n.op === "-" ? 2 : 1.6)}`;
      const a = en(n.a, 2), b = en(n.b, 2);
      return `${a}${/^[\d.]/.test(b) || n.b.t === "op" && n.b.op === "/" ? "\\cdot " : /\\\w+$/.test(a) || n.b.t === "fn" ? "\\," : ""}${b}`;
    }
    case "fn": {
      if (n.f === "tras") return n.a.t === "pot" ? `\\left(${nodoLatex(n.a)}\\right)^{T}` : `${en(n.a, 3)}^{T}`;
      if (n.f === "raiz") return `\\sqrt{${nodoLatex(n.a)}}`;
      if (n.f === "det" && n.a.t === "lit") return determinanteLatex(n.a.l.m);
      return n.a.t === "lit" ? `${FUNCION[n.f]}${nodoLatex(n.a)}` : `${FUNCION[n.f]}\\left(${nodoLatex(n.a)}\\right)`;
    }
  }
}

/** `3x`, `-y`, `+\frac{1}{2}z`: un término de una suma, con su signo si no es el primero. */
export function termino(v: Valor, letra: string, primero: boolean): string {
  if (esNulo(v) || v.n === 0) return "";
  const { tex } = numero(v), c = !letra ? tex : tex === "1" ? "" : tex === "-1" ? "-" : factor(tex);
  return `${primero || c.startsWith("-") ? "" : "+"}${c}${letra}`;
}
export const combinacion = (partes: readonly (readonly [Valor, string])[]): string => partes.reduce((s, [v, l]) => s + termino(v, l, s === ""), "") || "0";

export const ecuacionesDe = (p: PiezaSistema): readonly string[] =>
  p.a.filas.map((f, i) => `${combinacion(f.map((v, j) => [v, nombreLatex(p.incognitas[j])]))}=${numero(p.b.filas[i][0]).tex}`);

const LIBRES = ["t", "s", "r", "q", "p", "m", "n"];
/** Las letras de los parámetros libres, sin repetir las de las incógnitas. */
export const letrasLibres = (p: PiezaSistema): readonly string[] => p.solucion.libres.length === 1 ? [LIBRES.find((l) => !p.incognitas.includes(l))!]
  : p.solucion.libres.map((_, k) => LIBRES.filter((l) => !p.incognitas.includes(l))[k] ?? `t_{${k + 1}}`);
export type TipoSistema = "unica" | "infinitas" | "ninguna";
export const tipoDe = (p: PiezaSistema): TipoSistema => !p.solucion.particular ? "ninguna" : p.solucion.libres.length ? "infinitas" : "unica";

export function solucionLatex(p: PiezaSistema): readonly string[] {
  const { particular, nucleo } = p.solucion;
  if (!particular) return ["\\varnothing"];
  const letras = letrasLibres(p);
  if (p.incognitas.length) return p.incognitas.map((x, i) => {
    const v = particular.filas[i][0], partes = [[v, ""] as const, ...nucleo.map((c, k) => [c.filas[i][0], letras[k]] as const)];
    return `${nombreLatex(x)}${nucleo.length ? `=${combinacion(partes)}` : igual(numero(v))}`;
  });
  const x = nombreLatex(p.planteo?.incognita ?? "X"), m = p.traspuesta ? { filas: particular.filas[0].map((_, j) => particular.filas.map((f) => f[j])) } : particular;
  return [`${x}${igual(escritaM(m))}`];
}

export const propioLatex = (v: ValorPropio): Escrito => ({
  exacto: v.valor.re.x !== null && v.valor.im.x !== null,
  tex: combinacion([[v.valor.re, ""], [v.valor.im, "i"]]),
});
export const lambda = (p: PiezaPropios, k: number): string => p.propios.valores.length > 1 ? `\\lambda_{${k + 1}}` : "\\lambda";
export const vectorPropio = (p: PiezaPropios, k: number, j = 0): string => {
  const antes = p.propios.valores.slice(0, k).reduce((s, v) => s + v.vectores.length, 0), total = p.propios.valores.reduce((s, v) => s + v.vectores.length, 0);
  return total > 1 ? `\\vec{v}_{${antes + j + 1}}` : "\\vec{v}";
};

/** `A − λI` con la incógnita puesta en la diagonal, y su polinomio igualado a cero. */
export const caracteristicaLatex = (a: Matriz): string =>
  `\\begin{vmatrix}${filasLatex(a.filas.map((f, i) => f.map((v, j) => i !== j ? numero(v).tex : v.n === 0 ? "-\\lambda" : `${numero(v).tex}-\\lambda`)))}\\end{vmatrix}=0`;
export const polinomioLatex = (c: readonly Valor[]): string =>
  `${combinacion(c.map((v, k) => [v, k === 0 ? "" : k === 1 ? "\\lambda" : `\\lambda^{${k}}`] as const).reverse())}=0`;
export const restada = (a: Matriz, v: Valor): Matriz => ({ filas: a.filas.map((f, i) => f.map((x, j) => i === j ? menos(x, v) : x)) });

/** Lo que se escribe antes del signo igual al nombrar una pieza. */
export function tituloDe(p: Pieza): string {
  switch (p.clase) {
    case "valor": return p.nombre ? `${nombreLatex(p.nombre)}${p.operacion ? `=${nodoLatex(p.nodo)}` : ""}` : p.nodo.t === "lit" ? "" : nodoLatex(p.nodo);
    case "estudio": return p.hallazgo.titulo;
    case "propios": return `${nodoLatex(p.nodo)}\\vec{v}=\\lambda\\vec{v}`;
    case "sistema": return p.planteo ? `${nodoLatex(p.planteo.izq)}=${nodoLatex(p.planteo.der)}` : p.incognitas.length ? `\\begin{cases}${ecuacionesDe(p).join("\\\\ ")}\\end{cases}` : `${matrizLatex(p.a)}X=${matrizLatex(p.b)}`;
  }
}
export const tamanoLatex = (m: Matriz): string => `${altoDe(m)}\\times ${anchoDe(m)}`;
