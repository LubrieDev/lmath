import { evaluarConstante } from "../../CAS/api-legado";
import { areaDefinida } from "../../engine/analysis/areaBajoRama";
import { puntoATexto, valorATexto } from "../../engine/analysis/formatoNumero";
import type { AreaEscrita, PuntosMarcados } from "../../engine/parsing/directivas";
import type { Marca } from "../../engine/scene/marcas";
import { puntosDeCurva, type CurvaExplicita, type PuntosCurva } from "../../solver/puntosCurva";
import { decimalLatex, reconocerValor, valorLatex } from "../../solver/valorExacto";
import { cuerpoAreaLatexExacto } from "./areaIntegral";
import { t } from "../../i18n";

/** Con más puntos a la vista los rótulos se taparían unos a otros. */
const MAX_ROTULOS = 20;

export function marcasDePuntos(curva: CurvaExplicita, pedidas: ReadonlySet<PuntosMarcados>, domX: readonly [number, number]): Marca[] {
  if (pedidas.size === 0) return [];
  const { raices, extremos } = puntosDeCurva(curva, domX);
  const marca = (x: number, y: number, lado: "arriba" | "abajo"): Marca =>
    ({ tipo: "etiqueta", x, y, lado, punto: true, texto: puntoATexto(x, y) });
  const yaMarcada = (x: number): boolean => pedidas.has("extrema") && extremos.some((v) => Math.abs(v.y) < 1e-9 && Math.abs(v.x - x) < 1e-6 * Math.max(1, Math.abs(x)));
  const marcas = [
    ...(pedidas.has("extrema") ? extremos.map((v) => marca(v.x, v.y, v.tipo === "max" ? "arriba" : "abajo")) : []),
    ...(pedidas.has("roots") ? raices.filter((x) => !yaMarcada(x)).map((x) => marca(x, 0, "arriba")) : []),
  ];
  return marcas.length > MAX_ROTULOS ? marcas.map((m) => ({ ...m, texto: "" }) as Marca) : marcas;
}

export interface AreaResuelta {
  readonly a: number;
  readonly b: number;
  /** Lo que mide la región, sin signo; `null` si no es finita o la curva no está definida en todo el tramo. */
  readonly area: number | null;
  readonly cruzaEje: boolean;
}

export function medirArea(curva: CurvaExplicita, desde: number, hasta: number): AreaResuelta {
  const a = Math.min(desde, hasta), b = Math.max(desde, hasta);
  const medir = (p: number, q: number): number => {
    const paradas = [p, ...(curva.cortes ?? []).filter((c) => c > p && c < q), q];
    return paradas.slice(1).reduce((suma, hasta, i) => {
      // Dentro de un trozo: en el propio corte la función puede valer lo del otro lado.
      const desde = paradas[i], margen = curva.cortes ? 1e-12 * Math.max(1, Math.abs(desde), Math.abs(hasta)) : 0;
      const r = areaDefinida({ eval: (x) => curva.f(Math.min(Math.max(x, desde + margen), hasta - margen)) }, desde, hasta);
      return suma + (r.tipo === "valor" ? r.valor : NaN);
    }, 0);
  };
  const total = medir(a, b);
  if (!Number.isFinite(total) || a === b) return { a, b, area: null, cruzaEje: false };
  const cortes = [a, ...puntosDeCurva(curva, [a, b]).raices.filter((x) => x > a && x < b), b];
  const partes = cortes.slice(1).map((q, i) => medir(cortes[i], q));
  const area = partes.reduce((s, v) => s + Math.abs(v), 0);
  return { a, b, area: Number.isFinite(area) ? area : null, cruzaEje: partes.some((v) => v > 0) && partes.some((v) => v < 0) };
}

