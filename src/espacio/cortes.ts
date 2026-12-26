import { esPlano } from "./analisis";
import { compilar3D, type Funcion3 } from "./compilar";
import { Constructor } from "./constructor";
import { NOMBRES_EJE, type Caja, type Cuerpo3D, type Escena3D, type Malla, type Objeto3D, type Rango, type Vec3 } from "./contratos";
import { aCartesianas } from "./coordenadas";
import { conNivel, nivel } from "./niveles";
import { condicionesDe, tramoEnCaja } from "./recorte";
import { poliedroDe, radioDeEsfera, radiosDe } from "./solidos";
import { cerosDe, gradiente } from "./tangencia";
import { cruz, escalar, finito, norma, punto, restar, sumar, unitario } from "./vectores";

type Punto2 = readonly [number, number];
/** Un punto de la superficie por las `uv` de su malla, si se da por parámetros. */
export type Trayectoria = (u: number, v: number) => Vec3;
export interface Lamina { readonly objeto: Objeto3D; readonly malla: Malla; readonly trayectoria: Trayectoria | null }
export interface Corte { readonly curvas: readonly (readonly Vec3[])[]; readonly puntos: readonly Vec3[] }

function nivelDeCuerpo(c: Cuerpo3D): Funcion3 | null {
  if (c.clase === "esfera") { const r = radioDeEsfera(c), [a, b, d] = c.centro.en; return (x, y, z) => Math.hypot(x - a, y - b, z - d) - r; }
  if (c.clase === "cilindro" || c.clase === "cono" || c.clase === "tronco") {
    const { desde, eje, alto, radios: [r, s] } = radiosDe(c), inclinado = Math.cos(Math.atan2(r - s, alto));
    return (x, y, z) => {
      const p = restar([x, y, z], desde), h = punto(p, eje), lejos = norma(restar(p, escalar(eje, h)));
      return Math.max((lejos - r - (s - r) * h / alto) * inclinado, -h, h - alto);
    };
  }
  const p = poliedroDe(c);
  if (!p) return null;
  const caras = p.caras.map((k) => { const [a, b, d] = k.map((i) => p.vertices[i]), n = unitario(cruz(restar(b, a), restar(d, a))); return { n, k: punto(n, a) }; });
  const lado = Math.max(...p.vertices.map((v) => norma(restar(v, p.vertices[0]))));
  // Fuera de los convexos, el mayor de los planos no es el cuerpo.
  if (caras.some(({ n, k }) => p.vertices.some((v) => punto(n, v) - k > 1e-9 * lado))) return null;
  return (x, y, z) => Math.max(...caras.map(({ n, k }) => n[0] * x + n[1] * y + n[2] * z - k));
}

/** La superficie de un objeto como `F = 0`; `null` si solo se conoce por sus parámetros. */
export function nivelDeObjeto(o: Objeto3D): Funcion3 | null {
  if (conNivel(o)) return nivel(o);
  if (o.tipo === "cuerpo") return nivelDeCuerpo(o.cuerpo);
  if (o.tipo !== "parametrica" || !o.coordenadas) return null;
  const expr = aCartesianas(`(${o.coordenadas.lados[0]})-(${o.coordenadas.lados[1]})`);
  return expr === null ? null : compilar3D(expr, NOMBRES_EJE);
}

const ladoDe = (caja: Caja): number => Math.max(...caja.map(([a, b]) => b - a));
const enCaja = (caja: Caja, p: Vec3, aire = 0): boolean => p.every((v, e) => v >= caja[e][0] - aire && v <= caja[e][1] + aire);

