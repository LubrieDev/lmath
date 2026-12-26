import type { Funcion3 } from "./compilar";
import type { Caja, Malla, Vec3 } from "./contratos";
import { Constructor, pendiente } from "./constructor";
import { cruz, norma, restar, unitario } from "./vectores";

/** Cada celda en seis tetraedros; todas sus aristas unen un vértice con otro que lo contiene en binario. */
const TETRAEDROS = [[0, 1, 3, 7], [0, 3, 2, 7], [0, 2, 6, 7], [0, 6, 4, 7], [0, 4, 5, 7], [0, 5, 1, 7]] as const;
const ARISTAS = [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]] as const;
/** Celdas por lado de un bloque: se decide bloque a bloque si puede haber superficie. */
const BLOQUE = 4;
/** Cuánto se fía la cota de las muestras: una función puede variar más de lo que se ve entre ellas. */
const PRUDENCIA = 1.6;

/**
 * `f = 0` por tetraedros, evaluando solo los bloques por los que puede pasar. Un cambio de signo en un
 * polo no es superficie: ahí `|f|` crece al acercarse.
 */
export function* mallarImplicita(f: Funcion3, caja: Caja, n: number): Generator<void, Malla> {
  const bloques = Math.max(1, Math.ceil(n / BLOQUE)), N = bloques * BLOQUE, m = N + 1, c = new Constructor();
  const paso = caja.map(([a, b]) => (b - a) / N);
  // Media micra de desfase: una superficie que pasa justo por los nodos daría triángulos sin área.
  const nodos = ([0, 1, 2] as const).map((e) => Float64Array.from({ length: m }, (_, i) => caja[e][0] + (i + (i > 0 && i < N ? 1e-6 : 0)) * paso[e]));
  const valores = new Float64Array(m * m * m), leido = new Uint8Array(m * m * m);
  const valor = (i: number, j: number, k: number): number => {
    const q = i + m * (j + m * k);
    if (!leido[q]) { leido[q] = 1; const v = f(nodos[0][i], nodos[1][j], nodos[2][k]); valores[q] = Number.isFinite(v) ? v : NaN; }
    return valores[q];
  };
  /** Fuera del dominio se prolonga la recta de los dos vecinos: así el corte llega hasta el borde. */
  const prolongados = new Map<number, number>();
  const prolongado = (i: number, j: number, k: number, capas = 2): number => {
    const clave = capas * m * m * m + i + m * (j + m * k), previo = prolongados.get(clave);
    if (previo !== undefined) return previo;
    const en = ([x, y, z]: readonly number[]): number => {
      const v = valor(x, y, z);
      return Number.isNaN(v) && capas > 1 ? prolongado(x, y, z, capas - 1) : v;
    };
    let suma = 0, cuantos = 0;
    for (let e = 0; e < 3; e++) for (const s of [-1, 1]) {
      const a = [i, j, k], b = [i, j, k];
      a[e] += s; b[e] += 2 * s;
      if (b[e] < 0 || b[e] > N) continue;
      const v = 2 * en(a) - en(b);
      if (Number.isFinite(v)) { suma += v; cuantos++; }
    }
    const media = cuantos ? suma / cuantos : NaN;
    prolongados.set(clave, media);
    return media;
  };

  const estado = new Uint8Array(bloques ** 3), cola: number[] = [];
  const encolar = (i: number, j: number, k: number): void => {
    if (i < 0 || j < 0 || k < 0 || i >= bloques || j >= bloques || k >= bloques) return;
    const q = i + bloques * (j + bloques * k);
    if (!estado[q]) { estado[q] = 1; cola.push(q); }
  };
  const puedeCortar = (i: number, j: number, k: number): boolean => {
    const v: number[] = [], B = BLOQUE;
    for (let q = 0; q < 8; q++) v.push(valor((i + (q & 1)) * B, (j + ((q >> 1) & 1)) * B, (k + (q >> 2)) * B));
    const centro = valor(i * B + B / 2, j * B + B / 2, k * B + B / 2), finitos = v.filter((x) => !Number.isNaN(x));
    if (finitos.length < 8 || Number.isNaN(centro)) return finitos.length > 0 || !Number.isNaN(centro);
    if (v.some((x) => (x < 0) !== (centro < 0))) return true;
    let recorrido = 0;
    for (const d of [1, 2, 4]) {
      let mayor = 0;
      for (let q = 0; q < 8; q++) if (!(q & d)) mayor = Math.max(mayor, Math.abs(v[q | d] - v[q]));
      recorrido += mayor / 2;
    }
    const curvatura = Math.abs(v.reduce((s, x) => s + x, 0) / 8 - centro);
    return Math.abs(centro) <= PRUDENCIA * (recorrido + curvatura);
  };
  for (let k = 0; k < bloques; k++) {
    for (let j = 0; j < bloques; j++) for (let i = 0; i < bloques; i++) if (puedeCortar(i, j, k)) encolar(i, j, k);
    if (k % 4 === 3) yield;
  }

  const h = paso.map((p) => p * 0.01);
  const normal = (x: number, y: number, z: number): Vec3 => unitario([
    pendiente((t) => f(t, y, z), x, h[0]), pendiente((t) => f(x, t, z), y, h[1]), pendiente((t) => f(x, y, t), z, h[2]),
  ]);
  const SIN = -1, POLO = -2, cortes = new Int32Array(7 * m * m * m).fill(SIN), fuera: boolean[] = [];
  const corte = (qa: number, qb: number, a: Vec3, b: Vec3, va: number, vb: number): number => {
    const clave = qa < qb ? 7 * qa + saltoDe(qb - qa) : 7 * qb + saltoDe(qa - qb), previo = cortes[clave];
    if (previo !== SIN) return previo;
    let fa = va, fb = vb, ta = 0, tb = 1, t = fa / (fa - fb), ft = NaN;
    const limite = Math.max(Math.abs(fa), Math.abs(fb)), menor = Math.min(Math.abs(fa), Math.abs(fb)), dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    for (let i = 0; i < 10 || (i < 48 && Math.abs(ft) > 1e-3 * menor); i++) {
      t = i % 3 === 2 || i >= 10 ? (ta + tb) / 2 : ta + (tb - ta) * fa / (fa - fb);
      ft = f(a[0] + dx * t, a[1] + dy * t, a[2] + dz * t);
      if (!Number.isFinite(ft) || Math.abs(ft) < 1e-9 * limite) break;
      if ((ft < 0) === (fa < 0)) { ta = t; fa = ft; } else { tb = t; fb = ft; }
    }
    const definida = Number.isFinite(ft);
    if (definida && Math.abs(ft) > menor && Math.abs(ft) > 1e-6) return cortes[clave] = POLO;
    const x = a[0] + dx * t, y = a[1] + dy * t, z = a[2] + dz * t, id = c.vertice([x, y, z], normal(x, y, z));
    fuera[id] = !definida;
    return cortes[clave] = id;
  };
  const saltos = [1, m, m + 1, m * m, m * m + 1, m * m + m, m * m + m + 1];
  const saltoDe = (d: number): number => saltos.indexOf(d);

  const v = new Float64Array(8), q8 = new Int32Array(8), p8: Vec3[] = new Array<Vec3>(8);
  for (let turno = 0; turno < cola.length; turno++) {
    const q = cola[turno], bi = q % bloques, bj = Math.floor(q / bloques) % bloques, bk = Math.floor(q / bloques / bloques);
    let cruza = 0;
    for (let k = bk * BLOQUE; k < (bk + 1) * BLOQUE; k++) for (let j = bj * BLOQUE; j < (bj + 1) * BLOQUE; j++) for (let i = bi * BLOQUE; i < (bi + 1) * BLOQUE; i++) {
      let negativos = 0, positivos = 0;
      for (let e = 0; e < 8; e++) {
        v[e] = valor(i + (e & 1), j + ((e >> 1) & 1), k + (e >> 2));
        if (v[e] < 0) negativos++; else if (v[e] >= 0) positivos++;
      }
      const validos = negativos + positivos;
      if (validos === 0) continue;
      if (validos < 8) for (let e = 0; e < 8; e++) if (Number.isNaN(v[e])) {
        v[e] = prolongado(i + (e & 1), j + ((e >> 1) & 1), k + (e >> 2));
        if (v[e] < 0) negativos++; else if (v[e] >= 0) positivos++;
      }
      if (negativos === 0 || positivos === 0) continue;
      const enBloque = [i, j, k].map((x) => x % BLOQUE);
      for (const e of [0, 1, 2] as const) { if (enBloque[e] === 0) cruza |= 1 << (2 * e); if (enBloque[e] === BLOQUE - 1) cruza |= 2 << (2 * e); }
      for (let e = 0; e < 8; e++) {
        const x = i + (e & 1), y = j + ((e >> 1) & 1), z = k + (e >> 2);
        q8[e] = x + m * (y + m * z); p8[e] = [nodos[0][x], nodos[1][y], nodos[2][z]];
      }
      for (const tetra of TETRAEDROS) {
        if (tetra.some((e) => Number.isNaN(v[e]))) continue;
        const vs: number[] = [];
        for (const [x, y] of ARISTAS) {
          const a = tetra[x], b = tetra[y];
          if ((v[a] < 0) === (v[b] < 0)) continue;
          const id = corte(q8[a], q8[b], p8[a], p8[b], v[a], v[b]);
          if (id >= 0) vs.push(id);
        }
        if (vs.length === 3) c.triangulo(vs[0], vs[1], vs[2]);
        // Los cuatro cortes salen en el orden 02·03·12·13 (o equivalente): el par opuesto es 0–3.
        else if (vs.length === 4) { c.triangulo(vs[0], vs[1], vs[3]); c.triangulo(vs[0], vs[3], vs[2]); }
      }
    }
    for (const e of [0, 1, 2] as const) for (const s of [0, 1]) if (cruza & (1 << (2 * e + s))) {
      const vecino = [bi, bj, bk];
      vecino[e] += s ? 1 : -1;
      encolar(vecino[0], vecino[1], vecino[2]);
    }
    if (turno % 64 === 63) yield;
  }
  const malla = c.malla();
  return fuera.includes(true) ? recortarMalla(malla, (x, y, z) => Number.isFinite(f(x, y, z)) ? 1 : -1, ajusteAlDominio(f, Math.max(...paso))) : malla;
}

