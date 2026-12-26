// El valor de una integral definida para el bloque _integral: ∫ₐᵇ f dx sobre la función
// compilada, su forma cerrada cuando la tiene y su escritura para el panel. Vive en el host y no
// en `solver/` porque necesita `engine/` (campos, cuadratura, formato), y el núcleo no puede
// importar la capa de dibujo.
//
// El panel no afirma más de lo que sabe: `=` solo cuando Barrow aplica y el valor tiene forma
// cerrada reconocible; `\approx` cuando el número viene de una cuadratura; y la etiqueta formal
// (divergente, fuera de dominio) va al plano, nunca al panel.

import { parse } from "mathjs";
import { barrowCerrado, cuadraturaExtremos, impropiaExacta, plegarUnoElevado, type Nodo } from "../../CAS/api-legado";
import { normalizarEntrada } from "../../CAS/api-legado";
import { insertarProductoImplicito } from "../../engine/parsing/productoImplicito";
import { tieneDobleSigno } from "../../engine/parsing/dobleSigno";
import { exprALatex } from "../../CAS/api-legado";
import { clasificarDegenerada, type FuncionDegenerada } from "../../CAS/api-legado";
import { crearFuncionReal } from "../../engine/fields/funcionRealMathjs";
import { areaDefinida, type ResultadoArea, type OpcionesCuadratura } from "../../engine/analysis/areaBajoRama";
import { numeroALatex } from "../../engine/analysis/formatoNumero";
import { integrarExpr } from "../../CAS/api-legado";
import { evaluarLimite } from "../../CAS/api-legado";
import { diagnosticarConstantes, areaPotencia } from "../../CAS/api-legado";
import { ETIQUETA_DIVERGENTE, ETIQUETA_FUERA_DOMINIO, MOTIVOS_DIVERGENCIA } from "../../engine/analysis/areaBajoRama";
import { extraerIntegral, convergenciaRacionalTexto, integralDefinidaExactaTexto, integralColaElementalTexto, verificarValorBarrowTexto, signoInfinitoTexto, racionales, type ConvergenciaRacional, type OpcionesExactas } from "../../CAS/api";
import { obtenerIntegralRemota } from "./integralRemota";
import { poloElementalEnExtremo, diagnosticarPoloTrigonometricoEnIntervalo, diagnosticarPoloAbsolutoEnIntervalo } from "./polosElementales";
const aNumero = racionales.aNumero;

export type { ResultadoArea };

const cacheAreas = new Map<string, ResultadoArea | null>();
const exactas = new Map<string, { texto: string | null; latex: string; impropia: boolean; convergencia: ConvergenciaRacional }>();
const latexExacto = new WeakMap<ResultadoArea, string>();
const colasExactas = new Map<string, string>();
/** Own checked tail provider. Store only locally verified presentation, never
 * adopt transported data as a kernel certificate or retry failed projection. */
export function prepararColaElemental(source: string, opciones: OpcionesExactas = {}) {
  const it = extraerIntegral(source);
  if (!it || signoInfinitoTexto(it.a) === null && signoInfinitoTexto(it.b) === null)
    return { estado: "no-soportado" as const, motivo: "sin cola infinita escrita" };
  colasExactas.delete(source);
  const r = integralColaElementalTexto(it.integrando, it.a, it.b, opciones);
  if (r.estado !== "calculado") return r;
  const v = r.valor;
  const area: ResultadoArea | null = v.certificado.tipo === "divergente" ? {
    ...ETIQUETA_DIVERGENTE, detalle: v.certificado.regla === "oscilacion-periodica"
      ? MOTIVOS_DIVERGENCIA.primitivaPeriodica : MOTIVOS_DIVERGENCIA.primitivaSinLimite,
  } : v.numero === null ? null : { tipo: "valor", valor: v.numero, impropia: true, aproximada: true };
  if (v.latex !== null) {
    if (colasExactas.size >= 32) colasExactas.delete(colasExactas.keys().next().value!);
    colasExactas.set(source, v.latex);
    if (area) latexExacto.set(area, v.latex);
  }
  return { ...r, valor: { ...v, area } };
}
/** Prepare a checked rational value inside this consumer. Only the producer's
 * verified result can populate the cache; raw transported data cannot seed it. */
