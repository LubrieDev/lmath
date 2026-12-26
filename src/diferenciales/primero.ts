import { type E, CER, UN, contiene, div, esNum, igualE, inv, letrasDe, menos, neg, num, poner, pot, prod, sim, sum } from "../expresiones/arbol";
import { ceros, recta } from "../expresiones/ceros";
import { derivar } from "../expresiones/derivar";
import { resolver } from "../expresiones/ecuacion";
import { latex, partes } from "../expresiones/escribir";
import { evaluar } from "../expresiones/evaluar";
import { factorizarLeida } from "../expresiones/factorizar";
import { type Racional, UNO, cociente, esEntero, negado, resta } from "../math/racional";
import { type Hallada, C, cumple, esNula, conC, expandir, exponencial, integrar, logaritmos, masCorta, masLogs, parecen, paso } from "./comun";
import type { NotaEdo, PasoEdo, TipoEdo } from "./contratos";
import { type Edo, ErrorEdo, simple } from "./lectura";

const RAMAS = 4, LARGO_MAXIMO = 400;
const factores = (e: E): readonly E[] => e.t === "prod" ? e.xs.flatMap(factores) : [e];
const integralTex = (e: E, x: string): string => `\\int ${e.t === "sum" ? `\\left(${latex(e)}\\right)` : latex(e)}\\,d${x}`;
const L = latex;

export function hallarPrimero(d: Edo): Hallada {
  const [y] = d.funciones, x = d.libre, f = d.f[0], limpia = simple(f), previos: PasoEdo[] = d.noNulo ? [paso("despejar", `${y}'=${L(limpia)}`)] : [];
  const con = (h: Hallada | null): Hallada | null => h && { ...h, pasos: [...previos, ...h.pasos] };
  if (!contiene(limpia, y)) return con(directa(limpia, x, y))!;
  const l = lineal(limpia, y);
  // Una lineal sin término libre se separa, y así es como se suele escribir.
  const s = l && !esNum(l.q, 0) && contiene(limpia, x) ? null : separar(limpia, x, y);
  if (s) { const h = separable(s.g, s.h, x, y); if (h.explicitas.length || h.implicita || !l) return con(h)!; }
  if (l) return con(resolverLineal(l.p, l.q, x, y))!;
  const otros = [() => bernoulli(limpia, x, y), () => exacta(d.escrita, limpia, x, y, false), () => homogenea(limpia, x, y), () => deUnaRecta(limpia, x, y), () => exacta(d.escrita, limpia, x, y, true), () => riccati(limpia, x, y)];
  let primera: Hallada | null = null;
  for (const o of otros) { const h = o(); if (h && (h.explicitas.length || h.implicita)) return con(h)!; primera ??= h; }
  return con(primera) ?? { tipo: "desconocida", explicitas: [], implicita: null, singulares: [], pasos: [], notas: ["sinMetodo"] };
}
const hallada = (tipo: TipoEdo, pasos: readonly PasoEdo[], mas: Partial<Hallada> = {}): Hallada => ({ tipo, explicitas: [], implicita: null, singulares: [], notas: [], pasos, ...mas });

function directa(g: E, x: string, y: string): Hallada {
  const G = integrar(g, x), p = paso("integrar", `${y}=${integralTex(g, x)}`);
  if (!G) return hallada("directa", [p], { notas: ["sinPrimitiva"] });
  const s = sum(simple(G), C);
  return hallada("directa", [p, paso("solucion", `${y}=${L(s)}`)], { explicitas: [s] });
}

