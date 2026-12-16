import type { Viewport } from "../../contracts";

/** Una unidad común de presentación para ambos ejes. */
export type UnidadEje = "numbers" | "pi" | "both";

export interface UnidadesEjes {
  readonly unidadEjes: UnidadEje;
}

export const UNIDADES_EJES_NUMERICAS: UnidadesEjes = {
  unidadEjes: "numbers",
};

/**
 * Lo que se puede PEDIR (ajuste global o encabezado de un bloque): una unidad concreta o
 * `auto`, que el host resuelve por bloque —π si el bloque tiene trigonometría circular,
 * números si no— antes de entregarla al overlay. El overlay solo conoce unidades concretas.
 */
export type PreferenciaUnidadEje = UnidadEje | "auto";

/** También valida preferencias antiguas o editadas a mano. */
export function normalizarUnidadEje(valor: unknown): PreferenciaUnidadEje {
  return valor === "pi" || valor === "both" || valor === "auto" ? valor : "numbers";
}

/** Resuelve `auto` para un bloque concreto; las unidades concretas pasan tal cual. */
export function resolverUnidadEje(preferencia: PreferenciaUnidadEje, tieneTrig: boolean): UnidadEje {
  return preferencia === "auto" ? (tieneTrig ? "pi" : "numbers") : preferencia;
}

export interface MarcaPi {
  readonly valor: number;
  readonly etiqueta: string;
}

interface PasoPi { numerador: number; denominador: number }

/** Candidatos vecinos para el modo Ambos, usando las mismas familias que π. */
export function pasoPiCercano(ideal: number): PasoPi {
  const coef = ideal / Math.PI;
  const candidatos: PasoPi[] = [12, 6, 4, 3, 2, 1].map(denominador => ({ numerador: 1, denominador }));
  if (coef < 1 / 12) {
    const exponente = Math.max(0, Math.min(48, Math.floor(Math.log2(1 / coef) - Math.log2(12))));
    for (const k of [exponente, Math.min(48, exponente + 1)])
      candidatos.push({ numerador: 1, denominador: 12 * 2 ** k });
  } else if (coef >= 1) {
    const base = 10 ** Math.floor(Math.log10(coef));
    for (const m of [0.5, 1, 2, 5, 10])
      if (m * base >= 1) candidatos.push({ numerador: m * base, denominador: 1 });
  }
  return candidatos.reduce((a, b) =>
    Math.abs(b.numerador / b.denominador - coef) < Math.abs(a.numerador / a.denominador - coef) ? b : a);
}

/** Construye ambas listas con un solo paso explícito; nunca modifica la cámara. */
export function marcasPiConPaso(vp: Viewport, paso: PasoPi): { x: MarcaPi[]; y: MarcaPi[] } {
  return {
    x: marcasConPaso(vp.domX[0], vp.domX[1], paso, 512),
    y: marcasConPaso(vp.domY[0], vp.domY[1], paso, 512),
  };
}

/** Paso en coeficientes de π: fracciones habituales cerca del origen y escalas acotadas al alejar. */
function elegirPaso(minimo: number): PasoPi {
  if (minimo < 1 / 12) {
    // Seguir acercando conserva fracciones, sin una tabla infinita de escalas.
    const potencia = Math.floor(Math.log2(1 / minimo) - Math.log2(12));
    return { numerador: 1, denominador: 12 * 2 ** Math.min(48, potencia) };
  }
  for (const denominador of [12, 6, 4, 3, 2, 1]) {
    if (1 / denominador >= minimo) return { numerador: 1, denominador };
  }
  const base = 10 ** Math.floor(Math.log10(minimo));
  const numerador = [1, 2, 5, 10].map((n) => n * base).find((n) => n >= minimo) ?? 10 * base;
  return { numerador, denominador: 1 };
}