export function prepararAreaExacta(source: string, opciones: OpcionesExactas = {}) {
  const it = extraerIntegral(source);
  if (!it) return { estado: "entrada-incompleta" as const };
  const r = integralDefinidaExactaTexto(it.integrando, it.a, it.b, opciones);
  if (r.estado !== "calculado") return r;
  if (r.valor.tipo === "divergente") {
    if (cacheAreas.size >= 32) cacheAreas.delete(cacheAreas.keys().next().value!);
    cacheAreas.set(source, ETIQUETA_DIVERGENTE);
  } else {
    if (exactas.size >= 32) exactas.delete(exactas.keys().next().value!);
    exactas.set(source, { texto: r.valor.texto, latex: r.valor.latex,
      impropia: r.valor.integral.convergencia.tipo === "impropia-convergente", convergencia: r.valor.integral.convergencia });
  }
  return r;
}
function valorExactoRacional(source: string, integrando: string, inferior: string, superior: string) {
  const anterior = exactas.get(source); if (anterior) return { estado: "calculado" as const, valor: anterior };
  const r = integralDefinidaExactaTexto(integrando, inferior, superior);
  if (r.estado !== "calculado") return r;
  if (r.valor.tipo === "divergente") return { estado: "divergente" as const };
  const valor = { texto: r.valor.texto, latex: r.valor.latex, impropia: r.valor.integral.convergencia.tipo === "impropia-convergente",
    convergencia: r.valor.integral.convergencia };
  if (exactas.size >= 32) exactas.delete(exactas.keys().next().value!);
  exactas.set(source, valor); return { estado: "calculado" as const, valor };
}

/**
 * Evalúa el área del bloque _integral: parsea, evalúa los límites y calcula ∫ₐᵇ f dx sobre la
 * `FuncionReal` compilada (`areaDefinida`). Devuelve el valor o el diagnóstico, o null si no hay
 * integral. Los monomios se integran analíticamente y el resto por cuadratura; `soloAnalitica`
 * omite esta última al arrastrar controles. La caché comparte el resultado entre el velo, la
 * fórmula y el cuadro de información.
 */
export function evaluarArea(source: string, soloAnalitica = false, opciones?: OpcionesCuadratura): ResultadoArea | null {
  const remota = obtenerIntegralRemota(source);
  if (remota) {
    const r = remota.resultado;
    const area = r?.estado === "terminado" && r.tipo==="integral-panel" ? r.vista.area
      : r?.estado === "entrada-invalida" ? r.etiquetaEntrada ?? null : null;
    if (area?.tipo === "valor" && r?.estado === "terminado" && r.tipo==="integral-panel" && r.vista.cuerpo !== null && r.vista.conector === "=")
      latexExacto.set(area, r.vista.cuerpo);
    return area;
  }
  if (opciones === undefined && cacheAreas.has(source)) return cacheAreas.get(source)!;
  const resultado = conLimitesExactos(source, calcularArea(source,soloAnalitica,opciones), soloAnalitica);
  // Capacity failures and unavailable numerical values must remain retryable.
  if (resultado === null || resultado.tipo === "fallo") return resultado;
  const exacto = exactas.get(source);
  if (resultado.tipo === "valor" && exacto) latexExacto.set(resultado, exacto.latex);
  if (opciones === undefined) {
    if (cacheAreas.size >= 32) cacheAreas.delete(cacheAreas.keys().next().value!);
    cacheAreas.set(source,resultado);
  }
  return resultado;
}

/** Una impropia con primitiva no necesita cuadratura: sus extremos se toman como límites exactos. */
function conLimitesExactos(source: string, r: ResultadoArea | null, soloAnalitica: boolean): ResultadoArea | null {
  const sinNumero = r?.tipo === "fallo" && r.motivo === "intervalo-infinito";
  if (soloAnalitica || !(sinNumero || r?.tipo === "valor" && r.impropia && !latexExacto.has(r))) return r;
  const it = extraerIntegral(source), i = it && !tieneDobleSigno(insertarProductoImplicito(normalizarEntrada(it.integrando))) ? impropiaExacta(it) : null;
  if (i?.tipo === "diverge") return sinNumero ? ETIQUETA_DIVERGENTE : r;
  if (!i) return r?.tipo === "valor" && it ? afinarImpropia(it, r) : r;
  if (r?.tipo === "valor" && Math.abs(r.valor - i.valor) > 1e-3 * (1 + Math.abs(i.valor))) return r;
  const area: ResultadoArea = { tipo: "valor", valor: i.valor, impropia: true };
  latexExacto.set(area, i.cuerpo);
  return area;
}

