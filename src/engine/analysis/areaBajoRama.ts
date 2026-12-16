// Área de una integral definida (bloque _integral)
//
// Estima ∫ₐᵇ f dx (área CON SIGNO), con fallos de capacidad y precisión explícitos. La
// clasificación analítica de divergencia corresponde al consumidor simbólico. La
// integral definida es una propiedad de (f, a, b), no del encuadre, así que el VALOR se
// calcula sobre la `FuncionReal` compilada (cuadratura adaptativa), independiente del zoom.
// El recorte de la polilínea para el SOMBREADO (dependiente de la vista) va aparte.
//
// Ring 1: depende solo de contratos y cuadratura. El oráculo `FuncionReal` coacciona
// complejo/no-número a NaN pero conserva ±∞. Una muestra infinita no prueba por sí
// sola la divergencia de la integral.
//
// Dos niveles de fallo, alineados con el reparto que hace `clasificarBloque`:
//   • Nivel 1 (integrando degenerado, 0/0, √−1) → lo etiqueta el HOST sobre el integrando,
//     con velo sobre el plano. Aquí NO se toca.
//   • Nivel 2 (dominio parcial o límites no numéricos) → etiquetas sobre el plano.
// Un presupuesto agotado o una estimación sin precisión suficiente es un fallo,
// nunca una etiqueta matemática de divergencia.

import type { FuncionReal, Rama } from "../contracts";
import { cuadraturaAdaptativa, conCuadratura, type OpcionesCuadratura,
  type FalloCuadraturaResultado, type ValorCuadratura, type RecursosCuadratura } from "./cuadratura";
export type { OpcionesCuadratura } from "./cuadratura";

/** Área calculada. `impropia`: hubo una singularidad en un extremo pero la integral
 *  CONVERGE (el valor es aproximado — cuadratura sobre el intervalo encogido). */
export interface ValorArea {
  readonly tipo: "valor";
  readonly valor: number;
  readonly impropia: boolean;
  /** Provenance from a numerical extension: never promote it to exact by
   * recognizing a nearby integer, rational or elementary constant. */
  readonly aproximada?: true;
  /** A heuristic numerical error estimate, not a certified interval. Endpoint
   * shrinkage includes the observed tail change, not a rigorous tail bound. */
  readonly numerica?: {
    readonly errorEstimado: number;
    readonly alcance: "estimacion-adaptativa" | "extrapolacion-extremo";
    readonly toleranciaAbsoluta: number;
    readonly toleranciaRelativa: number;
    readonly evaluaciones: number;
    readonly nodos: number;
  };
}

/** Caso límite del Nivel 2, con la misma forma que `FuncionDegenerada`. */
export interface EtiquetaArea {
  readonly tipo: "etiqueta";
  readonly etiqueta: string;
  readonly detalle: string;
}

export type ResultadoArea = ValorArea | EtiquetaArea | FalloCuadraturaResultado;

// Etiquetas del Nivel 2 (estilo de `algebra/degeneradas.ts`). Exportadas para que el host las
// reutilice y para poder afirmarlas en los tests sin hardcodear el texto dos veces.
export const ETIQUETA_DIVERGENTE: EtiquetaArea = {
  tipo: "etiqueta",
  etiqueta: "Integral divergente",
  detalle: "La integral no converge.",
};
export const ETIQUETA_FUERA_DOMINIO: EtiquetaArea = {
  tipo: "etiqueta",
  etiqueta: "Fuera de dominio",
  detalle: "El intervalo de integración sale del dominio real de la función.",
};
export const ETIQUETA_LIMITES: EtiquetaArea = {
  tipo: "etiqueta",
  etiqueta: "Límites no numéricos",
  detalle: "Los límites de integración no evalúan a un número real.",
};

/**
 * Por qué diverge una integral, cuando el host lo ha demostrado. Sustituyen el detalle de
 * `ETIQUETA_DIVERGENTE`, y fuera del español `localizarVelo` los reconoce por este texto para
 * poner su traducción: sin ella el velo volvía al detalle genérico, que no siempre es cierto.
 */
