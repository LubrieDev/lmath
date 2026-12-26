// Las condiciones de una expresión, resueltas y escritas: `x ≥ 0`, `x ≠ 1`, `x ≠ π/2 + kπ`.

import { type ConjuntoReal, type Corte, type Tramo, condicionLatex, pruebas, tramosDe } from "../solver/conjuntoReal";
import { decimalLatex } from "../solver/valorExacto";
import { desdeNumero, esEntero } from "../math/racional";
import { type E, div, letrasDe, menos, num, poner, porIncognita, pot, prod, sim, sum } from "./arbol";
import { type Cero, anula, ceros, fundir, recta, simple } from "./ceros";
import { type Condicion, hechosDe } from "./condicionesEscritas";
import { Cuerpo, SIN_HECHOS } from "./cuerpo";
import { latex, simboloLatex } from "./escribir";
import { evaluar } from "./evaluar";
import { signoDe } from "./fino";
import { intentar } from "./formas";
import { rango } from "./rango";
import { cortesDe, ordenados } from "./tramos";

export interface Descripcion {
  readonly tex: readonly string[];
  /** Ningún número real las cumple. */
  readonly vacia: boolean;
  /** Las cumplen solo estos números sueltos. */
  readonly puntos?: readonly Cero[];
  /** El conjunto que las cumple, si es de una sola letra y no se repite. */
  readonly tramos?: readonly Tramo[];
}

export const valorTex = (z: Cero): string => z.v ? latex(z.v) : `{\\approx}${decimalLatex(z.n)}`;
/** `π/2 + kπ`. */
export function familiaTex(z: Cero, k = "k"): string {
  if (!z.periodo) return valorTex(z);
  const vuelta = prod(sim(k), z.periodo);
  if (!z.v) return `${valorTex(z)}+${latex(vuelta)}`;
  return z.v.t === "num" && z.v.v.n === 0n ? latex(vuelta) : latex(sum(z.v, vuelta));
}
/** Una letra para las vueltas que la expresión no use ya. */
export const letraEntera = (letras: readonly string[]): string => ["k", "m", "j"].find((l) => !letras.includes(l)) ?? "k";

export const corte = (z: Cero): Corte => ({ valor: z.n, tex: z.v ? latex(z.v) : decimalLatex(z.n), exacto: z.v !== null });
const SIGNO = { noNulo: "\\ne 0", noNegativo: "\\ge 0", positivo: "> 0", entero: "\\in\\mathbb{Z}" } as const;
export function suelta(c: Condicion): string {
  const e = simple(c.e), negativo = (y: E): boolean => { const n = y.t === "prod" ? y.xs[0] : y; return n.t === "num" && n.v.n < 0n; };
  if (e.t === "sum" && e.xs.length === 2 && c.tipo !== "entero" && negativo(e.xs[0]) !== negativo(e.xs[1])) {
    const [m, p] = negativo(e.xs[0]) ? e.xs : [e.xs[1], e.xs[0]];
    return `${latex(p)}${SIGNO[c.tipo].replace(" 0", " ")}${latex(simple(menos(num(0), m)))}`;
  }
  if (e.t === "prod" && negativo(e) && (c.tipo === "positivo" || c.tipo === "noNegativo")) return `${latex(simple(menos(num(0), e)))}${c.tipo === "positivo" ? "< 0" : "\\le 0"}`;
  return `${latex(e)}${SIGNO[c.tipo]}`;
}
/** Los factores positivos no cambian el signo: `T|g| ≥ 0` es `T ≥ 0` si `g ≠ 0`. */
function sinPositivos(c: Condicion, puestas: readonly Condicion[]): Condicion {
  if (c.tipo !== "positivo" && c.tipo !== "noNegativo") return c;
  return intentar(() => {
    const { C, fs: [f] } = Cuerpo.de([c.e], hechosDe(puestas), { abrir: false }), [n, d] = [f.n, f.d].map((p) => C.A.factorizar(p)), signo = (n.contenido.n < 0n) === (d.contenido.n < 0n) ? 1 : -1;
    const todos = [...n.factores, ...d.factores], quedan = todos.filter(({ p }) => !C.garantiza({ n: p, d: C.A.uno() }, true));
    return quedan.length === todos.length ? null : { tipo: c.tipo, e: prod(num(signo), ...[n, d].map((x, i) => prod(...x.factores.filter((y) => quedan.includes(y)).map(({ p, k }) => pot(C.arbolPoli(p), num(i ? -k : k)))))) };
  }) ?? c;
}

