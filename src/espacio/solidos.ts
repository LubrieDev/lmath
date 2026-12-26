import { extremosDeBarrido, mallarBarrido } from "./barridos";
import { compilar3D, normalizar3D } from "./compilar";
import { Constructor } from "./constructor";
import type { Cuerpo3D, Malla, Regular, Vec3 } from "./contratos";
import { cruz, escalar, norma, punto, restar, sumar, unitario } from "./vectores";

export interface Poliedro { readonly vertices: readonly Vec3[]; /** Con la normal hacia fuera. */ readonly caras: readonly (readonly number[])[] }
export interface MallaCuerpo { readonly malla: Malla; readonly aristas: Float32Array }

const AUREO = (1 + Math.sqrt(5)) / 2;
const SIGNOS = [-1, 1] as const;
const ciclicos = (a: number, b: number): Vec3[] => SIGNOS.flatMap((s) => SIGNOS.flatMap((t): Vec3[] => [[0, s * a, t * b], [s * a, t * b, 0], [t * b, 0, s * a]]));
const cubo = SIGNOS.flatMap((x) => SIGNOS.flatMap((y) => SIGNOS.map((z): Vec3 => [x, y, z])));
/** Vértices centrados en el origen y la arista que les corresponde. */
const MODELOS: Readonly<Record<Regular, { readonly vertices: readonly Vec3[]; readonly arista: number }>> = {
  tetraedro: { arista: 2 * Math.SQRT2, vertices: [[0, 0, Math.sqrt(3)], ...[0, 1, 2].map((k): Vec3 => {
    const a = (2 * k / 3 - 0.5) * Math.PI, r = Math.sqrt(8 / 3);
    return [r * Math.cos(a), r * Math.sin(a), -1 / Math.sqrt(3)];
  })] },
  cubo: { arista: 2, vertices: cubo },
  octaedro: { arista: Math.SQRT2, vertices: [0, 1, 2].flatMap((e) => SIGNOS.map((s) => [0, 1, 2].map((i) => i === e ? s : 0) as unknown as Vec3)) },
  dodecaedro: { arista: 2 / AUREO, vertices: [...cubo, ...ciclicos(1 / AUREO, AUREO)] },
  icosaedro: { arista: 2, vertices: ciclicos(1, AUREO) },
};

/** Las caras de un cuerpo convexo: los planos por tres vértices que dejan a los demás a un lado. */
function carasConvexas(vs: readonly Vec3[]): number[][] {
  const centro = escalar(vs.reduce(sumar), 1 / vs.length), vistas = new Map<string, number[]>();
  for (let i = 0; i < vs.length; i++) for (let j = i + 1; j < vs.length; j++) for (let k = j + 1; k < vs.length; k++) {
    let n = unitario(cruz(restar(vs[j], vs[i]), restar(vs[k], vs[i])));
    if (punto(n, restar(vs[i], centro)) < 0) n = escalar(n, -1);
    const alturas = vs.map((v) => punto(n, restar(v, vs[i])));
    if (alturas.some((h) => h > 1e-9)) continue;
    const cara = vs.map((_, q) => q).filter((q) => alturas[q] > -1e-9), u = unitario(restar(vs[cara[0]], escalar(cara.map((q) => vs[q]).reduce(sumar), 1 / cara.length))), w = cruz(n, u);
    vistas.set(cara.join(), cara.sort((a, b) => Math.atan2(punto(vs[a], w), punto(vs[a], u)) - Math.atan2(punto(vs[b], w), punto(vs[b], u))));
  }
  return [...vistas.values()];
}

const areaOrientada = (ps: readonly Vec3[]): Vec3 => ps.reduce<Vec3>((s, p, i) => sumar(s, cruz(restar(p, ps[0]), restar(ps[(i + 1) % ps.length], ps[0]))), [0, 0, 0]);
/** Base, tapa (o cima) y los lados, con la normal hacia fuera también si la base no es convexa. */
function levantar(base: readonly Vec3[], arriba: readonly Vec3[]): Poliedro {
  const n = base.length, i = base.map((_, k) => k), alReves = punto(areaOrientada(base), restar(arriba[0], base[0])) < 0;
  const lados = i.map((k) => arriba.length === 1 ? [k, (k + 1) % n, n] : [k, (k + 1) % n, n + (k + 1) % n, n + k]);
  const caras = [[...i].reverse(), ...(arriba.length === 1 ? [] : [i.map((k) => n + k)]), ...lados];
  return { vertices: [...base, ...arriba], caras: alReves ? caras.map((c) => [...c].reverse()) : caras };
}