/** Lleva un punto cercano a `F = G = 0` por el camino más corto. */
function afinarPunto(F: Funcion3 | null, G: Funcion3, p: Vec3, lejos: number): Vec3 | null {
  let q = p;
  for (let k = 0; k < 8; k++) {
    const g = G(...q), dg = gradiente(G, q), f = F ? F(...q) : 0, df: Vec3 = F ? gradiente(F, q) : [0, 0, 0];
    const gg = punto(dg, dg), ff = punto(df, df), fg = punto(df, dg), det = ff * gg - fg * fg;
    const paso = ff > 0 && det > 1e-10 * ff * gg ? sumar(escalar(df, (f * gg - g * fg) / det), escalar(dg, (g * ff - f * fg) / det)) : ff > 0 ? escalar(df, f / ff) : escalar(dg, g / gg);
    if (!finito(paso)) return null;
    q = restar(q, paso);
    if (norma(restar(q, p)) > lejos) return null;
    if (norma(paso) < 1e-12 * lejos) break;
  }
  return q;
}

/** Las mallas de pocos triángulos son caras planas: se parten para que `G` no pase entre sus vértices sin verse. */
function partir(malla: Malla, lado: number): Malla {
  const { posiciones: p, indices: ix, uv, normales } = malla, c = new Constructor();
  const en = (i: number): Vec3 => [p[3 * i], p[3 * i + 1], p[3 * i + 2]];
  for (let i = 0; i < ix.length; i += 3) {
    const [a, b, d] = [en(ix[i]), en(ix[i + 1]), en(ix[i + 2])], n = Math.min(64, Math.max(1, Math.ceil(Math.max(norma(restar(a, b)), norma(restar(b, d)), norma(restar(d, a))) / lado)));
    const m: Vec3 = [normales[3 * ix[i]], normales[3 * ix[i] + 1], normales[3 * ix[i] + 2]], filas: number[][] = [];
    for (let r = 0; r <= n; r++) filas.push(Array.from({ length: r + 1 }, (_, s) => c.vertice(sumar(a, sumar(escalar(restar(b, a), (r - s) / n), escalar(restar(d, a), s / n))), m, uv[2 * ix[i]], uv[2 * ix[i] + 1])));
    for (let r = 0; r < n; r++) for (let s = 0; s <= r; s++) {
      c.triangulo(filas[r][s], filas[r + 1][s], filas[r + 1][s + 1]);
      if (s < r) c.triangulo(filas[r][s], filas[r + 1][s + 1], filas[r][s + 1]);
    }
  }
  return c.malla();
}

/** Une tramos por sus extremos comunes. */
function encadenar(tramos: readonly (readonly [number, number])[]): number[][] {
  const vecinos = new Map<number, number[]>(), quedan = new Set(tramos.map((_, i) => i));
  tramos.forEach(([a, b], i) => { for (const v of [a, b]) vecinos.set(v, [...vecinos.get(v) ?? [], i]); });
  const seguir = (desde: number): number[] => {
    const cadena = [desde];
    for (let v = desde; ;) {
      const i = vecinos.get(v)!.find((k) => quedan.has(k));
      if (i === undefined) return cadena;
      quedan.delete(i);
      v = tramos[i][0] === v ? tramos[i][1] : tramos[i][0];
      cadena.push(v);
    }
  };
  const cadenas: number[][] = [];
  for (const [v, t] of vecinos) if (t.length % 2 === 1 && t.some((i) => quedan.has(i))) cadenas.push(seguir(v));
  for (const i of quedan) cadenas.push(seguir(tramos[i][0]));
  return cadenas;
}

