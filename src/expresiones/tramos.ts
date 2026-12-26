// Ecuaciones que se cumplen en intervalos enteros, como |x| = x. Entre dos cortes seguidos —donde se anula lo de
// dentro de un valor absoluto, un radical o una condición— la expresión es analítica: o vale cero en todo el tramo o
// solo en puntos sueltos.

import { type Racional, desdeNumero, rac, suma } from "../math/racional";
import { type E, clave, contiene, div, letrasDe, menos, neg, num, poner, prod, recorrer, sum } from "./arbol";
import { type Cero, ceroEn, ceros, cumple, mismo, simple } from "./ceros";
import { constanteVale } from "./condiciones";
import { type Condicion, condicionesDe, hechosDe } from "./condicionesEscritas";
import { Cuerpo, DivisionPorCero, type Hechos, NoReal, SIN_HECHOS } from "./cuerpo";
import { derivar } from "./derivar";
import { evaluar } from "./evaluar";
import { signoDe } from "./fino";
import { periodoDe, raicesEnTramo, raicesNumericas, vistaAcotada } from "./numericos";
import { LimitePolinomios, type Poli } from "./polinomios";

/** `null` es un extremo infinito. */
export interface Franja { readonly desde: Cero | null; readonly hasta: Cero | null; readonly cierraDesde: boolean; readonly cierraHasta: boolean }
/** Un cero suelto; una familia solo vale donde se cumple `si`. */
export interface Suelto { readonly z: Cero; readonly si: readonly Condicion[] }
export interface PorTramos {
  readonly franjas: readonly Franja[];
  readonly sueltos: readonly Suelto[];
  /** Con él, franjas y sueltos se repiten. */
  readonly periodo: E | null;
  readonly completo: boolean;
  /** Lo que queda de la expresión en cada tramo donde existe. */
  readonly partes: readonly { readonly franja: Franja; readonly e: E }[];
}
type Vista = readonly [number, number];

const MAXIMO = 400, HONDO = 4, TODO: Vista = [-Infinity, Infinity], NINGUNO: PorTramos = { franjas: [], sueltos: [], periodo: null, completo: true, partes: [] };
let hondo = 0;

/** Donde `e` deja de ser analítica: hay algún tramo que mirar solo si no es así en todas partes. */
export function hayRoturas(e: E, letra: string): boolean {
  let si = false;
  recorrer(e, (x) => { if (contiene(x, letra) && ((x.t === "fun" && ["abs", "asin", "acos", "atan", "ln"].includes(x.f)) || (x.t === "pot" && x.e.t === "num" && x.e.v.d > 1n))) si = true; });
  return si;
}
function roturasDe(e: E, letra: string, extra: readonly Condicion[]): E[] {
  const salen = [...condicionesDe(e), ...extra].map((c) => c.e), abiertas = [false, true].flatMap((abrir) => intentar(() => { const { C, fs: [f] } = Cuerpo.de([e], hechosDe([...condicionesDe(e), ...extra]), { abrir }); return [C.arbolPoli(f.n)]; }) ?? []);
  // √(1−sin²x) es |cos x|: también se parte donde lo hace su forma sencilla.
  for (const y of [e, ...abiertas]) recorrer(y, (x) => { if (x.t === "fun" && x.f === "abs") salen.push(x.xs[0]); if (x.t === "pot" && x.e.t === "num" && x.e.v.d > 1n) salen.push(x.b); });
  return [...new Map(salen.filter((g) => contiene(g, letra)).map((g) => [clave(g), g])).values()];
}

/** Todos los puntos donde `e` puede cambiar de signo, con los extremos de los tramos en que vale cero. */
export function cortesDe(e: E, letra: string): { ceros: readonly Cero[]; completo: boolean } {
  const r = ceros(e, letra);
  if (r.completo) return { ceros: r.todos ? [] : r.ceros, completo: true };
  if (r.tramo) {
    const t = porTramos(e, letra);
    return t && !t.periodo && t.sueltos.every((s) => !s.si.length) ? { ceros: [...t.franjas.flatMap((f) => [f.desde, f.hasta].filter((z): z is Cero => z !== null)), ...t.sueltos.map((s) => s.z)], completo: t.completo } : { ceros: [], completo: false };
  }
  return { ceros: r.ceros, completo: false };
}