const valor = (s: string): number => compilar3D(normalizar3D(s), ["x"])?.(0, 0, 0) ?? NaN;
export function poliedroDe(c: Cuerpo3D): Poliedro | null {
  switch (c.clase) {
    case "prisma": case "troncoPiramide": return levantar(c.base.map((p) => p.en), c.tapa.map((p) => p.en));
    case "piramide": return levantar(c.base.map((p) => p.en), [c.cima.en]);
    case "regular": {
      const { vertices, arista } = MODELOS[c.figura], k = valor(c.arista) / arista, vs = vertices.map((v) => sumar(c.centro.en, escalar(v, k)));
      return { vertices: vs, caras: carasConvexas(vertices) };
    }
    default: return null;
  }
}
export const radioDeEsfera = (c: Extract<Cuerpo3D, { clase: "esfera" }>): number => c.radio !== null ? valor(c.radio) : norma(restar(c.por!.en, c.centro.en));

type DeGiro = Extract<Cuerpo3D, { clase: "cilindro" | "cono" | "tronco" }>;
export function radiosDe({ desde, hasta, radios }: DeGiro): { desde: Vec3; eje: Vec3; alto: number; radios: readonly [number, number] } {
  const d = restar(hasta.en, desde.en);
  return { desde: desde.en, eje: unitario(d), alto: norma(d), radios: [valor(radios[0]), valor(radios[1])] };
}

export const aristasDe = ({ caras }: Poliedro): (readonly [number, number])[] => {
  const vistas = new Map<string, readonly [number, number]>();
  for (const cara of caras) cara.forEach((a, i) => { const b = cara[(i + 1) % cara.length]; vistas.set(a < b ? `${a},${b}` : `${b},${a}`, [a, b]); });
  return [...vistas.values()];
};

/** Corta orejas: vale también para una base que no sea convexa. */
function triangulos(ps: readonly Vec3[]): (readonly [number, number, number])[] {
  const n = areaOrientada(ps), quedan = ps.map((_, i) => i), sale: (readonly [number, number, number])[] = [];
  const giro = (a: number, b: number, c: number): number => punto(n, cruz(restar(ps[b], ps[a]), restar(ps[c], ps[a])));
  while (quedan.length > 3) {
    const oreja = quedan.findIndex((b, i) => {
      const a = quedan[(i + quedan.length - 1) % quedan.length], c = quedan[(i + 1) % quedan.length];
      return giro(a, b, c) > 0 && quedan.every((q) => q === a || q === b || q === c || !(giro(a, b, q) >= 0 && giro(b, c, q) >= 0 && giro(c, a, q) >= 0));
    }), i = Math.max(oreja, 0), m = quedan.length;
    sale.push([quedan[(i + m - 1) % m], quedan[i], quedan[(i + 1) % m]]);
    quedan.splice(i, 1);
  }
  return [...sale, [quedan[0], quedan[1], quedan[2]]];
}

function base(d: Vec3): readonly [Vec3, Vec3] {
  const u = unitario(cruz(Math.abs(d[2]) < 0.9 * norma(d) ? [0, 0, 1] : [0, 1, 0], d));
  return [u, cruz(unitario(d), u)];
}

const tramos = (puntos: readonly (readonly [Vec3, Vec3])[]): Float32Array => new Float32Array(puntos.flatMap(([a, b]) => [...a, ...b, 0]));