/** Los puntos donde la malla cruza `g = 0`, en cadenas, y los triángulos que se le acercan sin cruzarlo. */
function recorrerMalla(malla: Malla, valores: Float64Array): { cadenas: Sitio[][]; roces: number[] } {
  const { posiciones: p, indices: ix, uv } = malla, n = p.length / 3, sitio = new Map<number, number>(), en: Sitio[] = [], tramos: [number, number][] = [], roces: number[] = [];
  const cruce = (a: number, b: number): number => {
    // Un vértice que cae justo en el corte es el mismo punto para todas sus aristas.
    const [i, j] = valores[a] === 0 ? [a, a] : valores[b] === 0 ? [b, b] : a < b ? [a, b] : [b, a], clave = i * n + j, previo = sitio.get(clave);
    if (previo !== undefined) return previo;
    const t = i === j ? 0 : valores[i] / (valores[i] - valores[j]), mezcla = (v: Float32Array, d: number, e: number): number => v[d * i + e] + t * (v[d * j + e] - v[d * i + e]);
    en.push({ en: [mezcla(p, 3, 0), mezcla(p, 3, 1), mezcla(p, 3, 2)], uv: [mezcla(uv, 2, 0), mezcla(uv, 2, 1)] });
    sitio.set(clave, en.length - 1);
    return en.length - 1;
  };
  for (let i = 0; i < ix.length; i += 3) {
    const t = [ix[i], ix[i + 1], ix[i + 2]], [a, b, c] = t.map((k) => valores[k]);
    if (!Number.isFinite(a + b + c)) continue;
    const sale: number[] = [];
    for (let k = 0; k < 3; k++) if ((valores[t[k]] < 0) !== (valores[t[(k + 1) % 3]] < 0)) sale.push(cruce(t[k], t[(k + 1) % 3]));
    if (sale.length === 2 && sale[0] !== sale[1]) tramos.push([sale[0], sale[1]]);
    else if (sale.length !== 2) {
      const v = [Math.abs(a), Math.abs(b), Math.abs(c)], min = Math.min(...v);
      if (min <= Math.max(...v) - min) roces.push(i);
    }
  }
  return { cadenas: encadenar(tramos).map((c) => c.map((k) => en[k])), roces };
}

/** Un punto de la superficie que se recorre, con sus parámetros si los tiene. */
interface Sitio { readonly en: Vec3; readonly uv: Punto2 }
/** Moverse por la superficie desde un sitio, con pasos del tamaño que tienen en el espacio. */
type Entorno = (p: Sitio) => (s: number, t: number) => Sitio;
const entornoDeNivel = (F: Funcion3): Entorno => {
  const pegar = (q: Vec3): Vec3 => { let r = q; for (let k = 0; k < 4; k++) { const d = gradiente(F, r), dd = punto(d, d); if (!(dd > 0)) break; r = restar(r, escalar(d, F(...r) / dd)); } return r; };
  return ({ en, uv }) => {
    const n = unitario(gradiente(F, en)), a = unitario(cruz(n, Math.abs(n[0]) < 0.7 ? [1, 0, 0] : [0, 1, 0])), b = cruz(n, a);
    return (s, t) => ({ en: pegar(sumar(en, sumar(escalar(a, s), escalar(b, t)))), uv });
  };
};
const entornoDeParametros = (r: Trayectoria): Entorno => ({ uv: [u, v] }) => {
  const e = 1e-5 * (1 + Math.abs(u) + Math.abs(v)), largo = (a: Vec3, b: Vec3): number => Math.max(norma(restar(a, b)) / (2 * e), 1e-6);
  const lu = largo(r(u + e, v), r(u - e, v)), lv = largo(r(u, v + e), r(u, v - e));
  return (s, t) => { const uv: Punto2 = [u + s / lu, v + t / lv]; return { en: r(...uv), uv }; };
};

