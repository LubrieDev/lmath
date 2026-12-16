import { leerEntradaSimbolica, leerRacionalConstante, serieElemental, verificarSerieElemental,
  normalizar, iguales, siempreDefinida, derivarGeneral, verificarDerivadaGeneral, aplicacion,
  encerrarExpresionReal, verificarEvaluacionReal, ejecutarConRecursos,
  resolverRaicesReales, verificarRaicesReales, type Expresion, type OpcionesExactas,
  convergenciaRacionalTexto, expresionExactaTexto, potencia,
  type IntervaloReal, type ResultadoOperacionExacta } from "../../CAS/api";
import { normalizarEntrada } from "../../CAS/api-legado";
import { insertarProductoImplicito } from "../../engine/parsing/productoImplicito";
import { ETIQUETA_DIVERGENTE, MOTIVOS_DIVERGENCIA, type EtiquetaArea } from "../../engine/analysis/areaBajoRama";
import { plazoSeguridad } from "../../CAS/api";

/** A simple trig pole can sit at an irrational endpoint. Reuse the checked
 * derivative and real evaluator instead of moving pi to a nearby rational or
 * treating an interval containing zero as equality. If h(c)=0 and h'(c)!=0,
 * the reciprocal has a nonzero (x-c)^-1 term. For tan/cot, the numerator is
 * also nonzero at that zero of cos/sin. Only a whole admitted expression is
 * recognized, including a nonzero rational multiple or positive integer power.
 * General products/cancellations and restricted arguments stay outside. */
function cocienteTrigonometrico(expresion: Expresion): { argumento: Expresion; denominador: "sin" | "cos" } | null {
  let e = normalizar(expresion);
  if (e.clase === "producto") {
    const fs: Expresion[] = [];
    for (const factor of e.factores) {
      if (factor.clase === "literal" && factor.numero.clase === "racional") {
        if (factor.numero.valor.n === 0n) return null;
      } else fs.push(factor);
    }
    if (fs.length === 2) {
      // At cos(u)=0, sin(u) is ±1; at sin(u)=0, cos(u) is ±1.
      // These particular multipliers cannot cancel the simple trig pole.
      // This recognizes a pole germ only; it does not rewrite the integrand.
      const f = fs.find(f => f.clase === "aplicacion" && ["tan", "sec", "cot", "csc"].includes(f.funcion));
      const g = fs.find(g => g !== f);
      if (!f || f.clase !== "aplicacion" || !g || g.clase !== "aplicacion" ||
          g.funcion !== (["tan", "sec"].includes(f.funcion) ? "sin" : "cos") ||
          f.args.length !== 1 || g.args.length !== 1 || !iguales(f.args[0], g.args[0])) return null;
      e = f;
    } else {
      if (fs.length !== 1) return null;
      e = fs[0];
    }
  }
  // Raising a nonzero simple-pole germ to a positive integer gives a
  // nonintegrable integer-order pole. Negative/fractional/zero powers do not
  // inherit this theorem. Reciprocal sin/cos powers have the same admission.
  let signoPotencia = 1;
  while (e.clase === "potencia") {
    if (e.exponente.clase !== "literal" || e.exponente.numero.clase !== "racional") return null;
    const k = e.exponente.numero.valor;
    if (k.d !== 1n || k.n === 0n) return null;
    signoPotencia *= k.n < 0n ? -1 : 1;
    e = e.base;
  }
  const f = e.clase === "aplicacion" && (signoPotencia > 0
    ? ["sec", "tan", "csc", "cot"].includes(e.funcion) : ["sin", "cos"].includes(e.funcion)) ? e : null;
  if (!f || f.args.length !== 1 || !siempreDefinida(f.args[0])) return null;
  return { argumento: f.args[0], denominador: ["sec", "tan", "cos"].includes(f.funcion) ? "cos" : "sin" };
}

/** For real rational u, |u|^(-n) and u^(-n) have the same nonintegrable
 * pole orders (integer n>0). sqrt(u^2)=|u| on that same domain. Reuse the
 * existing rational convergence certificate; never infer from numeric growth.
 * Products with a nonconstant factor, sums and fractional orders stay outside. */