const comparar = (a: Cero, b: Cero): number => { if (Math.abs(a.n - b.n) > 1e-6 * Math.max(1, Math.abs(a.n)) || !a.v || !b.v) return Math.sign(a.n - b.n); return signoDe(menos(a.v, b.v)) ?? Math.sign(a.n - b.n); };
export const vuelta = (z: Cero, periodo: E, k: number): Cero => k === 0 ? { ...z, periodo: null } : z.v ? ceroEn(sum(z.v, prod(num(k), periodo))) : { v: null, n: z.n + k * evaluar(periodo), periodo: null };
/** Las vueltas de `z` que caen en la vista. */
function enVista(z: Cero, [a, b]: Vista): Cero[] | null {
  if (!z.periodo) return [z];
  const p = Math.abs(evaluar(z.periodo)), desde = Math.ceil((a - z.n) / p - 1e-9), hasta = Math.floor((b - z.n) / p + 1e-9);
  return hasta - desde > MAXIMO ? null : Array.from({ length: Math.max(0, hasta - desde + 1) }, (_, i) => vuelta(z, z.periodo!, desde + i));
}
export function ordenados(zs: readonly Cero[]): Cero[] {
  const sale: Cero[] = [];
  for (const z of [...zs].sort(comparar)) { const u = sale[sale.length - 1]; if (!u || !mismo(u, z)) sale.push(z); else if (!u.v && z.v) sale[sale.length - 1] = z; }
  return sale;
}

const exacto = (z: Cero): Racional => z.v?.t === "num" ? z.v.v : desdeNumero(z.n);
/** Tres puntos de dentro, ninguno redondo. */
function muestras(a: Cero | null, b: Cero | null): Racional[] {
  const ts = [rac(371n, 1000n), rac(137n, 1000n), rac(887n, 1000n)], mas = (x: Racional, d: Racional, t: Racional): Racional => suma(x, rac(d.n * t.n, d.d * t.d));
  if (a && b) { const x = exacto(a), y = exacto(b), d = suma(y, rac(-x.n, x.d)); return ts.map((t) => mas(x, d, t)); }
  const z = a ?? b, x = z ? exacto(z) : rac(0n), d = desdeNumero((b && !a ? -1 : 1) * Math.max(1, Math.abs(z?.n ?? 0)));
  return ts.map((t) => mas(x, d, t));
}

function intentar<T>(f: () => T): T | null { try { return f(); } catch (x) { if (x instanceof LimitePolinomios || x instanceof NoReal || x instanceof DivisionPorCero) return null; throw x; } }

const radicalMayor = (C: Cuerpo, p: Poli): number | undefined => C.nucleos.flatMap((k, j) => (C.esAlgebraico(j) && k.q === 2 && C.A.grado(p, j) > 0 ? [j] : [])).sort((a, b) => clave(C.nucleos[b].e).length - clave(C.nucleos[a].e).length)[0];
/** `p` vale cero en todo el tramo. Si `A² − B²ρ²` es cero y `A − Bρ` no, lo es `A + Bρ`. */
function nulaPorNorma(C: Cuerpo, p: Poli, letra: string, t: E): boolean {
  if (!p.length) return true;
  const i = radicalMayor(C, p);
  if (i === undefined || !nulaPorNorma(C, C.norma(p, i), letra, t)) return false;
  const [a = [], b = []] = C.A.coeficientes(p, i), otra = menos(C.arbolPoli(a), prod(C.arbolPoli(b), C.nucleos[i].e));
  return Math.abs(evaluar(poner(otra, letra, t))) > 1e-6;
}
function nula(e: E, letra: string, hechos: Hechos, t: E): boolean {
  return [false, true].some((abrir) => intentar(() => { const { C, fs: [f] } = Cuerpo.de([e], hechos, { abrir }); return nulaPorNorma(C, f.n, letra, t); }) ?? false);
}

export function porTramos(e: E, letra: string, extra: readonly Condicion[] = [], vista: Vista = TODO): PorTramos | null {
  if (hondo >= HONDO || letrasDe(e).some((l) => l !== letra)) return null;
  hondo++;
  try { return calcular(e, letra, extra, vista); } finally { hondo--; }
}