export function mallarCuerpo(cuerpo: Cuerpo3D, lados: number): MallaCuerpo {
  if (cuerpo.clase === "barrido") return mallarBarrido(cuerpo, lados);
  const c = new Constructor(), poliedro = poliedroDe(cuerpo);
  if (poliedro) {
    const { vertices: vs, caras } = poliedro;
    for (const cara of caras) {
      const ps = cara.map((i) => vs[i]), n = unitario(areaOrientada(ps)), ids = ps.map((p) => c.vertice(p, n));
      for (const [a, b, d] of triangulos(ps)) c.triangulo(ids[a], ids[b], ids[d]);
    }
    return { malla: c.malla(), aristas: tramos(aristasDe(poliedro).map(([a, b]) => [vs[a], vs[b]])) };
  }
  if (cuerpo.clase === "esfera") {
    const r = radioDeEsfera(cuerpo), alto = lados / 2;
    const en = (i: number, j: number): Vec3 => { const a = 2 * Math.PI * (i % lados) / lados, b = Math.PI * j / alto; return j === 0 ? [0, 0, 1] : j === alto ? [0, 0, -1] : [Math.sin(b) * Math.cos(a), Math.sin(b) * Math.sin(a), Math.cos(b)]; };
    const ids = Array.from({ length: alto + 1 }, (_, j) => Array.from({ length: lados }, (_, i) => c.vertice(sumar(cuerpo.centro.en, escalar(en(i, j), r)), en(i, j))));
    for (let j = 0; j < alto; j++) for (let i = 0; i < lados; i++) {
      const s = (i + 1) % lados;
      if (j > 0) c.triangulo(ids[j][i], ids[j + 1][i], ids[j][s]);
      if (j < alto - 1) c.triangulo(ids[j][s], ids[j + 1][i], ids[j + 1][s]);
    }
    return { malla: c.malla(), aristas: new Float32Array() };
  }
  if (cuerpo.clase !== "cilindro" && cuerpo.clase !== "cono" && cuerpo.clase !== "tronco") return { malla: c.malla(), aristas: new Float32Array() };
  const { desde, hasta } = cuerpo, d = restar(hasta.en, desde.en), alto = norma(d), eje = unitario(d), [u, v] = base(d), [r0, r1] = cuerpo.radios.map(valor);
  const radial = (i: number): Vec3 => { const a = 2 * Math.PI * (i % lados) / lados; return sumar(escalar(u, Math.cos(a)), escalar(v, Math.sin(a))); };
  const bordes: (readonly [Vec3, Vec3])[] = [];
  const abajo = Array.from({ length: lados }, (_, i) => sumar(desde.en, escalar(radial(i), r0))), arriba = Array.from({ length: lados }, (_, i) => sumar(hasta.en, escalar(radial(i), r1)));
  const normal = (i: number): Vec3 => unitario(sumar(escalar(radial(i), alto), escalar(eje, r0 - r1)));
  const pie = abajo.map((p, i) => c.vertice(p, normal(i))), alza = r1 > 0 ? arriba.map((p, i) => c.vertice(p, normal(i))) : null;
  for (let i = 0; i < lados; i++) {
    const s = (i + 1) % lados;
    if (!alza) { c.triangulo(pie[i], pie[s], c.vertice(hasta.en, normal(i + 0.5))); continue; }
    c.triangulo(pie[i], pie[s], alza[i]); c.triangulo(pie[s], alza[s], alza[i]);
  }
  for (const [centro, aro, n, r] of [[desde.en, abajo, escalar(eje, -1), r0], [hasta.en, arriba, eje, r1]] as const) {
    if (r === 0) continue;
    const medio = c.vertice(centro, n), ids = aro.map((p) => c.vertice(p, n));
    ids.forEach((a, i) => { const b = ids[(i + 1) % lados]; if (n === eje) c.triangulo(medio, a, b); else c.triangulo(medio, b, a); });
    aro.forEach((p, i) => bordes.push([p, aro[(i + 1) % lados]]));
  }
  return { malla: c.malla(), aristas: tramos(bordes) };
}

export function extremosDeCuerpo(cuerpo: Cuerpo3D): Vec3[] {
  if (cuerpo.clase === "barrido") return extremosDeBarrido(cuerpo);
  const p = poliedroDe(cuerpo);
  if (p) return [...p.vertices];
  if (cuerpo.clase === "esfera") { const r = radioDeEsfera(cuerpo); return SIGNOS.map((s) => sumar(cuerpo.centro.en, [s * r, s * r, s * r])); }
  if (cuerpo.clase !== "cilindro" && cuerpo.clase !== "cono" && cuerpo.clase !== "tronco") return [];
  const d = unitario(restar(cuerpo.hasta.en, cuerpo.desde.en));
  return ([[cuerpo.desde.en, valor(cuerpo.radios[0])], [cuerpo.hasta.en, valor(cuerpo.radios[1])]] as const).flatMap(([en, r]) =>
    SIGNOS.map((s) => sumar(en, d.map((v) => s * r * Math.sqrt(Math.max(0, 1 - v * v))) as unknown as Vec3)));
}
