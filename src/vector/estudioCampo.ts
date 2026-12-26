import type { Dato } from "../espacio/examen/contratos";
import type { Paso } from "../desarrollo/contratos";
import { type Equilibrio, type NotaEdo, esEquilibrio, esNotaEdo } from "../diferenciales/contratos";
import { esNula, expandir, integrar, masCorta } from "../diferenciales/comun";
import { simple } from "../diferenciales/lectura";
import { hallarSistema } from "../diferenciales/sistemas";
import { type E, CER, clave, contiene, div, esNum, fun, letrasDe, menos, num, PI, poner, pot, prod, recorrer, sim, sum } from "../expresiones/arbol";
import { recta } from "../expresiones/ceros";
import { derivar } from "../expresiones/derivar";
import { latex } from "../expresiones/escribir";
import { compilarVarias } from "../expresiones/evaluar";
import { leerComponentes, sistemaDe } from "./campo";

export interface EstudioCampo {
  readonly datos: readonly Dato[];
  readonly pasos: readonly Paso[];
  readonly equilibrios: readonly Equilibrio[];
  readonly notas: readonly NotaEdo[];
}
type Letras = readonly [string, string];
type Par = readonly [number, number];

/** Puntos repartidos, siempre los mismos, a varias escalas: un hueco lejos del origen también cuenta. */
function* puntos(n: number, porVuelta: number): Generator<Par[]> {
  let s = 0x2f6e2b1;
  const azar = (): number => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 2 ** 32 * 2 - 1; };
  for (const escala of [1, 4, 20, 100]) for (let i = 0; i < n; i++) yield Array.from({ length: porVuelta }, (): Par => [escala * azar(), escala * azar()]);
}
const SIMPSON = 256;
/** `∫F·dr` por el segmento, o `null` si el campo falta en él o cambia demasiado deprisa para fiarse. */
function trabajo(F: (p: Par) => Par, [a, b]: Par, [c, d]: Par): number | null {
  const f = Array.from({ length: SIMPSON + 1 }, (_, i) => { const t = i / SIMPSON, [p, q] = F([a + t * (c - a), b + t * (d - b)]); return p * (c - a) + q * (d - b); });
  if (!f.every(Number.isFinite)) return null;
  const suma = (salto: number): number => { let r = 0; for (let i = 0; i <= SIMPSON; i += salto) r += f[i] * (i === 0 || i === SIMPSON ? 1 : (i / salto) % 2 ? 4 : 2); return r * salto / (3 * SIMPSON); };
  const fina = suma(1);
  return Math.abs(fina - suma(2)) <= 1e-7 * (1 + Math.abs(fina)) ? fina : null;
}
const medio = ([a, b]: Par, [c, d]: Par, t: number): Par => [a + t * (c - a), b + t * (d - b)];
const TROZOS = 48;
/** Lo mismo con mucho más detalle, que no se salta un pico estrecho. */
function trabajoFino(F: (p: Par) => Par, a: Par, b: Par): number | null {
  let s = 0;
  for (let i = 0; i < TROZOS; i++) { const w = trabajo(F, medio(a, b, i / TROZOS), medio(a, b, (i + 1) / TROZOS)); if (w === null) return null; s += w; }
  return s;
}
/** Una vuelta cerrada con trabajo: el campo rodea un hueco y no puede salir de un potencial. */
function girando(F: (p: Par) => Par): boolean {
  const vuelta = (como: typeof trabajo, [a, b, c]: readonly Par[]): number | null => { const w = [como(F, a, b), como(F, b, c), como(F, c, a)]; return w.includes(null) ? null : w.reduce<number>((s, v) => s + v!, 0) / w.reduce<number>((s, v) => s + Math.abs(v!), 3); };
  for (const tres of puntos(80, 3)) {
    const w = vuelta(trabajo, tres);
    // Cien veces lo que puede errar cada tramo.
    if (w === null || Math.abs(w) < 1e-5) continue;
    const fina = vuelta(trabajoFino, tres);
    if (fina !== null && Math.abs(fina) > 1e-5 && Math.abs(fina - w) < 1e-6) return true;
  }
  return false;
}
const HONDO = 26;
/** Una primitiva puede saltar donde el campo es continuo; esa no vale como potencial. */
function sigueAlCampo(F: (p: Par) => Par, phi: (p: Par) => number): boolean {
  const falla = (a: Par, b: Par): boolean => {
    const w = trabajo(F, a, b), u = phi(a), v = phi(b);
    return w !== null && !(Math.abs(v - u - w) <= 1e-5 * (1 + Math.abs(w) + Math.abs(u) + Math.abs(v)));
  };
  let vistos = 0;
  for (const [p, q] of puntos(60, 2)) {
    if (trabajo(F, p, q) === null) continue;
    vistos++;
    // Al partir el tramo, un pico que la cuenta se saltó acaba viéndose; un salto sigue ahí.
    let [a, b] = [p, q], k = 0;
    while (k < HONDO && falla(a, b)) { const m = medio(a, b, 0.5); if (falla(a, m)) b = m; else if (falla(m, b)) a = m; else break; k++; }
    if (k === HONDO) return false;
  }
  return vistos > 0;
}

