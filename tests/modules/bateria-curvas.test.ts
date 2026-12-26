// Lo dibujado contra la fórmula escrita aparte en JavaScript, en los dos sentidos: no falta ningún
// tramo y no sobra ninguno. El tope de puntos hace de reloj: no depende de la máquina.
import { assert, describe, test } from "../runner";
import { construirObjetosEscena } from "../../src/engine/app/composicion";
import { crearViewport } from "../../src/engine/scene/viewport-utils";
import type { Geometria } from "../../src/engine/contracts";
import { TOL_FINAL } from "./comun";

const { sin, cos, exp, abs, sqrt, log, floor, tan, cbrt, PI } = Math;
const W = 554, H = 320;

interface Vista { readonly mx: number; readonly my: number }
const geometria = (ec: string, { mx, my }: Vista): Geometria =>
  construirObjetosEscena(ec)[0].proveedor.geometria(crearViewport([-mx, mx], [-my, my], W, H, 1), TOL_FINAL);

class Lienzo {
  private readonly hay = new Uint8Array(W * H);
  constructor(private readonly v: Vista) {}
  px = (x: number, y: number): [number, number] => [((x + this.v.mx) / (2 * this.v.mx)) * W, ((this.v.my - y) / (2 * this.v.my)) * H];
  punto(x: number, y: number): void {
    const [i, j] = this.px(x, y).map(Math.round);
    if (i >= 0 && j >= 0 && i < W && j < H) this.hay[j * W + i] = 1;
  }
  /** Los puntos sueltos entre sí se unen, salvo que el salto cruce media vista. */
  tramo(a: readonly number[], b: readonly number[]): void {
    const [p, q] = [this.px(a[0], a[1]), this.px(b[0], b[1])], largo = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (!(largo < 4000)) return;
    const n = Math.max(1, Math.ceil(largo * 2));
    for (let k = 0; k <= n; k++) this.punto(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n);
  }
  cerca(i: number, j: number, radio: number): boolean {
    for (let a = -radio; a <= radio; a++) for (let b = -radio; b <= radio; b++) {
      const u = i + a, v = j + b;
      if (u >= 0 && v >= 0 && u < W && v < H && this.hay[v * W + u]) return true;
    }
    return false;
  }
  marcados(): [number, number][] {
    return [...this.hay].flatMap((h, k): [number, number][] => h ? [[k % W, Math.floor(k / W)]] : []);
  }
}

function dibujar(g: Geometria, v: Vista): { lienzo: Lienzo; puntos: number } {
  const lienzo = new Lienzo(v);
  let puntos = 0;
  for (const { puntos: q } of g.ramas) {
    puntos += q.length / 2;
    for (let k = 0; k + 3 < q.length; k += 2) lienzo.tramo([q[k], q[k + 1]], [q[k + 2], q[k + 3]]);
  }
  return { lienzo, puntos };
}

function comparar(nombre: string, pintada: Lienzo, exigida: Lienzo, admitida: Lienzo): void {
  const falta = exigida.marcados().filter(([i, j]) => !pintada.cerca(i, j, 2));
  const sobra = pintada.marcados().filter(([i, j]) => !admitida.cerca(i, j, 2));
  assert(falta.length === 0, `${nombre}: faltan ${falta.length} píxeles, p. ej. ${falta[0]}`);
  assert(sobra.length === 0, `${nombre}: sobran ${sobra.length} píxeles, p. ej. ${sobra[0]}`);
}

type Campo = (x: number, y: number) => number;
/** Los píxeles donde `f` cambia de signo. */
function porSignos(f: Campo, v: Vista): Lienzo {
  const hx = (2 * v.mx) / W, hy = (2 * v.my) / H, lienzo = new Lienzo(v);
  const fila = (j: number) => Array.from({ length: W + 1 }, (_, i) => f(-v.mx + (i + 0.31) * hx, v.my - (j + 0.37) * hy));
  let arriba = fila(0);
  for (let j = 0; j < H; j++) {
    const abajo = fila(j + 1);
    for (let i = 0; i < W; i++) {
      const s = [arriba[i], arriba[i + 1], abajo[i], abajo[i + 1]];
      if (s.every(Number.isFinite) && s.some((x) => x > 0) && s.some((x) => x <= 0)) lienzo.punto(-v.mx + (i + 0.81) * hx, v.my - (j + 0.87) * hy);
    }
    arriba = abajo;
  }
  return lienzo;
}

