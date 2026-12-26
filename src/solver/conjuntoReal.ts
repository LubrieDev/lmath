// Conjuntos de números reales hechos de intervalos y puntos sueltos, con sus extremos escritos.

import { reconocerValor, valorLatex } from "./valorExacto";

export interface Corte {
  readonly valor: number;
  readonly tex: string;
  readonly exacto: boolean;
}

/** `intervalos[i]` queda a la izquierda de `cortes[i]`; hay uno más que cortes. */
export interface ConjuntoReal {
  readonly cortes: readonly Corte[];
  readonly intervalos: readonly boolean[];
  readonly puntos: readonly boolean[];
}

/** Un tramo; con `desde === hasta`, un punto. `null` es un extremo infinito. */
export interface Tramo {
  readonly desde: Corte | null;
  readonly hasta: Corte | null;
  readonly cierraDesde: boolean;
  readonly cierraHasta: boolean;
}

export const corteDe = (valor: number): Corte => {
  const v = reconocerValor(valor);
  return { valor, tex: valorLatex(v), exacto: v.tex !== null };
};

/** El extremo dentro de un intervalo o tras un `<`: con `≈` si no es exacto. */
export const escrito = (c: Corte): string => c.exacto ? c.tex : `{\\approx}${c.tex.replace(/^-.*$/, "{$&}")}`;
export const igualALatex = (variable: string, c: Corte): string => `${variable}${c.exacto ? "=" : "\\approx "}${c.tex}`;

export const mismoValor = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));

/** Un punto de prueba de cada intervalo que dejan los cortes, cerca de ellos cuando es infinito. */
export function pruebas(cortes: readonly Corte[]): number[] {
  if (cortes.length === 0) return [0.5];
  const paso = (v: number) => Math.max(1, Math.abs(v) * 0.1);
  const a = cortes[0].valor, b = cortes[cortes.length - 1].valor;
  return [a - paso(a), ...cortes.slice(1).map((c, i) => (cortes[i].valor + c.valor) / 2), b + paso(b)];
}

export function ordenarCortes(cortes: readonly Corte[]): Corte[] {
  const salida: Corte[] = [];
  for (const c of [...cortes].sort((p, q) => p.valor - q.valor)) {
    const ultimo = salida[salida.length - 1];
    if (!ultimo || !mismoValor(ultimo.valor, c.valor)) salida.push(c);
    else if (!ultimo.exacto && c.exacto) salida[salida.length - 1] = c;
  }
  return salida;
}

export function contiene({ cortes, intervalos, puntos }: ConjuntoReal, x: number): boolean {
  const i = cortes.findIndex((c) => mismoValor(c.valor, x));
  if (i >= 0) return puntos[i];
  const j = cortes.findIndex((c) => x < c.valor);
  return intervalos[j < 0 ? cortes.length : j];
}

function simplificar({ cortes, intervalos, puntos }: ConjuntoReal): ConjuntoReal {
  const utiles = cortes.map((_, i) => !(intervalos[i] === intervalos[i + 1] && puntos[i] === intervalos[i]));
  return {
    cortes: cortes.filter((_, i) => utiles[i]),
    puntos: puntos.filter((_, i) => utiles[i]),
    intervalos: [intervalos[0], ...intervalos.slice(1).filter((_, i) => utiles[i])],
  };
}

export function combinar(conjuntos: readonly ConjuntoReal[], modo: "todas" | "alguna"): ConjuntoReal {
  const cortes = ordenarCortes(conjuntos.flatMap((c) => c.cortes));
  const dentro = (x: number) => modo === "todas" ? conjuntos.every((c) => contiene(c, x)) : conjuntos.some((c) => contiene(c, x));
  return simplificar({ cortes, intervalos: pruebas(cortes).map(dentro), puntos: cortes.map((c) => dentro(c.valor)) });
}

export function acotado(min: number, max: number): ConjuntoReal {
  const cortes = [min, max].filter(Number.isFinite).map(corteDe);
  return simplificar({ cortes, intervalos: pruebas(cortes).map((x) => x > min && x < max), puntos: cortes.map(() => true) });
}

