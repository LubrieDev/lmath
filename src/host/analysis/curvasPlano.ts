import { separarRestriccion } from "../../engine/parsing/restriccionDominio";
import { esPorTrozos, leerTrozos, type FuncionATrozos } from "../../engine/parsing/trozos";
import { curvaDeTrozos, exprDerivableEn } from "../../solver/curvaTrozos";
import { leerConica } from "../../solver/conica";
import { curvaExplicita, type CurvaExplicita } from "../../solver/puntosCurva";
import { exprExplicita } from "./clasificacion";
import { esDesigualdad } from "./desigualdadesPlano";

/** Una curva de _graph, la del bloque o una de `plot:`, con lo que se le puede preguntar. */
export interface CurvaPlano {
  readonly ecuacion: string;
  /** f(x) sin su dominio, o `null` si no es una función explícita. */
  readonly expr: string | null;
  readonly curva: CurvaExplicita | null;
  readonly conica: ReturnType<typeof leerConica>;
  readonly trozos?: FuncionATrozos;
}

export function leerCurvaPlano(ecuacion: string): CurvaPlano {
  if (esDesigualdad(ecuacion)) return { ecuacion, expr: null, curva: null, conica: null };
  if (esPorTrozos(ecuacion)) {
    const trozos = leerTrozos(ecuacion);
    return "ilegible" in trozos ? { ecuacion, expr: null, curva: null, conica: null } : { ecuacion, expr: null, curva: curvaDeTrozos(trozos), conica: null, trozos };
  }
  const { expr: sinDominio, restriccion } = separarRestriccion(ecuacion), expr = exprExplicita([sinDominio], false);
  return { ecuacion, expr, curva: expr === null ? null : curvaExplicita(expr, restriccion), conica: leerConica(sinDominio) };
}

/** La expresión cuya tangente en `a` es la de la curva, o `""` si ahí no la tiene. */
export const exprTangente = (curva: CurvaPlano | undefined, a: number): string =>
  curva?.trozos ? exprDerivableEn(curva.trozos, a) : curva?.expr ?? "";
