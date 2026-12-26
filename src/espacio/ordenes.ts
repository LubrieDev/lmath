import { evaluarConstante } from "../algebra/evaluador";
import { fijar, leerTerna, nombreSuelto, ORIGEN, partirComas, type Nombres } from "./combinacion";
import { esPlano } from "./analisis";
import { compilar3D, normalizar3D } from "./compilar";
import { NOMBRES_EJE, REGULARES, type Componentes, type Cuerpo3D, type Motivo3D, type OrigenPlano, type Punto3D, type Rango, type Regular, type Vec3 } from "./contratos";
import { cruz, norma, punto as escalarPor, restar, sumar } from "./vectores";

const ORDENES = [
  "line", "segment", "ray", "plane", "sphere", "cylinder", "cone", "frustum", "prism", "pyramid", "box", "tetrahedron", "cube", "octahedron", "dodecahedron", "icosahedron",
] as const;
export type Orden = typeof ORDENES[number];
const ORDEN = new RegExp(`^\\s*(${ORDENES.join("|")})(?=[\\s:])\\s*([^=:]*?)\\s*(?::(.*))?$`);
const REGULAR: Partial<Record<Orden, Regular>> = { tetrahedron: REGULARES[0], cube: REGULARES[1], octahedron: REGULARES[2], dodecahedron: REGULARES[3], icosahedron: REGULARES[4] };
const TRAMOS: Partial<Record<Orden, Rango>> = { line: [-Infinity, Infinity], segment: [0, 1], ray: [0, Infinity] };
export const NOMBRE_PUNTO = /[A-Z](?:_\{\w+\}|_\w|\d+)?'*/g, SOLO_PUNTOS = /^(?:[A-Z](?:_\{\w+\}|_\w|\d+)?'*\s*)+$/;
const DATO = /^([a-zA-Z]+)\s*=\s*(.+)$/;

export interface OrdenLeida {
  readonly orden: Orden;
  /** Lo que va antes de los dos puntos: el nombre de una recta o los puntos de una figura. */
  readonly antes: readonly string[];
  readonly datos: ReadonlyMap<string, string>;
  /** Lo que va detrás sin `letra =`. */
  readonly sueltos: readonly string[];
}

/** Parte una orden en sus piezas; `poner` escribe los parámetros solo en los valores, no en las letras que los nombran. */
export function leerOrden(linea: string, poner: (s: string) => string = (s) => s): OrdenLeida | null {
  const m = ORDEN.exec(linea);
  if (!m) return null;
  const valor = (s: string): string => s.startsWith("(") || s.startsWith("\\left") ? poner(s) : s;
  const datos = new Map<string, string>(), sueltos: string[] = [];
  for (const parte of m[3] === undefined ? [] : partirComas(m[3])) {
    const d = DATO.exec(parte);
    if (!parte || d && datos.has(d[1])) return null;
    if (d) datos.set(d[1], poner(d[2])); else sueltos.push(SOLO_PUNTOS.test(parte) || /^(?:\\vec\s*)?\{?[a-z]\}?$/.test(parte) ? parte : m[1] === "box" ? poner(parte) : valor(parte));
  }
  const ecuacion = m[1] === "plane" && m[3]?.includes("=");
  if (ecuacion) return { orden: "plane", antes: m[2] ? [m[2]] : [], datos: new Map(), sueltos: [poner(m[3].trim())] };
  return { orden: m[1] as Orden, antes: m[2] ? partirComas(m[2]).map(valor) : [], datos, sueltos };
}

export function escribirOrden({ orden, antes, datos, sueltos }: OrdenLeida): string {
  const tras = [...sueltos, ...[...datos].map(([k, v]) => `${k} = ${v}`)];
  return `${orden}${antes.length ? ` ${antes.join(", ")}` : ""}${tras.length ? `: ${tras.join(", ")}` : ""}`;
}

export type Figura3D =
  | { readonly tipo: "recta"; readonly nombre: string | null; readonly en: Vec3; readonly direccion: Vec3; readonly tramo: Rango; readonly escrito: readonly [Componentes, Componentes]; readonly extremos: readonly [Punto3D, Punto3D] | null }
  | { readonly tipo: "implicita"; readonly expr: string; readonly nombre: string | null; readonly plano?: OrigenPlano }
  | { readonly tipo: "cuerpo"; readonly cuerpo: Cuerpo3D };

