import { assert as afirmar, describe, igual, test } from "../runner";
import { evaluar } from "../../src/expresiones/evaluar";
import { calcularTensor } from "../../src/tensores/calculo";
import { Geometria, type Campo, lugar, todos } from "../../src/tensores/campo";
import { type RenglonTensor, type VistaTensor, esVistaTensor } from "../../src/tensores/contratos";
import { Escalares } from "../../src/tensores/escalares";
import { leerElemento } from "../../src/tensores/lector";

const assert = (c: boolean, que = "no se cumple"): void => afirmar(c, que);
const ver = (...ls: string[]): VistaTensor => { const v = calcularTensor(ls.join("\n")); assert(esVistaTensor(JSON.parse(JSON.stringify(v)))); return v; };
const di = (r: RenglonTensor): string => r.falla ? `!${r.falla.codigo}${r.falla.dato ? ` ${r.falla.dato}` : ""}` : r.comprueba ?? (r.nula ? "0" : r.matriz ? r.matriz.replace("\\begin{pmatrix}", "").replace("\\end{pmatrix}", "").replace(/\\\\\[4pt\]/g, " ; ") : r.componentes.map((c) => (c.tex ? `${c.tex}=${c.valor}` : c.valor)).join(" | "));
const ultima = (...ls: string[]): string => { const { renglones } = ver(...ls); return di(renglones[renglones.length - 1]); };

const ESFERA = ["coords: \\theta, \\phi", "ds^2 = R^2 d\\theta^2 + R^2 \\sin^2\\theta d\\phi^2"], POLARES = ["coords: r, \\theta", "ds^2 = dr^2 + r^2 d\\theta^2"];
const SCHWARZSCHILD = ["coords: t, r, \\theta, \\phi", "ds^2 = -(1-2M/r) dt^2 + dr^2/(1-2M/r) + r^2(d\\theta^2 + \\sin^2\\theta d\\phi^2)"];
const KERR = "-(1-2M r/(r^2+a^2\\cos^2\\theta)) dt^2 - 4M a r\\sin^2\\theta/(r^2+a^2\\cos^2\\theta) dt d\\phi + (r^2+a^2\\cos^2\\theta)/(r^2-2M r+a^2) dr^2 + (r^2+a^2\\cos^2\\theta) d\\theta^2 + (r^2+a^2+2M a^2 r\\sin^2\\theta/(r^2+a^2\\cos^2\\theta))\\sin^2\\theta d\\phi^2";

/** Christoffel y Riemann solo con números: la métrica evaluada en puntos vecinos, sin derivar ni simplificar nada. */
function porDiferencias(g: (x: number[]) => number[][], x: number[]): { G: number[][][]; R: (r: number, s: number, m: number, n: number) => number } {
  const n = x.length, mueve = (y: number[], k: number, h: number): number[] => y.map((v, i) => (i === k ? v + h : v));
  const inversa = (m: number[][]): number[][] => {
    const a = m.map((f, i) => [...f, ...f.map((_, j) => (i === j ? 1 : 0))]);
    for (let c = 0; c < n; c++) {
      let p = c; for (let f = c; f < n; f++) if (Math.abs(a[f][c]) > Math.abs(a[p][c])) p = f;
      [a[c], a[p]] = [a[p], a[c]];
      const v = a[c][c]; a[c] = a[c].map((y) => y / v);
      for (let f = 0; f < n; f++) if (f !== c) { const k = a[f][c]; a[f] = a[f].map((y, j) => y - k * a[c][j]); }
    }
    return a.map((f) => f.slice(n));
  };
  const cinco = (f: (h: number) => number, h: number): number => (f(-2 * h) - 8 * f(-h) + 8 * f(h) - f(2 * h)) / (12 * h);
  const Gde = (y: number[]): number[][][] => {
    const gi = inversa(g(y)), d = y.map((_, k) => { const vs = [-2, -1, 1, 2].map((q) => g(mueve(y, k, q * 1e-3))); return y.map((__, i) => y.map((___, j) => (vs[0][i][j] - 8 * vs[1][i][j] + 8 * vs[2][i][j] - vs[3][i][j]) / 12e-3)); });
    return y.map((_, k) => y.map((__, i) => y.map((___, j) => gi[k].reduce((s, v, l) => s + 0.5 * v * (d[i][l][j] + d[j][l][i] - d[l][i][j]), 0))));
  };
  const G = Gde(x);
  return { G, R: (r, s, m, q) => cinco((h) => Gde(mueve(x, m, h))[r][q][s], 2e-3) - cinco((h) => Gde(mueve(x, q, h))[r][m][s], 2e-3) + G.reduce((t, _, l) => t + G[r][m][l] * G[l][q][s] - G[r][q][l] * G[l][m][s], 0) };
}
function contrasta(nombre: string, coords: string[], elemento: string, en: Record<string, number>): void {
  const K = new Escalares(coords, []), filas = leerElemento(K, elemento), geo = Geometria.de(K, filas), n = coords.length, valor = (c: Campo, v: number[]): number => evaluar(c.xs[lugar(n, v)], en);
  const { G, R } = porDiferencias((x) => filas.map((f) => f.map((e) => evaluar(e, { ...en, ...Object.fromEntries(coords.map((c, i) => [c, x[i]])) }))), coords.map((c) => en[c]));
  for (const [k, i, j] of todos(n, 3)) { const a = valor(geo.christoffel(), [k, i, j]); assert(Math.abs(a - G[k][i][j]) < 1e-7 * Math.max(1, Math.abs(a)), `${nombre} Γ ${k}${i}${j}: ${a} ≠ ${G[k][i][j]}`); }
  for (const [r, s, m, q] of todos(n, 4)) { const a = valor(geo.riemann(), [r, s, m, q]), b = R(r, s, m, q); assert(Math.abs(a - b) < 1e-5 * Math.max(1, Math.abs(a)), `${nombre} R ${r}${s}${m}${q}: ${a} ≠ ${b}`); }
}

