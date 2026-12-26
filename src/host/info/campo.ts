import type { DibujoVector } from "../../vector/bloqueVector";
import { type CampoPlano, localesDe } from "../../vector/campo";
import type { EstudioCampo } from "../../vector/estudioCampo";
import { t } from "../../i18n";
import { type PasoEscrito } from "../ui/pizarra";
import { escrito } from "../ui/procedimiento";
import { decimalALatex } from "./latexSolucion";
import type { Fila, Seccion } from "./secciones";

const VALOR_LARGO = 48;
/** `= 2` o `≈ 1.41421`, según se haya tenido que redondear. */
const vale = (...vs: readonly number[]): string => {
  const cortos = vs.map((v) => Number(v.toPrecision(6))), exacto = cortos.every((c, i) => Math.abs(c - vs[i]) <= 1e-13 * Math.max(1, Math.abs(vs[i])));
  const tex = cortos.map(decimalALatex).join(",\\ ");
  return `${exacto ? "=" : "\\approx"}${vs.length > 1 ? `\\left(${tex}\\right)` : tex}`;
};

/** Lo que se sabe del campo entero, sus ceros y cuánto vale en cada punto del bloque. */
export function seccionesCampo(c: CampoPlano, e: EstudioCampo | null, pendiente: string | null, dibujo: DibujoVector, color: string): Seccion[] {
  const T = t().edo, { avisos } = t().procedimiento, { nombres } = t().espacio, N = c.nombre, locales = localesDe(c);
  const conclusion = e?.pasos.find((p) => p.aviso)?.aviso;
  const campo: Fila[] = !e ? [{ rotulo: "", prosa: pendiente ?? "" }] : [
    ...e.datos.map(({ rotulo, valor, aviso }): Fila => ({ rotulo: nombres[rotulo!], ...(aviso ? { prosa: avisos[aviso] } : { valor, ...(valor!.length > VALOR_LARGO ? { apilada: true } : {}) }) })),
    ...(conclusion ? [{ rotulo: "", prosa: avisos[conclusion] }] : []),
  ];
  const ceros: Fila[] = !e ? [] : [...e.equilibrios.map((q): Fila => ({ tex: q.tex, prosa: T.clases[q.clase] })), ...e.notas.map((n): Fila => ({ rotulo: "", prosa: T.notas[n] }))];
  return [
    { titulo: `${N}\\left(${c.letras.join(",\\ ")}\\right)`, color, plegable: true, filas: campo },
    ...(e?.equilibrios.length || e?.notas.includes("rectaEquilibrios") ? [{ prosa: T.equilibrios, color: null, plegable: true, filas: ceros }] : []),
    ...dibujo.marcas.flatMap((m): Seccion[] => {
      const v = c.en(...m.en), d = locales?.(...m.en), P = `\\left(${m.etiqueta}\\right)`;
      if (!v.every(Number.isFinite)) return [];
      return [{ titulo: `${N}${P}`, color: null, plegable: true, filas: [
        { valor: `${N}${P}${vale(...v)}` }, { valor: `\\left\\|${N}${P}\\right\\|${vale(Math.hypot(...v))}` },
        ...(d?.every(Number.isFinite) ? [{ valor: `\\nabla\\cdot ${N}${P}${vale(d[0])}` }, { valor: `\\nabla\\times ${N}${P}${vale(d[1])}` }] : []),
      ] }];
    }),
  ];
}

export const pasosCampo = (e: EstudioCampo, titulo?: string): PasoEscrito[] => [
  ...e.pasos.map((p, i): PasoEscrito => ({ ...escrito(p), ...(titulo && !i ? { apartado: titulo } : {}) })),
  ...e.equilibrios.map((q, i): PasoEscrito => ({ ...(i ? {} : { apartado: t().edo.equilibrios }), tex: q.tex, textos: [t().edo.clases[q.clase]] })),
];
