import { evaluarConstante } from "../algebra/evaluador";
import { compilar3D, normalizar3D, variablesDe } from "./compilar";
import { sinPhi } from "./condiciones";
import { NOMBRES_EJE, type Componentes, type Punto3D, type Rango, type Vec3 } from "./contratos";
import { escribir, leerPrograma, transformar } from "./programa";
import { finito, norma, restar } from "./vectores";

const sinLeft = (s: string): string => s.replace(/\\left(?![a-zA-Z])|\\right(?![a-zA-Z])/g, "").trim();

/** Parte por las comas que no están dentro de ningún grupo. */
export function partirComas(s: string): string[] {
  const partes: string[] = [];
  let prof = 0, desde = 0;
  for (let i = 0; i < s.length; i++) {
    if ("([{".includes(s[i])) prof++;
    else if (")]}".includes(s[i])) prof--;
    else if (s[i] === "," && prof === 0) { partes.push(s.slice(desde, i)); desde = i + 1; }
  }
  partes.push(s.slice(desde));
  return partes.map((p) => p.trim());
}

/** Las tres componentes de `(a, b, c)`, con o sin `\left` y `\right`. */
export function leerTerna(texto: string): Componentes | null {
  const s = sinLeft(texto);
  if (!s.startsWith("(") || !s.endsWith(")")) return null;
  let prof = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "(") prof++;
    else if (s[i] === ")" && --prof === 0 && i < s.length - 1) return null;
  }
  const partes = partirComas(s.slice(1, -1));
  return partes.length === 3 && partes.every(Boolean) ? [partes[0], partes[1], partes[2]] : null;
}

export const ORIGEN: Punto3D = { nombre: null, en: [0, 0, 0], escrito: ["0", "0", "0"] };
export function fijar(escrito: Componentes, nombre: string | null = null): Punto3D | null {
  const v = escrito.map((s) => evaluarConstante(s));
  return v.every((n): n is number => n !== null && Number.isFinite(n)) ? { nombre, en: [v[0], v[1], v[2]], escrito } : null;
}

export interface Nombres { readonly puntos: ReadonlyMap<string, Punto3D>; readonly vectores: ReadonlyMap<string, Componentes> }

/** Parte `A + t(1,0,2) - s\vec{u}` en sumandos con su signo. */
function partirSuma(s: string): { signo: 1 | -1; texto: string }[] {
  const partes: { signo: 1 | -1; texto: string }[] = [];
  let prof = 0, desde = 0, signo: 1 | -1 = 1;
  for (let i = 0; i <= s.length; i++) {
    const c = s[i];
    if (c !== undefined && "([{".includes(c)) prof++;
    else if (c !== undefined && ")]}".includes(c)) prof--;
    if (c !== undefined && (prof !== 0 || c !== "+" && c !== "-")) continue;
    const texto = s.slice(desde, i).trim();
    if (texto) partes.push({ signo, texto });
    else if (i > 0 && desde > 0) return [];
    signo = c === "-" ? -1 : 1; desde = i + 1;
  }
  return partes;
}

const NOMBRADO = /(\\vec\s*\{\s*[a-zA-Z]\w*\s*\}|\\vec\s*[a-zA-Z]|[a-zA-Z](?:_\{\w+\}|_\w)?)\s*$/;
export const nombreSuelto = (s: string): string => s.replace(/\\vec|[{}\s]/g, "");

/** Una suma de ternas con sus coeficientes, componente a componente; `null` si no lo es. */
export function leerCombinacion(texto: string, { puntos, vectores }: Nombres): Componentes | null {
  const suma: [string[], string[], string[]] = [[], [], []], partes = partirSuma(sinLeft(texto));
  let ternas = 0;
  for (const { signo, texto: parte } of partes) {
    let terna: Componentes | null = null, antes = "";
    if (parte.endsWith(")")) {
      let prof = 0, i = parte.length - 1;
      for (; i >= 0; i--) { if (parte[i] === ")") prof++; else if (parte[i] === "(" && --prof === 0) break; }
      terna = leerTerna(parte.slice(i)); antes = parte.slice(0, i);
    } else {
      const m = NOMBRADO.exec(parte), nombre = m && nombreSuelto(m[1]);
      if (m && nombre) { terna = vectores.get(nombre) ?? puntos.get(nombre)?.escrito ?? null; antes = parte.slice(0, m.index); }
    }
    if (!terna) return null;
    ternas++;
    const k = antes.replace(/(?:\\cdot|\*)\s*$/, "").trim();
    terna.forEach((c, i) => suma[i].push(`${signo < 0 ? "-" : "+"}${k ? `(${k})` : ""}(${c})`));
  }
  return ternas === 0 ? null : suma.map((s) => s.join("").replace(/^\+/, "")) as unknown as Componentes;
}