/** Un punto donde las dos superficies se tocan sin cruzarse; `sigue` es la dirección del contacto si es una curva. */
interface Contacto extends Sitio { readonly sigue: Vec3 | null }
interface Roce { readonly entorno: Entorno; readonly G: Funcion3; readonly h: number; readonly escala: number }
function buscarContacto({ entorno, G, h, escala }: Roce, cerca: Sitio): Contacto | null {
  let p = entorno(cerca)(0, 0), sigue: Vec3 | null = null;
  for (let vuelta = 0; vuelta < 9; vuelta++) {
    const mover = entorno(p), e = (vuelta < 5 ? 0.05 : 0.004) * h, f = (s: number, t: number): number => G(...mover(s * e, t * e).en);
    const c = f(0, 0), [pa, ma, pb, mb] = [f(1, 0), f(-1, 0), f(0, 1), f(0, -1)], ga = (pa - ma) / 2, gb = (pb - mb) / 2;
    const A = pa - 2 * c + ma, B = pb - 2 * c + mb, C = (f(1, 1) - f(1, -1) - f(-1, 1) + f(-1, -1)) / 4;
    const giro = 0.5 * Math.atan2(2 * C, A - B), cos = Math.cos(giro), sen = Math.sin(giro), medio = (A + B) / 2, radio = Math.hypot((A - B) / 2, C);
    const l1 = medio + radio, l2 = medio - radio, d1 = ga * cos + gb * sen, d2 = -ga * sen + gb * cos, mayor = Math.max(Math.abs(l1), Math.abs(l2));
    if (!(mayor > 0)) return null;
    const plano1 = Math.abs(l1) < 1e-3 * mayor, plano2 = Math.abs(l2) < 1e-3 * mayor, s1 = plano1 ? 0 : -d1 / l1, s2 = plano2 ? 0 : -d2 / l2;
    const largo = Math.hypot(s1, s2) * e, [ds, dt] = plano1 ? [cos, sen] : [-sen, cos];
    if (!(largo < 3 * h)) return null;
    sigue = plano1 || plano2 ? unitario(restar(mover(ds * e, dt * e).en, mover(-ds * e, -dt * e).en)) : null;
    p = mover((s1 * cos - s2 * sen) * e, (s1 * sen + s2 * cos) * e);
    if (vuelta > 5 && largo < 1e-7 * h) break;
  }
  return finito(p.en) && norma(restar(p.en, cerca.en)) < 3 * h && Math.abs(G(...p.en)) < 1e-7 * escala ? { ...p, sigue } : null;
}

function seguirContacto(roce: Roce, c: Contacto, dentro: (p: Vec3) => boolean): Vec3[] {
  const { entorno, h } = roce;
  const lado = (signo: number): { puntos: Vec3[]; cerrada: boolean } => {
    const puntos: Vec3[] = [];
    let p: Contacto = c, d = escalar(c.sigue!, signo);
    for (let k = 0; k < 900; k++) {
      const mover = entorno(p), e = 1e-3 * h, eje = (s: number, t: number): Vec3 => escalar(restar(mover(s, t).en, mover(-s, -t).en), 0.5 / e);
      const a = eje(e, 0), b = eje(0, e), ab = punto(a, b), aa = punto(a, a), bb = punto(b, b), det = aa * bb - ab * ab;
      const s = (punto(d, a) * bb - punto(d, b) * ab) / det, t = (punto(d, b) * aa - punto(d, a) * ab) / det;
      const q = buscarContacto(roce, mover(0.5 * h * s, 0.5 * h * t));
      if (!q || !q.sigue || !dentro(q.en) || norma(restar(q.en, p.en)) < 0.1 * h) break;
      d = punto(q.sigue, d) < 0 ? escalar(q.sigue, -1) : q.sigue;
      p = q;
      puntos.push(p.en);
      if (k > 3 && norma(restar(p.en, c.en)) < 0.5 * h) return { puntos: [...puntos, c.en], cerrada: true };
    }
    return { puntos, cerrada: false };
  };
  const ida = lado(1);
  return ida.cerrada ? [c.en, ...ida.puntos] : [...lado(-1).puntos.reverse(), c.en, ...ida.puntos];
}

/** Las curvas que acaban donde empieza otra son la misma. */
function empalmar(curvas: readonly Vec3[][], cerca: number): Vec3[][] {
  const juntas: Vec3[][] = [], quedan = [...curvas], toca = (a: Vec3, b: Vec3): boolean => norma(restar(a, b)) < cerca;
  while (quedan.length) {
    let c = quedan.pop()!;
    for (let i = 0; i < quedan.length && !toca(c[0], c[c.length - 1]); i++) {
      const o = quedan[i], fin = c[c.length - 1], ini = c[0];
      if (toca(fin, o[0])) c = [...c, ...o.slice(1)];
      else if (toca(fin, o[o.length - 1])) c = [...c, ...[...o].reverse().slice(1)];
      else if (toca(ini, o[o.length - 1])) c = [...o, ...c.slice(1)];
      else if (toca(ini, o[0])) c = [...[...o].reverse(), ...c.slice(1)];
      else continue;
      quedan.splice(i, 1); i = -1;
    }
    juntas.push(c);
  }
  return juntas;
}