const E = (f: (i: 0 | 1 | 2) => string): Componentes => [f(0), f(1), f(2)];
const restaT = (a: Componentes, b: Componentes): Componentes => E((i) => `((${a[i]})-(${b[i]}))`);
const cruzT = (a: Componentes, b: Componentes): Componentes => E((i) => { const j = (i + 1) % 3, k = (i + 2) % 3; return `(${a[j]}*${b[k]}-${a[k]}*${b[j]})`; });
const escalarT = (a: Componentes, b: Componentes): string => `(${a.map((v, i) => `${v}*${b[i]}`).join("+")})`;
const sumaT = (a: Componentes, k: string, b: Componentes): Componentes => E((i) => `(${a[i]})+(${k})*(${b[i]})`);

/** El plano que pasa por `p` con normal `n`, como `F` en `F = 0`. */
export const planoPor = (n: Componentes, p: Componentes): string => ["x", "y", "z"].map((v, i) => `(${n[i]})*(${v}-(${p[i]}))`).join("+");
export const normalDe = (u: Componentes, v: Componentes): Componentes => cruzT(u.map((c) => `(${c})`) as unknown as Componentes, v.map((c) => `(${c})`) as unknown as Componentes);

const nulo = (v: Vec3, escala: number): boolean => norma(v) <= 1e-10 * (1 + escala);
/** El vector área de un polígono, y si es plano y no se cruza consigo mismo. */
function poligonoValido(ps: readonly Vec3[]): boolean {
  const area = ps.reduce<Vec3>((s, p, i) => sumar(s, cruz(restar(p, ps[0]), restar(ps[(i + 1) % ps.length], ps[0]))), [0, 0, 0]), n = norma(area);
  const lado = Math.max(...ps.map((p) => norma(restar(p, ps[0]))));
  if (!(n > 1e-10 * lado * lado)) return false;
  if (ps.some((p) => Math.abs(escalarPor(area, restar(p, ps[0]))) > 1e-9 * n * lado)) return false;
  const giro = (a: Vec3, b: Vec3, c: Vec3): number => { const g = escalarPor(area, cruz(restar(b, a), restar(c, a))) / (n * lado * lado); return Math.abs(g) < 1e-10 ? 0 : Math.sign(g); };
  for (let i = 0; i < ps.length; i++) for (let j = i + 2; j < ps.length; j++) {
    if (i === 0 && j === ps.length - 1) continue;
    const [a, b, c, d] = [ps[i], ps[i + 1], ps[j], ps[(j + 1) % ps.length]];
    if (giro(a, b, c) * giro(a, b, d) <= 0 && giro(c, d, a) * giro(c, d, b) <= 0) return false;
  }
  return true;
}

class Fallo extends Error { constructor(readonly motivo: Motivo3D | null) { super(motivo ?? "ilegible"); } }
const fallar = (motivo: Motivo3D | null = null): never => { throw new Fallo(motivo); };

export function resolverOrden(o: OrdenLeida, nombres: Nombres): Figura3D | Motivo3D | null {
  try { return resolver(o, nombres); } catch (e) { if (e instanceof Fallo) return e.motivo; throw e; }
}

