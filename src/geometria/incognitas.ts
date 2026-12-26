import { exprALatex } from "../CAS/api-legado";
import type { Lector } from "./construccion";
import type { EcuacionFigura } from "./contratos";
import { cifra, enLineas } from "./desarrollo";
import { entero, entre, mas, menos, por, type Valor } from "./surdo";

/** `c` más cada letra por su coeficiente. */
export interface Lineal { readonly c: Valor; readonly k: ReadonlyMap<string, Valor> }
export interface Igualdad { readonly izq: Lineal; readonly der: Lineal; readonly tex: readonly [string, string] }

const CERO = entero(0), UNO = entero(1), DOS = entero(2);
const FICHAS = /\\[a-zA-Z]+|sqrt|pi|rad|[a-zA-Z]/g;
const nulo = (v: Valor): boolean => Math.abs(v.n) < 1e-12;

/** Las letras sin valor de una expresión: ni comandos, ni constantes, ni parámetros con deslizador. */
export const letrasDe = (texto: string, lector: Lector): readonly string[] =>
  [...new Set(texto.match(FICHAS) ?? [])].filter((l) => l.length === 1 && !lector.usaParametros(l));

const escribir = (v: Valor): string => v.x ? cifra(v).replace(/\\left|\\right/g, "") : String(v.n);
export const sustituir = (texto: string, valores: ReadonlyMap<string, Valor>): string =>
  texto.replace(FICHAS, (l) => valores.has(l) ? `(${escribir(valores.get(l)!)})` : l);

/** `null` si no es de primer grado en sus letras. */
export function leerLineal(texto: string, lector: Lector, leer: (texto: string) => Valor | null): Lineal | null {
  const letras = letrasDe(texto, lector), k = new Map<string, Valor>();
  const con = (v: (l: string) => Valor): Valor | null => leer(sustituir(texto, new Map(letras.map((l) => [l, v(l)]))));
  const c = con(() => CERO), todas = con(() => UNO);
  if (!c || !todas) return null;
  for (const l of letras) {
    const uno = con((x) => x === l ? UNO : CERO), dos = con((x) => x === l ? DOS : CERO);
    if (!uno || !dos || Math.abs(dos.n - 2 * uno.n + c.n) > 1e-9 * (1 + Math.abs(dos.n))) return null;
    k.set(l, menos(uno, c));
  }
  const juntas = [...k.values()].reduce((s, v) => s + v.n, c.n);
  return Math.abs(juntas - todas.n) > 1e-9 * (1 + Math.abs(todas.n)) ? null : { c, k };
}

export const evaluar = (e: Lineal, sol: ReadonlyMap<string, Valor>): Valor | null => {
  let s = e.c;
  for (const [l, k] of e.k) { const v = sol.get(l); if (!v) return null; s = mas(s, por(k, v)); }
  return s;
};
const combinarLineal = (a: Lineal, b: Lineal, f: (x: Valor, y: Valor) => Valor): Lineal =>
  ({ c: f(a.c, b.c), k: new Map([...new Set([...a.k.keys(), ...b.k.keys()])].map((l) => [l, f(a.k.get(l) ?? CERO, b.k.get(l) ?? CERO)])) });
export const sumarLineal = (es: readonly Lineal[]): Lineal => es.reduce((a, b) => combinarLineal(a, b, mas));
export const porValor = (e: Lineal, v: Valor): Lineal => ({ c: por(e.c, v), k: new Map([...e.k].map(([l, x]) => [l, por(x, v)])) });

/** Los valores que cumplen todas las igualdades; `null` si no hay o no son únicos. */
export function resolverSistema(es: readonly Igualdad[]): ReadonlyMap<string, Valor> | null {
  let filas = es.map((e) => combinarLineal(e.izq, e.der, menos));
  const letras = [...new Set(filas.flatMap((f) => [...f.k.keys()]))], pivotes: { l: string; f: Lineal }[] = [];
  for (const l of letras) {
    const i = filas.findIndex((f) => !nulo(f.k.get(l) ?? CERO));
    if (i < 0) return null;
    const f = porValor(filas[i], entre(UNO, filas[i].k.get(l)!)), sin = (g: Lineal): Lineal => combinarLineal(g, porValor(f, g.k.get(l) ?? CERO), menos);
    filas = filas.filter((_, j) => j !== i).map(sin);
    pivotes.forEach((p) => { p.f = sin(p.f); });
    pivotes.push({ l, f });
  }
  if (filas.some((f) => Math.abs(f.c.n) > 1e-7)) return null;
  return new Map(pivotes.map(({ l, f }) => [l, menos(CERO, f.c)]));
}

function linealLatex(e: Lineal): string {
  const partes = [...e.k].filter(([, k]) => !nulo(k)).map(([l, k]) => { const s = cifra(k); return s === "1" ? l : s === "-1" ? `-${l}` : `${s}${l}`; });
  if (!nulo(e.c) || !partes.length) partes.push(cifra(e.c));
  return partes.join("+").replace(/\+-/g, "-");
}

