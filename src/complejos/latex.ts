import { gradosLatex } from "../geometria/medidaLatex";
import { por, surdoLatex, type Valor } from "../geometria/surdo";
import { aNumero, producto, rac, type Racional } from "../math/racional";
import { decimalLatex, multiploLatex } from "../solver/valorExacto";
import type { Nodo } from "./expresion";
import { esImaginario, esReal, type Angulo, type Complejo } from "./numero";

export type Forma = "binomica" | "polar" | "exponencial";
export const FORMAS: readonly Forma[] = ["binomica", "polar", "exponencial"];
export interface Escrito { readonly tex: string; readonly exacto: boolean }

/** Cinco cifras, y no más de cuatro decimales salvo que el número sea muy pequeño. */
export const corto = (n: number): string => decimalLatex(Number(Math.abs(n) < 0.1 ? n.toPrecision(3) : Math.abs(n) < 10 ? n.toFixed(4) : n.toPrecision(5)));
/** Una fracción se lee mejor que su decimal mientras el denominador es pequeño: `5/2`, pero `2.37`. */
const enDecimal = (v: Valor): boolean => v.x?.length === 1 && v.x[0].r === 1n && v.x[0].c.d > 8n && 10000n % v.x[0].c.d === 0n;
const acaba = (v: Valor): boolean => v.x !== null && (v.x.length === 0 || (v.x.length === 1 && v.x[0].r === 1n && 10000n % v.x[0].c.d === 0n));
export const numero = (v: Valor): Escrito => {
  const tex = surdoLatex(v);
  return tex === null ? { tex: corto(v.n), exacto: false } : { tex: enDecimal(v) ? decimalLatex(v.n) : tex, exacto: true };
};
/** Varios números que se leen juntos: si uno va con decimales, los demás también cuando caben enteros. */
export const numerosJuntos = (partes: readonly Valor[]): readonly Escrito[] => {
  const comoDecimal = partes.some((v) => !v.x || enDecimal(v)) && partes.every((v) => !v.x || acaba(v));
  return partes.map((v) => comoDecimal && v.x ? { tex: decimalLatex(v.n), exacto: true } : numero(v));
};
const esSuma = (tex: string): boolean => /[+-]/.test(tex.slice(1).replace(/\{[^{}]*\}/g, ""));
export const factor = (tex: string): string => esSuma(tex) ? `\\left(${tex}\\right)` : tex;

function imaginaria({ tex }: Escrito): string {
  if (tex === "1" || tex === "-1") return tex.replace("1", "i");
  return `${factor(tex)}${/\}$/.test(tex) && tex.includes("\\sqrt") && !tex.includes("\\frac") ? "\\,i" : "i"}`;
}
export function binomicaLatex(z: Complejo): Escrito {
  if (esReal(z)) return numero(z.re);
  if (esImaginario(z)) { const b = numero(z.im); return { tex: imaginaria(b), exacto: b.exacto }; }
  const [a, b] = numerosJuntos([z.re, z.im]), ib = imaginaria(b);
  return { tex: `${a.tex}${ib.startsWith("-") ? "" : "+"}${ib}`, exacto: a.exacto && b.exacto };
}

export function moduloLatex(z: Complejo): Escrito {
  const m = numero(z.mod);
  return !m.exacto && z.modTex ? { tex: z.modTex, exacto: true } : m;
}
const finito = ({ d }: Racional): boolean => 100n % d === 0n;
export function anguloLatex(a: Angulo): Escrito {
  if (!a.exacto) return { tex: gradosLatex(a.grados), exacto: false };
  const { n, d } = a.exacto;
  return { exacto: true, tex: finito(a.exacto) ? gradosLatex(aNumero(a.exacto)) : `\\frac{${n}^\\circ}{${d}}`.replace("\\frac{-", "-\\frac{") };
}
export function radianesLatex(a: Angulo): Escrito {
  if (!a.exacto) return { tex: corto(a.grados * Math.PI / 180), exacto: false };
  if (a.exacto.n === 0n) return { tex: "0", exacto: true };
  const r = producto(a.exacto, rac(1n, 180n));
  return r.d > 999n ? { tex: corto(a.grados * Math.PI / 180), exacto: false } : { tex: multiploLatex(r, "\\pi"), exacto: true };
}
export const parentesis = (tex: string): string => tex.startsWith("-") ? `\\left(${tex}\\right)` : tex;
export const trigonometricaLatex = (angulo: string): string => `\\cos ${parentesis(angulo)}+i\\sin ${parentesis(angulo)}`;

