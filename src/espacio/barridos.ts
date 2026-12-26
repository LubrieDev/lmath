import { compilar3D } from "./compilar";
import { Constructor } from "./constructor";
import type { Barrido, Malla, Vec3 } from "./contratos";
import { cruz, escalar, finito, norma, punto, restar, unitario } from "./vectores";

/** Lleva el cubo unidad al cuerpo. */
export function puntoDeBarrido({ variables, tramos, cambio }: Barrido): (s: Vec3) => Vec3 {
  const limites = tramos.map((t, i) => t.map((e) => compilar3D(e, i ? variables.slice(0, i) : ["x"])!)), [x, y, z] = cambio.map((c) => compilar3D(c, variables)!);
  return (s) => {
    const v: [number, number, number] = [0, 0, 0];
    for (let e = 0; e < 3; e++) { const a = limites[e][0](...v), b = limites[e][1](...v); v[e] = s[e] <= 0 ? a : s[e] >= 1 ? b : a + (b - a) * s[e]; }
    return [x(...v), y(...v), z(...v)];
  };
}

const LADOS = [0, 1] as const;
/** Una raíz sube en vertical en el borde de su dominio: allí las divisiones se juntan. */
const reparto = (i: number, n: number): number => (1 - Math.cos(Math.PI * i / n)) / 2;
/** Con una vuelta entera, las dos caras del ángulo son la misma y no se ven. */
function daVuelta({ variables, tramos }: Barrido): number {
  const e = variables.indexOf("theta");
  if (e < 0) return -1;
  const [a, b] = tramos[e].map((t) => compilar3D(t, ["x"])?.(0, 0, 0) ?? NaN);
  return Math.abs(b - a - 2 * Math.PI) < 1e-9 ? e : -1;
}

export function mallarBarrido(b: Barrido, lados: number): { malla: Malla; aristas: Float32Array } {
  const c = new Constructor(), en = puntoDeBarrido(b), vuelta = daVuelta(b), angulo = b.variables.map((v) => v === "theta" || v === "polar");
  const paso = (e: number, i: number, n: number): number => angulo[e] ? i / n : reparto(i, n);
  const situar = (e: number, s: number, [p, q]: readonly [number, number], u: number, w: number): Vec3 => { const r: [number, number, number] = [0, 0, 0]; r[e] = s; r[p] = u; r[q] = w; return r; };
  const centro = en([0.47, 0.47, 0.47]), escala = Math.max(...[0, 1, 2, 3, 4, 5, 6, 7].map((k) => norma(restar(en([(k & 1) * 0.98 + 0.01, (k >> 1 & 1) * 0.98 + 0.01, (k >> 2) * 0.98 + 0.01]), centro))));
  const pintadas = new Set<string>();
  for (let e = 0; e < 3; e++) for (const s of LADOS) {
    if (e === vuelta) continue;
    const ejes = [0, 1, 2].filter((k) => k !== e) as [number, number], cuantos = ejes.map((k) => angulo[k] ? lados : Math.round(lados / 2));
    const puntos = Array.from({ length: cuantos[0] + 1 }, (_, i) => Array.from({ length: cuantos[1] + 1 }, (_, j) => en(situar(e, s, ejes, paso(ejes[0], i, cuantos[0]), paso(ejes[1], j, cuantos[1])))));
    let area = 0;
    for (let i = 0; i < cuantos[0]; i++) for (let j = 0; j < cuantos[1]; j++) { const a = norma(cruz(restar(puntos[i + 1][j], puntos[i][j]), restar(puntos[i][j + 1], puntos[i][j]))); if (Number.isFinite(a)) area += a; }
    if (area < 1e-7 * escala * escala) continue;
    pintadas.add(`${e}${s}`);
    // Hacia fuera es hacia donde se aleja del cuerpo la variable que la cara deja quieta.
    const salida = (i: number, j: number): number => {
      const [u, w] = [paso(ejes[0], i + 0.5, cuantos[0]), paso(ejes[1], j + 0.5, cuantos[1])], h = 1e-3;
      const p = en(situar(e, s, ejes, u, w)), fuera = restar(p, en(situar(e, s ? 1 - h : h, ejes, u, w)));
      return punto(cruz(restar(en(situar(e, s, ejes, u + h, w)), p), restar(en(situar(e, s, ejes, u, w + h)), p)), fuera);
    };
    let voto = 0;
    for (const i of [0.2, 0.45, 0.7]) for (const j of [0.2, 0.45, 0.7]) voto += Math.sign(salida(i * cuantos[0], j * cuantos[1]));
    const signo = voto < 0 ? -1 : 1, h = 1e-4;
    const normal = (i: number, j: number): Vec3 => {
      const [u, w] = [paso(ejes[0], i, cuantos[0]), paso(ejes[1], j, cuantos[1])];
      // En un polo, en la punta o donde la curva cruza el eje la derivada se anula: la normal es la de al lado.
      for (const aire of [0, 2e-3, 2e-2]) {
        const q = (v: number): number => Math.min(1 - aire - h, Math.max(aire + h, v)), a = q(u + aire), d = q(w);
        const n = cruz(restar(en(situar(e, s, ejes, a + h, d)), en(situar(e, s, ejes, a - h, d))), restar(en(situar(e, s, ejes, a, d + h)), en(situar(e, s, ejes, a, d - h))));
        if (finito(n) && norma(n) > 1e-13 * escala * escala) return escalar(unitario(n), signo);
      }
      return [0, 0, 1];
    };
    const ids = puntos.map((fila, i) => fila.map((p, j) => c.vertice(p, normal(i, j))));
    for (let i = 0; i < cuantos[0]; i++) for (let j = 0; j < cuantos[1]; j++) {
      const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]] as const;
      if (q.some(([a, d]) => !finito(puntos[a][d]))) continue;
      const [a, d, f, g] = q.map(([k, l]) => ids[k][l]);
      if (signo > 0) { c.triangulo(a, d, f); c.triangulo(a, f, g); } else { c.triangulo(a, f, d); c.triangulo(a, g, f); }
    }
  }
  const aristas: number[] = [], vistas: Vec3[] = [];
  for (const [e, p, q] of [[0, 1, 2], [1, 0, 2], [2, 0, 1]] as const) for (const s of LADOS) for (const t of LADOS) {
    if (p === vuelta || q === vuelta || !pintadas.has(`${p}${s}`) && !pintadas.has(`${q}${t}`)) continue;
    const linea = Array.from({ length: lados + 1 }, (_, i) => en(situar(e, paso(e, i, lados), [p, q], s, t)));
    if (linea.some((v) => !finito(v)) || linea.slice(1).reduce((l, v, i) => l + norma(restar(v, linea[i])), 0) < 1e-6 * escala) continue;
    const medio = linea[Math.round(lados * 0.37)];
    if (vistas.some((v) => norma(restar(v, medio)) < 1e-7 * escala)) continue;
    vistas.push(medio);
    linea.slice(1).forEach((v, i) => aristas.push(...linea[i], ...v, 0));
  }
  return { malla: c.malla(), aristas: new Float32Array(aristas) };
}

