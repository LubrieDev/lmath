import { t } from "../../i18n";
import { corteEn, esContinua, iguales, type Corte as CorteCurva } from "../../engine/analysis/trozosCurva";
import { crearFuncionReal } from "../../engine/fields/funcionRealMathjs";
import { trozoEn, type FuncionATrozos, type TramoX } from "../../engine/parsing/trozos";
import { conjuntoLatex, corteDe, igualALatex, type Tramo } from "../../solver/conjuntoReal";
import { DOMINIO_ANALISIS, curvaDeTrozos, pendientesEn } from "../../solver/curvaTrozos";
import { abscisaExacta, imagenExacta } from "../../solver/puntoExacto";
import { puntosDeCurva } from "../../solver/puntosCurva";
import { decimalLatex, reconocerValor } from "../../solver/valorExacto";
import type { Fila, Seccion } from "../info/secciones";

const MAX_PUNTOS = 12;

/** Los tramos de todos los trozos, unidos donde uno sigue al otro. */
function dominioDe(F: FuncionATrozos): Tramo[] {
  const cortes = new Map(F.cortes.map((c) => [c, corteDe(c)])), unidos: TramoX[] = [];
  for (const s of F.trozos.flatMap(({ tramos }) => tramos).sort((p, q) => p.min - q.min || Number(q.cierraMin) - Number(p.cierraMin) || p.max - q.max)) {
    const u = unidos[unidos.length - 1];
    if (u && u.max === s.min && (u.cierraMax || s.cierraMin)) unidos[unidos.length - 1] = { ...u, max: s.max, cierraMax: s.cierraMax };
    else unidos.push(s);
  }
  return unidos.map((u) => ({ desde: cortes.get(u.min) ?? null, hasta: cortes.get(u.max) ?? null, cierraDesde: u.cierraMin, cierraHasta: u.cierraMax }));
}

/** `y = expr` en `x`: su forma cerrada si se demuestra, o un decimal con `≈`. */
function valor(expr: string, x: number, y: number): { tex: string; exacto: boolean } {
  if (!Number.isFinite(y)) return { tex: Number.isNaN(y) ? "?" : decimalLatex(y), exacto: true };
  const en = reconocerValor(x).tex, tex = en === null ? null : imagenExacta(expr, en);
  return tex !== null && iguales(crearFuncionReal(expr).eval(x), y) ? { tex, exacto: true } : { tex: decimalLatex(y), exacto: false };
}
const igual = (v: { tex: string; exacto: boolean }): string => `${v.exacto ? "=" : "\\approx"} ${v.tex}`;

function filasDeCorte(F: FuncionATrozos, c: CorteCurva): Fila[] {
  const T = t().trozos, en = igualALatex("x", corteDe(c.x)), xTex = corteDe(c.x).tex, suyo = trozoEn(F, c.x);
  if (!c.izquierda && !c.derecha) return [];
  const ambos = c.izquierda !== null && c.derecha !== null;
  if (esContinua(c)) {
    if (!ambos) return [];
    const p = pendientesEn(F, c.x);
    const pico = p !== null && !p.some(Number.isNaN) && !(iguales(p[0], p[1]) || Math.abs(p[0] - p[1]) < 1e-4);
    return [{ tex: en, prosa: pico ? T.continuaPico : T.continua, apilada: true },
      ...(pico ? [{ rotulo: T.pendientes, valor: `${decimalLatex(p[0])},\\quad ${decimalLatex(p[1])}` }] : [])];
  }
  const lateral = (l: CorteCurva["izquierda"], signo: string): Fila[] => l === null || Number.isNaN(l.limite) ? []
    : [{ tex: `\\displaystyle\\lim_{x\\to ${xTex}^{${signo}}} f(x)`, valor: igual(valor(l.trozo.expr, c.x, l.limite)) }];
  const infinito = [c.izquierda, c.derecha].some((l) => l !== null && Math.abs(l.limite) === Infinity);
  const sinDecidir = [c.izquierda, c.derecha].some((l) => l !== null && Number.isNaN(l.limite));
  const evitable = ambos && iguales(c.izquierda.limite, c.derecha.limite);
  return [
    { tex: en, prosa: sinDecidir ? T.discontinua : infinito ? T.infinita : evitable ? T.evitable : ambos ? T.salto : T.discontinua, apilada: true },
    ...lateral(c.izquierda, "-"), ...lateral(c.derecha, "+"),
    { tex: `f\\left(${xTex}\\right)`, ...(c.valor === null ? { prosa: T.noDefinida } : { valor: igual(valor(suyo!.expr, c.x, c.valor)) }) },
  ];
}

export function seccionesTrozos(F: FuncionATrozos): readonly Seccion[] {
  const T = t().trozos, curva = curvaDeTrozos(F), { raices, extremos } = puntosDeCurva(curva, DOMINIO_ANALISIS), enCero = trozoEn(F, 0);
  const abscisa = (x: number) => { const tex = F.cortes.includes(x) ? reconocerValor(x).tex : abscisaExacta(trozoEn(F, x)?.expr ?? "", x); return { tex: tex ?? decimalLatex(x), exacto: tex !== null }; };
  const punto = (x: number, y: number): string => {
    const a = abscisa(x), expr = trozoEn(F, x)?.expr ?? "", exacta = a.exacto ? imagenExacta(expr, a.tex) : null;
    return `${exacta === null ? "\\approx " : ""}\\left(${a.tex},\\ ${exacta ?? decimalLatex(y)}\\right)`;
  };
  const y0 = enCero ? curva.f(0) : NaN, cortes = F.cortes.slice(0, MAX_PUNTOS).flatMap((x) => filasDeCorte(F, corteEn(F, x)));
  const choques = F.repetidos.filter(({ x, trozos: [i, j] }) => {
    const [a, b] = [F.trozos[i], F.trozos[j]].map(({ expr }) => crearFuncionReal(expr).eval(x));
    return Number.isFinite(a) && Number.isFinite(b) && !iguales(a, b);
  });
  const puntos: Fila[] = [
    ...(Number.isFinite(y0) ? [{ rotulo: T.corteY, valor: punto(0, y0) }] : []),
    ...(raices.length > 0 && raices.length <= MAX_PUNTOS ? [{ rotulo: T.raices, valor: raices.map((x) => { const a = abscisa(x); return `x ${igual(a)}`; }).join(",\\ "), apilada: raices.length > 2 }] : []),
    ...(extremos.length <= MAX_PUNTOS ? extremos.map((v): Fila => ({ rotulo: v.tipo === "max" ? T.maximo : T.minimo, valor: punto(v.x, v.y) })) : []),
  ];
  return [
    ...(choques.length ? [{ prosa: T.choque, color: null, filas: choques.slice(0, 3).map(({ x, trozos: [i, j] }): Fila => ({ tex: igualALatex("x", corteDe(x)), prosa: T.choqueDetalle(i + 1, j + 1) })) }] : []),
    { prosa: T.dominio, color: null, filas: [{ rotulo: "", valor: `x\\in ${conjuntoLatex(dominioDe(F))}`, apilada: true }] },
    ...(cortes.length ? [{ prosa: T.continuidad, color: null, filas: cortes }] : []),
    ...(puntos.length ? [{ prosa: T.puntos, color: null, filas: puntos }] : []),
  ];
}
