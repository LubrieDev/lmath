import { bloqueALatex, exprALatex } from "../../CAS/api-legado";
import { partirEnAtomos } from "../../engine/parsing/productoImplicito";
import { renombrarParametros, type Parametro } from "../../engine/parsing/parametros";

/**
 * El CAS histórico interpreta Vmax como V·m·a·x. En el panel de un bloque que
 * declara ese nombre debe ser un símbolo. Los alias indexados conservan esa
 * identidad durante simplificación/despeje; solo se restauran al imprimir.
 * No cambian las expresiones que se compilan para graficar.
 */
export function prepararPresentacionParametros(
  ecuaciones: readonly string[],
  parametros: readonly Parametro[],
) {
  const nombres = new Map<string, string>();
  let prefijo = "LMathParametro";
  while (ecuaciones.some(e => e.includes(prefijo)) || parametros.some(p => p.nombre.includes(prefijo))) prefijo += "P";
  for (const p of parametros) {
    if (!/\d/.test(p.nombre) && partirEnAtomos(p.nombre).length > 1)
      nombres.set(p.nombre, `${prefijo}${nombres.size}`);
  }
  const restauraciones = [...nombres].map(([nombre, alias]) =>
    [exprALatex(alias), `\\mathit{${nombre}}`] as const);
  return {
    ecuaciones: nombres.size ? ecuaciones.map(e => renombrarParametros(e, parametros, nombres)) : ecuaciones,
    latex: (lineas: readonly string[], sistema = false): string => {
      let tex = bloqueALatex(lineas, sistema);
      for (const [aliasTex, nombreTex] of restauraciones) tex = tex.split(aliasTex).join(nombreTex);
      return tex;
    },
  };
}