export function formaLatex(z: Complejo, forma: Forma): Escrito {
  if (forma === "binomica" || !z.arg) return binomicaLatex(z);
  const m = moduloLatex(z), r = m.tex === "1" ? "" : factor(m.tex);
  if (forma === "polar") {
    const g = anguloLatex(z.arg), dentro = trigonometricaLatex(g.tex);
    return { tex: r ? `${r}\\left(${dentro}\\right)` : dentro, exacto: m.exacto && g.exacto };
  }
  const g = radianesLatex(z.arg);
  return { tex: `${r}${r ? "\\," : ""}e^{${g.tex}${/\\pi$/.test(g.tex) ? " " : ""}i}`, exacto: m.exacto && g.exacto };
}
/** `2∠72°`, para donde la forma trigonométrica no cabe. */
export function polarCorta(z: Complejo): Escrito {
  if (!z.arg) return binomicaLatex(z);
  const m = moduloLatex(z), g = anguloLatex(z.arg);
  return { tex: `${factor(m.tex)}\\angle{${g.tex}}`, exacto: m.exacto && g.exacto };
}
export const igual = (e: Escrito): string => `${e.exacto ? "=" : "\\approx"} ${e.tex}`;
export const conDecimal = (e: Escrito, n: number): string => e.exacto && !/^-?\d+$/.test(e.tex) ? `${e.tex} \\approx ${corto(n)}` : e.exacto ? e.tex : `\\approx ${e.tex}`;

/** `\sqrt[3]{2}`, cuando la raíz del módulo no se simplifica. */
export function radicalLatex(m: Valor, n: number): string | null {
  const unico = m.x?.length === 1 && m.x[0].r !== 1n, tex = surdoLatex(unico ? por(m, m) : m), k = unico ? 2 * n : n;
  return tex === null ? null : `\\sqrt${k === 2 ? "" : `[${k}]`}{${tex}}`;
}

export const nombreLatex = (n: string): string => {
  const [letra, sub] = n.split("_"), l = letra.length > 1 ? `\\${letra}` : letra;
  return sub ? `${l}_{${sub}}` : l;
};
export const conIndice = (nombre: string, k: number): string => { const [l] = nombre.split("_"); return `${nombreLatex(l)}_{${k}}`; };

const FUNCION = { cos: "\\cos", sin: "\\sin", exp: "\\exp", ln: "\\ln", arg: "\\arg", re: "\\operatorname{Re}", im: "\\operatorname{Im}", cis: "\\operatorname{cis}" } as const;
/** 1 suma · 2 producto · 3 signo · 4 potencia y átomos. */
const nivel = (n: Nodo): number => n.t === "op" ? (n.op === "+" || n.op === "-" ? 1 : n.op === "*" ? 2 : 4) : n.t === "neg" ? 1.5 : n.t === "polar" ? 2 : n.t === "fn" && n.f in FUNCION ? 3 : 4;
export function nodoLatex(n: Nodo): string {
  const en = (x: Nodo, minimo: number): string => nivel(x) < minimo ? `\\left(${nodoLatex(x)}\\right)` : nodoLatex(x);
  switch (n.t) {
    case "num": return n.v;
    case "i": return "i";
    case "e": return "e";
    case "pi": return "\\pi";
    case "nombre": return nombreLatex(n.n);
    case "neg": return `-${en(n.a, 2)}`;
    case "grados": return `${en(n.a, 4)}^\\circ`;
    case "polar": return `${en(n.a, 3)}\\angle ${en(n.b, 1.5)}`;
    case "pot": return `${n.a.t === "op" || n.a.t === "pot" || n.a.t === "neg" || nivel(n.a) < 4 ? `\\left(${nodoLatex(n.a)}\\right)` : nodoLatex(n.a)}^{${nodoLatex(n.b)}}`;
    case "op": {
      if (n.op === "/") return `\\frac{${nodoLatex(n.a)}}{${nodoLatex(n.b)}}`;
      if (n.op === "+" || n.op === "-") return `${nodoLatex(n.a)}${n.op}${en(n.b, n.op === "-" ? 2 : 1.6)}`;
      const a = en(n.a, 2), b = en(n.b, 2);
      return `${a}${/^[\d.]/.test(b) || n.b.t === "op" && n.b.op === "/" ? "\\cdot " : /[a-zA-Z]$/.test(a) && /^[a-zA-Z]/.test(b) ? " " : /\\\w+$/.test(a) ? " " : ""}${b}`;
    }
    case "fn": {
      if (n.f === "conj") return `\\overline{${nodoLatex(n.a)}}`;
      if (n.f === "abs") return `\\left|${nodoLatex(n.a)}\\right|`;
      if (n.f === "raiz") return `\\sqrt${n.indice && n.indice > 2 ? `[${n.indice}]` : ""}{${nodoLatex(n.a)}}`;
      return `${FUNCION[n.f]} ${en(n.a, 2)}`;
    }
  }
}

/** El número como factor: entre paréntesis salvo que sea un real sin signo. */
export const comoFactor = (z: Complejo): string => { const { tex } = binomicaLatex(z); return esReal(z) && !tex.startsWith("-") ? factor(tex) : `(${tex})`; };