const U = "U_1";
/** `k·u'·g(u)`, como `x/(x²+y²)`: se propone la primitiva de `g` y se demuestra derivando. */
function porCadena(e: E, x: string): E | null {
  const propuestas = new Map<string, E>(), otras = letrasDe(e).filter((l) => l !== x);
  const proponer = (g: E): void => { propuestas.set(clave(g), g); };
  recorrer(e, (u) => {
    if (u.t === "fun" && contiene(u, x)) { proponer(u); if (u.f === "sin") proponer(fun("cos", ...u.xs)); if (u.f === "cos") proponer(fun("sin", ...u.xs)); }
    if (u.t !== "pot" || !contiene(u, x)) return;
    if (!contiene(u.b, x)) proponer(u);
    else if (u.e.t === "num") proponer(esNum(u.e, -1) ? fun("ln", fun("abs", u.b)) : pot(u.b, simple(sum(u.e, num(1)))));
  });
  const letras = [x, ...otras], en = letras.map((_, i) => 1.3 + 0.41 * i), v = compilarVarias(e, letras)(en);
  for (const g of propuestas.values()) {
    const d = derivar(g, x), w = d && compilarVarias(d, letras)(en);
    if (!d || !w || !Number.isFinite(v / w)) continue;
    for (const por of [num(1), ...otras.flatMap((l) => [1, -1, 2].map((k) => pot(sim(l), num(k))))]) {
      const c = 12 * v / w / compilarVarias(por, letras)(en), n = Math.round(c);
      if (n === 0 || Math.abs(c - n) > 1e-9 * Math.abs(c)) continue;
      const k = prod(num(n, 12), por);
      if (esNula(simple(menos(e, prod(k, d))))) return simple(prod(k, g));
    }
  }
  return null;
}
/** Donde la otra letra acompaña a la variable, como en `cos(xy)`, se integra en `u = xy`. */
function primitiva(e: E, x: string): E | null {
  const facil = integrar(expandir(e), x) ?? integrar(e, x);
  if (facil) return facil;
  for (const y of letrasDe(e)) if (y !== x) for (const k of [1, 0, 2, -1]) {
    // Si `e = y^k·h(xy)`, `h` se lee dando a `y` el valor 1, y la igualdad se demuestra después.
    const h = simple(poner(poner(e, x, sim(U)), y, num(1))), u = prod(sim(x), sim(y));
    if (!esNula(simple(menos(e, prod(pot(sim(y), num(k)), poner(h, U, u)))))) continue;
    const g = integrar(h, U);
    if (g) return simple(prod(pot(sim(y), num(k - 1)), poner(g, U, u)));
  }
  const rectas = new Map<string, { u: E; a: E; b: E }>();
  recorrer(e, (u) => { const r = u.t === "sum" || u.t === "prod" ? recta(u, x) : null; if (r && letrasDe(r.a).length) rectas.set(clave(u), { u, ...r }); });
  for (const { u, a, b } of rectas.values()) {
    const g = integrar(expandir(simple(poner(e, x, div(menos(sim(U), b), a)))), U);
    if (g) return simple(div(poner(g, U, u), a));
  }
  return porCadena(e, x);
}
function potencialDe([P, Q]: readonly [E, E], [x, y]: Letras): { readonly phi: E; readonly A: E; readonly resto: E } | null {
  const A = primitiva(P, x), Ay = A && derivar(A, y);
  if (!A || !Ay) return null;
  const resto = simple(menos(Q, Ay)), B = contiene(resto, x) ? null : esNum(resto, 0) ? CER : primitiva(resto, y);
  if (!B) return null;
  const phi = masCorta(sum(simple(A), simple(B)), simple(sum(A, B))), dx = derivar(phi, x), dy = derivar(phi, y);
  return dx && dy && esNula(simple(menos(P, dx))) && esNula(simple(menos(Q, dy))) ? { phi, A: simple(A), resto } : null;
}

