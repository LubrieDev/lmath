import type { Paso, ReglaComun } from "../../desarrollo/contratos";
import { decimalLatex } from "../../solver/valorExacto";
import { compilar3D } from "../compilar";
import { leerCadena, separarCondiciones, type Cadena } from "../condiciones";
import type { Barrido, Calculo, Eje, Objeto3D } from "../contratos";
import { reemplazar } from "../integrales";
import { cerosDe } from "../tangencia";
import { constanteDe, constanteP, derivarP, esPolinomio, escalarP, letraDe, poliLatex, productoP, restaP, sumaP, valorP, variablesP, type Poli } from "./algebra";
import type { Dato } from "./contratos";
import { dominioDe, leerP, textoP, type Dominio } from "./dominios";
import type { Estudio } from "./medidas";
import { agrupar, deFraccion, medida, numero, PI, seAnula, UNIDAD, type Exacto } from "./numero";
import { definidaP, juntarLn, raizP, simplificarP, type Barrow } from "./primitivas";
import { propuestas } from "./reconocer";
import { sinInterior } from "./vacias";

const fr = (n: number, d = 1): Exacto => deFraccion({ n: BigInt(n), d: BigInt(d) });
const UNO = constanteP(UNIDAD);

/** Gauss–Legendre en `[0, 1]`, con los nodos recogidos hacia los extremos: allí es donde una raíz no se deja aproximar. */
function nodos(n: number): (readonly [number, number])[] {
  const xs = Array.from({ length: n }, (_, i) => {
    let x = Math.cos(Math.PI * (i + 0.75) / (n + 0.5)), d = 1;
    for (let k = 0; k < 60; k++) {
      let [a, b] = [1, x];
      for (let j = 2; j <= n; j++) [a, b] = [b, ((2 * j - 1) * x * b - (j - 1) * a) / j];
      d = n * (x * b - a) / (x * x - 1);
      const paso = b / d;
      x -= paso;
      if (Math.abs(paso) < 1e-16) break;
    }
    return [(x + 1) / 2, 1 / ((1 - x * x) * d * d)] as const;
  });
  return xs.map(([s, w]) => [(1 - Math.cos(Math.PI * s)) / 2, w * Math.PI / 2 * Math.sin(Math.PI * s)] as const);
}
const FINOS = nodos(40), BASTOS = nodos(28);

/** El valor numérico; `null` si dos reglas distintas no se ponen de acuerdo. */
export function cubatura(f: string, variables: readonly string[], tramos: readonly (readonly [string, string])[]): number | null {
  const F = compilar3D(f, variables), L = tramos.map((t, i) => t.map((s) => compilar3D(s, i ? variables.slice(0, i) : ["x"])));
  if (!F || L.some((t) => t.some((g) => !g))) return null;
  const sumar = (reglas: readonly (readonly [number, number])[], cortes: readonly number[]): number => {
    const v: [number, number, number] = [0, 0, 0];
    const nivel = (e: number): number => {
      if (e === tramos.length) return F(...v);
      const [a, b] = L[e].map((g) => g!(...v)), n = cortes[e];
      let s = 0;
      for (let k = 0; k < n; k++) for (const [x, w] of reglas) { v[e] = a + (b - a) * (k + x) / n; s += w * nivel(e + 1); }
      return (b - a) * s / n;
    };
    return nivel(0);
  };
  // Un pico en mitad de la región o de su borde solo se deja sumar si cae entre dos trozos.
  for (const cortes of [[1, 1, 1], tramos.length === 3 ? [4, 2, 1] : [8, 4, 1]]) {
    const a = sumar(FINOS, cortes), b = sumar(BASTOS, cortes);
    if (Number.isFinite(a) && Math.abs(a - b) <= 2e-6 * (1 + Math.abs(a))) return Number(a.toPrecision(7));
  }
  return null;
}

