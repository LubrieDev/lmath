import type { FiguraTrazo } from "../solver/ajusteTrazo";

const numero = (v: number): string => String(Number(v.toPrecision(6)) || 0);

/** Las líneas de `_geo` de una figura dibujada a mano, con sus vértices en sentido antihorario desde el de abajo a la izquierda. */
export function figuraDeTrazo(f: FiguraTrazo): readonly string[] {
  if ("radio" in f) return [`O = (${f.centro.map(numero).join(", ")})`, `circle O: r = ${numero(f.radio)}`];
  const n = f.esquinas.length, area = f.esquinas.reduce((s, [x, y], i) => { const [p, q] = f.esquinas[(i + 1) % n]; return s + x * q - y * p; }, 0);
  const vuelta = area < 0 ? [...f.esquinas].reverse() : [...f.esquinas];
  const alto = Math.max(...vuelta.map((p) => p[1])) - Math.min(...vuelta.map((p) => p[1]));
  const peso = ([x, y]: readonly [number, number]): number => y + (Math.abs(alto) > 0 ? 1e-3 * x : x);
  const desde = vuelta.reduce((m, p, i) => peso(p) < peso(vuelta[m]) ? i : m, 0);
  const vertices = [...vuelta.slice(desde), ...vuelta.slice(0, desde)], letras = "ABCDEFGHIJKL".slice(0, n);
  return [
    ...vertices.map((p, i) => `${letras[i]} = (${p.map(numero).join(", ")})`),
    `${n === 3 ? "triangle" : n === 4 ? "quadrilateral" : "polygon"} ${letras}`,
  ];
}