export function lineal(f: E, y: string): { p: E; q: E } | null {
  const d = derivar(f, y), a = d && simple(d);
  return a && !contiene(a, y) ? { p: simple(neg(a)), q: simple(poner(f, y, CER)) } : null;
}
function resolverLineal(p: E, q: E, x: string, y: string): Hallada {
  const P = integrar(p, x), pasos: PasoEdo[] = [paso("queda", `${y}'${conSigno(prod(p, sim(y)))}=${L(q)}`)];
  if (!P) return hallada("lineal", [...pasos, paso("factorIntegrante", `\\mu=e^{${integralTex(p, x)}}`)], { notas: ["sinPrimitiva"] });
  const mu = exponencial(P), dentro = simple(prod(mu, q)), I = integrar(dentro, x);
  pasos.push(paso("factorIntegrante", `\\mu=e^{${integralTex(p, x)}}=${L(mu)}`), paso("multiplicar", `\\left(${L(simple(prod(mu, sim(y))))}\\right)'=${L(dentro)}`));
  if (!I) return hallada("lineal", [...pasos, paso("integrar", `${L(simple(prod(mu, sim(y))))}=${integralTex(dentro, x)}`)], { notas: ["sinPrimitiva"] });
  const H = simple(I), particular = masCorta(simple(div(H, mu)), expandir(simple(div(H, mu)))), s = sum(particular, simple(div(C, mu)));
  pasos.push(paso("integrar", `${L(simple(prod(mu, sim(y))))}=${L(sum(H, C))}`), paso("despejarY", `${y}=${L(s)}`));
  return hallada("lineal", pasos, { explicitas: [s] });
}
const conSigno = (e: E): string => { const t = L(simple(e)); return t.startsWith("-") ? t : `+${t}`; };

/** `f = g(x)·h(y)`: por factores, y si no se ven, comparando con sus valores en un punto. */
export function separar(f: E, x: string, y: string): { g: E; h: E } | null {
  if (!contiene(f, x)) return { g: UN, h: f };
  const parte = (e: E): { g: E; h: E } | null => {
    const g: E[] = [], h: E[] = [];
    for (const u of factores(e)) {
      if (!contiene(u, y)) g.push(u);
      else if (!contiene(u, x)) h.push(u);
      else if (u.t === "pot" && !contiene(u.b, x) && !contiene(u.b, y)) {
        const xs = u.e.t === "sum" ? u.e.xs : [u.e];
        if (xs.some((s) => contiene(s, x) && contiene(s, y))) return null;
        g.push(pot(u.b, sum(...xs.filter((s) => !contiene(s, y))))); h.push(pot(u.b, sum(...xs.filter((s) => contiene(s, y)))));
      } else return null;
    }
    return { g: prod(...g), h: prod(...h) };
  };
  const vista = parte(f) ?? parte(factorizarLeida({ e: f, noNegativos: [] }).e);
  if (vista) return vista;
  for (const [a, b] of [[1, 1], [2, 1], [1, 2], [3, 2]]) {
    const k = simple(poner(poner(f, x, num(a)), y, num(b))), n = evaluar(k);
    if (!Number.isFinite(n) || Math.abs(n) < 1e-9) continue;
    if (!parecen(div(prod(poner(f, y, num(b)), poner(f, x, num(a))), k), f)) return null;
    const g = simple(poner(f, y, num(b))), h = simple(div(poner(f, x, num(a)), k));
    return esNula(menos(prod(g, h), f)) ? { g, h } : null;
  }
  return null;
}

/** Las constantes con las que `h` se anula: ahí no se puede dividir, y son soluciones por sí mismas. */
function constantesDe(h: E, y: string): E[] {
  const z = ceros(h, y);
  return z.ceros.filter((c) => c.v && !c.periodo).map((c) => c.v!);
}
export function separable(g0: E, h0: E, x: string, y: string, como: TipoEdo = "separable"): Hallada {
  // Los números sueltos, del lado de la x.
  const ks = factores(h0).filter((u) => u.t === "num"), h = prod(...factores(h0).filter((u) => u.t !== "num")), g = simple(prod(...ks, g0));
  const singulares = constantesDe(h, y), entre = simple(inv(h)), pasos: PasoEdo[] = [paso("separar", `${entre.t === "sum" ? `\\left(${L(entre)}\\right)` : L(entre)}\\,d${y}=${esNum(g, 1) ? "" : g.t === "sum" ? `\\left(${L(g)}\\right)\\,` : `${L(g)}\\,`}d${x}`)];
  const H = integrarFraccion(entre, y), G = integrar(g, x);
  if (!H || !G) return hallada(como, [...pasos, paso("integrar", `${integralTex(entre, y)}=${integralTex(g, x)}`)], { singulares, notas: ["sinPrimitiva"] });
  const [Hs, Gs] = [masCorta(simple(H), H), simple(G)];
  pasos.push(paso("integrar", `${L(Hs)}=${L(sum(Gs, C))}`));
  const explicitas = despejarY(masLogs(H), Gs, y).map(conC).filter((e) => L(e).length < LARGO_MAXIMO && cumple(e, prod(g, h), x, y));
  if (explicitas.length) pasos.push(paso("despejarY", explicitas.map((e) => `${y}=${L(e)}`).join(",\\quad ")));
  return hallada(como, pasos, { explicitas, implicita: explicitas.length ? null : menos(Hs, Gs), singulares: singulares.filter((v) => !explicitas.some((e) => esNula(menos(poner(e, "C", CER), v)))), notas: explicitas.length ? [] : ["implicita"] });
}
/** Una fracción con denominador factorizable se integra por sus fracciones simples. */
function integrarFraccion(e: E, y: string): E | null {
  const p = integrar(e, y);
  if (p) return p;
  const [n, d] = partes(e), f = factorizarLeida({ e: d, noNegativos: [] }).e;
  return igualE(f, d) ? null : integrar(div(n, f), y);
}

