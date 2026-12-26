import { type E, CER, contiene, div, esNum, menos, neg, num, poner, prod, sim, sum } from "../expresiones/arbol";
import { ceros } from "../expresiones/ceros";
import { derivar } from "../expresiones/derivar";
import { latex } from "../expresiones/escribir";
import { compilarVarias, evaluar } from "../expresiones/evaluar";
import { decimalALatex, solucionALatex, solucionTransportable } from "../host/info/latexSolucion";
import { resolverBloque } from "../math/resolverSistema";
import { type Hallada, C1, C2, esNula, masCorta, paso } from "./comun";
import type { ClaseEquilibrio, Equilibrio, NotaEdo, PasoEdo } from "./contratos";
import { type Edo, type Grupo, D1, simple } from "./lectura";
import { baseDe, dosPorDos } from "./segundo";

const L = latex, CUANTOS = 24;

/** La clase del punto donde la derivada es `[[a, b], [c, d]]`. `lineal`: la ecuación es esa matriz, y no solo se le parece de cerca. */
export function claseDe(T: number, D: number, disc: number, lineal: boolean): ClaseEquilibrio {
  if (D < 0) return "silla";
  if (D === 0) return lineal ? "degenerado" : "sinDecidir";
  if (T === 0) return lineal ? "centro" : "sinDecidir";
  return disc < 0 ? (T < 0 ? "focoEstable" : "focoInestable") : T < 0 ? "nodoEstable" : "nodoInestable";
}
const signo = (e: E): number => esNula(e) ? 0 : evaluar(e);

export interface Sistema extends Hallada {
  readonly piezas: { readonly centro: readonly [E, E]; readonly u: readonly [E, E]; readonly v: readonly [E, E] } | null;
  readonly equilibrios: readonly Equilibrio[];
  readonly valoresPropios: readonly string[];
}
export function hallarSistema(d: Edo): Sistema {
  const [x, y] = d.funciones, t = d.libre, f = d.f.map(simple), J = f.map((e) => [x, y].map((l) => { const q = derivar(e, l); return q && simple(q); }));
  const base = { explicitas: [], implicita: null, singulares: [], pasos: [] as PasoEdo[], notas: [] as NotaEdo[], piezas: null, equilibrios: [], valoresPropios: [] };
  if (f.some((e) => contiene(e, t))) return { ...base, tipo: "sistema", notas: ["sinMetodo"] };
  if (J.flat().some((e) => !e || contiene(e, x) || contiene(e, y))) { const q = equilibriosDe(f, x, y); return { ...base, tipo: "sistema", ...q, notas: ["sinMetodo", ...q.notas] }; }
  const [[a, b], [c, e]] = J as E[][], k = f.map((g) => simple(poner(poner(g, x, CER), y, CER))), T = simple(sum(a, e)), D = simple(menos(prod(a, e), prod(b, c))), disc = simple(menos(prod(T, T), prod(num(4), D)));
  const libre = k.every((g) => esNum(g, 0)), singular = esNula(D);
  const matriz = `\\begin{pmatrix}${x}'\\\\${y}'\\end{pmatrix}=\\begin{pmatrix}${L(a)}&${L(b)}\\\\${L(c)}&${L(e)}\\end{pmatrix}\\begin{pmatrix}${x}\\\\${y}\\end{pmatrix}${libre ? "" : `+\\begin{pmatrix}${L(k[0])}\\\\${L(k[1])}\\end{pmatrix}`}`;
  if (singular && !libre) return { ...base, tipo: "sistemaLineal", pasos: [paso("matriz", matriz)], notas: ["sinMetodo"] };
  const centro: [E, E] = libre ? [CER, CER] : [simple(div(menos(prod(b, k[1]), prod(e, k[0])), D)), simple(div(menos(prod(c, k[0]), prod(a, k[1])), D))];
  // `x` cumple una ecuación de segundo orden, y con `b ≠ 0` la `y` sale de `x' = ax + by`.
  const { u, v, raices } = baseDe(simple(neg(T)), D, sim(t), false), cruzada = !esNum(b, 0), otra = !cruzada && !esNum(c, 0);
  const conOtra = (w: E, m: E, n: E): [E, E] => { const s = evaluar(n) < 0 ? simple(neg(n)) : n, z = simple(prod(s, w)); return [z, simple(div(menos(derivar(z, t)!, prod(m, z)), n))]; };
  const giro = ([p, q]: [E, E]): [E, E] => [q, p];
  let U: [E, E], V: [E, E];
  if (cruzada) [U, V] = [conOtra(u, a, b), conOtra(v, a, b)];
  else if (otra) [U, V] = [giro(conOtra(u, e, c)), giro(conOtra(v, e, c))];
  else { const uno = (m: E): E => simple(baseDe(neg(sum(m, m)), prod(m, m), sim(t), false).u); [U, V] = [[uno(a), CER], [CER, uno(e)]]; }
  const general = [0, 1].map((i) => sum(centro[i], prod(C1, U[i]), prod(C2, V[i])));
  const valores = raices.replace(/r/g, "\\lambda"), clase = claseDe(signo(T), singular ? 0 : evaluar(D), esNula(disc) ? 0 : evaluar(disc), true);
  const pasos = [paso("matriz", matriz), paso("valoresPropios", `${L(sum(prod(sim("r"), sim("r")), prod(neg(T), sim("r")), D)).replace(/r/g, "\\lambda ")}=0,\\quad ${valores}`), ...(libre ? [] : [paso("equilibrio", `\\left(${L(centro[0])},\\ ${L(centro[1])}\\right)`)]), paso("general", [x, y].map((l, i) => `${l}=${L(general[i])}`).join(",\\quad "))];
  return { ...base, tipo: "sistemaLineal", explicitas: general, pasos, piezas: { centro, u: U, v: V }, valoresPropios: valores.split(",\\quad "), equilibrios: [{ tex: `\\left(${L(centro[0])},\\ ${L(centro[1])}\\right)`, en: centro.map((q) => evaluar(q)), clase }], notas: singular ? ["rectaEquilibrios"] : [] };
}
export function sistemaPorElPunto(s: Sistema, d: Edo, g: Grupo): { readonly es: readonly E[]; readonly tex: string } | NotaEdo {
  if (!s.piezas) return "soloNumerica";
  const { centro, u, v } = s.piezas, en = (e: E, k: number): E => simple(poner(e, d.libre, g.datos[k].en));
  const r = dosPorDos([en(u[0], 0), en(v[0], 0), menos(g.datos[0].vale, centro[0])], [en(u[1], 1), en(v[1], 1), menos(g.datos[1].vale, centro[1])]);
  if (typeof r === "string") return "soloNumerica";
  return { es: [0, 1].map((i) => { const e = sum(centro[i], prod(r.c1, u[i]), prod(r.c2, v[i])); return masCorta(simple(e), e); }), tex: `C_{1}=${L(r.c1)},\\quad C_{2}=${L(r.c2)}` };
}

