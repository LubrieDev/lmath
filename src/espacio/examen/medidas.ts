import type { Paso } from "../../desarrollo/contratos";
import type { Dato } from "./contratos";
import {
  absoluto, cifra, deFraccion, entero, entre, exactoLatex, funcionX, igualA, medida, menos, numero, PI, por, seAnula, signoIgual, ternaLatex,
  ternaMedida, type Numero,
} from "./numero";
import {
  determinanteLatex, escalarDesarrollado, escalarV, escribible, esNuloV, modulo, moduloDesarrollado, productoCruz, productoEscalar, restaV, type Terna,
} from "./vector";

export interface Nombrado { readonly tex: string; readonly en: Terna }
export interface Estudio { readonly datos: readonly Dato[]; readonly pasos: readonly Paso[] }

const igualTerna = (p: Terna): string => `${escribible(p) ? "=" : ""}${ternaMedida(p)}`;
export const pasoModulo = (que: string, v: Terna): string => `${que}=${moduloDesarrollado(v)}${igualA(modulo(v))}`;

export function estudiarPunto({ tex, en }: Nombrado): Estudio {
  return {
    datos: [{ rotulo: "distanciaOrigen", valor: medida(modulo(en)) }],
    pasos: [{ apartado: "distancia", tex: `${tex}${igualTerna(en)}` }, { tex: pasoModulo("d", en) }],
  };
}

export function estudiarVector({ tex }: Nombrado, desde: Terna, hasta: Terna): Estudio {
  const v = restaV(hasta, desde), m = modulo(v), suelto = !esNuloV(desde), u = esNuloV(v) ? null : escalarV(v, entre(entero(1), m));
  const nombre = suelto && !tex ? "\\vec{v}" : tex;
  return {
    datos: [
      ...(suelto ? [{ rotulo: "componentes" as const, valor: ternaMedida(v) }] : []), { rotulo: "modulo", valor: medida(m) },
      ...(u ? [{ rotulo: "unitario" as const, valor: ternaMedida(u) }] : []),
    ],
    pasos: [
      { apartado: "vector", ...(suelto ? { reglas: ["vectorEntre"] as const, tex: `${nombre}=${ternaLatex(hasta)}-${ternaLatex(desde)}${igualTerna(v)}` } : { tex: `${nombre}${igualTerna(v)}` }) },
      { reglas: ["modulo"], tex: pasoModulo(`\\left|${nombre}\\right|`, v) },
      ...(u ? [{ reglas: ["unitario"] as const, tex: `\\frac{${nombre}}{\\left|${nombre}\\right|}${igualTerna(u)}` }] : []),
    ],
  };
}

const GRADOS = numero(180, deFraccion({ n: 180n, d: 1n }));
/** El ángulo cuyo coseno es `c`, en grados: `60^\circ` o `\arccos\frac{1}{3}\approx 70.5288^\circ`. */
export function anguloLatex(c: Numero): string {
  const exacto = c.x && funcionX("acos", [c.x]);
  if (exacto) return `${cifra(entre(por(numero(0, exacto), GRADOS), numero(Math.PI, PI)))}^{\\circ}`;
  const g = cifra(numero(Math.acos(Math.max(-1, Math.min(1, c.n))) * 180 / Math.PI)), tex = exactoLatex(c.x);
  return `${tex ? `\\arccos\\left(${tex}\\right)` : ""}\\approx ${g}^{\\circ}`;
}

export function estudiarVectores(a: Nombrado, b: Nombrado): Estudio {
  const p = productoEscalar(a.en, b.en), c = productoCruz(a.en, b.en), area = modulo(c), ma = modulo(a.en), mb = modulo(b.en), nulo = esNuloV(a.en) || esNuloV(b.en);
  const angulo = nulo ? null : anguloLatex(entre(p, por(ma, mb))), producto = `${a.tex}\\cdot ${b.tex}`, cruz = `${a.tex}\\times ${b.tex}`;
  return {
    datos: [
      { rotulo: "escalar", valor: medida(p) }, { rotulo: "vectorial", valor: ternaMedida(c) },
      ...(angulo ? [{ rotulo: "angulo" as const, valor: angulo }] : []), { rotulo: "area", valor: medida(area) },
    ],
    pasos: [
      { apartado: "vectores", tex: `${a.tex}${igualTerna(a.en)},\\quad ${b.tex}${igualTerna(b.en)}` },
      { reglas: ["escalar"], tex: `${producto}=${escalarDesarrollado(a.en, b.en)}${igualA(p)}` },
      ...(angulo ? [{
        reglas: ["angulo"] as const, formulas: [`\\cos\\theta=\\frac{${producto}}{\\left|${a.tex}\\right|\\left|${b.tex}\\right|}`],
        tex: `\\cos\\theta=\\frac{${cifra(p)}}{${cifra(ma)}\\cdot ${cifra(mb)}}${igualA(entre(p, por(ma, mb)))},\\quad \\theta${angulo.startsWith("\\approx") ? "" : "="}${angulo}`,
      }] : []),
      { reglas: ["vectorial"], tex: `${cruz}=${determinanteLatex(a.en, b.en)}${igualTerna(c)}` },
      { reglas: ["area"], tex: pasoModulo(`\\left|${cruz}\\right|`, c) },
    ],
  };
}

export function estudiarPuntos(a: Nombrado, b: Nombrado): Estudio {
  const v = restaV(b.en, a.en), nombre = `\\overrightarrow{${a.tex}${b.tex}}`;
  return {
    datos: [{ rotulo: "distancia", valor: medida(modulo(v)) }],
    pasos: [
      { apartado: "distancia", reglas: ["vectorEntre"], tex: `${nombre}=${ternaLatex(b.en)}-${ternaLatex(a.en)}${igualTerna(v)}` },
      { tex: pasoModulo(`d\\left(${a.tex},${b.tex}\\right)`, v) },
    ],
  };
}

export interface Plano { readonly tex: string; readonly normal: Terna; readonly independiente: Numero }
export function estudiarPuntoPlano(p: Nombrado, { tex, normal, independiente }: Plano): Estudio {
  const resta = menos(productoEscalar(normal, p.en), independiente), m = modulo(normal), d = entre(absoluto(resta), m);
  const cola = seAnula(independiente) ? "" : `${independiente.n < 0 ? "+" : "-"}${cifra(absoluto(independiente))}`;
  return {
    datos: [{ rotulo: "distancia", valor: medida(d) }],
    pasos: [
      { apartado: "distancia", tex: `${p.tex}${igualTerna(p.en)},\\quad ${tex}` },
      { reglas: ["vectorNormal"], tex: `\\vec{n}${igualTerna(normal)}` },
      {
        reglas: ["distancia"], formulas: [`d=\\frac{\\left|\\vec{n}\\cdot ${p.tex}-k\\right|}{\\left|\\vec{n}\\right|}`],
        tex: `d=\\frac{\\left|${escalarDesarrollado(normal, p.en)}${cola}\\right|}{${moduloDesarrollado(normal)}}${signoIgual(resta, m)}\\frac{${cifra(absoluto(resta))}}{${cifra(m)}}`,
      },
      { tex: `d${igualA(d)}` },
    ],
  };
}
