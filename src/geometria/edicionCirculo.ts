import { estaEn } from "./circulos";
import { referencias } from "./construccion";
import type { CirculoFigura, Declaracion, Figura } from "./contratos";
import { estrena, leerLinea } from "./lectura";

/** Lo que se añade o se quita de una circunferencia con un toque. */
export const DE_CIRCUNFERENCIA = ["radio", "diametro", "cuerda", "sector", "tangente", "inscrito"] as const;
export type PiezaCirculo = (typeof DE_CIRCUNFERENCIA)[number];

/** Las escritas como `circle`, con un centro que solo es suyo. */
export const circulosEditables = (f: Figura): readonly CirculoFigura[] =>
  f.circulos.filter((c) => c.centro !== null && !c.notable && !c.interior && !c.imagen && f.circulos.filter((d) => d.centro === c.centro).length === 1);

function piezaDe(d: Declaracion, c: CirculoFigura, f: Figura): PiezaCirculo | null {
  const suyas = f.rectas.filter((r) => r.fila === d.fila && r.circulo === c);
  switch (d.tipo) {
    case "radioCirculo": case "lineas": return suyas.some((r) => r.clase === "radio") ? "radio" : null;
    case "cuerda": return suyas.length ? d.diametro ? "diametro" : "cuerda" : null;
    case "tangente": return suyas.length ? "tangente" : null;
    case "arco": return d.clase === "sector" && f.arcos.some((a) => a.fila === d.fila && a.circulo === c) ? "sector" : null;
    case "angulo": return f.angulos.some((a) => a.abarca?.clase === "inscrito" && a.nombres.join() === d.vertices.join() && estaEn(c, a.vertice)) ? "inscrito" : null;
    default: return null;
  }
}

export const piezasPuestas = (ds: readonly Declaracion[], c: CirculoFigura, f: Figura): ReadonlySet<PiezaCirculo> =>
  new Set(ds.map((d) => piezaDe(d, c, f)).filter((p) => p !== null));

const nombresDe = (d: Declaracion): readonly string[] => [...estrena(d), ...referencias(d)];

/** Quita la pieza y los puntos que solo servían a ella; o la añade, con los puntos que ya haya en la circunferencia y los que falten. */
export function alternarPieza(source: string, cual: PiezaCirculo, ds: readonly Declaracion[], c: CirculoFigura, f: Figura): string {
  const sobran = new Set(ds.filter((d) => piezaDe(d, c, f) === cual).map((d) => d.escrita));
  if (sobran.size) {
    const leidas = source.split("\n").map((linea) => ({ linea, d: leerLinea(linea) }));
    const quitadas = leidas.filter(({ d }) => d && sobran.has(d.escrita)), quedan = leidas.filter((l) => !quitadas.includes(l));
    const suyos = new Set(quitadas.flatMap(({ d }) => nombresDe(d!)));
    const enUso = (nombre: string): boolean => quedan.some(({ d }) => d && !(d.tipo === "enCirculo" && d.nombre === nombre) && nombresDe(d).includes(nombre));
    return quedan.filter(({ d }) => d?.tipo !== "enCirculo" || !suyos.has(d.nombre) || enUso(d.nombre)).map((l) => l.linea).join("\n");
  }
  const sola = f.circulos.filter((x) => !x.interior).length === 1, de = sola ? "" : `: ${c.centro}`, nuevas: string[] = [];
  const usados = new Set([...f.puntos.keys(), ...ds.flatMap(nombresDe)]);
  const libre = (letras: string): string => {
    const nombre = [...letras].find((l) => !usados.has(l)) ?? Array.from({ length: 99 }, (_, k) => `${letras[0]}_${k + 1}`).find((n) => !usados.has(n))!;
    usados.add(nombre);
    return nombre;
  };
  const enElla = [...f.puntos.values()].flatMap((p) => p.circulo === c && p.dado && p.vuelta ? [{ nombre: p.nombre, grados: p.vuelta.n }] : []);
  const tomar = (cuantos: number, letras: string, primero: number): string[] => {
    const tomados = enElla.slice(0, cuantos);
    while (tomados.length < cuantos) {
      const [a, b] = tomados, cuerda = b ? (b.grados - a.grados + 360) % 360 : 0;
      const giro = !a ? primero : !b ? a.grados + 120 : cuerda < 180 ? b.grados + (360 - cuerda) / 2 - 20 : a.grados + cuerda / 2 - 20;
      const p = { nombre: libre(letras), grados: Math.round(giro) % 360 };
      tomados.push(p);
      nuevas.push(`point ${p.nombre}: ${sola ? "" : `${c.centro}, `}${p.grados}°`);
    }
    return tomados.map((p) => p.nombre);
  };
  const LETRAS = "ABCDEFGHJKLMN";
  switch (cual) {
    case "radio": nuevas.push(`radius${sola && !f.poligonos.length ? "" : `: ${c.centro}`}`); break;
    case "diametro": nuevas.push(`diameter${de}`); break;
    case "sector": nuevas.push(`sector ${c.centro}: 0°, 60°`); break;
    case "cuerda": { const [a, b] = tomar(2, LETRAS, 210); nuevas.push(`chord ${a}${b}${de}`); break; }
    case "tangente": { const [t] = tomar(1, `T${LETRAS}`, 60); nuevas.push(`tangent ${t}${de}`); break; }
    case "inscrito": { const [a, b, v] = tomar(3, LETRAS, 210); nuevas.push(`angle ${a}${v}${b}`); break; }
  }
  return [source.trimEnd(), ...nuevas].join("\n");
}