const MITADES = 22;

const ALREDEDOR: readonly Vec3[] = [-1, 0, 1].flatMap((x) => [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((z): Vec3 => [x, y, z])))
  .filter((d) => norma(d) > 0).map(unitario);

/** Lleva un punto del borde del dominio, sin salir de ese borde, hasta donde `f = 0`. */
function ajusteAlDominio(f: Funcion3, celda: number): (p: Vec3) => Vec3 {
  const vale = (p: Vec3): boolean => Number.isFinite(f(p[0], p[1], p[2])), h = celda * 0.05;
  // La arista que se cortó puede ir casi pegada al borde: la perpendicular sale de tantear alrededor.
  const haciaDentro = (p: Vec3): Vec3 => {
    const suma: [number, number, number] = [0, 0, 0];
    for (const d of ALREDEDOR) if (vale(mover(p, d, celda * 0.2))) { suma[0] += d[0]; suma[1] += d[1]; suma[2] += d[2]; }
    return suma;
  };
  return (inicio) => {
    const suma = haciaDentro(inicio);
    if (norma(suma) < 1e-6) return inicio;
    const d = unitario(suma);
    const menor = [0, 1, 2].reduce((a, b) => Math.abs(d[a]) <= Math.abs(d[b]) ? a : b);
    const t1 = unitario(cruz(d, [0, 1, 2].map((e) => e === menor ? 1 : 0) as unknown as Vec3)), t2 = cruz(d, t1);
    const enBorde = (q: Vec3): Vec3 | null => {
      let lo = celda, hi = -celda;
      if (!vale(mover(q, d, lo)) || vale(mover(q, d, hi))) return null;
      for (let i = 0; i < MITADES + 8; i++) { const t = (lo + hi) / 2; if (vale(mover(q, d, t))) lo = t; else hi = t; }
      return mover(q, d, lo);
    };
    let q = inicio;
    for (let vez = 0; vez < 12; vez++) {
      const b0 = enBorde(q), b1 = b0 && enBorde(mover(b0, t1, h)), b2 = b0 && enBorde(mover(b0, t2, h));
      if (!b0 || !b1 || !b2) return inicio;
      const v = f(...b0), s1 = f(...b1) - v, s2 = f(...b2) - v, k = -v / (s1 * s1 + s2 * s2);
      if (!Number.isFinite(k)) return v === 0 ? b0 : inicio;
      const salto = mover(mover([0, 0, 0], restar(b1, b0), k * s1), restar(b2, b0), k * s2), largo = norma(salto);
      if (largo < 1e-3 * celda) return norma(restar(b0, inicio)) < 6 * celda ? b0 : inicio;
      q = mover(b0, salto, Math.min(1, celda / largo));
    }
    return inicio;
  };
}

