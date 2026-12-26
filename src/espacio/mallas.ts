import { Constructor, pendiente } from "./constructor";
import type { Eje, Malla, Rango, Vec3 } from "./contratos";
import { mallarImplicita } from "./implicita";
import { potenciaDeDos, triangular } from "./refinado";
import { cruz, escalar, finito, norma, restar, sumar, unitario } from "./vectores";

export { mallarImplicita };

type Funcion2 = (a: number, b: number) => number;

export const EJES_DE: readonly (readonly [Eje, Eje])[] = [[1, 2], [0, 2], [0, 1]];

/** Coloca `(a, b)` y la altura en sus ejes: con `eje = 2` es el `(x, y, z)` de siempre. */
export function situar(eje: Eje, a: number, b: number, h: number): Vec3 {
  const p = [0, 0, 0];
  p[EJES_DE[eje][0]] = a; p[EJES_DE[eje][1]] = b; p[eje] = h;
  return [p[0], p[1], p[2]];
}

/** ¿Persiste el salto entre dos muestras al acercarse? Distingue un escalón de una pendiente fuerte. */
function salta(f: (t: number) => number, a: number, b: number, fa: number, fb: number): boolean {
  const inicial = Math.abs(fb - fa);
  for (let i = 0; i < 14; i++) {
    const m = (a + b) / 2, fm = f(m);
    if (!Number.isFinite(fm)) return true;
    if (Math.abs(fm - fa) > Math.abs(fb - fm)) { b = m; fb = fm; } else { a = m; fa = fm; }
  }
  return Math.abs(fb - fa) > 0.3 * inicial;
}

/** Error de una arista, en partes del tamaño de la caja: por debajo de un cuarto de píxel. */
const TOLERANCIA = 0.0012;

export const completar = <T>(g: Generator<void, T>): T => { for (;;) { const r = g.next(); if (r.done) return r.value; } };

/**
 * La superficie `eje = f(a, b)`, más fina donde se curva. El borde del dominio se busca dentro de cada
 * celda, para que una semiesfera no acabe en dientes de sierra, y los saltos no se unen con una pared.
 */
export function* mallarExplicita(f: Funcion2, eje: Eje, rangoA: Rango, rangoB: Rango, altura: Rango, n: number, finura = 1): Generator<void, Malla> {
  const c = new Constructor(), lado = potenciaDeDos(n), m = lado + 1;
  const da = (rangoA[1] - rangoA[0]) / lado, db = (rangoB[1] - rangoB[0]) / lado;
  const alto = altura[1] - altura[0], tope = 20 * alto;
  const acotar = (h: number): number => Math.max(altura[0] - tope, Math.min(altura[1] + tope, h));
  const poner = (a: number, b: number, h: number): number => {
    const fa = pendiente((t) => f(t, b), a, da * 0.01), fb = pendiente((t) => f(a, t), b, db * 0.01);
    return c.vertice(situar(eje, a, b, acotar(h)), unitario(situar(eje, -fa, -fb, 1)));
  };
  const valores = new Float64Array(m * m), ids = new Int32Array(m * m).fill(-1);
  const enA = (i: number): number => rangoA[0] + i * da, enB = (j: number): number => rangoB[0] + j * db;
  /** Un hueco de un solo punto se rellena si por todos los lados se llega a la misma altura. */
  const limite = (a: number, b: number): number => {
    const vs = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7]].map(([x, y]) => f(a + x * 1e-4 * da, b + y * 1e-4 * db));
    return vs.every(Number.isFinite) && Math.max(...vs) - Math.min(...vs) < 1e-3 * alto ? vs.reduce((s, v) => s + v, 0) / vs.length : NaN;
  };
  for (let j = 0; j < m; j++) {
    for (let i = 0; i < m; i++) { const v = f(enA(i), enB(j)); valores[i + m * j] = Number.isFinite(v) ? acotar(v) : limite(enA(i), enB(j)); }
    if (j % 16 === 15) yield;
  }
  const lejos = (v: number): number => v > altura[1] ? 1 : v < altura[0] ? -1 : 0;
  const indices = triangular(lado, (a, b, medio) => {
    const va = valores[a], vb = valores[b], vm = valores[medio], finitos = Number(Number.isFinite(va)) + Number(Number.isFinite(vb)) + Number(Number.isFinite(vm));
    if (finitos < 3) return finitos === 0 ? 0 : Infinity;
    return lejos(va) && lejos(va) === lejos(vb) && lejos(va) === lejos(vm) ? 0 : Math.abs((va + vb) / 2 - vm);
  }, TOLERANCIA * alto / finura);
  yield;
  const id = (k: number): number => {
    if (ids[k] < 0) ids[k] = poner(enA(k % m), enB(Math.floor(k / m)), valores[k]);
    return ids[k];
  };
  const continua = (p: number, q: number): boolean => {
    const a0 = enA(p % m), b0 = enB(Math.floor(p / m)), a1 = enA(q % m), b1 = enB(Math.floor(q / m));
    return !salta((t) => f(a0 + (a1 - a0) * t, b0 + (b1 - b0) * t), 0, 1, valores[p], valores[q]);
  };
  const frontera = (dentro: number, fuera: number): number => {
    const a0 = enA(dentro % m), b0 = enB(Math.floor(dentro / m)), a1 = enA(fuera % m), b1 = enB(Math.floor(fuera / m));
    let lo = 0, hi = 1, h = valores[dentro];
    for (let i = 0; i < 20; i++) {
      const t = (lo + hi) / 2, v = f(a0 + (a1 - a0) * t, b0 + (b1 - b0) * t);
      if (Number.isFinite(v)) { lo = t; h = v; } else hi = t;
    }
    return poner(a0 + (a1 - a0) * lo, b0 + (b1 - b0) * lo, h);
  };
  /** En un punto suelto sin valor (y sin límite) cada dirección lleva a una altura distinta. */
  const agujero = (k: number): boolean => {
    const i = k % m, j = Math.floor(k / m);
    if (i === 0 || j === 0 || i === lado || j === lado) return false;
    return [k - 1, k + 1, k - m, k + m].every((q) => Number.isFinite(valores[q]));
  };
  const cercanos = (p: number, q: number): boolean => Math.abs(p % m - q % m) <= 1 && Math.abs(Math.floor(p / m) - Math.floor(q / m)) <= 1;
  const bordes = new Map<number, number>();
  for (let t = 0; t < indices.length; t += 3) {
    if (t % 6000 === 5997) yield;
    const tres = [indices[t], indices[t + 1], indices[t + 2]], h = tres.map((k) => valores[k]), validas = h.filter(Number.isFinite);
    if (validas.length === 0 || validas.every((v) => v > altura[1]) || validas.every((v) => v < altura[0])) continue;
    if (Math.max(...validas) - Math.min(...validas) > 0.02 * alto && cercanos(tres[0], tres[2]) &&
      tres.some((p, q) => Number.isFinite(h[q]) && Number.isFinite(h[(q + 1) % 3]) && !continua(p, tres[(q + 1) % 3]))) continue;
    if (validas.length === 3) { c.triangulo(id(tres[0]), id(tres[1]), id(tres[2])); continue; }
    if (tres.some((k) => !Number.isFinite(valores[k]) && agujero(k))) continue;
    const poligono: number[] = [];
    tres.forEach((p, q) => {
      const s = tres[(q + 1) % 3], vp = Number.isFinite(h[q]), vs = Number.isFinite(h[(q + 1) % 3]);
      if (vp) poligono.push(id(p));
      if (vp === vs) return;
      const [d, u] = vp ? [p, s] : [s, p], clave = d * m * m + u, previo = bordes.get(clave), nuevo = previo ?? frontera(d, u);
      bordes.set(clave, nuevo);
      poligono.push(nuevo);
    });
    for (let q = 1; q < poligono.length - 1; q++) c.triangulo(poligono[0], poligono[q], poligono[q + 1]);
  }
  return c.malla();
}

