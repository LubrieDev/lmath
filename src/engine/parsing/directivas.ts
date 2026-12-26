import { AJUSTE, DATOS, filasDeDatos, leerAjuste, leerDatos, type DatosEscritos } from "./datos";
import { dividirEcuaciones } from "./dividirEcuaciones";
import { leerEstiloLinea, separarEstilosLinea, type EstiloLinea } from "./estiloLinea";

export type MetodoRiemann = "left" | "right" | "midpoint" | "trapezoid";

export interface TangenteEscrita { readonly punto: string; readonly estilo: EstiloLinea | null; readonly curva: number }
export interface RiemannEscrita { readonly n: string; readonly metodo: MetodoRiemann }

export const ELEMENTOS_CONICA = ["center", "vertices", "foci", "axes", "directrix", "asymptotes"] as const;
export type ElementoConica = typeof ELEMENTOS_CONICA[number];
/** `conic` pide todos los elementos que tenga la cónica. */
export type PuntosMarcados = "roots" | "extrema" | "conic" | ElementoConica;
export interface AreaEscrita { readonly a: string; readonly b: string }

export interface TrazoEscrito { readonly ecuacion: string; readonly estilo: EstiloLinea | null }

export interface PedidoDeCurva { readonly marcas: ReadonlySet<PuntosMarcados>; readonly area: AreaEscrita | null }

export interface Directivas {
  readonly trazos: readonly TrazoEscrito[];
  readonly tangentes: readonly TangenteEscrita[];
  readonly marcas: ReadonlySet<PuntosMarcados>;
  readonly area: AreaEscrita | null;
  /** Lo pedido con `@n` a las curvas de `plot:`; `marcas` y `area` son de la curva 1, la del bloque. */
  readonly otras: ReadonlyMap<number, PedidoDeCurva>;
  readonly riemann: RiemannEscrita | null;
  /** Puntos de una tabla y los modelos que se les ajustan. */
  readonly datos: DatosEscritos | null;
  /** Una línea que empieza como directiva pero no se entiende. */
  readonly ilegible: string | null;
}

const TRAZO = /^\s*plot\s*:\s*(.*?)\s*$/;
const TANGENTE = /^\s*tangent\s*:\s*(.*?)\s*(?:\[([^\][]*)\]\s*)?$/;
const MARCAS = /^\s*mark\s*:\s*(.*?)\s*$/;
const AREA = /^\s*area\s*:\s*(.*?)\s*$/;
const RIEMANN = /^\s*riemann\s*:\s*(.*?)\s*$/;
const DE_CURVA = /\s*@\s*([1-9]\d?)\s*$/;
/** La curva va al final, `tangent: 1 @2`; escrita junto al nombre no sería ni directiva ni ecuación. */
const CURVA_MAL_PUESTA = /^\s*(?:plot|tangent|mark|area|riemann|data|fit)\s*@[^:]*:/;
const METODOS: Readonly<Record<string, MetodoRiemann>> = {
  left: "left", right: "right", mid: "midpoint", midpoint: "midpoint", trapezoid: "trapezoid",
};

const esPuntoMarcado = (s: string): s is PuntosMarcados =>
  ["roots", "extrema", "conic", ...ELEMENTOS_CONICA].includes(s);
export const pideConica = (marcas: ReadonlySet<PuntosMarcados>): boolean => [...marcas].some((m) => m !== "roots" && m !== "extrema");

export function tipoDeDirectiva(linea: string): "plot" | "tangent" | "mark" | "area" | "riemann" | "data" | "fit" | null {
  return TRAZO.test(linea) ? "plot" : TANGENTE.test(linea) ? "tangent" : MARCAS.test(linea) ? "mark"
    : AREA.test(linea) ? "area" : RIEMANN.test(linea) ? "riemann" : DATOS.test(linea) ? "data" : AJUSTE.test(linea) ? "fit" : null;
}

/** `roots @2` pide lo escrito a la curva 2: la 1 es la del bloque y las demás, las de `plot:` en su orden. */
export function separarCurva(texto: string): { readonly texto: string; readonly curva: number } {
  const m = DE_CURVA.exec(texto);
  return m ? { texto: texto.slice(0, m.index), curva: Number(m[1]) } : { texto, curva: 1 };
}

/** La curva a la que se refiere una línea `tangent:`, `mark:` o `area:`, o `null` si es de otra clase. */
export function curvaDeDirectiva(linea: string): number | null {
  const m = TANGENTE.exec(linea) ?? MARCAS.exec(linea) ?? AREA.exec(linea);
  return m && separarCurva(m[1]).curva;
}

