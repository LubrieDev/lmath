import type { Edo } from "../diferenciales/lectura";
import { type E, CER, NoLegible, leer, letrasDe } from "../expresiones/arbol";
import { derivar } from "../expresiones/derivar";
import { compilarVarias } from "../expresiones/evaluar";
import type { BloqueVector } from "./bloqueVector";

/** Un campo del plano con todo lo que hace falta para dibujarlo. */
export interface CampoPlano {
  readonly rol: number;
  readonly nombre: string;
  readonly letras: readonly [string, string];
  readonly f: readonly [E, E];
  readonly en: (x: number, y: number) => readonly [number, number];
}
type Letras = readonly [string, string];

const CONSTANTES: ReadonlySet<string> = new Set(["e", "i", "pi"]);
export function leerComponentes(textos: readonly [string, string], letras: Letras): readonly [E, E] | null {
  if (letras[0] === letras[1] || letras.some((l) => CONSTANTES.has(l))) return null;
  try {
    const f = textos.map((s) => leer(s).e) as [E, E];
    return f.every((e) => letrasDe(e).every((l) => letras.includes(l))) ? f : null;
  } catch (x) { if (x instanceof NoLegible) return null; throw x; }
}

/** Los campos de dos variables; uno con otras letras o de otra dimensión solo se escribe. */
export function camposDeBloque(b: BloqueVector): CampoPlano[] {
  return b.entradas.flatMap((q, rol): CampoPlano[] => {
    if (q.tipo !== "declaracion" || q.genero !== "campo" || q.parametros.length !== 2) return [];
    const letras: Letras = [q.parametros[0], q.parametros[1]], f = leerComponentes([q.par.x, q.par.y], letras);
    if (!f) return [];
    const [p, r] = f.map((e) => compilarVarias(e, letras));
    return [{ rol, nombre: q.nombre, letras, f, en: (x, y) => [p([x, y]), r([x, y])] }];
  });
}

/** El sistema `x' = P, y' = Q`: sus órbitas son las líneas de flujo, y sus equilibrios, los ceros del campo. */
export const sistemaDe = (f: readonly [E, E], letras: Letras): Edo => ({
  orden: 1, libre: ["t", "s", "r"].find((l) => !letras.includes(l))!, funciones: letras, f, escrita: { m: CER, n: CER }, noNulo: null, tex: [], grupos: [], metodos: [],
});

/** `[∇·F, ∂Q/∂x − ∂P/∂y]` en un punto. */
export function localesDe({ f, letras }: CampoPlano): ((x: number, y: number) => readonly [number, number]) | null {
  const d = f.map((e) => letras.map((l) => derivar(e, l)));
  if (d.flat().includes(null)) return null;
  const [[px, py], [qx, qy]] = d.map((fila) => fila.map((e) => compilarVarias(e!, letras)));
  return (x, y) => [px([x, y]) + qy([x, y]), qx([x, y]) - py([x, y])];
}

export const fuenteDeCampo = (b: BloqueVector, c: CampoPlano): string => {
  const q = b.entradas[c.rol];
  return q.tipo === "declaracion" ? [c.nombre, ...c.letras, q.par.x, q.par.y].join("\n") : "";
};
