import type { Centro, CirculoNotable, Punto } from "./contratos";
import { area, distancia, distancia2, suma } from "./medidas";
import { entero, entre, mas, menos, por, type Valor } from "./surdo";

/** Un triángulo con sus lados ya medidos, cada uno en la posición de su vértice opuesto. */
export interface Triangulo {
  readonly v: readonly [Punto, Punto, Punto];
  readonly l: readonly Valor[];
  /** Notación de Conway: `s[0] = (b² + c² − a²)/2`, negativo si el ángulo es obtuso. */
  readonly s: readonly Valor[];
  readonly l2: readonly Valor[];
}

export const siguientes = (k: number): readonly [number, number] => [(k + 1) % 3, (k + 2) % 3];

export function medirTriangulo(v: readonly [Punto, Punto, Punto], lados?: readonly Valor[]): Triangulo {
  const pares = [0, 1, 2].map(siguientes);
  const l = lados ?? pares.map(([i, j]) => distancia(v[i], v[j])), l2 = pares.map(([i, j]) => distancia2(v[i], v[j]));
  return { v, l, l2, s: pares.map(([i, j], k) => entre(menos(mas(l2[i], l2[j]), l2[k]), entero(2))) };
}

function baricentrico(v: readonly Punto[], pesos: readonly Valor[]): Punto {
  const total = suma(pesos), eje = (c: "x" | "y"): Valor => entre(suma(v.map((p, i) => por(pesos[i], p[c]))), total);
  return { x: eje("x"), y: eje("y") };
}

const conSigno = (l: readonly Valor[], opuesto: number | null): Valor[] =>
  l.map((x, i) => i === opuesto ? menos(entero(0), x) : x);

export function centroDe(t: Triangulo, centro: Exclude<Centro, "centro">, opuesto: number | null = null): Punto {
  const { v, l, l2, s } = t;
  switch (centro) {
    case "baricentro": return baricentrico(v, [entero(1), entero(1), entero(1)]);
    case "circuncentro": return baricentrico(v, l2.map((x, i) => por(x, s[i])));
    case "ortocentro": return baricentrico(v, [0, 1, 2].map((k) => { const [i, j] = siguientes(k); return por(s[i], s[j]); }));
    case "incentro": return baricentrico(v, l);
    case "exincentro": return baricentrico(v, conSigno(l, opuesto));
  }
}

export const radioCircunscrito = (t: Triangulo): Valor => entre(por(por(t.l[0], t.l[1]), t.l[2]), por(entero(4), area(t.v)));
/** El del círculo inscrito o, con `opuesto`, el del exinscrito de ese vértice. */
export const radioInscrito = (t: Triangulo, opuesto: number | null = null): Valor =>
  entre(por(entero(2), area(t.v)), suma(conSigno(t.l, opuesto)));

export function circuloDe(t: Triangulo, clase: CirculoNotable, opuesto: number | null): { readonly en: Punto; readonly radio: Valor } {
  switch (clase) {
    case "circunscrito": return { en: centroDe(t, "circuncentro"), radio: radioCircunscrito(t) };
    case "inscrito": return { en: centroDe(t, "incentro"), radio: radioInscrito(t) };
    case "exinscrito": return { en: centroDe(t, "exincentro", opuesto), radio: radioInscrito(t, opuesto) };
    case "nuevePuntos": return {
      en: baricentrico([centroDe(t, "circuncentro"), centroDe(t, "ortocentro")], [entero(1), entero(1)]),
      radio: entre(radioCircunscrito(t), entero(2)),
    };
  }
}

/** Dónde corta al lado opuesto la línea que sale del vértice `k`, como fracción del lado. */
export function fraccionPie(t: Triangulo, linea: "altura" | "mediana" | "bisectriz", k: number): Valor {
  const [i, j] = siguientes(k);
  if (linea === "mediana") return entre(entero(1), entero(2));
  return linea === "altura" ? entre(t.s[i], t.l2[k]) : entre(t.l[j], mas(t.l[i], t.l[j]));
}