/** Los ceros comunes de `f`: los exactos del resolutor, y los que solo encuentra Newton, avisados. */
function equilibriosDe(f: readonly E[], x: string, y: string): { equilibrios: Equilibrio[]; notas: NotaEdo[] } {
  const enXY = f.map((e) => `${L(poner(poner(poner(e, x, sim("K_1")), y, sim("y")), "K_1", sim("x")))}=0`), r = resolverBloque(enXY), J = f.map((e) => [x, y].map((l) => derivar(e, l)));
  if (J.flat().some((e) => !e)) return { equilibrios: [], notas: ["equilibriosParciales"] };
  const j = J.flat().map((e) => compilarVarias(e!, [x, y])), fs = f.map((e) => compilarVarias(e, [x, y]));
  const clase = (p: readonly number[]): ClaseEquilibrio => {
    const [a, b, c, e] = j.map((g) => g(p)), escala = Math.max(1e-300, Math.abs(a), Math.abs(b), Math.abs(c), Math.abs(e)), fino = (n: number, k: number): number => Math.abs(n) < 1e-7 * k ? 0 : n;
    if (![a, b, c, e].every(Number.isFinite)) return "sinDecidir";
    const T = fino(a + e, escala), D = fino(a * e - b * c, escala ** 2);
    return claseDe(T, D, fino(T * T - 4 * D, escala ** 2), false);
  };
  if (r.tipo === "solape") return { equilibrios: [], notas: ["equilibriosParciales"] };
  if (r.tipo === "puntos" && !r.aproximado) return { equilibrios: r.puntos.slice(0, CUANTOS).map((p) => ({ tex: solucionALatex(solucionTransportable(p)), en: [p.x, p.y], clase: clase([p.x, p.y]) })), notas: r.parcial || r.puntos.length > CUANTOS ? ["equilibriosParciales"] : [] };
  const hallados: number[][] = [];
  for (let i = 0; i <= 14; i++) for (let k = 0; k <= 14; k++) {
    let p = [-10.13 + i * 1.443, -9.87 + k * 1.417];
    for (let n = 0; n < 40; n++) {
      const [a, b, c, e] = j.map((g) => g(p)), [u, v] = fs.map((g) => g(p)), D = a * e - b * c, s = [(u * e - b * v) / D, (a * v - u * c) / D];
      p = [p[0] - s[0], p[1] - s[1]];
      if (!s.every(Number.isFinite)) break;
      if (Math.hypot(...s) < 1e-13 * Math.max(1, Math.hypot(...p))) {
        if (Math.hypot(...p) < 15 && fs.every((g) => Math.abs(g(p)) < 1e-9) && !hallados.some((h) => Math.hypot(h[0] - p[0], h[1] - p[1]) < 1e-6)) hallados.push(p);
        break;
      }
    }
  }
  const limpio = (v: number): number => Math.abs(v) < 1e-12 ? 0 : v;
  return { equilibrios: hallados.sort((a, b) => Math.hypot(...a) - Math.hypot(...b)).slice(0, CUANTOS).map((p) => ({ tex: `\\approx\\left(${p.map((v) => decimalALatex(limpio(v))).join(",\\ ")}\\right)`, en: p.map(limpio), clase: clase(p) })), notas: ["equilibriosParciales"] };
}