export const MOTIVOS_DIVERGENCIA = {
  primitivaPeriodica: "La primitiva periódica no tiene límite en el extremo infinito de la integral ordinaria.",
  primitivaSinLimite: "La primitiva no tiene un límite finito en el extremo infinito de la integral ordinaria.",
  poloInterior: "Un polo real en el intervalo impide la convergencia de la integral ordinaria.",
  racionalLenta: "La función racional no decrece lo suficiente en un extremo infinito.",
  poloValorAbsoluto: "Un polo racional bajo valor absoluto impide la convergencia de la integral ordinaria.",
  poloTrigInterior: "Un polo trigonométrico exacto en el intervalo impide la convergencia de la integral ordinaria.",
  poloExtremo: "Un polo en un extremo impide la convergencia de la integral ordinaria.",
  poloTrigExtremo: "Un polo trigonométrico exacto en un extremo impide la convergencia de la integral ordinaria.",
} as const;
export type MotivoDivergencia = keyof typeof MOTIVOS_DIVERGENCIA;

/** Preserve numerical provenance separately from the exact rational path. */
function valorNumerico(r: ValorCuadratura, impropia: boolean, orientacion = 1, cambio = 0, toleranciaCola?: number): ValorArea {
  return { tipo: "valor", valor: orientacion * r.valor, impropia,
    numerica: { errorEstimado: r.errorEstimado + cambio,
      alcance: impropia ? "extrapolacion-extremo" : "estimacion-adaptativa",
      toleranciaAbsoluta: impropia ? toleranciaCola ?? 1e-4 : r.toleranciaAbsoluta,
      toleranciaRelativa: impropia ? toleranciaCola === undefined ? 1e-4 : 0 : r.toleranciaRelativa,
      evaluaciones: r.estadisticas.evaluaciones, nodos: r.estadisticas.nodos } };
}

/** Finite binary64 quadrature cannot prove divergence. All endpoint attempts,
 * scans and adaptive panels share one resource session. Unsupported interior
 * singularities and unattained precision are failures, not mathematical labels. */
export function areaDefinida(f: FuncionReal, a: number, b: number, opciones: OpcionesCuadratura = {}): ResultadoArea {
  return conCuadratura(opciones, recursos => {
    if (Number.isNaN(a) || Number.isNaN(b)) return ETIQUETA_LIMITES;
    if (!Number.isFinite(a) || !Number.isFinite(b)) recursos.fallar("no-soportado", "intervalo-infinito");
    if (a === b) return { tipo: "valor" as const, valor: 0, impropia: false };
    return integrarTramo(f, a, b, recursos, 0, opciones.partirSingularidades === true);
  });
}

/** Isolated nonfinite samples are partition hints, never domain/convergence
 * proofs. Each side must stabilize independently: summing truncated opposite
 * tails first would silently compute a principal value. Keep the original
 * oracle (and its holes), one session and bounded partition depth throughout. */