export const pedidoDe = (d: Directivas, curva: number): PedidoDeCurva =>
  curva === 1 ? d : d.otras.get(curva) ?? { marcas: new Set(), area: null };

/** Aparta las líneas `plot: y = …`, `tangent: a`, `mark: roots`, `area: a, b`, `riemann: n, left`, `data: (a, b)…` y `fit: linear`, que piden un dibujo y no son ecuaciones. */
export function separarDirectivas(source: string): { source: string; directivas: Directivas } {
  const trazos: TrazoEscrito[] = [];
  const tangentes: TangenteEscrita[] = [];
  const pedidos = new Map<number, { marcas: Set<PuntosMarcados>; area: AreaEscrita | null }>([[1, { marcas: new Set(), area: null }]]);
  const pedidoPara = (curva: number) => {
    if (!pedidos.has(curva)) pedidos.set(curva, { marcas: new Set(), area: null });
    return pedidos.get(curva)!;
  };
  let riemann: RiemannEscrita | null = null, ilegible: string | null = null;
  let parejas: DatosEscritos["parejas"] | null = null, ajuste: ReturnType<typeof leerAjuste> = null, hastaFila = -1;
  const lineas = source.split(/\r?\n/);
  const resto = lineas.filter((linea, i) => {
    if (i <= hastaFila) return false;
    const d = DATOS.exec(linea);
    if (d) {
      const filas = filasDeDatos(lineas, i + 1), leidas = leerDatos(d[1], lineas.slice(i + 1, i + 1 + filas));
      hastaFila = i + filas;
      if (!leidas || leidas.length === 0) ilegible = linea.trim();
      else parejas = [...(parejas ?? []), ...leidas];
      return false;
    }
    const f = AJUSTE.exec(linea);
    if (f) {
      ajuste = leerAjuste(f[1]);
      if (!ajuste) ilegible = linea.trim();
      return false;
    }
    const p = TRAZO.exec(linea);
    if (p) {
      const { source: escrita, estilos } = separarEstilosLinea(p[1]), ecuacion = dividirEcuaciones(escrita)[0]?.trim();
      if (!ecuacion) ilegible = linea.trim();
      else trazos.push({ ecuacion, estilo: estilos[0] ?? null });
      return false;
    }
    const t = TANGENTE.exec(linea);
    if (t) {
      const estilo = t[2] === undefined ? null : leerEstiloLinea(t[2]), { texto: punto, curva } = separarCurva(t[1]);
      if (punto === "" || (t[2] !== undefined && !estilo)) ilegible = linea.trim();
      else tangentes.push({ punto, estilo, curva });
      return false;
    }
    if (CURVA_MAL_PUESTA.test(linea)) { ilegible = linea.trim(); return false; }
    const m = MARCAS.exec(linea);
    if (m) {
      const { texto, curva } = separarCurva(m[1]), pedidas = texto.split(",").map((p) => p.trim().toLowerCase());
      if (pedidas.every(esPuntoMarcado)) for (const p of pedidas) pedidoPara(curva).marcas.add(p);
      else ilegible = linea.trim();
      return false;
    }
    const s = AREA.exec(linea);
    if (s) {
      const { texto, curva } = separarCurva(s[1]), [a, b, ...sobra] = texto.split(",").map((p) => p.trim());
      if (!a || !b || sobra.length > 0) ilegible = linea.trim();
      else pedidoPara(curva).area = { a, b };
      return false;
    }
    const r = RIEMANN.exec(linea);
    if (!r) return true;
    const [n, metodo, ...sobra] = r[1].split(",").map((p) => p.trim());
    const leido = METODOS[(metodo ?? "left").toLowerCase()];
    if (!n || !leido || sobra.length > 0) ilegible = linea.trim();
    else riemann = { n, metodo: leido };
    return false;
  });
  const { marcas, area } = pedidos.get(1)!, otras = new Map([...pedidos].filter(([curva]) => curva !== 1));
  const pedido = ajuste as ReturnType<typeof leerAjuste>;
  const datos: DatosEscritos | null = parejas ? { parejas, modelos: pedido?.modelos ?? [], residuos: pedido?.residuos ?? false } : null;
  if (pedido && !datos) ilegible ??= lineas.find((l) => AJUSTE.test(l))!.trim();
  return {
    source: datos || trazos.length || tangentes.length || marcas.size || area || otras.size || riemann || ilegible ? resto.join("\n") : source,
    directivas: { trazos, tangentes, marcas, area, otras, riemann, datos, ilegible },
  };
}