/** Un cero hallado a tientas se escribe exacto si es entero o múltiplo de `π/2` y se demuestra que lo es. */
function exacto(q: Equilibrio, f: readonly [E, E], [x, y]: Letras): Equilibrio {
  if (!q.tex.startsWith("\\approx")) return q;
  const [a, b] = q.en.map((v) => {
    const n = Math.round(v), k = Math.round(v / (Math.PI / 2));
    return Math.abs(v - n) < 1e-9 ? num(n) : Math.abs(v - k * Math.PI / 2) < 1e-9 ? simple(prod(num(k, 2), PI)) : null;
  });
  return a && b && f.every((e) => esNula(simple(poner(poner(e, x, a), y, b)))) ? { ...q, tex: `\\left(${latex(a)},\\ ${latex(b)}\\right)` } : q;
}

const entre = (e: E): string => e.t === "sum" ? `\\left(${latex(e)}\\right)` : latex(e);
const parcial = (que: string, l: string): string => `\\frac{\\partial ${que}}{\\partial ${l}}`;

/** Divergencia, rotacional, potencial y ceros del campo escrito como `nombre⏎x⏎y⏎P⏎Q`. */
export function estudiarCampoPlano(source: string): EstudioCampo {
  const [nombre, x, y, p, q] = source.split("\n"), letras: Letras = [x, y], leidas = leerComponentes([p, q], letras);
  if (!leidas) return { datos: [], pasos: [], equilibrios: [], notas: [] };
  const f = leidas.map(simple) as [E, E], [P, Q] = f, d = f.map((e) => letras.map((l) => { const g = derivar(e, l); return g && simple(g); }));
  const datos: Dato[] = [], pasos: Paso[] = [{ apartado: "campo", tex: `P=${latex(P)},\\quad Q=${latex(Q)}` }];
  let ceros: Pick<EstudioCampo, "equilibrios" | "notas"> = { equilibrios: [], notas: [] };
  if (d.flat().includes(null)) datos.push({ rotulo: "divergencia", aviso: "sinDerivada" });
  else {
    const [[px, py], [qx, qy]] = d as E[][], div = simple(sum(px, qy)), rot = simple(menos(qx, py)), nulo = esNula(rot);
    const cuenta = (a: E, signo: string, b: E, r: E): string => `${latex(a)}${signo}${b.t === "sum" || latex(b).startsWith("-") ? `\\left(${latex(b)}\\right)` : latex(b)}=${latex(r)}`;
    datos.push({ rotulo: "divergencia", valor: latex(div) }, { rotulo: "rotacional", valor: nulo ? "0" : latex(rot) });
    pasos.push(
      { reglas: ["divergencia"], formulas: [`\\nabla\\cdot ${nombre}=${parcial("P", x)}+${parcial("Q", y)}`], tex: `\\nabla\\cdot ${nombre}=${cuenta(px, "+", qy, div)}` },
      { reglas: ["rotacional"], formulas: [`\\nabla\\times ${nombre}=${parcial("Q", x)}-${parcial("P", y)}`], tex: `\\nabla\\times ${nombre}=${cuenta(qx, "-", py, nulo ? CER : rot)}` },
    );
    const F = compilarPar(f, letras);
    if (!nulo) {
      const r = compilarVarias(rot, letras);
      if ([...puntos(20, 1)].some(([a]) => Math.abs(r(a)) > 1e-9)) pasos.push({ tex: `\\nabla\\times ${nombre}\\neq 0`, aviso: "noConservativo" });
    } else {
      const h = potencialDe(f, letras), cero = `\\nabla\\times ${nombre}=0`;
      if (!h || !sigueAlCampo(F, compilarVarias(h.phi, letras))) pasos.push({ tex: cero, aviso: girando(F) ? "sinPotencial" : "sinPrimitiva" });
      else {
        datos.push({ rotulo: "potencial", valor: latex(h.phi) });
        pasos.push(
          { tex: cero, aviso: "conservativo" },
          { reglas: ["potencial"], formulas: [`\\nabla\\varphi=${nombre}`], tex: `\\varphi=\\int ${entre(P)}\\,d${x}=${latex(h.A)}+h\\left(${y}\\right)` },
          { tex: `h'\\left(${y}\\right)=Q-\\frac{\\partial}{\\partial ${y}}\\left(${latex(h.A)}\\right)=${latex(h.resto)}` },
          { tex: `\\varphi=${latex(h.phi)}+C` },
        );
      }
    }
    if (f.some((e) => letras.some((l) => contiene(e, l)))) {
      const s = hallarSistema(sistemaDe(f, letras)), j = (d as E[][]).flat().map((e) => compilarVarias(e, letras));
      const pegado = ({ en }: Equilibrio): boolean => { const [a, b, c, e] = j.map((g) => g(en)); return Math.abs(a * e - b * c) < 1e-6 * (a * a + b * b + c * c + e * e); };
      const vistos = s.equilibrios.filter((e) => F([e.en[0], e.en[1]]).every(Number.isFinite)), enCurva = vistos.filter((q) => q.tex.startsWith("\\approx") && pegado(q));
      ceros = {
        // Varios ceros hallados a tientas y sin aislar son trozos de una curva de ceros, no puntos.
        equilibrios: (enCurva.length > 1 ? vistos.filter((q) => !enCurva.includes(q)) : vistos).map((q) => exacto(q, f, letras)),
        notas: s.notas.filter((n) => n === "equilibriosParciales" || n === "rectaEquilibrios"),
      };
    }
  }
  return { datos, pasos, ...ceros };
}
const compilarPar = (f: readonly [E, E], letras: Letras): ((p: Par) => Par) => { const [a, b] = f.map((e) => compilarVarias(e, letras)); return (p) => [a(p), b(p)]; };

export const esEstudioCampo = (v: unknown, dato: (d: unknown) => boolean, paso: (p: unknown) => boolean): v is EstudioCampo => {
  if (typeof v !== "object" || v === null) return false;
  const { datos, pasos, equilibrios, notas } = v as Record<string, unknown>, lista = (xs: unknown, vale: (q: unknown) => boolean): boolean => Array.isArray(xs) && xs.length <= 256 && xs.every(vale);
  return lista(datos, dato) && lista(pasos, paso) && lista(equilibrios, esEquilibrio) && lista(notas, esNotaEdo);
};