export function diagnosticarPoloAbsolutoEnIntervalo(integrando: string, inferior: string, superior: string,
  opciones: OpcionesExactas = {}): ResultadoOperacionExacta<EtiquetaArea | null> {
  const exterior = ejecutarConRecursos(opciones, padre =>
    ejecutarConRecursos({ recursos: padre, presupuesto: { milisegundos: plazoSeguridad(24) } }, r => {
      const lectura = leerEntradaSimbolica(integrando, "matematico");
      if (!lectura) return null;
      let e = normalizar(lectura.expresion);
      if (e.clase === "producto") {
        const fs: Expresion[] = [];
        for (const f of e.factores) {
          if (f.clase === "literal" && f.numero.clase === "racional") {
            if (f.numero.valor.n === 0n) return null;
          } else fs.push(f);
        }
        if (fs.length !== 1) return null;
        e = fs[0];
      }
      if (e.clase !== "potencia" || e.exponente.clase !== "literal" || e.exponente.numero.clase !== "racional" ||
          e.exponente.numero.valor.d !== 1n || e.exponente.numero.valor.n >= 0n) return null;
      const b = e.base;
      let u: Expresion;
      if (b.clase === "aplicacion" && b.funcion === "abs" && b.args.length === 1) u = b.args[0];
      else if (b.clase === "aplicacion" && b.funcion === "sqrt" && b.args.length === 1 &&
          b.args[0].clase === "potencia" && b.args[0].exponente.clase === "literal" &&
          b.args[0].exponente.numero.clase === "racional" &&
          b.args[0].exponente.numero.valor.n === 2n && b.args[0].exponente.numero.valor.d === 1n) u = b.args[0].base;
      else return null;
      const c = convergenciaRacionalTexto(expresionExactaTexto(potencia(u, e.exponente)), inferior, superior, { recursos: r });
      if (c.estado !== "calculado") {
        // Resource failures are sticky: propagate them through the enclosing
        // exact session. An unadmitted rational/domain proposal proves nothing.
        r.paso(0);
        return null;
      }
      return c.valor.tipo === "divergente" ? { ...ETIQUETA_DIVERGENTE,
        detalle: MOTIVOS_DIVERGENCIA.poloValorAbsoluto } : null;
    }));
  return exterior.estado === "calculado" ? exterior.valor : exterior;
}

function comprobarPoloEnCentros(c: NonNullable<ReturnType<typeof cocienteTrigonometrico>>,
  centros: readonly Expresion[], opciones: OpcionesExactas): boolean {
  const { argumento, denominador } = c;
  const derivada = derivarGeneral(argumento, "x", 1, opciones);
  if (derivada.estado !== "calculado" || derivada.valor.condiciones.length ||
      !verificarDerivadaGeneral(argumento, "x", 1, derivada.valor, opciones)) return false;
  for (const centro of centros) {
    const peticion = { dominio: "real" as const, bitsAbsolutos: 16,
      expresion: aplicacion(denominador, [argumento]),
      sustituciones: [{ simbolo: "x", valor: centro }] };
    const cero = encerrarExpresionReal(peticion, opciones);
    if (cero.estado !== "calculado" || cero.valor.inferior.n !== 0n || cero.valor.superior.n !== 0n ||
        !verificarEvaluacionReal(peticion, cero.valor, opciones)) continue;
    const pendiente = { ...peticion, expresion: derivada.valor.derivada };
    const d = encerrarExpresionReal(pendiente, opciones);
    if (d.estado === "calculado" && (d.valor.inferior.n > 0n || d.valor.superior.n < 0n) &&
        verificarEvaluacionReal(pendiente, d.valor, opciones)) return true;
  }
  return false;
}

function poloTrigonometricoSimple(expresion: Expresion, extremos: readonly string[]): boolean {
  const resultado = ejecutarConRecursos({ presupuesto: { milisegundos: plazoSeguridad(24) } }, r => {
    const c = cocienteTrigonometrico(expresion);
    if (!c) return false;
    const centros = extremos.flatMap(t => {
      const lectura = leerEntradaSimbolica(t, "matematico");
      return lectura ? [lectura.expresion] : [];
    });
    return comprobarPoloEnCentros(c, centros, { recursos: r });
  });
  return resultado.estado === "calculado" && resultado.valor;
}

/** Existence of one independently checked simple denominator zero suffices;
 * a partial root search is never presented as a complete list. The rational
 * search interval is INSIDE the exact written bounds, not their float image.
 * All preparation/proofs share one budget; exhaustion is not retried as quadrature. */
