import { gradosEntre } from "./angulos";
import type { AnguloFigura, Declaracion, DerivadoAngulo, Figura } from "./contratos";
import { quitarLineas } from "./edicionTransformacion";

export type PiezaAngulo = DerivadoAngulo | "transportador";
const PIEZAS = ["complemento", "suplemento", "conjugado", "opuesto", "transportador"] as const satisfies readonly PiezaAngulo[];
const ORDEN: Readonly<Record<PiezaAngulo, string>> = {
  complemento: "complement", suplemento: "supplement", conjugado: "conjugate", opuesto: "opposite", transportador: "protractor",
};

/** Los que se escribieron por su medida, y los demás si no son de una figura. */
export const angulosEditables = (f: Figura): readonly AnguloFigura[] =>
  f.angulos.filter((a) => !a.clase && !a.derivado && a.nombres[0] !== a.nombres[2] && (a.giro ? a.giro.n > 0 && a.giro.n <= 360 : !f.poligonos.length && !f.circulos.length));

export function piezasPara(a: AnguloFigura): readonly PiezaAngulo[] {
  const g = (a.grados ?? gradosEntre(a.vertice, ...a.lados)).n;
  return PIEZAS.filter((p) => p === "complemento" ? g < 90 - 1e-9 : p === "suplemento" ? g < 180 - 1e-9 : p === "opuesto" ? g < 180 - 1e-9 : p === "conjugado" ? g < 360 - 1e-9 : true);
}

const deAngulo = (d: Declaracion, p: PiezaAngulo, a: AnguloFigura): boolean =>
  ((d.tipo === "derivado" && d.clase === p) || (d.tipo === "transportador" && p === "transportador")) && d.de[1] === a.nombres[1] && d.de.every((n) => a.nombres.includes(n));

export const piezasDeAngulo = (ds: readonly Declaracion[], a: AnguloFigura): ReadonlySet<PiezaAngulo> => new Set(PIEZAS.filter((p) => ds.some((d) => deAngulo(d, p, a))));

export function alternarPiezaAngulo(source: string, p: PiezaAngulo, ds: readonly Declaracion[], a: AnguloFigura): string {
  const sobran = ds.filter((d) => deAngulo(d, p, a));
  return sobran.length ? quitarLineas(source, ds, sobran) : `${source.trimEnd()}\n${ORDEN[p]} ${a.nombres.join("")}`;
}