const INFINITOS: Rango = [-Infinity, Infinity];
/** Las variables de una terna, con `phi` como ángulo si hay algo más que varíe. */
export function variablesDeTerna(c: Componentes): { componentes: Componentes; parametros: string[] } | null {
  const leer = (componentes: Componentes): { componentes: Componentes; parametros: string[] } | null => {
    const usadas = componentes.map(variablesDe);
    return usadas.every((u) => u !== null) ? { componentes, parametros: [...new Set(usadas.flatMap((u) => [...u!]))].sort() } : null;
  };
  const normales = c.map(normalizar3D) as unknown as Componentes, r = leer(normales);
  return r && r.parametros.length > 0 ? leer(normales.map(sinPhi) as unknown as Componentes) : r;
}

/** `P + s·u + t·v` leída de sus componentes: el punto y una dirección por parámetro. */
export interface Afin { readonly en: Punto3D; readonly direcciones: readonly Punto3D[] }
export function leerAfin(componentes: Componentes, parametros: readonly string[]): Afin | null {
  const f = componentes.map((c) => compilar3D(c, parametros));
  if (f.some((g) => !g)) return null;
  const r = (u: number, v: number): Vec3 => [f[0]!(u, v, 0), f[1]!(u, v, 0), f[2]!(u, v, 0)];
  const o = r(0, 0), du = restar(r(1, 0), o), dv = restar(r(0, 1), o), escala = 1 + norma(o) + norma(du) + norma(dv);
  for (const [u, v] of [[2, 3], [-1.7, 0.6], [5.3, -4.1], [0.37, -11]]) {
    const p = r(u, v), q: Vec3 = [0, 1, 2].map((e) => o[e] + u * du[e] + v * dv[e]) as unknown as Vec3;
    if (!finito(p) || norma(restar(p, q)) > 1e-9 * escala * (1 + Math.abs(u) + Math.abs(v))) return null;
  }
  const programas = componentes.map(leerPrograma);
  const poner = (valores: Readonly<Record<string, number>>): Componentes => programas.map((p) =>
    escribir(transformar(p!, (q) => q.clase === "nombre" && q.nombre in valores ? { clase: "numero", valor: valores[q.nombre] } : null))) as unknown as Componentes;
  const cero = Object.fromEntries(parametros.map((p) => [p, 0])), en0 = poner(cero);
  const en = fijar(en0), direcciones = parametros.map((p) => { const uno = poner({ ...cero, [p]: 1 }); return fijar(uno.map((c, i) => `(${c})-(${en0[i]})`) as unknown as Componentes); });
  return en && direcciones.every((d): d is Punto3D => d !== null && norma(d.en) > 0) ? { en, direcciones } : null;
}

/** `\frac{x-1}{2} = \frac{y}{3} = z`, con `, y = 2` para la coordenada que no cambia. */
export function leerSimetrica(texto: string): Afin | null {
  const partes = partirComas(texto), en: (string | null)[] = [null, null, null], direccion = ["0", "0", "0"];
  let cadenas = 0;
  for (const parte of partes) {
    const lados = parte.split("=").map((s) => sinLeft(s));
    if (lados.length < 2 || lados.some((l) => !l)) return null;
    const fija = lados.length === 2 ? lados.findIndex((l) => (NOMBRES_EJE as readonly string[]).includes(l)) : -1, valor = fija < 0 ? "" : lados[1 - fija];
    if (partes.length > 1 && fija >= 0 && evaluarConstante(valor) !== null) {
      const e = (NOMBRES_EJE as readonly string[]).indexOf(lados[fija]);
      if (en[e] !== null) return null;
      en[e] = valor;
      continue;
    }
    if (++cadenas > 1) return null;
    for (const lado of lados) {
      const texto = normalizar3D(lado), libres = variablesDe(texto), f = compilar3D(texto, NOMBRES_EJE), p = leerPrograma(texto);
      const e = libres?.size === 1 ? (NOMBRES_EJE as readonly string[]).indexOf([...libres][0]) : -1;
      if (!f || !p || e < 0 || en[e] !== null) return null;
      const g = (v: number): number => f(e === 0 ? v : 0, e === 1 ? v : 0, e === 2 ? v : 0), k = g(1) - g(0);
      if (!Number.isFinite(k) || k === 0 || [2, -3.7, 11].some((v) => Math.abs(g(v) - g(0) - k * v) > 1e-9 * (1 + Math.abs(g(0)) + Math.abs(k * v)))) return null;
      const poner = (valor: number): string => escribir(transformar(p, (q) => q.clase === "nombre" && q.nombre === NOMBRES_EJE[e] ? { clase: "numero", valor } : null));
      const pendiente = `((${poner(1)})-(${poner(0)}))`;
      en[e] = `-(${poner(0)})/${pendiente}`; direccion[e] = `1/${pendiente}`;
    }
  }
  if (cadenas !== 1 || en.some((c) => c === null)) return null;
  const punto = fijar(en as unknown as Componentes), d = fijar(direccion as unknown as Componentes);
  return punto && d && norma(d.en) > 0 ? { en: punto, direcciones: [d] } : null;
}

export const todoLibre = (parametros: readonly string[], tramos: ReadonlyMap<string, Rango>): boolean =>
  parametros.every((p) => (tramos.get(p) ?? INFINITOS).every((v) => !Number.isFinite(v)));