export function diagnosticarPoloTrigonometricoEnIntervalo(integrando: string, inferior: string, superior: string,
  opciones: OpcionesExactas = {}): ResultadoOperacionExacta<EtiquetaArea | null> {
  // Validate the original request first. A child cannot raise either the
  // parent's limits or the consumer's ceiling.
  const exterior = ejecutarConRecursos(opciones, padre =>
    ejecutarConRecursos({ recursos: padre, presupuesto: { milisegundos: plazoSeguridad(24) } }, r => {
      const lectura = leerEntradaSimbolica(integrando, "matematico");
      if (!lectura) return null;
      const c = cocienteTrigonometrico(lectura.expresion);
      if (!c) return null;
      const centros = [inferior, superior].map(t => leerEntradaSimbolica(t, "matematico")?.expresion);
      if (!centros[0] || !centros[1]) return null;
      const opciones = { recursos: r }, xs = centros as Expresion[];
      if (iguales(normalizar(xs[0]), normalizar(xs[1]))) return null;
      let intervalo: IntervaloReal | undefined;
      for (const bitsAbsolutos of [32, 64, 128, 256, 512]) {
        const cotas: IntervaloReal[] = [];
        for (const expresion of xs) {
          const p = { dominio: "real" as const, expresion, bitsAbsolutos };
          const v = encerrarExpresionReal(p, opciones);
          if (v.estado !== "calculado" || !verificarEvaluacionReal(p, v.valor, opciones)) return null;
          cotas.push(v.valor);
        }
        const [a, b] = cotas;
        if (r.comparar(a.superior, b.inferior) < 0) intervalo = { inferior: a.superior, superior: b.inferior };
        else if (r.comparar(b.superior, a.inferior) < 0) intervalo = { inferior: b.superior, superior: a.inferior };
        if (intervalo) break;
        // Exact equality of two singleton bounds proves zero width. Overlapping
        // non-singleton enclosures do not; refine or preserve uncertainty.
        if (r.comparar(a.inferior, a.superior) === 0 && r.comparar(b.inferior, b.superior) === 0 &&
            r.comparar(a.inferior, b.inferior) === 0) return null;
      }
      if (!intervalo) return null;
      const etiqueta: EtiquetaArea = { ...ETIQUETA_DIVERGENTE,
        detalle: MOTIVOS_DIVERGENCIA.poloTrigInterior };
      if (comprobarPoloEnCentros(c, xs, opciones)) return etiqueta;
      const p = { dominio: "real" as const, variable: "x", expresion: aplicacion(c.denominador, [c.argumento]),
        intervalo, bitsAbsolutos: 16 };
      const raices = resolverRaicesReales(p, opciones);
      if (raices.estado !== "calculado" || !verificarRaicesReales(p, raices.valor, opciones)) return null;
      const v = raices.valor;
      const simple = v.metodo === "periodica-elemental" ? v.multiplicidad === 1 && v.raices.length > 0
        : v.metodo === "intervalos-monotonia" && v.regiones.some(a => a.tipo === "raiz-unica" && a.multiplicidad === 1);
      return simple ? etiqueta : null;
    }));
  return exterior.estado === "calculado" ? exterior.valor : exterior;
}

/** Nullable projection for callers needing only a proved mathematical label. */
export function poloTrigonometricoEnIntervalo(integrando: string, inferior: string, superior: string): EtiquetaArea | null {
  const r = diagnosticarPoloTrigonometricoEnIntervalo(integrando, inferior, superior);
  return r.estado === "calculado" ? r.valor : null;
}

/** A nonzero negative integer Laurent order proves ordinary divergence at an
 * endpoint. Numerical growth, a failed series, and a removable singularity do
 * not. Keep the original expression, including csc/cot cancellation and domain. */
export function poloElementalEnExtremo(integrando: string, extremos: readonly string[]): EtiquetaArea | null {
  const lectura = leerEntradaSimbolica(integrando, "matematico");
  if (!lectura) return null;
  for (const extremo of extremos) {
    const centro = leerRacionalConstante(insertarProductoImplicito(normalizarEntrada(extremo)));
    if (!centro) continue;
    const peticion = { expresion: lectura.expresion, variable: "x", centro, orden: 1 };
    const r = serieElemental(peticion);
    if (r.estado === "calculado" && r.valor.inicio < 0 && r.valor.coeficientes.length && r.valor.coeficientes[0].n !== 0n &&
      verificarSerieElemental(peticion, r.valor)) return {
      ...ETIQUETA_DIVERGENTE,
      detalle: MOTIVOS_DIVERGENCIA.poloExtremo,
    };
  }
  if (poloTrigonometricoSimple(lectura.expresion, extremos)) return {
    ...ETIQUETA_DIVERGENTE,
    detalle: MOTIVOS_DIVERGENCIA.poloTrigExtremo,
  };
  return null;
}
