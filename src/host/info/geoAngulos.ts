import { parejasDe } from "../../geometria/angulos";
import type { AnguloFigura, Figura } from "../../geometria/contratos";
import { coterminalDe, esEntero, medidaDeAngulo, nombreAngulo, pasosAngulo, radianesDe, tipoDe, type ReglaAngulo } from "../../geometria/desarrolloAngulo";
import { gradosExactos, sexagesimal, sexagesimalLatex } from "../../geometria/grados";
import { gradosLatex } from "../../geometria/medidaLatex";
import { t } from "../../i18n";
import { filasAbarcadas } from "./geoCirculo";
import type { Fila, Seccion } from "./secciones";

const MAX_PAREJAS = 8;

export function deAngulo(a: AnguloFigura, color: string): Seccion {
  const T = t().geo, U = T.unidadesAngulo, v = medidaDeAngulo(a), vuelta = coterminalDe(a), exacto = v.x !== null || Math.abs(v.n * 100 - Math.round(v.n * 100)) < 1e-7;
  return {
    titulo: a.letra ? `${a.letra}=${nombreAngulo(a)}` : nombreAngulo(a), color,
    filas: [
      ...(vuelta ? [] : [{ rotulo: t().espacio.nombres.tipo, prosa: T.tiposAngulo[tipoDe(a)] }]),
      { rotulo: U.grados, valor: exacto ? gradosExactos(v) : `\\approx ${gradosLatex(v.n)}` },
      ...(exacto && !esEntero(v) ? [{ rotulo: U.sexagesimal, valor: sexagesimalLatex(sexagesimal(v)) }] : []),
      { rotulo: U.radianes, valor: radianesDe(v) },
      ...(vuelta ? [{ rotulo: U.coterminal, valor: gradosExactos({ n: vuelta.grados, x: null }) }] : []),
      ...filasAbarcadas(a),
    ],
  };
}

/** Con varios ángulos, pasar unos grados redondos a radianes no merece su propio apartado. */
function pasos(a: AnguloFigura, solo: boolean): Seccion[] {
  if ((!a.giro && !a.derivado) || (!solo && pasosAngulo(a).length === 1)) return [];
  const T = t().geo, U = T.unidadesAngulo;
  const reglas: Record<ReglaAngulo, string> = { decimal: U.grados, sexagesimal: U.sexagesimal, radianes: U.radianes, grados: U.grados, coterminal: U.coterminal, derivado: a.derivado ? T.derivados[a.derivado.clase] : "" };
  return [{ prosa: `${T.desarrollo} · ∠${a.nombres.join("")}`, color: null, plegable: true, filas: pasosAngulo(a).map(({ regla, tex }) => ({ rotulo: reglas[regla], valor: tex, apilada: true })) }];
}

/** Lo que se halló, siempre a la vista; cómo se llega, plegado. */
export function seccionesEcuaciones(f: Figura): Seccion[] {
  const T = t().geo, rotulo = t().herramientas.campos.ecuacion;
  return f.ecuaciones.flatMap((e): Seccion[] => [
    { titulo: e.soluciones.map((s) => s.tex).join(",\\ "), color: null, filas: e.planteo.map((valor): Fila => ({ rotulo, valor, apilada: true })) },
    { prosa: `${T.desarrollo} · ${e.soluciones.map((s) => s.letra.replace(/\\/g, "")).join(", ")}`, color: null, plegable: true, filas: e.pasos.map((valor) => ({ rotulo, valor, apilada: true })) },
  ]);
}

export function seccionesAngulos(f: Figura, color: (a: AnguloFigura) => string): Seccion[] {
  const T = t().geo, sueltos = f.angulos.filter((a) => !a.clase), parejas = parejasDe(f.angulos).slice(0, MAX_PAREJAS);
  return [
    ...sueltos.map((a) => deAngulo(a, color(a))),
    ...(parejas.length ? [{ prosa: T.parejas.titulo, color: null, filas: parejas.map(({ a, b, son }) => ({ tex: `${nombreAngulo(a)},\\ ${nombreAngulo(b)}`, prosa: son.map((p) => T.parejas[p]).join(" · ") })) }] : []),
    ...sueltos.flatMap((a) => pasos(a, sueltos.length === 1)),
  ];
}