/** La cuadratura general se detiene cerca de la cuarta cifra en un extremo singular: una propia de extremos la completa. */
function afinarImpropia(it: { readonly integrando: string; readonly a: string; readonly b: string }, r: Extract<ResultadoArea, { tipo: "valor" }>): ResultadoArea {
  const a = evaluarLimite(it.a), b = evaluarLimite(it.b);
  if (a === null || b === null) return r;
  const f = crearFuncionReal(insertarProductoImplicito(normalizarEntrada(it.integrando))), v = cuadraturaExtremos((x) => f.eval(x), a, b);
  return v !== null && Math.abs(v - r.valor) <= 1e-3 * (1 + Math.abs(v)) ? { ...r, valor: v } : r;
}

function calcularArea(source: string, soloAnalitica: boolean, opciones?: OpcionesCuadratura): ResultadoArea | null {
  const it = extraerIntegral(source);
  if (!it) return null;
  const exacto = valorExactoRacional(source, it.integrando, it.a, it.b);
  if (exacto.estado === "calculado" && exacto.valor.texto !== null) {
    const valor = crearFuncionReal(exacto.valor.texto).eval(0);
    if (!Number.isFinite(valor)) return null;
    const r: ResultadoArea = { tipo: "valor", valor, impropia: exacto.valor.impropia };
    latexExacto.set(r, exacto.valor.latex); return r;
  }
  if (exacto.estado === "divergente") return ETIQUETA_DIVERGENTE;
  if (exacto.estado !== "calculado" && exacto.estado !== "no-soportado") {
    if (exacto.estado === "entrada-invalida") {
      const degenerada = diagnosticarConstantes(insertarProductoImplicito(normalizarEntrada(it.integrando)));
      if (degenerada) return { tipo: "etiqueta", ...degenerada };
    }
    return null;
  }
  if (exacto.estado === "no-soportado") {
    const cola = prepararColaElemental(source, { reloj: opciones?.reloj, cancelado: opciones?.cancelado });
    if (cola.estado === "calculado") return cola.valor.area;
    if (cola.estado !== "no-soportado") return { tipo: "fallo", estado: cola.estado, motivo: `cola-elemental:${cola.motivo}`,
      estadisticas: { evaluaciones: 0, nodos: 0, profundidad: 0 } };
  }
  // Root sums are exact constants for display, not scalar strings for a real
  // curve oracle. A numerical projection remains separate and may be absent,
  // e.g. at infinite endpoints; the checked symbolic value is still available.
  const convergencia = exacto.estado === "calculado" ? { estado: "calculado" as const, valor: exacto.valor.convergencia }
    : convergenciaRacionalTexto(it.integrando, it.a, it.b);
  if (convergencia.estado === "calculado" && convergencia.valor.tipo === "divergente") return {
    ...ETIQUETA_DIVERGENTE, detalle: convergencia.valor.polosEnIntervalo.length
      ? MOTIVOS_DIVERGENCIA.poloInterior : MOTIVOS_DIVERGENCIA.racionalLenta,
  };
  const limite = (texto: string) => {
    const finito = evaluarLimite(texto), signo = finito === null ? signoInfinitoTexto(texto) : null;
    return finito ?? (signo === null ? null : signo * Infinity);
  };
  const a = limite(it.a), b = limite(it.b);
  const norm = insertarProductoImplicito(normalizarEntrada(it.integrando));
  const degenerada = diagnosticarConstantes(norm);
  if (degenerada) return { tipo: "etiqueta", ...degenerada };
  if (convergencia.estado !== "calculado" && convergencia.estado !== "no-soportado") return null;
  if (convergencia.estado === "calculado") {
    const c = convergencia.valor;
    if (!c.fraccion.numerador.length) return { tipo: "valor", valor: 0, impropia: c.tipo === "impropia-convergente" };
    // Convergence is proved even when this numerical consumer cannot yet
    // evaluate infinite tails. Do not report divergence or invalid limits.
    if (c.inferior.tipo === "infinito" || c.superior.tipo === "infinito") return null;
    if (a === null || b === null || a === b && c.orientacion !== 0) return null;
    if (c.removiblesEnIntervalo.length) {
      if (soloAnalitica) return null;
      const A = aNumero(c.inferior.valor), B = aNumero(c.superior.valor);
      const n = c.fraccion.numerador.map(aNumero), d = c.fraccion.denominador.map(aNumero);
      if (![A, B, ...n, ...d].every(Number.isFinite) || A === B && c.orientacion !== 0 ||
        c.fraccion.numerador.some((q, i) => q.n !== 0n && n[i] === 0) || c.fraccion.denominador.some((q, i) => q.n !== 0n && d[i] === 0)) return null;
      const horner = (p: readonly number[], x: number) => p.reduceRight((a, b) => a * x + b, 0);
      const extension = crearFuncionReal("0");
      const r = areaDefinida({ ...extension, eval: x => horner(n, x) / horner(d, x) }, A, B, opciones);
      return r.tipo === "valor" ? { ...r, impropia: true, aproximada: true } : r.tipo === "fallo" ? r : null;
    }
  }
  // Distinct exact bounds may collapse to the same binary64 number. Numerical
  // quadrature cannot turn that loss of interval resolution into a zero area.
  // Identically written finite bounds really are equal, including pi/2; the
  // rational Barrow verifier below deliberately does not admit that constant.
  if (a !== null && b !== null && Number.isFinite(a) && a === b && it.a.trim() === it.b.trim())
    return { tipo: "valor", valor: 0, impropia: false };
  if (convergencia.estado === "no-soportado" && a !== null && b !== null && Number.isFinite(a) && Number.isFinite(b)) {
    const polo = diagnosticarPoloTrigonometricoEnIntervalo(it.integrando, it.a, it.b,
      { reloj: opciones?.reloj, cancelado: opciones?.cancelado });
    if (polo.estado === "calculado" && polo.valor) return polo.valor;
    if (polo.estado !== "calculado" && polo.estado !== "no-soportado") return {
      tipo: "fallo", estado: polo.estado, motivo: `diagnostico-de-polo:${polo.motivo}`,
      estadisticas: { evaluaciones: 0, nodos: 0, profundidad: 0 },
    };
    const absoluto = diagnosticarPoloAbsolutoEnIntervalo(it.integrando, it.a, it.b,
      { reloj: opciones?.reloj, cancelado: opciones?.cancelado });
    if (absoluto.estado === "calculado" && absoluto.valor) return absoluto.valor;
    if (absoluto.estado !== "calculado" && absoluto.estado !== "no-soportado") return {
      tipo: "fallo", estado: absoluto.estado, motivo: `diagnostico-de-polo:${absoluto.motivo}`,
      estadisticas: { evaluaciones: 0, nodos: 0, profundidad: 0 },
    };
  }
  if (a !== null && b !== null && Number.isFinite(a) && a === b && verificarValorBarrowTexto({
    primitiva: "x", inferior: it.a, superior: it.b, propuesta: "0",
  }).estado !== "verificada") return { tipo: "fallo", estado: "precision", motivo: "resolucion-de-limites-exactos",
    estadisticas: { evaluaciones: 0, nodos: 0, profundidad: 0 } };
  const potencia = areaPotencia(norm,a ?? NaN,b ?? NaN,[
    insertarProductoImplicito(normalizarEntrada(it.a)), insertarProductoImplicito(normalizarEntrada(it.b)),
  ]);
  if (potencia) return "fallo" in potencia
    ? convergencia.estado === "calculado" ? null : potencia.fallo === "dominio" ? ETIQUETA_FUERA_DOMINIO : ETIQUETA_DIVERGENTE
    : { tipo: "valor", ...potencia };
  if (convergencia.estado === "no-soportado" && a !== null && b !== null && a !== b) {
    const polo = poloElementalEnExtremo(it.integrando, [it.a, it.b]);
    if (polo) return polo;
  }
  const f = crearFuncionReal(norm);
  const muestreada = clasificarDegenerada(x => f.eval(x), norm);
  if (muestreada) return convergencia.estado === "calculado" ? null : { tipo: "etiqueta", ...muestreada };
  if (soloAnalitica) return null;
  // Invalid bounds keep their label; valid infinite bounds can be unsupported.
  // Only this consumer opts into independently stabilized interior tails.
  const r = areaDefinida(f, a ?? NaN, b ?? NaN, { partirSingularidades: true, ...opciones });
  // A numerical failure cannot contradict a completed exact convergence proof.
  return convergencia.estado === "calculado" ? r.tipo === "etiqueta" ? null : r.tipo === "fallo" ? r : { ...r, aproximada: true } : r;
}

