import { construir, referencias, type Lector } from "./construccion";
import type { Declaracion, Figura } from "./contratos";
import { estrena } from "./lectura";
import { coloresDe } from "./renderGeo";

/** Una parada de la construcción: lo que se añade y cómo queda la figura. */
export interface PasoFigura { readonly nuevas: readonly Declaracion[]; readonly figura: Figura }

/** Cada línea detrás de las que definen sus puntos, sin alterar más el orden escrito. */
function ordenadas(ds: readonly Declaracion[]): Declaracion[] {
  const duenas = new Map(ds.flatMap((d) => [...estrena(d), ...("nombre" in d && d.nombre ? [d.nombre] : [])].map((n) => [n, d] as const)));
  const sale = new Set<Declaracion>(), abiertas = new Set<Declaracion>();
  const poner = (d: Declaracion): void => {
    if (sale.has(d) || abiertas.has(d)) return;
    abiertas.add(d);
    for (const n of referencias(d)) { const de = duenas.get(n); if (de) poner(de); }
    sale.add(d);
  };
  ds.forEach(poner);
  return [...sale];
}

/** Los colores dependen de cuántas figuras hay: se fijan los finales para que no cambien de un paso a otro. */
function conColoresDe(f: Figura, completa: Figura): Figura {
  const colores = coloresDe(completa);
  const fijar = <T extends { readonly fila: number; readonly estilo: Declaracion["estilo"] }>(suyas: readonly T[], todas: readonly T[], suyos: readonly number[]): T[] =>
    suyas.map((x) => ({ ...x, estilo: { ...x.estilo, color: suyos[todas.findIndex((y) => y.fila === x.fila)] } }));
  return {
    ...f, poligonos: fijar(f.poligonos, completa.poligonos, colores.poligonos), circulos: fijar(f.circulos, completa.circulos, colores.circulos),
    arcos: fijar(f.arcos, completa.arcos, colores.arcos),
  };
}

/** La construcción en orden. Los puntos dados seguidos cuentan como un paso, y lo que aún no se puede dibujar espera al siguiente. */
export function pasosDe(ds: readonly Declaracion[], completa: Figura, lector: Lector): readonly PasoFigura[] {
  const pasos: PasoFigura[] = [], todas = ordenadas(ds);
  let nuevas: Declaracion[] = [];
  todas.forEach((d, i) => {
    nuevas.push(d);
    if (d.tipo === "punto" && todas[i + 1]?.tipo === "punto") return;
    const f = i === todas.length - 1 ? completa : construir(todas.slice(0, i + 1), lector, todas);
    if (f.error && i < todas.length - 1) return;
    pasos.push({ nuevas, figura: conColoresDe(f, completa) });
    nuevas = [];
  });
  return pasos;
}
