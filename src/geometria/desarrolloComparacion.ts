import type { ComparacionFigura, Figura, Relacion, TalesFigura, Vertices } from "./contratos";
import { agrupado, cifra, enLineas, igualA } from "./desarrollo";
import { gradosLatex, medidaLatex } from "./medidaLatex";
import { anguloEn } from "./medidas";
import { entero, entre, menos, por, seguroIguales, type Valor } from "./surdo";

export const nombrarFigura = (n: Vertices): string => `${n.length === 3 ? "\\triangle " : ""}${n.join("")}`;
export const relacionLatex = (a: Vertices, b: Vertices, r: Relacion, cierta = true): string =>
  `${nombrarFigura(a)}${r === "congruentes" ? cierta ? "\\cong " : "\\ncong " : cierta ? "\\sim " : "\\nsim "}${nombrarFigura(b)}`;

/** Lo que se demostró: con una relación más débil que la pedida, esa. */
export const demostrada = (c: ComparacionFigura): Relacion | null => c.relacion && c.pide === "semejantes" ? "semejantes" : c.relacion;
export const comparacionLatex = (c: ComparacionFigura): string => {
  const r = demostrada(c);
  return relacionLatex(c.a, c.b, r ?? c.pide, r !== null);
};

export const lado = (n: Vertices, k: number): string => n[k] + n[(k + 1) % n.length];
export const gradosEn = (v: ComparacionFigura["va"], i: number): number =>
  anguloEn(v[i], v[(i + 1) % v.length], v[(i + v.length - 1) % v.length]) * 180 / Math.PI;

const razonDe = (a: Valor, b: Valor): string => {
  const r = entre(b, a), directa = `\\frac{${cifra(b)}}{${cifra(a)}}`, s = medidaLatex(r);
  return s.startsWith(directa) ? s : `${directa}${s.startsWith("\\approx") ? s : `=${s}`}`;
};

/** Con una letra basta, salvo que alguno de los vértices sea de los dos triángulos. */
export const anguloHomologo = (c: ComparacionFigura, n: Vertices, i: number): string => {
  const m = n.length;
  return `\\angle ${c.b.includes(c.a[i]) || c.a.includes(c.b[i]) ? n[(i + m - 1) % m] + n[i] + n[(i + 1) % m] : n[i]}`;
};

/** Las igualdades en que se apoya el criterio y lo que se concluye de ellas. */
export function pruebaDe(c: ComparacionFigura): string | null {
  const r = demostrada(c), fin = `\\Rightarrow\\ ${comparacionLatex(c)}`;
  if (r === null) {
    if (c.a.length !== 3) return null;
    const ordenar = (n: Vertices, l: readonly Valor[]) => l.map((v, k) => ({ v, n: lado(n, k) })).sort((p, q) => p.v.n - q.v.n);
    const a = ordenar(c.a, c.ladosA), b = ordenar(c.b, c.ladosB), k = a.map((x, i) => b[i].v.n / x.v.n);
    const otra = k.findIndex((x) => Math.abs(x - k[0]) > 1e-9 * k[0]), i = otra < 0 ? 1 : otra;
    return enLineas(...[0, i].map((q) => `\\frac{${b[q].n}}{${a[q].n}}&=${razonDe(a[q].v, b[q].v)}`), `\\frac{${b[0].n}}{${a[0].n}}&\\neq\\frac{${b[i].n}}{${a[i].n}}`);
  }
  const lados = c.pares.map((k) => r === "congruentes" ? `${lado(c.a, k)}&=${lado(k === c.comun ? c.a : c.b, k)}${igualA(c.ladosA[k]).replace("&", "")}`
    : `\\frac{${lado(c.b, k)}}{${lado(c.a, k)}}&=${razonDe(c.ladosA[k], c.ladosB[k])}`);
  const angulos = c.angulos.map((i) => `${anguloHomologo(c, c.a, i)}&=${anguloHomologo(c, c.b, i)}=${gradosLatex(gradosEn(c.va, i))}`);
  return `${enLineas(...lados, ...angulos)}\\\\[4pt]${fin}`.replace(/^(.*)$/s, "\\begin{gathered}$1\\end{gathered}");
}

const enLinea = (v: Valor): string => cifra(v).replace(/^\\frac\{(\d+)\}\{(\d+)\}$/, "$1/$2");

export const partesTales = (t: TalesFigura) => {
  const [a, b, c] = t.figura, [d, e] = t.nombres, resto = menos(entero(1), t.razon);
  const abs = (v: Valor): Valor => v.n < 0 ? por(entero(-1), v) : v;
  return {
    triangulo: [a, d, e] as const, base: b + c, corte: d + e,
    primera: { cerca: a + d, lejos: d + b, medidas: [abs(por(t.razon, t.lados[0])), abs(por(resto, t.lados[0]))] as const },
    segunda: { cerca: a + e, lejos: e + c, medidas: [abs(por(t.razon, t.lados[1])), abs(por(resto, t.lados[1]))] as const },
    paralela: abs(por(t.razon, t.lados[2])), razon: abs(t.razon),
  };
};

export function pruebaTales(t: TalesFigura): readonly string[] {
  const p = partesTales(t), { primera: x, segunda: y } = p, q = entre(x.medidas[0], x.medidas[1]);
  return [
    enLineas(`\\frac{${x.cerca}}{${x.lejos}}&=\\frac{${y.cerca}}{${y.lejos}}`, `\\frac{${enLinea(x.medidas[0])}}{${enLinea(x.medidas[1])}}&=\\frac{${enLinea(y.medidas[0])}}{${enLinea(y.medidas[1])}}`, igualA(q)),
    enLineas(`\\frac{${p.corte}}{${p.base}}&=\\frac{${x.cerca}}{${t.figura[0]}${t.figura[1]}}`, `${p.corte}&=${agrupado(p.razon)}\\cdot ${agrupado(t.lados[2])}`, igualA(p.paralela)),
  ];
}

export const comparacionesDe = (f: Figura, fila: number): readonly ComparacionFigura[] => f.comparaciones.filter((c) => c.fila === fila);
export const esRazonUno = (c: ComparacionFigura): boolean => c.razon !== null && seguroIguales(c.razon, entero(1));