const enPunto = (c: Condicion, letra: string, x: number, z: Cero | null): boolean => {
  if (z?.v) return constanteVale({ tipo: c.tipo, e: poner(c.e, letra, z.v) });
  let v = evaluar(c.e, { [letra]: x });
  // Entre dos cortes muy juntos la expresión es diminuta, pero no cero.
  if (!z && Math.abs(v) < 1e-9) v = signoDe(poner(c.e, letra, num(desdeNumero(x)))) ?? v;
  const cero = Math.abs(v) < (z ? 1e-9 : 1e-14);
  return c.tipo === "noNulo" ? !cero : c.tipo === "noNegativo" ? cero || v > 0 : !cero && v > 0;
};
export function constanteVale(c: Condicion): boolean {
  const v = evaluar(c.e);
  if (c.tipo === "entero") return c.e.t === "num" ? esEntero(c.e.v) : Number.isInteger(v) || (Math.abs(v - Math.round(v)) < 1e-9 && signoDe(menos(c.e, num(Math.round(v)))) === 0);
  const s = signoDe(c.e);
  if (s !== null) return c.tipo === "noNulo" ? s !== 0 : c.tipo === "noNegativo" ? s >= 0 : s > 0;
  if (Number.isNaN(v)) return false;
  const nulo = Math.abs(v) < 1e-9 && anula(c.e);
  return c.tipo === "noNulo" ? !nulo : c.tipo === "noNegativo" ? nulo || v > 0 : !nulo && v > 0;
}

/** `x²/y > 0` es `x ≠ 0` con `y > 0`. */
function sinCuadrados(c: Condicion): Condicion[] {
  return intentar(() => {
    const { C, fs: [f] } = Cuerpo.de([c.e], SIN_HECHOS, { abrir: false }), n = C.A.factorizar(f.n), d = C.A.factorizar(f.d), fs = [...n.factores, ...d.factores].filter(({ p }) => C.signo(p) !== "+");
    const pares = fs.filter(({ k }) => k % 2 === 0), impares = fs.filter(({ k }) => k % 2 === 1);
    if (!pares.length) return null;
    const signo = (n.contenido.n < 0n) === (d.contenido.n < 0n) ? 1 : -1;
    return [...pares.map(({ p }): Condicion => ({ tipo: "noNulo", e: C.arbolPoli(p) })), { tipo: "positivo" as const, e: prod(num(signo), ...impares.map(({ p }) => C.arbolPoli(p))) }];
  }) ?? [c];
}
/** Los factores de «esto no es cero», cada uno con las letras justas. */
function partir(c: Condicion): Condicion[] {
  const base = c.tipo === "noNulo" ? simple(c.e) : null;
  if (base?.t === "pot" && base.e.t === "num" && base.e.v.d > 1n) return partir({ tipo: c.tipo, e: base.b });
  const raizPar = c.tipo === "positivo" || c.tipo === "noNegativo" ? simple(c.e) : null;
  if (raizPar?.t === "pot" && raizPar.e.t === "num" && raizPar.e.v.d % 2n === 0n && raizPar.e.v.n > 0n) return partir({ tipo: c.tipo, e: raizPar.b });
  if (c.tipo === "positivo" && letrasDe(c.e).length > 1) return sinCuadrados(c);
  if (c.tipo !== "noNulo") return [c];
  return intentar(() => {
    const { C, fs: [f] } = Cuerpo.de([c.e], SIN_HECHOS, { abrir: false });
    if (!f.n.length) return [{ tipo: c.tipo, e: num(0) }];
    return C.A.factorizar(f.n).factores.filter(({ p }) => C.signo(p)?.length !== 1).map(({ p }): Condicion => ({ tipo: "noNulo", e: C.arbolPoli(p) }));
  }) ?? [c];
}

