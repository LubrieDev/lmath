import type { Paso } from "../../desarrollo/contratos";
import { NOMBRES_EJE, type Objeto3D } from "../contratos";
import { leerPrograma } from "../programa";
import { coeficiente, esPolinomio, gradoP, polinomioDe } from "./algebra";
import type { Dato } from "./contratos";
import type { Estudio } from "./medidas";
import { absoluto, cifra, deDecimal, entero, entre, igualA, mas, medida, opuesto, por, seAnula, seEscribe, sumarTodos, ternaLatex, type Numero } from "./numero";
import { deEnteros, esNuloV, modulo, productoCruz, productoEscalar, restaV, terna, type Terna } from "./vector";

/** `n·X + k ≥ 0`. */
interface Semiespacio { readonly n: Terna; readonly k: Numero }

function semiespacios(regiones: readonly Objeto3D[]): Semiespacio[] | null {
  const lista: Semiespacio[] = [];
  for (const { condiciones, recorte } of regiones) {
    for (const texto of condiciones) {
      const p = leerPrograma(texto), q = p && polinomioDe(p, NOMBRES_EJE);
      if (!q || !esPolinomio(q) || gradoP(q) !== 1) return null;
      lista.push({ n: terna((i) => coeficiente(q, { [NOMBRES_EJE[i]]: 1 })), k: coeficiente(q, {}) });
    }
    for (const [e, tramo] of recorte.entries()) for (const [lado, v] of tramo.entries()) {
      if (!Number.isFinite(v)) continue;
      // El tramo ya es un número: solo se da por exacto si se escribe con pocas cifras.
      if (Math.abs(v * 1e6 - Math.round(v * 1e6)) > 1e-9) return null;
      const signo = lado === 0 ? 1 : -1, eje = [0, 0, 0].map((_, i) => i === e ? signo : 0);
      lista.push({ n: deEnteros(eje[0], eje[1], eje[2]), k: deDecimal(-signo * v) });
    }
  }
  return lista.length <= 14 ? lista : null;
}

const dentro = (s: Semiespacio, p: Terna): boolean => { const v = mas(productoEscalar(s.n, p), s.k); return seAnula(v) || v.n > 0; };
const enBorde = (s: Semiespacio, p: Terna): boolean => seAnula(mas(productoEscalar(s.n, p), s.k));
const iguales = (a: Terna, b: Terna): boolean => esNuloV(restaV(a, b));

/** Si hay una dirección por la que se puede avanzar siempre, la región no se cierra. */
function seEscapa(l: readonly Semiespacio[]): boolean {
  const sirve = (d: Terna): boolean => !esNuloV(d) && l.every((s) => { const v = productoEscalar(s.n, d); return seAnula(v) || v.n > 0; });
  return l.some((a, i) => l.slice(i + 1).some((b) => { const d = productoCruz(a.n, b.n); return sirve(d) || sirve(terna((e) => opuesto(d[e]))); }));
}

function verticesDe(l: readonly Semiespacio[]): Terna[] {
  const vertices: Terna[] = [];
  l.forEach((a, i) => l.slice(i + 1).forEach((b, j) => l.slice(i + j + 2).forEach((c) => {
    const bc = productoCruz(b.n, c.n), det = productoEscalar(a.n, bc);
    if (seAnula(det)) return;
    const ca = productoCruz(c.n, a.n), ab = productoCruz(a.n, b.n);
    const p = terna((e) => entre(opuesto(sumarTodos([por(a.k, bc[e]), por(b.k, ca[e]), por(c.k, ab[e])])), det));
    if (l.every((s) => dentro(s, p)) && !vertices.some((q) => iguales(p, q))) vertices.push(p);
  })));
  return vertices;
}