function resolver({ orden, antes, datos, sueltos }: OrdenLeida, { puntos, vectores }: Nombres): Figura3D {
  const buscar = (nombre: string): Punto3D => { const n = nombreSuelto(nombre); return puntos.get(n) ?? (n === "O" ? { ...ORIGEN, nombre: "O" } : fallar("punto")); };
  const varios = (s: string): Punto3D[] => {
    if (SOLO_PUNTOS.test(s)) return (s.match(NOMBRE_PUNTO) ?? []).map(buscar);
    const t = leerTerna(s), p = t && fijar(t);
    return p ? [p] : fallar();
  };
  const uno = (s: string): Punto3D => { const p = varios(s); return p.length === 1 ? p[0] : fallar(); };
  /** Tras un punto, una terna o una letra minúscula son una dirección. */
  const direccion = (s: string): Componentes | null => leerTerna(s) ?? vectores.get(nombreSuelto(s)) ?? null;
  const medida = (...claves: string[]): string => {
    const k = claves.find((c) => datos.has(c)), texto = k ? datos.get(k)! : fallar();
    return positiva(texto);
  };
  const positiva = (texto: string): string => {
    const v = evaluarConstante(texto);
    if (v === null) return fallar();
    return v > 0 && Number.isFinite(v) ? texto : fallar("medida");
  };
  const soloDatos = (...claves: string[]): void => { if ([...datos.keys()].some((k) => !claves.includes(k))) fallar(); };
  const sinSueltos = (): void => { if (sueltos.length) fallar(); };
  const distintos = (a: Punto3D, b: Punto3D): void => { if (nulo(restar(b.en, a.en), norma(a.en))) fallar("plano"); };

  const tramo = TRAMOS[orden];
  if (tramo) {
    const nombre = sueltos.length ? antes[0] ?? null : null, args = sueltos.length ? sueltos : antes;
    if (sueltos.length && antes.length > 1) fallar();
    soloDatos();
    const primeros = args.length ? varios(args[0]) : fallar(), a = primeros[0];
    const segundo = args.length === 2 && primeros.length === 1 ? args[1] : null, d = segundo !== null ? direccion(segundo) : null;
    if (args.length > 2 || segundo === null && primeros.length !== 2) fallar();
    if (d) {
      const v = fijar(d) ?? fallar();
      if (norma(v.en) === 0) fallar("plano");
      return { tipo: "recta", nombre, en: a.en, direccion: v.en, tramo, escrito: [a.escrito, d], extremos: null };
    }
    const b = segundo !== null ? uno(segundo) : primeros[1];
    distintos(a, b);
    return { tipo: "recta", nombre, en: a.en, direccion: restar(b.en, a.en), tramo, escrito: [a.escrito, restaT(b.escrito, a.escrito)], extremos: [a, b] };
  }
  if (orden === "plane") {
    const args = sueltos.length ? sueltos : antes;
    soloDatos();
    if (sueltos.length && antes.length > 1 || !args.length) fallar();
    const nombre = sueltos.length ? antes[0] ?? null : null, lados = args[0].split("=");
    if (lados.length === 2) {
      const expr = `(${normalizar3D(lados[0])})-(${normalizar3D(lados[1])})`, f = compilar3D(expr, NOMBRES_EJE);
      return f && esPlano(f) ? { tipo: "implicita", nombre, expr } : fallar();
    }
    const d = args.length === 2 && varios(args[0]).length === 1 ? direccion(args[1]) : null;
    if (d) {
      const punto = uno(args[0]), n = fijar(d) ?? fallar();
      if (norma(n.en) === 0) fallar("plano");
      return { tipo: "implicita", nombre, expr: planoPor(d, punto.escrito), plano: { clase: "normal", punto, normal: d } };
    }
    const [a, b, c, mas] = args.flatMap(varios);
    if (!c || mas) fallar();
    if (!poligonoValido([a.en, b.en, c.en])) fallar("plano");
    return { tipo: "implicita", nombre, expr: planoPor(normalDe(restaT(b.escrito, a.escrito), restaT(c.escrito, a.escrito)), a.escrito), plano: { clase: "puntos", puntos: [a, b, c] } };
  }
  const cuerpo = (c: Cuerpo3D): Figura3D => ({ tipo: "cuerpo", cuerpo: c });
  const centro = (): Punto3D => antes.length > 1 ? fallar() : antes.length ? uno(antes[0]) : ORIGEN;
  const regular = REGULAR[orden];
  if (regular) { sinSueltos(); soloDatos("a"); return cuerpo({ clase: "regular", figura: regular, centro: centro(), arista: medida("a") }); }
  if (orden === "sphere") {
    soloDatos("r", "d");
    if (sueltos.length === 1 && datos.size === 0) { const c = centro(), por = uno(sueltos[0]); distintos(c, por); return cuerpo({ clase: "esfera", centro: c, radio: null, por }); }
    if (sueltos.length || datos.size !== 1) fallar();
    return cuerpo({ clase: "esfera", centro: centro(), radio: datos.has("d") ? `(${medida("d")})/2` : medida("r"), por: null });
  }
  if (orden === "box") {
    soloDatos();
    if (sueltos.length !== 3) fallar();
    const a = centro(), [l, m, n] = sueltos.map(positiva), en = (x: string, y: string, z: string): Punto3D => fijar(sumaT(a.escrito, "1", [x, y, z])) ?? fallar();
    return cuerpo({ clase: "prisma", base: [a, en(l, "0", "0"), en(l, m, "0"), en("0", m, "0")], tapa: [en("0", "0", n), en(l, "0", n), en(l, m, n), en("0", m, n)], alto: n });
  }
  const primeros = antes.length ? varios(antes[0]) : [ORIGEN];
  if (orden === "cylinder" || orden === "cone" || orden === "frustum" && primeros.length < 3) {
    sinSueltos();
    if (antes.length > 1 || primeros.length > 2) fallar();
    const [desde, segundo] = primeros, alto = segundo ? null : medida("h");
    soloDatos(...orden === "frustum" ? ["R", "r"] : orden === "cylinder" && datos.has("d") ? ["d"] : ["r"], ...alto ? ["h"] : []);
    const hasta = segundo ?? fijar(sumaT(desde.escrito, alto!, ["0", "0", "1"])) ?? fallar();
    distintos(desde, hasta);
    if (orden === "frustum") return cuerpo({ clase: "tronco", desde, hasta, radios: [medida("R"), medida("r")], alto });
    const r = datos.has("d") ? `(${medida("d")})/2` : medida("r");
    return cuerpo({ clase: orden === "cylinder" ? "cilindro" : "cono", desde, hasta, radios: [r, orden === "cylinder" ? r : "0"], alto });
  }
  const base = primeros;
  sinSueltos(); soloDatos("h");
  if (base.length < 3 || antes.length > 2) fallar();
  if (!poligonoValido(base.map((p) => p.en))) fallar("plano");
  const enPlano = (p: Punto3D): boolean => { const n = cruz(restar(base[1].en, base[0].en), restar(tercero.en, base[0].en)), d = restar(p.en, base[0].en); return Math.abs(escalarPor(n, d)) <= 1e-10 * norma(n) * (norma(d) + 1); };
  const tercero = base.slice(2).find((p) => norma(cruz(restar(base[1].en, base[0].en), restar(p.en, base[0].en))) > 1e-10) ?? fallar("plano");
  const n = normalDe(restaT(base[1].escrito, base[0].escrito), restaT(tercero.escrito, base[0].escrito)), largoN = `sqrt(${escalarT(n, n)})`;
  const arriba = ((v: Vec3): string => (Math.abs(v[2]) > 1e-10 ? v[2] : Math.abs(v[0]) > 1e-10 ? v[0] : v[1]) < 0 ? "-1" : "1")(cruz(restar(base[1].en, base[0].en), restar(tercero.en, base[0].en)));
  const subir = (p: Componentes, h: string): Componentes => sumaT(p, `${arriba}*(${h})/${largoN}`, n);
  if (antes.length === 2 && orden !== "frustum" && datos.size) fallar();
  if (orden === "prism") {
    if (antes.length === 1) { const h = medida("h"); return cuerpo({ clase: "prisma", base, tapa: base.map((p) => fijar(subir(p.escrito, h)) ?? fallar()), alto: h }); }
    const rotulos = SOLO_PUNTOS.test(antes[1]) ? antes[1].match(NOMBRE_PUNTO) ?? [] : [], primero = rotulos.length ? buscar(rotulos[0]) : uno(antes[1]);
    if (rotulos.length > 1 && rotulos.length !== base.length) fallar();
    if (enPlano(primero)) fallar("plano");
    const tapa = base.map((p, i): Punto3D => {
      if (i === 0) return primero;
      const q = fijar(sumaT(p.escrito, "1", restaT(primero.escrito, base[0].escrito)), rotulos[i] ? nombreSuelto(rotulos[i]) : null) ?? fallar();
      const dado = rotulos[i] ? puntos.get(nombreSuelto(rotulos[i])) : undefined;
      if (dado && norma(restar(dado.en, q.en)) > 1e-9 * (1 + norma(q.en))) fallar("plano");
      return dado ?? q;
    });
    return cuerpo({ clase: "prisma", base, tapa, alto: null });
  }
  if (antes.length === 1) {
    if (orden === "frustum") fallar();
    const h = medida("h"), medio = E((i) => `(${base.map((p) => `(${p.escrito[i]})`).join("+")})/${base.length}`);
    return cuerpo({ clase: "piramide", base, cima: fijar(subir(medio, h)) ?? fallar(), alto: h });
  }
  const cima = uno(antes[1]);
  if (enPlano(cima)) fallar("plano");
  if (orden === "pyramid") return cuerpo({ clase: "piramide", base, cima, alto: null });
  const altura = `abs${escalarT(n, restaT(cima.escrito, base[0].escrito))}/${largoN}`, corte = `(${medida("h")})/(${altura})`;
  if (!((evaluarConstante(corte) ?? 1) < 1)) fallar("medida");
  return cuerpo({ clase: "troncoPiramide", base, cima, corte, tapa: base.map((p) => fijar(sumaT(p.escrito, corte, restaT(cima.escrito, p.escrito))) ?? fallar()) });
}