function integrarTramo(f: FuncionReal, a: number, b: number, recursos: RecursosCuadratura, profundidad: number, partir: boolean): ResultadoArea {
  recursos.nodo(profundidad);
  // A split assigns each descendant a disjoint absolute-error allowance.
  // Relative allowances on the separate legs would grow when their totals
  // cancel. The unsplit legacy endpoint estimate keeps its original contract.
  const toleranciaCola = profundidad > 0 ? 1e-4 / 2 ** profundidad : undefined;
  const orientacion = a < b ? 1 : -1, lo = Math.min(a, b), hi = Math.max(a, b);
  const span = recursos.finito(hi - lo), g = (x: number) => f.eval(x);
  for (let i = 1; i < 512; i++) {
    const x = lo + span * (i / 512), v = recursos.evaluar(g, x);
    if (partir && !Number.isFinite(v)) {
      const l = lo + span * ((i - 1) / 512), h = i === 511 ? hi : lo + span * ((i + 1) / 512);
      if (l < x && x < h && Number.isFinite(recursos.evaluar(g, l)) && Number.isFinite(recursos.evaluar(g, h))) {
        const izq = integrarTramo(f, lo, x, recursos, profundidad + 1, partir);
        if (izq.tipo !== "valor") return izq;
        const der = integrarTramo(f, x, hi, recursos, profundidad + 1, partir);
        if (der.tipo !== "valor") return der;
        const I = izq.numerica!, D = der.numerica!, estadisticas = recursos.estadisticas();
        return { tipo: "valor", valor: orientacion * recursos.finito(izq.valor + der.valor), impropia: true, aproximada: true,
          numerica: { errorEstimado: recursos.finito(I.errorEstimado + D.errorEstimado), alcance: "extrapolacion-extremo",
            toleranciaAbsoluta: I.toleranciaAbsoluta + D.toleranciaAbsoluta,
            toleranciaRelativa: Math.max(I.toleranciaRelativa, D.toleranciaRelativa),
            evaluaciones: estadisticas.evaluaciones, nodos: estadisticas.nodos } };
      }
    }
    if (Number.isNaN(v)) return ETIQUETA_FUERA_DOMINIO;
    if (!Number.isFinite(v)) recursos.fallar("no-soportado", "singularidad-interior");
  }
  const loSing = !Number.isFinite(recursos.evaluar(g, lo));
  const hiSing = !Number.isFinite(recursos.evaluar(g, hi));
  if (!loSing && !hiSing) {
    const r = cuadraturaAdaptativa(g, lo, hi, { recursos });
    return r.tipo === "fallo" ? r : valorNumerico(r, false, orientacion);
  }
  let epsL = loSing ? span * 1e-2 : 0, epsR = hiSing ? span * 1e-2 : 0;
  let previo: ValorCuadratura | undefined;
  for (let k = 0; k < 40; k++) {
    const l = lo + epsL, h = hi - epsR;
    if (!(lo <= l && l < h && h <= hi) || loSing && l === lo || hiSing && h === hi)
      recursos.fallar("precision", "resolucion-del-extremo");
    const r = cuadraturaAdaptativa(g, l, h, { recursos });
    if (r.tipo === "fallo") return r;
    if (previo) {
      const cambio = Math.abs(r.valor - previo.valor);
      // Observed stabilization is explicitly heuristic. It neither proves
      // convergence nor bounds the omitted singular tail for arbitrary f.
      if (cambio + r.errorEstimado + previo.errorEstimado <= (toleranciaCola ?? 1e-4 * (1 + Math.abs(r.valor))))
        return valorNumerico(r, true, orientacion, cambio, toleranciaCola);
    }
    previo = r;
    if (loSing && epsL <= span * 1e-13 || hiSing && epsR <= span * 1e-13) break;
    epsL /= 4; epsR /= 4;
  }
  return recursos.fallar("precision", "sin-estabilizacion-del-extremo");
}

/**
 * Recorta las ramas del integrando a la franja x∈[a,b] para el SOMBREADO (lo consume el
 * renderer en la fase siguiente). Devuelve una polilínea por tramo continuo dentro de la
 * franja (interpolando los puntos de corte en x=a y x=b), rompiendo en los huecos (NaN) y al
 * salir/entrar del intervalo. El coloreo por signo (arriba/abajo del eje) es cosa del render.
 */
export function recortarRegion(ramas: readonly Rama[], a: number, b: number): Float64Array[] {
  const lo = Math.min(a, b), hi = Math.max(a, b);
  const salida: Float64Array[] = [];

  for (const rama of ramas) {
    const p = rama.puntos;
    let buffer: number[] = [];
    const cerrar = () => {
      if (buffer.length >= 4) salida.push(Float64Array.from(buffer));
      buffer = [];
    };

    for (let i = 0; i + 3 < p.length; i += 2) {
      const x1 = p[i], y1 = p[i + 1], x2 = p[i + 2], y2 = p[i + 3];
      if (!(Number.isFinite(x1) && Number.isFinite(y1) && Number.isFinite(x2) && Number.isFinite(y2))) {
        cerrar(); continue;
      }
      const dx = x2 - x1;
      let t0 = 0, t1 = 1;
      if (dx !== 0) {
        const ta = (lo - x1) / dx, tb = (hi - x1) / dx;
        t0 = Math.max(0, Math.min(ta, tb));
        t1 = Math.min(1, Math.max(ta, tb));
      } else if (x1 < lo || x1 > hi) {
        cerrar(); continue; // segmento vertical fuera de la franja
      }
      if (t0 > t1) { cerrar(); continue; } // segmento enteramente fuera de [lo,hi]

      const xs = x1 + dx * t0, ys = y1 + (y2 - y1) * t0;
      const xe = x1 + dx * t1, ye = y1 + (y2 - y1) * t1;
      if (buffer.length === 0) {
        buffer.push(xs, ys);
      } else {
        // Discontinuidad respecto al último punto → hubo un salto: cierra y reabre.
        const lx = buffer[buffer.length - 2], ly = buffer[buffer.length - 1];
        if (Math.abs(xs - lx) > 1e-9 || Math.abs(ys - ly) > 1e-9) { cerrar(); buffer.push(xs, ys); }
      }
      buffer.push(xe, ye);
    }
    cerrar();
  }
  return salida;
}