type Camino = (t: number) => readonly [number, number];
/** Los puntos de la curva. Donde deja de existir se biseca, porque `√` arranca en vertical. */
function porPuntos(c: Camino, [a, b]: readonly [number, number], v: Vista, muestras: number, lienzo = new Lienzo(v)): Lienzo {
  const poner = (t: number): boolean => { const [x, y] = c(t), vale = Number.isFinite(x + y); if (vale) lienzo.punto(x, y); return vale; };
  let previo = a, existia = poner(a + ((b - a) * 0.123) / (muestras + 1));
  for (let k = 1; k <= muestras; k++) {
    const t = a + ((b - a) * (k + 0.123)) / (muestras + 1), existe = poner(t);
    if (existe !== existia) for (let p = previo, q = t, n = 0; n < 50; n++) { const m = (p + q) / 2; if (poner(m) === existia) p = m; else q = m; }
    [previo, existia] = [t, existe];
  }
  return lienzo;
}

/** Un cuarto más de los puntos que gasta hoy cada curva en su peor vista. */
const TOPES: Readonly<Record<string, number>> = {
  "x^2+y^2=25": 650,
  "x(x-1)=0": 50,
  "(x^2+y^2-1)(x^2+y^2-1.1)=0": 900,
  "y(y-0.05x^2)=0": 2550,
  "(y-x^2)(y-x^2-0.2)=0": 5050,
  "x^2-y^2=0": 10050,
  "x^2-y^2=0.001": 950,
  "y^2=x^2(x+1)": 650,
  "y^2=x^3": 500,
  "(x^2+y^2)^2=8(x^2-y^2)": 550,
  "x^3+y^3=3xy": 700,
  "\\sin(xy)=0.5": 14750,
  "\\sin(x^2+y^2)=\\cos(xy)": 16150,
  "\\sin x+\\sin y=1": 18350,
  "(x-3)^2+(y-2)^2=0.01": 100,
  "e^x+e^y=e^{x+y}": 450,
  "|x|+|y|=3": 2600,
  "x^{20}+y^{20}=1": 600,
  "y^5-y=x": 750,
  "\\sin(10x)=\\cos(10y)": 8450,
  "y=\\sin(50x)": 5850,
  "y=\\tan x": 2950,
  "y=\\frac{1}{x-2}": 2600,
  "y=\\frac{\\sin x}{x}": 2850,
  "y=5e^{-100000(x-1.234)^2}": 2600,
  "y=\\sqrt{x-3}": 900,
  "y=\\sqrt[3]{x}": 2550,
  "y=\\lfloor x\\rfloor": 2850,
  "y=x^x": 1300,
  "y=\\ln|x|": 2600,
  "y=\\frac{x^2-1}{x-1}": 2600,
  "y=x\\sin(x^2)": 3900,
  "y=x^2 {x<1}": 2100,
  "y=3-x {-1\\le x\\le 2}": 2100,
  "r=2\\cos(3\\theta)": 1650,
  "r=1+2\\cos\\theta": 550,
  "r=\\frac{6}{1+2\\cos\\theta}": 700,
  "r=\\sin(\\frac{\\theta}{3})": 1050,
  "(3\\cos t, 2\\sin t)": 550,
  "(\\cos(3t), \\sin(2t))": 650,
  "(\\cos^3 t, \\sin^3 t)": 550,
  "(t-\\sin t, 1-\\cos t)": 550,
};
function enTope(ec: string, puntos: number): void {
  assert(puntos <= TOPES[ec], `${ec}: ${puntos} puntos, más de ${TOPES[ec]}`);
}

const vista = (mx: number, my = (mx * H) / W): Vista => ({ mx, my });