/** Lo que se aleja más de estas veces del grueso del cuerpo es la espiga de un polo y no decide la caja. */
const VUELO = 20;
export function extremosDeBarrido(b: Barrido): Vec3[] {
  const { posiciones: p } = mallarBarrido(b, 24).malla;
  const puntos = Array.from({ length: p.length / 3 }, (_, i): Vec3 => [p[3 * i], p[3 * i + 1], p[3 * i + 2]]).filter(finito);
  const topes = [0, 1, 2].map((e) => {
    const v = puntos.map((q) => q[e]).sort((x, y) => x - y), bajo = v[Math.floor(v.length * 0.1)], alto = v[Math.ceil(v.length * 0.9) - 1];
    return [bajo - VUELO * (alto - bajo), alto + VUELO * (alto - bajo)];
  });
  const cerca = puntos.filter((q) => q.every((x, e) => x >= topes[e][0] && x <= topes[e][1]));
  return cerca.length > puntos.length / 2 ? cerca : puntos;
}

/** Lo que gira: las curvas del recinto en el plano `z = 0`, y la recta alrededor de la que lo hace. */
export function generatrices({ calculo: c }: Barrido, caja: readonly (readonly [number, number])[], n: number): { curvas: Vec3[][]; eje: [Vec3, Vec3] } | null {
  if (c.clase !== "revolucion") return null;
  const [a, b] = c.rango.map((s) => compilar3D(s, ["x"])!(0, 0, 0)), k = compilar3D(c.eje.valor, ["x"])!(0, 0, 0), dos = (p: number, q: number): Vec3 => c.variable === "x" ? [p, q, 0] : [q, p, 0];
  const curvas = c.funciones.slice(0, c.sola ? 1 : 2).map((f) => { const F = compilar3D(f, [c.variable])!; return Array.from({ length: n + 1 }, (_, i) => { const v = a + (b - a) * reparto(i, n); return dos(v, F(v, 0, 0)); }).filter(finito); });
  const e = c.eje.letra === "y" ? 0 : 1, aire = 0.04 * (caja[e][1] - caja[e][0]), extremo = (t: number): Vec3 => e === 0 ? [t, k, 0] : [k, t, 0];
  return { curvas, eje: [extremo(caja[e][0] + aire), extremo(caja[e][1] - aire)] };
}