function calcular(e: E, letra: string, extra: readonly Condicion[], pedida: Vista): PorTramos | null {
  const cs = [...condicionesDe(e), ...extra], roturas = roturasDe(e, letra, extra);
  if (cs.some((c) => c.tipo === "entero" || letrasDe(c.e).some((l) => l !== letra))) return null;
  if (cs.some((c) => !contiene(c.e, letra) && !constanteVale(c))) return NINGUNO;
  const hallados: Cero[] = [];
  for (const g of roturas) {
    let r = cortesDe(g, letra);
    if (!r.completo) { const h = raicesNumericas(g, letra); if (h.completo && !h.ventana) r = { ceros: h.raices, completo: true }; }
    if (!r.completo) return null;
    hallados.push(...r.ceros);
  }
  const familias = hallados.some((z) => z.periodo), finita = pedida.every(Number.isFinite), T = familias && !finita && !extra.length ? periodoDe(e, letra) : null;
  let cortes: Cero[], fuera = false;
  if (!familias) cortes = ordenados(hallados);
  else if (T) {
    const p = evaluar(T);
    if (hallados.some((z) => !z.periodo || Math.abs(p / evaluar(z.periodo) - Math.round(p / evaluar(z.periodo))) > 1e-9)) return null;
    const primero = hallados[0], desde = primero.n - p * 1e-6, vs = hallados.map((z) => enVista(z, [desde, desde + p * (1 - 1e-6)]));
    if (vs.includes(null)) return null;
    cortes = ordenados(vs.flatMap((v) => v!));
  } else {
    const v = finita ? pedida : vistaAcotada(e, letra);
    if (!v) return null;
    const vs = hallados.map((z) => enVista(z, v));
    if (vs.includes(null)) return null;
    cortes = ordenados(vs.flatMap((x) => x!)); fuera = !finita;
  }
  if (T && !cortes.length) return null;
  const n = cortes.length, bordes: (Cero | null)[] = T ? [...cortes, vuelta(cortes[0], T, 1)] : [null, ...cortes, null];
  const llenos: boolean[] = [], sueltos: Suelto[] = [], partes: { franja: Franja; e: E }[] = [];
  let completo = true;
  for (let i = 0; i + 1 < bordes.length; i++) {
    const a = bordes[i], b = bordes[i + 1];
    if (fuera && (!a || !b)) { llenos.push(false); continue; }
    const r = enTramo(e, letra, cs, roturas, a, b);
    llenos.push(r.lleno); sueltos.push(...(T ? r.sueltos.map((s) => ({ ...s, z: { ...s.z, periodo: T } })) : r.sueltos)); completo &&= r.completo;
    if (r.e) partes.push({ franja: { desde: a, hasta: b, cierraDesde: false, cierraHasta: false }, e: r.e });
  }
  const ceroEnCorte = cortes.map((z) => z.v ? cs.every((c) => constanteVale({ tipo: c.tipo, e: poner(c.e, letra, z.v!) })) && signoDe(poner(e, letra, z.v)) === 0
    : cs.every((c) => { const y = evaluar(c.e, { [letra]: z.n }); return c.tipo === "noNulo" ? Math.abs(y) > 1e-9 : y > 0; }) && Math.abs(evaluar(e, { [letra]: z.n })) < 1e-9);
  const franjas: Franja[] = [];
  if (T) {
    const antes = (i: number): boolean => llenos[(i + n - 1) % n], une = (i: number): boolean => antes(i) && ceroEnCorte[i] && llenos[i];
    if (cortes.every((_, i) => une(i))) return { ...NINGUNO, franjas: [{ desde: null, hasta: null, cierraDesde: false, cierraHasta: false }], partes };
    const s = cortes.findIndex((_, i) => !une(i)), en = (j: number): Cero => (j < n ? cortes[j] : vuelta(cortes[j - n], T, 1));
    for (let j = s; j < s + n; j++) {
      if (!llenos[j % n]) { if (ceroEnCorte[j % n] && !antes(j % n)) sueltos.push({ z: { ...en(j % n), periodo: T }, si: [] }); continue; }
      let k = j + 1;
      while (k < s + n && une(k % n)) k++;
      const p = evaluar(T), atras = -Math.floor((en(j).n + en(k).n) / 2 / p + 1e-9);
      franjas.push({ desde: vuelta(en(j), T, atras), hasta: vuelta(en(k), T, atras), cierraDesde: ceroEnCorte[j % n], cierraHasta: ceroEnCorte[k % n] });
      j = k - 1;
    }
    return { ...masCorto(franjas, sueltos, T), completo, partes };
  }
  let abierta: { desde: Cero | null; cierra: boolean } | null = llenos[0] ? { desde: null, cierra: false } : null;
  cortes.forEach((z, i) => {
    if (abierta && !(ceroEnCorte[i] && llenos[i + 1])) { franjas.push({ desde: abierta.desde, hasta: z, cierraDesde: abierta.cierra, cierraHasta: ceroEnCorte[i] }); abierta = llenos[i + 1] ? { desde: z, cierra: false } : null; }
    else if (!abierta && llenos[i + 1]) abierta = { desde: z, cierra: ceroEnCorte[i] };
    else if (!abierta && ceroEnCorte[i]) sueltos.push({ z, si: [] });
  });
  if (abierta) franjas.push({ desde: (abierta as { desde: Cero | null }).desde, hasta: null, cierraDesde: (abierta as { cierra: boolean }).cierra, cierraHasta: false });
  return { franjas, sueltos, periodo: null, completo, partes };
}