describe("Batería de curvas · implícitas", () => {
  // La cuarta casilla da las ramas que se tocan a menos de un píxel: ahí no hay cambio de signo.
  const casos: readonly [string, Campo, readonly number[], (readonly Camino[])?][] = [
    ["x^2+y^2=25", (x, y) => x * x + y * y - 25, [10, 60, 7]],
    ["x(x-1)=0", (x) => x * (x - 1), [10, 3]],
    ["(x^2+y^2-1)(x^2+y^2-1.1)=0", (x, y) => (x * x + y * y - 1) * (x * x + y * y - 1.1), [2, 3]],
    ["y(y-0.05x^2)=0", (x, y) => y * (y - 0.05 * x * x), [4, 12], [(x) => [x, 0], (x) => [x, 0.05 * x * x]]],
    ["(y-x^2)(y-x^2-0.2)=0", (x, y) => (y - x * x) * (y - x * x - 0.2), [2, 4]],
    ["x^2-y^2=0", (x, y) => x * x - y * y, [5, 40]],
    ["x^2-y^2=0.001", (x, y) => x * x - y * y - 0.001, [1, 5]],
    ["y^2=x^2(x+1)", (x, y) => y * y - x * x * (x + 1), [4, 1.5]],
    ["y^2=x^3", (x, y) => y * y - x ** 3, [4, 0.7], [(t) => [t * t, t ** 3]]],
    ["(x^2+y^2)^2=8(x^2-y^2)", (x, y) => (x * x + y * y) ** 2 - 8 * (x * x - y * y), [4, 9]],
    ["x^3+y^3=3xy", (x, y) => x ** 3 + y ** 3 - 3 * x * y, [4, 20]],
    ["\\sin(xy)=0.5", (x, y) => sin(x * y) - 0.5, [8, 4]],
    ["\\sin(x^2+y^2)=\\cos(xy)", (x, y) => sin(x * x + y * y) - cos(x * y), [6]],
    ["\\sin x+\\sin y=1", (x, y) => sin(x) + sin(y) - 1, [20, 7]],
    ["(x-3)^2+(y-2)^2=0.01", (x, y) => (x - 3) ** 2 + (y - 2) ** 2 - 0.01, [10, 5]],
    ["e^x+e^y=e^{x+y}", (x, y) => exp(x) + exp(y) - exp(x + y), [6]],
    ["|x|+|y|=3", (x, y) => abs(x) + abs(y) - 3, [6]],
    ["x^{20}+y^{20}=1", (x, y) => x ** 20 + y ** 20 - 1, [2]],
    ["y^5-y=x", (x, y) => y ** 5 - y - x, [3]],
    ["\\sin(10x)=\\cos(10y)", (x, y) => sin(10 * x) - cos(10 * y), [2]],
  ];
  for (const [ec, f, escalas, ramas = []] of casos) test(ec, () => {
    for (const m of escalas) {
      const v = vista(m), { lienzo, puntos } = dibujar(geometria(ec, v), v), referencia = porSignos(f, v), admitida = porSignos(f, v);
      for (const c of ramas) porPuntos(c, [-m, m], v, 20000, admitida);
      enTope(ec, puntos);
      comparar(`${ec} ±${m}`, lienzo, referencia, admitida);
    }
  });
  test("x²+y²=0 es un punto suelto y x²+y²=−1 no es nada", () => {
    for (const m of [1, 10, 300]) {
      const g = geometria("x^2+y^2=0", vista(m)), nada = geometria("x^2+y^2=-1", vista(m));
      assert(g.ramas.length === 0 && JSON.stringify(g.puntosSueltos) === '[{"punto":{"x":0,"y":0},"hueco":false}]', `±${m}: ${JSON.stringify(g.puntosSueltos)}`);
      assert(nada.ramas.length === 0 && (nada.puntosSueltos?.length ?? 0) === 0, `±${m}`);
    }
  });
});

