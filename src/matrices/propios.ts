import { resolverPolinomio, type RaizEcuacion } from "../complejos/ecuacion";
import { deReal, esReal } from "../complejos/numero";
import { entero, type Valor } from "../geometria/surdo";
import { altoDe, crear, identidad, polinomioCaracteristico, resolverLineal, restarM, vectorSencillo, type Matriz } from "./matriz";

export interface ValorPropio extends RaizEcuacion {
  /** Una base de las direcciones que solo se alargan o encogen; vacía si el valor propio es complejo. */
  readonly vectores: readonly Matriz[];
}
export interface Propios {
  /** Coeficientes de `det(λI − A)`, del independiente al principal. */
  readonly polinomio: readonly Valor[];
  readonly valores: readonly ValorPropio[];
}

export function propiosDe(a: Matriz): Propios {
  const n = altoDe(a), polinomio = polinomioCaracteristico(a), { raices } = resolverPolinomio(polinomio.map(deReal))!;
  const ceros = crear(n, 1, () => entero(0));
  return {
    polinomio,
    valores: raices.map((r) => ({
      ...r, vectores: esReal(r.valor) ? resolverLineal(restarM(a, identidad(n, r.valor.re)), ceros, r.valor.re.x ? undefined : 1e-6).nucleo.map(vectorSencillo) : [],
    })),
  };
}