/** Los `y` donde una ecuación sin `x` se queda quieta. */
export function equilibriosDeUna(d: Edo): { equilibrios: Equilibrio[]; notas: NotaEdo[] } {
  const [y] = d.funciones, h = simple(poner(d.f[0], D1, CER)), z = contiene(h, y) ? ceros(h, y) : null;
  if (!z) return { equilibrios: [], notas: [] };
  const puntos = z.ceros.flatMap((c) => (c.periodo ? [0, 1, -1, 2, -2] : [0]).map((k) => {
    const v = c.v && (c.periodo ? simple(sum(c.v, prod(num(k), c.periodo))) : c.v);
    return { v, n: c.n + (c.periodo ? k * evaluar(c.periodo) : 0) };
  })).sort((a, b) => a.n - b.n);
  const clase = d.orden === 2 ? deSegunda(d) : deLosLados(d.f[0], y);
  return {
    equilibrios: puntos.slice(0, CUANTOS).map(({ v, n }) => ({ tex: v ? `${y}=${L(v)}` : `${y}\\approx ${decimalALatex(n)}`, en: d.orden === 2 ? [n, 0] : [n], clase: clase(v, n) })),
    notas: z.completo && !z.ceros.some((c) => c.periodo) ? [] : ["equilibriosParciales"],
  };
}
type Clasifica = (v: E | null, n: number) => ClaseEquilibrio;
/** Hacia dónde empuja `f` a cada lado: lo dice la primera derivada que no se anula. */
const deLosLados = (f: E, y: string): Clasifica => (v) => {
  let g: E | null = f;
  for (let k = 1; v && g && k <= 6; k++) {
    const q = derivar(g, y);
    g = q && simple(q);
    if (!g) break;
    const e = poner(g, y, v), s = evaluar(e);
    if (!Number.isFinite(s)) break;
    if (!esNula(simple(e))) return k % 2 === 0 ? "semiestable" : s < 0 ? "estable" : "inestable";
  }
  return "sinDecidir";
};
function deSegunda(d: Edo): Clasifica {
  const [y] = d.funciones, parciales = [y, D1].map((l) => { const q = derivar(d.f[0], l); return q && simple(q); }), lineal = parciales.every((q) => q && !contiene(q, y) && !contiene(q, D1));
  return (v) => {
    if (!v || parciales.some((q) => !q)) return "sinDecidir";
    const [k, T] = parciales.map((q) => signo(simple(poner(poner(q!, y, v), D1, CER))));
    return Number.isFinite(k) && Number.isFinite(T) ? claseDe(T, -k, T * T + 4 * k, lineal) : "sinDecidir";
  };
}