/** Quita las que pasan por encima de otra: el ruido de un contacto o una superficie recorrida dos veces. */
function sinRepetir(curvas: readonly Vec3[][], cerca: number): Vec3[][] {
  const quedan: Vec3[][] = [];
  const sobre = (p: Vec3, c: readonly Vec3[]): boolean => c.some((b, i) => {
    if (i === 0) return false;
    const a = c[i - 1], d = restar(b, a), dd = punto(d, d), s = dd > 0 ? Math.max(0, Math.min(1, punto(restar(p, a), d) / dd)) : 0;
    return norma(restar(p, sumar(a, escalar(d, s)))) < cerca;
  });
  for (const c of [...curvas].sort((a, b) => b.length - a.length)) {
    const paso = Math.max(1, Math.floor(c.length / 12)), muestras = c.filter((_, i) => i % paso === 0);
    if (!quedan.some((k) => muestras.every((p) => sobre(p, k)))) quedan.push(c);
  }
  return quedan;
}

const MAX_ROCES = 160;
/** Dónde se cortan o se tocan dos superficies; `null` si ninguna se puede escribir como `F = 0`. */
export function cortarLaminas(una: Lamina, otra: Lamina, caja: Caja, rapido: boolean): Corte | null {
  const niveles = [nivelDeObjeto(una.objeto), nivelDeObjeto(otra.objeto)], densa = una.malla.indices.length >= otra.malla.indices.length;
  if (!niveles[0] && !niveles[1]) return null;
  // Se recorre la malla de la que no tiene ecuación o, si la tienen las dos, la más fina.
  const [A, B, F, G] = niveles[1] && (!niveles[0] || densa) ? [una, otra, niveles[0], niveles[1]] : [otra, una, niveles[1], niveles[0]!];
  const lado = ladoDe(caja), h = lado / 48;
  const vale = (p: Vec3): boolean => enCaja(caja, p, 1e-6 * lado) && enLoDibujado(A.objeto, p) && enLoDibujado(B.objeto, p);
  const malla = A.malla.indices.length < 6000 && !esPlano(G) ? partir(A.malla, h) : A.malla, { posiciones: q } = malla;
  const valores = new Float64Array(q.length / 3);
  let escala = 0;
  for (let i = 0; i < valores.length; i++) { const v = G(q[3 * i], q[3 * i + 1], q[3 * i + 2]); valores[i] = v; if (Number.isFinite(v)) escala = Math.max(escala, Math.min(1e6, Math.abs(v))); }
  if (!(escala > 1e-7 * Math.min(1, lado))) return { curvas: [], puntos: [] };
  for (let i = 0; i < valores.length; i++) if (Math.abs(valores[i]) < 1e-6 * escala) valores[i] = 0;

  const { cadenas, roces } = recorrerMalla(malla, valores), curvas: Vec3[][] = [], puntos: Vec3[] = [], lejos = 2 * h;
  const r = A.trayectoria, llevar = (p: Sitio): Sitio | null => {
    if (F || !r) { const en = afinarPunto(F, G, p.en, lejos); return en && Math.abs(G(...en)) < 1e-6 * escala ? { en, uv: p.uv } : null; }
    let [u, v] = p.uv;
    const g = (a: number, b: number): number => G(...r(a, b));
    for (let k = 0; k < 8; k++) {
      const e = 1e-5 * (1 + Math.abs(u) + Math.abs(v)), w = g(u, v), du = (g(u + e, v) - g(u - e, v)) / (2 * e), dv = (g(u, v + e) - g(u, v - e)) / (2 * e), dd = du * du + dv * dv;
      if (!(dd > 0)) return null;
      u -= w * du / dd; v -= w * dv / dd;
      if (Math.abs(w) < 1e-12 * escala) break;
    }
    const en = r(u, v);
    return finito(en) && norma(restar(en, p.en)) < lejos && Math.abs(G(...en)) < 1e-6 * escala ? { en, uv: [u, v] } : null;
  };
  const suave = (a: Sitio, b: Sitio, nivelDe: number): Vec3[] => {
    const cuerda = norma(restar(b.en, a.en));
    if (nivelDe === 0 || cuerda < 0.02 * h) return [b.en];
    const medio = escalar(sumar(a.en, b.en), 0.5), m = llevar({ en: medio, uv: [(a.uv[0] + b.uv[0]) / 2, (a.uv[1] + b.uv[1]) / 2] });
    if (!m || norma(restar(m.en, medio)) < 4e-4 * lado || norma(restar(m.en, medio)) > 0.5 * cuerda) return [b.en];
    return [...suave(a, m, nivelDe - 1), ...suave(m, b, nivelDe - 1)];
  };
  for (const cadena of cadenas) {
    const buenos = cadena.map(llevar);
    let actual: Vec3[] = [], previo: Sitio | null = null;
    const cerrar = (): void => { if (actual.length > 1) curvas.push(actual); actual = []; previo = null; };
    for (const p of buenos) {
      if (!p || previo && norma(restar(p.en, (previo as { en: Vec3 }).en)) > 3 * lejos) { cerrar(); if (!p) continue; }
      if (previo) actual.push(...suave(previo, p, rapido ? 1 : 4)); else actual = [p.en];
      previo = p;
    }
    cerrar();
  }
  // Un anillo diminuto es el ruido de un punto de contacto.
  const anillo = (c: readonly Vec3[]): boolean => c.every((p) => norma(restar(p, c[0])) < 0.05 * h);
  const largas = curvas.filter((c) => !anillo(c)), entorno = F ? entornoDeNivel(F) : r && entornoDeParametros(r);
  if (entorno && !rapido && (roces.length || largas.length < curvas.length)) {
    const celda = (p: Vec3): string => p.map((v) => Math.floor(v / h)).join(), ocupadas = new Set<string>(), candidatas = new Map<string, Sitio & { v: number }>();
    const ocupar = (p: Vec3): void => { for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) for (const k of [-1, 0, 1]) ocupadas.add(celda([p[0] + i * h, p[1] + j * h, p[2] + k * h])); };
    largas.forEach((c) => c.forEach(ocupar));
    for (const i of roces) for (let k = 0; k < 3; k++) {
      const j = malla.indices[i + k], en: Vec3 = [q[3 * j], q[3 * j + 1], q[3 * j + 2]], donde = celda(en), v = Math.abs(valores[j]), previa = candidatas.get(donde);
      if (!previa || v < previa.v) candidatas.set(donde, { v, en, uv: [malla.uv[2 * j], malla.uv[2 * j + 1]] });
    }
    const roce: Roce = { entorno, G, h, escala };
    let intentos = 0;
    for (const sitio of [...candidatas.values()].sort((a, b) => a.v - b.v)) {
      if (ocupadas.has(celda(sitio.en))) continue;
      if (++intentos > MAX_ROCES) break;
      const c = buscarContacto(roce, sitio);
      if (!c || !vale(c.en) || ocupadas.has(celda(c.en))) continue;
      if (!c.sigue) { puntos.push(c.en); ocupar(c.en); continue; }
      const curva = seguirContacto(roce, c, (p) => enCaja(caja, p, h));
      if (curva.length > 2) largas.push(curva); else puntos.push(c.en);
      curva.forEach(ocupar);
    }
  }
  return { curvas: sinRepetir(empalmar(largas.flatMap((c) => recortarCurva(c, vale)), 1e-5 * lado), 0.03 * h), puntos: puntos.filter(vale) };
}