/** Los vértices de una cara, uno tras otro alrededor de su centro. */
function ordenar(ps: readonly Terna[], n: Terna): Terna[] {
  const c = [0, 1, 2].map((e) => ps.reduce((s, p) => s + p[e].n, 0) / ps.length), u = ps[0].map((v, e) => v.n - c[e]), m = n.map((v) => v.n);
  const w = [m[1] * u[2] - m[2] * u[1], m[2] * u[0] - m[0] * u[2], m[0] * u[1] - m[1] * u[0]], largo = Math.hypot(...m);
  const angulo = (p: Terna): number => { const d = p.map((v, e) => v.n - c[e]); return Math.atan2((d[0] * w[0] + d[1] * w[1] + d[2] * w[2]) / largo, d[0] * u[0] + d[1] * u[1] + d[2] * u[2]); };
  return ps.map((p) => ({ p, a: angulo(p) })).sort((a, b) => a.a - b.a).map(({ p }) => p);
}

const apartar = (ps: readonly Terna[]): string => `${ps.every((p) => p.every(seEscribe)) ? "" : "\\approx "}${ps.map(ternaLatex).join(",\\;")}`;

/** El poliedro que encierran entre todas las líneas de una región; `null` si no todas son planos o no se cierra. */
export function estudiarPoliedro(regiones: readonly Objeto3D[]): Estudio | null {
  const l = semiespacios(regiones);
  if (!l || l.length < 4 || seEscapa(l)) return null;
  const vertices = verticesDe(l);
  if (vertices.length < 4) return null;
  const caras: Terna[][] = [];
  for (const s of l) {
    const suyos = vertices.filter((p) => enBorde(s, p));
    if (suyos.length < 3 || caras.some((c) => c.length === suyos.length && c.every((p) => suyos.includes(p)))) continue;
    caras.push(ordenar(suyos, s.n));
  }
  if (caras.length < 4) return null;
  const [cima] = vertices, areas = caras.map((c) => entre(modulo(c.slice(1, -1).reduce<Terna>((s, p, i) => {
    const v = productoCruz(restaV(p, c[0]), restaV(c[i + 2], c[0]));
    return terna((e) => mas(s[e], v[e]));
  }, deEnteros(0, 0, 0))), entero(2)));
  const trozos = caras.filter((c) => !c.includes(cima)).flatMap((c) => c.slice(1, -1).map((p, i) => [c[0], p, c[i + 2]].map((q) => restaV(q, cima)) as [Terna, Terna, Terna]));
  const volumenes = trozos.map(([u, v, w]) => entre(absoluto(productoEscalar(u, productoCruz(v, w))), entero(6)));
  const area = sumarTodos(areas), volumen = sumarTodos(volumenes), aristas = caras.reduce((k, c) => k + c.length, 0) / 2;
  const suma = (vs: readonly Numero[], total: Numero): string => { const s = vs.map(cifra).join("+"); return s === cifra(total) ? s : `${s}${igualA(total)}`; };
  const datos: Dato[] = [
    { rotulo: "volumen", valor: medida(volumen) }, { rotulo: "areaTotal", valor: medida(area) },
    { rotulo: "caras", valor: String(caras.length) }, { rotulo: "aristas", valor: String(aristas) }, { rotulo: "vertices", valor: String(vertices.length) },
  ];
  const [u, v, w] = trozos[0], pasos: Paso[] = [
    { apartado: "solido", reglas: ["vertices"], tex: apartar(vertices) },
    { reglas: ["areaTotal"], formulas: ["S=\\textstyle\\sum\\frac{1}{2}\\left|\\sum P_{i}\\times P_{i+1}\\right|"], tex: `S=${suma(areas, area)}` },
    { reglas: ["volumen"], formulas: ["V=\\textstyle\\sum\\frac{1}{6}\\left|\\vec{u}\\cdot(\\vec{v}\\times\\vec{w})\\right|"],
      tex: trozos.length === 1 ? `V=\\frac{1}{6}\\left|${ternaLatex(u)}\\cdot\\left(${ternaLatex(v)}\\times ${ternaLatex(w)}\\right)\\right|${igualA(volumen)}` : `V=${suma(volumenes, volumen)}` },
    { reglas: ["euler"], tex: `${caras.length}+${vertices.length}-${aristas}=2` },
  ];
  return { datos, pasos };
}
