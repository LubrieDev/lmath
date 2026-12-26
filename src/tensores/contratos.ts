export const FALLAS_TENSOR = ["sinCoordenadas", "sinMetrica", "formaMetrica", "noSimetrica", "degenerada", "ilegible", "repetido", "libres", "desconocido", "reservado", "indices", "dimension", "pocas", "cuantas", "conFunciones", "limite"] as const;
export type CodigoTensor = typeof FALLAS_TENSOR[number];
export const NOMBRES_TENSOR = ["metric", "inverse", "christoffel", "riemann", "ricci", "scalar", "einstein", "weyl", "kretschmann", "geodesics", "volume", "change"] as const;
export type NombreTensor = typeof NOMBRES_TENSOR[number];
export interface ComponenteVista {
  /** Los nombres de las componentes que valen lo mismo, ya con su signo. */
  readonly tex: string;
  readonly valor: string;
  /** Vale cero en todos los puntos probados, pero no se ha demostrado. */
  readonly duda: boolean;
  readonly pasos: readonly string[];
}
export interface RenglonTensor {
  readonly linea: number;
  readonly nombre: NombreTensor | null;
  readonly cabeza: string;
  readonly matriz: string | null;
  readonly componentes: readonly ComponenteVista[];
  readonly nula: boolean;
  /** Componentes no nulas que no caben. */
  readonly faltan: number;
  readonly comprueba: "cierto" | "falso" | "duda" | null;
  readonly falla: { readonly codigo: CodigoTensor; readonly dato: string } | null;
}
export interface VistaTensor { readonly renglones: readonly RenglonTensor[]; /** La curvatura depende de un convenio de signos, que se escribe. */ readonly convenio: boolean }

const texto = (x: unknown): x is string => typeof x === "string";
const objeto = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null;
export function esVistaTensor(x: unknown): x is VistaTensor {
  return objeto(x) && typeof x.convenio === "boolean" && Array.isArray(x.renglones) && x.renglones.every((r) => objeto(r) && Number.isInteger(r.linea)
    && (r.nombre === null || (NOMBRES_TENSOR as readonly unknown[]).includes(r.nombre)) && texto(r.cabeza) && (r.matriz === null || texto(r.matriz)) && typeof r.nula === "boolean" && Number.isInteger(r.faltan)
    && (r.comprueba === null || ["cierto", "falso", "duda"].includes(r.comprueba as string))
    && (r.falla === null || (objeto(r.falla) && (FALLAS_TENSOR as readonly unknown[]).includes(r.falla.codigo) && texto(r.falla.dato)))
    && Array.isArray(r.componentes) && r.componentes.every((c) => objeto(c) && texto(c.tex) && texto(c.valor) && typeof c.duda === "boolean" && Array.isArray(c.pasos) && c.pasos.every(texto)));
}