describe("Batería de curvas · explícitas, a trozos, polares y paramétricas", () => {
  const casos: readonly [string, Camino, readonly [number, number] | null, readonly Vista[]][] = [
    ["y=\\sin(50x)", (x) => [x, sin(50 * x)], null, [vista(1, 2), vista(3, 2)]],
    ["y=\\tan x", (x) => [x, tan(x)], null, [vista(12, 7), vista(2, 40)]],
    ["y=\\frac{1}{x-2}", (x) => [x, 1 / (x - 2)], null, [vista(10, 6), vista(3, 300)]],
    ["y=\\frac{\\sin x}{x}", (x) => [x, sin(x) / x], null, [vista(20, 2)]],
    ["y=5e^{-100000(x-1.234)^2}", (x) => [x, 5 * exp(-1e5 * (x - 1.234) ** 2)], null, [vista(10, 6)]],
    ["y=\\sqrt{x-3}", (x) => [x, sqrt(x - 3)], null, [vista(10, 6), vista(3.01, 0.2)]],
    ["y=\\sqrt[3]{x}", (x) => [x, cbrt(x)], null, [vista(5, 3), vista(0.01, 0.3)]],
    ["y=\\lfloor x\\rfloor", (x) => [x, floor(x)], null, [vista(10, 6)]],
    ["y=x^x", (x) => [x, x > 0 ? x ** x : NaN], null, [vista(3, 4)]],
    ["y=\\ln|x|", (x) => [x, log(abs(x))], null, [vista(6, 4)]],
    ["y=\\frac{x^2-1}{x-1}", (x) => [x, x + 1], null, [vista(6, 6)]],
    ["y=x\\sin(x^2)", (x) => [x, x * sin(x * x)], null, [vista(8, 9)]],
    ["y=x^2 {x<1}", (x) => [x, x < 1 ? x * x : NaN], null, [vista(5, 4), vista(1.5, 2.5)]],
    ["y=3-x {-1\\le x\\le 2}", (x) => [x, x >= -1 && x <= 2 ? 3 - x : NaN], null, [vista(5, 4), vista(1.5, 2.5)]],
    ["r=2\\cos(3\\theta)", (a) => [2 * cos(3 * a) * cos(a), 2 * cos(3 * a) * sin(a)], [0, 2 * PI], [vista(3), vista(0.5)]],
    ["r=1+2\\cos\\theta", (a) => [(1 + 2 * cos(a)) * cos(a), (1 + 2 * cos(a)) * sin(a)], [0, 2 * PI], [vista(4), vista(0.6)]],
    ["r=\\frac{6}{1+2\\cos\\theta}", (a) => [6 * cos(a) / (1 + 2 * cos(a)), 6 * sin(a) / (1 + 2 * cos(a))], [0, 2 * PI], [vista(15)]],
    ["r=\\sin(\\frac{\\theta}{3})", (a) => [sin(a / 3) * cos(a), sin(a / 3) * sin(a)], [0, 6 * PI], [vista(1.5)]],
    ["(3\\cos t, 2\\sin t)", (s) => [3 * cos(s), 2 * sin(s)], [0, 2 * PI], [vista(5), vista(3.2)]],
    ["(\\cos(3t), \\sin(2t))", (s) => [cos(3 * s), sin(2 * s)], [0, 2 * PI], [vista(2)]],
    ["(\\cos^3 t, \\sin^3 t)", (s) => [cos(s) ** 3, sin(s) ** 3], [0, 2 * PI], [vista(1.5), vista(1.02, 0.1)]],
    ["(t-\\sin t, 1-\\cos t)", (s) => [s - sin(s), 1 - cos(s)], [0, 2 * PI], [vista(8)]],
  ];
  for (const [ec, camino, dominio, vistas] of casos) test(ec, () => {
    for (const v of vistas) {
      const { lienzo, puntos } = dibujar(geometria(ec, v), v), referencia = porPuntos(camino, dominio ?? [-v.mx, v.mx], v, 200000);
      enTope(ec, puntos);
      comparar(`${ec} ±${v.mx}`, lienzo, referencia, referencia);
    }
  });
});
