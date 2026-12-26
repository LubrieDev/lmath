import type { ComparacionFigura, Figura, TalesFigura } from "../../geometria/contratos";
import { anguloHomologo, comparacionLatex, demostrada, gradosEn, lado, partesTales, pruebaDe, pruebaTales } from "../../geometria/desarrolloComparacion";
import { cifra } from "../../geometria/desarrollo";
import { gradosLatex, medidaLatex } from "../../geometria/medidaLatex";
import { por } from "../../geometria/surdo";
import { t } from "../../i18n";
import type { Fila, Seccion } from "./secciones";

const veces = (v: string): string => v.replace(/^(\\approx )?/, "$1\\times ");

/** Lo que no cumple una comparación, o `null` si es lo que se pedía. */
export function notaComparacion(c: ComparacionFigura): string | null {
  const T = t().geo.sinRelacion;
  return c.relacion === null ? T[c.pide] : c.pide === "congruentes" && c.relacion === "semejantes" ? T.soloSemejantes : null;
}

function deComparacion(c: ComparacionFigura): Seccion[] {
  const T = t().geo, r = demostrada(c), nota = notaComparacion(c), prueba = c.motivo ? null : pruebaDe(c), filas: Fila[] = [];
  const siglas = r && c.criterio ? T.criterios[c.criterio] : "—", codigo = siglas === "—" ? null : siglas;
  const porque = r === null ? null : c.criterio === null ? T.porque[r].otro : (T.porque[r] as Readonly<Record<string, string>>)[c.criterio] ?? T.porque[r].LLL;
  if (nota) filas.push({ rotulo: nota });
  if (codigo) filas.push({ rotulo: T.criterio, prosa: codigo });
  if (porque) filas.push({ rotulo: porque });
  if (c.motivo) filas.push({ rotulo: T.motivo[c.motivo.clase](c.motivo.figura.join(""), c.motivo.dato, ...c.motivo.otros) });
  if (c.comun !== null) filas.push({ rotulo: T.ladoComun, valor: `\\overline{${lado(c.a, c.comun)}}` });
  if (c.opuestos !== null) filas.push({ rotulo: T.parejas.opuestos, valor: `${anguloHomologo(c, c.a, c.opuestos)}=${anguloHomologo(c, c.b, c.opuestos)}` });
  if (r === null) for (const [v, l] of [[c.a, c.ladosA], [c.b, c.ladosB]] as const) v.forEach((_, k) => filas.push({ tex: lado(v, k), valor: medidaLatex(l[k]) }));
  const homologos: Fila[] = r === null ? [] : [
    ...c.a.flatMap((_, i) => gradosEn(c.va, i) < 180 ? [{ tex: `${anguloHomologo(c, c.a, i)}=${anguloHomologo(c, c.b, i)}`, valor: gradosLatex(gradosEn(c.va, i)) }] : []),
    ...c.a.map((_, k) => r === "congruentes" ? { tex: `${lado(c.a, k)}=${lado(c.b, k)}`, valor: medidaLatex(c.ladosA[k]) }
      : { tex: `${lado(c.a, k)}\\leftrightarrow ${lado(c.b, k)}`, valor: `${medidaLatex(c.ladosA[k])},\\ ${medidaLatex(c.ladosB[k])}` }),
  ];
  if (r === "semejantes" && c.razon) filas.push(
    { rotulo: T.razon, valor: `k=${cifra(c.razon)}` },
    { rotulo: T.perimetro, valor: veces(medidaLatex(c.razon)) }, { rotulo: T.area, valor: veces(medidaLatex(por(c.razon, c.razon))) },
  );
  const nombre = r === "semejantes" ? T.relaciones.semejantes : T.relaciones[c.pide];
  return [
    { titulo: comparacionLatex(c), color: null, filas: [{ rotulo: t().espacio.nombres.tipo, prosa: nombre }, ...filas] },
    ...(homologos.length ? [{ prosa: `${T.homologos} · ${c.a.join("")}, ${c.b.join("")}`, color: null, plegable: true, filas: homologos }] : []),
    ...(prueba ? [{ prosa: `${T.desarrollo} · ${nombre}`, color: null, plegable: true, filas: [{ rotulo: codigo || nombre, valor: prueba, apilada: true }] }] : []),
  ];
}

function deTales(s: TalesFigura): Seccion[] {
  const T = t().geo, p = partesTales(s), [proporcion, base] = pruebaTales(s);
  return [
    {
      titulo: `\\overline{${p.corte}}\\parallel\\overline{${p.base}}`, color: null,
      filas: [
        { rotulo: t().espacio.nombres.tipo, prosa: T.relaciones.tales },
        ...[p.primera, p.segunda].flatMap((x): Fila[] => [{ tex: x.cerca, valor: medidaLatex(x.medidas[0]) }, { tex: x.lejos, valor: medidaLatex(x.medidas[1]) }]),
        { tex: p.corte, valor: medidaLatex(p.paralela) },
        { rotulo: T.relaciones.semejantes, valor: `\\triangle ${p.triangulo.join("")}\\sim\\triangle ${s.figura.join("")}`, apilada: true },
      ],
    },
    {
      prosa: `${T.desarrollo} · ${T.relaciones.tales}`, color: null, plegable: true,
      filas: [{ rotulo: T.proporcion, valor: proporcion, apilada: true }, { rotulo: T.relaciones.semejantes, valor: base, apilada: true }],
    },
  ];
}

export const seccionesRelaciones = (f: Figura): Seccion[] => [...f.comparaciones.flatMap(deComparacion), ...f.tales.flatMap(deTales)];
