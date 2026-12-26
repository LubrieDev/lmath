import { desarrolloDe } from "../../sucesiones/desarrollo";
import { igualYDecimal, numeroS, texDe } from "../../sucesiones/exacto";
import { formaLatex } from "../../sucesiones/forma";
import { enesimo, formulaLatex, limiteLatex, primerosLatex, recurrenciaLatex, sd, tituloDe } from "../../sucesiones/latex";
import type { BloqueSucesiones, Pieza, Sucesion } from "../../sucesiones/lectura";
import { dentroDe, progresion, propiedadesDe, type Cota } from "../../sucesiones/propiedades";
import { haySolo } from "../../sucesiones/vista";
import { t } from "../../i18n";
import type { Fila, Seccion } from "./secciones";

function tipoDe(s: Sucesion): Fila[] {
  const T = t().sucesion, p = progresion(s), f = s.forma;
  if (s.hasta < Infinity && s.origen === "lista") return [{ rotulo: T.tipo, prosa: T.tipos.finita }];
  if (p) return [{ rotulo: T.tipo, prosa: T.tipos[p.tipo] }, { rotulo: "", valor: `${p.tipo === "aritmetica" ? "d" : "r"}=${sd(p.paso)}` }];
  if (f && f.length < 2 && (!f.length || numeroS(f[0].r) === 1)) return [{ rotulo: T.tipo, prosa: !f.length || f[0].p.length < 2 ? T.tipos.constante : T.tipos.polinomica }];
  return s.origen === "recurrente" || s.hallada?.recurrencia ? [{ rotulo: T.tipo, prosa: T.tipos.recurrente }] : [];
}
const LARGO_SUMA = 90;
function datosDe(s: Sucesion, epsilon: number | null): Fila[] {
  const T = t().sucesion, { limite, monotonia: m, cotas, parcial, serie } = propiedadesDe(s), formula = s.origen === "explicita" ? null : formulaLatex(s), regla = recurrenciaLatex(s), suma = parcial && formaLatex(parcial, s.desde);
  const cota = (rotulo: string, c: Cota | null): Fila => c ? { rotulo, valor: texDe(c.v) } : { rotulo, prosa: T.sinCota };
  const n = epsilon !== null && limite?.tipo === "finito" ? dentroDe(s, limite.v.n, epsilon) : null, criterio = serie?.criterio ? t().suma.criterios[serie.criterio] : "";
  const l = limite && limiteLatex(s, limite);
  return [
    ...tipoDe(s), { rotulo: T.terminos, valor: primerosLatex(s, 8), apilada: true },
    ...(formula ? [{ rotulo: T.formula, valor: `${enesimo(s)}=${formula}`, apilada: true }] : []),
    ...(regla ? [{ rotulo: T.regla, valor: regla, apilada: true }] : []),
    ...(limite ? [l ? { rotulo: T.limite, valor: l } : { rotulo: T.limite, prosa: T.limiteDesconocido }] : []),
    ...(limite && "estimado" in limite && limite.estimado ? [{ rotulo: "", prosa: T.avisos.estimado }] : []),
    ...(n !== null ? [{ rotulo: "", prosa: T.dentro(n, String(epsilon)) }] : []),
    { rotulo: T.crecimiento, prosa: `${T.monotonias[m.tipo]}${m.tipo !== "no" && m.desde > s.desde ? ` (${T.desde(m.desde)})` : ""}${m.probada ? "" : ` · ${T.comprobada}`}` },
    ...(cotas ? [cota(T.inferior, cotas.inferior), cota(T.superior, cotas.superior)] : []),
    ...(suma && suma.length <= LARGO_SUMA ? [{ rotulo: T.parcial, valor: `S_{n}=${suma}`, apilada: true }] : []),
    ...(serie ? [serie.tipo === "finito" ? { rotulo: T.serie, valor: `S_{\\infty}${igualYDecimal(serie.v)}` } : { rotulo: T.serie, prosa: serie.tipo === "converge" ? t().suma.convergeSinValor : t().suma.diverge }] : []),
    ...(criterio ? [{ rotulo: "", prosa: t().suma.criterio(criterio) }] : []),
  ];
}

/** Una sección por línea; la elegida va primero y abierta. Los pasos sobran si ya están en la pizarra. */
export function seccionesSucesion(b: BloqueSucesiones, elegida: number, enPizarra: boolean, color: (i: number) => string): Seccion[] {
  const solo = haySolo(b), T = t().sucesion;
  const pasos = (p: Pieza): Fila[] => desarrolloDe(p, solo).flatMap((s, i): Fila[] => [
    { ...(i ? {} : { rotulo: t().geo.desarrollo }), valor: `${s.notas ? `{\\scriptstyle ${s.notas.join(",\\;")}}\\quad ` : ""}${s.tex}`, apilada: true },
    ...(s.aviso ? [{ rotulo: "", prosa: T.avisos[s.aviso] }] : []),
  ]);
  const una = (i: number): Seccion => {
    const p = b.piezas[i];
    return { titulo: tituloDe(p, solo), color: color(i), plegable: i !== elegida, filas: [...(p.clase === "sucesion" ? datosDe(p, b.epsilon) : []), ...(p.clase !== "sucesion" && (i !== elegida || !enPizarra) ? pasos(p) : [])] };
  };
  return b.piezas.length ? [elegida, ...b.piezas.map((_, i) => i).filter((i) => i !== elegida)].map(una) : [];
}