const mcd = (a: bigint, b: bigint): bigint => { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) [a, b] = [b, a % b]; return a; };
/** `H(y) = G(x) + C`, despejando `y`. La constante absorbe signos y factores. */
function despejarY(H: E, G: E, y: string): E[] {
  const { logs, resto } = logaritmos(H), conY = logs.filter((l) => contiene(l.u, y));
  if (conY.length && !contiene(resto, y)) {
    const d = conY.reduce((m, l) => m * l.k.d / mcd(m, l.k.d), 1n), g = conY.reduce((m, l) => mcd(m, l.k.n * (d / l.k.d)), 0n);
    let q: Racional = cociente({ n: g, d: 1n }, { n: d, d: 1n });
    if (conY.every((l) => l.k.n < 0n)) q = negado(q);
    const K = prod(C, exponencial(masLogs(prod(num(cociente(UNO, q)), G)))), e = conY.map((l) => ({ u: l.u, n: cociente(l.k, q) }));
    const arriba = prod(...e.filter((l) => l.n.n > 0n).map((l) => pot(l.u, num(l.n)))), abajo = prod(...e.filter((l) => l.n.n < 0n).map((l) => pot(l.u, num(negado(l.n)))));
    const r = recta(expandir(menos(arriba, prod(sim("K_0"), abajo))), y);
    if (r) return [ordenada(simple(poner(simple(neg(div(r.b, r.a))), "K_0", K)))];
    return ramas(`${L(poner(div(arriba, abajo), y, sim("y")))}=c`, simple(K));
  }
  const k = H.t === "prod" && H.xs[0].t === "num" ? H.xs[0].v : UNO, H1 = k === UNO ? H : prod(num(cociente(UNO, k)), H);
  return ramas(`${L(poner(H1, y, sim("y")))}=c`, sum(simple(prod(num(cociente(UNO, k)), G)), C));
}
const ordenada = (e: E): E => masCorta(e, simple(expandir(e)));
function ramas(tex: string, c: E): E[] {
  const r = resolver(tex, { letra: "y", conPasos: false, especiales: false });
  if (r.estado !== "soluciones" || r.soluciones.length > RAMAS || r.soluciones.some((s) => !s.v || s.periodo)) return [];
  return r.soluciones.map((s) => simple(poner(s.v!, "c", c)));
}