/** Un tramo abierto: lleno, con ceros sueltos o vacío. */
function enTramo(e: E, letra: string, cs: readonly Condicion[], roturas: readonly E[], a: Cero | null, b: Cero | null): { lleno: boolean; sueltos: Suelto[]; completo: boolean; e: E | null } {
  const nada = { lleno: false, sueltos: [], completo: true, e: null }, ts = muestras(a, b).map((v) => num(v)), signo = (g: E, t: E = ts[0]): number => signoDe(poner(g, letra, t)) ?? NaN;
  if (cs.some((c) => { const s = signo(c.e); return !(c.tipo === "noNulo" ? s !== 0 && !Number.isNaN(s) : c.tipo === "positivo" ? s > 0 : s >= 0); })) return nada;
  const x: E = { t: "sim", s: letra }, positivos = [...roturas.flatMap((g) => { const s = signo(g); return s > 0 ? [g] : s < 0 ? [neg(g)] : []; }), ...(a?.v ? [menos(x, a.v)] : []), ...(b?.v ? [menos(b.v, x)] : [])];
  const hechos: Hechos = { ...SIN_HECHOS, positivos }, parece = ts.every((t) => signo(e, t) === 0);
  if (parece) {
    if (nula(e, letra, hechos, ts[0]) || constanteCero(e, letra, hechos, ts)) return { ...nada, lleno: true, e: num(0) };
    return { ...nada, completo: false };
  }
  const reducida = intentar(() => { const { C, fs: [f] } = Cuerpo.de([e], hechos, { abrir: false }); return f.n.length ? C.arbolPoli(f.n) : null; }) ?? e;
  if (!contiene(reducida, letra)) return { ...nada, e: simple(reducida) };
  const r = ceros(reducida, letra, hechos), dentro = (z: Cero): boolean => (!a || comparar(z, a) > 0) && (!b || comparar(z, b) < 0);
  if (r.completo && !r.todos) return { lleno: false, completo: true, e: reducida, sueltos: r.ceros.flatMap((z): Suelto[] => {
    const vs = z.periodo && a && b ? enVista(z, [a.n, b.n]) : z.periodo ? null : [z];
    if (vs) return vs.filter(dentro).map((y) => ({ z: y, si: [] }));
    return [{ z, si: [...(a?.v ? [{ tipo: "positivo", e: menos(x, a.v) } as const] : []), ...(b?.v ? [{ tipo: "positivo", e: menos(b.v, x) } as const] : [])] }];
  }) };
  const candidatos = intentar(() => { const { C, fs: [f] } = Cuerpo.de([e], hechos, { abrir: false }); return enCelda(C, f.n, letra, ts[0]); });
  if (candidatos) return { ...nada, e: reducida, sueltos: candidatos.filter((z) => dentro(z) && cumple(e, letra, z)).map((z) => ({ z, si: [] })) };
  const m = pendiente(e, letra, hechos, a, b, ts[0]);
  if (m !== null && signoDe(m) === 0) return nada;
  const y0 = m && a?.v ? poner(e, letra, a.v) : null, y = y0 && (signoDe(y0) === null ? null : y0);
  if (m && y && a?.v) { const z = ceroEn(menos(a.v, div(y, m))); return { ...nada, e: reducida, sueltos: dentro(z) ? [{ z, si: [] }] : [] }; }
  const h = raicesEnTramo(e, letra, [a?.n ?? -Infinity, b?.n ?? Infinity]);
  return { lleno: false, completo: h.completo, e: null, sueltos: h.raices.filter(dentro).map((z) => ({ z, si: [] })) };
}
/** Los ceros de `p` en el tramo, y quizá otros que no lo son: al multiplicar por el conjugado se quita un radical. */
function enCelda(C: Cuerpo, p: Poli, letra: string, t: E): Cero[] | null {
  const i = radicalMayor(C, p);
  if (i === undefined) { const r = ceros(C.arbolPoli(p), letra); return r.completo && !r.todos && r.ceros.every((z) => !z.periodo) ? [...r.ceros] : null; }
  const N = C.norma(p, i);
  // A² = B²ρ² en todo el tramo sin que A + Bρ sea cero: entonces A = Bρ, y queda 2A.
  return enCelda(C, nulaPorNorma(C, N, letra, t) ? C.A.coeficientes(p, i)[0] ?? [] : N, letra, t);
}
/** La derivada, si no cambia en todo el tramo: `arcsin(sin x)` va a trozos rectos. */
function pendiente(e: E, letra: string, hechos: Hechos, a: Cero | null, b: Cero | null, t: E): E | null {
  const d = derivar(e, letra);
  if (!d) return null;
  const signos: E[] = [], medio = evaluar(t);
  for (const abrir of [false, true]) recorrer(intentar(() => { const { C, fs: [f] } = Cuerpo.de([d], hechos, { abrir }); return C.arbol(f); }) ?? num(0), (x) => { if (x.t === "fun" && x.f === "abs") signos.push(x.xs[0]); });
  const positivos = signos.flatMap((g) => {
    const r = cortesDe(g, letra), dentro = !r.completo || !a || !b || r.ceros.some((z) => { const ns = enVista(z, [a.n, b.n]); return !ns || ns.some((y) => y.n > a.n + 1e-9 && y.n < b.n - 1e-9); }), s = evaluar(g, { [letra]: medio });
    return dentro || !s ? [] : [s > 0 ? g : neg(g)];
  });
  return [false, true].reduce<E | null>((sale, abrir) => sale ?? intentar(() => { const { C, fs: [f] } = Cuerpo.de([d], { ...hechos, positivos: [...hechos.positivos, ...positivos] }, { abrir }), y = C.arbol(f); return contiene(y, letra) ? null : y; }), null);
}
/** La derivada es cero en el tramo, y la expresión vale cero en uno de sus puntos: `arctan x + arctan(1/x) − π/2`. */
function constanteCero(e: E, letra: string, hechos: Hechos, ts: readonly E[]): boolean {
  const d = derivar(e, letra);
  if (!d || !ts.every((t) => signoDe(poner(d, letra, t)) === 0)) return false;
  return nula(d, letra, hechos, ts[0]);
}

/** `[0, π] ∪ [2π, 3π]` cada `4π` es `[0, π]` cada `2π`. */
function masCorto(franjas: Franja[], sueltos: Suelto[], T: E): Pick<PorTramos, "franjas" | "sueltos" | "periodo"> {
  for (let m = franjas.length; m > 1; m--) {
    if (franjas.length % m) continue;
    const paso = simple(prod(num(1, m), T)), g = franjas.length / m, corre = (x: Cero | null, y: Cero | null): boolean => Boolean(x && y && mismo(vuelta(x, paso, 1), y));
    if (franjas.every((f, i) => i + g >= franjas.length || (corre(f.desde, franjas[i + g].desde) && corre(f.hasta, franjas[i + g].hasta) && f.cierraDesde === franjas[i + g].cierraDesde && f.cierraHasta === franjas[i + g].cierraHasta))) return { franjas: franjas.slice(0, g), sueltos, periodo: paso };
  }
  return { franjas, sueltos, periodo: T };
}