const mover = (p: Vec3, d: Vec3, t: number): Vec3 => [p[0] + d[0] * t, p[1] + d[1] * t, p[2] + d[2] * t];

/** La parte de la malla donde `g ≥ 0`; el borde se busca por bisección en cada arista que lo cruza. */
export function recortarMalla(malla: Malla, g: Funcion3, ajustar?: (p: Vec3) => Vec3): Malla {
  const { posiciones: p, normales: nn, uv, indices: ix } = malla, n = p.length / 3, dentro = new Uint8Array(n);
  let todos = true;
  for (let i = 0; i < n; i++) { dentro[i] = g(p[3 * i], p[3 * i + 1], p[3 * i + 2]) >= 0 ? 1 : 0; if (!dentro[i]) todos = false; }
  if (todos) return malla;
  const c = new Constructor(), ids = new Int32Array(n).fill(-1), bordes = new Map<number, number>();
  const copia = (i: number): number => ids[i] >= 0 ? ids[i]
    : ids[i] = c.vertice([p[3 * i], p[3 * i + 1], p[3 * i + 2]], [nn[3 * i], nn[3 * i + 1], nn[3 * i + 2]], uv[2 * i], uv[2 * i + 1]);
  const borde = (a: number, b: number): number => {
    const clave = a * n + b, previo = bordes.get(clave);
    if (previo !== undefined) return previo;
    const en = (datos: Float32Array, tam: number, e: number, t: number): number => datos[tam * a + e] + (datos[tam * b + e] - datos[tam * a + e]) * t;
    let lo = 0, hi = 1;
    for (let i = 0; i < MITADES; i++) {
      const t = (lo + hi) / 2;
      if (g(en(p, 3, 0, t), en(p, 3, 1, t), en(p, 3, 2, t)) >= 0) lo = t; else hi = t;
    }
    const sitio: Vec3 = [en(p, 3, 0, lo), en(p, 3, 1, lo), en(p, 3, 2, lo)];
    const id = c.vertice(ajustar ? ajustar(sitio) : sitio,
      unitario([en(nn, 3, 0, lo), en(nn, 3, 1, lo), en(nn, 3, 2, lo)]), en(uv, 2, 0, lo), en(uv, 2, 1, lo));
    bordes.set(clave, id);
    return id;
  };
  for (let i = 0; i < ix.length; i += 3) {
    const poligono: number[] = [];
    for (let k = 0; k < 3; k++) {
      const a = ix[i + k], b = ix[i + (k + 1) % 3];
      if (dentro[a]) poligono.push(copia(a));
      if (dentro[a] !== dentro[b]) poligono.push(dentro[a] ? borde(a, b) : borde(b, a));
    }
    for (let q = 1; q < poligono.length - 1; q++) c.triangulo(poligono[0], poligono[q], poligono[q + 1]);
  }
  return c.malla();
}