/** `y' + p·y = q·yⁿ`. */
function bernoulli(f: E, x: string, y: string): Hallada | null {
  const abierta = expandir(f), porGrado = new Map<string, { n: Racional; cs: E[] }>();
  for (const s of abierta.t === "sum" ? abierta.xs : [abierta]) {
    const con = factores(s).filter((u) => contiene(u, y)), u = con[0];
    if (con.length !== 1) return null;
    const n = u.t === "sim" ? UNO : u.t === "pot" && u.b.t === "sim" && u.b.s === y && u.e.t === "num" ? u.e.v : null;
    if (!n) return null;
    const k = `${n.n}/${n.d}`, g = porGrado.get(k) ?? { n, cs: [] };
    g.cs.push(prod(...factores(s).filter((v) => v !== u)));
    porGrado.set(k, g);
  }
  const uno = porGrado.get("1/1"), otro = [...porGrado.values()].find((g) => g !== uno);
  if (!uno || !otro || porGrado.size !== 2) return null;
  const n = otro.n, m = resta(UNO, n), a = simple(sum(...uno.cs)), b = simple(sum(...otro.cs)), u = "u";
  const p = simple(prod(num(negado(m)), a)), q = simple(prod(num(m), b)), l = resolverLineal(p, q, x, u);
  const pasos = [paso("queda", `${y}'${conSigno(neg(prod(a, sim(y))))}=${L(simple(prod(b, pot(sim(y), num(n)))))}`), paso("cambio", `u=${L(pot(sim(y), num(m)))}`), ...l.pasos];
  const singulares = n.n > 0n ? [CER] : [];
  if (!l.explicitas.length) return hallada("bernoulli", pasos, { singulares, notas: l.notas });
  const s = l.explicitas[0], r = cociente(UNO, m), base = simple(pot(s, num(r))), par = m.n % 2n === 0n && esEntero(m);
  const explicitas = (par ? [base, simple(neg(base))] : [base]).filter((e) => cumple(e, f, x, y));
  if (!explicitas.length) return hallada("bernoulli", pasos, { implicita: simple(menos(prod(pot(sim(y), num(m)), exponencial(integrar(p, x)!)), poner(prod(s, exponencial(integrar(p, x)!)), "C", CER))), singulares, notas: ["implicita"] });
  pasos.push(paso("deshacer", explicitas.map((e) => `${y}=${L(e)}`).join(",\\quad ")));
  return hallada("bernoulli", pasos, { explicitas, singulares });
}

/** `f` solo depende de `y/x`. */
function homogenea(f: E, x: string, y: string): Hallada | null {
  if (!parecen(poner(poner(f, x, prod(num(3, 2), sim(x))), y, prod(num(3, 2), sim(y))), f)) return null;
  const v = "v", F = simple(poner(f, y, prod(sim(x), sim(v))));
  if (contiene(F, x)) return null;
  const h = simple(menos(F, sim(v)));
  if (esNum(h, 0) || !contiene(h, v)) return null;
  const s = separable(inv(sim(x)), h, x, v, "homogenea"), vuelta = (e: E): E => masCorta(simple(prod(sim(x), e)), expandir(prod(sim(x), e)));
  const explicitas = s.explicitas.map(vuelta).filter((e) => cumple(e, f, x, y)), implicita = explicitas.length || !s.implicita ? null : poner(s.implicita, v, div(sim(y), sim(x)));
  const pasos = [paso("cambio", `${y}=v${x},\\quad ${y}'=v+${x}v'`), paso("queda", `${x}v'=${L(h)}`), ...s.pasos];
  if (explicitas.length) pasos.push(paso("deshacer", explicitas.map((e) => `${y}=${L(e)}`).join(",\\quad ")));
  return hallada("homogenea", pasos, { explicitas, implicita, singulares: s.singulares.map((c) => simple(prod(c, sim(x)))), notas: explicitas.length ? [] : s.notas.length ? s.notas : ["implicita"] });
}

/** `f` solo depende de `u = y + r·x`: entonces `u' = r + f(u)` se separa. */
function deUnaRecta(f: E, x: string, y: string): Hallada | null {
  const fx = derivar(f, x), fy = derivar(f, y), r = fx && fy && simple(div(fx, fy));
  if (!r || r.t !== "num") return null;
  const F = simple(poner(f, y, menos(sim("u"), prod(r, sim(x))))), h = simple(sum(F, r));
  if (contiene(F, x) || !contiene(h, "u")) return null;
  const cambio = simple(sum(sim(y), prod(r, sim(x)))), s = separable(UN, h, x, "u", "sustitucion"), vuelta = (e: E): E => simple(menos(e, prod(r, sim(x))));
  const explicitas = s.explicitas.map(vuelta).filter((e) => cumple(e, f, x, y)), implicita = explicitas.length || !s.implicita ? null : poner(s.implicita, "u", cambio);
  const pasos = [paso("cambio", `u=${L(cambio)}`), paso("queda", `u'=${L(h)}`), ...s.pasos];
  if (explicitas.length) pasos.push(paso("deshacer", explicitas.map((e) => `${y}=${L(e)}`).join(",\\quad ")));
  return hallada("sustitucion", pasos, { explicitas, implicita, singulares: s.singulares.map(vuelta), notas: s.notas });
}