export const DIVISIONES_PARAMETRICA = 24;

export function* mallarParametrica(r: (u: number, v: number) => Vec3, ru: Rango, rv: Rango, n: number, finura = 1): Generator<void, Malla> {
  const c = new Constructor(), lado = potenciaDeDos(n), m = lado + 1;
  const du = (ru[1] - ru[0]) / lado, dv = (rv[1] - rv[0]) / lado;
  const normal = (u: number, v: number): Vec3 => {
    const hu = du * 0.01, hv = dv * 0.01;
    return cruz(restar(r(u + hu, v), r(u - hu, v)), restar(r(u, v + hv), r(u, v - hv)));
  };
  const puntos = new Float64Array(3 * m * m), min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let j = 0; j < m; j++) {
    for (let i = 0; i < m; i++) {
      const p = r(ru[0] + i * du, rv[0] + j * dv), vale = finito(p);
      for (let e = 0; e < 3; e++) {
        puntos[3 * (i + m * j) + e] = vale ? p[e] : NaN;
        if (vale) { min[e] = Math.min(min[e], p[e]); max[e] = Math.max(max[e], p[e]); }
      }
    }
    if (j % 16 === 15) yield;
  }
  const grande = Math.max(...max.map((v, e) => v - min[e])) || 1, junto = (p: number, q: number): boolean =>
    [0, 1, 2].every((e) => Math.abs(puntos[3 * p + e] - puntos[3 * q + e]) < 1e-9 * grande);
  const cerrada = { a: true, b: true };
  for (let i = 0; i < m; i++) { cerrada.a &&= junto(i * m, i * m + lado); cerrada.b &&= junto(i, lado * m + i); }
  const indices = triangular(lado, (a, b, medio) => {
    let d = 0;
    for (let e = 0; e < 3; e++) d = Math.max(d, Math.abs((puntos[3 * a + e] + puntos[3 * b + e]) / 2 - puntos[3 * medio + e]));
    return Number.isNaN(d) ? Infinity : d;
  }, TOLERANCIA * grande / finura, cerrada);
  yield;
  const ids = new Int32Array(m * m).fill(-1);
  const id = (k: number): number => {
    if (ids[k] >= 0) return ids[k];
    const i = k % m, j = Math.floor(k / m), u = ru[0] + i * du, v = rv[0] + j * dv, p: Vec3 = [puntos[3 * k], puntos[3 * k + 1], puntos[3 * k + 2]];
    let nn = normal(u, v);
    // En un polo (la punta de una esfera) una de las tangentes se anula: vale la normal de al lado.
    if (!finito(nn) || norma(nn) < 1e-6 * Math.abs(du * dv) * 1e-4 * (1 + norma(p)))
      nn = normal(u + (i > lado / 2 ? -du : du) * 0.2, v + (j > lado / 2 ? -dv : dv) * 0.2);
    return ids[k] = c.vertice(p, unitario(nn), i * DIVISIONES_PARAMETRICA / lado, j * DIVISIONES_PARAMETRICA / lado);
  };
  for (let t = 0; t < indices.length; t += 3) {
    const tres = [indices[t], indices[t + 1], indices[t + 2]];
    if (tres.every((k) => !Number.isNaN(puntos[3 * k]))) c.triangulo(id(tres[0]), id(tres[1]), id(tres[2]));
  }
  return c.malla();
}