function deUnaLetra(cs: readonly Condicion[], letra: string, k: string): Descripcion {
  const x = simboloLatex(letra), tex: string[] = [], enteros = cs.filter((c) => c.tipo === "entero"), entera = enteros.find((c) => { const r = recta(c.e, letra); return r?.a.t === "num" && r.a.v.d === 1n && (r.a.v.n === 1n || r.a.v.n === -1n) && r.b.t === "num" && esEntero(r.b.v); });
  const cortes: Cero[] = [], familias: Cero[] = [], usan: Condicion[] = [], aparte: string[] = [];
  for (const c of cs) {
    if (c.tipo === "entero") continue;
    const piezas = c.tipo === "noNulo" ? [enPiezas(c.e, letra)] : [enPiezas(c.e, letra), polos(c.e, letra)];
    if (piezas[0].todos && c.tipo !== "noNegativo") return { tex: [], vacia: true };
    if (piezas.some((p) => !p.completo) || (c.tipo !== "noNulo" && piezas.some((p) => p.ceros.some((z) => z.periodo)))) { aparte.push(suelta(c)); continue; }
    for (const z of piezas.flatMap((p) => p.ceros)) if (z.periodo) familias.push(z); else cortes.push(z);
    if (c.tipo !== "noNulo" || piezas[0].ceros.some((z) => !z.periodo)) usan.push(c);
  }
  const puestos = ordenados(cortes), todos = puestos.map(corte), dentro = (v: number, z: Cero | null = null): boolean => usan.every((c) => enPunto(c, letra, v, z));
  const conjunto: ConjuntoReal = { cortes: todos, intervalos: pruebas(todos).map((v) => dentro(v)), puntos: puestos.map((z) => dentro(z.n, z)) };
  if (!conjunto.intervalos.some(Boolean) && !conjunto.puntos.some(Boolean)) return { tex: [], vacia: true };
  const puntos = !conjunto.intervalos.some(Boolean) && !enteros.length && !aparte.length && !familias.length ? puestos.filter((_, i) => conjunto.puntos[i]) : null;
  const esHueco = (i: number): boolean => conjunto.intervalos[i] && conjunto.intervalos[i + 1] && !conjunto.puntos[i];
  const huecos = todos.filter((c, i) => esHueco(i) && !(entera && !Number.isInteger(c.valor)));
  const lleno: ConjuntoReal = {
    cortes: todos.filter((_, i) => conjunto.intervalos[i] !== conjunto.intervalos[i + 1] || conjunto.puntos[i] !== conjunto.intervalos[i] && !esHueco(i)),
    puntos: conjunto.puntos.filter((_, i) => conjunto.intervalos[i] !== conjunto.intervalos[i + 1] || conjunto.puntos[i] !== conjunto.intervalos[i] && !esHueco(i)),
    intervalos: [conjunto.intervalos[0], ...conjunto.intervalos.slice(1).filter((_, i) => conjunto.intervalos[i] !== conjunto.intervalos[i + 1] || conjunto.puntos[i] !== conjunto.intervalos[i] && !esHueco(i))],
  };
  if (entera) tex.push(`${x}\\in\\mathbb{Z}`); else for (const c of enteros) tex.push(suelta(c));
  const base = condicionLatex(tramosDe(lleno), x);
  if (base) tex.push(base);
  for (const h of huecos) tex.push(`${x}\\ne ${h.exacto ? h.tex : `{\\approx}${h.tex}`}`);
  const dentroDe = (z: Cero): boolean => { const p = evaluar(z.periodo!); return Array.from({ length: 41 }, (_, i) => z.n + (i - 20) * p).some((v) => dentro(v)); };
  for (const z of fundir(familias)) if (z.periodo && dentroDe(z)) tex.push(`${x}\\ne ${familiaTex(z, k)}`);
  return { tex: [...tex, ...new Set(aparte)], vacia: false, ...(puntos ? { puntos } : {}), ...(enteros.length || aparte.length || familias.length ? {} : { tramos: tramosDe(conjunto) }) };
}
/** Si `e` se anula en intervalos enteros, cuentan sus extremos. */
function enPiezas(e: E, letra: string): ReturnType<typeof ceros> {
  const r = ceros(e, letra);
  return r.tramo ? { ...r, ...cortesDe(e, letra) } : r;
}
/** Donde `e` deja de existir por una división: ahí también puede cambiar de signo. */
function polos(e: E, letra: string): ReturnType<typeof ceros> {
  return intentar(() => { const { C, fs: [f] } = Cuerpo.de([e], SIN_HECHOS, { abrir: false }); return ceros(C.arbolPoli(f.d), letra); }) ?? { ...ceros(num(1), letra), completo: false };
}

