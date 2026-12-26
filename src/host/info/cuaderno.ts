import type { FallaTarjeta, NotaTarjeta, PasoTarjeta, Tarjeta } from "../../cuaderno/contratos";
import type { Accion } from "../../cuaderno/lineas";
import { t } from "../../i18n";
import type { Textos } from "../../i18n/textos";
import type { Fila, Seccion } from "./secciones";
import type { Renglon } from "../ui/lamina";
import type { PasoEscrito } from "../ui/pizarra";

type ReglaComun = keyof Textos["procedimiento"]["reglas"];
type ReglaPropia = keyof Textos["algebra"]["reglas"];
/** Las que ya tienen nombre en los demás procedimientos. */
const COMUNES: Readonly<Record<Exclude<PasoTarjeta["regla"], ReglaPropia>, ReglaComun>> = {
  factorComun: "factorComun", desarrollar: "desarrollar", formulaCuadratica: "formulaGeneral", identidadTrigonometrica: "identidad", formarCuadrado: "completarCuadrado",
};
const ACCIONES_COMUNES: Readonly<Record<Exclude<Accion, keyof Textos["algebra"]["acciones"]>, ReglaComun>> = {
  simplificar: "simplificar", factorizar: "factorizar", desarrollar: "desarrollar", separar: "fraccionesSimples", cuadrado: "completarCuadrado",
};
const nombreRegla = (r: PasoTarjeta["regla"]): string => r in COMUNES ? t().procedimiento.reglas[COMUNES[r as keyof typeof COMUNES]] : t().algebra.reglas[r as ReglaPropia];
export const nombreAccion = (a: Accion): string => a in ACCIONES_COMUNES
  ? t().procedimiento.reglas[ACCIONES_COMUNES[a as keyof typeof ACCIONES_COMUNES]] : t().algebra.acciones[a as keyof Textos["algebra"]["acciones"]];

export function textoFalla(f: FallaTarjeta): string {
  const T = t().algebra.fallas;
  switch (f.tipo) {
    case "desconocida": case "letra": case "restriccion": return T[f.tipo](f.palabra);
    default: return T[f.tipo];
  }
}
export function textoNota(n: NotaTarjeta, c: Tarjeta): string {
  if (n !== "ventana") return t().algebra.notas[n];
  return c.ventana ? t().algebra.ventana(...c.ventana) : t().algebra.notas.puedeFaltar;
}

export const pasosEscritos = (c: Tarjeta): readonly PasoEscrito[] =>
  c.pasos.map((p, i) => ({ tex: p.tex, textos: i > 0 && p.regla === c.pasos[i - 1].regla ? [] : [nombreRegla(p.regla)], ...(p.dato ? { notas: [p.dato] } : {}) }));

/** Lo que no cabe junto al resultado: valores aproximados y por qué se descarta cada solución. */
export function seccionesTarjeta(c: Tarjeta): readonly Seccion[] {
  const T = t().algebra, lista = (titulo: string, filas: readonly Fila[]): Seccion[] => filas.length ? [{ prosa: titulo, color: null, filas }] : [];
  return [
    ...lista(T.valores, c.soluciones.filter((s) => s.aprox).map((s) => ({ tex: s.tex, valor: `\\approx ${s.aprox}` }))),
    ...lista(T.descartadas, c.descartadas.map((d) => ({ tex: d.tex, ...(d.prueba ? { valor: d.prueba } : { prosa: T.motivos[d.motivo] }) }))),
    ...lista(T.complejas, c.complejas.map((tex) => ({ tex }))),
  ];
}

export const condicionesEn = (cs: readonly string[]): string => cs.join(",\\;\\;");
export function renglonesTarjeta(c: Tarjeta, conPasos: boolean): readonly Renglon[] {
  const pasos: Renglon[] = conPasos ? pasosEscritos(c).map((p) => ({ tex: p.tex, nombre: p.textos![0], aparte: true })) : [];
  const cuerpo: Renglon[] = c.clase === "expresion"
    ? conPasos ? [] : [{ tex: c.resultado === null ? null : `=${c.resultado}`, aparte: true }]
    : c.soluciones.map((s) => ({ tex: s.condiciones.length ? `${s.tex}\\quad\\left(${condicionesEn(s.condiciones)}\\right)` : s.tex, aparte: true }));
  const notas = c.notas.map((n): Renglon => ({ tex: null, nombre: textoNota(n, c).replace(/\$/g, ""), aparte: true }));
  return [{ tex: c.escrita, aparte: true }, ...pasos, ...cuerpo, ...(c.condiciones.length ? [{ tex: condicionesEn(c.condiciones), aparte: true }] : []), ...notas];
}