function etiquetaDe(indice: number, paso: PasoPi): string {
  if (indice === 0) return "0";
  let n = indice * paso.numerador;
  let d = paso.denominador;
  if (Number.isSafeInteger(n) && Number.isSafeInteger(d)) {
    let a = Math.abs(n), b = d;
    while (b !== 0) { const resto = a % b; a = b; b = resto; }
    n /= a;
    d /= a;
    // Las fracciones largas dejan de ser legibles como marcas; la escala científica
    // conserva el coeficiente de π sin redondearlo a cero al acercar mucho.
    if (Math.abs(n) < 1e6 && d < 1e6) {
      const signo = n < 0 ? "−" : "";
      const coeficiente = Math.abs(n) === 1 ? "" : String(Math.abs(n));
      return `${signo}${coeficiente}π${d === 1 ? "" : `/${d}`}`;
    }
  }
  const coeficiente = indice * (paso.numerador / paso.denominador);
  const cifras = Math.min(16, Math.max(4, Math.ceil(Math.log10(Math.abs(indice) + 1)) + 1));
  return `${Number(coeficiente.toPrecision(cifras))}π`.replace(/^-/, "−");
}

/** Marcas posicionadas en el mundo, sin acumular sumas ni redondear π a un decimal. */
export function generarMarcasPi(min: number, max: number, maxMarcas = 10): MarcaPi[] {
  const rango = max - min;
  if (![min, max, rango, maxMarcas].every(Number.isFinite) || !(rango > 0) || maxMarcas < 1) return [];
  const limite = Math.min(512, Math.floor(maxMarcas));
  // Un centro grande exige un paso representable: evita índices mayores que el
  // entero seguro y coordenadas repetidas aunque el intervalo sea muy estrecho.
  const minimo = Math.max(rango / limite, Math.max(Math.abs(min), Math.abs(max)) * Number.EPSILON * 4) / Math.PI;
  if (!(minimo > 0)) return [];
  const paso = elegirPaso(minimo);
  return marcasConPaso(min, max, paso, limite);
}

/** El mismo paso de mundo en X e Y conserva celdas cuadradas con escala 1:1. */
export function generarMarcasPiCuadradas(vp: Viewport): { x: MarcaPi[]; y: MarcaPi[] } {
  const rx = vp.domX[1] - vp.domX[0], ry = vp.domY[1] - vp.domY[0];
  if (![...vp.domX, ...vp.domY, rx, ry, vp.anchoPx, vp.altoPx].every(Number.isFinite) ||
      !(rx > 0 && ry > 0 && vp.anchoPx > 0 && vp.altoPx > 0)) return { x: [], y: [] };
  const minimo = Math.max(
    Math.min(rx, ry) / Math.max(5, Math.min(512, Math.floor(Math.min(vp.anchoPx, vp.altoPx) / 65))),
    Math.max(...vp.domX.map(Math.abs), ...vp.domY.map(Math.abs)) * Number.EPSILON * 4
  ) / Math.PI;
  if (!(minimo > 0)) return { x: [], y: [] };
  const paso = elegirPaso(minimo);
  return {
    x: marcasConPaso(vp.domX[0], vp.domX[1], paso, 512),
    y: marcasConPaso(vp.domY[0], vp.domY[1], paso, 512),
  };
}

function marcasConPaso(min: number, max: number, paso: PasoPi, limite: number): MarcaPi[] {
  const distancia = (paso.numerador / paso.denominador) * Math.PI;
  if (!Number.isFinite(distancia) || !(distancia > 0)) return [];
  const primero = Math.ceil(min / distancia);
  const ultimo = Math.floor(max / distancia);
  if (!Number.isSafeInteger(primero) || !Number.isSafeInteger(ultimo)) return [];
  const marcas: MarcaPi[] = [];
  for (let i = 0; i <= Math.min(ultimo - primero, limite + 1); i++) {
    const indice = primero + i;
    const valor = indice * distancia;
    if (Number.isFinite(valor) && valor >= min && valor <= max &&
        (marcas.length === 0 || valor > marcas[marcas.length - 1].valor)) {
      marcas.push({ valor: valor === 0 ? 0 : valor, etiqueta: etiquetaDe(indice, paso) });
    }
  }
  return marcas;
}