/** `m dx + n dy = 0` con `∂m/∂y = ∂n/∂x`, quizá después de multiplicar por un factor de una sola letra. */
function exacta({ m, n }: { m: E; n: E }, f: E, x: string, y: string, conFactor: boolean): Hallada | null {
  const [arriba, abajo] = partes(f), sinDenominador = (a: E, b: E): [E, E] => { const [n1, d1] = partes(simple(a)), [n2, d2] = partes(simple(b)); return [simple(prod(n1, d2)), simple(prod(n2, d1))]; };
  for (const [M, N] of [[m, n], sinDenominador(m, n), [neg(arriba), abajo]] as [E, E][]) {
    const my = derivar(M, y), nx = derivar(N, x);
    if (!my || !nx) continue;
    const dif = simple(menos(my, nx)), cabeza = [paso("queda", `${suma(M)}\\,d${x}${N.t === "sum" ? `+${suma(N)}` : conSigno(N)}\\,d${y}=0`)];
    if (esNula(dif)) { const h = potencial(M, N, x, y, "exacta", [...cabeza, paso("comprobarExacta", `\\frac{\\partial M}{\\partial ${y}}=\\frac{\\partial N}{\\partial ${x}}=${L(simple(my))}`)], f); if (h) return h; continue; }
    if (!conFactor) continue;
    for (const [letra, r] of [[x, div(dif, N)], [y, div(neg(dif), M)]] as const) {
      const t = simple(r);
      if (letrasDe(t).some((l) => l !== letra)) continue;
      const T = integrar(t, letra), mu = T && exponencial(T);
      if (!mu) continue;
      const h = potencial(simple(expandir(prod(mu, M))), simple(expandir(prod(mu, N))), x, y, "factor", [...cabeza, paso("factorIntegrante", `\\mu\\left(${letra}\\right)=${L(mu)}`)], f);
      if (h) return h;
    }
  }
  return null;
}
const suma = (e: E): string => e.t === "sum" ? `\\left(${L(e)}\\right)` : L(e);
function potencial(M: E, N: E, x: string, y: string, tipo: TipoEdo, pasos: PasoEdo[], f: E): Hallada | null {
  const A = integrar(expandir(M), x) ?? integrar(M, x), Ay = A && derivar(A, y);
  if (!A || !Ay) return null;
  const resto = simple(menos(N, Ay)), B = contiene(resto, x) ? null : esNum(resto, 0) ? CER : integrar(resto, y);
  if (!B) return null;
  const F = sum(simple(A), simple(B)), Fx = derivar(F, x), Fy = derivar(F, y);
  if (!Fx || !Fy || !esNula(sum(Fx, prod(Fy, f)))) return null;
  return hallada(tipo, [...pasos, paso("potencial", `F=${integralTex(M, x)}=${L(simple(A))}+\\varphi\\left(${y}\\right)`), paso("derivarPotencial", `\\varphi'\\left(${y}\\right)=${L(resto)}`), paso("solucion", `${L(F)}=C`)], { implicita: F, notas: ["implicita"] });
}