/** Parte una poligonal en lo que cumple `vale`, con el corte en su sitio. */
function recortarCurva(curva: readonly Vec3[], vale: (p: Vec3) => boolean): Vec3[][] {
  const partes: Vec3[][] = [];
  let actual: Vec3[] = [];
  curva.forEach((p, i) => {
    const si = vale(p), antes = i > 0 && vale(curva[i - 1]);
    if (i > 0 && si !== antes) {
      let [a, b] = si ? [p, curva[i - 1]] : [curva[i - 1], p];
      for (let k = 0; k < 40; k++) { const m = escalar(sumar(a, b), 0.5); if (vale(m)) a = m; else b = m; }
      actual.push(a);
    }
    if (si) actual.push(p); else { if (actual.length > 1) partes.push(actual); actual = []; }
  });
  if (actual.length > 1) partes.push(actual);
  return partes;
}

export type Recta3 = Extract<Objeto3D, { tipo: "recta" }>;
const enRecta = (r: Recta3, s: number): Vec3 => sumar(r.en, escalar(r.direccion, s));
const MAX_PUNTOS = 24;

/** En qué valores del parámetro atraviesa una curva cada superficie; ninguno si va dentro de ella. */
export function cerosDeCurva(r: (t: number) => Vec3, tramo: Rango, objeto: Objeto3D, lado: number): number[] {
  const G = nivelDeObjeto(objeto);
  if (!G || !tramo.every(Number.isFinite)) return [];
  const g = (t: number): number => G(...r(t)), largo = tramo[1] - tramo[0], muestras = Array.from({ length: 9 }, (_, i) => Math.abs(g(tramo[0] + largo * (i + 0.37) / 9.7)));
  return muestras.every((v) => !(v > 1e-9 * (1 + lado))) ? [] : cerosDe(g, tramo[0], tramo[1]).slice(0, MAX_PUNTOS);
}
/** ¿Está en la parte del objeto que se dibuja, dado que cumple su ecuación? */
export const enLoDibujado = (o: Objeto3D, p: Vec3): boolean => o.recorte.every(([a, b], e) => p[e] >= a - 1e-9 && p[e] <= b + 1e-9) && condicionesDe(o).every((g) => g(...p) >= -1e-9 * (1 + norma(p)));
export const perforar = (r: (t: number) => Vec3, tramo: Rango, objeto: Objeto3D, lado: number): Vec3[] => cerosDeCurva(r, tramo, objeto, lado).map(r).filter((p) => enLoDibujado(objeto, p));
export const tramoVisible = (r: Recta3, caja: Caja): Rango | null => tramoEnCaja(r.en, r.direccion, r.tramo, caja);