/** Formatea un área en LaTeX: entero si lo es, si no decimales sin ceros sobrantes. No intenta
 *  recuperar la fracción exacta. */
function formatearArea(v: number): string {
  if (v !== 0 && (Math.abs(v) < 1e-3 || Math.abs(v) >= 1e21)) return formatearAprox(v);
  const r = Math.round(v);
  if (Math.abs(v - r) < 1e-9) return String(r);
  return parseFloat(v.toFixed(4)).toString();
}

/**
 * Cuerpo LaTeX del valor y su conector (`\approx` si la integral es impropia convergente, `=` si
 * es exacta), o la etiqueta del caso límite (`\text{Integral divergente}`).
 */
export function cuerpoAreaLatex(r: ResultadoArea): { cuerpo: string; conector: string } {
  if (r.tipo === "fallo") return { cuerpo: "\\text{[...]}", conector: "\\approx" };
  if (r.tipo === "etiqueta") return { cuerpo: `\\text{${r.etiqueta}}`, conector: "=" };
  const exacto = latexExacto.get(r); if (exacto !== undefined) return { cuerpo: exacto, conector: "=" };
  return { cuerpo: formatearArea(r.valor), conector: r.impropia || r.aproximada || r.numerica ? "\\approx" : "=" };
}

// Valor exacto del área (Barrow). La proximidad numérica solo propone una forma cerrada: antes de
// publicar la igualdad, el CAS comprueba la derivada del integrando original y la identidad
// exacta de los extremos escritos. Convergencia y dominio son obligaciones aparte.

