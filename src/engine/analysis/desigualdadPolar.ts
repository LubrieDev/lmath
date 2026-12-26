// Las zonas escritas con `r` y `θ`. Cada punto tiene `r ≥ 0` y `θ` en `[0, 2π)`, salvo que la línea
// diga entre qué ángulos se mueve: así `r ≤ f(θ)` no se llena entera por el lado donde `f` es negativa.
import { compilarCampo } from "../../algebra/evaluador";
import { mismaConstante } from "../../expresiones/constantes";
import { cartesianaDePolar } from "../../solver/conicaPolar";
import { variablesLibresDe } from "../../math/dominio";
import { esEstricta, type LineaDesigualdad } from "../parsing/desigualdad";
import { cumpleSigno, normalizarLado, type Campo, type DesigualdadPlana, type Frontera } from "./desigualdadPlana";

const VUELTA = 2 * Math.PI, MAX_VUELTAS = 64;
const usa = (expr: string, nombre: string): boolean => variablesLibresDe(expr).includes(nombre);
const suelta = (expr: string): string => expr.replace(/\s/g, "").replace(/^\(([^()]*)\)$/, "$1");

/** El campo en `(r, θ)`: el evaluador de campos solo conoce `x` e `y`. */
function compilarPolar(expr: string): Campo {
  const f = compilarCampo(expr.replace(/\br\b/g, "x").replace(/\btheta\b/g, "y"));
  return (r, theta) => { const v = f(r, theta); return typeof v === "number" ? v : NaN; };
}

const constante = (expr: string): number | null => variablesLibresDe(expr).length > 0 ? null : compilarPolar(expr)(0, 0);

interface Arco { readonly desde: number; readonly hasta: number }

/** Entre qué ángulos se mueve `θ`, si la línea lo dice con dos números. */
function arcoDe(linea: LineaDesigualdad, lados: readonly string[], creciente: boolean): Arco | null {
  const r = linea.restriccion;
  if (r?.variable === "theta" && Number.isFinite(r.min) && Number.isFinite(r.max)) return { desde: r.min, hasta: r.max };
  if (lados.length !== 3 || suelta(lados[1]) !== "theta") return null;
  const a = constante(lados[0]), b = constante(lados[2]);
  return a === null || b === null || !Number.isFinite(a) || !Number.isFinite(b) ? null : creciente ? { desde: a, hasta: b } : { desde: b, hasta: a };
}

function angulosEn(theta: number, arco: Arco | null): number[] {
  if (!arco) return [theta];
  const primera = Math.ceil((arco.desde - theta) / VUELTA - 1e-9), ultima = Math.floor((arco.hasta - theta) / VUELTA + 1e-9);
  return Array.from({ length: Math.max(0, Math.min(MAX_VUELTAS, ultima - primera + 1)) }, (_, k) => theta + (primera + k) * VUELTA);
}

function rayo(angulo: number, texto: string): string {
  const c = Math.cos(angulo), s = Math.sin(angulo);
  if (Math.abs(c) < 1e-12) return `x = 0 {y ${s > 0 ? "\\ge" : "\\le"} 0}`;
  return `y = ${Math.abs(s) < 1e-12 ? "0" : `(\\tan(${texto}))x`} {x ${c > 0 ? "\\ge" : "\\le"} 0}`;
}

const enUnaVuelta = (f: Campo): boolean => [0.37, 1.91, 3.3, 4.77, 5.9].every((t) => {
  const a = f(0, t), b = f(0, t + VUELTA);
  return Number.isNaN(a) ? Number.isNaN(b) : Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a));
});

function pasaPorOrigen(lados: readonly [string, string]): boolean {
  const [a, b] = lados.map((l) => Number(compilarCampo(l)(0, 0)));
  return Math.abs(a - b) < 1e-12;
}