export interface PlanoN { readonly n: Vec3; readonly k: number }
/** `n·X = k`, si el objeto es un plano. */
export function planoDe(o: Objeto3D): PlanoN | null {
  if (!conNivel(o)) return null;
  const F = nivel(o);
  if (!esPlano(F)) return null;
  const d = F(0, 0, 0), n: Vec3 = [F(1, 0, 0) - d, F(0, 1, 0) - d, F(0, 0, 1) - d];
  return { n, k: -d };
}

/** El punto común de tres o más planos, si es solo uno. */
export function puntoComun(planos: readonly PlanoN[]): Vec3 | null {
  if (planos.length < 3) return null;
  const u = planos.map(({ n, k }) => { const m = norma(n); return { n: escalar(n, 1 / m), k: k / m }; });
  for (const [i, a] of u.entries()) for (const [j, b] of u.entries()) for (const c of j > i ? u.slice(j + 1) : []) {
    const det = punto(a.n, cruz(b.n, c.n));
    if (Math.abs(det) < 1e-9) continue;
    const p = escalar(sumar(sumar(escalar(cruz(b.n, c.n), a.k), escalar(cruz(c.n, a.n), b.k)), escalar(cruz(a.n, b.n), c.k)), 1 / det);
    return u.every(({ n, k }) => Math.abs(punto(n, p) - k) < 1e-9 * (1 + norma(p))) ? p : null;
  }
  return null;
}