/** Continued-fraction proposal with bounded denominator and numerical error.
 * This heuristic supplies no proof that the original value is rational. */
function racionalDe(v: number, tol = 1e-9, qmax = 1000): { p: number; q: number } | null {
  if (!Number.isFinite(v)) return null;
  const signo = v < 0 ? -1 : 1;
  let x = Math.abs(v);
  let hm1 = 1, hm2 = 0, km1 = 0, km2 = 1; // convergentes h/k (numerador/denominador)
  for (let i = 0; i < 40; i++) {
    const a = Math.floor(x);
    const h = a * hm1 + hm2, k = a * km1 + km2;
    if (k > qmax) break;
    if (Math.abs((signo * h) / k - v) <= tol * (1 + Math.abs(v))) return { p: signo * h, q: k };
    hm2 = hm1; hm1 = h; km2 = km1; km1 = k;
    const frac = x - a;
    if (frac < 1e-15) break;
    x = 1 / frac;
  }
  return null;
}

const racionalStr = (r: { p: number; q: number }): string => (r.q === 1 ? String(r.p) : `${r.p}/${r.q}`);

/** `(p/q)·símbolo` con paréntesis y signo mínimos (`pi/2` → `(pi)/2`). */
function multSimbolo(r: { p: number; q: number }, sym: string): string {
  const signo = r.p < 0 ? "-" : "";
  const ap = Math.abs(r.p);
  const num = ap === 1 ? sym : `${ap}*${sym}`;
  return r.q === 1 ? `${signo}${num}` : `${signo}(${num})/${r.q}`;
}