export function resolverArea(curva: CurvaExplicita, escrita: AreaEscrita | null, poner: (s: string) => string): AreaResuelta | null {
  if (!escrita) return null;
  const a = evaluarConstante(poner(escrita.a)), b = evaluarConstante(poner(escrita.b));
  return a === null || b === null ? null : medirArea(curva, a, b);
}

export function marcasDeArea(curva: CurvaExplicita, r: AreaResuelta | null): Marca[] {
  if (!r || r.area === null) return [];
  let x = (r.a + r.b) / 2, alto = 0;
  for (let i = 1; i < 40; i++) {
    const p = r.a + (r.b - r.a) * i / 40, y = curva.f(p);
    if (Math.abs(y) > Math.abs(alto) * 1.0001) { alto = y; x = p; }
  }
  return [{ tipo: "etiqueta", x, y: alto / 2, lado: "centro", punto: false, texto: `A ${valorATexto(r.area)}` }];
}

export function lineasArea(curva: CurvaExplicita, r: AreaResuelta | null): string[] {
  if (!r) return [];
  const T = t().directivas, valor = (v: number) => valorLatex(reconocerValor(v));
  const a = `$x = ${valor(r.a)}$`, b = `$x = ${valor(r.b)}$`;
  if (r.area === null) return [T.sinArea(a, b)];
  const { cuerpo, conector } = curva.cortes ? { cuerpo: null, conector: "" } : cuerpoAreaLatexExacto(`\\int_{${valor(r.a)}}^{${valor(r.b)}} \\left(${curva.expr}\\right) dx`);
  const integral = cuerpo ? `$${conector === "=" ? "" : `${conector} `}${cuerpo}$` : `$\\approx ${decimalLatex(r.area)}$`;
  return r.cruzaEje
    ? [T.area(a, b, `$\\approx ${decimalLatex(r.area)}$`), T.areaConSigno(integral)]
    : [T.area(a, b, integral.replace(/^\$((?:\\approx )?)-/, "$$$1"))];
}

/** La región que se ofrece al pulsar en `x`: entre las raíces que la rodean o, si no, hasta la más cercana. */
export function tramoDeArea(curva: CurvaExplicita, { raices }: PuntosCurva, x: number): AreaResuelta | null {
  const antes = raices.filter((r) => r < x).pop(), despues = raices.find((r) => r > x);
  const cercana = [antes, despues].filter((r): r is number => r !== undefined).sort((p, q) => Math.abs(p - x) - Math.abs(q - x))[0];
  const candidatos: Array<readonly [number, number]> = [];
  if (antes !== undefined && despues !== undefined) candidatos.push([antes, despues]);
  candidatos.push([cercana ?? 0, x]);
  return candidatos.map(([a, b]) => medirArea(curva, a, b)).find((r) => r.area !== null && r.area > 0) ?? null;
}

/** La x que se quiso pulsar: un punto notable si está a tiro o, si no, el número más redondo dentro del margen. */
export function xPulsada(x: number, margen: number, notables: readonly number[]): number {
  const cerca = notables.filter((n) => Math.abs(n - x) <= margen).sort((p, q) => Math.abs(p - x) - Math.abs(q - x))[0];
  if (cerca !== undefined) return cerca;
  const decena = Math.floor(Math.log10(margen)) + 1;
  for (let e = decena; ; e--) for (const m of [5, 2, 1]) {
    const paso = m * 10 ** e, r = Number((Math.round(x / paso) * paso).toFixed(Math.max(0, -e)));
    if (Math.abs(r - x) <= margen) return r === 0 ? 0 : r;
  }
}

/** Cómo se escribe `v` en la nota: su forma cerrada si el bloque la lee de vuelta, o su decimal. */
export function escribirValor(v: number): string {
  const { tex } = reconocerValor(v);
  const leido = tex === null ? null : evaluarConstante(tex);
  return leido !== null && Math.abs(leido - v) <= 1e-12 * Math.max(1, Math.abs(v)) ? tex! : String(Number(v.toPrecision(8)));
}
