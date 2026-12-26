export const TEMAS = ["nota", "claro", "oscuro"] as const;
export const FONDOS = ["neutro", "taupe", "tinta", "transparente"] as const;
export const PROPORCIONES = ["auto", "16:9", "4:3", "1:1"] as const;
export const ESCALAS = [2, 3, 4] as const;

export interface OpcionesLamina {
  readonly titulo: string;
  readonly formula: boolean;
  readonly tema: typeof TEMAS[number];
  readonly fondo: typeof FONDOS[number];
  readonly proporcion: typeof PROPORCIONES[number];
  readonly escala: number;
}

export const MARGEN = 36, RELLENO = 20;
/** Con una proporción fija el plano se queda al menos con esta parte del alto. */
const PARTE_PLANO = 0.45;
const ANCHO_FIJO: Record<Exclude<OpcionesLamina["proporcion"], "auto">, number> = { "16:9": 960, "4:3": 840, "1:1": 720 };

/** Reparte piezas en filas que caben en `sitio`; una más ancha que el sitio va sola. */
export function repartirFilas(anchos: readonly number[], sitio: number, hueco: number): number[][] {
  const filas: number[][] = [];
  let usado = Infinity;
  anchos.forEach((a, i) => {
    if (usado + hueco + a > sitio) { filas.push([i]); usado = a; } else { filas[filas.length - 1].push(i); usado += hueco + a; }
  });
  return filas;
}

export interface MedidasLamina { readonly ancho: number; readonly alto: number; readonly planoAncho: number; readonly planoAlto: number }

/** `resto(sitio)`: lo que ocupan título, fórmulas y pie en una tarjeta con ese ancho útil. */
export function medirLamina(
  proporcion: OpcionesLamina["proporcion"], margen: number, plano: { readonly ancho: number; readonly alto: number }, resto: (sitio: number) => number,
  sinPlano = false,
): MedidasLamina {
  const borde = 2 * (margen + RELLENO);
  if (proporcion === "auto" && sinPlano) return { ancho: plano.ancho + borde, alto: Math.round(resto(plano.ancho) + borde), planoAncho: plano.ancho, planoAlto: 0 };
  if (proporcion === "auto") return { ancho: plano.ancho + borde, alto: Math.round(plano.alto + resto(plano.ancho) + borde), planoAncho: plano.ancho, planoAlto: plano.alto };
  const [a, b] = proporcion.split(":").map(Number);
  let ancho = ANCHO_FIJO[proporcion];
  for (let i = 0; ; i++) {
    const alto = Math.round(ancho * b / a), planoAncho = ancho - borde, planoAlto = Math.floor(alto - borde - resto(planoAncho));
    if (planoAlto >= (sinPlano ? 0 : alto * PARTE_PLANO) || i === 12) return { ancho, alto, planoAncho, planoAlto: Math.max(sinPlano ? 0 : 120, planoAlto) };
    ancho = Math.round(ancho * 1.12);
  }
}

const DE_FABRICA: OpcionesLamina = { titulo: "", formula: true, tema: "nota", fondo: "neutro", proporcion: "auto", escala: 3 };

/** Las opciones de la última vez, menos el título, que es de cada imagen. */
export function opcionesGuardadas(v: unknown): OpcionesLamina {
  const g = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const una = <T>(lista: readonly T[], valor: unknown, defecto: T): T => lista.includes(valor as T) ? valor as T : defecto;
  return {
    titulo: "", formula: typeof g.formula === "boolean" ? g.formula : DE_FABRICA.formula,
    tema: una(TEMAS, g.tema, DE_FABRICA.tema), fondo: una(FONDOS, g.fondo, DE_FABRICA.fondo),
    proporcion: una(PROPORCIONES, g.proporcion, DE_FABRICA.proporcion), escala: una<number>(ESCALAS, g.escala, DE_FABRICA.escala),
  };
}

/** El nombre del archivo: el título sin lo que un sistema de archivos o un enlace no admiten. */
export const nombreDeImagen = (titulo: string): string =>
  `${titulo.replace(/[\\/:*?"<>|#^[\]]/g, " ").replace(/\s+/g, " ").trim().replace(/^\.+/, "").slice(0, 60).trim() || "lmath"}.png`;