/** Forma cerrada (mathjs) de un valor: racional, o racional × {π, e, √k, ln k}, o null. */
function valorExactoExpr(v: number): string | null {
  if (!Number.isFinite(v)) return null;
  const r = racionalDe(v);
  if (r) return racionalStr(r);
  const consts: [number, string][] = [[Math.PI, "pi"], [Math.E, "e"]];
  for (let k = 2; k <= 50; k++) { const s = Math.sqrt(k); if (!Number.isInteger(s)) consts.push([s, `sqrt(${k})`]); }
  // Base explícita: la cadena vuelve a pasar por `normalizarEntrada`, donde un `log` sin base es
  // decimal, y `∫₁³dx/x` se anunciaba como `\log_{10} 3`. El panel lo pinta `\ln 3`.
  for (let k = 2; k <= 50; k++) consts.push([Math.log(k), `log(${k}, e)`]);
  for (const [c, sym] of consts) {
    const rr = racionalDe(v / c);
    if (rr) return multSimbolo(rr, sym);
  }
  return null;
}

/** LaTeX de la forma cerrada exacta de un valor, o null si no hay forma reconocible (→ `\approx`). */
function valorExactoLatex(v: number, primitiva: string, inferior: string, superior: string, integrando: string): string | null {
  const e = valorExactoExpr(v);
  if (!e) return null;
  if (verificarValorBarrowTexto({ primitiva, inferior, superior, propuesta: e, integrando }).estado !== "verificada") return null;
  try { return exprALatex(e); } catch { return null; }
}

/** Decimal legible para el conector `\approx`. */
const formatearAprox = (v: number): string => {
  const texto = (v !== 0 && Math.abs(v) < 1e-3 ? parseFloat(v.toPrecision(5)) : parseFloat(v.toFixed(4))).toString();
  const cientifica = texto.match(/^(.+)e([+-]?\d+)$/);
  return cientifica ? `${cientifica[1]}\\times 10^{${Number(cientifica[2])}}` : texto;
};

/**
 * Cuerpo LaTeX del valor, prefiriendo la forma exacta vía Barrow: si F(b)−F(a) es consistente con
 * el área numérica (no hay polo interior que haga divergente la integral aunque F sea finita), se
 * reconoce el valor exacto (`\frac{8}{3}`, `\frac{\pi}{2}`, `\ln 3`) o, sin forma cerrada,
 * `\approx <decimal>`. Sin primitiva o en un caso límite, cae a `cuerpoAreaLatex`.
 */
export function cuerpoAreaLatexExacto(source: string, preparada?: ResultadoArea | null): { cuerpo: string | null; conector: string } {
  const remota = obtenerIntegralRemota(source);
  if (remota) return remota.resultado?.estado === "terminado" && remota.resultado.tipo==="integral-panel"
    ? { cuerpo: remota.resultado.vista.cuerpo, conector: remota.resultado.vista.conector } : { cuerpo: null, conector: "=" };
  // Sin valor (integrando degenerado o número inexistente) el panel no lleva etiqueta y se queda
  // con la fórmula: los diagnósticos van al plano (`etiquetaIntegral`, `clasificarBloque`).
  const area = preparada === undefined ? evaluarArea(source) : preparada;
  if (area?.tipo === "etiqueta" || area?.tipo === "fallo" && !exactas.has(source)) return { cuerpo: null, conector: "=" };

  const r = cuerpoAreaExactoBase(source, area);
  // Con doble signo (`\int_0^2 \pm x\,dx`) el área también lo tiene: ∫(±f) = ±∫f. Se calcula sobre
  // la rama principal y se le devuelve su ± en magnitud.
  const it = extraerIntegral(source);
  const doble = it && tieneDobleSigno(insertarProductoImplicito(normalizarEntrada(it.integrando)));
  if (!doble || r.cuerpo.startsWith("\\text{")) return r;
  return { cuerpo: `\\pm ${r.cuerpo.replace(/^-/, "")}`, conector: r.conector };
}

/**
 * La etiqueta formal del bloque _integral, o null si hay valor que mostrar. Es el punto único del
 * diagnóstico, que se pinta sobre el plano:
 *   • el integrando no toma ningún valor real (0/0, √−1): `algebra/degeneradas.ts`;
 *   • la curva existe pero el número no: divergente, límites no numéricos, hueco del dominio
 *     dentro de [a,b]: las etiquetas de `areaBajoRama`.
 */
