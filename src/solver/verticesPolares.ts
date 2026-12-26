// Los cruces de dos fronteras polares: rayos `θ = a` y curvas `r = f(θ)` con `r ≥ 0`.
import { compilarCampo } from "../algebra/evaluador";
import { insertarProductoImplicito } from "../engine/parsing/productoImplicito";
import { normalizarEntrada } from "../algebra/parser";
import type { Corte } from "./conjuntoReal";
import { resolverInecuacion } from "./inecuacion";
import { valeExactamente } from "./puntoExacto";
import { reconocerValor, valorLatex } from "./valorExacto";
import type { Vertice } from "./verticesRegion";

/** Los dos en función de `theta`, normalizados: el ángulo de un rayo es constante. */
export type FronteraPolar = { readonly rayo: string } | { readonly radio: string };

const VUELTA = 2 * Math.PI, MUESTRAS = 720;
const ORIGEN: Vertice = { x: { valor: 0, tex: "0", exacto: true }, y: { valor: 0, tex: "0", exacto: true } };

const enAngulo = (expr: string): ((t: number) => number) => {
  const f = compilarCampo(expr.replace(/\btheta\b/g, "x"));
  return (t) => { const v = f(t, 0); return typeof v === "number" ? v : NaN; };
};

function corteDemostrado(expr: string, valor: number): Corte {
  const { tex } = reconocerValor(Math.abs(valor) < 1e-13 ? 0 : valor);
  return tex !== null && valeExactamente(expr, tex) ? { valor, tex, exacto: true } : { valor, tex: valorLatex({ valor, tex: null }), exacto: false };
}

function puntoEn(radio: string, angulo: string): Vertice | null {
  const r = `(${radio.replace(/\btheta\b/g, `(${angulo})`)})`, valor = enAngulo(r)(0), a = enAngulo(angulo)(0);
  if (!Number.isFinite(valor) || valor < -1e-12) return null;
  if (Math.abs(valor) < 1e-12) return ORIGEN;
  return { x: corteDemostrado(`${r}*cos(${angulo})`, valor * Math.cos(a)), y: corteDemostrado(`${r}*sin(${angulo})`, valor * Math.sin(a)) };
}

/** Si `r = f(θ)` pasa por el polo; `null` si se acerca tanto que no se puede decir. */
function pasaPorPolo(radio: string): boolean | null {
  const f = enAngulo(radio), v = Array.from({ length: MUESTRAS + 1 }, (_, i) => f((i * VUELTA) / MUESTRAS)).filter(Number.isFinite);
  if (v.some((x, i) => Math.abs(x) < 1e-12 || (i > 0 && x * v[i - 1] < 0))) return true;
  const menor = Math.min(...v.map(Math.abs)), mayor = Math.max(...v.map(Math.abs));
  return menor < 1e-3 * mayor ? null : false;
}

/** `null` si no hay forma de asegurar que están todos. */
export function verticesPolares(f: FronteraPolar, g: FronteraPolar): Vertice[] | null {
  if ("rayo" in f) {
    if ("rayo" in g) return [ORIGEN];
    const polo = pasaPorPolo(g.radio), cruce = puntoEn(g.radio, f.rayo);
    return polo === null ? null : [...(polo ? [ORIGEN] : []), ...(cruce && cruce !== ORIGEN ? [cruce] : [])];
  }
  if ("rayo" in g) return verticesPolares(g, f);
  const polos = [pasaPorPolo(f.radio), pasaPorPolo(g.radio)];
  const resuelta = resolverInecuacion([`${f.radio} < ${g.radio} {0 <= theta <= 2*pi}`], "theta");
  if (!resuelta || (polos.includes(null) && !polos.includes(false))) return null;
  const angulos = resuelta.lineas[0].relaciones[0].ceros.filter(({ valor }) => valor > -1e-9 && valor < VUELTA - 1e-9);
  const cruces = angulos.map(({ valor, tex, exacto }) => puntoEn(f.radio, exacto ? insertarProductoImplicito(normalizarEntrada(tex)) : String(valor)));
  return [...(polos.every(Boolean) ? [ORIGEN] : []), ...cruces.flatMap((c) => c && c !== ORIGEN ? [c] : [])];
}
