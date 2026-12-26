import type { Paso } from "../../desarrollo/contratos";
import { contorno } from "../campos";
import type { Caja, Gradiente3D, Ligadura3D, Vec3 } from "../contratos";
import { constanteDe, constanteP, entreP, coeficiente, esPolinomio, gradoP, poliLatex, poliTexto, productoP, restaP, valorP, type Poli } from "./algebra";
import type { Dato } from "./contratos";
import { casos, resolverPar } from "./criticos";
import { constante } from "./evaluar";
import { leerExpresion, type Expresion } from "./expresion";
import type { Estudio } from "./medidas";
import { agrupar, cifra, entero, entre, igualA, mas, medida, numero, opuesto, por, raiz, seAnula, ternaLatex, ternaMedida, type Numero } from "./numero";
import { propuestas } from "./reconocer";
import { escalarDesarrollado, moduloDesarrollado, type Terna } from "./vector";

const CERO = entero(0);
const plano = (a: Numero, b: Numero): Terna => [a, b, CERO];
const parLatex = (a: Numero, b: Numero): string => ternaLatex([a, b]);
const parMedido = (a: Numero, b: Numero): string => ternaMedida([a, b]);
const conSigno = (s: string): string => s.startsWith("\\approx") ? s : `=${s}`;

export interface Suelto { readonly titulo: string; readonly estudio: Estudio; readonly marcas: readonly Vec3[] }

export function estudiarGradiente(f: Expresion, g: Gradiente3D): Suelto {
  const [a, b] = g.escrito.map(constante), z = f.en([a, b, CERO]), fx = f.derivar(0), fy = f.derivar(1), P = parLatex(a, b), titulo = `\\nabla f${P}`;
  const fin = (datos: Dato[], pasos: Paso[]): Suelto => ({ titulo, estudio: { datos, pasos }, marcas: [] });
  if (!Number.isFinite(z.n)) return fin([{ rotulo: "gradiente", aviso: "fueraDeSuperficie" }], [{ apartado: "gradiente", tex: P, aviso: "fueraDeSuperficie" }]);
  const [u, v] = [fx, fy].map((d) => d ? d.en([a, b, CERO]) : numero(NaN)), datos: Dato[] = [{ rotulo: "punto", valor: ternaMedida([a, b, z]) }], pasos: Paso[] = [];
  pasos.push({ apartado: "gradiente", reglas: ["parciales"], tex: `f_{x}=${fx?.tex ?? "\\cdots"},\\quad f_{y}=${fy?.tex ?? "\\cdots"}` });
  if (!Number.isFinite(u.n + v.n)) return fin([...datos, { rotulo: "gradiente", aviso: "sinDerivada" }], [...pasos, { tex: P, aviso: "sinDerivada" }]);
  const m = raiz(mas(por(u, u), por(v, v)));
  datos.push({ rotulo: "gradiente", valor: parMedido(u, v) }, { tex: "\\left|\\nabla f\\right|", valor: medida(m) });
  pasos.push({ reglas: ["gradiente"], formulas: ["\\nabla f=\\left(f_{x},\\;f_{y}\\right)"], tex: `\\nabla f${P}${conSigno(parMedido(u, v))}` }, { reglas: ["modulo"], tex: `\\left|\\nabla f\\right|=${moduloDesarrollado(plano(u, v)).replace(/\+0\^\{2\}\}$/, "}")}${igualA(m)}` });
  if (g.direccion) {
    const [p, q] = g.direccion.escrito.map(constante), l = raiz(mas(por(p, p), por(q, q))), [i, j] = [entre(p, l), entre(q, l)], D = mas(por(u, i), por(v, j));
    datos.push({ rotulo: "unitario", valor: parMedido(i, j) }, { rotulo: "direccional", valor: medida(D) });
    pasos.push({ reglas: ["unitario"], tex: `\\vec{u}=\\frac{${parLatex(p, q)}}{${cifra(l)}}${conSigno(parMedido(i, j))}` },
      { reglas: ["direccional"], formulas: ["D_{\\vec{u}}f=\\nabla f\\cdot\\vec{u}"], tex: `D_{\\vec{u}}f${P}=${escalarDesarrollado(plano(u, v), plano(i, j)).replace(/\+0\\cdot 0$/, "")}${igualA(D)}` });
  }
  return fin(datos, pasos);
}