/** Los pasos de una ecuación con una letra: se reúnen términos y se divide. */
function pasosDeUna(l: string, e: Lineal, unidad: string): string[] {
  const k = e.k.get(l)!, b = menos(CERO, e.c), x = entre(b, k), solo = Math.abs(k.n - 1) < 1e-12, con = (v: Valor): string => `${cifra(v)}${unidad}`;
  return solo ? [`${l}&=${con(x)}`] : [`${linealLatex({ c: CERO, k: new Map([[l, k]]) })}&=${con(b)}`, `${l}&=${Number.isInteger(k.n) && k.n > 0 ? `\\frac{${con(b)}}{${cifra(k)}}=` : ""}${con(x)}`];
}

/** Por sustitución: se despeja la letra más cómoda y se lleva a la otra igualdad. */
function pasosDeDos(es: readonly Lineal[], unidad: string): string[] {
  const letras = [...es[0].k.keys()], cual = es.flatMap((e, i) => letras.filter((l) => !nulo(e.k.get(l) ?? CERO)).map((l) => ({ i, l, k: e.k.get(l)! })))
    .sort((a, b) => Number(Math.abs(a.k.n) !== 1) - Number(Math.abs(b.k.n) !== 1) || Math.abs(es[a.i].c.n) - Math.abs(es[b.i].c.n))[0];
  const otra = letras.find((l) => l !== cual.l)!, e = es[cual.i], s = entre(entero(-1), cual.k);
  const despejada: Lineal = { c: por(e.c, s), k: new Map([[otra, por(e.k.get(otra) ?? CERO, s)]]) };
  const q = es.find((x, i) => i !== cual.i && !nulo(menos(por(x.k.get(otra) ?? CERO, cual.k), por(x.k.get(cual.l) ?? CERO, e.k.get(otra) ?? CERO))))!;
  const kq = q.k.get(cual.l) ?? CERO, junto = combinarLineal(porValor(despejada, kq), { c: q.c, k: new Map([[otra, q.k.get(otra) ?? CERO]]) }, mas);
  const y = entre(menos(CERO, junto.c), junto.k.get(otra)!), x = evaluar(despejada, new Map([[otra, y]]))!;
  const resto = linealLatex({ c: CERO, k: new Map([[otra, q.k.get(otra) ?? CERO]]) }), factor = cifra(kq).replace(/^(-?)1$/, "$1");
  return [
    `${cual.l}&=${linealLatex(despejada)}`,
    ...(nulo(kq) ? [] : [`${factor}\\left(${linealLatex(despejada)}\\right)${resto === "0" ? "" : resto.startsWith("-") ? resto : `+${resto}`}&=${cifra(menos(CERO, q.c))}${unidad}`]),
    ...pasosDeUna(otra, junto, unidad), `${cual.l}&=${cifra(x)}${unidad}`,
  ];
}

/** Las igualdades y cómo se llega de ellas a cada letra, un bloque por cada grupo que comparte letras. */
export function plantear(fila: number, es: readonly Igualdad[], sol: ReadonlyMap<string, Valor>, enGrados: ReadonlySet<Igualdad>): EcuacionFigura {
  const grupos: { letras: Set<string>; es: Igualdad[] }[] = [];
  for (const e of es) {
    const suyas = [...new Set([...e.izq.k.keys(), ...e.der.k.keys()])];
    if (!suyas.length) continue;
    const juntos = grupos.filter((g) => suyas.some((l) => g.letras.has(l)));
    const g = { letras: new Set([...juntos.flatMap((j) => [...j.letras]), ...suyas]), es: [...juntos.flatMap((j) => j.es), e] };
    grupos.splice(0, grupos.length, ...grupos.filter((x) => !juntos.includes(x)), g);
  }
  const pasos = grupos.map((g) => {
    const letras = [...g.letras], filas = g.es.map((e) => ({ ...combinarLineal(e.izq, e.der, menos) })), unidad = g.es.every((e) => enGrados.has(e)) ? "^\\circ" : "";
    const escritas = g.es.map(({ tex: [a, b] }) => `${a}&=${b}`);
    if (letras.length === 1) {
      const i = filas.findIndex((f) => !nulo(f.k.get(letras[0]) ?? CERO));
      return enLineas(...[escritas[i], ...pasosDeUna(letras[0], filas[i], unidad)].filter((s, j, t) => t.indexOf(s) === j));
    }
    const completas = filas.map((f) => ({ c: f.c, k: new Map(letras.map((l) => [l, f.k.get(l) ?? CERO])) }));
    return enLineas(...escritas, ...(letras.length === 2 ? pasosDeDos(completas, unidad) : letras.map((l) => `${l}&=${cifra(sol.get(l)!)}${unidad}`)));
  });
  return { fila, planteo: es.filter((e) => e.izq.k.size + e.der.k.size > 0).map(({ tex: [a, b] }) => `${a}=${b}`), pasos,
    soluciones: grupos.flatMap((g) => [...g.letras].map((l) => ({ letra: l, tex: `${l}=${cifra(sol.get(l)!)}${g.es.every((e) => enGrados.has(e)) ? "^\\circ" : ""}` }))) };
}

export const expresionLatex = (texto: string): string => { try { return exprALatex(texto); } catch { return texto; } };