export const mallaExplicita = (...a: Parameters<typeof mallarExplicita>): Malla => completar(mallarExplicita(...a));
export const mallaParametrica = (...a: Parameters<typeof mallarParametrica>): Malla => completar(mallarParametrica(...a));
export const mallaImplicita = (...a: Parameters<typeof mallarImplicita>): Malla => completar(mallarImplicita(...a));

/** Tramos `[a, b, longitud]` de una curva, siete números por tramo y partida donde no está definida. */
export function tramosDeCurva(r: (t: number) => Vec3, rango: Rango, n: number): Float32Array {
  const datos: number[] = [];
  let previo: Vec3 | null = null, largo = 0;
  for (let i = 0; i <= n; i++) {
    const p = r(rango[0] + (rango[1] - rango[0]) * i / n);
    const actual = finito(p) ? p : null;
    if (previo && actual) { datos.push(...previo, ...actual, largo); largo += norma(restar(actual, previo)); }
    previo = actual;
  }
  return new Float32Array(datos);
}

/** Punta de flecha en el espacio de pantalla del bloque (ya escalado): un cono con su tapa. */
export function cono(punta: Vec3, direccion: Vec3, largo: number, radio: number): Malla {
  const c = new Constructor(), d = unitario(direccion);
  const u = unitario(cruz(d, Math.abs(d[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])), v = cruz(d, u);
  const base = restar(punta, escalar(d, largo)), LADOS = 28;
  const radial = (i: number): Vec3 => {
    const a = 2 * Math.PI * i / LADOS;
    return sumar(escalar(u, Math.cos(a)), escalar(v, Math.sin(a)));
  };
  const centro = c.vertice(base, escalar(d, -1));
  for (let i = 0; i < LADOS; i++) {
    const a = radial(i), b = radial(i + 1), lado = (r: Vec3): Vec3 => unitario(sumar(r, escalar(d, radio / largo)));
    const pa = sumar(base, escalar(a, radio)), pb = sumar(base, escalar(b, radio));
    c.triangulo(c.vertice(pa, lado(a)), c.vertice(pb, lado(b)), c.vertice(punta, lado(radial(i + 0.5))));
    c.triangulo(centro, c.vertice(pb, escalar(d, -1)), c.vertice(pa, escalar(d, -1)));
  }
  return c.malla();
}

export function cortarRayo(malla: Malla, origen: Vec3, dir: Vec3, dentro: (p: Vec3) => boolean): number | null {
  const { posiciones: p, indices: ix } = malla;
  let mejor = Infinity;
  for (let i = 0; i < ix.length; i += 3) {
    const a = 3 * ix[i], b = 3 * ix[i + 1], c = 3 * ix[i + 2];
    const e1x = p[b] - p[a], e1y = p[b + 1] - p[a + 1], e1z = p[b + 2] - p[a + 2];
    const e2x = p[c] - p[a], e2y = p[c + 1] - p[a + 1], e2z = p[c + 2] - p[a + 2];
    const qx = dir[1] * e2z - dir[2] * e2y, qy = dir[2] * e2x - dir[0] * e2z, qz = dir[0] * e2y - dir[1] * e2x;
    const det = e1x * qx + e1y * qy + e1z * qz;
    if (det === 0) continue;
    const sx = origen[0] - p[a], sy = origen[1] - p[a + 1], sz = origen[2] - p[a + 2];
    const u = (sx * qx + sy * qy + sz * qz) / det;
    if (u < 0 || u > 1) continue;
    const rx = sy * e1z - sz * e1y, ry = sz * e1x - sx * e1z, rz = sx * e1y - sy * e1x;
    const v = (dir[0] * rx + dir[1] * ry + dir[2] * rz) / det;
    if (v < 0 || u + v > 1) continue;
    const t = (e2x * rx + e2y * ry + e2z * rz) / det;
    if (t > 0 && t < mejor && dentro(sumar(origen, escalar(dir, t)))) mejor = t;
  }
  return mejor < Infinity ? mejor : null;
}