export function tramosDe({ cortes, intervalos, puntos }: ConjuntoReal): Tramo[] {
  const salida: Tramo[] = [];
  let desde: { corte: Corte | null; cierra: boolean } | null = intervalos[0] ? { corte: null, cierra: false } : null;
  cortes.forEach((c, i) => {
    if (desde && !(puntos[i] && intervalos[i + 1])) {
      salida.push({ desde: desde.corte, hasta: c, cierraDesde: desde.cierra, cierraHasta: puntos[i] });
      desde = intervalos[i + 1] ? { corte: c, cierra: false } : null;
    } else if (!desde) {
      if (intervalos[i + 1]) desde = { corte: c, cierra: puntos[i] };
      else if (puntos[i]) salida.push({ desde: c, hasta: c, cierraDesde: true, cierraHasta: true });
    }
  });
  if (desde) salida.push({ desde: (desde as { corte: Corte | null }).corte, hasta: null, cierraDesde: (desde as { cierra: boolean }).cierra, cierraHasta: false });
  return salida;
}

export const esPunto = (t: Tramo): boolean => t.desde !== null && t.desde === t.hasta;

/** `2\pi` por un entero cualquiera: `2k\pi`. */
export function vueltasLatex(periodo: string): string {
  const fraccion = /^\\frac\{(\d*)(\\pi)?\}\{(\d+)\}$/.exec(periodo), entero = /^(\d*)(\\pi)?$/.exec(periodo);
  const por = (n: string, pi = "") => `${n === "1" ? "" : n}k${pi}`;
  return fraccion ? `\\frac{${por(fraccion[1], fraccion[2])}}{${fraccion[3]}}` : entero ? por(entero[1], entero[2]) : `${periodo}\\,k`;
}

/** `(-\infty,2)\cup\{5\}`, con el `+` delante del infinito de la derecha; con periodo, cada extremo lleva su `+ kP`. */
export function conjuntoLatex(tramos: readonly Tramo[], periodo: Corte | null = null): string {
  if (tramos.length === 0) return "\\varnothing";
  if (tramos.length === 1 && !tramos[0].desde && !tramos[0].hasta) return "\\mathbb{R}";
  if (!periodo && tramos.length > 1 && !tramos[0].desde && !tramos[tramos.length - 1].hasta
    && tramos.every((t, i) => i === 0 || (t.desde === tramos[i - 1].hasta)))
    return `\\mathbb{R}\\setminus\\{${tramos.slice(1).map((t) => escrito(t.desde!)).join(",\\ ")}\\}`;
  const vueltas = periodo ? vueltasLatex(periodo.tex) : "";
  // Entre llaves, el menos no se compone como una resta de lo que tiene delante.
  const con = (c: Corte) => !periodo ? escrito(c).replace(/^-.*$/, "{$&}") : c.valor === 0 ? vueltas : `${escrito(c)}+${vueltas}`;
  const piezas: string[] = [];
  let sueltos: string[] = [];
  const cerrar = () => { if (sueltos.length > 0) piezas.push(`\\{${sueltos.join(",\\ ")}\\}`); sueltos = []; };
  for (const t of tramos) {
    if (esPunto(t)) { sueltos.push(con(t.desde!)); continue; }
    cerrar();
    piezas.push(`\\left${t.cierraDesde ? "[" : "("}${t.desde ? con(t.desde) : "-\\infty"},\\ ${t.hasta ? con(t.hasta) : "{+\\infty}"}\\right${t.cierraHasta ? "]" : ")"}`);
  }
  cerrar();
  return `${piezas.join("\\cup ")}${periodo ? ",\\quad k\\in\\mathbb{Z}" : ""}`;
}

/** Lo mismo con desigualdades: `x<-2\ \lor\ x\ge 3`. `null` si no dice nada nuevo. */
export function condicionLatex(tramos: readonly Tramo[], variable: string): string | null {
  if (tramos.length === 0 || tramos.some((t) => !t.desde && !t.hasta)) return null;
  const huecos = tramos.length > 1 && !tramos[0].desde && !tramos[tramos.length - 1].hasta && tramos.every((t, i) => i === 0 || t.desde === tramos[i - 1].hasta);
  if (huecos) return tramos.slice(1).map((t) => `${variable}\\ne ${escrito(t.desde!)}`).join(",\\ ");
  return tramos.map((t) => {
    const a = t.cierraDesde ? "\\le" : "<", b = t.cierraHasta ? "\\le" : "<";
    if (esPunto(t)) return igualALatex(variable, t.desde!);
    if (!t.desde) return `${variable}${b} ${escrito(t.hasta!)}`;
    if (!t.hasta) return `${variable}${t.cierraDesde ? "\\ge" : ">"} ${escrito(t.desde)}`;
    return `${escrito(t.desde)}${a} ${variable}${b} ${escrito(t.hasta)}`;
  }).join("\\ \\lor\\ ");
}
