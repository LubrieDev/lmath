import { t } from "../../i18n";
import { decimalLatex } from "../../solver/valorExacto";
import { radianesExactoLatex, type RazonesExactas, type ValorExacto } from "../../trig/exactosTrig";
import { aGrados, type ModeloTrig } from "../../trig/modeloTrig";
import type { Fila, Seccion } from "./secciones";

const redondo = (v: number, cifras: number): string => decimalLatex(Number(v.toFixed(cifras)));
const grados = (rad: number): string => `${redondo(aGrados(rad), 1)}^\\circ`;
const con = (exacto: string | null | undefined, v: number): string => {
  const decimal = redondo(v, 4);
  return !exacto ? decimal : exacto === decimal || Number.isInteger(v) ? exacto : `${exacto}\\approx ${decimal}`;
};

export function seccionesTrig(m: ModeloTrig, exactas: RazonesExactas | null, nombre: string): readonly Seccion[] {
  const T = t().trig.info, r = m.razones;
  const razon = (tex: string, v: number | null, exacto: ValorExacto | null | undefined): Fila =>
    v === null ? { tex, prosa: T.noDefinida } : { tex, valor: con(exacto?.tex, v) };
  return [
    {
      prosa: T.seccionRazones, color: null,
      filas: [
        razon(`\\sin ${nombre}`, r.sin, exactas?.sin), razon(`\\cos ${nombre}`, r.cos, exactas?.cos),
        razon(`\\tan ${nombre}=\\frac{\\sin ${nombre}}{\\cos ${nombre}}`, r.tan, exactas?.tan),
        razon(`\\csc ${nombre}=\\frac{1}{\\sin ${nombre}}`, r.csc, exactas?.csc),
        razon(`\\sec ${nombre}=\\frac{1}{\\cos ${nombre}}`, r.sec, exactas?.sec),
        razon(`\\cot ${nombre}=\\frac{\\cos ${nombre}}{\\sin ${nombre}}`, r.cot, exactas?.cot),
        { tex: `\\sin^2 ${nombre}+\\cos^2 ${nombre}`, valor: "1" },
      ],
    },
    {
      prosa: T.seccionMedida, color: null, plegable: true,
      filas: [
        { rotulo: T.grados, valor: grados(m.radianes) },
        { rotulo: T.radianes, valor: con(exactas && radianesExactoLatex(m.radianes), m.radianes) },
        { rotulo: T.arco, valor: con(exactas && radianesExactoLatex(Math.abs(m.radianes)), m.arco) },
        { rotulo: T.sector, valor: con(null, m.sector) },
      ],
    },
    {
      prosa: T.seccionPosicion, color: null, plegable: true,
      filas: [
        { rotulo: T.ladoTerminal, prosa: T.posicion[m.posicion] },
        { rotulo: T.coterminal, valor: grados(m.coterminal) },
        { rotulo: T.vueltas, valor: String(m.vueltas) },
        { rotulo: T.referencia, valor: grados(m.referencia) },
      ],
    },
    {
      prosa: T.seccionRelacionados, color: null, plegable: true,
      filas: [
        { rotulo: T.opuesto, valor: grados(-m.radianes) },
        { rotulo: T.complementario, valor: grados(Math.PI / 2 - m.radianes) },
        { rotulo: T.suplementario, valor: grados(Math.PI - m.radianes) },
        { rotulo: T.antipoda, valor: grados(m.radianes + Math.PI) },
      ],
    },
  ];
}