const acotar = (r: Recta3, s: number): number => Math.max(r.tramo[0], Math.min(r.tramo[1], s));
const enteraR = (r: Recta3): boolean => !r.tramo.some(Number.isFinite);
/** El segmento más corto entre dos puntos, rectas o planos; `null` si se cortan o no se sabe. */
export function masCorto(a: Objeto3D, b: Objeto3D): readonly [Vec3, Vec3] | null {
  const orden = (o: Objeto3D): number => o.tipo === "punto" ? 0 : o.tipo === "recta" ? 1 : 2;
  if (orden(a) > orden(b)) { const r = masCorto(b, a); return r && [r[1], r[0]]; }
  const alPlano = (p: Vec3, { n, k }: PlanoN): Vec3 => sumar(p, escalar(n, (k - punto(n, p)) / punto(n, n)));
  const aRecta = (p: Vec3, r: Recta3): Vec3 => enRecta(r, acotar(r, punto(restar(p, r.en), r.direccion) / punto(r.direccion, r.direccion)));
  const lejos = (p: Vec3, q: Vec3): readonly [Vec3, Vec3] | null => norma(restar(q, p)) > 1e-9 * (1 + norma(p)) ? [p, q] : null;
  const plano = planoDe(b);
  if (a.tipo === "punto") {
    if (b.tipo === "punto") return lejos(a.en, b.en);
    if (b.tipo === "recta") return lejos(a.en, aRecta(a.en, b));
    return plano && lejos(a.en, alPlano(a.en, plano));
  }
  const paralelo = (n: Vec3, d: Vec3): boolean => Math.abs(punto(n, d)) < 1e-9 * norma(n) * norma(d);
  if (a.tipo === "recta" && b.tipo === "recta") {
    if (!enteraR(a) || !enteraR(b)) return null;
    const c = cruz(a.direccion, b.direccion), cc = punto(c, c);
    if (cc < 1e-18 * punto(a.direccion, a.direccion) * punto(b.direccion, b.direccion)) return lejos(a.en, aRecta(a.en, b));
    const w = restar(b.en, a.en);
    return lejos(enRecta(a, punto(cruz(w, b.direccion), c) / cc), enRecta(b, punto(cruz(w, a.direccion), c) / cc));
  }
  if (a.tipo === "recta") return plano && paralelo(plano.n, a.direccion) ? lejos(a.en, alPlano(a.en, plano)) : null;
  const otro = planoDe(a);
  if (!otro || !plano || norma(cruz(otro.n, plano.n)) > 1e-9 * norma(otro.n) * norma(plano.n)) return null;
  const p = escalar(otro.n, otro.k / punto(otro.n, otro.n));
  return lejos(p, alPlano(p, plano));
}

export const cruceDeRectas = (a: Recta3, b: Recta3): Vec3 | null => {
  const c = cruz(a.direccion, b.direccion), cc = punto(c, c), w = restar(b.en, a.en);
  if (cc < 1e-18 * punto(a.direccion, a.direccion) * punto(b.direccion, b.direccion)) return null;
  const s = punto(cruz(w, b.direccion), c) / cc, t = punto(cruz(w, a.direccion), c) / cc, p = enRecta(a, s);
  return norma(restar(p, enRecta(b, t))) < 1e-9 * (1 + norma(p)) && acotar(a, s) === s && acotar(b, t) === t ? p : null;
};

const seParece = (a: Vec3, b: Vec3): boolean => norma(restar(a, b)) < 1e-9 * (1 + norma(a));
const estaEn = (p: Vec3, o: Objeto3D): boolean => {
  if (o.tipo === "recta") return seParece(p, enRecta(o, punto(restar(p, o.en), o.direccion) / punto(o.direccion, o.direccion)));
  const plano = planoDe(o);
  return plano !== null && Math.abs(punto(plano.n, p) - plano.k) < 1e-9 * norma(plano.n) * (1 + norma(p));
};
/** Los pares que se miden: los que pide el bloque o, si no pide ninguno, el único que hay. */
export function paresMedidos({ objetos, distancias }: Escena3D): readonly (readonly [number, number])[] {
  if (distancias.length) return distancias.map((d) => d.entre);
  const rectos = objetos.flatMap((o, i) => o.tipo === "recta" || planoDe(o) ? [i] : []);
  // Un punto que ya está en la recta o en el plano es de los que sirven para trazarlos.
  const puntos = objetos.flatMap((o, i) => o.tipo === "punto" && !rectos.some((k) => estaEn(o.en, objetos[k])) ? [i] : []);
  const [a, b, mas] = [...puntos, ...rectos];
  return rectos.length && b !== undefined && mas === undefined && objetos.every((o, i) => o.tipo === "punto" || rectos.includes(i)) ? [[a, b]] : [];
}