describe("tensores", () => {
  test("la conexión y la curvatura coinciden con diferencias finitas de la métrica", () => {
    contrasta("esfera", ["theta", "phi"], "R^2 d\\theta^2 + R^2\\sin^2\\theta d\\phi^2", { theta: 0.8, phi: 0.3, R: 1.7 });
    contrasta("no diagonal", ["x", "y"], "(1+x^2) dx^2 + 2 x y dx dy + (2+y^2+x^2 y^2) dy^2", { x: 0.7, y: -0.4 });
    contrasta("exponencial", ["x", "y", "z"], "e^{2y} dx^2 + (1+z^2) dy^2 + 2 z dy dz + 3\\cosh^2(x) dz^2", { x: 0.3, y: 0.2, z: 0.6 });
    contrasta("Kerr", ["t", "r", "theta", "phi"], KERR, { t: 0.1, r: 3.1, theta: 0.8, phi: 0.4, M: 0.7, a: 0.45 });
  });
  test("polares: el plano es plano", () => {
    igual(ultima(...POLARES, "christoffel"), "\\Gamma^{r}{}_{\\theta \\theta}=-r | \\Gamma^{\\theta}{}_{r \\theta}=\\Gamma^{\\theta}{}_{\\theta r}=\\frac{1}{r}");
    igual(ultima(...POLARES, "riemann"), "0"); igual(ultima(...POLARES, "volume"), "\\left|r\\right|");
  });
  test("esfera de radio R", () => {
    igual(ultima(...ESFERA, "scalar"), "\\frac{2}{R^{2}}"); igual(ultima(...ESFERA, "ricci"), "1&0 ; 0&\\sin^{2} \\theta"); igual(ultima(...ESFERA, "einstein"), "0"); igual(ultima(...ESFERA, "kretschmann"), "\\frac{4}{R^{4}}");
    igual(ultima(...ESFERA, "geodesics"), "\\ddot{\\theta}=\\dot{\\phi}^{2}\\cos \\theta\\,\\sin \\theta | \\ddot{\\phi}=-2\\dot{\\theta}\\dot{\\phi}\\cot \\theta");
    igual(ultima("coords: \\theta, \\phi", "embed: x = R\\sin\\theta\\cos\\phi, y = R\\sin\\theta\\sin\\phi, z = R\\cos\\theta"), "R^{2}&0 ; 0&R^{2}\\sin^{2} \\theta");
  });
  test("plano hiperbólico: curvatura −2", () => igual(ultima("coords: x, y", "metric: diag(1/y^2, 1/y^2)", "scalar"), "-2"));
  test("Schwarzschild: vacío, 48M²/r⁶ y Weyl sin traza", () => {
    igual(ultima(...SCHWARZSCHILD, "ricci"), "0"); igual(ultima(...SCHWARZSCHILD, "kretschmann"), "\\frac{48M^{2}}{r^{6}}"); igual(ultima(...SCHWARZSCHILD, "check g^{ik}C_{ijkl} = 0"), "cierto"); igual(ultima(...SCHWARZSCHILD, "check C_{ijkl} = R_{ijkl}"), "cierto");
  });
  test("Kerr: Ricci nulo demostrado, no solo numérico", () => igual(ultima("coords: t, r, \\theta, \\phi", `ds^2 = ${KERR}`, "ricci"), "0"));
  test("FLRW con a(t) sin fórmula", () => {
    const F = ["functions: a(t)", "coords: t, r, \\theta, \\phi", "metric: diag(-1, a(t)^2/(1-k r^2), a(t)^2 r^2, a(t)^2 r^2 \\sin^2\\theta)"];
    igual(ultima(...F, "scalar"), "\\frac{6\\left(a{a''}+{a'}^{2}+k\\right)}{a^{2}}"); igual(ultima(...F, "weyl"), "0"); igual(ultima(...F, "check \\nabla_i G^{ij} = 0"), "cierto");
  });
  test("identidades: métrica constante, Bianchi y conmutador", () => {
    const T = ["coords: u, v", "ds^2 = (2+\\cos u)^2 dv^2 + du^2 + 2 v du dv"];
    igual(ultima(...T, "check \\nabla_k g_{ij} = 0"), "cierto"); igual(ultima(...T, "check R_{ijkl} + R_{iklj} + R_{iljk} = 0"), "cierto"); igual(ultima(...T, "check \\nabla_i R^i_j = \\frac{1}{2}\\partial_j R"), "cierto");
    igual(ultima(...T, "w^i = (u v, u^2)", "check \\nabla_i \\nabla_j w^k - \\nabla_j \\nabla_i w^k = R^k_{lij} w^l"), "cierto"); igual(ultima(...T, "w^i = (u v, u^2)", "check \\nabla_i \\nabla_j w^k = \\nabla_j \\nabla_i w^k"), "falso");
  });
  test("subir, bajar, contraer, simetrizar y fijar una componente", () => {
    const P = [...POLARES, "v^i = (r, 1)"];
    igual(ultima(...P, "v_i"), "i=r=r | i=\\theta=r^{2}"); igual(ultima(...P, "v_i v^i"), "2r^{2}"); igual(ultima(...P, "v^{\\theta}"), "1"); igual(ultima(...P, "\\nabla_i v^i"), "2"); igual(ultima(...P, "\\delta^i_i"), "2");
    const Q = ["coords: x, y", "metric: diag(1,1)", "T_{ij} = [1 2; 4 3]"];
    igual(ultima(...Q, "T_{(ij)}"), "1&3 ; 3&3"); igual(ultima(...Q, "T_{[ij]}"), "0&-1 ; 1&0"); igual(ultima(...Q, "T^i_i"), "4"); igual(ultima(...Q, "S_{ij} = T_{ji}"), "1&4 ; 2&3");
  });
  test("cambio de coordenadas: ida, y lo escalar no cambia", () => {
    const C = ["coords: x, y", "metric: diag(1,1)", "v^i = (x, y)", "change r, \\theta: x = r\\cos\\theta, y = r\\sin\\theta"];
    igual(di(ver(...C).renglones[2]), "1&0 ; 0&r^{2}"); igual(ultima(...C), "v^{r}=r"); igual(ultima(...C, "v_i v^i"), "r^{2}"); igual(ultima(...C, "\\nabla_i v^i"), "2"); igual(ultima(...C, "scalar"), "0");
  });
  test("lo mal escrito se explica", () => {
    const Q = ["coords: x, y", "metric: diag(1,1)", "v^i = (x, y)"];
    igual(ultima("metric: diag(1)"), "!sinCoordenadas"); igual(ultima("coords: x, y", "ricci"), "!sinMetrica"); igual(ultima("coords: x, y", "metric: [1 2; 3 4]"), "!noSimetrica"); igual(ultima("coords: x, y", "metric: [1 1; 1 1]"), "!degenerada");
    igual(ultima("coords: x, y", "metric: diag(1,1,1)"), "!formaMetrica"); igual(ultima("coords: x, y", "ds^2 = dx^2 + dy^2 + dx"), "!formaMetrica"); igual(ultima("coords: x, y", "ds^2 = dx^2 + dz^2"), "!formaMetrica"); igual(ultima("coords: a,b,c,d,f"), "!dimension 4");
    igual(ultima(...Q, "v_i v_i"), "!repetido i"); igual(ultima(...Q, "v^i v_i v^i"), "!repetido i"); igual(ultima(...Q, "v^i + v_i"), "!libres i"); igual(ultima(...Q, "T_{ij}"), "!desconocido T"); igual(ultima(...Q, "w_i w_i"), "!desconocido w"); igual(ultima(...Q, "w^i"), "!desconocido w"); igual(ultima(...Q, "r_s x^n"), "r_{s}x^{n}"); igual(ultima(...Q, "v_{ij}"), "!indices v"); igual(ultima(...Q, "christofel"), "!desconocido christofel"); igual(ultima(...Q, "g_{ij} = [1 0; 0 1]"), "!reservado g"); igual(ultima(...Q, "weyl"), "!pocas 3");
  });
});