/** La frontera como curva, o `null` si no tiene ningún punto con `r ≥ 0`. Lanza si no se sabe dibujar. */
function trazar(a: string, b: string, linea: LineaDesigualdad): Pick<Frontera, "trazada" | "lados" | "polar"> | null {
  const restriccion = linea.restriccion, tope = restriccion ? ` ${restriccion.texto}` : "";
  for (const [solo, otro] of [[a, b], [b, a]]) {
    const cual = suelta(solo);
    if ((cual === "r" || cual === "r^2") && !usa(otro, "r") && restriccion?.variable !== "r") {
      const radio = constante(otro), expr = cual === "r" ? `sqrt(${otro})^2` : `sqrt(${otro})`;
      if (radio !== null && !(radio > 0)) return null;
      const lados = cual === "r" ? cartesianaDePolar(`r = ${otro}`)?.split("=") ?? null : radio !== null ? ["x^2+y^2", otro] : null;
      const limite = tope || (enUnaVuelta(compilarPolar(otro)) ? "" : " {0 \\le \\theta \\le 2\\pi}");
      return { trazada: `r = ${radio !== null && cual === "r" ? otro : expr}${limite}`, lados: lados && [lados[0], lados[1]], polar: { radio: cual === "r" ? otro : `sqrt(${otro})` } };
    }
    const angulo = cual === "theta" ? constante(otro) : null;
    if (angulo !== null && Number.isFinite(angulo) && !restriccion) {
      const m = ["0", "1", "-1"].find((k) => mismaConstante(`sin(${otro})`, `${k}*cos(${otro})`));
      return { trazada: rayo(angulo, otro), polar: { rayo: otro }, lados: m ? ["y", `${m}*x`] : Math.abs(Math.cos(angulo)) < 1e-12 ? ["x", "0"] : null };
    }
  }
  if (restriccion) throw new Error("frontera polar con restricción que no se sabe despejar");
  const plana = (e: string): string => e.replace(/\br\b/g, "sqrt(x^2+y^2)").replace(/\btheta\b/g, `mod(atan2(y,x),2*pi)`);
  return { trazada: `${plana(a)} = ${plana(b)}`, lados: null };
}

export function desigualdadPolar(linea: LineaDesigualdad): DesigualdadPlana {
  const r = linea.restriccion;
  const cadenas = linea.cadenas.map(({ lados, signos }) => {
    const suyos = lados.map(normalizarLado);
    return { escritos: lados, lados: suyos, signos, campos: suyos.map(compilarPolar), arco: arcoDe(linea, suyos, signos[0][0] === "<") };
  });
  const enPolares = (x: number, y: number): [number, number] => {
    const t = Math.atan2(y, x);
    return [Math.hypot(x, y), t < 0 ? t + VUELTA : t];
  };
  return {
    cumple: (x, y) => {
      const [radio, theta] = enPolares(x, y);
      if (r && r.variable === "r" && (radio < r.min || radio > r.max)) return false;
      return cadenas.some(({ campos, signos, arco }) => angulosEn(theta, arco).some((t) =>
        !(r?.variable === "theta" && (t < r.min || t > r.max)) &&
        signos.every((s, i) => cumpleSigno(campos[i](radio, t), s, campos[i + 1](radio, t)))));
    },
    fronteras: cadenas.flatMap(({ escritos, lados, signos, campos, arco }) => signos.flatMap((s, i): Frontera[] => {
      if (variablesLibresDe(`(${lados[i]}) + (${lados[i + 1]})`).length === 0) return [];
      const curva = trazar(lados[i], lados[i + 1], linea);
      return curva === null ? [] : [{
        ecuacion: `${escritos[i]} = ${escritos[i + 1]}${r ? ` ${r.texto}` : ""}`, ...curva, estricta: esEstricta(s),
        diferencia: (x, y) => {
          const [radio, theta] = enPolares(x, y);
          // En el polo el ángulo no está definido, y todos los rayos pasan por él.
          if (radio === 0 && curva.polar && "rayo" in curva.polar) return 0;
          if (radio === 0 && curva.lados && pasaPorOrigen(curva.lados)) return 0;
          const valores = [theta, theta - VUELTA, ...angulosEn(theta, arco)].map((t) => campos[i](radio, t) - campos[i + 1](radio, t));
          return valores.reduce((m, v) => Math.abs(v) < Math.abs(m) || Number.isNaN(m) ? v : m);
        },
      }];
    })),
  };
}