/** ¿Es cerrada y acotada la curva `g = 0`? Lo es si su parte de mayor grado no se anula en ninguna dirección. */
function acotada(g: Poli): boolean {
  if (!esPolinomio(g)) return false;
  const n = gradoP(g), alto = g.filter((t) => t.m.reduce((s, f) => s + f.k, 0) === n), v = Array.from({ length: 720 }, (_, k) => { const a = Math.PI * k / 360; return valorP(alto, new Map([["x", numero(Math.cos(a))], ["y", numero(Math.sin(a))]])).n; });
  return v.every((x) => x > 1e-6) || v.every((x) => x < -1e-6);
}

const LEJOS = 60;
export function estudiarLigadura(f: Expresion, l: Ligadura3D, caja: Caja): Suelto {
  const g = leerExpresion(l.expr), G = g?.poli ?? null, fijo = G && coeficiente(G, {}), arriba = G && fijo?.x ? restaP(G, fijo.x.length ? [{ c: fijo.x, m: [] }] : []) : null;
  const ecuacion = arriba && fijo ? `${poliLatex(arriba)}=${cifra(opuesto(fijo))}` : `${g?.tex ?? "g"}=0`;
  const [fx, fy, gx, gy] = [f.derivar(0), f.derivar(1), g?.derivar(0) ?? null, g?.derivar(1) ?? null], datos: Dato[] = [], pasos: Paso[] = [], fin = (marcas: Vec3[] = []): Suelto => ({ titulo: ecuacion, estudio: { datos, pasos }, marcas });
  if (!g || !fx || !fy || !gx || !gy) { datos.push({ rotulo: "criticos", aviso: "sinForma" }); return fin(); }
  const lambda = ({ poli, tex }: Expresion): string => {
    if (tex === null || !poli || poli.length > 1) return `\\lambda ${tex === null ? "\\cdots" : agrupar(tex)}`;
    const c = constanteDe(poli), k = poli.length ? cifra(numero(0, poli[0].c)) : "0", resto = c ? "" : poliLatex(entreP(poli, constanteP(poli[0].c)) ?? poli);
    return k === "0" ? "0" : `${k === "1" ? "" : k === "-1" ? "-" : k}\\lambda ${resto}`;
  };
  pasos.push({ apartado: "ligadura", tex: `f\\left(x,y\\right)=${f.tex ?? "\\cdots"},\\quad ${ecuacion}` },
    { reglas: ["lagrange"], formulas: ["\\nabla f=\\lambda\\,\\nabla g"], tex: casos([`${fx.tex ?? "f_{x}"}=${lambda(gx)}`, `${fy.tex ?? "f_{y}"}=${lambda(gy)}`, ecuacion]) });
  const E = fx.poli && fy.poli && gx.poli && gy.poli ? restaP(productoP(fx.poli, gy.poli), productoP(fy.poli, gx.poli)) : null;
  if (E?.length === 0) { pasos.push({ tex: "f_{x}\\,g_{y}-f_{y}\\,g_{x}=0", aviso: "infinitas" }); datos.push({ rotulo: "criticos", aviso: "infinitas" }); return fin(); }
  const exactos = E && G && esPolinomio(E) && esPolinomio(G) && poliTexto(E) && poliTexto(G) && !constanteDe(E) ? resolverPar(E, G, ["x", "y"]) : null;
  let puntos: (readonly [Numero, Numero])[] = [];
  const enXY = (e: Expresion, x: number, y: number): number => e.en([numero(x), numero(y), CERO]).n;
  if (exactos) {
    pasos.push({ reglas: ["eliminar"], formulas: ["f_{x}\\,g_{y}-f_{y}\\,g_{x}=0"], tex: casos([`${poliLatex(E!)}=0`, ecuacion]) }, ...exactos.pasos);
    puntos = [...exactos.puntos];
  } else if (!E || !constanteDe(E)) {
    const cruce = (x: number, y: number): number => enXY(fx, x, y) * enXY(gy, x, y) - enXY(fy, x, y) * enXY(gx, x, y);
    for (const [[x0, y0], [x1, y1]] of contorno((x, y) => enXY(g, x, y), caja, 90)) {
      if (cruce(x0, y0) * cruce(x1, y1) > 0) continue;
      let [x, y] = [(x0 + x1) / 2, (y0 + y1) / 2];
      for (let k = 0; k < 12; k++) {
        const h = 1e-6, c = cruce(x, y), w = enXY(g, x, y), cx = (cruce(x + h, y) - cruce(x - h, y)) / (2 * h), cy = (cruce(x, y + h) - cruce(x, y - h)) / (2 * h), wx = enXY(gx, x, y), wy = enXY(gy, x, y), d = cx * wy - cy * wx;
        const [dx, dy] = [(c * wy - cy * w) / d, (cx * w - c * wx) / d];
        if (!Number.isFinite(dx + dy)) break;
        x -= dx; y -= dy;
      }
      if (!(Math.hypot(x - x0, y - y0) < 1) || puntos.some(([p, q]) => Math.hypot(p.n - x, q.n - y) < 1e-6)) continue;
      const nula = (e: Expresion, p: Numero, q: Numero): Numero => e.en([p, q, CERO]);
      const exacto = propuestas(x).flatMap((p) => propuestas(y).map((q) => [numero(x, p), numero(y, q)] as const)).find(([p, q]) => seAnula(nula(g, p, q)) && nula(g, p, q).x !== null
        && (() => { const c = mas(por(nula(fx, p, q), nula(gy, p, q)), opuesto(por(nula(fy, p, q), nula(gx, p, q)))); return c.x !== null && c.x.length === 0; })());
      puntos.push(exacto ?? [numero(x), numero(y)]);
    }
    pasos.push({ reglas: ["eliminar"], tex: "f_{x}\\,g_{y}-f_{y}\\,g_{x}=0", aviso: "enLaCaja" });
  }
  const vistos = puntos.map(([x, y]) => ({ en: [x, y, f.en([x, y, CERO])] as const })).filter((p) => Number.isFinite(p.en[2].n)).sort((p, q) => p.en[0].n - q.en[0].n || p.en[1].n - q.en[1].n);
  if (!vistos.length) { pasos.push({ tex: "", aviso: "sinCriticos" }); datos.push({ rotulo: "criticos", aviso: "sinCriticos" }); return fin(); }
  pasos.push({ reglas: ["comparar"], tex: vistos.map(({ en: [x, y, z] }) => `f${parLatex(x, y)}${igualA(z)}`).join(",\\quad ") });
  const valores = vistos.map((p) => p.en[2].n), [min, max] = [Math.min(...valores), Math.max(...valores)], cierto = !!G && acotada(G);
  // Una curva que no se cierra puede no tener extremo: se mira hasta donde llega la función lejos de los candidatos.
  const R = LEJOS * (1 + Math.max(...vistos.flatMap((p) => [Math.abs(p.en[0].n), Math.abs(p.en[1].n)]))) / 10;
  const lejanos = cierto ? [] : contorno((x, y) => enXY(g, x, y), [[-R, R], [-R, R], [0, 1]], 160).map(([[x, y]]) => enXY(f, x, y)).filter(Number.isFinite), roce = 1e-6 * (1 + Math.abs(max) + Math.abs(min));
  const hayMin = lejanos.every((w) => w >= min - roce), hayMax = lejanos.every((w) => w <= max + roce), solo = max - min <= roce;
  const maximos: string[] = [], minimos: string[] = [];
  for (const { en } of vistos) {
    const esMax = en[2].n >= max - roce && hayMax, esMin = en[2].n <= min + roce && hayMin && !(solo && hayMax && !hayMin);
    if (esMax && !(solo && hayMin)) maximos.push(ternaMedida(en));
    if (esMin && !(solo && hayMax && !hayMin)) minimos.push(ternaMedida(en));
  }
  if (maximos.length) datos.push({ rotulo: "maximoLigado", valor: maximos.join(",\\quad ") });
  if (minimos.length) datos.push({ rotulo: "minimoLigado", valor: minimos.join(",\\quad ") });
  const dichos = [[hayMax && !(solo && hayMin), "maximoLigado", max], [hayMin, "minimoLigado", min]] as const;
  for (const [hay, regla, w] of dichos) if (hay) pasos.push({ reglas: [regla], tex: `f${igualA(vistos.find((p) => p.en[2].n === w)!.en[2])}`, ...(cierto ? {} : { aviso: "numerica" as const }) });
  if (!hayMax && !hayMin) datos.push({ rotulo: "criticos", valor: vistos.map(({ en }) => ternaMedida(en)).join(",\\quad ") });
  return fin(vistos.map(({ en }): Vec3 => [en[0].n, en[1].n, en[2].n]));
}
