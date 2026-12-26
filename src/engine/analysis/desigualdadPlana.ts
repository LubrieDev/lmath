import { compilarCampo } from "../../algebra/evaluador";
import { normalizarEntrada } from "../../algebra/parser";
import { variablesLibresDe } from "../../math/dominio";
import { esEstricta, leerDesigualdad, type SignoDesigualdad } from "../parsing/desigualdad";
import { desigualdadPolar } from "./desigualdadPolar";
import { insertarProductoImplicito } from "../parsing/productoImplicito";
import type { FronteraPolar } from "../../solver/verticesPolares";
import type { Predicado } from "../scene/region";

export type Campo = (x: number, y: number) => number;

export interface Frontera {
  readonly ecuacion: string;
  /** La curva que se dibuja, si no es la de `ecuacion` tal cual. */
  readonly trazada?: string;
  /** Los dos lados en `x` e `y`, normalizados, si se saben. */
  readonly lados: readonly [string, string] | null;
  readonly polar?: FronteraPolar;
  readonly estricta: boolean;
  /** Primer lado menos segundo: se anula sobre la frontera. */
  readonly diferencia: Campo;
}

export interface DesigualdadPlana {
  readonly cumple: Predicado;
  readonly fronteras: readonly Frontera[];
}

export const normalizarLado = (lado: string): string => insertarProductoImplicito(normalizarEntrada(lado));

/** Las variables de una línea de desigualdades, o `null` si no lo es o un lado no se puede leer. */
export function variablesDeDesigualdad(linea: string): string[] | null {
  const d = leerDesigualdad(linea);
  if (!d) return null;
  const nombres = new Set(d.restriccion ? [d.restriccion.variable] : []);
  for (const { lados } of d.cadenas)
    for (const lado of lados) for (const v of variablesLibresDe(normalizarLado(lado))) nombres.add(v);
  return [...nombres];
}

export const esPolar = (nombres: readonly string[]): boolean => nombres.length > 0 && nombres.every((v) => v === "r" || v === "theta");

/** `NaN` no cumple ninguna: fuera del dominio de un lado no hay zona. */
export const cumpleSigno = (a: number, signo: SignoDesigualdad, b: number): boolean =>
  signo === "<" ? a < b : signo === "<=" ? a <= b : signo === ">" ? a > b : a >= b;

function compilarLado(lado: string): Campo {
  const f = compilarCampo(normalizarLado(lado));
  return (x, y) => { const v = f(x, y); return typeof v === "number" ? v : NaN; };
}

/** La zona de una línea en `x` e `y` o en polares, o `null` si no es una desigualdad. Lanza si un lado no se puede leer. */
export function desigualdadPlana(linea: string): DesigualdadPlana | null {
  const leida = leerDesigualdad(linea);
  if (!leida) return null;
  if (esPolar(variablesDeDesigualdad(linea)!)) return desigualdadPolar(leida);
  const { restriccion: r } = leida;
  const cadenas = leida.cadenas.map(({ lados, signos }) => ({ lados, signos, campos: lados.map(compilarLado) }));
  const cumple: Predicado = (x, y) => {
    if (r) { const v = r.variable === "y" ? y : x; if (v < r.min || v > r.max) return false; }
    return cadenas.some(({ signos, campos }) => {
      let anterior = campos[0](x, y);
      return signos.every((s, i) => {
        const actual = campos[i + 1](x, y), vale = cumpleSigno(anterior, s, actual);
        anterior = actual;
        return vale;
      });
    });
  };
  const fronteras = cadenas.flatMap(({ lados, signos, campos }) => signos.flatMap((s, i): Frontera[] =>
    variablesLibresDe(`(${normalizarLado(lados[i])}) + (${normalizarLado(lados[i + 1])})`).length === 0 ? [] : [{
      ecuacion: `${lados[i]} = ${lados[i + 1]}${r ? ` ${r.texto}` : ""}`,
      lados: [normalizarLado(lados[i]), normalizarLado(lados[i + 1])],
      estricta: esEstricta(s),
      diferencia: (x, y) => campos[i](x, y) - campos[i + 1](x, y),
    }]));
  return { cumple, fronteras };
}