export function etiquetaIntegral(source: string, soloAnalitica = false): FuncionDegenerada | null {
  const area = evaluarArea(source,soloAnalitica);
  return area && area.tipo === "etiqueta"
    ? { etiqueta: area.etiqueta, detalle: area.detalle }
    : null;
}

const leerNodo = (texto: string): Nodo => parse(insertarProductoImplicito(normalizarEntrada(texto))) as unknown as Nodo;
function cuerpoAreaExactoBase(source: string, area: ResultadoArea | null): { cuerpo: string; conector: string } {
  const exacto = exactas.get(source); if (exacto) return { cuerpo: exacto.latex, conector: "=" };
  const cola = colasExactas.get(source); if (cola !== undefined) return { cuerpo: cola, conector: "=" };
  if (!area || area.tipo === "fallo") return { cuerpo: "\\text{[...]}", conector: "=" };
  if (area.tipo === "etiqueta") return cuerpoAreaLatex(area); // divergente / fuera de dominio / límites
  const propia = latexExacto.get(area); if (propia !== undefined) return { cuerpo: propia, conector: "=" };
  if (area.aproximada) return { cuerpo: formatearAprox(area.valor), conector: "\\approx" };

  const itEscrita = extraerIntegral(source);
  // Se intenta primero el integrando tal como está escrito. Si no da un valor exacto se reintenta
  // con `1^e` plegado a 1: el verificador de Barrow no demuestra esa identidad, y con un límite
  // inferior 1 el integrando trae `1^{1-d}`, así que un valor exacto salía como `\approx`. Solo
  // se reintenta, no se pliega siempre: sobre otras escrituras la primitiva simplificada tampoco
  // se demuestra.
  const candidatos = itEscrita ? [itEscrita] : [];
  if (itEscrita) {
    const plegado = plegarUnoElevado(itEscrita.integrando);
    if (plegado !== itEscrita.integrando) candidatos.push({ ...itEscrita, integrando: plegado });
  }
  let barrowAplica = false;
  for (const it of candidatos) {
    const primitiva = integrarExpr(it.integrando);
    const a = evaluarLimite(it.a), b = evaluarLimite(it.b);
    if (!primitiva || a === null || b === null) continue;
    try {
      const F = crearFuncionReal(primitiva);
      const v = F.eval(b) - F.eval(a);
      // Si no coincide con el área numérica, Barrow no aplica (∫₋₁¹1/x tiene F=ln|x| finita en
      // los extremos pero diverge). En las impropias la tolerancia es más laxa porque su valor
      // numérico se aproxima con el criterio de parada de `areaBajoRama`; un polo interior desvía
      // el valor en órdenes de magnitud, no en la cuarta cifra.
      const tol = area.impropia ? 1e-3 : 1e-5;
      if (Number.isFinite(v) && Math.abs(v - area.valor) <= tol * (1 + Math.abs(area.valor))) {
        barrowAplica = true;
        const exacto = valorExactoLatex(v, primitiva, it.a, it.b, it.integrando);
        if (exacto) return { cuerpo: exacto, conector: "=" };
        const cerrado = barrowCerrado(leerNodo(primitiva), leerNodo(it.a), leerNodo(it.b), area.valor, tol);
        if (cerrado) return { cuerpo: cerrado, conector: "=" };
      }
    } catch { /* cae al numérico */ }
  }
  // Endpoint subtraction may lose all digits. Retain the independently
  // computed quadrature estimate when no exact endpoint identity passed.
  if (barrowAplica) return { cuerpo: formatearAprox(area.valor), conector: "\\approx" };

  // Sin primitiva el valor es solo numérico → `\approx`, salvo un entero limpio. Una impropia se
  // redondea a la forma cerrada más simple que lo explique dentro de su precisión (`∫₀⁴dx/√x` se
  // leía «≈ 3.9996»); la cuadratura ordinaria no, porque ahí redondear a π sería inventar.
  if (area.impropia) return { cuerpo: numeroALatex(area.valor), conector: "\\approx" };
  return { cuerpo: formatearAprox(area.valor), conector: "\\approx" };
}