/** Lo que se anula a los dos lados de un polo daría una suma finita: hay que mirarlo antes de sumar. */
const puedeDispararse = (f: string): boolean => /\/|log|ln|tan|\^\(*-/.test(f);

/** ¿Crece `|g|` al llegar a `x0` como `1/|x − x0|` o más deprisa? Entonces su integral es infinita. */
function seDispara(g: (x: number) => number, x0: number, lado: 1 | -1, ancho: number): boolean {
  const en = (h: number): number => Math.abs(g(x0 + lado * h * ancho));
  return [[1e-3, 1e-4], [1e-4, 1e-5], [1e-5, 1e-6]].every(([p, q]) => { const [a, b] = [en(p), en(q)]; return a > 0 && Number.isFinite(b) && Math.log10(b / a) > 0.9995 * Math.log10(p / q); });
}
/** Dónde puede no estar acotada `g`: los extremos y los picos de dentro. */
function picos(g: (x: number) => number, a: number, b: number): (readonly [number, 1 | -1])[] {
  const N = 240, inverso = (x: number): number => { const y = Math.abs(g(x)); return Number.isNaN(y) ? Infinity : 1 / y; }, x = (i: number): number => a + (b - a) * (i + 0.5) / N, ys = Array.from({ length: N }, (_, i) => inverso(x(i)));
  const dentro = ys.flatMap((y, i) => {
    if (i === 0 || i === N - 1 || y > ys[i - 1] || y > ys[i + 1]) return [];
    let [p, q] = [x(i - 1), x(i + 1)];
    for (let k = 0; k < 90; k++) { const m = p + (q - p) / 3, n = q - (q - p) / 3; if (inverso(m) < inverso(n)) q = n; else p = m; }
    return inverso((p + q) / 2) < 1e-6 * ys[i] || ys[i] === 0 ? [[(p + q) / 2, 1], [(p + q) / 2, -1]] as const : [];
  });
  return [[a, 1], [b, -1], ...dentro];
}
/**
 * ¿Es infinita la integral de `|f|`? Mira el tramo de dentro y, si ahí es finita, lo que queda al hacerlo,
 * mientras se pueda sumar. Con `false` no se sabe.
 */
export function diverge(f: string, variables: readonly string[], tramos: readonly (readonly [string, string])[]): boolean {
  const F = compilar3D(f, variables), L = tramos.map((t, i) => t.map((s) => compilar3D(s, i ? variables.slice(0, i) : ["x"])));
  if (!F || L.some((t) => t.some((g) => !g))) return false;
  const v: [number, number, number] = [0, 0, 0], n = tramos.length;
  const suma = (e: number): number => {
    if (e === n) return Math.abs(F(...v));
    const [a, b] = L[e].map((g) => g!(...v)), trozo = (r: typeof FINOS): number => (b - a) * r.reduce((s, [x, w]) => { v[e] = a + (b - a) * x; return s + w * suma(e + 1); }, 0), s = trozo(FINOS);
    return Math.abs(s - trozo(BASTOS)) <= 1e-7 * (1 + Math.abs(s)) ? s : NaN;
  };
  const mirar = (e: number): boolean => {
    const [a, b] = L[e].map((g) => g!(...v)), g = (x: number): number => { v[e] = x; return suma(e + 1); };
    return b > a && Number.isFinite(b - a) && picos(g, a, b).some(([x, lado]) => seDispara(g, x, lado, b - a));
  };
  const fijar = (e: number, k: number): void => { for (let i = 0; i < e; i++) { const [a, b] = L[i].map((g) => g!(...v)); v[i] = a + (b - a) * k; } };
  for (let e = n - 1; e >= Math.max(0, n - 2); e--) if ((e ? [0.37, 0.58, 0.71] : [0]).every((k) => { fijar(e, k); return mirar(e); })) return true;
  return false;
}

export const integralLatex = ([a, b]: readonly [Poli, Poli]): string => `\\int_{${poliLatex(a)}}^{${poliLatex(b)}}`;
export const diferencial = (v: string): string => `\\,d${letraDe(v).trim()}`;
const factor = (p: Poli): string => p.length > 1 || p.length === 1 && p[0].c.reduce((n, g) => n + g.s.length, 0) > 1 ? `\\left(${poliLatex(p)}\\right)` : poliLatex(p);
/** `f·dv`, sin escribir un 1 que no hace falta. */
export const integrandoLatex = (p: Poli, ...vs: readonly string[]): string => `${constanteDe(p) && poliLatex(p) === "1" ? "" : vs.length === 1 && poliLatex(p).startsWith("-") ? agrupar(poliLatex(p)) : factor(p)}${vs.map(diferencial).join("")}`;
/** El valor en su forma exacta, también si lleva logaritmos, y su decimal. */
export function medidaP(p: Poli): string {
  const c = constanteDe(p);
  return c ? medida(numero(0, c)) : `${poliLatex(juntarLn(p))} \\approx ${decimalLatex(valorP(p, new Map()).n)}`;
}
export const conIgual = (s: string): string => s.startsWith("\\approx") ? s : `=${s}`;
export const LARGO = 260;

export interface Etapa { readonly v: string; readonly tramo: readonly [Poli, Poli]; readonly p: Poli; readonly hecho: Barrow }
export function etapaPaso({ v, tramo, p, hecho }: Etapa, delante = ""): Paso {
  const reglas = [...hecho.usos].filter((r): r is ReglaComun => r !== "primitiva" && r !== "barrow"), F = poliLatex(hecho.F);
  const tex = `${delante}${integralLatex(tramo)} ${integrandoLatex(p, v)}=${delante}\\left[${F}\\right]_{${poliLatex(tramo[0])}}^{${poliLatex(tramo[1])}}=${poliLatex(juntarLn(hecho.valor))}`;
  return { reglas: [...reglas, "barrow"], tex: tex.length <= LARGO ? tex : `${delante}${integralLatex(tramo)} ${integrandoLatex(p, v)}=${poliLatex(juntarLn(hecho.valor))}` };
}

/** Integra de dentro afuera; `null` si alguna de las primitivas no se encuentra. */
function iterar(f: Poli, variables: readonly string[], tramos: readonly (readonly [Poli, Poli])[]): { valor: Poli; etapas: Etapa[] } | null {
  let p = simplificarP(f);
  const etapas: Etapa[] = [];
  for (let i = variables.length - 1; i >= 0; i--) {
    const hecho = definidaP(p, { v: variables[i], desde: tramos[i][0], hasta: tramos[i][1] });
    if (!hecho) return null;
    const valor = simplificarP(hecho.valor);
    etapas.push({ v: variables[i], tramo: tramos[i], p, hecho: { ...hecho, valor } });
    p = valor;
  }
  return variablesP(p).size === 0 ? { valor: p, etapas } : null;
}

interface Montaje { readonly dominio: Dominio; /** Sin el jacobiano. */ readonly integrando: string }
interface Calculada { readonly exacta: Poli | null; readonly valor: number | null; readonly infinita?: boolean; readonly pasos: Paso[] }

function regionLatex({ variables, tramos }: Dominio, letra: string): string | null {
  const t = tramos.map((r) => r.map((s) => leerP(s)));
  return t.every((r) => r.every((p) => p !== null)) ? `${letra}:\\;${variables.map((v, i) => `${poliLatex(t[i][0]!)}\\leq ${letraDe(v)}\\leq ${poliLatex(t[i][1]!)}`).join(",\\;")}` : null;
}

/**
 * Hace la integral por el primer camino que sale: el del dibujo, el de cambiar el orden y el de volver a cartesianas.
 * `nombre` es lo que se calcula, ya escrito: `\iint_{D}…` o `V=…`.
 */
function calcular(caminos: readonly Montaje[], nombre: string): Calculada {
  const [primero] = caminos, letra = primero.dominio.variables.length === 2 ? "D" : "E";
  const entero = ({ integrando, dominio }: Montaje) => [`(${integrando})*(${dominio.jacobiano})`, dominio.variables, dominio.tramos] as const;
  const infinita = caminos.slice(0, 2).some((c) => puedeDispararse(c.integrando) && diverge(...entero(c)));
  let numerico: number | null = null;
  if (!infinita) for (const camino of caminos) { numerico = cubatura(...entero(camino)); if (numerico !== null) break; }
  const montar = ({ dominio, integrando }: Montaje): { f: Poli; j: Poli; tramos: (readonly [Poli, Poli])[] } | null => {
    const f = leerP(integrando), j = leerP(dominio.jacobiano), tramos = dominio.tramos.map((t) => t.map((s) => leerP(s)));
    return f && j && tramos.every((t) => t.every((p) => p !== null)) ? { f: simplificarP(f), j, tramos: tramos.map(([a, b]) => [a!, b!] as const) } : null;
  };
  const plantear = ({ dominio }: Montaje, m: ReturnType<typeof montar>, invertido: boolean): Paso[] => {
    const pasos: Paso[] = [], region = regionLatex(dominio, letra), vs = [...dominio.variables].reverse();
    if (region) pasos.push({ reglas: [invertido ? "ordenInvertido" : "region"], tex: region });
    if (dominio.sistema !== "cartesianas" && m) {
      const cambio = dominio.cambio.flatMap((c, i) => { const p = leerP(c), v = ["x", "y", "z"][i]; return p && poliLatex(p) !== v ? [`${v}=${poliLatex(p)}`] : []; });
      pasos.push({ reglas: ["jacobiano"], tex: `${cambio.join(",\\;")},\\quad {d${letra === "D" ? "A" : "V"}=${integrandoLatex(m.j, ...vs)}}` });
    }
    if (m) {
      const f = poliLatex(m.f) === "1" ? "" : factor(m.f), j = poliLatex(m.j) === "1" ? "" : poliLatex(m.j), tex = `${nombre}=${m.tramos.map(integralLatex).join("")} {${f}${f && j ? "\\," : ""}${j}${vs.map(diferencial).join("")}}`;
      pasos.push({ reglas: ["iterada"], tex });
    }
    return pasos;
  };
  if (!primero.dominio.aproximado && !infinita) for (const [i, camino] of caminos.entries()) {
    const m = montar(camino), r = m && iterar(productoP(m.f, m.j), camino.dominio.variables, m.tramos);
    if (!m || !r) continue;
    const n = valorP(r.valor, new Map()).n;
    // La cubatura no sabe nada del álgebra: si no coinciden, la forma exacta no se da.
    if (!Number.isFinite(n) || numerico !== null && Math.abs(n - numerico) > 2e-5 * (1 + Math.abs(n))) continue;
    return { exacta: r.valor, valor: n, pasos: [...plantear(camino, m, i > 0), ...r.etapas.map((e) => etapaPaso(e)), { tex: `${nombre}${conIgual(medidaP(r.valor))}` }] };
  }
  return {
    exacta: null, valor: numerico, infinita,
    pasos: [...plantear(primero, montar(primero), false), { tex: numerico === null ? nombre : `${nombre}\\approx ${decimalLatex(numerico)}`, aviso: infinita ? "diverge" : numerico === null ? "sinForma" : "sinPrimitiva" }],
  };
}
const valorDe = ({ exacta, valor, infinita }: Calculada): Pick<Dato, "valor" | "aviso"> => exacta ? { valor: medidaP(exacta) } : valor === null ? { aviso: infinita ? "diverge" : "sinForma" } : { valor: `\\approx ${decimalLatex(valor)}` };

const alternativas = (condiciones: readonly Cadena[], dimension: 2 | 3): Dominio[] => ([3, 2, 1] as const).flatMap((k) => dominioDe(condiciones, dimension, k) ?? []);
const enCartesianas = (texto: string): boolean => { const p = leerP(texto); return !!p && [...variablesP(p)].every((v) => ["x", "y", "z"].includes(v)); };

function estudiarIntegral(b: Barrido, c: Extract<Calculo, { clase: "integral" }>): Estudio {
  const { dimension } = c, suyas = b.variables.slice(0, dimension);
  const dominio: Dominio = { sistema: c.sistema, variables: suyas, tramos: b.tramos.slice(0, dimension), cambio: b.cambio.slice(0, dimension), jacobiano: c.jacobiano, ...(c.aproximado ? { aproximado: true as const } : {}) };
  const f = leerP(c.integrando), tex = f ? poliLatex(f) : "f", uno = tex === "1", nombre = `${dimension === 2 ? "\\iint_{D}" : "\\iiint_{E}"} ${uno ? "" : f && f.length > 1 ? `\\left(${tex}\\right)` : tex}\\,d${dimension === 2 ? "A" : "V"}`;
  const otras = enCartesianas(c.integrando) ? alternativas(c.condiciones, dimension).flatMap((d) => {
    const integrando = d.sistema === "cartesianas" ? c.integrando : reemplazar(c.integrando, { x: `(${d.cambio[0]})`, y: `(${d.cambio[1]})`, z: `(${d.cambio[2] ?? "z"})` });
    return integrando ? [{ dominio: d, integrando }] : [];
  }) : [];
  const r = calcular([{ dominio, integrando: c.cambiado }, ...otras], nombre), rotulo = uno ? dimension === 2 ? "areaRegion" as const : "volumen" as const : null;
  return { datos: [{ ...(rotulo ? { rotulo } : { tex: nombre }), ...valorDe(r) }, ...(!uno && dimension === 2 && positiva(b) ? [{ rotulo: "volumen" as const, ...valorDe(r) }] : [])], pasos: r.pasos.map((p, i) => i ? p : { apartado: "integral" as const, ...p }) };
}
/** ¿Queda la gráfica por encima del suelo en toda la región? Entonces la integral es un volumen. */
function positiva({ variables, tramos }: Barrido): boolean {
  const vs = variables.slice(0, 2), f = compilar3D(tramos[2][1], vs), [a, b, c, d] = tramos.slice(0, 2).flatMap((t, i) => t.map((s) => compilar3D(s, i ? vs.slice(0, 1) : ["x"])));
  if (!f || !a || !b || !c || !d) return false;
  for (let i = 1; i < 30; i++) for (let j = 1; j < 30; j++) {
    const u = a(0, 0, 0) + (b(0, 0, 0) - a(0, 0, 0)) * i / 30, v = c(u, 0, 0) + (d(u, 0, 0) - c(u, 0, 0)) * j / 30;
    if (!(f(u, v, 0) >= -1e-9)) return false;
  }
  return true;
}

interface Pieza { readonly desde: Poli; readonly hasta: Poli; readonly signo: 1 | -1 }
/** Parte el tramo donde `d` cambia de signo; `null` si algún corte no tiene forma exacta. */
export function piezasDe(d: Poli, v: string, desde: Poli, hasta: Poli): Pieza[] | null {
  const D = (x: number): number => valorP(d, new Map([[v, numero(x)]])).n, a = valorP(desde, new Map()).n, b = valorP(hasta, new Map()).n, cortes: Poli[] = [desde];
  for (const x of cerosDe(D, a, b).filter((c) => c > a + 1e-7 && c < b - 1e-7)) {
    if (Math.sign(D(x - 1e-4 * (b - a))) === Math.sign(D(x + 1e-4 * (b - a)))) continue;
    const e = propuestas(x).find((c) => seAnula(valorP(d, new Map([[v, numero(0, c)]]))));
    if (!e) return null;
    cortes.push(constanteP(e));
  }
  cortes.push(hasta);
  return cortes.slice(1).map((c, i) => ({ desde: cortes[i], hasta: c, signo: D((valorP(cortes[i], new Map()).n + valorP(c, new Map()).n) / 2) < 0 ? -1 : 1 }));
}

/** `k·Σ∫ p dv` con sus renglones, y su decimal si no hay primitiva. */
export function sumaDeIntegrales(letra: string, k: Exacto, kTex: string, piezas: readonly { p: Poli; desde: Poli; hasta: Poli }[], v: string): Calculada {
  const simples = piezas.map((q) => ({ ...q, p: simplificarP(q.p) })), infinita = simples.some((q) => puedeDispararse(textoP(q.p)) && diverge(textoP(q.p), [v], [[textoP(q.desde), textoP(q.hasta)]])), numerico = infinita ? null : simples.reduce<number | null>((s, q) => { const w = cubatura(textoP(q.p), [v], [[textoP(q.desde), textoP(q.hasta)]]); return s === null || w === null ? null : s + w; }, 0);
  const n = numerico === null ? null : numerico * valorP(constanteP(k), new Map()).n, planteada = `${letra}=${kTex}${simples.length > 1 ? "\\left(" : ""}${simples.map((q) => `${integralLatex([q.desde, q.hasta])} ${integrandoLatex(q.p, v)}`).join("+")}${simples.length > 1 ? "\\right)" : ""}`;
  const etapas = simples.map((q) => ({ q, r: iterar(q.p, [v], [[q.desde, q.hasta]]) })), pasos: Paso[] = [{ tex: planteada }];
  if (!infinita && etapas.every((e) => e.r)) {
    const valor = simplificarP(escalarP(etapas.map((e) => e.r!.valor).reduce(sumaP), k)), m = valorP(valor, new Map()).n;
    if (Number.isFinite(m) && (n === null || Math.abs(m - n) <= 2e-5 * (1 + Math.abs(m)))) return { exacta: valor, valor: m, pasos: [...pasos, ...etapas.flatMap((e) => e.r!.etapas.map((t) => etapaPaso(t))), { tex: `${letra}${conIgual(medidaP(valor))}` }] };
  }
  return { exacta: null, valor: n, infinita, pasos: [...pasos, { tex: n === null ? letra : `${letra}\\approx ${decimalLatex(n)}`, aviso: infinita ? "diverge" : n === null ? "sinForma" : "sinPrimitiva" }] };
}

const cuadradoP = (p: Poli): Poli => productoP(p, p);
function estudiarRevolucion(c: Extract<Calculo, { clase: "revolucion" }>): Estudio {
  const { variable: v } = c, [f, g] = c.funciones.map((s) => leerP(s)), k = leerP(c.eje.valor), [a, b] = c.rango.map((s) => leerP(s)), letra = v === "x" ? "y" : "x";
  const discos = c.eje.letra !== v, datos: Dato[] = [], pasos: Paso[] = [];
  const vPorTexto = (): Estudio => {
    const [F, G, K] = [c.funciones[0], c.funciones[1], c.eje.valor], integrando = discos ? `abs((${F}-(${K}))^2-(${G}-(${K}))^2)` : `2*abs(${v}-(${K}))*abs((${F})-(${G}))`, infinita = diverge(integrando, [v], [c.rango]), n = infinita ? null : cubatura(integrando, [v], [c.rango]);
    return { datos: [{ rotulo: "volumen", ...(n === null ? { aviso: infinita ? "diverge" as const : "sinForma" as const } : { valor: `\\approx ${decimalLatex(n * Math.PI)}` }) }], pasos: [] };
  };
  if (!f || !g || !k || !a || !b) return vPorTexto();
  const medio = (p: Poli): number => valorP(p, new Map([[v, numero((valorP(a, new Map()).n + valorP(b, new Map()).n) * 0.5000371)]])).n, positivo = (p: Poli): Poli => medio(p) < 0 ? escalarP(p, fr(-1)) : p;
  const F = positivo(restaP(f, k)), G = restaP(g, k).length ? positivo(restaP(g, k)) : [];
  const radio = positivo(restaP(leerP(v)!, k)), hueco = discos && G.length > 0, dif = discos ? restaP(cuadradoP(F), cuadradoP(G)) : restaP(f, g), partes = piezasDe(simplificarP(dif), v, a, b);
  if (!partes) return vPorTexto();
  const dos = escalarP(constanteP(PI), fr(2)), dv = diferencial(v);
  const cruza = discos && (piezasDe(restaP(f, k), v, a, b)?.length ?? 2) > 1;
  const grande = partes[0].signo > 0 ? F : G, chico = partes[0].signo > 0 ? G : F;
  if (discos) pasos.push({
    apartado: "revolucion", reglas: [hueco ? "arandelas" : "discos"], formulas: [hueco ? `V=\\pi\\int_{a}^{b}\\left(R^{2}-r^{2}\\right)${dv}` : `V=\\pi\\int_{a}^{b}R^{2}${dv}`],
    tex: cruza ? `R=\\left|${poliLatex(hueco ? grande : F)}\\right|${hueco ? `,\\quad r=\\left|${poliLatex(chico)}\\right|` : ""}` : partes.length > 1 ? `R_{1}=${poliLatex(F)},\\quad R_{2}=${poliLatex(G)}` : hueco ? `R=${poliLatex(grande)},\\quad r=${poliLatex(chico)}` : `R=${poliLatex(F)}`,
  });
  else pasos.push({
    apartado: "revolucion", reglas: ["capas"], formulas: [`V=2\\pi\\int_{a}^{b}r\\,h${dv}`],
    tex: `r=${poliLatex(radio)},\\quad h=${partes.length > 1 ? `\\left|${poliLatex(simplificarP(dif))}\\right|` : poliLatex(simplificarP(escalarP(dif, fr(partes[0].signo))))}`,
  });
  const V = sumaDeIntegrales("V", discos ? PI : constanteDe(dos)!, discos ? "\\pi" : "2\\pi", partes.map((q) => ({ desde: q.desde, hasta: q.hasta, p: escalarP(discos ? dif : productoP(radio, dif), fr(q.signo)) })), v);
  pasos.push(...V.pasos); datos.push({ rotulo: "volumen", ...valorDe(V) });

  const d = c.sola ? derivarP(f, v) : null;
  if (d) {
    const R = discos ? F : radio, dentro = simplificarP(sumaP(UNO, cuadradoP(d))), junto = simplificarP(productoP(cuadradoP(R), dentro)), conRaiz = R.some((t) => t.m.some((q) => q.a.clase === "raiz")) || !esPolinomio(dentro) && esPolinomio(junto);
    const p = conRaiz ? raizP(junto) : productoP(R, raizP(dentro)), signos = piezasDe(discos ? restaP(f, k) : UNO, v, a, b);
    pasos.push({ reglas: ["areaRevolucion"], formulas: [`S=2\\pi\\int_{a}^{b}R\\sqrt{1+\\left(${letra}'\\right)^{2}}${dv}`], tex: `${letra}'=${poliLatex(d)},\\quad 1+\\left(${letra}'\\right)^{2}=${poliLatex(dentro)}` });
    const S = signos?.length === 1 || conRaiz ? sumaDeIntegrales("S", constanteDe(dos)!, "2\\pi", [{ desde: a, hasta: b, p }], v)
      : signos ? sumaDeIntegrales("S", constanteDe(dos)!, "2\\pi", signos.map((q) => ({ desde: q.desde, hasta: q.hasta, p: productoP(escalarP(restaP(f, k), fr(q.signo)), raizP(dentro)) })), v) : null;
    if (S) { pasos.push(...S.pasos); datos.push({ rotulo: "areaLateral", ...valorDe(S) }); }
  }
  return { datos, pasos };
}

export const estudiarBarrido = (b: Barrido): Estudio => b.calculo.clase === "integral" ? estudiarIntegral(b, b.calculo) : estudiarRevolucion(b.calculo);

/** El área de `z = f(x, y)` sobre la región a la que se ciñe; `null` si no tiene una o si es de otra forma. */
export function estudiarArea(o: Extract<Objeto3D, { tipo: "superficie" }>): Estudio | null {
  const { escritas } = separarCondiciones(o.linea), ejes = ["x", "y", "z"], alto: Eje = o.eje;
  if (alto !== 2 || !escritas.length || o.coordenadas) return null;
  if (sinInterior(escritas)) return { datos: [{ rotulo: "areaSuperficie", aviso: "vacia" }], pasos: [] };
  const dominio = dominioDe(escritas, 2), f = dominio && leerP(o.expr), [fx, fy] = ejes.slice(0, 2).map((v) => f && derivarP(f, v));
  if (!dominio || !fx || !fy) return null;
  const dentro = simplificarP(sumaP(sumaP(UNO, cuadradoP(fx)), cuadradoP(fy))), en = (d: Dominio): string | null => {
    const q = d.sistema === "cartesianas" ? dentro : (() => { const t = reemplazar(textoP(dentro), { x: `(${d.cambio[0]})`, y: `(${d.cambio[1]})` }), p = t === null ? null : leerP(t); return p && simplificarP(p); })();
    return q && textoP(raizP(q));
  };
  const caminos = [dominio, ...alternativas(escritas, 2)].flatMap((d) => { const t = en(d); return t ? [{ dominio: d, integrando: t }] : []; });
  if (!caminos.length) return null;
  const r = calcular(caminos, "A");
  return {
    datos: [{ rotulo: "areaSuperficie", ...valorDe(r) }],
    pasos: [{ apartado: "areaSuperficie", reglas: ["areaSuperficie"], formulas: ["A=\\iint_{D}\\sqrt{1+f_{x}^{2}+f_{y}^{2}}\\,dA"], tex: `f_{x}=${poliLatex(fx)},\\quad f_{y}=${poliLatex(fy)},\\quad 1+f_{x}^{2}+f_{y}^{2}=${poliLatex(dentro)}` }, ...r.pasos],
  };
}

export function estudiarVolumen(regiones: readonly Objeto3D[]): Estudio | null {
  const cadenas = regiones.flatMap((o) => { const { expr, escritas } = separarCondiciones(o.linea); const c = leerCadena(expr); return [...(c ? [c] : []), ...escritas]; });
  if (sinInterior(cadenas)) return { datos: [{ rotulo: "volumen", aviso: "vacia" }], pasos: [] };
  const caminos = ([0, 3, 2, 1] as const).flatMap((k) => { const d = dominioDe(cadenas, 3, k); return d ? [{ dominio: d, integrando: "1" }] : []; });
  if (!caminos.length) return null;
  const r = calcular(caminos, "V");
  return { datos: [{ rotulo: "volumen", ...valorDe(r) }], pasos: r.pasos.map((p, i) => i ? p : { apartado: "integral" as const, ...p }) };
}