/** `1 + sin x ≥ 0` se cumple siempre: no hay que pedirlo. */
const siempre = (c: Condicion): boolean => { const [a] = rango(c.e); return letrasDe(c.e).length > 0 && (c.tipo === "noNegativo" ? a >= 0 : c.tipo === "positivo" && a > 0); };
/** `−(a−b)/(a−b) ≥ 0` no depende de las letras: es `−1 ≥ 0`. */
function sinLetras(c: Condicion): Condicion {
  if (letrasDe(c.e).length < 2 || c.tipo === "entero") return c;
  const e = simple(c.e);
  return letrasDe(e).length ? c : { tipo: c.tipo, e };
}
export function describir(cs: readonly Condicion[]): Descripcion {
  const partidas = cs.filter((c) => !siempre(c)).flatMap(partir).map(sinLetras).filter((c) => !siempre(c)), letras = [...new Set(cs.flatMap((c) => letrasDe(c.e)))].sort(), k = letraEntera(letras), tex: string[] = [];
  if (partidas.some((c) => !letrasDe(c.e).length && !constanteVale(c))) return { tex: [], vacia: true };
  const solas: Condicion[] = [];
  let tramos: Descripcion["tramos"];
  for (const letra of letras) {
    const suyas = partidas.filter((c) => { const l = letrasDe(c.e); return l.length === 1 && l[0] === letra; });
    if (!suyas.length) continue;
    const d = deUnaLetra(suyas, letra, k);
    if (d.vacia) return d;
    tex.push(...d.tex); solas.push(...suyas); tramos = d.tramos;
    if (d.puntos && letras.length === 1) return { tex: [...new Set(tex)], vacia: false, puntos: d.puntos, tramos };
  }
  const FUERZA = { entero: 0, positivo: 1, noNulo: 2, noNegativo: 3 } as const, varias = partidas.filter((c) => letrasDe(c.e).length > 1).sort((p, q) => FUERZA[p.tipo] - FUERZA[q.tipo]), puestas: Condicion[] = [...solas];
  const positivas = varias.filter((c) => c.tipo === "positivo").slice(0, 4);
  // `u > 0` y `v > 0` con `u + v ≤ 0`: no pueden darse a la vez.
  if (positivas.some((c, i) => positivas.slice(i + 1).some((d) => intentar(() => { const { C, fs: [f] } = Cuerpo.de([menos(num(0), sum(c.e, d.e))], hechosDe(solas), { abrir: false }); return C.garantiza(f, false); }) ?? false))) return { tex: [], vacia: true };
  for (const entera of varias) {
    const c = sinPositivos(entera, puestas);
    if (!letrasDe(c.e).length) { if (constanteVale(c)) continue; return { tex: [], vacia: true }; }
    const imposible = c.tipo === "positivo" && (intentar(() => { const { C, fs: [f] } = Cuerpo.de([menos(num(0), c.e)], hechosDe(puestas), { abrir: false }); return C.garantiza(f, false); }) ?? false);
    if (imposible) return { tex: [], vacia: true };
    const sobra = intentar(() => {
      const { C, fs: [f] } = Cuerpo.de([c.e], hechosDe(puestas), { abrir: false });
      return c.tipo === "noNulo" ? C.nuncaNulo(f.n) : c.tipo === "entero" ? C.esEnteroSeguro(f) : C.garantiza(f, c.tipo === "positivo");
    }) ?? false;
    if (sobra) continue;
    puestas.push(c);
    tex.push(despejada(c) ?? suelta(c));
  }
  return { tex: [...new Set(tex)], vacia: false, ...(tramos && letras.length === 1 ? { tramos } : {}) };
}
/** `x − y ≠ 0` como `x ≠ y`. */
export function despejada(c: Condicion, letras: readonly string[] = porIncognita(letrasDe(c.e))): string | null {
  if (c.tipo === "entero") return null;
  for (const letra of letras) {
    const r = recta(c.e, letra);
    if (!r || r.a.t !== "num") continue;
    const signo = c.tipo === "noNulo" ? "\\ne" : c.tipo === "positivo" ? (r.a.v.n > 0n ? ">" : "<") : r.a.v.n > 0n ? "\\ge" : "\\le";
    return `${simboloLatex(letra)}${signo} ${latex(simple(div(menos(num(0), r.b), r.a)))}`;
  }
  return null;
}