/** `y' = a + b·y + c·y²` cuando se conoce una solución de la forma `k·xᵐ`. */
function riccati(f: E, x: string, y: string): Hallada | null {
  const d1 = derivar(f, y), d2 = d1 && derivar(simple(d1), y), c2 = d2 && simple(d2);
  if (!d1 || !c2 || contiene(c2, y) || esNum(c2, 0)) return null;
  const c = simple(prod(num(1, 2), c2)), b = simple(poner(d1, y, CER));
  for (const m of [0, 1, -1]) {
    const y1 = prod(sim("k"), pot(sim(x), num(m))), r = simple(menos(derivar(y1, x)!, poner(f, y, y1))), r1 = simple(poner(r, x, UN));
    if (!contiene(r1, "k")) continue;
    for (const z of ceros(r1, "k").ceros) {
      if (!z.v || z.periodo) continue;
      const s1 = simple(poner(y1, "k", z.v));
      if (!esNula(menos(derivar(s1, x)!, poner(f, y, s1)))) continue;
      const l = resolverLineal(simple(sum(b, prod(num(2), c, s1))), simple(neg(c)), x, "u"), pasos = [paso("particularConocida", `${y}_{1}=${L(s1)}`), paso("cambio", `${y}=${y}_{1}+\\frac{1}{u}`), ...l.pasos];
      if (!l.explicitas.length) continue;
      const e = masCorta(sum(s1, simple(inv(l.explicitas[0]))), simple(sum(s1, inv(l.explicitas[0]))));
      if (!cumple(e, f, x, y)) continue;
      return hallada("riccati", [...pasos, paso("deshacer", `${y}=${L(e)}`)], { explicitas: [e], singulares: [s1] });
    }
  }
  return null;
}

// ── La solución que pasa por un punto ──
const cerca = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-7 * Math.max(1, Math.abs(a), Math.abs(b));
/** `y = e`, o `e = c` si no se despeja. */
export type Pasa = { readonly e: E; readonly c: E | null } | NotaEdo;
/** `llega`: el valor de la solución numérica, que no sabe nada de la fórmula. */
export function porElPunto(...a: Parameters<typeof buscarPorElPunto>): Pasa {
  // En la constante buscada puede haber una división entre cero que solo se ve al simplificar.
  try { return buscarPorElPunto(...a); } catch (x) { if (x instanceof ErrorEdo) throw x; return "soloNumerica"; }
}
function buscarPorElPunto(h: Hallada, d: Edo, en: E, vale: E, llega: (x: number) => number | null): Pasa {
  const [y] = d.funciones, x = d.libre, x0 = evaluar(en), y0 = evaluar(vale), v0 = { [x]: x0, [y]: y0 }, f0 = evaluar(d.f[0], v0);
  if (!Number.isFinite(f0)) return "fueraDominio";
  const fy = derivar(d.f[0], y), unica = fy !== null && Number.isFinite(evaluar(fy, v0));
  const constante = h.singulares.find((s) => cerca(evaluar(s, v0), y0) && esNula(menos(poner(s, x, en), vale)));
  if (constante) return unica ? { e: constante, c: null } : "sinUnicidad";
  if (!unica && fy !== null) return "sinUnicidad";
  const comprobada = (e: E): boolean => {
    if (!cerca(evaluar(e, v0), y0)) return false;
    let vistos = 0;
    for (const dx of [0.13, -0.11, 0.021, -0.017, 0.0031, -0.0029]) {
      const w = llega(x0 + dx), v = evaluar(e, { [x]: x0 + dx });
      if (w === null || !Number.isFinite(v)) continue;
      if (Math.abs(w - v) > 1e-6 * Math.max(1, Math.abs(w))) return false;
      vistos++;
    }
    return vistos >= 2;
  };
  for (const rama of h.explicitas) {
    const F = poner(rama, x, en), l = recta(F, "C"), cs: E[] = [];
    if (l) cs.push(simple(div(menos(vale, l.b), l.a)));
    else {
      const r = resolver(`${L(poner(simple(F), "C", sim("c")))}=${L(vale)}`, { letra: "c", conPasos: false, especiales: false });
      cs.push(...r.soluciones.filter((s) => s.v).map((s) => s.v!));
    }
    for (const c of cs) {
      if (!Number.isFinite(evaluar(c))) continue;
      const s = poner(rama, "C", c), e = [simple(s), s, simple(expandir(s))].filter(comprobada);
      if (e.length) return { e: masCorta(...e), c: null };
    }
  }
  if (h.implicita) {
    const c = simple(poner(poner(h.implicita, x, en), y, vale));
    if (Number.isFinite(evaluar(c))) return { e: h.implicita, c };
  }
  return "soloNumerica";
}
