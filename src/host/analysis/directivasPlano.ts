import { evaluarConstante } from "../../CAS/api-legado";
import { estiloDeCurva } from "../../engine/app/composicion";
import { pedidoDe, pideConica, type Directivas, type MetodoRiemann } from "../../engine/parsing/directivas";
import type { EstiloLinea } from "../../engine/parsing/estiloLinea";
import type { Marca } from "../../engine/scene/marcas";
import { MAX_FRANJAS, sumaRiemann } from "../../solver/riemann";
import { tangenteEn, type Tangente } from "../../solver/tangente";
import { decimalLatex, reconocerValor, valorLatex } from "../../solver/valorExacto";
import { t } from "../../i18n";

/** Lo que se le puede pedir a una curva según lo que sea. */
export interface AdmiteCurva { readonly tangente: boolean; readonly curva?: boolean; readonly conica?: boolean }

export interface TangentePedida { readonly curva: number; readonly a: number; readonly estilo: EstiloLinea; readonly tangente: Tangente | null }

/** La primera directiva que este bloque no puede atender, tal como está escrita. */
export function directivaImposible(d: Directivas, admite: AdmiteCurva & { riemann: boolean; trazos?: boolean; datos?: boolean; otras?: readonly AdmiteCurva[] }, poner: (s: string) => string): string | null {
  if (d.ilegible) return d.ilegible;
  if (d.datos && !admite.datos) return "data:";
  if (d.trazos.length > 0 && !admite.trazos) return `plot: ${d.trazos[0].ecuacion}`;
  const admitido = (curva: number): AdmiteCurva | undefined => curva === 1 ? admite : admite.otras?.[curva - 2];
  const de = (curva: number): string => curva === 1 ? "" : ` @${curva}`;
  for (const { punto, curva } of d.tangentes) {
    const a = admitido(curva)?.tangente ? evaluarConstante(poner(punto)) : null;
    if (a === null || !Number.isFinite(a)) return `tangent: ${punto}${de(curva)}`;
  }
  for (const n of [1, ...d.otras.keys()]) {
    const { marcas, area } = pedidoDe(d, n), suyo = admitido(n);
    const sueltas = marcas.has("roots") || marcas.has("extrema");
    if ((sueltas && !suyo?.curva) || (pideConica(marcas) && !suyo?.conica)) return `mark: ${[...marcas].join(", ")}${de(n)}`;
    if (area && (!suyo?.curva || [area.a, area.b].some((v) => !Number.isFinite(evaluarConstante(poner(v)) ?? NaN))))
      return `area: ${area.a}, ${area.b}${de(n)}`;
  }
  if (!d.riemann) return null;
  const n = admite.riemann ? evaluarConstante(poner(d.riemann.n)) : null;
  return n === null || !Number.isInteger(n) || n < 0 || n > MAX_FRANJAS ? `riemann: ${d.riemann.n}` : null;
}

/** La tangente de una curva de `plot:` lleva el color de su curva: el siguiente es ya el de otra. */
export function resolverTangentes(
  d: Directivas, exprDe: (curva: number, a: number) => string, poner: (s: string) => string, colorDe: (curva: number) => number = (n) => n - 1,
): TangentePedida[] {
  return d.tangentes.map(({ punto, estilo, curva }) => {
    const a = evaluarConstante(poner(punto))!;
    return { curva, a, estilo: { trazo: "dashed", color: curva === 1 ? 1 : colorDe(curva), ...estilo }, tangente: tangenteEn(exprDe(curva, a), a) };
  });
}

export function marcasTangentes(pedidas: readonly TangentePedida[]): Marca[] {
  return pedidas.flatMap(({ estilo, tangente }): Marca[] => {
    if (!tangente) return [];
    const { grosorPx, rol = 1, guiones = [], redondeado = false } = estiloDeCurva(1, estilo);
    const { a: x, fa: y, pendiente } = tangente;
    return [{ tipo: "recta", x, y, pendiente, rol, grosorPx, guiones, redondeado }, { tipo: "punto", x, y, hueco: false, rol }];
  });
}

export const lineasTangentes = (pedidas: readonly TangentePedida[]): string[] => pedidas.map(({ a, tangente }) => {
  const en = reconocerValor(a), punto = `$x ${en.tex === null ? "\\approx" : "="} ${valorLatex(en)}$`;
  return tangente ? t().directivas.tangente(punto, `$y ${tangente.exacta ? "=" : "\\approx"} ${tangente.ecuacion}$`) : t().directivas.sinTangente(punto);
});

export interface RiemannResuelta {
  readonly marcas: readonly Marca[];
  readonly n: number;
  readonly metodo: MetodoRiemann;
  readonly valor: number | null;
}

export function resolverRiemann(d: Directivas, expr: string, a: number, b: number, poner: (s: string) => string): RiemannResuelta | null {
  if (!d.riemann) return null;
  const n = Math.max(1, evaluarConstante(poner(d.riemann.n)) ?? 1), { metodo } = d.riemann;
  const { franjas, valor } = sumaRiemann(expr, "x", a, b, n, metodo);
  const signo = b < a ? -1 : 1;
  return { n, metodo, valor, marcas: franjas.map((f) => ({ tipo: "poligono", puntos: f.puntos, positivo: f.positivo === signo > 0 })) };
}

export function lineasRiemann(r: RiemannResuelta | null, area: number | null): string[] {
  if (!r || r.valor === null) return [];
  const T = t().directivas;
  return [
    T.riemann(r.n, T.metodos[r.metodo], `$${decimalLatex(r.valor)}$`),
    ...(area === null ? [] : [T.errorRiemann(`$${decimalLatex(Math.abs(r.valor - area))}$`)]),
  ];
}
